"""Private, single-operator dashboard. Run behind Tailscale Serve on loopback only."""
import asyncio
from datetime import datetime
import hmac
import json
import os
import uuid
from pathlib import Path
import subprocess
import tempfile
from urllib.parse import parse_qs, urlsplit

from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, RedirectResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from starlette.concurrency import run_in_threadpool
from starlette.background import BackgroundTask

from runtime import Config, Controller, open_private, read_json, tail
import tasks

ROOT = Path(__file__).parent
templates = Jinja2Templates(directory=ROOT / "templates")
templates.env.filters["date"] = lambda value: datetime.fromtimestamp(value).astimezone().strftime("%b %d · %H:%M %Z") if value else "—"
# Capture the complete template set with this process's Python code, including pages
# nobody has opened yet. Source edits take effect together on the next restart.
templates.env.auto_reload = False
for template_name in templates.env.list_templates():
    templates.get_template(template_name)



def load_config():
    path = Path(os.environ.get("VIBEEASY_DASHBOARD_CONFIG", Path.home() / ".config/vibeeasy-dashboard/config.json"))
    value = read_json(path)
    if not value:
        raise RuntimeError("Run runner-dashboard/install.sh first to configure private access.")
    origin = urlsplit(value["origin"])
    if origin.scheme != "https" or not origin.hostname or origin.path not in {"", "/"}:
        raise ValueError("Dashboard origin must be an HTTPS origin.")
    return Config(repo=Path(value["repo"]), user=value["user"], origin=value["origin"].rstrip("/"),
                  csrf=value["csrf"], python=value["python"], port=value.get("port", 8080))


