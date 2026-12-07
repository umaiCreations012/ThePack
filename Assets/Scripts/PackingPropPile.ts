// PackingPropPile.ts
// Owns: the pile of ten virtual packing props (built at runtime from primitive meshes), their pinch targets,
// hover / press / selected visuals and the pick / pack / return animation.
// Expects: @inputs wired in the scene (propMaterial, cameraObject, bag1Root, bag2Root); PackingMain calls attach().
// Must not: hold domain logic. A pinch on a prop only raises onPropPinched({itemId}); PackingMain routes that to the SAME
// selection path as a list row. All state shown here is derived from the model snapshot (applyModel).
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { setTextRect } from "SpectaclesUIKit.lspkg/Scripts/Utility/UIKitUtilities";
import { RoundedRectangle } from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle";
import { PROP_DEFS, PropDef, meshFor } from "./PackingPropMeshes";
import { zoneObjectName, DEFAULT_FLOOR_Y } from "./PackingSceneContracts";
import { Theme, HOVER_SCALE, PRESS_SCALE, FLASH_SECONDS, HOVER_BRIGHTEN, brightenColor, mix, styleText } from "./PackingTheme";

export interface PropPileSource {
    onModelChanged: PublicApi<{}>;
    getSnapshot(): string;
}

const MIN_TARGET_CM = 12; // pinch target is at least this big in every dimension (pile scale)
const SELECT_LIFT = 4; // cm a selected prop rises
const SELECT_SCALE = 1.12;
const SELECT_BRIGHTEN = 0.3;
const TWEEN_SECONDS = 0.75;
const ARC_CM = 16;
const ZONE_HOP_ARC_CM = 11; // lower arc for zone-to-zone hops (they start high), so a hop never reaches the zone labels
const ON_BAG_Y = 15; // cm above the floor from which a position counts as "on the bag"
const ZONE_BASE_OFFSET = 0.35; // above the zone overlay centre, so the overlay is never coplanar with a prop
const TAG_SIZE = 168;
const TAG_W = 44;
const TAG_H = 7.2;
const TAG_CHAR_W = 1.75; // plate width per character at TAG_SIZE
// per-prop tag nudge [sideways cm, up cm above the default] so the big tags never cover each other in the default view
const TAG_OFFSET: { [id: string]: number[] } = {
    sunglasses: [0, 0], trousers: [0, 10.5], toothbrush: [0, 0], passport: [-1.5, 0], tshirt: [9, 10.5], charger: [0, 0], shoes: [3, 6.5],
    deodorant: [0, 0], showergel: [14, -4], hat: [0, 0] // shower gel: beside the bottle, below the suitcase top
};
const TAG_PLATE = Theme.tag.plate;

interface Part {
    rmv: RenderMeshVisual;
    mat: Material;
    base: vec4;
}

interface PropRt {
    def: PropDef;
    root: SceneObject;
    visual: SceneObject;
    tag: SceneObject;
    tagText: Text;
    tagPlate: RoundedRectangle;
    parts: Part[];
    collider: ColliderComponent;
    colliderH: number;
    onList: boolean;
    placed: boolean;
    hover: boolean;
    pressed: boolean;
    flashT: number;
    selected: boolean;
    loc: { bag: number; zone: string; slot: number } | null;
    // motion
    fromPos: vec3;
    toPos: vec3;
    curPos: vec3;
    fromYaw: number;
    toYaw: number;
    curYaw: number;
    fromScale: number;
    fromRoll: number;
    toRoll: number;
    curRoll: number;
    toScale: number;
    curScale: number;
    tweenT: number;
    arc: number;
    lift: number;
    visScale: number;
    tintKey: string;
    tagKey: string;
}

@component
export class PackingPropPile extends BaseScriptComponent {
    static instance: PackingPropPile;

    @input
    @hint("Material cloned for every prop part (lit PBR, base colour driven by script)")
    propMaterial: Material;
    @input
    @hint("Main camera object (name tags face it)")
    cameraObject: SceneObject;
    @input
    @hint("Group containing the four Zone_B1_* objects")
    bag1Root: SceneObject;
    @input
    @hint("Group containing the four Zone_B2_* objects")
    bag2Root: SceneObject;
    @input
    @hint("Floor height in cm (eye is 0). Plan default -95")
    floorY: number = DEFAULT_FLOOR_Y;

