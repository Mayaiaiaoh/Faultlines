# Rules in this edition

The table and `index.html` use the same rules. This note is the longer form.

## Board

Sixteen theatres. Ownership, faction, neighbours, supply, defence, and forces are all on the board. The drawing under them is a Natural Earth 1:10m world map: modern coastlines and country borders, public domain. Theatre colour is the rule, not a historical border. Sea lanes are dashed. They count as adjacency for movement and for supply.

Before the first order, the setup chooses a season and a year inside the selected era. The countries, ownership, and politics stay those of that era. In timeline mode, a start after spring does not pay that year's spring income a second time.

A territory is in supply when a path of territories you own, land or sea lane, reaches your capital. An out-of-supply territory produces nothing, cannot be reinforced or fortified, and cannot attack. Its defence total takes −1.

## Resources

- Industry comes from supplied territories. A country collects at the start of its turn, or once each spring in timeline mode. Industry caps at 12.
- Reinforce: 2 industry adds 1 force on a supplied territory you own.
- Fortify: 3 industry adds 1 defence, maximum 3.
- Port: 4 industry, on a coastal theatre you own and supply, one per theatre. Russia counts as coastal. A supplied port adds 1 industry and is the door to the exploration grounds that use that theatre.
- Base: 3 industry, on a theatre you own and supply, one per theatre. A base adds +1 to the defence total in battle. It is wrecked if the theatre is taken. It does not raise the fortification track.
- Influence rises by 1 with that collection, and caps at 6. A supplied strategic holding adds 1 more, still inside the cap.
- Allegiance proposal: 2 influence.
- Open hostilities: 1 influence.

## Exploration

Greenland and the other named grounds are not theatres. Taking one does not move a border and does not count toward the sixteen. Each ground pays oil, minerals, or strategic value, and only while you still hold a supplied port on its gateway theatre.

Explore from that port. It costs 3 industry and 1 force from the gateway. The force becomes the garrison. An empty ground is claimed outright and raises the installation written on it: a port on Greenland and the shelves, a base on Hawaii, the Azores, Svalbard, Kuril Station, and Chagos. A held ground is a battle. Attack strength is 1. Defence strength is the garrison, and a base adds +1. The same combat function rolls both dice once. A tie sends the force home. A loss destroys it. The industry is spent either way. The new holder plants their own installation. The previous one is wrecked.

Losing the gateway theatre wrecks its port and its base. Grounds that used that port return to unclaimed, and their garrisons are lost. A conqueror does not inherit them.

Numbers that do not change an order are not shown.

## Orders

Move forces into your own adjacent territory. Each origin can move or attack once a turn, not both.

Attacks require hostility. Countries in the same faction are allies and cannot attack each other. Relation 0 is not hostility. The 1939 German–Soviet pact starts at 0, so the attack button stays closed until someone opens hostilities.

Opening hostilities against a non-aligned country, when you belong to a war faction, brings that country into the opposing war faction. The confirm text says which one.

Taking a capital conquers that country. Its other territories transfer to the conqueror with a small garrison. You can continue after the victory banner.

## Victory

Two checks run after every resolved order. They use the faction flags of the era that is on the table.

- Last alliance. If more than one faction is marked at war, and only one of those factions still has a country in the field, that faction wins.
- Territory. Outside Gettysburg, a faction that controls 12 theatres wins. Unclaimed spaces do not count. Captures and allegiance changes both count. Exploration grounds do not.

