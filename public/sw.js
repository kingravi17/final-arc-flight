const version = 'final-arc-v33.18.0'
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
  '/packs39.js', '/rotation38.js', '/survey38.js', '/scene38.js', '/flyover38.js', '/outlook38.js', '/outlook38.css',
  '/daily37.js', '/survey37.js', '/chart37.js', '/chart37.css', '/ground37.js', '/daylight37.js',
  '/radio.js',
  '/comms.js',
  '/comms.css',
  '/lines36.js', '/clips36.js',
  '/mira36.mp3', '/dev36.mp3', '/atc36.mp3',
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
  '/mayday35.js', '/voice35.js', '/clips35.js',
  '/crew35.mp3', '/crewAlt35.mp3', '/pilot35.mp3', '/pilotAlt35.mp3', '/tower35.mp3',
  '/radio34.js', '/radio34.css', '/goaround34.js', '/fuel34.js', '/diversion34.js',
  '/ledger34.js', '/runView34.js', '/runs34.js', '/runs34.css',
  '/cover-MAA-Day.webp', '/cover-BOM-Dusk.webp',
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
  '/hudson42.js','/hudsonUI42.js','/hudson42.css','/hudson42.webp','/hudsonCity42.js','/hudsonJet42.js','/hudsonBoats42.js','/hudsonScene42.js','/river42.js',
  '/erosion42.js','/exhaust42.js','/fighterFinish42.js','/material42.js','/clouds42.js','/water42.js','/shadows42.js',
  '/corridor41.js', '/wind41.js', '/facades41.js', '/collision41.js', '/impact41.js', '/flight.js',
  '/flare17.js',
  '/ports.js',
  '/board.js',
  '/app.webmanifest',
  '/icon192.png',
  '/icon512.png',
  '/aircraft51.js','/architecture51.js','/geography51.js',
  '/surface49.js','/currents49.js','/finish50.js','/nature53.js','/range50.js','/roof50.js','/leh50.js','/lehScene50.js','/lehLots50.js','/ladakh54.js','/lehRunway54.js','/valleyMap54.js','/peaks54.js',
  '/district48.js','/relief48.js','/linkRoads48.js','/horizonLook48.js',
  '/material47.js','/streetLook47.js','/shadow47.js','/massing47.js','/detailMesh47.js',
  '/cityTerrain46.js','/low46.js','/quarters46.js','/blocks46.js','/streets46.js','/traffic46.js','/heights46.js','/mapLayer46.js','/groves46.js','/aerial46.js',
  '/metro45.js','/metroSurface45.js','/metroOffsets45.js','/imagery45.js','/tiles45.js','/coverage45.js','/stream45.js','/streetMesh45.js',
  '/cityWorker45.js','/tilePaint45.js','/lattice45.js',
  '/survey44.html', '/survey44.css', '/survey44.js', '/geography.js', '/twin44.js', '/water44.js', '/runways44.js', '/bridges44.js',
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
  if(/^\/v45-\d{1,5}-\d{1,5}\.bin$/.test(u.pathname)){
    e.respondWith((async()=>{
      const cache=await caches.open(version+'-districts')
      const stored=await cache.match(u.pathname)
      if(stored)return stored
      const response=await fetch(e.request)
      if(response.ok)try{
        await cache.put(u.pathname,response.clone())
        const keys=await cache.keys()
        for(const k of keys.slice(0,Math.max(0,keys.length-32)))await cache.delete(k)
      }catch{}
      return response
    })())
    return
  }
  if(/^\/scenery\/20\d\d-\d\d-\d\d\/[a-f0-9]{64}\/(map\.json|ground\.webp|poster\.webp)$/.test(u.pathname)){
    e.respondWith((async()=>{
      const cache=await caches.open(version+'-maps')
      const cached=await cache.match(u.pathname)
      if(cached)return cached
      const r=await fetch(e.request)
      if(r.status===200){
        try{
          await cache.put(u.pathname,r.clone())
          const keys=await cache.keys()
          for(const k of keys.slice(0,Math.max(0,keys.length-18)))await cache.delete(k)
        }catch{}
      }
      return r
    })())
    return
  }
  const site =
    /^\/(groves|aerial|approach)46-[A-Z]{3}\.webp$/.test(u.pathname) ||
    u.pathname==='/distance48.webp' ||
    /^\/(photo46|close47|land49|land50|life50|alloy51)(-1)?\.webp$/.test(u.pathname) ||
    /^\/ladakh54(-1|-4)?\.webp$/.test(u.pathname) ||
    u.pathname==='/peaks54-IXL.bin' ||
    u.pathname==='/relief54-IXL.bin' ||
    /^\/nature53(-1|-4)?\.webp$/.test(u.pathname) ||
    /^\/facade52(-1|-4)?\.webp$/.test(u.pathname) ||
    /^\/(land50|life50|alloy51)-4\.webp$/.test(u.pathname) ||
    /^\/range50-[A-Z]{3}\.bin$/.test(u.pathname) ||
    /^\/elevation46-[A-Z]{3}\.bin$/.test(u.pathname) ||
    /^\/height46-[A-Z]{3}\.json$/.test(u.pathname) ||
    /^\/metro45-[A-Z]{3}\.webp$/.test(u.pathname) ||
    /^\/(ground|facades)45(-1)?\.webp$/.test(u.pathname) ||
    /^\/twin44-[A-Z]{3}\.json$/.test(u.pathname) ||
    /^\/(canopy|erosion|facade|paving|splash|riverNormals)42(-lite)?\.webp$/.test(u.pathname) ||
    /^\/(?:aerial|detail)38-(?:HYD|SFO|ZRH)\.(?:js|webp)$/.test(u.pathname) ||
    /^\/still38-(?:HYD|SFO|ZRH)\.webp$/.test(u.pathname) ||
    ['/aerial38.json','/detail38.json','/CDLA-Permissive-2.0.txt'].includes(u.pathname) ||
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
      // A browser with a full cache can still draw the current district.
      if (r.ok && site) try { await cache.put(u.pathname, r.clone()) } catch {}
      return r
    })(),
  )
})
