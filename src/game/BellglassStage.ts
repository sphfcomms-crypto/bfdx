import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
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

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _rayPlanePt = new THREE.Vector3();
const _rayOut = new THREE.Vector3();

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

  private readonly shockwaveGeo: THREE.RingGeometry;
  private readonly shockwaves: PoolShockwave[] = [];
  private shockwaveCursor = 0;

  private readonly trailMesh: THREE.InstancedMesh;
  private readonly trailMat: THREE.MeshBasicMaterial;
  private readonly aimGuideMesh: THREE.InstancedMesh;
  private readonly aimReticle: THREE.Mesh;
  private readonly aimInnerDot: THREE.Mesh;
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
  private cannonRestTimer = 0;
  private aimGuideTimer = 0;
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
    this.mount.appendChild(this.renderer.domElement);

    const initialPreset = getTimeOfDayPreset(this.graphicsConfig.timeOfDay);
    this.renderer.toneMappingExposure = initialPreset.exposure;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initialPreset.skyHorizon);
    this.scene.fog = new THREE.Fog(initialPreset.fogColor, 48, 125);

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

    // Grounded flying-ball sand shadow discs (pooled up to 8 active balls)
    const bShadowGeo = new THREE.PlaneGeometry(0.75, 0.75);
    bShadowGeo.rotateX(-Math.PI / 2);
    this.ballShadowMesh = new THREE.InstancedMesh(bShadowGeo, this.mats.contactShadow, 8);
    this.ballShadowMesh.frustumCulled = false;
    this.ballShadowMesh.count = 0;
    this.scene.add(this.ballShadowMesh);

    // Crisp golden concentric aim ring reticle
    this.aimReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.245, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffd75e,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      }),
    );
    this.aimReticle.visible = false;
    this.scene.add(this.aimReticle);

    this.aimInnerDot = new THREE.Mesh(
      new THREE.CircleGeometry(0.068, 18),
      new THREE.MeshBasicMaterial({
        color: 0xfffbe0,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.92,
      }),
    );
    this.aimInnerDot.visible = false;
    this.scene.add(this.aimInnerDot);

    // Smooth dotted opening trajectory guide (15 graduated beads)
    const guideGeo = new THREE.SphereGeometry(0.052, 9, 7);
    const guideMat = new THREE.MeshBasicMaterial({
      color: 0xfff8d6,
      transparent: true,
      opacity: 0.78,
    });
    this.aimGuideMesh = new THREE.InstancedMesh(guideGeo, guideMat, 15);
    this.aimGuideMesh.frustumCulled = false;
    this.aimGuideMesh.count = 0;
    this.scene.add(this.aimGuideMesh);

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

    // Pooled sand puffs & impact sparks (128 instances)
    const partGeo = new THREE.SphereGeometry(0.082, 8, 6);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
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
    const envScene = new RoomEnvironment();
    const skyFill = new THREE.HemisphereLight(preset.hemiSky, preset.hemiGround, 0.9);
    const sunFill = new THREE.DirectionalLight(preset.sunColor, 1.35);
    sunFill.position.set(...preset.sunPos);
    const bounceFill = new THREE.DirectionalLight(preset.bounceColor, 0.65);
    bounceFill.position.set(-2, -3, 4);
    envScene.add(skyFill, sunFill, bounceFill);

    const nextTarget = pmrem.fromScene(envScene, 0.04);
    this.envTarget?.dispose();
    this.envTarget = nextTarget;
    this.scene.environment = nextTarget.texture;
    envScene.dispose();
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
    this.scene.environmentIntensity = isLight ? 0.7 : isUltra ? 1.16 : isHigh ? 0.98 : 0.86;
    this.mats.applyQualityProfile(cfg.graphics);

    if (isHighOrUltra && !this.isSoftwareGl) {
      this.ensureComposer();
      const rect = this.mount.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (this.bloomPass) {
        this.bloomPass.strength = isUltra ? 0.28 : 0.21;
        this.bloomPass.radius = isUltra ? 0.52 : 0.42;
        this.bloomPass.threshold = isUltra ? 0.84 : 0.9;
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
    const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.24, 0.46, 0.86);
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
      this.pointerHovering = false;
      this.aimCancelled = false;
      this.hideAimVisuals();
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
    this.muzzleFlashLife = 0;
    this.muzzleRing.visible = false;
    this.muzzleCoreFlash.visible = false;
    this.trauma = 0;
    this.shotFovKick = 0;
    this.aimGuideTimer = 0;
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
    this.aimGuideTimer = 1.4;
    this.updateAimVisuals(sol, true);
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

    // Preserve exact 9:16 central aiming view on portrait, extend beach horizontally on desktop
    const distToStack = 7.6;
    const minHalfWidthAtStack = 2.24;
    let vFov = 52;
    if (aspect < 0.8) {
      const tanHalfFovNeeded = minHalfWidthAtStack / (distToStack * aspect);
      vFov = Math.min(68, Math.max(52, THREE.MathUtils.radToDeg(2 * Math.atan(tanHalfFovNeeded))));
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

  private updateAimVisuals(
    sol: ReturnType<typeof computeShotSolution>,
    showFullArc: boolean,
  ): void {
    this.aimReticle.position.set(this.aimWorld.x, this.aimWorld.y, this.aimWorld.z + 0.42);
    this.aimReticle.visible = true;
    this.aimInnerDot.position.set(this.aimWorld.x, this.aimWorld.y, this.aimWorld.z + 0.43);
    this.aimInnerDot.visible = true;

    const reticleMat = this.aimReticle.material as THREE.MeshBasicMaterial;
    const dotMat = this.aimInnerDot.material as THREE.MeshBasicMaterial;
    reticleMat.opacity = showFullArc ? 0.94 : 0.54;
    dotMat.opacity = showFullArc ? 0.92 : 0.48;

    const pts = sol.previewPoints;
    const beadCount = 15;
    if (pts.length >= 2) {
      for (let i = 0; i < beadCount; i++) {
        const u = (i / (beadCount - 1)) * (pts.length - 1);
        const idx0 = Math.min(pts.length - 1, Math.floor(u));
        const idx1 = Math.min(pts.length - 1, idx0 + 1);
        const fracSeg = u - idx0;
        const p0 = pts[idx0];
        const p1 = pts[idx1];
        const px = p0.x + (p1.x - p0.x) * fracSeg;
        const py = p0.y + (p1.y - p0.y) * fracSeg;
        const pz = p0.z + (p1.z - p0.z) * fracSeg;
        const frac = 1 - i / beadCount;
        _vec3.set(px, py, pz);
        _scale.setScalar((showFullArc ? 1.04 : 0.72) * (0.42 + frac * 0.68));
        _mat4.compose(_vec3, _quat, _scale);
        this.aimGuideMesh.setMatrixAt(i, _mat4);
      }
      this.aimGuideMesh.count = beadCount;
      this.aimGuideMesh.instanceMatrix.needsUpdate = true;
    } else {
      this.aimGuideMesh.count = 0;
    }
  }

  private hideAimVisuals(): void {
    this.aimReticle.visible = false;
    this.aimInnerDot.visible = false;
    this.aimGuideMesh.count = 0;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.interactive || this.paused || e.button !== 0) return;
    this.callbacks.onFirstInteract?.();
    this.pointerDown = true;
    this.aimCancelled = this.isInCancelZone(e.clientY);
    if (this.aimCancelled) {
      this.hideAimVisuals();
      return;
    }
    const pt = this.raycastAimPoint(e.clientX, e.clientY);
    this.aimWorld.copy(pt);
    const sol = computeShotSolution(pt.x, pt.y, pt.z);
    this.targetYaw = sol.yaw;
    this.targetPitch = sol.pitch;
    this.cannonRestTimer = 1.2;
    this.updateAimVisuals(sol, true);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.interactive || this.paused) return;
    if (this.pointerDown) {
      if (this.isInCancelZone(e.clientY)) {
        this.aimCancelled = true;
        this.hideAimVisuals();
        return;
      }
      this.aimCancelled = false;
    } else if (e.pointerType === 'mouse') {
      const rect = this.renderer.domElement.getBoundingClientRect();
      const inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      if (!inside || this.isInCancelZone(e.clientY)) {
        this.pointerHovering = false;
        if (this.aimGuideTimer <= 0) this.hideAimVisuals();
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
    this.updateAimVisuals(sol, this.pointerDown);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    const cancelled = this.aimCancelled || this.isInCancelZone(e.clientY);
    this.aimCancelled = false;
    this.hideAimVisuals();
    if (!this.interactive || this.paused || cancelled) return;
    const pt = this.raycastAimPoint(e.clientX, e.clientY);
    this.triggerFire(pt.x, pt.y, pt.z);
  };

  private onPointerLeave = (): void => {
    this.pointerHovering = false;
    if (!this.pointerDown && this.aimGuideTimer <= 0) {
      this.hideAimVisuals();
    }
  };

  private onPointerCancel = (): void => {
    this.pointerDown = false;
    this.pointerHovering = false;
    this.aimCancelled = false;
    this.hideAimVisuals();
  };

  private onWindowBlur = (): void => {
    this.pointerDown = false;
    this.pointerHovering = false;
    this.aimCancelled = false;
    this.hideAimVisuals();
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
    this.cannonRestTimer = 0.85;
    this.trauma = Math.min(1, this.trauma + 0.25);
    this.shotFovKick = this.graphicsConfig.screenShake ? 1.45 : 0.45;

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
          this.trauma = Math.min(1, this.trauma + ev.intensity * 0.25);
        } else if (ev.type === 'sand_land') {
          soundEngine.playImpact('sand', ev.intensity, ev.pan);
          this.spawnParticles(ev.x, 0.06, ev.z, 10, 0xf6cf82, 2.7);
          this.spawnShockwave(ev.x, 0.05, ev.z, 0xffe4a3, 1.75, true);
        } else if (ev.type === 'target_cleared') {
          soundEngine.playTargetCleared(ev.combo);
          this.spawnParticles(ev.x, Math.max(0.25, ev.y), ev.z, 12, this.trailPalette.sparkHex, 4.1);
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
    if (this.aimGuideTimer > 0 && !this.pointerDown && !this.pointerHovering) {
      this.aimGuideTimer -= dt;
      if (this.aimGuideTimer <= 0) {
        this.hideAimVisuals();
      }
    }
    if (this.aimReticle.visible) {
      this.aimReticle.rotation.z = this.elapsedSec * 1.4;
      const pulse = 1 + Math.sin(this.elapsedSec * 7.5) * 0.08;
      this.aimReticle.scale.setScalar(pulse);
      this.aimInnerDot.scale.setScalar(1 + Math.cos(this.elapsedSec * 9.0) * 0.14);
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

    this.cannonYaw = THREE.MathUtils.damp(this.cannonYaw, this.targetYaw, 14, dt);
    this.cannonPitch = THREE.MathUtils.damp(this.cannonPitch, this.targetPitch, 14, dt);
    this.cannonRecoil = THREE.MathUtils.damp(this.cannonRecoil, 0, 12, dt);

    const idleBreath =
      !this.pointerDown && this.cannonRecoil < 0.01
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
    // Subtle Pixar barrel squash-and-stretch during recoil kick
    const barrelSquash = Math.min(0.18, this.cannonRecoil * 0.52);
    this.cannonBarrelPivot.scale.set(
      1 + barrelSquash * 0.45,
      1 + barrelSquash * 0.45,
      1 - barrelSquash * 0.65,
    );

    // Mesh-rotate toothed brass elevation gear wheels cleanly with barrel pitch
    for (const gear of this.cannonGears) {
      gear.rotation.x = -(this.cannonPitch + idleBreath) * 2.4;
    }

    // Sync stack piece transforms + elastic Pixar squash-and-stretch on hit
    for (const p of this.sim.pieces) {
      const mesh = this.pieceMeshes.get(p.id);
      if (!mesh) continue;
      mesh.position.set(p.x, p.y, p.z);
      mesh.rotation.set(p.rx, p.ry, p.rz);
      const frac = p.flashTimer / 0.09;
      if (frac > 0.001) {
        const squash = Math.sin(frac * Math.PI) * 0.1;
        mesh.scale.set(1 + squash, 1 - squash * 0.85, 1 + squash);
      } else {
        mesh.scale.set(1, 1, 1);
      }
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

    // Subtle steady breathing camera with optional decaying trauma shake & damped shot FOV punch
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    if (this.shotFovKick > 0) {
      this.shotFovKick = THREE.MathUtils.damp(this.shotFovKick, 0, 10, dt);
      if (this.shotFovKick < 0.001) {
        this.shotFovKick = 0;
      }
      this.camera.fov = this.baseFov + this.shotFovKick;
      this.camera.updateProjectionMatrix();
    }

    const shakeMag = this.graphicsConfig.screenShake ? this.trauma * this.trauma * 0.058 : 0;
    const floatX = Math.sin(this.elapsedSec * 0.55) * 0.014;
    const floatY = Math.cos(this.elapsedSec * 0.8) * 0.01;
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
    this.shockwaveGeo.dispose();
    for (const sw of this.shockwaves) {
      sw.mat.dispose();
    }
    this.trailMesh.geometry.dispose();
    this.trailMat.dispose();
    this.aimGuideMesh.geometry.dispose();
    (this.aimGuideMesh.material as THREE.Material).dispose();
    this.aimReticle.geometry.dispose();
    (this.aimReticle.material as THREE.Material).dispose();
    this.aimInnerDot.geometry.dispose();
    (this.aimInnerDot.material as THREE.Material).dispose();
    this.muzzleRing.geometry.dispose();
    this.muzzleRingMat.dispose();
    this.muzzleCoreFlash.geometry.dispose();
    this.muzzleCoreMat.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.mount) {
      this.mount.removeChild(canvas);
    }
  }
}
