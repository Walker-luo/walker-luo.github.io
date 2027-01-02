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
  function render(markdown) {
    article.replaceChildren();
    const template = document.createElement('template');
    if (typeof marked === 'undefined') {
      const pre = document.createElement('pre');
      pre.textContent = markdown;
      article.append(pre);
      return;
    }
    template.innerHTML = marked.parse(markdown);
    const source = template.content;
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

  const byId = id => document.getElementById(id);
  const input = byId('markdown');
  const status = byId('status');
  const conflict = byId('conflict');
  const draftName = 'walker-notes-draft';
  let note;
  let editing = false;
  let preview = false;
  let saving = false;
  let renewal;
  let request;
  let timer;
  function lock() {
    request?.abort();
    request = null;
    clearTimeout(timer);
    clearInterval(renewal);
    note = null;
    editing = preview = saving = false;
    input.value = '';
    input.disabled = false;
    conflict.querySelector('pre').textContent = '';
    conflict.hidden = true;
    conflict.open = false;
    status.textContent = '';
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
      const data = await post('/open', { code: params.get('code'), verifier: flow.verifier, path }, controller.signal);
      const key = await crypto.subtle.importKey('raw', decode(data.draftKey), 'AES-GCM', false, ['encrypt', 'decrypt']);
      if (request !== controller) return;
      note = { key, session: data.session, sha: data.sha, text: data.text, revision: 0 };
      gate.hidden = true;
      reader.hidden = false;
      show();
      article.focus();
      resetTimer();
      renewal = setInterval(renew, 5 * 60_000);
      await restore(note);
    } catch (error) {
      if (request !== controller) return;
      lock();
      message.textContent = error.status === 403 ? denied : failed;
    } finally {
      clearTimeout(timeout);
      if (request === controller) request = null;
    }
  }

  async function post(route, body, signal = AbortSignal.timeout(40_000)) {
    const response = await fetch(worker + route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), credentials: 'omit', cache: 'no-store',
      redirect: 'error', referrerPolicy: 'no-referrer', signal
    });
    if (!response.ok) throw Object.assign(new Error(), { status: response.status });
    return response.json();
  }

  async function renew() {
    const current = note;
    if (!current || saving) return;
    try {
      const data = await post('/renew', { session: current.session });
      if (current === note) current.session = data.session;
    } catch (error) {
      if (current === note && [401, 403].includes(error.status)) lock();
    }
  }

  function report(value = '', error = false) {
    status.classList.toggle('error', error);
    status.textContent = value;
  }

  function changed() {
    return editing && input.value !== note.text;
  }

  function show() {
    byId('heading').hidden = byId('edit').hidden = editing;
    byId('preview').hidden = byId('cancel').hidden = byId('save').hidden = !editing;
    byId('preview').textContent = preview ? text('继续编辑', 'Edit') : text('预览', 'Preview');
    byId('editor').hidden = !editing || preview;
    article.hidden = editing && !preview;
    if (!article.hidden) {
      const markdown = editing ? input.value : note.text;
      try {
        render(markdown);
      } catch {
        article.textContent = markdown;
        report(text('预览失败，已显示原文。', 'Preview unavailable. Showing the source.'), true);
      }
    }
    byId('preview').disabled = byId('cancel').disabled = byId('lock').disabled = input.disabled = saving;
    byId('save').disabled = saving || !changed() || !conflict.hidden;
  }

  function decode(value) {
    return Uint8Array.from(atob(value), c => c.charCodeAt(0));
  }

  function encode(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
  }

  function forgetDraft() {
    note.revision++;
    sessionStorage.removeItem(draftName);
  }

  // Only ciphertext survives a lock. The separate decryption key is returned
  // after an authenticated read, and is never written to browser storage.
  async function storeDraft() {
    const current = note;
    if (!changed()) {
      forgetDraft();
      return true;
    }
    const revision = ++current.revision;
    try {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const value = JSON.stringify({ sha: current.base || current.sha, text: input.value });
      const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, current.key, new TextEncoder().encode(value));
      if (current !== note || revision !== current.revision) return false;
      sessionStorage.setItem(draftName, encode(iv) + encode(new Uint8Array(encrypted)));
      return true;
    } catch {
      if (note === current) report(text('草稿暂存失败，请先保存或复制文本。', 'Draft unavailable. Save or copy your text before leaving.'), true);
      return false;
    }
  }

  function compare(base) {
    note.base = base;
    conflict.hidden = false;
    conflict.querySelector('pre').textContent = note.text;
    report(text('其他设备已更新笔记。请对照最新版本并手动合并，再保存。', 'Another version was saved. Compare and merge your changes before saving.'), true);
  }

  async function restore(current) {
    const value = sessionStorage.getItem(draftName);
    if (!value) return;
    try {
      const bytes = decode(value);
      const buffer = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, current.key, bytes.slice(12));
      const draft = JSON.parse(new TextDecoder().decode(buffer));
      if (current !== note || editing) return;
      if (draft.text === note.text) return forgetDraft();
      input.value = draft.text;
      editing = true;
      if (draft.sha !== note.sha) compare(draft.sha);
      else report(text('已恢复未保存的草稿。', 'Unsaved draft restored.'));
      show();
    } catch {
      if (current === note) report(text('无法解密之前的草稿。', 'Could not decrypt the previous draft.'), true);
    }
  }

  async function save() {
    if (!note || !changed() || saving || !conflict.hidden) return;
    const current = note;
    const value = input.value;
    if (!value.trim() && !confirm(text('确认保存空白笔记？', 'Save a blank note?'))) return;
    saving = true;
    report(text('保存中…', 'Saving…'));
    show();
    try {
      const data = await post('/save', { session: current.session, sha: current.sha, text: value });
      if (current !== note) return;
      Object.assign(current, { session: data.session, sha: data.sha, text: value });
      forgetDraft();
      editing = preview = false;
      input.value = '';
      report(text('已保存到私有仓库。', 'Saved to the private repository.'));
    } catch (error) {
      if (current !== note) return;
      if (error.status === 409) {
        try {
          const latest = await post('/latest', { session: current.session });
          if (current !== note) return;
          const base = current.sha;
          Object.assign(current, { session: latest.session, sha: latest.sha, text: latest.text });
          if (latest.text === value) {
            forgetDraft();
            editing = preview = false;
            report(text('已保存。', 'Saved.'));
          } else {
            preview = false;
            compare(base);
          }
        } catch {
          if (current === note) report(text('版本冲突。请锁定后重新登录，对照最新内容。', 'Version conflict. Lock and sign in again to compare.'), true);
        }
      } else if (error.status === 401) {
        report(text('登录已过期。请锁定后重新登录以恢复草稿。', 'Session expired. Lock and sign in to restore the draft.'), true);
      } else if (error.status === 413) {
        report(text('笔记超过 1 MiB，请缩短后重试。', 'Note exceeds 1 MiB. Shorten it and try again.'), true);
      } else {
        report(text('保存失败，修改仍在编辑器中，请重试。', 'Save failed. Your edits are still here. Please try again.'), true);
      }
    } finally {
      if (current === note) {
        saving = false;
        show();
      }
    }
  }

  byId('edit').onclick = () => {
    editing = true;
    input.value = note.text;
    report();
    show();
    input.focus();
  };
  byId('preview').onclick = () => {
    preview = !preview;
    show();
    if (!preview) input.focus();
  };
  byId('cancel').onclick = () => {
    if (changed() && !confirm(text('放弃本次修改？', 'Discard your changes?'))) return;
    forgetDraft();
    editing = preview = false;
    note.base = null;
    conflict.hidden = true;
    input.value = '';
    report();
    show();
  };
  byId('merge').onclick = () => {
    if (!confirm(text('已核对最新版？下次保存将采用编辑器中的内容。', 'Reviewed the latest version? Your next save will use the editor text.'))) return;
    note.base = null;
    conflict.hidden = true;
    report(text('已确认合并，请保存。', 'Merge confirmed. Save when ready.'));
    storeDraft();
    show();
  };
  input.oninput = () => {
    if (conflict.hidden) report(changed() ? text('尚未保存', 'Unsaved changes') : '');
    byId('save').disabled = saving || !changed() || !conflict.hidden;
    storeDraft();
  };
  byId('save').onclick = save;
  window.addEventListener('keydown', event => {
    if (editing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      save();
    }
  });
  window.addEventListener('beforeunload', event => {
    if (changed() || saving) {
      event.preventDefault();
      event.returnValue = true;
    }
  });

  login.addEventListener('click', signIn);
  document.querySelector('#lock').addEventListener('click', async () => {
    if (saving || (editing && !(await storeDraft()))) return;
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
