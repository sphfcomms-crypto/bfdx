import * as THREE from 'three';
import type { TimeOfDayPreset } from './environment';
import type { BeachMaterialLibrary } from './materials';
import { buildBeachShell } from './meshes';

export interface BeachSceneryHandle {
  group: THREE.Group;
  applyTimeOfDay: (preset: TimeOfDayPreset) => void;
  update: (timeSec: number) => void;
  dispose: () => void;
}

function createCurvedPalmFrondGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.96, 2.42, 8, 16);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, 1.21);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const t = Math.max(0, Math.min(1, z / 2.42));
    const widthScale = 0.22 + Math.sin(t * Math.PI) * 0.95;
    const archY = 0.16 * Math.sin(t * Math.PI * 0.78) - 0.6 * t * t;
    const midribFold = -Math.abs(x / 0.48) * (0.1 + t * 0.09);
    pos.setXYZ(i, x * widthScale, archY + midribFold, z);
  }
  geo.computeVertexNormals();
  if (geo.index && geo.attributes.uv) {
    geo.computeTangents();
  }
  return geo;
}

/**
 * Smooth continuous tapered curved palm trunk built from a CatmullRomCurve3
 * so the trunk silhouette has zero faceted cylinder seams.
 */
function createSmoothTaperedTrunk(
  height: number,
  leanX: number,
  seed: number,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(leanX * 0.12, height * 0.28, Math.sin(seed) * 0.08),
    new THREE.Vector3(leanX * 0.48, height * 0.62, Math.sin(seed + 0.5) * 0.11),
    new THREE.Vector3(leanX, height, Math.sin(seed + 1) * 0.12),
  ]);

  const tubularSegs = 22;
  const radialSegs = 16;
  const geo = new THREE.TubeGeometry(curve, tubularSegs, 0.21, radialSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const center = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, center);
    const barkRing = 1 + Math.sin(t * Math.PI * 18) * 0.045;
    const taper = (1 - t * 0.52) * barkRing;
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * (radialSegs + 1) + j;
      v.fromBufferAttribute(pos, idx).sub(center).multiplyScalar(taper).add(center);
      pos.setXYZ(idx, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function buildPalmTree(
  mats: BeachMaterialLibrary,
  frondGeo: THREE.BufferGeometry,
  height: number,
  leanX: number,
  seed: number,
): { group: THREE.Group; crown: THREE.Group; phase: number; trunkGeo: THREE.BufferGeometry } {
  const tree = new THREE.Group();

  const trunkGeo = createSmoothTaperedTrunk(height, leanX, seed);
  const trunk = new THREE.Mesh(trunkGeo, mats.palmBark);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  tree.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(leanX, height, Math.sin(seed + 1) * 0.12);
  for (let c = 0; c < 4; c++) {
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), mats.palmBark);
    const a = (c / 4) * Math.PI * 2 + seed;
    coco.position.set(Math.cos(a) * 0.16, -0.14, Math.sin(a) * 0.16);
    coco.castShadow = true;
    crown.add(coco);
  }

  const frondCount = 10;
  for (let f = 0; f < frondCount; f++) {
    const yaw = (f / frondCount) * Math.PI * 2 + seed;
    const isUpper = f % 2 === 0;
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = yaw;
    frondPivot.rotation.x = isUpper ? -0.18 : 0.09;

    const blade = new THREE.Mesh(frondGeo, mats.palmFrond);
    const scale = isUpper ? 0.92 : 1.08;
    blade.scale.set(scale, scale, scale);
    blade.castShadow = true;
    frondPivot.add(blade);
    crown.add(frondPivot);
  }

  tree.add(crown);
  return { group: tree, crown, phase: seed, trunkGeo };
}

function buildSailboat(colorHex: number, disposables: Array<{ dispose: () => void }>): THREE.Group {
  const boat = new THREE.Group();

  // Smooth tapered hull profile
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-0.56, 0);
  hullShape.quadraticCurveTo(0, 0.24, 0.62, 0.04);
  hullShape.quadraticCurveTo(0, -0.24, -0.56, 0);
  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.18,
    curveSegments: 10,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3,
  });
  hullGeo.center();
  hullGeo.rotateX(Math.PI / 2);

  const hullMat = new THREE.MeshPhysicalMaterial({
    color: 0xfffaf0,
    roughness: 0.24,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12,
  });
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.12;

  const trimGeo = new THREE.TorusGeometry(0.32, 0.025, 10, 22);
  trimGeo.rotateX(Math.PI / 2);
  trimGeo.scale(1.85, 1, 0.68);
  const trimMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.38 });
  const trim = new THREE.Mesh(trimGeo, trimMat);
  trim.position.y = 0.22;

  const mastGeo = new THREE.CylinderGeometry(0.022, 0.032, 1.48, 12);
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x996436, roughness: 0.65 });
  const mast = new THREE.Mesh(mastGeo, mastMat);
  mast.position.y = 0.82;

  // Billowing curved wind-filled sail
  const sailGeo = new THREE.PlaneGeometry(0.76, 1.15, 6, 10);
  const sPos = sailGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i) + 0.38;
    const y = sPos.getY(i) + 0.575;
    const u = x / 0.76;
    const v = y / 1.15;
    const taperX = x * (1 - v * 0.92);
    const billowZ = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.16;
    sPos.setXYZ(i, taperX, y, billowZ);
  }
  sailGeo.computeVertexNormals();
  const sailMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.4,
    sheen: 0.55,
    sheenColor: new THREE.Color(0xffffff),
    side: THREE.DoubleSide,
  });
  const sail = new THREE.Mesh(sailGeo, sailMat);
  sail.position.set(0.03, 0.28, 0);

  disposables.push(hullGeo, hullMat, trimGeo, trimMat, mastGeo, mastMat, sailGeo, sailMat);
  boat.add(hull, trim, mast, sail);
  return boat;
}

