import test from 'node:test'
import assert from 'node:assert/strict'
import { start, step } from './public/flight.js'
import { checkLeg, checkOutcome, examBoard, stages, surprise } from './public/emergencyExam32.js'
import { incidents } from './public/sorties26.js'
import { selectSystem } from './public/reserve33.js'
import { loadSite } from './public/geography.js'

const sites = {}
async function fly(c, {missReverse = false, record = false} = {}) {
  const id = c.sortie.id
  c.geo = sites[c.a.id] ??= await loadSite(c.a)
  assert.ok(c.geo)
  const f = start(c), tape = []
  let gear = f.gear, throttle = f.power, brake = false, flare
  if (id === 'reserve') selectSystem(f, 'spoiler')
  if (id === 'flaps') throttle = 30
  for (let tick = 0; tick < 6000 && !f.done; tick++) {
    let x = 0, y = 0
    if (c.takeoff) {
      if (f.rejectAt32 && f.t-f.rejectAt32 >= .35) {
        throttle = Math.max(0, throttle-4)
        brake = true
      } else {
        if (f.rolling && f.v >= 136) y = 1
        if (!f.rolling && f.h > 8) gear = 0
        x = f.correct32 || 0
      }
    } else {
      if (id === 'gear') {
        gear = f.gearJam32 ? 0 : 1
        x = f.bearing26 === 'right' ? 1 : f.bearing26 === 'left' ? -1 : 0
      }
      if (id === 'flaps' && f.v <= 150) throttle = 45
      if (f.h*3.28084 <= 25) flare ??= f.t
      if (flare != null && !f.contact && f.t-flare < (id === 'flaps' ? .5 : .38)) y = 1
      if (f.ground) {
        throttle = 0
        if (id === 'brakes') {
          const ui = {}
          c.sortie.hud(c, f, (k,v) => { ui[k] = v }, '', false)
          const water = /WATER IN|STANDING WATER/.test(ui.airWind)
          if (f.slipRisk32 >= .73 || (water && f.v >= 65)) brake = false
          else if (f.slipRisk32 <= .11) brake = true
        } else brake = true
        if (id === 'reserve' && !missReverse) {
          if (f.engage33 == null && f.t-f.touch >= .25) selectSystem(f, 'reverse')
          if (f.revOn && f.v <= 60) selectSystem(f, 'reverse')
        }
      }
    }
    f.stickX = x
    f.stickY = y
    f.lever = throttle
    const flaps = id === 'flaps' ? .5 : f.flaps
    step(f, c, { x, y, gear, flaps, throttle, brake }, 1/60)
    if (record && (tick % 6 === 0 || f.done)) tape.push({...f})
  }
  assert.ok(f.done)
  return { f, tape, ...checkOutcome(c,f) }
}

test('Three distinct flights from five cover all 60 orders, repeatably from both seats', async () => {
  const roster = incidents.map(m => m.id)
  assert.deepEqual(roster.slice().sort(), ['brakes','engine','flaps','gear','reserve'])
  assert.deepEqual(stages, ['gear','engine','brakes'])
  const draws = new Map(), branches = new Set()
  for (let i = 0; i < 512; i++) {
    const plan = surprise(i*2356713)
    assert.deepEqual(plan, surprise(plan.seed))
    assert.equal(plan.order.length, 3)
    assert.equal(new Set(plan.order).size, 3)
    assert.ok(plan.order.every(id => roster.includes(id)))
    draws.set(plan.order.join(), plan)
  }
  assert.equal(draws.size, 60)
  for (const plan of draws.values()) {
    let chase
    for (const cockpit of [false,true]) {
      let previous = [], points = 0
      for (const [index, id] of plan.order.entries()) {
        const c = checkLeg(previous, cockpit, plan)
        assert.equal(c.sortie.id, id)
        assert.equal(c.pilotView, cockpit)
        const r = await fly(c)
        assert.ok(r.report.ok, JSON.stringify([plan.seed,id,r.f.failed,r.f.crash,r.report.tip]))
        assert.ok(r.report.score > 0 && r.report.score <= 1000)
        points += r.report.score
        assert.equal(r.points, points)
        assert.equal(r.full, index === 2)
        assert.equal(r.clean, index === 2)
        assert.deepEqual(r.legs.slice(0,-1), previous)
        previous = r.legs
        if (id === 'engine') branches.add(previous.at(-1).branch)
      }
      assert.throws(() => checkLeg(previous,cockpit,plan), /already complete/)
      assert.deepEqual(plan, surprise(plan.seed))
      if (cockpit) assert.deepEqual(previous, chase)
      else chase = previous
    }
  }
  assert.deepEqual(branches, new Set(['Abort','L engine','R engine']))
})

