// PackingBagView: passive view for zone overlays on the packing bags.
// Contract: finds Zone_B{n}_{zoneId} objects under bag1Root/bag2Root at OnStart, tints/pulses/glows them,
// and raises onZonePinched({bagIndex 0-based, zoneId}). Holds no game logic.
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { ZONE_IDS, zoneObjectName, ZONE_SIZE_CM } from "./PackingSceneContracts";
import { ZONE_COLORS } from "./PackingTheme";

type Mode = "hidden" | "faint" | "shown";

interface ZoneState {
  bagIndex: number;
  zoneId: string;
  obj: SceneObject;
  rmv: RenderMeshVisual | null;
  baseScale: vec3;
  hover: boolean;
  pulseElapsed: number; // < 0 means inactive
  glowElapsed: number;
  lastAlpha: number;
  lastColor: vec4 | null;
}

@component
export class PackingBagView extends BaseScriptComponent {
  static instance: PackingBagView;

  @input @hint("Group containing Bag1, FloorMarker1 and the four Zone_B1_* objects")
  bag1Root: SceneObject;
  @input @hint("Group for bag 2 (may start disabled)")
  bag2Root: SceneObject;
  @input @hint("Alpha of zones in faint mode")
  faintAlpha: number = 0.25;
  @input @hint("Alpha of zones in shown mode")
  shownAlpha: number = 0.6;
  @input @hint("Duration of the pulse effect in seconds")
  pulseSeconds: number = 1.5;
  @input @hint("Duration of the glow fade in seconds")
  glowSeconds: number = 0.8;
  @input @widget(new ColorWidget()) @hint("Left front pocket colour")
  leftFrontColor: vec4 = new vec4(0.1, 0.8, 0.75, 1);
  @input @widget(new ColorWidget()) @hint("Right front pocket colour")
  rightFrontColor: vec4 = new vec4(1, 0.7, 0.15, 1);
  @input @widget(new ColorWidget()) @hint("Main compartment colour")
  mainColor: vec4 = new vec4(1, 0.45, 0.4, 1);
  @input @widget(new ColorWidget()) @hint("Top lid colour")
  topLidColor: vec4 = new vec4(0.65, 0.45, 1, 1);

  private pinchedEvent = new Event<{ bagIndex: number; zoneId: string }>();
  onZonePinched: PublicApi<{ bagIndex: number; zoneId: string }> = this.pinchedEvent.publicApi();

  private mode: Mode = "hidden";
  private zones: { [key: string]: ZoneState } = {};
  private pending: { [key: string]: { pulse: boolean; glow: boolean } } = {};
  private colors: { [zoneId: string]: vec4 } = {};
  private started = false;
  private warned: { [key: string]: boolean } = {};