function buildBeachCabana(
  mats: BeachMaterialLibrary,
  wallHex: number,
  awningHex: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const cabana = new THREE.Group();

  const bodyGeo = new THREE.BoxGeometry(1.85, 1.25, 1.45);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: wallHex,
    roughness: 0.72,
    sheen: 0.25,
    sheenColor: new THREE.Color(0xffe6c9),
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = 0.625;
  body.castShadow = true;
  body.receiveShadow = true;
  cabana.add(body);

  const postGeo = new THREE.CylinderGeometry(0.055, 0.06, 1.34, 12);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, mats.woodTimber);
      post.position.set(sx * 0.9, 0.67, sz * 0.7);
      cabana.add(post);
    }
  }

  const winGeo = new THREE.PlaneGeometry(0.58, 0.46);
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffe8b2,
    emissive: 0xffc66b,
    emissiveIntensity: 0.42,
    roughness: 0.42,
  });
  const windowGlow = new THREE.Mesh(winGeo, winMat);
  windowGlow.position.set(0, 0.72, 0.735);

  const awningGeo = new THREE.BoxGeometry(1.14, 0.08, 0.48);
  const awningMat = new THREE.MeshPhysicalMaterial({
    color: awningHex,
    roughness: 0.48,
    sheen: 0.35,
    sheenColor: new THREE.Color(0xffffff),
  });
  const awning = new THREE.Mesh(awningGeo, awningMat);
  awning.position.set(0, 1.02, 0.88);
  awning.rotation.x = 0.36;
  cabana.add(windowGlow, awning);

  // Smooth overhanging multi-sided thatched Pixar umbrella roof
  const roofGeo = new THREE.ConeGeometry(1.66, 0.96, 16);
  const roofMat = new THREE.MeshPhysicalMaterial({
    color: 0xcf914a,
    roughness: 0.78,
    sheen: 0.3,
    sheenColor: new THREE.Color(0xffe0aa),
  });
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 1.66;
  roof.castShadow = true;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), mats.goldMetal);
  finial.position.y = 2.16;
  cabana.add(roof, finial);

  // Warm timber front porch deck & step
  const deckGeo = new THREE.BoxGeometry(2.15, 0.14, 1.92);
  const deck = new THREE.Mesh(deckGeo, mats.woodTimber);
  deck.position.set(0, 0.07, 0.14);
  deck.receiveShadow = true;
  cabana.add(deck);

  // Scalloped eave fascia beads around thatched roof perimeter
  const eaveGeo = new THREE.SphereGeometry(0.14, 10, 8);
  const eaveMat = new THREE.MeshStandardMaterial({ color: 0xdfb26e, roughness: 0.72 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const bead = new THREE.Mesh(eaveGeo, eaveMat);
    bead.position.set(Math.cos(a) * 1.56, 1.18, Math.sin(a) * 1.56);
    bead.scale.set(1.25, 0.75, 1.25);
    cabana.add(bead);
  }

  // Painted shutters flanking the warm glowing window
  const shutterGeo = new THREE.BoxGeometry(0.16, 0.48, 0.05);
  const shutterL = new THREE.Mesh(shutterGeo, awningMat);
  shutterL.position.set(-0.39, 0.72, 0.74);
  const shutterR = new THREE.Mesh(shutterGeo, awningMat);
  shutterR.position.set(0.39, 0.72, 0.74);
  cabana.add(shutterL, shutterR);

  const shadowGeo = new THREE.PlaneGeometry(2.95, 2.45);
  const shadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  cabana.add(shadow);

  disposables.push(
    bodyGeo,
    bodyMat,
    postGeo,
    winGeo,
    winMat,
    awningGeo,
    awningMat,
    roofGeo,
    roofMat,
    deckGeo,
    eaveGeo,
    eaveMat,
    shutterGeo,
    shadowGeo,
  );
  return cabana;
}

/**
 * Plump scalloped Pixar striped beach umbrella with wooden pole & gleaming brass finial.
 */
function buildBeachUmbrella(
  mats: BeachMaterialLibrary,
  stripeHex: number,
  creamHex: number,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const g = new THREE.Group();

  const poleGeo = new THREE.CylinderGeometry(0.042, 0.052, 2.38, 12);
  const pole = new THREE.Mesh(poleGeo, mats.woodTimber);
  pole.position.y = 1.19;
  pole.castShadow = true;
  g.add(pole);

  const canopy = new THREE.Group();
  canopy.position.y = 2.26;
  const panels = 12;
  const matA = new THREE.MeshPhysicalMaterial({
    color: stripeHex,
    roughness: 0.44,
    sheen: 0.52,
    sheenColor: new THREE.Color(0xffffff),
    side: THREE.DoubleSide,
  });
  const matB = new THREE.MeshPhysicalMaterial({
    color: creamHex,
    roughness: 0.46,
    sheen: 0.42,
    sheenColor: new THREE.Color(0xfff4dd),
    side: THREE.DoubleSide,
  });

  const panelAngle = (Math.PI * 2) / panels;
  const panelGeo = new THREE.SphereGeometry(
    1.36,
    5,
    8,
    0,
    panelAngle * 1.01,
    0,
    Math.PI * 0.36,
  );
  panelGeo.scale(1, 0.56, 1);

  const valanceGeo = new THREE.CylinderGeometry(1.22, 1.26, 0.16, 4, 1, true, 0, panelAngle * 1.01);
  for (let i = 0; i < panels; i++) {
    const m = i % 2 === 0 ? matA : matB;
    const slice = new THREE.Mesh(panelGeo, m);
    slice.rotation.y = i * panelAngle;
    slice.castShadow = true;
    canopy.add(slice);

    const valance = new THREE.Mesh(valanceGeo, m);
    valance.rotation.y = i * panelAngle;
    valance.position.y = 0.25;
    canopy.add(valance);
  }

  const finialGeo = new THREE.SphereGeometry(0.075, 14, 10);
  const finial = new THREE.Mesh(finialGeo, mats.goldMetal);
  finial.position.y = 0.78;
  canopy.add(finial);
  g.add(canopy);

  disposables.push(poleGeo, panelGeo, valanceGeo, finialGeo, matA, matB);
  return g;
}

/**
 * Distant soft Mediterranean/Pixar coastal headland with optional miniature striped lighthouse.
 */
