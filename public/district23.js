// Location recipes, shared by every visit. These stylised typologies describe
// an area, not surveyed individual addresses. Each kit selects two designs
// per height band, so the extra instancing cost is bounded across all cities.
// Small plots: shop court, hip villa, mews, factory, divided house, patio.
// Medium: service core, gallery, hotel, mansard, port, stepped court.
// Tall: fin, pencil, terraced, three slabs, waterfront, setbacks.
const sites = {
  BOM: ['monsoon', '04', '01', '32', 0xd79465],
  DEL: ['sand', '50', '05', '05', 0xb16b51],
  BLR: ['monsoon', '40', '04', '24', 0x89a495],
  HYD: ['sand', '45', '51', '03', 0xe8ab83],
  MAA: ['monsoon', '01', '15', '20', 0xf0be67],
  CCU: ['brick', '20', '01', '52', 0xad8574],
  GOI: ['lagoon', '12', '23', '42', 0xe69b50],
  COK: ['lagoon', '10', '21', '24', 0xd7ddcd],
  PNQ: ['monsoon', '14', '50', '25', 0xb78563],
  JAI: ['sand', '54', '15', '50', 0xc87764],
  AMD: ['sand', '05', '10', '35', 0xbe956f],
  IXL: ['highland', '54', '50', '52', 0xaf825c],
  DXB: ['gulf', '53', '54', '10', 0xeec88b],
  SIN: ['strait', '13', '12', '34', 0x84bbae],
  LHR: ['brick', '23', '34', '51', 0xa18878],
  JFK: ['brick', '34', '40', '53', 0x726b64],
  SFO: ['pacific', '24', '54', '14', 0xe7ba94],
  FNC: ['lagoon', '15', '25', '42', 0xffe9d8],
  SXM: ['lagoon', '12', '12', '40', 0x85c4c4],
  INN: ['alpine', '21', '32', '52', 0xbf9066],
  PBH: ['highland', '12', '13', '25', 0xac6b47],
  SAN: ['pacific', '51', '52', '04', 0xe9c194],
  HKG: ['strait', '43', '10', '31', 0xc89c8d],
  HND: ['harbour', '32', '41', '50', 0x68929d],
  SYD: ['pacific', '13', '42', '24', 0xc69b73],
  MLE: ['lagoon', '04', '10', '32', 0x66b3b9],
  BKK: ['strait', '01', '21', '21', 0xd9934d],
  KTM: ['highland', '40', '01', '25', 0xb86849],
  CDG: ['limestone', '23', '35', '54', 0xb1a18b],
  ZRH: ['alpine', '23', '34', '02', 0xe0c4a0],
  LAX: ['pacific', '35', '42', '05', 0xd5b085],
  SEA: ['harbour', '23', '43', '54', 0x997968],
  CPT: ['pacific', '31', '20', '43', 0xb3967d],
  DOH: ['gulf', '50', '52', '41', 0xdec7a6],
  DPS: ['lagoon', '15', '21', '42', 0xd49865],
  GIB: ['limestone', '15', '32', '30', 0xe8b784],
}

// Rendered colour swatches. The final four colours drive large roof planes,
// which matter most when looking down from a steep bank.
const finishes = {
  monsoon: [
    0xcaa483, 0xf5dfb8, 0xa4b2ac, 0xd2cbc4, 0x806353, 0xd1ba9d, 0x80949d,
    0x706a62, 0xb46848,
  ],
  sand: [
    0xdfc699, 0xffe3bb, 0xd2a785, 0xa5816b, 0xc8b4a1, 0xb68c70, 0xd4b894,
    0xb5a699, 0x877d75,
  ],
  gulf: [
    0xffebd1, 0xf3d59c, 0xf5e3cb, 0xac977c, 0xc9c9bf, 0xe4cea8, 0x94867d,
    0xc0b7ad, 0xab8f66,
  ],
  strait: [
    0x98b8b1, 0xe8e7de, 0xdab895, 0x879eab, 0xe6d2b4, 0x486c83, 0x9e9b8e,
    0xaf734e, 0x6e7069,
  ],
  brick: [
    0xa6674c, 0x92584a, 0xdbb996, 0xc1b6a6, 0x8c776c, 0x544a48, 0x817876,
    0x675a54, 0x783c2c,
  ],
  pacific: [
    0xc9b79f, 0xf4ead3, 0x86a1a6, 0xb39c8d, 0xc3ccce, 0x9ca1a2, 0x565556,
    0xaf6552, 0x978472,
  ],
  lagoon: [
    0xffefd0, 0xdab78b, 0xe7a589, 0x8fbbb0, 0xfaf4de, 0xc36a45, 0x873e2f,
    0x407373, 0x77989f,
  ],
  alpine: [
    0xffedde, 0xedcca4, 0xd6c4b0, 0xae8977, 0xf1ede5, 0x844432, 0x644b3d,
    0x58535a, 0xb55839,
  ],
  highland: [
    0xffebcb, 0xf0d6ae, 0xb17752, 0xeac7a7, 0xd8ad86, 0x644436, 0x993d30,
    0x7c807d, 0xaa7358,
  ],
  harbour: [
    0xe2e2dc, 0xa9b2b8, 0x7c8c94, 0xb6aca1, 0xc6d3d3, 0x475767, 0x85949e,
    0x9ba1a2, 0x456b7c,
  ],
  limestone: [
    0xf2ddbd, 0xd1b795, 0xe3dbca, 0xc6bfb0, 0xa48872, 0x666c78, 0xb7795d,
    0x565964, 0x92939b,
  ],
}

