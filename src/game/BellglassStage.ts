import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type {
  ChapterDef,
  EquippedCosmetics,
  GraphicsQuality,
  RefreshRateMode,
  StageDef,
  TimeOfDay,
} from '../data/types';
import { DEFAULT_EQUIPPED_COSMETICS } from '../data/store';
import { soundEngine } from '../audio/soundEngine';
import { getTimeOfDayPreset, type TimeOfDayPreset } from './environment';
import type { TacticalTargetHint } from '../vision/cognitiveIntentEngine';
import { solveStructuralTargets } from '../vision/tacticalCollapseSolver';
import {
  createBeachMaterials,
  type BeachMaterialLibrary,
  type CosmeticTrailPalette,
} from './materials';
import {
  buildCarnivalCannon,
  buildStackPieceMesh,
  buildStripedPlatform,
} from './meshes';
import { createBeachScenery, type BeachSceneryHandle } from './scenery';
import {
  BALL_RADIUS,
  BellglassSimulation,
  CANNON_PIVOT,
  computeShotSolution,
  type SimHudSnapshot,
} from './physics';

export interface StageGraphicsConfig {
  graphics: GraphicsQuality;
  refreshRate: RefreshRateMode;
  timeOfDay: TimeOfDay;
  screenShake: boolean;
}

export interface StageCallbacks {
  onHudUpdate: (snapshot: SimHudSnapshot) => void;
  onOutcome: (snapshot: SimHudSnapshot) => void;
  onTargetCombo?: (combo: number) => void;
  onFirstInteract?: () => void;
  onCancelZoneChange?: (active: boolean) => void;
}

interface PoolParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  colorHex: number;
}

interface PoolShockwave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface PlatformBounceHandle {
  group: THREE.Group;
  x: number;
  z: number;
  baseY: number;
  offsetY: number;
  velY: number;
}

interface PoolStarConfetti {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  life: number;
  maxLife: number;
  scale: number;
  colorHex: number;
}

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _rayPlanePt = new THREE.Vector3();
const _rayOut = new THREE.Vector3();

function createPlumpStarConfettiGeometry(): THREE.BufferGeometry {
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 0.115 : 0.052;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) starShape.moveTo(x, y);
    else starShape.lineTo(x, y);
  }
  starShape.closePath();
  const geo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

export class BellglassStageController {
  private readonly mount: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl: boolean;
  private readonly mats: BeachMaterialLibrary;
  private readonly scenery: BeachSceneryHandle;
  private readonly callbacks: StageCallbacks;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly bounceLight: THREE.DirectionalLight;
  private readonly cannonGroup: THREE.Group;
  private readonly cannonBarrelPivot: THREE.Group;
  private readonly cannonGears: THREE.Mesh[];
  private readonly stageRoot = new THREE.Group();
  private readonly ballRoot = new THREE.Group();
  private readonly ballShadowMesh: THREE.InstancedMesh;

  private readonly particleMesh: THREE.InstancedMesh;
  private readonly particles: PoolParticle[] = [];
  private particleCursor = 0;

  private readonly starParticleMesh: THREE.InstancedMesh;
  private readonly starParticles: PoolStarConfetti[] = [];
  private starCursor = 0;

  private readonly shockwaveGeo: THREE.RingGeometry;
  private readonly shockwaves: PoolShockwave[] = [];
  private shockwaveCursor = 0;

  private readonly trailMesh: THREE.InstancedMesh;
  private readonly trailMat: THREE.MeshBasicMaterial;
  private readonly muzzleRing: THREE.Mesh;
  private readonly muzzleRingMat: THREE.MeshBasicMaterial;
  private readonly muzzleCoreFlash: THREE.Mesh;
  private readonly muzzleCoreMat: THREE.MeshBasicMaterial;
  private muzzleFlashLife = 0;
  private trailPalette: CosmeticTrailPalette = {
    trailHex: 0xfff5cc,
    sparkHex: 0xffe066,
    muzzleHex: 0xffe485,
  };

  private envTarget: THREE.WebGLRenderTarget | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private currentTimeOfDay: TimeOfDay | null = null;
  private currentShadowSize = 1024;
  private particleDensity = 1.0;

  private sim: BellglassSimulation;
  private pieceMeshes = new Map<string, THREE.Group>();
  private mindLockHalo: THREE.LineSegments;
  private mindLockHaloMat: THREE.LineBasicMaterial;
  private mindHighlightPieceId: string | null = null;
  private mindHighlightReadiness = 0;
  private pieceRoots: THREE.Object3D[] = [];
  private platformBounces: PlatformBounceHandle[] = [];
  private ballMeshes = new Map<number, THREE.Mesh>();
  private readonly seenBallIds = new Set<number>();
  private readonly staleBallIds: number[] = [];
  private readonly trailTailColor = new THREE.Color(0xfff5cc);
  private readonly trailSparkColor = new THREE.Color(0xffe066);
  private readonly trailMuzzleColor = new THREE.Color(0xffe485);
  private readonly trailBlend = new THREE.Color();
  private ballGeo: THREE.SphereGeometry;

  private graphicsConfig: StageGraphicsConfig;
  private paused = false;
  private interactive = true;
  private frameId = 0;
  private disposed = false;
  private lastTickMs = performance.now();
  private lastRenderMs = performance.now();
  private elapsedSec = 0;
  private hudSyncAccum = 0;
  private lastHudSignature = '';

  // Cannon kinematics & camera trauma
  private cannonYaw = 0;
  private cannonPitch = 0.22;
  private targetYaw = 0;
  private targetPitch = 0.22;
  private cannonRecoil = 0;
  private cannonRecoilVel = 0;
  private cannonRestTimer = 0;
  private trauma = 0;
  private baseFov = 52;
  private shotFovKick = 0;
  private readonly baseCamPos = new THREE.Vector3(0, 2.74, 5.56);
  private readonly baseCamLook = new THREE.Vector3(0, 1.12, -2.45);

