import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

// Re-packing moves the prop to the new zone; removing a bag or rebuilding the list returns props to the pile.
@component
export class PackingX17PropRepackReturnScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "city", flying: true})
    const pile = H.pile()
    const home = pile.getPropState("hat").pos
    // pack by prop, re-pack by pinching the packed prop, re-pack once more via its list row
    await tap("Prop_hat")
    await tap("Zone_B1_main")
    expect(pile.getPropState("hat").location).toBe("bag1:main")
    await sleep(1000)
    await tap("Prop_hat") // pinch the packed prop: selects it (same as its list row)
    expect(H.snap().selected).toBe("hat")
    expect(pile.getPropState("hat").selected).toBe(true)
    await tap("Zone_B1_topLid")
    expect(H.itemOf("hat").zoneId).toBe("topLid")
    expect(pile.getPropState("hat").location).toBe("bag1:topLid")
    expect(H.main().getZoneLabel(0, "main").count).toBe(0)
    await sleep(1000)
    const p1 = pile.getPropState("hat").pos
    const lid = H.findObject("Zone_B1_topLid")!.getTransform().getWorldPosition() // world: the PanRig home offset shifts the layout in z
    expect(Math.abs(p1[0] - lid.x)).toBeLessThan(16.5) // top lid centre x +17.5
    expect(Math.abs(p1[2] - lid.z)).toBeLessThan(10.5)
    await tap("btn_hat")
    await tap("Zone_B1_leftFront")
    expect(pile.getPropState("hat").location).toBe("bag1:leftFront")
    // second bag, then remove it: the props go back to their pile slot
    await tap("btnAddBag")
    await tap("Prop_shoes")
    await tap("Zone_B2_main")
    await tap("btn_umbrella")
    await tap("Zone_B2_topLid")
    expect(pile.getPropState("shoes").location).toBe("bag2:main")
    expect(H.itemOf("umbrella").bagIndex).toBe(1)
    await sleep(1000)
    const sp = pile.getPropState("shoes").pos
    expect(sp[0]).toBeGreaterThan(40) // bag 2 sits at x +80
    await tap("btnRemoveBag")
    expect(H.itemOf("shoes").packed).toBe(false)
    expect(pile.getPropState("shoes").location).toBe("pile")
    expect(pile.getPropState("hat").location).toBe("bag1:leftFront") // bag 1 untouched
    await sleep(1100)
    const back = pile.getPropState("shoes")
    expect(back.animating).toBe(false)
    expect(back.pos[0]).toBeLessThan(40)
    expect(back.pos[2] - H.viewPan().getHome().z).toBeGreaterThan(-62) // in front of the suitcase (the PanRig home offset shifts the whole layout in z)
    // rebuilding the list returns everything to the pile
    H.main().questionnaireUI.showQuestionnaire()
    await sleep(200)
    await tap("btnBuild")
    await sleep(1300)
    for (const id of pile.getPropIds()) {
      const s = pile.getPropState(id)
      expect(s.location).toBe("pile")
      expect(s.selected).toBe(false)
    }
    const h2 = pile.getPropState("hat")
    expect(Math.abs(h2.pos[0] - home[0])).toBeLessThan(0.5)
    expect(Math.abs(h2.pos[2] - home[2])).toBeLessThan(0.5)
    expect(h2.scale).toBeGreaterThan(0.95)
  }
}
