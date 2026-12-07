import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX13FeedbackScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "city", flying: true})
    const rec0 = H.audio().recordCount
    await H.pack(tap, "passport", "topLid")
    expect(H.audio().recordCount).toBe(rec0 + 1)
    expect(H.bagView().isGlowing(0, "topLid")).toBe(true)
    expect(H.bagView().isGlowing(0, "main")).toBe(false)
    // Re-pack also chimes and glows the new zone.
    await H.pack(tap, "passport", "rightFront")
    expect(H.audio().recordCount).toBe(rec0 + 2)
    expect(H.bagView().isGlowing(0, "rightFront")).toBe(true)
    // Glow fades after about a second.
    await sleep(1500)
    expect(H.bagView().isGlowing(0, "rightFront")).toBe(false)
    // Pinching a zone with nothing selected does not chime or change progress.
    const p = H.snap().packed
    await tap("Zone_B1_main")
    expect(H.audio().recordCount).toBe(rec0 + 2)
    expect(H.snap().packed).toBe(p)
    await tap("btnCloseZone")
    // Pulse fades too.
    await tap("btn_passport")
    expect(H.bagView().isPulsing(0, "rightFront")).toBe(true)
    await sleep(2000)
    expect(H.bagView().isPulsing(0, "rightFront")).toBe(false)
  }
}
