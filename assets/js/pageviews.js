// Count public page views only. Never send a query string, fragment or persistent visitor ID.
(async () => {
  const counter = document.querySelector('[data-site-views]');
  if (!counter || location.origin !== counter.dataset.siteViews ||
      navigator.doNotTrack === '1' || navigator.globalPrivacyControl) return;

  try {
    const response = await fetch('https://bsz.iirose.cn/api', {
      method: 'POST',
      headers: { 'x-bsz-referer': location.origin + location.pathname },
      credentials: 'omit',
      referrerPolicy: 'origin',
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return;
    const { success, data } = await response.json();
    if (!success) return;
    for (const el of document.querySelectorAll('[data-views]')) {
      const count = data[el.dataset.views];
      if (!Number.isSafeInteger(count) || count < 0) continue;
      el.textContent = count.toLocaleString(document.documentElement.lang);
      el.parentElement.hidden = false;
    }
  } catch {
    // Leave unavailable counters hidden.
  }
})();
