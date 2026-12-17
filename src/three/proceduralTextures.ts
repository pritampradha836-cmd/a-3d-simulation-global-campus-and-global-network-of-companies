import * as THREE from 'three';

// Accurate simplified landmass polygons [lon, lat] for procedural 2048x1024 Earth CanvasTexture
const CONTINENT_POLYGONS: Array<Array<[number, number]>> = [
  // North America
  [
    [-168, 65], [-160, 71], [-135, 70], [-110, 73], [-85, 70], [-65, 62], [-55, 52],
    [-60, 45], [-70, 42], [-76, 35], [-81, 25], [-83, 29], [-90, 29], [-97, 26],
    [-96, 19], [-87, 21], [-83, 10], [-78, 8], [-85, 11], [-94, 15], [-105, 20],
    [-112, 24], [-117, 32], [-124, 41], [-125, 49], [-136, 58], [-152, 60], [-165, 55],
  ],
  // Greenland
  [
    [-55, 60], [-42, 60], [-22, 70], [-18, 81], [-45, 83], [-68, 77], [-55, 68],
  ],
  // South America
  [
    [-78, 9], [-71, 12], [-61, 10], [-50, 1], [-35, -6], [-38, -15], [-42, -23],
    [-52, -33], [-62, -40], [-67, -50], [-69, -55], [-74, -52], [-72, -41],
    [-71, -30], [-70, -18], [-77, -12], [-81, -5], [-79, 2],
  ],
  // Europe
  [
    [-9, 36], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [10, 58], [5, 61],
    [15, 69], [28, 71], [42, 67], [58, 69], [60, 55], [44, 44], [36, 45], [29, 41],
    [23, 37], [16, 38], [12, 43], [7, 44], [3, 42], [-5, 36],
  ],
  // UK & Ireland
  [
    [-6, 50], [1, 51], [0, 56], [-5, 58], [-8, 54],
  ],
  // Africa
  [
    [-17, 15], [-16, 28], [-6, 36], [10, 37], [25, 32], [33, 31], [43, 12], [51, 12],
    [45, 2], [40, -10], [35, -24], [28, -33], [18, -35], [14, -22], [11, -6],
    [9, 4], [2, 6], [-8, 5], [-15, 11],
  ],
  // Madagascar
  [
    [44, -25], [47, -25], [50, -13], [46, -15],
  ],
  // Asia
  [
    [28, 41], [40, 42], [50, 40], [58, 55], [65, 68], [90, 75], [125, 73], [165, 68],
    [172, 63], [160, 55], [142, 53], [132, 43], [128, 35], [121, 39], [122, 31],
    [118, 24], [109, 20], [108, 12], [103, 2], [98, 8], [96, 16], [89, 22], [80, 13],
    [77, 8], [72, 20], [66, 25], [56, 26], [48, 29], [43, 13], [35, 29], [33, 36],
  ],
  // Japan
  [
    [130, 31], [136, 34], [141, 38], [145, 44], [140, 42], [137, 37], [132, 34],
  ],
  // Sumatra / Java / Borneo / Maritime SEA
  [
    [96, 5], [104, -1], [106, -6], [114, -8], [118, -5], [117, 5], [110, 2], [102, 2],
  ],
  // Australia
  [
    [114, -22], [123, -16], [131, -12], [137, -13], [142, -11], [149, -20], [153, -28],
    [150, -37], [141, -38], [132, -32], [122, -34], [115, -34], [113, -26],
  ],
  // New Zealand
  [
    [167, -46], [174, -41], [178, -37], [173, -35], [170, -42],
  ],
];

