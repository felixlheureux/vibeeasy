#!/usr/bin/env bash
set -euo pipefail
if [[ $EUID -eq 0 ]]; then
  echo 'Run as your normal VM user, not root.' >&2
  exit 1
fi
if [[ $# -gt 1 ]]; then
  echo 'Usage: bash runner-dashboard/install.sh [YOUR_TAILSCALE_LOGIN_EMAIL]' >&2
  exit 1
fi
repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)"
for command_name in python3 systemctl systemd-run tailscale codex git docker corepack; do
  command -v "$command_name" >/dev/null || { echo "Missing command: $command_name" >&2; exit 1; }
done
codex login status
docker info >/dev/null
git -C "$repo_dir" rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' >/dev/null
python3 -m venv "$repo_dir/runner-dashboard/.venv"
"$repo_dir/runner-dashboard/.venv/bin/python" -m pip install -r "$repo_dir/runner-dashboard/requirements.txt"
status_file="$(mktemp)"
trap 'rm -f "$status_file"' EXIT
tailscale status --json > "$status_file"
"$repo_dir/runner-dashboard/.venv/bin/python" - "$repo_dir" "${1:-}" "$status_file" "$PATH" <<'PY'
import json, pathlib, secrets, sys
repo, login, status_path, search_path = sys.argv[1:]
status = json.loads(pathlib.Path(status_path).read_text())
if status.get('BackendState') != 'Running':
    raise SystemExit('Connect this VM to Tailscale first.')
dns = status['Self']['DNSName'].rstrip('.')
if not dns.endswith('.ts.net'):
    raise SystemExit('Enable MagicDNS for this Tailscale machine first.')
config_dir = pathlib.Path.home() / '.config/vibeeasy-dashboard'
config_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
config_dir.chmod(0o700)
config_path = config_dir / 'config.json'
old = json.loads(config_path.read_text()) if config_path.exists() else {}
login = login or old.get('user') or status.get('User', {}).get(str(status['Self'].get('UserID')), {}).get('LoginName', '')
if not login.strip() or '\n' in login:
    raise SystemExit('Could not determine a user login (this VM may be tagged). Run: bash runner-dashboard/install.sh YOUR_TAILSCALE_LOGIN_EMAIL')
python = str(pathlib.Path(repo) / 'runner-dashboard/.venv/bin/python')
value = dict(repo=repo, user=login.strip(), origin='https://' + dns,
             csrf=old.get('csrf') or secrets.token_hex(32), python=python, port=8080)
config_path.write_text(json.dumps(value, indent=2) + '\n')
config_path.chmod(0o600)
def quote(value, command=False):
    value = value.replace('\\', '\\\\').replace('"', '\\"').replace('%', '%%')
    return '"' + (value.replace('$', '$$') if command else value) + '"'
unit = '[Unit]\nDescription=VibeEasy private runner dashboard\nAfter=network.target\n\n[Service]\nType=exec\n'
unit += 'WorkingDirectory=' + repo.replace('%', '%%') + '\n'
unit += 'Environment=' + quote('PATH=' + search_path) + '\n'
unit += 'ExecStart=' + quote(python, True) + ' ' + quote(str(pathlib.Path(repo) / 'runner-dashboard/app.py'), True) + '\n'
unit += 'Restart=on-failure\nRestartSec=3\nUMask=0077\n\n[Install]\nWantedBy=default.target\n'
units = pathlib.Path.home() / '.config/systemd/user'
units.mkdir(parents=True, exist_ok=True)
(units / 'vibeeasy-dashboard.service').write_text(unit)
print('Dashboard URL: ' + value['origin'])
print('Allowed Tailscale login: ' + value['user'])
PY
systemctl --user daemon-reload
systemctl --user enable --now vibeeasy-dashboard.service
systemctl --user restart vibeeasy-dashboard.service
printf '\nDashboard installed. To keep it available after logout/reboot:\n'
printf '  sudo loginctl enable-linger %q\n' "$(id -un)"
printf '\nCheck existing Serve routes before assigning HTTPS / to this dashboard:\n'
printf '  tailscale serve status\n'
printf '  sudo tailscale serve --bg http://127.0.0.1:8080\n'
