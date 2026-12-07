// PackingModel.ts
// Owns: ALL domain state (trip config, item list, selection, bags/zones, deferral, fullness, progress, door check).
// Expects: no @inputs. Must not: use the Lens API or touch the scene (pure TS, LEAF-verifiable).
import { ZONE_IDS, ZONE_NAMES, MAX_BAGS, DEFAULT_ZONE_CAPACITY, bagLabelPrefix } from "./PackingSceneContracts";

export type TripType = "beach" | "winter" | "city";

export interface TripConfig {
    tripType: TripType;
    days: number;
    flying: boolean;
    destination: string;
    airport: string;
    departTime: string; // "HH:MM"
    flight: string;
}

export interface Item {
    id: string;
    name: string;
    kind: "pack" | "reminder";
    essential: boolean;
    bagIndex: number; // -1 when unpacked
    zoneId: string; // "" when unpacked
    deferred: boolean;
    canDefer: boolean;
}

export interface PackingRowData {
    itemId: string;
    name: string;
    zoneText: string; // "" when unpacked
    packed: boolean;
    canDefer: boolean;
    deferred: boolean;
    isReminder: boolean;
}

export interface TripDetailsData {
    destination: string;
    airport: string;
    time: string;
    flight: string;
}

export interface DoorHighlight {
    itemId: string;
    bagIndex: number;
    zoneId: string;
}

export interface DoorCheckResult {
    ready: boolean;
    lines: string[];
    reminders: string[];
    passportStatus: string; // "packed" | "notPacked" | "notNeeded"
    highlights: DoorHighlight[];
}

export interface DestinationOption {
    city: string;
    airport: string;
    flight: string;
}

export const DESTINATIONS: DestinationOption[] = [
    { city: "Lisbon", airport: "LIS", flight: "TP 1234" },
    { city: "Paris", airport: "CDG", flight: "AF 1681" },
    { city: "New York", airport: "JFK", flight: "BA 0175" },
    { city: "Tokyo", airport: "HND", flight: "JL 0044" },
];

export const MIN_DAYS = 1;
export const MAX_DAYS = 30;

function pad2(n: number): string {
    return n < 10 ? "0" + n : "" + n;
}

export class PackingModel {
    private trip: TripConfig = {
        tripType: "beach",
        days: 7,
        flying: false,
        destination: DESTINATIONS[0].city,
        airport: DESTINATIONS[0].airport,
        departTime: "18:45",
        flight: DESTINATIONS[0].flight,
    };
    private items: Item[] = [];
    private selectedId: string = "";
    private bagCount: number = 1;
    private zoneCapacity: number = DEFAULT_ZONE_CAPACITY;
    private lastCheck: DoorCheckResult | null = null;
    private built: boolean = false;

    // ---- trip configuration ----
    configureTrip(cfg: TripConfig): void {
        this.trip = {
            tripType: cfg.tripType,
            days: Math.max(MIN_DAYS, Math.min(MAX_DAYS, Math.round(cfg.days))),
            flying: cfg.flying,
            destination: cfg.destination,
            airport: cfg.airport,
            departTime: cfg.departTime,
            flight: cfg.flight,
        };
    }
    getTrip(): TripConfig {
        return { ...this.trip };
    }
    setTripType(t: string): void {
        if (t === "beach" || t === "winter" || t === "city") this.trip.tripType = t;
    }
    adjustDays(delta: number): number {
        this.trip.days = Math.max(MIN_DAYS, Math.min(MAX_DAYS, this.trip.days + Math.round(delta)));
        return this.trip.days;
    }
    setFlying(flying: boolean): void {
        this.trip.flying = flying;
    }
    stepDestination(): DestinationOption {
        let idx = 0;
        for (let i = 0; i < DESTINATIONS.length; i++) {
            if (DESTINATIONS[i].airport === this.trip.airport) idx = i;
        }
        const next = DESTINATIONS[(idx + 1) % DESTINATIONS.length];
        this.trip.destination = next.city;
        this.trip.airport = next.airport;
        this.trip.flight = next.flight;
        return next;
    }
    stepDepartTime(deltaMinutes: number): string {
        const parts = this.trip.departTime.split(":");
        let mins = parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
        mins = (((mins + Math.round(deltaMinutes)) % 1440) + 1440) % 1440;
        this.trip.departTime = pad2(Math.floor(mins / 60)) + ":" + pad2(mins % 60);
        return this.trip.departTime;
    }
    getTripDetails(): TripDetailsData {
        return {
            destination: this.trip.flying ? this.trip.destination : "Not flying",
            airport: this.trip.flying ? this.trip.airport : "-",
            time: this.trip.flying ? this.trip.departTime : "-",
            flight: this.trip.flying ? this.trip.flight : "-",
        };
    }
    setZoneCapacity(n: number): void {
        this.zoneCapacity = Math.max(1, Math.round(n));
    }

