import * as THREE from 'three';
import { Car, CARS, charCar } from '../entities/car.js';
import { Boat } from '../entities/boat.js';
import { Heli, helipad } from '../entities/heli.js';
import { PIER, AIRPORT, HOME } from '../world/layout.js';
import { clamp, angleDelta } from '../core/util.js';

/**
 * Everything you can get into. `cars` are the land machines, motorbikes included: the ones you
 * own, parked at the house, and whatever you have taken off the road (cars in traffic and police
 * cars become one of these the moment you take them). `rides` are the boats and helicopters,
 * which look after their own controls.
 */
export class Fleet {
  constructor(game) {
    this.g = game;
    this.cars = [];
    // one pair of working headlamps, moved to whichever car you are driving
    this.lamp = new THREE.SpotLight(0xfff1d6, 0, 85, 0.62, 0.75, 1.1);
    this.lamp.position.set(0, 0.8, 2);
    this.lamp.target.position.set(0, -0.4, 14);
    this.rides = [];
    this.rotor = 0; // how loud the nearest turning rotor is, 0..1
    this.saddle = null; // the bike whose rider is being held in the riding position
    this.marks = [{ kind: 'dot', color: '#8fd0ff' }, { kind: 'dot', color: '#c9a0ff' }]; // the nearest boat and helicopter, for the map
  }

  /** A motorbike. Left about town it stays put until somebody takes it. */
  addBike(x, z, yaw, o = {}) {
    const bike = this.add(x, z, yaw, { style: 'bike', color: 0xb3261e, ...o });
    bike.parked = !o.owned;
    return bike;
  }

  /** A speedboat, afloat at (x, z). */
  addBoat(x, z, yaw, o = {}) {
    const boat = new Boat(this.g.world, x, z, yaw, o);
    this.rides.push(boat);
    return boat;
  }

  /** A helicopter standing at (x, z) on a painted pad (pass pad: false to leave the ground bare). */
  addHeli(x, z, yaw, o = {}) {
    const heli = new Heli(this.g.world, x, z, yaw, o);
    if (o.pad !== false) helipad(this.g.world.scene, x, heli.pos.y, z, yaw);
    this.rides.push(heli);
    return heli;
  }

  /** Put out the machines that are always there: bikes, the boats at the pier, the two helicopters. */
  populate() {
    const P = this.g.world.places;
    this.addBike(P.homeCar.pos.x + BIKE_HOME[0], P.homeCar.pos.z + BIKE_HOME[1], P.homeCar.yaw, { owned: true });
    BIKES.forEach(([x, z, yaw, color]) => this.addBike(x, z, yaw, { color }));
    // alongside the outer end of the pier, where there is a metre and more of water
    this.addBoat(PIER.x - 4.4, PIER.z1 - 12, 0);
    this.addBoat(PIER.x + 4.4, PIER.z1 - 7, 0, { color: 0x1d2228, trim: 0xe2632a, name: 'Marlin 21 Sport' });
    this.addHeli(HOME.x + HELI_HOME[0], HOME.z + HELI_HOME[1], Math.PI / 2);
    this.addHeli(AIRPORT.plane.x - 4, AIRPORT.plane.z - 32, Math.PI / 2, { trim: 0xe2632a });
  }

  /** Put a car into the world. o: { style, color, police, perf, owned }. */
  add(x, z, yaw, o = {}) {
    const car = new Car(this.g.world, x, z, yaw, o);
    car.owned = !!o.owned;
    car.age = 0;
    this.cars.push(car);
    return car;
  }

  light(car) {
    car.group.add(this.lamp, this.lamp.target);
  }

