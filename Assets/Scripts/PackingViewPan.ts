// PackingViewPan.ts
// Owns: the "view pan" head-turn effect for demo videos. It yaws the PanRig (parent of the bags, pile, panels, door) about the
// vertical axis through the eye, by the SAME angle the head would turn, so the viewer appears to turn their head.
// Expects: placed on the PanRig SceneObject (a root object; its authored local POSITION is the constant "home offset" of the content,
//   e.g. (0, 0, -60) pushes the whole layout 60 cm further away so it fits the narrow Specs field of view; rotation is identity).
//   Do NOT parent the Camera, InteractionKit or LeafIndex under the rig.
// Convention: head yaw in degrees, positive = the head turns to the RIGHT (content swings to the left).
//   Lens Studio rotation about +Y is positive from +Z towards +X, so rig yaw = +head yaw (a door on the right comes to the front).
// The pivot is the camera's horizontal position at pan start (the eye), so the effect is a pure rotation of the view.
// Disabled (enableViewPan unchecked / setEnabled(false)): panTo resolves immediately and the yaw stays 0.
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"

// the Preview 1 standing position the layout (and the pile, which reaches further right than left) is framed for
const PREVIEW_VIEWER_X = 6
const PREVIEW_VIEWER_Z = 105.4

type Anim = {from: number; to: number; dur: number; t: number; resolve: (() => void) | null}

@component
export class PackingViewPan extends BaseScriptComponent {
  @input
  @hint("Tick to enable the view pan (scripted head turn for videos). Untick if it does not behave in your preview.")
  enableViewPan: boolean = true

  @input
  @allowUndefined
  @hint("Main camera object: gives the pivot (eye) and the heading. Optional, falls back to the origin")
  cameraObject: SceneObject

  @input
  @hint("Editor preview only: at lens start, place the layout relative to where the preview viewer stands, so the framing (and text size) is the same from any preview start position. No effect on glasses")
  framePreviewViewer: boolean = true

  static instance: PackingViewPan

  private panOn: boolean = true
  private yaw: number = 0 // head yaw in degrees (positive = right)
  private pivot: vec3 = new vec3(0, 0, 0)
  private home: vec3 = new vec3(0, 0, 0) // authored position of the rig = where the content sits at yaw 0
  private anim: Anim | null = null
  private changedEvent = new Event<{enabled: boolean}>()
  onEnabledChanged: PublicApi<{enabled: boolean}> = this.changedEvent.publicApi()

  onAwake() {
    PackingViewPan.instance = this
    this.panOn = this.enableViewPan
    this.home = this.getSceneObject().getTransform().getLocalPosition()
    this.yaw = 0
    this.applyRig()
    this.createEvent("UpdateEvent").bind(() => this.tick(getDeltaTime()))
    this.setupPreviewFraming()
  }

  // ---------------------------------------------------------------- public API
  isEnabled(): boolean {
    return this.panOn
  }

  /** Turn the feature on/off. Turning it off mid-pan eases the rig back to yaw 0 (0.4 s). */
  setEnabled(on: boolean): void {
    if (on === this.panOn) return
    this.panOn = on
    if (!on) this.startAnim(0, 0.4, null)
    this.changedEvent.invoke({enabled: on})
  }

  /** Current head yaw in degrees (positive = right). 0 when disabled. */
  getYaw(): number {
    return this.yaw
  }

  isPanning(): boolean {
    return this.anim !== null
  }

  /** The constant home offset of the content (rig position at yaw 0). */
  getHome(): vec3 {
    return this.home
  }

  getRigObject(): SceneObject {
    return this.getSceneObject()
  }

  /**
   * Smoothly turn the head to `yawDegrees` (positive = right) over `seconds` (ease-in-out).
   * A new call cancels (and resolves) the previous pan. When disabled it returns immediately and the yaw stays 0.
   */
  panTo(yawDegrees: number, seconds: number): Promise<void> {
    if (!this.panOn) return Promise.resolve()
    return new Promise<void>((resolve) => this.startAnim(yawDegrees, seconds, resolve))
  }

  /** Pans through each yaw in turn: `seconds` per leg, then `holdSeconds` pause at each stop. */
  async panSweep(yaws: number[], seconds: number, holdSeconds: number = 0): Promise<void> {
    for (const y of yaws) {
      if (!this.panOn) return
      await this.panTo(y, seconds)
      if (holdSeconds > 0) await this.wait(holdSeconds)
    }
  }

