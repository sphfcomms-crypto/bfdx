import * as THREE from 'three';
import type { EquippedCosmetics, GraphicsQuality } from '../data/types';
import { resolveEquippedCosmetics } from '../data/store';

export interface CosmeticTrailPalette {
  trailHex: number;
  sparkHex: number;
  muzzleHex: number;
}

export interface BeachMaterialLibrary {
  cannonBlue: THREE.MeshPhysicalMaterial;
  goldMetal: THREE.MeshPhysicalMaterial;
  silverMetal: THREE.MeshPhysicalMaterial;
  cannonBall: THREE.MeshPhysicalMaterial;
  starBlockFace: THREE.MeshPhysicalMaterial;
  starBlockSide: THREE.MeshPhysicalMaterial;
  tinCanRed: THREE.MeshPhysicalMaterial;
  tinCanTeal: THREE.MeshPhysicalMaterial;
  woodTimber: THREE.MeshPhysicalMaterial;
  coneRed: THREE.MeshPhysicalMaterial;
  coneGold: THREE.MeshPhysicalMaterial;
  platformRed: THREE.MeshStandardMaterial;
  platformBlue: THREE.MeshStandardMaterial;
  platformDeck: THREE.MeshStandardMaterial;
  sandMatte: THREE.MeshStandardMaterial;
  shellPearl: THREE.MeshPhysicalMaterial;
  palmBark: THREE.MeshStandardMaterial;
  palmFrond: THREE.MeshStandardMaterial;
  seaGrass: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  applyCosmetics: (equipped: EquippedCosmetics) => CosmeticTrailPalette;
  applyQualityProfile: (quality: GraphicsQuality) => void;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function makeColorTexture(
  c: HTMLCanvasElement,
  maxAnisotropy: number,
  repeat = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  return tex;
}

function makeDataTextureFromHeight(
  size: number,
  heightFn: (u: number, v: number) => number,
  strength: number,
  maxAnisotropy: number,
  repeat = false,
): THREE.DataTexture {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = heightFn(x / size, y / size);
    }
  }

  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function makeLinearRoughnessMap(
  size: number,
  roughFn: (u: number, v: number) => number,
  maxAnisotropy: number,
  repeat = false,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = Math.max(0, Math.min(255, Math.round(roughFn(x / size, y / size) * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function createBeachMaterials(maxAnisotropy: number): BeachMaterialLibrary {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const hashNoise = (u: number, v: number) => {
    const s = Math.sin(u * 127.1 + v * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // 1. Painterly Pixar sunlit golden beach sand (512px) — 100% toroidally seamless organic warmth
  const [sandC, sandCtx] = makeCanvas(512, 512);
  sandCtx.fillStyle = '#DA9F44';
  sandCtx.fillRect(0, 0, 512, 512);
  // Soft painterly dappled sun-warmth pools wrapped seamlessly across all tile borders
  for (let i = 0; i < 24; i++) {
    const cx = (i * 197) % 512;
    const cy = (i * 139) % 512;
    const rad = 56 + (i % 4) * 26;
    const innerCol = i % 2 === 0 ? 'rgba(255, 228, 166, 0.12)' : 'rgba(176, 114, 34, 0.095)';
    for (const ox of [-512, 0, 512]) {
      for (const oy of [-512, 0, 512]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px + rad < 0 || px - rad > 512 || py + rad < 0 || py - rad > 512) continue;
        const pool = sandCtx.createRadialGradient(px, py, 4, px, py, rad);
        pool.addColorStop(0, innerCol);
        pool.addColorStop(1, 'rgba(218, 159, 68, 0)');
        sandCtx.fillStyle = pool;
        sandCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    }
  }
  // Soft organic curved wind-combed micro-ripples (periodically seamless across X and Y)
  for (let row = 0; row < 16; row++) {
    const y = row * 32;
    const ripGrad = sandCtx.createLinearGradient(0, y, 0, y + 20);
    ripGrad.addColorStop(0, 'rgba(255, 234, 182, 0.075)');
    ripGrad.addColorStop(0.5, 'rgba(168, 108, 30, 0.058)');
    ripGrad.addColorStop(1, 'rgba(255, 234, 182, 0)');
    sandCtx.fillStyle = ripGrad;
    sandCtx.beginPath();
    sandCtx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      sandCtx.lineTo(x, y + Math.sin((x / 512) * Math.PI * 2 + (row / 16) * Math.PI * 2) * 4.5);
    }
    sandCtx.lineTo(512, y + 18);
    sandCtx.lineTo(0, y + 18);
    sandCtx.closePath();
    sandCtx.fill();
  }
  // Fine sunlit quartz/mica sand grains
  for (let i = 0; i < 4200; i++) {
    const x = (i * 131 + ((i * 17) % 13)) % 512;
    const y = (i * 257 + ((i * 23) % 19)) % 512;
    sandCtx.fillStyle =
      i % 9 === 0
        ? 'rgba(255, 248, 220, 0.34)'
        : i % 2 === 0
          ? 'rgba(255, 234, 180, 0.15)'
          : 'rgba(154, 96, 26, 0.13)';
    const sz = i % 11 === 0 ? 2.2 : 1.35;
    sandCtx.fillRect(x, y, sz, sz);
  }
  const sandTex = makeColorTexture(sandC, maxAnisotropy, true);
  sandTex.repeat.set(10, 10);
  const sandNormalTex = makeDataTextureFromHeight(
    256,
    (u, v) =>
      Math.sin((v * 3.0 + Math.sin(u * Math.PI * 2) * 0.14) * Math.PI * 2) * 0.34 +
      Math.sin((u * 6.0 - v * 2.0) * Math.PI * 2) * 0.08 +
      hashNoise(u * 48, v * 48) * 0.14,
    1.55,
    maxAnisotropy,
    true,
  );
  sandNormalTex.repeat.set(10, 10);
  const sandRoughTex = makeLinearRoughnessMap(
    128,
    (u, v) => (hashNoise(u * 64, v * 64) > 0.93 ? 0.38 : 0.82 + hashNoise(u * 32, v * 32) * 0.12),
    maxAnisotropy,
    true,
  );
  sandRoughTex.repeat.set(10, 10);
  textures.push(sandTex, sandNormalTex, sandRoughTex);

  // 2. Plush Pixar Toy-Story Maple Star Block (512px) with warm lacquer glow, carved shadow & sunlit edge highlights
  const [starC, starCtx] = makeCanvas(512, 512);
  const faceGrad = starCtx.createLinearGradient(0, 0, 512, 512);
  faceGrad.addColorStop(0, '#FF8C2A');
  faceGrad.addColorStop(0.5, '#F06F14');
  faceGrad.addColorStop(1, '#D85408');
  starCtx.fillStyle = faceGrad;
  starCtx.fillRect(0, 0, 512, 512);

  // Organic curved hand-crafted wood grain waves
  for (let i = 0; i < 44; i++) {
    const gy = i * 12;
    starCtx.strokeStyle = i % 2 === 0 ? 'rgba(255, 206, 130, 0.14)' : 'rgba(138, 42, 4, 0.12)';
    starCtx.lineWidth = 4.5;
    starCtx.beginPath();
    starCtx.moveTo(0, gy);
    starCtx.bezierCurveTo(170, gy + Math.sin(i * 0.5) * 6, 340, gy - Math.cos(i * 0.4) * 6, 512, gy);
    starCtx.stroke();
  }

  // Soft pillowed ambient occlusion vignette + warm sunlit center bloom
  const blockAo = starCtx.createRadialGradient(240, 224, 96, 256, 256, 365);
  blockAo.addColorStop(0, 'rgba(255, 236, 184, 0.16)');
  blockAo.addColorStop(0.65, 'rgba(0, 0, 0, 0)');
  blockAo.addColorStop(1, 'rgba(92, 24, 2, 0.34)');
  starCtx.fillStyle = blockAo;
  starCtx.fillRect(0, 0, 512, 512);

  // Painted rounded outer toy frame with sunlit top-left sheen
  starCtx.strokeStyle = '#FFC062';
  starCtx.lineWidth = 20;
  starCtx.lineJoin = 'round';
  starCtx.strokeRect(24, 24, 464, 464);
  starCtx.strokeStyle = 'rgba(255, 245, 214, 0.36)';
  starCtx.lineWidth = 4;
  starCtx.strokeRect(18, 18, 476, 476);
  starCtx.strokeStyle = 'rgba(128, 38, 4, 0.36)';
  starCtx.lineWidth = 5;
  starCtx.strokeRect(40, 40, 432, 432);

  // Deep recessed bevel shadow under the carved cream star
  starCtx.save();
  drawRoundedStar(starCtx, 256, 244, 140, 60);
  starCtx.fillStyle = '#922E03';
  starCtx.lineJoin = 'round';
  starCtx.fill();
  starCtx.restore();

  // Warm creamy buttercream star emblem with satin top luster
  starCtx.save();
  drawRoundedStar(starCtx, 256, 260, 130, 55);
  const starFill = starCtx.createLinearGradient(0, 128, 0, 392);
  starFill.addColorStop(0, '#FFFFF6');
  starFill.addColorStop(0.55, '#FFF2C2');
  starFill.addColorStop(1, '#F2C96B');
  starCtx.fillStyle = starFill;
  starCtx.lineJoin = 'round';
  starCtx.fill();
  starCtx.lineWidth = 7;
  starCtx.strokeStyle = '#C44F0C';
  starCtx.stroke();
  starCtx.restore();
  const starFaceTex = makeColorTexture(starC, maxAnisotropy);

  // Carved-star tangent-space normal + gloss map
  const [starHC, starHCtx] = makeCanvas(256, 256);
  starHCtx.fillStyle = '#C0C0C0';
  starHCtx.fillRect(0, 0, 256, 256);
  starHCtx.strokeStyle = '#F2F2F2';
  starHCtx.lineWidth = 12;
  starHCtx.strokeRect(12, 12, 232, 232);
  starHCtx.save();
  drawRoundedStar(starHCtx, 128, 130, 66, 28);
  starHCtx.fillStyle = '#363636';
  starHCtx.fill();
  starHCtx.restore();
  const starHeightData = starHCtx.getImageData(0, 0, 256, 256).data;
  const starFaceNormal = makeDataTextureFromHeight(
    256,
    (u, v) => {
      const ix = Math.min(255, Math.floor(u * 256));
      const iy = Math.min(255, Math.floor(v * 256));
      const h = starHeightData[(iy * 256 + ix) * 4] / 255;
      const grain = Math.sin(v * Math.PI * 36) * 0.025;
      return h + grain;
    },
    3.6,
    maxAnisotropy,
  );
  const starFaceRough = makeLinearRoughnessMap(
    128,
    (u, v) => {
      const ix = Math.min(255, Math.floor(u * 256));
      const iy = Math.min(255, Math.floor(v * 256));
      const h = starHeightData[(iy * 256 + ix) * 4] / 255;
      return h < 0.4 ? 0.28 : 0.34;
    },
    maxAnisotropy,
  );
  textures.push(starFaceTex, starFaceNormal, starFaceRough);

  // Side wood-grain lacquer face with warm sunlit highlight
  const [sideC, sideCtx] = makeCanvas(512, 512);
  sideCtx.fillStyle = '#E46414';
  sideCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 40; i++) {
    sideCtx.fillStyle = i % 2 === 0 ? 'rgba(255, 174, 84, 0.14)' : 'rgba(148, 48, 6, 0.13)';
    sideCtx.fillRect(0, i * 13, 512, 5);
  }
  sideCtx.fillStyle = blockAo;
  sideCtx.fillRect(0, 0, 512, 512);
  sideCtx.strokeStyle = '#FFA447';
  sideCtx.lineWidth = 18;
  sideCtx.strokeRect(24, 24, 464, 464);
  const starSideTex = makeColorTexture(sideC, maxAnisotropy);
  const woodNormalTex = makeDataTextureFromHeight(
    256,
    (u, v) =>
      Math.sin(v * Math.PI * 24 + Math.sin(u * Math.PI * 4) * 0.35) * 0.24 +
      hashNoise(u * 20, v * 48) * 0.06,
    1.9,
    maxAnisotropy,
    true,
  );
  textures.push(starSideTex, woodNormalTex);

  // 3. Glossy Pixar Painted Carnival Tin Cans (512px) with specular bands & crisp gold stars
  const makeCanTex = (bandColor: string, darkBand: string, hiColor: string) => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#E7EDF4';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = '#D0D9E4';
    ctx.fillRect(0, 0, 512, 54);
    ctx.fillRect(0, 458, 512, 54);

    const bodyGrad = ctx.createLinearGradient(0, 80, 0, 432);
    bodyGrad.addColorStop(0, hiColor);
    bodyGrad.addColorStop(0.5, bandColor);
    bodyGrad.addColorStop(1, darkBand);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(0, 82, 512, 348);

    // Soft carnival vertical luster stripes
    for (let x = 0; x < 512; x += 32) {
      ctx.fillStyle = x % 64 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(x, 82, 16, 348);
    }
    ctx.fillStyle = '#FFF8E2';
    ctx.fillRect(0, 110, 512, 28);
    ctx.fillRect(0, 374, 512, 28);

    ctx.fillStyle = '#F7BF42';
    ctx.fillRect(0, 138, 512, 8);
    ctx.fillRect(0, 366, 512, 8);

    ctx.fillStyle = darkBand;
    ctx.fillRect(0, 204, 512, 104);
    ctx.fillStyle = '#FFE790';
    for (let x = 64; x < 512; x += 128) {
      drawRoundedStar(ctx, x, 256, 36, 15);
      ctx.fill();
    }
    const tex = makeColorTexture(c, maxAnisotropy, true);
    textures.push(tex);
    return tex;
  };
  const canRedTex = makeCanTex('#E33D30', '#B32118', '#F45646');
  const canTealTex = makeCanTex('#179CB0', '#0F6F80', '#2BB9CE');
  const canNormalTex = makeDataTextureFromHeight(
    256,
    (_u, v) => {
      const edgeRib = v < 0.16 || v > 0.84 ? Math.sin(v * Math.PI * 52) * 0.3 : 0;
      const midRib = Math.sin(v * Math.PI * 22) * 0.14;
      return edgeRib + midRib;
    },
    2.4,
    maxAnisotropy,
    true,
  );
  const canRoughTex = makeLinearRoughnessMap(
    128,
    (_u, v) => (v < 0.16 || v > 0.84 ? 0.14 : 0.22),
    maxAnisotropy,
    true,
  );
  textures.push(canNormalTex, canRoughTex);

  // 4. Striped Fairground Platform Awning + Sunlit Oak Boardwalk Deck (512px)
  const makeStripeTex = (stripeA: string, stripeB: string) => {
    const [c, ctx] = makeCanvas(512, 256);
    const count = 8;
    const sw = 512 / count;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = i % 2 === 0 ? stripeA : stripeB;
      ctx.fillRect(i * sw, 0, sw + 1, 256);
      ctx.fillStyle = 'rgba(247, 192, 68, 0.55)';
      ctx.fillRect(i * sw, 0, 4, 256);
    }
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(0,0,0,0.1)');
    grad.addColorStop(0.22, 'rgba(255,255,255,0.08)');
    grad.addColorStop(0.78, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(34,16,0,0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    const tex = makeColorTexture(c, maxAnisotropy, true);
    tex.repeat.set(2, 1);
    textures.push(tex);
    return tex;
  };
  const platRedTex = makeStripeTex('#E23C2F', '#FFF6E3');
  const platBlueTex = makeStripeTex('#1A5BC2', '#FFF6E3');

  const [deckC, deckCtx] = makeCanvas(512, 512);
  deckCtx.fillStyle = '#E8C892';
  deckCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    deckCtx.fillStyle = row % 2 === 0 ? 'rgba(204, 156, 86, 0.28)' : 'rgba(246, 226, 184, 0.34)';
    deckCtx.fillRect(0, y, 512, 60);
    deckCtx.fillStyle = 'rgba(155, 102, 42, 0.32)';
    deckCtx.fillRect(0, y + 60, 512, 4);
    const seamX = row % 2 === 0 ? 256 : 128;
    deckCtx.fillRect(seamX, y, 4, 60);
    // Subtle boardwalk brass nail dots
    deckCtx.fillStyle = 'rgba(182, 128, 48, 0.52)';
    for (const nx of [seamX - 10, seamX + 12]) {
      deckCtx.beginPath();
      deckCtx.arc(nx, y + 16, 3.2, 0, Math.PI * 2);
      deckCtx.arc(nx, y + 44, 3.2, 0, Math.PI * 2);
      deckCtx.fill();
    }
  }
  deckCtx.strokeStyle = 'rgba(232, 174, 58, 0.68)';
  deckCtx.lineWidth = 14;
  deckCtx.strokeRect(7, 7, 498, 498);
  const deckTex = makeColorTexture(deckC, maxAnisotropy, true);
  textures.push(deckTex);

  // 5. Honeyed Sculpted Timber Wood (512px)
  const [woodC, woodCtx] = makeCanvas(512, 512);
  const woodGrad = woodCtx.createLinearGradient(0, 0, 0, 512);
  woodGrad.addColorStop(0, '#D49450');
  woodGrad.addColorStop(0.5, '#C88746');
  woodGrad.addColorStop(1, '#BA793A');
  woodCtx.fillStyle = woodGrad;
  woodCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 42; i++) {
    woodCtx.fillStyle = i % 2 === 0 ? 'rgba(245, 200, 134, 0.2)' : 'rgba(134, 72, 24, 0.16)';
    woodCtx.fillRect(0, i * 12, 512, 6);
  }
  woodCtx.strokeStyle = 'rgba(98, 52, 16, 0.34)';
  woodCtx.lineWidth = 10;
  woodCtx.strokeRect(5, 5, 502, 502);
  const woodTex = makeColorTexture(woodC, maxAnisotropy, true);

  const brushedMetalRoughTex = makeLinearRoughnessMap(
    128,
    (u, v) => 0.12 + Math.sin(u * Math.PI * 48) * 0.035 + hashNoise(u * 80, v * 8) * 0.04,
    maxAnisotropy,
    true,
  );
  // TubeGeometry wraps U along trunk length and V around circumference
  const [barkC, barkCtx] = makeCanvas(256, 256);
  barkCtx.fillStyle = '#8A5830';
  barkCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 20; i++) {
    const x = i * 12.8;
    barkCtx.fillStyle = i % 2 === 0 ? 'rgba(176, 122, 72, 0.34)' : 'rgba(72, 40, 16, 0.28)';
    barkCtx.fillRect(x, 0, 6.5, 256);
  }
  const barkTex = makeColorTexture(barkC, maxAnisotropy, true);
  const barkNormalTex = makeDataTextureFromHeight(
    256,
    (u, v) => Math.sin(u * Math.PI * 24) * 0.36 + Math.cos(v * Math.PI * 10) * 0.1,
    2.5,
    maxAnisotropy,
    true,
  );
  textures.push(woodTex, brushedMetalRoughTex, barkTex, barkNormalTex);

  const metalNormalTex = makeDataTextureFromHeight(
    256,
    (u, v) => Math.sin(u * Math.PI * 64) * 0.08 + hashNoise(u * 96, v * 12) * 0.04,
    1.4,
    maxAnisotropy,
    true,
  );
  const cannonNormalTex = makeDataTextureFromHeight(
    256,
    (u, v) => Math.sin(v * Math.PI * 44) * 0.02 + hashNoise(u * 48, v * 48) * 0.015,
    0.8,
    maxAnisotropy,
    true,
  );
  textures.push(metalNormalTex, cannonNormalTex);

  // 6. Carnival Fluted Cone Cap (256px)
  const makeConeTex = (c1: string, c2: string) => {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = c2;
    ctx.fillRect(0, 64, 256, 50);
    ctx.fillRect(0, 168, 256, 44);
    ctx.fillStyle = '#F7BF42';
    for (let x = 32; x < 256; x += 64) {
      drawRoundedStar(ctx, x, 89, 13, 5.5);
      ctx.fill();
    }
    const tex = makeColorTexture(c, maxAnisotropy, true);
    textures.push(tex);
    return tex;
  };
  const coneRedTex = makeConeTex('#E64033', '#FFF7E5');
  const coneGoldTex = makeConeTex('#F5B536', '#1A56BA');
  const coneNormalTex = makeDataTextureFromHeight(
    256,
    (u, v) => Math.sin(u * Math.PI * 24) * 0.2 + Math.sin(v * Math.PI * 16) * 0.07,
    1.8,
    maxAnisotropy,
    true,
  );
  const coneRoughTex = makeLinearRoughnessMap(
    128,
    (_u, v) => (v > 0.24 && v < 0.46 ? 0.18 : 0.3),
    maxAnisotropy,
    true,
  );
  textures.push(coneNormalTex, coneRoughTex);

  // 7. Glossy Jewel Swirl Carnival Cannonball (512x256)
  const [ballC, ballCtx] = makeCanvas(512, 256);
  const paintBallCanvas = (
    primaryHex: string,
    secondaryHex: string,
    accentHex: string,
    trimHex: string,
  ) => {
    const bg = ballCtx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, secondaryHex);
    bg.addColorStop(0.5, primaryHex);
    bg.addColorStop(1, primaryHex);
    ballCtx.fillStyle = bg;
    ballCtx.fillRect(0, 0, 512, 256);

    ballCtx.fillStyle = secondaryHex;
    ballCtx.fillRect(0, 40, 512, 42);
    ballCtx.fillRect(0, 184, 512, 28);
    ballCtx.fillStyle = accentHex;
    ballCtx.fillRect(0, 112, 512, 32);
    ballCtx.fillStyle = trimHex;
    for (const cx of [128, 384]) {
      drawRoundedStar(ballCtx, cx, 128, 48, 20);
      ballCtx.fill();
    }
  };
  paintBallCanvas('#1A68E8', '#40A2FF', '#FFD25A', '#FFF5D6');
  const ballTex = makeColorTexture(ballC, maxAnisotropy);
  textures.push(ballTex);

  // 7b. Lush Sunlit Palm Frond (256px)
  const [frondC, frondCtx] = makeCanvas(256, 256);
  const frondGrad = frondCtx.createLinearGradient(0, 0, 0, 256);
  frondGrad.addColorStop(0, '#22833E');
  frondGrad.addColorStop(0.5, '#38B056');
  frondGrad.addColorStop(1, '#68CF64');
  frondCtx.fillStyle = frondGrad;
  frondCtx.fillRect(0, 0, 256, 256);
  frondCtx.fillStyle = '#9BEB82';
  frondCtx.fillRect(122, 0, 12, 256);
  frondCtx.strokeStyle = 'rgba(18, 86, 34, 0.3)';
  frondCtx.lineWidth = 3;
  for (let y = 14; y < 256; y += 18) {
    frondCtx.beginPath();
    frondCtx.moveTo(128, y);
    frondCtx.lineTo(12, y + 22);
    frondCtx.moveTo(128, y);
    frondCtx.lineTo(244, y + 22);
    frondCtx.stroke();
  }
  const frondTex = makeColorTexture(frondC, maxAnisotropy);
  const frondNormalTex = makeDataTextureFromHeight(
    256,
    (u, v) => {
      const midrib = Math.exp(-Math.pow((u - 0.5) * 18, 2)) * 0.42;
      const vein = Math.sin((v * 14 - Math.abs(u - 0.5) * 8) * Math.PI * 2) * 0.14;
      return midrib + vein;
    },
    2.0,
    maxAnisotropy,
  );
  textures.push(frondTex, frondNormalTex);

  // 8. Soft Pixar Contact Occlusion Disc
  const [shC, shCtx] = makeCanvas(128, 128);
  const grad = shCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(64, 34, 12, 0.58)');
  grad.addColorStop(0.48, 'rgba(64, 34, 12, 0.28)');
  grad.addColorStop(0.8, 'rgba(64, 34, 12, 0.08)');
  grad.addColorStop(1, 'rgba(64, 34, 12, 0)');
  shCtx.fillStyle = grad;
  shCtx.fillRect(0, 0, 128, 128);
  const shadowTex = makeColorTexture(shC, 1);
  textures.push(shadowTex);

  const track = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const cannonBlue = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x1450c2,
      normalMap: cannonNormalTex,
      normalScale: new THREE.Vector2(0.11, 0.11),
      roughness: 0.17,
      metalness: 0.16,
      clearcoat: 0.88,
      clearcoatRoughness: 0.06,
      sheen: 0.22,
      sheenColor: new THREE.Color(0x70b8ff),
      sheenRoughness: 0.34,
      envMapIntensity: 0.96,
    }),
  );

  const goldMetal = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4bd3f,
      normalMap: metalNormalTex,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughness: 0.2,
      roughnessMap: brushedMetalRoughTex,
      metalness: 0.8,
      anisotropy: 0.85,
      clearcoat: 0.45,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.1,
    }),
  );

  const silverMetal = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe4ebf5,
      normalMap: metalNormalTex,
      normalScale: new THREE.Vector2(0.15, 0.15),
      roughness: 0.2,
      roughnessMap: brushedMetalRoughTex,
      metalness: 0.82,
      anisotropy: 0.82,
      clearcoat: 0.38,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.04,
    }),
  );

  const cannonBall = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: ballTex,
      roughness: 0.08,
      metalness: 0.14,
      clearcoat: 0.92,
      clearcoatRoughness: 0.04,
      ior: 1.54,
      sheen: 0.14,
      sheenColor: new THREE.Color(0xffffff),
      iridescence: 0.2,
      iridescenceIOR: 1.36,
      envMapIntensity: 1.08,
    }),
  );

  const shellPearl = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4d6c0,
      roughness: 0.3,
      metalness: 0.03,
      iridescence: 0.38,
      iridescenceIOR: 1.36,
      clearcoat: 0.52,
      clearcoatRoughness: 0.16,
      sheen: 0.32,
      sheenColor: new THREE.Color(0xffd4c2),
      sheenRoughness: 0.4,
      envMapIntensity: 0.56,
    }),
  );

  return {
    cannonBlue,
    goldMetal,
    silverMetal,
    cannonBall,
    starBlockFace: track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: starFaceTex,
        normalMap: starFaceNormal,
        normalScale: new THREE.Vector2(0.82, 0.82),
        roughness: 0.88,
        roughnessMap: starFaceRough,
        metalness: 0.02,
        clearcoat: 0.28,
        clearcoatRoughness: 0.28,
        sheen: 0.16,
        sheenColor: new THREE.Color(0xffc878),
        sheenRoughness: 0.46,
        envMapIntensity: 0.48,
      }),
    ),
    starBlockSide: track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: starSideTex,
        normalMap: woodNormalTex,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.46,
        metalness: 0.02,
        clearcoat: 0.24,
        clearcoatRoughness: 0.3,
        sheen: 0.16,
        sheenColor: new THREE.Color(0xffc878),
        sheenRoughness: 0.48,
        envMapIntensity: 0.48,
      }),
    ),
    tinCanRed: track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: canRedTex,
        normalMap: canNormalTex,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.92,
        roughnessMap: canRoughTex,
        metalness: 0.42,
        clearcoat: 0.72,
        clearcoatRoughness: 0.11,
        envMapIntensity: 1.15,
      }),
    ),
    tinCanTeal: track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: canTealTex,
        normalMap: canNormalTex,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.92,
        roughnessMap: canRoughTex,
        metalness: 0.42,
        clearcoat: 0.72,
        clearcoatRoughness: 0.11,
        envMapIntensity: 1.15,
      }),
    ),
    woodTimber: track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: woodTex,
        normalMap: woodNormalTex,
        normalScale: new THREE.Vector2(0.46, 0.46),
        roughness: 0.54,
        metalness: 0.02,
        clearcoat: 0.18,
        clearcoatRoughness: 0.36,
        sheen: 0.14,
        sheenColor: new THREE.Color(0xf6c98e),
        sheenRoughness: 0.52,
      }),
    ),
    coneRed: track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: coneRedTex,
        normalMap: coneNormalTex,
        normalScale: new THREE.Vector2(0.44, 0.44),
        roughness: 0.92,
        roughnessMap: coneRoughTex,
        metalness: 0.1,
        clearcoat: 0.56,
        clearcoatRoughness: 0.14,
        sheen: 0.16,
        sheenColor: new THREE.Color(0xffb8a6),
      }),
    ),
    coneGold: track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: coneGoldTex,
        normalMap: coneNormalTex,
        normalScale: new THREE.Vector2(0.44, 0.44),
        roughness: 0.92,
        roughnessMap: coneRoughTex,
        metalness: 0.12,
        clearcoat: 0.58,
        clearcoatRoughness: 0.14,
        sheen: 0.16,
        sheenColor: new THREE.Color(0xffe5a8),
      }),
    ),
    platformRed: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: platRedTex,
        normalMap: woodNormalTex,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughness: 0.52,
        metalness: 0.03,
      }),
    ),
    platformBlue: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: platBlueTex,
        normalMap: woodNormalTex,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughness: 0.52,
        metalness: 0.03,
      }),
    ),
    platformDeck: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: deckTex,
        normalMap: woodNormalTex,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughness: 0.62,
        metalness: 0.02,
        envMapIntensity: 0.36,
      }),
    ),
    sandMatte: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: sandTex,
        normalMap: sandNormalTex,
        normalScale: new THREE.Vector2(0.56, 0.56),
        roughness: 0.96,
        roughnessMap: sandRoughTex,
        metalness: 0.0,
        envMapIntensity: 0.28,
      }),
    ),
    shellPearl,
    palmBark: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: barkTex,
        normalMap: barkNormalTex,
        normalScale: new THREE.Vector2(0.58, 0.58),
        roughness: 0.84,
        metalness: 0.02,
        envMapIntensity: 0.35,
      }),
    ),
    palmFrond: track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: frondTex,
        normalMap: frondNormalTex,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.58,
        metalness: 0.02,
        envMapIntensity: 0.4,
        side: THREE.DoubleSide,
      }),
    ),
    seaGrass: track(
      new THREE.MeshStandardMaterial({
        color: 0x5aa644,
        roughness: 0.76,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    ),
    contactShadow: track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        opacity: 0.54,
      }),
    ),
    applyCosmetics: (equipped: EquippedCosmetics): CosmeticTrailPalette => {
      const resolved = resolveEquippedCosmetics(equipped);
      cannonBlue.color.set(resolved.cannon.primaryHex);
      cannonBlue.sheenColor.set(resolved.cannon.secondaryHex);
      goldMetal.color.set(resolved.cannon.accentHex);

      paintBallCanvas(
        resolved.ball.primaryHex,
        resolved.ball.secondaryHex,
        resolved.ball.accentHex,
        resolved.ball.trimHex,
      );
      ballTex.needsUpdate = true;

      return {
        trailHex: new THREE.Color(resolved.trail.primaryHex).getHex(),
        sparkHex: new THREE.Color(resolved.trail.accentHex).getHex(),
        muzzleHex: new THREE.Color(resolved.trail.secondaryHex).getHex(),
      };
    },
    applyQualityProfile: (quality: GraphicsQuality) => {
      const isUltra = quality === 'ultra';
      const isHigh = quality === 'high' || isUltra;
      cannonBlue.envMapIntensity = isUltra ? 1.08 : isHigh ? 0.98 : 0.88;
      cannonBlue.clearcoatRoughness = isUltra ? 0.06 : 0.08;
      goldMetal.envMapIntensity = isUltra ? 1.24 : isHigh ? 1.12 : 1.02;
      silverMetal.envMapIntensity = isUltra ? 1.18 : isHigh ? 1.08 : 0.98;
      cannonBall.envMapIntensity = isUltra ? 1.22 : isHigh ? 1.12 : 1.0;
      cannonBall.iridescence = isUltra ? 0.24 : isHigh ? 0.18 : 0.12;
      shellPearl.iridescence = isUltra ? 0.42 : 0.32;
    },
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
