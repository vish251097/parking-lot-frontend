const http = require('node:http');
const https = require('node:https');
const { readFile } = require('node:fs/promises');
const path = require('node:path');

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/defects.html', ['defects.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
]);

function createFrontendServer({ backendUrl = 'http://127.0.0.1:8085' } = {}) {
  const backend = new URL(backendUrl);
  if (!['http:', 'https:'].includes(backend.protocol) || backend.pathname !== '/'
      || backend.search || backend.hash || backend.username || backend.password) {
    throw new Error('BACKEND_URL must be an HTTP(S) origin, such as http://127.0.0.1:8085.');
  }

  return http.createServer(async (request, response) => {
    const pathname = request.url.split('?')[0];
    if (pathname === '/api/parking' || pathname.startsWith('/api/parking/')) {
      // Forward the original path and body; never take the upstream host from the request.
      const upstream = (backend.protocol === 'https:' ? https : http).request({
        protocol: backend.protocol,
        hostname: backend.hostname.replace(/^\[|\]$/g, ''),
        port: backend.port || undefined,
        path: request.url,
        method: request.method,
        headers: { ...request.headers, host: backend.host, connection: 'close' },
      }, result => {
        response.writeHead(result.statusCode, result.headers);
        result.on('error', () => response.destroy());
        result.pipe(response);
      });
      upstream.setTimeout(10000, () => upstream.destroy(new Error('Backend timeout')));
      upstream.on('error', () => {
        if (response.headersSent) return response.destroy();
        response.writeHead(502, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ message: 'Parking API is unavailable. Start the backend and try again.' }));
      });
      request.on('aborted', () => upstream.destroy());
      request.pipe(upstream);
      return;
    }

    const asset = assets.get(pathname);
    if (!asset) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }
    try {
      const content = await readFile(path.join(__dirname, 'public', asset[0]));
      response.writeHead(200, { 'Content-Type': asset[1], 'Content-Length': content.length });
      response.end(request.method === 'HEAD' ? undefined : content);
    } catch {
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Unable to load dashboard asset');
    }
  });
}

if (require.main === module) {
  const server = createFrontendServer({ backendUrl: process.env.BACKEND_URL });
  const port = process.env.PORT || 3000;
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => {
    console.log(`Parking dashboard: http://127.0.0.1:${port}`);
  });
}

module.exports = { createFrontendServer };
