import type { Plugin, Connect } from 'vite';
import { loadEnv } from 'vite';

function readBody(req: Connect.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Local-dev stand-in for Vercel /api/certificate.
 */
export function certificateApiPlugin(): Plugin {
  return {
    name: 'certificate-api-dev',
    configResolved(config) {
      const env = loadEnv(config.mode, process.cwd(), '');
      process.env.VITE_SUPABASE_URL ||= env.VITE_SUPABASE_URL || env.SUPABASE_URL;
      process.env.VITE_SUPABASE_ANON_KEY ||=
        env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY;
      process.env.SUPABASE_URL ||= env.SUPABASE_URL || env.VITE_SUPABASE_URL;
      process.env.SUPABASE_ANON_KEY ||=
        env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY;
      process.env.RESEND_API_KEY ||= env.RESEND_API_KEY;
      process.env.RESEND_FROM_EMAIL ||= env.RESEND_FROM_EMAIL || env.RESEND_FROM;
      process.env.RESEND_FROM ||= env.RESEND_FROM || env.RESEND_FROM_EMAIL;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = (req.url || '').split('?')[0];
        if (url !== '/api/certificate') return next();

        try {
          const { default: handler } = await import('./api/certificate');

          const raw = req.method === 'POST' ? await readBody(req) : '{}';
          let body: unknown = {};
          try {
            body = raw ? JSON.parse(raw) : {};
          } catch {
            body = {};
          }

          const fakeReq = {
            method: req.method,
            headers: req.headers,
            body,
            query: {},
          };

          const fakeRes = {
            statusCode: 200,
            headers: {} as Record<string, string>,
            setHeader(key: string, value: string) {
              this.headers[key] = value;
              res.setHeader(key, value);
            },
            status(code: number) {
              this.statusCode = code;
              return this;
            },
            json(payload: unknown) {
              res.statusCode = this.statusCode;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(payload));
              return this;
            },
            end(payload?: string) {
              res.statusCode = this.statusCode;
              res.end(payload);
              return this;
            },
          };

          await handler(fakeReq as never, fakeRes as never);
        } catch (error) {
          console.error('[certificate-api-dev]', error);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              success: false,
              error: error instanceof Error ? error.message : 'Local certificate API error',
            })
          );
        }
      });
    },
  };
}
