import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {ElementContent} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContent"
import {addContentToElement} from "SpectaclesUIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {FlexItem} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexLayout} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexAlign, FlexDirection, FlexJustify} from "SpectaclesUIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {ProgressBar} from "SpectaclesUIKit.lspkg/Scripts/Components/ProgressBar/ProgressBar"
import {RoundedRectangle} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {BtnTone, ButtonFx, Theme, Tones, styleContent} from "./PackingTheme"

export interface PackingRowData {
  itemId: string
  name: string
  zoneText: string
  packed: boolean
  canDefer: boolean
  deferred: boolean
  isReminder: boolean
}

export interface TripDetailsData {
  destination: string
  airport: string
  time: string
  flight: string
}

// local cm; the host object is scaled ~1.46x in the scene
const PAGE_SIZE = 9 // 9 tall rows per page (essentials first), so the text is large; a typical list is 2 pages
const LIST_ROW_H = 5
const ROW_W = 56
const ROW_H = 5.6
const MAIN_W = 41
const TOGGLE_W = 13
const TEXT_SIZE = 100 // measured: size S renders ~S/65 cm cap height (before host scale)
const SMALL_TEXT = 96
const LIST_H = 55
const LIST_GAP = 0.35
const TRIP_W = 50
const TRIP_H = 29
const TRIP_ROW_H = 4.8
// rig-local centre of the trip card: off to the right, past the bag 2 label column so it never covers it
const TRIP_POS = new vec3(122.3, -3.4, 19.8)
const TRIP_H_COLLAPSED = 7.6
const WHITE = new vec4(1, 1, 1, 1)

const NONE = Theme.list.plate // "no mark": same as the plate (a transparent colour still shows on the additive display)
// UIKit fades a disabled button's label to 40%; this lifts it back to ~88% so it stays readable
const INACTIVE_LABEL_BOOST = 2.2

interface BtnParts {
  obj: SceneObject
  btn: Button
  content: ElementContent
  fx: ButtonFx
}

interface RowSlot {
  row: PackingRowData | null
  rowObj: SceneObject
  rowItem: FlexItem
  rowFlex: FlexLayout
  strip: RoundedRectangle
  main: ElementContent
  mainFx: ButtonFx
  toggleFx: ButtonFx
  mainObj: SceneObject
  mainIcon: SceneObject | null
  toggle: ElementContent
  toggleObj: SceneObject
  toggleItem: FlexItem
}


@component
export class PackingListUI extends BaseScriptComponent {
  private itemPinchedEvent = new Event<{itemId: string}>()
  public readonly onItemPinched: PublicApi<{itemId: string}> = this.itemPinchedEvent.publicApi()
  private deferToggledEvent = new Event<{itemId: string; deferred: boolean}>()
  public readonly onDeferToggled: PublicApi<{itemId: string; deferred: boolean}> = this.deferToggledEvent.publicApi()
  private addBagEvent = new Event<{}>()
  public readonly onAddBag: PublicApi<{}> = this.addBagEvent.publicApi()
  private removeBagEvent = new Event<{}>()
  public readonly onRemoveBag: PublicApi<{}> = this.removeBagEvent.publicApi()
  private viewPanToggledEvent = new Event<{}>()
  /** Raised when the "View pan" button is pinched. PackingMain flips PackingViewPan and calls setViewPanState. */
  public readonly onViewPanToggled: PublicApi<{}> = this.viewPanToggledEvent.publicApi()

  // cached state (passive view)
  private rows: PackingRowData[] = []
  private rowsKey: string = ""
  private selectedId: string = ""
  private packed: number = 0
  private total: number = 0
  private details: TripDetailsData = {destination: "", airport: "", time: "", flight: ""}
  private bagCount: number = 1
  private canAdd: boolean = true
  private canRemove: boolean = false
  private listVisible: boolean = true
  private page: number = 0
  private detailsExpanded: boolean = true

