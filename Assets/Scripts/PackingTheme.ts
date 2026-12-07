import {Button} from "SpectaclesUIKit.lspkg/Scripts/Components/Button/Button"
import {RoundedRectangleVisual} from "SpectaclesUIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangleVisual"

// Shared colour theme + button state feedback for all Packing UI modules.
// Every text-bearing fill is OPAQUE (alpha 1), deep and saturated (never black: black is transparent on the
// additive display) so white text keeps at least ~4.5:1 contrast. Zone glows / the prop ring stay bright (no text on them).

export const WHITE = new vec4(1, 1, 1, 1)

function c(r: number, g: number, b: number, a: number = 1): vec4 {
  return new vec4(r, g, b, a)
}

// Zone colours (bright): suitcase glow overlays (PackingBagView) and the fullness bar fills.
export const ZONE_COLORS: {[zoneId: string]: vec4} = {
  leftFront: c(0.1, 0.8, 0.75, 1), // teal
  rightFront: c(1, 0.7, 0.15, 1), // amber
  main: c(1, 0.45, 0.4, 1), // coral
  topLid: c(0.65, 0.45, 1, 1) // violet
}

// Deeper versions of the zone colours for the label / popup plates that carry white text.
export const ZONE_PLATES: {[zoneId: string]: vec4} = {
  leftFront: c(0.0, 0.3, 0.29, 1),
  rightFront: c(0.45, 0.26, 0.0, 1),
  main: c(0.52, 0.1, 0.1, 1),
  topLid: c(0.28, 0.12, 0.56, 1)
}

export function mix(a: vec4, b: vec4, t: number): vec4 {
  return new vec4(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, a.w + (b.w - a.w) * t)
}

export function withAlpha(a: vec4, alpha: number): vec4 {
  return new vec4(a.x, a.y, a.z, alpha)
}

export const Theme = {
  // panel accents (title bars) and plates
  quest: {accent: c(0.0, 0.42, 0.48), plate: c(0.02, 0.2, 0.27, 1)},
  list: {accent: c(0.18, 0.26, 0.72), plate: c(0.08, 0.1, 0.38, 1)},
  hud: {accent: c(0.18, 0.26, 0.72), plate: c(0.1, 0.14, 0.52, 1)},
  trip: {accent: c(0.42, 0.22, 0.78), plate: c(0.25, 0.12, 0.55, 1)},
  door: {
    plate: c(0.46, 0.2, 0.02, 1),
    head: c(0.66, 0.28, 0.0, 1),
    outline: c(1, 0.78, 0.35, 1),
    highlightText: c(1, 0.93, 0.5, 1)
  },
  bag: {accent: c(0.18, 0.26, 0.72), plate: c(0.1, 0.14, 0.52, 1)},
  tag: {plate: c(0.05, 0.08, 0.32, 1)},
  toast: {plate: c(0.1, 0.14, 0.52, 1)},
  track: c(0.1, 0.1, 0.2, 1),
  textOutline: c(0.02, 0.02, 0.08, 1),
  // semantic row/selection colours (identical meaning in every panel), all readable under white text
  selected: c(0.76, 0.32, 0.0), // strong orange: the item I am packing now / the chosen answer
  selectedGlow: c(1, 0.5, 0.14), // bright orange for the 3D selection ring (no text on it)
  packed: c(0.02, 0.46, 0.22), // green
  deferred: c(0.55, 0.16, 0.64), // pink-violet
  flash: c(0.58, 0.42, 0.0), // press flash (gold; deep enough for white text)
  ok: c(0.7, 1, 0.55), // text colour
  warn: c(1, 0.82, 0.3)
}

export interface BtnTone {
  rest: vec4 // idle fill
  selected?: vec4 // fill when selected (default Theme.selected)
}

export const Tones = {
  // lighter than the plate behind it, so buttons read as raised
  quest: {rest: c(0.0, 0.42, 0.5, 1)} as BtnTone,
  questPrimary: {rest: c(0.02, 0.48, 0.2, 1)} as BtnTone,
  list: {rest: c(0.2, 0.29, 0.76, 1)} as BtnTone,
  trip: {rest: c(0.44, 0.24, 0.8, 1)} as BtnTone,
  door: {rest: c(0.68, 0.3, 0.0, 1)} as BtnTone,
  doorPassport: {rest: c(0.4, 0.2, 0.74, 1)} as BtnTone,
  doorClose: {rest: c(0.68, 0.12, 0.12, 1)} as BtnTone,
  panOn: {rest: c(0.02, 0.46, 0.22, 1)} as BtnTone, // green: view pan ON
  panOff: {rest: c(0.3, 0.3, 0.42, 1)} as BtnTone // muted grey-violet: view pan OFF
}

/** Dark outline + drop shadow so white text separates from any fill or background. */
export function styleText(t: Text): void {
  t.outlineSettings.enabled = true
  t.outlineSettings.size = 0.12
  t.outlineSettings.fill.color = Theme.textOutline
  t.dropshadowSettings.enabled = true
  t.dropshadowSettings.fill.color = new vec4(0.02, 0.02, 0.08, 0.75)
  t.dropshadowSettings.offset = new vec2(0.06, -0.06)
}

/** styleText for a UIKit ElementContent label (its Text may only exist a moment after creation). */
export function styleContent(owner: BaseScriptComponent, content: {textComponent: Text | null}): void {
  if (content.textComponent) {
    styleText(content.textComponent)
    return
  }
  const ev = owner.createEvent("DelayedCallbackEvent")
  ev.bind(() => {
    if (content.textComponent) styleText(content.textComponent)
  })
  ev.reset(0.1)
}