const kits = new Map()
export function cityKit(id) {
  if (kits.has(id)) return kits.get(id)
  const [region, low, medium, high, accent] = sites[id] || sites.SFO
  const colors = finishes[region]
  const seed = [...id].reduce((n, c) => Math.imul(n, 131) + c.charCodeAt(0), 0)
  const mix = (Math.imul(seed, 2654435761) >>> 0) / 4294967296
  const walls = [...colors.slice(0, 5), accent]
  const glass =
    region === 'gulf'
      ? [0x8ac3bf, 0xd2ad78, 0x45697f, 0x488c99]
      : ['harbour', 'strait', 'pacific'].includes(region)
        ? [0x5699a7, 0x4e6274, 0xdcebee, 0x83a7ac]
        : [0x60899a, 0x465572, 0x889ea7, 0xb6b7ae]
  const kit = {
    id,
    seed,
    region,
    accent,
    mix,
    walls,
    glass,
    roofs: colors.slice(5),
    designs: [...low, ...medium, ...high].map(
      (d, i) => Number(d) + 6 * (i >> 1),
    ),
  }
  kits.set(id, kit)
  return kit
}

// A location hash is independent of flight seed, lighting, level of detail,
// iteration order and the number of plots discarded by the water mask.
export function parcelKey(x, z, seed) {
  let key =
    seed ^
    Math.imul(Math.round(x * 9), 0x9e3779b1) ^
    Math.imul(Math.round(z * 13), 0x85ebca77)
  key = Math.imul(key ^ (key >>> 16), 0x7feb352d)
  return (key ^ (key >>> 15)) >>> 0
}

export function regionalSlot(kit, item, base) {
  // Preserve handcrafted landmarks, companion wings and street-front details.
  // The old high-rise pass assigned most towers to a handful of profiles.
  // Give those plots access to the regional library as well.
  if (item.annex || item.civic || item.crown || item.podium) return -1
  const [x, z, , w, h, d] = item
  const tower = h > 43 && ((base >= 23 && base <= 30) || base >= 36)
  if ((base >= 21 && !tower) || Math.min(w, d) < 5 || h < 4.5) return -1
  const key = parcelKey(x, z, kit.seed)
  const district = parcelKey(Math.floor(x / 335), Math.floor(z / 286), kit.seed)
  const band = h < 15 ? 0 : h < 39 ? 2 : 4
  // Mix infill into each neighbourhood. There are still older buildings
  // between the new lots, more often in the smaller mixed-use districts.
  if ((key & 255) > (tower ? 48 : band === 0 ? 119 : band === 2 ? 153 : 191))
    return -1
  return band + (((key >>> 9) & 255) < (district & 1 ? 168 : 88) ? 0 : 1)
}