  /** Back to yaw 0. Works even when disabled (so nothing is left rotated). */
  reset(seconds: number = 0.6): Promise<void> {
    return new Promise<void>((resolve) => this.startAnim(0, seconds, resolve))
  }

  /** Head yaw (deg, positive right) that would put `worldPoint` straight ahead, from the current eye position. Uses the rest layout. */
  yawToward(worldPoint: vec3): number {
    const rig = this.getSceneObject().getTransform()
    const rest = rig.getInvertedWorldTransform().multiplyPoint(worldPoint).add(this.home)
    const eye = this.eyePos()
    const h1 = Math.atan2(rest.x - eye.x, -(rest.z - eye.z))
    let h0 = 0
    if (this.cameraObject) {
      const f = this.cameraObject.getTransform().back
      if (f.x * f.x + f.z * f.z > 1e-6) h0 = Math.atan2(f.x, -f.z)
    }
    let d = ((h1 - h0) * 180) / Math.PI
    while (d > 180) d -= 360
    while (d < -180) d += 360
    return d
  }

  // ---------------------------------------------------------------- internals
  // The layout is authored for a viewer standing at (PREVIEW_VIEWER_X, PREVIEW_VIEWER_Z). The Interactive preview can start
  // the camera elsewhere (e.g. at the origin after changing the preview room); during the first second the rig home
  // follows the camera so the view is identical. Glasses are not affected.
  private setupPreviewFraming(): void {
    if (!this.framePreviewViewer || !this.cameraObject || !global.deviceInfoSystem.isEditor()) return
    const authored = this.home
    let elapsed = 0
    const ev = this.createEvent("UpdateEvent")
    ev.bind(() => {
      elapsed += getDeltaTime()
      if (this.anim === null && Math.abs(this.yaw) < 1e-4) {
        const e = this.eyePos()
        this.home = new vec3(authored.x + (e.x - PREVIEW_VIEWER_X), authored.y, authored.z + (e.z - PREVIEW_VIEWER_Z))
        this.applyRig()
      }
      if (elapsed > 1.0) ev.enabled = false
    })
  }

  private wait(seconds: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const ev = this.createEvent("DelayedCallbackEvent")
      ev.bind(() => resolve())
      ev.reset(seconds)
    })
  }

  private eyePos(): vec3 {
    if (this.cameraObject) return this.cameraObject.getTransform().getWorldPosition()
    return new vec3(0, 0, 0)
  }

  private startAnim(to: number, seconds: number, resolve: (() => void) | null): void {
    if (this.anim && this.anim.resolve) this.anim.resolve() // cancelled by a newer call
    this.anim = null
    // the pivot is only re-read while the rig is at rest, so a pan in progress never drifts
    if (Math.abs(this.yaw) < 1e-4) {
      const e = this.eyePos()
      this.pivot = new vec3(e.x, 0, e.z)
    }
    if (seconds <= 0.0001 || Math.abs(to - this.yaw) < 1e-4) {
      this.yaw = to
      this.applyRig()
      if (resolve) resolve()
      return
    }
    this.anim = {from: this.yaw, to, dur: seconds, t: 0, resolve}
  }

  private tick(dt: number): void {
    const a = this.anim
    if (!a) return
    a.t = Math.min(a.dur, a.t + dt)
    const u = a.t / a.dur
    const k = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2 // ease in-out cubic
    this.yaw = a.from + (a.to - a.from) * k
    if (a.t >= a.dur) {
      this.yaw = a.to
      this.anim = null
      this.applyRig()
      if (a.resolve) a.resolve()
      return
    }
    this.applyRig()
  }

  private applyRig(): void {
    const t = this.getSceneObject().getTransform()
    if (Math.abs(this.yaw) < 1e-6) {
      t.setLocalPosition(this.home)
      t.setLocalRotation(quat.quatIdentity())
      return
    }
    const th = (this.yaw * Math.PI) / 180
    const c = Math.cos(th)
    const s = Math.sin(th)
    const p = this.pivot
    // content at rest sits at (local + home). Turned: world' = R(th) * (local + home) + P - R(th) * P
    // (a rotation about the vertical axis through the eye), so the rig position is R * home + P - R * P.
    const rx = p.x * c + p.z * s
    const rz = -p.x * s + p.z * c
    const hx = this.home.x * c + this.home.z * s
    const hz = -this.home.x * s + this.home.z * c
    t.setLocalPosition(new vec3(hx + p.x - rx, this.home.y, hz + p.z - rz))
    t.setLocalRotation(quat.fromEulerVec(new vec3(0, th, 0)))
  }
}