function buildCoastalHeadland(
  withLighthouse: boolean,
  mats: BeachMaterialLibrary,
  disposables: Array<{ dispose: () => void }>,
): THREE.Group {
  const land = new THREE.Group();

  const hillMat = new THREE.MeshStandardMaterial({
    color: 0x6ea578,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.25,
  });
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0xd9be98,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.24,
  });
  const hillGeo = new THREE.SphereGeometry(1, 20, 14);
  disposables.push(hillGeo, hillMat, cliffMat);

  const baseRock = new THREE.Mesh(hillGeo, cliffMat);
  baseRock.scale.set(9.8, 2.7, 6.2);
  baseRock.position.set(0, 0.25, 0);
  land.add(baseRock);

  const crown = new THREE.Mesh(hillGeo, hillMat);
  crown.scale.set(8.2, 3.3, 5.2);
  crown.position.set(0.8, 1.35, -0.4);
  land.add(crown);

  const ridge = new THREE.Mesh(hillGeo, hillMat);
  ridge.scale.set(5.4, 2.6, 4.1);
  ridge.position.set(-4.2, 0.95, 0.6);
  land.add(ridge);

  if (withLighthouse) {
    const lh = new THREE.Group();
    lh.position.set(-2.4, 3.6, 0.8);

    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff4e0, roughness: 0.56 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xe34b3c, roughness: 0.52 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfff5c0,
      emissive: 0xffc654,
      emissiveIntensity: 0.95,
      roughness: 0.25,
    });

    const bandHeights: Array<[number, number, number, boolean]> = [
      [0.45, 0.55, 0.85, false],
      [1.25, 0.49, 0.78, true],
      [2.0, 0.43, 0.72, false],
      [2.68, 0.37, 0.64, true],
    ];
    for (const [by, rBot, h, isRed] of bandHeights) {
      const geo = new THREE.CylinderGeometry(rBot * 0.9, rBot, h, 14);
      disposables.push(geo);
      const m = new THREE.Mesh(geo, isRed ? redMat : creamMat);
      m.position.y = by;
      lh.add(m);
    }

    const galleryGeo = new THREE.CylinderGeometry(0.46, 0.42, 0.14, 14);
    const lanternGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.42, 12);
    const roofGeo = new THREE.ConeGeometry(0.44, 0.52, 14);
    const spireGeo = new THREE.SphereGeometry(0.08, 10, 8);
    disposables.push(creamMat, redMat, lampMat, galleryGeo, lanternGeo, roofGeo, spireGeo);

    const gallery = new THREE.Mesh(galleryGeo, creamMat);
    gallery.position.y = 3.06;
    const lantern = new THREE.Mesh(lanternGeo, lampMat);
    lantern.position.y = 3.34;
    const roof = new THREE.Mesh(roofGeo, redMat);
    roof.position.y = 3.8;
    const spire = new THREE.Mesh(spireGeo, mats.goldMetal);
    spire.position.y = 4.08;
    lh.add(gallery, lantern, roof, spire);
    land.add(lh);
  }

  return land;
}

/**
 * Lightweight smooth Pixar seagull with articulated left/right wing pivots.
 */
function buildSeagull(disposables: Array<{ dispose: () => void }>): {
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
} {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xfbfdff,
    roughness: 0.52,
    envMapIntensity: 0.45,
  });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0x455a74, roughness: 0.58 });
  const bodyGeo = new THREE.SphereGeometry(0.09, 10, 8);
  bodyGeo.scale(0.85, 0.72, 2.2);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  root.add(body);

  const wingGeo = new THREE.BoxGeometry(0.36, 0.024, 0.12);
  const tipGeo = new THREE.BoxGeometry(0.16, 0.02, 0.09);
  disposables.push(bodyMat, tipMat, bodyGeo, wingGeo, tipGeo);

  const makeWing = (dir: number): THREE.Group => {
    const pivot = new THREE.Group();
    const inner = new THREE.Mesh(wingGeo, bodyMat);
    inner.position.set(dir * 0.19, 0, 0);
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.position.set(dir * 0.42, -0.015, 0.02);
    tip.rotation.z = -dir * 0.12;
    pivot.add(inner, tip);
    return pivot;
  };

  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  root.add(leftWing, rightWing);
  return { root, leftWing, rightWing };
}

function createCurvedGrassBladeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.068, 0.62, 1, 6);
  geo.translate(0, 0.31, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / 0.62));
    const taper = 1 - t * 0.88;
    const archZ = t * t * 0.24;
    pos.setXYZ(i, x * taper, y * (1 - t * 0.08), archZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildStarfish(disposables: Array<{ dispose: () => void }>): THREE.Group {
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 0.17 : 0.068;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const geo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.032,
    curveSegments: 8,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.014,
    bevelSegments: 4,
  });
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xf26e49,
    roughness: 0.48,
    clearcoat: 0.25,
    sheen: 0.4,
    sheenColor: new THREE.Color(0xffbfa6),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const g = new THREE.Group();
  g.add(mesh);

  // Tiny plump cream pearl bumps down the starfish arms
  const dotGeo = new THREE.SphereGeometry(0.014, 10, 8);
  const dotMat = new THREE.MeshStandardMaterial({ color: 0xfff3d8, roughness: 0.45 });
  for (let arm = 0; arm < 5; arm++) {
    const a = -Math.PI / 2 + (arm * Math.PI * 2) / 5;
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.position.set(Math.cos(a) * 0.085, 0.052, -Math.sin(a) * 0.085);
    g.add(dot);
  }

  disposables.push(geo, mat, dotGeo, dotMat);
  return g;
}

