import * as THREE from 'three';
import { FLOORPLATE_META } from '../data/pxcProjectData';

export const CENTER_X = FLOORPLATE_META.widthM / 2; // 21.9
export const CENTER_Z = FLOORPLATE_META.depthM / 2; // 14.1

export function toWorldX(mx: number): number {
  return mx - CENTER_X;
}

export function toWorldZ(mz: number): number {
  return mz - CENTER_Z;
}

export interface ProceduralTextureSet {
  esdTex: THREE.CanvasTexture;
  carpetGreyTex: THREE.CanvasTexture;
  carpetBrownTex: THREE.CanvasTexture;
  woodVinylTex: THREE.CanvasTexture;
  cncCeilingTex: THREE.CanvasTexture;
  gypsumCeilingTex: THREE.CanvasTexture;
  drywallTex: THREE.CanvasTexture;
  melamineBeigeTex: THREE.CanvasTexture;
  sinteredStoneTex: THREE.CanvasTexture;
  petAcousticTex: THREE.CanvasTexture;
  featureWallTex: THREE.CanvasTexture;
  lcdGlobeTex: THREE.CanvasTexture;
  phoenixLogoTex: THREE.CanvasTexture;
  slogan1Tex: THREE.CanvasTexture;
  slogan2Tex: THREE.CanvasTexture;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextureSet {
  const mkCanvasTex = (
    size: number,
    draw: (ctx: CanvasRenderingContext2D, s: number) => void,
    repeatX = 4,
    repeatY = 4
  ) => {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (ctx) draw(ctx, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = Math.min(4, maxAniso);
    return tex;
  };

  // F04 ESD Anti-static tile texture with subtle conductive seams
  const esdTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#dde5ec';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 480; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#6f8193' : '#b2c1cf';
        const x = (i * 73) % s;
        const y = (i * 137) % s;
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.strokeStyle = '#92a3b4';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, s, s);
      ctx.beginPath();
      ctx.moveTo(s / 2, 0);
      ctx.lineTo(s / 2, s);
      ctx.moveTo(0, s / 2);
      ctx.lineTo(s, s / 2);
      ctx.stroke();
    },
    12,
    12
  );

  // F01 Grey acoustic carpet tiles
  const carpetGreyTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#7b8590';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.09)';
        ctx.fillRect(0, y, s, 2);
      }
      ctx.strokeStyle = 'rgba(30,41,59,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, s, s);
      ctx.strokeRect(0, 0, s / 2, s / 2);
      ctx.strokeRect(s / 2, s / 2, s / 2, s / 2);
    },
    14,
    14
  );

  // F02 Warm cocoa-brown carpet (Huddle Zone)
  const carpetBrownTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#8b6e5b';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(40,25,15,0.11)';
        ctx.fillRect(0, y, s, 2);
      }
      ctx.strokeStyle = 'rgba(55,35,20,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, s, s);
    },
    8,
    8
  );

  // F03 Warm wood vinyl planks (Pantry)
  const woodVinylTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#c49a6c';
      ctx.fillRect(0, 0, s, s);
      const planks = 4;
      const ph = s / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#bd9262' : '#ca9f70';
        ctx.fillRect(0, i * ph, s, ph - 2);
        ctx.fillStyle = 'rgba(92,58,28,0.2)';
        ctx.fillRect(0, (i + 1) * ph - 2, s, 2);
        ctx.fillRect(((i * 97 + 60) % s), i * ph, 2, ph);
      }
    },
    6,
    6
  );

  // C05 Perforated Wood CNC Ceiling D40 (Entrance)
  const cncCeilingTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#c89e6b';
      ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#241b13';
      const step = 32;
      for (let y = 16; y < s; y += step) {
        for (let x = 16; x < s; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(60,40,20,0.25)';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, s, s);
    },
    3,
    3
  );

  // Gypsum 600x600 / 1200x600 acoustic grid ceiling texture
  const gypsumCeilingTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(148,163,184,0.36)';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, s, s);
      ctx.beginPath();
      ctx.moveTo(s / 2, 0);
      ctx.lineTo(s / 2, s);
      ctx.moveTo(0, s / 2);
      ctx.lineTo(s, s / 2);
      ctx.stroke();
    },
    8,
    8
  );

  // Subtle acoustic painted drywall texture
  const drywallTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#f3f5f8';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(148,163,184,0.06)';
        ctx.fillRect((i * 59) % s, (i * 113) % s, 2, 2);
      }
    },
    4,
    2
  );

  // Warm vertical woodgrain melamine (Tủ Pantry, Tủ Phòng Họp, Vách ốp Huddle, WD-01)
  const melamineBeigeTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#c5b8a8';
      ctx.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x += 3) {
        ctx.fillStyle =
          x % 9 === 0 ? 'rgba(110,92,74,0.12)' : 'rgba(245,240,234,0.08)';
        ctx.fillRect(x, 0, 2, s);
      }
      for (let i = 0; i < 42; i++) {
        ctx.fillStyle = 'rgba(105,86,68,0.11)';
        ctx.fillRect((i * 41) % s, (i * 67) % s, 1, 24);
      }
    },
    2,
    2
  );

  // Sintered stone marble texture (Đá nung kết Pantry)
  const sinteredStoneTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#dbd7d1';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(128,118,108,0.28)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.moveTo(0, (i * 38) % s);
        ctx.bezierCurveTo(
          s * 0.3,
          ((i * 53 + 20) % s),
          s * 0.65,
          ((i * 41 + 60) % s),
          s,
          ((i * 38 + 45) % s)
        );
        ctx.stroke();
      }
    },
    2,
    1
  );

  // Dark acoustic PET 9mm felt lining (Phone Booth interior)
  const petAcousticTex = mkCanvasTex(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#474c52';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle =
          i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.18)';
        ctx.fillRect((i * 79) % s, (i * 151) % s, 2, 2);
      }
    },
    3,
    3
  );

  const mkGraphicTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void
  ) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) draw(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, maxAniso);
    return tex;
  };

  // Vách trang trí màn hình (Alu trắng mờ 4000x2950 + "Empowering the All Electric Society")
  const featureWallTex = mkGraphicTex(1024, 768, (ctx, cw, ch) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, cw, ch);
    // Panel joints: 800 + 2400 + 800 (20% | 60% | 20%) and horizontal seam at 1500/2950 from top (~50.8%)
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 3;
    const x1 = cw * 0.2;
    const x2 = cw * 0.8;
    const hy = ch * (1500 / 2950);
    ctx.beginPath();
    ctx.moveTo(x1, 0);
    ctx.lineTo(x1, ch);
    ctx.moveTo(x2, 0);
    ctx.lineTo(x2, ch);
    ctx.moveTo(0, hy);
    ctx.lineTo(cw, hy);
    ctx.stroke();

    // CNC black mica text centered right above horizontal seam inside central panel
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 28px "Inter", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('Empowering the All Electric Society', cw * 0.5, hy - 14);
  });

  // 75" LCD Globe display inside Entrance Screen Wall ellipse
  const lcdGlobeTex = mkGraphicTex(512, 320, (ctx, cw, ch) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    const cx = cw / 2;
    const cy = ch / 2;
    ctx.strokeStyle = '#0098a1';
    ctx.lineWidth = 2.2;
    for (const rx of [165, 118, 68]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, 118, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#84bd00';
    ctx.lineWidth = 2;
    for (const dy of [-65, -22, 22, 65]) {
      ctx.beginPath();
      ctx.moveTo(cx - 170, cy + dy);
      ctx.lineTo(cx + 170, cy + dy);
      ctx.stroke();
    }
    // Badge bottom-center
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(cx - 85, cy + 52, 170, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px "Inter", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PHOENIX CONTACT', cx, cy + 69);
  });

  // Backlit PHOENIX CONTACT logo plaque (1687x420)
  const phoenixLogoTex = mkGraphicTex(512, 144, (ctx, cw, ch) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = '#18181b';
    ctx.fillRect(14, 18, 88, 108);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(58, 62, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(58, 62, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '900 44px "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('PHOENIX', 114, 16);
    ctx.fillText('CONTACT', 114, 70);
  });

  // SLOGAN 1 (1623mm)
  const slogan1Tex = mkGraphicTex(512, 256, (ctx, cw, ch) => {
    ctx.fillStyle = '#c5b8a8';
    ctx.fillRect(0, 0, cw, ch);
    const lines = [
      { txt: 'Electrification,', col: '#0f172a', y: 36 },
      { txt: 'networking,', col: '#65a30d', y: 80 },
      { txt: 'automation:', col: '#008b94', y: 124 },
      { txt: 'We are your key partner', col: '#0f172a', y: 168 },
      { txt: 'for sector coupling', col: '#0f172a', y: 212 },
    ];
    ctx.font = 'bold 34px "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const l of lines) {
      ctx.fillStyle = l.col;
      ctx.fillText(l.txt, 22, l.y);
    }
  });

  // SLOGAN 2 (2251mm)
  const slogan2Tex = mkGraphicTex(640, 220, (ctx, cw, ch) => {
    ctx.fillStyle = '#c5b8a8';
    ctx.fillRect(0, 0, cw, ch);
    const lines = [
      { txt: 'Together, we are creating', col: '#334155', y: 38 },
      { txt: 'a sustainable world', col: '#65a30d', y: 88 },
      { txt: 'based on our passion', col: '#0f172a', y: 138 },
      { txt: 'for technology and innovation', col: '#008b94', y: 186 },
    ];
    ctx.font = 'bold 34px "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const l of lines) {
      ctx.fillStyle = l.col;
      ctx.fillText(l.txt, 20, l.y);
    }
  });

  return {
    esdTex,
    carpetGreyTex,
    carpetBrownTex,
    woodVinylTex,
    cncCeilingTex,
    gypsumCeilingTex,
    drywallTex,
    melamineBeigeTex,
    sinteredStoneTex,
    petAcousticTex,
    featureWallTex,
    lcdGlobeTex,
    phoenixLogoTex,
    slogan1Tex,
    slogan2Tex,
  };
}

