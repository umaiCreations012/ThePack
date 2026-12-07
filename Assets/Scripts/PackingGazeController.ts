// PackingGazeController
// Contract: camera-forward tests. Door dwell (fires onDoorLook once per look, re-arms after looking away)
// and bag look (onBagLookChanged fires only when the state flips).
// Public API: static instance, onDoorLook, onBagLookChanged, doorLookCount,
//   getDoorDirection(), getBagDirection(), tick(forward, dt), getDoorDwell(), resetDwell().
// onAwake only touches this component; the UpdateEvent calls tick(camera back, dt).
import Event from "InteractionKit.lspkg/Utils/Event";
import { PublicApi } from "InteractionKit.lspkg/Utils/Event";

@component
export class PackingGazeController extends BaseScriptComponent {
  @input
  @hint("The main Camera object")
  cameraObject: SceneObject;

  @input
  @hint("The virtual Door object")
  doorObject: SceneObject;

  @input
  @hint("Bag1Root / bag top object")
  bagObject: SceneObject;

  @input
  @hint("Seconds the user must look at the door before onDoorLook fires")
  doorDwellSeconds: number = 1.0;

  @input
  @hint("Door cone half-angle in degrees")
  doorConeDeg: number = 12;

  @input
  @hint("Bag cone half-angle in degrees")
  bagConeDeg: number = 20;

  @input
  @hint("Print debug logs")
  debugLog: boolean = false;

  static instance: PackingGazeController;

  private doorEvent = new Event<{}>();
  private bagEvent = new Event<{ looking: boolean }>();
  onDoorLook: PublicApi<{}> = this.doorEvent.publicApi();
  onBagLookChanged: PublicApi<{ looking: boolean }> = this.bagEvent.publicApi();
  doorLookCount: number = 0;

  private doorDwell: number = 0;
  private armed: boolean = true;
  private bagLooking: boolean = false;

  onAwake() {
    PackingGazeController.instance = this;
    if (!this.cameraObject) print("[PackingGazeController] ERROR: cameraObject not set");
    if (!this.doorObject) print("[PackingGazeController] ERROR: doorObject not set");
    if (!this.bagObject) print("[PackingGazeController] ERROR: bagObject not set");
    this.createEvent("UpdateEvent").bind(() => {
      if (!this.cameraObject) return;
      this.tick(this.cameraObject.getTransform().back, getDeltaTime());
    });
  }

  private dirTo(target: SceneObject): vec3 | null {
    if (!this.cameraObject || !target) return null;
    const d = target.getTransform().getWorldPosition().sub(this.cameraObject.getTransform().getWorldPosition());
    return d.length > 1e-6 ? d.normalize() : null;
  }

  getDoorDirection(): vec3 {
    return this.dirTo(this.doorObject) ?? new vec3(0, 0, -1);
  }

  getBagDirection(): vec3 {
    return this.dirTo(this.bagObject) ?? new vec3(0, 0, -1);
  }

  private angleDeg(forward: vec3, dir: vec3 | null): number {
    if (!dir) return 180;
    const dot = Math.max(-1, Math.min(1, forward.dot(dir)));
    return (Math.acos(dot) * 180) / Math.PI;
  }

  tick(forward: vec3, dt: number): void {
    if (!forward || forward.length < 1e-6) return;
    const f = forward.normalize();

    const doorAngle = this.angleDeg(f, this.dirTo(this.doorObject));
    if (doorAngle <= this.doorConeDeg) {
      this.doorDwell += dt;
      if (this.armed && this.doorDwell >= this.doorDwellSeconds) {
        this.armed = false;
        this.doorLookCount++;
        if (this.debugLog) print("[PackingGazeController] door look #" + this.doorLookCount);
        this.doorEvent.invoke({});
      }
    } else {
      this.doorDwell = 0;
      this.armed = true;
    }

    const looking = this.angleDeg(f, this.dirTo(this.bagObject)) <= this.bagConeDeg;
    if (looking !== this.bagLooking) {
      this.bagLooking = looking;
      if (this.debugLog) print("[PackingGazeController] bag looking=" + looking);
      this.bagEvent.invoke({ looking });
    }
  }

  getDoorDwell(): number {
    return this.doorDwell;
  }

  resetDwell(): void {
    this.doorDwell = 0;
  }
}
