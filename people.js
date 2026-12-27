import * as T from './three.js'
// One articulated crowd. Each foot stays planted during the support half of its stride.
export function crowd(root) {
  const group = new T.Group(),
    count = 28
  root.add(group)
  const joints = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 8),
    new T.MeshPhongMaterial({ shininess: 6, specular: 0x111111 }),
    count * 40,
  )
  const shade = new T.InstancedMesh(
    new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      color: 0x131926,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
    count * 3,
  )
  group.add(joints, shade)
  joints.frustumCulled = shade.frustumCulled = false
  const obj = new T.Object3D(),
    col = new T.Color(),
    pi = Math.PI
  const colors = [0x244d76, 0x8f4031, 0xdad3bd, 0x395046, 0x784465],
    skin = [0xb4724a, 0xe3ad89, 0x764433, 0x955c3c]
  function walk(time) {
    let n = 0,
      h = 0
    for (let i = 0; i < count; i++) {
      const crew = i < 8,
        sign = i % 2 ? 1 : -1,
        size = 0.92 + 0.026 * (i % 5)
      const speed = 1.08 + 0.09 * (i % 4)
      const dist = time * speed
      const x = sign * (((dist + i * 21.37 + 41) % 82) - 41),
        z = crew ? 3.6 + i * 0.62 : -1.35 - (i % 2) * 1.65
      const y = crew ? 0.03 : (i % 3) * 4 + 0.15
      const cycle = (dist / (1.23 * size) + 0.37 * i) % 1
      const rise = 0.035 * Math.cos(4 * pi * (cycle - 0.25))
      const hip = 0.91 + rise
      const vest = crew ? (i % 2 ? 0xe8fb2d : 0xff640e) : colors[i % 5],
        pants = crew ? 0x233245 : colors[(i + 2) % 5],
        face = skin[i % 4],
        boot = 0x16171c,
        stripe = 0xd2dad5
      function part(a, b, d, w, l, r, color, angle = 0) {
        obj.position.set(x + a * size * sign, y + b * size, z + d * size)
        obj.rotation.z = angle * sign
        obj.scale.set(w * size, l * size, r * size)
        obj.updateMatrix()
        joints.setMatrixAt(n, obj.matrix)
        if (!initialized) joints.setColorAt(n, col.setHex(color))
        n++
      }
      function link(ax, ay, bx, by, d, r, color) {
        part(
          (ax + bx) / 2,
          (ay + by) / 2,
          d,
          r,
          Math.hypot(ax - bx, ay - by) * 0.61,
          r * 0.95,
          color,
          Math.atan2(ax - bx, by - ay),
        )
      }
      function shadow(a, d, w, r) {
        obj.position.set(x + a * size * sign, y + 0.01, z + d * size)
        obj.rotation.z = 0
        obj.scale.set(w, 1, r)
        obj.updateMatrix()
        shade.setMatrixAt(h++, obj.matrix)
      }
      shadow(-0.18, 0, 0.59, 0.23)
      part(0, hip, 0, 0.157, 0.155, 0.183, pants)
      part(0.015, hip + 0.27, 0, 0.158, 0.321, 0.221, vest, -0.07)
      part(0.018, hip + 0.13, 0, 0.154, 0.17, 0.185, vest)
      part(0.042, hip + 0.525, 0, 0.079, 0.106, 0.08, face)
      part(0.065, hip + 0.68, 0, 0.112, 0.148, 0.101, face)
      part(0.168, hip + 0.665, 0, 0.027, 0.027, 0.024, face)
      part(0.025, hip + 0.734, 0, 0.104, 0.108, 0.105, boot)
      if (crew) {
        part(0.055, hip + 0.785, 0, 0.141, 0.091, 0.131, 0xf2eee2)
        part(0.09, hip + 0.759, 0, 0.171, 0.018, 0.146, 0xf1f0eb)
        for (const a of [0.178, 0.264])
          part(0.015, hip + a, 0, 0.167, 0.024, 0.227, stripe)
      }
      for (const k of [-1, 1]) {
        const phase = (cycle + (k > 0 ? 0.5 : 0)) % 1
        const foot =
          phase < 0.5
            ? 0.3075 - phase * 1.23
            : -0.3075 * Math.cos(2 * pi * (phase - 0.5))
        const ankle =
          0.104 +
          (phase < 0.5 ? 0 : 0.16 * Math.sin(2 * pi * (phase - 0.5)) ** 1.5)
        const d = 0.094 * k,
          dy = hip - ankle
        const bend =
          Math.sqrt(Math.max(0.001, 0.449 ** 2 - (foot * foot + dy * dy) / 4)) /
          Math.hypot(foot, dy)
        const knee = foot * 0.5 + dy * bend,
          ky = (hip + ankle) * 0.5 + foot * bend
        link(0, hip, knee, ky, d, 0.102, pants)
        link(knee, ky, foot, ankle, d, 0.077, pants)
        part(knee, ky, d, 0.082, 0.085, 0.08, pants)
        part(foot + 0.047, ankle - 0.043, d, 0.143, 0.064, 0.077, boot)
        shadow(foot + 0.035, d, 0.16, 0.093)
        const arm = -0.225 * Math.cos(2 * pi * phase)
        const elbow = arm * 0.62 - 0.04,
          ey = hip + 0.17 + arm * arm,
          hand = arm + 0.065,
          hy = hip - 0.06 + Math.abs(arm) * 0.33
        link(
          0.025,
          hip + 0.432,
          elbow,
          ey,
          k * 0.217,
          0.082,
          crew ? pants : vest,
        )
        link(elbow, ey, hand, hy, k * 0.227, 0.059, crew ? pants : face)
        part(hand, hy - 0.05, k * 0.227, 0.048, 0.08, 0.045, crew ? boot : face)
        if (crew) {
          part(0.057, hip + 0.684, k * 0.111, 0.058, 0.069, 0.033, 0xe5aa12)
          part(0.061, hip + 0.409, k * 0.144, 0.101, 0.032, 0.047, stripe)
        }
      }
    }
    joints.count = n
    joints.instanceMatrix.needsUpdate = shade.instanceMatrix.needsUpdate = true
    initialized = true
  }
  let initialized = false
  return { group, walk }
}
