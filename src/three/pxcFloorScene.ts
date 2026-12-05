import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FLOORPLATE_META } from '../data/pxcProjectData';
import { FloorZone, PinnedSitePhoto } from '../types';
import {
  CENTER_X,
  CENTER_Z,
  FixtureInstanceCollector,
  InstancedMeshHandle,
  addCeilingAccessHatch,
  addCurvedGlazingArc,
  addDoorAssembly,
  addEsdCopperPerimeter,
  addExitOrEmergencyFixture,
  addFinishedWallSegment,
  addFireScreenFD01,
  addFloorTransitionStrip,
  addFloorTrunkingRun,
  addFrostedFinGP03,
  addGlazingPartition,
  addObservationWindow,
  buildAcousticPhoneBooth,
  buildAllInstancedFixtures,
  buildFeatureScreenWall,
  buildHuddleWallCladding,
  buildMeetingSymmetricalCabinet,
  buildOperablePartitionWD01,
  buildPantryCabinetUnit,
  buildWoodenPerforatedCeilingC05,
  createArchitecturalMaterials,
  createProceduralTextures,
  toWorldX,
  toWorldZ,
} from './pxcMepAndFinishBuilders';

export type ThreeDViewMode = 'design' | 'progress' | 'exploded' | 'heatmap';

export type SceneLayerKey =
  | 'walls'
  | 'flooring'
  | 'doors'
  | 'ceiling'
  | 'lighting'
  | 'hvac'
  | 'fire'
  | 'furniture';

export type SceneCameraPreset =
  | 'overview'
  | 'entrance_fd01'
  | 'lab_mep'
  | 'meeting_gd05'
  | 'manager_gd05';

export type LayerVisibilityMap = Record<SceneLayerKey, boolean>;

export const DEFAULT_LAYER_VISIBILITY: LayerVisibilityMap = {
  walls: true,
  flooring: true,
  doors: true,
  ceiling: true,
  lighting: true,
  hvac: true,
  fire: true,
  furniture: true,
};

export interface ThreeDSceneController {
  setZones: (zones: FloorZone[]) => void;
  setPinnedPhotos: (pins: PinnedSitePhoto[]) => void;
  setSelectedZone: (zoneId: string | null) => void;
  setViewMode: (mode: ThreeDViewMode) => void;
  setLayerVisibility: (layers: LayerVisibilityMap) => void;
  setPhoenixFurnitureVisible: (visible: boolean) => void;
  focusZone: (zoneId: string) => void;
  focusCameraPreset: (preset: SceneCameraPreset) => void;
  resetCameraOverview: () => void;
  captureSnapshot: () => string;
  dispose: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    let isSw = false;
    if (dbg) {
      const renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      isSw = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
    }
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSw;
  } catch {
    return false;
  }
}

function getHeatmapColor(progress: number): number {
  if (progress >= 90) return 0x10b981;
  if (progress >= 65) return 0x0098a1;
  if (progress >= 35) return 0xf59e0b;
  return 0xef4444;
}

