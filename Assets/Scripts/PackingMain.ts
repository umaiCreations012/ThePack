// PackingMain.ts
// Owns: orchestration only. One PackingModel; UI events -> model calls -> setters on UI / BagView / Audio.
// Expects @inputs wired by bootstrap (UI modules, BagView, Gaze, Audio). Must not: build UI, hold domain logic.
// Lifecycle: onAwake validates + binds OnStartEvent; every cross-component call happens in onStart.
import { PackingModel, DoorCheckResult, DESTINATIONS } from "./PackingModel";
import { ZONE_IDS, ZONE_NAMES, MAX_BAGS, DEFAULT_FLOOR_Y, DEFAULT_BAG_DISTANCE } from "./PackingSceneContracts";
import { PackingQuestionnaireUI } from "./PackingQuestionnaireUI";
import { PackingListUI } from "./PackingListUI";
import { PackingBagUI } from "./PackingBagUI";
import { PackingDoorUI } from "./PackingDoorUI";
import { PackingBagView } from "./PackingBagView";
import { PackingGazeController } from "./PackingGazeController";
import { PackingAudioController } from "./PackingAudioController";
import { PackingPropPile } from "./PackingPropPile";
import { PackingViewPan } from "./PackingViewPan";
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";

type ZoneMode = "hidden" | "faint" | "shown";

@component
export class PackingMain extends BaseScriptComponent {
    static instance: PackingMain;

    @input
    @hint("Questionnaire UI module (passive view)")
    questionnaireUI!: PackingQuestionnaireUI;
    @input
    @hint("Packing list / progress / trip details / bag controls UI module")
    listUI!: PackingListUI;
    @input
    @hint("Zone labels, zone contents panel and status toast UI module")
    bagUI!: PackingBagUI;
    @input
    @hint("Door check UI module (I'm leaving, passport, result panel)")
    doorUI!: PackingDoorUI;
    @input
    @hint("Zone overlay view on the bags")
    bagView!: PackingBagView;
    @input
    @hint("Camera-forward gaze tests for door and bag")
    gaze!: PackingGazeController;
    @input
    @hint("SFX controller")
    audio!: PackingAudioController;

    @input
    @hint("Pile of ten virtual packing props (another way to pick the item you are packing)")
    propPile: PackingPropPile;
    @input
    @allowUndefined
    @hint("View pan (head-turn effect) on the PanRig; the on-screen 'View pan' button toggles it. Optional")
    viewPan: PackingViewPan;
    @input
    @hint("Optional group root of floor markers, bags and zones; moved by floorY / bagDistance when they differ from the plan defaults")
    bagRoot: SceneObject;
    @input
    @hint("Floor height in cm relative to the scene root (eye is 0). Plan default -95")
    floorY: number = -95;
    @input
    @hint("Distance of the bag ahead of the user in cm. Plan default 90")
    bagDistance: number = 90;
    @input
    @hint("Items in a zone that fill its fullness bar")
    zoneCapacity: number = 4;

    // Model-change events (subscribed to by PackingPropPile; available to any view)
    private modelChangedEvent = new Event<{}>();
    onModelChanged: PublicApi<{}> = this.modelChangedEvent.publicApi();
    private itemSelectedEvent = new Event<{ itemId: string }>();
    onItemSelected: PublicApi<{ itemId: string }> = this.itemSelectedEvent.publicApi();
    private itemRecordedEvent = new Event<{ itemId: string; bagIndex: number; zoneId: string; moved: boolean }>();
    onItemRecorded: PublicApi<{ itemId: string; bagIndex: number; zoneId: string; moved: boolean }> = this.itemRecordedEvent.publicApi();
    private itemsUnpackedEvent = new Event<{ itemIds: string[] }>();
    onItemsUnpacked: PublicApi<{ itemIds: string[] }> = this.itemsUnpackedEvent.publicApi();
    private listRebuiltEvent = new Event<{}>();
    onListRebuilt: PublicApi<{}> = this.listRebuiltEvent.publicApi();

