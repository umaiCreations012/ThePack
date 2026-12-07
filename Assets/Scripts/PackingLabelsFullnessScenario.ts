import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingLabelsFullnessScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.ensureFresh(tap)
    // Clear leftFront by moving anything in it to topLid is not possible if full; instead use deltas.
    const base = H.main().getZoneLabel(0, "leftFront")
    expect(base.name).toBe("Left front pocket")
    const ids = H.main().getRowIds().filter((id) => id !== "oven" && id !== "windows" && id !== "passport")
    const free = ids.filter((id) => {
      const it = H.itemOf(id)
      return it && !(it.packed && it.zoneId === "leftFront" && it.bagIndex === 0)
    })
    await H.pack(tap, free[0], "leftFront")
    const one = H.main().getZoneLabel(0, "leftFront")
    expect(one.fullness).toBeCloseTo(base.fullness + 0.25, 2)
    await H.pack(tap, free[1], "leftFront")
    const two = H.main().getZoneLabel(0, "leftFront")
    expect(two.fullness).toBeCloseTo(base.fullness + 0.5, 2)
  }
}
