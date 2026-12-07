// PackingPropMeshes.ts
// Owns: runtime primitive mesh generators (rounded box, frustum/cylinder, sphere, torus) and the data
// definitions (parts, size, pile slot) of the ten packing props. No scene access, no state except a mesh cache.
// Units are cm. Prop local frame: origin at the centre of the base, +Y up, +X length, +Z depth.

export type ShapeDef =
  | {k: "box"; w: number; h: number; d: number; r?: number}
  | {k: "cyl"; rb: number; rt: number; h: number}
  | {k: "sph"}
  | {k: "tor"; R: number; r: number}

export interface PartDef {
  shape: ShapeDef
  pos: [number, number, number]
  rot?: [number, number, number] // degrees
  scale?: [number, number, number]
  col: [number, number, number]
}

export interface PropDef {
  id: string
  name: string
  parts: PartDef[]
  size: [number, number, number] // footprint w,h,d in cm (pile scale)
  pile: {x: number; z: number; lift: number; yaw: number}
  packedScale: number
  lieRadius?: number // upright bottles lie down on their side (this radius, cm) when packed
}

// ---------------------------------------------------------------- mesh generators
const cache: {[key: string]: RenderMesh} = {}

interface V {
  p: number[]
  n: number[]
}

function finish(verts: V[], idx: number[]): RenderMesh {
  // Auto-fix winding: front face must be CCW seen from outside (matches the vertex normals).
  for (let i = 0; i < idx.length; i += 3) {
    const a = verts[idx[i]].p
    const b = verts[idx[i + 1]].p
    const c = verts[idx[i + 2]].p
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2]
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
    const an = verts[idx[i]].n, bn = verts[idx[i + 1]].n, cn = verts[idx[i + 2]].n
    const d = nx * (an[0] + bn[0] + cn[0]) + ny * (an[1] + bn[1] + cn[1]) + nz * (an[2] + bn[2] + cn[2])
    if (d < 0) {
      const t = idx[i + 1]
      idx[i + 1] = idx[i + 2]
      idx[i + 2] = t
    }
  }
  const b = new MeshBuilder([
    {name: "position", components: 3},
    {name: "normal", components: 3, normalized: true},
    {name: "texture0", components: 2}
  ])
  b.topology = MeshTopology.Triangles
  b.indexType = MeshIndexType.UInt16
  const flat: number[] = []
  for (const v of verts) flat.push(v.p[0], v.p[1], v.p[2], v.n[0], v.n[1], v.n[2], 0, 0)
  b.appendVerticesInterleaved(flat)
  b.appendIndices(idx)
  const m = b.getMesh()
  b.updateMesh()
  return m
}

function roundedBox(w: number, h: number, d: number, rIn: number): RenderMesh {
  const H = [w / 2, h / 2, d / 2]
  const r = Math.max(0, Math.min(rIn, Math.min(H[0], H[1], H[2]) * 0.95))
  const I = [H[0] - r, H[1] - r, H[2] - r]
  const alphas = [45, 30, 15, 0].map((a) => Math.tan((a * Math.PI) / 180))
  const samples = (axis: number): number[] => {
    const lo = alphas.map((t) => -(I[axis] + r * t))
    const hi = alphas.slice().reverse().map((t) => I[axis] + r * t)
    return lo.concat(hi)
  }
  const verts: V[] = []
  const idx: number[] = []
  for (let a = 0; a < 3; a++) {
    for (const s of [-1, 1]) {
      const b = (a + 1) % 3
      const c = (a + 2) % 3
      const sb = samples(b)
      const sc = samples(c)
      const base = verts.length
      for (let i = 0; i < sb.length; i++) {
        for (let j = 0; j < sc.length; j++) {
          const P = [0, 0, 0]
          P[a] = s * H[a]
          P[b] = sb[i]
          P[c] = sc[j]
          const q = [0, 1, 2].map((k) => Math.max(-I[k], Math.min(I[k], P[k])))
          let nv = [P[0] - q[0], P[1] - q[1], P[2] - q[2]]
          const len = Math.sqrt(nv[0] * nv[0] + nv[1] * nv[1] + nv[2] * nv[2])
          if (len < 1e-6) {
            nv = [0, 0, 0]
            nv[a] = s
          } else nv = [nv[0] / len, nv[1] / len, nv[2] / len]
          verts.push({p: [q[0] + nv[0] * r, q[1] + nv[1] * r, q[2] + nv[2] * r], n: nv})
        }
      }
      const nc = sc.length
      for (let i = 0; i < sb.length - 1; i++) {
        for (let j = 0; j < nc - 1; j++) {
          const v00 = base + i * nc + j
          const v01 = v00 + 1
          const v10 = v00 + nc
          const v11 = v10 + 1
          idx.push(v00, v10, v11, v00, v11, v01)
        }
      }
    }
  }
  return finish(verts, idx)
}

