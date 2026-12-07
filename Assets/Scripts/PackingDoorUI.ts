import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexAlign, FlexDirection, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {RoundedRectangle} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {BtnTone, ButtonFx, Theme, Tones, styleContent, styleText} from "./PackingTheme"

export interface DoorCheckResult {
  ready: boolean
  lines: string[]
  reminders: string[]
  passportStatus: string
  highlights: {itemId: string; bagIndex: number; zoneId: string}[]
}

const WHITE = new vec4(1, 1, 1, 1)
const LIME = Theme.ok
const AMBER = Theme.door.highlightText
const PANEL_W = 50
const PANEL_H = 58
const PANEL_BOTTOM = 0.5 // local y of the plate bottom edge; the plate grows upward so the buttons below never overlap
const MAX_MISSING_LINES = 4 // the rest is summed up in "+N more not packed"
const ROW_H = 2.5 // estimated height of a text row at size 84 (measured pitch ~3.2 incl. gap)
const ROW_GAP = 0.5
const ROW_TEXT = 100
const REMINDER_TEXT = 96
const PAD_V = 1.5
const CLOSE_GAP = 1.9
const MIN_H = 30
const CLOSE_H = 6.5
const READY_LINE = "You're ready to go"
const NOT_PACKED_SUFFIX = " not packed yet"

@component
export class PackingDoorUI extends BaseScriptComponent {
  @input
  @hint("Label of the leaving button")
  leavingLabel: string = "I'm leaving"

  @input
  @hint("Label of the passport button")
  passportLabel: string = "I've got my passport"

  private leavingEvent = new Event<void>()
  public readonly onLeavingPinched: PublicApi<void> = this.leavingEvent.publicApi()
  private passportEvent = new Event<void>()
  public readonly onPassportPinched: PublicApi<void> = this.passportEvent.publicApi()
  private closeEvent = new Event<void>()
  public readonly onCloseDoorCheck: PublicApi<void> = this.closeEvent.publicApi()

  private built = false
  private panelObj: SceneObject | null = null
  private content: SceneObject | null = null
  private flex: FlexLayout | null = null
  private outlineRc: RoundedRectangle | null = null
  private plateRc: RoundedRectangle | null = null
  private headRc: RoundedRectangle | null = null
  private headObj: SceneObject | null = null
  private outlineObj: SceneObject | null = null
  private plateObj: SceneObject | null = null
  private pending: DoorCheckResult | null = null
  private panelWanted = false
  private texDoor: Texture | null = null
  private texBadge: Texture | null = null

