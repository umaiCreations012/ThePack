import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

const IDS = ["trousers", "tshirt", "shoes", "hat", "deodorant", "showergel", "toothbrush", "sunglasses", "charger", "passport"]
const MARGIN = 0.02

// Panel extents in the panel's own frame (cm): [halfWidth, yMin, yMax] around the host origin.
const LIST_EXT = {hw: 30, y0: -43.5, y1: 36.6} // list + progress HUD above + bag controls + view pan control below
const TRIP_EXT = {hw: 25, y0: -14.5, y1: 14.5}
const DOORUI_EXT = {hw: 26.2, y0: -19.7, y1: 55} // buttons below, door check panel at its tallest (12 rows + Close) above
const QUEST_EXT = {hw: 29, y0: -15.3, y1: 15.3}
const LABEL_EXT = {hw: 13, y0: -2.8, y1: 2.8} // compact one-line plate (name, count, slim bar)
const ZONES = ["leftFront", "rightFront", "main", "topLid"]
// what gets packed where for the "nothing covers the suitcase" check (five in main so a second layer exists)
const PACKING: [string, string][] = [
  ["passport", "leftFront"], ["charger", "leftFront"], ["toothbrush", "rightFront"], ["sunglasses", "rightFront"],
  ["trousers", "main"], ["tshirt", "main"], ["shoes", "main"], ["deodorant", "main"], ["hat", "main"], ["showergel", "topLid"],
]
const TOAST_EXT = {hw: 27, y0: -3.1, y1: 3.1}
const POPUP_EXT = {hw: 26, y0: -7.8, y1: 7.8} // shorter popup: Close moved into the title row

