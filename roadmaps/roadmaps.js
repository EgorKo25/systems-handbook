(() => {
  const prefix = 'tehatlas.roadmaps.v1:';
  const notice = document.querySelector('#local-progress-note');
  const stagesByKey = new Map();

  try {
    const theme = localStorage.getItem('library-theme-v1');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch {
    // All reading links remain usable with storage disabled.
  }

  const catalog = document.querySelector('#catalog');
  const directions = [...document.querySelectorAll('[data-direction]')];

  function showDirection(focus) {
    let target;
    try {
      target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    } catch {
      target = null;
    }
    const selected = target?.closest('[data-direction]');
    catalog.hidden = Boolean(selected);
    for (const direction of directions) direction.hidden = direction !== selected;
    if (!focus && !selected) return;

    if (selected === target) {
      selected.querySelector('h2').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    } else if (target) {
      target.focus({ preventScroll: true });
      target.scrollIntoView();
    }
  }

  window.addEventListener('hashchange', () => showDirection(true));
  showDirection(false);

  function update(route) {
    const pending = route.stages.find(stage => !stage.input.checked);
    const completed = route.stages.filter(stage => stage.input.checked).length;
    route.status.textContent = `Пройдено ${completed} из ${route.stages.length}`;
    route.next.hidden = !pending;
    if (pending) {
      route.next.href = '#' + pending.item.id;
      route.next.textContent = 'Продолжить · ' + pending.item.querySelector('h3').textContent;
    }
    for (const stage of route.stages) stage.item.toggleAttribute('data-next', stage === pending);
  }

  for (const section of document.querySelectorAll('[data-route]')) {
    const route = {
      stages: [],
      status: section.querySelector('output'),
      next: section.querySelector('[data-next-link]')
    };

    for (const item of section.querySelectorAll('.stage')) {
      const input = item.querySelector('input');
      const key = prefix + item.id;
      route.stages.push({ item, input });
      stagesByKey.set(key, { input, route });

      try {
        input.checked = localStorage.getItem(key) === '1';
      } catch {
        notice.hidden = false;
      }
      input.addEventListener('change', () => {
        try {
          if (input.checked) localStorage.setItem(key, '1');
          else localStorage.removeItem(key);
        } catch {
          notice.hidden = false;
        }
        update(route);
      });
      input.closest('label').hidden = false;
    }

    update(route);
    route.status.parentElement.hidden = false;
  }

  window.addEventListener('storage', event => {
    if (event.key === null) {
      const routes = new Set();
      for (const { input, route } of stagesByKey.values()) {
        input.checked = false;
        routes.add(route);
      }
      for (const route of routes) update(route);
      return;
    }
    const stage = stagesByKey.get(event.key);
    if (!stage) return;
    stage.input.checked = event.newValue === '1';
    update(stage.route);
  });
})();
