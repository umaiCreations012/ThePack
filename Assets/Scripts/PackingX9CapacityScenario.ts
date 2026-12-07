import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX9CapacityScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: true})
    const ids = H.main().getRowIds().filter((id) => H.itemOf(id).kind === "pack").slice(0, 6)
    expect(ids.length).toBe(6)
    const fulls: number[] = []
    for (const id of ids) {
      await H.pack(tap, id, "main")
      fulls.push(H.main().getZoneLabel(0, "main").fullness)
    }
    expect(fulls[0]).toBeCloseTo(0.25, 2)
    expect(fulls[1]).toBeCloseTo(0.5, 2)
    expect(fulls[2]).toBeCloseTo(0.75, 2)
    expect(fulls[3]).toBeCloseTo(1, 2)
    // Over capacity: bar stays full (clamped), items are still accepted and counted.
    expect(fulls[4]).toBeCloseTo(1, 2)
    expect(fulls[5]).toBeCloseTo(1, 2)
    expect(H.main().getZoneLabel(0, "main").count).toBe(6)
    expect(H.snap().packed).toBe(6)
    // The other zones are untouched.
    expect(H.main().getZoneLabel(0, "topLid").fullness).toBeCloseTo(0, 2)
    // Contents popup lists all six.
    await tap("Zone_B1_main")
    const open = H.main().getOpenZoneContents()
    if (!open) throw new Error("no popup")
    expect(open.itemIds.length).toBe(6)
  }
}