export interface ArchitecturalMaterials {
  wallDrywallMat: THREE.MeshStandardMaterial;
  wallAccentTealMat: THREE.MeshStandardMaterial;
  skirtingMat: THREE.MeshStandardMaterial;
  topTrimMat: THREE.MeshStandardMaterial;
  concreteColMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  exteriorGlassMat: THREE.MeshPhysicalMaterial;
  frostedFilmMat: THREE.MeshStandardMaterial;
  mullionMat: THREE.MeshStandardMaterial;
  fireDoorFrameMat: THREE.MeshStandardMaterial;
  stainlessMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  melamineBeigeMat: THREE.MeshStandardMaterial;
  sinteredStoneMat: THREE.MeshStandardMaterial;
  petAcousticMat: THREE.MeshStandardMaterial;
  matteWhiteAluMat: THREE.MeshStandardMaterial;
  plywoodGreyMat: THREE.MeshStandardMaterial;
  cncWoodMat: THREE.MeshStandardMaterial;
  featureWallFrontMat: THREE.MeshStandardMaterial;
  lcdGlobeMat: THREE.MeshStandardMaterial;
  phoenixLogoMat: THREE.MeshStandardMaterial;
  slogan1Mat: THREE.MeshStandardMaterial;
  slogan2Mat: THREE.MeshStandardMaterial;
  deskTopMat: THREE.MeshStandardMaterial;
  darkMetalMat: THREE.MeshStandardMaterial;
  chairFabricMat: THREE.MeshStandardMaterial;
  screenMat: THREE.MeshStandardMaterial;
  copperTapeMat: THREE.MeshStandardMaterial;
  floorTrunkingMat: THREE.MeshStandardMaterial;
  transitionStripMat: THREE.MeshStandardMaterial;
  gypsumCeilingMat: THREE.MeshStandardMaterial;
  accessHatchMat: THREE.MeshStandardMaterial;
  ledHousingMat: THREE.MeshStandardMaterial;
  ledGlowMat: THREE.MeshStandardMaterial;
  exitGlowMat: THREE.MeshStandardMaterial;
  emergencyBodyMat: THREE.MeshStandardMaterial;
  mepDuctMat: THREE.MeshStandardMaterial;
  mepFlexDuctMat: THREE.MeshStandardMaterial;
  mepTrayMat: THREE.MeshStandardMaterial;
  diffuserFrameMat: THREE.MeshStandardMaterial;
  supplyLouverMat: THREE.MeshStandardMaterial;
  returnLouverMat: THREE.MeshStandardMaterial;
  sprinklerPipeMat: THREE.MeshStandardMaterial;
  sprinklerBrassMat: THREE.MeshStandardMaterial;
  sprinklerRosetteMat: THREE.MeshStandardMaterial;
  detectorBodyMat: THREE.MeshStandardMaterial;
  detectorLedMat: THREE.MeshStandardMaterial;
  rawScreedMat: THREE.MeshStandardMaterial;
  allDisposables: THREE.Material[];
}

export function createArchitecturalMaterials(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): ArchitecturalMaterials {
  const wallDrywallMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f9,
    map: textures.drywallTex,
    roughness: 0.78,
    metalness: 0.02,
  });
  const wallAccentTealMat = new THREE.MeshStandardMaterial({
    color: 0x008b94,
    roughness: 0.48,
    metalness: 0.08,
  });
  const skirtingMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.45,
    metalness: 0.45,
  });
  const topTrimMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.4,
    metalness: 0.55,
  });
  const concreteColMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.82,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8eaf2,
    roughness: 0.08,
    metalness: 0.06,
    transmission: isSoftwareGl ? 0 : 0.36,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
  });
  const exteriorGlassMat = new THREE.MeshPhysicalMaterial({
    color: 0xb7e4ee,
    roughness: 0.08,
    metalness: 0.08,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const frostedFilmMat = new THREE.MeshStandardMaterial({
    color: 0xe6f2f6,
    roughness: 0.72,
    metalness: 0.02,
    transparent: true,
    opacity: 0.66,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mullionMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.8,
  });
  const melamineBeigeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.melamineBeigeTex,
    roughness: 0.58,
    metalness: 0.03,
  });
  const sinteredStoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.sinteredStoneTex,
    roughness: 0.35,
    metalness: 0.06,
  });
  const petAcousticMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.petAcousticTex,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const matteWhiteAluMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.42,
    metalness: 0.14,
  });
  const plywoodGreyMat = new THREE.MeshStandardMaterial({
    color: 0x646b73,
    roughness: 0.66,
    metalness: 0.06,
  });
  const cncWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.cncCeilingTex,
    roughness: 0.56,
    metalness: 0.04,
  });
  const featureWallFrontMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.featureWallTex,
    roughness: 0.44,
    metalness: 0.1,
  });
  const lcdGlobeMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.lcdGlobeTex,
    emissive: 0xffffff,
    emissiveMap: textures.lcdGlobeTex,
    emissiveIntensity: 0.48,
    roughness: 0.22,
  });
  const phoenixLogoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.phoenixLogoTex,
    emissive: 0xffffff,
    emissiveMap: textures.phoenixLogoTex,
    emissiveIntensity: 0.35,
    roughness: 0.35,
  });
  const slogan1Mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.slogan1Tex,
    roughness: 0.55,
  });
  const slogan2Mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.slogan2Tex,
    roughness: 0.55,
  });
  const fireDoorFrameMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.38,
    metalness: 0.42,
  });
  const stainlessMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ea,
    roughness: 0.26,
    metalness: 0.9,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xb98b5c,
    roughness: 0.56,
    metalness: 0.04,
  });
  const deskTopMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.55,
    metalness: 0.05,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.4,
    metalness: 0.72,
  });
  const chairFabricMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.85,
  });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  const copperTapeMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.28,
    metalness: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const floorTrunkingMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.34,
    metalness: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const transitionStripMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.28,
    metalness: 0.86,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const gypsumCeilingMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    map: textures.gypsumCeilingTex,
    roughness: 0.84,
    metalness: 0.02,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const accessHatchMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.55,
    metalness: 0.25,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const ledHousingMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.35,
    metalness: 0.65,
  });
  const ledGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xeff6ff,
    emissiveIntensity: 0.92,
    roughness: 0.3,
  });
  const exitGlowMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 1.0,
    roughness: 0.3,
  });
  const emergencyBodyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
    metalness: 0.15,
  });
  const mepDuctMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.36,
    metalness: 0.8,
  });
  const mepFlexDuctMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.55,
    metalness: 0.45,
  });
  const mepTrayMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.4,
    metalness: 0.65,
  });
  const diffuserFrameMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.4,
    metalness: 0.3,
  });
  const supplyLouverMat = new THREE.MeshStandardMaterial({
    color: 0x0284c7,
    roughness: 0.35,
    metalness: 0.55,
  });
  const returnLouverMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.38,
    metalness: 0.48,
  });
  const sprinklerPipeMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.4,
    metalness: 0.35,
  });
  const sprinklerBrassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a017,
    roughness: 0.28,
    metalness: 0.88,
  });
  const sprinklerRosetteMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.42,
    metalness: 0.3,
  });
  const detectorBodyMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.45,
    metalness: 0.08,
  });
  const detectorLedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 0.95,
    roughness: 0.25,
  });
  const rawScreedMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.92,
    metalness: 0.02,
  });

  const allDisposables: THREE.Material[] = [
    wallDrywallMat,
    wallAccentTealMat,
    skirtingMat,
    topTrimMat,
    concreteColMat,
    glassMat,
    exteriorGlassMat,
    frostedFilmMat,
    mullionMat,
    fireDoorFrameMat,
    stainlessMat,
    woodMat,
    melamineBeigeMat,
    sinteredStoneMat,
    petAcousticMat,
    matteWhiteAluMat,
    plywoodGreyMat,
    cncWoodMat,
    featureWallFrontMat,
    lcdGlobeMat,
    phoenixLogoMat,
    slogan1Mat,
    slogan2Mat,
    deskTopMat,
    darkMetalMat,
    chairFabricMat,
    screenMat,
    copperTapeMat,
    floorTrunkingMat,
    transitionStripMat,
    gypsumCeilingMat,
    accessHatchMat,
    ledHousingMat,
    ledGlowMat,
    exitGlowMat,
    emergencyBodyMat,
    mepDuctMat,
    mepFlexDuctMat,
    mepTrayMat,
    diffuserFrameMat,
    supplyLouverMat,
    returnLouverMat,
    sprinklerPipeMat,
    sprinklerBrassMat,
    sprinklerRosetteMat,
    detectorBodyMat,
    detectorLedMat,
    rawScreedMat,
  ];

  return {
    wallDrywallMat,
    wallAccentTealMat,
    skirtingMat,
    topTrimMat,
    concreteColMat,
    glassMat,
    exteriorGlassMat,
    frostedFilmMat,
    mullionMat,
    fireDoorFrameMat,
    stainlessMat,
    woodMat,
    melamineBeigeMat,
    sinteredStoneMat,
    petAcousticMat,
    matteWhiteAluMat,
    plywoodGreyMat,
    cncWoodMat,
    featureWallFrontMat,
    lcdGlobeMat,
    phoenixLogoMat,
    slogan1Mat,
    slogan2Mat,
    deskTopMat,
    darkMetalMat,
    chairFabricMat,
    screenMat,
    copperTapeMat,
    floorTrunkingMat,
    transitionStripMat,
    gypsumCeilingMat,
    accessHatchMat,
    ledHousingMat,
    ledGlowMat,
    exitGlowMat,
    emergencyBodyMat,
    mepDuctMat,
    mepFlexDuctMat,
    mepTrayMat,
    diffuserFrameMat,
    supplyLouverMat,
    returnLouverMat,
    sprinklerPipeMat,
    sprinklerBrassMat,
    sprinklerRosetteMat,
    detectorBodyMat,
    detectorLedMat,
    rawScreedMat,
    allDisposables,
  };
}

/**
 * Builds an acoustic drywall segment with baseboard skirting, top reveal trim,
 * and optional rectangular openings (doors or observation windows).
 */
