import * as THREE from 'three';
import { clamp, lerp, smoothstep, rng } from '../core/util.js';

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w;
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uTop, uHorizon, uGround, uSunDir, uSunColor, uMoonDir;
uniform float uNight, uGlow, uDisc;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float up = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(up, 0.42));
  col = mix(col, uGround, smoothstep(0.0, -0.22, d.y));
  float sd = max(dot(d, uSunDir), 0.0);
  float low = pow(1.0 - up, 5.0);
  col += uSunColor * uGlow * (0.11 * pow(sd, 5.0) * (0.3 + low) + 0.28 * pow(sd, 90.0));
  col += uSunColor * uDisc * smoothstep(0.99945, 0.9997, sd) * 15.0;
  float md = max(dot(d, uMoonDir), 0.0);
  col += vec3(0.55, 0.66, 0.95) * uNight * (0.10 * pow(md, 40.0) + uDisc * 3.0 * smoothstep(0.99962, 0.9998, md));
  gl_FragColor = vec4(col, 1.0);
}`;

// sun height -> [zenith, horizon, sunlight]
const KEYS = [
  [-0.4, 0x01030a, 0x04091a, 0xff5a30],
  [-0.14, 0x040a1e, 0x121c3c, 0xff5a30],
  [-0.05, 0x10204e, 0x94506a, 0xff6a3a],
  [0.0, 0x1c3876, 0xf2905e, 0xff7c42],
  [0.07, 0x285aae, 0xffbd90, 0xffa665],
  [0.2, 0x2269c8, 0xbfdaf2, 0xffdcb8],
  [0.5, 0x195fc4, 0xa9cef0, 0xfff1dc],
  [1.0, 0x1657bd, 0x9cc5ee, 0xfff6ea],
].map(([e, a, b, c]) => [e, new THREE.Color(a), new THREE.Color(b), new THREE.Color(c)]);

/** Sun, moon, stars, clouds, fog and all light that follows the hour. */
export class Sky {
  constructor(scene, renderer) {
    this.scene = scene;
    this.hours = 7;
    this.day = 1;
    this.rate = 1 / 60; // game hours per real second: a day lasts 24 minutes
    this.night = 0;
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.moonDir = new THREE.Vector3(0, -1, 0);
    this.lightDir = new THREE.Vector3(0, 1, 0);
    this.top = new THREE.Color();
    this.horizon = new THREE.Color();
    this.sunColor = new THREE.Color();
    this.fogColor = new THREE.Color();
    this.envTop = new THREE.Color();
    this.envHorizon = new THREE.Color();
    this.shadowRange = 110;
    // the weather, as far as the sky and the light care: 0..1 each. `flash` is lightning.
    this.wx = { cover: 0, rain: 0, fog: 0, flash: 0 };
    this.wxKey = '';
    this.envCover = 0;
    this._grey = new THREE.Color();
    // light thrown on everything by something bright in the night sky (fireworks): set each frame by whoever makes it
    this.flare = new THREE.Color(0, 0, 0);
    this.flared = false;
    this.hemiBase = 0;
    this.hemiColor = new THREE.Color();

    const uniforms = (env) => ({
      uTop: { value: env ? this.envTop : this.top }, uHorizon: { value: env ? this.envHorizon : this.horizon }, uGround: { value: new THREE.Color() },
      uSunDir: { value: this.sunDir }, uSunColor: { value: this.sunColor }, uMoonDir: { value: this.moonDir },
      uNight: { value: 0 }, uGlow: { value: 1 }, uDisc: { value: 1 },
    });
    const domeGeo = new THREE.SphereGeometry(1000, 32, 20);
    const mk = (env) => new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: uniforms(env),
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.dome = new THREE.Mesh(domeGeo, mk(false));
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    this.dome.userData.noAO = true;
    scene.add(this.dome);

    // a second copy of the sky, without the sun disc, lights every surface by reflection
    this.envScene = new THREE.Scene();
    this.envDome = new THREE.Mesh(domeGeo, mk(true));
    this.envDome.material.uniforms.uDisc.value = 0;
    this.envDome.material.uniforms.uGlow.value = 0.35;
    this.envScene.add(this.envDome);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null;
    this.envHours = -99;
    this.envClock = 0;

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = 0.35;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0x6f86d8, 0x141826, 0);
    scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, 0.0005);

    // stars
    const r = rng(7), n = 1800, sp = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const y = r.range(-0.15, 1), a = r() * Math.PI * 2, k = Math.sqrt(1 - y * y);
      sp.set([Math.cos(a) * k * 900, y * 900, Math.sin(a) * k * 900], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({
      color: 0xdfe8ff, size: 1.7, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false,
    }));
    this.stars.renderOrder = -9;
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // clouds: clusters of soft blobs drifting east
    this.cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.3 });
    const puffs = [];
    for (let i = 0; i < 64; i++) {
      const cx = r.range(-3200, 3200), cz = r.range(-3200, 3200), cy = r.range(330, 620), s = r.range(0.7, 1.7);
      const count = r.int(5, 9);
      for (let k = 0; k < count; k++) {
        const pr = r.range(26, 60) * s;
        puffs.push({ x: cx + r.range(-90, 90) * s, y: cy + r.range(-8, 16) * s, z: cz + r.range(-45, 45) * s, sx: pr * r.range(1.1, 1.7), sy: pr * 0.55, sz: pr });
      }
    }
    this.puffs = puffs;
    this.clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), this.cloudMat, puffs.length);
    this.clouds.frustumCulled = false;
    this.clouds.userData.noAO = true;
    this.cloudDrift = 0;
    scene.add(this.clouds);
    this._m = new THREE.Matrix4();
    this._c = new THREE.Color();
    this.setTime(this.hours);
  }

  setTime(hours) {
    while (hours >= 24) { hours -= 24; this.day++; }
    while (hours < 0) hours += 24;
    this.hours = hours;
    const a = ((hours - 6) / 12) * Math.PI;
    this.sunDir.set(Math.cos(a), Math.sin(a) * 0.92, Math.sin(a) * 0.36 + 0.12).normalize();
    this.moonDir.set(-Math.cos(a) * 0.9, -Math.sin(a) * 0.8 + 0.12, 0.35).normalize();
    const e = this.sunDir.y;
    let k = 0;
    while (k < KEYS.length - 2 && e > KEYS[k + 1][0]) k++;
    const t = clamp((e - KEYS[k][0]) / (KEYS[k + 1][0] - KEYS[k][0]), 0, 1);
    this.top.lerpColors(KEYS[k][1], KEYS[k + 1][1], t);
    this.horizon.lerpColors(KEYS[k][2], KEYS[k + 1][2], t);
    this.sunColor.lerpColors(KEYS[k][3], KEYS[k + 1][3], t);
    this.night = smoothstep(0.1, -0.16, e);
    this.dayLight = smoothstep(-0.12, 0.25, e);
    // cloud takes the colour out of the sky and most of the sun with it
    const W = this.wx, c = W.cover, grey = this._grey;
    if (c > 0.001) {
      for (const [col, lift] of [[this.top, lerp(0.95, 0.6, W.rain)], [this.horizon, lerp(0.9, 0.62, W.rain)]]) {
        const l = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b;
        col.lerp(grey.setRGB(l * lift * 0.96, l * lift, l * lift * 1.05), c * 0.92);
      }
      this.sunColor.lerp(grey.setRGB(0.82, 0.86, 0.92), c * 0.7);
    }
    // in fog the sky is the same pale grey all the way up
    if (W.fog > 0.01) {
      const l = 0.2126 * this.horizon.r + 0.7152 * this.horizon.g + 0.0722 * this.horizon.b;
      this.horizon.lerp(grey.setRGB(l, l * 1.01, l * 1.03), W.fog * 0.7);
      this.top.lerp(this.horizon, W.fog * 0.9);
    }

    const sunI = 3.1 * smoothstep(-0.03, 0.3, e) * (1 - 0.74 * c), moonI = 0.78 * smoothstep(0.0, -0.18, e) * (1 - 0.5 * c);
    if (sunI >= moonI) {
      this.lightDir.copy(this.sunDir);
      this.sun.color.copy(this.sunColor);
      this.sun.intensity = sunI;
    } else {
      this.lightDir.copy(this.moonDir);
      this.sun.color.setRGB(0.5, 0.62, 1.0);
      this.sun.intensity = moonI;
    }
    // a moonlit night you can see by, not a black one; under cloud by day, a flat grey fill instead of sun
    this.hemi.intensity = 0.95 * this.night + 0.9 * c * this.dayLight + W.flash * 3.2;
    this.hemi.color.setHex(0x6f86d8).lerp(grey.setRGB(0.8, 0.84, 0.9), Math.max(c * this.dayLight, Math.min(1, W.flash)));
    this.hemi.groundColor.setHex(0x141826).lerp(grey.setRGB(0.34, 0.34, 0.33), c * this.dayLight);
    this.hemiBase = this.hemi.intensity;
    this.hemiColor.copy(this.hemi.color);
    if (W.flash > 0.01) {
      this.top.addScalar(W.flash * 0.45);
      this.horizon.addScalar(W.flash * 0.6);
    }
    this.fogColor.copy(this.horizon).lerp(this.top, 0.18);
    // light bounced off the sky is far less blue than the sky looks
    for (const [out, src, k] of [[this.envTop, this.top, 0.6], [this.envHorizon, this.horizon, 0.3]]) {
      const l = 0.2126 * src.r + 0.7152 * src.g + 0.0722 * src.b;
      out.setRGB(lerp(src.r, l, k), lerp(src.g, l, k), lerp(src.b, l, k)).multiplyScalar(1.25);
    }
    this.scene.fog.color.copy(this.fogColor);
    this.scene.fog.density = lerp(0.00042, 0.0006, this.night) + W.fog * 0.011 + W.rain * 0.0013 + c * 0.00025;
    const afterglow = smoothstep(-0.22, -0.02, e) * (1 - c); // the sun's glow dies away once it is well below the horizon
    this.dome.material.uniforms.uGlow.value = afterglow;
    this.dome.material.uniforms.uDisc.value = 1 - smoothstep(0.15, 0.7, c);
    this.envDome.material.uniforms.uGlow.value = 0.35 * afterglow;
    for (const d of [this.dome, this.envDome]) {
      const u = d.material.uniforms;
      u.uNight.value = this.night;
      u.uGround.value.copy(this.horizon).multiplyScalar(0.55);
    }
    this.envDome.material.uniforms.uGround.value.set(0x5c6a4c).multiplyScalar(0.25 + 0.75 * this.dayLight).lerp(this.horizon, 0.4);
    this.stars.material.opacity = smoothstep(0.35, 0.95, this.night) * (1 - c);
    const warm = smoothstep(0.3, 0.0, e) * this.dayLight;
    this.cloudMat.color.setRGB(1, 1, 1).lerp(this.sunColor, warm * 0.75).multiplyScalar((0.12 + 0.88 * this.dayLight) * (1 - 0.55 * c));
    this.cloudMat.emissive.copy(this.horizon).lerp(this.top, 0.4);
    this.cloudMat.emissiveIntensity = lerp(0.9, 0.35, this.dayLight);
  }

  update(dt, camera, focus) {
    // the light is worked out again whenever the hour moves or the weather does
    const W = this.wx, key = W.cover.toFixed(2) + W.fog.toFixed(2) + W.rain.toFixed(2) + (W.flash > 0.01 ? W.flash.toFixed(2) : '');
    if (this.rate) this.setTime(this.hours + this.rate * dt);
    else if (key !== this.wxKey) this.setTime(this.hours);
    this.wxKey = key;
    // a flare adds its own colour to the light from the sky, on top of whatever the hour gives
    const F = this.flare, fk = F.r + F.g + F.b;
    if (fk > 0.002 || this.flared) {
      this.hemi.intensity = this.hemiBase + fk;
      this.hemi.color.copy(this.hemiColor).multiplyScalar(this.hemiBase).add(F).multiplyScalar(1 / Math.max(1e-4, this.hemiBase + fk));
      this.flared = fk > 0.002;
    }
    this.dome.position.copy(camera.position);
    this.stars.position.copy(camera.position);
    this.stars.rotation.y += dt * 0.004;

    // the shadow box follows whatever the camera is looking at
    const R = this.shadowRange, sc = this.sun.shadow.camera;
    if (sc.right !== R) {
      sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 20; sc.far = 1700;
      sc.updateProjectionMatrix();
    }
    this.sun.target.position.copy(focus);
    this.sun.position.copy(focus).addScaledVector(this.lightDir, 800);

    this.cloudDrift += dt * 5;
    const m = this._m, span = 6400;
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      let x = p.x + this.cloudDrift - camera.position.x;
      x = ((((x + 3200) % span) + span) % span) - 3200 + camera.position.x;
      m.makeScale(p.sx, p.sy, p.sz).setPosition(x, p.y, p.z);
      this.clouds.setMatrixAt(i, m);
    }
    this.clouds.instanceMatrix.needsUpdate = true;

    // refresh the reflected sky when the light has changed enough to notice
    this.envClock += dt;
    let dh = Math.abs(this.hours - this.envHours);
    if (dh > 12) dh = 24 - dh;
    if ((dh > 0.07 || Math.abs(W.cover - this.envCover) > 0.06) && this.envClock > 0.3) this.bakeEnv();
  }

  bakeEnv() {
    this.envClock = 0;
    this.envHours = this.hours;
    this.envCover = this.wx.cover;
    const rt = this.pmrem.fromScene(this.envScene, 0, 1, 5000);
    this.scene.environment = rt.texture;
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
  }
}
