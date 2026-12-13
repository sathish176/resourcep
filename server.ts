import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { attachApiErrorHandler, createCampusApp } from './src/server/createApp.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseCliArgs(argv: string[]): { port?: number; host?: string } {
  let port: number | undefined;
  let host: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if ((arg === '--port' || arg === '-p') && argv[i + 1]) {
      const n = Number(argv[i + 1]);
      if (Number.isFinite(n) && n > 0) port = n;
      i++;
    } else if (arg.startsWith('--port=')) {
      const n = Number(arg.slice('--port='.length));
      if (Number.isFinite(n) && n > 0) port = n;
    } else if ((arg === '--host' || arg === '-H') && argv[i + 1]) {
      host = argv[i + 1];
      i++;
    } else if (arg.startsWith('--host=')) {
      host = arg.slice('--host='.length);
    }
  }
  return { port, host };
}

async function startServer() {
  const app = createCampusApp({ attachErrorHandler: false });
  const server = http.createServer(app);

  const isTsxRuntime = process.execArgv.some((arg) => arg.includes('tsx'));
  const isDevLifecycle = process.env.npm_lifecycle_event === 'dev';
  const distDir = path.resolve(__dirname, 'dist');
  const indexHtmlPath = path.join(distDir, 'index.html');
  const useViteMiddleware = (isDevLifecycle || isTsxRuntime) && process.env.NODE_ENV !== 'production';

  if (useViteMiddleware) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr =
      process.env.DISABLE_HMR === 'true' || Boolean(process.env.NG_ALLOWED_HOSTS) || Boolean(process.env.K_SERVICE);
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexHtmlPath)) {
        return res.sendFile(indexHtmlPath);
      }
      return res
        .status(503)
        .send('Application build not found. Please run "npm run build" before starting in production mode.');
    });
  }

  attachApiErrorHandler(app);

  const cli = parseCliArgs(process.argv.slice(2));
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT) || 3000;
  const resolvedEnvPort = envPort && envPort !== nginxPort ? envPort : defaultAppPort;
  const port = cli.port || resolvedEnvPort;
  const host = cli.host || '0.0.0.0';

  server.on('error', (err: NodeJS.ErrnoException) => {
    console.error(`[RE:SOURCE] HTTP server error on ${host}:${port}:`, err.message);
    if (err.code === 'EADDRINUSE' || err.code === 'EACCES') {
      process.exit(1);
    }
  });

  server.listen(port, host, () => {
    console.log(`RE:SOURCE PSG iTech server running on http://${host}:${port}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('[RE:SOURCE] Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[RE:SOURCE] Uncaught exception:', err);
});

startServer().catch((err) => {
  console.error('[RE:SOURCE] Fatal server startup error:', err);
  process.exit(1);
});