export function addFinishedWallSegment(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  px1: number,
  pz1: number,
  px2: number,
  pz2: number,
  height: number,
  options?: {
    mat?: THREE.Material;
    thickness?: number;
    castShadow?: boolean;
    openings?: Array<{
      offsetM: number; // distance from start (px1, pz1) to opening center
      widthM: number;
      sillM?: number; // 0 for door, > 0 for window
      headM?: number; // 2.2 for door, 2.3 for window
    }>;
  }
) {
  const dx = px2 - px1;
  const dz = pz2 - pz1;
  const totalLen = Math.hypot(dx, dz);
  if (totalLen < 0.05) return;

  const thickness = options?.thickness ?? 0.11;
  const wallMat = options?.mat ?? mats.wallDrywallMat;
  const castShadow = options?.castShadow ?? false;
  const angle = -Math.atan2(dz, dx);

  const wallGrp = new THREE.Group();
  wallGrp.position.set(toWorldX(px1), 0, toWorldZ(pz1));
  wallGrp.rotation.y = angle;

  const sortedOpenings = [...(options?.openings ?? [])].sort(
    (a, b) => a.offsetM - b.offsetM
  );

  const addSolidSpan = (startM: number, endM: number, yBottom: number, yTop: number) => {
    const spanLen = endM - startM;
    const spanH = yTop - yBottom;
    if (spanLen < 0.03 || spanH < 0.03) return;
    const midX = (startM + endM) / 2;

    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(spanLen, spanH, thickness),
      wallMat
    );
    panel.position.set(midX, yBottom + spanH / 2, 0);
    panel.castShadow = castShadow;
    panel.receiveShadow = castShadow;
    wallGrp.add(panel);

    // Baseboard skirting (len chan tuong 100mm) if touching floor
    if (yBottom <= 0.05) {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(spanLen + 0.004, 0.1, thickness + 0.014),
        mats.skirtingMat
      );
      skirt.position.set(midX, 0.05, 0);
      wallGrp.add(skirt);
    }

    // Top shadow-gap reveal trim if reaching ceiling
    if (yTop >= height - 0.06) {
      const topTrim = new THREE.Mesh(
        new THREE.BoxGeometry(spanLen + 0.004, 0.04, thickness + 0.012),
        mats.topTrimMat
      );
      topTrim.position.set(midX, height - 0.02, 0);
      wallGrp.add(topTrim);
    }
  };

  let cursor = 0;
  for (const op of sortedOpenings) {
    const opStart = Math.max(0, op.offsetM - op.widthM / 2);
    const opEnd = Math.min(totalLen, op.offsetM + op.widthM / 2);
    const sill = op.sillM ?? 0;
    const head = Math.min(height, op.headM ?? 2.2);

    if (opStart > cursor) {
      addSolidSpan(cursor, opStart, 0, height);
    }
    if (sill > 0.03) {
      addSolidSpan(opStart, opEnd, 0, sill);
    }
    if (height - head > 0.03) {
      addSolidSpan(opStart, opEnd, head, height);
    }
    cursor = Math.max(cursor, opEnd);
  }

  if (cursor < totalLen) {
    addSolidSpan(cursor, totalLen, 0, height);
  }

  target.add(wallGrp);
}

/**
 * Builds slim-mullion interior curtain glazing with top/bottom aluminum channels,
 * vertical mullions, frosted privacy band (film mo), and optional door opening gap.
 */
export function addGlazingPartition(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  px1: number,
  pz1: number,
  px2: number,
  pz2: number,
  height: number,
  options?: {
    frostedBand?: boolean;
    doorGapCenterM?: number;
    doorGapWidthM?: number;
    doorGaps?: Array<{ centerM: number; widthM: number }>;
    mullionStepM?: number;
  }
) {
  const dx = px2 - px1;
  const dz = pz2 - pz1;
  const totalLen = Math.hypot(dx, dz);
  if (totalLen < 0.1) return;

  const angle = -Math.atan2(dz, dx);
  const grp = new THREE.Group();
  grp.position.set(toWorldX(px1), 0, toWorldZ(pz1));
  grp.rotation.y = angle;

  const buildGlassSpan = (s: number, e: number) => {
    const len = e - s;
    if (len < 0.08) return;
    const mid = (s + e) / 2;

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(len, height - 0.08, 0.024),
      mats.glassMat
    );
    glass.position.set(mid, height / 2, 0);
    grp.add(glass);

    // Bottom & top slim black aluminum channels + 2.20m transom bar per A-06.02
    const trackBot = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.048, 0.062),
      mats.mullionMat
    );
    trackBot.position.set(mid, 0.024, 0);
    const trackTop = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.052, 0.062),
      mats.mullionMat
    );
    trackTop.position.set(mid, height - 0.026, 0);
    grp.add(trackBot, trackTop);

    if (height > 2.28) {
      const transomBar = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.036, 0.056),
        mats.mullionMat
      );
      transomBar.position.set(mid, 2.2, 0);
      grp.add(transomBar);
    }

    if (options?.frostedBand !== false) {
      const film = new THREE.Mesh(
        new THREE.BoxGeometry(len - 0.02, 0.56, 0.028),
        mats.frostedFilmMat
      );
      film.position.set(mid, 1.24, 0);
      grp.add(film);
    }

    const step = options?.mullionStepM ?? 1.2;
    const count = Math.max(1, Math.round(len / step));
    for (let i = 0; i <= count; i++) {
      const mx = s + (len * i) / count;
      const mullion = new THREE.Mesh(
        new THREE.BoxGeometry(0.036, height, 0.056),
        mats.mullionMat
      );
      mullion.position.set(mx, height / 2, 0);
      grp.add(mullion);
    }
  };

  const rawGaps: Array<{ centerM: number; widthM: number }> = [
    ...(options?.doorGaps ?? []),
    ...(options?.doorGapCenterM !== undefined && (options?.doorGapWidthM ?? 0) > 0.2
      ? [{ centerM: options.doorGapCenterM, widthM: options.doorGapWidthM! }]
      : []),
  ].sort((a, b) => a.centerM - b.centerM);

  if (rawGaps.length > 0) {
    let cursor = 0;
    for (const g of rawGaps) {
      const gStart = Math.max(cursor, g.centerM - g.widthM / 2);
      const gEnd = Math.min(totalLen, g.centerM + g.widthM / 2);
      if (gStart > cursor) buildGlassSpan(cursor, gStart);

      // Transom glass above door opening (2.2m to ceiling height)
      if (height > 2.25 && gEnd > gStart) {
        const transomH = height - 2.22;
        const transom = new THREE.Mesh(
          new THREE.BoxGeometry(gEnd - gStart, transomH, 0.024),
          mats.glassMat
        );
        transom.position.set((gStart + gEnd) / 2, 2.22 + transomH / 2, 0);
        const transomBar = new THREE.Mesh(
          new THREE.BoxGeometry(gEnd - gStart + 0.04, 0.046, 0.066),
          mats.mullionMat
        );
        transomBar.position.set((gStart + gEnd) / 2, 2.2, 0);
        const topHeader = new THREE.Mesh(
          new THREE.BoxGeometry(gEnd - gStart, 0.052, 0.062),
          mats.mullionMat
        );
        topHeader.position.set((gStart + gEnd) / 2, height - 0.026, 0);
        grp.add(transom, transomBar, topHeader);
      }
      cursor = Math.max(cursor, gEnd);
    }
    if (cursor < totalLen) buildGlassSpan(cursor, totalLen);
  } else {
    buildGlassSpan(0, totalLen);
  }

  target.add(grp);
}

/**
 * Water-tight curved glazing arc (GD-05 R1200 for Manager Office per Drawing A-06.03)
 * with true 3D curved thickness, top/bottom aluminum channels, 2.2m transom rail,
 * 15°-60°-15° vertical mullion posts, and frosted privacy band.
 */
export function addCurvedGlazingArc(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  centerMx: number,
  centerMz: number,
  radiusM = 1.2,
  heightM = 2.95,
  options?: {
    panelAnglesDeg?: number[];
    frostedBand?: boolean;
  }
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(centerMx), 0, toWorldZ(centerMz));

  // Helper to build a solid extruded curved arc sector in SW quadrant:
  // In 2D Shape (sx, sy) rotated by rotateX(-Math.PI/2) => world (sx, extrudeY, -sy).
  // West (-X, Z=0) => angle = Math.PI; South (X=0, +Z) => angle = 1.5 * Math.PI.
  const makeArcBandGeo = (
    rInner: number,
    rOuter: number,
    bandH: number,
    aStart = Math.PI,
    aEnd = Math.PI * 1.5
  ) => {
    const s = new THREE.Shape();
    s.moveTo(Math.cos(aStart) * rOuter, Math.sin(aStart) * rOuter);
    s.absarc(0, 0, rOuter, aStart, aEnd, false);
    s.lineTo(Math.cos(aEnd) * rInner, Math.sin(aEnd) * rInner);
    s.absarc(0, 0, rInner, aEnd, aStart, true);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: bandH,
      bevelEnabled: false,
      curveSegments: 24,
    });
    geo.rotateX(-Math.PI / 2);
    return geo;
  };

  // Main curved tempered glass arc (24mm thick solid curved shell)
  const glassMesh = new THREE.Mesh(
    makeArcBandGeo(radiusM - 0.012, radiusM + 0.012, heightM - 0.08),
    mats.glassMat
  );
  glassMesh.position.y = 0.04;
  grp.add(glassMesh);

  // Curved floor channel, 2.20m transom bar, and ceiling head track
  const botTrack = new THREE.Mesh(
    makeArcBandGeo(radiusM - 0.032, radiusM + 0.032, 0.048),
    mats.mullionMat
  );
  const topTrack = new THREE.Mesh(
    makeArcBandGeo(radiusM - 0.032, radiusM + 0.032, 0.052),
    mats.mullionMat
  );
  topTrack.position.y = heightM - 0.052;
  grp.add(botTrack, topTrack);

  if (heightM > 2.25) {
    const transomArc = new THREE.Mesh(
      makeArcBandGeo(radiusM - 0.03, radiusM + 0.03, 0.04),
      mats.mullionMat
    );
    transomArc.position.y = 2.2;
    grp.add(transomArc);
  }

  // Curved frosted privacy band (H = 1240mm)
  if (options?.frostedBand !== false) {
    const filmMesh = new THREE.Mesh(
      makeArcBandGeo(radiusM - 0.015, radiusM + 0.015, 0.56),
      mats.frostedFilmMat
    );
    filmMesh.position.y = 0.96;
    grp.add(filmMesh);
  }

  // Vertical mullions for 3 curved glass panels: 0°, 15°, 75°, 90° (15°-60°-15°)
  const angles = options?.panelAnglesDeg ?? [0, 15, 75, 90];
  for (const deg of angles) {
    const theta = Math.PI + (deg * Math.PI) / 180;
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, heightM, 0.058),
      mats.mullionMat
    );
    post.position.set(
      Math.cos(theta) * radiusM,
      heightM / 2,
      -Math.sin(theta) * radiusM
    );
    post.rotation.y = theta;
    grp.add(post);
  }

  target.add(grp);
}