function frustum(rb: number, rt: number, h: number): RenderMesh {
  const seg = 28
  const verts: V[] = []
  const idx: number[] = []
  const slope = rb - rt
  const nl = Math.sqrt(h * h + slope * slope)
  for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * Math.PI * 2
    const cx = Math.cos(t), sz = Math.sin(t)
    const n = [(cx * h) / nl, slope / nl, (sz * h) / nl]
    verts.push({p: [cx * rb, -h / 2, sz * rb], n})
    verts.push({p: [cx * rt, h / 2, sz * rt], n})
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3
    idx.push(a, c, b, b, c, d)
  }
  for (const top of [false, true]) {
    const y = top ? h / 2 : -h / 2
    const r = top ? rt : rb
    const n = [0, top ? 1 : -1, 0]
    const ctr = verts.length
    verts.push({p: [0, y, 0], n})
    for (let i = 0; i <= seg; i++) {
      const t = (i / seg) * Math.PI * 2
      verts.push({p: [Math.cos(t) * r, y, Math.sin(t) * r], n})
    }
    for (let i = 0; i < seg; i++) idx.push(ctr, ctr + 1 + i, ctr + 2 + i)
  }
  return finish(verts, idx)
}

function sphere(): RenderMesh {
  const lat = 10, lon = 18
  const verts: V[] = []
  const idx: number[] = []
  for (let i = 0; i <= lat; i++) {
    const th = (i / lat) * Math.PI
    for (let j = 0; j <= lon; j++) {
      const ph = (j / lon) * Math.PI * 2
      const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]
      verts.push({p: n.slice(), n})
    }
  }
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * (lon + 1) + j
      idx.push(a, a + lon + 1, a + 1, a + 1, a + lon + 1, a + lon + 2)
    }
  }
  return finish(verts, idx)
}

function torus(R: number, r: number): RenderMesh {
  const maj = 32, min = 10
  const verts: V[] = []
  const idx: number[] = []
  for (let i = 0; i <= maj; i++) {
    const u = (i / maj) * Math.PI * 2
    for (let j = 0; j <= min; j++) {
      const v = (j / min) * Math.PI * 2
      const n = [Math.cos(v) * Math.cos(u), Math.sin(v), Math.cos(v) * Math.sin(u)]
      verts.push({p: [(R + r * Math.cos(v)) * Math.cos(u), r * Math.sin(v), (R + r * Math.cos(v)) * Math.sin(u)], n})
    }
  }
  for (let i = 0; i < maj; i++) {
    for (let j = 0; j < min; j++) {
      const a = i * (min + 1) + j
      idx.push(a, a + min + 1, a + 1, a + 1, a + min + 1, a + min + 2)
    }
  }
  return finish(verts, idx)
}

export function meshFor(s: ShapeDef): RenderMesh {
  let key = ""
  if (s.k === "box") key = "b" + s.w + "," + s.h + "," + s.d + "," + (s.r || 0)
  else if (s.k === "cyl") key = "c" + s.rb + "," + s.rt + "," + s.h
  else if (s.k === "sph") key = "s"
  else key = "t" + s.R + "," + s.r
  let m = cache[key]
  if (!m) {
    if (s.k === "box") m = roundedBox(s.w, s.h, s.d, s.r || 0)
    else if (s.k === "cyl") m = frustum(s.rb, s.rt, s.h)
    else if (s.k === "sph") m = sphere()
    else m = torus(s.R, s.r)
    cache[key] = m
  }
  return m
}

