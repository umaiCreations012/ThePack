import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {addContentToElement} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexAlign, FlexDirection, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {
  RoundedRectangle,
} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {ButtonFx, Theme, Tones, styleContent, styleText} from "./PackingTheme"

// local cm; the host object is scaled ~1.93x in the scene so the panel and its text read well in a recording
const PANEL_W = 58
const PANEL_H = 30.6
const PAD = 0.7
const INNER_W = PANEL_W - PAD * 2
const TEXT_COLOR = new vec4(1, 1, 1, 1)
const ACCENT_COLOR = new vec4(1, 1, 1, 1) // selected underline bar
const BTN_H = 3.8
const TITLE_H = 4
const BUILD_H = 4.2
const TEXT_SIZE = 94 // measured: size S ~ S/65 cm cap height (before host scale)
const CONTENT_Z = 0.5

type TripType = "beach" | "winter" | "city"

interface RowRec {
  object: SceneObject
  item: FlexItem
  layout: FlexLayout | null
}

interface ChoiceSlot {
  name: string
  label: string
  width: number
  height: number
  icon?: string
  parentRow: RowRec
  button: Button | null
  object: SceneObject | null
  item: FlexItem | null
  onPress: () => void
  mark?: SceneObject
  fx?: ButtonFx
}

@component
export class PackingQuestionnaireUI extends BaseScriptComponent {
  @input
  @hint("Panel title text")
  titleText: string = "Packing list setup"

  private tripTypeEvent = new Event<{tripType: string}>()
  public readonly onTripTypeChanged: PublicApi<{tripType: string}> = this.tripTypeEvent.publicApi()
  private daysEvent = new Event<{delta: number}>()
  public readonly onDaysChanged: PublicApi<{delta: number}> = this.daysEvent.publicApi()
  private flyingEvent = new Event<{flying: boolean}>()
  public readonly onFlyingChanged: PublicApi<{flying: boolean}> = this.flyingEvent.publicApi()
  private destNextEvent = new Event<{}>()
  public readonly onDestinationNext: PublicApi<{}> = this.destNextEvent.publicApi()
  private timeStepEvent = new Event<{deltaMinutes: number}>()
  public readonly onTimeStep: PublicApi<{deltaMinutes: number}> = this.timeStepEvent.publicApi()
  private buildEvent = new Event<{}>()
  public readonly onBuildList: PublicApi<{}> = this.buildEvent.publicApi()
  private openEvent = new Event<{open: boolean}>()
  public readonly onOpenChanged: PublicApi<{open: boolean}> = this.openEvent.publicApi()

  // cached state (setters may run before build)
  private tripType: string = ""
  private days: number = 3
  private flying: boolean = false
  private destCity: string = ""
  private destCode: string = ""
  private hhmm: string = "08:00"
  private contentVisible: boolean = true

  private built: boolean = false
  private contentRoot: SceneObject | null = null
  private rootLayout: FlexLayout | null = null
  private plate: RoundedRectangle | null = null
  private rootRows: RowRec[] = []
  private flyOnlyRows: RowRec[] = []
  private slots: {[name: string]: ChoiceSlot} = {}
  private daysText: Text | null = null
  private destText: Text | null = null
  private timeText: Text | null = null
  private icons: {[name: string]: Texture | null} = {}
  private warnedIcons: boolean = false

  onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  // ---------------- Public API ----------------

  public showQuestionnaire(): void {
    this.contentVisible = true
    if (this.contentRoot) this.contentRoot.enabled = true
    this.openEvent.invoke({open: true})
  }

  public collapseQuestionnaire(): void {
    this.contentVisible = false
    if (this.contentRoot) this.contentRoot.enabled = false
    this.openEvent.invoke({open: false})
  }

  public setTripType(tripType: string): void {
    if (this.tripType === tripType) return
    this.tripType = tripType
    if (!this.built) return
    this.restyle("btnBeach", tripType === "beach")
    this.restyle("btnWinter", tripType === "winter")
    this.restyle("btnCity", tripType === "city")
  }

