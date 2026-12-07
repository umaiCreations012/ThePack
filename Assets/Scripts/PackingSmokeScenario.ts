import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingSmokeScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await tap("btnBeach")
    await tap("btnFlyYes")
    if (H.main().getRowIds().length === 0) await tap("btnBuild")
    await sleep(300)
    expect(H.main().getRowIds().includes("passport")).toBe(true)
    await H.pack(tap, "passport", "leftFront")
    expect(H.itemOf("passport").zoneId).toBe("leftFront")
    await tap("btn_passport")
    expect(H.bagView().isPulsing(0, "leftFront")).toBe(true)
    await tap("btnLeaving")
    const r = H.main().getLastDoorResult()
    if (!r) throw new Error("No door result after btnLeaving")
    expect(r.lines.length).toBeGreaterThan(0)
    expect(H.ZONE_NAMES.leftFront).toBe("Left front pocket")
  }
}
