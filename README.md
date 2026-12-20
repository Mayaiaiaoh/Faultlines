# FAULTLINES

A browser grand-strategy board game. Choose from eight timeline campaigns or nine standalone battles. The first edition is local: you, hotseat humans, and AI countries at one machine.

There are no runtime dependencies. The rules live in plain JavaScript and do not import a game framework. Forces are original low-poly models drawn with WebGL on the flat map. Three.js is not used.

## v86 · Command table

In Conquer, switch on **HD** for moving water, raised territories and infantry models. Switching off returns immediately to the flat board. When a computer opponent attacks you, inspect its dice and the target number, then choose **Roll defence**. The saved game preserves a pending attack. Review the outcome and choose **Continue** to resume play.

**Undo** restores reinforcements, unrolled assaults, an accidental **End attack** or a troop transfer. A dice roll or handover clears that history. Choose **End turn** after a human transfer.

Faultlines assigns each country a stable political colour. In campaign and standalone battles, **Roll dice** accepts the losses for that round by default. The weakest units go first, with lower cost breaking a tie. Switch **Casualties** to **Manual** before rolling to choose losses yourself.

## Conquer

Choose **Conquer** on the opening screen. Solo gives you Amber. Pass & play lets two to four people share the device. Watch AI runs the whole table. Pause to advance one decision or roll with **Step**. Select the speed button to cycle through 1×, 2× and 0.5×. Home stops the timer. Resume Conquer restores the same board and turn, including a battle in progress, with automatic play paused.

The game deals the sixteen atlas sectors and shuffles the order. Each side places three reinforcements, launches up to two assaults and can move troops once to an adjoining friendly sector. Every sector keeps a garrison. Send up to four troops per attack. Roll or withdraw on the battle board. The first volley uses the local terrain bonus. If both groups would fall together, the defender keeps one troop. Take ten sectors or lead after ten rounds. Tied leaders share the win.

The browser stores this game separately from the campaign under `faultlines.conquer.v1`. Use the same browser and address to resume. The offline build command is `node tools/standalone.js Faultlines-v85.html`.

## v84 naval edition

Choose **Battles** to play Gettysburg or eight naval encounters. **Pacific campaign** selects Coral Sea. After each outcome choose the next battle to continue through Midway, Eastern Solomons, Philippine Sea and Leyte Gulf. You can also start at any of those engagements. The game carries your side and chronicle forward. Each scenario resets fleet strengths. **Save** downloads a battle file and **Load file** restores it without using the campaign autosave slot.

The eight fleet battles model a contest for the central sea zone. A day is a tactical round for both sides. Check the briefing for the objective and a link to the historical background. Positions, durations, victory conditions and unit counts are abstractions. Carriers represent their air groups. A transport is a support vessel. These short scenarios do not simulate separate launches or beach landings. Add further scenarios to the operations list in js/scenarios.js and link successors there.

In **Players**, give several hotseat countries the same name to group their separate turns. New games shuffle seats by default. Under **Settings**, switch off random starting order to start as your chosen country. The territory list starts at the capital and visits nearby holdings in sequence. **Next** centres the next holding without spending resources or ending the phase.

The political map uses ship symbols in standard mode. **HD** enables waterline ship models with WebGL, animated water and a 3.1 second lift followed by the active holdings. Reduced motion skips the transition. Turning HD off flattens the board immediately. Use the battle landscape controls for an overhead or side view. WebGL unavailable browsers use painted miniatures.

Run `npm test` for rules and rendering checks. Build an offline copy with `node tools/standalone.js Faultlines-v84.html`.

## v80 playtest

**Try a Faultline** starts a land battle. **English Channel · 1588** starts a naval battle. The camera arrives before the board opens. Close the result to return to your earlier view. Hide terrain makes extra space for dice. These are stylised theatre landscapes. The formation shows up to seven models per side and the roster gives the full numbers.

A side can use its terrain order once for a free +1 to its hit threshold for one round. Open country, open sea and desert favour the attacker. Towns, ridges, woodland, islands and narrow waters favour the defender. In ridges, woods and narrow waters each side must wait a round between non-air reinforcements. Ships can reinforce at sea from a supplied adjacent port or fleet. Air support can join a land battle or a fleet with a carrier. A victorious fleet controls the sea zone. The 1588 and 1775 charts have separate sea zones.