    private pinchedEvent = new Event<{ itemId: string }>();
    onPropPinched: PublicApi<{ itemId: string }> = this.pinchedEvent.publicApi();

    private props: { [id: string]: PropRt } = {};
    private order: string[] = [];
    private slots: { [key: string]: string[] } = {};
    private zonePos: { [key: string]: vec3 } = {};
    private ring: SceneObject | null = null;
    private ringRmv: RenderMeshVisual | null = null;
    private source: PropPileSource | null = null;
    private selectedId: string = "";
    private lastSnap: any = null;
    private built = false;
    private warned = false;

    onAwake(): void {
        PackingPropPile.instance = this;
        this.createEvent("OnStartEvent").bind(() => this.build());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    }

    /** Called by PackingMain in its onStart. Subscribes to the model-changed event and applies the current state. */
    attach(src: PropPileSource): void {
        this.source = src;
        src.onModelChanged.add(() => this.refresh());
        if (this.built) this.refresh();
    }

    private refresh(): void {
        if (!this.source) return;
        let snap: any = null;
        try {
            snap = JSON.parse(this.source.getSnapshot());
        } catch (e) {
            return;
        }
        this.applyModel(snap);
    }

    // ------------------------------------------------------------------ build
    private findByName(root: SceneObject, name: string): SceneObject | null {
        if (!root) return null;
        if (root.name === name) return root;
        for (let i = 0; i < root.getChildrenCount(); i++) {
            const r = this.findByName(root.getChild(i), name);
            if (r) return r;
        }
        return null;
    }

    private material(): Material {
        if (this.propMaterial) return this.propMaterial;
        return requireAsset("../PackingSuitBody.mat") as Material;
    }

    private build(): void {
        if (this.built) return;
        this.built = true;
        const host = this.getSceneObject();
        for (const def of PROP_DEFS) this.buildProp(host, def);
        this.buildRing(host);
        if (this.source) this.refresh();
    }

    private child(parent: SceneObject, name: string): SceneObject {
        const o = global.scene.createSceneObject(name);
        o.setParent(parent);
        o.layer = parent.layer;
        return o;
    }

