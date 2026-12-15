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

  const shadowGeo = new THREE.PlaneGeometry(2.8, 2.3);
  const shadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  cabana.add(shadow);

  disposables.push(bodyGeo, bodyMat, postGeo, winGeo, winMat, awningGeo, awningMat, roofGeo, roofMat, shadowGeo);
  return cabana;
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
        float halo = pow(sunDot, 8.0) * 0.45;
        float disc = smoothstep(0.996, 0.9988, sunDot) * 0.95;
        sky += uSunGlow * (halo + disc);

        gl_FragColor = vec4(sky, 1.0);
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

  // Coastal sea-grass tufts clustered naturally along outer sand dunes
  const bladeGeo = new THREE.ConeGeometry(0.036, 0.56, 6);
  bladeGeo.translate(0, 0.28, 0);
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
  const grassMesh = new THREE.InstancedMesh(bladeGeo, mats.seaGrass, tuftCoords.length * 4);
  const gDummy = new THREE.Object3D();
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
    for (let b = 0; b < 4; b++) {
      const ang = (b / 4) * Math.PI * 2 + t * 0.7;
      gDummy.position.set(tx + Math.cos(ang) * 0.06, duneY - 0.03, tz + Math.sin(ang) * 0.06);
      gDummy.rotation.set(Math.sin(ang) * 0.34, ang, Math.cos(ang) * 0.34);
      gDummy.scale.setScalar(0.78 + ((t + b) % 3) * 0.16);
      gDummy.updateMatrix();
      grassMesh.setMatrixAt(gIdx++, gDummy.matrix);
    }
  }
  grassMesh.instanceMatrix.needsUpdate = true;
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
        float alpha = clamp((band1 + band2) * edgeFade, 0.0, 0.9);
        gl_FragColor = vec4(uFoamColor, alpha);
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
        float fresnel = pow(1.0 - max(dot(n, vDir), 0.0), 3.6) * 0.24;

        vec3 waterCol = mix(uShallow, uDeep, smoothstep(0.02, 0.5, vSeaDepth));
        waterCol = mix(waterCol, uSkyHorizon * 0.9, fresnel * 0.45);

        float crestScatter = smoothstep(0.42, 1.0, vWaveCrest) * 0.16;
        vec3 reflDir = reflect(-normalize(uSunDir), n);
        float sunSpec = pow(max(dot(reflDir, vDir), 0.0), 76.0) * 1.1;

        diffuseColor.rgb = waterCol + vec3(crestScatter) + uSunGlow * sunSpec;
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

  const pennants: THREE.Mesh[] = [];
  for (let i = 1; i <= 15; i++) {
    const t = i / 16;
    const pt = ropeCurve.getPoint(t);
    const flag = new THREE.Mesh(flagGeo, flagMats[i % flagMats.length]);
    flag.position.copy(pt);
    group.add(flag);
    pennants.push(flag);
  }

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

  // 6. Detailed beach cabanas on far wings
  const cabanaL = buildBeachCabana(mats, 0xf9e0ba, 0xe44a3a, disposables);
  cabanaL.position.set(-11.4, 0, -13.0);
  cabanaL.rotation.y = 0.22;
  const cabanaR = buildBeachCabana(mats, 0xf8ceba, 0x1a59c0, disposables);
  cabanaR.position.set(11.6, 0, -13.0);
  cabanaR.rotation.y = -0.22;
  group.add(cabanaL, cabanaR);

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

  // 8. Soft fluffy Pixar cumulus clouds drifting across coastal horizon
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: new THREE.Color(initialPreset.sunGlow),
    emissiveIntensity: 0.28,
    roughness: 0.94,
    metalness: 0.0,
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

      cloudMat.emissive.set(preset.sunGlow);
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
