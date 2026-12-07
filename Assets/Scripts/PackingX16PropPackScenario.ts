import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

// Pinch a prop, then a zone: the item is recorded exactly like a list pick, and the prop flies into the bag.
@component
export class PackingX16PropPackScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: true})
    const pile = H.pile()
    const total: number = H.snap().total
    const rec0 = H.audio().recordCount
    await tap("Prop_passport")
    expect(pile.getPropState("passport").location).toBe("pile")
    await tap("Zone_B1_leftFront")
    // model: same result as the list flow
    const it = H.itemOf("passport")
    expect(it.packed).toBe(true)
    expect(it.bagIndex).toBe(0)
    expect(it.zoneId).toBe("leftFront")
    expect(H.audio().recordCount).toBe(rec0 + 1)
    expect(H.main().getProgressText()).toBe("1 of " + total + " packed")
    expect(H.main().getRowTexts().includes("Passport: Left front pocket")).toBe(true)
    expect(H.bagView().isGlowing(0, "leftFront")).toBe(true)
    expect(H.main().getLastToast()).toBe("Passport: left front pocket")
    expect(H.main().listUI.getSelectedItem()).toBe("")
    // prop: logically in the zone at once, then animates there and shrinks
    const st0 = pile.getPropState("passport")
    expect(st0.location).toBe("bag1:leftFront")
    expect(st0.selected).toBe(false)
    await sleep(1100)
    const st = pile.getPropState("passport")
    expect(st.animating).toBe(false)
    expect(st.scale).toBeLessThan(0.9)
    expect(st.scale).toBeGreaterThan(0.3)
    // rests inside the left-front quadrant of the suitcase top (zone centre -17.5, -79 in rig space; 33 x 21)
    // (compared with the zone object's WORLD position: the PanRig home offset moves the whole layout, the relation is unchanged)
    const zw = H.findObject("Zone_B1_leftFront")!.getTransform().getWorldPosition()
    expect(Math.abs(st.pos[0] - zw.x)).toBeLessThan(16.5)
    expect(Math.abs(st.pos[2] - zw.z)).toBeLessThan(10.5)
    expect(st.pos[1]).toBeGreaterThan(-74)
    expect(st.pos[1]).toBeLessThan(-66)
    // several props in the same zone get different slots (no stacking on the same spot)
    for (const id of ["trousers", "hat", "shoes"]) {
      await tap("Prop_" + id)
      await tap("Zone_B1_leftFront")
    }
    await sleep(1100)
    const ids = ["passport", "trousers", "hat", "shoes"]
    for (const id of ids) expect(pile.getPropState(id).location).toBe("bag1:leftFront")
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = pile.getPropState(ids[i]).pos
        const b = pile.getPropState(ids[j]).pos
        const d = Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) + Math.abs(a[1] - b[1])
        expect(d).toBeGreaterThan(3)
      }
    }
    expect(H.main().getZoneLabel(0, "leftFront").count).toBe(4)
    // props that were not packed stay in the pile
    expect(pile.getPropState("tshirt").location).toBe("pile")
  }
}
