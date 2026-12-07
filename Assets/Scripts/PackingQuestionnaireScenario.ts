import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingQuestionnaireScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    // Non-flying case first (re-open the collapsed questionnaire programmatically).
    H.main().questionnaireUI.showQuestionnaire()
    await sleep(200)
    await tap("btnCity")
    await tap("btnFlyNo")
    await tap("btnBuild")
    await sleep(300)
    expect(H.main().getRowIds().length).toBeGreaterThan(0)
    expect(H.main().getRowIds().includes("passport")).toBe(false)
    // Flying case
    H.main().questionnaireUI.showQuestionnaire()
    await sleep(200)
    await tap("btnWinter")
    await tap("btnDaysPlus")
    await tap("btnFlyYes")
    await tap("btnBuild")
    await sleep(300)
    expect(H.main().getRowIds()[0]).toBe("passport")
    const s = H.snap()
    expect(s.trip.tripType).toBe("winter")
    expect(H.main().getRowIds().includes("coat")).toBe(true)
  }
}