| Era | Factions at war at the start | How a campaign ends |
| --- | --- | --- |
| 1914 Powder Keg | Entente, Central Powers | Conquer the other war alliance, or hold 12 theatres. Non-aligned countries are not a war alliance. |
| 1939 Fracture | Europe, United States, Axis, Comintern | Same two checks. Four alliances start at war, so removing one does not end the campaign while another enemy alliance remains. |
| 1947 Cold War | None | Nobody starts at war, so the last-alliance check does not apply. The campaign is decided by holding 12 theatres. Allegiance is the ordinary way to get there. Opening hostilities is a choice, not the opening state. |
| 2000 Open Decade | None | Nobody starts at war. The campaign is decided by holding 12 theatres. Real countries are named as such. Composite seats are map groupings, not historical unions. |
| 2020 Long Shutdown | None | Nobody starts at war. The campaign is decided by holding 12 theatres. Shut sea lanes block supply and withhold 1 industry from each supplied end until escorted or reopened. The shutdown and the alignments are fictional alternate history. |
| 2045 Lattice War | Atlantic Accord, Meridian Pact | Same two checks. |

A quick victory is possible when one side already has a real advantage. One exchange does not, by itself, award the 12 theatres.

## Combat

A battle continues in rounds until one side is eliminated or the attacker retreats. `resolveCombat` rolls one round. The same modifiers apply to a human battle, an AI battle, and auto-resolve.

Each unit rolls one D6 and hits on that roll or less. Add the modifier to the unit's attack or defence. The number needed is never above 6. A result below 1 cannot hit.

Modifiers:

- Era attack bonus, added to every attacking unit.
- Mass commitment, when the era names a strength and the attackers still in the battle reach it.
- Fortification, multiplied by the era's fort factor. 1914 and 1939 use the full fort. 2045 uses half, rounded down.
- Capital: +1 defence.
- Defender out of supply: −1.
- A base on the defender's theatre: +1 defence.

The owner of the units that were hit chooses which units to remove, one unit per hit. An AI country, an inactive human seat, and auto-resolve use one policy: remove the weakest unit first, lowest strength, then lowest cost. Counted units of the same type are interchangeable.

If the attackers are eliminated, the defender holds. If the defenders are eliminated, surviving land units occupy. Ships and aircraft cannot take a land theatre alone. The territory is not occupied while any defender remains.

If both sides remain, the attacker chooses Continue, Retreat, or Auto-resolve. A retreat destination must belong to the attacker, and every surviving unit must have a legal route from the battle to it. The units are not sent home unless that route is legal.

Auto-resolve and the AI continue while attacker strength is at least defender strength, for at most 8 rounds. Otherwise they retreat to the legal destination with the lowest movement cost, preferring the theatre they attacked from when the cost is equal. After 8 rounds, they retreat if they can. If they cannot, the surviving attackers are lost and the defender holds.

The battle record lists the round, each roll, each hit, the chosen losses, and the units still in the fight.

## Movement

Land units use land borders. Ships use sea lanes. Aircraft may use either. A unit may cross as many theatres as its movement stat, and every theatre in between must belong to the mover, except aircraft, which may fly over. The order list is built from those routes. It shows each legal destination, whether the move is combat or non-combat, the movement cost, the units, and the path. A destination that looks reachable but is not gets the reason: the wrong domain, a theatre the unit cannot enter, a route longer than its movement, or hostilities that are still closed.

Each unit moves once. Moving one unit does not lock the others in that theatre. A transport can carry two land units onto a coast. Ships cannot attack or occupy a land theatre on their own. Attacks require open hostilities. Same-faction countries are allies and cannot attack one another.

## Turn

Purchase and repair, combat movement, resolve combat, non-combat movement, place purchased units, then collect income and hand off. Only the current phase's orders are legal, and the phase advances only when you say so. The queue names the country that issued each order. Each country opens with one income. Later income arrives in the collect phase.

## Diplomacy

Persuasion = 2 + relation + one D6 + 1 if the proposer's profile is diplomatic.

Resistance = loyalty + one D6 + a strength advantage of at most 3. Leaving a war alliance adds 2.

Persuasion must be greater than resistance. A tie refuses. Influence is spent either way. On success, that country's relations are rebuilt from the new faction: allies at 2, opposing war factions at −2, everyone else at 0.

## Modes

