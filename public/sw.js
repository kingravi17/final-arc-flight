const version = 'final-arc-v32.0.0'
const shell = [
  '/',
  '/index.html',
  '/privacy.html','/support.html','/guide25.css',
  '/style.css',
  '/lobby.css',
  '/launch20.css',
  '/aero25.js', '/wingData25.js', '/architecture25.js', '/forms25.js', '/training25.css',
  '/inter.woff2',
  '/space-grotesk.woff2',
  '/academy20.js',
  '/ramp20.js',
  '/barlow.woff2',
  '/bold.woff2',
  '/display.woff2',
  '/apron.js',
  '/traffic.js',
  '/skyline.js',
  '/district23.js',
  '/carrier.js',
  '/carrierView.js',
  '/jetAudio24.js',
  '/terminal.js',
  '/people.js',
  ...Array.from({ length: 15 }, (_, i) => '/m' + i + '.webp'),
  '/app.js',
  '/radio.js',
  '/comms.js',
  '/comms.css',
  '/comms.json',
  '/tower19.mp3',
  '/pilot19.mp3',
  '/cover-SXM-Day.webp',
  '/cover-INN-Dusk.webp',
  '/cover-HND-Night.webp',
  '/alerts.mp3',
  '/relief.js',
  '/pilots.js',
  '/captains.webp',
  '/pilot.css',
  '/hud11.css',
  '/config30.css',
  '/coach.css',
  '/coach.js',
  '/review.css',
  '/trace14.css',
  '/trace14.js',
  '/deck12.css',
  '/dock.js',
  '/assist.css',
  '/assist.js',
  '/records.js',
  '/recorder.js',
  '/logbook.js',
  '/logbook.css',
  '/scope.js',
  '/scope.css',
  '/profiles.js',
  '/interior.js',
  '/impact.js',
  '/controls.js',
  '/missions.js',
  '/medals.js',
  '/surface15.js', '/district28.js', '/stick28.js', '/stick28.css',
  '/checkride27.js', '/sorties26.js', '/sorties26.css', '/emergency32.js', '/emergencyExam32.js',
  '/op32-gear.webp', '/op32-engine.webp', '/op32-brakes.webp',
  '/op33-reserve.webp', '/op33-flaps.webp', '/reserve33.js', '/flaps33.js', '/traction33.js',
  ...['wave','turn','scan','drop','glide'].map(id=>'/op26-'+id+'.webp'),
  '/light16.js',
  '/lens16.js',
  '/optics16.js',
  '/harbour15.js',
  '/performance15.js',
  '/fleet.js',
  '/realistic.js',
  '/dispatch.js',
  '/scene.js',
  '/instruments.js',
  '/three.js',
  '/airframe.js',
  '/environment.js',
  '/sky14.js',
  '/rain14.js',
  '/field14.js',
  '/airside18.js',
  '/stands18.js',
  '/sky14.webp',
  '/tower14.webp',
  '/flats14.webp',
  '/rock14.webp',
  '/render.js',
  '/flight.js',
  '/flare17.js',
  '/ports.js',
  '/board.js',
  '/app.webmanifest',
  '/icon192.png',
  '/icon512.png',
  '/geography.js',
  '/landscape.js',
  '/displays.js',
  '/cockpit.js',
  '/alerts.js',
  '/route.js',
  '/live.js',
  '/enroute.js',
  '/earth.js',
  '/coords.js',
  '/weather.js',
  '/terrain.js',
  '/terrain.wav',
]
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(version)
      await Promise.all(
        shell.map(async (path) => {
          const response = await fetch(path, { cache: 'reload' })
          if (!response.ok) throw Error(path)
          await cache.put(path, response)
        }),
      )
      await self.skipWaiting()
    })(),
  ),
)
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith('final-arc-') && k !== version) await caches.delete(k)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('message', (e) => e.ports[0]?.postMessage(version))
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  const site =
    /^\/(walls|ground)26(-1)?\.webp$/.test(u.pathname) ||
    /^\/(parcels27|district28)(-1)?\.webp$/.test(u.pathname) ||
    /^\/terraces25(-1)?\.webp$/.test(u.pathname) ||
    /^\/(cityday|citynight|amber|clear|overcast)24(-1)?\.webp$/.test(u.pathname) ||
    /^\/(airfields|meadow)22(-1)?\.webp$/.test(u.pathname) ||
    /^\/(cityday|citynight)21\.webp$/.test(u.pathname) ||
    /^\/(woodland|rooftops)20\.webp$/.test(u.pathname) ||
    /^\/(fields|moraine)19\.webp$/.test(u.pathname) ||
    /^\/(infield|fronts)18\.webp$/.test(u.pathname) ||
    /^\/(swell|grain|clear|amber|overcast)17\.webp$/.test(u.pathname) ||
    /^\/asphalt(2048|1024)\.webp$/.test(u.pathname) ||
    /^\/(meadow|fields|masonry|trees)15\.webp$/.test(u.pathname) ||
    /^\/cover-[A-Z]{3}-(Day|Dusk|Night)\.webp$/.test(u.pathname) ||
    ['/biome.jpg', '/cities.js'].includes(u.pathname) ||
    /^\/dem-[0-7]-[0-7]\.png$/.test(u.pathname) ||
    /^\/site-[A-Z]{3}\.js$/.test(u.pathname)
  if (!site && !shell.includes(u.pathname)) return
  e.respondWith(
    (async () => {
      const cache = await caches.open(version)
      const hit = await cache.match(u.pathname)
      if (hit) return hit
      const r = await fetch(e.request)
      if (r.ok && site) await cache.put(u.pathname, r.clone())
      return r
    })(),
  )
})