    private buildProp(host: SceneObject, def: PropDef): void {
        const root = this.child(host, "Prop_" + def.id);
        const colH = Math.max(def.size[1], MIN_TARGET_CM);
        const visual = this.child(root, "Visual");
        visual.getTransform().setLocalPosition(new vec3(0, -colH / 2, 0));
        const parts: Part[] = [];
        const baseMat = this.material();
        for (let i = 0; i < def.parts.length; i++) {
            const pd = def.parts[i];
            const o = this.child(visual, "P" + i);
            const t = o.getTransform();
            t.setLocalPosition(new vec3(pd.pos[0], pd.pos[1], pd.pos[2]));
            if (pd.rot) {
                const d = Math.PI / 180;
                t.setLocalRotation(quat.fromEulerVec(new vec3(pd.rot[0] * d, pd.rot[1] * d, pd.rot[2] * d)));
            }
            if (pd.scale) t.setLocalScale(new vec3(pd.scale[0], pd.scale[1], pd.scale[2]));
            const rmv = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
            rmv.mesh = meshFor(pd.shape);
            const mat = baseMat.clone();
            rmv.mainMaterial = mat;
            const base = new vec4(pd.col[0], pd.col[1], pd.col[2], 1);
            try {
                mat.mainPass.baseColor = base;
            } catch (e) {
                if (!this.warned) {
                    this.warned = true;
                    print("[PackingPropPile] material has no baseColor");
                }
            }
            parts.push({ rmv, mat, base });
        }
        // name tag
        const tag = this.child(root, "Tag");
        const text = tag.createComponent("Component.Text") as Text;
        text.text = def.name;
        text.size = TAG_SIZE;
        text.horizontalAlignment = HorizontalAlignment.Center;
        text.verticalAlignment = VerticalAlignment.Center;
        text.horizontalOverflow = HorizontalOverflow.Truncate;
        text.verticalOverflow = VerticalOverflow.Truncate;
        text.textFill.color = new vec4(1, 1, 1, 1);
        text.depthTest = false;
        styleText(text);
        setTextRect(text, tag, TAG_W, TAG_H);
        const plateObj = this.child(tag, "Plate");
        plateObj.getTransform().setLocalPosition(new vec3(0, 0, -0.2));
        const plate = plateObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle;
        const pw = Math.max(12, def.name.length * TAG_CHAR_W + 3);
        plate.size = new vec2(pw, TAG_H);
        plate.cornerRadius = 1;
        plate.backgroundColor = TAG_PLATE;
        plate.initialize();

        // pinch target: invisible box collider, at least MIN_TARGET_CM in every dimension
        const col = root.createComponent("Physics.ColliderComponent") as ColliderComponent;
        const shape = Shape.createBoxShape();
        shape.size = new vec3(Math.max(def.size[0], MIN_TARGET_CM), colH, Math.max(def.size[2], MIN_TARGET_CM));
        col.shape = shape;
        const it = root.createComponent(Interactable.getTypeName()) as Interactable;

        const p: PropRt = {
            def, root, visual, tag, tagText: text, tagPlate: plate, parts, collider: col, colliderH: colH,
            onList: false, placed: false, hover: false, pressed: false, flashT: -1, selected: false, loc: null,
            fromPos: vec3.zero(), toPos: vec3.zero(), curPos: vec3.zero(),
            fromYaw: 0, toYaw: 0, curYaw: 0, fromScale: 1, toScale: 1, curScale: 1, fromRoll: 0, toRoll: 0, curRoll: 0,
            tweenT: 99, arc: 0, lift: 0, visScale: 1, tintKey: "", tagKey: ""
        };
        it.onHoverEnter.add(() => { p.hover = true; });
        it.onHoverExit.add(() => { p.hover = false; p.pressed = false; });
        it.onTriggerStart.add(() => { p.pressed = true; });
        it.onTriggerEnd.add(() => {
            p.pressed = false;
            p.flashT = 0;
            this.pinchedEvent.invoke({ itemId: def.id });
        });
        it.onTriggerCanceled.add(() => { p.pressed = false; });
        it.onTriggerEndOutside.add(() => { p.pressed = false; });
        root.enabled = false;
        this.props[def.id] = p;
        this.order.push(def.id);
    }

    private buildRing(host: SceneObject): void {
        const o = this.child(host, "SelectionRing");
        const rmv = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        rmv.mesh = meshFor({ k: "tor", R: 1, r: 0.05 });
        const m = this.material().clone();
        try {
            m.mainPass.baseColor = Theme.selectedGlow;
        } catch (e) { /* flat fallback */ }
        rmv.mainMaterial = m;
        o.enabled = false;
        this.ring = o;
        this.ringRmv = rmv;
    }

    // ------------------------------------------------------------------ model -> targets
    private zoneCentre(bag: number, zone: string): vec3 | null {
        const key = bag + ":" + zone;
        let v = this.zonePos[key];
        if (v) return v;
        const root = bag === 0 ? this.bag1Root : this.bag2Root;
        const o = root ? this.findByName(root, zoneObjectName(bag, zone)) : null;
        if (!o) return null;
        // Stored in the local space of this component's object (a child of PanRig at identity): the prop pile
        // keeps working while the rig is yawed, because every prop is positioned in this same local space.
        v = this.getSceneObject().getTransform().getInvertedWorldTransform().multiplyPoint(o.getTransform().getWorldPosition());
        this.zonePos[key] = v;
        return v;
    }

    private slotPosition(bag: number, zone: string, slot: number): vec3 | null {
        const c = this.zoneCentre(bag, zone);
        if (!c) return null;
        const cell = slot % 4;
        const layer = Math.floor(slot / 4);
        const dx = cell % 2 === 0 ? -8.2 : 8.2;
        const dz = cell < 2 ? -5.2 : 5.2;
        return new vec3(c.x + dx, c.y + ZONE_BASE_OFFSET + layer * 2.6, c.z + dz);
    }

    private pilePosition(def: PropDef): vec3 {
        return new vec3(def.pile.x, this.floorY + def.pile.lift, def.pile.z);
    }

    private freeSlot(p: PropRt): void {
        if (!p.loc) return;
        const arr = this.slots[p.loc.bag + ":" + p.loc.zone];
        if (arr && arr[p.loc.slot] === p.def.id) arr[p.loc.slot] = "";
        p.loc = null;
    }