Turn mode walks the country order. Your seat is rotated to the front. AI countries take legal orders, then the next country starts. A full circuit advances the year.

The local play clock, if the host enables it, is a deadline on each human turn. The choices run from 30 seconds to one week. A short clock warns at 10 seconds. A longer clock warns once, at a tenth of the time, and never later than one hour. At 0 the host's rule runs, unless two human seats have vetoed it:

- auto-pass, and staged orders are dropped
- execute staged orders, then pass
- hand the rest of the turn to AI, using that country's fallback doctrine (Defensive, Balanced, Diplomatic, or Expansionist; Defensive is the default). This is the default for a new campaign. Auto-pass and execute staged orders stay available. A saved campaign keeps the rule it was given.

The timer is local to this browser. It is not an online server clock and it is not a multiplayer room. A timeout takeover logs each order as timeout takeover. A banner names the country, the fallback doctrine, and why the seat changed. The seat returns on that country's next turn, and the banner says so.

A two-seat veto does not give more time. The timed-out country stays in the war and is marked inactive. Income already collected stands, and later turns still collect, but that seat gives no orders. If it is attacked, the defence die is still rolled. Restore puts the seat back on its next turn. The deadline is a time of day, so closing the table does not reset a week. Timeline mode does not use this clock.

Timeline mode does not use that clock. Each tick, one AI country takes one action. 1× waits 1.6 seconds. 2×, 4×, and 8× divide the wait. After every AI country has acted, the season changes. After winter, the year advances and the next tick's spring pays production. Pause is always on the board. Orders are refused while the timeline is running. Space pauses when focus is not in a field.

## AI

Profiles are defensive, expansionist, industrial, diplomatic, and opportunistic. The score looks at adjacent enemy strength, force ratio, supply, territory value, allies, and the profile. Risk, from 0 to 100, lowers the ratio the AI demands before an attack. The dispatch says why a major order was chosen. Randomness is the dice, plus the strategist's one consultation die.

A strategist does not move forces. On that country's turn the AI rolls one D6: 1–3 accept the recommended profile, 4 adapt between the two, 5–6 ignore it. The roll is logged.

In an era that starts at war, an empty transport sails to a friendly coast that already has land, and land marches to an empty transport on a coast it can reach. The next combat move can load two land units per transport and land them. A second transport is bought only when the country has none. The Cold War does not use that embark plan, because its factions are not at war.

Dormant countries do not earn, spend, or act. Turning AI off at setup makes the other countries dormant.

## Eras

| Era | Name | War factions | Marked years |
| --- | --- | --- | --- | --- |
| 1588 | The Armada | England, Spanish Monarchy | 1588 |
| 1775 | The Thirteen Colonies | Great Britain, Continental Congress | 1775–1783 |
| 1914 | The Powder Keg | Entente, Central Powers | 1914–1918 |
| 1939 | The Fracture | Europe, United States, Axis, Comintern | 1939–1945 |
| 1947 | The Cold War | None. Blocs are not at war | 1947–1962 |
| 2000 | The Open Decade | None. Treaty partners, the Russian Federation, China, and independent seats | 2000–2008 |
| 2020 | The Long Shutdown | None at the start. Fictional alternate history about closed shipping lanes, not a record of a real war or shutdown, and not the 2045 war | 2020–2026 |
| 2045 | The Lattice War | Atlantic Accord, Meridian Pact | 2045–2052 |

Reaching the horizon shows a notice. It does not swap the scenario.

