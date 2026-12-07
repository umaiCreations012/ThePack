import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingFeedbackScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.ensureFresh(tap)
    // Make sure the item to pack starts unpacked: pick the first unpacked pack item.
    const target = H.snap().items.find((i: any) => !i.packed && !i.deferred && i.id !== "oven" && i.id !== "windows")
    if (!target) throw new Error("No unpacked item available for feedback test")
    const recBefore = H.audio().recordCount
    const packedBefore: number = H.snap().packed
    await H.pack(tap, target.id, "main")
    expect(H.audio().recordCount).toBe(recBefore + 1)
    const s = H.snap()
    expect(s.packed).toBe(packedBefore + 1)
    expect(H.main().getProgressText().includes(`${s.packed}`)).toBe(true)
    expect(H.bagView().isGlowing(0, "main")).toBe(true)
  }
}
