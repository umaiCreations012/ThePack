import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {RoundedRectangle} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {ButtonFx, Theme, ZONE_COLORS, ZONE_PLATES, mix, styleContent, styleText, withAlpha} from "./PackingTheme"
import {setTextRect} from "SpectaclesUIKit.lspkg/Scripts/Utility/UIKitUtilities"

const ZONE_IDS = ["leftFront", "rightFront", "main", "topLid"]
const ZONE_NAMES: {[k: string]: string} = {
  leftFront: "Left front pocket",
  rightFront: "Right front pocket",
  main: "Main compartment",
  topLid: "Top lid"
}
// [x, y, z] of each zone label. The labels hang high ABOVE and BEHIND the bags (z behind the suitcase's back edge), so
// from the viewer the whole suitcase top, the packed props and their flight arcs stay clear below them, and no prop can
// pass through a plate. Back-zone labels are the upper row, front-zone labels the lower row (like the zones on screen).
const LABEL_Z = -125
const ROW_Y = [-30.9, -44.7] // bag 1: upper (back zones), lower (front zones)
const COLUMN_Y = [0.3, -14.7, -29.7, -44.7] // bag 2 column, a little more spacing (it is seen off-centre)
const LABEL_POS: {[k: string]: [number, number, number]}[] = [
  {
    main: [-31.3, ROW_Y[0], LABEL_Z],
    topLid: [31.3, ROW_Y[0], LABEL_Z],
    leftFront: [-31.3, ROW_Y[1], LABEL_Z],
    rightFront: [31.3, ROW_Y[1], LABEL_Z]
  },
  // bag 2: one column, starting just outside the default window (never half cut by the frame); in view when turned to bag 2
  {
    main: [121.6, COLUMN_Y[0], LABEL_Z],
    topLid: [121.6, COLUMN_Y[1], LABEL_Z],
    leftFront: [121.6, COLUMN_Y[2], LABEL_Z],
    rightFront: [121.6, COLUMN_Y[3], LABEL_Z]
  }
]
// label roots are uniformly scaled so their text keeps the same apparent size at this distance
const LABEL_SCALE = 2.32
const LABEL_W = 26
const LABEL_H = 5.6
const NAME_Y = 0.8
const BAR_W = 23
const BAR_H = 0.8
const BAR_Y = -1.75
const MAX_ROWS = 6
// zone contents popup: title + Close on one row, items in two columns (local cm, root scaled by POPUP_SCALE).
// Kept short so it sits between the toast and the zone labels, well above the suitcase.
const POPUP_SCALE = 1.82
const POPUP_W = 52
const POPUP_H = 15.6
const POPUP_HEAD_Y = 5.5
const POPUP_HEAD_H = 4
const POPUP_CLOSE_W = 14
const POPUP_ROW_Y = [1.65, -1.95, -5.55]
const POPUP_ROW_H = 3.5
const POPUP_Y = -4.8
const TOAST_Y = 16
const TOAST_SCALE = 2

const PLATE = Theme.bag.plate
const TRACK = Theme.track
const TEXT_COL = new vec4(1, 1, 1, 1)
const ACCENT = Theme.selected

interface LabelState {
  name: string
  fullness: number
  count: number
}

interface LabelView {
  root: SceneObject
  nameText: Text
  fill: RoundedRectangle
  fillObj: SceneObject
}

@component
export class PackingBagUI extends BaseScriptComponent {
  private closeEvent = new Event<void>()
  public readonly onCloseZoneContents: PublicApi<void> = this.closeEvent.publicApi()

  private built = false
  private bagVisible: boolean[] = [true, false]
  private labelsVisible = true
  private labelState: {[key: string]: LabelState} = {}
  private labels: {[key: string]: LabelView} = {}

  private contentsRoot: SceneObject | null = null
  private contentsWanted: {zone: string; title: string; names: string[]; ids: string[]; hi: string} | null = null
  private titleText: Text | null = null
  private contentsPlate: RoundedRectangle | null = null
  private closeFx: ButtonFx | null = null
  private titleBar: RoundedRectangle | null = null
  private rowTexts: Text[] = []
  private rowPlates: RoundedRectangle[] = []
  private contentsVisible = false