  onAwake() {
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  public showDoorCheck(result: DoorCheckResult): void {
    this.pending = result
    this.panelWanted = true
    if (!this.built || !this.panelObj) return
    this.panelObj.enabled = true
    this.rebuildRows(result)
  }

  public hideDoorCheck(): void {
    this.panelWanted = false
    if (this.panelObj) this.panelObj.enabled = false
  }

  private loadIcons() {
    try {
      this.texDoor = requireAsset("../Icons/door_front.png") as Texture
      this.texBadge = requireAsset("../Icons/badge.png") as Texture
    } catch (e) {
      print("PackingDoorUI: icons missing, using text-only buttons")
    }
  }

  private mk(name: string, parent: SceneObject, z: number): SceneObject {
    const o = global.scene.createSceneObject(name)
    o.setParent(parent)
    o.layer = parent.layer
    o.getTransform().setLocalPosition(new vec3(0, 0, z))
    return o
  }

  private mkButton(name: string, parent: SceneObject, w: number, h: number, style: "Primary" | "Secondary",
    text: string, icon: Texture | null, z: number, tone: BtnTone, cb: () => void): SceneObject {
    const o = this.mk(name, parent, z)
    const b = o.createComponent(Button.getTypeName()) as Button
    b.setVariant({theme: "SnapOS3", shape: "Capsule", style: style} as any)
    b.size = new vec3(w, h, 1)
    b.initialize()
    const cfg: any = {text: text, textSize: 104, sizeOverride: new vec2(w, h)}
    if (icon) cfg.leadingIcon = icon
    const content = addContentToElement(o, cfg)
    content.useTextColorOverride = true
    content.textColorOverride = WHITE
    styleContent(this, content)
    b.onTriggerUp.add(cb)
    new ButtonFx(this, b, tone)
    return o
  }

  private build() {
    if (this.built) return
    this.loadIcons()
    const host = this.getSceneObject()
    this.mkButton("btnLeaving", host, 46, 9, "Primary", this.leavingLabel, this.texDoor, 0.6, Tones.door,
      () => this.leavingEvent.invoke())
    this.mkButton("btnPassport", host, 46, 9, "Secondary", this.passportLabel, this.texBadge, 0.6, Tones.doorPassport,
      () => this.passportEvent.invoke())
    host.getChild(0).getTransform().setLocalPosition(new vec3(0, -5.2, 0.6))
    host.getChild(1).getTransform().setLocalPosition(new vec3(0, -15.2, 0.6))

    const panel = this.mk("DoorCheckPanel", host, 0)
    panel.getTransform().setLocalPosition(new vec3(0, 31, 0))
    this.panelObj = panel

    // light outline plate behind the main plate so the panel separates from the door slab
    const outlineObj = this.mk("PlateOutline", panel, -0.2)
    const outline = outlineObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    outline.size = new vec2(PANEL_W + 2.4, PANEL_H + 2.4)
    outline.cornerRadius = 2.8
    outline.backgroundColor = Theme.door.outline
    this.outlineRc = outline
    this.outlineObj = outlineObj

    const plateObj = this.mk("Plate", panel, 0)
    const plate = plateObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    plate.size = new vec2(PANEL_W, PANEL_H)
    plate.cornerRadius = 2
    plate.backgroundColor = Theme.door.plate
    this.plateRc = plate
    this.plateObj = plateObj

    // bright saturated header bar behind the title
    const headObj = this.mk("TitleBar", panel, 0.15)
    headObj.getTransform().setLocalPosition(new vec3(0, PANEL_H / 2 - 3.6, 0.15))
    const head = headObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    head.size = new vec2(PANEL_W - 2, 6.2)
    head.cornerRadius = 1.8
    head.backgroundColor = Theme.door.head
    this.headRc = head
    this.headObj = headObj

    const content = this.mk("Content", panel, 0.3)
    this.content = content
    const flex = content.createComponent(FlexLayout.getTypeName()) as FlexLayout
    flex.width = PANEL_W
    flex.height = PANEL_H
    flex.direction = FlexDirection.Column
    flex.justifyContent = FlexJustify.Start
    flex.alignItems = FlexAlign.Stretch
    flex.rowGap = 0.8
    flex.paddingTop = 1.5
    flex.paddingBottom = 1.5
    flex.paddingLeft = 2
    flex.paddingRight = 2
    this.flex = flex

    this.built = true
    this.rebuildRows(this.pending ?? {ready: false, lines: [], reminders: [], passportStatus: "", highlights: []})
    panel.enabled = this.panelWanted
  }

  private addText(text: string, size: number, color: vec4): number {
    const o = this.mk("row", this.content!, 0)
    const t = o.createComponent("Component.Text") as Text
    t.text = text
    t.size = size
    t.textFill.color = color
    styleText(t)
    t.horizontalAlignment = HorizontalAlignment.Left
    t.horizontalOverflow = HorizontalOverflow.Wrap
    const fi = o.createComponent(FlexItem.getTypeName()) as FlexItem
    fi.flexShrink = 0
    return ROW_H * (size / 84)
  }

  private rebuildRows(r: DoorCheckResult) {
    const content = this.content!
    for (let i = content.getChildrenCount() - 1; i >= 0; i--) content.getChild(i).destroy()

    let total = PAD_V * 2
    let rows = 0
    const add = (h: number) => {
      total += h
      rows++
    }
    add(this.addText("Door check", 124, WHITE))

    // Only the item lines come from the model; the passport status token is never rendered raw.
    const missing = r.lines.filter((l) => l.endsWith(NOT_PACKED_SUFFIX))
    const other = r.lines.filter((l) => !l.endsWith(NOT_PACKED_SUFFIX) && l !== READY_LINE)
    for (const l of other) add(this.addText(l, ROW_TEXT, WHITE))
    for (const l of missing.slice(0, MAX_MISSING_LINES)) add(this.addText(l, ROW_TEXT, WHITE))
    if (missing.length > MAX_MISSING_LINES) {
      add(this.addText("+" + (missing.length - MAX_MISSING_LINES) + " more not packed", ROW_TEXT, AMBER))
    }
    if (r.reminders.length > 0) {
      add(this.addText("Before leaving", ROW_TEXT, AMBER))
      for (const m of r.reminders.slice(0, 4)) add(this.addText("- " + m, REMINDER_TEXT, WHITE))
    }
    if (r.ready) add(this.addText(READY_LINE, 112, LIME))

    const closeObj = this.mkButton("btnCloseDoorCheck", content, 22, CLOSE_H, "Secondary", "Close", null, 0.3,
      Tones.doorClose, () => this.closeEvent.invoke())

    // Close sits below the last text row (outside the flex column, positioned from the estimated content height).
    const textH = total - PAD_V + ROW_GAP * (rows - 1)
    const h = Math.max(MIN_H, textH + CLOSE_GAP + CLOSE_H + PAD_V)
    closeObj.getTransform().setLocalPosition(new vec3(0, h / 2 - textH - CLOSE_GAP - CLOSE_H / 2, 0.3))
    this.applyPanelHeight(h)
    this.flex!.refreshChildren()
  }

  private applyPanelHeight(h: number) {
    this.plateRc!.size = new vec2(PANEL_W, h)
    this.outlineRc!.size = new vec2(PANEL_W + 2.4, h + 2.4)
    this.flex!.height = h
    this.panelObj!.getTransform().setLocalPosition(new vec3(0, PANEL_BOTTOM + h / 2, 0))
    this.headObj!.getTransform().setLocalPosition(new vec3(0, h / 2 - 3.5, 0.15))
  }
}
