import * as THREE from 'three';
import type { PlatformDef } from '../data/types';
import type { BeachMaterialLibrary } from './materials';
import type { SimPiece } from './physics';

function safeComputeTangents(geo: THREE.BufferGeometry): void {
  if (geo.index && geo.attributes.normal && geo.attributes.uv) {
    geo.computeTangents();
  }
}

/**
 * Normalize planar box UVs to [0..1] across each dominant axis so rounded
 * beveled ExtrudeGeometry blocks display crisp wood & stripe maps without stretching.
 */
function normalizeBoxUvs(geo: THREE.BufferGeometry, w: number, h: number, d: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  if (!pos || !norm || !uv) return;

  const invW = 1 / Math.max(0.001, w);
  const invH = 1 / Math.max(0.001, h);
  const invD = 1 / Math.max(0.001, d);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(norm.getX(i));
    const ay = Math.abs(norm.getY(i));
    const az = Math.abs(norm.getZ(i));

    if (ay >= ax && ay >= az) {
      uv.setXY(i, x * invW + 0.5, z * invD + 0.5);
    } else if (ax >= ay && ax >= az) {
      uv.setXY(i, z * invD + 0.5, y * invH + 0.5);
    } else {
      uv.setXY(i, x * invW + 0.5, y * invH + 0.5);
    }
  }
  uv.needsUpdate = true;
}

function createRoundedBoxGeometry(
  w: number,
  h: number,
  d: number,
  radius: number,
  bevelThickness: number,
  bevelSegments = 4,
): THREE.BufferGeometry {
  const b = Math.min(bevelThickness, w * 0.22, h * 0.22, d * 0.22);
  const r = Math.min(radius, (w - b * 2) * 0.4, (h - b * 2) * 0.4);
  const hw = Math.max(0.02, w * 0.5 - b);
  const hh = Math.max(0.02, h * 0.5 - b);
  const depth = Math.max(0.02, d - b * 2);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 10,
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments,
  });
  geo.center();
  normalizeBoxUvs(geo, w, h, d);
  return geo;
}

function buildGearShape(outerR: number, innerR: number, teeth: number): THREE.Shape {
  const shape = new THREE.Shape();
  const steps = teeth * 2;
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * Math.PI * 2;
    const a1 = ((i + 0.42) / steps) * Math.PI * 2;
    const a2 = ((i + 0.58) / steps) * Math.PI * 2;
    const a3 = ((i + 1) / steps) * Math.PI * 2;
    const r0 = i % 2 === 0 ? outerR : innerR;
    const r1 = i % 2 === 0 ? innerR : outerR;
    if (i === 0) shape.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
    else shape.lineTo(Math.cos(a0) * r0, Math.sin(a0) * r0);
    shape.lineTo(Math.cos(a1) * r0, Math.sin(a1) * r0);
    shape.lineTo(Math.cos(a2) * r1, Math.sin(a2) * r1);
    shape.lineTo(Math.cos(a3) * r1, Math.sin(a3) * r1);
  }
  shape.closePath();
  return shape;
}

/**
 * Smooth spline-sculpted Pixar carnival cannon with 48-segment tulip muzzle,
 * beveled wooden carriage cradle, chamfered elevation gear wheels, twin recoil
 * dampers, elevated 3D gold star crest, and brass front sight bead.
 */