  private toastRoot: SceneObject | null = null
  private toastText: Text | null = null
  private toastMsg: string | null = null
  private toastTimeLeft = 0

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => this.build())
    this.createEvent("UpdateEvent").bind(() => this.tick())
  }

  // ---------------- public API ----------------

  public setBagVisible(bagIndex: number, visible: boolean): void {
    if (bagIndex < 0 || bagIndex > 1) return
    this.bagVisible[bagIndex] = visible
    this.applyLabelVisibility()
  }

  public setZoneLabel(bagIndex: number, zoneId: string, name: string, fullness: number, count: number): void {
    this.labelState[this.key(bagIndex, zoneId)] = {name: name, fullness: fullness, count: count}
    this.applyLabel(bagIndex, zoneId)
  }

  public setLabelsVisible(visible: boolean): void {
    this.labelsVisible = visible
    this.applyLabelVisibility()
  }

  public showZoneContents(
    bagIndex: number,
    zoneId: string,
    zoneName: string,
    itemNames: string[],
    itemIds: string[],
    highlightItemId: string
  ): void {
    this.contentsWanted = {zone: zoneId, title: zoneName, names: itemNames || [], ids: itemIds || [], hi: highlightItemId || ""}
    this.contentsVisible = true
    this.applyContents()
  }

  public hideZoneContents(): void {
    this.contentsVisible = false
    if (this.contentsRoot) this.contentsRoot.enabled = false
  }

  public showToast(message: string, seconds: number): void {
    this.toastMsg = message
    this.toastTimeLeft = seconds > 0 ? seconds : 2
    this.applyToast()
  }

  // ---------------- build ----------------

  private key(bag: number, zone: string): string {
    return bag + "_" + zone
  }

  private child(parent: SceneObject, name: string, x: number, y: number, z: number): SceneObject {
    const o = global.scene.createSceneObject(name)
    o.setParent(parent)
    o.layer = parent.layer
    o.getTransform().setLocalPosition(new vec3(x, y, z))
    return o
  }

  private plate(
    parent: SceneObject,
    name: string,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    color: vec4,
    radius: number
  ): {obj: SceneObject; rr: RoundedRectangle} {
    const o = this.child(parent, name, x, y, z)
    const rr = o.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    rr.size = new vec2(w, h)
    rr.cornerRadius = radius
    rr.backgroundColor = color
    rr.initialize()
    return {obj: o, rr: rr}
  }

  private text(
    parent: SceneObject,
    name: string,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    size: number,
    align: HorizontalAlignment,
    wrap: boolean = false
  ): Text {
    const o = this.child(parent, name, x, y, z)
    const t = o.createComponent("Component.Text") as Text
    t.size = size
    t.horizontalAlignment = align
    t.verticalAlignment = VerticalAlignment.Center
    t.horizontalOverflow = wrap ? HorizontalOverflow.Wrap : HorizontalOverflow.Truncate
    t.verticalOverflow = VerticalOverflow.Truncate
    t.textFill.color = TEXT_COL
    t.depthTest = true
    styleText(t)
    setTextRect(t, o, w, h)
    return t
  }

  private build(): void {
    if (this.built) return
    this.built = true
    const host = this.getSceneObject()

    for (let b = 0; b < 2; b++) {
      for (const zid of ZONE_IDS) {
        const p = LABEL_POS[b][zid]
        const root = this.child(host, "ZoneLabel_B" + (b + 1) + "_" + zid, p[0], p[1], p[2])
        root.getTransform().setLocalScale(new vec3(LABEL_SCALE, LABEL_SCALE, 1))
        this.plate(root, "Plate", LABEL_W, LABEL_H, 0, 0, 0, ZONE_PLATES[zid], 0.8)
        // one line: zone name and item count; the slim bar under it shows fullness
        const nameText = this.text(root, "Name", LABEL_W - 0.6, 3.4, 0, NAME_Y, 0.9, 100, HorizontalAlignment.Center)
        this.plate(root, "BarTrack", BAR_W, BAR_H, 0, BAR_Y, 0.4, TRACK, 0.35)
        const fill = this.plate(root, "BarFill", 0.2, BAR_H, -BAR_W / 2 + 0.1, BAR_Y, 0.7, ZONE_COLORS[zid], 0.35)
        this.labels[this.key(b, zid)] = {
          root: root,
          nameText: nameText,
          fill: fill.rr,
          fillObj: fill.obj
        }
        this.applyLabel(b, zid)
      }
    }
    this.applyLabelVisibility()

    this.buildContents(host)
    this.buildToast(host)
  }

  private buildContents(host: SceneObject): void {
    const root = this.child(host, "ZoneContentsPanel", 0, POPUP_Y, -64)
    root.getTransform().setLocalScale(new vec3(POPUP_SCALE, POPUP_SCALE, 1))
    this.contentsRoot = root
    this.contentsPlate = this.plate(root, "Plate", POPUP_W, POPUP_H, 0, 0, 0, PLATE, 1.5).rr
    const layoutObj = this.child(root, "ContentsLayout", 0, 0, 0.4)
    const titleW = POPUP_W - 2.3 - POPUP_CLOSE_W
    const titleObj = this.child(layoutObj, "TitleRow", -POPUP_W / 2 + 0.75 + titleW / 2, POPUP_HEAD_Y, 0)
    this.titleBar = this.plate(titleObj, "TitleBar", titleW, POPUP_HEAD_H, 0, 0, 0, ZONE_PLATES.leftFront, 1.0).rr
    this.titleText = this.text(titleObj, "Title", titleW - 0.5, POPUP_HEAD_H, 0, 0, 0.5, 100, HorizontalAlignment.Center)
    const colW = (POPUP_W - 2) / 2
    for (let i = 0; i < MAX_ROWS; i++) {
      // reading order: left to right, top to bottom
      const x = (i % 2 === 0 ? -1 : 1) * (colW / 2 + 0.15)
      const rowObj = this.child(layoutObj, "RowItem" + i, x, POPUP_ROW_Y[Math.floor(i / 2)], 0)
      const rp = this.plate(rowObj, "RowPlate" + i, colW - 0.3, POPUP_ROW_H, 0, 0, 0, ACCENT, 0.6)
      this.rowPlates.push(rp.rr)
      this.rowTexts.push(this.text(rowObj, "Row" + i, colW - 1.2, POPUP_ROW_H, 0, 0, 0.5, 90, HorizontalAlignment.Center))
    }
    const btnObj = this.child(layoutObj, "btnCloseZone", POPUP_W / 2 - 0.75 - POPUP_CLOSE_W / 2, POPUP_HEAD_Y, 0)
    const btn = btnObj.createComponent(Button.getTypeName()) as Button
    btn.setVariant({theme: "SnapOS3", shape: "Rectangle", style: "Primary"})
    btn.size = new vec3(POPUP_CLOSE_W, POPUP_HEAD_H, 1)
    btn.initialize()
    const closeContent = addContentToElement(btnObj, {text: "Close", textSize: 94})
    closeContent.useTextColorOverride = true
    closeContent.textColorOverride = TEXT_COL
    styleContent(this, closeContent)
    btn.onTriggerUp.add(() => this.closeEvent.invoke())
    this.closeFx = new ButtonFx(this, btn, {rest: ZONE_PLATES.main})

    this.applyContents()
    root.enabled = this.contentsVisible
  }

  private buildToast(host: SceneObject): void {
    const root = this.child(host, "StatusToast", 0, TOAST_Y, -62)
    root.getTransform().setLocalScale(new vec3(TOAST_SCALE, TOAST_SCALE, 1))
    this.toastRoot = root
    this.plate(root, "Plate", 54, 6.2, 0, 0, 0, Theme.toast.plate, 1.4)
    this.toastText = this.text(root, "Message", 52.5, 5.9, 0, 0, 0.6, 86, HorizontalAlignment.Center, true)
    this.applyToast()
    root.enabled = this.toastMsg !== null && this.toastTimeLeft > 0
  }

  // ---------------- apply ----------------

  private applyLabel(bag: number, zone: string): void {
    const v = this.labels[this.key(bag, zone)]
    if (!v) return
    const s = this.labelState[this.key(bag, zone)]
    const base = ZONE_NAMES[zone] || zone
    const name = s ? s.name : bag === 1 ? "Bag 2 " + base : base
    const f = s ? Math.max(0, Math.min(1, s.fullness)) : 0
    const count = s ? s.count : 0
    v.nameText.text = name + " \u00B7 " + count
    const w = Math.max(0.2, BAR_W * f)
    v.fill.size = new vec2(w, BAR_H)
    v.fillObj.getTransform().setLocalPosition(new vec3(-BAR_W / 2 + w / 2, BAR_Y, 0.7))
  }

  private applyLabelVisibility(): void {
    if (!this.built) return
    for (let b = 0; b < 2; b++) {
      for (const zid of ZONE_IDS) {
        const v = this.labels[this.key(b, zid)]
        if (v) v.root.enabled = this.labelsVisible && this.bagVisible[b]
      }
    }
  }

  private applyContents(): void {
    if (!this.contentsRoot || !this.contentsWanted) return
    const w = this.contentsWanted
    if (this.titleText) this.titleText.text = w.title
    const zc = ZONE_PLATES[w.zone] || ZONE_PLATES.leftFront
    // plate a shade deeper than the zone plate; title bar and Close a shade lighter (white text stays >= 4.5:1)
    if (this.contentsPlate) this.contentsPlate.backgroundColor = withAlpha(mix(zc, new vec4(0.05, 0.05, 0.2, 1), 0.35), 1)
    const lighter = mix(zc, ZONE_COLORS[w.zone] || ZONE_COLORS.leftFront, 0.18)
    if (this.titleBar) this.titleBar.backgroundColor = lighter
    if (this.closeFx) this.closeFx.setRest(lighter)
    for (let i = 0; i < MAX_ROWS; i++) {
      const has = i < w.names.length
      let label = has ? w.names[i] : ""
      if (w.names.length === 0 && i === 0) label = "Empty"
      this.rowTexts[i].text = label
      const hl = has && w.ids[i] !== undefined && w.ids[i] === w.hi && w.hi !== ""
      // only the highlighted row has a plate (a transparent colour would still show on the additive display)
      this.rowPlates[i].backgroundColor = ACCENT
      this.rowPlates[i].getSceneObject().enabled = hl
    }
    this.contentsRoot.enabled = this.contentsVisible
  }

  private applyToast(): void {
    if (!this.toastRoot || !this.toastText) return
    this.toastText.text = this.toastMsg || ""
    this.toastRoot.enabled = this.toastMsg !== null && this.toastTimeLeft > 0
  }

  private tick(): void {
    if (this.toastTimeLeft > 0 && this.toastRoot) {
      this.toastTimeLeft -= getDeltaTime()
      if (this.toastTimeLeft <= 0) {
        this.toastTimeLeft = 0
        this.toastRoot.enabled = false
      }
    }
  }
}