/**
 * FD-01 Full 10.8m x 2.95m EI60 Fire-Rated Steel Glazed Screen Wall (Entrance Z08 per Drawing A-06.01).
 */
export function addFireScreenFD01(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  startMx: number,
  endMx: number,
  mz: number,
  heightM = 2.95
) {
  const totalLen = Math.abs(endMx - startMx);
  const midMx = (startMx + endMx) / 2;
  const grp = new THREE.Group();
  grp.position.set(toWorldX(midMx), 0, toWorldZ(mz));

  const doorW = 1.8;
  const sideW = (totalLen - doorW) / 2;

  // Steel fire-rated perimeter frame + 2.40m transom bar
  const topFrame = new THREE.Mesh(
    new THREE.BoxGeometry(totalLen, 0.07, 0.12),
    mats.fireDoorFrameMat
  );
  topFrame.position.y = heightM - 0.035;
  const botFrame = new THREE.Mesh(
    new THREE.BoxGeometry(totalLen, 0.06, 0.12),
    mats.fireDoorFrameMat
  );
  botFrame.position.y = 0.03;
  const transomFrame = new THREE.Mesh(
    new THREE.BoxGeometry(totalLen, 0.065, 0.12),
    mats.fireDoorFrameMat
  );
  transomFrame.position.y = 2.4;
  grp.add(topFrame, botFrame, transomFrame);

  // Left & Right 4-bay Fixed Fire Glazing Sections
  for (const side of [-1, 1]) {
    const sx = side * (doorW / 2 + sideW / 2);
    const fixedGlass = new THREE.Mesh(
      new THREE.BoxGeometry(sideW, heightM - 0.1, 0.03),
      mats.glassMat
    );
    fixedGlass.position.set(sx, heightM / 2, 0);
    grp.add(fixedGlass);

    for (let i = 0; i <= 4; i++) {
      const mx = side * (doorW / 2) + side * ((sideW * i) / 4);
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, heightM, 0.115),
        mats.fireDoorFrameMat
      );
      post.position.set(mx, heightM / 2, 0);
      grp.add(post);
    }
  }

  // Center transom glass above 1.8m double door + center divider
  const doorTransom = new THREE.Mesh(
    new THREE.BoxGeometry(doorW, heightM - 2.42, 0.03),
    mats.glassMat
  );
  doorTransom.position.set(0, 2.41 + (heightM - 2.42) / 2, 0);
  const centerTransomPost = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, heightM - 2.4, 0.11),
    mats.fireDoorFrameMat
  );
  centerTransomPost.position.set(0, 2.4 + (heightM - 2.4) / 2, 0);
  grp.add(doorTransom, centerTransomPost);

  target.add(grp);
}

/**
 * GP-03 460mm x 2950mm Frosted Glass Fin Blade (corridor partitions per Drawing A-06.04).
 */
export function addFrostedFinGP03(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mz: number,
  rotYRad = 0,
  heightM = 2.95
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), 0, toWorldZ(mz));
  grp.rotation.y = rotYRad;
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, heightM - 0.06, 0.02),
    mats.frostedFilmMat
  );
  glass.position.y = heightM / 2;
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, heightM, 0.05),
    mats.mullionMat
  );
  edge.position.set(-0.22, heightM / 2, 0);
  const bot = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.04, 0.05),
    mats.mullionMat
  );
  bot.position.y = 0.02;
  const top = bot.clone();
  top.position.y = heightM - 0.02;
  grp.add(glass, edge, bot, top);
  target.add(grp);
}

export type DoorAssemblyType =
  | 'FD01_EI60'
  | 'GD07_AUTO_SLIDE'
  | 'GD_GLASS_SINGLE'
  | 'GD_GLASS_DOUBLE'
  | 'AD01_SINGLE'
  | 'AD02_DOUBLE';

/**
 * Composite 5–9 part procedural 3D Door Assemblies grounded at y=0.
 */
export function addDoorAssembly(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  type: DoorAssemblyType,
  mx: number,
  mz: number,
  rotYRad: number,
  options?: {
    widthM?: number;
    heightM?: number;
    accessControl?: boolean;
  }
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), 0, toWorldZ(mz));
  grp.rotation.y = rotYRad;

  const defaultW =
    type === 'FD01_EI60'
      ? 2.2
      : type === 'GD07_AUTO_SLIDE'
      ? 2.8
      : type === 'AD02_DOUBLE' || type === 'GD_GLASS_DOUBLE'
      ? 1.8
      : 0.95;
  const w = options?.widthM ?? defaultW;
  const h = options?.heightM ?? (type === 'FD01_EI60' ? 2.4 : 2.2);

  if (type === 'FD01_EI60') {
    // Fire-rated double glass door portal (Entrance Z08)
    const frameMat = mats.fireDoorFrameMat;
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.08, h + 0.08, 0.14), frameMat);
    jambL.position.set(-w / 2 + 0.04, (h + 0.08) / 2, 0);
    const jambR = jambL.clone();
    jambR.position.x = w / 2 - 0.04;
    const head = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, 0.14), frameMat);
    head.position.set(0, h + 0.04, 0);

    // Double fire-rated glass leaves + stainless tubular push bars + door closers
    for (const side of [-1, 1]) {
      const leafW = (w - 0.18) / 2;
      const leafX = side * (leafW / 2 + 0.01);
      const stileL = new THREE.Mesh(new THREE.BoxGeometry(0.06, h - 0.04, 0.055), frameMat);
      stileL.position.set(leafX - leafW / 2 + 0.03, h / 2, 0);
      const stileR = stileL.clone();
      stileR.position.x = leafX + leafW / 2 - 0.03;
      const railBot = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.14, 0.055), frameMat);
      railBot.position.set(leafX, 0.07, 0);
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.09, 0.055), frameMat);
      railTop.position.set(leafX, h - 0.05, 0);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(leafW - 0.12, h - 0.25, 0.025),
        mats.glassMat
      );
      glass.position.set(leafX, h / 2 + 0.02, 0);

      // Stainless vertical push/pull handles on both faces
      for (const faceZ of [-0.055, 0.055]) {
        const bar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.016, 0.72, 10),
          mats.stainlessMat
        );
        bar.position.set(side * 0.14, 1.05, faceZ);
        grp.add(bar);
      }
      // Overhead door closer
      const closer = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.06), mats.stainlessMat);
      closer.position.set(leafX - side * 0.15, h - 0.11, 0.05);

      grp.add(stileL, stileR, railBot, railTop, glass, closer);
    }

    // Stainless threshold sill
    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.014, 0.18),
      mats.transitionStripMat
    );
    sill.position.set(0, 0.007, 0);

    grp.add(jambL, jambR, head, sill);
  } else if (type === 'GD07_AUTO_SLIDE') {
    // Automated sliding ESD portal (3.0m total opening, 2 sliding leaves + operator header + sensor)
    const headerBox = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.35, 0.2, 0.18),
      mats.mullionMat
    );
    headerBox.position.set(0, h + 0.1, 0);
    const sensor = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.06, 0.09),
      mats.darkMetalMat
    );
    sensor.position.set(0, h + 0.12, 0.11);
    const sensorEye = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.025, 0.02),
      mats.exitGlowMat
    );
    sensorEye.position.set(0, h + 0.12, 0.16);

    for (const side of [-1, 1]) {
      const leafW = w * 0.48;
      const lx = side * (leafW * 0.52);
      const frameTop = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.06, 0.05), mats.mullionMat);
      frameTop.position.set(lx, h - 0.03, 0.01);
      const frameBot = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.08, 0.05), mats.mullionMat);
      frameBot.position.set(lx, 0.04, 0.01);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(leafW - 0.08, h - 0.14, 0.024),
        mats.glassMat
      );
      glass.position.set(lx, h / 2, 0.01);
      const film = new THREE.Mesh(
        new THREE.BoxGeometry(leafW - 0.1, 0.42, 0.028),
        mats.frostedFilmMat
      );
      film.position.set(lx, 1.2, 0.01);
      grp.add(frameTop, frameBot, glass, film);
    }

    // Blue ESD sticky floor mat at threshold
    const esdMat = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.72, 0.012, 0.85),
      mats.mepTrayMat
    );
    esdMat.position.set(0, 0.018, 0);

    grp.add(headerBox, sensor, sensorEye, esdMat);
  } else if (type === 'GD_GLASS_SINGLE' || type === 'GD_GLASS_DOUBLE') {
    const leaves = type === 'GD_GLASS_DOUBLE' ? 2 : 1;
    const leafW = w / leaves - 0.02;
    for (let i = 0; i < leaves; i++) {
      const lx = leaves === 1 ? 0 : (i === 0 ? -w / 4 : w / 4);
      const glass = new THREE.Mesh(
        new THREE.BoxGeometry(leafW, h - 0.03, 0.024),
        mats.glassMat
      );
      glass.position.set(lx, h / 2, 0);
      const film = new THREE.Mesh(
        new THREE.BoxGeometry(leafW - 0.02, 0.52, 0.028),
        mats.frostedFilmMat
      );
      film.position.set(lx, 1.24, 0);

      // Stainless bottom/top patch fittings
      const patchBot = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.055, 0.05),
        mats.stainlessMat
      );
      patchBot.position.set(lx - leafW / 2 + 0.1, 0.03, 0);
      const patchTop = patchBot.clone();
      patchTop.position.y = h - 0.04;

      // 600mm tubular stainless pull handle on both sides
      const handleX = leaves === 1 ? lx + leafW / 2 - 0.12 : (i === 0 ? lx + leafW / 2 - 0.1 : lx - leafW / 2 + 0.1);
      for (const fz of [-0.045, 0.045]) {
        const pull = new THREE.Mesh(
          new THREE.CylinderGeometry(0.014, 0.014, 0.62, 10),
          mats.stainlessMat
        );
        pull.position.set(handleX, 1.05, fz);
        grp.add(pull);
      }
      grp.add(glass, film, patchBot, patchTop);
    }
  } else {
    // AD-01 Single or AD-02 Double Aluminum Acoustic Door (EMC, IT UPS, Storage, Waste)
    const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.06, h + 0.04, 0.13), mats.mullionMat);
    jambL.position.set(-w / 2 + 0.03, (h + 0.04) / 2, 0);
    const jambR = jambL.clone();
    jambR.position.x = w / 2 - 0.03;
    const head = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.13), mats.mullionMat);
    head.position.set(0, h + 0.02, 0);
    grp.add(jambL, jambR, head);

    const leaves = type === 'AD02_DOUBLE' ? 2 : 1;
    const leafW = (w - 0.13) / leaves;
    for (let i = 0; i < leaves; i++) {
      const lx = leaves === 1 ? 0 : (i === 0 ? -leafW / 2 - 0.005 : leafW / 2 + 0.005);
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(leafW - 0.01, h - 0.03, 0.05),
        mats.topTrimMat
      );
      slab.position.set(lx, h / 2, 0);
      // Vision glass slit
      const slit = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.9, 0.056),
        mats.glassMat
      );
      slit.position.set(lx + (i === 0 ? leafW * 0.2 : -leafW * 0.2), 1.4, 0);
      // Lever handle
      const leverX = leaves === 1 ? lx + leafW / 2 - 0.12 : (i === 0 ? lx + leafW / 2 - 0.1 : lx - leafW / 2 + 0.1);
      for (const fz of [-0.05, 0.05]) {
        const lever = new THREE.Mesh(
          new THREE.BoxGeometry(0.13, 0.022, 0.025),
          mats.stainlessMat
        );
        lever.position.set(leverX - 0.04, 1.02, fz);
        grp.add(lever);
      }
      grp.add(slab, slit);
    }
  }

  // Optional Access Control Card Reader beside frame
  if (options?.accessControl) {
    const reader = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.12, 0.03),
      mats.darkMetalMat
    );
    reader.position.set(w / 2 + 0.14, 1.25, 0.07);
    const led = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.015, 0.01),
      mats.exitGlowMat
    );
    led.position.set(w / 2 + 0.14, 1.29, 0.088);
    grp.add(reader, led);
  }

  target.add(grp);
}

