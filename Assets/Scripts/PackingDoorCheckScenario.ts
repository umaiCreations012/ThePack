import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingDoorCheckScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.ensureFresh(tap)
    const wasPacked = H.itemOf("passport").packed
    await tap("btnLeaving")
    let r = H.main().getLastDoorResult()
    if (!r) throw new Error("No door result after btnLeaving")
    if (!wasPacked) {
      expect(r.lines.includes("Passport not packed yet")).toBe(true)
      expect(r.passportStatus).toBe("notPacked")
    } else {
      expect(r.lines.some((l) => l.startsWith("Passport is in:"))).toBe(true)
    }
    await H.packAll(tap)
    await tap("btnLeaving")
    r = H.main().getLastDoorResult()
    if (!r) throw new Error("No door result after second btnLeaving")
    const h = r.highlights.find((x) => x.itemId === "passport")
    expect(!!h).toBe(true)
    expect(h.zoneId).toBe("leftFront")
    expect(r.lines.includes("You're ready to go")).toBe(true)
    expect(r.ready).toBe(true)
  }
}
