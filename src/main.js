import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import './style.css';
// photo mode must hear keys and the mouse before the phone, the map and the cheat box do, so it loads first
import { Photo } from './game/photo.js';

import { lerp, clamp, rng, nextFrame, smoothstep } from './core/util.js';
import { Physics } from './core/physics.js';
import { Builder } from './core/builder.js';
import { createMaterials } from './core/materials.js';
import { Input } from './core/input.js';
import { Sound } from './core/audio.js';
import { BLOCKS, blockRect, STATIONS, SEA, areaName, AIRPORT } from './world/layout.js';
import { heightAt, createTerrain, createOcean } from './world/terrain.js';
import { Sky } from './world/sky.js';
import { buildRoads } from './world/roads.js';
import { initFacades, FACADE } from './world/facades.js';
import { blockBase, downtownBlock, residentialBlock, apartmentBlock, house, LAWN, PLAZA } from './world/city.js';
import { civicBlock, hospitalBlock, mallBlock, cafeBlock, marketBlock, harborBlock, sportsBlock } from './world/landmarks.js';
import { buildHome } from './world/home.js';
import { buildTower } from './world/office.js';
import { buildPark } from './world/park.js';
import { buildRail } from './world/rail.js';
import { buildAirport } from './world/airport.js';
import { buildCoast } from './world/coast.js';
import { buildMarisol } from './world/marisol.js';
import { buildAirfield } from './world/airfield.js';
import { buildValley } from './world/valley.js';
import { buildBeachCrowd } from './world/beach.js';
import { buildTrees, swayTime } from './world/props.js';
import { initCarMaterials } from './entities/car.js';
import { Player } from './entities/player.js';
import { NPCs } from './entities/npcs.js';
import { Traffic } from './entities/traffic.js';
import { Train } from './entities/train.js';
import { Plane, Airliner } from './entities/plane.js';
import { CameraRig } from './game/camera.js';
import { LightPool } from './game/lights.js';
import { Life } from './game/life.js';
import { Fx } from './game/fx.js';
import { Combat } from './game/combat.js';
import { Heat } from './game/heat.js';
import { Fleet } from './game/fleet.js';
import { Foes } from './game/foes.js';
import { Jobs } from './game/jobs.js';
import { Social } from './game/social.js';
import { Crew } from './game/crew.js';
import { Empire } from './game/empire.js';
import { save, load, wipe } from './game/save.js';
import { Weather } from './game/weather.js';
import { Radio } from './game/radio.js';
import { Phone } from './game/phone.js';
import { Guide } from './game/guide.js';
import { Hud } from './ui/hud.js';
import { Atlas } from './ui/atlas.js';
import { Intro } from './ui/intro.js';
import { Casino } from './game/casino.js';
import { Shops } from './game/shops.js';
import { Story } from './game/story.js';
import { Gangs } from './game/gangs.js';
import { SideJobs } from './game/sidejobs.js';
import { Races } from './game/races.js';
import { Cheats } from './game/cheats.js';
import { Parachute } from './game/parachute.js';
import { WaterRace } from './game/waterrace.js';
import { GradePass, Screen } from './core/post.js';
import { Birds } from './world/birds.js';
import { Fireworks } from './world/fireworks.js';
import { Neon } from './world/neon.js';
import { Stunts } from './game/stunts.js';
import { Trove } from './game/trove.js';
import { Frenzies } from './game/frenzies.js';
import { Breakables } from './game/breakables.js';
import { Chain } from './game/chain.js';
import { BizJobs } from './game/bizjobs.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('scene');
const intro = new Intro(document.getElementById('intro'));
const _v = new THREE.Vector3();

