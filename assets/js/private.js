(() => {
  'use strict';

  const gate = document.querySelector('#gate');
  const reader = document.querySelector('#reader');
  const article = reader.querySelector('article');
  const form = gate.querySelector('form');
  const input = form.querySelector('input');
  const submit = form.querySelector('button');
  const message = form.querySelector('[role=alert]');
  const label = submit.textContent;
  const text = (zh, en) => document.documentElement.lang === 'en' ? en : zh;
  const origin = 'https://walker-luo.github.io';
  const denied = text('无法读取。请检查账号、令牌有效期和仓库只读权限。', 'Access denied. Check your account, token expiry and repository permissions.');
  const failed = text('无法连接 GitHub，请稍后重试。', 'Could not reach GitHub. Try again later.');

  if (window.top !== window || location.origin !== origin) {
    message.textContent = text('请直接在 walker-luo.github.io 打开此页。', 'Open this page directly on walker-luo.github.io.');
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

  async function readNote(token, signal) {
    async function get(path, format = 'json') {
      const response = await fetch('https://api.github.com' + path, {
        headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.' + format },
        credentials: 'omit', cache: 'no-store', redirect: 'error',
        referrerPolicy: 'no-referrer', signal
      });
      if (!response.ok) throw new Error(response.status >= 500 ? failed : denied);
      return format === 'json' ? response.json() : response.text();
    }

    // GitHub enforces access through the private repository's own permissions.
    const repo = '/repos/Walker-luo/walker-private-notes';
    const owner = 113824257;
    if ((await get('/user')).id !== owner) throw new Error(denied);
    const info = await get(repo);
    if (info.id !== 1520718064 || info.owner.id !== owner || !info.private) throw new Error(denied);
    return get(repo + '/readme', 'html+json');
  }

  let request;
  let timer;
  function ready() {
    input.disabled = submit.disabled = false;
    submit.textContent = label;
  }
  function lock() {
    request?.abort();
    request = null;
    clearTimeout(timer);
    article.replaceChildren();
    reader.hidden = true;
    gate.hidden = false;
    input.value = '';
    message.textContent = '';
    ready();
  }
  function resetTimer() {
    if (reader.hidden) return;
    clearTimeout(timer);
    timer = setTimeout(lock, 10 * 60 * 1000);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (request) return;
    if (!/^github_pat_[a-zA-Z0-9_]+$/.test(input.value.trim())) {
      input.value = '';
      message.textContent = text('请使用 github_pat_ 开头的细粒度令牌。', 'Use a fine-grained token starting with github_pat_.');
      return;
    }
    const controller = new AbortController();
    request = controller;
    message.textContent = '';
    input.disabled = submit.disabled = true;
    submit.textContent = text('正在验证…', 'Verifying…');
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const note = readNote(input.value.trim(), controller.signal);
      input.value = '';
      const html = await note;
      if (request !== controller) return;
      if (controller.signal.aborted) throw new Error(failed);
      render(html);
      gate.hidden = true;
      reader.hidden = false;
      article.focus();
      resetTimer();
    } catch (error) {
      if (request !== controller) return;
      article.replaceChildren();
      message.textContent = error.message === denied ? denied : failed;
    } finally {
      clearTimeout(timeout);
      if (request === controller) {
        request = null;
        ready();
      }
    }
  });

  document.querySelector('#lock').addEventListener('click', () => {
    lock();
    input.focus();
  });
  window.addEventListener('pagehide', lock);
  for (const event of ['pointerdown', 'keydown', 'scroll']) {
    window.addEventListener(event, resetTimer, { passive: true, capture: true });
  }
  lock();
})();