export const HOVER_SCALE = 1.05
export const PRESS_SCALE = 0.92
export const FLASH_SECONDS = 0.24
export const HOVER_BRIGHTEN = 0.16 // small enough to keep white text readable
const ANIM_SECONDS = 0.05

/** Same brighten as ButtonFx hover (towards white, alpha +0.15). Shared with the 3D props. */
export function brightenColor(col: vec4, amt: number): vec4 {
  return new vec4(
    Math.min(1, col.x + (1 - col.x) * amt),
    Math.min(1, col.y + (1 - col.y) * amt),
    Math.min(1, col.z + (1 - col.z) * amt),
    Math.min(1, col.w + 0.15)
  )
}

/**
 * Drives hover / pressed / selected / inactive visuals of ONE UIKit Button, in place.
 * Colours go through the UIKit 4.0 per-state visual API (baseDefaultColor, baseHoveredColor,
 * baseTriggeredColor, baseInactiveColor). Scale is applied on the same SceneObject's transform.
 * The press flash is time-boxed (FLASH_SECONDS) so a one-frame tap is still visible at 30 fps.
 * Nothing is ever destroyed or recreated.
 */
export class ButtonFx {
  private rest: vec4
  private selectedColor: vec4 = Theme.selected
  private selected: boolean = false
  private hovered: boolean = false
  private pressed: boolean = false
  private flashing: boolean = false
  private flashEvent: DelayedCallbackEvent | null = null
  private lastKey: string = ""

  constructor(private owner: BaseScriptComponent, private btn: Button, tone: BtnTone) {
    this.rest = tone.rest
    if (tone.selected) this.selectedColor = tone.selected
    const v = this.visual()
    if (v) {
      v.animateDuration = ANIM_SECONDS
      // Primary themes use gradient fills; force flat colour fills in every state so our colours show.
      v.defaultBaseType = "Color"
      v.hoveredBaseType = "Color"
      v.triggeredBaseType = "Color"
      v.inactiveBaseType = "Color"
      v.toggledDefaultBaseType = "Color"
      v.toggledHoveredBaseType = "Color"
      v.toggledTriggeredBaseType = "Color"
    }
    btn.onHoverEnter.add(() => {
      this.hovered = true
      this.applyScale()
    })
    btn.onHoverExit.add(() => {
      this.hovered = false
      this.pressed = false
      this.applyScale()
    })
    btn.onTriggerDown.add(() => {
      this.pressed = true
      this.applyScale()
    })
    btn.onTriggerUp.add(() => this.flash())
    btn.onTriggerCanceled.add(() => this.clearPress())
    btn.onTriggerEndOutside.add(() => this.clearPress())
    this.apply()
  }

  /** Replace the idle fill (e.g. packed / deferred row tint). Safe to call any time, never recreates anything. */
  public setRest(rest: vec4): void {
    this.rest = rest
    this.apply()
  }

  public setSelected(selected: boolean): void {
    if (this.selected === selected) return
    this.selected = selected
    this.apply()
  }

  private visual(): RoundedRectangleVisual | null {
    const b = this.btn as any
    if (!b || isNull(b.getSceneObject && b.getSceneObject())) return null
    try {
      return b.visual as RoundedRectangleVisual
    } catch (e) {
      return null
    }
  }

  private baseColor(): vec4 {
    return this.selected ? this.selectedColor : this.rest
  }

  private brighten(col: vec4, amt: number): vec4 {
    return new vec4(
      Math.min(1, col.x + (1 - col.x) * amt),
      Math.min(1, col.y + (1 - col.y) * amt),
      Math.min(1, col.z + (1 - col.z) * amt),
      Math.min(1, col.w + 0.15)
    )
  }

  /** (Re)write all state colours of the visual. */
  private apply(): void {
    const v = this.visual()
    if (!v) return
    const base = this.baseColor()
    const hover = this.brighten(base, HOVER_BRIGHTEN)
    const press = Theme.flash
    const d = this.flashing ? press : base
    const h = this.flashing ? press : hover
    const t = press
    // muted but opaque, so the (white) label of an inactive button stays readable
    const inactive = new vec4(
      0.2 + base.x * 0.1,
      0.2 + base.y * 0.1,
      0.25 + base.z * 0.1,
      1
    )
    const key = [d, h, t, inactive].map((q) => q.x.toFixed(3) + q.y.toFixed(3) + q.z.toFixed(3) + q.w.toFixed(3)).join("|")
    if (key !== this.lastKey) {
      this.lastKey = key
      v.baseDefaultColor = d
      v.baseHoveredColor = h
      v.baseTriggeredColor = t
      v.baseToggledDefaultColor = d
      v.baseToggledHoveredColor = h
      v.baseToggledTriggeredColor = t
      v.baseInactiveColor = inactive
    }
    this.applyScale()
  }

  private applyScale(): void {
    const o = this.btn.getSceneObject()
    if (!o || isNull(o)) return
    let s = 1
    if (this.flashing || this.pressed) s = PRESS_SCALE
    else if (this.hovered) s = HOVER_SCALE
    o.getTransform().setLocalScale(new vec3(s, s, 1))
  }

  private clearPress(): void {
    this.pressed = false
    this.flashing = false
    this.apply()
  }

  private flash(): void {
    this.pressed = false
    this.flashing = true
    this.apply()
    if (!this.flashEvent) {
      this.flashEvent = this.owner.createEvent("DelayedCallbackEvent")
      this.flashEvent.bind(() => {
        this.flashing = false
        this.apply()
      })
    }
    this.flashEvent.reset(FLASH_SECONDS)
  }
}
