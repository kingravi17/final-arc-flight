// Optional browser regression. Run npm start and run node hold30.mjs with playwright-core and Edge.
// Use the real Singapore physics and controls, stepping the game clock independently of rendering.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--disable-webgl'],
})
const p = await browser.newPage({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 1,
  serviceWorkers: 'block',
})
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.setDefaultTimeout(10000)
const base = process.argv[2] || 'http://127.0.0.1:8080/'
const cdp = await p.context().newCDPSession(p)
const tick = (ms) => p.evaluate((ms) => window.tick(ms), ms)
const box = (s) => p.locator(s).boundingBox()
const hit = async (s, id = 0) => {
  const b = await box(s)
  return { x: b.x + 0.5 * b.width, y: b.y + 0.5 * b.height, id }
}
const send = (type, touchPoints = []) =>
  cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
const fly = (params = {}, held = {}) =>
  p.evaluate(
    async ([params, held]) => {
      if (!document.querySelector('#game').hidden)
        document.querySelector('#quit').click()
      const [mod, flight, ports] = await Promise.all([
        import('./controls.js'),
        import('./flight.js'),
        import('./ports.js'),
      ])
      const c = (window.c = {
        ...flight.daily('2026-12-18'),
        a: ports.default.find((a) => a.id === 'SIN'),
        takeoff: true,
        manual: false,
        seed: 2000,
        offset: 0,
        head: 0,
        cross: 0,
        hard: false,
        wet: false,
        time: 'Day',
        vis: 'Clear',
        ...params,
      })
      document.querySelector('#main').hidden = true
      let now = performance.now()
      window.tick = (ms) => {
        while (ms > 0 && !document.querySelector('#game').hidden) {
          const dt = Math.min(90, ms)
          now += dt
          ms -= dt
          window.sim(now)
        }
      }
      mod.initSound()
      mod.fly(
        c,
        () => {},
        (f) => (window.result = f),
        {
          begin: (c, f) => {
            window.f = f
          },
        },
        held,
      )
    },
    [params, held],
  )
