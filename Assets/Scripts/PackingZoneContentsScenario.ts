import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingZoneContentsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.ensureFresh(tap)
    // Make sure wallet is not deferred so it can be packed.
    if (H.itemOf("wallet").deferred) await tap("toggle_wallet")
    const mine = ["wallet", "charger", "showergel"]
    for (const id of mine) await H.pack(tap, id, "main")
    await tap("Zone_B1_main")
    const open = H.main().getOpenZoneContents()
    if (!open) throw new Error("No open zone contents after tapping Zone_B1_main")
    for (const id of mine) expect(open.itemIds.includes(id)).toBe(true)
    expect(open.itemIds.length).toBeGreaterThan(2)
    await tap("btn_wallet")
    const open2 = H.main().getOpenZoneContents()
    if (!open2) throw new Error("No open zone contents after tapping row_wallet")
    expect(open2.highlightItemId).toBe("wallet")
  }
}