    private takeSlot(p: PropRt, bag: number, zone: string): number {
        const key = bag + ":" + zone;
        const arr = this.slots[key] || (this.slots[key] = []);
        let s = arr.indexOf("");
        if (s < 0) s = arr.length;
        arr[s] = p.def.id;
        return s;
    }

    private retarget(p: PropRt, pos: vec3, yaw: number, scale: number, arc: number, roll: number = 0): void {
        const first = !p.placed;
        p.placed = true;
        p.fromPos = p.curPos;
        p.fromYaw = p.curYaw;
        p.fromScale = p.curScale;
        p.fromRoll = p.curRoll;
        p.toRoll = roll;
        p.toPos = pos;
        p.toYaw = yaw;
        p.toScale = scale;
        const onBag = this.floorY + ON_BAG_Y;
        p.arc = p.fromPos.y > onBag && pos.y > onBag ? Math.min(arc, ZONE_HOP_ARC_CM) : arc;
        if (first) {
            p.curPos = pos;
            p.curYaw = yaw;
            p.curScale = scale;
            p.curRoll = roll;
            p.tweenT = 99;
            this.writeTransform(p);
        } else {
            p.tweenT = 0;
        }
    }

    /** Derive every prop's target from the model snapshot. Safe to call any time. */
    applyModel(snap: any): void {
        if (!this.built || !snap) return;
        this.lastSnap = snap;
        this.selectedId = snap.selected || "";
        const byId: { [id: string]: any } = {};
        for (const it of snap.items || []) byId[it.id] = it;
        for (const id of this.order) {
            const p = this.props[id];
            const item = byId[id];
            const onList = !!item && item.kind === "pack";
            if (p.onList !== onList) {
                p.onList = onList;
                p.root.enabled = onList;
            }
            if (!onList) {
                this.freeSlot(p);
                p.selected = false;
                continue;
            }
            const def = p.def;
            if (item.packed) {
                const same = p.loc && p.loc.bag === item.bagIndex && p.loc.zone === item.zoneId;
                if (!same || !p.placed) {
                    this.freeSlot(p);
                    const slot = this.takeSlot(p, item.bagIndex, item.zoneId);
                    p.loc = { bag: item.bagIndex, zone: item.zoneId, slot };
                    const pos = this.slotPosition(item.bagIndex, item.zoneId, slot);
                    if (pos) this.retarget(p, pos, ((slot * 37) % 24) - 12, def.packedScale, ARC_CM, def.lieRadius ? 1 : 0);
                }
            } else if (p.loc || !p.placed) {
                this.freeSlot(p);
                this.retarget(p, this.pilePosition(def), def.pile.yaw, 1, ARC_CM);
            }
            p.selected = this.selectedId === id;
            // While an item is selected the packed props must not shadow the bag zones.
            const wantCollider = !(p.loc && this.selectedId !== "");
            if (p.collider.enabled !== wantCollider) p.collider.enabled = wantCollider;
        }
    }

    // ------------------------------------------------------------------ per-frame
    private writeTransform(p: PropRt): void {
        const rt = p.root.getTransform();
        // root origin is the centre of the pinch box; the prop base sits colliderH/2 * scale below it
        const y = p.curPos.y + (p.colliderH / 2) * p.curScale + p.lift;
        rt.setLocalPosition(new vec3(p.curPos.x, y, p.curPos.z));
        rt.setLocalRotation(quat.fromEulerVec(new vec3(0, (p.curYaw * Math.PI) / 180, 0)));
        rt.setLocalScale(new vec3(p.curScale, p.curScale, p.curScale));
    }

    private ease(t: number): number {
        return t * t * (3 - 2 * t);
    }