/**
 * Double-glazed observation window GP-04 with aluminum frame and windowsill.
 */
export function addObservationWindow(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mz: number,
  rotYRad: number,
  widthM = 2.0,
  heightM = 1.2,
  sillM = 1.0
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), sillM, toWorldZ(mz));
  grp.rotation.y = rotYRad;

  const frameBot = new THREE.Mesh(
    new THREE.BoxGeometry(widthM, 0.06, 0.14),
    mats.mullionMat
  );
  frameBot.position.y = 0.03;
  const frameTop = frameBot.clone();
  frameTop.position.y = heightM - 0.03;
  const postL = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, heightM, 0.14),
    mats.mullionMat
  );
  postL.position.set(-widthM / 2 + 0.03, heightM / 2, 0);
  const postR = postL.clone();
  postR.position.x = widthM / 2 - 0.03;

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(widthM - 0.1, heightM - 0.1, 0.04),
    mats.glassMat
  );
  glass.position.y = heightM / 2;

  grp.add(frameBot, frameTop, postL, postR, glass);
  target.add(grp);
}

/**
 * Flush brushed-aluminum Floor Trunking run (100x30 / 150x30) + outlet boxes.
 */
export function addFloorTrunkingRun(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  mx1: number,
  mz1: number,
  mx2: number,
  mz2: number,
  widthM = 0.15,
  addOutletBoxes = true
) {
  const dx = mx2 - mx1;
  const dz = mz2 - mz1;
  const len = Math.hypot(dx, dz);
  if (len < 0.2) return;

  const grp = new THREE.Group();
  grp.position.set(toWorldX((mx1 + mx2) / 2), 0.034, toWorldZ((mz1 + mz2) / 2));
  grp.rotation.y = -Math.atan2(dz, dx);

  const track = new THREE.Mesh(
    new THREE.BoxGeometry(len, 0.008, widthM),
    mats.floorTrunkingMat
  );
  grp.add(track);

  if (addOutletBoxes && len >= 2.2) {
    const count = Math.max(1, Math.floor(len / 3.4));
    for (let i = 0; i < count; i++) {
      const bx = -len / 2 + ((i + 0.5) * len) / count;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.014, widthM + 0.08),
        mats.darkMetalMat
      );
      box.position.set(bx, 0.004, 0);
      grp.add(box);
    }
  }

  target.add(grp);
}

/**
 * Copper grounding busbar strip (bang dong tiep dia) along ESD room perimeter.
 */
export function addEsdCopperPerimeter(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  segments: Array<[number, number, number, number]>
) {
  for (const [mx1, mz1, mx2, mz2] of segments) {
    const dx = mx2 - mx1;
    const dz = mz2 - mz1;
    const len = Math.hypot(dx, dz);
    if (len < 0.2) continue;
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(len, 0.006, 0.05),
      mats.copperTapeMat
    );
    strip.position.set(toWorldX((mx1 + mx2) / 2), 0.035, toWorldZ((mz1 + mz2) / 2));
    strip.rotation.y = -Math.atan2(dz, dx);
    target.add(strip);
  }
}

/**
 * Stainless doorway floor transition strip (nep chuyen san inox).
 */
export function addFloorTransitionStrip(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mz: number,
  lengthM: number,
  rotYRad: number
) {
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(lengthM, 0.008, 0.065),
    mats.transitionStripMat
  );
  strip.position.set(toWorldX(mx), 0.035, toWorldZ(mz));
  strip.rotation.y = rotYRad;
  target.add(strip);
}

/**
 * Ceiling access hatch (nap tham tran 600x600mm) for ACMV/water meter maintenance.
 */
export function addCeilingAccessHatch(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mz: number,
  ceilingY: number
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), ceilingY - 0.005, toWorldZ(mz));
  const outer = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.025, 0.64),
    mats.mullionMat
  );
  const inner = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.03, 0.56),
    mats.accessHatchMat
  );
  grp.add(outer, inner);
  target.add(grp);
}

/**
 * Illuminated Green EXIT sign or Twin-Spot Emergency light.
 */
export function addExitOrEmergencyFixture(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  kind: 'exit' | 'emergency',
  mx: number,
  mz: number,
  yM: number,
  rotYRad = 0
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), yM, toWorldZ(mz));
  grp.rotation.y = rotYRad;

  if (kind === 'exit') {
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.14, 0.04),
      mats.emergencyBodyMat
    );
    const face = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.1, 0.046),
      mats.exitGlowMat
    );
    grp.add(housing, face);
  } else {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.08, 0.08),
      mats.emergencyBodyMat
    );
    for (const sx of [-0.09, 0.09]) {
      const lamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.045, 0.07, 10),
        mats.ledGlowMat
      );
      lamp.rotation.x = Math.PI / 3;
      lamp.position.set(sx, -0.05, 0.02);
      grp.add(lamp);
    }
    grp.add(body);
  }

  target.add(grp);
}

/**
 * Collector for repeated ceiling-level & plenum-level fixtures rendered via THREE.InstancedMesh
 * to maintain ultra-low draw calls and per-room progress visibility toggling.
 */
export interface InstancedInstanceSpec {
  zoneId: string;
  requiredTrade: 'ceiling' | 'mepRough';
  minPct: number;
  matrix: THREE.Matrix4;
}

export class FixtureInstanceCollector {
  private dummy = new THREE.Object3D();

  public ledPanels: InstancedInstanceSpec[] = [];
  public linearBattens: InstancedInstanceSpec[] = [];
  public downlights: InstancedInstanceSpec[] = [];
  public supplyDiffusers: InstancedInstanceSpec[] = [];
  public returnGrilles: InstancedInstanceSpec[] = [];
  public pendentSprinklers: InstancedInstanceSpec[] = [];
  public uprightSprinklers: InstancedInstanceSpec[] = [];
  public smokeDetectors: InstancedInstanceSpec[] = [];