    private model: PackingModel = new PackingModel();
    private started: boolean = false;
    private looking: boolean = false;
    private zoneMode: ZoneMode = "hidden";
    private lastToast: string = "";
    private lastDoor: DoorCheckResult | null = null;
    private openZone: { bagIndex: number; zoneId: string; highlight: string } | null = null;
    private progressText: string = "";
    private labelCache: { [key: string]: { name: string; fullness: number; count: number } } = {};

    onAwake() {
        PackingMain.instance = this;
        if (
            !this.questionnaireUI || !this.listUI || !this.bagUI || !this.doorUI ||
            !this.bagView || !this.gaze || !this.audio
        ) {
            print("PackingMain: required @input not wired (questionnaireUI/listUI/bagUI/doorUI/bagView/gaze/audio). Check bootstrap Phase B.");
            return;
        }
        this.model.setZoneCapacity(this.zoneCapacity);
        this.applyBagOffset();
        this.createEvent("OnStartEvent").bind(() => this.onStart());
    }

    private applyBagOffset(): void {
        if (!this.bagRoot) return;
        const dy = this.floorY - DEFAULT_FLOOR_Y;
        const dz = -(this.bagDistance - DEFAULT_BAG_DISTANCE);
        if (dy === 0 && dz === 0) return;
        const p = this.bagRoot.getTransform().getLocalPosition();
        this.bagRoot.getTransform().setLocalPosition(new vec3(p.x, p.y + dy, p.z + dz));
    }

    // ---------------------------------------------------------------- start
    private onStart(): void {
        const q = this.questionnaireUI;
        const l = this.listUI;
        const b = this.bagUI;
        const d = this.doorUI;

        q.onTripTypeChanged.add((a) => {
            this.model.setTripType(a.tripType);
            q.setTripType(this.model.getTrip().tripType);
            this.audio.playClick();
        });
        q.onDaysChanged.add((a) => {
            q.setDays(this.model.adjustDays(a.delta));
            this.audio.playClick();
        });
        q.onFlyingChanged.add((a) => {
            this.model.setFlying(a.flying);
            q.setFlying(a.flying);
            this.audio.playClick();
        });
        q.onDestinationNext.add(() => {
            const o = this.model.stepDestination();
            q.setDestinationOption(o.city, o.airport);
            this.audio.playClick();
        });
        q.onTimeStep.add((a) => {
            q.setDepartureTime(this.model.stepDepartTime(a.deltaMinutes));
            this.audio.playClick();
        });
        q.onBuildList.add(() => this.buildList());

        l.onItemPinched.add((a) => this.onItemPinched(a.itemId));
        l.onDeferToggled.add((a) => {
            this.model.setDeferred(a.itemId, a.deferred);
            this.audio.playClick();
            this.refreshList();
        });
        if (this.viewPan) {
            l.setViewPanState(this.viewPan.isEnabled());
            l.onViewPanToggled.add(() => {
                this.audio.playClick();
                this.viewPan.setEnabled(!this.viewPan.isEnabled());
                l.setViewPanState(this.viewPan.isEnabled());
            });
            this.viewPan.onEnabledChanged.add((a) => l.setViewPanState(a.enabled));
        }
        l.onAddBag.add(() => this.onAddBag());
        l.onRemoveBag.add(() => this.onRemoveBag());

        if (this.propPile) {
            // A pinch on a prop is the SAME action as a pinch on its list row.
            this.propPile.onPropPinched.add((a) => this.onItemPinched(a.itemId));
            this.propPile.attach({ onModelChanged: this.onModelChanged, getSnapshot: () => this.getSnapshot() });
        }
        this.bagView.onZonePinched.add((a) => this.onZonePinched(a.bagIndex, a.zoneId));
        b.onCloseZoneContents.add(() => this.closeZoneContents());

        d.onLeavingPinched.add(() => {
            this.audio.playClick();
            this.startDoorCheck();
        });
        d.onPassportPinched.add(() => this.onPassportPinched());
        d.onCloseDoorCheck.add(() => d.hideDoorCheck());

        this.gaze.onDoorLook.add(() => this.startDoorCheck());
        this.gaze.onBagLookChanged.add((a) => {
            this.looking = a.looking;
            this.applyZoneMode();
        });

        // opening presentation
        const trip = this.model.getTrip();
        // zone labels only while the setup panel is closed (zones show only when relevant)
        q.onOpenChanged.add((e) => b.setLabelsVisible(!e.open));
        q.showQuestionnaire();
        q.setTripType(trip.tripType);
        q.setDays(trip.days);
        q.setFlying(trip.flying);
        q.setDestinationOption(trip.destination, trip.airport);
        q.setDepartureTime(trip.departTime);
        b.hideZoneContents();
        d.hideDoorCheck();
        this.bagView.setBagEnabled(1, false);
        b.setBagVisible(1, false);
        this.started = true;
        this.refreshAll();
    }