  // built state
  private built: boolean = false
  private iconCache: {[name: string]: Texture | null} = {}
  private listPlate: SceneObject
  private listContent: SceneObject
  private listFlex: FlexLayout
  private rowObjs: SceneObject[] = []
  private strips: {[id: string]: RoundedRectangle} = {}
  private slotList: RowSlot[] = []
  private pagerObj: SceneObject
  private pagerItem: FlexItem
  private pagerLabel: ElementContent
  private btnPagePrev: Button
  private btnPageNext: Button
  private pagesCount: number = 1
  private progressLabel: ElementContent
  private progressBar: ProgressBar
  private tripPlate: SceneObject
  private tripRowsObj: SceneObject
  private tripContentFlex: FlexLayout
  private tripLabels: ElementContent[] = []
  private bagLabel: ElementContent
  private btnAddBag: Button
  private addContent: ElementContent
  private removeContent: ElementContent
  private prevContent: ElementContent
  private nextContent: ElementContent
  private btnRemoveBag: Button
  private viewPanOn: boolean = true
  private btnViewPan: Button
  private viewPanContent: ElementContent
  private viewPanFx: ButtonFx

  public onAwake(): void {
    this.createEvent("OnStartEvent").bind(() => this.build())
  }

  // ---------------- public API ----------------

  public setRows(rows: PackingRowData[]): void {
    const r = rows || []
    const key = JSON.stringify(r)
    if (key === this.rowsKey) return
    this.rowsKey = key
    this.rows = r.map((x) => ({...x}))
    if (this.built) this.renderRows()
  }

  public setSelectedItem(itemId: string): void {
    if (itemId === this.selectedId) return
    this.selectedId = itemId
    if (!this.built) return
    const idx = this.rows.findIndex((r) => r.itemId === itemId)
    if (idx >= 0 && Math.floor(idx / PAGE_SIZE) !== this.page) {
      this.page = Math.floor(idx / PAGE_SIZE)
      this.renderRows()
    } else {
      this.refreshStrips()
    }
  }

  /** Test hook: id of the row highlighted as "the item I am packing now" ("" when none). */
  public getSelectedItem(): string {
    return this.selectedId
  }

  /** Test hook: true when the row of this item is on the visible page and styled as selected. */
  public isRowHighlighted(itemId: string): boolean {
    if (itemId !== this.selectedId) return false
    return this.slotList.some((s) => s.row && s.rowObj.enabled && s.row.itemId === itemId)
  }

  public setProgress(packed: number, total: number): void {
    this.packed = packed
    this.total = total
    if (this.built) this.applyProgress()
  }

  public setTripDetails(details: TripDetailsData): void {
    this.details = {...details}
    if (this.built) this.applyDetails()
  }

  public setBagControls(bagCount: number, canAdd: boolean, canRemove: boolean): void {
    this.bagCount = bagCount
    this.canAdd = canAdd
    this.canRemove = canRemove
    if (this.built) this.applyBag()
  }

  /** Shows the state of the view-pan feature on the button (in place restyle, nothing is recreated). */
  public setViewPanState(enabled: boolean): void {
    this.viewPanOn = enabled
    if (this.built) this.applyViewPan()
  }

  /** Test hook: current label of the view-pan button, e.g. "View pan: ON". */
  public getViewPanLabel(): string {
    return this.viewPanContent ? this.viewPanContent.text : ""
  }

  public setListVisible(visible: boolean): void {
    this.listVisible = visible
    if (this.built) this.applyListVisible()
  }

  // ---------------- build ----------------