export function createPxcFloorScene(
  mountEl: HTMLElement,
  initialZones: FloorZone[],
  options: {
    onSelectZone: (zoneId: string) => void;
    onSelectPhotoPin?: (photoId: string) => void;
    initialSelectedZoneId?: string | null;
    initialPinnedPhotos?: PinnedSitePhoto[];
    initialLayers?: LayerVisibilityMap;
    initialShowPhoenixFurniture?: boolean;
  }
): ThreeDSceneController {
  const isSoftwareGl = detectSoftwareWebGL();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeef2f5);
  scene.fog = new THREE.FogExp2(0xeef2f5, 0.0062);

  const width = Math.max(320, mountEl.clientWidth || 960);
  const height = Math.max(320, mountEl.clientHeight || 560);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.25, 220);
  const overviewPos = new THREE.Vector3(-4, 28, 34);
  const overviewTarget = new THREE.Vector3(-2, 0.6, 0.5);
  camera.position.copy(overviewPos);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
  );
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  if (!isSoftwareGl) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  mountEl.innerHTML = '';
  mountEl.appendChild(renderer.domElement);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRt = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envRt.texture;
  roomEnv.dispose();
  pmrem.dispose();

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 2.8;
  controls.maxDistance = 68;
  controls.target.copy(overviewTarget);

  // Studio Daylight Rig
  const hemiLight = new THREE.HemisphereLight(0xdcedff, 0x8b95a1, 0.8);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff5e6, 2.1);
  sunLight.position.set(24, 34, 22);
  if (!isSoftwareGl) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 95;
    sunLight.shadow.camera.left = -28;
    sunLight.shadow.camera.right = 28;
    sunLight.shadow.camera.top = 24;
    sunLight.shadow.camera.bottom = -24;
    sunLight.shadow.bias = -0.0005;
  }
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(0xd8efff, 0.58);
  fillLight.position.set(-22, 16, -18);
  scene.add(fillLight);

  const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
  const mats = createArchitecturalMaterials(textures, isSoftwareGl);

  // Root Tier Groups for Clean 3-Tier Exploded View + Layer Filtering
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const ceilingTierGroup = new THREE.Group(); // Tier 1: Ceilings + Lighting + Ceiling Diffusers/Sprinklers/Detectors
  const plenumTierGroup = new THREE.Group(); // Tier 2: Overhead Main Ducts + Cable Trays + Sprinkler Header Pipes
  worldGroup.add(ceilingTierGroup, plenumTierGroup);

  // Global Instanced Fixture Groups inside their respective elevation tiers
  const instLightingCeilingGroup = new THREE.Group();
  const instLightingPlenumGroup = new THREE.Group();
  const instHvacCeilingGroup = new THREE.Group();
  const instFireCeilingGroup = new THREE.Group();
  const instFirePlenumGroup = new THREE.Group();

  ceilingTierGroup.add(instLightingCeilingGroup, instHvacCeilingGroup, instFireCeilingGroup);
  plenumTierGroup.add(instLightingPlenumGroup, instFirePlenumGroup);

  // Global Exterior & Corridor Spine Groups
  const exteriorCurtainGroup = new THREE.Group(); // Perimeter curtain wall — ALWAYS visible in floor/wall/3D modes
  const globalFloorDetailsGroup = new THREE.Group();
  const globalDoorsGroup = new THREE.Group();
  const globalPlenumHvacGroup = new THREE.Group();
  const globalPlenumElecGroup = new THREE.Group();
  const globalPlenumFireGroup = new THREE.Group();
  const globalCeilingExitGroup = new THREE.Group();
  worldGroup.add(exteriorCurtainGroup, globalFloorDetailsGroup, globalDoorsGroup);
  plenumTierGroup.add(globalPlenumHvacGroup, globalPlenumElecGroup, globalPlenumFireGroup);
  ceilingTierGroup.add(globalCeilingExitGroup);

  const pinsGroup = new THREE.Group();
  worldGroup.add(pinsGroup);

  const clickableZoneMeshes: THREE.Mesh[] = [];
  const clickablePinMeshes: THREE.Mesh[] = [];

  interface ZoneVisualHandle {
    zone: FloorZone;
    floorMesh: THREE.Mesh;
    finishedFloorMat: THREE.MeshStandardMaterial;
    highlightLine: THREE.LineLoop;
    wallsGroup: THREE.Group;
    flooringDetailsGroup: THREE.Group;
    doorsGroup: THREE.Group;
    ceilingGroup: THREE.Group;
    lightingGroup: THREE.Group;
    hvacPlenumGroup: THREE.Group;
    firePlenumGroup: THREE.Group;
    furnitureGroup: THREE.Group;
    phoenixFurnitureGroup: THREE.Group;
    focusCenter: THREE.Vector3;
    focusDistance: number;
  }

  const zoneHandles = new Map<string, ZoneVisualHandle>();
  const zoneMapById = new Map<string, FloorZone>();

  // 1. Base Architectural Floor Slab & Building Core Context
  const slabGeo = new THREE.BoxGeometry(
    FLOORPLATE_META.widthM + 1.2,
    0.24,
    FLOORPLATE_META.depthM + 1.2
  );
  const slabMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.9,
    metalness: 0.02,
  });
  const slabMesh = new THREE.Mesh(slabGeo, slabMat);
  slabMesh.position.set(0, -0.13, 0);
  slabMesh.receiveShadow = !isSoftwareGl;
  worldGroup.add(slabMesh);

  const gridHelper = new THREE.GridHelper(64, 32, 0xcbd5e1, 0xe2e8f0);
  gridHelper.position.y = -0.255;
  worldGroup.add(gridHelper);

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.85,
    metalness: 0.05,
    transparent: true,
    opacity: 0.62,
  });
  for (const blk of FLOORPLATE_META.coreBlocksM) {
    const h = blk.id === 'core-unleased' ? 0.35 : 2.95;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(blk.w, h, blk.d), coreMat);
    mesh.position.set(toWorldX(blk.x + blk.w / 2), h / 2, toWorldZ(blk.z + blk.d / 2));
    worldGroup.add(mesh);

    const edges = new THREE.EdgesGeometry(mesh.geometry);
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x94a3b8 })
    );
    line.position.copy(mesh.position);
    worldGroup.add(line);
  }

  // Structural Columns (Y1..Y5 x X3, X2, X1)
  const colGeo = new THREE.BoxGeometry(0.55, 3.18, 0.55);
  for (const xm of FLOORPLATE_META.columnX) {
    for (const zm of FLOORPLATE_META.columnZ) {
      if (xm > 25 && zm > 16) continue;
      const col = new THREE.Mesh(colGeo, mats.concreteColMat);
      col.position.set(toWorldX(xm), 1.59, toWorldZ(zm));
      col.castShadow = !isSoftwareGl;
      col.receiveShadow = !isSoftwareGl;
      worldGroup.add(col);
    }
  }

  // Exterior Curtain Wall Glazing (North Z=0, West X=0, South Lab Z=28.2) — Always visible perimeter shell
  const addExteriorCurtainWall = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const grp = new THREE.Group();
    const pane = new THREE.Mesh(
      new THREE.BoxGeometry(len, 2.94, 0.04),
      mats.exteriorGlassMat
    );
    pane.position.y = 1.49;
    grp.add(pane);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.11), mats.mullionMat);
    topRail.position.y = 2.96;
    const midTransom = new THREE.Mesh(new THREE.BoxGeometry(len, 0.045, 0.09), mats.mullionMat);
    midTransom.position.y = 2.24;
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.11), mats.mullionMat);
    botRail.position.y = 0.06;
    grp.add(topRail, midTransom, botRail);
    const mullionCount = Math.max(2, Math.floor(len / 2.28));
    for (let i = 0; i <= mullionCount; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.075, 3.0, 0.11), mats.mullionMat);
      m.position.set(-len / 2 + (len * i) / mullionCount, 1.5, 0);
      grp.add(m);
    }
    grp.position.set(toWorldX((x1 + x2) / 2), 0, toWorldZ((z1 + z2) / 2));
    grp.rotation.y = -Math.atan2(dz, dx);
    exteriorCurtainGroup.add(grp);
  };
  addExteriorCurtainWall(0, 0, 43.8, 0);
  addExteriorCurtainWall(0, 0, 0, 28.2);
  addExteriorCurtainWall(0, 28.2, 23.0, 28.2);

  // Composite Furniture Builders (grounded at y=0)
  const addWorkstationPod = (parent: THREE.Group, wx: number, wz: number) => {
    const pod = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.045, 1.45), mats.deskTopMat);
    top.position.y = 0.74;
    pod.add(top);
    // Steel desk leg frames
    for (const lx of [-1.28, 0, 1.28]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.73, 1.32), mats.darkMetalMat);
      leg.position.set(lx, 0.365, 0);
      pod.add(leg);
    }
    const divider = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.36, 0.04), mats.wallAccentTealMat);
    divider.position.y = 0.94;
    pod.add(divider);
    for (const sx of [-0.7, 0.7]) {
      for (const sz of [-0.36, 0.36]) {
        const mon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.03), mats.screenMat);
        mon.position.set(sx, 0.96, sz * 0.55);
        pod.add(mon);

        const chair = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.46), mats.chairFabricMat);
        seat.position.y = 0.45;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.06), mats.chairFabricMat);
        back.position.set(0, 0.72, sz > 0 ? 0.21 : -0.21);
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), mats.darkMetalMat);
        stem.position.y = 0.22;
        chair.add(seat, back, stem);
        chair.position.set(sx, 0, sz > 0 ? 0.92 : -0.92);
        pod.add(chair);
      }
    }
    pod.position.set(wx, 0, wz);
    parent.add(pod);
  };

  const addEsdBenchRow = (parent: THREE.Group, wx: number, wz: number, lengthM: number) => {
    const row = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, lengthM), mats.deskTopMat);
    top.position.y = 0.82;
    row.add(top);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, lengthM - 0.1), mats.mepDuctMat);
    shelf.position.set(0, 1.48, 0);
    row.add(shelf);
    const lightRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, lengthM - 0.15),
      mats.ledGlowMat
    );
    lightRail.position.set(0, 1.72, 0);
    row.add(lightRail);
    const postCount = Math.max(2, Math.round(lengthM / 2.2) + 1);
    for (let i = 0; i < postCount; i++) {
      const pz = -lengthM / 2 + 0.15 + ((lengthM - 0.3) * i) / (postCount - 1);
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.75, 0.06), mats.darkMetalMat);
      upright.position.set(0, 0.875, pz);
      row.add(upright);
    }
    for (let i = -lengthM / 2 + 0.7; i < lengthM / 2 - 0.5; i += 1.5) {
      const scope = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.36), mats.screenMat);
      scope.position.set(0, 0.96, i);
      row.add(scope);
    }
    row.position.set(wx, 0, wz);
    parent.add(row);
  };

  const addConferenceTable = (
    parent: THREE.Group,
    wx: number,
    wz: number,
    w: number,
    d: number,
    seats: number
  ) => {
    const grp = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), mats.woodMat);
    top.position.y = 0.75;
    const base1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, d * 0.45), mats.darkMetalMat);
    base1.position.set(-w * 0.28, 0.36, 0);
    const base2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.72, d * 0.45), mats.darkMetalMat);
    base2.position.set(w * 0.28, 0.36, 0);
    grp.add(top, base1, base2);

    const perSide = Math.max(2, Math.floor(seats / 2));
    for (let i = 0; i < perSide; i++) {
      const cx = -w * 0.36 + (w * 0.72 * i) / Math.max(1, perSide - 1);
      for (const side of [-1, 1]) {
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.82, 0.44), mats.chairFabricMat);
        chair.position.set(cx, 0.42, side * (d / 2 + 0.32));
        grp.add(chair);
      }
    }
    grp.position.set(wx, 0, wz);
    parent.add(grp);
  };

  const addExecutiveDeskGroup = (
    parent: THREE.Group,
    wx: number,
    wz: number,
    deskW = 1.8,
    deskD = 0.8
  ) => {
    const grp = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(deskW, 0.05, deskD), mats.woodMat);
    top.position.y = 0.75;
    const modesty = new THREE.Mesh(new THREE.BoxGeometry(deskW - 0.16, 0.45, 0.04), mats.darkMetalMat);
    modesty.position.set(0, 0.5, deskD * 0.32);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.73, deskD * 0.85), mats.darkMetalMat);
    legL.position.set(-deskW * 0.43, 0.365, 0);
    const pedR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, deskD * 0.85), mats.woodMat);
    pedR.position.set(deskW * 0.33, 0.36, 0);
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.36, 0.03), mats.screenMat);
    monitor.position.set(0, 0.98, -deskD * 0.22);
    grp.add(top, modesty, legL, pedR, monitor);
    grp.position.set(wx, 0, wz);
    parent.add(grp);
  };

  const addWallDisplayGroup = (
    parent: THREE.Group,
    wx: number,
    wy: number,
    wz: number,
    dispW = 1.5,
    dispH = 0.85
  ) => {
    const grp = new THREE.Group();
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(dispW + 0.06, dispH + 0.06, 0.04), mats.darkMetalMat);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(dispW, dispH, 0.03), mats.screenMat);
    panel.position.z = 0.025;
    const camBar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), mats.wallAccentTealMat);
    camBar.position.set(0, -dispH / 2 - 0.05, 0.03);
    grp.add(bezel, panel, camBar);
    grp.position.set(wx, wy, wz);
    parent.add(grp);
  };

  const addEquipmentRackGroup = (
    parent: THREE.Group,
    wx: number,
    wz: number,
    rackW = 0.8,
    rackH = 2.1,
    rackD = 1.0
  ) => {
    const grp = new THREE.Group();
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(rackW, rackH, rackD), mats.darkMetalMat);
    cabinet.position.y = rackH / 2;
    const glassDoor = new THREE.Mesh(new THREE.BoxGeometry(rackW * 0.82, rackH * 0.88, 0.03), mats.glassMat);
    glassDoor.position.set(0, rackH / 2, rackD / 2 + 0.015);
    const statusBar = new THREE.Mesh(new THREE.BoxGeometry(rackW * 0.65, 0.05, 0.04), mats.wallAccentTealMat);
    statusBar.position.set(0, rackH - 0.12, rackD / 2 + 0.02);
    grp.add(cabinet, glassDoor, statusBar);
    grp.position.set(wx, 0, wz);
    parent.add(grp);
  };

  const addStorageRackGroup = (
    parent: THREE.Group,
    wx: number,
    wz: number,
    rackW: number,
    rackD: number,
    rackH = 1.85
  ) => {
    const grp = new THREE.Group();
    const postPositions = [
      [-rackW / 2 + 0.05, -rackD / 2 + 0.05],
      [rackW / 2 - 0.05, -rackD / 2 + 0.05],
      [-rackW / 2 + 0.05, rackD / 2 - 0.05],
      [rackW / 2 - 0.05, rackD / 2 - 0.05],
    ];
    for (const [px, pz] of postPositions) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, rackH, 0.05), mats.darkMetalMat);
      post.position.set(px, rackH / 2, pz);
      grp.add(post);
    }
    for (const sy of [0.18, 0.72, 1.26, 1.78]) {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(rackW, 0.04, rackD), mats.mepDuctMat);
      tray.position.y = sy;
      grp.add(tray);
    }
    grp.position.set(wx, 0, wz);
    parent.add(grp);
  };

  // Helper for overhead ACMV supply/return ducts + flex collars + Crimson Sprinkler pipes + Cable Trays
  const addOverheadMepRuns = (
    hvacPlenum: THREE.Group,
    firePlenum: THREE.Group,
    lightingGroup: THREE.Group,
    mx1: number,
    mz1: number,
    mx2: number,
    mz2: number,
    ceilingY: number,
    options?: { ductW?: number; ductH?: number; hasTray?: boolean }
  ) => {
    const dx = mx2 - mx1;
    const dz = mz2 - mz1;
    const len = Math.hypot(dx, dz);
    if (len < 0.3) return;
    const rotY = -Math.atan2(dz, dx);
    const cx = toWorldX((mx1 + mx2) / 2);
    const cz = toWorldZ((mz1 + mz2) / 2);

    // Main galvanized ACMV rectangular duct
    const duct = new THREE.Mesh(
      new THREE.BoxGeometry(len, options?.ductH ?? 0.24, options?.ductW ?? 0.42),
      mats.mepDuctMat
    );
    duct.position.set(cx, ceilingY + 0.4, cz);
    duct.rotation.y = rotY;
    hvacPlenum.add(duct);

    // Red Sprinkler branch header pipe (FF-201) parallel to duct
    const ffPipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, len, 8),
      mats.sprinklerPipeMat
    );
    ffPipe.rotation.z = Math.PI / 2;
    const pGrp = new THREE.Group();
    pGrp.position.set(cx, ceilingY + 0.22, cz);
    pGrp.rotation.y = rotY;
    ffPipe.position.set(0, 0, -0.35);
    pGrp.add(ffPipe);
    firePlenum.add(pGrp);

    if (options?.hasTray) {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.26), mats.mepTrayMat);
      tray.position.set(cx, ceilingY + 0.32, cz);
      tray.rotation.y = rotY;
      // Offset side cleanly
      tray.translateZ(0.48);
      lightingGroup.add(tray);
    }
  };

  // Helper to attach round flexible duct drop collar above a diffuser
  const addFlexDropCollar = (hvacPlenum: THREE.Group, mx: number, mz: number, ceilingY: number) => {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.32, 10),
      mats.mepFlexDuctMat
    );
    collar.position.set(toWorldX(mx), ceilingY + 0.24, toWorldZ(mz));
    hvacPlenum.add(collar);
  };

  // Helper to attach vertical sprinkler drop nipple
  const addSprinklerDropNipple = (firePlenum: THREE.Group, mx: number, mz: number, ceilingY: number) => {
    const drop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.24, 6),
      mats.sprinklerPipeMat
    );
    drop.position.set(toWorldX(mx), ceilingY + 0.12, toWorldZ(mz));
    firePlenum.add(drop);
  };

  // Collector for InstancedMesh ceiling & plenum fixtures
  const collector = new FixtureInstanceCollector();

  // Populate standard room grid of LED panels, Supply/Return diffusers, Sprinklers & Smoke Detectors
  const populateRectRoomCeilingFixtures = (
    zoneId: string,
    rx: number,
    rz: number,
    rw: number,
    rd: number,
    ceilingY: number,
    hvacPlenum: THREE.Group,
    firePlenum: THREE.Group,
    opts?: {
      isExposed?: boolean;
      skipLights?: boolean;
      lightStepX?: number;
      lightStepZ?: number;
    }
  ) => {
    const lxStep = opts?.lightStepX ?? 3.1;
    const lzStep = opts?.lightStepZ ?? 2.7;

    if (!opts?.skipLights) {
      const nx = Math.max(1, Math.floor((rw - 0.6) / lxStep));
      const nz = Math.max(1, Math.floor((rd - 0.6) / lzStep));
      for (let ix = 0; ix < nx; ix++) {
        const px = rx + ((ix + 0.5) * rw) / nx;
        for (let iz = 0; iz < nz; iz++) {
          const pz = rz + ((iz + 0.5) * rd) / nz;
          if (opts?.isExposed) {
            collector.addLinearBatten(zoneId, px, ceilingY - 0.25, pz, 0);
          } else {
            collector.addLedPanel(zoneId, px, ceilingY, pz, 0);
          }
        }
      }
    }

    // Supply (SAD) & Return (RAD) Air Diffusers
    const sxCount = Math.max(1, Math.floor(rw / 4.2));
    const szCount = Math.max(1, Math.floor(rd / 4.6));
    for (let ix = 0; ix < sxCount; ix++) {
      const sx = rx + ((ix + 0.5) * rw) / sxCount - Math.min(0.45, rw * 0.12);
      for (let iz = 0; iz < szCount; iz++) {
        const sz = rz + ((iz + 0.5) * rd) / szCount;
        collector.addSupplyDiffuser(zoneId, sx, ceilingY, sz);
        addFlexDropCollar(hvacPlenum, sx, sz, ceilingY);

        // Paired return grille offset across the bay for balanced air circulation
        const rxPos = Math.min(rx + rw - 0.45, sx + Math.min(1.4, rw * 0.34));
        const rzPos = Math.min(rz + rd - 0.45, sz + Math.min(0.9, rd * 0.22));
        if (rw >= 2.6 || rd >= 3.2) {
          collector.addReturnGrille(zoneId, rxPos, ceilingY, rzPos);
          addFlexDropCollar(hvacPlenum, rxPos, rzPos, ceilingY);
        }
      }
    }

    // Sprinkler heads (3.4m x 3.4m spacing) + Smoke Detectors (~4.5m spacing)
    const spXCount = Math.max(1, Math.floor(rw / 3.4));
    const spZCount = Math.max(1, Math.floor(rd / 3.4));
    for (let ix = 0; ix < spXCount; ix++) {
      const px = rx + ((ix + 0.5) * rw) / spXCount;
      for (let iz = 0; iz < spZCount; iz++) {
        const pz = rz + ((iz + 0.5) * rd) / spZCount;
        collector.addPendentSprinkler(zoneId, px, ceilingY, pz);
        addSprinklerDropNipple(firePlenum, px, pz, ceilingY);
        if (!opts?.isExposed) {
          collector.addUprightSprinkler(zoneId, px + 0.25, ceilingY + 0.28, pz);
        }
      }
    }

    const detX = Math.max(1, Math.floor(rw / 5.2));
    const detZ = Math.max(1, Math.floor(rd / 5.2));
    for (let ix = 0; ix < detX; ix++) {
      const dx = rx + ((ix + 0.5) * rw) / detX + Math.min(0.35, rw * 0.08);
      for (let iz = 0; iz < detZ; iz++) {
        const dz = rz + ((iz + 0.5) * rd) / detZ;
        collector.addSmokeDetector(zoneId, dx, ceilingY, dz);
      }
    }
  };

  // Build all 16 Zones with exact A-02 coordinates and full finish + MEP fidelity
  const buildZones = (zones: FloorZone[]) => {
    zones.forEach((zone) => {
      zoneMapById.set(zone.id, zone);
      const { x, z, w, d, shape, extraWingM } = zone.boundsM;
      const roomGroup = new THREE.Group();
      worldGroup.add(roomGroup);

      // Floor Material Texture
      let baseMap: THREE.Texture = textures.carpetGreyTex;
      if (zone.id === 'z-01' || zone.id === 'z-02' || zone.id === 'z-03' || zone.id === 'z-05') {
        baseMap = textures.esdTex;
      } else if (zone.id === 'z-10') {
        baseMap = textures.woodVinylTex;
      } else if (zone.id === 'z-11') {
        baseMap = textures.carpetBrownTex;
      }

      const finishedFloorMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: baseMap,
        roughness: zone.category === 'lab' ? 0.4 : 0.78,
        metalness: 0.04,
      });

      // Floor Geometry (L-shape ESD Lab, Curved SW Manager, or Rect)
      let floorGeo: THREE.BufferGeometry;
      if (shape === 'esd_l_wrap' && extraWingM) {
        const s = new THREE.Shape();
        const x0 = toWorldX(x);
        const z0 = toWorldZ(z);
        const x1 = toWorldX(x + w);
        const x2 = toWorldX(extraWingM.x + extraWingM.w);
        const z1 = toWorldZ(extraWingM.z + extraWingM.d);
        const z2 = toWorldZ(z + d);
        s.moveTo(x0, -z0);
        s.lineTo(x2, -z0);
        s.lineTo(x2, -z1);
        s.lineTo(x1, -z1);
        s.lineTo(x1, -z2);
        s.lineTo(x0, -z2);
        s.closePath();
        floorGeo = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
        floorGeo.rotateX(-Math.PI / 2);
      } else if (shape === 'curved_sw') {
        const s = new THREE.Shape();
        const x0 = toWorldX(x);
        const x1 = toWorldX(x + w);
        const z0 = toWorldZ(z);
        const z1 = toWorldZ(z + d);
        const r = 1.2;
        s.moveTo(x0, -z0);
        s.lineTo(x1, -z0);
        s.lineTo(x1, -z1);
        s.lineTo(x0 + r, -z1);
        s.absarc(x0 + r, -(z1 - r), r, -Math.PI / 2, Math.PI, true);
        s.closePath();
        floorGeo = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
        floorGeo.rotateX(-Math.PI / 2);
      } else {
        floorGeo = new THREE.BoxGeometry(w - 0.04, 0.03, d - 0.04);
      }

      const floorMesh = new THREE.Mesh(floorGeo, finishedFloorMat);
      if (shape === 'esd_l_wrap' || shape === 'curved_sw') {
        floorMesh.position.set(0, 0.002, 0);
      } else {
        floorMesh.position.set(toWorldX(x + w / 2), 0.015, toWorldZ(z + d / 2));
      }
      floorMesh.receiveShadow = !isSoftwareGl;
      floorMesh.userData = { zoneId: zone.id };
      roomGroup.add(floorMesh);
      clickableZoneMeshes.push(floorMesh);

      // Selection Highlight Border
      const borderPts =
        shape === 'esd_l_wrap' && extraWingM
          ? [
              new THREE.Vector3(toWorldX(x), 0.052, toWorldZ(z)),
              new THREE.Vector3(toWorldX(extraWingM.x + extraWingM.w), 0.052, toWorldZ(z)),
              new THREE.Vector3(
                toWorldX(extraWingM.x + extraWingM.w),
                0.052,
                toWorldZ(extraWingM.z + extraWingM.d)
              ),
              new THREE.Vector3(toWorldX(x + w), 0.052, toWorldZ(extraWingM.z + extraWingM.d)),
              new THREE.Vector3(toWorldX(x + w), 0.052, toWorldZ(z + d)),
              new THREE.Vector3(toWorldX(x), 0.052, toWorldZ(z + d)),
            ]
          : [
              new THREE.Vector3(toWorldX(x + 0.08), 0.052, toWorldZ(z + 0.08)),
              new THREE.Vector3(toWorldX(x + w - 0.08), 0.052, toWorldZ(z + 0.08)),
              new THREE.Vector3(toWorldX(x + w - 0.08), 0.052, toWorldZ(z + d - 0.08)),
              new THREE.Vector3(toWorldX(x + 0.08), 0.052, toWorldZ(z + d - 0.08)),
            ];
      const highlightLine = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(borderPts),
        new THREE.LineBasicMaterial({ color: 0x0098a1, transparent: true, opacity: 0 })
      );
      roomGroup.add(highlightLine);

      // Per-zone Sub-groups organized into the 3 Vertical Tiers
      // (phoenixFurnitureGroup holds Phoenix-supplied desks, chairs, relax seating & reception counter)
      const wallsGroup = new THREE.Group();
      const flooringDetailsGroup = new THREE.Group();
      const doorsGroup = new THREE.Group();
      const furnitureGroup = new THREE.Group();
      const phoenixFurnitureGroup = new THREE.Group();
      roomGroup.add(
        wallsGroup,
        flooringDetailsGroup,
        doorsGroup,
        furnitureGroup,
        phoenixFurnitureGroup
      );

      const ceilingGroup = new THREE.Group();
      const lightingGroup = new THREE.Group();
      ceilingTierGroup.add(ceilingGroup, lightingGroup);

      const hvacPlenumGroup = new THREE.Group();
      const firePlenumGroup = new THREE.Group();
      plenumTierGroup.add(hvacPlenumGroup, firePlenumGroup);

      const wx = toWorldX(x + w / 2);
      const wz = toWorldZ(z + d / 2);
      const ceilingY = zone.ceilingHeightMm / 1000;
      const partitionH = 2.95; // Full floor-to-slab partition height matching A-06.01..A-06.03

      // Zone-Specific Architectural Finishes, Doors, Glazing, Floor Trunking, Ceiling & Fixtures
      if (zone.id === 'z-16') {
        // Manager Office (True SW R1200 curved glass GD-05 + 15°-60°-15° mullions, executive desk, round table D1300)
        addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + d, partitionH, {
          castShadow: !isSoftwareGl,
        });
        addGlazingPartition(doorsGroup, mats, x, z, x, z + d - 1.2, partitionH, {
          mullionStepM: 1.2,
        });
        addCurvedGlazingArc(doorsGroup, mats, x + 1.2, z + d - 1.2, 1.2, partitionH, {
          panelAnglesDeg: [0, 15, 75, 90],
          frostedBand: true,
        });
        addGlazingPartition(doorsGroup, mats, x + 1.2, z + d, x + w, z + d, partitionH, {
          doorGaps: [{ centerM: 0.48, widthM: 0.9 }],
          mullionStepM: 1.2,
        });
        addDoorAssembly(doorsGroup, mats, 'GD_GLASS_SINGLE', x + 1.68, z + d, 0, {
          widthM: 0.9,
          heightM: 2.2,
        });
        addFrostedFinGP03(doorsGroup, mats, x + w, z + d + 0.23, Math.PI / 2, partitionH);

        addFloorTransitionStrip(flooringDetailsGroup, mats, x + 1.68, z + d, 0.9, 0);
        addFloorTrunkingRun(flooringDetailsGroup, mats, x + 0.3, z + 1.4, x + 2.4, z + 1.4, 0.1, false);

        // Phoenix-supplied loose furniture (Executive desk + chair + Round meeting table D1300 + 3 chairs)
        addExecutiveDeskGroup(phoenixFurnitureGroup, wx + 0.35, wz - 0.95, 1.8, 0.8);
        const mgrChair = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.95, 0.55), mats.chairFabricMat);
        mgrChair.position.set(wx + 0.35, 0.48, wz - 1.55);
        const roundTbl = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.05, 18), mats.deskTopMat);
        roundTbl.position.set(wx - 0.15, 0.74, wz + 0.95);
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.32, 0.72, 12), mats.darkMetalMat);
        ped.position.set(wx - 0.15, 0.36, wz + 0.95);
        phoenixFurnitureGroup.add(mgrChair, roundTbl, ped);
        for (let c = 0; c < 3; c++) {
          const ang = (c * Math.PI * 2) / 3 + 0.4;
          const ch = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.82, 0.44), mats.chairFabricMat);
          ch.position.set(wx - 0.15 + Math.cos(ang) * 0.92, 0.42, wz + 0.95 + Math.sin(ang) * 0.92);
          phoenixFurnitureGroup.add(ch);
        }

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          skipLights: true,
        });
        collector.addLedPanel(zone.id, x + 1.9, ceilingY, z + 1.5);
        collector.addDownlight(zone.id, x + 1.0, ceilingY, z + 3.4);
        collector.addDownlight(zone.id, x + 2.7, ceilingY, z + 3.4);
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, x + 0.4, z + 2.2, x + w - 0.3, z + 2.2, ceilingY);
      } else if (zone.id === 'z-15') {
        // Guest Office (Tca East wall, GD-04 glazing + swing door + GP-03 frosted fin)
        addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + d, partitionH, {
          castShadow: !isSoftwareGl,
        });
        addGlazingPartition(doorsGroup, mats, x, z + d, x + w, z + d, partitionH, {
          doorGaps: [{ centerM: 0.85, widthM: 0.9 }],
          mullionStepM: 1.1,
        });
        addDoorAssembly(doorsGroup, mats, 'GD_GLASS_SINGLE', x + 0.85, z + d, 0, {
          widthM: 0.9,
          heightM: 2.2,
        });
        addFrostedFinGP03(doorsGroup, mats, x + w, z + d + 0.23, Math.PI / 2, partitionH);
        addFloorTransitionStrip(flooringDetailsGroup, mats, x + 0.85, z + d, 0.9, 0);

        // Phoenix-supplied desks + chairs + D1300 round table
        addExecutiveDeskGroup(phoenixFurnitureGroup, wx - 1.05, wz - 0.9, 1.4, 0.7);
        addExecutiveDeskGroup(phoenixFurnitureGroup, wx + 1.05, wz - 0.9, 1.4, 0.7);
        for (const cxOff of [-1.05, 1.05]) {
          const ch = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 0.46), mats.chairFabricMat);
          ch.position.set(wx + cxOff, 0.44, wz - 1.5);
          phoenixFurnitureGroup.add(ch);
        }
        const rt = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.05, 16), mats.deskTopMat);
        rt.position.set(wx, 0.74, wz + 1.0);
        const rtPed = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.28, 0.72, 12), mats.darkMetalMat);
        rtPed.position.set(wx, 0.36, wz + 1.0);
        phoenixFurnitureGroup.add(rt, rtPed);

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          lightStepX: 2.0,
          lightStepZ: 2.2,
        });
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, x + 0.3, z + 2.2, x + w - 0.3, z + 2.2, ceilingY);
      } else if (zone.id === 'z-10') {
        // Pantry (F03 wood vinyl, PDF Page 3 built-in TỦ PANTRY w/ sintered stone & side-by-side fridge, GD-03 glass + GP-03)
        addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + d, partitionH, {
          castShadow: !isSoftwareGl,
        });
        addGlazingPartition(doorsGroup, mats, x, z + d, x + w, z + d, partitionH, {
          doorGaps: [{ centerM: 1.3, widthM: 0.9 }],
          mullionStepM: 1.2,
        });
        addDoorAssembly(doorsGroup, mats, 'GD_GLASS_SINGLE', x + 1.3, z + d, 0, {
          widthM: 0.9,
          heightM: 2.2,
        });
        addFrostedFinGP03(doorsGroup, mats, x + w, z + d + 0.23, Math.PI / 2, partitionH);
        addFloorTransitionStrip(flooringDetailsGroup, mats, x + 1.3, z + d, 0.9, 0);
        addCeilingAccessHatch(ceilingGroup, mats, x + 4.8, z + 1.4, ceilingY);

        // Built-in Tủ Pantry along East wall per A-02 & PDF Page 3 (contractor fit-out)
        buildPantryCabinetUnit(furnitureGroup, mats, x + w - 0.38, z + 2.25, -Math.PI / 2);

        // Phoenix-supplied Pantry dining tables + chairs
        addConferenceTable(phoenixFurnitureGroup, wx - 1.15, wz - 0.75, 1.45, 0.8, 4);
        addConferenceTable(phoenixFurnitureGroup, wx - 1.15, wz + 0.95, 1.45, 0.8, 4);

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          lightStepX: 2.2,
          lightStepZ: 2.2,
        });
        collector.addDownlight(zone.id, x + 2.0, ceilingY, z + 0.7);
        collector.addDownlight(zone.id, x + 4.0, ceilingY, z + 0.7);
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, x + 0.3, z + 2.4, x + w - 0.3, z + 2.4, ceilingY);
      } else if (zone.id === 'z-14') {
        // Meeting 2 (Tca wall, GD-02 glazing + door, 6-seat conf table + 65" TV + floor trunking)
        addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + 5.27, partitionH, {
          castShadow: !isSoftwareGl,
        });
        addGlazingPartition(doorsGroup, mats, x, z + d, x + w, z + d, partitionH, {
          doorGaps: [{ centerM: 2.85, widthM: 0.9 }],
          mullionStepM: 1.25,
        });
        addDoorAssembly(doorsGroup, mats, 'GD_GLASS_SINGLE', x + 2.85, z + d, 0, {
          widthM: 0.9,
          heightM: 2.2,
        });
        addFrostedFinGP03(doorsGroup, mats, x + w, z + d + 0.23, Math.PI / 2, partitionH);
        addFloorTransitionStrip(flooringDetailsGroup, mats, x + 2.85, z + d, 0.9, 0);
        addFloorTrunkingRun(flooringDetailsGroup, mats, x + w / 2, z + 0.4, x + w / 2, z + 2.4, 0.1, true);

        addConferenceTable(phoenixFurnitureGroup, wx, wz, 1.2, 2.4, 6);
        addWallDisplayGroup(furnitureGroup, wx, 1.55, toWorldZ(z + 0.18), 1.5, 0.85);

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          lightStepX: 2.0,
          lightStepZ: 2.1,
        });
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, x + 0.3, z + 2.3, x + w - 0.3, z + 2.3, ceilingY);
      } else if (zone.id === 'z-13') {
        // Meeting 1 (WD-01 5-panel melamine operable wall, GD-01/GD-01' glazing w/ 2 doors, 2 symmetrical cabinets, 2 conf tables)
        addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + d, partitionH, {
          castShadow: !isSoftwareGl,
        });
        addGlazingPartition(doorsGroup, mats, x, z + d, x + w, z + d, partitionH, {
          doorGaps: [
            { centerM: 1.9, widthM: 0.92 },
            { centerM: 8.85, widthM: 0.92 },
          ],
          mullionStepM: 1.2,
        });
        addDoorAssembly(doorsGroup, mats, 'GD_GLASS_SINGLE', x + 1.9, z + d, 0, {
          widthM: 0.9,
          heightM: 2.2,
        });
        addDoorAssembly(doorsGroup, mats, 'GD_GLASS_SINGLE', x + 8.85, z + d, 0, {
          widthM: 0.9,
          heightM: 2.2,
        });
        addFloorTransitionStrip(flooringDetailsGroup, mats, x + 1.9, z + d, 0.92, 0);
        addFloorTransitionStrip(flooringDetailsGroup, mats, x + 8.85, z + d, 0.92, 0);

        addFloorTrunkingRun(flooringDetailsGroup, mats, x + 2.7, z + 0.4, x + 2.7, z + 2.8, 0.1, true);
        addFloorTrunkingRun(flooringDetailsGroup, mats, x + 8.3, z + 0.4, x + 8.3, z + 2.8, 0.1, true);

        // PDF Page 6: VÁCH NGĂN DI ĐỘNG WD-01 (5266 x 2800mm, 5 beige melamine panels w/ black seams)
        buildOperablePartitionWD01(doorsGroup, mats, 37.9, 2.635, 5.266, ceilingY);

        // PDF Page 2: 2 Symmetrical Meeting Room Melamine Cabinets ("Tủ phòng họp: 2 cái đối xứng")
        buildMeetingSymmetricalCabinet(furnitureGroup, mats, 36.8, 4.92, 0);
        buildMeetingSymmetricalCabinet(furnitureGroup, mats, 39.0, 4.92, 0);

        // Phoenix-supplied Conference Tables & Chairs
        addConferenceTable(phoenixFurnitureGroup, toWorldX(x + 2.7), wz, 3.0, 1.2, 8);
        addConferenceTable(phoenixFurnitureGroup, toWorldX(x + 8.3), wz, 3.0, 1.2, 8);

        // Wall 75" Displays (Contractor AV)
        addWallDisplayGroup(furnitureGroup, toWorldX(x + 2.7), 1.55, toWorldZ(z + 0.2), 1.7, 0.95);
        addWallDisplayGroup(furnitureGroup, toWorldX(x + 8.3), 1.55, toWorldZ(z + 0.2), 1.7, 0.95);
        addCeilingAccessHatch(ceilingGroup, mats, x + 5.4, z + 0.9, ceilingY);

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          lightStepX: 2.6,
          lightStepZ: 2.3,
        });
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, x + 0.6, z + 2.6, x + w - 0.6, z + 2.6, ceilingY, {
          hasTray: true,
        });
      } else if (zone.id === 'z-08') {
        // Entrance - Waiting Room: FD-01 full 10.8m EI60 steel screen, PDF Page 1 Trần Gỗ C05, Page 4 Vách Trang Trí Màn Hình
        addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + d, partitionH, {
          castShadow: !isSoftwareGl,
        });
        addFireScreenFD01(doorsGroup, mats, 32.6, 43.4, z + d, partitionH);
        addDoorAssembly(doorsGroup, mats, 'FD01_EI60', 38.0, z + d, 0, {
          widthM: 1.8,
          heightM: 2.4,
          accessControl: true,
        });
        addFloorTransitionStrip(flooringDetailsGroup, mats, 38.0, z + d, 1.9, 0);
        addExitOrEmergencyFixture(globalCeilingExitGroup, mats, 'exit', 38.0, z + d - 0.2, 2.65, 0);
        addExitOrEmergencyFixture(globalCeilingExitGroup, mats, 'emergency', 34.8, z + d - 0.25, 2.75, 0);

        // PDF Page 4: VÁCH TRANG TRÍ MÀN HÌNH (East wall facing Reception/Waiting)
        buildFeatureScreenWall(furnitureGroup, mats, x + w - 0.14, z + d / 2, -Math.PI / 2);

        // PDF Page 1: TRẦN GỖ C05 (3.4m x 3.9m CNC D40 9-module grid + CT6/CT7 LED)
        buildWoodenPerforatedCeilingC05(ceilingGroup, lightingGroup, mats, 38.0, 7.25, ceilingY);

        // Phoenix-supplied Reception Desk ("Quầy lễ tân" 2400x600) + L-Sofa & Relax seating
        const recGrp = new THREE.Group();
        const recBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.05, 0.62), mats.matteWhiteAluMat);
        recBody.position.y = 0.525;
        const recTop = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.05, 0.68), mats.melamineBeigeMat);
        recTop.position.y = 1.075;
        const recAccent = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 0.65), mats.wallAccentTealMat);
        recAccent.position.y = 0.82;
        recGrp.add(recBody, recTop, recAccent);
        recGrp.position.set(toWorldX(37.9), 0, toWorldZ(6.35));

        const sofaGrp = new THREE.Group();
        const sofaMain = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.42, 0.85), mats.wallAccentTealMat);
        sofaMain.position.set(0, 0.21, 0);
        const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.78, 0.18), mats.wallAccentTealMat);
        sofaBack.position.set(0, 0.39, -0.34);
        const sofaReturn = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 2.0), mats.wallAccentTealMat);
        sofaReturn.position.set(-0.98, 0.21, 0.58);
        const waitTable = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.65), mats.melamineBeigeMat);
        waitTable.position.set(0.35, 0.42, 0.85);
        const waitLeg = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.4, 0.45), mats.darkMetalMat);
        waitLeg.position.set(0.35, 0.2, 0.85);
        sofaGrp.add(sofaMain, sofaBack, sofaReturn, waitTable, waitLeg);
        sofaGrp.position.set(toWorldX(34.8), 0, toWorldZ(6.9));

        phoenixFurnitureGroup.add(recGrp, sofaGrp);

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          skipLights: true,
        });
        for (const dxOff of [-4.2, -1.5, 1.5, 4.2]) {
          collector.addDownlight(zone.id, x + w / 2 + dxOff, ceilingY, z + 0.75);
          collector.addDownlight(zone.id, x + w / 2 + dxOff, ceilingY, z + d - 0.75);
        }
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, x + 0.6, z + 2.0, x + w - 0.6, z + 2.0, ceilingY, {
          hasTray: true,
        });
      } else if (zone.id === 'z-12') {
        // Open Office: Fixed GP-02 glass (10.45m, 9 panels), 2 PDF Page 5 Phone Booths, 4 Workstation Pods (Phoenix)
        addGlazingPartition(doorsGroup, mats, x, z + d, x + 10.45, z + d, partitionH, {
          mullionStepM: 1.16,
        });
        addFinishedWallSegment(wallsGroup, mats, 10.45, z + d, 12.3, z + d, partitionH, {
          castShadow: !isSoftwareGl,
        });

        // Floor trunking network
        addFloorTrunkingRun(flooringDetailsGroup, mats, 6.3, 1.2, 6.3, 12.6, 0.15, true);
        addFloorTrunkingRun(flooringDetailsGroup, mats, 2.2, 3.5, 10.4, 3.5, 0.1, true);
        addFloorTrunkingRun(flooringDetailsGroup, mats, 2.2, 9.2, 10.4, 9.2, 0.1, true);
        addFloorTransitionStrip(flooringDetailsGroup, mats, 12.3, 6.4, 2.6, Math.PI / 2);

        // Phoenix-supplied 4 Workstation Pods (16 desks + chairs + monitors)
        for (const px of [4.2, 9.0]) {
          for (const pz of [3.5, 9.2]) {
            addWorkstationPod(phoenixFurnitureGroup, toWorldX(px), toWorldZ(pz));
            collector.addLinearBatten(zone.id, px - 0.75, ceilingY - 0.35, pz, 0);
            collector.addLinearBatten(zone.id, px + 0.75, ceilingY - 0.35, pz, 0);
          }
        }

        // PDF Page 5: PHONE BOOTH: 2 CÁI along West glazing wall Y1 (x=0.62, z=3.5 & z=9.2)
        buildAcousticPhoneBooth(furnitureGroup, mats, 0.62, 3.5, Math.PI / 2);
        buildAcousticPhoneBooth(furnitureGroup, mats, 0.62, 9.2, Math.PI / 2);

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          isExposed: true,
          skipLights: true,
        });
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, 2.2, 3.5, 11.8, 3.5, ceilingY, {
          hasTray: true,
        });
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, 2.2, 9.2, 11.8, 9.2, ceilingY, {
          hasTray: true,
        });
      } else if (zone.id === 'z-11') {
        // Huddle Zone / Event: PDF Page 2 VÁCH ỐP HUDDLE + LOGO + SLOGAN 1/2, GP-01 7.25m Fixed Glass, Relax seating
        addFinishedWallSegment(wallsGroup, mats, x + w, z + 2.0, x + w, z + d, partitionH, {
          castShadow: !isSoftwareGl,
        });
        // PDF Page 2: Vách ốp MDF melamine Huddle corner + backlit Logo + Slogans
        buildHuddleWallCladding(wallsGroup, mats, x + w - 0.08, 9.3, partitionH);

        // GP-01 Fixed 6-Panel Glass Partition separating Huddle from Open ESD Lab (7250 x 2950mm)
        addGlazingPartition(doorsGroup, mats, 15.55, z + d, 22.8, z + d, partitionH, {
          mullionStepM: 1.208,
        });
        addFloorTransitionStrip(flooringDetailsGroup, mats, x + w / 2, z, 2.2, 0);

        // Phoenix-supplied Relax & Huddle Seating ("Ghế relax") + arcade/foosball lounge items
        const loungeRing = new THREE.Mesh(
          new THREE.TorusGeometry(1.15, 0.34, 10, 24),
          mats.wallAccentTealMat
        );
        loungeRing.rotation.x = Math.PI / 2;
        loungeRing.position.set(wx - 0.4, 0.34, wz + 0.3);

        // Relax pouf / armchairs around Huddle Zone
        for (const [rx, rz] of [
          [wx - 2.3, wz - 0.6],
          [wx - 2.3, wz + 1.1],
        ]) {
          const relaxChair = new THREE.Mesh(
            new THREE.CylinderGeometry(0.42, 0.45, 0.42, 16),
            mats.melamineBeigeMat
          );
          relaxChair.position.set(rx, 0.21, rz);
          phoenixFurnitureGroup.add(relaxChair);
        }

        const gameCabGrp = new THREE.Group();
        const cabBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.15, 1.1), mats.darkMetalMat);
        cabBase.position.y = 0.575;
        const cabTop = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.72, 1.05), mats.wallAccentTealMat);
        cabTop.position.set(-0.04, 1.48, 0);
        const cabScreen = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.78), mats.screenMat);
        cabScreen.position.set(-0.37, 1.44, 0);
        gameCabGrp.add(cabBase, cabTop, cabScreen);
        gameCabGrp.position.set(toWorldX(x + w - 0.75), 0, wz - 0.5);

        const foosballGrp = new THREE.Group();
        const fbBody = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 0.68), mats.woodMat);
        fbBody.position.y = 0.78;
        const fbPitch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.58), mats.wallAccentTealMat);
        fbPitch.position.y = 0.93;
        const fbLegs = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.66, 0.55), mats.darkMetalMat);
        fbLegs.position.y = 0.33;
        foosballGrp.add(fbBody, fbPitch, fbLegs);
        foosballGrp.position.set(toWorldX(x + w - 0.95), 0, wz + 1.75);
        phoenixFurnitureGroup.add(loungeRing, gameCabGrp, foosballGrp);

        // Circular coffered ceiling CT5 (R1.35m) + warm cove glow
        const ct5Ring = new THREE.Mesh(
          new THREE.CylinderGeometry(1.38, 1.38, 0.14, 28, 1, true),
          mats.wallDrywallMat
        );
        ct5Ring.position.set(wx - 0.4, ceilingY - 0.1, wz);
        const ct5Glow = new THREE.Mesh(
          new THREE.TorusGeometry(1.35, 0.045, 8, 28),
          mats.ledGlowMat
        );
        ct5Glow.rotation.x = Math.PI / 2;
        ct5Glow.position.set(wx - 0.4, ceilingY - 0.04, wz);
        ceilingGroup.add(ct5Ring);
        lightingGroup.add(ct5Glow);

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          skipLights: true,
        });
        for (const ox of [-2.3, 0, 2.3]) {
          for (const oz of [-2.0, 2.0]) {
            collector.addDownlight(zone.id, x + w / 2 + ox, ceilingY, z + d / 2 + oz);
          }
        }
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, x + 0.6, z + 3.2, x + w - 0.6, z + 3.2, ceilingY);
      } else if (zone.id === 'z-01') {
        // Open ESD Lab (EPA): GD-07 3.0m auto slide portal, ESD Entry walls, EMC AD-02 opening, copper grounding, ESD benches
        addFinishedWallSegment(wallsGroup, mats, 13.65, 19.3, 22.8, 19.3, partitionH, {
          castShadow: !isSoftwareGl,
          openings: [{ offsetM: 4.85, widthM: 1.85, sillM: 0, headM: 2.25 }], // AD-02 opening into EMC Lab
        });
        // North wall at z=13.8 from x=12.3 to 15.55 housing GD-07 3.0m Automatic Sliding Door
        addFinishedWallSegment(wallsGroup, mats, 12.3, 13.8, 15.55, 13.8, partitionH, {
          mat: mats.wallAccentTealMat,
          castShadow: !isSoftwareGl,
          openings: [{ offsetM: 1.65, widthM: 3.0, sillM: 0, headM: 2.5 }],
        });
        // ESD Entry Zone enclosure walls (12.3, 13.8..16.3 & 12.3..15.55, 16.3) per A-03
        addFinishedWallSegment(wallsGroup, mats, 12.3, 13.8, 12.3, 16.3, partitionH, {
          castShadow: !isSoftwareGl,
        });
        addFinishedWallSegment(wallsGroup, mats, 12.3, 16.3, 15.55, 16.3, partitionH, {
          castShadow: !isSoftwareGl,
          openings: [{ offsetM: 1.6, widthM: 1.4, sillM: 0, headM: 2.35 }],
        });
        addDoorAssembly(doorsGroup, mats, 'GD07_AUTO_SLIDE', 13.95, 13.8, 0, {
          widthM: 2.95,
          heightM: 2.5,
          accessControl: true,
        });
        addFloorTransitionStrip(flooringDetailsGroup, mats, 13.95, 13.8, 3.0, 0);
        addExitOrEmergencyFixture(globalCeilingExitGroup, mats, 'exit', 13.95, 14.1, 2.62, 0);

        addEsdCopperPerimeter(flooringDetailsGroup, mats, [
          [0.18, 14.0, 12.2, 14.0],
          [0.18, 14.0, 0.18, 28.0],
          [0.18, 28.0, 13.5, 28.0],
        ]);
        addFloorTrunkingRun(flooringDetailsGroup, mats, 1.5, 27.2, 12.2, 27.2, 0.15, true);
        addFloorTrunkingRun(flooringDetailsGroup, mats, 3.5, 16.0, 3.5, 24.5, 0.1, false);
        addFloorTrunkingRun(flooringDetailsGroup, mats, 7.2, 16.0, 7.2, 24.5, 0.1, false);
        addFloorTrunkingRun(flooringDetailsGroup, mats, 10.8, 16.0, 10.8, 24.5, 0.1, false);

        addEsdBenchRow(furnitureGroup, toWorldX(3.5), toWorldZ(20.2), 6.2);
        addEsdBenchRow(furnitureGroup, toWorldX(7.2), toWorldZ(20.2), 6.2);
        addEsdBenchRow(furnitureGroup, toWorldX(10.8), toWorldZ(20.2), 6.2);
        for (let i = 0; i < 4; i++) {
          addEquipmentRackGroup(furnitureGroup, toWorldX(2.4 + i * 2.9), toWorldZ(27.2), 2.1, 0.95, 0.9);
        }
        addEsdBenchRow(furnitureGroup, toWorldX(18.5), toWorldZ(17.8), 1.0);
        for (const fx of [17.7, 19.3]) {
          const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 1.15, 12), mats.mepDuctMat);
          hood.position.set(toWorldX(fx), 1.88, toWorldZ(17.8));
          furnitureGroup.add(hood);
          const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.95, 10), mats.mepDuctMat);
          riser.position.set(toWorldX(fx), ceilingY + 0.15, toWorldZ(17.8));
          hvacPlenumGroup.add(riser);
        }

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          lightStepX: 2.9,
          lightStepZ: 2.6,
        });
        if (extraWingM) {
          populateRectRoomCeilingFixtures(
            zone.id,
            extraWingM.x,
            extraWingM.z,
            extraWingM.w,
            extraWingM.d,
            ceilingY,
            hvacPlenumGroup,
            firePlenumGroup,
            { lightStepX: 2.8, lightStepZ: 2.5 }
          );
          addCeilingAccessHatch(ceilingGroup, mats, 18.2, 15.8, ceilingY);
          addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, 14.5, 16.5, 22.0, 16.5, ceilingY, {
            hasTray: true,
          });
        }
        addCeilingAccessHatch(ceilingGroup, mats, 6.8, 16.2, ceilingY);
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, 2.0, 17.5, 12.5, 17.5, ceilingY, {
          hasTray: true,
        });
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, 2.0, 23.5, 12.5, 23.5, ceilingY, {
          hasTray: true,
        });
      } else if (zone.id === 'z-02') {
        // MEC - Power NV (EMC Lab): West Ttc wall with 2 GP-04 observation windows, AD-02 double door at x=18.5
        addFinishedWallSegment(wallsGroup, mats, x, z, x, z + d, partitionH, {
          castShadow: !isSoftwareGl,
          openings: [
            { offsetM: 2.6, widthM: 2.0, sillM: 1.0, headM: 2.2 },
            { offsetM: 6.2, widthM: 2.0, sillM: 1.0, headM: 2.2 },
          ],
        });
        addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + d, partitionH, {
          castShadow: !isSoftwareGl,
          openings: [
            { offsetM: 1.45, widthM: 0.95, sillM: 0, headM: 2.2 }, // AD-01 into Waste
            { offsetM: 2.9, widthM: 0.95, sillM: 0, headM: 2.2 },  // AD-01 into Storage Lab
          ],
        });
        addObservationWindow(doorsGroup, mats, x, 21.9, Math.PI / 2, 2.0, 1.2, 1.0);
        addObservationWindow(doorsGroup, mats, x, 25.5, Math.PI / 2, 2.0, 1.2, 1.0);
        addDoorAssembly(doorsGroup, mats, 'AD02_DOUBLE', 18.5, z, 0, {
          widthM: 1.8,
          heightM: 2.2,
          accessControl: true,
        });
        addEsdCopperPerimeter(flooringDetailsGroup, mats, [
          [x + 0.2, z + 0.2, x + w - 0.2, z + 0.2],
          [x + 0.2, z + 0.2, x + 0.2, z + d - 0.2],
          [x + w - 0.2, z + 0.2, x + w - 0.2, z + d - 0.2],
        ]);

        addEquipmentRackGroup(furnitureGroup, wx + 1.5, wz, 1.1, 2.0, 2.4);
        addExecutiveDeskGroup(furnitureGroup, wx - 0.9, wz + 1.2, 2.2, 1.0);

        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          lightStepX: 2.8,
          lightStepZ: 2.5,
        });
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, x + 0.8, wz + CENTER_Z, x + w - 0.8, wz + CENTER_Z, ceilingY, {
          hasTray: true,
        });
      } else if (zone.id === 'z-05') {
        // IT UPS: 42U Rack + UPS 3kVA + AD-01 Access Control Door + 2 dedicated split IDUs + EAF-6F-04
        addFinishedWallSegment(wallsGroup, mats, x, z, x + w, z, partitionH, {
          openings: [{ offsetM: w / 2, widthM: 0.92, sillM: 0, headM: 2.2 }],
        });
        addFinishedWallSegment(wallsGroup, mats, x, z + d, x + w, z + d, partitionH);
        addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + d, partitionH);
        addFinishedWallSegment(wallsGroup, mats, x, z, x, z + d, partitionH);
        addDoorAssembly(doorsGroup, mats, 'AD01_SINGLE', x + w / 2, z, 0, {
          accessControl: true,
          widthM: 0.9,
        });
        addFloorTransitionStrip(flooringDetailsGroup, mats, x + w / 2, z, 0.9, 0);

        for (const idx of [-0.55, 0.55]) {
          const idu = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.28, 0.24), mats.diffuserFrameMat);
          idu.position.set(wx + idx, 2.38, toWorldZ(z + d - 0.18));
          hvacPlenumGroup.add(idu);
        }

        addEquipmentRackGroup(furnitureGroup, wx - 0.3, wz - 0.2, 0.8, 2.1, 1.0);
        addEquipmentRackGroup(furnitureGroup, wx + 0.55, wz - 0.2, 0.55, 1.3, 0.75);
        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup);
      } else if (zone.id === 'z-09' || zone.id === 'z-06' || zone.id === 'z-04' || zone.id === 'z-03') {
        // Support & Storage rooms (Print GD-06 L-glass, Office Storage, Waste Room, Lab Storage)
        if (zone.id === 'z-09') {
          // GD-06 L-shaped frameless glass partition (1.2m North + 2.4m West = 3.6m)
          addGlazingPartition(doorsGroup, mats, x, z, x + w, z, partitionH, {
            doorGaps: [{ centerM: w / 2, widthM: 0.9 }],
            mullionStepM: 1.2,
          });
          addGlazingPartition(doorsGroup, mats, x, z, x, z + d, partitionH, {
            mullionStepM: 1.2,
          });
          addDoorAssembly(doorsGroup, mats, 'GD_GLASS_SINGLE', x + w / 2, z, 0, {
            widthM: 0.9,
            heightM: 2.2,
          });
          addFinishedWallSegment(wallsGroup, mats, x, z + d, x + w, z + d, partitionH);
        } else if (zone.id === 'z-03') {
          addFinishedWallSegment(wallsGroup, mats, x, z, x + w, z, partitionH);
          addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + d, partitionH);
          addDoorAssembly(doorsGroup, mats, 'AD01_SINGLE', x, z + 0.9, Math.PI / 2, { widthM: 0.9 });
        } else {
          addFinishedWallSegment(wallsGroup, mats, x, z, x + w, z, partitionH, {
            openings: [{ offsetM: w / 2, widthM: 0.92, sillM: 0, headM: 2.2 }],
          });
          addFinishedWallSegment(wallsGroup, mats, x, z + d, x + w, z + d, partitionH);
          addFinishedWallSegment(wallsGroup, mats, x + w, z, x + w, z + d, partitionH);
          addDoorAssembly(doorsGroup, mats, 'AD01_SINGLE', x + w / 2, z, 0, { widthM: 0.9 });
          if (zone.id === 'z-04') {
            addDoorAssembly(doorsGroup, mats, 'AD01_SINGLE', x, z + 1.45, Math.PI / 2, { widthM: 0.9 });
          }
        }

        const eaf = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 0.45), mats.returnLouverMat);
        eaf.position.set(wx, ceilingY + 0.25, wz);
        hvacPlenumGroup.add(eaf);

        addStorageRackGroup(
          furnitureGroup,
          wx,
          wz,
          Math.max(0.6, w * 0.55),
          Math.max(0.55, d * 0.55),
          1.85
        );
        populateRectRoomCeilingFixtures(zone.id, x, z, w, d, ceilingY, hvacPlenumGroup, firePlenumGroup, {
          lightStepX: 2.4,
          lightStepZ: 2.4,
        });
      } else if (zone.id === 'z-07') {
        // Circulation (Hành lang)
        addCeilingAccessHatch(ceilingGroup, mats, 13.6, 5.7, ceilingY);
        addCeilingAccessHatch(ceilingGroup, mats, 21.5, 5.7, ceilingY);
        addCeilingAccessHatch(ceilingGroup, mats, 29.0, 5.7, ceilingY);
        addExitOrEmergencyFixture(globalCeilingExitGroup, mats, 'exit', 13.5, 13.4, 2.65, 0);
        addExitOrEmergencyFixture(globalCeilingExitGroup, mats, 'exit', 23.5, 5.6, 2.65, Math.PI / 2);
        addExitOrEmergencyFixture(globalCeilingExitGroup, mats, 'emergency', 13.5, 6.0, 2.75, 0);
        addExitOrEmergencyFixture(globalCeilingExitGroup, mats, 'emergency', 27.5, 5.8, 2.75, Math.PI / 2);

        for (const cx of [16.5, 20.5, 24.5, 28.5, 31.8]) {
          collector.addLinearBatten(zone.id, cx, ceilingY - 0.04, 5.75, 0);
          collector.addSupplyDiffuser(zone.id, cx - 0.8, ceilingY, 5.75);
          collector.addPendentSprinkler(zone.id, cx + 0.8, ceilingY, 5.75);
          collector.addSmokeDetector(zone.id, cx, ceilingY, 5.4);
          addSprinklerDropNipple(firePlenumGroup, cx + 0.8, 5.75, ceilingY);
          addFlexDropCollar(hvacPlenumGroup, cx - 0.8, 5.75, ceilingY);
        }
        for (const cz of [2.5, 6.5, 10.5]) {
          collector.addLinearBatten(zone.id, 13.55, ceilingY - 0.04, cz, Math.PI / 2);
          collector.addSupplyDiffuser(zone.id, 13.55, ceilingY, cz - 0.8);
          collector.addPendentSprinkler(zone.id, 13.55, ceilingY, cz + 0.8);
          collector.addSmokeDetector(zone.id, 13.55, ceilingY, cz);
        }

        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, 13.5, 5.75, 36.5, 5.75, ceilingY, {
          ductW: 0.56,
          ductH: 0.28,
          hasTray: true,
        });
        addOverheadMepRuns(hvacPlenumGroup, firePlenumGroup, lightingGroup, 13.55, 1.5, 13.55, 13.6, ceilingY, {
          ductW: 0.48,
          ductH: 0.26,
          hasTray: true,
        });
      }

      // Suspended Gypsum Ceiling Panels with perimeter trim for all closed-ceiling rooms (excluding open soffit z-12)
      if (zone.id !== 'z-12') {
        if (shape === 'esd_l_wrap' && extraWingM) {
          const mainCeil = new THREE.Mesh(
            new THREE.BoxGeometry(w - 0.2, 0.05, d - 0.2),
            mats.gypsumCeilingMat
          );
          mainCeil.position.set(toWorldX(x + w / 2), ceilingY + 0.035, toWorldZ(z + d / 2));
          const wingCeil = new THREE.Mesh(
            new THREE.BoxGeometry(extraWingM.w - 0.2, 0.05, extraWingM.d - 0.2),
            mats.gypsumCeilingMat
          );
          wingCeil.position.set(
            toWorldX(extraWingM.x + extraWingM.w / 2),
            ceilingY + 0.035,
            toWorldZ(extraWingM.z + extraWingM.d / 2)
          );
          ceilingGroup.add(mainCeil, wingCeil);
        } else if (zone.id === 'z-07') {
          const corrH = new THREE.Mesh(
            new THREE.BoxGeometry(17.5, 0.045, 1.85),
            mats.gypsumCeilingMat
          );
          corrH.position.set(toWorldX(23.5), ceilingY + 0.035, toWorldZ(5.75));
          const corrV = new THREE.Mesh(
            new THREE.BoxGeometry(2.35, 0.045, 13.5),
            mats.gypsumCeilingMat
          );
          corrV.position.set(toWorldX(13.55), ceilingY + 0.035, toWorldZ(6.85));
          ceilingGroup.add(corrH, corrV);
        } else {
          const ceilMesh = new THREE.Mesh(
            new THREE.BoxGeometry(Math.max(0.8, w - 0.16), 0.05, Math.max(0.8, d - 0.16)),
            mats.gypsumCeilingMat
          );
          ceilMesh.position.set(wx, ceilingY + 0.035, wz);
          ceilingGroup.add(ceilMesh);
        }
      }

      const handle: ZoneVisualHandle = {
        zone,
        floorMesh,
        finishedFloorMat,
        highlightLine,
        wallsGroup,
        flooringDetailsGroup,
        doorsGroup,
        ceilingGroup,
        lightingGroup,
        hvacPlenumGroup,
        firePlenumGroup,
        furnitureGroup,
        phoenixFurnitureGroup,
        focusCenter: new THREE.Vector3(wx, 1.1, wz),
        focusDistance: Math.max(6.8, Math.min(20, Math.hypot(w, d) * 1.12)),
      };
      zoneHandles.set(zone.id, handle);
    });
  };

  buildZones(initialZones);

  // Build all global InstancedMesh ceiling & plenum fixture batches
  const instanced = buildAllInstancedFixtures(collector, mats, {
    lightingCeilingGroup: instLightingCeilingGroup,
    lightingPlenumGroup: instLightingPlenumGroup,
    hvacCeilingGroup: instHvacCeilingGroup,
    fireCeilingGroup: instFireCeilingGroup,
    firePlenumGroup: instFirePlenumGroup,
  });

  // Photo Pin Beacons
  const pinRealMat = new THREE.MeshStandardMaterial({
    color: 0x059669,
    emissive: 0x047857,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.25,
  });
  const pinSampleMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    emissive: 0x0369a1,
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.25,
  });

  const buildPhotoBeacons = (pins: PinnedSitePhoto[]) => {
    pinsGroup.clear();
    clickablePinMeshes.length = 0;

    for (const pin of pins) {
      const isReal = !pin.photo.isPlaceholder && Boolean(pin.photo.url);
      const beacon = new THREE.Group();
      const headMat = isReal ? pinRealMat : pinSampleMat;

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.04, 16), mats.darkMetalMat);
      base.position.y = 0.04;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 8), mats.darkMetalMat);
      pole.position.y = 0.96;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.18), headMat);
      head.position.y = 1.98;
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 12), mats.deskTopMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 1.98, 0.11);

      head.userData = { photoId: pin.photo.id };
      base.userData = { photoId: pin.photo.id };
      beacon.add(base, pole, head, lens);
      beacon.position.set(toWorldX(pin.meterX), 0, toWorldZ(pin.meterZ));
      pinsGroup.add(beacon);
      clickablePinMeshes.push(head, base);
    }
  };

  buildPhotoBeacons(options.initialPinnedPhotos ?? []);

  // State & Animation Controls
  let currentMode: ThreeDViewMode = 'design';
  let selectedId: string | null = options.initialSelectedZoneId ?? null;
  let layerVisibility: LayerVisibilityMap = {
    ...(options.initialLayers ?? DEFAULT_LAYER_VISIBILITY),
  };
  let showPhoenixFurniture = options.initialShowPhoenixFurniture ?? true;
  let explodedAmount = 0;
  let targetExplodedAmount = 0;

  let camTransition: {
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  } = {
    active: false,
    targetPos: overviewPos.clone(),
    targetLook: overviewTarget.clone(),
  };

  let renderPending = false;
  let rafId = 0;
  let afterDrawTimer: number | null = null;
  let lastFrameTime = performance.now();

  // Pre-allocated scratch matrices for updating per-room visibility on InstancedMeshes (zero GC)
  const _zeroScaleMat = new THREE.Matrix4().makeScale(0, 0, 0);

  const syncInstancedGroup = (
    handles: InstancedMeshHandle[],
    layerEnabled: boolean
  ) => {
    for (const h of handles) {
      if (!layerEnabled || currentMode === 'heatmap') {
        h.mesh.visible = false;
        continue;
      }
      h.mesh.visible = true;
      for (let i = 0; i < h.specs.length; i++) {
        const spec = h.specs[i];
        let show = true;
        if (currentMode === 'progress') {
          const z = zoneMapById.get(spec.zoneId);
          const pct = z?.tradeProgress?.[spec.requiredTrade] ?? 0;
          show = pct >= spec.minPct;
        }
        h.mesh.setMatrixAt(i, show ? spec.matrix : _zeroScaleMat);
      }
      h.mesh.instanceMatrix.needsUpdate = true;
    }
  };

  const applyVisualState = () => {
    const showHeatmap = currentMode === 'heatmap';

    // Exterior Curtain Wall is ALWAYS visible across 3D floor/wall architectural views
    exteriorCurtainGroup.visible = true;

    // Global Exterior/Corridor Groups
    globalFloorDetailsGroup.visible = layerVisibility.flooring && !showHeatmap;
    globalDoorsGroup.visible = layerVisibility.doors && !showHeatmap;
    globalCeilingExitGroup.visible = layerVisibility.lighting && !showHeatmap;
    globalPlenumHvacGroup.visible = layerVisibility.hvac && !showHeatmap;
    globalPlenumElecGroup.visible = layerVisibility.lighting && !showHeatmap;
    globalPlenumFireGroup.visible = layerVisibility.fire && !showHeatmap;

    // 3-Tier Exploded Height Offsets
    ceilingTierGroup.position.y = explodedAmount * 1.35;
    plenumTierGroup.position.y = explodedAmount * 2.55;

    for (const handle of zoneHandles.values()) {
      const {
        zone,
        floorMesh,
        finishedFloorMat,
        highlightLine,
        wallsGroup,
        flooringDetailsGroup,
        doorsGroup,
        ceilingGroup,
        lightingGroup,
        hvacPlenumGroup,
        firePlenumGroup,
        furnitureGroup,
        phoenixFurnitureGroup,
      } = handle;
      const isSelected = zone.id === selectedId;
      const trades = zone.tradeProgress;

      const hlMat = highlightLine.material as THREE.LineBasicMaterial;
      hlMat.opacity = isSelected ? 1 : 0;

      if (showHeatmap) {
        floorMesh.material = finishedFloorMat;
        finishedFloorMat.color.setHex(getHeatmapColor(zone.progress));
        finishedFloorMat.emissive.setHex(isSelected ? 0x00555b : 0x000000);
        finishedFloorMat.emissiveIntensity = isSelected ? 0.3 : 0;
      } else {
        const hasFloorFinish =
          currentMode !== 'progress' || (trades?.flooring ?? zone.progress) >= 25;
        floorMesh.material = layerVisibility.flooring
          ? hasFloorFinish
            ? finishedFloorMat
            : mats.rawScreedMat
          : mats.rawScreedMat;
        finishedFloorMat.color.setHex(0xffffff);
        finishedFloorMat.emissive.setHex(isSelected ? 0x006b72 : 0x000000);
        finishedFloorMat.emissiveIntensity = isSelected ? 0.22 : 0;
      }

      if (currentMode === 'progress') {
        wallsGroup.visible = layerVisibility.walls && (trades?.partition ?? zone.progress) >= 15;
        flooringDetailsGroup.visible =
          layerVisibility.flooring &&
          ((trades?.mepRough ?? 0) >= 20 || (trades?.flooring ?? 0) >= 20);
        doorsGroup.visible = layerVisibility.doors && (trades?.glazing ?? 0) >= 20;
        ceilingGroup.visible = layerVisibility.ceiling && (trades?.ceiling ?? 0) >= 25;
        lightingGroup.visible = layerVisibility.lighting && (trades?.mepRough ?? 0) >= 20;
        hvacPlenumGroup.visible = layerVisibility.hvac && (trades?.mepRough ?? 0) >= 15;
        firePlenumGroup.visible = layerVisibility.fire && (trades?.mepRough ?? 0) >= 15;
        furnitureGroup.visible = layerVisibility.furniture && (trades?.furniture ?? 0) >= 20;
        phoenixFurnitureGroup.visible =
          showPhoenixFurniture && layerVisibility.furniture && (trades?.furniture ?? 0) >= 20;
      } else {
        wallsGroup.visible = layerVisibility.walls && !showHeatmap;
        flooringDetailsGroup.visible = layerVisibility.flooring && !showHeatmap;
        doorsGroup.visible = layerVisibility.doors && !showHeatmap;
        ceilingGroup.visible = layerVisibility.ceiling && !showHeatmap;
        lightingGroup.visible = layerVisibility.lighting && !showHeatmap;
        hvacPlenumGroup.visible = layerVisibility.hvac && !showHeatmap;
        firePlenumGroup.visible = layerVisibility.fire && !showHeatmap;
        furnitureGroup.visible = layerVisibility.furniture && !showHeatmap;
        phoenixFurnitureGroup.visible =
          showPhoenixFurniture && layerVisibility.furniture && !showHeatmap;
      }
    }

    syncInstancedGroup(instanced.lightingHandles, layerVisibility.lighting);
    syncInstancedGroup(instanced.hvacCeilingHandles, layerVisibility.hvac);
    syncInstancedGroup(instanced.fireCeilingHandles, layerVisibility.fire);
    syncInstancedGroup(instanced.firePlenumHandles, layerVisibility.fire);
  };

  applyVisualState();

  const scheduleRender = () => {
    if (renderPending) return;
    renderPending = true;
    rafId = requestAnimationFrame(tick);
  };

  const tick = (now: number) => {
    renderPending = false;
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    let needsMore = false;

    if (Math.abs(targetExplodedAmount - explodedAmount) > 0.005) {
      const k = 1 - Math.exp(-7 * dt);
      explodedAmount += (targetExplodedAmount - explodedAmount) * k;
      ceilingTierGroup.position.y = explodedAmount * 1.35;
      plenumTierGroup.position.y = explodedAmount * 2.55;
      needsMore = true;
    } else if (explodedAmount !== targetExplodedAmount) {
      explodedAmount = targetExplodedAmount;
      ceilingTierGroup.position.y = explodedAmount * 1.35;
      plenumTierGroup.position.y = explodedAmount * 2.55;
    }

    if (camTransition.active) {
      const k = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(camTransition.targetPos, k);
      controls.target.lerp(camTransition.targetLook, k);
      if (
        camera.position.distanceTo(camTransition.targetPos) < 0.05 &&
        controls.target.distanceTo(camTransition.targetLook) < 0.05
      ) {
        camera.position.copy(camTransition.targetPos);
        controls.target.copy(camTransition.targetLook);
        camTransition.active = false;
      } else {
        needsMore = true;
      }
    }

    const controlsMoving = controls.update();
    if (controlsMoving) {
      needsMore = true;
    }

    renderer.render(scene, camera);

    if (needsMore) {
      if (isSoftwareGl) {
        if (afterDrawTimer !== null) window.clearTimeout(afterDrawTimer);
        afterDrawTimer = window.setTimeout(scheduleRender, 32);
      } else {
        scheduleRender();
      }
    }
  };

  controls.addEventListener('change', scheduleRender);
  controls.addEventListener('start', () => {
    camTransition.active = false;
  });

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let downPos = { x: 0, y: 0 };

  const onPointerDown = (e: PointerEvent) => {
    downPos = { x: e.clientX, y: e.clientY };
  };

  const _focusOffset = new THREE.Vector3();

  const onPointerUp = (e: PointerEvent) => {
    const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    if (moved > 5) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);

    const pinHits = raycaster.intersectObjects(clickablePinMeshes, false);
    if (pinHits.length > 0) {
      const pid = pinHits[0].object.userData?.photoId as string | undefined;
      if (pid) {
        options.onSelectPhotoPin?.(pid);
        return;
      }
    }

    const hits = raycaster.intersectObjects(clickableZoneMeshes, false);
    if (hits.length > 0) {
      const zid = hits[0].object.userData?.zoneId as string | undefined;
      if (zid) {
        options.onSelectZone(zid);
      }
    }
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  const ro = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry) return;
    const w = Math.max(320, Math.round(entry.contentRect.width));
    const h = Math.max(320, Math.round(entry.contentRect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    scheduleRender();
  });
  ro.observe(mountEl);

  scheduleRender();

  return {
    setZones(zones: FloorZone[]) {
      for (const z of zones) {
        zoneMapById.set(z.id, z);
        const h = zoneHandles.get(z.id);
        if (h) h.zone = z;
      }
      applyVisualState();
      scheduleRender();
    },
    setPinnedPhotos(pins: PinnedSitePhoto[]) {
      buildPhotoBeacons(pins);
      scheduleRender();
    },
    setSelectedZone(zoneId: string | null) {
      selectedId = zoneId;
      applyVisualState();
      scheduleRender();
    },
    setViewMode(mode: ThreeDViewMode) {
      currentMode = mode;
      targetExplodedAmount = mode === 'exploded' ? 1 : 0;
      applyVisualState();
      scheduleRender();
    },
    setLayerVisibility(layers: LayerVisibilityMap) {
      layerVisibility = { ...layers };
      applyVisualState();
      scheduleRender();
    },
    setPhoenixFurnitureVisible(visible: boolean) {
      showPhoenixFurniture = visible;
      applyVisualState();
      scheduleRender();
    },
    focusZone(zoneId: string) {
      const h = zoneHandles.get(zoneId);
      if (!h) return;
      selectedId = zoneId;
      applyVisualState();
      _focusOffset.set(
        h.focusDistance * 0.55,
        h.focusDistance * 0.7,
        h.focusDistance * 0.72
      );
      camTransition = {
        active: true,
        targetLook: h.focusCenter.clone(),
        targetPos: h.focusCenter.clone().add(_focusOffset),
      };
      scheduleRender();
    },
    focusCameraPreset(preset: SceneCameraPreset) {
      if (preset === 'overview') {
        camTransition = {
          active: true,
          targetLook: overviewTarget.clone(),
          targetPos: overviewPos.clone(),
        };
      } else if (preset === 'entrance_fd01') {
        camTransition = {
          active: true,
          targetLook: new THREE.Vector3(toWorldX(39.0), 1.55, toWorldZ(7.2)),
          targetPos: new THREE.Vector3(toWorldX(31.0), 4.6, toWorldZ(13.2)),
        };
      } else if (preset === 'lab_mep') {
        camTransition = {
          active: true,
          targetLook: new THREE.Vector3(toWorldX(10.5), 1.8, toWorldZ(20.5)),
          targetPos: new THREE.Vector3(toWorldX(19.5), 8.2, toWorldZ(27.8)),
        };
      } else if (preset === 'meeting_gd05') {
        camTransition = {
          active: true,
          targetLook: new THREE.Vector3(toWorldX(36.0), 1.4, toWorldZ(3.2)),
          targetPos: new THREE.Vector3(toWorldX(29.0), 6.2, toWorldZ(11.0)),
        };
      } else if (preset === 'manager_gd05') {
        camTransition = {
          active: true,
          targetLook: new THREE.Vector3(toWorldX(16.2), 1.4, toWorldZ(3.8)),
          targetPos: new THREE.Vector3(toWorldX(12.2), 3.6, toWorldZ(8.6)),
        };
      }
      scheduleRender();
    },
    resetCameraOverview() {
      camTransition = {
        active: true,
        targetLook: overviewTarget.clone(),
        targetPos: overviewPos.clone(),
      };
      scheduleRender();
    },
    captureSnapshot() {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    },
    dispose() {
      cancelAnimationFrame(rafId);
      if (afterDrawTimer !== null) window.clearTimeout(afterDrawTimer);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      envRt.dispose();
      Object.values(textures).forEach((t) => t.dispose());
      mats.allDisposables.forEach((m) => m.dispose());
      for (const h of zoneHandles.values()) {
        h.finishedFloorMat.dispose();
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    },
  };
}