    private onUpdate(): void {
        if (!this.built) return;
        const dt = getDeltaTime();
        const cam = this.cameraObject ? this.cameraObject.getTransform().getWorldPosition() : null;
        let ringFor: PropRt | null = null;
        for (const id of this.order) {
            const p = this.props[id];
            if (!p.onList) continue;
            // position / yaw / scale tween with an arc
            if (p.tweenT < TWEEN_SECONDS) {
                p.tweenT = Math.min(TWEEN_SECONDS, p.tweenT + dt);
                const k = this.ease(p.tweenT / TWEEN_SECONDS);
                const a = p.fromPos, b = p.toPos;
                p.curPos = new vec3(
                    a.x + (b.x - a.x) * k,
                    a.y + (b.y - a.y) * k + Math.sin(Math.PI * k) * p.arc,
                    a.z + (b.z - a.z) * k
                );
                p.curYaw = p.fromYaw + (p.toYaw - p.fromYaw) * k;
                p.curScale = p.fromScale + (p.toScale - p.fromScale) * k;
                p.curRoll = p.fromRoll + (p.toRoll - p.fromRoll) * k;
                if (p.tweenT >= TWEEN_SECONDS) {
                    p.curPos = p.toPos;
                    p.curYaw = p.toYaw;
                    p.curScale = p.toScale;
                    p.curRoll = p.toRoll;
                }
            }
            const liftTarget = p.selected ? SELECT_LIFT : 0;
            p.lift += (liftTarget - p.lift) * Math.min(1, dt * 12);
            this.writeTransform(p);

            // press flash
            let flashing = false;
            if (p.flashT >= 0) {
                p.flashT += dt;
                if (p.flashT >= FLASH_SECONDS) p.flashT = -1;
                else flashing = true;
            }
            // visual scale: same hover / press factors as the UIKit buttons
            let f = 1;
            if (flashing || p.pressed) f = PRESS_SCALE;
            else if (p.hover) f = HOVER_SCALE;
            const vt = f * (p.selected ? SELECT_SCALE : 1);
            p.visScale += (vt - p.visScale) * Math.min(1, dt * 18);
            p.visual.getTransform().setLocalScale(new vec3(p.visScale, p.visScale, p.visScale));
            // upright bottles lie down on their side while they travel into the bag
            const sk = Math.sin((p.curRoll * Math.PI) / 2);
            const lr = p.def.lieRadius || 0;
            p.visual.getTransform().setLocalPosition(
                new vec3(-p.visScale * sk * (p.def.size[1] / 2), -p.colliderH / 2 + p.visScale * sk * lr, 0)
            );
            p.visual.getTransform().setLocalRotation(quat.fromEulerVec(new vec3(0, 0, -p.curRoll * Math.PI / 2)));

            // tint
            let amt = 0;
            if (p.hover) amt = HOVER_BRIGHTEN;
            if (p.selected) amt = Math.max(amt, SELECT_BRIGHTEN);
            const tk = (flashing ? "F" : "") + amt.toFixed(2);
            if (tk !== p.tintKey) {
                p.tintKey = tk;
                for (const part of p.parts) {
                    const c = flashing ? mix(part.base, Theme.flash, 0.7) : brightenColor(part.base, amt);
                    try {
                        part.mat.mainPass.baseColor = new vec4(c.x, c.y, c.z, 1);
                    } catch (e) { /* ignore */ }
                }
            }

            // name tag: only while resting in the pile. A packed or flying prop has none, so tags never cover the
            // bag zones, the packed items or the zone labels (the list row and zone popup name packed items).
            const showTag = !p.loc && p.tweenT >= TWEEN_SECONDS;
            if (p.tag.enabled !== showTag) p.tag.enabled = showTag;
            if (showTag) {
                const s = Math.max(0.05, p.curScale);
                const h = p.def.size[1] * p.visScale - p.colliderH / 2 + 4 + (TAG_OFFSET[id] || [0, 0])[1] + (p.selected ? 1.5 : 0);
                p.tag.getTransform().setLocalPosition(new vec3((TAG_OFFSET[id] || [0, 0])[0] / s, h, 0));
                p.tag.getTransform().setLocalScale(new vec3(1 / s, 1 / s, 1 / s));
                if (cam) {
                    const tp = p.tag.getTransform().getWorldPosition();
                    const to = cam.sub(tp);
                    if (to.length > 1e-3) p.tag.getTransform().setWorldRotation(quat.lookAt(to.normalize(), vec3.up()));
                }
                const key = p.selected ? "s" : p.hover ? "h" : "n";
                if (key !== p.tagKey) {
                    p.tagKey = key;
                    p.tagText.textFill.color = new vec4(1, 1, 1, 1);
                    p.tagPlate.backgroundColor = p.selected ? Theme.selected : p.hover ? brightenColor(TAG_PLATE, HOVER_BRIGHTEN) : TAG_PLATE;
                }
            }
            if (p.selected && !p.loc) ringFor = p;
        }
        // selection ring on the floor under a selected pile prop
        if (this.ring) {
            const on = !!ringFor;
            if (this.ring.enabled !== on) this.ring.enabled = on;
            if (ringFor) {
                const r = Math.max(ringFor.def.size[0], ringFor.def.size[2]) * 0.5 + 2;
                const t = this.ring.getTransform();
                t.setLocalPosition(new vec3(ringFor.curPos.x, this.floorY + 0.25, ringFor.curPos.z));
                t.setLocalScale(new vec3(r, 1.2, r));
            }
        }
    }