export function buildCarnivalCannon(mats: BeachMaterialLibrary): {
  root: THREE.Group;
  barrelPivot: THREE.Group;
  gears: THREE.Mesh[];
} {
  const root = new THREE.Group();
  root.scale.setScalar(0.78);

  // Smoothly beveled wooden carriage cradle + brass runner skids
  const cradleGeo = createRoundedBoxGeometry(0.86, 0.34, 0.8, 0.08, 0.045, 4);
  const cradle = new THREE.Mesh(cradleGeo, mats.woodTimber);
  cradle.position.set(0, -0.34, 0.08);
  cradle.castShadow = true;
  cradle.receiveShadow = true;
  root.add(cradle);

  const skidGeo = createRoundedBoxGeometry(0.11, 0.07, 0.88, 0.025, 0.015, 3);
  for (const side of [-1, 1]) {
    const skid = new THREE.Mesh(skidGeo, mats.goldMetal);
    skid.position.set(side * 0.36, -0.5, 0.08);
    skid.castShadow = true;
    root.add(skid);
  }

  // Sleek rounded gold trunnion hub bar
  const trunnionGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 24);
  trunnionGeo.rotateZ(Math.PI / 2);
  const trunnion = new THREE.Mesh(trunnionGeo, mats.goldMetal);
  trunnion.position.set(0, -0.02, 0.04);
  trunnion.castShadow = true;
  root.add(trunnion);

  // Chamfered brass elevation gear wheels flanking the trunnion
  const gearShape = buildGearShape(0.275, 0.215, 12);
  const gearGeo = new THREE.ExtrudeGeometry(gearShape, {
    depth: 0.055,
    curveSegments: 8,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.009,
    bevelSegments: 4,
  });
  gearGeo.center();
  gearGeo.rotateY(Math.PI / 2);

  const cheekGeo = createRoundedBoxGeometry(0.068, 0.34, 0.28, 0.03, 0.014, 3);
  const gears: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const gear = new THREE.Mesh(gearGeo, mats.goldMetal);
    gear.position.set(side * 0.49, 0.02, -0.04);
    gear.castShadow = true;
    root.add(gear);
    gears.push(gear);

    const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.048, 22), mats.silverMetal);
    hubCap.rotation.z = Math.PI / 2;
    hubCap.position.set(side * 0.535, 0.02, -0.04);
    const hubBolt = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 10), mats.goldMetal);
    hubBolt.position.set(side * 0.562, 0.02, -0.04);
    root.add(hubCap, hubBolt);

    const bracket = new THREE.Mesh(cheekGeo, mats.woodTimber);
    bracket.position.set(side * 0.42, -0.17, 0.04);
    bracket.castShadow = true;
    const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), mats.goldMetal);
    rivet.position.set(side * 0.455, -0.22, 0.11);
    root.add(bracket, rivet);
  }

  const cannonShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55, 1.65),
    mats.contactShadow,
  );
  cannonShadow.rotation.x = -Math.PI / 2;
  cannonShadow.position.set(0, -0.535, 0.02);
  root.add(cannonShadow);

  // Stationary recoil guide collar ring
  const sleeveRing = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.028, 16, 40), mats.goldMetal);
  sleeveRing.position.set(0, 0, -0.14);
  sleeveRing.castShadow = true;
  root.add(sleeveRing);

  // Barrel pivot tilts in yaw & pitch toward aimed point
  const barrelPivot = new THREE.Group();
  root.add(barrelPivot);

  // Smooth spline-interpolated lathe profile for silky Pixar silhouette
  const controlPts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.37),
    new THREE.Vector2(0.24, -0.365),
    new THREE.Vector2(0.365, -0.31),
    new THREE.Vector2(0.398, -0.04),
    new THREE.Vector2(0.36, 0.34),
    new THREE.Vector2(0.33, 0.56),
    new THREE.Vector2(0.305, 0.8),
    new THREE.Vector2(0.355, 0.96),
    new THREE.Vector2(0.425, 1.07),
    new THREE.Vector2(0.38, 1.1),
    new THREE.Vector2(0.315, 1.08),
    new THREE.Vector2(0.245, 0.94),
    new THREE.Vector2(0.24, 0.4),
    new THREE.Vector2(0.01, 0.4),
  ];
  const barrelSpline = new THREE.SplineCurve(controlPts);
  const barrelGeo = new THREE.LatheGeometry(barrelSpline.getPoints(48), 48);
  barrelGeo.rotateX(-Math.PI / 2);
  safeComputeTangents(barrelGeo);
  const barrel = new THREE.Mesh(barrelGeo, mats.cannonBlue);
  barrel.castShadow = true;
  barrel.receiveShadow = true;
  barrelPivot.add(barrel);

  // Twin brass hydraulic recoil dampener cylinders
  const rodHousingGeo = new THREE.CylinderGeometry(0.046, 0.05, 0.56, 18);
  rodHousingGeo.rotateX(Math.PI / 2);
  const innerRodGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.76, 16);
  innerRodGeo.rotateX(Math.PI / 2);
  const collarCapGeo = new THREE.TorusGeometry(0.052, 0.014, 10, 18);
  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(rodHousingGeo, mats.goldMetal);
    housing.position.set(side * 0.355, -0.15, -0.22);
    housing.castShadow = true;
    const piston = new THREE.Mesh(innerRodGeo, mats.silverMetal);
    piston.position.set(side * 0.355, -0.15, -0.44);
    const collar = new THREE.Mesh(collarCapGeo, mats.goldMetal);
    collar.position.set(side * 0.355, -0.15, -0.5);
    barrelPivot.add(housing, piston, collar);
  }

  // Polished gold barrel bands
  const ringSpecs = [
    { z: 0.12, r: 0.39, tube: 0.032 },
    { z: -0.48, r: 0.342, tube: 0.03 },
    { z: -0.97, r: 0.378, tube: 0.035 },
  ];
  for (const rs of ringSpecs) {
    const ringGeo = new THREE.TorusGeometry(rs.r, rs.tube, 18, 42);
    const ring = new THREE.Mesh(ringGeo, mats.goldMetal);
    ring.position.z = rs.z;
    ring.castShadow = true;
    barrelPivot.add(ring);
  }

  // Plump beveled gold carnival star crest mounted atop the cobalt barrel
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? 0.145 : 0.066;
    const sx = Math.cos(a) * rad;
    const sy = Math.sin(a) * rad;
    if (i === 0) starShape.moveTo(sx, sy);
    else starShape.lineTo(sx, sy);
  }
  starShape.closePath();
  const crestGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.03,
    curveSegments: 8,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 4,
  });
  crestGeo.center();
  crestGeo.rotateX(-Math.PI / 2);
  const crest = new THREE.Mesh(crestGeo, mats.goldMetal);
  crest.position.set(0, 0.368, -0.18);
  crest.rotation.x = 0.06;
  crest.castShadow = true;
  barrelPivot.add(crest);

  // Brass front sight bead at muzzle top lip
  const sightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.034, 0.065, 16), mats.goldMetal);
  sightPost.position.set(0, 0.428, -1.03);
  const sightBead = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), mats.goldMetal);
  sightBead.position.set(0, 0.47, -1.03);
  barrelPivot.add(sightPost, sightBead);

  // Breech collar & dome knob
  const breechRing = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.024, 14, 28), mats.goldMetal);
  breechRing.position.set(0, 0, 0.36);
  const breech = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 16), mats.goldMetal);
  breech.position.set(0, 0, 0.44);
  barrelPivot.add(breechRing, breech);

  // Dark inner bore cap so muzzle reads deep
  const bore = new THREE.Mesh(
    new THREE.CircleGeometry(0.24, 28),
    new THREE.MeshBasicMaterial({ color: 0x091428 }),
  );
  bore.position.set(0, 0, -0.78);
  bore.rotation.y = Math.PI;
  barrelPivot.add(bore);

  return { root, barrelPivot, gears };
}