  onAwake(): void {
    PackingBagView.instance = this;
    if (!this.bag1Root) print("[PackingBagView] bag1Root input missing");
    if (!this.bag2Root) print("[PackingBagView] bag2Root input missing");
    // Zone glow colours come from the shared theme so they always match the zone label/popup plates.
    this.colors = {
      leftFront: ZONE_COLORS.leftFront,
      rightFront: ZONE_COLORS.rightFront,
      main: ZONE_COLORS.main,
      topLid: ZONE_COLORS.topLid,
    };
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  private key(bag: number, zoneId: string): string {
    return bag + ":" + zoneId;
  }

  private findByName(root: SceneObject, name: string): SceneObject | null {
    if (!root) return null;
    if (root.name === name) return root;
    for (let i = 0; i < root.getChildrenCount(); i++) {
      const r = this.findByName(root.getChild(i), name);
      if (r) return r;
    }
    return null;
  }

  private onStart(): void {
    this.started = true;
    this.setupBodies();
    const roots = [this.bag1Root, this.bag2Root];
    for (let bag = 0; bag < 2; bag++) {
      for (const zoneId of ZONE_IDS) {
        const name = zoneObjectName(bag, zoneId);
        const obj = this.findByName(roots[bag], name);
        if (!obj) {
          if (!this.warned[name]) {
            this.warned[name] = true;
            print("[PackingBagView] zone not found: " + name);
          }
          continue;
        }
        this.setupZone(bag, zoneId, obj);
      }
    }
  }

  // Bag bodies and floor markers must always be visible. The scene may ship them without mesh/material,
  // so borrow the zone box mesh and the packing materials here. Translucent look, never faded to 0.
  private setupBodies(): void {
    const roots = [this.bag1Root, this.bag2Root];
    let boxMesh: RenderMesh | null = null;
    for (let b = 0; b < 2 && !boxMesh; b++) {
      for (const zid of ZONE_IDS) {
        const zo = this.findByName(roots[b], zoneObjectName(b, zid));
        const zr = zo ? (zo.getComponent("Component.RenderMeshVisual") as RenderMeshVisual) : null;
        if (zr && zr.mesh) { boxMesh = zr.mesh; break; }
      }
    }
    const bagMat = requireAsset("../PackingBagMat.mat") as Material;
    const floorMat = requireAsset("../PackingFloorMat.mat") as Material;
    for (let b = 0; b < 2; b++) {
      const defs: [string, Material, vec4][] = [
        ["Bag" + (b + 1), bagMat, new vec4(0.75, 0.82, 0.92, 0.55)],
        ["FloorMarker" + (b + 1), floorMat, new vec4(0.9, 0.9, 0.95, 0.45)],
      ];
      for (const [name, mat, col] of defs) {
        const o = this.findByName(roots[b], name);
        if (!o) { print("[PackingBagView] body not found: " + name); continue; }
        let r = o.getComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        // Scene-authored suitcase stand-in (mesh + opaque bright material): leave it untouched.
        if (r && r.mesh && r.mainMaterial) { r.enabled = true; continue; }
        if (!r) r = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        if (!r.mesh && boxMesh) r.mesh = boxMesh;
        const m = mat.clone();
        r.mainMaterial = m;
        const pass = m.mainPass;
        pass.blendMode = BlendMode.Normal;
        pass.depthWrite = false;
        pass.twoSided = true;
        pass.baseColor = col;
        r.enabled = true;
      }
    }
  }

  private setupZone(bag: number, zoneId: string, obj: SceneObject): void {
    let rmv = obj.getComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    if (!rmv) {
      for (let i = 0; i < obj.getChildrenCount() && !rmv; i++) {
        rmv = obj.getChild(i).getComponent("Component.RenderMeshVisual") as RenderMeshVisual;
      }
    }
    const k = this.key(bag, zoneId);
    const st: ZoneState = {
      bagIndex: bag, zoneId, obj, rmv: rmv || null,
      baseScale: obj.getTransform().getLocalScale(),
      hover: false, pulseElapsed: -1, glowElapsed: -1, lastAlpha: -1, lastColor: null,
    };
    const q = this.pending[k];
    if (q) {
      if (q.pulse) st.pulseElapsed = 0;
      if (q.glow) st.glowElapsed = 0;
      delete this.pending[k];
    }
    if (st.rmv && st.rmv.mainMaterial) {
      st.rmv.mainMaterial = st.rmv.mainMaterial.clone();
      st.rmv.mainMaterial.mainPass.blendMode = BlendMode.Normal;
      st.rmv.mainMaterial.mainPass.depthWrite = false;
      st.rmv.mainMaterial.mainPass.twoSided = true;
    } else {
      st.rmv = null;
    }
    let col = obj.getComponent("Physics.ColliderComponent") as ColliderComponent;
    if (!col) {
      col = obj.createComponent("Physics.ColliderComponent") as ColliderComponent;
      const s = obj.getTransform().getWorldScale();
      const shape = Shape.createBoxShape();
      shape.size = new vec3(
        ZONE_SIZE_CM.x / (Math.abs(s.x) > 1e-4 ? s.x : 1),
        ZONE_SIZE_CM.y / (Math.abs(s.y) > 1e-4 ? s.y : 1),
        ZONE_SIZE_CM.z / (Math.abs(s.z) > 1e-4 ? s.z : 1)
      );
      col.shape = shape;
    }
    let it = obj.getComponent(Interactable.getTypeName()) as Interactable;
    if (!it) it = obj.createComponent(Interactable.getTypeName()) as Interactable;
    it.onTriggerEnd.add(() => this.pinchedEvent.invoke({ bagIndex: bag, zoneId }));
    it.onHoverEnter.add(() => { st.hover = true; });
    it.onHoverExit.add(() => { st.hover = false; });
    this.zones[k] = st;
  }

  private baseAlpha(): number {
    return this.mode === "hidden" ? 0 : this.mode === "faint" ? this.faintAlpha : this.shownAlpha;
  }

  private onUpdate(): void {
    const dt = getDeltaTime();
    const base = this.baseAlpha();
    for (const k in this.zones) {
      const z = this.zones[k];
      let alpha = base + (z.hover ? 0.2 : 0);
      let scale = 1;
      if (z.glowElapsed >= 0) {
        z.glowElapsed += dt;
        if (z.glowElapsed >= this.glowSeconds) z.glowElapsed = -1;
        else alpha = 1 + (alpha - 1) * (z.glowElapsed / this.glowSeconds);
      }
      if (z.pulseElapsed >= 0) {
        z.pulseElapsed += dt;
        if (z.pulseElapsed >= this.pulseSeconds) z.pulseElapsed = -1;
        else {
          const w = 0.5 + 0.5 * Math.sin(z.pulseElapsed * Math.PI * 2 * 3);
          alpha = this.shownAlpha + (1 - this.shownAlpha) * w;
          scale = 1 + 0.08 * w;
        }
      }
      alpha = Math.max(0, Math.min(1, alpha));
      z.obj.getTransform().setLocalScale(z.baseScale.uniformScale(scale));
      if (!z.rmv) continue;
      const vis = alpha > 0.01;
      if (z.rmv.enabled !== vis) z.rmv.enabled = vis;
      const c = this.colors[z.zoneId];
      if (vis && (Math.abs(alpha - z.lastAlpha) > 0.001 || z.lastColor !== c)) {
        z.rmv.mainMaterial.mainPass.baseColor = new vec4(c.x, c.y, c.z, alpha);
        z.lastAlpha = alpha;
        z.lastColor = c;
      }
    }
  }

  setMode(mode: "hidden" | "faint" | "shown"): void {
    this.mode = mode;
  }

  getMode(): string {
    return this.mode;
  }

  showAllFaint(on: boolean): void {
    this.setMode(on ? "faint" : "hidden");
  }

  private validZone(bagIndex: number, zoneId: string): boolean {
    return (bagIndex === 0 || bagIndex === 1) && ZONE_IDS.indexOf(zoneId) >= 0;
  }

  pulse(bagIndex: number, zoneId: string): void {
    if (!this.validZone(bagIndex, zoneId)) return;
    const k = this.key(bagIndex, zoneId);
    const z = this.zones[k];
    if (z) z.pulseElapsed = 0;
    else if (!this.started || true) {
      const p = this.pending[k] || (this.pending[k] = { pulse: false, glow: false });
      p.pulse = true;
    }
  }

  glow(bagIndex: number, zoneId: string): void {
    if (!this.validZone(bagIndex, zoneId)) return;
    const k = this.key(bagIndex, zoneId);
    const z = this.zones[k];
    if (z) z.glowElapsed = 0;
    else {
      const p = this.pending[k] || (this.pending[k] = { pulse: false, glow: false });
      p.glow = true;
    }
  }

  isPulsing(bagIndex: number, zoneId: string): boolean {
    const k = this.key(bagIndex, zoneId);
    const z = this.zones[k];
    if (z) return z.pulseElapsed >= 0;
    return !!(this.pending[k] && this.pending[k].pulse);
  }

  isGlowing(bagIndex: number, zoneId: string): boolean {
    const k = this.key(bagIndex, zoneId);
    const z = this.zones[k];
    if (z) return z.glowElapsed >= 0;
    return !!(this.pending[k] && this.pending[k].glow);
  }

  setBagEnabled(bagIndex: number, enabled: boolean): void {
    const root = bagIndex === 0 ? this.bag1Root : bagIndex === 1 ? this.bag2Root : null;
    if (!root) return;
    // The scene ships Bag2's children (bag body, floor marker, zones) individually disabled, so
    // enabling only the root leaves the zones without an active Interactable. Enable them too.
    if (enabled) this.enableTree(root);
    root.enabled = enabled;
  }

  private enableTree(o: SceneObject): void {
    for (let i = 0; i < o.getChildrenCount(); i++) {
      const c = o.getChild(i);
      c.enabled = true;
      this.enableTree(c);
    }
  }

  isBagEnabled(bagIndex: number): boolean {
    const root = bagIndex === 0 ? this.bag1Root : bagIndex === 1 ? this.bag2Root : null;
    return !!root && root.enabled;
  }
}
