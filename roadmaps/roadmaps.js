(() => {
  const prefix = 'tehatlas.roadmaps.v1:';
  const notice = document.querySelector('#local-progress-note');
  const catalog = document.querySelector('#catalog');
  const stagesByKey = new Map();
  const routes = new Map();

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function drawEdges(route) {
    const {graph, canvas, stages} = route;
    if (!graph || route.section.hidden) return;
    const bounds = graph.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(bounds.width * ratio);
    canvas.height = Math.round(bounds.height * ratio);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.scale(ratio, ratio);
    context.strokeStyle = context.fillStyle = getComputedStyle(graph).getPropertyValue('--accent').trim();
    context.lineWidth = 2;
    const boxes = new Map(stages.map(stage => [stage, stage.node.getBoundingClientRect()]));
    for (const stage of stages) {
      const target = boxes.get(stage);
      const endX = target.left + target.width / 2 - bounds.left;
      const endY = target.top - bounds.top;
      for (const parent of stage.parents) {
        const source = boxes.get(parent);
        const startX = source.left + source.width / 2 - bounds.left;
        const startY = source.bottom - bounds.top;
        const bend = (startY + endY) / 2;
        context.globalAlpha = stage === route.selected ? 1 : .9;
        context.beginPath();
        context.moveTo(startX, startY);
        if (stage.level - parent.level > 1) {
          const rail = Math.max(4, Math.min(12, bounds.width * .02));
          context.bezierCurveTo(startX, startY + 10, rail, startY + 8, rail, startY + 22);
          context.lineTo(rail, endY - 22);
          context.bezierCurveTo(rail, endY - 8, endX, endY - 18, endX, endY - 5);
        } else {
          context.bezierCurveTo(startX, bend, endX, bend, endX, endY - 5);
        }
        context.stroke();
        context.beginPath();
        context.moveTo(endX - 3.5, endY - 7);
        context.lineTo(endX + 3.5, endY - 7);
        context.lineTo(endX, endY - 1);
        context.fill();
      }
    }
  }

  function buildGraph(route) {
    const levels = [];
    const previous = new Map();
    for (const stage of route.stages) {
      const parentIds = stage.item.dataset.requires?.split(' ').filter(Boolean) || [];
      if (parentIds.some(id => !previous.has(id))) return;
      stage.parents = parentIds.map(id => previous.get(id));
      const minimum = Math.max(-1, ...stage.parents.map(parent => parent.level)) + 1;
      stage.level = Math.max(minimum, Number(stage.item.dataset.mapRow || 0));
      (levels[stage.level] ||= []).push(stage);
      previous.set(stage.item.id, stage);
    }

    const workspace = element('div', 'roadmap-workspace');
    const map = element('section', 'roadmap-map');
    const mapTitle = element('h3', 'roadmap-map-title', 'Карта этапов');
    mapTitle.id = `${route.section.id}-map-title`;
    mapTitle.tabIndex = -1;
    map.setAttribute('aria-labelledby', mapTitle.id);
    function renderRow(level) {
      const row = element('ul', 'roadmap-level');
      for (const stage of level) {
        const item = element('li');
        const node = element('a', 'roadmap-node');
        node.href = `#${stage.item.id}`;
        node.append(element('strong', '', stage.label));
        stage.node = node;
        if (stage.parents.length) {
          const relation = element('span', 'roadmap-accessible',
            `Рекомендуем сначала пройти ${stage.parents.map(parent => parent.label).join(', ')}.`);
          relation.id = `${stage.item.id}-connections`;
          node.setAttribute('aria-describedby', relation.id);
          item.append(node, relation);
        } else item.append(node);
        row.append(item);
      }
      return row;
    }
    const graph = element('div', 'roadmap-graph');
    const canvas = element('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    graph.append(canvas);
    const predecessors = new Set(route.stages.flatMap(stage => stage.parents));
    const independent = levels[0].filter(stage => !predecessors.has(stage));
    levels[0] = levels[0].filter(stage => predecessors.has(stage));
    for (const level of levels) if (level.length) graph.append(renderRow(level));
    map.append(mapTitle, element('p', 'roadmap-legend',
      'Стрелки показывают рекомендуемый порядок. Открывайте этапы в любом порядке.'), graph);
    if (independent.length) {
      const standalone = element('section', 'roadmap-independent');
      standalone.append(element('h4', '', 'Отдельные практики'), renderRow(independent));
      map.append(standalone);
    }

    const detail = element('section', 'roadmap-detail');
    const detailTitle = element('h3', 'roadmap-map-title', 'Выбранный этап');
    detailTitle.id = `${route.section.id}-detail-title`;
    detail.setAttribute('aria-labelledby', detailTitle.id);
    const returnToMap = element('a', 'roadmap-return', '↑ К карте этапов');
    returnToMap.href = `#${mapTitle.id}`;
    detail.append(detailTitle);
    workspace.append(map, detail);

    const list = route.section.querySelector('.stages');
    const extension = route.section.querySelector('.route-extension');
    list.before(workspace);
    detail.append(list);
    if (extension) detail.append(extension);
    detail.append(returnToMap);
    if (extension) route.extension = extension;
    Object.assign(route, {graph, canvas, mapTitle, list});
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(() => drawEdges(route));
      observer.observe(graph);
    }
  }

  function selectStage(route, target) {
    if (!route.graph) return;
    const requested = route.stages.find(stage => stage.item === target?.closest('.stage'));
    const extensionStage = target && route.extension?.contains(target)
      ? route.stages.find(stage => route.extension.contains(stage.item)) : null;
    const mapStage = target === route.mapTitle ? route.selected : null;
    const stage = requested || extensionStage || mapStage || route.pending || route.stages[0];
    route.selected = stage;
    const inExtension = route.extension?.contains(stage.item);
    route.list.hidden = Boolean(inExtension);
    if (route.extension) route.extension.hidden = !inExtension;
    for (const item of route.stages) {
      item.item.hidden = item !== stage;
      if (item === stage) item.node.setAttribute('aria-current', 'step');
      else item.node.removeAttribute('aria-current');
    }
    drawEdges(route);
  }

  function showDirection(focus) {
    let target;
    try {
      target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    } catch {
      target = null;
    }
    const selected = target?.closest('[data-direction]');
    for (const direction of routes.keys()) direction.hidden = direction !== selected;
    catalog.hidden = Boolean(selected);
    if (selected) selectStage(routes.get(selected), target);
    if (!focus && !selected) return;
    if (selected === target) {
      selected.querySelector('h2').focus({preventScroll: true});
      window.scrollTo(0, 0);
    } else if (target) {
      target.focus({preventScroll: true});
      target.scrollIntoView({block: 'nearest'});
    }
  }

  function updateProgress(route) {
    const completed = route.stages.filter(stage => stage.input.checked).length;
    route.pending = route.stages.find(stage => !stage.input.checked);
    route.status.textContent = `Пройдено ${completed} из ${route.stages.length}`;
    route.next.hidden = !route.pending;
    if (route.pending) {
      route.next.href = `#${route.pending.item.id}`;
      route.next.textContent = `Продолжить · ${route.pending.title}`;
    }
    for (const stage of route.stages) {
      const complete = stage.input.checked;
      stage.item.toggleAttribute('data-next', stage === route.pending);
      if (stage.node) {
        stage.node.toggleAttribute('data-complete', complete);
        stage.node.setAttribute('aria-label', complete ? `${stage.label} · пройдено` : stage.label);
      }
    }
  }

  for (const section of document.querySelectorAll('[data-direction]')) {
    const stages = [...section.querySelectorAll('.stage')].map(item => {
      const title = item.querySelector('h3').textContent;
      return {item, title, label: item.dataset.mapLabel || title, input: item.querySelector('input')};
    });
    const route = {section, stages, status: section.querySelector('output'), next: section.querySelector('[data-next-link]')};
    routes.set(section, route);
    if (stages.length) buildGraph(route);
    if (!route.status) continue;
    for (const stage of stages) {
      const {item, input} = stage;
      const key = prefix + item.id;
      stagesByKey.set(key, {input, route});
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
        updateProgress(route);
      });
      input.closest('label').hidden = false;
    }
    updateProgress(route);
    route.status.parentElement.hidden = false;
  }

  window.addEventListener('hashchange', () => showDirection(true));
  window.addEventListener('resize', () => routes.forEach(drawEdges));
  window.LibraryPreferences?.subscribe(() => routes.forEach(drawEdges));
  window.addEventListener('storage', event => {
    if (event.key === null) {
      const changed = new Set();
      for (const {input, route} of stagesByKey.values()) {
        input.checked = false;
        changed.add(route);
      }
      for (const route of changed) updateProgress(route);
      return;
    }
    const stage = stagesByKey.get(event.key);
    if (!stage) return;
    stage.input.checked = event.newValue === '1';
    updateProgress(stage.route);
  });
  showDirection(false);
})();