/**
 * Smoothly beveled striped carnival platform with rounded boardwalk top deck,
 * sculpted brass trim molding, timber plinth, and rounded brass corner bumper posts.
 */
export function buildStripedPlatform(
  plat: PlatformDef,
  mats: BeachMaterialLibrary,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(plat.x, 0, plat.z);

  const sideMat = plat.stripeColor === 'red' ? mats.platformRed : mats.platformBlue;
  const bodyGeo = createRoundedBoxGeometry(plat.w, plat.h - 0.06, plat.d, 0.08, 0.035, 4);
  const body = new THREE.Mesh(bodyGeo, sideMat);
  body.position.y = (plat.h - 0.06) * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Rounded beveled boardwalk top deck cap
  const deckGeo = createRoundedBoxGeometry(plat.w + 0.1, 0.08, plat.d + 0.1, 0.06, 0.022, 4);
  const deck = new THREE.Mesh(deckGeo, mats.platformDeck);
  deck.position.y = plat.y - 0.04;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  // Smooth gold edge molding strip + timber plinth
  const trimGeo = createRoundedBoxGeometry(plat.w + 0.13, 0.042, plat.d + 0.13, 0.04, 0.015, 3);
  const trim = new THREE.Mesh(trimGeo, mats.goldMetal);
  trim.position.y = plat.y - 0.082;
  trim.castShadow = true;
  group.add(trim);

  const plinthGeo = createRoundedBoxGeometry(plat.w + 0.1, 0.06, plat.d + 0.1, 0.05, 0.018, 3);
  const plinth = new THREE.Mesh(plinthGeo, mats.woodTimber);
  plinth.position.y = 0.032;
  plinth.receiveShadow = true;
  group.add(plinth);

  const cornerGeo = new THREE.CylinderGeometry(0.058, 0.062, plat.h - 0.07, 16);
  const cornerCapGeo = new THREE.SphereGeometry(0.064, 14, 10);
  const cornerPinGeo = new THREE.SphereGeometry(0.026, 10, 8);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = sx * (plat.w * 0.5 - 0.02);
      const cz = sz * (plat.d * 0.5 - 0.02);
      const corner = new THREE.Mesh(cornerGeo, mats.goldMetal);
      corner.position.set(cx, (plat.h - 0.08) * 0.5, cz);
      corner.castShadow = true;
      const cap = new THREE.Mesh(cornerCapGeo, mats.goldMetal);
      cap.scale.set(1, 0.55, 1);
      cap.position.set(cx, plat.y - 0.07, cz);
      const pin = new THREE.Mesh(cornerPinGeo, mats.silverMetal);
      pin.position.set(sx * (plat.w * 0.5 + 0.014), plat.y - 0.13, sz * (plat.d * 0.5 + 0.032));
      group.add(corner, cap, pin);
    }
  }

  // Soft ground contact shadow on sand
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(plat.w + 0.72, plat.d + 0.72),
    mats.contactShadow,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  group.add(shadow);

  return group;
}