    // ------------------------------------------------------------------ test hooks
    getPropIds(): string[] {
        return this.order.slice();
    }

    getPropState(id: string): {
        exists: boolean; location: string; selected: boolean; enabled: boolean; animating: boolean;
        pos: number[]; scale: number; targetCm: number[]; sizeCm: number[]; collider: boolean;
    } {
        const p = this.props[id];
        if (!p) {
            return { exists: false, location: "", selected: false, enabled: false, animating: false, pos: [0, 0, 0], scale: 0, targetCm: [0, 0, 0], sizeCm: [0, 0, 0], collider: false };
        }
        const wp = p.root.getTransform().getWorldPosition();
        const ws = p.root.getTransform().getWorldScale();
        const sz = (p.collider.shape as BoxShape).size;
        return {
            exists: true,
            location: p.loc ? "bag" + (p.loc.bag + 1) + ":" + p.loc.zone : "pile",
            selected: p.selected,
            enabled: p.root.enabled && p.onList,
            animating: p.tweenT < TWEEN_SECONDS,
            pos: [wp.x, wp.y, wp.z],
            scale: ws.x,
            targetCm: [sz.x * ws.x, sz.y * ws.y, sz.z * ws.z],
            sizeCm: [p.def.size[0] * ws.x, p.def.size[1] * ws.y, p.def.size[2] * ws.z],
            collider: p.collider.enabled
        };
    }

    /** AABB (rig / pile-local space = world space at rig yaw 0) of the visible prop (footprint rotated by yaw), in cm. Used by the pile layout test. */
    getPropBounds(id: string): { min: number[]; max: number[] } | null {
        const p = this.props[id];
        if (!p) return null;
        const s = p.curScale;
        // upright bottles lie on their side when packed (curRoll 0 upright .. 1 lying, length along x)
        const roll = (p.curRoll * Math.PI) / 2, c = Math.cos(roll), sn = Math.sin(roll), lie = 2 * (p.def.lieRadius || 0);
        const w = (p.def.size[0] * c + p.def.size[1] * sn) * s, h = (p.def.size[1] * c + lie * sn) * s, d = p.def.size[2] * s;
        const yr = (p.curYaw * Math.PI) / 180;
        const ex = Math.abs(Math.cos(yr)) * w + Math.abs(Math.sin(yr)) * d;
        const ez = Math.abs(Math.sin(yr)) * w + Math.abs(Math.cos(yr)) * d;
        const y0 = p.curPos.y;
        return { min: [p.curPos.x - ex / 2, y0, p.curPos.z - ez / 2], max: [p.curPos.x + ex / 2, y0 + h, p.curPos.z + ez / 2] };
    }

    /** World corners of the prop's name tag plate, or null while no tag is shown. Used by the layout test. */
    getTagCorners(id: string): vec3[] | null {
        const p = this.props[id];
        if (!p || !p.onList || !p.tag.enabled) return null;
        const m = p.tag.getTransform().getWorldTransform();
        const hw = p.tagPlate.size.x / 2, hh = p.tagPlate.size.y / 2;
        return [new vec3(-hw, -hh, 0), new vec3(hw, -hh, 0), new vec3(-hw, hh, 0), new vec3(hw, hh, 0)].map((c) => m.multiplyPoint(c));
    }

    isAnyAnimating(): boolean {
        for (const id of this.order) if (this.props[id].onList && this.props[id].tweenT < TWEEN_SECONDS) return true;
        return false;
    }
}
