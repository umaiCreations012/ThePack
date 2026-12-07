import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX10ZonePopupScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "winter", flying: true})
    await H.pack(tap, "passport", "leftFront")
    await H.pack(tap, "wallet", "leftFront")
    await H.pack(tap, "scarf", "leftFront")
    await H.pack(tap, "coat", "main")
    // Empty zone popup opens with no items.
    await tap("Zone_B1_rightFront")
    let open = H.main().getOpenZoneContents()
    if (!open) throw new Error("no popup for empty zone")
    expect(open.itemIds.length).toBe(0)
    await tap("Zone_B1_leftFront")
    open = H.main().getOpenZoneContents()
    if (!open) throw new Error("no popup")
    expect(open.zoneId).toBe("leftFront")
    expect(open.itemIds.length).toBe(3)
    expect(open.itemIds.includes("coat")).toBe(false)
    expect(open.highlightItemId).toBe("")
    // Tapping a list item in this zone highlights it; an item elsewhere highlights nothing wrong.
    await tap("btn_scarf")
    open = H.main().getOpenZoneContents()
    if (!open) throw new Error("popup closed by list tap")
    expect(open.highlightItemId).toBe("scarf")
    // Close button.
    await tap("btnCloseZone")
    expect(H.main().getOpenZoneContents()).toBe(null)
    // The tapped list item stays selected (by design: next zone pinch re-packs it), so commit it first.
    await tap("Zone_B1_leftFront")
    expect(H.itemOf("scarf").zoneId).toBe("leftFront")
    // Re-packing while the popup is open refreshes it.
    await tap("Zone_B1_main")
    await H.pack(tap, "gloves", "main")
    open = H.main().getOpenZoneContents()
    if (!open) throw new Error("popup lost after pack")
    expect(open.itemIds.includes("gloves")).toBe(true)
    await tap("btnCloseZone")
  }
}