/**
 * Smooth sculpted Pixar 3D target & structural pieces: pillowed star blocks,
 * lathe-embossed tin cans with rolled silver rims, curved carnival cones,
 * and chamfered timber beams with brass straps & rivets.
 */
export function buildStackPieceMesh(
  piece: SimPiece,
  mats: BeachMaterialLibrary,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(piece.x, piece.y, piece.z);

  if (piece.kind === 'star_block') {
    const s = piece.w;
    const shape = new THREE.Shape();
    const hw = s * 0.41;
    const r = s * 0.08;
    shape.moveTo(-hw + r, -hw);
    shape.lineTo(hw - r, -hw);
    shape.quadraticCurveTo(hw, -hw, hw, -hw + r);
    shape.lineTo(hw, hw - r);
    shape.quadraticCurveTo(hw, hw, hw - r, hw);
    shape.lineTo(-hw + r, hw);
    shape.quadraticCurveTo(-hw, hw, -hw, hw - r);
    shape.lineTo(-hw, -hw + r);
    shape.quadraticCurveTo(-hw, -hw, -hw + r, -hw);

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: s * 0.8,
      curveSegments: 12,
      bevelEnabled: true,
      bevelThickness: s * 0.1,
      bevelSize: s * 0.09,
      bevelSegments: 5,
    });
    extrudeGeo.center();
    normalizeBoxUvs(extrudeGeo, s, s, s);
    const core = new THREE.Mesh(extrudeGeo, mats.starBlockSide);
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    const plateGeo = new THREE.PlaneGeometry(s * 0.82, s * 0.82);
    const front = new THREE.Mesh(plateGeo, mats.starBlockFace);
    front.position.z = s * 0.502;
    front.receiveShadow = true;
    const back = new THREE.Mesh(plateGeo, mats.starBlockFace);
    back.position.z = -s * 0.502;
    back.rotation.y = Math.PI;
    back.receiveShadow = true;
    group.add(front, back);
    return group;
  }

  if (piece.kind === 'tin_can') {
    const r = piece.w * 0.5;
    const h = piece.h;
    const bodyMat = piece.colorVariant === 'teal' ? mats.tinCanTeal : mats.tinCanRed;

    const halfH = h * 0.5 - 0.02;
    const wallR = r * 0.955;
    const beadR = r * 0.986;
    const canPts: THREE.Vector2[] = [
      new THREE.Vector2(wallR, -halfH),
      new THREE.Vector2(beadR, -halfH * 0.65),
      new THREE.Vector2(wallR, -halfH * 0.45),
      new THREE.Vector2(beadR, 0),
      new THREE.Vector2(wallR, halfH * 0.45),
      new THREE.Vector2(beadR, halfH * 0.65),
      new THREE.Vector2(wallR, halfH),
    ];
    const cylGeo = new THREE.LatheGeometry(canPts, 40);
    safeComputeTangents(cylGeo);
    const cyl = new THREE.Mesh(cylGeo, bodyMat);
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    group.add(cyl);

    const capGeo = new THREE.CylinderGeometry(r * 0.93, r * 0.93, 0.024, 36);
    const topCap = new THREE.Mesh(capGeo, mats.silverMetal);
    topCap.position.y = h * 0.5 - 0.025;
    const botCap = new THREE.Mesh(capGeo, mats.silverMetal);
    botCap.position.y = -h * 0.5 + 0.025;
    group.add(topCap, botCap);

    const rimGeo = new THREE.TorusGeometry(r * 0.97, 0.03, 16, 40);
    rimGeo.rotateX(Math.PI / 2);
    const topRim = new THREE.Mesh(rimGeo, mats.silverMetal);
    topRim.position.y = h * 0.5 - 0.015;
    topRim.castShadow = true;
    const botRim = new THREE.Mesh(rimGeo, mats.silverMetal);
    botRim.position.y = -h * 0.5 + 0.015;
    botRim.castShadow = true;
    group.add(topRim, botRim);

    return group;
  }

  if (piece.kind === 'cone_cap') {
    const r = piece.w * 0.5;
    const h = piece.h;
    const mat = piece.colorVariant === 'gold' ? mats.coneGold : mats.coneRed;

    // Gentle bell-curved Pixar party cone via LatheGeometry
    const conePts: THREE.Vector2[] = [
      new THREE.Vector2(0.005, -h * 0.48),
      new THREE.Vector2(r * 0.92, -h * 0.48),
      new THREE.Vector2(r * 0.96, -h * 0.44),
      new THREE.Vector2(r * 0.72, -h * 0.12),
      new THREE.Vector2(r * 0.44, h * 0.18),
      new THREE.Vector2(r * 0.2, h * 0.42),
      new THREE.Vector2(0.01, h * 0.47),
    ];
    const coneGeo = new THREE.LatheGeometry(conePts, 36);
    safeComputeTangents(coneGeo);
    const cone = new THREE.Mesh(coneGeo, mat);
    cone.position.y = 0.01;
    cone.castShadow = true;
    cone.receiveShadow = true;
    group.add(cone);

    const rimGeo = new THREE.TorusGeometry(r * 0.93, 0.035, 16, 36);
    rimGeo.rotateX(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, mats.goldMetal);
    rim.position.y = -h * 0.5 + 0.035;
    rim.castShadow = true;
    group.add(rim);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(r * 0.22, r * 0.33, 0.06, 22),
      mats.silverMetal,
    );
    collar.position.y = h * 0.5 - 0.07;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.072, 20, 16), mats.goldMetal);
    finial.position.y = h * 0.5 - 0.012;
    finial.castShadow = true;
    group.add(collar, finial);

    return group;
  }

  // wood_base or wood_beam (smooth beveled timber + chamfered brass straps & dome rivets)
  const plankGeo = createRoundedBoxGeometry(piece.w, piece.h, piece.d, 0.04, 0.022, 4);
  const mesh = new THREE.Mesh(plankGeo, mats.woodTimber);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const bandH = Math.min(0.056, piece.h * 0.22);
  const bandGeo = createRoundedBoxGeometry(piece.w + 0.024, bandH, piece.d + 0.024, 0.025, 0.01, 3);
  const topBand = new THREE.Mesh(bandGeo, mats.goldMetal);
  topBand.position.y = piece.h * 0.5 - Math.min(0.036, piece.h * 0.14);
  const botBand = new THREE.Mesh(bandGeo, mats.goldMetal);
  botBand.position.y = -piece.h * 0.5 + Math.min(0.036, piece.h * 0.14);
  group.add(topBand, botBand);

  const rivetGeo = new THREE.SphereGeometry(0.034, 12, 10);
  for (const sx of [-1, 1]) {
    const frontRivet = new THREE.Mesh(rivetGeo, mats.goldMetal);
    frontRivet.position.set(sx * (piece.w * 0.5 - 0.09), 0, piece.d * 0.5 + 0.008);
    const backRivet = new THREE.Mesh(rivetGeo, mats.silverMetal);
    backRivet.position.set(sx * (piece.w * 0.5 - 0.09), 0, -piece.d * 0.5 - 0.008);
    group.add(frontRivet, backRivet);
  }

  return group;
}