    // ---- list ----
    private mk(id: string, name: string, kind: "pack" | "reminder", essential: boolean, canDefer: boolean, deferred: boolean): Item {
        return { id, name, kind, essential, bagIndex: -1, zoneId: "", deferred, canDefer };
    }

    buildList(): Item[] {
        const t = this.trip;
        const list: Item[] = [];
        // Essentials first (passport first when flying), then the ten prop items, then trip flavour extras.
        if (t.flying) list.push(this.mk("passport", "Passport", "pack", true, false, false));
        if (t.flying) list.push(this.mk("boarding_pass", "Boarding pass", "pack", true, true, false));
        list.push(this.mk("wallet", "Wallet", "pack", true, true, false));
        list.push(this.mk("charger", "Phone charger", "pack", true, true, false));
        if (!t.flying) list.push(this.mk("house_keys", "House keys", "pack", true, true, false));
        // the items that have a virtual prop in the pile (passport above only when flying)
        list.push(this.mk("trousers", "Trousers", "pack", false, true, false));
        list.push(this.mk("tshirt", "T-shirt (" + t.days + (t.days === 1 ? " day)" : " days)"), "pack", false, true, false));
        list.push(this.mk("shoes", "Shoes", "pack", false, true, false));
        list.push(this.mk("hat", "Hat", "pack", false, true, false));
        list.push(this.mk("deodorant", "Deodorant", "pack", false, true, false));
        list.push(this.mk("showergel", "Shower gel", "pack", false, true, false));
        list.push(this.mk("toothbrush", "Toothbrush", "pack", false, true, false));
        list.push(this.mk("sunglasses", "Sunglasses", "pack", false, true, false));
        // trip-type extras (list rows only, no prop)
        if (t.tripType === "beach") {
            list.push(this.mk("swimsuit", "Swimsuit", "pack", false, true, false));
            list.push(this.mk("sunscreen", "Sunscreen", "pack", false, true, false));
            list.push(this.mk("flip_flops", "Flip-flops", "pack", false, true, false));
        } else if (t.tripType === "winter") {
            list.push(this.mk("coat", "Coat", "pack", false, true, false));
            list.push(this.mk("gloves", "Gloves", "pack", false, true, false));
            list.push(this.mk("scarf", "Scarf", "pack", false, true, false));
            list.push(this.mk("warm_boots", "Warm boots", "pack", false, true, false));
        } else {
            list.push(this.mk("umbrella", "Umbrella", "pack", false, true, false));
            list.push(this.mk("day_bag", "Day bag", "pack", false, true, false));
        }
        list.push(this.mk("oven", "Switch off the oven", "reminder", false, false, true));
        list.push(this.mk("windows", "Lock the windows", "reminder", false, false, true));
        this.items = list;
        this.selectedId = "";
        this.lastCheck = null;
        this.built = true;
        return this.getItems();
    }

    isBuilt(): boolean {
        return this.built;
    }
    getItems(): Item[] {
        return this.items.map((i) => ({ ...i }));
    }
    private find(id: string): Item | null {
        for (let i = 0; i < this.items.length; i++) {
            if (this.items[i].id === id) return this.items[i];
        }
        return null;
    }
    getItem(id: string): Item | null {
        const it = this.find(id);
        return it ? { ...it } : null;
    }
    zoneText(bagIndex: number, zoneId: string): string {
        const name = ZONE_NAMES[zoneId] || zoneId;
        return bagLabelPrefix(bagIndex) + name;
    }
    getRows(): PackingRowData[] {
        return this.items.map((it) => ({
            itemId: it.id,
            name: it.name,
            zoneText: it.bagIndex >= 0 ? this.zoneText(it.bagIndex, it.zoneId) : "",
            packed: it.bagIndex >= 0,
            canDefer: it.canDefer,
            deferred: it.deferred,
            isReminder: it.kind === "reminder",
        }));
    }
    getSelectedId(): string {
        return this.selectedId;
    }

