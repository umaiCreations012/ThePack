import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

// Pinching a prop in the pile is the SAME action as pinching its list row.
@component
export class PackingX15PropPickScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    await H.fresh(tap, {type: "beach", flying: true})
    const pile = H.pile()
    expect(pile.getPropIds().length).toBe(10)
    for (const id of ["trousers", "passport", "hat", "showergel", "sunglasses"]) {
      // reference: what a list-row pinch does
      await tap("btn_wallet")
      await tap("btn_" + id)
      const row = {sel: H.snap().selected, mode: H.main().getZoneMode(), toast: H.main().getLastToast(), hl: H.main().listUI.isRowHighlighted(id)}
      expect(row.sel).toBe(id)
      expect(row.hl).toBe(true)
      // switch away, then pinch the prop
      await tap("btn_wallet")
      expect(H.snap().selected).toBe("wallet")
      const before = pile.getPropState(id)
      expect(before.location).toBe("pile")
      await tap("Prop_" + id)
      expect(H.snap().selected).toBe(row.sel)
      expect(H.main().getZoneMode()).toBe(row.mode)
      expect(H.main().getLastToast()).toBe(row.toast)
      expect(H.main().listUI.getSelectedItem()).toBe(id)
      expect(H.main().listUI.isRowHighlighted(id)).toBe(true)
      expect(pile.getPropState(id).selected).toBe(true)
      for (const other of pile.getPropIds()) if (other !== id) expect(pile.getPropState(other).selected).toBe(false)
      // the selected prop lifts a few cm
      await sleep(700)
      const after = pile.getPropState(id)
      expect(after.pos[1]).toBeGreaterThan(before.pos[1] + 2.5)
      expect(after.location).toBe("pile")
    }
    // A prop whose item is not on the list (no passport when not flying) is hidden and cannot be pinched.
    await H.fresh(tap, {type: "beach", flying: false})
    expect(pile.getPropState("passport").enabled).toBe(false)
    expect(H.interactableExists("Prop_passport")).toBe(false)
    expect(H.interactableExists("Prop_hat")).toBe(true)
    // Pinching another prop moves the selection (the scenario ends with the shoes selected).
    await H.fresh(tap, {type: "beach", flying: true})
    expect(pile.getPropState("passport").enabled).toBe(true)
    await tap("Prop_hat")
    await tap("Prop_shoes")
    expect(H.snap().selected).toBe("shoes")
    expect(pile.getPropState("hat").selected).toBe(false)
    expect(pile.getPropState("shoes").selected).toBe(true)
  }
}
