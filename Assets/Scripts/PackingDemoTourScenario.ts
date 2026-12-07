import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

// Paced, human-watchable walkthrough for the demo video. Captions are printed as "[DEMO] ...".
// Rerunnable: re-opens the questionnaire, removes extra bags and rebuilds the list (resets all packing state).
@component
export class PackingDemoTourScenario extends Scenario {
  // Hides LEAF's on-screen status banner so it stays out of the demo recording. The event is
  // registered on PackingMain so it also hides the final PASSED line; a preview refresh clears it.
  private hideTestBanner(): void {
    const hide = () => {
      const count = global.scene.getRootObjectsCount()
      for (let i = 0; i < count; i++) {
        const root = global.scene.getRootObject(i)
        if (root.name !== "LeafDebugUICamera") continue
        const camera = root.getComponent("Component.Camera") as Camera
        if (camera) camera.enabled = false
      }
    }
    hide()
    H.main().createEvent("LateUpdateEvent").bind(hide)
  }

  async run(): Promise<void> {
    this.hideTestBanner()
    const t0 = getTime()
    const say = async (msg: string, pause: number) => {
      print("[DEMO] " + msg)
      await sleep(Math.round(pause * 1000))
    }
    const tap = H.makeTap()
    const g = H.gaze()
    const vp = H.viewPan()
    // View pan beats: scripted head turns (skipped when the pan is switched off with the View pan button or the Inspector checkbox).
    const panOn = vp.isEnabled()
    const heading = (name: string) => vp.yawToward(H.findObject(name)!.getTransform().getWorldPosition())
    const pan = async (yaw: number, seconds: number) => {
      if (vp.isEnabled()) await vp.panTo(yaw, seconds)
    }

    await sleep(1500)
    // clean start (not narrated)
    H.main().questionnaireUI.showQuestionnaire()
    while (H.main().getBagCount() > 1) await tap("btnRemoveBag")
    g.tick(vec3.up(), 0.1)
    await vp.reset(0.01)

    await say("Packing List: a Lens that tells you where each item went in your bag. Starting at the setup panel.", 2)
    await tap("btnWinter")
    await say("Trip type: Winter", 1.5)
    while (H.snap().trip.days < 5) {
      await tap("btnDaysPlus")
      await sleep(600)
    }
    while (H.snap().trip.days > 5) {
      await tap("btnDaysMinus")
      await sleep(600)
    }
    await say("Days: 5", 1.5)
    await tap("btnFlyYes")
    await say("Flying: yes. Flight details appear", 1.5)
    await tap("btnDestNext")
    await say("Destination: " + H.snap().trip.destination + " (" + H.snap().trip.airport + ")", 1.5)
    await tap("btnTimePlus")
    await say("Departure time: " + H.snap().trip.departTime, 1.5)
    await tap("btnBuild")
    await say("Build my list: the setup collapses, the list stays on the left, passport first", 3)
    expect(H.main().getRowIds()[0]).toBe("passport")
    if (panOn) {
      await pan(heading("PackingListPanel"), 1.0)
      await say("Look left: the packing list. Progress on top, a row per item, Later toggles, bag controls and the View pan switch below", 3)
      await pan(0, 0.9)
      await say("Back to the centre: the suitcase with the pile of items in front of it", 1)
    }

    const pile = H.pile()
    await tap("Prop_passport")
    await say("Pinch the passport in the pile on the floor: it lifts and zones appear on the bag so you can say where it goes", 2.5)
    await tap("Zone_B1_leftFront")
    await say("Pinch a zone: the passport flies into the left front pocket. Chime, glow, progress goes up (" + H.main().getProgressText() + ")", 3)
    expect(H.itemOf("passport").zoneId).toBe("leftFront")
    expect(pile.getPropState("passport").location).toBe("bag1:leftFront")

    // [item, zone, caption, viaProp]: items with a prop are pinched in the pile, list-only items from the list
    const plan: [string, string, string, boolean][] = [
      ["trousers", "main", "Trousers: main compartment", true],
      ["tshirt", "main", "T-shirt: main compartment", true],
      ["shoes", "rightFront", "Shoes: right front pocket", true],
      ["hat", "topLid", "Hat: top lid", true],
      ["showergel", "rightFront", "Shower gel: right front pocket", true],
      ["charger", "leftFront", "Phone charger: left front pocket", true],
      ["wallet", "rightFront", "Wallet has no prop: pick it from the list instead, same result", false],
      ["boarding_pass", "leftFront", "Boarding pass (list): left front pocket", false],
    ]
    for (const [id, zone, cap, viaProp] of plan) {
      await tap((viaProp ? "Prop_" : "btn_") + id)
      await sleep(400)
      await tap("Zone_B1_" + zone)
      await say(cap + " (" + H.main().getProgressText() + ")", 1.7)
    }
    await say("Zone labels and fullness bars grow as zones fill up", 2)

    await tap("btn_wallet")
    expect(H.bagView().isPulsing(0, "rightFront")).toBe(true)
    await say("Where is my wallet? Tap it on the list: its zone pulses on the bag", 3)

    await tap("Zone_B1_rightFront") // wallet stays selected after a list tap; pinching its own zone confirms it
    await sleep(1800)
    await tap("Zone_B1_main")
    await say("Pinch a zone with nothing selected: it lists what is inside (trousers, T-shirt)", 3)
    await tap("btn_trousers")
    await say("Tap an item on the list: it is highlighted in the zone list", 2.5)
    await tap("btnCloseZone")
    await say("Close the zone list", 1.5)

    await tap("Prop_hat")
    await tap("Zone_B1_main")
    await say("Re-pack: pinch the hat already in the bag, then another zone. It hops over and the list updates", 3)
    expect(H.itemOf("hat").zoneId).toBe("main")
    expect(pile.getPropState("hat").location).toBe("bag1:main")

    if (panOn) {
      await pan(heading("TripDetails"), 1.0)
      await say("Look right: trip details with destination, airport, time and flight", 2.5)
    }
    await tap("btnAddBag")
    await say("Add bag: a second bag appears", 2)
    await pan(12.2, 0.8)
    await tap("Prop_passport")
    await tap("Zone_B2_main")
    await say("Passport re-packed into bag 2, main compartment", 2.5)
    await tap("Prop_shoes")
    await tap("Zone_B2_topLid")
    await say("Shoes into bag 2, top lid", 2.5)

    await tap("toggle_toothbrush")
    await say("Toothbrush marked Later: will do before leaving, does not block the door check", 3)

    g.tick(g.getBagDirection(), 0.1)
    await say("Looking at the bag shows the zones faintly (only a list tap pulses a zone)", 3)
    g.tick(vec3.up(), 0.1)

    if (panOn) {
      await pan(heading("PackingListPanel"), 1.2)
      await say("Look left: the bag controls under the list", 1.5)
    }
    await tap("btnRemoveBag")
    await say("Remove bag 2: its items go back to unpacked and the passport and shoes hop back to the pile, none are lost", 3)
    expect(H.itemOf("passport").packed).toBe(false)
    expect(pile.getPropState("passport").location).toBe("pile")

    await tap("btnLeaving")
    await say("I'm leaving: door check says 'Passport not packed yet', with a fail chime", 4)
    expect(H.main().getLastDoorResult().passportStatus).toBe("notPacked")
    await tap("btnPassport")
    await say("I've got my passport: still not packed yet", 2.5)

    await tap("Prop_passport")
    await tap("Zone_B1_leftFront")
    await say("Pinch the passport in the pile again: left front pocket", 2.5)
    await tap("btnPassport")
    await say("Passport button: the pocket it is in pulses", 3)

    await tap("btnLeaving")
    await say("Door check again: passport is in the left front pocket, but other items are missing", 3)

    for (const id of H.main().getRowIds()) {
      const it = H.itemOf(id)
      if (it.kind === "pack" && !it.packed && !it.deferred) {
        await tap((pile.getPropState(id).enabled ? "Prop_" : "btn_") + id)
        await tap("Zone_B1_main")
        await sleep(500)
      }
    }
    await say("Packed everything else: " + H.main().getProgressText(), 2.5)

    g.tick(vec3.up(), 0.1)
    const looks0 = g.doorLookCount
    if (panOn) {
      await say("Look right to the door: the head turns, one second of looking starts the door check by itself", 1)
      await pan(heading("DoorGazeTarget"), 1.3)
      await sleep(1600) // the real 1 s dwell fires from the camera forward vector
      if (g.doorLookCount === looks0) {
        print("[DEMO] (the pan did not reach the door cone: using a scripted gaze tick)")
        g.tick(g.getDoorDirection(), 1.1)
      }
      await say("You're ready to go: reminders are shown, never blocking", 3)
      await pan(0, 1.0)
    } else {
      g.tick(g.getDoorDirection(), 1.1)
      await say("Look at the door for one second: the door check starts by itself. You're ready to go, reminders are shown, never blocking", 4)
    }
    const r = H.main().getLastDoorResult()
    expect(!!r && r.ready).toBe(true)
    g.tick(vec3.up(), 0.1)
    await vp.reset(0.01)
    H.expectRigAtRest()
    const secs = Math.round(getTime() - t0)
    await say("End of tour. Total " + secs + " s", 1)
    print("[DEMO] runtime " + secs + " s")
  }
}
