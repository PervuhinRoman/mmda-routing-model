import { requestRoute, requestWalkingTimes } from './routing.js';
import { optimizeWalk } from './optimizer.js';

const maxPoints = 8;
const center = [55.754, 37.621];
const examplePoints = [
  { lat: 55.7561, lng: 37.6169, name: 'Манежная площадь' },
  { lat: 55.7542, lng: 37.6227, name: 'ГУМ' },
  { lat: 55.7513, lng: 37.6271, name: 'Парк Зарядье' },
];
const exampleTour = [
  { ...examplePoints[0], role: 'start' },
  { lat: 55.7525, lng: 37.62304, name: 'Собор Василия Блаженного', role: 'place', score: 9, minutes: 15 },
  { lat: 55.76025, lng: 37.6187, name: 'Большой театр', role: 'place', score: 8, minutes: 10 },
  { ...examplePoints[1], role: 'place', score: 6, minutes: 12 },
  { lat: 55.7526, lng: 37.6129, name: 'Александровский сад', role: 'place', score: 5, minutes: 16 },
  { ...examplePoints[2], role: 'finish' },
];
const demoPlaces = [
  ...exampleTour.slice(1, -1),
  { lat: 55.7549, lng: 37.6254, name: 'Никольская улица' },
  { lat: 55.76125, lng: 37.60935, name: 'Тверской квартал' },
  { lat: 55.74499, lng: 37.60527, name: 'Храм Христа Спасителя' },
  { lat: 55.74155, lng: 37.62075, name: 'Третьяковская галерея' },
  { lat: 55.74286, lng: 37.61151, name: 'Берсеневская набережная' },
];
const demoSteps = [
  { limit: 45, focus: 0, message: 'Начинаем с прогулки по центру.', ratings: [[9, 15], [8, 10], [6, 12], [5, 16], [5, 5], [8, 9], [7, 12]] },
  { limit: 31, focus: 2, message: 'Меньше времени на маршрут и на ГУМ.', ratings: [[11, 15], [6, 12], [8, 8], [5, 16], [7, 5], [8, 9], [7, 12]] },
  { limit: 43, focus: 0, message: 'Повышаем приоритет собора и сокращаем осмотр.', ratings: [[26, 8], [7, 10], [22, 8], [6, 10], [18, 3], [8, 9], [7, 12]] },
  { limit: 67, focus: 5, message: 'Идём к театру через Тверской квартал.', ratings: [[6, 10], [24, 7], [3, 9], [5, 18], [8, 6], [25, 9], [6, 12]] },
  { limit: 82, focus: 7, message: 'Добавляем Третьяковку и Берсеневскую набережную.', ratings: [[6, 12], [6, 11], [4, 9], [8, 14], [6, 8], [8, 10], [25, 8], [41, 9], [14, 14]] },
  { limit: 96, focus: 8, message: 'Теперь выше всего ценим прогулку по набережной.', ratings: [[8, 13], [10, 12], [5, 7], [8, 11], [7, 6], [5, 12], [23, 5], [17, 12], [40, 6]] },
  { limit: 74, focus: 3, message: 'Меньше времени, больше интереса к Александровскому саду.', ratings: [[10, 12], [4, 8], [7, 8], [28, 7], [5, 5], [7, 10], [15, 12], [9, 12], [30, 7]] },
  { limit: 59, focus: 1, message: 'Возвращаемся в центр: повышаем оценку Большого театра.', ratings: [[22, 7], [27, 10], [20, 3], [22, 4], [5, 4], [5, 12], [4, 14], [7, 12], [8, 10]] },
  { limit: 118, focus: 7, message: 'Почти два часа: объединяем центр и Замоскворечье.', ratings: [[17, 8], [5, 17], [9, 4], [9, 6], [7, 8], [8, 14], [24, 7], [32, 8], [28, 6]] },
  { limit: 104, focus: 5, message: 'Финал: Тверской квартал и театр получают больше баллов.', ratings: [[6, 14], [29, 8], [5, 11], [14, 8], [9, 6], [31, 8], [20, 6], [8, 12], [7, 15]] },
];
const demoTiming = { parameters: 667, trace: 800, hold: 800 };
const elements = Object.fromEntries(
  ['map', 'point-count', 'clear', 'empty', 'points', 'build', 'example', 'status', 'result', 'distance', 'duration', 'time-note', 'snap-note', 'legs',
    'planner-title', 'intro', 'travel-mode', 'tour-settings', 'budget', 'budget-slider', 'duration-label', 'tour-summary', 'map-instruction',
    'play', 'play-icon', 'play-label', 'restore', 'demo-step', 'demo-values', 'demo-speed-control', 'demo-speed', 'demo-speed-value',
    'map-result', 'map-controls', 'map-loading', 'map-loading-text']
    .map((id) => [id, document.getElementById(id)]),
);
const state = {
  task: 'tour', scenarios: { tour: [], manual: [] }, mode: 'foot', tool: 'start', active: null, selected: null, matrix: null,
  tourJob: null, routes: new Map(), demo: { playing: false, finished: false, speed: 1, index: -1, timer: null, motion: null, trace: null, drawnStep: -1, saved: null },
  get points() { return this.scenarios[this.task]; },
};
const numbers = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