    // ---------------------------------------------------------------- flows
    private buildList(): void {
        this.model.buildList();
        this.model.clearSelection();
        this.audio.playClick();
        this.questionnaireUI.collapseQuestionnaire();
        this.openZone = null;
        this.bagUI.hideZoneContents();
        this.refreshAll();
        this.listRebuiltEvent.invoke({});
        this.toast("List ready: pick an item (list row or the pile), then pinch a zone on the bag");
    }

    private onItemPinched(itemId: string): void {
        this.audio.playClick();
        const r = this.model.selectItem(itemId);
        this.listUI.setSelectedItem(this.model.getSelectedId());
        if (this.openZone) {
            this.showZoneContents(this.openZone.bagIndex, this.openZone.zoneId, itemId);
        }
        if (r.packed) {
            this.bagView.pulse(r.bagIndex, r.zoneId);
        } else if (this.model.getSelectedId()) {
            const it = this.model.getItem(itemId);
            if (it) this.toast("Now pinch where " + it.name + " goes");
        }
        this.applyZoneMode();
        if (this.model.getSelectedId()) this.itemSelectedEvent.invoke({ itemId: this.model.getSelectedId() });
        this.modelChangedEvent.invoke({});
    }

    private onZonePinched(bagIndex: number, zoneId: string): void {
        if (!this.model.getSelectedId()) {
            this.audio.playClick();
            this.showZoneContents(bagIndex, zoneId, "");
            return;
        }
        const res = this.model.recordInZone(bagIndex, zoneId);
        if (!res.ok) {
            this.toast(res.message);
            return;
        }
        this.audio.playRecord();
        this.bagView.glow(bagIndex, zoneId);
        this.toast(res.message);
        this.listUI.setSelectedItem("");
        if (this.openZone) this.showZoneContents(this.openZone.bagIndex, this.openZone.zoneId, "");
        this.refreshAll();
        this.itemRecordedEvent.invoke({ itemId: res.itemId, bagIndex, zoneId, moved: res.moved });
    }

    private onAddBag(): void {
        this.audio.playClick();
        if (!this.model.addBag()) return;
        this.bagView.setBagEnabled(1, true);
        this.bagUI.setBagVisible(1, true);
        this.refreshAll();
    }

    private onRemoveBag(): void {
        this.audio.playClick();
        const before = this.model.getItems().filter((i) => i.bagIndex === 1).map((i) => i.id);
        if (!this.model.removeBag()) return;
        this.bagView.setBagEnabled(1, false);
        this.bagUI.setBagVisible(1, false);
        if (this.openZone && this.openZone.bagIndex >= this.model.getBagCount()) this.closeZoneContents();
        this.refreshAll();
        if (before.length > 0) this.itemsUnpackedEvent.invoke({ itemIds: before });
    }

    private showZoneContents(bagIndex: number, zoneId: string, highlight: string): void {
        const items = this.model.getZoneItems(bagIndex, zoneId);
        this.openZone = { bagIndex, zoneId, highlight };
        this.bagUI.showZoneContents(
            bagIndex,
            zoneId,
            ZONE_NAMES[zoneId] || zoneId,
            items.map((i) => i.name),
            items.map((i) => i.id),
            highlight
        );
    }

    private closeZoneContents(): void {
        this.openZone = null;
        this.bagUI.hideZoneContents();
    }