  public setDays(days: number): void {
    this.days = days
    if (this.daysText) this.daysText.text = "Days: " + days
  }

  public setFlying(flying: boolean): void {
    const changed = this.flying !== flying
    this.flying = flying
    if (!this.built) return
    if (changed) {
      this.restyle("btnFlyYes", flying)
      this.restyle("btnFlyNo", !flying)
    }
    this.refreshRows()
  }

  public setDestinationOption(city: string, airportCode: string): void {
    this.destCity = city
    this.destCode = airportCode
    if (this.destText) this.destText.text = this.destinationText()
  }

  public setDepartureTime(hhmm: string): void {
    this.hhmm = hhmm
    if (this.timeText) this.timeText.text = "Leaves " + hhmm
  }

  private destinationText(): string {
    return "To " + this.destCity + " (" + this.destCode + ")"
  }

  // ---------------- Build ----------------

  private loadIcon(name: string): Texture | null {
    if (name in this.icons) return this.icons[name]
    let tex: Texture | null = null
    try {
      switch (name) {
        case "flight": tex = requireAsset("../Icons/flight.png") as Texture; break
        case "add": tex = requireAsset("../Icons/add.png") as Texture; break
        case "remove": tex = requireAsset("../Icons/remove.png") as Texture; break
        case "check_circle": tex = requireAsset("../Icons/check_circle.png") as Texture; break
        case "schedule": tex = requireAsset("../Icons/schedule.png") as Texture; break
        case "luggage": tex = requireAsset("../Icons/luggage.png") as Texture; break
        case "badge": tex = requireAsset("../Icons/badge.png") as Texture; break
        case "door_front": tex = requireAsset("../Icons/door_front.png") as Texture; break
        default: tex = null
      }
    } catch (e) {
      tex = null
      if (!this.warnedIcons) {
        this.warnedIcons = true
        print("PackingQuestionnaireUI: icon '" + name + "' not found, using text-only buttons")
      }
    }
    this.icons[name] = tex
    return tex
  }

  private makeObject(name: string, parent: SceneObject): SceneObject {
    const o = global.scene.createSceneObject(name)
    o.setParent(parent)
    o.layer = parent.layer
    return o
  }

  private makeFlex(
    obj: SceneObject,
    direction: FlexDirection,
    w: number,
    h: number,
    gap: number,
    align: FlexAlign,
    justify: FlexJustify
  ): FlexLayout {
    const fl = obj.createComponent(FlexLayout.getTypeName()) as FlexLayout
    fl.autoDiscoverItemsOnStart = false
    fl.direction = direction
    fl.width = w
    fl.height = h
    fl.alignItems = align
    fl.justifyContent = justify
    if (direction === FlexDirection.Column) fl.rowGap = gap
    else fl.columnGap = gap
    return fl
  }

  private makeItem(obj: SceneObject, w: number, h: number): FlexItem {
    const it = obj.createComponent(FlexItem.getTypeName()) as FlexItem
    it.overrideWidth = w
    it.overrideHeight = h
    return it
  }

  private makeRow(name: string, h: number, flyOnly: boolean): RowRec {
    const o = this.makeObject(name, this.rootLayout!.getSceneObject())
    const layout = this.makeFlex(o, FlexDirection.Row, INNER_W, h, 1, FlexAlign.Center, FlexJustify.Start)
    const item = this.makeItem(o, INNER_W, h)
    const rec: RowRec = {object: o, item, layout}
    this.rootRows.push(rec)
    if (flyOnly) this.flyOnlyRows.push(rec)
    return rec
  }

  private makeLabel(name: string, parent: RowRec, text: string, w: number, h: number, size: number, center: boolean): Text {
    const o = this.makeObject(name, parent.object)
    const t = o.createComponent("Component.Text") as Text
    t.text = text
    t.size = size
    t.textFill.color = TEXT_COLOR
    t.horizontalAlignment = center ? HorizontalAlignment.Center : HorizontalAlignment.Left
    t.verticalAlignment = VerticalAlignment.Center
    styleText(t)
    const it = this.makeItem(o, w, h)
    if (parent.layout) parent.layout.addItems([it])
    return t
  }

