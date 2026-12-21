const osrm = 'https://routing.openstreetmap.de';
const modes = { foot: 'routed-foot', car: 'routed-car' };
let lastRequest = -Infinity;

function serviceUrl(method, points, mode, options) {
  const profile = modes[mode];
  const coordinates = points.map(({ lat, lng }) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(';');
  const url = new URL(`/${profile}/${method}/v1/driving/${coordinates}`, osrm);
  url.search = new URLSearchParams(options);
  return url;
}

async function fetchOsrm(url, signal) {
  while (performance.now() - lastRequest < 1100) {
    await new Promise((resolve) => setTimeout(resolve, 1100 - (performance.now() - lastRequest)));
  }
  signal.throwIfAborted();
  lastRequest = performance.now();
  const response = await fetch(url, { signal });
  if (response.status === 429) throw new Error('Сервис занят. Подождите немного и попробуйте ещё раз.');

  const payload = await response.json().catch(() => null);
  if (['NoRoute', 'NoSegment', 'NoTable'].includes(payload?.code)) {
    throw new Error('Маршрут в этом режиме не найден. Поставьте точки ближе к доступным улицам или дорожкам.');
  }
  if (!response.ok || payload?.code !== 'Ok') throw new Error('Сервис не вернул данные. Попробуйте ещё раз.');
  return payload;
}

export async function requestWalkingTimes(points, signal) {
  const { durations } = await fetchOsrm(serviceUrl('table', points, 'foot', { annotations: 'duration' }), signal);
  if (!Array.isArray(durations) || durations.length !== points.length || !durations.every((row) =>
    Array.isArray(row) && row.length === points.length && row.every((time) => time === null || (Number.isFinite(time) && time >= 0)))) {
    throw new Error('Сервис не вернул корректную матрицу времени. Попробуйте ещё раз.');
  }
  return durations;
}

export async function requestRoute(points, mode, signal) {
  const options = { overview: 'full', geometries: 'geojson', steps: 'false' };
  if (mode === 'foot') options.continue_straight = 'false';
  const payload = await fetchOsrm(serviceUrl('route', points, mode, options), signal);
  const route = payload.routes?.[0];
  if (route?.geometry?.type !== 'LineString'
    || !Array.isArray(route.geometry.coordinates) || route.geometry.coordinates.length < 2 || !Number.isFinite(route.distance)
    || !Number.isFinite(route.duration) || route.legs?.length !== points.length - 1) {
    throw new Error('Сервис не вернул маршрут. Попробуйте ещё раз.');
  }
  return { geometry: route.geometry, distance: route.distance, duration: route.duration, legs: route.legs, waypoints: payload.waypoints ?? [] };
}