def create_app(config=None, systemd=None):
    config = config or load_config()
    controller = Controller(config, systemd)
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.state.controller = controller
    app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")

    @app.middleware("http")
    async def private_access(request: Request, call_next):
        host = urlsplit(config.origin).netloc.lower()
        if (not request.client or request.client.host not in {"127.0.0.1", "::1"}
                or request.headers.get("host", "").lower() != host
                or not hmac.compare_digest(request.headers.get("tailscale-user-login", "").casefold().encode(), config.user.casefold().encode())):
            return HTMLResponse("Access requires your allowed Tailscale identity through Tailscale Serve.", status_code=403)
        if request.method not in {"GET", "HEAD"}:
            if request.headers.get("origin") != config.origin:
                return HTMLResponse("Cross-origin control requests are refused.", status_code=403)
            length = 0
            chunks = []
            async for chunk in request.stream():
                length += len(chunk)
                if length > 64 * 1024:
                    return HTMLResponse("Control request exceeds 64 KiB.", status_code=413)
                chunks.append(chunk)
            try:
                form = parse_qs(b"".join(chunks).decode("utf-8"), max_num_fields=12)
            except ValueError:
                return HTMLResponse("Invalid control form.", status_code=400)
            if not hmac.compare_digest(form.get("csrf", [""])[0].encode(), config.csrf.encode()):
                return HTMLResponse("Control token expired. Reload this page.", status_code=403)
            request.state.form = {key: values[-1] for key, values in form.items()}
        response = await call_next(request)
        response.headers.update({
            "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
            "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin", "Cache-Control": "no-store",
        })
        return response

    def page(request, template, status_code=200, **values):
        return templates.TemplateResponse(request=request, name=template,
                                          context={"csrf": config.csrf, "user": config.user, **values}, status_code=status_code)

    @app.exception_handler(ValueError)
    async def invalid(request, error):
        return HTMLResponse(templates.get_template("error.html").render(request=request, error=str(error), user=config.user), status_code=400)

    @app.exception_handler(FileNotFoundError)
    async def missing(request, error):
        return HTMLResponse(templates.get_template("error.html").render(request=request, error="That task or run is no longer available.", user=config.user), status_code=404)

    @app.exception_handler(RuntimeError)
    async def runtime_error(request, error):
        return HTMLResponse(templates.get_template("error.html").render(request=request, error=str(error), user=config.user), status_code=503)

    @app.exception_handler(subprocess.SubprocessError)
    async def host_error(request, error):
        message = "A host command failed or timed out. Refresh to inspect the run state; no automatic retry was performed. Check the user service journal."
        return HTMLResponse(templates.get_template("error.html").render(request=request, error=message, user=config.user), status_code=503)

    def session_choices(selected=''):
        choices = [a for a in controller.journal.attempts() if not a['legacy'] and controller.journal.session_thread(a['id'])]
        source = controller.journal.attempt(selected) if selected and not any(a['id'] == selected for a in choices) else {}
        if source and not source['legacy'] and controller.journal.session_thread(source['id']):
            choices.insert(0, source)
        return choices

    @app.get("/", response_class=HTMLResponse)
    def home(request: Request, resume: str = "", task: str = "", draft: str = ""):
        if draft:
            saved = controller.journal.form('/', draft)
            return page(request, 'home.html', status_code=400, nav='overview', defaults=saved['form'],
                        notes=saved['form'].get('notes', ''), error=saved['error'], resume=saved['form'].get('resume', ''),
                        sessions=session_choices(saved['form'].get('resume_attempt_id', '')), current=controller.current(), batches=controller.batches(5), selection=controller.next_task())
        defaults = {"model": "gpt-6-sol", "reasoning": "medium", "limit": 20, "task": "", "mode": "queue", "resume_attempt_id": ""}
        notes = ""
        if resume:
            folder = controller.batch(resume)
            defaults.update(controller.journal.run(resume))
            defaults["task"] = defaults["explicit_task"]
        elif not task:
            pending = controller.journal.pending()
            latest = controller.journal.latest()
            previous = {}
            if latest.get('kind') == 'instruction':
                previous = latest
            elif pending:
                previous = controller.journal.run(pending['run_id'])
            if previous:
                defaults['model'] = previous['model']
                defaults['task'] = previous['explicit_task']
        elif task:
            defaults["task"] = "tasks/" + tasks.task_path(config.repo, task.removeprefix("tasks/")).name
            defaults["mode"] = "continue"
        # A new-run form always starts fresh; only rejected submissions retain an explicit selection.
        defaults['resume_attempt_id'] = ''
        defaults['mode'] = 'continue' if task else 'queue'
        return page(request, "home.html", nav="overview", defaults=defaults, notes=notes,
                    sessions=session_choices(defaults.get('resume_attempt_id', '')), current=controller.current(), batches=controller.batches(5), selection=controller.next_task())

    @app.get("/overview", response_class=HTMLResponse)
    def overview(request: Request):
        return page(request, "overview.html", current=controller.current(), batches=controller.batches(5), selection=controller.next_task())

    @app.get("/tasks", response_class=HTMLResponse)
    def task_list(request: Request, q: str = "", status: str = ""):
        if len(q) > 100 or len(status) > 40:
            raise ValueError("Search is too long.")
        return page(request, "task_rows.html" if request.headers.get("hx-request") else "tasks.html",
                    nav="tasks", tasks=tasks.queue(config.repo, q, status), query=q, status=status)

    @app.get("/tasks/{name}", response_class=HTMLResponse)
    def task_detail(request: Request, name: str):
        task = tasks.metadata(config.repo, name)
        return page(request, "task.html", nav="tasks", task=task, markdown=tasks.render(task["text"].partition("\n")[2]))

    @app.get("/history", response_class=HTMLResponse)
    def history(request: Request):
        return page(request, "history.html", nav="history", batches=controller.batches(100), current=controller.current())

    @app.post("/start")
    async def start(request: Request):
        form = request.state.form
        try:
            ident = await run_in_threadpool(controller.start, form.get("model", "gpt-6-sol"), form.get("reasoning", "medium"),
                                            int(form.get("limit", "20")), form.get("task", ""), form.get("notes", ""), form.get('resume', ''), form.get('mode', 'continue'),
                                            form.get('resume_attempt_id', ''))
        except (ValueError, RuntimeError, OSError) as error:
            draft = controller.journal.save_form('/', form, error)
            return RedirectResponse('/?draft=' + draft, status_code=303)
        return RedirectResponse("/runs/" + ident, status_code=303)

    @app.get('/start')
    def old_start_url():
        return RedirectResponse('/', status_code=303)

    def work_folder(ident, task=''):
        controller.run_folder(ident)
        if task:
            record = controller.journal.attempt(task)
            if not record or record['run_id'] != ident:
                raise ValueError('That task does not belong to this run.')
            return controller.attempt_path(task)
        rows = controller.journal.attempts(1, ident)
        return controller.attempt_path(rows[0]['id']) if rows else None

    def batch_values(ident, task=''):
        folder = controller.run_folder(ident)
        latest = controller.current()
        current = latest if latest.get('id') == ident else controller.run_state(controller.journal.run(ident))
        return {"run": current, "notes": '', "current": latest,
                "live_attempt": controller.live_attempt(ident) if current["live"] and not current["interrupting"] else {},
                "work_items": controller.journal.attempts(100, ident), "selected_task": task,
                "resume_attempt": controller.resumable_attempt(ident),
                "conversation_source": controller.journal.attempt(current['resume_attempt_id']) if current['resume_attempt_id'] else {},
                "messages": controller.journal.messages(ident), "message_id": uuid.uuid4().hex,
                "checkout_busy": latest['live'] or latest['external'] or bool(latest.get('validation_child')),
                "runner_log": tail(folder / "runner.log", 16000)[0]}

    @app.get("/runs/{ident}", response_class=HTMLResponse)
    def batch_page(request: Request, ident: str, draft: str = '', task: str = ''):
        values = batch_values(ident, task)
        if draft:
            saved = controller.journal.form('/runs/' + ident, draft)
            values.update(notes=saved['form'].get('notes', ''), error=saved['error'], message=saved['form'].get('message', ''),
                          message_id=saved['form'].get('message_id', values['message_id']),
                          message_attempt_id=saved['form'].get('attempt_id', ''), message_turn_id=saved['form'].get('turn_id', ''))
        return page(request, "run.html", status_code=400 if draft else 200, nav="history", ident=ident,
                    earlier=controller.conversation_activity(ident),
                    **activity_values(work_folder(ident, task)), **values)

    @app.get("/runs/{ident}/summary", response_class=HTMLResponse)
    def batch_summary(request: Request, ident: str, task: str = ''):
        work_folder(ident, task)
        return page(request, "run_summary.html", ident=ident, **batch_values(ident, task))

    @app.post("/runs/{ident}/{action}")
    async def control(request: Request, ident: str, action: str):
        if action == 'message':
            form = request.state.form
            try:
                await run_in_threadpool(controller.send_message, ident, form.get('attempt_id', ''), form.get('turn_id', ''),
                                        form.get('message_id', ''), form.get('message', ''))
            except (ValueError, RuntimeError, OSError) as error:
                draft = controller.journal.save_form('/runs/' + ident, form, error)
                return RedirectResponse('/runs/' + ident + '?draft=' + draft, status_code=303)
            return RedirectResponse('/runs/' + ident, status_code=303)
        if action in {'resume', 'instruction', 'queue'}:
            controller.batch(ident)
            previous = controller.continuation_settings(ident) if action == 'resume' else controller.journal.run(ident)
            mode = ('instruction' if previous['kind'] == 'instruction' else 'continue') if action == 'resume' else action
            notes = request.state.form.get('notes', '')
            session = request.state.form.get('resume_attempt_id', '') if action == 'resume' else ''
            if action == 'resume' and 'resume_attempt_id' not in request.state.form:
                session = controller.resumable_attempt(ident).get('id', '')
            try:
                next_id = await run_in_threadpool(controller.start, previous['model'], previous['reasoning'],
                                                 previous['limit'], previous['explicit_task'] if mode == 'continue' else '',
                                                 notes, ident, mode, session)
            except (ValueError, RuntimeError, OSError) as error:
                path = '/runs/' + ident
                draft = controller.journal.save_form(path, request.state.form, error)
                return RedirectResponse(path + '?draft=' + draft, status_code=303)
            return RedirectResponse('/runs/' + next_id, status_code=303)
        try:
            await run_in_threadpool(controller.control, ident, action, request.state.form.get("notes", ""))
        except (ValueError, RuntimeError, OSError) as error:
            path = '/runs/' + ident
            draft = controller.journal.save_form(path, request.state.form, error)
            return RedirectResponse(path + '?draft=' + draft, status_code=303)
        return RedirectResponse("/runs/" + ident + ("?saved=1" if action == "notes" else ""), status_code=303)

    def activity_values(folder):
        if not folder:
            return {"attempt": None, "activity": {"entries": [], "cursor": 0}, "token": "waiting"}
        attempt = controller.attempt(folder)
        activity = controller.activity(folder, attempt['result'])
        revisions = [str(path.stat().st_mtime_ns) if path.exists() else "0"
                     for path in [folder / "result.json"]]
        checks = ','.join(f"{item['generation']}-{item['check_id']}-{item['status']}-{item['exit_code']}" for item in attempt['validation'])
        token = ":".join([attempt["id"], str(activity["cursor"]), attempt["status"], attempt['phase'], checks,
                          str(int(attempt['validation_elapsed'] // 5)), str(attempt['coding_turns']),
                          str(attempt['repair_cycles']), attempt['task_info'].get('name', ''),
                          str(controller.journal.attempt(attempt["id"])["finished_at"]), *revisions])
        if attempt["status"] in {"complete", "failed", "interrupted", "blocked", "needs_cloud", "no_work"}:
            activity["phase"] = "Attempt " + attempt["status"].replace("_", " ")
        return {"attempt": attempt, "activity": activity, "token": token, "stderr": tail(folder / "stderr.log", 16000)[0]}

    async def stream(request, locate, run_id=''):
        previous = request.headers.get("last-event-id") or request.query_params.get("cursor", "")
        ticks = 0
        while not await request.is_disconnected():
            values = await run_in_threadpool(lambda: activity_values(locate()))
            if values['attempt']:
                live = values['attempt']['live']
            elif run_id:
                live = await run_in_threadpool(lambda: controller.run_state(controller.journal.run(run_id))['live'])
            else:
                live = False
            values['token'] += ':live=' + str(live)
            if values["token"] != previous:
                previous = values["token"]
                html = templates.get_template("activity.html").render(**values)
                task_html = templates.get_template("activity_task.html").render(**values)
                yield "id: " + previous + "\ndata: " + json.dumps({"html": html, "task_html": task_html, "run_live": live}) + "\n\n"
            elif ticks % 15 == 0:
                yield ": keepalive\n\n"
            ticks += 1
            await asyncio.sleep(1)

    @app.get("/runs/{ident}/events")
    async def batch_events(request: Request, ident: str, task: str = ''):
        work_folder(ident, task)
        return StreamingResponse(stream(request, lambda: work_folder(ident, task), ident), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"})

    @app.get('/runs/{ident}/agent-messages', response_class=HTMLResponse)
    def agent_messages(request: Request, ident: str, task: str = ''):
        folder = work_folder(ident, task)
        attempt = controller.attempt(folder) if folder else {}
        history = controller.conversation_activity(ident, attempt.get('id', ''), agents_only=True)
        return page(request, 'agent_messages.html', activity=history['activity'], unavailable=history['unavailable'])

    @app.get("/attempts/{ident}/files/{filename}")
    def download(ident: str, filename: str):
        folder = controller.attempt_path(ident)
        fixed = {"prompt.txt", "operator-instructions.txt", "events.jsonl", "stderr.log", "result.json"}
        validation_logs = {name for row in controller.journal.validation(ident)
                           for name in (row['log_path'], row['report_path']) if name}
        validation_logs |= {'validation-' + str(row['generation']) + '-' + row['check_id'] + '-child.log'
                            for row in controller.journal.validation(ident)}
        metadata_logs = {'metadata-docs.log', 'metadata-queue.log', 'metadata-diff.log'}
        if filename not in fixed | validation_logs | metadata_logs:
            raise ValueError("Unknown log file.")
        source = open_private(folder / filename)

        def chunks():
            try:
                while data := source.read(64 * 1024):
                    yield data
            finally:
                source.close()

        return StreamingResponse(chunks(), media_type="text/plain",
                                 headers={"Content-Disposition": f'attachment; filename="{filename}"'},
                                 background=BackgroundTask(source.close))

    @app.get("/workspace", response_class=HTMLResponse)
    def workspace(request: Request):
        outputs = []
        for args in [("status", "--short", "--branch"), ("diff", "--stat"), ("diff", "--cached", "--stat")]:
            with tempfile.TemporaryFile() as output:
                subprocess.run(["git", "-C", str(config.repo), *args], stdout=output, stderr=output, timeout=10, check=True)
                output.seek(0)
                data = output.read(16001)
            outputs.append({"command": "git " + " ".join(args), "text": data[:16000].decode(errors="replace"), "truncated": len(data) > 16000})
        return page(request, "workspace.html", nav="overview", outputs=outputs, repo=str(config.repo))

    return app


if __name__ == "__main__":
    import uvicorn
    configuration = load_config()
    uvicorn.run(create_app(configuration), host="127.0.0.1", port=configuration.port, proxy_headers=False,
                access_log=False, limit_concurrency=64, timeout_graceful_shutdown=5)

