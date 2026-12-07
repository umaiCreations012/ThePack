import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

const IDS = ["trousers", "tshirt", "shoes", "hat", "deodorant", "showergel", "toothbrush", "sunglasses", "charger", "passport"]
// Suitcase 1 incl. handle, caps and floor marker (cm), from the authored scene.
const SUITCASE = {min: [-39, -95.4, -117.5], max: [39, -73, -62.5]}

@component
export class PackingX18PropPileScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: true})
    const pile = H.pile()
    await sleep(1200)
    expect(pile.getPropIds().length).toBe(10)
    const boxes: {id: string; min: number[]; max: number[]}[] = []
    for (const id of IDS) {
      const s = pile.getPropState(id)
      expect(s.exists).toBe(true)
      expect(s.enabled).toBe(true)
      expect(H.interactableExists("Prop_" + id)).toBe(true)
      // pinch target at least ~10 cm in every dimension
      for (let k = 0; k < 3; k++) expect(s.targetCm[k]).toBeGreaterThan(9.99)
      expect(s.location).toBe("pile")
      const b = pile.getPropBounds(id)
      if (!b) throw new Error("no bounds for " + id)
      boxes.push({id, min: b.min, max: b.max})
      // on the floor (y -95), in front of the suitcase, 20..70 cm ahead of the user
      expect(b.min[1]).toBeGreaterThan(-95.5)
      expect(b.min[2]).toBeGreaterThan(-61)
      expect(b.max[2]).toBeLessThan(-20)
      // every item inside the view cone: 40 deg from the direction to the middle of bag + pile
      const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2, cz = (b.min[2] + b.max[2]) / 2
      const g = [10, -86, -66]
      const gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2])
      const vl = Math.sqrt(cx * cx + cy * cy + cz * cz)
      const ang = (Math.acos((cx * g[0] + cy * g[1] + cz * g[2]) / (gl * vl)) * 180) / Math.PI
      expect(ang).toBeLessThan(40)
      // no overlap with the suitcase
      const apart = b.max[0] < SUITCASE.min[0] || b.min[0] > SUITCASE.max[0] || b.max[1] < SUITCASE.min[1] || b.min[1] > SUITCASE.max[1] || b.max[2] < SUITCASE.min[2] || b.min[2] > SUITCASE.max[2]
      expect(apart).toBe(true)
    }
    // mutual non-overlap (stacked items touch, they do not intersect)
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j]
        const eps = 0.05
        const apart = a.max[0] <= b.min[0] + eps || b.max[0] <= a.min[0] + eps || a.max[1] <= b.min[1] + eps || b.max[1] <= a.min[1] + eps || a.max[2] <= b.min[2] + eps || b.max[2] <= a.min[2] + eps
        if (!apart) print("[x18] overlap " + a.id + " / " + b.id)
        expect(apart).toBe(true)
      }
    }
  }
}
