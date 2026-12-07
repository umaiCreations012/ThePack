import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingRemindersScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.ensureFresh(tap)
    if (!H.itemOf("wallet").deferred) await tap("toggle_wallet")
    expect(H.itemOf("wallet").deferred).toBe(true)
    await tap("btnLeaving")
    let r = H.main().getLastDoorResult()
    if (!r) throw new Error("No door result after btnLeaving")
    expect(r.reminders.includes("Switch off the oven")).toBe(true)
    expect(r.reminders.includes("Wallet")).toBe(true)
    await H.packAll(tap)
    await tap("btnLeaving")
    r = H.main().getLastDoorResult()
    if (!r) throw new Error("No door result after second btnLeaving")
    expect(r.ready).toBe(true)
    expect(r.lines.includes("You're ready to go")).toBe(true)
  }
}
