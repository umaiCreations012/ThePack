---
status: approved
---

# Design brief: Packing List

<!-- Filled in by plan-lens from the learner's interview. Use the learner's words. Mark any value they didn't choose as (default). -->

## The one spatial moment
You are standing over a case or bag on the floor. As you pack each item, you tell the Lens which zone of the bag it went into. Later, when you tap an item on your list (or look at the bag), colour zones appear on the bag and the zone holding that item pulses, so you know exactly where it is. You can have more than one bag for the trip.

## Why it belongs on glasses
- Uses: draws in the world (zones sit on the real bag), leaves your body free (hands are busy packing, eyes stay on the bag).
- Why it's better than the phone or laptop version: the answer to "where did I put it?" appears on the bag itself, not on a separate screen you have to match up to the bag.

## Product or overlay
- Type: overlay. It responds to a real bag and real items.
- What the real version would sense: your bag and its zones, the items you are packing, and your passport.
- Stand-in for the preview:
  - Bag: a virtual bag or suitcase on the floor at real size (suitcase in quadrants, bag with named pockets). Place it with a pinch or have it appear in front of the user.
  - Item: the user pinches an item on the list to say "I'm packing this now" (the Lens does not recognise it by sight).
  - Where it went: the user pinches a zone on the bag. The Lens confirms in plain words, e.g. "Passport: left front pocket", not grid coordinates.
  - Passport check: a big pinch button, "I've got my passport".
  - Door: a virtual door in the room.

## Where things live
- Where the user is looking during the main task: down at the open bag on the floor, with the list to the left.
- Bag: on the floor in front of the user, real scale (suitcase about 70 x 45 cm (default)), roughly 100 cm away (default).
- Zone size: each bag has at most 4 to 6 big zones. A suitcase gets 4 quadrants. A bag gets 4 to 6 named pockets. Each zone is at least about 15 cm across (default).
- Zones: colour overlays on the bag, only visible when an item is tapped or the user looks at the bag. Each zone also has a short readable name label (e.g. "Left front pocket") so it is not colour only.
- Progress ring: next to the list, shows "12 of 18 packed".
- Fullness bar: a simple bar on each zone that fills as items are added (not a fit calculation).
- Trip details box: far left, a drop-down, holds destination, airport, time, flight.
- Packing list: to the left of the bag, next to the trip details, readable at a glance without covering the bag.
- Add bag / remove bag buttons: to the left, with the list controls.
- Door: a virtual door in the room, in a different direction from the bag.

## Hands and input
- Answer the questionnaire (trip type, days, flying or not): pinch large buttons.
- Choose the item being packed: pinch it on the list.
- Say where it went: pinch a zone on the bag.
- Find an item: pinch it on the list and its zone pulses.
- Add or remove a bag: pinch the add or remove button.
- Mark an optional item as "not done yet, will do before leaving": pinch a toggle on the list item.
- Confirm passport: pinch the "I've got my passport" button.
- Re-pack: pinch a packed item, then pinch a new zone, and the list updates.
- See what's in a zone: pinch a zone to show a short list of the items in it. The zone's item names are highlighted when an item is pinched on the main list.
- Start the door check: look at the door for about 1 second (default), or pinch an "I'm leaving" button.
- Targets are big and highlight when aimed at.
- Voice: "where is my X?" is a nice-to-have. The list tap does the same job and is the one that must work.

## When things show
- Questionnaire: shows at the start, then collapses out of the way.
- Packing list: always visible at the left, with essentials at the top.
- Colour zones: show when the user taps an item on the list or looks at the bag. Hide otherwise.
- Looking at the bag only shows the zones faintly. Only a tap on the list makes a zone pulse.
- Zone pulse: shows when an item is tapped on the list, on the zone where it was packed.
- Confirmation: when an item is recorded, a small chime and a brief glow on the zone, then it fades.
- Progress ring: always visible beside the list and updates with each item.
- "Last thing before leaving" reminders (optional items such as switching off the oven): shown at the door check as reminders, never blocking.
- Door check: when the user looks at the door, the Lens checks the list. Not packed shows "Passport not packed yet". Packed shows a highlight on the pocket it is in. All packed shows "You're ready to go".
- If something needs attention out of view: a small chime when the door check fails (default).

