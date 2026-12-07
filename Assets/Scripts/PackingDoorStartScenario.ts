import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingDoorStartScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.ensureFresh(tap)
    const g = H.gaze()
    g.resetDwell()
    const dir = g.getDoorDirection()
    const countBefore = g.doorLookCount
    g.tick(dir, 0.4)
    g.tick(dir, 0.4)
    expect(g.doorLookCount).toBe(countBefore)
    g.tick(vec3.up(), 0.5) // looking away resets dwell
    g.tick(dir, 0.6)
    expect(g.doorLookCount).toBe(countBefore) // 0.6s < 1.0s after reset
    g.tick(dir, 0.6)
    expect(g.doorLookCount).toBe(countBefore + 1)
    expect(H.main().getLastDoorResult() !== null).toBe(true)
    // Button route
    await tap("btnLeaving")
    expect(H.main().getLastDoorResult() !== null).toBe(true)
  }
}
