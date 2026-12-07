# Packing List - a Lens for SPECS

Tap an item on your packing list and the part of the bag holding it lights up, so you know where you put it.

## What it does

- Builds a packing list from a few questions (trip type, number of days, flying or not).
- Records which zone of the bag each item went into, and lets you move it later.
- Pulses the right zone when you tap an item on the list.
- Supports a second bag.
- Checks your list at the door and shows last-minute reminders.

## Open it

Open `PackingList.esproj` in Lens Studio 5.25 or higher and use the Interactive preview with a SPECS device selected. Clicking acts as a pinch.

## Tests

`Assets/Scripts` includes LEAF scenarios for the done criteria in the design brief, extra feature tests, and `packing-demo-tour`, the walkthrough used for the demo video. Running them needs the LEAF plugin for Lens Studio.

## Built with

Planned with the Devpost Learn skill pack and built with CLAD in Lens Studio, using Interaction Kit, UI Kit and LEAF.

## Limits

- Built and tested in Lens Studio's preview only, not on a SPECS device.
- The suitcase, items and door are stand-ins made from simple shapes. Nothing is recognised by camera.
- The head turn in the demo video is a scripted camera effect.
- The list is not saved between sessions.

The plan is in [`devpost/design-brief.md`](devpost/design-brief.md).
