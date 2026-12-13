import type { IncomingMessage, ServerResponse } from 'http';
import { createCampusApp } from './createApp.ts';

const app = createCampusApp({ attachErrorHandler: true });

function normalizeVercelRequestUrl(req: IncomingMessage): void {
  const rawUrl = req.url || '/api';
  const parsed = new URL(rawUrl, 'http://localhost');
  const pathname = parsed.pathname;

  if (pathname === '/api/index' || pathname === '/api/index.ts') {
    const headerOriginal =
      (req.headers['x-vercel-original-url'] as string | undefined) ||
      (req.headers['x-forwarded-uri'] as string | undefined) ||
      (req.headers['x-rewrite-url'] as string | undefined);

    if (headerOriginal && headerOriginal.startsWith('/api') && !headerOriginal.startsWith('/api/index')) {
      req.url = headerOriginal;
      return;
    }

    const qPath = parsed.searchParams.get('path');
    if (qPath !== null) {
      parsed.searchParams.delete('path');
      const cleaned = qPath.replace(/^\/+/, '');
      const qs = parsed.searchParams.toString();
      req.url = `/api${cleaned ? `/${cleaned}` : ''}${qs ? `?${qs}` : ''}`;
      return;
    }
  }

  if (!pathname.startsWith('/api')) {
    req.url = `/api${pathname.startsWith('/') ? pathname : `/${pathname}`}${parsed.search}`;
  }
}

export default async function vercelHandler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  normalizeVercelRequestUrl(req);

  return new Promise<void>((resolve, reject) => {
    res.once('finish', () => resolve());
    res.once('close', () => resolve());
    app(req as unknown as Parameters<typeof app>[0], res as unknown as Parameters<typeof app>[1], (err?: unknown) => {
      if (err) {
        reject(err);
      } else if (!res.writableEnded) {
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: false, error: 'API endpoint not found.' }));
        resolve();
      } else {
        resolve();
      }
    });
  });
}
