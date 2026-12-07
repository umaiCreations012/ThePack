import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingRepackScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.ensureFresh(tap)
    await H.pack(tap, "wallet", "leftFront")
    await H.pack(tap, "wallet", "main")
    expect(H.itemOf("wallet").zoneId).toBe("main")
    expect(H.main().getZoneLabel(0, "leftFront").count).toBe(0)
    expect(H.main().getRowTexts().includes("Wallet: Main compartment")).toBe(true)
  }
}