  private declareSlot(
    name: string,
    label: string,
    width: number,
    row: RowRec,
    onPress: () => void,
    icon?: string,
    height: number = BTN_H
  ): void {
    const slot: ChoiceSlot = {
      name,
      label,
      width,
      height,
      icon,
      parentRow: row,
      button: null,
      object: null,
      item: null,
      onPress
    }
    this.slots[name] = slot
    this.spawnButton(slot, name === "btnBuild")
    row.layout!.addItems([slot.item!])
  }

  private spawnButton(slot: ChoiceSlot, primary: boolean): void {
    const o = this.makeObject(slot.name, slot.parentRow.object)
    const b = o.createComponent(Button.getTypeName()) as Button
    b.setVariant({theme: "SnapOS3", shape: "Rectangle", style: primary ? "Primary" : "Secondary"})
    b.size = new vec3(slot.width, slot.height, 1)
    const icon = slot.icon ? this.loadIcon(slot.icon) : null
    const content = addContentToElement(o, {
      text: slot.label,
      textSize: TEXT_SIZE,
      leadingIcon: icon ? icon : undefined
    })
    content.useTextColorOverride = true
    content.textColorOverride = TEXT_COLOR
    styleContent(this, content)
    const it = this.makeItem(o, slot.width, slot.height)
    b.initialize()
    b.onTriggerUp.add(() => slot.onPress())
    slot.fx = new ButtonFx(this, b, primary ? Tones.questPrimary : Tones.quest)
    slot.button = b
    slot.object = o
    slot.item = it
  }

  // Selected state = accent bar child toggled on/off; the button itself is never recreated.
  private restyle(name: string, selected: boolean): void {
    const slot = this.slots[name]
    if (!slot || !slot.object) return
    if (!slot.mark) {
      const m = this.makeObject("SelectedMark", slot.object)
      const rr = m.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
      rr.size = new vec2(slot.width * 0.8, 0.4)
      rr.cornerRadius = 0.2
      rr.backgroundColor = ACCENT_COLOR
      m.getTransform().setLocalPosition(new vec3(0, -slot.height / 2 + 0.35, 0.4))
      slot.mark = m
    }
    slot.mark.enabled = selected
    if (slot.fx) slot.fx.setSelected(selected)
  }

  private refreshRows(): void {
    if (!this.rootLayout) return
    const visible: FlexItem[] = []
    for (const r of this.rootRows) {
      const isFly = this.flyOnlyRows.indexOf(r) >= 0
      const show = !isFly || this.flying
      r.object.enabled = show
      if (show) visible.push(r.item)
    }
    this.rootLayout.clearItems()
    this.rootLayout.addItems(visible)
    if (this.plate) {
      // without the two flight rows the backing plate ends under "Build my list" (top edge stays put)
      const h = this.flying ? PANEL_H : PANEL_H - 2 * (BTN_H + 0.3)
      this.plate.size = new vec2(PANEL_W, h)
      this.plate.getSceneObject().getTransform().setLocalPosition(new vec3(0, (PANEL_H - h) / 2, 0))
    }
  }