function status(message, tone = 'normal') {
  elements.status.textContent = message;
  elements.status.dataset.tone = tone;
}

function distanceText(metres) {
  return metres < 1000 ? `${numbers.format(Math.round(metres))} м` : `${numbers.format(metres / 1000)} км`;
}

function durationText(seconds) {
  if (seconds === 0) return '0 мин';
  if (seconds < 60) return `${Math.round(seconds)} с`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} мин` : `${Math.floor(minutes / 60)} ч ${minutes % 60} мин`;
}

function pointRole(index) {
  if (state.task === 'tour') {
    const role = state.points[index].role;
    if (role === 'start') return 'Старт';
    if (role === 'finish') return 'Финиш';
    return `Место ${state.points.slice(0, index + 1).filter((point) => point.role === 'place').length}`;
  }
  if (index === 0) return 'Старт';
  return index === state.points.length - 1 ? 'Финиш' : 'Остановка';
}

function coordinateText({ lat, lng }) {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

function initialize(L) {
  const map = L.map(elements.map, { zoomControl: false, worldCopyJump: true, doubleClickZoom: false, minZoom: 2 }).setView(center, 15);
  L.control.zoom({ position: 'topright', zoomInTitle: 'Приблизить', zoomOutTitle: 'Отдалить' }).addTo(map);
  map.attributionControl.setPrefix('<a href="https://leafletjs.com/">Leaflet</a>');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://routing.openstreetmap.de/about.html">OSRM / FOSSGIS</a> · <a href="https://www.openstreetmap.org/fixthemap">Исправить карту</a>',
  }).addTo(map);

  const routeLayer = L.featureGroup().addTo(map);
  const markers = new Map();
  const pointInputs = new WeakMap();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let drawnRoute = null;
  let activeStop = null;

  function placementTool(tool) {
    state.tool = tool;
    document.querySelector(`input[name="tool"][value="${tool}"]`).checked = true;
    if (state.task === 'tour') {
      const target = { start: 'старт', finish: 'финиш', place: 'интересное место' }[tool];
      elements['map-instruction'].textContent = `Нажмите на карту, чтобы поставить ${target}`;
    }
  }

  function hasEndpoints() {
    return state.points.some((point) => point.role === 'start') && state.points.some((point) => point.role === 'finish');
  }

  function updateButtons() {
    elements.clear.disabled = state.points.length === 0;
    const tour = state.task === 'tour';
    elements.build.hidden = tour && elements.status.dataset.tone !== 'retry';
    elements.build.disabled = Boolean(state.active) || (tour ? !hasEndpoints() : state.points.length < 2);
    elements.build.textContent = state.active ? 'Строим маршрут…' : tour ? 'Повторить расчёт' : 'Построить маршрут';
  }

  function clearLine() {
    cancelTrace();
    clearStop();
    routeLayer.clearLayers();
    drawnRoute = null;
  }

  function mapLoading(message = '') {
    elements['map-loading-text'].textContent = message;
    elements['map-loading'].hidden = !message;
    elements.map.classList.toggle('route-pending', Boolean(message));
  }

  function clearResult() {
    clearLine();
    mapLoading();
    elements.result.hidden = true;
    elements['map-result'].hidden = true;
    if (state.selected) {
      state.selected = null;
      renderMarkers();
    }
  }

  function cancelTourJob() {
    const job = state.tourJob;
    if (!job) return;
    clearTimeout(job.timer);
    job.controller.abort();
    state.tourJob = null;
  }

  function invalidate() {
    state.active?.abort();
    state.active = null;
    cancelTourJob();
    clearResult();
  }

  function updateStatus() {
    if (state.task === 'tour') {
      if (!hasEndpoints() && state.points.length) status('Поставьте старт и финиш.');
      else status('');
      return;
    }
    if (state.points.length === 1) status('Добавьте ещё хотя бы одну точку.');
    else if (state.points.length >= 2) status('Выберите режим и нажмите «Построить маршрут».');
    else status('');
  }

  function renderMarkers() {
    const visible = new Set();
    state.points.forEach((point, index) => {
      const tour = state.task === 'tour';
      const start = tour ? point.role === 'start' : index === 0;
      const finish = tour ? point.role === 'finish' : index === state.points.length - 1;
      const visit = state.selected?.indexOf(point);
      const skipped = visit === -1;
      const kind = start ? ' route-pin--start' : finish ? ' route-pin--finish' : skipped ? ' route-pin--skipped' : '';
      const text = !tour ? index + 1 : start ? 'С' : finish ? 'Ф' : skipped ? '×' : visit ?? '•';
      const badge = elements.points.children[index]?.querySelector('.point-number');
      if (badge) {
        badge.textContent = text;
        badge.classList.toggle('is-skipped', skipped);
      }
      const decision = elements.points.children[index]?.querySelector('.point-decision');
      if (decision) decision.textContent = skipped ? 'Не вошло' : visit ? `Остановка ${visit}` : '';
      const key = coordinatesKey([point]);
      const className = `route-pin${kind}`;
      visible.add(key);
      let marker = markers.get(key);
      if (!marker) {
        marker = L.marker([point.lat, point.lng], {
          icon: L.divIcon({ className, html: String(text), iconSize: [29, 29], iconAnchor: [14, 14] }),
          interactive: false,
          keyboard: false,
        }).addTo(map);
        markers.set(key, marker);
      }
      const pin = marker.getElement();
      pin.classList.toggle('route-pin--start', start);
      pin.classList.toggle('route-pin--finish', finish);
      pin.classList.toggle('route-pin--skipped', skipped);
      if (pin.textContent !== String(text)) pin.textContent = text;
      marker.setZIndexOffset(skipped ? -100 : 0);
    });
    for (const [key, marker] of markers) {
      if (!visible.has(key)) {
        marker.remove();
        markers.delete(key);
      }
    }
  }

  function syncSlider(input, slider) {
    slider.dataset.base ||= slider.max;
    if (!input.validity.valid) return;
    slider.max = Math.max(Number(slider.dataset.base), input.valueAsNumber);
    slider.value = input.value;
  }

  function linkParameter(input, slider, onChange) {
    syncSlider(input, slider);
    input.addEventListener('input', () => {
      syncSlider(input, slider);
      onChange(input.value);
    });
    slider.addEventListener('input', () => {
      input.value = Math.round(Number(slider.value));
      onChange(input.value);
    });
  }

  function changeParameter() {
    interruptDemo();
    refreshTour();
  }

  function pointField(point, role, key, caption, min, max) {
    const label = document.createElement('label');
    label.className = 'parameter';
    label.textContent = caption;
    const input = document.createElement('input');
    input.type = 'number';
    input.min = min;
    input.max = max;
    input.step = 1;
    input.required = true;
    input.value = point[key];
    const name = `${caption} — ${point.name ?? role}`;
    input.setAttribute('aria-label', name);
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = min;
    slider.max = key === 'score' ? 25 : 60;
    slider.step = 1;
    slider.value = point[key] === '' ? min : point[key];
    slider.setAttribute('aria-label', `${name} — ползунок`);
    linkParameter(input, slider, (value) => {
      point[key] = value;
      changeParameter();
    });
    const fields = pointInputs.get(point) ?? {};
    fields[key] = { input, slider, commit: (value) => { point[key] = value; } };
    pointInputs.set(point, fields);
    const wrapper = document.createElement('div');
    wrapper.className = 'parameter';
    label.className = '';
    label.append(input);
    wrapper.append(label, slider);
    return wrapper;
  }

  function renderPoints() {
    const limit = state.task === 'tour' && state.demo.saved ? demoPlaces.length + 2 : maxPoints;
    elements['point-count'].textContent = `${state.points.length} / ${limit}`;
    elements.empty.hidden = state.points.length > 0;
    elements.points.replaceChildren();
    state.points.forEach((point, index) => {
      const role = pointRole(index);
      const name = point.name ?? role;
      const row = document.createElement('li');
      row.className = 'point-item';
      const header = document.createElement('div');
      header.className = 'point-row';
      const number = document.createElement('span');
      number.className = 'point-number';
      number.setAttribute('aria-hidden', 'true');
      const label = document.createElement('div');
      label.className = 'point-label';
      label.textContent = point.name ? `${role} · ${point.name}` : role;
      const coordinate = document.createElement('span');
      coordinate.className = 'point-coordinate';
      coordinate.textContent = coordinateText(point);
      label.append(coordinate);
      const remove = document.createElement('button');
      remove.className = 'remove';
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', state.task === 'tour' ? `Удалить: ${name}` : `Удалить точку ${index + 1}`);
      remove.addEventListener('click', () => {
        interruptDemo();
        const remaining = state.points.filter((candidate) => candidate !== point);
        changePoints(remaining);
        if (state.task === 'tour') placementTool(point.role);
        const next = elements.points.querySelectorAll('.remove')[Math.min(index, remaining.length - 1)];
        (next ?? elements.map).focus({ preventScroll: true });
      });
      header.append(number, label, remove);
      row.append(header);
      if (point.role === 'place') {
        const settings = document.createElement('div');
        settings.className = 'point-settings';
        const decision = document.createElement('span');
        decision.className = 'point-decision';
        settings.append(pointField(point, role, 'score', 'Баллы', 1, 100), pointField(point, role, 'minutes', 'Осмотр, мин', 0, 720), decision);
        row.append(settings);
      }
      elements.points.append(row);
    });
    renderMarkers();
    updateButtons();
  }

  function changePoints(points, keepLine = false) {
    if (keepLine) cancelTourJob();
    else invalidate();
    state.scenarios[state.task] = points;
    renderPoints();
    if (state.task === 'tour') refreshTour();
    else updateStatus();
  }

  function addPoint(location) {
    const tour = state.task === 'tour';
    const role = tour ? state.tool : null;
    const existing = tour && role !== 'place' ? state.points.find((point) => point.role === role) : null;
    const limit = tour && state.demo.saved ? demoPlaces.length + 2 : maxPoints;
    if (!existing && (state.points.length >= limit || (role === 'place' && state.points.filter((point) => point.role === 'place').length >= limit - 2))) {
      if (role === 'place') {
        if (!state.active) status(`Можно добавить до ${limit - 2} интересных мест. Старт и финиш считаются отдельно.`, 'error');
        return;
      }
      if (!state.active) status(`Максимум ${maxPoints} точек. Удалите одну, чтобы добавить новую.`, 'error');
      return;
    }
    const { lat, lng } = location.wrap();
    const duplicate = state.points.some((point) => point !== existing && map.distance([point.lat, point.lng], [lat, lng]) < 2);
    if (duplicate) {
      if (!state.active) status('Здесь уже есть точка. Выберите другое место.', 'error');
      return;
    }
    if (!tour) {
      changePoints([...state.points, { lat, lng }]);
      return;
    }
    interruptDemo();
    const point = role === 'place' ? { lat, lng, role, score: 5, minutes: 10 } : { lat, lng, role };
    const points = [...state.points.filter((candidate) => candidate !== existing), point];
    const priority = { start: 0, place: 1, finish: 2 };
    changePoints(points.sort((left, right) => priority[left.role] - priority[right.role]));
    if (role !== 'place') {
      placementTool(!points.some((candidate) => candidate.role === 'start') ? 'start' : !hasEndpoints() ? 'finish' : 'place');
    }
  }

  function fitMap(bounds) {
    map.fitBounds(bounds, { padding: [34, 42], maxZoom: 16, animate: false });
  }

  function showPlan(points, plan, limit) {
    state.selected = points;
    renderMarkers();
    elements['duration-label'].textContent = 'Время по модели';
    elements.duration.textContent = durationText(plan.total);
    elements['tour-summary'].hidden = false;
    const count = points.length - 2;
    elements['tour-summary'].textContent = `Баллы: ${plan.score} · Мест в маршруте: ${count} из ${state.points.length - 2}`;
    elements['time-note'].textContent = `Пешком: ${durationText(plan.walking)} · Осмотр: ${durationText(plan.sightseeing)} · Запас: ${durationText(Math.max(0, limit - plan.total))}. Серые точки не вошли в маршрут.`;
    elements['map-result'].textContent = `${durationText(plan.total)} / ${durationText(limit)} · Баллы: ${plan.score} · Мест: ${count} из ${state.points.length - 2}`;
    elements['map-result'].hidden = false;
    elements.result.hidden = false;
  }

  function showRoute(route, points, plan, limit, shouldFit = true) {
    const color = plan || state.mode === 'foot' ? '#245bd7' : '#7b36a2';
    mapLoading();
    if (drawnRoute?.route !== route) {
      clearLine();
      const className = 'route-paint';
      const line = route.geometry.coordinates.map(([lng, lat]) => L.latLng(lat, lng));
      const tracks = [
        L.polyline(line, { color: '#fff', weight: 9, className, interactive: false }).addTo(routeLayer),
        L.polyline(line, { color, weight: 5, className, interactive: false }).addTo(routeLayer),
      ];
      const movedPoints = [];
      points.forEach((point, index) => {
        const waypoint = route.waypoints[index];
        if (waypoint?.distance >= 30 && waypoint.location?.length === 2) {
          movedPoints.push(index + 1);
          const [lng, lat] = waypoint.location;
          L.polyline([[point.lat, point.lng], [lat, lng]], { color: '#46566a', weight: 2, dashArray: '4 6', className, interactive: false }).addTo(routeLayer);
        }
      });
      drawnRoute = { route, movedPoints, line, tracks };
    }
    if (shouldFit) {
      const bounds = routeLayer.getBounds();
      (plan ? state.points : points).forEach((point) => bounds.extend([point.lat, point.lng]));
      fitMap(bounds);
    }
    elements.distance.textContent = distanceText(route.distance);
    if (plan) {
      if (Math.abs(route.duration - plan.walking) >= 1) {
        elements['time-note'].textContent += ` Для нарисованной линии OSRM оценил ходьбу в ${durationText(route.duration)}.${route.duration + plan.sightseeing > limit ? ' По этой оценке лимит превышен.' : ''}`;
      }
    } else {
      elements['duration-label'].textContent = 'Расчётное время';
      elements.duration.textContent = durationText(route.duration);
      elements['tour-summary'].hidden = true;
      elements['time-note'].textContent = state.mode === 'car' ? 'Время без учёта пробок и остановок.' : 'Время без учёта остановок.';
    }
    elements['snap-note'].hidden = drawnRoute.movedPoints.length === 0;
    elements['snap-note'].textContent = `До дороги от 30 м (точки: ${drawnRoute.movedPoints.join(', ')}). Пунктир не входит в расчёт.`;
    elements.legs.replaceChildren(...route.legs.map((leg, index) => {
      const item = document.createElement('li');
      const fromTo = document.createElement('span');
      const labels = (point, pointIndex) => point.name ?? (point.role === 'start' ? 'Старт' : point.role === 'finish' ? 'Финиш' : `Остановка ${pointIndex}`);
      fromTo.textContent = plan ? `${labels(points[index], index)} → ${labels(points[index + 1], index + 1)}` : `${index + 1} → ${index + 2}`;
      const metrics = document.createElement('span');
      metrics.textContent = `${distanceText(leg.distance)} · ${durationText(leg.duration)}`;
      item.append(fromTo, metrics);
      return item;
    }));
    elements.result.hidden = false;
  }

  function paintTrace(trace, progress) {
    const { line, tracks, distances } = trace;
    if (progress === 1) {
      tracks.forEach((track) => track.setLatLngs(line));
      return;
    }
    const distance = distances.at(-1) * progress;
    while (trace.segment < line.length - 1 && distances[trace.segment] <= distance) trace.segment++;
    const end = trace.segment;
    const start = end - 1;
    const length = distances[end] - distances[start];
    const ratio = length ? (distance - distances[start]) / length : 0;
    const tip = L.latLng(line[start].lat + (line[end].lat - line[start].lat) * ratio, line[start].lng + (line[end].lng - line[start].lng) * ratio);
    const visible = [...line.slice(0, end), tip];
    tracks.forEach((track) => track.setLatLngs(visible));
  }

  function clearStop() {
    if (!activeStop) return;
    activeStop.tooltip.remove();
    activeStop.marker.getElement()?.classList.remove('route-pin--arrived');
    activeStop.marker.setZIndexOffset(0);
    activeStop = null;
  }

  function highlightStop(point, number) {
    clearStop();
    const marker = markers.get(coordinatesKey([point]));
    if (!marker) return;
    marker.getElement().classList.add('route-pin--arrived');
    marker.setZIndexOffset(1000);
    const content = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = `${number}. ${point.name ?? 'Остановка'}`;
    const details = document.createElement('span');
    details.textContent = `Баллы: ${point.score} · Осмотр: ${point.minutes} мин`;
    content.append(name, details);
    const position = marker.getLatLng();
    const direction = map.latLngToContainerPoint(position).x > map.getSize().x / 2 ? 'left' : 'right';
    const tooltip = L.tooltip({ className: 'stop-tooltip', direction, offset: [direction === 'left' ? -19 : 19, 0], opacity: 1 })
      .setLatLng(position).setContent(content).addTo(map);
    activeStop = { marker, tooltip };
  }

  function cancelTrace(finish = false) {
    const trace = state.demo.trace;
    if (!trace) return;
    cancelAnimationFrame(trace.frame);
    if (finish) paintTrace(trace, 1);
    state.demo.trace = null;
  }

  function animateTrace() {
    const trace = state.demo.trace;
    function frame(now) {
      advanceDemoTime(trace, now);
      const progress = Math.min(trace.elapsed / demoTiming.trace, 1);
      while (trace.stops[trace.nextStop]?.progress <= progress) {
        const stop = trace.stops[trace.nextStop++];
        highlightStop(stop.point, trace.nextStop);
      }
      if (!reduceMotion.matches || progress === 1) paintTrace(trace, progress);
      if (progress === 1) {
        state.demo.trace = null;
        scheduleDemoStep();
        return;
      }
      trace.frame = requestAnimationFrame(frame);
    }
    trace.frame = requestAnimationFrame(frame);
  }

  function revealDemoRoute(points) {
    const demo = state.demo;
    if (!demo.playing || demo.drawnStep === demo.index) return;
    demo.drawnStep = demo.index;
    const { line, tracks, route } = drawnRoute;
    const distances = [0];
    for (let index = 1; index < line.length; index++) distances.push(distances[index - 1] + line[index - 1].distanceTo(line[index]));
    const total = distances.at(-1);
    if (total === 0) return;
    let floor = 0;
    let legDistance = 0;
    const stops = points.slice(1, -1).map((point, index) => {
      legDistance += route.legs[index].distance;
      const expected = route.distance ? (legDistance / route.distance) * total : distances[floor];
      const [lng, lat] = route.waypoints[index + 1]?.location ?? [point.lng, point.lat];
      const location = L.latLng(lat, lng);
      let nearest = Infinity;
      let best = floor;
      for (let vertex = floor; vertex < line.length; vertex++) {
        const cost = line[vertex].distanceTo(location) + Math.abs(distances[vertex] - expected) * 0.001;
        if (cost < nearest) {
          nearest = cost;
          best = vertex;
        }
      }
      floor = best;
      return { point, progress: distances[best] / total };
    });
    demo.trace = { line, tracks, distances, stops, nextStop: 0, segment: 1, elapsed: 0, lastFrame: null, frame: null };
    if (!reduceMotion.matches) paintTrace(demo.trace, 0);
    animateTrace();
  }

  function coordinatesKey(points) {
    return points.map(({ lat, lng }) => `${lat.toFixed(6)},${lng.toFixed(6)}`).join(';');
  }

  function tourStatus(message, tone = 'normal') {
    status(message, tone);
    updateButtons();
  }

  function queueTourJob(key, load, save) {
    if (state.tourJob?.key === key) return;
    cancelTourJob();
    const job = { key, controller: new AbortController() };
    state.tourJob = job;
    job.timer = setTimeout(async () => {
      const timeout = setTimeout(() => job.controller.abort(new Error('Сервис отвечает слишком долго. Попробуйте ещё раз.')), 16000);
      try {
        const result = await load(job.controller.signal);
        if (state.tourJob !== job) return;
        job.controller.signal.throwIfAborted();
        state.tourJob = null;
        save(result);
        refreshTour();
      } catch (error) {
        if (state.tourJob !== job) return;
        state.tourJob = null;
        clearLine();
        mapLoading();
        tourStatus(error instanceof TypeError ? 'Не удалось связаться с сервисом. Проверьте интернет.' : error.message, 'retry');
        pauseDemo();
      } finally {
        clearTimeout(timeout);
      }
    }, 280);
  }

  let fittedScenario = null;

  function refreshTour() {
    if (state.task !== 'tour') return;
    if (!hasEndpoints()) {
      invalidate();
      updateStatus();
      updateButtons();
      return;
    }
    if (![elements.budget, ...elements.points.querySelectorAll('input[type="number"]')].every((input) => input.validity.valid)) {
      cancelTourJob();
      clearResult();
      tourStatus('Проверьте значения: лимит 1–720 мин, баллы 1–100, осмотр 0–720 мин.', 'error');
      return;
    }
    const points = state.points;
    const key = coordinatesKey(points);
    if (state.matrix?.key !== key) {
      elements.result.hidden = true;
      elements['map-result'].hidden = true;
      mapLoading('Считаем время переходов');
      tourStatus('Получаем время пеших переходов…');
      queueTourJob(`matrix:${key}`, (signal) => requestWalkingTimes(points, signal), (times) => { state.matrix = { key, times }; });
      return;
    }
    const limit = elements.budget.valueAsNumber * 60;
    const places = points.slice(1, -1).map(({ score, minutes }) => ({ score: Number(score), visitSeconds: Number(minutes) * 60 }));
    const plan = optimizeWalk(state.matrix.times, places, limit);
    if (!plan) {
      cancelTourJob();
      clearResult();
      elements['map-result'].textContent = `Нет маршрута за ${durationText(limit)}`;
      elements['map-result'].hidden = false;
      tourStatus('Нет маршрута в пределах лимита. Увеличьте время или перенесите старт и финиш.', 'error');
      scheduleDemoStep();
      return;
    }
    const ordered = plan.order.map((index) => points[index]);
    const routeKey = coordinatesKey(ordered);
    showPlan(ordered, plan, limit);
    const route = state.routes.get(routeKey);
    if (!route) {
      mapLoading('Обновляем линию маршрута');
      elements.distance.textContent = '—';
      elements['snap-note'].hidden = true;
      elements.legs.parentElement.hidden = true;
      tourStatus('План рассчитан. Загружаем линию маршрута…');
      queueTourJob(`route:${routeKey}`, (signal) => requestRoute(ordered, 'foot', signal), (result) => {
        if (state.routes.size >= 20) state.routes.delete(state.routes.keys().next().value);
        state.routes.set(routeKey, result);
      });
      return;
    }
    cancelTourJob();
    elements.legs.parentElement.hidden = false;
    showRoute(route, ordered, plan, limit, fittedScenario !== key && !state.demo.playing);
    fittedScenario = key;
    tourStatus(ordered.length === 2 ? 'В лимит вошёл только путь от старта до финиша.' : 'Маршрут обновлён.');
    revealDemoRoute(ordered);
    scheduleDemoStep();
  }

  async function buildRoute() {
    if (state.task === 'tour') {
      refreshTour();
      return;
    }
    if (state.points.length < 2 || state.active) return;
    invalidate();
    const controller = new AbortController();
    state.active = controller;
    updateButtons();
    status('Запрашиваем маршрут по уличной сети…');
    const timeout = setTimeout(() => controller.abort(new Error('Сервис отвечает слишком долго. Попробуйте ещё раз.')), 16000);
    try {
      const points = state.points;
      const route = await requestRoute(points, state.mode, controller.signal);
      if (state.active !== controller) return;
      controller.signal.throwIfAborted();
      elements.legs.parentElement.hidden = false;
      showRoute(route, points, null);
      status('Маршрут построен.');
    } catch (error) {
      if (state.active !== controller) return;
      status(error instanceof TypeError ? 'Не удалось связаться с сервисом. Проверьте интернет и попробуйте ещё раз.' : error.message, 'error');
    } finally {
      clearTimeout(timeout);
      if (state.active === controller) {
        state.active = null;
        updateButtons();
      }
    }
  }

  function setBudget(value) {
    elements.budget.value = value;
    syncSlider(elements.budget, elements['budget-slider']);
  }

  function renderDemo() {
    const demo = state.demo;
    const step = demoSteps[demo.index];
    elements['play-icon'].textContent = demo.playing ? 'Ⅱ' : '▶';
    elements['play-label'].textContent = demo.playing ? 'Пауза' : demo.saved && (demo.motion || demo.trace || demo.index < demoSteps.length - 1) ? 'Продолжить демо' : 'Показать демо';
    elements.restore.hidden = !demo.saved;
    elements['demo-speed-control'].hidden = !demo.saved || demo.finished;
    elements['demo-step'].hidden = !demo.saved;
    const caption = step ? `${demo.index + 1} / ${demoSteps.length} · ${step.message}` : '';
    if (elements['demo-step'].textContent !== caption) elements['demo-step'].textContent = caption;
    elements['demo-values'].hidden = !demo.saved;
    renderDemoValues();
  }

  function renderDemoValues() {
    if (elements['demo-values'].hidden) return;
    const focus = demoPlaces[demoSteps[state.demo.index]?.focus];
    const place = focus && state.points.find((point) => point.name === focus.name);
    const values = `Лимит: ${elements.budget.value || '—'} мин${place ? ` · ${place.name}: ${place.score || '—'} балл., ${place.minutes || '—'} мин` : ''}`;
    if (elements['demo-values'].textContent !== values) elements['demo-values'].textContent = values;
  }

  function pauseDemo() {
    const demo = state.demo;
    clearTimeout(demo.timer);
    demo.timer = null;
    if (!demo.playing) return;
    demo.playing = false;
    if (demo.motion) {
      cancelAnimationFrame(demo.motion.frame);
      demo.motion.lastFrame = null;
      mapLoading('Переход на паузе');
    }
    if (demo.trace) {
      cancelAnimationFrame(demo.trace.frame);
      demo.trace.lastFrame = null;
    }
    renderDemo();
  }

  function interruptDemo() {
    pauseDemo();
    cancelTrace(true);
    clearStop();
    const motion = state.demo.motion;
    if (!motion) {
      renderDemoValues();
      return;
    }
    motion.fields.forEach(({ input, slider }) => {
      slider.step = 1;
      syncSlider(input, slider);
    });
    state.demo.motion = null;
    state.demo.index = Math.max(-1, state.demo.index - 1);
    mapLoading();
    renderDemo();
  }

  function scheduleDemoStep() {
    const demo = state.demo;
    if (!demo.playing || demo.motion || demo.trace || demo.timer !== null) return;
    if (demo.index === demoSteps.length - 1) {
      demo.finished = true;
      pauseDemo();
      return;
    }
    demo.timer = setTimeout(() => {
      demo.timer = null;
      applyDemoStep(demo.index + 1);
    }, demoTiming.hold);
  }

  function advanceDemoTime(animation, now) {
    const previous = animation.lastFrame ?? now;
    animation.lastFrame = Math.max(previous, now);
    animation.elapsed += (animation.lastFrame - previous) * state.demo.speed;
  }

  function animateDemo() {
    const motion = state.demo.motion;
    if (!motion || !state.demo.playing) return;
    function frame(now) {
      advanceDemoTime(motion, now);
      const progress = reduceMotion.matches ? 1 : Math.min(motion.elapsed / demoTiming.parameters, 1);
      const eased = progress * progress * (3 - 2 * progress);
      motion.fields.forEach(({ input, slider, start, target, commit }) => {
        const value = start + (target - start) * eased;
        slider.value = value;
        const rounded = String(Math.round(value));
        if (input.value !== rounded) input.value = rounded;
        commit?.(rounded);
      });
      renderDemoValues();
      if (progress < 1) {
        motion.frame = requestAnimationFrame(frame);
        return;
      }
      motion.fields.forEach(({ input, slider }) => {
        slider.step = 1;
        syncSlider(input, slider);
      });
      state.demo.motion = null;
      motion.complete();
    }
    motion.frame = requestAnimationFrame(frame);
  }

  function applyDemoStep(index) {
    const step = demoSteps[index];
    state.demo.index = index;
    state.demo.drawnStep = -1;
    clearStop();
    const places = step.ratings.map(([score, minutes], placeIndex) => ({ ...demoPlaces[placeIndex], role: 'place', score, minutes }));
    const points = [{ ...exampleTour[0] }, ...places, { ...exampleTour.at(-1) }];
    cancelTourJob();
    placementTool('place');
    renderDemo();
    const fields = [{ input: elements.budget, slider: elements['budget-slider'], target: step.limit }];
    for (const point of state.points) {
      const target = points.find((candidate) => candidate.name === point.name && candidate.lat === point.lat && candidate.lng === point.lng);
      if (!target || point.role !== 'place') continue;
      for (const key of ['score', 'minutes']) fields.push({ ...pointInputs.get(point)[key], target: target[key] });
    }
    const transitions = fields.filter(({ input, target }) => !input.validity.valid || Number(input.value) !== target);
    transitions.forEach((field) => {
      const { input, slider, target } = field;
      field.start = input.validity.valid ? input.valueAsNumber : Number(slider.value);
      slider.step = 'any';
      slider.max = Math.max(Number(slider.dataset.base), field.start, target);
    });
    function complete() {
      if (index === 0) map.fitBounds([...points, ...demoPlaces].map(({ lat, lng }) => [lat, lng]), {
        paddingTopLeft: [40, 52], paddingBottomRight: [40, 82], maxZoom: 16, animate: !reduceMotion.matches, duration: 0.29,
      });
      if (coordinatesKey(points) === coordinatesKey(state.points) && points.every((point, index) => point.name === state.points[index].name)) refreshTour();
      else changePoints(points, true);
      renderDemoValues();
    }
    if (transitions.length === 0) {
      complete();
      return;
    }
    state.demo.motion = { fields: transitions, elapsed: 0, lastFrame: null, frame: null, complete };
    mapLoading('Меняем параметры прогулки');
    animateDemo();
  }

  elements['demo-speed'].addEventListener('input', () => {
    const demo = state.demo;
    const animation = demo.motion ?? demo.trace;
    if (demo.playing && animation?.lastFrame != null) advanceDemoTime(animation, performance.now());
    demo.speed = elements['demo-speed'].valueAsNumber;
    const label = `${numbers.format(demo.speed)}×`;
    elements['demo-speed-value'].value = label;
    elements['demo-speed'].setAttribute('aria-valuetext', label);
  });

  elements.play.addEventListener('click', () => {
    const demo = state.demo;
    if (demo.playing) {
      pauseDemo();
      return;
    }
    if (!demo.saved) {
      demo.saved = { points: state.points.map((point) => ({ ...point })), budget: elements.budget.value, tool: state.tool, center: map.getCenter(), zoom: map.getZoom() };
    }
    demo.playing = true;
    demo.finished = false;
    if (demo.trace) {
      renderDemo();
      animateTrace();
      return;
    }
    if (demo.motion) {
      renderDemo();
      mapLoading('Меняем параметры прогулки');
      animateDemo();
      return;
    }
    if (demo.drawnStep === demo.index && demo.index >= 0 && demo.index < demoSteps.length - 1) {
      renderDemo();
      scheduleDemoStep();
      return;
    }
    applyDemoStep(demo.index === demoSteps.length - 1 ? 0 : Math.max(0, demo.index));
  });
  elements.restore.addEventListener('click', () => {
    const saved = state.demo.saved;
    if (!saved) return;
    interruptDemo();
    state.demo.saved = null;
    state.demo.index = -1;
    setBudget(saved.budget);
    placementTool(saved.tool);
    renderDemo();
    changePoints(saved.points);
    fittedScenario = coordinatesKey(saved.points);
    map.setView(saved.center, saved.zoom);
    elements.play.focus({ preventScroll: true });
  });

  map.on('click', (event) => addPoint(event.latlng));
  elements.map.addEventListener('keydown', (event) => {
    if (event.target === elements.map && event.key === 'Enter') {
      event.preventDefault();
      addPoint(map.getCenter());
    }
  });
  document.querySelectorAll('input[name="mode"]').forEach((input) => input.addEventListener('change', () => {
    if (!input.checked) return;
    state.mode = input.value;
    invalidate();
    updateStatus();
    updateButtons();
  }));
  document.querySelectorAll('input[name="task"]').forEach((input) => input.addEventListener('change', () => {
    if (!input.checked) return;
    interruptDemo();
    invalidate();
    state.task = input.value;
    const tour = state.task === 'tour';
    elements['planner-title'].textContent = tour ? 'Планировщик прогулки' : 'Постройте маршрут';
    elements.intro.textContent = tour ? 'Укажите старт, финиш и интересные места. Модель выберет маршрут с максимумом баллов в пределах вашего времени.' : 'Поставьте от 2 до 8 точек на карте. Маршрут пройдёт через них в указанном порядке.';
    elements['tour-settings'].hidden = !tour;
    elements['travel-mode'].hidden = tour;
    elements['map-controls'].hidden = !tour;
    if (tour) placementTool(state.tool);
    else elements['map-instruction'].textContent = 'Нажмите на карту, чтобы поставить точку';
    renderPoints();
    if (tour) refreshTour();
    else updateStatus();
    if (state.points.length) fitMap(state.points.map(({ lat, lng }) => [lat, lng]));
  }));
  document.querySelectorAll('input[name="tool"]').forEach((input) => input.addEventListener('change', () => {
    if (input.checked) placementTool(input.value);
  }));
  linkParameter(elements.budget, elements['budget-slider'], changeParameter);
  elements.example.addEventListener('click', () => {
    const tour = state.task === 'tour';
    const points = (tour ? exampleTour : examplePoints).map((point) => ({ ...point }));
    if (tour) {
      interruptDemo();
      setBudget(45);
      placementTool('place');
    }
    changePoints(points);
    fitMap(points.map(({ lat, lng }) => [lat, lng]));
  });
  elements.clear.addEventListener('click', () => {
    interruptDemo();
    changePoints([]);
    if (state.task === 'tour') placementTool('start');
    elements.map.focus({ preventScroll: true });
  });
  elements.build.addEventListener('click', buildRoute);
  elements.example.disabled = false;
  elements.play.disabled = false;
  updateButtons();
  status('');
}

if (window.L) initialize(window.L);
else status('Карта не загрузилась. Проверьте интернет и перезагрузите страницу.', 'error');
