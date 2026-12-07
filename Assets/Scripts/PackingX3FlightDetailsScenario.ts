import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX3FlightDetailsScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    H.main().questionnaireUI.showQuestionnaire()
    await sleep(200)
    await tap("btnFlyNo")
    expect(H.interactableExists("btnDestNext")).toBe(false)
    expect(H.interactableExists("btnTimePlus")).toBe(false)
    await tap("btnFlyYes")
    expect(H.interactableExists("btnDestNext")).toBe(true)
    expect(H.interactableExists("btnTimeMinus")).toBe(true)
    const t0 = H.snap().trip
    await tap("btnDestNext")
    const t1 = H.snap().trip
    expect(t1.airport === t0.airport).toBe(false)
    expect(t1.destination === t0.destination).toBe(false)
    expect(t1.flight === t0.flight).toBe(false)
    // cycles through all destinations back to the start
    for (let i = 1; i < H.main().getDestinationCount(); i++) await tap("btnDestNext")
    expect(H.snap().trip.airport).toBe(t0.airport)
    // time +/-15 min
    const mins = (s: string) => parseInt(s.split(":")[0], 10) * 60 + parseInt(s.split(":")[1], 10)
    const a = mins(H.snap().trip.departTime)
    await tap("btnTimePlus")
    expect(mins(H.snap().trip.departTime)).toBe((a + 15) % 1440)
    await tap("btnTimeMinus")
    await tap("btnTimeMinus")
    expect(mins(H.snap().trip.departTime)).toBe((a - 15 + 1440) % 1440)
    await tap("btnTimePlus")
    expect(mins(H.snap().trip.departTime)).toBe(a)
    await tap("btnBuild")
    await sleep(300)
    expect(H.snap().trip.flying).toBe(true)
  }
}
