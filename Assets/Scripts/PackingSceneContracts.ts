// PackingSceneContracts.ts
// Owns: stable SceneObject names, zone ids / display names, sizes and sfx paths shared by scripts and LEAF.
// Expects: no @inputs. Must not: touch the Lens API or hold state.

export type ZoneId = "leftFront" | "rightFront" | "main" | "topLid";

export const ZONE_IDS: string[] = ["leftFront", "rightFront", "main", "topLid"];

export const ZONE_NAMES: { [zoneId: string]: string } = {
    leftFront: "Left front pocket",
    rightFront: "Right front pocket",
    main: "Main compartment",
    topLid: "Top lid",
};

export const MAX_BAGS = 2;

/** Defaults taken from plan.spatial_layout (cm). */
export const DEFAULT_FLOOR_Y = -95;
export const DEFAULT_BAG_DISTANCE = 90;
export const DEFAULT_ZONE_CAPACITY = 4;

/** Zone overlay footprint (cm). Collider thickness is 3 cm so pinches land easily. */
export const ZONE_SIZE_CM = { x: 33, y: 3, z: 21 };

/** bagIndex is 0-based; names in the scene are 1-based (Zone_B1_..., Zone_B2_...). */
export function zoneObjectName(bagIndex: number, zoneId: string): string {
    return "Zone_B" + (bagIndex + 1) + "_" + zoneId;
}
export function zoneLabelName(bagIndex: number, zoneId: string): string {
    return "ZoneLabel_B" + (bagIndex + 1) + "_" + zoneId;
}

export const SCENE_NAMES = {
    main: "PackingMain",
    bagView: "PackingBagView",
    gaze: "PackingGazeController",
    audio: "PackingAudioController",
    bag1Root: "Bag1Root",
    bag2Root: "Bag2Root",
    door: "Door",
    questionnaireAddBag: "btnAddBag",
    removeBag: "btnRemoveBag",
    leavingButton: "btnLeaving",
    passportButton: "btnPassport",
};

/** Documentation only: requireAsset needs string literals at the call site. */
export const SFX_FILES = {
    record: "Assets/GeneratedSFX/RecordChime.wav",
    click: "Assets/GeneratedSFX/ButtonClick.wav",
    doorFail: "Assets/GeneratedSFX/DoorFailChime.wav",
    ready: "Assets/GeneratedSFX/ReadyChime.wav",
};

export function bagLabelPrefix(bagIndex: number): string {
    return bagIndex > 0 ? "Bag " + (bagIndex + 1) + ", " : "";
}