In turn campaigns the attacking human can hold one unresolved Faultline until their next turn. After a round with survivors on both sides, choose **Hold this Faultline until next turn** and confirm. Continue your current turn. Committed pieces stay engaged. The defender can move reinforcements in during their turn. One active pact partner facing the same rival can pay two industry for a one-round +1. The battle resumes before the attacker’s next purchase phase. A battle can be held once. The standalone Gettysburg scenario and timeline mode use continuous battles.

The **Capital garrisons** option starts enabled for new campaigns from 1914 onward. It adds one infantry to each country’s own capital. Disable it in setup for the original starting balance. Imported saves retain their existing forces. Inf and Ter markers show infantry and tercio counts on the Political map when intelligence permits.

Choose Colours to compare Rustic atlas, Parchment, Woodland and Copper. These are browser preferences shared by the campaign and both practice battles.

## Moving pieces together

On the Political map during Combat movement or Non-combat movement, click pieces from the same territory to build a group. Each click adds one unit of that type. Click again after the maximum to clear that type. Drag any selected piece onto a highlighted destination to stage the group. The Player board also lets you set quantities and pick a destination. Resolve the order to carry it out.

Green arrows show moves and coral arrows show attacks. A plus means the unit needs company or transport. Gold ticks show selections, dots show staged orders, a dashed tick marks moved units and a dashed minus marks a blocked stack. A fraction shows unassigned units out of the total. Hover for the breakdown. A landing automatically reserves the required available transports.

Flagged bases appear with Sites enabled. When WebGL is unavailable, abbreviated counters take the place of the 3D models.

## Colours

New browsers start with Rustic atlas. Open Colours on the start screen or the game toolbar. All 20 palettes work with all three presentations. Rustic atlas and Vellum add paper grain, a compass and ink lettering. The ocean, borders and labels continue across the wraparound map. The palette is local to this browser. During a campaign, select a country swatch to override its colour for that era. Reset restores Rustic atlas and clears overrides for the current era. Supply and production retain their own scales.

## Admiralty and Faultlines

Choose **Try a Faultline** to open a fictional two-player practice battle after a scripted first round. Pick orders for both sides. Save downloads a practice copy and leaves the browser campaign intact. Choose New to return to setup. The theme menu switches between Admiralty, Strategy board and 2D anime during play.

A battle involving a local player brings the contested area into view and pauses the turn clock. Locate returns to the action after panning. Hold is free. Press and Guard each cost two industry for a single round. If both sides survive the opening round, a Faultline forms. Each side can then bring in one eligible unit instead of a tactic. The neighbouring source must be owned, supplied and free of staged departures. Land units leave a garrison and ships leaving a sea zone leave a fleet behind. Retreat or resolution ends the Faultline.

Auto stages a suggested order for review during a human turn. During battle, Auto handles one round or pending losses. It can call in reinforcements. Auto-resolve delegates the rest of the battle.

## Full Auto and movement trails

Full Auto plays the remaining phases of one human turn, starting with staged orders. It uses the chosen strategy, can spend industry and fight, and passes after collection. It pauses at a human defence or an invalid queued order. It does not independently initiate hostilities or propose an allegiance. Stop Full Auto leaves resolved actions in place. Auto still stages one suggestion.

Political view animates a representative miniature of each moving type along its route. The browser remembers 64 completed journeys during play, separate from saves. The filter above the map shows the last six overall or for a single country and replays its latest route. Hide trails suppresses completed routes. Reduced motion keeps the lines. Movement information is public to the local table.

Open docs/Design-Review.html for the interactive game review. Run node test/audit.js 20 30 high for the revised simulation batch.

## Battle board

The battle board floats above the zoomed map. Drag Move to reposition it or drag the lower left corner to resize it. Compact and Minimise leave more of the map visible. Show board restores it. Close dismisses a result. AI battles play the recorded rounds automatically. Pause or Skip changes playback only.

Each committed unit supplies one six-sided die. A stack shows up to three miniature models with its full count. Each die that meets or beats its target by rolling that number or lower scores one hit. Gold dice are hits. Dice are grouped by unit type. The felt tray keeps the previous round visible while the two sides plan the next one. Selecting a reinforcement updates the projected dice pool without moving it until the roll.