async function boot() {
  intro.progress(0.04, 'Waking');
  await Promise.all([
    document.fonts.load('300 40px "Fraunces Variable"'),
    document.fonts.load('italic 300 40px "Fraunces Variable"'),
    document.fonts.load('600 40px "Hanken Grotesk Variable"'),
  ]).catch(() => {});

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const dpr = Math.min(devicePixelRatio, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.3, 9000);
  camera.position.set(-2500, 560, 620);
  const target = new THREE.WebGLRenderTarget(innerWidth * dpr, innerHeight * dpr, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  // ambient shadow where surfaces meet: under cars, in doorways, at the foot of walls
  const ao = new GTAOPass(scene, camera, innerWidth, innerHeight);
  ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.2, thickness: 0.6, scale: 1.5, samples: 12 });
  ao.blendIntensity = 0.9;
  const fullSize = ao.setSize.bind(ao);
  ao.setSize = (w, h) => fullSize(Math.round(w * 0.5), Math.round(h * 0.5)); // half resolution is plenty for soft shadow
  // the pass draws the scene a second time to learn its shapes; it need not draw what glows, what is
  // see-through, or anything too far away for a metre of soft shadow to show
  const _far = new THREE.Vector3();
  ao._overrideVisibility = function () {
    const cam = camera.position;
    scene.traverse((o) => {
      if (!o.visible) return;
      let skip = o.isPoints || o.isLine || o.userData.noAO;
      if (!skip && o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry.boundingSphere) {
        const bs = o.geometry.boundingSphere;
        skip = _far.copy(bs.center).applyMatrix4(o.matrixWorld).distanceTo(cam) - bs.radius > 130;
      }
      if (skip) { o.visible = false; this._visibilityCache.push(o); }
    });
  };
  if (!params.has('noao')) composer.addPass(ao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.25, 0.55, 1.0);
  composer.addPass(bloom);
  // the last pass tones the picture for the hour and the weather (core/post.js); &nograde shows it plain
  composer.addPass(params.has('nograde') ? new OutputPass() : new GradePass());
  composer.setSize(innerWidth, innerHeight); // the composer was handed a full-size target, so tell it the true size before the first frame
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
  });

  const materials = createMaterials();
  initCarMaterials(materials);
  const physics = new Physics(heightAt);
  const world = {
    scene, materials, physics, b: new Builder(physics, materials), rnd: rng(2026),
    trees: [], spots: [], driveSpots: [], lights: [], tick: [], signs: [], walkLoops: [], sitters: [], standers: [],
    places: {}, tv: { on: false }, sky: null,
  };
  initFacades(world);
  let terrain, ocean, sky, graph;

  const stages = [
    ['Raising the island', () => {
      terrain = createTerrain(scene);
      ocean = createOcean(scene, terrain);
      sky = world.sky = new Sky(scene, renderer);
      sky.setTime(4.55);
    }],
    ['Laying streets', () => { graph = buildRoads(world); }],
    ['Building the city', () => {
      const r = world.rnd, tall = { '3,0': 96, '4,0': 82, '4,1': 128, '4,2': 104 };
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 6; i++) {
          const R = blockRect(i, j), t = BLOCKS[j][i];
          if (t === 'res') residentialBlock(world, R, r);
          else if (t === 'down') downtownBlock(world, R, tall[i + ',' + j], r);
          else if (t === 'apts') apartmentBlock(world, R, r);
          else if (t === 'civic') civicBlock(world, R);
          else if (t === 'hospital') hospitalBlock(world, R, r);
          else if (t === 'mall') mallBlock(world, R, r);
          else if (t === 'cafe') cafeBlock(world, R, r);
          else if (t === 'market') marketBlock(world, R, r);
          else if (t === 'shops') harborBlock(world, R, r);
          else if (t === 'gym') sportsBlock(world, R, r);
          else if (t === 'tower') blockBase(world, R, PLAZA);
          else if (t === 'home') {
            blockBase(world, R, LAWN);
            for (let k = 0; k < 3; k++) house(world, R.x0 + 4 + (k + 0.5) * 36.7, R.z1 - 20, 0, r); // the rest of the block is your estate
          }
        }
      }
    }],
    ['Your house, your office', () => { buildHome(world); buildTower(world); }],
    ['Park, railway, runway', () => { buildPark(world); buildRail(world); buildAirport(world); }],
    ['Beach, harbour, hills', () => { buildCoast(world); }],
    ['Marisol, across the water', () => { buildMarisol(world); }],
    ['Route 9 and the valley', () => { buildAirfield(world); buildValley(world); }],
    ['People on the beaches', () => { buildBeachCrowd(world); }],
    ['Planting trees', () => { world.b.build(scene); buildTrees(scene, world.trees); }],
  ];
  for (let i = 0; i < stages.length; i++) {
    intro.progress(0.08 + (i / stages.length) * 0.8, stages[i][0]);
    await nextFrame();
    await nextFrame();
    stages[i][1]();
  }
  intro.progress(0.92, 'Moving in');
  await nextFrame();

  // ---------------------------------------------------------------- inhabitants and machines
  const P = world.places;
  const input = new Input(canvas);
  const audio = new Sound();
  const hud = new Hud(document.getElementById('hud'), document.getElementById('fade'));
  const player = new Player(world);
  let plane = new Plane(world); // yours, or the Marisol Field one while you are in it
  const planes = [plane, new Plane(world, { x: P.planeStand2.x, z: P.planeStand2.z, yaw: Math.PI / 2 }, 0x2a8fb8)];
  const train = new Train(world);
  const airliner = new Airliner(world);
  const traffic = new Traffic(world, graph, 92);
  const npcs = new NPCs(world, Number(params.get('people') ?? 260));
  const rig = new CameraRig(camera, physics);
  const pool = new LightPool(scene, world.lights);
  const fx = (world.fx = new Fx(scene));
  player.teleport(P.homeFront.x, P.homeFront.z, P.homeFrontYaw);
  let car = null; // the car you are driving, or drove last

  const game = {
    world, sky, camera, input, audio, hud, player, car, plane, train, airliner, traffic, npcs, rig, fx, ao,
    godmode: params.has('god'), params,
    marks: [], // what the small map shows: push { kind: 'dot', color, pos }; pos null hides it
    mods: [], // extra systems: each has update(dt, t, input), with input null when you cannot act
    saves: [], // { key, get(), set(data) }: what each system wants written into the saved game
    sideJobs: [], // { toggle(car) }: asked in turn when T is pressed at the wheel; the first to return true has it
    vehicle: null, inside: true, area: '', state: 'boot', time: 0, speedNow: 0,
    rate: 1, // how fast the world runs: 0 holds everything still
    focusPos: new THREE.Vector3(),
    focus() {
      if (player.mode === 'down') return { kind: 'foot', pos: player.body, yaw: player.yaw, speed: 0 };
      if (this.vehicle && this.vehicle === car) return { kind: 'car', pos: car.pos, yaw: car.yaw, speed: car.speed };
      if (this.vehicle === plane) return { kind: 'plane', pos: plane.pos, yaw: plane.yaw, speed: plane.v };
      if (this.vehicle && this.vehicle.kind) return { kind: this.vehicle.kind, pos: this.vehicle.pos, yaw: this.vehicle.yaw, speed: this.vehicle.speed }; // a boat or a helicopter
      if (this.vehicle === train) {
        if (!this.inside) return { kind: 'train', pos: train.pos, yaw: train.yaw + 0.55, speed: train.v };
        train.seat.getWorldPosition(_v);
        _v.y += 1.2;
        return { kind: 'seat', pos: train.pos, eye: _v, baseYaw: train.cars[0].g.rotation.y + Math.PI / 2, speed: train.v };
      }
      return { kind: 'foot', pos: player.pos, yaw: player.yaw, speed: player.speed };
    },
    startPlay() {
      this.state = 'play';
      this.bootMs = Math.round(performance.now()); // how long the page took to get here
      input.enabled = true;
      hud.show(true);
      // pick up where you left off, unless this is a test link or a fresh start was asked for
      if (params.has('new')) wipe();
      this.canSave = !params.has('at') || params.has('load');
      const old = this.canSave ? load(this) : null;
      if (old) {
        sky.setTime(old.hours);
        sky.day = old.day;
        hud.toast(`Welcome back. Day ${old.day}, $${old.life.money.toLocaleString('en-US')} in your pocket.`);
      } else hud.toast('Good morning. The words at the top left always say what to do next.');
    },
  };
  world.game = game;
  game.life = new Life(game);
  const fleet = (game.fleet = new Fleet(game));
  const combat = (game.combat = new Combat(game));
  const heat = (game.heat = new Heat(game, graph));
  const foes = (game.foes = new Foes(game));
  const jobs = (game.jobs = new Jobs(game));
  const crew = (game.crew = new Crew(game));
  const social = (game.social = new Social(game));
  const empire = (game.empire = new Empire(game));
  // your cars: the roadster on the drive, the rest in their bays
  car = game.car = fleet.add(P.homeCar.pos.x, P.homeCar.pos.z, P.homeCar.yaw, { style: 'roadster', color: 0xe2632a, owned: true });
  [['coupe', 0xc9ced6], ['super', 0xf2c230], ['muscle', 0x15171b], ['suv', 0xe9e4d8], ['coupe', 0x1f4e8c]].forEach(([style, color], i) => {
    const bay = P.garage[i];
    fleet.add(bay.pos.x, bay.pos.z, bay.yaw, { style, color, owned: true });
  });
  fleet.light(car);
  fleet.populate();
  // Marisol: boats at the marina, a bike where the causeway lands
  P.marinaBerths.slice(0, 3).forEach((m, i) => fleet.addBoat(m.x, m.z, m.yaw, i === 1 ? { color: 0x1d2228, trim: 0xb3261e, name: 'Marlin 21 Sport' } : {}));
  fleet.addBike(P.city2Door.x + 3, P.city2Door.z + 2.5, Math.PI / 2, { color: 0xf2c230 });
  (world.pins ||= []).push(['Fresh Coat', P.spray.x, P.spray.z - 10]);
  game.sideJobs.push({ toggle: (c) => (jobs.cab || jobs.isCab(c) ? (jobs.toggleCab(), true) : false) });
  // --- modules: each new system adds itself here with one line, game.mods.push(game.name = new Name(game));
  game.mods.push(game.atlas = new Atlas(game));
  game.mods.push(game.weather = new Weather(game));
  game.mods.push(game.radio = new Radio(game));
  game.mods.push(game.phone = new Phone(game));
  game.mods.push(game.casino = new Casino(game));
  game.mods.push(game.shops = new Shops(game));
  game.mods.push(game.story = new Story(game));
  game.graph = graph; // the street crossings and what joins them, for anything that drives itself
  game.mods.push(game.gangs = new Gangs(game));
  game.mods.push(game.sidejobs = new SideJobs(game));
  game.mods.push(game.races = new Races(game));
  game.mods.push(game.cheats = new Cheats(game));
  game.mods.push(game.parachute = new Parachute(game));
  game.mods.push(game.waterrace = new WaterRace(game));
  game.mods.push(game.photo = new Photo(game));
  game.mods.push(game.screen = new Screen(game));
  game.mods.push(game.birds = new Birds(game));
  game.mods.push(game.fireworks = new Fireworks(game));
  game.mods.push(game.neon = new Neon(game));
  game.mods.push(game.stunts = new Stunts(game));
  game.mods.push(game.trove = new Trove(game));
  game.mods.push(game.frenzies = new Frenzies(game));
  game.mods.push(game.breakables = new Breakables(game));
  game.mods.push(game.chain = new Chain(game));
  game.mods.push(game.bizjobs = new BizJobs(game));
  game.guide = new Guide(game);
  game.save = () => save(game);
  game.renderer = renderer;
  window.meridian = game;

  // ---------------------------------------------------------------- getting in and out
  const leftOf = (pos, yaw, d) => ({ x: pos.x + Math.cos(yaw) * d, z: pos.z - Math.sin(yaw) * d });
  const enter = (v, anchor, pose) => {
    combat.draw(false);
    player.mount(anchor, pose);
    game.vehicle = v;
    rig.snap(game.focus());
  };
  const drive = (c) => {
    car = game.car = c;
    fleet.light(c);
    enter(c, c.seat, 'drive');
    if (jobs.isCab(c) && !jobs.cab) hud.toast('This is a cab. Press T to take fares.');
  };
  game.drive = drive;
  const leave = (x, z, yaw, y = null) => {
    player.dismount(x, z, yaw, y);
    game.vehicle = null;
    rig.snap(game.focus());
  };
  /** Out of whatever you are in, at once. */
  game.eject = () => {
    const v = game.vehicle;
    if (!v) return;
    if (v === car) { const p = leftOf(car.pos, car.yaw, 1.75); leave(p.x, p.z, car.yaw); }
    else if (v === plane) leave(plane.pos.x, plane.pos.z, plane.yaw, plane.pos.y);
    else if (v.kind) { const e = v.exit(); leave(e.x, e.z, e.yaw, e.y); }
    else if (v === train) { train.seat.getWorldPosition(_v); leave(_v.x, _v.z, train.yaw, _v.y); }
  };
  game.planes = planes;
  for (const pl of planes) {
    world.spots.push({ pos: pl.pos, r: 7, first: true, label: pl === planes[0] ? 'Fly your plane' : 'Fly the Marisol Field plane', act: () => { plane = game.plane = pl; enter(pl, pl.seat, 'drive'); } });
  }
  for (const st of STATIONS) {
    world.spots.push({
      pos: st.platform, r: 22, first: true, when: () => train.docked === st,
      label: () => `Board the Skyline · next stop ${train.nextStop.name}`,
      act: () => { game.inside = true; enter(train, train.seat, 'sit'); },
    });
  }

  game.enter = enter;
  game.leave = leave;

  function controlVehicle(dt) {
    const use = input.hit('KeyE') || (!combat.riding && input.hit('KeyF')); // with a gun out, F fires it
    if (game.vehicle === car) {
      // somewhere you drive into to get something done
      const bay = car.kmh < 25 && world.driveSpots.find((s) => Math.hypot(s.pos.x - car.pos.x, s.pos.z - car.pos.z) < s.r);
      hud.prompt(bay ? bay.label(game) : null, 'R');
      if (bay && input.hit('KeyR')) bay.act(game);
      if (input.hit('KeyT')) game.sideJobs.some((s) => s.toggle(car));
      if (use && car.kmh < 15) {
        const p = leftOf(car.pos, car.yaw, 1.75);
        leave(p.x, p.z, car.yaw);
      } else if (car.inWater) {
        game.life.scene('Fished out', car.owned ? `Your ${car.name} is back at the house` : 'The car is gone', 0, () => {
          const wet = car;
          leave(P.homeFront.x, P.homeFront.z, P.homeFrontYaw);
          if (wet.owned) wet.reset();
          else {
            fleet.remove(wet);
            car = game.car = fleet.cars[0];
            fleet.light(car);
          }
        });
      }
    } else if (game.vehicle === plane) {
      const stopped = !plane.airborne && plane.v < 2;
      const high = plane.airborne && plane.altitude > 40 && !!game.parachute;
      hud.prompt(stopped && plane.throttle < 0.05 && plane.flown ? 'Get out' : high ? 'Jump out with a parachute' : null);
      if (use && stopped) {
        const p = leftOf(plane.pos, plane.yaw, 2.4);
        leave(p.x, p.z, plane.yaw);
      } else if (use && high) game.parachute.bail(plane); // game/parachute.js
      if (plane.event) {
        const ev = plane.event;
        plane.event = null;
        if (ev === 'landed') {
          if (plane.maxAlt > 40) hud.toast('Wheels down. Nicely done.');
        } else {
          game.life.scene(ev === 'ditched' ? 'Into the sea' : 'A hard landing', 'The plane is back on its stand', 0, () => {
            plane.reset();
            rig.snap(game.focus());
          });
        }
      }
    } else if (game.vehicle.kind) {
      game.vehicle.control(game, use, leave);
    } else if (game.vehicle === train) {
      const st = train.docked;
      hud.prompt(st ? `Step off at ${st.name}` : null);
      if (input.hit('KeyV')) game.inside = !game.inside;
      if (use && st) leave(st.platform.x, st.platform.z, st.yaw, st.platform.y);
    }
  }

  function controlOnFoot(dt) {
    player.update(dt, input, rig.yaw);
    if (input.hit('KeyV')) rig.firstPerson = !rig.firstPerson;
    // the nearest thing worth using
    let best = null, bd = Infinity, ride = null;
    if (player.mode === 'foot') {
      ride = fleet.near(player.pos);
      for (const s of world.spots) {
        const dy = s.pos.y - player.pos.y;
        if (dy > 2.4 || dy < -2.4) continue;
        const d = Math.hypot(s.pos.x - player.pos.x, s.pos.z - player.pos.z);
        if (d >= s.r || (s.when && !s.when())) continue;
        const rank = s.first ? d - 1000 : d; // vehicles and trains outrank furniture
        if (rank < bd) { best = s; bd = rank; }
      }
    }
    const use = input.hit('KeyE') || (!combat.armed && input.hit('KeyF'));
    if (player.mode === 'seated') hud.prompt('Stand up', 'W');
    else if (ride) hud.prompt(ride.label);
    else hud.prompt(best ? (typeof best.label === 'function' ? best.label(game) : best.label) : null);
    if (ride && use && ride.ride) enter(ride.ride, ride.ride.seat, ride.ride.pose);
    else if (ride && use) drive(fleet.take(ride));
    else if (best && use) best.act(game);
    else if (!combat.armed && player.mode === 'foot' && (input.mouseHit(0) || input.hit('KeyF'))) combat.punch();
    if (player.pos.y < -40) player.teleport(P.homeFront.x, P.homeFront.z, P.homeFrontYaw);
  }

  // ---------------------------------------------------------------- frame
  const timer = new THREE.Timer();
  let areaClock = 0, hudClock = 0, lastHours = sky.hours, saveClock = 12;
  const law = [...Array(14)].map(() => ({ kind: 'dot', color: '#6a9bff' }));
  const work = jobs.list.map((j) => ({ kind: 'dot', color: '#ffc23a', at: j.at }));
  const mark = { car: { kind: 'dot', color: '#e2632a' }, plane: { kind: 'dot', color: '#7fd6c8' }, train: { kind: 'dot', color: '#ffb677' }, goal: { kind: 'goal' }, me: { kind: 'me' } };
  const marks = game.marks; // modules may already have added their own
  marks.push(mark.car, mark.plane, mark.train, ...fleet.marks, ...work, ...law, mark.goal, mark.me);
  const obstacles = [];
  const COAST = { gas: 0, turn: 0, hand: false };
  const slide = { score: 0, hold: 0, shown: 0, best: 0 };
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

  /** Tyre smoke and rubber on the road behind a sliding car. Returns how loudly the tyres complain, 0..1. */
  function tyres(c) {
    const amount = c.grounded ? Math.max(c.drift, c.locked ? 0.55 : 0) : 0;
    if (amount < 0.12 || !c.group.visible) { c.trail = null; return 0; }
    const s = Math.sin(c.yaw), k = Math.cos(c.yaw), S = c.S, y = c.pos.y + 0.035;
    const now = [];
    for (const side of [1, -1]) {
      const x = c.pos.x - s * S.wz + k * S.wx * side, z = c.pos.z - k * S.wz - s * S.wx * side;
      if (Math.random() < amount * 1.2) fx.smoke(x, y + 0.15, z, c.vx * 0.25, c.vz * 0.25, amount);
      now.push(x, z);
    }
    if (!c.trail) c.trail = now;
    else if (Math.hypot(now[0] - c.trail[0], now[1] - c.trail[1]) > 0.4) {
      for (let i = 0; i < 4; i += 2) {
        fx.quad(_a.set(c.trail[i] - k * 0.11, y, c.trail[i + 1] + s * 0.11), _b.set(c.trail[i] + k * 0.11, y, c.trail[i + 1] - s * 0.11),
          _c.set(now[i] + k * 0.11, y, now[i + 1] - s * 0.11), _d.set(now[i] - k * 0.11, y, now[i + 1] + s * 0.11), 0.2 + amount * 0.4);
      }
      c.trail = now;
    }
    return amount;
  }

  /** Two cars may not share the same piece of road. */
  function collide(a, b) {
    const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, d = Math.hypot(dx, dz), R = (a.S.bike ? 0.75 : 1.65) + (b.S.bike ? 0.75 : 1.65);
    if (d >= R || d < 0.01) return 0;
    const nx = dx / d, nz = dz / d, push = (R - d) / 2;
    a.pos.x += nx * push; a.pos.z += nz * push;
    b.pos.x -= nx * push; b.pos.z -= nz * push;
    const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (vn >= 0) return 0;
    a.vx -= nx * vn * 0.55; a.vz -= nz * vn * 0.55;
    b.vx += nx * vn * 0.55; b.vz += nz * vn * 0.55;
    return Math.min(1, -vn / 12);
  }

  function frame() {
    requestAnimationFrame(frame);
    timer.update();
    const real = Math.min(timer.getDelta(), 0.05) * game.rate;
    const dt = real * (combat.dying > 0 ? 0.3 : 1); // the world slows as you fall
    const t = (game.time += dt);
    const playing = game.state === 'play';
    const driving = !!game.vehicle && game.vehicle === car;
    let squeal = 0, ctl = driving ? COAST : null;

    if (playing && !game.life.busy && combat.dead) {
      ctl = null;
      player.update(dt, null, rig.yaw);
    } else if (playing && !game.life.busy) {
      if (input.hit('KeyH')) hud.toggle('help');
      if (input.hit('KeyM')) hud.toggle('map'); // the map notices and draws itself: see ui/atlas.js
      if (input.hit('Escape')) hud.closeSheets();
      if (input.hit('KeyG')) game.guide.on = !game.guide.on;
      if (input.hit('KeyP')) game.photo?.enter(); // photo mode: game/photo.js
      if (input.hit('Digit0')) hud.toast(audio.toggle() ? 'Sound off.' : 'Sound on.');
      if (input.hit('KeyB') && crew.list.length) {
        social.out = null;
        crew.drop();
        hud.toast('Everyone has gone home.');
      }
      if (input.hit('BracketRight')) sky.setTime(sky.hours + 1);
      if (input.hit('BracketLeft')) sky.setTime(sky.hours - 1);
      input.enabled = !hud.sheetOpen;
      if (hud.sheetOpen) input.release();
      const keys = hud.sheetOpen ? null : input;
      player.armed = rig.armed = combat.armed;
      player.aim = clamp(0.08 - rig.pitch, -0.9, 0.9);
      rig.zoomed = combat.armed && input.mouseDown(2);
      if (game.vehicle) controlVehicle(dt);
      else controlOnFoot(dt);
      combat.update(dt, keys);
      social.update(dt, t, keys);
      if (driving && keys) ctl = { gas: keys.axis(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']), turn: keys.axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']), hand: keys.down('Space') };
      for (const pl of planes) pl.update(dt, game.vehicle === pl ? keys : null);
      if (!game.vehicle && plane !== planes[0]) plane = game.plane = planes[0]; // out of the other aircraft: yours is the one from Meridian again
      if (game.vehicle) player.update(dt, null, 0);
    } else {
      player.update(dt, null, rig.yaw);
      combat.update(dt, null);
      social.update(dt, t, null);
    }
    fleet.update(dt, driving ? car : null, ctl);
    fleet.sail(dt);
    combat.afterlife(real);
    train.update(dt);
    airliner.update(dt);
    obstacles.length = 0;
    obstacles.push(player.pos);
    for (const c of fleet.cars) obstacles.push(c.pos);
    for (const c of heat.cars) obstacles.push(c.pos);
    traffic.update(dt, t, obstacles, game.focusPos);
    // a car more than 1.3 km away is a speck, and each one is ten meshes: not drawn from there
    for (const c of traffic.cars) if (!(c.away > 0)) c.group.visible = (c.x - camera.position.x) ** 2 + (c.z - camera.position.z) ** 2 < 1.69e6;
    heat.update(dt, t);
    foes.update(dt);
    crew.update(dt);
    jobs.update(dt, t);
    empire.update(dt, t);
    const acting = playing && !game.life.busy && !combat.dead && !hud.sheetOpen ? input : null;
    for (const m of game.mods) m.update?.(dt, t, acting);
    // keep the game written down, but never in the middle of trouble
    if (playing && game.canSave && (saveClock -= real) <= 0) {
      saveClock = 12;
      if (!game.life.busy && !combat.dead && !heat.level && !jobs.active) save(game);
    }

    // cars against cars, and against people
    let crash = 0;
    if (driving) {
      crash = Math.max(car.bump, traffic.bump(car));
      npcs.sweep(car, (n, out) => {
        crash = Math.max(crash, 0.5);
        npcs.alarm(car.pos.x, car.pos.z, 28);
        heat.crime(out === 'killed' ? 'kill' : 'ram');
        if (out === 'killed') combat.reap('person', n);
      });
      heat.sweep(car);
      foes.sweep(car);
      for (const other of fleet.cars) if (other !== car) crash = Math.max(crash, collide(car, other));
      if (crash > 0.5) combat.hitCar('own', car, crash * 9);
      if (car.S.bike && crash > 0.5) combat.unseat(car, crash); // a bike does not shrug off what a car does
    }
    for (const pc of heat.cars) {
      let hard = traffic.bump(pc);
      for (const c of fleet.cars) {
        const hit = collide(pc, c);
        if (c === car) hard = Math.max(hard, hit);
        if (hit > 0.3 && c === car && driving) combat.hitCar('own', car, hit * 14);
      }
      if (driving) crash = Math.max(crash, hard);
      for (const other of heat.cars) if (other !== pc) collide(pc, other);
      squeal = Math.max(squeal, tyres(pc) * clamp(1 - pc.pos.distanceTo(camera.position) / 60, 0, 1));
    }
    squeal = Math.max(squeal, tyres(car));
    if (crash > 0.22) {
      rig.shake = Math.max(rig.shake, crash * 0.4);
      audio.thud(crash);
      slide.score = 0;
    }
    // a drift is scored while it lasts and kept if you bring it home clean
    if (driving && car.drift > 0.25 && car.grounded) {
      slide.score += car.kmh * car.drift * dt * 4;
      slide.hold = 1.2;
    } else if (slide.score > 0 && (slide.hold -= dt) <= 0) {
      if (slide.score > 120) {
        slide.shown = 1.6;
        slide.last = Math.round(slide.score);
        if (slide.last > slide.best) slide.best = slide.last;
      }
      slide.score = 0;
    }
    slide.shown -= dt;
    hud.drift(slide.score > 40 ? Math.round(slide.score) : slide.shown > 0 ? slide.last : null, slide.score <= 40 && slide.shown > 0);

    const f = game.focus();
    game.focusPos.copy(f.pos);
    game.speedNow = f.speed || 0;
    if (game.state === 'play') rig.update(dt, hud.sheetOpen || combat.dead ? null : input, f);
    else if (game.state !== 'boot') intro.update(dt);
    player.root.visible = !(f.kind === 'seat' || (f.kind === 'car' && !car.S.open) || (f.kind === 'foot' && (rig.firstPerson || rig.scope) && player.mode !== 'down')) || game.state !== 'play';

    for (const fn of world.tick) fn(dt, t, game.focusPos);
    npcs.update(dt, camera.position, player.mode === 'foot' && playing ? player.pos : null);
    fx.daylight = lerp(0.14, 1, sky.dayLight);
    fx.update(dt, camera, renderer.domElement.height);
    sky.shadowRange = clamp(60 + Math.max(0, camera.position.y - game.focusPos.y) * 2.2 + (f.kind === 'plane' ? 120 : 0) + (playing ? 50 : 260), 100, 620);
    sky.update(dt, camera, playing ? game.focusPos : _v.copy(camera.position).setY(0));
    pool.update(dt, camera.position, sky.night);

    // everything that follows the hour
    const n = sky.night;
    materials.night.material.color.setScalar(n);
    FACADE.night.value = n;
    FACADE.day.value = sky.dayLight;
    for (const s of world.signs) s.mat.color.setScalar(lerp(1, s.glow, n));
    materials.headlight.material.color.setScalar(lerp(0.9, 2.2, n));
    materials.taillight.material.color.setRGB(lerp(0.55, 2.6, n), lerp(0.06, 0.2, n), lerp(0.05, 0.14, n));
    fleet.lamp.intensity = driving ? n * 300 : 0;
    renderer.toneMappingExposure = lerp(0.96, 1.22, n);
    bloom.strength = lerp(0.2, 0.36, n);
    swayTime.value = t;
    const u = ocean.uniforms;
    u.uTime.value = t;
    u.uSunDir.value.copy(sky.lightDir);
    u.uSunColor.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity / 3);
    u.uTop.value.copy(sky.top);
    u.uHorizon.value.copy(sky.horizon);
    u.uFog.value.copy(sky.fogColor);
    u.uFogDensity.value = scene.fog.density;
    u.uLight.value = lerp(0.07, 1, sky.dayLight);
    ocean.mesh.position.x = camera.position.x;
    ocean.mesh.position.z = camera.position.z;

    // sound
    const eng = { gain: 0, freq: 60, cutoff: 300 };
    if (playing && driving) { eng.gain = 0.05 + Math.min(0.05, Math.abs(car.accel) * 0.004); eng.freq = (46 + car.kmh * 0.72) * (car.S.bike ? 1.7 : 1); eng.cutoff = 260 + car.kmh * 6; }
    if (playing && game.vehicle && game.vehicle.kind) Object.assign(eng, game.vehicle.engine());
    if (playing && game.vehicle === plane) { eng.gain = 0.04 + plane.throttle * 0.07; eng.freq = 58 + plane.throttle * 62 + plane.v * 0.4; eng.cutoff = 420 + plane.throttle * 700; }
    if (playing && game.vehicle === train) { eng.gain = 0.025 + train.v * 0.0018; eng.freq = 40 + train.v * 3.2; eng.cutoff = 220 + train.v * 12; }
    const speed = Math.abs(f.speed || 0);
    const shore = smoothstep(200, 30, Math.abs(heightAt(camera.position.x, camera.position.z) - SEA) * 14) * smoothstep(120, 10, camera.position.y);
    audio.mix(eng, clamp(speed / 55 + camera.position.y / 900, 0, 1) * (game.state === 'boot' ? 0 : 1), game.state === 'boot' ? 0 : shore, playing ? squeal : 0, playing ? heat.siren : 0, playing ? Math.max(heat.rotor, fleet.rotor) : 0, playing ? social.loud : 0);

    // display
    if (playing) {
      hudClock -= dt;
      const hours = sky.hours;
      let dh = hours - lastHours;
      if (dh < -12) dh += 24;
      if (dh > 0 && dh < 0.2) game.life.update(dt, dh);
      if (dh > 0) empire.tick(dh);
      lastHours = hours;
      game.guide.update(dt, t);
      if (hudClock <= 0) {
        hudClock = 0.1;
        hud.time(hours, sky.day);
        hud.life(game.life);
        hud.guide(game.guide.text, game.guide.sub, game.guide.on, game.guide.title);
        hud.job(jobs.prog);
        hud.keys(driving ? (car.S.bike ? 'bike' : 'car') : game.vehicle && game.vehicle.kind ? game.vehicle.kind : game.vehicle === plane ? 'plane' : game.vehicle === train ? 'train' : player.mode === 'seated' ? 'seated' : combat.armed ? 'armed' : 'foot');
        hud.heat(heat.level, heat.note());
        hud.weapon(combat.shown, combat.ready ? combat.mag : null, combat.spare, combat.reloading > 0);
        if (driving) hud.gauge(Math.round(car.kmh), 'km/h', [[car.name, ''], ['Gear', car.speed < -0.5 ? 'R' : car.kmh < 1 ? 'P' : 'D'], ...(slide.best ? [['Best drift', slide.best.toLocaleString('en-US')]] : [])]);
        else if (game.vehicle === plane) hud.gauge(Math.round(plane.kmh), 'km/h', [['Altitude', Math.round(plane.altitude) + ' m'], ['Throttle', Math.round(plane.throttle * 100) + '%'], [plane.airborne ? (plane.v < 24 ? 'Stall' : 'Flying') : plane.kmh > 97 ? 'Pull up' : 'On the ground', '']]);
        else if (game.vehicle && game.vehicle.kind) hud.gauge(...game.vehicle.gauge());
        else if (game.vehicle === train) hud.gauge(Math.round(train.v * 3.6), 'km/h', [['Skyline', train.state === 'dwell' ? STATIONS[train.next].name : 'next ' + train.nextStop.name]]);
        else hud.gauge(null);
        mark.car.pos = driving ? null : car.pos;
        mark.plane.pos = game.vehicle === plane ? null : plane.pos;
        mark.train.pos = train.pos;
        mark.goal.pos = game.guide.target;
        for (const w of work) w.pos = !jobs.active && !heat.level ? w.at : null;
        mark.me.pos = game.focusPos;
        mark.me.yaw = f.kind === 'seat' ? train.yaw : f.yaw;
        const units = [...(heat.chopper.on ? [heat.chopper.pos] : []), ...heat.craft.map((b) => b.pos), ...heat.cars.filter((c) => c.unit.state !== 'dead').map((c) => c.pos), ...heat.cops.filter((c) => !c.fall)];
        law.forEach((m, i) => (m.pos = units[i] || null));
      }
      areaClock -= dt;
      if (areaClock <= 0) {
        areaClock = 0.6;
        const a = game.player.pos.y > 100 && !game.vehicle && game.player.mode !== 'sky' && game.focusPos.x < 1000 ? 'Meridian Tower' : areaName(game.focusPos.x, game.focusPos.z);
        if (a !== game.area) {
          const lat = 12.5 - game.focusPos.z / 20000, lon = 4.5 - game.focusPos.x / 20000;
          const dm = (v) => `${String(Math.floor(v)).padStart(2, '0')}°${String(Math.floor((v % 1) * 60)).padStart(2, '0')}′`;
          if (game.area) hud.banner(a, `${dm(lat)} N  ·  ${dm(lon)} W`);
          game.area = a;
          hud.area(a);
        }
      }
    }
    input.endFrame(dt);
    composer.render();
  }

  // compile everything once so the first second of film is smooth
  sky.bakeEnv();
  renderer.compile(scene, camera);
  frame();

  const at = params.get('at');
  if (params.has('skip') || at) {
    document.querySelector('.boot').classList.add('gone');
    sky.setTime(Number(params.get('t') ?? 7));
    sky.rate = params.has('freeze') ? 0 : 1 / 60;
    const spots = {
      home: [P.homeDoor.x, P.homeDoor.z, P.homeFrontYaw + Math.PI, P.homeDoor.y], terrace: [P.terrace.x, P.terrace.z, P.homeFrontYaw, P.terrace.y],
      tower: [P.towerDoor.x, P.towerDoor.z, -Math.PI / 2], office: [P.desk.x, P.desk.z - 3, 0, P.desk.y], deck: [P.deck.x, P.deck.z, 0, P.deck.y],
      park: [P.lakeBench.x, P.lakeBench.z + 4, Math.PI, P.lakeBench.y], cafe: [P.cafeDoor.x, P.cafeDoor.z, Math.PI / 2],
      station: [STATIONS[0].platform.x, STATIONS[0].platform.z, 0, STATIONS[0].platform.y], airport: [AIRPORT.plane.x - 3, AIRPORT.plane.z - 5, 1],
      beach: [P.pierEnd.x, P.pierEnd.z - 150, 0], pier: [P.pierEnd.x, P.pierEnd.z, 0, P.pierEnd.y], hills: [P.observatory.x, P.observatory.z, 0, P.observatory.y],
      guns: [P.gunDoor.x, P.gunDoor.z, 0], police: [P.policeFront.x, P.policeFront.z, 0], hospital: [P.hospitalFront.x, P.hospitalFront.z, 0],
      bank: [P.bankDoor.x, P.bankDoor.z, 0], club: [P.clubDoor.x, P.clubDoor.z, Math.PI], garage: [P.garage[2].pos.x, P.garage[2].pos.z + 8, 0], hall: [P.hallDoor.x, P.hallDoor.z, P.homeFrontYaw + Math.PI],
      gym: [P.gym.x - 4, P.gym.z, Math.PI / 2], fuel: [P.fuel.x, P.fuel.z, 0], market: [-65, 150, 0],
      marisol: [P.city2Center.x, P.city2Center.z, Math.PI], arrive: [P.city2Door.x, P.city2Door.z, -Math.PI / 2], strip: [P.stripA.x, P.stripA.z, 0],
      marina: [P.marinaQuay.x, P.marinaQuay.z, 0], dock: [P.marina.x, P.marina.z, 0, P.marina.y], bridge: [P.bridgeA.x, P.bridgeA.z, -Math.PI / 2],
      hotel: [P.hotelDoor.x, P.hotelDoor.z, Math.PI / 2], beachbar: [P.beachBarDoor.x, P.beachBarDoor.z, -Math.PI / 2],
      casino: [P.casinoDoor.x, P.casinoDoor.z, Math.PI / 2], arcade: [P.arcadeDoor.x, P.arcadeDoor.z, Math.PI / 2], diner: [P.dinerDoor.x, P.dinerDoor.z, Math.PI / 2], motel: [P.motelDoor.x, P.motelDoor.z, 0],
      boutique: [P.boutiqueDoor.x, P.boutiqueDoor.z, 0], dealer: [P.dealerDoor.x, P.dealerDoor.z, Math.PI], tuning: [P.tuning.x, P.tuning.z, 0], stadium: [P.stadiumGate.x, P.stadiumGate.z, 2.4],
      villa: [P.villaDoor.x, P.villaDoor.z, Math.PI], threads: [P.threads.x - 3, P.threads.z, Math.PI / 2],
      valley: [P.valleyTown.x, P.valleyTown.z, Math.PI / 2], route9: [P.route9A.x, P.route9A.z, Math.PI / 2], gate: [P.valleyGate.x, P.valleyGate.z, Math.PI], cinderdiner: [P.cinderDinerDoor.x, P.cinderDinerDoor.z, Math.PI],
      supply: [P.supplyDoor.x, P.supplyDoor.z, Math.PI], sundown: [P.sundownMotel.x, P.sundownMotel.z + 3, Math.PI], canyon: [P.canyonWest.x, P.canyonWest.z, Math.PI / 2], lookout: [P.lookout.x, P.lookout.z, Math.PI, P.lookout.y],
      ranch: [P.ranchSouth.x, P.ranchSouth.z, Math.PI], field2: [P.field2.x, P.field2.z, Math.PI], stand2: [P.planeStand2.x - 3, P.planeStand2.z - 5, 1],
      skyrings: [P.field2Apron.x - 20, P.field2Apron.z + 3, Math.PI],
      jetski: [P.pierEnd.x, P.pierEnd.z - 12, Math.PI, P.pierEnd.y],
      luz: [P.tuning.x + 9, P.tuning.z - 3, -Math.PI / 2],
    }[at];
    if (params.has('cash')) game.life.money = Number(params.get('cash'));
    if (params.has('heat')) setTimeout(() => heat.alarm(Number(params.get('heat'))), 1500);
    if (spots) player.teleport(...spots);
    else if (at && at.includes(',')) player.teleport(...at.split(',').map(Number));
    rig.snap(game.focus());
    addEventListener('pointerdown', () => audio.start(), { once: true });
    game.startPlay();
    if (params.has('armed')) combat.select(params.get('armed') || 'pistol');
    return;
  }
  await intro.gate();
  audio.start();
  game.state = 'film';
  intro.start(game);
}

boot().catch((err) => {
  console.error(err);
  intro.progress(0, 'Something failed to load. See the console.');
});
