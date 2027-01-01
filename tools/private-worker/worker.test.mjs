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