  private addSpec(
    list: InstancedInstanceSpec[],
    zoneId: string,
    requiredTrade: 'ceiling' | 'mepRough',
    minPct: number,
    wx: number,
    wy: number,
    wz: number,
    rotY = 0
  ) {
    this.dummy.position.set(wx, wy, wz);
    this.dummy.rotation.set(0, rotY, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    list.push({
      zoneId,
      requiredTrade,
      minPct,
      matrix: this.dummy.matrix.clone(),
    });
  }

  addLedPanel(zoneId: string, mx: number, ceilingY: number, mz: number, rotY = 0) {
    this.addSpec(
      this.ledPanels,
      zoneId,
      'ceiling',
      45,
      toWorldX(mx),
      ceilingY - 0.012,
      toWorldZ(mz),
      rotY
    );
  }

  addLinearBatten(zoneId: string, mx: number, yM: number, mz: number, rotY = 0) {
    this.addSpec(
      this.linearBattens,
      zoneId,
      'mepRough',
      35,
      toWorldX(mx),
      yM,
      toWorldZ(mz),
      rotY
    );
  }

  addDownlight(zoneId: string, mx: number, ceilingY: number, mz: number) {
    this.addSpec(
      this.downlights,
      zoneId,
      'ceiling',
      45,
      toWorldX(mx),
      ceilingY - 0.008,
      toWorldZ(mz),
      0
    );
  }

  addSupplyDiffuser(zoneId: string, mx: number, ceilingY: number, mz: number) {
    this.addSpec(
      this.supplyDiffusers,
      zoneId,
      'ceiling',
      35,
      toWorldX(mx),
      ceilingY - 0.012,
      toWorldZ(mz),
      0
    );
  }

  addReturnGrille(zoneId: string, mx: number, ceilingY: number, mz: number) {
    this.addSpec(
      this.returnGrilles,
      zoneId,
      'ceiling',
      35,
      toWorldX(mx),
      ceilingY - 0.012,
      toWorldZ(mz),
      0
    );
  }

  addPendentSprinkler(zoneId: string, mx: number, ceilingY: number, mz: number) {
    this.addSpec(
      this.pendentSprinklers,
      zoneId,
      'ceiling',
      40,
      toWorldX(mx),
      ceilingY - 0.018,
      toWorldZ(mz),
      0
    );
  }

  addUprightSprinkler(zoneId: string, mx: number, pipeY: number, mz: number) {
    this.addSpec(
      this.uprightSprinklers,
      zoneId,
      'mepRough',
      25,
      toWorldX(mx),
      pipeY + 0.04,
      toWorldZ(mz),
      0
    );
  }

  addSmokeDetector(zoneId: string, mx: number, ceilingY: number, mz: number) {
    this.addSpec(
      this.smokeDetectors,
      zoneId,
      'ceiling',
      40,
      toWorldX(mx),
      ceilingY - 0.015,
      toWorldZ(mz),
      0
    );
  }
}

export interface InstancedMeshHandle {
  mesh: THREE.InstancedMesh;
  specs: InstancedInstanceSpec[];
}

export interface BuiltInstancedFixtures {
  lightingHandles: InstancedMeshHandle[];
  hvacCeilingHandles: InstancedMeshHandle[];
  fireCeilingHandles: InstancedMeshHandle[];
  firePlenumHandles: InstancedMeshHandle[];
  allInstancedMeshes: THREE.InstancedMesh[];
}

function buildCompositeInstanced(
  parent: THREE.Group,
  specs: InstancedInstanceSpec[],
  parts: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }>
): InstancedMeshHandle[] {
  if (specs.length === 0) return [];
  const handles: InstancedMeshHandle[] = [];
  for (const part of parts) {
    const im = new THREE.InstancedMesh(part.geo, part.mat, specs.length);
    for (let i = 0; i < specs.length; i++) {
      im.setMatrixAt(i, specs[i].matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    parent.add(im);
    handles.push({ mesh: im, specs });
  }
  return handles;
}

export function buildAllInstancedFixtures(
  collector: FixtureInstanceCollector,
  mats: ArchitecturalMaterials,
  groups: {
    lightingCeilingGroup: THREE.Group;
    lightingPlenumGroup: THREE.Group;
    hvacCeilingGroup: THREE.Group;
    fireCeilingGroup: THREE.Group;
    firePlenumGroup: THREE.Group;
  }
): BuiltInstancedFixtures {
  const lightingHandles: InstancedMeshHandle[] = [];
  const hvacCeilingHandles: InstancedMeshHandle[] = [];
  const fireCeilingHandles: InstancedMeshHandle[] = [];
  const firePlenumHandles: InstancedMeshHandle[] = [];

  // 1. LED Panel 600x600 UGR<19 (Frame + glowing milky diffuser)
  const ledFrameGeo = new THREE.BoxGeometry(0.6, 0.032, 0.6);
  const ledLensGeo = new THREE.BoxGeometry(0.53, 0.02, 0.53);
  ledLensGeo.translate(0, -0.01, 0);
  lightingHandles.push(
    ...buildCompositeInstanced(groups.lightingCeilingGroup, collector.ledPanels, [
      { geo: ledFrameGeo, mat: mats.ledHousingMat },
      { geo: ledLensGeo, mat: mats.ledGlowMat },
    ])
  );

  // 2. Suspended Linear LED Batten 1.8m (Aluminum body + bottom diffuser + 2 suspension rods)
  const linBodyGeo = new THREE.BoxGeometry(1.78, 0.06, 0.09);
  const linGlowGeo = new THREE.BoxGeometry(1.74, 0.02, 0.075);
  linGlowGeo.translate(0, -0.032, 0);
  const linRodLGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.48, 6);
  linRodLGeo.translate(-0.68, 0.27, 0);
  const linRodRGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.48, 6);
  linRodRGeo.translate(0.68, 0.27, 0);
  lightingHandles.push(
    ...buildCompositeInstanced(groups.lightingPlenumGroup, collector.linearBattens, [
      { geo: linBodyGeo, mat: mats.ledHousingMat },
      { geo: linGlowGeo, mat: mats.ledGlowMat },
      { geo: linRodLGeo, mat: mats.stainlessMat },
      { geo: linRodRGeo, mat: mats.stainlessMat },
    ])
  );

  // 3. Recessed Downlight D150 (Bezel + glowing lens)
  const dlRimGeo = new THREE.CylinderGeometry(0.085, 0.09, 0.025, 14);
  const dlLensGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.018, 12);
  dlLensGeo.translate(0, -0.008, 0);
  lightingHandles.push(
    ...buildCompositeInstanced(groups.lightingCeilingGroup, collector.downlights, [
      { geo: dlRimGeo, mat: mats.ledHousingMat },
      { geo: dlLensGeo, mat: mats.ledGlowMat },
    ])
  );

  // 4. Supply Air Diffuser SAD 600x600 (Outer white frame + 2 stepped cyan-slate louver cones + top plenum box)
  const sadFrameGeo = new THREE.BoxGeometry(0.6, 0.032, 0.6);
  const sadLouverOuterGeo = new THREE.BoxGeometry(0.42, 0.024, 0.42);
  sadLouverOuterGeo.translate(0, -0.012, 0);
  const sadLouverInnerGeo = new THREE.BoxGeometry(0.24, 0.028, 0.24);
  sadLouverInnerGeo.translate(0, -0.02, 0);
  const sadPlenumGeo = new THREE.BoxGeometry(0.44, 0.14, 0.44);
  sadPlenumGeo.translate(0, 0.085, 0);
  hvacCeilingHandles.push(
    ...buildCompositeInstanced(groups.hvacCeilingGroup, collector.supplyDiffusers, [
      { geo: sadFrameGeo, mat: mats.diffuserFrameMat },
      { geo: sadLouverOuterGeo, mat: mats.supplyLouverMat },
      { geo: sadLouverInnerGeo, mat: mats.diffuserFrameMat },
      { geo: sadPlenumGeo, mat: mats.mepDuctMat },
    ])
  );

  // 5. Return Air Grille RAD 600x600 (Outer frame + warm amber-slate slotted grid + top collar)
  const radFrameGeo = new THREE.BoxGeometry(0.6, 0.032, 0.6);
  const radCoreGeo = new THREE.BoxGeometry(0.5, 0.022, 0.5);
  radCoreGeo.translate(0, -0.012, 0);
  const radPlenumGeo = new THREE.BoxGeometry(0.46, 0.12, 0.46);
  radPlenumGeo.translate(0, 0.075, 0);
  hvacCeilingHandles.push(
    ...buildCompositeInstanced(groups.hvacCeilingGroup, collector.returnGrilles, [
      { geo: radFrameGeo, mat: mats.diffuserFrameMat },
      { geo: radCoreGeo, mat: mats.returnLouverMat },
      { geo: radPlenumGeo, mat: mats.mepDuctMat },
    ])
  );

  // 6. Composite Pendent Sprinkler Head (Escutcheon rosette + brass body + crimson bulb + serrated deflector)
  const spRosetteGeo = new THREE.CylinderGeometry(0.048, 0.056, 0.018, 12);
  const spBodyGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.055, 8);
  spBodyGeo.translate(0, -0.028, 0);
  const spBulbGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.032, 8);
  spBulbGeo.translate(0, -0.052, 0);
  const spDeflectorGeo = new THREE.CylinderGeometry(0.03, 0.034, 0.008, 12);
  spDeflectorGeo.translate(0, -0.07, 0);
  fireCeilingHandles.push(
    ...buildCompositeInstanced(groups.fireCeilingGroup, collector.pendentSprinklers, [
      { geo: spRosetteGeo, mat: mats.sprinklerRosetteMat },
      { geo: spBodyGeo, mat: mats.sprinklerBrassMat },
      { geo: spBulbGeo, mat: mats.sprinklerPipeMat },
      { geo: spDeflectorGeo, mat: mats.sprinklerBrassMat },
    ])
  );

  // 7. Composite Upright Void Sprinkler Head (Brass nipple + deflector above ceiling plenum)
  const upBodyGeo = new THREE.CylinderGeometry(0.014, 0.016, 0.055, 8);
  const upDefGeo = new THREE.CylinderGeometry(0.032, 0.028, 0.009, 12);
  upDefGeo.translate(0, 0.032, 0);
  firePlenumHandles.push(
    ...buildCompositeInstanced(groups.firePlenumGroup, collector.uprightSprinklers, [
      { geo: upBodyGeo, mat: mats.sprinklerBrassMat },
      { geo: upDefGeo, mat: mats.sprinklerPipeMat },
    ])
  );

  // 8. Composite Addressable Smoke Detector (Base plate + fluted optical chamber + status LED cap)
  const detBaseGeo = new THREE.CylinderGeometry(0.075, 0.082, 0.022, 16);
  const detChamberGeo = new THREE.CylinderGeometry(0.052, 0.062, 0.042, 16);
  detChamberGeo.translate(0, -0.028, 0);
  const detLedGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.01, 10);
  detLedGeo.translate(0, -0.052, 0);
  fireCeilingHandles.push(
    ...buildCompositeInstanced(groups.fireCeilingGroup, collector.smokeDetectors, [
      { geo: detBaseGeo, mat: mats.detectorBodyMat },
      { geo: detChamberGeo, mat: mats.accessHatchMat },
      { geo: detLedGeo, mat: mats.detectorLedMat },
    ])
  );

  const allInstancedMeshes = [
    ...lightingHandles,
    ...hvacCeilingHandles,
    ...fireCeilingHandles,
    ...firePlenumHandles,
  ].map((h) => h.mesh);

  return {
    lightingHandles,
    hvacCeilingHandles,
    fireCeilingHandles,
    firePlenumHandles,
    allInstancedMeshes,
  };
}

// ============================================================================
// Interior PDF Shop-Drawing 3D Composite Builders (PHOENIX - NỘI THẤT - 261203)
// ============================================================================

/**
 * Page 1: TRẦN GỖ C05 (3400 x 3900mm, 9 CNC D40 Perforated MDF Modules + CT6/CT7 Linear LED)
 */
