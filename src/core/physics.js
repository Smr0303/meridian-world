import { clamp } from './util.js';

const CELL = 16;
export const NOCAM = 1; // the camera may pass through this box

/**
 * Static collision world: axis-aligned boxes in a spatial hash, over a height field.
 * A box whose top is within stepping reach acts as floor; taller boxes act as walls;
 * boxes above head height act as ceilings.
 */
export class Physics {
  constructor(heightFn) {
    this.h = heightFn;
    this.cells = new Map();
    this.stamp = 0;
    this.out = [];
    this.ground = 0;
    this.ceil = Infinity;
    this.count = 0;
  }

  addBox(x0, y0, z0, x1, y1, z1, flags = 0) {
    const b = {
      x0: Math.min(x0, x1), y0: Math.min(y0, y1), z0: Math.min(z0, z1),
      x1: Math.max(x0, x1), y1: Math.max(y0, y1), z1: Math.max(z0, z1),
      flags, stamp: 0, off: false,
    };
    const cx0 = Math.floor(b.x0 / CELL), cx1 = Math.floor(b.x1 / CELL);
    const cz0 = Math.floor(b.z0 / CELL), cz1 = Math.floor(b.z1 / CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = (cx + 4096) * 8192 + (cz + 4096);
        let arr = this.cells.get(k);
        if (!arr) this.cells.set(k, (arr = []));
        arr.push(b);
      }
    }
    this.count++;
    return b;
  }

  /** Boxes overlapping the XZ rectangle. The returned array is reused by the next call. */
  query(x0, z0, x1, z1) {
    const out = this.out;
    out.length = 0;
    const st = ++this.stamp;
    const cx0 = Math.floor(x0 / CELL), cx1 = Math.floor(x1 / CELL);
    const cz0 = Math.floor(z0 / CELL), cz1 = Math.floor(z1 / CELL);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const arr = this.cells.get((cx + 4096) * 8192 + (cz + 4096));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const b = arr[i];
          if (b.stamp === st || b.off) continue;
          b.stamp = st;
          if (b.x1 >= x0 && b.x0 <= x1 && b.z1 >= z0 && b.z0 <= z1) out.push(b);
        }
      }
    }
    return out;
  }

  /**
   * Push an upright cylinder (feet at p) out of walls. Sets this.ground and this.ceil.
   * Returns true when a wall was touched.
   */
  resolve(p, r, height, step) {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) {
      let ground = this.h(p.x, p.z), ceil = Infinity, moved = false;
      const list = this.query(p.x - r, p.z - r, p.x + r, p.z + r);
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const inside = p.x >= b.x0 && p.x <= b.x1 && p.z >= b.z0 && p.z <= b.z1;
        if (b.y1 <= p.y + step) {
          if (inside && b.y1 > ground) ground = b.y1;
          continue;
        }
        if (b.y0 >= p.y + height * 0.6) {
          if (inside && b.y0 < ceil) ceil = b.y0;
          continue;
        }
        const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1);
        const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        moved = hit = true;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2), k = (r - d) / d;
          p.x += dx * k;
          p.z += dz * k;
        } else {
          const l = p.x - b.x0, rt = b.x1 - p.x, n = p.z - b.z0, f = b.z1 - p.z;
          const m = Math.min(l, rt, n, f);
          if (m === l) p.x = b.x0 - r;
          else if (m === rt) p.x = b.x1 + r;
          else if (m === n) p.z = b.z0 - r;
          else p.z = b.z1 + r;
        }
      }
      this.ground = ground;
      this.ceil = ceil;
      if (!moved) break;
    }
    return hit;
  }

  /** Highest standable surface under a point for something whose feet are at y. */
  groundAt(x, z, y, step = 0.5) {
    let ground = this.h(x, z);
    const list = this.query(x, z, x, z);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (b.y1 <= y + step && b.y1 > ground) ground = b.y1;
    }
    return ground;
  }

  /**
   * Distance along a normalised ray to the first box, or maxDist. Boxes the camera may pass
   * are skipped unless `all` is set. The struck face's normal is left in this.nx, ny, nz.
   */
  raycast(ox, oy, oz, dx, dy, dz, maxDist, all = false) {
    const ex = ox + dx * maxDist, ez = oz + dz * maxDist;
    const list = this.query(Math.min(ox, ex) - 0.1, Math.min(oz, ez) - 0.1, Math.max(ox, ex) + 0.1, Math.max(oz, ez) + 0.1);
    let best = maxDist;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!all && b.flags & NOCAM) continue;
      let t0 = 0, t1 = best, miss = false, face = 0;
      for (let a = 0; a < 3 && !miss; a++) {
        const o = a === 0 ? ox : a === 1 ? oy : oz;
        const d = a === 0 ? dx : a === 1 ? dy : dz;
        const mn = a === 0 ? b.x0 : a === 1 ? b.y0 : b.z0;
        const mx = a === 0 ? b.x1 : a === 1 ? b.y1 : b.z1;
        if (Math.abs(d) < 1e-9) {
          if (o < mn || o > mx) miss = true;
        } else {
          let ta = (mn - o) / d, tb = (mx - o) / d;
          if (ta > tb) { const s = ta; ta = tb; tb = s; }
          if (ta > t0) { t0 = ta; face = a; }
          if (tb < t1) t1 = tb;
          if (t0 > t1) miss = true;
        }
      }
      if (!miss && t0 > 0.001 && t0 < best) {
        best = t0;
        this.nx = face === 0 ? -Math.sign(dx) : 0;
        this.ny = face === 1 ? -Math.sign(dy) : 0;
        this.nz = face === 2 ? -Math.sign(dz) : 0;
      }
    }
    return best;
  }
}
