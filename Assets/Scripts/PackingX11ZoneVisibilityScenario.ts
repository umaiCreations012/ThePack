import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

@component
export class PackingX11ZoneVisibilityScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: true})
    await H.pack(tap, "passport", "leftFront")
    const g = H.gaze()
    // Looking away: hidden.
    g.tick(vec3.up(), 0.1)
    expect(H.main().getZoneMode()).toBe("hidden")
    // Looking at the bag: faint, but nothing pulses.
    g.tick(g.getBagDirection(), 0.1)
    expect(H.main().getZoneMode()).toBe("faint")
    expect(H.bagView().getMode()).toBe("faint")
    for (const z of H.ZONES) expect(H.bagView().isPulsing(0, z)).toBe(false)
    // List tap on a packed item: zones shown and the zone pulses.
    await tap("btn_passport")
    expect(H.main().getZoneMode()).toBe("shown")
    expect(H.bagView().isPulsing(0, "leftFront")).toBe(true)
    expect(H.bagView().isPulsing(0, "main")).toBe(false)
    // Look away while an item is selected: still shown.
    g.tick(vec3.up(), 0.1)
    expect(H.main().getZoneMode()).toBe("shown")
    // Packing clears selection, back to hidden when not looking.
    await H.pack(tap, "wallet", "main")
    g.tick(vec3.up(), 0.1) // the live camera update may have re-flipped the gaze state meanwhile
    expect(H.main().getZoneMode()).toBe("hidden")
    // Selecting an unpacked item shows zones for choosing, no pulse.
    await tap("btn_showergel")
    expect(H.main().getZoneMode()).toBe("shown")
    expect(H.bagView().isPulsing(0, "main")).toBe(false)
    await tap("Zone_B1_topLid")
    expect(H.itemOf("showergel").zoneId).toBe("topLid")
  }
}