export function buildWoodenPerforatedCeilingC05(
  ceilingGroup: THREE.Group,
  lightingGroup: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mz: number,
  ceilingY: number
) {
  const totalW = 3.4;
  const totalD = 3.9;
  const modW = 1.107;
  const modD = 1.273;
  const dropH = 0.15;

  const ceilGrp = new THREE.Group();
  ceilGrp.position.set(toWorldX(mx), ceilingY, toWorldZ(mz));

  // Dark steel suspension backing frame
  const backing = new THREE.Mesh(
    new THREE.BoxGeometry(totalW + 0.04, 0.03, totalD + 0.04),
    mats.mullionMat
  );
  backing.position.y = -0.015;
  ceilGrp.add(backing);

  // 3x3 grid of 9 discrete perforated CNC MDF box modules (CT7 gaps of 20mm)
  const modGeo = new THREE.BoxGeometry(modW - 0.02, dropH, modD - 0.02);
  for (let ix = -1; ix <= 1; ix++) {
    for (let iz = -1; iz <= 1; iz++) {
      const box = new THREE.Mesh(modGeo, mats.cncWoodMat);
      box.position.set(ix * (modW + 0.02), -dropH / 2 - 0.02, iz * (modD + 0.02));
      ceilGrp.add(box);
    }
  }
  ceilingGroup.add(ceilGrp);

  // Recessed 2cm CT6 perimeter + CT7 cross-grid linear LED strips
  const ledGrp = new THREE.Group();
  ledGrp.position.set(toWorldX(mx), ceilingY - dropH - 0.018, toWorldZ(mz));
  for (const offsetZ of [-totalD / 2, -modD / 2 - 0.01, modD / 2 + 0.01, totalD / 2]) {
    const stripX = new THREE.Mesh(
      new THREE.BoxGeometry(totalW + 0.04, 0.016, 0.022),
      mats.ledGlowMat
    );
    stripX.position.set(0, 0, offsetZ);
    ledGrp.add(stripX);
  }
  for (const offsetX of [-totalW / 2, -modW / 2 - 0.01, modW / 2 + 0.01, totalW / 2]) {
    const stripZ = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.016, totalD + 0.04),
      mats.ledGlowMat
    );
    stripZ.position.set(offsetX, 0, 0);
    ledGrp.add(stripZ);
  }
  lightingGroup.add(ledGrp);
}

/**
 * Page 2: TỦ PHÒNG HỌP (1000 x 500 x 2950mm symmetrical MDF melamine unit
 * with mini-fridge niche, drawers, coffee bay + RAY LED U, and tip-on upper doors)
 */
export function buildMeetingSymmetricalCabinet(
  fitoutGroup: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mz: number,
  rotY = 0
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), 0, toWorldZ(mz));
  grp.rotation.y = rotY;

  // Lower left drawer column (500W x 500D x 1000H)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.48), mats.mullionMat);
  plinth.position.set(0, 0.05, 0);
  const lowerLeft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.5), mats.melamineBeigeMat);
  lowerLeft.position.set(-0.25, 0.55, 0);
  const lowerRightTop = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.21, 0.5), mats.melamineBeigeMat);
  lowerRightTop.position.set(0.25, 0.895, 0);

  // Mini-fridge inside 470x430x690 lower-right bay
  const miniFridge = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.67, 0.44), mats.matteWhiteAluMat);
  miniFridge.position.set(0.25, 0.435, 0.01);

  // Middle 800mm open display/coffee niche (side panels + back + recessed LED under upper bay)
  const backPanel = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.85, 0.04), mats.melamineBeigeMat);
  backPanel.position.set(0, 1.4, -0.23);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.85, 0.5), mats.melamineBeigeMat);
  sideL.position.set(-0.485, 1.4, 0);
  const sideR = sideL.clone();
  sideR.position.x = 0.485;
  const outlet = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.018), mats.matteWhiteAluMat);
  outlet.position.set(0, 1.16, -0.2);
  const underLed = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.018, 0.03), mats.ledGlowMat);
  underLed.position.set(0, 1.79, 0.12);

  // Upper 1000mm tip-on double cabinet bay (y = 1.80..2.80m)
  const upperCab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 0.5), mats.melamineBeigeMat);
  upperCab.position.set(0, 2.3, 0);
  const doorGap = new THREE.Mesh(new THREE.BoxGeometry(0.012, 1.0, 0.015), mats.mullionMat);
  doorGap.position.set(0, 2.3, 0.252);
  const horizGap = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.012, 0.015), mats.mullionMat);
  horizGap.position.set(0, 1.8, 0.252);

  grp.add(
    plinth,
    lowerLeft,
    lowerRightTop,
    miniFridge,
    backPanel,
    sideL,
    sideR,
    outlet,
    underLed,
    upperCab,
    doorGap,
    horizGap
  );
  fitoutGroup.add(grp);
}

/**
 * Page 2: VÁCH ỐP HUDDLE (MDF melamine cladding 4496 + 1100 + 3447mm w/ R40 corner,
 * black panel joints, 1100x2100 exit opening, plus LOGO & SLOGAN 1/2 plaques)
 */
export function buildHuddleWallCladding(
  target: THREE.Group,
  mats: ArchitecturalMaterials,
  cornerMx: number,
  cornerMz: number,
  ceilingY: number
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(cornerMx), 0, toWorldZ(cornerMz));

  const addPanelGrid = (
    x: number,
    z: number,
    len: number,
    rotY: number,
    panelCount: number,
    yMin = 0,
    yMax = ceilingY
  ) => {
    const wallGrp = new THREE.Group();
    wallGrp.position.set(x, 0, z);
    wallGrp.rotation.y = rotY;
    const h = yMax - yMin;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(len, h, 0.04), mats.melamineBeigeMat);
    slab.position.set(len / 2, yMin + h / 2, 0);
    wallGrp.add(slab);

    // Black edge-band vertical & horizontal (H=2.1m) seams
    for (let i = 0; i <= panelCount; i++) {
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(0.016, h, 0.046),
        mats.mullionMat
      );
      seam.position.set((len * i) / panelCount, yMin + h / 2, 0);
      wallGrp.add(seam);
    }
    if (yMin < 2.05 && yMax > 2.15) {
      const hSeam = new THREE.Mesh(
        new THREE.BoxGeometry(len, 0.016, 0.046),
        mats.mullionMat
      );
      hSeam.position.set(len / 2, 2.1, 0);
      wallGrp.add(hSeam);
    }
    grp.add(wallGrp);
  };

  // Wing A: 4496mm going North-South along stairwell core wall (z = 9.3 -> 13.8), 4 equal panels
  addPanelGrid(0, 0, 4.496, -Math.PI / 2, 4, 0, ceilingY);

  // R40 corner vertical trim post at (0, 0)
  const cornerPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, ceilingY, 10),
    mats.melamineBeigeMat
  );
  cornerPost.position.set(-0.01, ceilingY / 2, 0);
  grp.add(cornerPost);

  // Wing B: 1100mm East return + 1100x2100 opening header + 3447mm 3-panel continuation along North side
  // Oriented westward (-X) from corner (0, 0) along Z = cornerMz
  addPanelGrid(0, 0, 1.1, Math.PI, 1, 0, ceilingY);
  // Header above 1100x2100 emergency exit opening
  addPanelGrid(-1.1, 0, 1.1, Math.PI, 1, 2.1, ceilingY);
  // Right cladding 3.447m (3 equal panels)
  addPanelGrid(-2.2, 0, 3.447, Math.PI, 3, 0, ceilingY);

  // Backlit PHOENIX CONTACT Logo + Slogans mounted cleanly on Huddle cladding facing Huddle Zone (-X / +Z)
  const logoPlaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.42, 1.687),
    mats.phoenixLogoMat
  );
  logoPlaque.position.set(-0.04, 2.35, 2.25);

  const slogan1Plaque = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.72, 1.623),
    mats.slogan1Mat
  );
  slogan1Plaque.position.set(-0.038, 1.48, 2.25);

  const slogan2Plaque = new THREE.Mesh(
    new THREE.BoxGeometry(2.251, 0.68, 0.025),
    mats.slogan2Mat
  );
  slogan2Plaque.position.set(-3.9, 1.68, 0.038);

  grp.add(logoPlaque, slogan1Plaque, slogan2Plaque);
  target.add(grp);
}

/**
 * Page 3: TỦ PANTRY (2700 + 1000mm L-unit w/ sintered stone counter & backsplash,
 * sink & faucet, tip-on upper cabinets, microwave niche, and side-by-side fridge)
 */
export function buildPantryCabinetUnit(
  fitoutGroup: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mz: number,
  rotY = 0
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), 0, toWorldZ(mz));
  grp.rotation.y = rotY;

  // Total 3.70m run centered on local X (left -1.85 to +0.85 kitchen 2.7m, +0.85 to +1.85 fridge 1.0m)
  // Base cabinet (2700 x 600 x 860mm) + plinth (100mm)
  const baseBody = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.76, 0.6), mats.melamineBeigeMat);
  baseBody.position.set(-0.5, 0.48, 0);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.1, 0.54), mats.mullionMat);
  plinth.position.set(-0.5, 0.05, -0.02);

  // Microwave 2-tier housing bay on right of counter base
  const mw1 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.3, 0.56), mats.darkMetalMat);
  mw1.position.set(-0.5 + 0.75, 0.64, 0.03);
  const mwGlass = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.02), mats.screenMat);
  mwGlass.position.set(-0.5 + 0.72, 0.64, 0.315);

  // Sintered stone counter top (40mm) + 500mm full backsplash (ĐÁ NUNG KẾT)
  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(2.72, 0.045, 0.62),
    mats.sinteredStoneMat
  );
  counterTop.position.set(-0.5, 0.882, 0.01);
  const backsplash = new THREE.Mesh(
    new THREE.BoxGeometry(2.7, 0.5, 0.025),
    mats.sinteredStoneMat
  );
  backsplash.position.set(-0.5, 1.15, -0.285);

  // Recessed single stainless sink + gooseneck faucet
  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.02, 0.44), mats.stainlessMat);
  sinkBasin.position.set(-1.38, 0.905, 0.02);
  const faucetStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.016, 0.34, 8),
    mats.stainlessMat
  );
  faucetStem.position.set(-1.38, 1.07, -0.18);
  const faucetSpout = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8),
    mats.stainlessMat
  );
  faucetSpout.rotation.x = Math.PI / 2;
  faucetSpout.position.set(-1.38, 1.24, -0.1);

  // Open upper MDF shelf + RAY LED U strip + full 8x450mm handleless tip-on upper doors (3.70m total)
  const upperShelf = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.04, 0.25), mats.melamineBeigeMat);
  upperShelf.position.set(-0.5, 1.42, -0.17);
  const rayLed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.018, 0.025), mats.ledGlowMat);
  rayLed.position.set(-0.5, 1.395, -0.09);

  const upperMain = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.94, 0.38), mats.melamineBeigeMat);
  upperMain.position.set(-0.5, 1.93, -0.11);
  const upperFridge = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.56, 0.6), mats.melamineBeigeMat);
  upperFridge.position.set(1.35, 2.12, 0);

  // Side-by-side stainless refrigerator (950 x 650 x 1800mm)
  const fridgeBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.78, 0.64), mats.stainlessMat);
  fridgeBody.position.set(1.35, 0.89, 0.01);
  const fridgeSplit = new THREE.Mesh(new THREE.BoxGeometry(0.016, 1.72, 0.02), mats.mullionMat);
  fridgeSplit.position.set(1.35, 0.89, 0.33);
  const dispenser = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.03), mats.darkMetalMat);
  dispenser.position.set(1.12, 1.18, 0.33);

  // Dual power outlets on backsplash
  for (const ox of [-0.4, 0.1]) {
    const outlet = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.016), mats.matteWhiteAluMat);
    outlet.position.set(ox, 1.06, -0.268);
    grp.add(outlet);
  }

  grp.add(
    baseBody,
    plinth,
    mw1,
    mwGlass,
    counterTop,
    backsplash,
    sinkBasin,
    faucetStem,
    faucetSpout,
    upperShelf,
    rayLed,
    upperMain,
    upperFridge,
    fridgeBody,
    fridgeSplit,
    dispenser
  );
  fitoutGroup.add(grp);
}