Once losses are resolved and both sides still have pieces, a human on either side can open Retreat and choose a legal destination. The side staying behind gets one unanswered roll with its remaining pieces. The withdrawing side loses its weakest pieces first. Only survivors travel. Withdrawing defenders give up their position to an occupying force. Losing a capital can eliminate the country and transfer its remaining territories. The same unanswered roll applies when an automated attacker elects to retreat.

## Friends and diplomacy

Add human countries in setup and optionally name the players. Pass the table waits for the next player before starting their clock. Touch table enlarges controls and lets you tap a group and its destination to stage an order. Banter and map pins are shared locally.

Under Diplomacy, offer another human a pact against a third country. The offer expires at the end of the recipient’s next turn. Acceptance grants a ceasefire, passage and shared strength for four combined partner turn endings. Each player has one free Pact guard against the named rival. This leaves faction victory conditions and existing wars with third parties unchanged. Concede requires confirmation and transfers the seat to AI if enabled, or leaves it dormant. The last human concession ends play.

Feedback opens a separate private organiser test. Only the submission date, topic and message are stored in the reports table. No email is required. Private access requires sign-in. Public submissions are disabled.

## Command table

Player board keeps purchases, orders and deployed units beside the map. Diplomacy opens the standings, treaties, concession controls and field manual. Map only expands the camera area. On narrow portrait displays the controls sit below the map. Clock settings are at the bottom of the Player board.

On macOS, double-click Start-Faultlines.command to serve the game on a free local port. Save a JSON copy before closing since a different port uses a different browser save store. For a fixed port use npm start. To make a standalone edition run `node tools/standalone.js ../Faultlines.html`.

## Battlefield and table activity

Political shows miniatures. Strength shows confirmed and shared totals, estimates (≈), last known reports (◷) and unknowns (?). Supply shows connection to a capital. Production shows the base value before trade losses and bonuses. Find theatre changes only the camera.

The bottom strip shows the latest 80 campaign events with staged orders and AI previews above them. Click Moves to return to the newest entry. Choose a local human seat, type a message, then press Enter or Send. Everyone at the same device can see these messages. The last 80 messages are saved in the campaign JSON and browser save. There is no network chat. Expand and minimise adjust the strip without changing the campaign.

## Run

From this folder:

```bash
python3 -m http.server 8765 --bind 127.0.0.1
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765). `index.html` is the page.

`npm test` runs the rules and table rendering checks with Node. `npm start` is only a shortcut for the same Python server. npm itself is optional.

## Play

1. Choose an era, turn-based or timeline mode, and a seat.
2. A player commands a country. Other countries can be AI, a second human at this machine, or dormant.
3. Select a territory on the world map. Scroll to zoom, drag to pan, or use the zoom buttons. Legal moves and attacks are marked. Battles show both dice.
4. Diplomacy can propose a new allegiance or open hostilities. Both are explicit.
5. Save writes this browser's local storage and downloads a JSON file. Load accepts either.
6. The presentation switch moves between Admiralty, Strategy board and 2D anime without resetting the campaign.

Turn mode and timeline mode are separate. The play clock is a deadline on each human turn, from 30 seconds to one week. Click the countdown once per turn to restore your full allowance. The clock settings share that reset. Skip turn asks for confirmation, cancels staged orders, keeps completed actions, places purchases where possible and collects income. It also works with the clock off. Two human seats can veto an expiry; that country then collects automatically, gives no orders, and still rolls a defence die if attacked. Timeline speed (1×, 2×, 4×, 8×) only changes the wait between AI ticks. Space pauses the timeline when you are not typing in a field.

## What carries into the next era

Starting the next era loads that scenario's countries, forces, and politics. It keeps the chronicle, seat, mode, presentation, and AI settings. If your faction finished with the most territories, the heir starts with 1 extra influence. The year does not roll forward by itself at the scenario's horizon. See `docs/RULES.md`.

## Online

Not implemented. Local seats are real, and the order pipeline is ready for a server, but this project will not pretend a room code is a match. See `docs/ONLINE.md`.

## Sources

The map is Natural Earth 1:10m country borders, public domain, projected and grouped into the sixteen theatres. It shows modern coastlines. Theatre colour follows the scenario.

Design ideas were read from TripleA, boardgame.io, Freeciv-web, OpenFrontIO, and Open Doctrines. No code, art, or names were copied from those projects. Licences and the Natural Earth credit are in `THIRD_PARTY_NOTICES.md`.