export function createBeachScenery(
  mats: BeachMaterialLibrary,
  initialPreset: TimeOfDayPreset,
): BeachSceneryHandle {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // 0. Atmospheric Gradient Sky Dome with soft solar halo & coastal glow
  const skyGeo = new THREE.SphereGeometry(98, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(initialPreset.skyZenith) },
      uMid: { value: new THREE.Color(initialPreset.skyMid) },
      uHorizon: { value: new THREE.Color(initialPreset.skyHorizon) },
      uSunGlow: { value: new THREE.Color(initialPreset.sunGlow) },
      uSunDir: { value: new THREE.Vector3(...initialPreset.sunPos).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunGlow;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
        sky = mix(sky, uZenith, smoothstep(0.18, 0.74, h));

        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        float halo = pow(sunDot, 12.0) * 0.18;
        float disc = smoothstep(0.9965, 0.999, sunDot) * 0.55;
        sky += uSunGlow * (halo + disc);

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  disposables.push(skyGeo, skyMat);
  group.add(skyDome);

  // 1. Sculpted silky golden sand beach
  const sandGeo = new THREE.PlaneGeometry(114, 26, 56, 18);
  sandGeo.rotateX(-Math.PI / 2);
  const sandPos = sandGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < sandPos.count; i++) {
    const x = sandPos.getX(i);
    const z = sandPos.getZ(i);
    const absX = Math.abs(x);
    const wingFactor = THREE.MathUtils.smoothstep(absX, 6.0, 22.0);
    const backFactor = THREE.MathUtils.smoothstep(-z, -2.0, 10.0);
    const dune =
      wingFactor *
      backFactor *
      (0.58 + Math.sin(x * 0.26) * 0.24 + Math.cos(z * 0.45) * 0.16);
    sandPos.setY(i, dune);
  }
  sandGeo.computeVertexNormals();
  if (sandGeo.index && sandGeo.attributes.uv) {
    sandGeo.computeTangents();
  }
  const sand = new THREE.Mesh(sandGeo, mats.sandMatte);
  sand.position.set(0, 0, -2.5);
  sand.receiveShadow = true;
  disposables.push(sandGeo);
  group.add(sand);

  // Curved arching coastal sea-grass tufts with olive-to-lime sunlit variation
  const bladeGeo = createCurvedGrassBladeGeometry();
  const tuftCoords: Array<[number, number]> = [
    [-7.6, -5.8],
    [-9.1, -8.4],
    [-10.8, -6.4],
    [-12.6, -9.2],
    [-14.2, -7.2],
    [-8.4, -10.8],
    [7.8, -6.0],
    [9.4, -8.6],
    [11.0, -6.5],
    [12.8, -9.4],
    [14.4, -7.4],
    [8.6, -11.0],
  ];
  const grassMesh = new THREE.InstancedMesh(bladeGeo, mats.seaGrass, tuftCoords.length * 5);
  const gDummy = new THREE.Object3D();
  const gColor = new THREE.Color();
  const grassPalette = [0x5da942, 0x73ba49, 0x4f943c, 0x82c452];
  let gIdx = 0;
  for (let t = 0; t < tuftCoords.length; t++) {
    const [tx, tz] = tuftCoords[t];
    const localZ = tz + 2.5;
    const wingFactor = THREE.MathUtils.smoothstep(Math.abs(tx), 6.0, 22.0);
    const backFactor = THREE.MathUtils.smoothstep(-localZ, -2.0, 10.0);
    const duneY =
      wingFactor *
      backFactor *
      (0.58 + Math.sin(tx * 0.26) * 0.24 + Math.cos(localZ * 0.45) * 0.16);
    for (let b = 0; b < 5; b++) {
      const ang = (b / 5) * Math.PI * 2 + t * 0.72;
      gDummy.position.set(tx + Math.cos(ang) * 0.06, duneY - 0.03, tz + Math.sin(ang) * 0.06);
      gDummy.rotation.set(0.16 + (b % 2) * 0.1, ang, 0);
      gDummy.scale.setScalar(0.76 + ((t + b) % 3) * 0.18);
      gDummy.updateMatrix();
      grassMesh.setMatrixAt(gIdx, gDummy.matrix);
      gColor.setHex(grassPalette[(t + b) % grassPalette.length]);
      grassMesh.setColorAt(gIdx, gColor);
      gIdx++;
    }
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  disposables.push(bladeGeo);
  group.add(grassMesh);

  // Glossy wet-sand tide strip + scalloped lapping surf foam shader
  const wetGeo = new THREE.PlaneGeometry(120, 2.35);
  wetGeo.rotateX(-Math.PI / 2);
  const wetMat = new THREE.MeshPhysicalMaterial({
    color: 0xb98137,
    roughness: 0.14,
    metalness: 0.06,
    clearcoat: 0.75,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.35,
  });
  const wetSand = new THREE.Mesh(wetGeo, wetMat);
  wetSand.position.set(0, 0.012, -14.8);
  wetSand.receiveShadow = true;
  disposables.push(wetGeo, wetMat);
  group.add(wetSand);

  const foamGeo = new THREE.PlaneGeometry(120, 2.15);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uFoamColor: { value: new THREE.Color(0xfaffff) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFoamColor;
      varying vec2 vUv;

      void main() {
        float x = vUv.x * 120.0;
        float surge = sin(uTime * 1.15) * 0.18;
        float scallop1 = sin(x * 0.65 + uTime * 0.7) * 0.07 + sin(x * 1.9 - uTime * 1.1) * 0.03;
        float scallop2 = cos(x * 0.9 - uTime * 0.85) * 0.06;

        float band1 = 1.0 - smoothstep(0.02, 0.16, abs(vUv.y - (0.52 + surge + scallop1)));
        float band2 = (1.0 - smoothstep(0.02, 0.14, abs(vUv.y - (0.34 - surge * 0.65 + scallop2)))) * 0.64;
        float edgeFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
        float alpha = clamp((band1 + band2) * edgeFade, 0.0, 0.85);
        gl_FragColor = vec4(uFoamColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const foam = new THREE.Mesh(foamGeo, foamMat);
  foam.position.set(0, 0.028, -15.1);
  disposables.push(foamGeo, foamMat);
  group.add(foam);

  // 2. Silky Animated Pixar Turquoise Ocean Swells
  const seaGeo = new THREE.PlaneGeometry(164, 74, 96, 36);
  seaGeo.rotateX(-Math.PI / 2);
  const seaUniforms = {
    uTime: { value: 0 },
    uShallow: { value: new THREE.Color(initialPreset.seaShallow) },
    uDeep: { value: new THREE.Color(initialPreset.seaDeep) },
    uSunDir: { value: new THREE.Vector3(...initialPreset.sunPos).normalize() },
    uSunGlow: { value: new THREE.Color(initialPreset.sunGlow) },
    uSkyHorizon: { value: new THREE.Color(initialPreset.skyHorizon) },
  };
  const seaMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.26,
    metalness: 0.05,
    envMapIntensity: 0.24,
  });
  seaMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = seaUniforms.uTime;
    shader.uniforms.uShallow = seaUniforms.uShallow;
    shader.uniforms.uDeep = seaUniforms.uDeep;
    shader.uniforms.uSunDir = seaUniforms.uSunDir;
    shader.uniforms.uSunGlow = seaUniforms.uSunGlow;
    shader.uniforms.uSkyHorizon = seaUniforms.uSkyHorizon;

    shader.vertexShader =
      `
      uniform float uTime;
      varying float vSeaDepth;
      varying float vWaveCrest;
      varying vec3 vWaterNormal;
      varying vec3 vSeaWorldPos;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float w1 = sin(position.x * 0.4 + uTime * 1.4) * 0.08;
        float w2 = cos(position.z * 0.65 - uTime * 1.8) * 0.068;
        float w3 = sin((position.x + position.z) * 0.92 + uTime * 2.15) * 0.032;
        transformed.y += w1 + w2 + w3;

        float dHx = cos(position.x * 0.4 + uTime * 1.4) * 0.032 + cos((position.x + position.z) * 0.92 + uTime * 2.15) * 0.029;
        float dHz = -sin(position.z * 0.65 - uTime * 1.8) * 0.0442 + cos((position.x + position.z) * 0.92 + uTime * 2.15) * 0.029;
        vWaterNormal = normalize(vec3(-dHx * 2.8, 1.0, -dHz * 2.8));
        vSeaWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vSeaDepth = clamp((37.0 - position.z) / 74.0, 0.0, 1.0);
        vWaveCrest = (w1 + w2 + w3) * 6.5;
        `,
      );

    shader.fragmentShader =
      `
      uniform float uTime;
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlow;
      uniform vec3 uSkyHorizon;
      varying float vSeaDepth;
      varying float vWaveCrest;
      varying vec3 vWaterNormal;
      varying vec3 vSeaWorldPos;
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
        #include <color_fragment>
        vec3 n = normalize(vWaterNormal);
        vec3 vDir = normalize(cameraPosition - vSeaWorldPos);
        float fresnel = pow(1.0 - max(dot(n, vDir), 0.0), 3.6) * 0.26;

        vec3 waterCol = mix(uShallow, uDeep, smoothstep(0.02, 0.48, vSeaDepth));
        waterCol = mix(waterCol, uSkyHorizon * 0.88, fresnel * 0.42);

        // Sunlit Pixar shallow lagoon caustic shimmer near the shoreline
        float shallowMask = 1.0 - smoothstep(0.0, 0.26, vSeaDepth);
        float c1 = sin(vSeaWorldPos.x * 1.45 + uTime * 1.25 + sin(vSeaWorldPos.z * 1.2 - uTime * 0.9));
        float c2 = cos(vSeaWorldPos.z * 1.75 - uTime * 1.45 + cos(vSeaWorldPos.x * 1.1 + uTime * 0.8));
        float caustic = pow(max(0.0, (c1 * c2 + 1.0) * 0.5), 3.2) * shallowMask * 0.18;

        float crestScatter = smoothstep(0.4, 1.0, vWaveCrest) * 0.13;
        vec3 reflDir = reflect(-normalize(uSunDir), n);
        float sunSpec = pow(max(dot(reflDir, vDir), 0.0), 108.0) * 0.56;

        diffuseColor.rgb = waterCol + vec3(0.45, 0.95, 0.98) * caustic + vec3(crestScatter) + uSunGlow * sunSpec;
        `,
      );
  };
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.set(0, -0.02, -51.5);
  disposables.push(seaGeo, seaMat);
  group.add(sea);

  // Sunlit turquoise bay sparkles
  const glintGeo = new THREE.PlaneGeometry(0.95, 0.22);
  glintGeo.rotateX(-Math.PI / 2);
  const glintMat = new THREE.MeshBasicMaterial({
    color: 0xeaffff,
    transparent: true,
    opacity: 0.7,
  });
  const glintMesh = new THREE.InstancedMesh(glintGeo, glintMat, 26);
  glintMesh.frustumCulled = false;
  const glintSeeds = Array.from({ length: 26 }, (_, i) => ({
    x: -17 + ((i * 5.3) % 34),
    z: -19 - ((i * 3.7) % 26),
    phase: i * 0.82,
  }));
  const _glintMat4 = new THREE.Matrix4();
  const _glintVec = new THREE.Vector3();
  const _glintScale = new THREE.Vector3();
  const _glintQuat = new THREE.Quaternion();
  disposables.push(glintGeo, glintMat);
  group.add(glintMesh);

  // Atmospheric floating sunlit sea-breeze dust motes above playfield
  const moteGeo = new THREE.SphereGeometry(0.032, 8, 6);
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfff5d4,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, 28);
  moteMesh.frustumCulled = false;
  const moteSeeds = Array.from({ length: 28 }, (_, i) => ({
    x: -5.2 + ((i * 1.93) % 10.4),
    y: 0.65 + ((i * 1.17) % 3.2),
    z: -5.2 + ((i * 1.47) % 6.8),
    phase: i * 1.1,
  }));
  disposables.push(moteGeo, moteMat);
  group.add(moteMesh);

  // 3. Foreground pearlescent scallop shell + plump coral starfish + smooth river pebbles
  const shell = buildBeachShell(mats);
  shell.position.set(1.02, 0.01, 1.52);
  shell.rotation.y = -0.32;
  group.add(shell);

  const starfish = buildStarfish(disposables);
  starfish.position.set(-1.18, 0.02, 1.72);
  starfish.rotation.y = 0.42;
  const starfishShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), mats.contactShadow);
  starfishShadow.rotation.x = -Math.PI / 2;
  starfishShadow.position.set(-1.18, 0.008, 1.72);
  disposables.push(starfishShadow.geometry);
  group.add(starfishShadow, starfish);

  const pebbleGeo = new THREE.SphereGeometry(0.072, 14, 10);
  const pebbleMat = new THREE.MeshPhysicalMaterial({
    color: 0xc2b2a0,
    roughness: 0.65,
    clearcoat: 0.25,
    sheen: 0.2,
  });
  disposables.push(pebbleGeo, pebbleMat);
  const pebbleOffsets: Array<[number, number, number]> = [
    [1.36, 1.78, 1.0],
    [1.48, 1.62, 0.72],
    [-1.42, 1.54, 0.85],
  ];
  for (const [px, pz, sc] of pebbleOffsets) {
    const pebble = new THREE.Mesh(pebbleGeo, pebbleMat);
    pebble.scale.set(1.22 * sc, 0.54 * sc, 0.95 * sc);
    pebble.position.set(px, 0.02, pz);
    pebble.castShadow = true;
    pebble.receiveShadow = true;
    group.add(pebble);
  }

  // 4. Festive pennant bunting arch across the middle distance behind open sand
  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 4.9, 16);
  const postL = new THREE.Mesh(postGeo, mats.woodTimber);
  postL.position.set(-4.15, 2.45, -7.2);
  postL.castShadow = true;
  const postR = new THREE.Mesh(postGeo, mats.woodTimber);
  postR.position.set(4.15, 2.45, -7.2);
  postR.castShadow = true;
  const postCapGeo = new THREE.SphereGeometry(0.145, 16, 12);
  const capPostL = new THREE.Mesh(postCapGeo, mats.goldMetal);
  capPostL.position.set(-4.15, 4.92, -7.2);
  const capPostR = new THREE.Mesh(postCapGeo, mats.goldMetal);
  capPostR.position.set(4.15, 4.92, -7.2);
  disposables.push(postGeo, postCapGeo);
  group.add(postL, postR, capPostL, capPostR);

  const ropeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-4.15, 4.7, -7.2),
    new THREE.Vector3(-2.0, 4.15, -7.2),
    new THREE.Vector3(0, 3.92, -7.2),
    new THREE.Vector3(2.0, 4.15, -7.2),
    new THREE.Vector3(4.15, 4.7, -7.2),
  ]);
  const ropeGeo = new THREE.TubeGeometry(ropeCurve, 32, 0.028, 10, false);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xf8eedb, roughness: 0.65 });
  const rope = new THREE.Mesh(ropeGeo, ropeMat);
  disposables.push(ropeGeo, ropeMat);
  group.add(rope);

  const pennantColors = [0xe44034, 0xf7be3e, 0x1b58c2, 0xfff6e2];
  const flagShape = new THREE.Shape();
  flagShape.moveTo(-0.18, 0);
  flagShape.lineTo(0.18, 0);
  flagShape.lineTo(0.02, -0.42);
  flagShape.quadraticCurveTo(0, -0.46, -0.02, -0.42);
  flagShape.closePath();
  const flagGeo = new THREE.ShapeGeometry(flagShape, 6);
  disposables.push(flagGeo);

  const flagMats = pennantColors.map((hex) => {
    const m = new THREE.MeshPhysicalMaterial({
      color: hex,
      roughness: 0.5,
      sheen: 0.45,
      sheenColor: new THREE.Color(0xffffff),
      side: THREE.DoubleSide,
    });
    disposables.push(m);
    return m;
  });

  // Gleaming brass collars on bunting timber posts
  const collarGeo = new THREE.TorusGeometry(0.135, 0.028, 10, 20);
  collarGeo.rotateX(Math.PI / 2);
  disposables.push(collarGeo);
  for (const px of [-4.15, 4.15]) {
    const collar = new THREE.Mesh(collarGeo, mats.goldMetal);
    collar.position.set(px, 4.72, -7.2);
    group.add(collar);
  }

  const pennants: THREE.Mesh[] = [];
  for (let i = 1; i <= 15; i++) {
    const t = i / 16;
    const pt = ropeCurve.getPoint(t);
    const flag = new THREE.Mesh(flagGeo, flagMats[i % flagMats.length]);
    flag.position.copy(pt);
    group.add(flag);
    pennants.push(flag);
  }

  // Warm Pixar carnival fairy bulbs nestled along the bunting arch
  const bulbGeo = new THREE.SphereGeometry(0.056, 10, 8);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff6d2,
    emissive: 0xffc654,
    emissiveIntensity: 1.05,
    roughness: 0.24,
  });
  const bulbCount = 14;
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
  const bulbPoints = Array.from({ length: bulbCount }, (_, i) => {
    const t = (i + 1.5) / 16;
    const pt = ropeCurve.getPoint(t);
    return { x: pt.x, y: pt.y - 0.068, z: pt.z + 0.032, phase: i * 0.65 };
  });
  disposables.push(bulbGeo, bulbMat);
  group.add(bulbMesh);

  // 5. Flanking curved-trunk palms with wind sway
  const frondGeo = createCurvedPalmFrondGeometry();
  disposables.push(frondGeo);
  const palmSpecs = [
    { x: -4.45, z: -7.6, h: 5.1, lean: 0.78, seed: 0.4 },
    { x: -7.2, z: -10.4, h: 6.2, lean: 1.0, seed: 1.7 },
    { x: 4.55, z: -7.8, h: 5.2, lean: -0.78, seed: 2.3 },
    { x: 7.4, z: -10.8, h: 6.0, lean: -0.95, seed: 3.1 },
  ];
  const palmShadowGeo = new THREE.PlaneGeometry(1.25, 1.25);
  palmShadowGeo.rotateX(-Math.PI / 2);
  disposables.push(palmShadowGeo);
  const palmCrowns: Array<{ crown: THREE.Group; phase: number }> = [];
  for (const p of palmSpecs) {
    const built = buildPalmTree(mats, frondGeo, p.h, p.lean, p.seed);
    built.group.position.set(p.x, 0, p.z);
    const pShadow = new THREE.Mesh(palmShadowGeo, mats.contactShadow);
    pShadow.position.set(p.x, 0.01, p.z);
    group.add(pShadow, built.group);
    disposables.push(built.trunkGeo);
    palmCrowns.push({ crown: built.crown, phase: built.phase });
  }

  // 6. Detailed beach cabanas + scalloped Pixar beach umbrellas on outer beach wings
  const cabanaL = buildBeachCabana(mats, 0xf9e0ba, 0xe44a3a, disposables);
  cabanaL.position.set(-11.4, 0, -13.0);
  cabanaL.rotation.y = 0.22;
  const cabanaR = buildBeachCabana(mats, 0xf8ceba, 0x1a59c0, disposables);
  cabanaR.position.set(11.6, 0, -13.0);
  cabanaR.rotation.y = -0.22;
  group.add(cabanaL, cabanaR);

  const umbrellaL = buildBeachUmbrella(mats, 0xe64d3d, 0xfff4dc, disposables);
  umbrellaL.position.set(-6.5, 0.02, -9.4);
  umbrellaL.rotation.set(0.08, 0.35, -0.14);
  const umbrellaR = buildBeachUmbrella(mats, 0x17a2b8, 0xfff4dc, disposables);
  umbrellaR.position.set(6.7, 0.02, -9.6);
  umbrellaR.rotation.set(0.07, -0.4, 0.14);
  const umbShadowGeo = new THREE.PlaneGeometry(2.45, 2.45);
  umbShadowGeo.rotateX(-Math.PI / 2);
  disposables.push(umbShadowGeo);
  const umbShadowL = new THREE.Mesh(umbShadowGeo, mats.contactShadow);
  umbShadowL.position.set(-6.35, 0.014, -9.35);
  const umbShadowR = new THREE.Mesh(umbShadowGeo, mats.contactShadow);
  umbShadowR.position.set(6.55, 0.014, -9.55);
  group.add(umbShadowL, umbShadowR, umbrellaL, umbrellaR);

  // 6a. Distant Mediterranean pastel headlands + red-and-white striped Pixar lighthouse (far bay wings)
  const headlandL = buildCoastalHeadland(false, mats, disposables);
  headlandL.position.set(-27.5, -0.3, -46);
  headlandL.rotation.y = 0.34;
  const headlandR = buildCoastalHeadland(true, mats, disposables);
  headlandR.position.set(27.5, -0.3, -47);
  headlandR.rotation.y = -0.28;
  group.add(headlandL, headlandR);

  // 6b. Seaside timber bollards + draped rope swags along far outer boardwalk wings
  const bollardGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.92, 14);
  const bollardCapGeo = new THREE.SphereGeometry(0.125, 14, 10);
  disposables.push(bollardGeo, bollardCapGeo);
  for (const side of [-1, 1]) {
    const xs: number[] = [];
    for (let i = 0; i < 3; i++) {
      const bx = side * (6.2 + i * 2.1);
      xs.push(bx);
      const bollard = new THREE.Mesh(bollardGeo, mats.woodTimber);
      bollard.position.set(bx, 0.42, -12.6);
      bollard.castShadow = true;
      const cap = new THREE.Mesh(bollardCapGeo, mats.goldMetal);
      cap.position.set(bx, 0.92, -12.6);
      group.add(bollard, cap);
    }
    for (let i = 0; i < xs.length - 1; i++) {
      const swagCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xs[i], 0.78, -12.6),
        new THREE.Vector3((xs[i] + xs[i + 1]) * 0.5, 0.54, -12.56),
        new THREE.Vector3(xs[i + 1], 0.78, -12.6),
      ]);
      const swagGeo = new THREE.TubeGeometry(swagCurve, 14, 0.024, 8, false);
      disposables.push(swagGeo);
      group.add(new THREE.Mesh(swagGeo, ropeMat));
    }
  }

  // 7. Curved-sail sailboats gliding across turquoise bay
  const boats = [
    { mesh: buildSailboat(0xffffff, disposables), baseX: -6.2, z: -26, speed: 0.24, phase: 0 },
    { mesh: buildSailboat(0xff8e63, disposables), baseX: 4.8, z: -31, speed: -0.18, phase: 2.1 },
    { mesh: buildSailboat(0xfff1a8, disposables), baseX: 1.1, z: -36, speed: 0.14, phase: 4.0 },
  ];
  boats.forEach((b) => {
    b.mesh.position.set(b.baseX, 0.02, b.z);
    group.add(b.mesh);
  });

  // 7b. Soaring Pixar coastal seagulls gliding high above the turquoise bay
  const seagulls = [
    { ...buildSeagull(disposables), centerX: -3.2, baseY: 8.6, z: -22, rx: 4.2, speed: 0.34, phase: 0.4 },
    { ...buildSeagull(disposables), centerX: 3.8, baseY: 9.8, z: -26, rx: 4.8, speed: 0.28, phase: 2.4 },
    { ...buildSeagull(disposables), centerX: 0.2, baseY: 11.2, z: -31, rx: 5.5, speed: 0.24, phase: 4.3 },
  ];
  for (const sg of seagulls) {
    sg.root.position.set(sg.centerX, sg.baseY, sg.z);
    group.add(sg.root);
  }

  // 8. Painterly Pixar cumulus clouds with warm sunlit crowns & cool sky-lavender undersides
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: {
      uTopColor: { value: new THREE.Color(0xfffcf4) },
      uBaseColor: { value: new THREE.Color(0xb6d3ef) },
      uSunGlow: { value: new THREE.Color(initialPreset.sunGlow) },
      uSunDir: { value: new THREE.Vector3(...initialPreset.sunPos).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      void main() {
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uBaseColor;
      uniform vec3 uSunGlow;
      uniform vec3 uSunDir;
      varying vec3 vWorldNormal;

      void main() {
        vec3 n = normalize(vWorldNormal);
        float upMix = smoothstep(-0.55, 0.72, n.y);
        float sunLit = smoothstep(-0.2, 0.9, dot(n, normalize(uSunDir)));
        vec3 col = mix(uBaseColor, uTopColor, upMix);
        col = mix(col, mix(uTopColor, uSunGlow, 0.28), sunLit * 0.42);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  disposables.push(cloudMat);
  const clouds: Array<{ group: THREE.Group; baseX: number; baseY: number; phase: number }> = [];
  const cloudSpots = [
    { x: -12, y: 11.6, z: -48, scale: 1.65, phase: 0.2 },
    { x: 2.5, y: 13.1, z: -54, scale: 1.95, phase: 1.9 },
    { x: 14, y: 10.9, z: -46, scale: 1.45, phase: 3.4 },
  ];
  const puffGeo = new THREE.SphereGeometry(1, 20, 14);
  disposables.push(puffGeo);
  for (const cs of cloudSpots) {
    const cg = new THREE.Group();
    cg.position.set(cs.x, cs.y, cs.z);
    cg.scale.setScalar(cs.scale);
    const puffOffsets = [
      [0, 0.1, 0, 1.34],
      [-1.12, -0.14, 0.12, 0.98],
      [1.14, -0.17, -0.08, 1.04],
      [-0.46, 0.36, -0.15, 0.88],
      [0.56, 0.3, 0.14, 0.9],
      [0.05, 0.44, 0.08, 0.72],
    ];
    for (const [px, py, pz, r] of puffOffsets) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.scale.set(1.36 * r, 0.72 * r, 0.84 * r);
      puff.position.set(px, py, pz);
      cg.add(puff);
    }
    group.add(cg);
    clouds.push({ group: cg, baseX: cs.x, baseY: cs.y, phase: cs.phase });
  }

  return {
    group,
    applyTimeOfDay: (preset: TimeOfDayPreset) => {
      skyMat.uniforms.uZenith.value.set(preset.skyZenith);
      skyMat.uniforms.uMid.value.set(preset.skyMid);
      skyMat.uniforms.uHorizon.value.set(preset.skyHorizon);
      skyMat.uniforms.uSunGlow.value.set(preset.sunGlow);
      skyMat.uniforms.uSunDir.value.set(...preset.sunPos).normalize();

      seaUniforms.uShallow.value.set(preset.seaShallow);
      seaUniforms.uDeep.value.set(preset.seaDeep);
      seaUniforms.uSunDir.value.set(...preset.sunPos).normalize();
      seaUniforms.uSunGlow.value.set(preset.sunGlow);
      seaUniforms.uSkyHorizon.value.set(preset.skyHorizon);

      cloudMat.uniforms.uSunGlow.value.set(preset.sunGlow);
      cloudMat.uniforms.uSunDir.value.set(...preset.sunPos).normalize();
      if (preset.id === 'sunset') {
        cloudMat.uniforms.uTopColor.value.set('#ffe4cc');
        cloudMat.uniforms.uBaseColor.value.set('#907eb8');
      } else if (preset.id === 'golden') {
        cloudMat.uniforms.uTopColor.value.set('#fff3db');
        cloudMat.uniforms.uBaseColor.value.set('#a8b6d9');
      } else {
        cloudMat.uniforms.uTopColor.value.set('#fffcf4');
        cloudMat.uniforms.uBaseColor.value.set('#b6d3ef');
      }
    },
    update: (timeSec: number) => {
      seaUniforms.uTime.value = timeSec;
      foamMat.uniforms.uTime.value = timeSec;

      // Sunlit turquoise bay sparkles
      for (let i = 0; i < glintSeeds.length; i++) {
        const g = glintSeeds[i];
        const pulse = 0.42 + 0.58 * Math.sin(timeSec * 2.1 + g.phase);
        _glintVec.set(g.x, 0.048, g.z);
        _glintScale.set(pulse * 1.15, 1, pulse);
        _glintMat4.compose(_glintVec, _glintQuat, _glintScale);
        glintMesh.setMatrixAt(i, _glintMat4);
      }
      glintMesh.instanceMatrix.needsUpdate = true;

      // Warm carnival fairy bulbs along the bunting arch
      for (let i = 0; i < bulbPoints.length; i++) {
        const bp = bulbPoints[i];
        const sway = Math.sin(timeSec * 2.2 + bp.phase) * 0.025;
        const twinkle = 0.88 + 0.18 * Math.sin(timeSec * 3.1 + bp.phase * 1.4);
        _glintVec.set(bp.x, bp.y + sway * 0.25, bp.z + sway);
        _glintScale.setScalar(twinkle);
        _glintMat4.compose(_glintVec, _glintQuat, _glintScale);
        bulbMesh.setMatrixAt(i, _glintMat4);
      }
      bulbMesh.instanceMatrix.needsUpdate = true;

      // Drifting sunlit golden coastal dust motes
      for (let i = 0; i < moteSeeds.length; i++) {
        const m = moteSeeds[i];
        const mx = m.x + Math.sin(timeSec * 0.42 + m.phase) * 0.35;
        const my = m.y + Math.sin(timeSec * 0.65 + m.phase * 1.3) * 0.22;
        const mz = m.z + Math.cos(timeSec * 0.38 + m.phase) * 0.28;
        const ms = 0.55 + 0.45 * Math.sin(timeSec * 1.4 + m.phase);
        _glintVec.set(mx, my, mz);
        _glintScale.setScalar(ms);
        _glintMat4.compose(_glintVec, _glintQuat, _glintScale);
        moteMesh.setMatrixAt(i, _glintMat4);
      }
      moteMesh.instanceMatrix.needsUpdate = true;

      // Gentle palm crown breeze & pennant sway
      for (const pc of palmCrowns) {
        pc.crown.rotation.z = Math.sin(timeSec * 1.15 + pc.phase) * 0.036;
        pc.crown.rotation.x = Math.cos(timeSec * 0.9 + pc.phase) * 0.024;
      }
      for (let i = 0; i < pennants.length; i++) {
        pennants[i].rotation.x = Math.sin(timeSec * 2.6 + i * 0.5) * 0.14;
      }

      // Sailboats drift & gentle wave bob
      for (const b of boats) {
        const span = 18;
        const offset = ((timeSec * b.speed + b.phase + span) % (span * 2)) - span;
        b.mesh.position.x = b.baseX + offset * 0.35;
        b.mesh.position.y = 0.03 + Math.sin(timeSec * 1.8 + b.phase) * 0.045;
        b.mesh.rotation.z = Math.sin(timeSec * 1.4 + b.phase) * 0.045;
      }

      // Soaring coastal seagulls with fluid wing flaps & banked turns
      for (const sg of seagulls) {
        const ang = timeSec * sg.speed + sg.phase;
        const nx = sg.centerX + Math.sin(ang) * sg.rx;
        const ny = sg.baseY + Math.sin(ang * 2.0) * 0.42;
        const nz = sg.z + Math.cos(ang) * 2.2;
        sg.root.position.set(nx, ny, nz);
        sg.root.rotation.y = Math.atan2(Math.cos(ang) * sg.rx, -Math.sin(ang) * 2.2);
        sg.root.rotation.z = -Math.sin(ang) * 0.22;
        const flap = Math.sin(timeSec * 5.2 + sg.phase * 2.0) * 0.38;
        sg.leftWing.rotation.z = flap;
        sg.rightWing.rotation.z = -flap;
      }

      // Soft cloud drift & vertical buoyancy
      for (const c of clouds) {
        c.group.position.x = c.baseX + Math.sin(timeSec * 0.08 + c.phase) * 2.4;
        c.group.position.y = c.baseY + Math.cos(timeSec * 0.22 + c.phase) * 0.16;
      }
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