/**
 * Smooth pearlescent Pixar fan-fluted scallop shell with plump rounded ribs,
 * scalloped beaded outer lip, and soft blush hinge resting on foreground sand.
 */
export function buildBeachShell(mats: BeachMaterialLibrary): THREE.Group {
  const group = new THREE.Group();

  // Smooth plump rounded radial ribs using tapered CapsuleGeometry fan
  const ribGeo = new THREE.CapsuleGeometry(0.036, 0.25, 8, 14);
  ribGeo.rotateX(Math.PI / 2);
  const beadGeo = new THREE.SphereGeometry(0.044, 14, 10);

  for (let i = -4; i <= 4; i++) {
    const frac = Math.abs(i) / 4;
    const angle = i * 0.165;
    const lenScale = 1.05 - frac * 0.22;
    const rib = new THREE.Mesh(ribGeo, mats.shellPearl);
    rib.scale.set(0.92 - frac * 0.12, 0.62 - frac * 0.08, lenScale);
    rib.position.set(
      Math.sin(angle) * 0.155 * lenScale,
      0.048 + (1 - frac) * 0.022,
      -Math.cos(angle) * 0.145 * lenScale,
    );
    rib.rotation.y = -angle;
    rib.rotation.x = 0.08;
    rib.castShadow = true;
    rib.receiveShadow = true;
    group.add(rib);

    // Scalloped rounded outer lip bead
    const tip = new THREE.Mesh(beadGeo, mats.shellPearl);
    tip.scale.set(1.0, 0.56, 0.9);
    tip.position.set(
      Math.sin(angle) * 0.295 * lenScale,
      0.028 + (1 - frac) * 0.008,
      -Math.cos(angle) * 0.285 * lenScale,
    );
    tip.castShadow = true;
    tip.receiveShadow = true;
    group.add(tip);
  }

  // Sculpted umbo hinge + twin wing ears
  const hinge = new THREE.Mesh(new THREE.SphereGeometry(0.098, 20, 16), mats.shellPearl);
  hinge.scale.set(1.38, 0.7, 1.05);
  hinge.position.set(0, 0.056, 0.065);
  hinge.castShadow = true;
  hinge.receiveShadow = true;
  group.add(hinge);

  const earGeo = new THREE.SphereGeometry(0.052, 14, 10);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, mats.shellPearl);
    ear.scale.set(1.4, 0.5, 0.85);
    ear.position.set(side * 0.12, 0.036, 0.075);
    ear.rotation.y = side * 0.25;
    ear.castShadow = true;
    group.add(ear);
  }

  const shellShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), mats.contactShadow);
  shellShadow.rotation.x = -Math.PI / 2;
  shellShadow.position.set(0, 0.004, -0.08);
  group.add(shellShadow);
  return group;
}