function lonLatToXY(lon: number, lat: number, width: number, height: number): [number, number] {
  const x = ((lon + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return [x, y];
}

export interface EarthTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createEarthTextures(maxAnisotropy: number): EarthTextureSet {
  const W = 2048;
  const H = 1024;

  // Color Albedo Canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = W;
  colorCanvas.height = H;
  const ctx = colorCanvas.getContext('2d')!;

  // Deep ocean bathymetric gradient
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, H);
  oceanGrad.addColorStop(0, '#091528');
  oceanGrad.addColorStop(0.25, '#071122');
  oceanGrad.addColorStop(0.5, '#06101f');
  oceanGrad.addColorStop(0.75, '#071122');
  oceanGrad.addColorStop(1, '#0a172b');
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle lat/lon navigation graticule
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 15) {
    const [x] = lonLatToXY(lon, 0, W, H);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const [, y] = lonLatToXY(0, lat, W, H);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Equator accent
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, H / 2);
  ctx.lineTo(W, H / 2);
  ctx.stroke();

  // Roughness Canvas (Oceans = 0.28 glossy, Continents = 0.85 matte)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(72, 72, 72)';
  rCtx.fillRect(0, 0, W, H);

  // Bump Canvas
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = 'rgb(20, 20, 20)';
  bCtx.fillRect(0, 0, W, H);

  // Draw continents across all three maps
  for (const poly of CONTINENT_POLYGONS) {
    const drawPoly = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.beginPath();
      poly.forEach(([lon, lat], i) => {
        const [x, y] = lonLatToXY(lon, lat, W, H);
        if (i === 0) targetCtx.moveTo(x, y);
        else targetCtx.lineTo(x, y);
      });
      targetCtx.closePath();
    };

    drawPoly(ctx);
    ctx.fillStyle = '#17253b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawPoly(rCtx);
    rCtx.fillStyle = 'rgb(218, 218, 218)';
    rCtx.fill();

    drawPoly(bCtx);
    bCtx.fillStyle = 'rgb(155, 155, 155)';
    bCtx.fill();
  }

  // Subtle continental terrain grain on color & bump
  for (let i = 0; i < 4200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.cos(i * 78.233) * 24634.6345) % 1;
    const px = Math.abs(x) * W;
    const py = Math.abs(y) * H;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.035)';
    ctx.fillRect(px, py, 3, 2);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAnisotropy;

  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}

export function createPlazaTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = S;
  rc.height = S;
  const rCtx = rc.getContext('2d')!;

  // Granite plaza stone base
  ctx.fillStyle = '#182030';
  ctx.fillRect(0, 0, S, S);
  rCtx.fillStyle = 'rgb(185, 185, 185)';
  rCtx.fillRect(0, 0, S, S);

  // Architectural stone paving grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
  ctx.lineWidth = 2;
  const step = 64;
  for (let p = 0; p <= S; p += step) {
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, S);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(S, p);
    ctx.stroke();
  }

  // Asphalt Logistics Avenue across Z-axis center band
  const roadTop = S * 0.42;
  const roadH = S * 0.16;
  ctx.fillStyle = '#0f141e';
  ctx.fillRect(0, roadTop, S, roadH);
  rCtx.fillStyle = 'rgb(120, 120, 120)';
  rCtx.fillRect(0, roadTop, S, roadH);

  // Road dashed centerline & crisp edge curbs
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, roadTop - 6, S, 6);
  ctx.fillRect(0, roadTop + roadH, S, 6);

  ctx.fillStyle = '#eab308';
  for (let x = 24; x < S; x += 64) {
    ctx.fillRect(x, roadTop + roadH / 2 - 3, 34, 6);
  }

  // Crosswalk stripes connecting HQ Campus & Retail Storefront
  ctx.fillStyle = 'rgba(241, 245, 249, 0.72)';
  for (let i = -3; i <= 3; i++) {
    ctx.fillRect(S / 2 + i * 22 - 6, roadTop + 12, 12, roadH - 24);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.anisotropy = maxAnisotropy;

  return {
    map,
    roughnessMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
    },
  };
}

export function createTowerFacadeTexture(
  primaryHex: string,
  accentHex: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0d1526';
  ctx.fillRect(0, 0, W, H);

  const cols = 16;
  const rows = 24;
  const cellW = W / cols;
  const cellH = H / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const seed = Math.sin(r * 31.7 + col * 17.3) * 43758.5453;
      const frac = seed - Math.floor(seed);
      if (frac > 0.68) {
        ctx.fillStyle = accentHex;
        ctx.globalAlpha = 0.28 + frac * 0.3;
      } else if (frac > 0.35) {
        ctx.fillStyle = primaryHex;
        ctx.globalAlpha = 0.24;
      } else {
        ctx.fillStyle = '#1e293b';
        ctx.globalAlpha = 0.85;
      }
      ctx.fillRect(col * cellW + 3, r * cellH + 3, cellW - 6, cellH - 6);
    }
  }
  ctx.globalAlpha = 1;

  // Floor slab mullions
  ctx.fillStyle = '#1e293b';
  for (let r = 0; r < rows; r++) {
    ctx.fillRect(0, r * cellH, W, 3);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRadialContactShadowTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(S / 2, S / 2, 8, S / 2, S / 2, S / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.26)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
