import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {findInteractablesByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {PackingMain} from "./PackingMain"
import {PackingBagView} from "./PackingBagView"
import {PackingPropPile} from "./PackingPropPile"
import {PackingAudioController} from "./PackingAudioController"
import {PackingGazeController} from "./PackingGazeController"
import {PackingViewPan} from "./PackingViewPan"

export type Tap = (name: string) => Promise<void>

export const ZONES = ["main", "leftFront", "rightFront", "topLid"]
export const ZONE_NAMES: {[k: string]: string} = {
  leftFront: "Left front pocket",
  rightFront: "Right front pocket",
  main: "Main compartment",
  topLid: "Top lid",
}

export function makeTap(): Tap {
  const interactor = new DefaultLeafInteractor()
  const find = (n: string) => findInteractablesByName(n, undefined, true)[0]
  return async (name: string) => {
    let it = find(name)
    // The list has more than one page (9 rows per page): row buttons on another page are reached with the pager.
    if (!it && (name.startsWith("btn_") || name.startsWith("toggle_")) && (find("btnPageNext") || find("btnPagePrev"))) {
      let g = 0
      while (find("btnPagePrev") && g++ < 6) {
        await interactor.trigger(find("btnPagePrev"))
        await sleep(150)
      }
      g = 0
      while (!(it = find(name)) && find("btnPageNext") && g++ < 6) {
        await interactor.trigger(find("btnPageNext"))
        await sleep(150)
      }
    }
    if (!it) {
      throw new Error(`Interactable "${name}" not found or not enabled`)
    }
    await interactor.trigger(it)
    await sleep(250)
  }
}

export function main(): PackingMain {
  const m = PackingMain.instance
  if (!m) throw new Error("PackingMain.instance is undefined")
  return m
}
export function bagView(): PackingBagView {
  const v = PackingBagView.instance
  if (!v) throw new Error("PackingBagView.instance is undefined")
  return v
}
export function audio(): PackingAudioController {
  const a = PackingAudioController.instance
  if (!a) throw new Error("PackingAudioController.instance is undefined")
  return a
}
export function gaze(): PackingGazeController {
  const g = PackingGazeController.instance
  if (!g) throw new Error("PackingGazeController.instance is undefined")
  return g
}

export function pile(): PackingPropPile {
  const p = PackingPropPile.instance
  if (!p) throw new Error("PackingPropPile.instance is undefined")
  return p
}

export function snap(): any {
  return JSON.parse(main().getSnapshot())
}
export function itemOf(id: string): any {
  return snap().items.find((i: any) => i.id === id)
}

// Answers beach + flying and builds the list (only if the list is not built yet).
export async function buildFlyingList(tap: Tap): Promise<void> {
  await tap("btnBeach")
  await tap("btnFlyYes")
  await tap("btnBuild")
  await sleep(300)
}

// Reuses the existing list; builds it only when empty.
export async function ensureFresh(tap: Tap): Promise<void> {
  if (main().getRowIds().length === 0) {
    await buildFlyingList(tap)
  }
  expect(main().getRowIds().length).toBeGreaterThan(0)
}

// Packs an item into a zone (repack is fine).
export async function pack(tap: Tap, id: string, zone: string, bag: number = 1): Promise<void> {
  await tap(`btn_${id}`)
  await tap(`Zone_B${bag}_${zone}`)
}

// Packs every non-deferred pack row; passport goes to leftFront, others rotate zones.
export async function packAll(tap: Tap): Promise<void> {
  const ids = main().getRowIds().slice()
  let n = 0
  for (const id of ids) {
    if (id === "oven" || id === "windows") continue
    const item = itemOf(id)
    if (item && item.deferred) continue
    const zone = id === "passport" ? "leftFront" : ZONES[n++ % ZONES.length]
    await pack(tap, id, zone)
  }
}


export interface FreshOpts {
  type?: string // beach | winter | city
  flying?: boolean
  days?: number
}

// Resets to a known state: re-opens the questionnaire, removes extra bags, answers and rebuilds the list
// (buildList resets every item to unpacked and the deferred flags).
export async function fresh(tap: Tap, o: FreshOpts = {}): Promise<void> {
  const type = o.type ?? "beach"
  const flying = o.flying ?? true
  main().questionnaireUI.showQuestionnaire()
  await sleep(200)
  while (main().getBagCount() > 1) await tap("btnRemoveBag")
  await tap(type === "beach" ? "btnBeach" : type === "winter" ? "btnWinter" : "btnCity")
  await tap(flying ? "btnFlyYes" : "btnFlyNo")
  if (o.days !== undefined) {
    let guard = 0
    while (snap().trip.days !== o.days && guard++ < 40) {
      await tap(snap().trip.days < o.days ? "btnDaysPlus" : "btnDaysMinus")
    }
  }
  await tap("btnBuild")
  await sleep(300)
  expect(main().getRowIds().length).toBeGreaterThan(0)
}

export function cls(id: string): string[] {
  return main().getRowIds().slice()
}

export function interactableExists(name: string): boolean {
  return findInteractablesByName(name, undefined, true).length > 0
}

// Ids of items that must be packed for "ready" (non-reminder, not deferred).
export function requiredIds(): string[] {
  return snap().items.filter((i: any) => i.kind === "pack" && !i.deferred).map((i: any) => i.id)
}

export function viewPan(): PackingViewPan {
  const v = PackingViewPan.instance
  if (!v) throw new Error("PackingViewPan.instance is undefined")
  return v
}

// First SceneObject with this name anywhere in the scene (or null).
export function findObject(name: string): SceneObject | null {
  const walk = (o: SceneObject): SceneObject | null => {
    if (o.name === name) return o
    for (let i = 0; i < o.getChildrenCount(); i++) {
      const r = walk(o.getChild(i))
      if (r) return r
    }
    return null
  }
  for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
    const r = walk(global.scene.getRootObject(i))
    if (r) return r
  }
  return null
}

export function mainCamera(): {obj: SceneObject; cam: Camera} {
  const obj = findObject("Camera Object")
  if (!obj) throw new Error("Camera Object not found")
  return {obj, cam: obj.getComponent("Component.Camera") as Camera}
}

// The rig must be at rest (yaw 0, home offset) before and after every scenario.
export function expectRigAtRest(): void {
  const v = viewPan()
  expect(Math.abs(v.getYaw()) < 0.01).toBe(true)
  const t = v.getRigObject().getTransform()
  const home = v.getHome()
  const p = t.getLocalPosition()
  expect(Math.abs(p.x - home.x) + Math.abs(p.y - home.y) + Math.abs(p.z - home.z) < 0.05).toBe(true)
  expect(Math.abs(t.getLocalRotation().toEulerAngles().y) < 0.001).toBe(true)
}

// Text of every row currently rendered in the door check panel (title first).
export function doorRows(): string[] {
  const panel = findObject("DoorCheckPanel")
  if (!panel) throw new Error("DoorCheckPanel not found")
  let c: SceneObject | null = null
  for (let i = 0; i < panel.getChildrenCount(); i++) if (panel.getChild(i).name === "Content") c = panel.getChild(i)
  if (!c) throw new Error("door Content not found")
  const out: string[] = []
  for (let i = 0; i < c.getChildrenCount(); i++) {
    const t = c.getChild(i).getComponent("Component.Text") as Text
    if (t) out.push(t.text)
  }
  return out
}