// ---------------------------------------------------------------- part helpers
type C = [number, number, number]
const box = (w: number, h: number, d: number, x: number, y: number, z: number, col: C, r: number = 0.4, rot?: C): PartDef => ({
  shape: {k: "box", w, h, d, r}, pos: [x, y, z], rot, col
})
// cylinder / frustum with its axis along Y
const cylY = (rb: number, rt: number, h: number, x: number, y: number, z: number, col: C): PartDef => ({
  shape: {k: "cyl", rb, rt, h}, pos: [x, y, z], col
})
// cylinder / frustum lying along X (rb at -X end, rt at +X end)
const cylX = (rb: number, rt: number, len: number, x: number, y: number, z: number, col: C): PartDef => ({
  shape: {k: "cyl", rb: rt, rt: rb, h: len}, pos: [x, y, z], rot: [0, 0, 90], col
})
const ball = (sx: number, sy: number, sz: number, x: number, y: number, z: number, col: C): PartDef => ({
  shape: {k: "sph"}, pos: [x, y, z], scale: [sx, sy, sz], col
})
const ring = (R: number, r: number, x: number, y: number, z: number, col: C): PartDef => ({
  shape: {k: "tor", R, r}, pos: [x, y, z], col
})

// Bright, distinct, additive-display-safe colours (nothing dark)
const JEANS: C = [0.22, 0.46, 1]
const JEANS2: C = [0.36, 0.6, 1]
const STITCH: C = [0.75, 0.88, 1]
const TAN: C = [1, 0.74, 0.3]
const GOLD: C = [1, 0.82, 0.2]
const YEL: C = [1, 0.84, 0.18]
const YEL2: C = [1, 0.93, 0.45]
const ORANGE: C = [1, 0.58, 0.12]
const CORAL: C = [1, 0.4, 0.3]
const RED: C = [1, 0.25, 0.4]
const CREAM: C = [1, 0.96, 0.82]
const PINKW: C = [1, 0.7, 0.8]
const GREEN: C = [0.2, 0.85, 0.45]
const WHITE: C = [0.95, 0.97, 1]
const CYAN: C = [0.1, 0.88, 1]
const MAGENTA: C = [1, 0.3, 0.7]
const VIOLET: C = [0.72, 0.42, 1]
const LIME: C = [0.55, 1, 0.25]
const SKY: C = [0.5, 0.8, 1]
const TEAL: C = [0.05, 0.75, 0.82]
const TEAL2: C = [0.02, 0.58, 0.7]

function shoe(z: number): PartDef[] {
  return [
    box(28, 2, 10.2, 0, 1, z, CREAM, 0.9),
    box(14, 6.4, 9.4, -6.5, 5.1, z, RED, 1.6),
    ball(8.2, 4.4, 4.8, 6.8, 4.2, z, RED),
    box(7, 0.9, 6.6, -8, 8.3, z, PINKW, 0.4),
    box(9, 0.7, 4.2, 1.6, 7.7, z, WHITE, 0.3, [0, 0, -14]),
    box(1.8, 4.2, 9.6, -13, 5, z, WHITE, 0.6)
  ]
}

