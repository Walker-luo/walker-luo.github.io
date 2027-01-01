// This directory is excluded from Jekyll. Set GITHUB_CLIENT_ID and
// GITHUB_CLIENT_SECRET on the Worker, never in the browser bundle.
const SITE = 'https://walker-luo.github.io';
const OWNER = 113824257;
const REPO = 1520718064;
const PATH = '/repos/Walker-luo/walker-private-notes';

function respond(status, body = null) {
  return new Response(body, {
    status,
    headers: {
      'Access-Control-Allow-Origin': SITE,
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'private, no-store',
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      'Referrer-Policy': 'no-referrer',
      'Vary': 'Origin'
    }
  });
}

async function exchange(env, params) {
  const response = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'User-Agent': 'walker-notes-reader' },
    body: new URLSearchParams({
      client_id: env.GITHUB_CLIENT_ID,
      client_secret: env.GITHUB_CLIENT_SECRET,
      code: params.code,
      code_verifier: params.verifier,
      redirect_uri: SITE + params.path
    }),
    redirect: 'manual',
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) return null;
  const result = await response.json();
  return result.error ? null : result.access_token;
}

async function read(token) {
  async function github(path, accept = 'application/vnd.github+json') {
    return fetch('https://api.github.com' + path, {
      headers: { Authorization: 'Bearer ' + token, Accept: accept, 'User-Agent': 'walker-notes-reader' },
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000)
    });
  }

  const user = await github('/user');
  if (!user.ok || (await user.json()).id !== OWNER) return respond(403);
  const repo = await github(PATH);
  if (!repo.ok) return respond(403);
  const info = await repo.json();
  if (info.id !== REPO || info.owner?.id !== OWNER || info.private !== true) return respond(403);

  const note = await github(PATH + '/readme', 'application/vnd.github.html+json');
  if (!note.ok) return respond(502);
  // No cookies, API credentials or upstream headers cross the boundary.
  return respond(200, await note.text());
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/read' || url.search) return respond(404);
    if (request.headers.get('Origin') !== SITE) return respond(403);
    if (request.method === 'OPTIONS') return respond(204);
    if (request.method !== 'POST') return respond(405);
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return respond(503);
    if (request.headers.get('Content-Type') !== 'application/json') return respond(415);
    if (Number(request.headers.get('Content-Length')) > 2048) return respond(413);

    const data = await request.json().catch(() => null);
    if (!['/private/', '/en/private/'].includes(data?.path) ||
        typeof data.code !== 'string' || !/^[a-zA-Z0-9_-]{1,256}$/.test(data.code) ||
        typeof data.verifier !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(data.verifier)) {
      return respond(400);
    }
    try {
      const token = await exchange(env, data);
      if (!token) return respond(401);
      return await read(token);
    } catch {
      return respond(502);
    }
  }
};
