import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX12DoorDwellScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: true})
    const g = H.gaze()
    g.tick(vec3.up(), 0.1) // ensure armed
    g.resetDwell()
    const dir = g.getDoorDirection()
    const c0 = g.doorLookCount
    const f0 = H.audio().doorFailCount
    g.tick(dir, 0.9)
    expect(g.doorLookCount).toBe(c0)
    g.tick(dir, 0.2)
    expect(g.doorLookCount).toBe(c0 + 1)
    expect(H.audio().doorFailCount).toBe(f0 + 1) // not ready: fail chime
    expect(H.main().getLastDoorResult() !== null).toBe(true)
    // Keep staring: no repeat.
    g.tick(dir, 1.0)
    g.tick(dir, 1.0)
    expect(g.doorLookCount).toBe(c0 + 1)
    // Look away re-arms.
    g.tick(vec3.up(), 0.1)
    g.tick(dir, 1.1)
    expect(g.doorLookCount).toBe(c0 + 2)
    // A glance (< 1 s) never fires.
    g.tick(vec3.up(), 0.1)
    g.tick(dir, 0.5)
    g.tick(vec3.up(), 0.1)
    g.tick(dir, 0.5)
    expect(g.doorLookCount).toBe(c0 + 2)
    g.tick(vec3.up(), 0.1)
    // Ready case plays the ready chime.
    await H.packAll(tap)
    const r0 = H.audio().readyCount
    g.tick(dir, 1.1)
    expect(H.audio().readyCount).toBe(r0 + 1)
    expect(H.main().getLastDoorResult().ready).toBe(true)
    g.tick(vec3.up(), 0.1)
  }
}
