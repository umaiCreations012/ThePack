import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX14CollapseScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: true})
    // After Build the questionnaire is out of the way, the list is usable.
    expect(H.interactableExists("btnBuild")).toBe(false)
    expect(H.interactableExists("btnBeach")).toBe(false)
    expect(H.interactableExists("btn_passport")).toBe(true)
    expect(H.interactableExists("btnAddBag")).toBe(true)
    expect(H.interactableExists("btnLeaving")).toBe(true)
    // Re-open path.
    H.main().questionnaireUI.showQuestionnaire()
    await sleep(200)
    expect(H.interactableExists("btnBuild")).toBe(true)
    expect(H.interactableExists("btn_passport")).toBe(true) // list stays visible
    await H.pack(tap, "passport", "leftFront")
    await tap("btnWinter")
    await tap("btnBuild")
    await sleep(300)
    // Rebuild replaces the list and clears packing state; questionnaire collapses again.
    expect(H.main().getRowIds().includes("coat")).toBe(true)
    expect(H.itemOf("passport").packed).toBe(false)
    expect(H.snap().packed).toBe(0)
    expect(H.interactableExists("btnBuild")).toBe(false)
  }
}
