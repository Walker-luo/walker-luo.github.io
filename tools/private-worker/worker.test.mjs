import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

const origin = 'https://walker-luo.github.io';
const env = { GITHUB_CLIENT_ID: 'test-client', GITHUB_CLIENT_SECRET: 'test-secret' };
const body = { code: 'test-code', verifier: 'a'.repeat(43), path: '/private/' };
const repo = { private: true, owner: { id: 113824257 }, id: 1520718064 };

function request(data = body, site = origin, method = 'POST') {
  return new Request('https://example.org/read', {
    method, headers: { Origin: site, 'Content-Type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(data) : undefined
  });
}

test('require the correct origin, method, callback path, verifier and credentials', async () => {
  for (const [req, status] of [
    [request(body, 'https://example.org'), 403], [request(body, origin, 'OPTIONS'), 204],
    [request(body, origin, 'GET'), 405], [request({ ...body, path: '//example.org' }), 400],
    [request({ ...body, verifier: 'invalid' }), 400], [request(null), 400]
  ]) {
    const response = await worker.fetch(req, env);
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  }
  assert.equal((await worker.fetch(request(), {})).status, 503);
});

for (const [name, overrides, status, count] of [
  ['invalid authorization code', { error: 'bad_verification_code' }, 401, 1],
  ['different account', { user: 1 }, 403, 2],
  ['public repository', { private: false }, 403, 3],
  ['transferred repository', { owner: { id: 1 } }, 403, 3],
  ['replacement repository', { id: 2 }, 403, 3],
  ['owner', {}, 200, 4]
]) {
  test(name, async (t) => {
    const mock = t.mock.method(globalThis, 'fetch', async (url, init) => {
      assert.equal(init.redirect, 'manual');
      if (url === 'https://github.com/login/oauth/access_token') {
        assert.equal(init.body.get('client_secret'), env.GITHUB_CLIENT_SECRET);
        assert.equal(init.body.get('code_verifier'), body.verifier);
        assert.equal(init.body.get('redirect_uri'), origin + body.path);
        return Response.json({ access_token: 'test-access', error: overrides.error });
      }
      assert.equal(init.headers.Authorization, 'Bearer test-access');
      if (url === 'https://api.github.com/user') return Response.json({ id: overrides.user ?? repo.owner.id });
      const base = 'https://api.github.com/repos/Walker-luo/walker-private-notes';
      if (url === base) return Response.json({ ...repo, ...overrides });
      assert.equal(url, base + '/readme');
      return new Response('<article>sample</article>', { headers: { 'Set-Cookie': 'private' } });
    });
    const response = await worker.fetch(request(), env);
    assert.equal(response.status, status);
    assert.equal(mock.mock.callCount(), count);
    assert.equal(await response.text(), status === 200 ? '<article>sample</article>' : '');
    assert.equal(response.headers.has('Set-Cookie'), false);
    assert.match(response.headers.get('Cache-Control'), /no-store/);
  });
}

const keys = {
  ...env, SESSION_KEY: btoa('s'.repeat(32)), DRAFT_KEY: btoa('d'.repeat(32))
};
const sha = 'c'.repeat(40);
const text = '第一行 🌱\n\n# 标题\n';

async function call(route, data) {
  const req = request(data);
  return worker.fetch(new Request('https://example.org/' + route, req), keys);
}

function mockEditor(t) {
  const state = { puts: [], repo, user: repo.owner.id };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.startsWith('https://github.com/login/oauth/')) return Response.json({ access_token: 'private-token' });
    assert.equal(options.headers.Authorization, 'Bearer private-token');
    if (url.endsWith('/user')) return Response.json({ id: state.user });
    if (url.endsWith('/walker-private-notes')) return Response.json(state.repo);
    assert.equal(url, 'https://api.github.com/repos/Walker-luo/walker-private-notes/contents/README.md');
    if (options.method === 'GET') return Response.json({
      type: 'file', sha, encoding: 'base64', content: Buffer.from(text).toString('base64')
    });
    assert.equal(options.method, 'PUT');
    const put = JSON.parse(options.body);
    state.puts.push(put);
    if (put.sha !== sha) return new Response(null, { status: 409 });
    return Response.json({ content: { sha: 'd'.repeat(40) } });
  });
  return state;
}

test('read, renew and save UTF-8 to README only, without exposing GitHub credentials', async t => {
  const state = mockEditor(t);
  const opened = await (await call('open', body)).json();
  assert.equal(opened.text, text);
  assert.ok(!JSON.stringify(opened).includes('private-token'));
  const { session } = await (await call('renew', { session: opened.session })).json();
  const update = text.repeat(1500);
  const saved = await call('save', { session, sha, text: update, path: 'other.md', branch: 'other' });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).sha, 'd'.repeat(40));
  assert.deepEqual(state.puts, [{ message: 'docs: update private notes', sha, content: Buffer.from(update).toString('base64') }]);
});

test('reject missing, changed or expired sessions and validate repository on each write', async t => {
  const state = mockEditor(t);
  const { session } = await (await call('open', body)).json();
  const save = data => call('save', { session, sha, text, ...data });
  assert.equal((await save({session: ''})).status, 401);
  assert.equal((await save({session: session.slice(0, 18) + '!' + session.slice(19)})).status, 401);
  assert.equal((await save({sha: null})).status, 400);
  assert.equal((await save({text: '字'.repeat(360000)})).status, 413);
  state.user = 1;
  assert.equal((await save()).status, 403);
  state.user = repo.owner.id;
  state.repo = { ...repo, private: false };
  assert.equal((await save()).status, 403);
  state.repo = repo;
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 600001);
  assert.equal((await save()).status, 401);
  assert.equal(state.puts.length, 0);
});

test('preserve the caller revision on conflicts and never overwrite automatically', async t => {
  const state = mockEditor(t);
  const { session } = await (await call('open', body)).json();
  const saved = await call('save', { session, sha: 'f'.repeat(40), text });
  assert.equal(saved.status, 409);
  const latest = await (await call('latest', {session})).json();
  assert.equal(latest.sha, sha);
  assert.equal(state.puts.length, 1);
});