const resize = async (w, h) => {
  await p.setViewportSize({ width: w, height: h })
  await p.waitForTimeout(100)
  await tick(150)
}
try {
  await p.addInitScript(() => {
    localStorage.setItem('arc-audio', 'off')
    const raf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (fn) => {
      if (fn.name === 'frame' && !document.querySelector('#game').hidden) {
        window.sim = fn
        return 0
      }
      return raf(fn)
    }
  })
  await p.route('**/*', (r) =>
    r.request().method() === 'GET' ? r.continue() : r.abort(),
  )
  await p.goto(base)
  await p.waitForSelector('#play:visible')

  const hot = async () => {
    for (const id of ['power', 'brake']) {
      const xy = await hit('#' + id)
      assert.ok(
        await p.evaluate(
          ([id, q]) =>
            document
              .getElementById(id)
              .contains(document.elementFromPoint(q.x, q.y)),
          [id, xy],
        ),
        id + ' receives hits',
      )
    }
  }
  const held = async (yes = true) =>
    assert.equal(
      await p.locator('#brake').getAttribute('aria-pressed'),
      String(yes),
    )
  const pressure = () => p.evaluate(() => window.f.brakePressure)
  const hint = () => p.innerText('#brake small')
  // The ground brake and the handedness setting both influence this row.
  // Check actual hit targets, including on the fallback cockpit.
  for (const side of ['left', 'right']) {
    await p.evaluate(side => localStorage.setItem('arc.stickLayout28', JSON.stringify({ side })), side)
    await p.reload()
    await p.waitForSelector('#play:visible')
    await fly({ manual: true, takeoff: true })
    await tick(300)
    if (await p.innerText('#camera') !== 'Cockpit') await p.tap('#camera')
    await resize(320, 568)
    assert.ok(await p.evaluate(() =>
      document.querySelector('#instruments').clientHeight === document.querySelector('#game').clientHeight
    ), 'The centreline and control row must use the same viewport height')
    for (const selector of ['#rudL', '#rudR', '#gear', '#flaps', '#brake']) {
      assert.ok(await p.locator(selector).evaluate(el => {
        const r = el.getBoundingClientRect()
        return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth &&
          el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      }), side + ' hand small phone ' + selector)
    }
    await resize(390, 844)
  }
  console.log('PASS both handedness settings in a 320 x 568 Advanced cockpit with brake')
  await p.evaluate(() => localStorage.removeItem('arc.stickLayout28'))
  await p.reload()
  await p.waitForSelector('#play:visible')
  // A second finger must be able to change configuration during a turn.
  await fly({ takeoff: false, gust: 0 })
  await tick(200)
  const primary = await hit('#stick', 5)
  primary.x += 28
  await send('touchStart', [primary])
  for (const [selector, id] of [['#gear', 6], ['#flaps', 7]]) {
    const other = await hit(selector, id)
    await send('touchStart', [primary, other])
    await send('touchEnd', [other])
    await tick(400)
  }
  assert.ok(await p.evaluate(() => f.gear < .95 && f.flaps < .97 && f.stickX > .4))
  const finger = await hit('#flaps', 8)
  await send('touchStart', [primary, finger])
  const target = await hit('#flapDetents span:last-child', 8)
  await send('touchMove', [primary, target])
  await send('touchEnd', [target])
  await tick(100)
  assert.ok(await p.evaluate(() => f.selectedFlaps === 1 && f.stickX > .4))
  await send('touchEnd')
  await tick(500)
  for (const key of ['1', '2', '3']) {
    await p.keyboard.press(key)
    assert.equal(await p.evaluate(() => f.selectedFlaps), 1, 'Panel key moved flaps')
    await p.keyboard.press(key)
  }
  await p.keyboard.press('5')
  assert.equal(await p.evaluate(() => f.selectedFlaps), .5)
  await p.keyboard.press('4')
  assert.equal(await p.evaluate(() => f.selectedFlaps), 0)
  await p.keyboard.press('6')
  assert.equal(await p.evaluate(() => f.selectedFlaps), 1)
  console.log('PASS two-thumb tap, hold and slide FLAPS, direct keyboard selections')
  await p.reload()
  await p.waitForSelector('#play:visible')
  await fly({ takeoff: false, gust: 0 })
  await tick(200)
  await p.tap('#gear')
  await tick(2500)
  assert.ok(await p.evaluate(() => f.gear > .45 && f.gear < .55))
  await tick(3100)
  assert.equal(await p.innerText('#gear b'), 'UP')
  await p.keyboard.press('g')
  await p.tap('#flaps')
  await tick(8200)
  assert.equal(await p.innerText('#flaps b'), '0%')
  await p.keyboard.press('f')
  // Sample 49.8% and 50% in separate frames. Both round to 50%, but
  // only the former should retain the in-transit arrow.
  await tick(3900)
  for (let i = 0; i < 15; i++) await tick(1000 / 60)
  assert.equal(await p.innerText('#flaps b'), '50%')
  assert.equal(await p.innerText('#gear b'), 'DOWN')
  await p.tap('#flaps')
  await tick(4300)
  assert.equal(await p.innerText('#flaps b'), '100%')
  await fly({ takeoff: false, gust: 0 })
  await tick(30500)
  await p.keyboard.press('g')
  await tick(5300)
  assert.ok(await p.locator('#gear.unsafe').count())
  assert.match(await p.innerText('#airPrompt'), /GEAR NOT DOWN/)
  await p.tap('#gear')
  await tick(1000)
  assert.match(await p.innerText('#airPrompt'), /GEAR EXTENDING/)
  await tick(4250)
  assert.equal(await p.innerText('#gear b'), 'DOWN')
  assert.equal(await p.locator('#gear.unsafe').count(), 0)
  console.log('PASS landing configuration, transit, low gear warning and lock')
  await fly({}, { KeyW: true })
  await tick(200)
  await p.keyboard.up('w')
  await hot()
  for (const key of [
    'w',
    's',
    'a',
    'd',
    'ArrowLeft',
    'ArrowRight',
    'ArrowDown',
    'ArrowUp',
    'Space',
    'h',
    'c',
    'c',
    'c',
    'h',
  ]) {
    await p.keyboard.press(key)
    await tick(120)
    await hot()
  }
  console.log('PASS inherited W, W/S arrows A/D Space H camera changes')
  const a = await hit('#brake', 1),
    b = await hit('#power', 2)
  await send('touchStart', [a])
  await held()
  await tick(500)
  assert.ok((await pressure()) > 0.86)
  await hot()
  await send('touchStart', [a, b])
  await tick(150)
  const range = await box('#power')
  await send('touchMove', [a, { ...b, y: range.y + range.height * 0.04 }])
  await tick(150)
  await held()
  assert.equal(await p.innerText('#power b'), '100%')
  await send('touchMove', [a, { ...b, y: range.y + range.height * 0.96 }])
  await tick(100)
  await held()
  assert.equal(await p.innerText('#power b'), '0%')
  await p.keyboard.down('Space')
  await send('touchCancel')
  await tick(150)
  await held()
  await p.keyboard.up('Space')
  await held(false)
  await tick(760)
  assert.ok((await pressure()) < 0.06)
  console.log(
    'PASS multitouch idle/full lever, touch cancel, Space takeover, brake pressure/release',
  )
  await send('touchStart', [a])
  await tick(250)
  await held()
  await p.keyboard.press('Escape')
  await held(false)
  await send('touchEnd')
  await p.click('#resume')
  await tick(200)
  await held(false)
  await hot()
  console.log('PASS pause, resume')
  for (const [w, h] of [
    [480, 320],
    [568, 320],
    [740, 360],
    [768, 1024],
    [1280, 800],
    [390, 844],
  ]) {
    await resize(w, h)
    await hot()
  }
  await fly({ takeoff: false })
  await tick(50)
  assert.equal(await box('#brake'), null)
  await p.evaluate(() => window.tick(72000))
  console.log(
    'touchdown',
    await p.evaluate(() => ({
      time: f.t,
      ground: f.ground,
      crash: f.crash,
      at: f.z,
    })),
  )
  assert.ok(await p.evaluate(() => f.ground))
  await hot()
  if ((await hint()) === 'WAIT') {
    await p.keyboard.down('Space')
    await tick(120)
    assert.equal(await hint(), 'RELEASE')
    await p.keyboard.up('Space')
    await p.evaluate(() => {
      for (let i = 0; i < 300 && !f.brakeCue; i++) window.tick(100)
    })
  }
  await hot()
  assert.equal(await hint(), 'HOLD')
  const anim = async () =>
    p.evaluate(
      () =>
        getComputedStyle(document.querySelector('#brake.now small'), '::before')
          .animationName,
    )
  assert.equal(await anim(), 'holdBrake')
  await p.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await anim(), 'none')
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  const pt = await hit('#brake')
  await send('touchStart', [pt])
  await tick(600)
  await held()
  assert.equal(await hint(), 'HELD')
  await p.evaluate(() => window.tick(36000))
  await send('touchEnd')
  console.log(
    'stopped',
    await p.evaluate(() => ({
      done: f.done,
      z: f.z,
      crash: f.crash,
      speed: f.v,
    })),
  )
  assert.ok(await p.evaluate(() => f.done && !f.crash))
  assert.deepEqual(errors, [])
  console.log(
    'PASS Singapore landing through full stop, timed cue, animation, reduced motion',
  )
} finally {
  await browser.close()
}
