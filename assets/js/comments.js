// GitHub handles authentication and writes. Render only plain text from its public API.
(() => {
  const section = document.getElementById('comments');
  const { repo, thread, query, empty, error, reply } = section.dataset;
  const status = section.querySelector('[role=status]');
  const list = section.querySelector('ol');
  const action = section.querySelector('.comment-link');
  const view = section.querySelector('.thread-link');

  async function get(path) {
    const response = await fetch('https://api.github.com/' + path, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error(response.status);
    return response.json();
  }

  function render(comment) {
    const item = document.createElement('li');
    const author = document.createElement('strong');
    author.textContent = comment.user?.login || 'GitHub';
    const date = document.createElement('time');
    date.dateTime = comment.created_at;
    date.textContent = new Date(date.dateTime).toLocaleDateString(document.documentElement.lang);
    const text = document.createElement('p');
    text.textContent = comment.body;
    item.append(author, date, text);
    list.append(item);
  }

  async function load() {
    try {
      const search = encodeURIComponent('repo:' + repo + ' ' + query);
      const result = await get('search/issues?per_page=100&q=' + search);
      const issue = result.items.find(item => item.title === thread);
      if (!issue) {
        status.textContent = empty;
        return;
      }

      view.href = 'https://github.com/' + repo + '/issues/' + issue.number;
      action.href = view.href + '#new_comment_field';
      action.textContent = reply;
      action.hidden = issue.locked;
      render(issue);
      if (issue.comments) {
        const replies = await get('repos/' + repo + '/issues/' + issue.number + '/comments?per_page=100');
        replies.forEach(render);
      }
    } catch {
      // Avoid opening duplicate issues when GitHub cannot resolve the thread.
      if (!list.children.length) action.hidden = true;
      status.textContent = error;
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect();
        load();
      }
    }, { rootMargin: '400px' });
    observer.observe(section);
  } else {
    load();
  }
})();
