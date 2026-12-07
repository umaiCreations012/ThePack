import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX4ProgressScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: true})
    const total: number = H.snap().total
    expect(H.main().getProgressText()).toBe("0 of " + total + " packed")
    await H.pack(tap, "passport", "leftFront")
    await H.pack(tap, "wallet", "main")
    expect(H.main().getProgressText()).toBe("2 of " + total + " packed")
    // Re-packing does not change the count.
    await H.pack(tap, "wallet", "topLid")
    expect(H.main().getProgressText()).toBe("2 of " + total + " packed")
    for (const id of H.main().getRowIds()) {
      const it = H.itemOf(id)
      if (it.kind === "pack" && !it.packed) await H.pack(tap, id, "rightFront")
    }
    expect(H.main().getProgressText()).toBe(total + " of " + total + " packed")
    // Reminders are not counted in the total.
    expect(total).toBe(H.snap().items.filter((i: any) => i.kind === "pack").length)
  }
}