/**
 * Page 4: VÁCH TRANG TRÍ MÀN HÌNH (4000 x 2950mm matte white Alu feature wall
 * on 120mm plywood box + 1300x840 elliptical cutout framing 75" LCD Globe + CNC mica text)
 */
export function buildFeatureScreenWall(
  fitoutGroup: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mz: number,
  rotY = 0
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), 0, toWorldZ(mz));
  grp.rotation.y = rotY;

  // 120mm recessed dark grey plywood box frame (4.0m W x 2.95m H)
  const boxBack = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.95, 0.08), mats.plywoodGreyMat);
  boxBack.position.set(0, 1.475, 0.04);
  grp.add(boxBack);

  // Recessed 75" LCD screen inside elliptical opening (centered at y = 2.20m)
  const lcdScreen = new THREE.Mesh(
    new THREE.BoxGeometry(1.56, 0.92, 0.04),
    mats.lcdGlobeMat
  );
  lcdScreen.position.set(0, 2.2, 0.09);
  grp.add(lcdScreen);

  // Front matte white Alu face (with centered 1300x840mm true elliptical cutout!)
  const wallW = 4.0;
  const wallH = 2.95;
  const wallShape = new THREE.Shape();
  wallShape.moveTo(-wallW / 2, 0);
  wallShape.lineTo(wallW / 2, 0);
  wallShape.lineTo(wallW / 2, wallH);
  wallShape.lineTo(-wallW / 2, wallH);
  wallShape.closePath();

  const hole = new THREE.Path();
  hole.absellipse(0, 2.2, 0.65, 0.42, 0, Math.PI * 2, false, 0);
  wallShape.holes.push(hole);

  const aluGeo = new THREE.ExtrudeGeometry(wallShape, {
    depth: 0.032,
    bevelEnabled: false,
    curveSegments: 32,
  });
  // Normalize UVs [0..1] across 4.0m x 2.95m so featureWallTex maps seam + CNC text cleanly
  const posAttr = aluGeo.attributes.position;
  const uvAttr = aluGeo.attributes.uv;
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    uvAttr.setXY(i, (px + wallW / 2) / wallW, py / wallH);
  }
  uvAttr.needsUpdate = true;

  const aluFront = new THREE.Mesh(aluGeo, mats.featureWallFrontMat);
  aluFront.position.set(0, 0, 0.12);
  grp.add(aluFront);

  // Dark bezel trim lining inside elliptical cutout
  const ellipseRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.018, 8, 32),
    mats.mullionMat
  );
  ellipseRing.scale.set(0.65 / 0.42, 1, 1);
  ellipseRing.position.set(0, 2.2, 0.152);
  grp.add(ellipseRing);

  fitoutGroup.add(grp);
}

/**
 * Page 5: PHONE BOOTH (1400 x 1000 x 2150mm acoustic enclosure w/ grey plywood exterior,
 * black perimeter metal trim, 800x1910 swing glass door + 400 sidelight, dark PET felt interior,
 * floating plywood desk, and twin ceiling vents/LED)
 */
export function buildAcousticPhoneBooth(
  fitoutGroup: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mz: number,
  rotY = 0
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), 0, toWorldZ(mz));
  grp.rotation.y = rotY;

  const w = 1.4;
  const d = 1.0;
  const h = 2.15;

  // Outer grey plywood shell (Back, Left, Right, Top, Floor)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), mats.plywoodGreyMat);
  backWall.position.set(0, h / 2, -d / 2 + 0.04);
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, h, d), mats.plywoodGreyMat);
  sideL.position.set(-w / 2 + 0.04, h / 2, 0);
  const sideR = sideL.clone();
  sideR.position.x = w / 2 - 0.04;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), mats.plywoodGreyMat);
  roof.position.set(0, h - 0.07, 0);
  const floorBase = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), mats.mullionMat);
  floorBase.position.set(0, 0.05, 0);

  // Acoustic dark-grey PET felt interior lining
  const petBack = new THREE.Mesh(new THREE.BoxGeometry(w - 0.18, h - 0.28, 0.02), mats.petAcousticMat);
  petBack.position.set(0, 1.06, -d / 2 + 0.09);
  const petL = new THREE.Mesh(new THREE.BoxGeometry(0.02, h - 0.28, d - 0.14), mats.petAcousticMat);
  petL.position.set(-w / 2 + 0.09, 1.06, -0.02);
  const petR = petL.clone();
  petR.position.x = w / 2 - 0.09;

  // Interior floating contoured plywood desk shelf (1200 x 450mm @ y=0.74m)
  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.035, 0.78), mats.plywoodGreyMat);
  desk.position.set(w / 2 - 0.34, 0.74, -0.04);
  const switchPanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.015), mats.matteWhiteAluMat);
  switchPanel.position.set(0.18, 0.96, -d / 2 + 0.105);

  // Front slim black aluminum frame (800mm swing glass door + 400mm fixed glass sidelight)
  const frontTop = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, 0.07), mats.mullionMat);
  frontTop.position.set(0, h - 0.07, d / 2 - 0.035);
  const postL = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.07), mats.mullionMat);
  postL.position.set(-w / 2 + 0.045, h / 2, d / 2 - 0.035);
  const postR = postL.clone();
  postR.position.x = w / 2 - 0.045;
  const postMid = new THREE.Mesh(new THREE.BoxGeometry(0.045, h - 0.24, 0.06), mats.mullionMat);
  postMid.position.set(0.2, 1.055, d / 2 - 0.035);

  const frontGlass = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.18, 1.91, 0.022),
    mats.glassMat
  );
  frontGlass.position.set(0, 1.055, d / 2 - 0.035);

  // Door handle bar (vertical + lever on slim glass door)
  const leverH = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.024, 0.04), mats.mullionMat);
  leverH.position.set(0.12, 1.02, d / 2 - 0.01);
  const barV = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.26, 0.04), mats.mullionMat);
  barV.position.set(0.17, 1.02, d / 2 - 0.01);

  // Twin roof exhaust grilles + 4 corner leveling feet
  for (const gx of [-0.36, 0.36]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.16), mats.mullionMat);
    vent.position.set(gx, h + 0.004, 0);
    grp.add(vent);
  }

  grp.add(
    backWall,
    sideL,
    sideR,
    roof,
    floorBase,
    petBack,
    petL,
    petR,
    desk,
    switchPanel,
    frontTop,
    postL,
    postR,
    postMid,
    frontGlass,
    leverH,
    barV
  );
  fitoutGroup.add(grp);
}

/**
 * Page 6: VÁCH NGĂN DI ĐỘNG WD-01 (5266 x 2800mm 5-panel acoustic operable wall
 * in warm beige melamine matching Pantry/Meeting with black vertical/horizontal seams & ceiling track)
 */
export function buildOperablePartitionWD01(
  doorsGroup: THREE.Group,
  mats: ArchitecturalMaterials,
  mx: number,
  mzCenter: number,
  lengthM = 5.266,
  heightM = 2.8
) {
  const grp = new THREE.Group();
  grp.position.set(toWorldX(mx), 0, toWorldZ(mzCenter));

  // Concealed ceiling track at H=2800 + right column steel box header
  const track = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, lengthM), mats.mullionMat);
  track.position.set(0, heightM - 0.02, 0);
  const jambEnd = new THREE.Mesh(new THREE.BoxGeometry(0.09, heightM, 0.06), mats.mullionMat);
  jambEnd.position.set(0, heightM / 2, lengthM / 2 - 0.03);
  const beamCover = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.28), mats.plywoodGreyMat);
  beamCover.position.set(0, heightM + 0.06, lengthM / 2 - 0.14);
  grp.add(track, jambEnd, beamCover);

  // 5 equal 65mm acoustic panels in warm beige melamine + black edge trim + 1000mm horizontal split
  const usableLen = lengthM - 0.08;
  const panelLen = usableLen / 5;
  for (let p = 0; p < 5; p++) {
    const pz = -usableLen / 2 + (p + 0.5) * panelLen;
    const lowerPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, 0.98, panelLen - 0.02),
      mats.melamineBeigeMat
    );
    lowerPanel.position.set(0, 0.5, pz);

    const upperPanel = new THREE.Mesh(
      new THREE.BoxGeometry(0.065, heightM - 1.05, panelLen - 0.02),
      mats.melamineBeigeMat
    );
    upperPanel.position.set(0, 1.02 + (heightM - 1.05) / 2, pz);

    // Black horizontal Ron U20 split at H=1000mm
    const midSeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.022, panelLen),
      mats.mullionMat
    );
    midSeam.position.set(0, 1.0, pz);

    // Black vertical perimeter trim between panels
    const vSeam = new THREE.Mesh(
      new THREE.BoxGeometry(0.074, heightM - 0.04, 0.022),
      mats.mullionMat
    );
    vSeam.position.set(0, heightM / 2, pz + panelLen / 2);

    grp.add(lowerPanel, upperPanel, midSeam, vSeam);
  }
  const startSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.074, heightM - 0.04, 0.022),
    mats.mullionMat
  );
  startSeam.position.set(0, heightM / 2, -usableLen / 2);
  grp.add(startSeam);

  doorsGroup.add(grp);
}

