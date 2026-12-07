import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX6PassportScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: true})
    const fail0 = H.audio().doorFailCount
    await tap("btnPassport")
    expect(H.main().getLastToast()).toBe("Passport not packed yet")
    expect(H.audio().doorFailCount).toBe(fail0 + 1)
    await tap("btnLeaving")
    let r = H.main().getLastDoorResult()
    if (!r) throw new Error("no door result")
    expect(r.passportStatus).toBe("notPacked")
    expect(r.highlights.length).toBe(0)
    expect(r.ready).toBe(false)
    // Rendered door check rows: no raw enum token, and every required unpacked item is accounted for.
    const rows = H.doorRows()
    for (const row of rows) expect(/^[a-z]+[A-Z][A-Za-z]*$/.test(row)).toBe(false)
    const unpacked = H.snap().items.filter((i: any) => i.kind === "pack" && !i.deferred && i.bagIndex < 0).length
    let shown = rows.filter((x) => x.endsWith(" not packed yet")).length
    for (const row of rows) {
      const m = /^\+(\d+) more not packed$/.exec(row)
      if (m) shown += parseInt(m[1])
    }
    expect(unpacked > 5).toBe(true)
    expect(shown).toBe(unpacked)
    expect(rows[1]).toBe("Passport not packed yet")
    // Passport packed in a different pocket: message names it and the zone is highlighted.
    await H.pack(tap, "passport", "rightFront")
    await tap("btnPassport")
    expect(H.main().getLastToast()).toBe("Passport is in: Right front pocket")
    expect(H.bagView().isPulsing(0, "rightFront")).toBe(true)
    expect(H.bagView().isPulsing(0, "leftFront")).toBe(false)
    await tap("btnLeaving")
    r = H.main().getLastDoorResult()
    if (!r) throw new Error("no door result 2")
    expect(r.passportStatus).toBe("packed")
    expect(r.highlights[0].zoneId).toBe("rightFront")
    expect(r.ready).toBe(false) // other items still missing
    // Not flying: no passport needed.
    await H.fresh(tap, {type: "beach", flying: false})
    await tap("btnPassport")
    expect(H.main().getLastToast()).toBe("No passport needed for this trip")
  }
}
