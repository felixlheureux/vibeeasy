import { Hono } from 'hono';
import { VibeEasyError } from '../errors.js';
import type { AppBindings, AppContext } from '../http/context.js';
import type { HeadlessIdeService } from './service.js';

const MAX_FILE_BYTES = 1024 * 1024;

function validationFailed(): never {
  throw new VibeEasyError('request.validation_failed');
}

function filePath(c: AppContext): string {
  return c.req.query('path')?.trim() || validationFailed();
}

async function boundedBody(request: Request): Promise<Uint8Array> {
  const length = request.headers.get('Content-Length');
  if (length && Number(length) > MAX_FILE_BYTES) validationFailed();
  if (!request.body) return new Uint8Array(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_FILE_BYTES) validationFailed();
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export function createIdeHttp(
  withIde: <T>(
    c: AppContext,
    action: (
      service: HeadlessIdeService,
      actor: { userId: string },
    ) => Promise<T>,
  ) => Promise<T>,
) {
  const app = new Hono<AppBindings>();

  app.get('/:appId/workspace', async (c) => {
    const result = await withIde(c, (service, actor) =>
      service.state(actor, c.req.param('appId')),
    );
    return c.json(result);
  });

  app.post('/:appId/workspace/ensure', async (c) => {
    if (!c.req.header('Idempotency-Key')) validationFailed();
    const result = await withIde(c, (service, actor) =>
      service.ensure(actor, c.req.param('appId')),
    );
    return c.json(result);
  });

  app.post('/:appId/workspace/exec', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      !('argv' in body) ||
      !Array.isArray(body.argv) ||
      body.argv.length === 0 ||
      body.argv.some((arg) => typeof arg !== 'string') ||
      'cwd' in body
    )
      validationFailed();

    const result = await withIde(c, (service, actor) =>
      service.exec(
        actor,
        c.req.param('appId'),
        body.argv as [string, ...string[]],
      ),
    );
    return c.json(result);
  });

  app.post('/:appId/workspace/checkpoint', async (c) => {
    const body: unknown = await c.req.json().catch(() => null);
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      ('message' in body &&
        (typeof body.message !== 'string' ||
          body.message.length > 500))
    )
      validationFailed();

    await withIde(c, (service, actor) =>
      service.checkpoint(
        actor,
        c.req.param('appId'),
        'message' in body ? (body.message as string) : undefined,
      ),
    );
    return c.json({ checkpointed: true });
  });

  app.get('/:appId/workspace/files', async (c) => {
    const bytes = await withIde(c, (service, actor) =>
      service.readFile(actor, c.req.param('appId'), filePath(c)),
    );
    if (bytes.byteLength > MAX_FILE_BYTES) validationFailed();

    return new Response(new Uint8Array(bytes).buffer, {
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  });

  app.put('/:appId/workspace/files', async (c) => {
    const path = filePath(c);
    const bytes = await boundedBody(c.req.raw);
    await withIde(c, (service, actor) =>
      service.writeFile(actor, c.req.param('appId'), path, bytes),
    );
    return c.body(null, 204);
  });

  app.get('/:appId/workspace/files/list', async (c) => {
    const files = await withIde(c, (service, actor) =>
      service.listFiles(
        actor,
        c.req.param('appId'),
        c.req.query('path'),
      ),
    );
    return c.json({ files });
  });

  app.get('/:appId/workspace/logs', async (c) => {
    const { process_id: _processId, ...logs } = await withIde(
      c,
      (service, actor) => service.logs(actor, c.req.param('appId')),
    );
    return c.json(logs);
  });

  app.get('/:appId/workspace/processes', async (c) => {
    const processes = await withIde(c, (service, actor) =>
      service.processes(actor, c.req.param('appId')),
    );
    return c.json({
      processes: processes.map(({ state, command, cwd }) => ({
        state,
        command,
        cwd,
      })),
    });
  });

  return app;
}
