// This directory is excluded from Jekyll. Set GITHUB_CLIENT_ID and
// GITHUB_CLIENT_SECRET on the Worker, never in the browser bundle.
const SITE = 'https://walker-luo.github.io';
const OWNER = 113824257;
const REPO = 1520718064;
const PATH = '/repos/Walker-luo/walker-private-notes';

function respond(status, body = null) {
  const json = body !== null && typeof body === 'object';
  if (json) body = JSON.stringify(body);
  return new Response(body, {
    status,
    headers: {
      'Access-Control-Allow-Origin': SITE,
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'private, no-store',
      'Content-Type': json ? 'application/json' : 'text/plain; charset=utf-8',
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

const encoder = new TextEncoder();
const SHA = /^[a-f0-9]{40}$/;
const MAX_BYTES = 1024 * 1024;
const FILE = PATH + '/contents/README.md';

function encode(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function decode(value) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}

// A short-lived, opaque handle for this Worker. The key never leaves Cloudflare.
async function sessionKey(env) {
  return crypto.subtle.importKey('raw', decode(env.SESSION_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function issue(env, token) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = encoder.encode(JSON.stringify({ token, expires: Date.now() + 10 * 60_000 }));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await sessionKey(env), body);
  return encode(iv) + encode(new Uint8Array(cipher));
}

async function resume(env, handle) {
  if (typeof handle !== 'string' || handle.length > 4096) return null;
  try {
    const bytes = decode(handle);
    const body = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, 12) }, await sessionKey(env), bytes.slice(12)
    );
    const data = JSON.parse(new TextDecoder().decode(body));
    return data.expires > Date.now() ? data.token : null;
  } catch {
    return null;
  }
}

async function notes(env, token, route, data) {
  async function github(path, init = {}) {
    return fetch('https://api.github.com' + path, {
      headers: {
        Authorization: 'Bearer ' + token, 'User-Agent': 'walker-notes-reader',
        Accept: init.accept || 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      method: init.method || 'GET', body: init.body,
      redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(10000)
    });
  }

  const user = await github('/user');
  if (user.status === 401) return respond(401);
  if (!user.ok || (await user.json()).id !== OWNER) return respond(403);
  const repo = await github(PATH);
  if (!repo.ok) return respond(403);
  const info = await repo.json();
  if (info.id !== REPO || info.owner?.id !== OWNER || info.private !== true) return respond(403);

  // Keep older cached readers working while the new page rolls out.
  if (route === '/read') {
    const note = await github(PATH + '/readme', { accept: 'application/vnd.github.html+json' });
    return note.ok ? respond(200, await note.text()) : respond(502);
  }

  if (route === '/renew') return respond(200, { session: await issue(env, token) });
  if (route === '/save') {
    if (typeof data.text !== 'string' || typeof data.sha !== 'string' || !SHA.test(data.sha)) return respond(400);
    const bytes = encoder.encode(data.text);
    if (bytes.length > MAX_BYTES) return respond(413);
    // GitHub checks the previous blob SHA atomically. Never retry with a newer SHA.
    const result = await github(FILE, {
      method: 'PUT',
      body: JSON.stringify({ message: 'docs: update private notes', sha: data.sha, content: encode(bytes) })
    });
    if (result.status === 409 || result.status === 422) return respond(409);
    if ([403, 404].includes(result.status)) return respond(403);
    if (!result.ok) return respond(502);
    const sha = (await result.json()).content?.sha;
    if (!SHA.test(sha)) return respond(502);
    return respond(200, { sha, session: await issue(env, token) });
  }

  const note = await github(FILE);
  if (!note.ok) return respond(502);
  const file = await note.json();
  if (file.size > MAX_BYTES) return respond(413);
  if (file.type !== 'file' || file.encoding !== 'base64' || !SHA.test(file.sha)) return respond(502);
  const text = new TextDecoder('utf-8', { fatal: true }).decode(decode(file.content));
  return respond(200, {
    text, sha: file.sha, session: await issue(env, token), draftKey: env.DRAFT_KEY
  });
}

export default {
  async fetch(request, env) {
    const { pathname: route, search } = new URL(request.url);
    if (!['/read', '/open', '/save', '/renew', '/latest'].includes(route) || search) return respond(404);
    if (request.headers.get('Origin') !== SITE) return respond(403);
    if (request.method === 'OPTIONS') return respond(204);
    if (request.method !== 'POST') return respond(405);
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return respond(503);
    if (route !== '/read' && (!env.SESSION_KEY || !env.DRAFT_KEY)) return respond(503);
    if (request.headers.get('Content-Type') !== 'application/json') return respond(415);
    const limit = route === '/save' ? 6 * MAX_BYTES + 8192 : 8192;
    if (Number(request.headers.get('Content-Length')) > limit) return respond(413);

    const data = await request.json().catch(() => null);
    if (!data) return respond(400);
    try {
      let token;
      if (route === '/open' || route === '/read') {
        if (!['/private/', '/en/private/'].includes(data.path) ||
            typeof data.code !== 'string' || !/^[a-zA-Z0-9_-]{1,256}$/.test(data.code) ||
            typeof data.verifier !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(data.verifier)) {
          return respond(400);
        }
        token = await exchange(env, data);
      } else {
        token = await resume(env, data.session);
      }
      if (!token) return respond(401);
      return await notes(env, token, route, data);
    } catch {
      return respond(502);
    }
  }
};
