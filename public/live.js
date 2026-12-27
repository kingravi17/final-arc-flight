import { position } from './earth.js'
import { clamp } from './flight.js'
const rad = Math.PI / 180
export async function refreshWeather(c) {
  if (!c.live || c.loading) return
  c.loading = true
  const r = c.route
  const ctl = new AbortController(),
    timer = setTimeout(() => ctl.abort(), 9000)
  try {
    const n = clamp(Math.ceil(r.km / 300), 2, 12)
    const points = Array.from({ length: n + 1 }, (_, i) =>
      position(r, (r.length * i) / n),
    )
    const params = new URLSearchParams({
      latitude: points.map((p) => p.lat.toFixed(3)).join(','),
      longitude: points.map((p) => p.lon.toFixed(3)).join(','),
      current:
        'temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,cloud_cover,visibility,wind_speed_300hPa,wind_direction_300hPa',
      wind_speed_unit: 'kn',
    })
    const response = await fetch(
      'https://api.open-meteo.com/v1/forecast?' + params,
      { signal: ctl.signal, cache: 'no-store' },
    )
    if (!response.ok) throw Error()
    const list = (await response.json()).map((q) => q.current)
    if (
      list.length !== n + 1 ||
      list.some(
        (w) =>
          !w ||
          ![
            'temperature_2m',
            'wind_speed_10m',
            'wind_direction_10m',
            'weather_code',
          ].every((k) => Number.isFinite(w[k])) ||
          !Number.isFinite(Date.parse(w.time + 'Z')) ||
          Math.abs(Date.now() - Date.parse(w.time + 'Z')) > 5400000,
      )
    )
      throw Error()
    c.observations = list
    c.stale = false
  } catch {
    c.stale = true
  } finally {
    clearTimeout(timer)
    c.loading = false
    c.nextWeather = Date.now() + (c.stale ? 180000 : 900000)
  }
}
export function conditions(c, s, height, course) {
  if (!c.live) return
  const data = c.observations
  if (!data) {
    c.report = 'Offline · manual weather'
    return
  }
  const q = clamp(s / c.route.length) * (data.length - 1),
    i = Math.floor(q),
    a = data[i],
    b = data[Math.min(i + 1, data.length - 1)],
    w = q % 1
  const high = clamp(height / 8800)
  function component(obs, fn) {
    const surface =
      obs.wind_speed_10m * fn((obs.wind_direction_10m - course) * rad)
    const aloft =
      Number.isFinite(obs.wind_speed_300hPa) &&
      Number.isFinite(obs.wind_direction_300hPa)
        ? obs.wind_speed_300hPa * fn((obs.wind_direction_300hPa - course) * rad)
        : surface
    return surface + (aloft - surface) * high
  }
  const blend = (fn) => component(a, fn) * (1 - w) + component(b, fn) * w
  const obs = w < 0.5 ? a : b,
    code = obs.weather_code
  const cross = -blend(Math.sin),
    head = blend(Math.cos)
  c.cross = clamp(cross, -25 - 75 * high, 25 + 75 * high)
  c.head = clamp(head, -10 - 120 * high, 20 + 110 * high)
  const capped = c.cross !== cross || c.head !== head
  c.wet = code >= 51
  c.gust = clamp(
    ((obs.wind_gusts_10m ?? 0) - obs.wind_speed_10m) * 0.38,
    0.24,
    4,
  )
  c.vis =
    high > 0.5
      ? 'Clear'
      : code >= 95
        ? 'Storm'
        : c.wet
          ? 'Rain'
          : code === 45 || code === 48 || (obs.visibility ?? 10000) < 1000
            ? 'Fog'
            : (obs.visibility ?? 10000) < 6500
              ? 'Haze'
              : 'Clear'
  c.cover = obs.cloud_cover ?? 50
  c.report =
    (c.stale ? 'Cached' : 'Live') +
    ' ' +
    obs.time.slice(11, 16) +
    'Z · ' +
    Math.round(obs.temperature_2m) +
    '°C surface · ' +
    (code >= 95
      ? 'Storm'
      : code >= 71 && code <= 77
        ? 'Snow'
        : c.wet
          ? 'Rain'
          : code === 3
            ? 'Overcast'
            : code === 45 || code === 48
              ? 'Fog'
              : code > 0
                ? 'Clouds'
                : 'Clear') +
    (capped ? ' · wind limited' : '')
}
