import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX8RemoveBagScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "city", flying: true})
    await H.pack(tap, "passport", "leftFront", 1)
    await tap("btnAddBag")
    await H.pack(tap, "umbrella", "main", 2)
    await H.pack(tap, "wallet", "rightFront", 2)
    expect(H.snap().packed).toBe(3)
    // Open bag 2 contents, then remove the bag: no crash, contents closed, items return to unpacked.
    await tap("Zone_B2_main")
    expect(H.main().getOpenZoneContents() !== null).toBe(true)
    await tap("btnRemoveBag")
    expect(H.main().getBagCount()).toBe(1)
    expect(H.bagView().isBagEnabled(1)).toBe(false)
    expect(H.main().getOpenZoneContents()).toBe(null)
    expect(H.itemOf("umbrella").packed).toBe(false)
    expect(H.itemOf("wallet").packed).toBe(false)
    expect(H.itemOf("umbrella").zoneId).toBe("")
    expect(H.itemOf("passport").zoneId).toBe("leftFront") // bag 1 item untouched
    expect(H.snap().packed).toBe(1)
    expect(H.main().getRowTexts().includes("Umbrella")).toBe(true)
    // The item list still has all items (nothing lost).
    expect(H.snap().items.length).toBe(H.main().getRowIds().length)
    // Cannot remove the last bag.
    expect(H.interactableExists("btnRemoveBag")).toBe(false) // button inactive with a single bag
    expect(H.main().getBagCount()).toBe(1)
    // Re-adding gives an empty bag.
    await tap("btnAddBag")
    expect(H.main().getZoneLabel(1, "main").count).toBe(0)
    expect(H.bagView().isBagEnabled(1)).toBe(true)
    expect(H.main().getBagCount()).toBe(2)
    expect(H.interactableExists("btnAddBag")).toBe(false) // no third bag: button inactive
    await tap("btnRemoveBag")
  }
}
