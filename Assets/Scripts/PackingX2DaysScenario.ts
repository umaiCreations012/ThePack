import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX2DaysScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: false, days: 5})
    expect(H.main().getRowTexts().includes("T-shirt (5 days)")).toBe(true)
    await H.fresh(tap, {type: "beach", flying: false, days: 1})
    expect(H.snap().trip.days).toBe(1)
    expect(H.main().getRowTexts().includes("T-shirt (1 day)")).toBe(true)
    // Cannot go below 1 day.
    H.main().questionnaireUI.showQuestionnaire()
    await sleep(200)
    await tap("btnDaysMinus")
    expect(H.snap().trip.days).toBe(1)
    await tap("btnDaysPlus")
    expect(H.snap().trip.days).toBe(2)
    await tap("btnBuild")
    await sleep(300)
    expect(H.main().getRowTexts().includes("T-shirt (2 days)")).toBe(true)
  }
}