// All vertices stay inside one unit obstacle box. Split, offset and setback
// dimensions vary with the city. The renderer makes only the occupied meshes.
export function localModel(kit, slot, building, merge) {
  const shift = (kit.mix - 0.5) * 0.135
  const split = 0.57 + shift
  const prism = (x, z, w, d, lo, hi, family = 0) =>
    building(
      [
        [lo, w, d, x, z],
        [hi, w, d, x, z],
        [hi, 0, 0, x, z],
      ],
      family,
    )
  const gable = (x, z, w, d, y, ratio = 0.69) =>
    building(
      [
        [0, w, d, x, z],
        [y * ratio, w, d, x, z],
        [y, w * 0.8, 0, x, z],
      ],
      5,
    )
  const part = kit.designs[slot]
  switch (part) {
    case 0: // Two-storey street front with a narrow service wing
      return merge([
        prism(0, -0.19, 0.99, 0.62, 0, 0.78, 3),
        prism(-0.28, 0.303, 0.44, 0.355, 0, 1),
        prism(0.203, 0.235, 0.55, 0.226, 0, 0.48 + shift, 1),
      ])
    case 1: // Hipped bungalow and shorter garden pavilion
      return merge([
        gable((split - 1) / 2, 0, split, 0.98, 1, 0.66),
        gable(split / 2, 0.081, 0.994 - split, 0.69, 0.796, 0.68),
      ])
    case 2: // A raised brick firebreak divides offset gables
      return merge([
        gable(-0.27, -0.05, 0.46, 0.88, 1),
        gable(0.255, 0.024, 0.485, 0.94, 0.91 + shift),
        prism(-0.014, 0, 0.053, 0.866, 0, 0.955),
      ])
    case 3: // Twin workshop ridges next to a front office
      return merge([
        gable(-0.25, -0.14, 0.49, 0.716, 0.83, 0.81),
        gable(0.25, -0.14, 0.49, 0.716, 1, 0.78),
        prism(0.11, 0.35, 0.72, 0.251, 0, 0.6 + shift, 1),
      ])
    case 4: // Party wall, stair housing and open terrace
      return merge([
        prism((split - 1) / 2, 0, split, 0.98, 0, 0.83, 3),
        prism(split / 2, 0.05, 0.992 - split, 0.83, 0, 0.62 + shift),
        prism(-0.295, -0.26, 0.275, 0.36, 0.83, 1),
      ])
    case 5: // Enclosed sun court, taller return at one corner
      return merge([
        prism(0, -0.27, 1, 0.46, 0, 0.73),
        prism(-0.305, 0.232, 0.386, 0.53, 0, 0.59 + shift),
        prism(0.33, 0.216, 0.334, 0.51, 0, 1, 3),
      ])
    case 6: // External service shaft and windowed gallery wing
      return merge([
        prism(-0.123, -0.041, 0.74, 0.895, 0, 0.875, 3),
        prism(0.37, 0.13, 0.238, 0.722, 0, 1),
        prism(0.358, -0.241, 0.22, 0.334, 0, 0.63 + shift, 1),
      ])
    case 7: // Open arcade and inset entrance flanked by apartments
      return merge([
        prism(-0.332, 0, 0.326, 0.976, 0, 1, 3),
        prism(0.332, 0, 0.326, 0.976, 0, 0.79 + shift, 3),
        prism(0, -0.149, 0.35, 0.635, 0, 0.842, 1),
      ])
    case 8: // Waterfront hotel stepping back from the beach
      return building(
        [
          [0, 1, 1],
          [0.255, 1, 1],
          [0.255, 0.96, 0.76, 0, -0.12],
          [0.57, 0.96, 0.76, 0, -0.12],
          [0.57, 0.92, 0.47, 0, -0.265],
          [0.84, 0.92, 0.47, 0, -0.265],
          [0.84, 0.54, 0.29, shift, -0.308],
          [1, 0.54, 0.29, shift, -0.308],
          [1, 0, 0, shift, -0.308],
        ],
        3,
      )
    case 9: // Mansard with slender side gable
      return merge([
        building(
          [
            [0, 0.71, 0.974, -0.145],
            [0.736, 0.71, 0.974, -0.145],
            [0.91, 0.537, 0.689, -0.145],
            [1, 0.482, 0, -0.145],
          ],
          5,
        ),
        gable(0.357, 0.068, 0.279, 0.783, 0.805 + shift, 0.73),
      ])
    case 10: // Glazed office over a long service podium
      return merge([
        prism(0, 0, 0.976, 0.982, 0, 0.252),
        prism(-0.158, -0.04, 0.625, 0.852, 0.252, 0.931, 1),
        prism(0.238, 0.161, 0.16, 0.529, 0.252, 1, 3),
        prism(0.396, -0.085, 0.132, 0.737, 0.252, split),
      ])
    case 11: // Split courtyard with projecting stair ends
      return merge([
        prism(0, -0.31, 0.986, 0.38, 0, 0.81, 3),
        prism(-0.338, 0.177, 0.319, 0.593, 0, 1),
        prism(0.309, 0.083, 0.355, 0.402, 0, split, 1),
      ])
    case 12: // Glazed fin tower
      return merge([
        prism(0, 0, 0.99, 0.94, 0, 0.139),
        prism(-0.153, 0.044, 0.601, 0.74, 0.139, 0.913, 1),
        prism(0.239, 0.024, 0.171, 0.876, 0.139, 1),
        prism(0.412, 0.01, 0.147, 0.542, 0.139, 0.61 + shift, 1),
      ])
    case 13: // Tapered pencil with needle, faceted shaft
      return merge([
        building(
          [
            [0, 0.976, 0.94],
            [0.163, 0.976, 0.94],
            [0.163, 0.748, 0.834],
            [0.761, 0.47, 0.64],
            [0.92, 0.276, 0.31],
            [0.92, 0, 0],
          ],
          1,
        ),
        prism(0, 0, 0.064, 0.064, 0.92, 1),
      ])
    case 14: // Cascading residential terraces
      return merge([
        prism(-0.33, 0, 0.327, 0.986, 0, 1, 3),
        prism(0.027, 0.047, 0.377, 0.873, 0, 0.692 + shift, 1),
        prism(0.352, 0.081, 0.256, 0.72, 0, 0.359, 3),
      ])
    case 15: // Slender parallel apartment blocks on a continuous retail base
      return merge([
        prism(0, 0, 0.994, 0.958, 0, 0.129, 3),
        prism(-0.337, -0.032, 0.252, 0.836, 0.129, 1),
        prism(0.025, -0.092, 0.203, 0.717, 0.129, 0.661 + shift, 3),
        prism(0.34, 0.09, 0.213, 0.695, 0.129, 0.842, 1),
      ])
    case 16: // Sail crown leans into the water
      return merge([
        building(
          [
            [0, 0.99, 0.91],
            [0.212, 0.99, 0.91],
            [0.212, 0.785, 0.81, -0.069],
            [0.741, 0.539, 0.765, -0.189],
            [1, 0.18, 0.59, -0.355],
            [1, 0, 0, -0.355],
          ],
          1,
        ),
        prism(0.295, 0.022, 0.248, 0.658, 0, split, 3),
      ])
    case 17: // Stepped masonry office with roof lantern
      return building(
        [
          [0, 1, 0.996],
          [0.53, 1, 0.996],
          [0.53, 0.754, 0.73],
          [0.82, 0.754, 0.73],
          [0.82, 0.474, 0.52],
          [0.942, 0.474, 0.52],
          [0.942, 0.235, 0.224, shift],
          [1, 0.235, 0.224, shift],
          [1, 0, 0, shift],
        ],
        0,
      )
    default:
      throw new Error('Unknown regional profile')
  }
}

