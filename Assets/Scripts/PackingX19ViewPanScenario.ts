import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {expect} from "Leaf.lspkg/Utils/common/Expect"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import * as H from "./PackingLeafHelpers"

// View pan: panTo reaches the requested yaw and returns to 0; a disabled pan is a no-op; btnViewPan flips the label and state;
// pinching a prop and a zone still works while the rig is turned; a real pan toward the door fires the 1 s look; the rig is at rest at the end.
@component
export class PackingX19ViewPanScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(1500)
    const tap = H.makeTap()
    const vp = H.viewPan()
    vp.setEnabled(true)
    await vp.reset(0)
    H.expectRigAtRest()
    await H.fresh(tap, {type: "beach", flying: true})
    expect(H.main().listUI.getViewPanLabel()).toBe("View pan: ON")

    // --- enabled: reach the yaw, rotate the rig, come back to rest
    const heading = (): number => {
      const cam = H.mainCamera().obj.getTransform()
      const d = H.findObject("DoorGazeTarget")!.getTransform().getWorldPosition().sub(cam.getWorldPosition())
      const f = cam.back
      let a = ((Math.atan2(d.x, -d.z) - Math.atan2(f.x, -f.z)) * 180) / Math.PI
      while (a > 180) a -= 360
      while (a < -180) a += 360
      return a
    }
    const doorBefore = heading()
    await vp.panTo(40, 0.5)
    expect(Math.abs(vp.getYaw() - 40) < 0.5).toBe(true)
    const rigY = (vp.getRigObject().getTransform().getLocalRotation().toEulerAngles().y * 180) / Math.PI
    expect(Math.abs(rigY - 40) < 0.5).toBe(true)
    // content swung to the left: the door is now 40 deg closer to the front
    const doorNow = heading()
    expect(Math.abs(doorNow - (doorBefore - 40)) < 1.0).toBe(true)
    await vp.panTo(0, 0.5)
    expect(Math.abs(vp.getYaw()) < 0.01).toBe(true)
    H.expectRigAtRest()

    // --- a new call cancels the previous one (the first promise still resolves)
    let firstDone = false
    vp.panTo(60, 1.0).then(() => (firstDone = true))
    await sleep(250)
    await vp.panTo(-20, 0.4)
    expect(firstDone).toBe(true)
    expect(Math.abs(vp.getYaw() + 20) < 0.5).toBe(true)
    await vp.panSweep([15, 0], 0.3)
    expect(Math.abs(vp.getYaw()) < 0.01).toBe(true)

    // --- disabled via the on-screen button: label + state flip, panTo is a no-op
    await tap("btnViewPan")
    expect(vp.isEnabled()).toBe(false)
    expect(H.main().listUI.getViewPanLabel()).toBe("View pan: OFF")
    const t0 = getTime()
    await vp.panTo(40, 0.5)
    expect(getTime() - t0 < 0.2).toBe(true)
    expect(vp.getYaw()).toBe(0)
    H.expectRigAtRest()
    await tap("btnViewPan")
    expect(vp.isEnabled()).toBe(true)
    expect(H.main().listUI.getViewPanLabel()).toBe("View pan: ON")

    // --- turning it off mid-pan eases back to 0
    vp.panTo(45, 2.0)
    await sleep(500)
    expect(Math.abs(vp.getYaw()) > 1).toBe(true)
    vp.setEnabled(false)
    await sleep(700)
    expect(Math.abs(vp.getYaw()) < 0.01).toBe(true)
    H.expectRigAtRest()
    vp.setEnabled(true)

    // --- interactions still work while panned
    await vp.panTo(-22, 0.4)
    await tap("Prop_passport")
    await tap("Zone_B1_leftFront")
    expect(H.itemOf("passport").zoneId).toBe("leftFront")
    await sleep(1000)
    expect(H.pile().getPropState("passport").location).toBe("bag1:leftFront")
    await vp.panTo(22, 0.4)
    await tap("Prop_trousers")
    await tap("Zone_B1_main")
    expect(H.itemOf("trousers").zoneId).toBe("main")
    await tap("btn_hat")
    await tap("Zone_B1_topLid")
    expect(H.itemOf("hat").zoneId).toBe("topLid")
    await sleep(1000)
    // a packed prop flew to its zone in rig space: it is on the (turned) suitcase, not left behind at a world position
    const zoneW = H.findObject("Zone_B1_main")!.getTransform().getWorldPosition()
    const pw = H.pile().getPropState("trousers").pos
    expect(Math.abs(pw[0] - zoneW.x) < 20 && Math.abs(pw[2] - zoneW.z) < 20).toBe(true)

    // --- a real pan toward the door lets the 1 s look fire by itself
    const g = H.gaze()
    g.tick(vec3.up(), 0.1)
    const looks0 = g.doorLookCount
    const target = H.findObject("DoorGazeTarget")!.getTransform().getWorldPosition()
    await vp.panTo(vp.yawToward(target), 0.8)
    await sleep(1500)
    expect(g.doorLookCount).toBe(looks0 + 1)
    H.main().doorUI.hideDoorCheck()

    await vp.panTo(0, 0.6)
    H.expectRigAtRest()
    expect(vp.isEnabled()).toBe(true)
    expect(H.main().listUI.getViewPanLabel()).toBe("View pan: ON")
  }
}
