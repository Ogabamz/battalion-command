# Battalion Command

A training wargame that teaches IPB and the combat estimate. You command one battalion in a counter-insurgency operation in North East Nigeria. The game runs like Football Manager: you plan, you issue orders and the engine fights the battle, even when you close the page.

Version 0.1 is a solo, browser-based first version. One scenario, one battalion.

> **Training game only.** The base map shows real ground from open data. The FOB, villages, enemy camps, routes and events are fictional. They do not show any real unit location or operation. Get clearance from the appropriate Army authority before any public release.

## Game time

Game time runs **10 times faster** than real time (`TIME_SCALE = 10` in `js/config.js`). A game period takes 10% of the real period:

| Real time | Game time |
|---|---|
| 1 minute | 10 minutes |
| 1 hour | 10 hours |
| 2.4 hours | 1 day |
| 1 day | 10 days |

The campaign goes on when you are offline. When you open the page again, the engine replays every event that happened while you were away.

## New in v0.2

- **Real ground.** The MSR (A4-7 Konduga-Bama), the Yedseram, Ngadda and Bararam rivers, villages, wetland and woodland come from OpenStreetMap.
- **IPB slide pack.** Steps 1, 2A, 2B, 2C, 3, 4, 5a, 5b, 6 and 7, each with DRAW and WHY. The terrain overlay and the combined obstacle overlay are done for you. Terrain, obstacles and key terrain stay separate overlays.
- **Guided tour** on the first visit (press Tour to see it again).
- **Sgt Musa** gives tips, and a daily checklist shows the next step.
- **Draft the estimate** from your IPB with one click.
- **Replay** the enemy action on the map in the AAR.
- **Promotion** from Lt Col upwards as you earn points.

## The daily cycle

1. **0530H: INTSUM.** Patrol reports, CJTF tips, HUMINT, UAV and SIGINT. Each report has a grade (A-F reliability, 1-6 credibility). Some reports are false.
2. **IPB.** Work through the slide pack. Pick the key terrain, the MLCOA and MDCOA routes and the time window. Put NAIs on the crossings. Link each NAI to a company in the DSO.
3. **Combat estimate.** Mission, specified and implied tasks, constraints, CCIRs, COA comparison and decision.
4. **Orders.** Give each rifle company a task (patrol, ambush, defend the FOB, protect a village, clear the MSR, escort, rest). Set the C-UAS posture, stand-to, air request, CJTF screen and the daily convoy. Orders take 90 game minutes (9 real minutes) to take effect.
5. **Execution.** The enemy follows a hidden plan. Your companies detect it, ambush it, defend or miss it.
6. **0600H next day: AAR.** The game shows the real enemy route on the map. It compares it with your SITEMP and NAIs and gives teaching points.

## Scoring

IPB score per day (100):

- NAI on the real enemy route: 40
- MLCOA objective correct: 15
- MLCOA route correct: 10
- Time window correct: 10
- MDCOA considered: 10
- Estimate complete: 15

Operations score: interdiction +30, attack repelled +15, IED cleared +10, village attacked -40, FOB penetrated -40, casualties count against you. Body count does not decide the score.

## Real challenges in the game

- Night raids on the FOB with armed drones (counter with C-UAS posture and stand-to timing)
- IEDs on the MSR (counter with route clearance before the convoy)
- Attacks on villages (counter with village protection and CJTF early warning)
- Enemy logistics columns crossing the AO
- Fuel limits: mounted patrols use fuel; only convoys bring it
- Fatigue: companies need rest
- Civil confidence: low confidence brings more false reports
- Surrenders when the enemy is weak
- Dry and rainy seasons

## Run it

No build step. Serve the folder with any static web server:

```bash
npm start            # serves on http://localhost:8080
# or
python3 -m http.server 8080
```

Or turn on **GitHub Pages** for this repository (Settings > Pages > Deploy from branch > `main` / root). The game then runs at `https://<user>.github.io/battalion-command/`.

Run the engine tests:

```bash
npm test
```

## Files

| File | Purpose |
|---|---|
| `js/config.js` | Time scale and other settings |
| `js/clock.js` | Game clock (10x real time) |
| `js/scenario.js` | Map, FOB, villages, hidden enemy routes, grid references |
| `js/engine.js` | Enemy plans, INTSUM, resolution, scoring, offline catch-up |
| `js/ui.js` | Map, panels and the game loop |
| `test/` | Engine tests |

## Exercise control

The Exercise tab has DS tools for solo training: pause, skip to the next 0600H, change the time scale, export and import the save file. The DS can read the estimate in the exported save.

## Next versions

1. Online accounts and a shared server, so the clock runs on the server for all players
2. Brigades of players in one sector, with a player brigade commander
3. Instructor red cell that injects events
4. More scenarios: Gwoza and the Mandara hills, the Lake Chad islands, the Timbuktu Triangle
5. Ladders and seasons for courses and syndicates