// An en-route city borrows the nearest local palette. Only the 36 airport
// regions are modelled, so intermediate towns are approximate. The longitude
// delta spans the dateline, and is scaled by latitude for polar routes.
export function nearestKit(coordinates, lat, lon) {
  let best = Infinity,
    id = 'SFO'
  const scale = Math.cos((lat * Math.PI) / 180)
  for (const code in coordinates) {
    const [a, b] = coordinates[code]
    const dx = (((lon - b + 540) % 360) - 180) * scale
    const distance = (a - lat) ** 2 + dx * dx
    if (distance < best) {
      best = distance
      id = code
    }
  }
  return cityKit(id)
}

// The cruise mesh consists of 10-triangle instances. Compound plots need at
// most three wings, including any higher core, and still take one draw per
// streamed tile. x,z are relative to the local lot in world axes. The last
// column is height above ground so the 100 m buried skirt never scales it.
const silhouettes = [
  [[0, 0, 0.979, 0.956, 1]],
  [
    [-0.225, 0, 0.55, 0.978, 1],
    [0.264, -0.097, 0.41, 0.663, 0.55],
  ],
  [
    [0, -0.26, 0.996, 0.48, 0.85],
    [-0.32, 0.247, 0.338, 0.484, 1],
    [0.352, 0.148, 0.286, 0.31, 0.622],
  ],
  [
    [-0.32, -0.104, 0.344, 0.767, 0.722],
    [0, 0.018, 0.28, 0.942, 1],
    [0.322, 0.126, 0.344, 0.642, 0.43],
  ],
  [
    [0, 0, 0.984, 0.976, 0.251],
    [0.072, -0.082, 0.578, 0.71, 1],
  ],
  [
    [-0.238, -0.032, 0.498, 0.923, 0.838],
    [0.188, 0.041, 0.327, 0.745, 1],
    [0.415, 0.121, 0.096, 0.535, 0.673],
  ],
  [
    [0, 0, 0.99, 0.99, 0.475],
    [-0.061, 0.06, 0.728, 0.749, 0.859],
    [-0.068, 0.1, 0.313, 0.413, 1],
  ],
  [
    [-0.329, 0, 0.255, 0.872, 1],
    [0.313, 0.031, 0.291, 0.908, 0.825],
    [0, -0.118, 0.348, 0.53, 0.203],
  ],
]

export function routeModel(kit, key, height) {
  const lo = height < 39 ? 0 : height < 90 ? 2 : 4
  const local = kit.designs[lo + (key & 1)]
  const roll = (key >>> 1) & 7
  if (roll < 3)
    return silhouettes[
      lo === 4 ? 5 + (local % 3) : lo === 2 ? 1 + (local % 4) : local % 3
    ]
  return silhouettes[lo === 4 ? roll : (key >>> 4) % 5]
}
