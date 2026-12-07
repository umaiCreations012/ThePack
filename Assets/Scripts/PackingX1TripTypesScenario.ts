import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX1TripTypesScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    const sets: {[k: string]: string[]} = {}
    for (const t of ["beach", "winter", "city"]) {
      await H.fresh(tap, {type: t, flying: true})
      const ids = H.main().getRowIds()
      sets[t] = ids
      expect(ids[0]).toBe("passport")
      expect(ids[1]).toBe("boarding_pass")
      expect(ids.includes("wallet")).toBe(true)
      expect(ids.includes("charger")).toBe(true)
      expect(ids.includes("showergel")).toBe(true)
      expect(ids.includes("oven")).toBe(true)
      expect(H.snap().trip.tripType).toBe(t)
    }
    expect(sets.beach.includes("swimsuit")).toBe(true)
    expect(sets.beach.includes("coat")).toBe(false)
    expect(sets.winter.includes("coat")).toBe(true)
    expect(sets.winter.includes("swimsuit")).toBe(false)
    expect(sets.city.includes("umbrella")).toBe(true)
    expect(sets.city.includes("coat")).toBe(false)
    // Essentials sit above the trip-specific items.
    expect(sets.winter.indexOf("wallet")).toBeLessThan(sets.winter.indexOf("coat"))
    // Not flying: no passport or boarding pass, house keys instead.
    await H.fresh(tap, {type: "city", flying: false})
    const nf = H.main().getRowIds()
    expect(nf.includes("passport")).toBe(false)
    expect(nf.includes("boarding_pass")).toBe(false)
    expect(nf.includes("house_keys")).toBe(true)
    expect(nf[0]).toBe("wallet")
  }
}
