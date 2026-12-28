// Fictional block-fuel model in kilograms. The daily seed never depends on
// wall-clock time. Each aircraft burns fuel on its own simulation clock.
const flow = [1.62, 1.10, 2.12, 1.75]
const maxFlow = c => c.carrier ? flow[3] : flow[c.aircraft] ?? flow[0]

export function fuelState(c) {
  // Size the route supply for cruise plus climb, arrival and a reserve.
  // Local sorties have about seven minutes at approach thrust. An explicit
  // quantity allows deterministic low-fuel scenarios and simulator tests.
  const metres = c.route?.length || 0
  const nominal = maxFlow(c) * (metres ? 580 + metres / 145 * .54 : 185)
  const kg = Number.isFinite(c.fuelKg) ? Math.max(0,c.fuelKg) : Math.round(nominal)
  return { startFuelKg:kg, fuelKg:kg, fuelPct:kg > 0 ? 100 : 0,
    fuelFlow:0, fuelOut:kg === 0, fuelWarning:kg === 0 ? 'FUEL EMPTY' : '' }
}

// The actual spool state drives burn, including thrust reversers. An engine
// failure cuts its share of consumption even when autopilot is commanding power.
export function burnFuel(f,c,dt) {
  if (f.fuelKg == null) Object.assign(f,fuelState(c))
  const p = Math.max(0, Math.min(1, (f.power || 0) / 100))
  const fraction = c.sortie?.powerOut || f.fuelOut ? 0 : f.engineAt32 ? .5 : 1
  const afterburner = c.carrier ? 1.65 * Math.max(0, (p-.88)/.12) : 0
  f.fuelFlow = maxFlow(c) * fraction *
    (.083 + .917 * p * Math.sqrt(p) + .22 * (f.reverse || 0) + afterburner)
  f.fuelKg = Math.max(0, f.fuelKg - dt*f.fuelFlow)
  f.fuelPct = f.startFuelKg ? 100 * f.fuelKg / f.startFuelKg : 0
  f.fuelWarning = f.fuelKg === 0 ? 'FUEL EMPTY' :
    f.fuelPct <= 8 ? 'FUEL CRITICAL' : f.fuelPct <= 20 ? 'LOW FUEL' : ''
  if (f.fuelKg === 0) {
    f.fuelOut = true
    f.fuelFlow = f.power = f.reverse = 0
    f.revOn = false
    if(f.ap) f.ap = false
  }
}