  /** Something to get into within reach of `pos`: { car } | { traffic } | { police }, with a label; or null. */
  near(pos) {
    const g = this.g;
    let best = null, bd = 3.7;
    for (const c of this.cars) {
      if (c.wrecked || c.burn > 0 || Math.abs(c.pos.y - pos.y) > 2) continue;
      const d = Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z);
      if (d < bd) { bd = d; best = { car: c, label: `${c.S.bike ? 'Ride' : 'Drive'} the ${c.name}` }; }
    }
    // boats lie lower than a quay and are longer than a car, so they are reached from a little further off
    for (const r of this.rides) {
      if (r.down > 0 || r.sinking > 0 || pos.y < r.pos.y - 2.4 || pos.y > r.pos.y + 4) continue;
      const d = Math.hypot(r.pos.x - pos.x, r.pos.z - pos.z) - (r.kind === 'boat' ? 1.6 : 0.9);
      if (d < bd) { bd = d; best = { ride: r, label: r.kind === 'boat' ? `Take the ${r.name} out` : `Fly the ${r.name}` }; }
    }
    for (const c of g.heat.cars) {
      if (c.unit.state === 'dead' || c.burn > 0 || Math.abs(c.speed) > 6) continue;
      const d = Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z);
      if (d < bd) { bd = d; best = { police: c, label: `Take the ${c.name.toLowerCase()}` }; }
    }
    const t = g.traffic.near(pos.x, pos.z, bd);
    if (t && !(t.burn > 0) && !t.wrecked) {
      const name = CARS[t.style].name;
      best = { traffic: t, label: `Throw the driver out of the ${/^[A-Z][a-z]+$/.test(name) ? name.toLowerCase() : name}` };
    }
    return best;
  }

  /** Make what `near` found yours to drive. Returns the car. */
  take(found) {
    const g = this.g;
    if (found.car) {
      found.car.parked = false;
      return found.car;
    }
    if (found.traffic) {
      const c = found.traffic, lx = Math.cos(c.yaw), lz = -Math.sin(c.yaw);
      const car = this.add(c.x, c.z, c.yaw, { style: c.style, color: c.color });
      car.hp = c.hp;
      // the driver goes out of the left-hand door, hard
      const x = c.x + lx * 1.9, z = c.z + lz * 1.9;
      g.npcs.eject(x, g.world.physics.groundAt(x, z, 1), z, lx, lz);
      g.traffic.remove(c, 35);
      g.audio.thud(0.5);
      g.heat.crime('theft');
      this.cull(car);
      return car;
    }
    const p = found.police;
    const car = this.add(p.pos.x, p.pos.z, p.yaw, { style: p.style, color: p.color, police: p.police, perf: p.P });
    car.hp = p.hp;
    g.heat.parkCar(p);
    g.heat.alarm(2);
    this.cull(car);
    return car;
  }

  /** Keep no more than five cars that are not yours: the one furthest away goes. */
  cull(keep) {
    const P = this.g.focusPos, strays = this.cars.filter((c) => !c.owned && !c.parked && c !== keep && c !== this.g.vehicle && !c.job && !(c.burn > 0) && !c.wrecked);
    if (strays.length < 5) return;
    strays.sort((a, b) => b.pos.distanceTo(P) - a.pos.distanceTo(P));
    this.remove(strays[0]);
  }

  remove(car) {
    const i = this.cars.indexOf(car);
    if (i < 0) return;
    this.cars.splice(i, 1);
    if (this.lamp.parent === car.group) car.group.remove(this.lamp, this.lamp.target);
    this.g.world.scene.remove(car.group);
    car.body.traverse((m) => m.isMesh && !m.geometry.userData.shared && m.geometry.dispose());
  }

  /** A car has burnt out. */
  wreck(car) {
    charCar(car.body, true);
    car.vx = car.vz = 0;
    if (this.g.vehicle === car) this.g.eject();
  }

  /** The wreck is cleared away. Your own cars are replaced and brought back to the house. */
  clear(car) {
    charCar(car.body, false);
    car.mend();
    if (!car.owned) return this.remove(car);
    car.reset();
    this.g.hud.toast(`Your ${car.name} has been replaced. It is back at the house.`);
  }

  /** Bring every car you own that has strayed back to its bay. */
  recall() {
    let n = 0;
    for (const c of this.cars) {
      if (!c.owned || c === this.g.vehicle || c.wrecked || c.burn > 0 || Math.hypot(c.pos.x - c.home.x, c.pos.z - c.home.z) < 30) continue;
      c.reset();
      n++;
    }
    for (const r of this.rides) {
      if (r !== this.g.vehicle && !(r.down > 0) && Math.hypot(r.pos.x - r.home.x, r.pos.z - r.home.z) > 30) r.reset();
    }
    return n;
  }

  update(dt, driven, ctl) {
    for (const c of this.cars) {
      if (c.wrecked) continue;
      c.update(dt, c === driven ? ctl : null);
    }
    // whoever is on a bike is held in the riding position, and let out of it when they get off
    const rider = this.g.player.char;
    if (driven && driven.S.bike) {
      driven.sit(rider);
      this.saddle = driven;
    } else if (this.saddle) {
      this.saddle.unsit(rider);
      this.saddle = null;
    }
    this.point(driven && driven.S.open ? driven.yaw : null);
  }

  /** With a gun out at the wheel the right arm leaves it and points where you are looking; `yaw` is the vehicle's heading, or null to put the arm back. */
  point(yaw) {
    const g = this.g, arm = g.player.char.armR;
    if (yaw === null || !g.combat.riding) {
      if (this.pointing) arm.a.rotation.y = 0;
      this.pointing = false;
      return;
    }
    this.pointing = true;
    arm.a.rotation.order = 'YXZ';
    arm.a.rotation.set(clamp(-1.58 + g.rig.pitch, -2.4, -0.7), clamp(angleDelta(yaw, g.rig.yaw), -2.5, 1.1), -0.1);
    arm.b.rotation.x = -0.06;
  }

  /** Boats and helicopters, every frame: the one you are in takes the keys. */
  sail(dt) {
    const g = this.g, cam = g.camera.position;
    const hands = g.state === 'play' && !g.life.busy && !g.combat.dead && !g.hud.sheetOpen;
    let rotor = 0, boat = null, heli = null, bd = Infinity, hd = Infinity;
    for (const r of this.rides) {
      const aboard = g.vehicle === r;
      r.update(dt, aboard && hands ? g.input : null, aboard, g.time);
      if (aboard) this.point(r.yaw);
      const d = r.pos.distanceTo(g.focusPos);
      if (r.kind === 'heli') {
        rotor = Math.max(rotor, r.rotor * clamp(1.15 - r.pos.distanceTo(cam) / 130, 0, 1));
        if (!aboard && !(r.down > 0) && d < hd) { hd = d; heli = r; }
      } else if (!aboard && d < bd) { bd = d; boat = r; }
    }
    this.rotor = rotor;
    this.marks[0].pos = boat ? boat.pos : null;
    this.marks[1].pos = heli ? heli.pos : null;
  }
}

// where the standing machines are kept. Bikes: [x, z, yaw, colour] in the world; the others are
// offsets, the bike from the roadster's place on the drive and the helicopter from the house.
const BIKE_HOME = [1, 3.9]; // on the gravel beside the drive
const HELI_HOME = [-57, -23.5]; // the far corner of the garden, clear of the pool, the court and the trees
const BIKES = [
  [86, 13, Math.PI / 2, 0x1d2228], // outside Halyard Arms
  [43.7, 243.5, 0, 0xf2c230], // by the door of Velvet
  [34, -72, Math.PI, 0x2a8fb8], // the plaza under Meridian Tower
  [-40, 143, Math.PI / 2, 0xe9e4d8], // the north side of the harbour market
];
