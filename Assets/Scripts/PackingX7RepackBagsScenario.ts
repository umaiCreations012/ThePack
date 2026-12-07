import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX7RepackBagsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "winter", flying: true})
    await tap("btnAddBag")
    expect(H.main().getBagCount()).toBe(2)
    await H.pack(tap, "coat", "main", 1)
    expect(H.main().getRowTexts().includes("Coat: Main compartment")).toBe(true)
    expect(H.main().getZoneLabel(0, "main").count).toBe(1)
    await H.pack(tap, "coat", "topLid", 2)
    expect(H.main().getRowTexts().includes("Coat: Bag 2, Top lid")).toBe(true)
    expect(H.itemOf("coat").bagIndex).toBe(1)
    expect(H.main().getZoneLabel(0, "main").count).toBe(0)
    expect(H.main().getZoneLabel(1, "topLid").count).toBe(1)
    expect(H.main().getLastToast()).toBe("Coat: bag 2, top lid")
    // (selecting a packed item for re-pack pulses its old zone for 1.5 s; let that finish)
    await sleep(1800)
    // Tapping the packed item pulses the zone in bag 2.
    await tap("btn_coat")
    expect(H.bagView().isPulsing(1, "topLid")).toBe(true)
    expect(H.bagView().isPulsing(0, "main")).toBe(false)
    // Back to bag 1.
    await H.pack(tap, "coat", "leftFront", 1)
    expect(H.main().getRowTexts().includes("Coat: Left front pocket")).toBe(true)
    expect(H.main().getZoneLabel(1, "topLid").count).toBe(0)
  }
}
