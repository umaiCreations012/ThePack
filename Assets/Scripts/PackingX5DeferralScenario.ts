import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX5DeferralScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "city", flying: true})
    // Passport cannot be deferred (no toggle on its row).
    expect(H.interactableExists("toggle_passport")).toBe(false)
    expect(H.interactableExists("toggle_wallet")).toBe(true)
    await H.pack(tap, "passport", "leftFront")
    await tap("toggle_wallet")
    expect(H.itemOf("wallet").deferred).toBe(true)
    await H.packAll(tap)
    expect(H.itemOf("wallet").packed).toBe(false)
    await tap("btnLeaving")
    let r = H.main().getLastDoorResult()
    if (!r) throw new Error("no door result")
    expect(r.ready).toBe(true)
    expect(r.reminders.includes("Wallet")).toBe(true)
    // Undo: wallet becomes required again and blocks the door check.
    await tap("toggle_wallet")
    expect(H.itemOf("wallet").deferred).toBe(false)
    await tap("btnLeaving")
    r = H.main().getLastDoorResult()
    if (!r) throw new Error("no door result 2")
    expect(r.ready).toBe(false)
    expect(r.lines.includes("Wallet not packed yet")).toBe(true)
    expect(r.reminders.includes("Wallet")).toBe(false)
    // Deferred toggle on a packed item does not unpack it.
    await H.pack(tap, "wallet", "main")
    await tap("toggle_wallet")
    expect(H.itemOf("wallet").packed).toBe(true)
  }
}
