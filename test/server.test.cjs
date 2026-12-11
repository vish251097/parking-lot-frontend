const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { createFrontendServer } = require('../server.cjs');

async function listen(server, t) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

test('serves dashboard assets independently of the backend', async t => {
  const origin = await listen(createFrontendServer(), t);
  for (const [asset, type, expected] of [
    ['/', 'text/html', 'entry-form'],
    ['/index.html', 'text/html', 'entry-form'],
    ['/defects.html', 'text/html', 'PL-001'],
    ['/app.js', 'text/javascript', '/api/parking'],
    ['/styles.css', 'text/css', '.'],
  ]) {
    const response = await fetch(`${origin}${asset}?cache=1`);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('content-type').startsWith(type));
    assert.ok((await response.text()).includes(expected));
  }
  const head = await fetch(origin, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.ok(Number(head.headers.get('content-length')) > 0);
  assert.equal(await head.text(), '');
});

test('does not expose source files or proxy unrelated paths', async t => {
  const origin = await listen(createFrontendServer(), t);
  for (const route of ['/server.cjs', '/package.json', '/backend/pom.xml',
    '/%2e%2e/server.cjs', '/api/parking-other', '/missing']) {
    assert.equal((await fetch(`${origin}${route}`)).status, 404, route);
  }
  const response = await fetch(origin, { method: 'POST', body: 'data' });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get('allow'), 'GET, HEAD');
});

test('proxies entry, snapshot and checkout without changing API data or errors', async t => {
  const calls = [];
  const backendUrl = await listen(http.createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    calls.push({ method: request.method, url: request.url,
      contentType: request.headers['content-type'], body: Buffer.concat(chunks).toString() });
    const status = request.method === 'POST' ? 201 : request.url.endsWith('missing') ? 404
      : request.url.endsWith('duplicate') ? 409 : request.url.endsWith('invalid') ? 400 : 200;
    response.writeHead(status, { 'Content-Type': 'application/json', 'X-Parking-Test': 'forwarded' });
    response.end(JSON.stringify({ message: 'unchanged', fee: 40 }));
  }), t);
  const origin = await listen(createFrontendServer({ backendUrl }), t);
  for (const [method, route, body, status] of [
    ['GET', '/api/parking?view=all', undefined, 200],
    ['POST', '/api/parking/entries', '{"plate":"TN01AB1234"}', 201],
    ['DELETE', '/api/parking/entries/ticket-1', undefined, 200],
    ['DELETE', '/api/parking/entries/missing', undefined, 404],
    ['DELETE', '/api/parking/entries/duplicate', undefined, 409],
    ['DELETE', '/api/parking/entries/invalid', undefined, 400],
  ]) {
    const response = await fetch(`${origin}${route}`, {
      method, body, headers: { 'Content-Type': 'application/json' },
    });
    assert.equal(response.status, status);
    assert.equal(response.headers.get('x-parking-test'), 'forwarded');
    assert.deepEqual(await response.json(), { message: 'unchanged', fee: 40 });
    assert.deepEqual(calls.at(-1), { method, url: route, contentType: 'application/json', body: body || '' });
  }
});

test('returns a readable API error when backend is unavailable', async t => {
  const backend = http.createServer();
  backend.listen(0, '127.0.0.1');
  await once(backend, 'listening');
  const port = backend.address().port;
  await new Promise(resolve => backend.close(resolve));
  const origin = await listen(createFrontendServer({ backendUrl: `http://127.0.0.1:${port}` }), t);
  const response = await fetch(`${origin}/api/parking`);
  assert.equal(response.status, 502);
  assert.match((await response.json()).message, /unavailable/);
  assert.equal((await fetch(origin)).status, 200);
});

test('rejects backend settings that are not HTTP origins', () => {
  for (const backendUrl of ['file:///etc/passwd', 'http://localhost:8085/path',
    'http://localhost:8085?query=1', 'http://user:password@localhost:8085']) {
    assert.throws(() => createFrontendServer({ backendUrl }), /HTTP\(S\) origin/);
  }
});
