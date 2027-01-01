(() => {
  'use strict';

  const gate = document.querySelector('#gate');
  const reader = document.querySelector('#reader');
  const article = reader.querySelector('article');
  const login = document.querySelector('#login');
  const { client, worker } = document.currentScript.dataset;
  const message = gate.querySelector('[role=alert]');
  const label = login.textContent;
  const text = (zh, en) => document.documentElement.lang === 'en' ? en : zh;
  const origin = 'https://walker-luo.github.io';
  const path = location.pathname;
  const pending = 'private-notes-oauth';
  const failed = text('登录未完成，请重试。', 'Sign-in did not complete. Please try again.');
  const denied = text('请确认使用 Walker-luo 登录，且应用已获笔记仓库的读取权限。', 'Sign in as Walker-luo and check that the app can read the notes repository.');
  const params = new URLSearchParams(location.search);
  const callback = params.has('code') || params.has('error');
  if (callback) history.replaceState(null, '', path);

  if (window.top !== window || location.origin !== origin) {
    message.textContent = text('请直接在 walker-luo.github.io 打开此页。', 'Open this page directly on walker-luo.github.io.');
    return;
  }
  if (!client || !worker) {
    message.textContent = text('登录服务尚未配置。', 'Sign-in is not configured yet.');
    return;
  }

  // Rebuild only basic Markdown elements. Never attach API HTML, URLs or attributes.
  function render(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const source = template.content.querySelector('article');
    if (!source) throw new Error('Unexpected README format');
    const allowed = new Set('p h1 h2 h3 h4 h5 h6 ol ul li em strong del blockquote code pre br hr table thead tbody tr th td'.split(' '));
    function copy(parent, target) {
      for (const node of parent.childNodes) {
        if (node.nodeType === Node.TEXT_NODE) {
          target.append(node.data);
        } else if (allowed.has(node.localName)) {
          const child = document.createElement(node.localName);
          copy(node, child);
          target.append(child);
        } else if (node.localName === 'img') {
          target.append(node.alt || text('[图片]', '[image]'));
        } else if (['div', 'span', 'a', 'section'].includes(node.localName)) {
          copy(node, target);
        }
      }
    }
    copy(source, article);
  }

  let request;
  let timer;
  function lock() {
    request?.abort();
    request = null;
    clearTimeout(timer);
    article.replaceChildren();
    reader.hidden = true;
    gate.hidden = false;
    message.textContent = '';
    login.disabled = false;
    login.textContent = label;
  }

  function resetTimer() {
    if (reader.hidden) return;
    clearTimeout(timer);
    timer = setTimeout(lock, 10 * 60 * 1000);
  }

  function base64url(bytes) {
    return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  }

  async function signIn() {
    login.disabled = true;
    message.textContent = '';
    try {
      const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
      const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
      sessionStorage.setItem(pending, JSON.stringify({ state, verifier, path, time: Date.now() }));
      const url = new URL('https://github.com/login/oauth/authorize');
      url.search = new URLSearchParams({
        client_id: client, redirect_uri: origin + path, state,
        code_challenge: base64url(new Uint8Array(digest)), code_challenge_method: 'S256'
      });
      location.assign(url);
    } catch {
      lock();
      message.textContent = failed;
    }
  }

  async function finish() {
    const controller = new AbortController();
    request = controller;
    login.disabled = true;
    login.textContent = text('正在验证…', 'Verifying…');
    const timeout = setTimeout(() => controller.abort(), 45000);
    try {
      const flow = JSON.parse(sessionStorage.getItem(pending));
      sessionStorage.removeItem(pending);
      if (!flow || flow.path !== path || flow.state !== params.get('state') ||
          Date.now() - flow.time > 600000 || params.has('error') || !params.get('code')) {
        throw new Error(failed);
      }
      const response = await fetch(worker + '/read', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: params.get('code'), verifier: flow.verifier, path }),
        credentials: 'omit', cache: 'no-store', redirect: 'error',
        referrerPolicy: 'no-referrer', signal: controller.signal
      });
      if (!response.ok) throw new Error(response.status === 403 ? denied : failed);
      const html = await response.text();
      if (request !== controller) return;
      render(html);
      gate.hidden = true;
      reader.hidden = false;
      article.focus();
      resetTimer();
    } catch (error) {
      if (request !== controller) return;
      lock();
      message.textContent = error.message === denied ? denied : failed;
    } finally {
      clearTimeout(timeout);
      if (request === controller) request = null;
    }
  }

  login.addEventListener('click', signIn);
  document.querySelector('#lock').addEventListener('click', () => {
    lock();
    login.focus();
  });
  window.addEventListener('pagehide', lock);
  for (const event of ['pointerdown', 'keydown', 'scroll']) {
    window.addEventListener(event, resetTimer, { passive: true, capture: true });
  }
  lock();
  if (callback) finish();
})();
