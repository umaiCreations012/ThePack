import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingSecondBagScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.ensureFresh(tap)
    if (H.main().getBagCount() < 2) await tap("btnAddBag")
    expect(H.main().getBagCount()).toBe(2)
    expect(H.bagView().isBagEnabled(1)).toBe(true)
    await H.pack(tap, "wallet", "main", 2)
    expect(H.itemOf("wallet").bagIndex).toBe(1)
    await tap("btnRemoveBag")
    expect(H.main().getBagCount()).toBe(1)
    expect(H.itemOf("wallet").packed).toBe(false)
  }
}