// Use the actual briefing, results and link handlers, with in-memory storage,
// a private clipboard and only the controls rendered on the current page.
function board(t) {
  const scores = new Map(), ui = { scores }
  function page(html) {
    ui.html = html
    ui.controls = {}
    for (const [,id] of html.matchAll(/id="(\w+)"/g)) ui.controls[id] = {}
  }
  function stub(name,value) {
    const old = Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(() => {
      if (old) Object.defineProperty(globalThis,name,old)
      else delete globalThis[name]
    })
  }
  stub('document',{querySelector:s => ui.controls[s.slice(1)]})
  stub('navigator',{clipboard:{writeText:link => { ui.link = link }}})
  ui.exam = examBoard(page, c => { ui.c = c }, k => scores.get(k),
    (k,v) => scores.set(k,v), (c,tape) => { ui.replay = {c,tape} })
  return ui
}

// A shared challenge with both new arrivals and a rejected departure.
const plan = surprise(358220376)
const hash = '#draw-'+plan.seed.toString(36)

test('A shared draw conceals later faults, preserves replay evidence and saves clean records', async t => {
  const ui = board(t)
  assert.deepEqual(plan.order, ['reserve','flaps','engine'])
  assert.ok(plan.rejectSpeed32)
  assert.ok(ui.exam.openDraw(hash))
  await ui.controls.share33.onclick()
  const link = ui.link
  assert.equal(new URL(link).hash, hash)
  ui.controls.examSeat.selectedIndex = 1
  for (let i = 0; i < 3; i++) {
    assert.equal((ui.html.match(/Unknown/g) || []).length, 2-i)
    assert.equal(ui.controls.examSeat.selectedIndex, 1)
    ui.controls.startExam.onclick()
    const { c } = ui
    assert.equal(c.pilotView, true)
    assert.deepEqual(c.check32.plan, plan)
    const r = await fly(c, {record:true})
    assert.ok(r.report.ok)
    if (i < 2) {
      const hud = {}
      for (const frame of r.tape) {
        c.sortie.hud(c,frame,(k,v) => { hud[k] = v },'',true)
        assert.doesNotMatch(hud.airPrompt, /TAP|ARM|PULL|STOW|RELEASE|SET |HOLD|REVERSE/)
      }
    }
    ui.exam.result(c,r.f,r.tape)
    ui.controls.review.onclick()
    assert.equal(ui.replay.c, c)
    assert.equal(ui.replay.tape, r.tape)
    if (i < 2) {
      assert.equal(ui.scores.size, 0)
      assert.ok(!ui.controls.same33 && !ui.controls.share33)
      ui.controls.nextExam.onclick()
    } else {
      assert.match(ui.html, /Check passed/)
      assert.equal(ui.scores.get('surprise-check32'), r.points)
      assert.equal(ui.scores.get('set33-Abort-Half flaps-Hydraulic loss'), r.points)
      assert.deepEqual(ui.scores.get('draws33'), [[plan.seed,r.points]])
      assert.match(ui.html, /New draw best/)
    }
  }
  ui.link = ''
  await ui.controls.share33.onclick()
  assert.equal(ui.link, link)
  ui.controls.same33.onclick()
  assert.ok(ui.html.includes('Best '+ui.scores.get('surprise-check32')))
  ui.controls.startExam.onclick()
  assert.deepEqual(ui.c.check32.plan, plan)
  assert.deepEqual(ui.c.check32.previous, [])
  assert.ok(ui.c.pilotView)
})

test('Failed or restarted draws do not save scores and repeat uses the original seed', async t => {
  const ui = board(t)
  for (const bad of ['#draw-', '#draw--1', '#draw-abc!', '#draw-'+(2**32).toString(36)])
    assert.equal(ui.exam.openDraw(bad), false)
  assert.ok(ui.exam.openDraw(hash))
  ui.controls.startExam.onclick()
  const failed = await fly(ui.c, {missReverse:true})
  assert.ok(!failed.report.ok && failed.legs[0].failed && !failed.full && !failed.clean)
  ui.exam.result(ui.c,failed.f,failed.tape)
  assert.match(ui.html, /Check ended/)
  assert.equal((ui.html.match(/Unknown/g) || []).length, 2)
  assert.equal(ui.scores.size, 0)
  ui.controls.same33.onclick()
  for (let i = 0; i < 3; i++) {
    ui.controls.startExam.onclick()
    assert.deepEqual(ui.c.check32.plan, plan)
    if (i === 1) ui.c.check32.restarted = true
    const r = await fly(ui.c)
    assert.ok(r.report.ok && !r.clean)
    ui.exam.result(ui.c,r.f,r.tape)
    if (i < 2) ui.controls.nextExam.onclick()
  }
  assert.match(ui.html, /Practice complete/)
  assert.equal(ui.scores.size, 0)
})