// ---------------------------------------------------------------- prop definitions
// pile: x/z of the prop base centre on the floor (floor y = -95) in PanRig-local space (the rig adds its home offset, so the heap sits
// directly in front of suitcase 1, between it and the viewer); lift above the floor, yaw in degrees. Stacked props (sunglasses on
// trousers, charger and passport on the T-shirt) share a base prop's footprint with a lift.
export const PROP_DEFS: PropDef[] = [
  {
    id: "trousers", name: "Trousers", size: [35, 7.2, 24], packedScale: 0.42,
    pile: {x: -21.5, z: -34, lift: 0, yaw: 2},
    parts: [
      // two folded leg layers (darker bottom, lighter top)
      box(35, 3.6, 24, 0, 1.8, 0, JEANS, 1.2),
      box(32.5, 3.4, 23, 0.5, 5.3, 0, JEANS2, 1.2),
      // hem cuffs at the leg ends (right)
      box(2.6, 7.3, 24.2, 16.7, 3.65, 0, STITCH, 0.6),
      // waistband with belt, loops and gold buckle (left)
      box(3.6, 7.4, 24.6, -16.7, 3.7, 0, JEANS, 0.6),
      box(1.6, 7.6, 24.8, -16.7, 3.8, 0, TAN, 0.4),
      box(2.4, 7.8, 3.4, -16.7, 3.9, 0, GOLD, 0.5),
      box(1.2, 0.5, 1.8, -14.7, 7.1, -8, TAN, 0.2),
      box(1.2, 0.5, 1.8, -14.7, 7.1, 8, TAN, 0.2),
      // front pockets, fly stitch and back-pocket patch
      box(7, 0.35, 5.5, -9, 7.0, 7.5, STITCH, 0.15),
      box(7, 0.35, 5.5, -9, 7.0, -7.5, STITCH, 0.15),
      box(20, 0.35, 0.7, 4, 7.0, 0, STITCH, 0.15),
      box(6.5, 0.4, 6.5, 8, 7.05, 6, JEANS, 0.5)
    ]
  },
  {
    id: "tshirt", name: "T-shirt", size: [30, 4, 22], packedScale: 0.42,
    pile: {x: 13, z: -33, lift: 0, yaw: -4},
    parts: [
      box(24, 2.4, 22, 0, 1.2, 0, YEL, 1),
      box(22, 1.8, 20, 0, 3.3, 0, YEL2, 0.9),
      box(7, 3.9, 11, -12.4, 1.95, -5.5, ORANGE, 0.9, [0, 14, 0]),
      box(7, 3.9, 11, 12.4, 1.95, -5.5, ORANGE, 0.9, [0, -14, 0]),
      ring(3, 0.7, 0, 4.2, -8.5, CORAL),
      box(8, 0.4, 5, 0, 4.25, 3, CORAL, 0.2)
    ]
  },
  {
    id: "shoes", name: "Shoes", size: [58, 9, 12], packedScale: 0.34,
    pile: {x: -10, z: -54.5, lift: 0, yaw: 0},
    parts: shoe(0).map((p) => ({...p, pos: [p.pos[0] - 14.5, p.pos[1], p.pos[2] - 0.5] as [number, number, number]})).concat(
      shoe(0).map((p) => ({...p, pos: [p.pos[0] + 14.5, p.pos[1], p.pos[2] + 0.5] as [number, number, number]}))
    )
  },
  {
    id: "hat", name: "Hat", size: [26, 10.4, 26], packedScale: 0.42,
    pile: {x: 50, z: -47, lift: 0, yaw: 0},
    parts: [
      cylY(13, 13, 1.2, 0, 0.6, 0, GREEN),
      cylY(8, 7, 8.6, 0, 5.5, 0, GREEN),
      cylY(8.3, 8.3, 2, 0, 3.2, 0, CORAL)
    ]
  },
  {
    id: "deodorant", name: "Deodorant", size: [5, 15.5, 5], packedScale: 0.6, lieRadius: 2.5,
    pile: {x: 25, z: -56, lift: 0, yaw: 0},
    parts: [
      cylY(2.5, 2.5, 11, 0, 5.5, 0, WHITE),
      cylY(2.58, 2.58, 4.5, 0, 4.2, 0, MAGENTA),
      cylY(2.2, 2.2, 4.5, 0, 13.25, 0, CYAN),
      box(1.2, 1.2, 0.7, 0, 15.2, 0.9, WHITE, 0.2)
    ]
  },
  {
    id: "showergel", name: "Shower gel", size: [6, 21.8, 6], packedScale: 0.6, lieRadius: 3,
    pile: {x: 32.5, z: -56, lift: 0, yaw: 0},
    parts: [
      cylY(3, 3, 14, 0, 7, 0, VIOLET),
      cylY(3.05, 3.05, 7, 0, 7, 0, PINKW),
      cylY(3, 1.6, 2.5, 0, 15.25, 0, VIOLET),
      cylY(1.6, 1.6, 1, 0, 16.9, 0, WHITE),
      box(3.8, 3.8, 3.8, 0, 19.3, 0, ORANGE, 1.0)
    ]
  },
  {
    id: "toothbrush", name: "Toothbrush", size: [19, 2.8, 2.4], packedScale: 0.7,
    pile: {x: 46, z: -30, lift: 0, yaw: 8},
    parts: [
      box(11, 1.2, 2.2, -4, 0.6, 0, LIME, 0.5),
      box(4.2, 0.9, 1.2, 3.6, 0.45, 0, LIME, 0.4),
      box(4.2, 1.0, 2.2, 7.4, 0.5, 0, LIME, 0.5),
      box(3.8, 1.2, 1.8, 7.4, 1.6, 0, WHITE, 0.3),
      box(3.8, 0.5, 1.8, 7.4, 2.35, 0, CYAN, 0.2)
    ]
  },
  {
    id: "sunglasses", name: "Sunglasses", size: [15.4, 3, 12], packedScale: 0.6,
    pile: {x: -31, z: -36, lift: 7.2, yaw: 15},
    parts: [
      cylY(3.3, 3.3, 0.7, -4.2, 0.9, 0, ORANGE),
      cylY(3.3, 3.3, 0.7, 4.2, 0.9, 0, ORANGE),
      ring(3.4, 0.65, -4.2, 1.1, 0, MAGENTA),
      ring(3.4, 0.65, 4.2, 1.1, 0, MAGENTA),
      box(2.6, 0.9, 0.9, 0, 1.4, -0.4, MAGENTA, 0.3),
      box(0.9, 0.9, 8.5, -7.6, 1.1, 4.2, MAGENTA, 0.3),
      box(0.9, 0.9, 8.5, 7.6, 1.1, 4.2, MAGENTA, 0.3)
    ]
  },
  {
    id: "charger", name: "Charger", size: [20, 3.2, 12], packedScale: 0.6,
    pile: {x: 20.5, z: -31, lift: 4, yaw: 0},
    parts: [
      box(5.6, 3.2, 5.6, -8, 1.6, 0, WHITE, 0.7),
      box(1.8, 0.4, 0.6, -11.6, 1.6, 1.3, GOLD, 0.1),
      box(1.8, 0.4, 0.6, -11.6, 1.6, -1.3, GOLD, 0.1),
      box(3.6, 0.9, 0.9, -3.4, 0.5, 0, SKY, 0.3),
      ring(4.5, 0.55, 3.5, 0.55, 0, SKY),
      box(2.2, 1.2, 3.2, 3.5, 0.6, 6.2, WHITE, 0.4)
    ]
  },
  {
    id: "passport", name: "Passport", size: [9, 1.8, 13], packedScale: 0.8,
    pile: {x: 4, z: -35, lift: 4, yaw: -15},
    parts: [
      box(9, 1.5, 13, 0, 0.75, 0, TEAL, 0.5),
      box(0.9, 1.6, 13.1, -4.3, 0.8, 0, TEAL2, 0.3),
      cylY(2.2, 2.2, 0.3, 0.3, 1.6, -1.8, GOLD),
      cylY(1.5, 1.5, 0.35, 0.3, 1.65, -1.8, TEAL),
      box(2.6, 0.35, 0.5, 0.3, 1.7, -1.8, GOLD, 0.1),
      box(0.5, 0.35, 2.6, 0.3, 1.7, -1.8, GOLD, 0.1),
      box(5.2, 0.3, 0.6, 0.3, 1.6, 3.2, GOLD, 0.1),
      box(3.6, 0.3, 0.6, 0.3, 1.6, 4.4, GOLD, 0.1)
    ]
  }
]

export function propDefById(id: string): PropDef | null {
  for (const d of PROP_DEFS) if (d.id === id) return d
  return null
}
