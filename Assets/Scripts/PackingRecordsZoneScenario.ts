import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingRecordsZoneScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.ensureFresh(tap)
    await H.pack(tap, "passport", "leftFront")
    const p = H.itemOf("passport")
    expect(p.zoneId).toBe("leftFront")
    expect(p.bagIndex).toBe(0)
    expect(H.main().getRowTexts().includes("Passport: Left front pocket")).toBe(true)
  }
}