  private build(): void {
    if (this.built) return
    const host = this.getSceneObject()
    const content = this.makeObject("QuestionnaireContent", host)
    this.contentRoot = content

    // backing plate (z = 0)
    const plateObj = this.makeObject("BackingPlate", content)
    const plate = plateObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    plate.size = new vec2(PANEL_W, PANEL_H)
    plate.cornerRadius = 2
    plate.backgroundColor = Theme.quest.plate
    this.plate = plate

    // flex column (z = content layer)
    const layoutObj = this.makeObject("PanelLayout", content)
    layoutObj.getTransform().setLocalPosition(new vec3(0, 0, CONTENT_Z))
    this.rootLayout = this.makeFlex(
      layoutObj,
      FlexDirection.Column,
      PANEL_W,
      PANEL_H,
      0.3,
      FlexAlign.Stretch,
      FlexJustify.Start
    )
    this.rootLayout.paddingLeft = PAD
    this.rootLayout.paddingRight = PAD
    this.rootLayout.paddingTop = PAD
    this.rootLayout.paddingBottom = PAD

    // title
    const titleRow = this.makeRow("TitleRow", TITLE_H, false)
    const hdrObj = this.makeObject("TitleBar", titleRow.object)
    const hdr = hdrObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    hdr.size = new vec2(INNER_W, TITLE_H)
    hdr.cornerRadius = 1.2
    hdr.backgroundColor = Theme.quest.accent
    const title = this.makeLabel("Title", titleRow, this.titleText, INNER_W, TITLE_H, 104, true)
    title.textFill.color = new vec4(1, 1, 1, 1)

    // trip type (no captions: every row names itself, so the rows can be taller)
    const tripRow = this.makeRow("TripTypeRow", BTN_H, false)
    const tw = (INNER_W - 2) / 3
    this.declareSlot("btnBeach", "Beach holiday", tw, tripRow, () => this.tripTypeEvent.invoke({tripType: "beach"}))
    this.declareSlot("btnWinter", "Winter", tw, tripRow, () => this.tripTypeEvent.invoke({tripType: "winter"}))
    this.declareSlot("btnCity", "City", tw, tripRow, () => this.tripTypeEvent.invoke({tripType: "city"}))

    // days
    const daysRow = this.makeRow("DaysRow", BTN_H, false)
    this.daysText = this.makeLabel("DaysLabel", daysRow, "Days: " + this.days, INNER_W - 24 - 2, BTN_H, TEXT_SIZE, false)
    this.declareSlot("btnDaysMinus", "-", 12, daysRow, () => this.daysEvent.invoke({delta: -1}))
    this.declareSlot("btnDaysPlus", "+", 12, daysRow, () => this.daysEvent.invoke({delta: 1}))

    // flying
    const flyRow = this.makeRow("FlyingRow", BTN_H, false)
    this.makeLabel("FlyingLabel", flyRow, "Flying?", INNER_W - 30 - 2, BTN_H, TEXT_SIZE, false)
    this.declareSlot("btnFlyYes", "Yes", 15, flyRow, () => this.flyingEvent.invoke({flying: true}), "flight")
    this.declareSlot("btnFlyNo", "No", 15, flyRow, () => this.flyingEvent.invoke({flying: false}))

    // flying-only rows
    const destRow = this.makeRow("DestinationRow", BTN_H, true)
    this.destText = this.makeLabel(
      "DestinationLabel",
      destRow,
      this.destCity ? this.destinationText() : "-",
      INNER_W - 16 - 1,
      BTN_H,
      TEXT_SIZE,
      false
    )
    this.declareSlot("btnDestNext", "Next", 16, destRow, () => this.destNextEvent.invoke({}))

    const timeRow = this.makeRow("DepartureRow", BTN_H, true)
    this.timeText = this.makeLabel("DepartureLabel", timeRow, "Leaves " + this.hhmm, INNER_W - 24 - 2, BTN_H, TEXT_SIZE, false)
    this.declareSlot("btnTimeMinus", "-15", 12, timeRow, () => this.timeStepEvent.invoke({deltaMinutes: -15}))
    this.declareSlot("btnTimePlus", "+15", 12, timeRow, () => this.timeStepEvent.invoke({deltaMinutes: 15}))

    // build button
    const buildRow = this.makeRow("BuildRow", BUILD_H, false)
    buildRow.layout!.justifyContent = FlexJustify.Center
    this.declareSlot("btnBuild", "Build my list", 40, buildRow, () => this.buildEvent.invoke({}), "luggage", BUILD_H)

    this.built = true
    this.refreshRows()
    // apply cached selection
    this.restyle("btnFlyNo", !this.flying)
    this.restyle("btnFlyYes", this.flying)
    this.restyle("btnBeach", this.tripType === "beach")
    this.restyle("btnWinter", this.tripType === "winter")
    this.restyle("btnCity", this.tripType === "city")
    content.enabled = this.contentVisible
  }
}
