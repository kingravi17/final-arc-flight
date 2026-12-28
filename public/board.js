import { daily, grade, day } from './flight.js'
export const codes =
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(
    ' ',
  )
// A controlled display name also protects pre-upgrade scores. Never send
// the local profile's free text to the public ranking service.
export function callsign25(pilot) {
  const squad=['Swift','Cloud','Comet','Kite','Falcon','Atlas','Lynx','Echo','Nova','Orion','Delta','Victor','Aero','Aspen','Cedar','Zenith']
  let n=5381
  for(const c of pilot) n=(Math.imul(33,n)^c.charCodeAt(0))>>>0
  return squad[n%16]+' '+String(Math.floor(n/16)%1000000).padStart(6,'0')
}
export function publicRow25({id25, ...row}) {
  return {...row,name:callsign25(id25)}
}
export function validate(b) {
  if (
    !b ||
    b.date !== day() ||
    ![b.pilot, b.attempt].every(
      (x) => typeof x === 'string' && /^[a-f0-9]{32}$/.test(x),
    ) ||
    typeof b.name !== 'string' ||
    !/^.[\p{L}\p{M}\d ._'-]{0,17}$/u.test(b.name) ||
    !/^\p{L}|^\d/u.test(b.name) ||
    !codes.includes(b.country)
  )
    return false
  const c = daily(),
    m = b.m
  if (
    !m ||
    ![m.seconds, m.stop].every(Number.isFinite) ||
    m.seconds < 1 ||
    m.seconds > 230 ||
    m.stop < -4550 ||
    m.stop > c.a.len + 3 ||
    typeof m.crash !== 'string'
  )
    return false
  if (
    m.stop + 4550 >
    m.seconds * 111 * Math.exp((c.a.elev * 0.3048 + 600) / 19400) + 4
  )
    return false
  if (m.crash)
    return (
      [
        'Runway excursion',
        'Missed runway',
        'Terrain strike',
        'Water impact',
        'Off runway',
        'Stall',
        'Hard impact',
        'Wing strike',
      ].includes(m.crash) && b.score === 0
    )

  if (
    ![m.td, m.offset, m.sink, m.bank, m.speed].every(Number.isFinite) ||
    m.speed < 114 ||
    m.speed > 215 ||
    m.seconds < 40 ||
    m.td < 0 ||
    Math.abs(m.offset) > 25 ||
    m.sink < 0 ||
    m.sink > 1050 ||
    m.bank < 0 ||
    m.bank > 15 ||
    m.stop > c.a.len
  )
    return false
  const dist = m.stop - m.td
  const ratio = Math.exp((c.a.elev * 0.3048) / 19400)
  if (
    m.seconds <
    (4550 + m.td) / (115 * ratio) + dist / (0.51444 * m.speed * ratio + 4)
  )
    return false
  return (
    dist > (m.speed - c.head - 3) ** 2 * (c.wet ? 0.042 : 0.035) &&
    dist < m.speed ** 2 * 0.26 &&
    grade(c, m).score === b.score
  )
}
export function localBoard(list, pilot) {
  const best = new Map()
  for (const r of list) {
    const prev = best.get(r.pilot)
    const score = r.m?.crash ? 0 : r.score
    best.set(r.pilot, {
      ...(prev && prev.score >= score ? prev : {...r,score}),
      attempts: (prev?.attempts || 0) + 1,
    })
  }
  const ranked = [...best.values()].filter(r=>r.score>0)
    .sort((a, b) => b.score - a.score)
  const rows = ranked
    .map(({ name, country, score, attempts }) => ({
      name,
      country,
      score,
      attempts,
    }))
  const rank = ranked.findIndex((r) => r.pilot === pilot) + 1 || null
  return {
    rows: rows.slice(0, 50),
    rank,
    pilots: best.size,
    attempts: list.length,
    crashes: list.filter((x) => x.m.crash).length,
    local: true,
  }
}