  private loadIcon(name: string): Texture | null {
    if (name in this.iconCache) return this.iconCache[name]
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
      print("PackingListUI: icon '" + name + "' missing, using text only")
    }
    this.iconCache[name] = tex
    return tex
  }

  private mk(name: string, parent: SceneObject, x: number = 0, y: number = 0, z: number = 0): SceneObject {
    const o = global.scene.createSceneObject(name)
    o.setParent(parent)
    o.layer = parent.layer
    o.getTransform().setLocalPosition(new vec3(x, y, z))
    return o
  }

  private plate(parent: SceneObject, name: string, w: number, h: number, color: vec4): SceneObject {
    const o = this.mk(name, parent)
    const rr = o.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    rr.size = new vec2(w, h)
    rr.cornerRadius = 1.2
    rr.backgroundColor = color
    rr.initialize()
    return o
  }

  private flexContainer(
    parent: SceneObject,
    name: string,
    w: number,
    h: number,
    dir: FlexDirection,
    gap: number,
    z: number,
    justify: FlexJustify = FlexJustify.Start,
    align: FlexAlign = FlexAlign.Stretch
  ): {obj: SceneObject; flex: FlexLayout} {
    const o = this.mk(name, parent, 0, 0, z)
    const flex = o.createComponent(FlexLayout.getTypeName()) as FlexLayout
    flex.width = w
    flex.height = h
    flex.direction = dir
    flex.justifyContent = justify
    flex.alignItems = align
    flex.rowGap = gap
    flex.columnGap = gap
    return {obj: o, flex}
  }

  private item(o: SceneObject, w: number, h: number, grow: number = 0): FlexItem {
    const it = o.createComponent(FlexItem.getTypeName()) as FlexItem
    it.overrideWidth = w
    it.overrideHeight = h
    if (grow > 0) it.flexGrow = grow
    return it
  }

  private makeButton(
    parent: SceneObject,
    name: string,
    w: number,
    h: number,
    text: string,
    icon: Texture | null,
    style: string,
    tone: BtnTone,
    align: string = "center"
  ): BtnParts {
    const o = this.mk(name, parent)
    const btn = o.createComponent(Button.getTypeName()) as Button
    btn.setVariant({theme: "SnapOS3", shape: "Rectangle", style: style})
    btn.size = new vec3(w, h, 1)
    const cfg: any = {text: text, textSize: TEXT_SIZE, textAlignment: align as any}
    if (icon) cfg.leadingIcon = icon
    const content = addContentToElement(o, cfg)
    content.useTextColorOverride = true
    content.textColorOverride = WHITE
    styleContent(this, content)
    btn.initialize()
    return {obj: o, btn, content, fx: new ButtonFx(this, btn, tone)}
  }

  private makeLabel(parent: SceneObject, name: string, w: number, h: number, text: string, align: string, size: number): ElementContent {
    const o = this.mk(name, parent)
    this.item(o, w, h)
    const c = addContentToElement(o, {text: text, textSize: size, textAlignment: align as any, sizeOverride: new vec2(w, h)})
    c.useTextColorOverride = true
    c.textColorOverride = WHITE
    styleContent(this, c)
    return c
  }

  private build(): void {
    if (this.built) return
    const host = this.getSceneObject()
    this.buildList(host)
    this.buildHud(host)
    this.buildTrip(host)
    this.buildBag(host)
    this.built = true
    this.applyProgress()
    this.applyDetails()
    this.applyBag()
    this.applyViewPan()
    this.renderRows()
    this.applyListVisible()
  }

  private buildList(host: SceneObject): void {
    this.listPlate = this.plate(host, "ListPlate", ROW_W + 4, LIST_H, Theme.list.plate)
    const c = this.flexContainer(host, "ListContent", ROW_W, LIST_H - 3, FlexDirection.Column, LIST_GAP, 0.6)
    this.listContent = c.obj
    this.listFlex = c.flex
    this.listFlex.autoDiscoverItemsOnStart = false
  }

  private buildHud(host: SceneObject): void {
    const hud = this.mk("ProgressHud", host, 0, LIST_H / 2 + 4.8, 0)
    this.plate(hud, "HudPlate", 44, 8.6, Theme.hud.plate)
    const c = this.flexContainer(hud, "HudContent", 42, 7.8, FlexDirection.Column, 0.6, 0.6, FlexJustify.Center, FlexAlign.Center)
    this.progressLabel = this.makeLabel(c.obj, "ProgressText", 42, 5.2, "0 of 0 packed", "center", TEXT_SIZE)
    const barObj = this.mk("ProgressBar", c.obj)
    this.item(barObj, 38, 1.5)
    this.progressBar = barObj.createComponent(ProgressBar.getTypeName()) as ProgressBar
    this.progressBar.size = new vec3(38, 1.5, 1)
    c.flex.refreshChildren()
  }

  private buildTrip(host: SceneObject): void {
    const trip = this.mk("TripDetails", host, 0, 0, 0)
    // Right of the bag, mirrored yaw so it faces the eye. Placed in rig (list parent) space, so it moves with the rig.
    const rig = host.getParent().getTransform()
    const hy = host.getTransform().getLocalRotation().toEulerAngles().y
    trip.getTransform().setWorldPosition(rig.getWorldTransform().multiplyPoint(TRIP_POS))
    trip.getTransform().setWorldRotation(rig.getWorldRotation().multiply(quat.fromEulerVec(new vec3(0, -hy, 0))))
    this.tripPlate = this.plate(trip, "TripPlate", TRIP_W, TRIP_H, Theme.trip.plate)
    const c = this.flexContainer(trip, "TripContent", TRIP_W - 2, TRIP_H - 2, FlexDirection.Column, 0.8, 0.6)
    this.tripContentFlex = c.flex
    const header = this.makeButton(c.obj, "btnTripToggle", TRIP_W - 2, ROW_H, "Trip details", this.loadIcon("flight"), "Primary", Tones.trip, "left")
    this.item(header.obj, TRIP_W - 2, ROW_H)
    header.btn.onTriggerUp.add(() => {
      this.detailsExpanded = !this.detailsExpanded
      this.applyTripExpanded()
    })
    const rowsC = this.flexContainer(c.obj, "TripRows", TRIP_W - 2, 4 * TRIP_ROW_H + 1.2, FlexDirection.Column, 0.4, 0)
    this.tripRowsObj = rowsC.obj
    this.item(rowsC.obj, TRIP_W - 2, 4 * TRIP_ROW_H + 1.2)
    const names = ["Destination", "Airport", "Time", "Flight"]
    for (const n of names) {
      this.tripLabels.push(this.makeLabel(rowsC.obj, "trip_" + n, TRIP_W - 2, TRIP_ROW_H, n + ": -", "left", TEXT_SIZE))
    }
    rowsC.flex.refreshChildren()
    c.flex.refreshChildren()
  }

  private buildBag(host: SceneObject): void {
    const bag = this.mk("BagControls", host, 0, -(LIST_H / 2 + 4.8), 0)
    this.plate(bag, "BagPlate", ROW_W + 4, 8.6, Theme.bag.plate)
    const c = this.flexContainer(bag, "BagContent", ROW_W + 2, 7.4, FlexDirection.Row, 0.6, 0.6, FlexJustify.SpaceBetween, FlexAlign.Center)
    const add = this.makeButton(c.obj, "btnAddBag", 21, 6.8, "Add bag", this.loadIcon("add"), "Secondary", Tones.list)
    this.item(add.obj, 21, 6.8)
    this.btnAddBag = add.btn
    this.addContent = add.content
    add.btn.onTriggerUp.add(() => {
      if (this.canAdd) this.addBagEvent.invoke({})
    })
    this.bagLabel = this.makeLabel(c.obj, "BagLabel", 11, 6, "Bag 1", "center", SMALL_TEXT)
    const rem = this.makeButton(c.obj, "btnRemoveBag", 24, 6.8, "Remove bag", this.loadIcon("remove"), "Secondary", Tones.list)
    this.item(rem.obj, 24, 6.8)
    this.btnRemoveBag = rem.btn
    this.removeContent = rem.content
    rem.btn.onTriggerUp.add(() => {
      if (this.canRemove) this.removeBagEvent.invoke({})
    })
    c.flex.refreshChildren()

    // View pan toggle: a small separate control right under the bag controls
    const pan = this.mk("ViewPanControl", host, 0, -(LIST_H / 2 + 0.5 + 8.6 + 0.5 + 3.2), 0)
    this.plate(pan, "PanPlate", ROW_W + 4, 6.4, Theme.bag.plate)
    const pb = this.makeButton(pan, "btnViewPan", 36, 5.6, "View pan: ON", null, "Secondary", Tones.panOn)
    pb.obj.getTransform().setLocalPosition(new vec3(0, 0, 0.6))
    this.btnViewPan = pb.btn
    this.viewPanContent = pb.content
    this.viewPanFx = pb.fx
    pb.btn.onTriggerUp.add(() => this.viewPanToggledEvent.invoke({}))
  }

  // ---------------- apply cached state ----------------

  private applyViewPan(): void {
    this.viewPanContent.text = "View pan: " + (this.viewPanOn ? "ON" : "OFF")
    this.viewPanFx.setRest(this.viewPanOn ? Tones.panOn.rest : Tones.panOff.rest)
  }

  private applyProgress(): void {
    this.progressLabel.text = this.packed + " of " + this.total + " packed"
    this.progressBar.updateValue(this.total > 0 ? this.packed / this.total : 0, false)
  }

  private applyDetails(): void {
    const d = this.details
    const vals = [d.destination, d.airport, d.time, d.flight]
    const names = ["Destination", "Airport", "Time", "Flight"]
    for (let i = 0; i < 4; i++) {
      this.tripLabels[i].text = names[i] + ": " + (vals[i] && vals[i].length > 0 ? vals[i] : "-")
    }
  }

  private applyTripExpanded(): void {
    this.tripRowsObj.enabled = this.detailsExpanded
    const h = this.detailsExpanded ? TRIP_H : TRIP_H_COLLAPSED
    const rr = this.tripPlate.getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
    rr.size = new vec2(TRIP_W, h)
    this.tripPlate.getTransform().setLocalPosition(new vec3(0, (TRIP_H - h) / 2, 0))
    this.tripContentFlex.refreshChildren()
  }

  private applyBag(): void {
    this.bagLabel.text = "Bag " + this.bagCount
    this.btnAddBag.inactive = !this.canAdd
    this.btnRemoveBag.inactive = !this.canRemove
    this.addContent.opacity = this.canAdd ? 1 : INACTIVE_LABEL_BOOST
    this.removeContent.opacity = this.canRemove ? 1 : INACTIVE_LABEL_BOOST
  }

  private applyListVisible(): void {
    this.listPlate.enabled = this.listVisible
    this.listContent.enabled = this.listVisible
    if (this.listVisible) this.listFlex.markDirty()
  }

  private stripColor(r: PackingRowData): vec4 {
    if (r.itemId === this.selectedId) return Theme.selected
    if (r.packed) return Theme.packed
    if (r.deferred) return Theme.deferred
    return NONE
  }

  private refreshStrips(): void {
    for (const s of this.slotList) {
      if (s.row && s.rowObj.enabled) this.styleSlot(s, s.row)
    }
  }

  // In-place row styling: strip + main/toggle button fills. Never recreates anything.
  private styleSlot(s: RowSlot, r: PackingRowData): void {
    s.strip.backgroundColor = this.stripColor(r)
    const sel = r.itemId === this.selectedId
    s.mainFx.setRest(r.packed ? Theme.packed : r.deferred ? Theme.deferred : Tones.list.rest)
    s.mainFx.setSelected(sel)
    s.toggleFx.setRest(r.deferred ? Theme.deferred : Tones.list.rest)
  }

  // ---------------- rows ----------------

  // Fixed pool of PAGE_SIZE row slots plus one pager row, built once. Updates mutate the same
  // SceneObjects/Interactables (never destroy/recreate), so a press is never interrupted.
  private renderRows(): void {
    const pages = Math.max(1, Math.ceil(this.rows.length / PAGE_SIZE))
    if (this.page >= pages) this.page = pages - 1
    if (this.page < 0) this.page = 0
    const slice = this.rows.slice(this.page * PAGE_SIZE, (this.page + 1) * PAGE_SIZE)

    if (this.slotList.length === 0) this.buildSlots()

    const visible: FlexItem[] = []
    for (let i = 0; i < PAGE_SIZE; i++) {
      const s = this.slotList[i]
      const r = slice[i]
      s.rowObj.enabled = !!r
      if (!r) continue
      s.row = r
      this.updateSlot(s, r)
      visible.push(s.rowItem)
    }
    this.strips = {}
    for (const s of this.slotList) if (s.row && s.rowObj.enabled) this.strips[s.row.itemId] = s.strip
    this.pagerObj.enabled = pages > 1
    if (pages > 1) visible.push(this.pagerItem)
    this.pagerLabel.text = this.page + 1 + " / " + pages
    this.btnPagePrev.inactive = this.page <= 0
    this.btnPageNext.inactive = this.page >= pages - 1
    this.prevContent.opacity = this.page > 0 ? 1 : INACTIVE_LABEL_BOOST
    this.nextContent.opacity = this.page < pages - 1 ? 1 : INACTIVE_LABEL_BOOST
    this.pagesCount = pages

    this.listFlex.clearItems()
    this.listFlex.addItems(visible)
    this.listFlex.refreshChildren()
  }

  private buildSlots(): void {
    const check = this.loadIcon("check_circle")
    const later = this.loadIcon("schedule")
    for (let i = 0; i < PAGE_SIZE; i++) {
      const rc = this.flexContainer(this.listContent, "row_slot" + i, ROW_W, LIST_ROW_H, FlexDirection.Row, 0.6, 0)
      const rowItem = this.item(rc.obj, ROW_W, LIST_ROW_H)

      const stripObj = this.mk("accent_slot" + i, rc.obj)
      this.item(stripObj, 0.8, LIST_ROW_H)
      const rr = stripObj.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
      rr.size = new vec2(0.8, LIST_ROW_H)
      rr.cornerRadius = 0.35
      rr.backgroundColor = NONE
      rr.initialize()

      const main = this.makeButton(rc.obj, "btn_slot" + i, MAIN_W, LIST_ROW_H, "-", check, "Secondary", Tones.list, "left")
      const mi = this.item(main.obj, MAIN_W, LIST_ROW_H, 1)
      mi.flexGrow = 1
      const tg = this.makeButton(rc.obj, "toggle_slot" + i, TOGGLE_W, LIST_ROW_H, "Later", later, "Secondary", Tones.list)
      const ti = this.item(tg.obj, TOGGLE_W, LIST_ROW_H)

      const slot: RowSlot = {
        row: null, rowObj: rc.obj, rowItem, rowFlex: rc.flex, strip: rr,
        main: main.content, mainFx: main.fx, toggleFx: tg.fx, mainObj: main.obj, mainIcon: main.content.leadingIconObject,
        toggle: tg.content, toggleObj: tg.obj, toggleItem: ti
      }
      main.btn.onTriggerUp.add(() => {
        const r = slot.row
        if (r && !r.isReminder) this.itemPinchedEvent.invoke({itemId: r.itemId})
      })
      tg.btn.onTriggerUp.add(() => {
        const r = slot.row
        if (r && r.canDefer) this.deferToggledEvent.invoke({itemId: r.itemId, deferred: !r.deferred})
      })
      this.slotList.push(slot)
      this.rowObjs.push(rc.obj)
    }

    const fc = this.flexContainer(this.listContent, "row_pager", ROW_W, LIST_ROW_H, FlexDirection.Row, 0.6, 0, FlexJustify.Center, FlexAlign.Center)
    this.pagerItem = this.item(fc.obj, ROW_W, LIST_ROW_H)
    this.pagerObj = fc.obj
    const prev = this.makeButton(fc.obj, "btnPagePrev", 15, LIST_ROW_H, "Prev", null, "Secondary", Tones.list)
    this.item(prev.obj, 15, LIST_ROW_H)
    this.btnPagePrev = prev.btn
    this.prevContent = prev.content
    prev.btn.onTriggerUp.add(() => {
      if (this.page > 0) {
        this.page--
        this.renderRows()
      }
    })
    this.pagerLabel = this.makeLabel(fc.obj, "pageLabel", 12, LIST_ROW_H, "1 / 1", "center", SMALL_TEXT)
    const next = this.makeButton(fc.obj, "btnPageNext", 15, LIST_ROW_H, "Next", null, "Secondary", Tones.list)
    this.item(next.obj, 15, LIST_ROW_H)
    this.btnPageNext = next.btn
    this.nextContent = next.content
    next.btn.onTriggerUp.add(() => {
      if (this.page < this.pagesCount - 1) {
        this.page++
        this.renderRows()
      }
    })
    fc.flex.refreshChildren()
  }

  private updateSlot(s: RowSlot, r: PackingRowData): void {
    s.main.text = r.zoneText && r.zoneText.length > 0 ? r.name + ": " + r.zoneText : r.name
    s.mainObj.name = "btn_" + r.itemId
    s.rowObj.name = "row_" + r.itemId
    s.toggleObj.name = "toggle_" + r.itemId
    s.strip.getSceneObject().name = "accent_" + r.itemId
    this.styleSlot(s, r)
    if (s.mainIcon && !isNull(s.mainIcon)) s.mainIcon.enabled = r.packed
    s.toggleObj.enabled = r.canDefer
    s.toggle.text = r.deferred ? "Undo" : "Later"
    s.rowFlex.refreshChildren()
  }
}