  // Pointer aiming state
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 2.45);
  private readonly aimWorld = new THREE.Vector3(0, 1.4, -2.45);
  private pointerDown = false;
  private activePointerId: number | null = null;
  private pointerHovering = false;
  private aimCancelled = false;
  private resizeObserver: ResizeObserver;

  constructor(
    mount: HTMLElement,
    initialStage: StageDef,
    initialChapter: ChapterDef,
    graphics: StageGraphicsConfig,
    callbacks: StageCallbacks,
    initialCosmetics?: EquippedCosmetics,
  ) {
    this.mount = mount;
    this.graphicsConfig = { ...graphics };
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.mount.appendChild(this.renderer.domElement);

    const initialPreset = getTimeOfDayPreset(this.graphicsConfig.timeOfDay);
    this.renderer.toneMappingExposure = initialPreset.exposure;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initialPreset.skyHorizon);
    this.scene.fog = new THREE.Fog(initialPreset.fogColor, 56, 134);

    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 140);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.baseCamLook);

    // Coastal lighting rig calibrated by TimeOfDayPreset
    this.hemiLight = new THREE.HemisphereLight(
      initialPreset.hemiSky,
      initialPreset.hemiGround,
      initialPreset.hemiIntensity,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(initialPreset.sunColor, initialPreset.sunIntensity);
    this.sunLight.position.set(...initialPreset.sunPos);
    this.sunLight.target.position.set(0, 0.8, -1.6);
    this.scene.add(this.sunLight.target);
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 28;
    this.sunLight.shadow.camera.left = -6.2;
    this.sunLight.shadow.camera.right = 6.2;
    this.sunLight.shadow.camera.top = 5.8;
    this.sunLight.shadow.camera.bottom = -4.2;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.018;
    this.sunLight.shadow.radius = 2.6;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(initialPreset.rimColor, initialPreset.rimIntensity);
    this.rimLight.position.set(-4.5, 4.2, -7.5);
    this.scene.add(this.rimLight);

    // Warm golden sand bounce fill illuminating cannon underside & block bevels
    this.bounceLight = new THREE.DirectionalLight(
      initialPreset.bounceColor,
      initialPreset.bounceIntensity,
    );
    this.bounceLight.position.set(1.8, -2.6, 5.2);
    this.scene.add(this.bounceLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mats = createBeachMaterials(maxAniso);
    this.scenery = createBeachScenery(this.mats, initialPreset);
    this.scene.add(this.scenery.group);

    this.applyTimeOfDay(initialPreset.id);

    // Cannon at bottom center
    const cannon = buildCarnivalCannon(this.mats);
    this.cannonGroup = cannon.root;
    this.cannonBarrelPivot = cannon.barrelPivot;
    this.cannonGears = cannon.gears;
    this.cannonGroup.position.set(CANNON_PIVOT.x, CANNON_PIVOT.y, CANNON_PIVOT.z);
    this.scene.add(this.cannonGroup);

    this.scene.add(this.stageRoot);
    this.scene.add(this.ballRoot);
    this.ballGeo = new THREE.SphereGeometry(BALL_RADIUS, 32, 24);

    // Subtle diegetic warm-gold wireframe edge halo around the Mind-Locked keystone piece
    this.mindLockHaloMat = new THREE.LineBasicMaterial({
      color: 0xffdf73,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const haloBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.mindLockHalo = new THREE.LineSegments(
      new THREE.EdgesGeometry(haloBoxGeo),
      this.mindLockHaloMat,
    );
    haloBoxGeo.dispose();
    this.mindLockHalo.visible = false;
    this.scene.add(this.mindLockHalo);

    // Grounded flying-ball sand shadow discs (pooled up to 8 active balls)
    const bShadowGeo = new THREE.PlaneGeometry(0.75, 0.75);
    bShadowGeo.rotateX(-Math.PI / 2);
    this.ballShadowMesh = new THREE.InstancedMesh(bShadowGeo, this.mats.contactShadow, 8);
    this.ballShadowMesh.frustumCulled = false;
    this.ballShadowMesh.count = 0;
    this.scene.add(this.ballShadowMesh);

    // Dual-layer muzzle flash ring + luminous core at cannon barrel mouth
    this.muzzleRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe485,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    this.muzzleRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.36, 28), this.muzzleRingMat);
    this.muzzleRing.visible = false;
    this.scene.add(this.muzzleRing);

    this.muzzleCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfffbe0,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });
    this.muzzleCoreFlash = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), this.muzzleCoreMat);
    this.muzzleCoreFlash.visible = false;
    this.scene.add(this.muzzleCoreFlash);

    // Pooled multi-hue comet tracer dots (64 instances)
    const trailGeo = new THREE.SphereGeometry(0.088, 9, 7);
    this.trailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.84,
    });
    this.trailMesh = new THREE.InstancedMesh(trailGeo, this.trailMat, 64);
    this.trailMesh.frustumCulled = false;
    this.trailMesh.count = 0;
    this.scene.add(this.trailMesh);

    // Pooled 3D impact shockwave rings (10 rings)
    this.shockwaveGeo = new THREE.RingGeometry(0.22, 0.35, 28);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe485,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        opacity: 0,
      });
      const mesh = new THREE.Mesh(this.shockwaveGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({
        mesh,
        mat,
        active: false,
        life: 0,
        maxLife: 0.32,
        maxScale: 1.8,
      });
    }

    // Pooled sand puffs & impact sparks (128 instances) with soft sunlit shading
    const partGeo = new THREE.SphereGeometry(0.062, 10, 8);
    const partMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffe094,
      emissiveIntensity: 0.22,
      roughness: 0.45,
      metalness: 0.05,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, 128);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < 128; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 1,
        colorHex: 0xf7d78e,
      });
    }
    this.scene.add(this.particleMesh);

    // Pooled 3D plump tumbling Pixar star confetti (48 instances)
    const starGeo = createPlumpStarConfettiGeometry();
    const starMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.24,
      metalness: 0.2,
      clearcoat: 0.65,
      clearcoatRoughness: 0.14,
      envMapIntensity: 0.9,
    });
    this.starParticleMesh = new THREE.InstancedMesh(starGeo, starMat, 48);
    this.starParticleMesh.frustumCulled = false;
    this.starParticleMesh.count = 0;
    for (let i = 0; i < 48; i++) {
      this.starParticles.push({
        active: false,
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        life: 0,
        maxLife: 0.85,
        scale: 1,
        colorHex: 0xffd85a,
      });
    }
    this.scene.add(this.starParticleMesh);

    this.applyCosmetics(initialCosmetics ?? DEFAULT_EQUIPPED_COSMETICS);
    this.sim = new BellglassSimulation(initialStage);
    this.rebuildStageMeshes();
    this.applyGraphicsSettings(this.graphicsConfig);
    this.handleResize();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.mount);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('blur', this.onWindowBlur);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private bakeCoastalEnvironment(preset: TimeOfDayPreset): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();

    // Outdoor sky-to-sand hemisphere reflection dome without blinding studio white-box panels
    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        uZenith: { value: new THREE.Color(preset.skyZenith) },
        uHorizon: { value: new THREE.Color(preset.skyHorizon) },
        uGround: { value: new THREE.Color(preset.hemiGround) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        varying vec3 vDir;
        void main() {
          float y = vDir.y;
          vec3 skyCol = mix(uHorizon, mix(uZenith, vec3(0.56, 0.78, 0.98), 0.38), pow(clamp(y, 0.0, 1.0), 0.72));
          vec3 col = y >= 0.0
            ? skyCol
            : mix(uHorizon * 0.82, uGround, smoothstep(0.0, 0.55, -y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(dome);

    // Compact warm solar specular disc + subtle overhead sky ribbon & turquoise rim for gleaming Pixar highlights
    const sunDiscGeo = new THREE.SphereGeometry(2.1, 12, 10);
    const sunDiscMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(preset.sunColor).multiplyScalar(2.6),
    });
    const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
    sunDisc.position.set(...preset.sunPos).normalize().multiplyScalar(15);
    envScene.add(sunDisc);

    const ribbonGeo = new THREE.PlaneGeometry(14, 2.2);
    const skyRibbonMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(preset.sunGlow).multiplyScalar(1.18),
      side: THREE.DoubleSide,
    });
    const skyRibbon = new THREE.Mesh(ribbonGeo, skyRibbonMat);
    skyRibbon.position.set(-4.5, 11.5, 6.2);
    skyRibbon.lookAt(0, 0, 0);
    envScene.add(skyRibbon);

    const seaRimMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(preset.seaShallow).multiplyScalar(0.95),
      side: THREE.DoubleSide,
    });
    const seaRim = new THREE.Mesh(ribbonGeo, seaRimMat);
    seaRim.position.set(0, 2.2, -13.5);
    seaRim.lookAt(0, 0, 0);
    envScene.add(seaRim);

    const nextTarget = pmrem.fromScene(envScene, 0.04);
    this.envTarget?.dispose();
    this.envTarget = nextTarget;
    this.scene.environment = nextTarget.texture;
    domeGeo.dispose();
    domeMat.dispose();
    sunDiscGeo.dispose();
    sunDiscMat.dispose();
    ribbonGeo.dispose();
    skyRibbonMat.dispose();
    seaRimMat.dispose();
    pmrem.dispose();
  }

  private applyTimeOfDay(time: TimeOfDay): void {
    const preset = getTimeOfDayPreset(time);
    this.currentTimeOfDay = preset.id;

    this.sunLight.position.set(...preset.sunPos);
    this.sunLight.color.setHex(preset.sunColor);
    this.sunLight.intensity = preset.sunIntensity;

    this.hemiLight.color.setHex(preset.hemiSky);
    this.hemiLight.groundColor.setHex(preset.hemiGround);
    this.hemiLight.intensity = preset.hemiIntensity;

    this.rimLight.position.set(-preset.sunPos[0] * 0.65, 4.4, -7.5);
    this.rimLight.color.setHex(preset.rimColor);
    this.rimLight.intensity = preset.rimIntensity;

    this.bounceLight.color.setHex(preset.bounceColor);
    this.bounceLight.intensity = preset.bounceIntensity;

    this.renderer.toneMappingExposure = preset.exposure;
    this.scene.background = new THREE.Color(preset.skyHorizon);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.set(preset.fogColor);
    }

    this.scenery.applyTimeOfDay(preset);
    this.bakeCoastalEnvironment(preset);
  }

  applyGraphicsSettings(cfg: StageGraphicsConfig): void {
    this.graphicsConfig = { ...cfg };
    if (cfg.timeOfDay !== this.currentTimeOfDay) {
      this.applyTimeOfDay(cfg.timeOfDay);
    }

    const isLight = cfg.graphics === 'light';
    const isUltra = cfg.graphics === 'ultra';
    const isHigh = cfg.graphics === 'high';
    const isHighOrUltra = isHigh || isUltra;
    const nativeDpr = window.devicePixelRatio || 1;
    const dpr = this.isSoftwareGl
      ? 1
      : isLight
        ? Math.min(nativeDpr, 1.15)
        : isUltra
          ? Math.min(nativeDpr, 2.5)
          : isHigh
            ? Math.min(nativeDpr, 2.0)
            : Math.min(nativeDpr, 1.65);
    this.renderer.setPixelRatio(dpr);

    const shadowActive = !this.isSoftwareGl && !isLight;
    this.renderer.shadowMap.enabled = shadowActive;
    this.sunLight.castShadow = shadowActive;

    const desiredShadowSize = isHighOrUltra ? 2048 : 1024;
    if (desiredShadowSize !== this.currentShadowSize) {
      this.currentShadowSize = desiredShadowSize;
      this.sunLight.shadow.mapSize.set(desiredShadowSize, desiredShadowSize);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
    this.sunLight.shadow.radius = isUltra ? 3.5 : isHigh ? 3.0 : 2.4;
    this.sunLight.shadow.normalBias = isUltra ? 0.014 : 0.018;
    this.particleDensity = isLight ? 0.45 : isUltra ? 1.75 : isHigh ? 1.35 : 1.0;
    this.scene.environmentIntensity = isLight ? 0.44 : isUltra ? 0.68 : isHigh ? 0.6 : 0.52;
    this.mats.applyQualityProfile(cfg.graphics);

    if (isHighOrUltra && !this.isSoftwareGl) {
      this.ensureComposer();
      const rect = this.mount.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (this.bloomPass) {
        this.bloomPass.strength = isUltra ? 0.16 : 0.12;
        this.bloomPass.radius = isUltra ? 0.26 : 0.2;
        this.bloomPass.threshold = isUltra ? 1.55 : 1.65;
      }
      this.composer?.setPixelRatio(dpr);
      this.composer?.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
    }
  }

  private ensureComposer(): void {
    if (this.composer || this.isSoftwareGl) return;
    const rect = this.mount.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const composer = new EffectComposer(this.renderer);
    composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.22, 1.6);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.bloomPass = bloom;
  }

  applyCosmetics(equipped: EquippedCosmetics): void {
    this.trailPalette = this.mats.applyCosmetics(equipped);
    this.muzzleRingMat.color.setHex(this.trailPalette.muzzleHex);
    this.trailTailColor.setHex(this.trailPalette.trailHex);
    this.trailSparkColor.setHex(this.trailPalette.sparkHex);
    this.trailMuzzleColor.setHex(this.trailPalette.muzzleHex);
  }

  private emitHudIfChanged(snap?: SimHudSnapshot): SimHudSnapshot {
    const s = snap ?? this.sim.getSnapshot();
    const sig = `${s.stageId}|${s.shotsLeft}|${s.shotsUsed}|${s.targetsCleared}|${s.shotKnockdowns}|${s.waitingToSettle ? 1 : 0}|${s.outcome}`;
    if (sig !== this.lastHudSignature) {
      this.lastHudSignature = sig;
      this.callbacks.onHudUpdate(s);
    }
    return s;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  setInteractive(interactive: boolean): void {
    this.interactive = interactive;
    if (!interactive) {
      this.pointerDown = false;
      this.activePointerId = null;
      this.pointerHovering = false;
      if (this.aimCancelled) {
        this.aimCancelled = false;
        this.callbacks.onCancelZoneChange?.(false);
      }
    }
  }

  loadStage(stage: StageDef, _chapter: ChapterDef): void {
    this.applyTimeOfDay(this.graphicsConfig.timeOfDay);
    this.sim = new BellglassSimulation(stage);
    this.cannonYaw = 0;
    this.cannonPitch = 0.22;
    this.targetYaw = 0;
    this.targetPitch = 0.22;
    this.cannonRecoil = 0;
    this.cannonRecoilVel = 0;
    this.muzzleFlashLife = 0;
    this.muzzleRing.visible = false;
    this.muzzleCoreFlash.visible = false;
    this.trauma = 0;
    this.shotFovKick = 0;
    this.lastHudSignature = '';
    this.aimWorld.set(0, 1.4, -2.45);
    this.clearBallsAndParticles();
    this.rebuildStageMeshes();
    this.emitHudIfChanged();
  }

  nudgeAim(dx: number, dy: number): void {
    this.aimWorld.x = Math.max(-2.4, Math.min(2.4, this.aimWorld.x + dx));
    this.aimWorld.y = Math.max(0.55, Math.min(3.8, this.aimWorld.y + dy));
    const sol = computeShotSolution(this.aimWorld.x, this.aimWorld.y, this.aimWorld.z);
    this.targetYaw = sol.yaw;
    this.targetPitch = sol.pitch;
    this.cannonRestTimer = 1.4;
  }

  /**
   * Direct zero-allocation MediaPipe vision aim mapping normalized [0..1, 0..1]
   * coordinates smoothly onto the 3D target stack plane.
   */
  setVisionAim(normX: number, normY: number): void {
    if (!this.interactive || this.paused) return;
    const clampedX = THREE.MathUtils.clamp(normX, 0, 1);
    const clampedY = THREE.MathUtils.clamp(normY, 0, 1);
    this.aimWorld.set(
      (clampedX - 0.5) * 4.7,
      THREE.MathUtils.lerp(3.65, 0.58, clampedY),
      -2.45,
    );
    const sol = computeShotSolution(this.aimWorld.x, this.aimWorld.y, this.aimWorld.z);
    this.targetYaw = sol.yaw;
    this.targetPitch = sol.pitch;
    this.cannonRestTimer = 0.85;
  }

  fireVisionAim(): void {
    if (!this.interactive || this.paused) return;
    this.triggerFire(this.aimWorld.x, this.aimWorld.y, this.aimWorld.z);
  }

  setMindHighlightPiece(pieceId: string | null, readiness: number): void {
    this.mindHighlightPieceId = pieceId;
    this.mindHighlightReadiness = THREE.MathUtils.clamp(readiness, 0, 1);
  }

  /**
   * Compute live structural DAG weak-point hints & board stability for Mind Sync
   * so subtle eye gaze snaps to the smartest keystone support piece.
   */
  getTacticalSnapshot(): {
    boardSettling: boolean;
    targetsRemaining: number;
    shotsLeft: number;
    tacticalTargets: TacticalTargetHint[];
  } {
    const snap = this.sim.getSnapshot();
    let boardSettling = snap.waitingToSettle;
    if (!boardSettling) {
      for (let i = 0; i < this.sim.balls.length; i++) {
        if (this.sim.balls[i].active) {
          boardSettling = true;
          break;
        }
      }
    }

    const activePieces = this.sim.pieces.filter((p) => !p.cleared);
    if (!boardSettling) {
      for (let i = 0; i < activePieces.length; i++) {
        const p = activePieces[i];
        if (Math.hypot(p.vx, p.vy, p.vz) > 0.44) {
          boardSettling = true;
          break;
        }
      }
    }

    const tacticalTargets = solveStructuralTargets(activePieces);

    return {
      boardSettling,
      targetsRemaining: snap.targetsTotal - snap.targetsCleared,
      shotsLeft: snap.shotsLeft,
      tacticalTargets,
    };
  }

  fireCurrentAim(): void {
    if (!this.interactive || this.paused) return;
    this.triggerFire(this.aimWorld.x, this.aimWorld.y, this.aimWorld.z);
  }

  private handleResize(): void {
    const rect = this.mount.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const aspect = w / h;

    // Preserve clear stack framing on ultra-narrow portrait, tablet, mobile landscape & desktop
    const distToStack = 7.6;
    const minHalfWidthAtStack = 2.28;
    let vFov = 52;
    if (aspect < 0.85) {
      const tanHalfFovNeeded = minHalfWidthAtStack / (distToStack * Math.max(0.36, aspect));
      vFov = Math.min(74, Math.max(52, THREE.MathUtils.radToDeg(2 * Math.atan(tanHalfFovNeeded))));
    } else if (h < 460 && aspect > 1.75) {
      vFov = 56;
    }

    this.baseFov = vFov;
    this.camera.fov = vFov + this.shotFovKick;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
      this.bloomPass?.resolution.set(w, h);
    }
    this.renderScene();
  }

  private renderScene(): void {
    const useComposer =
      !this.isSoftwareGl &&
      (this.graphicsConfig.graphics === 'high' || this.graphicsConfig.graphics === 'ultra') &&
      this.composer;

    if (useComposer && this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private rebuildStageMeshes(): void {
    while (this.stageRoot.children.length > 0) {
      this.stageRoot.remove(this.stageRoot.children[0]);
    }
    this.pieceMeshes.clear();
    this.pieceRoots = [];
    this.platformBounces = [];

    for (const plat of this.sim.platforms) {
      const pGroup = buildStripedPlatform(plat, this.mats);
      this.stageRoot.add(pGroup);
      this.platformBounces.push({
        group: pGroup,
        x: plat.x,
        z: plat.z,
        baseY: 0,
        offsetY: 0,
        velY: 0,
      });
    }
    for (const piece of this.sim.pieces) {
      const mesh = buildStackPieceMesh(piece, this.mats);
      this.stageRoot.add(mesh);
      this.pieceMeshes.set(piece.id, mesh);
      this.pieceRoots.push(mesh);
    }
  }

  private clearBallsAndParticles(): void {
    for (const m of this.ballMeshes.values()) {
      this.ballRoot.remove(m);
    }
    this.ballMeshes.clear();
    for (const p of this.particles) p.active = false;
    for (const sw of this.shockwaves) {
      sw.active = false;
      sw.mesh.visible = false;
    }
    this.particleMesh.count = 0;
    this.trailMesh.count = 0;
    this.ballShadowMesh.count = 0;
  }

  private raycastAimPoint(clientX: number, clientY: number): THREE.Vector3 {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const hits = this.raycaster.intersectObjects(this.pieceRoots, true);
    if (hits.length > 0) {
      const pt = hits[0].point;
      return _rayOut.set(
        THREE.MathUtils.clamp(pt.x, -2.5, 2.5),
        THREE.MathUtils.clamp(pt.y, 0.5, 4.0),
        THREE.MathUtils.clamp(pt.z, -3.6, -1.6),
      );
    }

    if (this.raycaster.ray.intersectPlane(this.aimPlane, _rayPlanePt)) {
      return _rayOut.set(
        THREE.MathUtils.clamp(_rayPlanePt.x, -2.5, 2.5),
        THREE.MathUtils.clamp(_rayPlanePt.y, 0.5, 4.0),
        -2.45,
      );
    }
    return _rayOut.copy(this.aimWorld);
  }

  private isInCancelZone(clientY: number): boolean {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return clientY > rect.bottom - Math.max(58, rect.height * 0.12);
  }

  private setCancelZoneState(next: boolean): void {
    if (this.aimCancelled !== next) {
      this.aimCancelled = next;
      this.callbacks.onCancelZoneChange?.(next);
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.interactive || this.paused) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.pointerDown) return;
    this.callbacks.onFirstInteract?.();
    this.pointerDown = true;
    this.activePointerId = e.pointerId;
    const inCancel = this.isInCancelZone(e.clientY);
    this.setCancelZoneState(inCancel);
    if (inCancel) {
      return;
    }
    const pt = this.raycastAimPoint(e.clientX, e.clientY);
    this.aimWorld.copy(pt);
    const sol = computeShotSolution(pt.x, pt.y, pt.z);
    this.targetYaw = sol.yaw;
    this.targetPitch = sol.pitch;
    this.cannonRestTimer = 1.2;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.interactive || this.paused) return;
    if (this.pointerDown) {
      if (e.pointerId !== this.activePointerId) return;
      if (this.isInCancelZone(e.clientY)) {
        this.setCancelZoneState(true);
        return;
      }
      this.setCancelZoneState(false);
    } else if (e.pointerType === 'mouse') {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (!inside || this.isInCancelZone(e.clientY)) {
        this.pointerHovering = false;
        return;
      }
      this.pointerHovering = true;
    } else {
      return;
    }

    const pt = this.raycastAimPoint(e.clientX, e.clientY);
    this.aimWorld.copy(pt);
    const sol = computeShotSolution(pt.x, pt.y, pt.z);
    this.targetYaw = sol.yaw;
    this.targetPitch = sol.pitch;
    this.cannonRestTimer = 1.2;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown || e.pointerId !== this.activePointerId) return;
    this.pointerDown = false;
    this.activePointerId = null;
    const cancelled = this.aimCancelled || this.isInCancelZone(e.clientY);
    this.setCancelZoneState(false);
    if (!this.interactive || this.paused || cancelled) return;
    const pt = this.raycastAimPoint(e.clientX, e.clientY);
    this.triggerFire(pt.x, pt.y, pt.z);
  };

  private onPointerLeave = (): void => {
    this.pointerHovering = false;
  };

  private onPointerCancel = (e: PointerEvent): void => {
    if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
    this.pointerDown = false;
    this.activePointerId = null;
    this.pointerHovering = false;
    this.setCancelZoneState(false);
  };

  private onWindowBlur = (): void => {
    this.pointerDown = false;
    this.activePointerId = null;
    this.pointerHovering = false;
    this.setCancelZoneState(false);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  };

  private onContextRestored = (): void => {
    if (!this.disposed) {
      this.startLoop();
    }
  };

  private triggerFire(x: number, y: number, z: number): void {
    const sol = this.sim.fireAt(x, y, z);
    if (!sol) return;
    this.targetYaw = sol.yaw;
    this.targetPitch = sol.pitch;
    this.cannonYaw = sol.yaw;
    this.cannonPitch = sol.pitch;
    this.cannonRecoil = 0.31;
    this.cannonRecoilVel = 0.65;
    this.cannonRestTimer = 0.85;
    this.trauma = Math.min(0.28, this.trauma + 0.14);
    this.shotFovKick = this.graphicsConfig.screenShake ? 0.55 : 0;

    // Dual-layer muzzle flash ring + luminous core + directional spark burst
    this.muzzleFlashLife = 0.18;
    this.muzzleRing.position.set(sol.muzzle.x, sol.muzzle.y, sol.muzzle.z);
    this.muzzleRing.rotation.set(sol.pitch, -sol.yaw, 0);
    this.muzzleRing.scale.setScalar(0.55);
    this.muzzleRing.visible = true;
    this.muzzleRingMat.opacity = 0.94;

    this.muzzleCoreFlash.position.set(sol.muzzle.x, sol.muzzle.y, sol.muzzle.z - 0.04);
    this.muzzleCoreFlash.rotation.set(sol.pitch, -sol.yaw, 0);
    this.muzzleCoreFlash.scale.setScalar(0.6);
    this.muzzleCoreFlash.visible = true;
    this.muzzleCoreMat.opacity = 0.95;

    this.spawnParticles(sol.muzzle.x, sol.muzzle.y, sol.muzzle.z, 12, this.trailPalette.muzzleHex, 2.5);
    this.spawnParticles(sol.muzzle.x, sol.muzzle.y, sol.muzzle.z, 6, this.trailPalette.sparkHex, 3.3);

    soundEngine.playCannonFire();
    this.emitHudIfChanged();
  }

  private spawnShockwave(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    maxScale: number,
    flatOnGround: boolean,
  ): void {
    const sw = this.shockwaves[this.shockwaveCursor];
    this.shockwaveCursor = (this.shockwaveCursor + 1) % this.shockwaves.length;
    sw.active = true;
    sw.life = 0;
    sw.maxLife = flatOnGround ? 0.36 : 0.26;
    sw.maxScale = maxScale;
    sw.mat.color.setHex(colorHex);
    sw.mat.opacity = 0.88;
    sw.mesh.position.set(x, flatOnGround ? 0.04 : y, z);
    sw.mesh.rotation.set(flatOnGround ? -Math.PI / 2 : 0, 0, 0);
    sw.mesh.scale.setScalar(0.35);
    sw.mesh.visible = true;
  }

  private triggerPlatformImpulse(x: number, z: number, strength: number): void {
    for (const pb of this.platformBounces) {
      const dist = Math.hypot(pb.x - x, pb.z - z);
      if (dist < 2.2) {
        pb.velY -= strength * (1 - dist / 2.2);
      }
    }
  }

  private spawnCelebrationBurst(): void {
    const confettiPalette = [0xffd85a, 0xff6b5a, 0x45d3e8, 0xfff5db, 0x67d87a, this.trailPalette.sparkHex];
    for (let i = 0; i < 6; i++) {
      const cx = (i - 2.5) * 0.72;
      this.spawnParticles(cx, 2.35, -2.4, 9, confettiPalette[i % confettiPalette.length], 4.8);
      this.spawnStarConfetti(cx, 2.3, -2.35, 5, confettiPalette[i % confettiPalette.length], 4.6);
    }
  }

  private spawnStarConfetti(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 3.8,
  ): void {
    const actualCount = Math.max(2, Math.min(18, Math.round(count * this.particleDensity)));
    for (let i = 0; i < actualCount; i++) {
      const s = this.starParticles[this.starCursor];
      this.starCursor = (this.starCursor + 1) % this.starParticles.length;
      const angle = (i / actualCount) * Math.PI * 2 + Math.random() * 0.7;
      const spd = speed * (0.45 + Math.random() * 0.75);
      s.active = true;
      s.x = x;
      s.y = y + 0.1;
      s.z = z;
      s.vx = Math.cos(angle) * spd;
      s.vy = 2.6 + Math.random() * spd * 0.9;
      s.vz = Math.sin(angle) * spd;
      s.rx = Math.random() * Math.PI;
      s.ry = Math.random() * Math.PI;
      s.rz = Math.random() * Math.PI;
      s.vrx = (Math.random() - 0.5) * 14;
      s.vry = (Math.random() - 0.5) * 14;
      s.vrz = (Math.random() - 0.5) * 14;
      s.life = 0;
      s.maxLife = 0.68 + Math.random() * 0.36;
      s.scale = 0.78 + Math.random() * 0.58;
      s.colorHex = colorHex;
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 3.2,
  ): void {
    const actualCount = Math.max(2, Math.min(28, Math.round(count * this.particleDensity)));
    for (let i = 0; i < actualCount; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particles.length;
      const angle = (i / actualCount) * Math.PI * 2 + Math.random() * 0.6;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.active = true;
      p.x = x;
      p.y = y + 0.05;
      p.z = z;
      p.vx = Math.cos(angle) * spd;
      p.vy = 1.6 + Math.random() * spd * 0.9;
      p.vz = Math.sin(angle) * spd;
      p.life = 0;
      p.maxLife = 0.36 + Math.random() * 0.25;
      p.scale = 0.6 + Math.random() * 0.72;
      p.colorHex = colorHex;
    }
  }

  private startLoop(): void {
    const now = performance.now();
    this.lastTickMs = now;
    this.lastRenderMs = now;

    const tick = (frameTime?: number) => {
      if (this.disposed) return;
      const currentMs = typeof frameTime === 'number' ? frameTime : performance.now();

      if (!this.isSoftwareGl && this.graphicsConfig.refreshRate !== 'auto') {
        const targetHz = this.graphicsConfig.refreshRate === '120' ? 120 : 60;
        const minIntervalMs = 1000 / targetHz - 1.1;
        if (currentMs - this.lastRenderMs < minIntervalMs) {
          this.frameId = requestAnimationFrame(tick);
          return;
        }
      }
      this.lastRenderMs = currentMs;

      const dt = Math.min(Math.max(0.0005, (currentMs - this.lastTickMs) / 1000), 0.05);
      this.lastTickMs = currentMs;

      this.update(dt);
      this.renderScene();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(() => tick(), 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.elapsedSec += dt;
    this.scenery.update(this.elapsedSec);

    if (!this.paused) {
      this.sim.step(dt);
      const events = this.sim.consumeEvents();
      for (const ev of events) {
        if (ev.type === 'hit') {
          soundEngine.playImpact(ev.material, ev.intensity, ev.pan);
          const color =
            ev.material === 'tin'
              ? 0xfff0a3
              : ev.material === 'cone'
                ? 0xff9369
                : this.trailPalette.sparkHex;
          this.spawnParticles(ev.x, ev.y, ev.z, 8, color, 3.8);
          if (ev.intensity > 0.28) {
            this.spawnShockwave(ev.x, ev.y, ev.z + 0.2, this.trailPalette.sparkHex, 1.5, false);
            this.triggerPlatformImpulse(ev.x, ev.z, Math.min(0.45, ev.intensity * 0.55));
          }
        } else if (ev.type === 'sand_land') {
          soundEngine.playImpact('sand', ev.intensity, ev.pan);
          this.spawnParticles(ev.x, 0.06, ev.z, 10, 0xf6cf82, 2.7);
          this.spawnShockwave(ev.x, 0.05, ev.z, 0xffe4a3, 1.75, true);
        } else if (ev.type === 'target_cleared') {
          soundEngine.playTargetCleared(ev.combo);
          this.spawnParticles(ev.x, Math.max(0.25, ev.y), ev.z, 12, this.trailPalette.sparkHex, 4.1);
          this.spawnStarConfetti(
            ev.x,
            Math.max(0.45, ev.y),
            ev.z,
            ev.combo >= 2 ? 7 : 4,
            ev.combo >= 2 ? 0xffd85a : this.trailPalette.sparkHex,
            4.2,
          );
          this.spawnShockwave(ev.x, 0.08, ev.z, 0xffe066, 2.1, true);
          if (ev.combo >= 2) {
            this.callbacks.onTargetCombo?.(ev.combo);
          }
          this.emitHudIfChanged();
        } else if (ev.type === 'outcome') {
          if (ev.outcome === 'won') {
            soundEngine.playVictoryFanfare();
            this.spawnCelebrationBurst();
          }
          const snap = this.emitHudIfChanged();
          this.callbacks.onOutcome(snap);
        }
      }

      this.hudSyncAccum += dt;
      if (this.hudSyncAccum >= 0.12) {
        this.hudSyncAccum = 0;
        this.emitHudIfChanged();
      }
    }

    // Smooth cannon tilt, kickback recoil & gentle rest return
    if (this.cannonRestTimer > 0 && !this.pointerDown && !this.pointerHovering) {
      this.cannonRestTimer -= dt;
      if (this.cannonRestTimer <= 0) {
        this.targetYaw = 0;
        this.targetPitch = 0.22;
      }
    }
    if (this.muzzleFlashLife > 0) {
      this.muzzleFlashLife = Math.max(0, this.muzzleFlashLife - dt);
      const frac = 1 - this.muzzleFlashLife / 0.18;
      this.muzzleRing.scale.setScalar(0.55 + frac * 1.85);
      this.muzzleRingMat.opacity = Math.max(0, (1 - frac) * 0.9);
      this.muzzleCoreFlash.scale.setScalar(0.6 + frac * 1.15);
      this.muzzleCoreMat.opacity = Math.max(0, (1 - frac * 1.35) * 0.95);
      if (this.muzzleFlashLife <= 0) {
        this.muzzleRing.visible = false;
        this.muzzleCoreFlash.visible = false;
      }
    }

    this.cannonYaw = THREE.MathUtils.damp(this.cannonYaw, this.targetYaw, 15, dt);
    this.cannonPitch = THREE.MathUtils.damp(this.cannonPitch, this.targetPitch, 15, dt);

    // Smooth elastic Pixar spring-damper cannon recoil recovery
    const recoilAccel = -this.cannonRecoil * 165 - this.cannonRecoilVel * 17.5;
    this.cannonRecoilVel += recoilAccel * dt;
    this.cannonRecoil = THREE.MathUtils.clamp(this.cannonRecoil + this.cannonRecoilVel * dt, -0.032, 0.36);
    if (Math.abs(this.cannonRecoil) < 0.0008 && Math.abs(this.cannonRecoilVel) < 0.004) {
      this.cannonRecoil = 0;
      this.cannonRecoilVel = 0;
    }

    const idleBreath =
      !this.pointerDown && Math.abs(this.cannonRecoil) < 0.01
        ? Math.sin(this.elapsedSec * 1.9) * 0.008
        : 0;

    this.cannonBarrelPivot.rotation.set(0, 0, 0);
    this.cannonBarrelPivot.rotateY(-this.cannonYaw);
    this.cannonBarrelPivot.rotateX(this.cannonPitch + idleBreath);
    this.cannonBarrelPivot.position.set(
      -Math.sin(this.cannonYaw) * this.cannonRecoil * 0.5,
      -Math.sin(this.cannonPitch) * this.cannonRecoil * 0.4,
      this.cannonRecoil,
    );
    // Subtle Pixar barrel squash-and-stretch during recoil kick & elastic overshoot
    const barrelSquash = THREE.MathUtils.clamp(this.cannonRecoil * 0.54, -0.025, 0.18);
    this.cannonBarrelPivot.scale.set(
      1 + barrelSquash * 0.46,
      1 + barrelSquash * 0.46,
      1 - barrelSquash * 0.66,
    );

    // Mesh-rotate toothed brass elevation gear wheels cleanly with barrel pitch
    for (const gear of this.cannonGears) {
      gear.rotation.x = -(this.cannonPitch + idleBreath) * 2.4;
    }

    // Sync stack piece transforms + elastic Pixar squash-and-stretch on hit + subtle Mind-Lock halo
    let lockedFound = false;
    for (const p of this.sim.pieces) {
      const mesh = this.pieceMeshes.get(p.id);
      if (!mesh) continue;
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.set(p.rx, p.ry, p.rz);
      const frac = p.flashTimer / 0.09;
      const isMindLocked =
        !p.cleared &&
        this.mindHighlightPieceId === p.id &&
        this.mindHighlightReadiness > 0.08;

      if (frac > 0.001) {
        const squash = Math.sin(frac * Math.PI) * 0.1;
        mesh.scale.set(1 + squash, 1 - squash * 0.85, 1 + squash);
      } else if (isMindLocked) {
        const breath = 1 + this.mindHighlightReadiness * 0.026 * (0.65 + 0.35 * Math.sin(this.elapsedSec * 9));
        mesh.scale.set(breath, breath, breath);
        lockedFound = true;
        this.mindLockHalo.visible = true;
        this.mindLockHalo.position.set(p.x, p.y, p.z);
        this.mindLockHalo.rotation.set(p.rx, p.ry, p.rz);
        const pad = 0.055 + (1 - this.mindHighlightReadiness) * 0.06;
        this.mindLockHalo.scale.set(p.w + pad, p.h + pad, p.d + pad);
        this.mindLockHaloMat.opacity = 0.22 + this.mindHighlightReadiness * 0.62;
      } else {
        mesh.scale.set(1, 1, 1);
      }
    }
    if (!lockedFound) {
      this.mindLockHalo.visible = false;
    }

    // Sync active cannonballs, ground shadows & glowing multi-hue comet trail
    let trailIdx = 0;
    let ballShadowIdx = 0;
    this.seenBallIds.clear();
    for (const ball of this.sim.balls) {
      if (!ball.active) continue;
      this.seenBallIds.add(ball.id);
      let bMesh = this.ballMeshes.get(ball.id);
      if (!bMesh) {
        bMesh = new THREE.Mesh(this.ballGeo, this.mats.cannonBall);
        bMesh.castShadow = true;
        this.ballRoot.add(bMesh);
        this.ballMeshes.set(ball.id, bMesh);
      }
      bMesh.position.set(ball.x, ball.y, ball.z);
      bMesh.rotation.x += ball.spinX * dt;
      bMesh.rotation.y += ball.spinY * dt;

      if (ballShadowIdx < 8 && ball.z > -13 && ball.z < 5) {
        const heightScale = THREE.MathUtils.clamp(1.15 - ball.y * 0.12, 0.48, 1.15);
        _vec3.set(ball.x, 0.018, ball.z);
        _scale.setScalar(heightScale);
        _mat4.compose(_vec3, _quat, _scale);
        this.ballShadowMesh.setMatrixAt(ballShadowIdx++, _mat4);
      }

      for (let t = 0; t < ball.trail.length && trailIdx < 64; t++) {
        const pt = ball.trail[t];
        const frac = (t + 1) / ball.trail.length;
        _vec3.set(pt.x, pt.y, pt.z);
        _scale.setScalar(0.32 + frac * 0.86);
        _mat4.compose(_vec3, _quat, _scale);
        this.trailMesh.setMatrixAt(trailIdx, _mat4);
        if (frac > 0.68) {
          this.trailBlend.copy(this.trailMuzzleColor).lerp(this.trailSparkColor, (frac - 0.68) / 0.32);
        } else {
          this.trailBlend.copy(this.trailTailColor).lerp(this.trailMuzzleColor, frac / 0.68);
        }
        this.trailMesh.setColorAt(trailIdx, this.trailBlend);
        trailIdx++;
      }
    }
    this.trailMesh.count = trailIdx;
    this.trailMesh.instanceMatrix.needsUpdate = true;
    if (this.trailMesh.instanceColor) {
      this.trailMesh.instanceColor.needsUpdate = true;
    }
    this.ballShadowMesh.count = ballShadowIdx;
    this.ballShadowMesh.instanceMatrix.needsUpdate = true;

    if (this.ballMeshes.size > this.seenBallIds.size) {
      this.staleBallIds.length = 0;
      for (const id of this.ballMeshes.keys()) {
        if (!this.seenBallIds.has(id)) {
          this.staleBallIds.push(id);
        }
      }
      for (let i = 0; i < this.staleBallIds.length; i++) {
        const id = this.staleBallIds[i];
        const bMesh = this.ballMeshes.get(id);
        if (bMesh) this.ballRoot.remove(bMesh);
        this.ballMeshes.delete(id);
      }
    }

    // Platform spring dip recovery on nearby impacts
    for (const pb of this.platformBounces) {
      if (Math.abs(pb.offsetY) > 0.0005 || Math.abs(pb.velY) > 0.0005) {
        const springForce = -pb.offsetY * 220 - pb.velY * 18;
        pb.velY += springForce * dt;
        pb.offsetY = THREE.MathUtils.clamp(pb.offsetY + pb.velY * dt, -0.045, 0.02);
        pb.group.position.y = pb.baseY + pb.offsetY;
      }
    }

    // Update pooled expanding 3D shockwave impact rings
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const prog = sw.life / sw.maxLife;
      const easeOut = 1 - Math.pow(1 - prog, 2.5);
      sw.mesh.scale.setScalar(0.35 + easeOut * sw.maxScale);
      sw.mat.opacity = Math.max(0, (1 - prog) * 0.78);
    }

    // Update pooled sand puffs & sparks
    let pCount = 0;
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy -= 11 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.02, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const fade = 1 - p.life / p.maxLife;
      _vec3.set(p.x, p.y, p.z);
      _scale.setScalar(p.scale * fade);
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(pCount, _mat4);
      this.particleMesh.setColorAt(pCount, _color.setHex(p.colorHex));
      pCount++;
    }
    this.particleMesh.count = pCount;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Update pooled 3D tumbling Pixar star confetti
    let sCount = 0;
    for (const s of this.starParticles) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        continue;
      }
      s.vy -= 9.5 * dt;
      s.x += s.vx * dt;
      s.y = Math.max(0.06, s.y + s.vy * dt);
      s.z += s.vz * dt;
      s.rx += s.vrx * dt;
      s.ry += s.vry * dt;
      s.rz += s.vrz * dt;
      const prog = s.life / s.maxLife;
      const pop = prog < 0.14 ? prog / 0.14 : 1 - (prog - 0.14) / 0.86;
      _vec3.set(s.x, s.y, s.z);
      _euler.set(s.rx, s.ry, s.rz);
      _quat.setFromEuler(_euler);
      _scale.setScalar(s.scale * Math.max(0.01, pop));
      _mat4.compose(_vec3, _quat, _scale);
      this.starParticleMesh.setMatrixAt(sCount, _mat4);
      this.starParticleMesh.setColorAt(sCount, _color.setHex(s.colorHex));
      sCount++;
    }
    _quat.identity();
    this.starParticleMesh.count = sCount;
    this.starParticleMesh.instanceMatrix.needsUpdate = true;
    if (this.starParticleMesh.instanceColor) {
      this.starParticleMesh.instanceColor.needsUpdate = true;
    }

    // Steady camera through the collapse (only tiny damped kick right on cannon launch)
    this.trauma = Math.max(0, this.trauma - dt * 4.5);
    if (this.shotFovKick > 0) {
      this.shotFovKick = THREE.MathUtils.damp(this.shotFovKick, 0, 12, dt);
      if (this.shotFovKick < 0.001) {
        this.shotFovKick = 0;
      }
      this.camera.fov = this.baseFov + this.shotFovKick;
      this.camera.updateProjectionMatrix();
    }

    const shakeMag = this.graphicsConfig.screenShake ? this.trauma * this.trauma * 0.028 : 0;
    const floatX = Math.sin(this.elapsedSec * 0.5) * 0.006;
    const floatY = Math.cos(this.elapsedSec * 0.72) * 0.005;
    this.camera.position.set(
      this.baseCamPos.x + floatX + (Math.random() * 2 - 1) * shakeMag,
      this.baseCamPos.y + floatY + (Math.random() * 2 - 1) * shakeMag,
      this.baseCamPos.z,
    );
    this.camera.lookAt(this.baseCamLook);
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('blur', this.onWindowBlur);

    this.bloomPass?.dispose();
    this.composer?.dispose();
    this.envTarget?.dispose();
    this.scenery.dispose();
    this.mats.dispose();
    this.ballGeo.dispose();
    this.ballShadowMesh.geometry.dispose();
    this.particleMesh.geometry.dispose();
    (this.particleMesh.material as THREE.Material).dispose();
    this.starParticleMesh.geometry.dispose();
    (this.starParticleMesh.material as THREE.Material).dispose();
    this.shockwaveGeo.dispose();
    for (const sw of this.shockwaves) {
      sw.mat.dispose();
    }
    this.trailMesh.geometry.dispose();
    this.trailMat.dispose();
    this.muzzleRing.geometry.dispose();
    this.muzzleRingMat.dispose();
    this.muzzleCoreFlash.geometry.dispose();
    this.muzzleCoreMat.dispose();
    this.mindLockHalo.geometry.dispose();
    this.mindLockHaloMat.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.mount) {
      this.mount.removeChild(canvas);
    }
  }
}
