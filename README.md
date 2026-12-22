# Meridian

An open-world crime and city-life game that runs in your browser. Drive, ride, sail and fly across three regions: the city of Meridian, the resort town of Marisol across the causeway, and Sundown Valley up Route 9. Take jobs, pull heists, outrun six levels of police, and live a life in between.

The world, vehicles, weapons, sound and music are all made in code with [three.js](https://threejs.org). The only outside assets are the people, which come from Microsoft's Rocketbox avatar library.

**▶ Play it now: https://smr0303.github.io/meridian-world/**

A desktop browser with a keyboard and mouse is needed. Chrome or Edge run it best.

![Downtown Meridian in the afternoon](docs/screenshots/city-day.jpg)

## Screenshots

| | |
|---|---|
| ![Running from the police downtown, with the HUD](docs/screenshots/police-chase.jpg) | ![The neon strip in Marisol at night](docs/screenshots/marisol-strip-night.jpg) |
| **On the run:** three stars downtown | **Marisol at night:** neon palms along the strip |
| ![Main street in Sundown Valley at sunset](docs/screenshots/sundown-valley.jpg) | ![The Meridian skyline at night](docs/screenshots/city-night.jpg) |
| **Sundown Valley:** the desert town up Route 9 | **Meridian at night** |
| ![The map, with everything named](docs/screenshots/map.jpg) | ![A mission's opening scene](docs/screenshots/cutscene.jpg) |
| **The map (M):** every place named, with routes | **Missions open with a scene** |

---

## What's in it

**A world to live in**
- Three regions and two airports, with a full day passing every 24 minutes, plus weather from clear skies to storms.
- People on the streets and the beaches, and traffic that obeys the lights.
- A house with a garage, family who come home for dinner, friends to take along, a partner and pool parties.
- A phone for calls, a taxi and a mechanic, and radio stations in every vehicle.
- Shops, a gun store, a tuning garage, a paint shop, a casino, an arcade, businesses to buy, and a villa.

**Ways to get around**
- Cars, motorbikes, speedboats, jet skis, helicopters and planes.
- Jump out of an aircraft and open a parachute.

**Things to do**
- A **12-chapter story**, three **heists** with two approaches each, and **paid jobs**.
- **Luz Ferreira's chain**: eight more missions in Marisol, opening after chapter 3.
- **Business jobs** at every business you own.
- **Street races**, **gang turf**, and patrol-car, ambulance, fire-truck and taxi work.
- **Frenzies**, **16 stunt jumps**, **50 hidden packages** with rewards, **skydiving rings** and **water courses**.
- Missions open with cutscenes, retry from checkpoints, and award gold, silver or bronze medals. Anything you have passed can be replayed.

**Trouble**
- Nine weapons, usable from cars, bikes, boats and the helicopter.
- **Six levels of heat**, from a patrol car up to the army with a tank and gunships.
- Destruction: cars flip and blow up in chains, fuel stations explode, street furniture breaks.

**Looks**
- Colour grading that follows the time of day, wet streets that reflect the lights, and motion blur at speed.
- A sea with shallows and foam, gulls, a banner plane, neon along the Marisol strip, and fireworks on some nights.
- **Photo mode (P)** with a free camera and filters.

---

## Controls

| Where | Keys |
|---|---|
| On foot | **W A S D** walk · **Shift** run · **Space** jump · **E** use / get in · **F** or **click** punch · **V** first person |
| Driving | **W / S** accelerate, brake, reverse · **A / D** steer · **Space** handbrake · **X** nitro (once fitted) · **E** get out |
| Guns | **1–9** choose a weapon · **click** fire · **R** reload · **hold right click** to aim |
| Planes | **W / S** throttle · **A / D** bank · **↓ / ↑** pull up / push down · lift off above 100 km/h |
| Helicopters | **Space** up · **Shift** down |
| In the air | **E** jump out · **Space** open the parachute |
| Missions | **J** mission log · **Y** retry from the last checkpoint · **Space** skip a cutscene |
| Anywhere | **M** map · **N** phone · **H** help · **P** photo mode · **K** cheats · **G** today's guide · **[ ]** move the clock · **, .** radio · **0** sound |

The words at the top left always say what to do next, and the map (**M**) names everything and plots a route to it.

### Cheats

Press **K**, type a code and press Enter:

| Code | Effect |
|---|---|
| `FULL` | Full health, armour, food, energy and mood |
| `AMMO` / `ARSENAL` / `ENDLESS` | Fill your guns / every weapon / never run out |
| `GODMODE` | Nothing can hurt you |
| `MONEY` | Add $100,000 |
| `CLEAN` / `NOPOLICE` / `WANTED` | Lose the police / they never come / one more star |
| `FIX` / `TURBO` | Repair your vehicle / make it much faster |
| `RIDE` / `BIKE` / `CHOPPER` / `BOAT` | Spawn a fast car, motorbike, helicopter or speedboat |
| `GO` / `HOME` | Jump to your objective / your front door |
| `PASS` / `WIN` | Skip a mission step / complete the mission |
| `DAY` / `NIGHT` / `SUN` / `RAIN` / `STORM` | Time and weather |

---

## Setup guide

### What you need
- [Node.js](https://nodejs.org) **20.19 or newer** (or 22.12+), which comes with npm.
- A desktop browser with WebGL 2: recent Chrome, Edge, Firefox or Safari.
- A computer with a reasonable graphics card. The game draws a full city with shadows and post-processing.

### Run it locally

```bash
git clone https://github.com/Smr0303/meridian-world.git
cd meridian-world
npm ci            # or: npm install
npm run dev
```

Open **http://localhost:5173/**. The first load takes a few seconds while the world is built. Keep the tab in front: browsers slow down background tabs, which stalls loading.

### Build for the web

```bash
npm run build     # writes the playable game to dist/
npm run preview   # serves dist/ at http://localhost:4173/ to check it
```

`dist/` is a static site with relative paths, so it can be hosted from any folder on any static host.

### Publish on GitHub Pages

The repo includes `.github/workflows/pages.yml`, which builds and publishes the game on every push to `main`. On a fork:
1. Go to **Settings → Pages**.
2. Under **Build and deployment**, choose **GitHub Actions**.
3. Push to `main`.

The game appears at `https://<your-user>.github.io/<repo-name>/`.

### Saves

Progress saves automatically in the browser's local storage. Saves are kept per address, so the local copy and the hosted copy have separate saves. Add `?new` to the address to start over.

### Test links

Add these to the address to jump straight in. Test links don't save unless you add `&load`.

| Parameter | What it does |
|---|---|
| `?skip` | Skip the title screen |
| `?at=<place>` | Start at a place: `home`, `bank`, `club`, `casino`, `marisol`, `marina`, `strip`, `villa`, `valley`, `luz`, `skyrings`, `jetski` and more |
| `&t=<hour>` | Set the time, e.g. `&t=21.5` |
| `&weather=clear\|overcast\|rain\|storm\|fog` | Set the weather |
| `&god` `&cash=<n>` `&heat=<1-6>` `&armed=<gun>` | God mode, money, wanted level, a gun in hand |
| `&people=<n>` `&noao` `&nograde` | Fewer people, no ambient occlusion, no colour grading (for slower computers) |

Example: `http://localhost:5173/?at=strip&t=21.5&weather=clear`

### Troubleshooting
- **Black screen or nothing loads:** check that WebGL 2 works in your browser (visit `chrome://gpu` in Chrome) and that hardware acceleration is on.
- **Low frame rate:** try `&noao` and `&people=40`, close other heavy tabs, or make the window smaller.
- **Stuck on loading:** bring the tab to the front, because background tabs are throttled.

---

## Project layout

```
index.html            the page the game draws into
src/main.js           start-up: builds the world, registers every system, runs the frame loop
src/core/             renderer helpers, materials, post-processing, input, audio, physics
src/world/            terrain, sea, roads, buildings, the three regions, sky, weather, lights
src/entities/         the player, people, avatars, cars, boats, helicopters, planes, traffic
src/game/             missions, story, heists, jobs, police, combat, phone, map coach and every other system
src/ui/               the HUD and the map
public/models/people/ the avatar meshes, textures and motion clips (see SOURCES.md)
```

Each game system is a class in its own file with `constructor(game)` and an optional `update(dt)`, registered with one line in `src/main.js`.

---

## Credits

- **[three.js](https://threejs.org)** (MIT) for rendering, and **[Vite](https://vite.dev)** (MIT) for building.
- **[Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox)** (MIT) for the people. The files were converted for the game; sources and the full licence are in [`public/models/people/SOURCES.md`](public/models/people/SOURCES.md).
- **Fraunces** and **Hanken Grotesk** fonts via [Fontsource](https://fontsource.org) (SIL Open Font Licence).
- Every place, person, vehicle and brand in the game is made up.

No licence has been chosen for the game's own code yet, so by default all rights to it are reserved by the author.