    // ---- packing ----
    selectItem(id: string): { packed: boolean; bagIndex: number; zoneId: string } {
        const it = this.find(id);
        if (!it || it.kind === "reminder") return { packed: false, bagIndex: -1, zoneId: "" };
        this.selectedId = id;
        return { packed: it.bagIndex >= 0, bagIndex: it.bagIndex, zoneId: it.zoneId };
    }
    clearSelection(): void {
        this.selectedId = "";
    }
    recordInZone(bagIndex: number, zoneId: string): { ok: boolean; message: string; itemId: string; moved: boolean } {
        const it = this.selectedId ? this.find(this.selectedId) : null;
        if (!it) return { ok: false, message: "Pick an item on the list first", itemId: "", moved: false };
        if (bagIndex < 0 || bagIndex >= this.bagCount || ZONE_IDS.indexOf(zoneId) < 0) {
            return { ok: false, message: "That bag is not added yet", itemId: it.id, moved: false };
        }
        const moved = it.bagIndex >= 0;
        it.bagIndex = bagIndex;
        it.zoneId = zoneId;
        this.selectedId = "";
        const zn = this.zoneText(bagIndex, zoneId);
        const lower = zn.length > 0 ? zn.charAt(0).toLowerCase() + zn.slice(1) : zn;
        const spoken = bagIndex > 0 ? bagLabelPrefix(bagIndex).replace(/^Bag/, "bag") + ZONE_NAMES[zoneId].toLowerCase() : lower;
        return { ok: true, message: it.name + ": " + spoken, itemId: it.id, moved };
    }
    setDeferred(id: string, deferred: boolean): void {
        const it = this.find(id);
        if (!it || !it.canDefer) return;
        it.deferred = deferred;
    }

    // ---- bags ----
    addBag(): boolean {
        if (this.bagCount >= MAX_BAGS) return false;
        this.bagCount++;
        return true;
    }
    removeBag(): boolean {
        if (this.bagCount <= 1) return false;
        const removed = this.bagCount - 1;
        for (let i = 0; i < this.items.length; i++) {
            if (this.items[i].bagIndex === removed) {
                this.items[i].bagIndex = -1;
                this.items[i].zoneId = "";
            }
        }
        this.bagCount--;
        return true;
    }
    getBagCount(): number {
        return this.bagCount;
    }
    getZoneItems(bagIndex: number, zoneId: string): Item[] {
        return this.items.filter((i) => i.bagIndex === bagIndex && i.zoneId === zoneId).map((i) => ({ ...i }));
    }
    getFullness(bagIndex: number, zoneId: string): number {
        const n = this.getZoneItems(bagIndex, zoneId).length;
        return Math.max(0, Math.min(1, n / this.zoneCapacity));
    }
    getZoneName(zoneId: string): string {
        return ZONE_NAMES[zoneId] || zoneId;
    }

    // ---- progress ----
    getPackedCount(): number {
        return this.items.filter((i) => i.kind === "pack" && i.bagIndex >= 0).length;
    }
    getTotalCount(): number {
        return this.items.filter((i) => i.kind === "pack").length;
    }

    // ---- door check ----
    runDoorCheck(): DoorCheckResult {
        const lines: string[] = [];
        const reminders: string[] = [];
        const highlights: DoorHighlight[] = [];
        let passportStatus = "notNeeded";
        const passport = this.find("passport");
        if (passport) {
            if (passport.bagIndex >= 0) {
                passportStatus = "packed";
                lines.push("Passport is in: " + this.zoneText(passport.bagIndex, passport.zoneId));
                highlights.push({ itemId: passport.id, bagIndex: passport.bagIndex, zoneId: passport.zoneId });
            } else {
                passportStatus = "notPacked";
                lines.push("Passport not packed yet");
            }
        }
        let ready = true;
        for (let i = 0; i < this.items.length; i++) {
            const it = this.items[i];
            if (it.kind === "reminder") {
                reminders.push(it.name);
                continue;
            }
            if (it.bagIndex >= 0) continue;
            if (it.deferred) {
                reminders.push(it.name);
            } else {
                ready = false;
                if (it.id !== "passport") lines.push(it.name + " not packed yet");
            }
        }
        if (!this.built) ready = false;
        if (ready) lines.push("You're ready to go");
        const res: DoorCheckResult = { ready, lines, reminders, passportStatus, highlights };
        this.lastCheck = res;
        return res;
    }
    getLastCheck(): DoorCheckResult | null {
        return this.lastCheck;
    }

    snapshot(): any {
        return {
            trip: this.getTrip(),
            built: this.built,
            items: this.items.map((i) => ({
                id: i.id,
                name: i.name,
                kind: i.kind,
                bagIndex: i.bagIndex,
                zoneId: i.zoneId,
                packed: i.bagIndex >= 0,
                deferred: i.deferred,
            })),
            bagCount: this.bagCount,
            packed: this.getPackedCount(),
            total: this.getTotalCount(),
            selected: this.selectedId,
            lastCheck: this.lastCheck,
        };
    }
}