// Layout check from the real default view of the preview camera (the only camera the lens has): the suitcase, questionnaire, zone labels,
// toast / popup anchors and all ten props are inside the view window; the list, trip card and door UI sit to the sides, fully outside it
// (never cut by the frame edge) and come fully inside when the view pan turns the head toward them; every panel faces the eye (and
// an eye at the origin) with dot > 0.6; no two panels overlap.
@component
export class PackingX20LayoutInViewScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    const vp = H.viewPan()
    vp.setEnabled(true)
    await vp.reset(0)
    H.expectRigAtRest()
    await H.fresh(tap, {type: "beach", flying: true})
    await sleep(1200)
    const cam = H.mainCamera().cam
    const camT = H.mainCamera().obj.getTransform()
    const eye = camT.getWorldPosition()
    const fwd = camT.back
    print("[x20] camera at " + eye.x.toFixed(1) + "," + eye.y.toFixed(1) + "," + eye.z.toFixed(1) + " aspect " + cam.aspect.toFixed(3) + " fovDeg " + ((cam.fov * 180) / Math.PI).toFixed(1))

    const inView = (p: vec3): boolean => {
      const d = p.sub(eye)
      if (d.dot(fwd) <= 0) return false
      const s = cam.worldSpaceToScreenSpace(p)
      return s.x > MARGIN && s.x < 1 - MARGIN && s.y > MARGIN && s.y < 1 - MARGIN
    }
    const corners = (o: SceneObject, e: {hw: number; y0: number; y1: number}): vec3[] => {
      const m = o.getTransform().getWorldTransform()
      const out: vec3[] = []
      for (const sx of [-1, 1]) for (const y of [e.y0, e.y1]) out.push(m.multiplyPoint(new vec3(sx * e.hw, y, 0)))
      return out
    }
    const count = (pts: vec3[]): number => pts.filter((p) => inView(p)).length
    const need = (name: string): SceneObject => {
      const o = H.findObject(name)
      if (!o) throw new Error("object not found: " + name)
      return o
    }
    const screenRect = (pts: vec3[]): number[] => {
      let x0 = 9, y0 = 9, x1 = -9, y1 = -9
      for (const p of pts) {
        const s = cam.worldSpaceToScreenSpace(p)
        x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y)
      }
      return [x0, y0, x1, y1]
    }
    const rectsApart = (a: number[], b: number[]): boolean => a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1]

    // ---- everything of the main task is in the default view
    const bag = need("Bag1")
    const bt = bag.getTransform()
    const bs = bt.getWorldScale()
    const bm = bt.getWorldTransform()
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const p = bm.multiplyPoint(new vec3(sx * 0.5, sy * 0.5, sz * 0.5))
      if (!inView(p)) throw new Error("suitcase corner out of view " + p.x.toFixed(0) + "," + p.y.toFixed(0) + "," + p.z.toFixed(0) + " size " + bs.x.toFixed(0))
    }
    // all four corners inside the window (names the element and its screen rect when not)
    const allIn = (n: string, pts: vec3[]): void => {
      const k = count(pts)
      if (k !== 4) throw new Error(n + " not fully in view (" + k + " of 4 corners), screen rect " + screenRect(pts).map((v) => v.toFixed(3)).join(","))
    }
    const q = need("QuestionnairePanel")
    allIn("questionnaire", corners(q, QUEST_EXT))
    const labelRects: number[][] = []
    for (const z of ["leftFront", "rightFront", "main", "topLid"]) {
      const c = corners(need("ZoneLabel_B1_" + z), LABEL_EXT)
      allIn("label " + z, c)
      labelRects.push(screenRect(c))
    }
    for (let i = 0; i < labelRects.length; i++) {
      for (let j = i + 1; j < labelRects.length; j++) expect(rectsApart(labelRects[i], labelRects[j])).toBe(true)
    }
    const toast = need("StatusToast")
    const popup = need("ZoneContentsPanel")
    const toastC = corners(toast, TOAST_EXT)
    const popupC = corners(popup, POPUP_EXT)
    allIn("toast", toastC)
    allIn("popup", popupC)
    const pile = H.pile()
    const pm = pile.getSceneObject().getTransform().getWorldTransform()
    for (const id of IDS) {
      const s = pile.getPropState(id)
      expect(s.enabled).toBe(true)
      const b = pile.getPropBounds(id)
      if (!b) throw new Error("no bounds for " + id)
      for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) {
        const p = pm.multiplyPoint(new vec3(x, y, z))
        if (!inView(p)) throw new Error("prop " + id + " corner out of view at " + p.x.toFixed(0) + "," + p.y.toFixed(0) + "," + p.z.toFixed(0))
      }
    }

    // ---- the side panels are never half cut by the frame: all four corners inside or all four outside
    const list = need("PackingListPanel")
    const trip = need("TripDetails")
    const doorUi = need("DoorUIRoot")
    const sides: [string, vec3[]][] = [
      ["list", corners(list, LIST_EXT)],
      ["trip", corners(trip, TRIP_EXT)],
      ["doorUI", corners(doorUi, DOORUI_EXT)],
    ]
    for (const [n, c] of sides) {
      const k = count(c)
      if (k !== 0 && k !== 4) throw new Error(n + " is cut by the frame edge (" + k + " of 4 corners inside)")
    }

    // ---- facing: forward vector (panel front = local +Z) towards the eye, and towards an eye at the origin
    const facing: [string, SceneObject][] = [
      ["questionnaire", q], ["list", list], ["trip", trip], ["doorUI", doorUi], ["toast", toast], ["popup", popup],
      ["label_main", need("ZoneLabel_B1_main")], ["label_topLid", need("ZoneLabel_B1_topLid")],
    ]
    for (const [n, o] of facing) {
      const t = o.getTransform()
      const nrm = t.getWorldRotation().multiplyVec3(new vec3(0, 0, 1)).normalize()
      const pos = t.getWorldPosition()
      for (const e of [eye, new vec3(0, 0, 0)]) {
        const to = e.sub(pos).normalize()
        const dot = nrm.dot(to)
        if (dot <= 0.6) throw new Error(n + " does not face the eye (dot " + dot.toFixed(2) + ")")
      }
    }

    // ---- no overlaps: toast, popup, questionnaire and the labels in the default view; side panels by heading from the eye
    // The setup panel and the zone labels share the space above the bag, so they are never shown together.
    const labelsShown = (): number => ZONES.filter((z) => need("ZoneLabel_B1_" + z).isEnabledInHierarchy).length
    H.main().questionnaireUI.showQuestionnaire()
    await sleep(200)
    expect(labelsShown()).toBe(0)
    H.main().questionnaireUI.collapseQuestionnaire()
    await sleep(200)
    expect(labelsShown()).toBe(4)
    expect(rectsApart(screenRect(toastC), screenRect(popupC))).toBe(true)
    for (const r of labelRects) {
      expect(rectsApart(screenRect(toastC), r)).toBe(true)
      expect(rectsApart(screenRect(popupC), r)).toBe(true)
    }
    const headings: [string, number, number][] = []
    for (const [n, o, e] of [["list", list, LIST_EXT], ["trip", trip, TRIP_EXT], ["doorUI", doorUi, DOORUI_EXT], ["questionnaire", q, QUEST_EXT]] as [string, SceneObject, {hw: number; y0: number; y1: number}][]) {
      let lo = 999, hi = -999
      for (const sx of [-1, 1]) {
        const p = o.getTransform().getWorldTransform().multiplyPoint(new vec3(sx * e.hw, 0, 0))
        const a = (Math.atan2(p.x - eye.x, -(p.z - eye.z)) * 180) / Math.PI
        lo = Math.min(lo, a); hi = Math.max(hi, a)
      }
      headings.push([n, lo, hi])
    }
    for (let i = 0; i < headings.length; i++) {
      for (let j = i + 1; j < headings.length; j++) {
        const a = headings[i], b = headings[j]
        if (!(a[2] < b[1] || b[2] < a[1])) throw new Error("panels overlap in heading: " + a[0] + " / " + b[0])
      }
    }

    // ---- the pan brings the side panels fully into view
    if (vp.isEnabled()) {
      for (const [n, o, e] of [["list", list, LIST_EXT], ["trip", trip, TRIP_EXT], ["doorUI", doorUi, DOORUI_EXT]] as [string, SceneObject, {hw: number; y0: number; y1: number}][]) {
        const yaw = vp.yawToward(o.getTransform().getWorldPosition())
        await vp.panTo(yaw, 0.01)
        await sleep(100)
        const k = count(corners(o, e))
        if (k !== 4) throw new Error(n + " not fully in view after the pan to " + yaw.toFixed(1) + " deg (" + k + " of 4 corners)")
      }
      await vp.panTo(0, 0.01)
    }
    H.expectRigAtRest()

    // ---- nothing covers the suitcase top, the packed props or their flight
    // top face of the suitcase plus its four zone quads (screen rect)
    const boxTop = (o: SceneObject): vec3[] => {
      const m = o.getTransform().getWorldTransform()
      const out: vec3[] = []
      for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) out.push(m.multiplyPoint(new vec3(sx, 0.5, sz)))
      return out
    }
    const topRect = (bagN: number): number[] => {
      let pts = boxTop(need("Bag" + bagN))
      for (const z of ZONES) pts = pts.concat(boxTop(need("Zone_B" + bagN + "_" + z)))
      return screenRect(pts)
    }
    const propRect = (id: string): number[] => {
      const b = pile.getPropBounds(id)!
      const m = pile.getSceneObject().getTransform().getWorldTransform()
      const pts: vec3[] = []
      for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) pts.push(m.multiplyPoint(new vec3(x, y, z)))
      return screenRect(pts)
    }
    const rectOf = (name: string, e: {hw: number; y0: number; y1: number}): number[] => screenRect(corners(need(name), e))
    const fmt = (r: number[]): string => r.map((v) => v.toFixed(3)).join(",")
    const apart = (an: string, a: number[], bn: string, b: number[]): void => {
      if (!rectsApart(a, b)) throw new Error(an + " [" + fmt(a) + "] overlaps " + bn + " [" + fmt(b) + "]")
    }
    const labelNames = (bagN: number): string[] => ZONES.map((z) => "ZoneLabel_B" + bagN + "_" + z)
    const overlays = (): [string, number[]][] => {
      const out: [string, number[]][] = labelNames(1).map((n) => [n, rectOf(n, LABEL_EXT)] as [string, number[]])
      out.push(["toast", rectOf("StatusToast", TOAST_EXT)], ["popup", rectOf("ZoneContentsPanel", POPUP_EXT)])
      return out
    }
    for (const [n, r] of overlays()) apart(n, r, "suitcase top", topRect(1))
    // with everything still in the pile, no name tag covers the suitcase top and every tag is inside the window
    for (const id of IDS) {
      const tc = pile.getTagCorners(id)
      if (!tc) throw new Error("pile prop without a name tag: " + id)
      allIn("tag " + id, tc)
      apart("tag " + id, screenRect(tc), "suitcase top", topRect(1))
    }

    // every frame while packing and hopping: no flying prop crosses a label / toast / popup rect, and (in 3D) every prop
    // stays in front of the label plane
    const labelZ = need("ZoneLabel_B1_main").getTransform().getLocalPosition().z
    let samples = 0
    let highest = 1 // smallest screen y reached by a prop
    let violation = ""
    const sampler = this.createEvent("UpdateEvent")
    sampler.bind(() => {
      const ov = overlays()
      for (const [id] of PACKING) {
        const s = pile.getPropState(id)
        if (!s.enabled || (s.location === "pile" && !s.animating)) continue
        samples++
        const r = propRect(id)
        highest = Math.min(highest, r[1])
        for (const [n, o] of ov) if (!violation && !rectsApart(r, o)) violation = id + " [" + fmt(r) + "] crosses " + n + " [" + fmt(o) + "]"
        if (!violation && pile.getPropBounds(id)!.min[2] <= labelZ + 2) violation = id + " reaches the label plane"
      }
    })
    const settle = async (): Promise<void> => {
      await sleep(100)
      let g = 0
      while (pile.isAnyAnimating() && g++ < 60) await sleep(100)
    }
    for (const [id, zone] of PACKING) {
      await H.pack(tap, id, zone)
      await settle()
    }
    // zone-to-zone hops, including from the upper layer of the main compartment
    await H.pack(tap, "hat", "topLid")
    await settle()
    await H.pack(tap, "hat", "main")
    await settle()
    sampler.enabled = false
    print("[x20] prop samples " + samples + ", highest prop screen y " + highest.toFixed(3) + ", lowest label edge " +
      Math.max(...labelNames(1).map((n) => rectOf(n, LABEL_EXT)[3])).toFixed(3) + ", suitcase top starts " + topRect(1)[1].toFixed(3))
    if (violation) throw new Error(violation)
    expect(samples).toBeGreaterThan(PACKING.length)
    for (const [id] of PACKING) {
      expect(pile.getPropState(id).location !== "pile").toBe(true)
      expect(pile.getTagCorners(id)).toBe(null)
      for (const [n, o] of overlays()) apart(id, propRect(id), n, o)
    }

    // ---- second bag: its labels are never half cut by the frame; turned toward it they are in view and cover nothing
    await tap("btnAddBag")
    await sleep(600)
    for (const n of labelNames(2)) expect(count(corners(need(n), LABEL_EXT))).toBe(0)
    for (const n of labelNames(2)) expect(rectOf(n, LABEL_EXT)[0]).toBeGreaterThan(1.0) // not even a sliver at the edge
    if (vp.isEnabled()) {
      await vp.panTo(12.2, 0.01)
      await sleep(100)
      const others: [string, number[]][] = overlays()
      others.push(["trip card", rectOf("TripDetails", TRIP_EXT)], ["suitcase top 1", topRect(1)], ["suitcase top 2", topRect(2)])
      const two = labelNames(2)
      for (let i = 0; i < two.length; i++) {
        allIn(two[i], corners(need(two[i]), LABEL_EXT))
        const r = rectOf(two[i], LABEL_EXT)
        for (const [n, o] of others) apart(two[i], r, n, o)
        for (let j = i + 1; j < two.length; j++) apart(two[i], r, two[j], rectOf(two[j], LABEL_EXT))
      }
      await vp.panTo(0, 0.01)
    }
    await tap("btnRemoveBag")
    await sleep(300)
    H.expectRigAtRest()
  }
}