    private startDoorCheck(): void {
        const res = this.model.runDoorCheck();
        this.lastDoor = res;
        this.doorUI.showDoorCheck(res);
        const needsAttention = res.passportStatus === "notPacked" || !res.ready;
        if (needsAttention) this.audio.playDoorFail();
        else this.audio.playReady();
        for (let i = 0; i < res.highlights.length; i++) {
            this.bagView.pulse(res.highlights[i].bagIndex, res.highlights[i].zoneId);
        }
    }

    private onPassportPinched(): void {
        this.audio.playClick();
        const res = this.model.runDoorCheck();
        this.lastDoor = res;
        if (res.passportStatus === "packed") {
            const h = res.highlights[0];
            this.bagView.pulse(h.bagIndex, h.zoneId);
            this.toast(res.lines[0]);
        } else if (res.passportStatus === "notPacked") {
            this.audio.playDoorFail();
            this.toast("Passport not packed yet");
        } else {
            this.toast("No passport needed for this trip");
        }
    }

    // ---------------------------------------------------------------- presentation
    private applyZoneMode(): void {
        let m: ZoneMode = "hidden";
        if (this.model.getSelectedId()) m = "shown";
        else if (this.looking) m = "faint";
        this.zoneMode = m;
        this.bagView.setMode(m);
    }

    private toast(msg: string): void {
        this.lastToast = msg;
        if (this.started) this.bagUI.showToast(msg, 2.5);
    }

    private refreshList(): void {
        this.listUI.setRows(this.model.getRows());
        const packed = this.model.getPackedCount();
        const total = this.model.getTotalCount();
        this.progressText = packed + " of " + total + " packed";
        this.listUI.setProgress(packed, total);
    }

    private refreshAll(): void {
        if (!this.started) return;
        this.refreshList();
        this.listUI.setSelectedItem(this.model.getSelectedId());
        this.listUI.setTripDetails(this.model.getTripDetails());
        const n = this.model.getBagCount();
        this.listUI.setBagControls(n, n < MAX_BAGS, n > 1);
        for (let bag = 0; bag < MAX_BAGS; bag++) {
            for (let z = 0; z < ZONE_IDS.length; z++) {
                const zid = ZONE_IDS[z];
                const name = ZONE_NAMES[zid];
                const fullness = this.model.getFullness(bag, zid);
                const count = this.model.getZoneItems(bag, zid).length;
                this.labelCache[bag + ":" + zid] = { name, fullness, count };
                this.bagUI.setZoneLabel(bag, zid, name, fullness, count);
            }
        }
        this.applyZoneMode();
        this.modelChangedEvent.invoke({});
    }

    // ---------------------------------------------------------------- LEAF / test hooks
    getSnapshot(): string {
        return JSON.stringify(this.model.snapshot());
    }
    getRowIds(): string[] {
        return this.model.getRows().map((r) => r.itemId);
    }
    getRowTexts(): string[] {
        return this.model.getRows().map((r) => (r.zoneText ? r.name + ": " + r.zoneText : r.name));
    }
    getProgressText(): string {
        return this.progressText;
    }
    getLastToast(): string {
        return this.lastToast;
    }
    getLastDoorResult(): DoorCheckResult | null {
        return this.lastDoor;
    }
    getOpenZoneContents(): { bagIndex: number; zoneId: string; itemIds: string[]; highlightItemId: string } | null {
        if (!this.openZone) return null;
        return {
            bagIndex: this.openZone.bagIndex,
            zoneId: this.openZone.zoneId,
            itemIds: this.model.getZoneItems(this.openZone.bagIndex, this.openZone.zoneId).map((i) => i.id),
            highlightItemId: this.openZone.highlight,
        };
    }
    getZoneLabel(bagIndex: number, zoneId: string): { name: string; fullness: number; count: number } {
        return this.labelCache[bagIndex + ":" + zoneId] || { name: ZONE_NAMES[zoneId] || zoneId, fullness: 0, count: 0 };
    }
    getBagCount(): number {
        return this.model.getBagCount();
    }
    getZoneMode(): string {
        return this.zoneMode;
    }
    getViewPan(): PackingViewPan | null {
        return this.viewPan || null;
    }
    getPropPile(): PackingPropPile | null {
        return this.propPile || null;
    }
    getDestinationCount(): number {
        return DESTINATIONS.length;
    }
}