1588 and 1775 use the same geographic map, projection, and camera as the other scenarios. Their political layer regroups Natural Earth country outlines and adds schematic sea zones at real coordinates. The outlines are modern admin-0 coasts, not surveyed historical frontiers. Spain, Portugal, France, the Low Countries, England, and Ireland are separate where the dataset already separates them. The United Kingdom is one outline, so England and Scotland are not cut apart. The United States outline is one polygon, so the thirteen colonies are not given invented internal borders; Philadelphia, Boston, and Yorktown are marked on that coast. The Armada uses tercios, cannon, galleons, and transports. The Thirteen Colonies uses line infantry, cannon, frigates, ships of the line, and transports. Aircraft, carriers, submarines, and railways are not in those eras. A hostile fleet in a sea zone blockades each adjacent port: that port loses 1 production and cannot refit ships until the zone is cleared. Open water can be entered without a battle. Fleet battles use the same dice, and a transport can land troops on a coast. Railways from 1914 onward are schematic links on the world map, not surveyed lines. Sources and the limits of each political layer are stored on the scenario. Fleet counts are game pieces, not a historical order of battle.

The map wraps from east to west. Panning past Japan continues onto the Americas, and the other way around, on the same projection. The camera recenters by one world width so the copied coast matches the original.

Timeline campaigns and standalone battles use that same map, camera, dice, and Player Board. A battle is a closer view with schematic zones at real coordinates. It is not a separate board. World War I and World War II stay the prominent timeline starts. A timeline event is offered only when its year window, owner, and earlier choices all match. Reaching a year does not declare a war. A choice can spend industry or influence, and it does not move units or roll dice. If the window passes with no choice, the event expires and the log marks that as alternate history.

Gettysburg, morning of 2 July 1863, is the one playable battle. The shared projection cannot separate the ridges, so the playable areas are Chambersburg, Cashtown, Gettysburg, Westminster, and Frederick. The Union holds Gettysburg. Three battle days replace the year clock. Other Civil War battles, and named battles from the World Wars and Vietnam, are library outlines and do not start.

In the Cold War, France and the Viet Minh begin hostile. That is the 1946 outbreak, not an American war. From 1950 through 1954, on the United States turn, and only while France still holds Vietnam, the United States can stay out, send material support, send advisers, or open hostilities. Staying out prevents the later escalation offer. Opening hostilities does not move an army. Hanoi is a Viet Minh seat with its own forces.

An overseas attack has to follow a real route. Land units cross the sea only on a transport, two per ship, and only onto a coast. The route may pass through your own territory, open water, or an ally, and it cannot skip a gap. Ships and aircraft cannot occupy land. A base on your own territory, or on an adjacent ally, lets an aircraft take one extra connection, and only if the route touches that base. A neutral or hostile base does not. Staging an expedition draws the route and does not move units, spend resources, declare war, or roll dice. If the landing is farther than the ships can sail this turn, only the first legal sail can be staged. Human battles still wait for the Roll dice button.

In the 2020 shutdown, five named sea lanes start shut. A shut lane is drawn on the map and listed under Trade lanes, with the theatres and countries at each end. Supply cannot cross that lane. Each supplied theatre on the lane loses 1 industry, and the income line names the lane. A land border is still a route. Escort, with a submarine, destroyer, carrier, or battleship at your end, restores supply and that trade point for you and your allies. Reopen spends 2 influence and restores the lane for everyone, unless the other end is hostile. The turn log records the closure, the escort, and the reopening. Other eras do not use these lanes.

**Start next era** resets ownership, forces, defence, factions, relations, industry, influence, the winner, and the year to the new scenario. It keeps the campaign id, chronicle, seat choice, presentation, mode, play-clock settings, and AI risk. Country ids are mapped: Austria-Hungary's seat passes to Germany, the Ottoman seat to Britain, Russia to the Soviet Union, and the 1939 powers into the 2045 compacts. If two seats would inherit the same country, the player seat keeps it. If your faction held strictly the most territories, the heir begins with 1 extra influence.

## Seats

On this machine:

- Player: orders for the chosen country, and for any country marked human.
- Strategist: a recommendation and the consultation die. No movement.
- Spectator: no orders. Same map as everyone else.

The host chooses whether strategists and spectators are allowed before the campaign starts. Leave seat and rejoin affect only this browser. They do not connect to another player.