## The questionnaire and list
- Questions: trip type (beach holiday, winter, city, and so on), number of days, flying or not. If flying: destination airport and time, saved in the trip details box.
- Auto list: the Lens builds a list from the answers. Essentials such as passport go at the top first. For a flight, extra items beyond the passport are (default) boarding pass, phone charger, wallet. The learner has not chosen these yet.
- Optional items: the user can mark items they haven't done yet but will before leaving. These don't block the door check.

## Done criteria
Each one can be checked in Lens Studio's preview.
1. Tapping a zone on the bag after choosing an item records it, and the list updates to show the item's zone, e.g. "Passport: left front pocket".
2. Tapping an item on the list makes its zone pulse on the bag.
3. After answering the questionnaire (beach / winter / city, days, flying), a list appears with the passport at the top when flying.
4. Looking at the door with the passport not packed shows a message and a glowing highlight on the zone it should be in, or "not packed yet" if it hasn't been packed. When all required items are packed it says you're ready.
5. A second bag can be added and removed, and an item can be placed in either bag.
6. Recording an item plays a chime and glow, and the progress ring goes up by one.
7. Re-packing an item moves it to the new zone and the list shows the new zone.
8. Each zone shows a name label and a fullness bar that grows as items are added.
9. At the door check, optional "before leaving" items appear as reminders and don't stop the "ready to go" message.
10. Pinching a zone with several items shows all of them, and pinching one on the list highlights it in that zone's list.
11. The door check starts from looking at the door for about 1 second or from the "I'm leaving" button.

## Out of scope
- Folding guidance and a calculation of what fits in the bag. This is a second feature, planned for later. The core must work without it, and a user should be able to skip it.
- Real recognition of the bag, clothes or passport.
- Real voice commands.
- Saving the list between sessions.

## Risks and open questions
- Looking at the bag or door depends on view direction in the preview and can fire by accident. Mitigated: the list tap is the main route, looking only shows zones faintly, and the door check has a button as well as a 1 second look.
- Comfort of looking down at a bag for a long time is unproven (feel unproven).
- Several parts of the original idea (folding and fit estimation) are a second moment. Keep them out of the first build.
- The learner hasn't chosen which extra items the flight list starts with, so those are defaults.
- The learner gave one done criterion of their own (1 and 2 above). The other done criteria were drafted from their answers and need their okay.

## Build notes for CLAD
- Build for SPECS so it runs and can be demonstrated in Lens Studio's preview. No SPECS device is available.
- Use Spectacles Interaction Kit (SIK) and UI Kit for all interactions, so they work with the mouse in Interactive Preview and with LEAF.
- Build any stand-in exactly as described above, and keep it obvious in the scene.
- Use real-world scale in centimeters. Keep content inside the user's view during the main task.
- The display is additive: black renders as transparent. Don't rely on black or very dark content to be seen; keep text light and readable from where the user stands.
- Get the basic flow working first, then add detail.
- Write LEAF scenarios for each done criterion, run them in preview, and report which pass. Say which criteria have no test.
- Don't record, identify, or follow people.

## After the build: judge it
This part is for you, after CLAD finishes.

1. **Does it work?** Ask your agent which LEAF tests passed and which done criteria have no test.
2. **Walk around it.** Open the preview in Interactive Preview. Use WASD to move, Q and E to go down and up, and right-drag (or hold Shift) to look around. Clicking acts as a pinch. Stand where a user would and look at the task.
3. **Ask the three questions.**
   - Does it use what I'm looking at?
   - Does it put something in my space, where it belongs?
   - Does it free my hands or let me keep my eyes up?
   - Would it be just as good on a phone? If so, what would make it need the glasses?
4. **Check comfort.**
   - Everything I need is in view while I do the task. Nothing sits at the edges, behind me, or stuck to my face.
   - Every control is within reach of someone standing there.
   - Text reads easily from where I stand. No dark UI disappearing.
   - Things show when needed and get out of the way.
5. **Label what you know.** Write "logic proven" next to anything the tests and preview show working, and "feel unproven" next to anything only real glasses could tell you (comfort over time, real hand tracking, real recognition).
6. **Fix with design notes, not code.** Tell your agent what to change in design terms, for example: "Move the step card 15 cm lower and next to the pan. Make the Next button twice as big. Re-run the tests." If a fix takes under a minute, like nudging a panel, do it yourself in the scene.
7. **Submit.** Record a video under 3 minutes of your Lens in the preview, public on YouTube. Make your repo public with your Lens Studio project and this `devpost/` folder. Details are on the hackathon site: https://learn-specs.devpost.com/resources
