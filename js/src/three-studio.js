// GeekNook module: three-studio.js
import { ensureThreeLoaded, showToast, soundEngine, state } from './core.js';
import { selectConfigLength } from './catalog-modals.js';

// --- PROCEDURAL PHOTOREALISTIC PBR WOOD TEXTURES & THREE.JS 3D ENGINE ---
export let cachedWoodTextures = null;
export let cachedStudioEnvMap = null;

export const getStudioEnvironmentMap = (renderer) => {
  if (cachedStudioEnvMap) return cachedStudioEnvMap;
  if (!renderer || typeof THREE === 'undefined' || typeof THREE.PMREMGenerator !== 'function') return null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // 1. Studio background gradient (Dark graphite to dark studio floor)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 512);
    bgGrad.addColorStop(0, '#2b3342');
    bgGrad.addColorStop(0.46, '#181d26');
    bgGrad.addColorStop(0.54, '#10141b');
    bgGrad.addColorStop(1, '#090c10');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 512);

    // 2. Main Overhead Softbox (Large diffuse studio key light at top-center)
    const softbox = ctx.createRadialGradient(512, 100, 15, 512, 100, 200);
    softbox.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    softbox.addColorStop(0.35, 'rgba(245, 248, 255, 0.92)');
    softbox.addColorStop(0.7, 'rgba(210, 225, 250, 0.35)');
    softbox.addColorStop(1, 'rgba(180, 200, 235, 0.0)');
    ctx.fillStyle = softbox;
    ctx.beginPath();
    ctx.ellipse(512, 100, 280, 130, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Left Key Strip Light (Clean neutral studio strip)
    const leftStrip = ctx.createLinearGradient(120, 0, 260, 0);
    leftStrip.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
    leftStrip.addColorStop(0.5, 'rgba(235, 242, 255, 0.85)');
    leftStrip.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = leftStrip;
    ctx.fillRect(120, 70, 140, 220);

    // 4. Right Warm Reflector Strip Light (Warm amber studio bounce)
    const rightStrip = ctx.createLinearGradient(760, 0, 900, 0);
    rightStrip.addColorStop(0, 'rgba(255, 245, 230, 0.0)');
    rightStrip.addColorStop(0.5, 'rgba(255, 232, 205, 0.75)');
    rightStrip.addColorStop(1, 'rgba(255, 245, 230, 0.0)');
    ctx.fillStyle = rightStrip;
    ctx.fillRect(760, 80, 140, 210);

    // 5. Floor Subtle Warm Reflection
    const floorBounce = ctx.createRadialGradient(512, 380, 10, 512, 380, 180);
    floorBounce.addColorStop(0, 'rgba(195, 175, 155, 0.18)');
    floorBounce.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = floorBounce;
    ctx.beginPath();
    ctx.ellipse(512, 380, 320, 85, 0, 0, Math.PI * 2);
    ctx.fill();

    const equirectTex = new THREE.CanvasTexture(canvas);
    equirectTex.mapping = THREE.EquirectangularReflectionMapping;
    if (typeof THREE.sRGBEncoding !== 'undefined') {
      equirectTex.encoding = THREE.sRGBEncoding;
    }

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const renderTarget = pmremGenerator.fromEquirectangular(equirectTex);
    pmremGenerator.dispose();
    equirectTex.dispose();

    cachedStudioEnvMap = renderTarget.texture;
    return cachedStudioEnvMap;
  } catch (err) {
    console.warn('[GeekNook 3D] Failed to create studio env map:', err);
    return null;
  }
};

export const getWoodTextures = () => {
  if (cachedWoodTextures) return cachedWoodTextures;
  if (typeof THREE === 'undefined') return null;

  const finishes = {
    'finish-oak': {
      name: 'Кавказский дуб',
      base: ['#d2a26d', '#c2935b', '#e0b57e', '#b4834b'],
      fiber: 'rgba(118, 78, 38, 0.22)',
      rings: 'rgba(84, 54, 25, 0.26)',
      pores: 'rgba(65, 40, 18, 0.32)',
      rays: 'rgba(245, 225, 185, 0.38)',
      hasRays: true,
      baseRoughness: 0.32,
      poreRoughness: 0.65,
      metalness: 0.02,
      grainWaviness: 4.2
    },
    'finish-walnut': {
      name: 'Американский орех',
      base: ['#462e1d', '#392212', '#523724', '#2d180c'],
      fiber: 'rgba(32, 16, 7, 0.26)',
      rings: 'rgba(24, 12, 5, 0.32)',
      pores: 'rgba(18, 8, 3, 0.28)',
      rays: null,
      hasRays: false,
      baseRoughness: 0.28,
      poreRoughness: 0.58,
      metalness: 0.02,
      grainWaviness: 5.5
    },
    'finish-black': {
      name: 'Чёрное дерево',
      base: ['#181a1f', '#131417', '#202229', '#0f1013'],
      fiber: 'rgba(52, 58, 70, 0.28)',
      rings: 'rgba(12, 13, 16, 0.38)',
      pores: 'rgba(38, 42, 52, 0.26)',
      rays: null,
      hasRays: false,
      baseRoughness: 0.34,
      poreRoughness: 0.68,
      metalness: 0.04,
      grainWaviness: 3.8
    }
  };

  cachedWoodTextures = {};

  Object.entries(finishes).forEach(([key, config]) => {
    // 1. Diffuse canvas (1024x512)
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = 1024;
    diffCanvas.height = 512;
    const dctx = diffCanvas.getContext('2d');

    // 2. Height canvas (1024x512) for computing Normal Map & Roughness Map
    const heightCanvas = document.createElement('canvas');
    heightCanvas.width = 1024;
    heightCanvas.height = 512;
    const hctx = heightCanvas.getContext('2d');

    // Base gradient for diffuse
    const grad = dctx.createLinearGradient(0, 0, 1024, 0);
    grad.addColorStop(0, config.base[0]);
    grad.addColorStop(0.33, config.base[1]);
    grad.addColorStop(0.66, config.base[2]);
    grad.addColorStop(1, config.base[3]);
    dctx.fillStyle = grad;
    dctx.fillRect(0, 0, 1024, 512);

    // Heightmap neutral base (128 = flat)
    hctx.fillStyle = '#808080';
    hctx.fillRect(0, 0, 1024, 512);

    // Subtle longitudinal wood grain flow & cathedral arches
    for (let y = 0; y < 512; y += 2) {
      const freqY = y * 0.018;
      const waveAmp = config.grainWaviness;

      dctx.strokeStyle = config.fiber;
      dctx.lineWidth = 1.0 + (y % 4 === 0 ? 1.4 : 0.5);
      dctx.beginPath();
      dctx.moveTo(0, y);

      for (let x = 0; x < 1024; x += 24) {
        const wave = Math.sin(x * 0.012 + freqY) * waveAmp + Math.cos(x * 0.028) * 1.8;
        dctx.lineTo(x, y + wave);
      }
      dctx.stroke();

      // Heightmap fibers
      const hShade = Math.sin(y * 0.14) * 8;
      hctx.strokeStyle = hShade >= 0 
        ? `rgba(255, 255, 255, ${(hShade / 45).toFixed(2)})` 
        : `rgba(0, 0, 0, ${(-hShade / 45).toFixed(2)})`;
      hctx.lineWidth = 1.2;
      hctx.beginPath();
      hctx.moveTo(0, y);
      for (let x = 0; x < 1024; x += 24) {
        const wave = Math.sin(x * 0.012 + freqY) * waveAmp;
        hctx.lineTo(x, y + wave);
      }
      hctx.stroke();
    }

    // Natural Tangential Cathedral Arches
    const archCenters = [200, 520, 840];
    archCenters.forEach((cx, idx) => {
      const cy = 256 + (idx % 2 === 0 ? -40 : 45);
      for (let r = 20; r < 240; r += 16) {
        dctx.strokeStyle = config.rings;
        dctx.lineWidth = 1.8;
        dctx.beginPath();
        dctx.ellipse(cx, cy, r * 2.2, r * 0.52, 0.04, 0, Math.PI * 2);
        dctx.stroke();

        // Heightmap rings
        hctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
        hctx.lineWidth = 2.0;
        hctx.beginPath();
        hctx.ellipse(cx, cy, r * 2.2, r * 0.52, 0.04, 0, Math.PI * 2);
        hctx.stroke();
      }
    });

    // Medullary rays (Сердцевинные лучи) - signature feature of Quarter-Sawn Oak
    if (config.hasRays && config.rays) {
      dctx.fillStyle = config.rays;
      hctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      for (let i = 0; i < 220; i++) {
        const rx = Math.random() * 980;
        const ry = Math.random() * 508;
        const rw = 18 + Math.random() * 32;
        const rh = 1.4 + Math.random() * 1.6;
        dctx.fillRect(rx, ry, rw, rh);
        hctx.fillRect(rx, ry, rw, rh);
      }
    }

    // Micro vessel pores
    dctx.fillStyle = config.pores;
    hctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    for (let p = 0; p < 950; p++) {
      const px = Math.random() * 1020;
      const py = Math.random() * 510;
      const pw = 3.5 + Math.random() * 4.5;
      const ph = 1.0;
      dctx.fillRect(px, py, pw, ph);
      hctx.fillRect(px, py, pw, ph);
    }

    // 3. Sobel Filter to generate True Tangent-Space Normal Map & Roughness Map
    const normalCanvas = document.createElement('canvas');
    normalCanvas.width = 1024;
    normalCanvas.height = 512;
    const nctx = normalCanvas.getContext('2d');

    const roughnessCanvas = document.createElement('canvas');
    roughnessCanvas.width = 1024;
    roughnessCanvas.height = 512;
    const rctx = roughnessCanvas.getContext('2d');

    const hData = hctx.getImageData(0, 0, 1024, 512).data;
    const normalImg = nctx.createImageData(1024, 512);
    const nData = normalImg.data;
    const roughImg = rctx.createImageData(1024, 512);
    const rData = roughImg.data;

    const baseRoughByte = Math.round((config.baseRoughness || 0.32) * 255);
    const poreRoughByte = Math.round((config.poreRoughness || 0.65) * 255);
    const W = 1024;
    const H = 512;
    const normalStrength = 1.9;

    for (let y = 0; y < H; y++) {
      const yP = (y > 0 ? y - 1 : 0) * W;
      const yC = y * W;
      const yN = (y < H - 1 ? y + 1 : H - 1) * W;

      for (let x = 0; x < W; x++) {
        const xP = x > 0 ? x - 1 : 0;
        const xN = x < W - 1 ? x + 1 : W - 1;

        // 3x3 Sobel kernel sampling
        const tl = hData[(yP + xP) * 4];
        const tc = hData[(yP + x) * 4];
        const tr = hData[(yP + xN) * 4];

        const ml = hData[(yC + xP) * 4];
        const mc = hData[(yC + x) * 4];
        const mr = hData[(yC + xN) * 4];

        const bl = hData[(yN + xP) * 4];
        const bc = hData[(yN + x) * 4];
        const br = hData[(yN + xN) * 4];

        const dX = ((tr + 2 * mr + br) - (tl + 2 * ml + bl)) * (normalStrength / 8);
        const dY = ((bl + 2 * bc + br) - (tl + 2 * tc + tr)) * (normalStrength / 8);
        const dZ = 255.0;

        const invL = 1.0 / Math.sqrt(dX * dX + dY * dY + dZ * dZ);
        const nx = -dX * invL;
        const ny = -dY * invL;
        const nz = dZ * invL;

        const idx = (yC + x) * 4;
        nData[idx] = Math.round((nx * 0.5 + 0.5) * 255);
        nData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
        nData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        nData[idx + 3] = 255;

        const depth = Math.max(0, (128 - mc) / 128);
        const rVal = Math.round(baseRoughByte + (poreRoughByte - baseRoughByte) * depth);
        rData[idx] = rVal;
        rData[idx + 1] = rVal;
        rData[idx + 2] = rVal;
        rData[idx + 3] = 255;
      }
    }
    nctx.putImageData(normalImg, 0, 0);
    rctx.putImageData(roughImg, 0, 0);

    const diffuseTex = new THREE.CanvasTexture(diffCanvas);
    diffuseTex.wrapS = THREE.ClampToEdgeWrapping;
    diffuseTex.wrapT = THREE.ClampToEdgeWrapping;
    if (typeof THREE.sRGBEncoding !== 'undefined') {
      diffuseTex.encoding = THREE.sRGBEncoding;
    }

    const normalTex = new THREE.CanvasTexture(normalCanvas);
    normalTex.wrapS = THREE.ClampToEdgeWrapping;
    normalTex.wrapT = THREE.ClampToEdgeWrapping;

    const roughTex = new THREE.CanvasTexture(roughnessCanvas);
    roughTex.wrapS = THREE.ClampToEdgeWrapping;
    roughTex.wrapT = THREE.ClampToEdgeWrapping;

    cachedWoodTextures[key] = {
      diffuse: diffuseTex,
      normal: normalTex,
      roughnessMap: roughTex,
      roughness: config.baseRoughness,
      metalness: config.metalness
    };
  });

  return cachedWoodTextures;
};

export const createBeveledDeckMesh = (width = 8.5, height = 0.24, depth = 2.3) => {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hd = depth / 2;
  const r = 0.12;

  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  const extrudeSettings = {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.035,
    bevelThickness: 0.035
  };

  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.rotateX(Math.PI / 2);

  // Planar UV projection across horizontal desk face and edges
  const pos = geo.attributes.position;
  const uvs = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    const py = pos.getY(i);
    uvs.setXY(i, (px / width) + 0.5, (pz / depth) + 0.5 + py * 0.2);
  }
  uvs.needsUpdate = true;
  geo.computeVertexNormals();

  const textures = getWoodTextures();
  const oak = textures?.['finish-oak'] || {};
  const mat = new THREE.MeshStandardMaterial({
    map: oak.diffuse || null,
    normalMap: oak.normal || null,
    roughnessMap: oak.roughnessMap || null,
    roughness: 1.0,
    metalness: oak.metalness || 0.02,
    envMapIntensity: 0.95
  });
  if (oak.normal) {
    mat.normalScale = new THREE.Vector2(0.55, 0.55);
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
};

export const createContactShadowMesh = () => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.35, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(0.7, 'rgba(0, 0, 0, 0.08)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 4.5), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -0.05;
  return plane;
};

export function create3DSceneController(options) {
  return {
    isInitialized: false,
    isRunning: true,
    isVisible: true,
    rafId: null,
    observer: null,
    _animate: null,
    scene: null,
    camera: null,
    renderer: null,
    mainGroup: null,
    deckMesh: null,
    tTrackSlot: null,
    badgeMesh: null,
    badgeTexture: null,
    badgeCanvas: null,
    legsGroup: null,
    corkGroup: null,
    shadowMesh: null,
    modulesGroup: null,
    monitorsGroup: null,
    currentMonitorPreset: 'none',
    lights: {},
    isExploded: false,
    autoRotate: Boolean(options.autoRotateDefault),
    isUserInteracting: false,
    currentFinish: options.initialFinish || 'finish-oak',
    currentLength: options.initialLength || 85,
    lightingMode: 'studio',
    clock: (typeof THREE !== 'undefined' && typeof THREE.Clock === 'function') ? new THREE.Clock() : { getDelta() { return 0.016; }, getElapsedTime() { return 0; } },

    start() {
      this.isRunning = true;
      if (!this.rafId && this.isVisible && this.renderer && this._animate) {
        this.clock.getDelta();
        this.rafId = requestAnimationFrame(this._animate);
      }
    },

    stop() {
      this.isRunning = false;
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    },

    init() {
      if (this.isInitialized) {
        this.updateModel();
        return;
      }
      if (typeof THREE === 'undefined') return;
      if (typeof THREE.Clock === 'function') {
        this.clock = new THREE.Clock();
      }

      const canvas = document.getElementById(options.canvasId);
      const container = document.getElementById(options.containerId);
      if (!canvas || !container) return;

      const width = container.clientWidth || 600;
      const height = container.clientHeight || 420;
      const isMobile = (window.innerWidth || 1024) < 768;
      const maxDpr = isMobile ? 1.4 : 1.6;

      // 1. Scene & Camera
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
      this.camera.position.set(0, 5.2, 13.0);

      // 2. Renderer with soft shadows, sRGB & ACES Filmic Tone Mapping
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, alpha: true, powerPreference: 'high-performance' });
      this.renderer.setSize(width, height);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (typeof THREE.sRGBEncoding !== 'undefined') {
        this.renderer.outputEncoding = THREE.sRGBEncoding;
      }
      if (typeof THREE.ACESFilmicToneMapping !== 'undefined') {
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.12;
      }

      // Studio IBL Environment Map
      const envMap = getStudioEnvironmentMap(this.renderer);
      if (envMap) {
        this.scene.environment = envMap;
      }

      // 3. Cinematic 3-Point Lights
      this.lights.ambient = new THREE.AmbientLight(0xffffff, 0.85);
      this.scene.add(this.lights.ambient);

      this.lights.dir = new THREE.DirectionalLight(0xffffff, 1.1);
      this.lights.dir.position.set(7, 14, 9);
      this.lights.dir.castShadow = true;
      const shadowMapRes = isMobile ? 512 : 1024;
      this.lights.dir.shadow.mapSize.width = shadowMapRes;
      this.lights.dir.shadow.mapSize.height = shadowMapRes;
      this.lights.dir.shadow.bias = -0.0005;
      this.scene.add(this.lights.dir);

      this.lights.fill = new THREE.DirectionalLight(0xffffff, 0.45);
      this.lights.fill.position.set(-6, 4, 6);
      this.scene.add(this.lights.fill);

      this.lights.rim = new THREE.PointLight(0x60a5fa, 0.8, 25);
      this.lights.rim.position.set(-8, 5, -7);
      this.scene.add(this.lights.rim);

      // 4. Main Model Group
      this.mainGroup = new THREE.Group();
      this.scene.add(this.mainGroup);

      this.buildModel();
      this.initOrbitControls(canvas);

      // 5. Render loop with idle breathing & auto-rotation (with offscreen pause)
      this._animate = () => {
        if (!this.isRunning || !this.isVisible) {
          this.rafId = null;
          return;
        }
        this.rafId = requestAnimationFrame(this._animate);
        const time = this.clock.getElapsedTime();

        // Idle organic floating & breathing
        const idleFloatY = Math.sin(time * 1.4) * 0.03;
        const targetDeckY = this.isExploded ? 1.85 : 1.0;
        const targetLegY = this.isExploded ? 0.22 : 0.48;
        const targetCorkY = this.isExploded ? -0.22 : -0.02;

        if (this.deckMesh) {
          this.deckMesh.position.y += (targetDeckY + idleFloatY - this.deckMesh.position.y) * 0.08;
          if (this.monitorsGroup) {
            this.monitorsGroup.position.y = this.deckMesh.position.y;
          }
        }
        if (this.legsGroup) {
          this.legsGroup.children.forEach(l => {
            l.position.y += (targetLegY - l.position.y) * 0.08;
          });
        }
        if (this.corkGroup) {
          this.corkGroup.children.forEach(c => {
            c.position.y += (targetCorkY - c.position.y) * 0.08;
          });
        }

        // Auto-rotation when enabled and user not dragging
        if (this.autoRotate && !this.isUserInteracting) {
          this.mainGroup.rotation.y += 0.0035;
        }

        // Smooth orbital momentum damping
        if (this.orbit && !this.orbit.isDragging) {
          if (Math.abs(this.orbit.velTheta) > 0.0001 || Math.abs(this.orbit.velPhi) > 0.0001) {
            this.orbit.spherical.theta += this.orbit.velTheta;
            this.orbit.spherical.phi = Math.max(0.35, Math.min(1.45, this.orbit.spherical.phi + this.orbit.velPhi));
            this.orbit.velTheta *= 0.92;
            this.orbit.velPhi *= 0.92;
            this.orbit.updateCam();
          }
        }

        this.renderer.render(this.scene, this.camera);
      };

      // Automatic IntersectionObserver to pause rendering when scrolled out of viewport
      if ('IntersectionObserver' in window) {
        this.observer = new IntersectionObserver((entries) => {
          entries.forEach(entry => {
            const visible = entry.isIntersecting && entry.intersectionRatio > 0;
            this.isVisible = visible;
            if (this.isVisible) {
              if (!this.rafId && this.isRunning) {
                this.clock.getDelta();
                this.rafId = requestAnimationFrame(this._animate);
              }
            } else {
              if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = null;
              }
            }
          });
        }, { threshold: [0, 0.05] });
        this.observer.observe(container);
      }

      this.rafId = requestAnimationFrame(this._animate);

      // Resize listener
      window.addEventListener('resize', () => {
        if (!container.clientWidth) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
      });

      this.isInitialized = true;
      this.updateModel();
    },

    buildModel() {
      // 1. Deck Mesh with bevel
      this.deckMesh = createBeveledDeckMesh(8.5, 0.24, 2.3);
      this.deckMesh.position.y = 1.0;
      this.mainGroup.add(this.deckMesh);

      // 2. T-Track Slot
      const slotGeo = new THREE.BoxGeometry(8.1, 0.08, 0.16);
      const slotMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.24,
        metalness: 0.88,
        envMapIntensity: 1.1
      });
      this.tTrackSlot = new THREE.Mesh(slotGeo, slotMat);
      this.tTrackSlot.position.set(0, 0.11, -0.85);
      this.deckMesh.add(this.tTrackSlot);

      // 3. Metallic Engraved Badge
      this.badgeCanvas = document.createElement('canvas');
      this.badgeCanvas.width = 512;
      this.badgeCanvas.height = 128;
      this.badgeTexture = new THREE.CanvasTexture(this.badgeCanvas);
      this.updateBadgeTexture('GEEKNOOK // LAB');

      const badgeGeo = new THREE.BoxGeometry(1.6, 0.15, 0.03);
      const badgeMat = new THREE.MeshStandardMaterial({
        map: this.badgeTexture,
        metalness: 0.90,
        roughness: 0.22,
        envMapIntensity: 1.35
      });
      this.badgeMesh = new THREE.Mesh(badgeGeo, badgeMat);
      this.badgeMesh.position.set(2.8, 0, 1.16);
      this.deckMesh.add(this.badgeMesh);

      // 4. Aluminum Legs (Д16Т anodized)
      this.legsGroup = new THREE.Group();
      this.mainGroup.add(this.legsGroup);

      const legMat = new THREE.MeshStandardMaterial({
        color: 0x1e2634,
        metalness: 0.88,
        roughness: 0.22,
        envMapIntensity: 1.25
      });
      const legGeo = new THREE.BoxGeometry(0.35, 1.0, 2.1);

      const leftLeg = new THREE.Mesh(legGeo, legMat);
      leftLeg.position.set(-3.6, 0.48, 0);
      leftLeg.castShadow = true;
      this.legsGroup.add(leftLeg);

      const rightLeg = new THREE.Mesh(legGeo, legMat);
      rightLeg.position.set(3.6, 0.48, 0);
      rightLeg.castShadow = true;
      this.legsGroup.add(rightLeg);

      // 5. Cork feet
      this.corkGroup = new THREE.Group();
      this.mainGroup.add(this.corkGroup);

      const corkMat = new THREE.MeshStandardMaterial({
        color: 0xb45309,
        roughness: 0.95,
        metalness: 0.0
      });
      const corkGeo = new THREE.BoxGeometry(0.37, 0.04, 2.12);

      const leftCork = new THREE.Mesh(corkGeo, corkMat);
      leftCork.position.set(-3.6, -0.02, 0);
      this.corkGroup.add(leftCork);

      const rightCork = new THREE.Mesh(corkGeo, corkMat);
      rightCork.position.set(3.6, -0.02, 0);
      this.corkGroup.add(rightCork);

      // 6. Contact Ground Shadow
      this.shadowMesh = createContactShadowMesh();
      this.mainGroup.add(this.shadowMesh);

      // 7. Addons / Modules group (Precision CNC Ergonomics)
      this.modulesGroup = new THREE.Group();
      this.mainGroup.add(this.modulesGroup);

      const lipMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85, metalness: 0.05 });

      // A. Laptop Stand with inclined riser arms & protective stops
      const laptopMod = new THREE.Group();
      laptopMod.name = 'addon-laptop-stand-open';

      const lapBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.32), legMat);
      lapBase.castShadow = true;
      laptopMod.add(lapBase);

      const armGeo = new THREE.BoxGeometry(0.14, 1.15, 0.06);
      const leftArm = new THREE.Mesh(armGeo, legMat);
      leftArm.rotation.x = -0.32;
      leftArm.position.set(-0.65, 0.52, -0.16);
      leftArm.castShadow = true;
      laptopMod.add(leftArm);

      const rightArm = new THREE.Mesh(armGeo, legMat);
      rightArm.rotation.x = -0.32;
      rightArm.position.set(0.65, 0.52, -0.16);
      rightArm.castShadow = true;
      laptopMod.add(rightArm);

      const crossBrace = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.06, 0.06), legMat);
      crossBrace.rotation.x = -0.32;
      crossBrace.position.set(0, 0.88, -0.28);
      laptopMod.add(crossBrace);

      const leftLip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), lipMat);
      leftLip.position.set(-0.65, 0.12, 0.04);
      laptopMod.add(leftLip);

      const rightLip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), lipMat);
      rightLip.position.set(0.65, 0.12, 0.04);
      laptopMod.add(rightLip);

      laptopMod.position.set(-1.8, 1.14, -0.85);
      this.modulesGroup.add(laptopMod);

      // B. Headphone Stand with contoured radius cradle & collar
      const hpMod = new THREE.Group();
      hpMod.name = 'addon-headphone-stand';

      const hpBase = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.32), legMat);
      hpBase.castShadow = true;
      hpMod.add(hpBase);

      const hpBar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 1.45, 18), legMat);
      hpBar.position.set(0, 0.72, 0);
      hpBar.castShadow = true;
      hpMod.add(hpBar);

      const hpCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 18), legMat);
      hpCollar.position.set(0, 0.12, 0);
      hpMod.add(hpCollar);

      const cradleShape = new THREE.Shape();
      cradleShape.moveTo(-0.45, 0);
      cradleShape.quadraticCurveTo(0, 0.12, 0.45, 0);
      cradleShape.lineTo(0.48, 0.14);
      cradleShape.quadraticCurveTo(0, 0.28, -0.48, 0.14);
      cradleShape.closePath();

      const cradleGeo = new THREE.ExtrudeGeometry(cradleShape, {
        depth: 0.36,
        bevelEnabled: true,
        bevelSegments: 3,
        steps: 1,
        bevelSize: 0.02,
        bevelThickness: 0.02
      });
      cradleGeo.center();
      const hpCradle = new THREE.Mesh(cradleGeo, legMat);
      hpCradle.position.set(0, 1.46, 0.12);
      hpCradle.castShadow = true;
      hpMod.add(hpCradle);

      hpMod.position.set(1.8, 1.12, -0.85);
      this.modulesGroup.add(hpMod);

      // C. Phone Dock & Desk Tray with angled smartphone slot & pen trench
      const trayMod = new THREE.Group();
      trayMod.name = 'addon-phone-dock';

      const trayBase = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.12, 0.95), legMat);
      trayBase.position.set(0, 0.06, 0);
      trayBase.castShadow = true;
      trayMod.add(trayBase);

      const phoneBackRest = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.45, 0.06), legMat);
      phoneBackRest.rotation.x = -0.26;
      phoneBackRest.position.set(0, 0.28, -0.2);
      phoneBackRest.castShadow = true;
      trayMod.add(phoneBackRest);

      const phonePad = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.03, 0.28), lipMat);
      phonePad.position.set(0, 0.125, -0.06);
      trayMod.add(phonePad);

      const penRail = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.24), legMat);
      penRail.position.set(0, 0.13, 0.26);
      trayMod.add(penRail);

      trayMod.position.set(0, 1.12, -0.85);
      this.modulesGroup.add(trayMod);

      // 8. Procedural Monitors Visualizer Group
      this.monitorsGroup = new THREE.Group();
      this.mainGroup.add(this.monitorsGroup);
      this.updateMonitors();
    },

    updateBadgeTexture(text, fontId, matId) {
      if (!this.badgeCanvas) return;
      const font = fontId || state.config.engravingFont || 'mono';
      const mat = matId || state.config.engravingMaterial || 'brass';
      const ctx = this.badgeCanvas.getContext('2d');
      const w = this.badgeCanvas.width;
      const h = this.badgeCanvas.height;

      if (mat === 'brass') {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#d4af37');
        grad.addColorStop(0.45, '#fef08a');
        grad.addColorStop(1, '#b45309');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
      } else if (mat === 'black') {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#18181b');
        grad.addColorStop(0.5, '#27272a');
        grad.addColorStop(1, '#09090b');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#3f3f46';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
      } else {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#78350f');
        grad.addColorStop(0.5, '#92400e');
        grad.addColorStop(1, '#582408');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 4;
        ctx.strokeRect(2, 2, w - 4, h - 4);
      }

      const drawScrew = (x, y) => {
        ctx.fillStyle = mat === 'black' ? '#52525b' : (mat === 'wood' ? '#3e1a06' : '#78350f');
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = mat === 'black' ? '#a1a1aa' : (mat === 'wood' ? '#1c0b02' : '#451a03');
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - 6, y);
        ctx.lineTo(x + 6, y);
        ctx.stroke();
      };
      drawScrew(24, h / 2);
      drawScrew(w - 24, h / 2);

      let fontStr = 'bold 34px monospace';
      if (font === 'sans') {
        fontStr = 'bold 36px -apple-system, BlinkMacSystemFont, sans-serif';
      } else if (font === 'serif') {
        fontStr = 'italic bold 36px Georgia, serif';
      }
      ctx.font = fontStr;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const clean = (text || 'GEEKNOOK // LAB').toUpperCase();
      if (mat === 'black') {
        ctx.fillStyle = '#f4f4f5';
        ctx.fillText(clean, w / 2, h / 2);
      } else if (mat === 'wood') {
        ctx.fillStyle = '#1c1917';
        ctx.fillText(clean, w / 2, h / 2);
      } else {
        ctx.fillStyle = '#291403';
        ctx.fillText(clean, w / 2, h / 2);
      }

      if (this.badgeMesh && this.badgeMesh.material) {
        if (mat === 'brass') {
          this.badgeMesh.material.metalness = 0.92;
          this.badgeMesh.material.roughness = 0.20;
          this.badgeMesh.material.envMapIntensity = 1.4;
        } else if (mat === 'black') {
          this.badgeMesh.material.metalness = 0.85;
          this.badgeMesh.material.roughness = 0.35;
          this.badgeMesh.material.envMapIntensity = 0.9;
        } else {
          this.badgeMesh.material.metalness = 0.05;
          this.badgeMesh.material.roughness = 0.85;
          this.badgeMesh.material.envMapIntensity = 0.3;
        }
        this.badgeMesh.material.needsUpdate = true;
      }

      if (this.badgeTexture) this.badgeTexture.needsUpdate = true;
    },

    createScreenTexture(title, mode = 'studio') {
      const scCanvas = document.createElement('canvas');
      scCanvas.width = 512;
      scCanvas.height = 320;
      const ctx = scCanvas.getContext('2d');
      const w = scCanvas.width;
      const h = scCanvas.height;

      // Background wallpaper gradient
      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      if (mode === 'cyber') {
        bgGrad.addColorStop(0, '#061325');
        bgGrad.addColorStop(0.5, '#0f172a');
        bgGrad.addColorStop(1, '#1e1035');
      } else if (mode === 'sunset') {
        bgGrad.addColorStop(0, '#1c1917');
        bgGrad.addColorStop(0.5, '#431407');
        bgGrad.addColorStop(1, '#1e1b4b');
      } else {
        bgGrad.addColorStop(0, '#0a0f1d');
        bgGrad.addColorStop(0.6, '#111827');
        bgGrad.addColorStop(1, '#1e293b');
      }
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle desktop grid / wallpaper glow
      ctx.strokeStyle = mode === 'cyber' ? 'rgba(6, 182, 212, 0.15)' : 'rgba(59, 130, 246, 0.12)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Top Menubar / Window Chrome
      ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
      ctx.fillRect(0, 0, w, 28);
      const drawDot = (cx, cy, col) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.fill();
      };
      drawDot(16, 14, '#ef4444');
      drawDot(28, 14, '#f59e0b');
      drawDot(40, 14, '#10b981');

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(title || 'GEEKNOOK // RETINA PRO', 60, 18);

      // Minimalist IDE / Workspace lines
      const lineColors = mode === 'cyber' ? ['#06b6d4', '#ec4899', '#3b82f6', '#a855f7'] : ['#38bdf8', '#818cf8', '#34d399', '#f59e0b'];
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = lineColors[i % lineColors.length];
        const lw = 60 + Math.sin(i * 1.5) * 45;
        ctx.fillRect(24, 48 + i * 22, lw, 8);

        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(24 + lw + 12, 48 + i * 22, 120 + Math.cos(i * 2) * 60, 8);
      }

      // Bottom right subtle watermark
      ctx.fillStyle = mode === 'cyber' ? '#06b6d4' : '#38bdf8';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'right';
      ctx.fillText('FOCUS STATION 3D', w - 20, h - 16);

      const tex = new THREE.CanvasTexture(scCanvas);
      if (typeof THREE.sRGBEncoding !== 'undefined') {
        tex.encoding = THREE.sRGBEncoding;
      }
      return tex;
    },

    createSingleMonitorUnit(width, height, isCurved = false, curveAngle = 0, screenTex) {
      const group = new THREE.Group();
      const alumMat = new THREE.MeshStandardMaterial({
        color: 0x1f2937,
        metalness: 0.88,
        roughness: 0.22,
        envMapIntensity: 1.25
      });
      const bezelMat = new THREE.MeshStandardMaterial({
        color: 0x05070a,
        roughness: 0.6,
        metalness: 0.1
      });
      const screenMat = new THREE.MeshStandardMaterial({
        map: screenTex,
        roughness: 0.15,
        metalness: 0.05,
        envMapIntensity: 0.95
      });

      // 1. Stand Base (rests on Focus Station top surface at local y = 0.12)
      const baseGeo = new THREE.BoxGeometry(1.8, 0.04, 1.25);
      const base = new THREE.Mesh(baseGeo, alumMat);
      base.position.set(0, 0.14, -0.45);
      base.castShadow = true;
      group.add(base);

      // 2. Stand Stem Riser
      const stemGeo = new THREE.BoxGeometry(0.3, 1.9, 0.14);
      const stem = new THREE.Mesh(stemGeo, alumMat);
      stem.position.set(0, 1.05, -0.45);
      stem.castShadow = true;
      group.add(stem);

      // 3. Monitor Panel
      const panelGroup = new THREE.Group();
      panelGroup.position.set(0, 2.05, -0.32);

      if (!isCurved) {
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.12), alumMat);
        chassis.castShadow = true;
        panelGroup.add(chassis);

        const bezel = new THREE.Mesh(new THREE.BoxGeometry(width - 0.04, height - 0.04, 0.02), bezelMat);
        bezel.position.z = 0.06;
        panelGroup.add(bezel);

        const display = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.16, height - 0.16), screenMat);
        display.position.z = 0.075;
        panelGroup.add(display);
      } else {
        const centerW = width * 0.52;
        const wingW = width * 0.25;

        const centerChassis = new THREE.Mesh(new THREE.BoxGeometry(centerW, height, 0.12), alumMat);
        centerChassis.castShadow = true;
        panelGroup.add(centerChassis);

        const centerDisplay = new THREE.Mesh(new THREE.PlaneGeometry(centerW - 0.1, height - 0.14), screenMat);
        centerDisplay.position.z = 0.065;
        panelGroup.add(centerDisplay);

        const leftWing = new THREE.Group();
        leftWing.position.set(-centerW / 2, 0, 0);
        leftWing.rotation.y = curveAngle;

        const leftChassis = new THREE.Mesh(new THREE.BoxGeometry(wingW, height, 0.12), alumMat);
        leftChassis.position.set(-wingW / 2, 0, 0);
        leftChassis.castShadow = true;
        leftWing.add(leftChassis);

        const leftDisplay = new THREE.Mesh(new THREE.PlaneGeometry(wingW - 0.08, height - 0.14), screenMat);
        leftDisplay.position.set(-wingW / 2, 0, 0.065);
        leftWing.add(leftDisplay);
        panelGroup.add(leftWing);

        const rightWing = new THREE.Group();
        rightWing.position.set(centerW / 2, 0, 0);
        rightWing.rotation.y = -curveAngle;

        const rightChassis = new THREE.Mesh(new THREE.BoxGeometry(wingW, height, 0.12), alumMat);
        rightChassis.position.set(wingW / 2, 0, 0);
        rightChassis.castShadow = true;
        rightWing.add(rightChassis);

        const rightDisplay = new THREE.Mesh(new THREE.PlaneGeometry(wingW - 0.08, height - 0.14), screenMat);
        rightDisplay.position.set(wingW / 2, 0, 0.065);
        rightWing.add(rightDisplay);
        panelGroup.add(rightWing);
      }

      group.add(panelGroup);
      return group;
    },

    updateMonitors() {
      if (!this.monitorsGroup) return;
      while (this.monitorsGroup.children.length > 0) {
        const c = this.monitorsGroup.children[0];
        this.monitorsGroup.remove(c);
      }

      const preset = this.currentMonitorPreset || 'none';
      if (preset === 'none') {
        this.updateCompatibilityAlert();
        return;
      }

      const screenTex = this.createScreenTexture(
        preset === 'dual27' ? 'DUAL RETINA 27"' : (preset === 'ultrawide34' ? '34" CURVED ULTRAWIDE' : (preset === 'superwide49' ? '49" ODYSSEY SUPERWIDE' : 'STUDIO DISPLAY 27"')),
        this.lightingMode
      );

      if (preset === 'single27') {
        const mon = this.createSingleMonitorUnit(6.1, 3.55, false, 0, screenTex);
        this.monitorsGroup.add(mon);
      } else if (preset === 'dual27') {
        const leftMon = this.createSingleMonitorUnit(6.1, 3.55, false, 0, screenTex);
        leftMon.position.set(-3.1, 0, 0);
        leftMon.rotation.y = 0.13;
        this.monitorsGroup.add(leftMon);

        const rightMon = this.createSingleMonitorUnit(6.1, 3.55, false, 0, screenTex);
        rightMon.position.set(3.1, 0, 0);
        rightMon.rotation.y = -0.13;
        this.monitorsGroup.add(rightMon);
      } else if (preset === 'ultrawide34') {
        const mon = this.createSingleMonitorUnit(8.2, 3.4, true, 0.18, screenTex);
        this.monitorsGroup.add(mon);
      } else if (preset === 'superwide49') {
        const mon = this.createSingleMonitorUnit(11.8, 3.3, true, 0.25, screenTex);
        this.monitorsGroup.add(mon);
      }

      this.updateCompatibilityAlert();
    },

    setMonitorPreset(preset) {
      this.currentMonitorPreset = preset;
      this.updateMonitors();

      if (options.containerId === 'prod3dViewport') {
        document.querySelectorAll('#prod3dMonitorPills .prod-pill').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-mon') === preset);
        });
      }
      if (options.containerId === 'config3dViewport') {
        document.querySelectorAll('#config3dMonitorsBar .btn-3d-mon').forEach(b => {
          b.classList.toggle('active', b.getAttribute('data-mon') === preset);
        });
      }
    },

    updateCompatibilityAlert() {
      const badgeId = (options.containerId === 'prod3dViewport') ? 'prod3dCompatBadge' : 'config3dCompatBadge';
      const textId = (options.containerId === 'prod3dViewport') ? 'prod3dCompatText' : 'config3dCompatText';
      const btnId = (options.containerId === 'prod3dViewport') ? 'prod3dCompatBtn' : 'config3dCompatBtn';

      const badge = document.getElementById(badgeId);
      const text = document.getElementById(textId);
      const btn = document.getElementById(btnId);
      if (!badge || !text) return;

      const preset = this.currentMonitorPreset || 'none';
      const len = Number(this.currentLength) || 85;

      if (preset === 'none') {
        badge.style.display = 'none';
        return;
      }

      if (preset === 'dual27') {
        badge.style.display = 'flex';
        if (len === 85) {
          badge.className = 'config-3d-compat-badge badge-warning';
          text.textContent = '⚠️ Размах 2× 27" — 122 см (свес 18 см с боков). Рекомендуем Focus Station 116 см!';
          if (btn) btn.style.display = 'inline-flex';
        } else {
          badge.className = 'config-3d-compat-badge badge-success';
          text.textContent = '✓ Идеальная геометрия: полка 116 см точно соответствует дуал-сетапу 2× 27".';
          if (btn) btn.style.display = 'none';
        }
      } else if (preset === 'superwide49') {
        badge.style.display = 'flex';
        if (len === 85) {
          badge.className = 'config-3d-compat-badge badge-warning';
          text.textContent = '⚠️ Экран 49" (119 см) шире полки 85 см. Рекомендуем 116 см для устойчивого базирования!';
          if (btn) btn.style.display = 'inline-flex';
        } else {
          badge.className = 'config-3d-compat-badge badge-success';
          text.textContent = '✓ Превосходный масштаб: пропорции 116 см гармоничны с супер-ультравайдом 49".';
          if (btn) btn.style.display = 'none';
        }
      } else if (preset === 'single27' || preset === 'ultrawide34') {
        badge.style.display = 'flex';
        badge.className = 'config-3d-compat-badge badge-success';
        if (len === 85) {
          text.textContent = '✓ Отличная посадка: компактная полка 85 см оставляет максимум свободного места на столе.';
        } else {
          text.textContent = '✓ Просторная посадка: на полке 116 см свободно помещаются колонки, планшет или ноутбук.';
        }
        if (btn) btn.style.display = 'none';
      }
    },

    initOrbitControls(canvas) {
      let isDragging = false;
      let isPinching = false;
      let pinchStartDist = 0;
      let pinchStartRadius = 13.0;
      let prevMouse = { x: 0, y: 0 };
      let spherical = { radius: 13.0, theta: 0.25, phi: 1.15 };
      let velTheta = 0;
      let velPhi = 0;

      const updateCam = () => {
        this.camera.position.x = spherical.radius * Math.sin(spherical.phi) * Math.sin(spherical.theta);
        this.camera.position.y = spherical.radius * Math.cos(spherical.phi);
        this.camera.position.z = spherical.radius * Math.sin(spherical.phi) * Math.cos(spherical.theta);
        this.camera.lookAt(0, 0.7, 0);
      };

      this.orbit = {
        get isDragging() { return isDragging || isPinching; },
        spherical,
        get velTheta() { return velTheta; },
        set velTheta(v) { velTheta = v; },
        get velPhi() { return velPhi; },
        set velPhi(v) { velPhi = v; },
        updateCam
      };

      canvas.addEventListener('mousedown', (e) => {
        isDragging = true;
        this.isUserInteracting = true;
        velTheta = 0;
        velPhi = 0;
        prevMouse = { x: e.clientX, y: e.clientY };
      });

      window.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const dx = e.clientX - prevMouse.x;
        const dy = e.clientY - prevMouse.y;
        prevMouse = { x: e.clientX, y: e.clientY };

        velTheta = -dx * 0.006;
        velPhi = -dy * 0.006;
        spherical.theta += velTheta;
        spherical.phi = Math.max(0.35, Math.min(1.45, spherical.phi + velPhi));
        updateCam();
      });

      window.addEventListener('mouseup', () => {
        isDragging = false;
        setTimeout(() => { this.isUserInteracting = false; }, 800);
      });

      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        spherical.radius = Math.max(7, Math.min(20, spherical.radius + e.deltaY * 0.012));
        updateCam();
      }, { passive: false });

      canvas.addEventListener('touchstart', (e) => {
        if (e.touches.length === 1) {
          isDragging = true;
          isPinching = false;
          this.isUserInteracting = true;
          velTheta = 0;
          velPhi = 0;
          prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        } else if (e.touches.length === 2) {
          isDragging = false;
          isPinching = true;
          this.isUserInteracting = true;
          velTheta = 0;
          velPhi = 0;
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          pinchStartDist = Math.hypot(dx, dy);
          pinchStartRadius = spherical.radius;
        }
      }, { passive: true });

      window.addEventListener('touchmove', (e) => {
        if (isPinching && e.touches.length === 2) {
          const dx = e.touches[0].clientX - e.touches[1].clientX;
          const dy = e.touches[0].clientY - e.touches[1].clientY;
          const dist = Math.hypot(dx, dy);
          if (pinchStartDist > 0) {
            const ratio = pinchStartDist / Math.max(10, dist);
            spherical.radius = Math.max(7.0, Math.min(20.0, pinchStartRadius * ratio));
            updateCam();
          }
        } else if (isDragging && e.touches.length === 1) {
          const dx = e.touches[0].clientX - prevMouse.x;
          const dy = e.touches[0].clientY - prevMouse.y;
          prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };

          velTheta = -dx * 0.006;
          velPhi = -dy * 0.006;
          spherical.theta += velTheta;
          spherical.phi = Math.max(0.35, Math.min(1.45, spherical.phi + velPhi));
          updateCam();
        }
      }, { passive: true });

      window.addEventListener('touchend', (e) => {
        if (e.touches.length === 0) {
          isDragging = false;
          isPinching = false;
          setTimeout(() => { this.isUserInteracting = false; }, 800);
        } else if (e.touches.length === 1) {
          isPinching = false;
          isDragging = true;
          prevMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
      });

      updateCam();
    },

    updateModel() {
      if (!this.deckMesh) return;

      // 1. Finish texture & material (PBR with normalMap and roughnessMap)
      const textures = getWoodTextures();
      const wood = textures?.[this.currentFinish] || textures?.['finish-oak'];
      if (wood && this.deckMesh.material) {
        this.deckMesh.material.map = wood.diffuse;
        this.deckMesh.material.normalMap = wood.normal || null;
        if (wood.normal) {
          this.deckMesh.material.normalScale = new THREE.Vector2(0.55, 0.55);
        }
        this.deckMesh.material.roughnessMap = wood.roughnessMap || null;
        this.deckMesh.material.roughness = 1.0;
        this.deckMesh.material.metalness = wood.metalness || 0.02;
        this.deckMesh.material.envMapIntensity = 0.95;
        this.deckMesh.material.needsUpdate = true;
      }

      // 2. Length scale
      const scaleX = Number(this.currentLength) === 116 ? 1.36 : 1.0;
      this.deckMesh.scale.x = scaleX;

      if (this.legsGroup) {
        const legOffset = 3.6 * scaleX;
        this.legsGroup.children[0].position.x = -legOffset;
        this.legsGroup.children[1].position.x = legOffset;
        this.corkGroup.children[0].position.x = -legOffset;
        this.corkGroup.children[1].position.x = legOffset;
      }
      if (this.shadowMesh) {
        this.shadowMesh.scale.x = scaleX;
      }

      // Status badge
      if (options.statusBadgeId) {
        const badge = document.getElementById(options.statusBadgeId);
        if (badge) {
          const woodName = this.currentFinish === 'finish-walnut' ? 'Американский орех' : (this.currentFinish === 'finish-black' ? 'Чёрное дерево' : 'Кавказский дуб 22 мм');
          badge.textContent = `Focus Station • ${woodName} • ${this.currentLength} см • Сплав Д16Т • Т-паз 45°`;
        }
      }

      this.updateCompatibilityAlert();
    },

    setFinish(finishId) {
      this.currentFinish = finishId;
      this.updateModel();
    },

    setLength(len) {
      this.currentLength = Number(len);
      this.updateModel();
    },

    toggleExplode() {
      this.isExploded = !this.isExploded;
      return this.isExploded;
    },

    toggleAutoRotate() {
      this.autoRotate = !this.autoRotate;
      return this.autoRotate;
    },

    setLighting(mode) {
      this.lightingMode = mode;
      if (mode === 'cyber') {
        this.lights.ambient.color.setHex(0x1e1b4b);
        this.lights.dir.color.setHex(0x06b6d4);
        this.lights.rim.color.setHex(0xec4899);
        if (this.renderer && typeof THREE.ACESFilmicToneMapping !== 'undefined') {
          this.renderer.toneMappingExposure = 1.18;
        }
      } else if (mode === 'sunset') {
        this.lights.ambient.color.setHex(0x7c2d12);
        this.lights.dir.color.setHex(0xfb923c);
        this.lights.rim.color.setHex(0xfacc15);
        if (this.renderer && typeof THREE.ACESFilmicToneMapping !== 'undefined') {
          this.renderer.toneMappingExposure = 1.15;
        }
      } else {
        // studio
        this.lights.ambient.color.setHex(0xffffff);
        this.lights.dir.color.setHex(0xffffff);
        this.lights.rim.color.setHex(0x60a5fa);
        if (this.renderer && typeof THREE.ACESFilmicToneMapping !== 'undefined') {
          this.renderer.toneMappingExposure = 1.12;
        }
      }
      if (this.monitorsGroup && this.currentMonitorPreset !== 'none') {
        this.updateMonitors();
      }
    }
  };
}

// 1. Configurator 3D Studio Instance
export const focusStation3DStudio = create3DSceneController({
  canvasId: 'config3dCanvas',
  containerId: 'config3dViewport',
  autoRotateDefault: false
});

// Configurator-specific module sync
export const originalConfigUpdate = focusStation3DStudio.updateModel.bind(focusStation3DStudio);
focusStation3DStudio.updateModel = function() {
  this.currentFinish = state.config.finishId;
  this.currentLength = state.config.lengthId;
  originalConfigUpdate();

  // Laser Engraved Badge in modal
  if (this.badgeMesh) {
    this.badgeMesh.visible = Boolean(state.config.engravingEnabled);
    if (state.config.engravingEnabled) {
      this.updateBadgeTexture(state.config.engravingText, state.config.engravingFont, state.config.engravingMaterial);
    }
  }

  // Addon modules in modal
  if (this.modulesGroup) {
    const hasAddons = state.config.selectedAddonIds.length > 0;
    const trackWrap = document.getElementById('config3dTrackWrap');
    if (trackWrap) trackWrap.style.display = hasAddons ? 'flex' : 'none';

    this.modulesGroup.children.forEach(child => {
      child.visible = state.config.selectedAddonIds.includes(child.name);
    });
  }
};

focusStation3DStudio.setModulePosition = function(pct) {
  const offset = (Number(pct) / 100) * 2.6;
  if (this.modulesGroup) {
    this.modulesGroup.position.x = offset;
  }
};

// 2. Production Section 3D Studio Instance (Embedded in Page)
export const production3DStudio = create3DSceneController({
  canvasId: 'production3dCanvas',
  containerId: 'prod3dViewport',
  statusBadgeId: 'prod3dStatusBadge',
  autoRotateDefault: true
});

export const initProduction3DStudio = () => {
  const container = document.getElementById('prod3dViewport');
  if (!container) return;

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          obs.disconnect();
          ensureThreeLoaded(() => {
            if (!production3DStudio.isInitialized) {
              production3DStudio.init();
            }
          });
        }
      });
    }, { rootMargin: '600px 0px' });
    observer.observe(container);
  } else {
    ensureThreeLoaded(() => {
      if (!production3DStudio.isInitialized) {
        production3DStudio.init();
      }
    });
  }
};

export const setProduction3dFinish = (finishId) => {
  soundEngine.play('click');
  ensureThreeLoaded(() => {
    production3DStudio.setFinish(finishId);
  });
  document.querySelectorAll('#prod3dFinishPills .prod-pill').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-finish') === finishId);
  });
};

export const setProduction3dLength = (len) => {
  soundEngine.play('click');
  ensureThreeLoaded(() => {
    production3DStudio.setLength(len);
  });
  document.querySelectorAll('#prod3dLengthPills .prod-pill').forEach(btn => {
    btn.classList.toggle('active', Number(btn.getAttribute('data-len')) === Number(len));
  });
};

export const setProduction3dLighting = (mode) => {
  soundEngine.play('click');
  ensureThreeLoaded(() => {
    production3DStudio.setLighting(mode);
  });
  document.querySelectorAll('#prod3dLightPills .prod-pill').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-light') === mode);
  });
};

export const toggleProduction3dExplode = () => {
  soundEngine.play('click');
  ensureThreeLoaded(() => {
    const isExp = production3DStudio.toggleExplode();
    const btn = document.getElementById('btnProd3dExplode');
    if (btn) btn.classList.toggle('active', isExp);
    showToast(isExp ? '3D Взрыв-схема: компоненты разнесены' : '3D Сборка Focus Station');
  });
};

export const toggleProduction3dAutoRotate = () => {
  soundEngine.play('click');
  ensureThreeLoaded(() => {
    const rotating = production3DStudio.toggleAutoRotate();
    const btn = document.getElementById('btnProd3dAutoRotate');
    if (btn) btn.classList.toggle('active', rotating);
    showToast(rotating ? 'Авто-вращение 360° включено' : 'Авто-вращение остановлено');
  });
};

export const toggleProduction3dAddon = (addonId) => {
  soundEngine.play('click');
  ensureThreeLoaded(() => {
    if (!production3DStudio.modulesGroup) return;
    const item = production3DStudio.modulesGroup.getObjectByName(addonId);
    let isVisible = false;
    if (item) {
      item.visible = !item.visible;
      isVisible = item.visible;
    }
    const btn = document.querySelector(`#prod3dAddonPills [data-addon="${addonId}"]`);
    if (btn) btn.classList.toggle('active', isVisible);

    let label = 'Модуль';
    if (addonId === 'addon-laptop-stand-open') label = 'Кронштейн ноутбука';
    else if (addonId === 'addon-headphone-stand') label = 'Стойка наушников';
    else if (addonId === 'addon-phone-dock') label = 'Док-станция для телефона';
    showToast(isVisible ? `✨ ${label} установлен на Т-паз 45°` : `${label} снят с подставки`);
  });
};

export const setConfigViewMode = (mode) => {
  soundEngine.play('toggle');
  const btn2d = document.getElementById('configView2dBtn');
  const btn3d = document.getElementById('configView3dBtn');
  const wrap2d = document.getElementById('config2dPreviewWrap');
  const wrap3d = document.getElementById('config3dViewport');

  if (mode === '3d') {
    btn2d?.classList.remove('active');
    btn3d?.classList.add('active');
    if (wrap2d) wrap2d.style.display = 'none';
    if (wrap3d) {
      wrap3d.style.display = 'block';
      ensureThreeLoaded(() => {
        focusStation3DStudio.init();
        focusStation3DStudio.start();
      });
    }
  } else {
    btn3d?.classList.remove('active');
    btn2d?.classList.add('active');
    if (wrap3d) wrap3d.style.display = 'none';
    if (wrap2d) wrap2d.style.display = 'block';
    if (typeof focusStation3DStudio !== 'undefined' && focusStation3DStudio.stop) {
      focusStation3DStudio.stop();
    }
  }
};

export const toggle3dExplode = () => ensureThreeLoaded(() => focusStation3DStudio.toggleExplode());
export const set3dLighting = (mode) => ensureThreeLoaded(() => focusStation3DStudio.setLighting(mode));
export const update3dModulePosition = (val) => ensureThreeLoaded(() => focusStation3DStudio.setModulePosition(val));

export const set3dMonitorPreset = (preset) => {
  soundEngine.play('click');
  ensureThreeLoaded(() => {
    focusStation3DStudio.setMonitorPreset(preset);
  });
};

export const setProduction3dMonitorPreset = (preset) => {
  soundEngine.play('click');
  ensureThreeLoaded(() => {
    production3DStudio.setMonitorPreset(preset);
  });
};

export const switchShelfTo116FromWarning = () => {
  soundEngine.play('snap');
  selectConfigLength('116');
  ensureThreeLoaded(() => {
    focusStation3DStudio.setLength(116);
  });
  showToast('✓ Выбран размер Focus Station 116 см для двух мониторов!', 'success');
};

// --- HERO VIDEO AUTOPLAY HELPER ---
export const initHeroVideo = () => {
  const video = document.querySelector('.hero-video-bg');
  if (!video) return;

  // Check for mobile or slow connection
  const isMobile = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || window.innerWidth < 768 || ('connection' in navigator && (navigator.connection.saveData || navigator.connection.effectiveType === '2g' || navigator.connection.effectiveType === '3g'));

  // On mobile devices, keep crisp preloaded poster image to guarantee sub-second LCP
  if (isMobile) {
    video.removeAttribute('autoplay');
    video.preload = 'none';
    return;
  }

  // 1. Mandatory attributes for iOS / Safari / Chrome autoplay policies
  video.muted = true;
  video.defaultMuted = true;
  video.autoplay = true;
  video.loop = true;
  video.setAttribute('muted', '');
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', 'true');
  video.setAttribute('autoplay', '');

  // 2. Resolve CDN URL if running in Tilda / headless environment
  const source = video.querySelector('source');
  if (source) {
    const rawSrc = source.getAttribute('data-src') || source.getAttribute('src');
    if (rawSrc && typeof window.getGeekNookAssetUrl === 'function') {
      const resolved = window.getGeekNookAssetUrl(rawSrc);
      source.src = resolved;
      video.src = resolved;
    } else if (rawSrc && !video.src) {
      video.src = source.src || rawSrc;
    }
  }

  const startPlay = () => {
    try {
      video.load();
    } catch (e) {}

    const tryPlay = () => {
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          const unlockPlay = () => {
            video.play().catch(() => {});
            ['click', 'touchstart', 'scroll', 'keydown', 'pointerdown'].forEach(ev => {
              window.removeEventListener(ev, unlockPlay);
            });
          };
          ['click', 'touchstart', 'scroll', 'keydown', 'pointerdown'].forEach(ev => {
            window.addEventListener(ev, unlockPlay, { once: true, passive: true });
          });
        });
      }
    };

    if (video.readyState >= 2) {
      tryPlay();
    } else {
      video.addEventListener('canplay', tryPlay, { once: true });
      tryPlay();
    }
  };

  if (document.readyState === 'complete') {
    setTimeout(startPlay, 100);
  } else {
    window.addEventListener('load', () => setTimeout(startPlay, 100), { once: true });
  }
};

// --- GOOGLE ANTIGRAVITY INTERACTIVE 3D PARTICLE SPHERE ---
export const initAntigravitySphere = () => {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  const canvas = document.getElementById('antigravityCanvas');
  const hero = document.getElementById('hero');
  if (!canvas || !hero) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  let width = 0;
  let height = 0;

  const resize = () => {
    width = hero.clientWidth || window.innerWidth;
    height = hero.clientHeight || 700;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
  };
  resize();
  window.addEventListener('resize', resize, { passive: true });

  // Optimized particle distribution on 3D sphere (Fibonacci lattice)
  const isMobile = (hero.clientWidth || window.innerWidth) < 768;
  const PARTICLE_COUNT = isMobile ? 120 : 220;
  const SPHERE_RADIUS = Math.min(width, height) > 800 ? 175 : 135;
  const particles = [];
  const goldenRatio = (1 + Math.sqrt(5)) / 2;

  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const theta = (2 * Math.PI * i) / goldenRatio;
    const phi = Math.acos(1 - (2 * (i + 0.5)) / PARTICLE_COUNT);

    const x = Math.sin(phi) * Math.cos(theta);
    const y = Math.cos(phi);
    const z = Math.sin(phi) * Math.sin(theta);

    // Google Antigravity / DeepMind palette: Cyan, Electric Blue, Violet, Light Pearl
    const colorType = i % 5;
    let cr = 56, cg = 189, cb = 248; // cyan
    if (colorType === 0) { cr = 37; cg = 99; cb = 235; } // electric blue
    else if (colorType === 1) { cr = 129; cg = 140; cb = 248; } // violet
    else if (colorType === 2) { cr = 224; cg = 242; cb = 254; } // pearl white
    else if (colorType === 3) { cr = 14; cg = 165; cb = 233; } // sky

    particles.push({
      origX: x * SPHERE_RADIUS,
      origY: y * SPHERE_RADIUS,
      origZ: z * SPHERE_RADIUS,
      dispX: 0,
      dispY: 0,
      dispZ: 0,
      baseSize: 1.4 + Math.random() * 1.6,
      r: cr,
      g: cg,
      b: cb,
      projX: 0,
      projY: 0,
      projZ: 0,
      projScale: 1
    });
  }

  let isVisible = true;
  let isMouseInside = false;

  // Resting target position on right side of hero
  let currentX = width * 0.72;
  let currentY = height * 0.48;
  let targetX = currentX;
  let targetY = currentY;

  // 3D rotation angles & velocities
  let rotX = 0.25;
  let rotY = 0;
  let rotVelX = 0.003;
  let rotVelY = 0.005;

  let mouseClientX = 0;
  let mouseClientY = 0;
  let prevMouseX = 0;
  let prevMouseY = 0;

  let shockwaveRadius = 0;
  let shockwaveActive = false;

  // Track mouse across the entire hero / screen without boundaries
  window.addEventListener('mousemove', (e) => {
    const rect = hero.getBoundingClientRect();
    if (e.clientY >= rect.top - 40 && e.clientY <= rect.bottom + 40) {
      const hx = e.clientX - rect.left;
      const hy = e.clientY - rect.top;

      isMouseInside = true;
      mouseClientX = hx;
      mouseClientY = hy;

      // Full freedom of movement across 100% of the screen width and height
      targetX = Math.max(0, Math.min(width, hx));
      targetY = Math.max(0, Math.min(height, hy));

      // Compute mouse velocity impulse for 3D rotation
      const dx = hx - prevMouseX;
      const dy = hy - prevMouseY;
      rotVelY += dx * 0.0004;
      rotVelX -= dy * 0.0004;
      prevMouseX = hx;
      prevMouseY = hy;
    } else {
      isMouseInside = false;
      targetX = width * 0.55;
      targetY = height * 0.48;
    }
  }, { passive: true });

  window.addEventListener('click', (e) => {
    const rect = hero.getBoundingClientRect();
    if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
      shockwaveActive = true;
      shockwaveRadius = 10;
    }
  });

  // Auto-pause when hero is scrolled out of viewport
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        isVisible = entry.isIntersecting;
        if (isVisible && !rafId) {
          render();
        }
      });
    }, { threshold: 0.05 });
    observer.observe(hero);
  }

  let rafId = null;
  let tick = 0;

  const render = () => {
    if (!isVisible) {
      rafId = null;
      return;
    }

    tick++;

    // Smooth spring inertia tracking towards mouse cursor
    currentX += (targetX - currentX) * 0.08;
    currentY += (targetY - currentY) * 0.08;

    // Ambient floating levitation
    const hoverOscX = Math.sin(tick * 0.016) * 8;
    const hoverOscY = Math.cos(tick * 0.012) * 12;
    const sphereCenterX = currentX + hoverOscX;
    const sphereCenterY = currentY + hoverOscY;

    // Damped rotation with ambient drift
    rotVelX *= 0.94;
    rotVelY *= 0.94;
    rotY += rotVelY + 0.0035;
    rotX += rotVelX + 0.0016;

    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX);
    const sinX = Math.sin(rotX);

    // Radial shockwave on click
    if (shockwaveActive) {
      shockwaveRadius += 10;
      if (shockwaveRadius > SPHERE_RADIUS * 2.6) {
        shockwaveActive = false;
        shockwaveRadius = 0;
      }
    }

    ctx.clearRect(0, 0, width, height);

    const focalLength = 340;

    // Update and project particles
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = particles[i];

      // 3D rotation Y
      const x1 = p.origX * cosY - p.origZ * sinY;
      const z1 = p.origZ * cosY + p.origX * sinY;

      // 3D rotation X
      const y2 = p.origY * cosX - z1 * sinX;
      const z2 = z1 * cosX + p.origY * sinX;
      const x2 = x1;

      const px = x2 + p.dispX;
      const py = y2 + p.dispY;
      const pz = z2 + p.dispZ;

      const scale = focalLength / (focalLength + pz + SPHERE_RADIUS * 0.8);
      const screenX = sphereCenterX + px * scale;
      const screenY = sphereCenterY + py * scale;

      // Antigravity cursor repulsion
      if (isMouseInside) {
        const mdx = screenX - mouseClientX;
        const mdy = screenY - mouseClientY;
        const distToMouse = Math.sqrt(mdx * mdx + mdy * mdy);
        const repulseDist = 135;

        if (distToMouse < repulseDist && distToMouse > 0.001) {
          const force = Math.pow(1 - distToMouse / repulseDist, 2) * 38;
          p.dispX += (mdx / distToMouse) * force;
          p.dispY += (mdy / distToMouse) * force;
        }
      }

      // Shockwave displacement
      if (shockwaveActive) {
        const distFromCenter = Math.sqrt(px * px + py * py + pz * pz);
        const waveDiff = Math.abs(distFromCenter - shockwaveRadius);
        if (waveDiff < 28) {
          const waveForce = (1 - waveDiff / 28) * 20;
          const norm = distFromCenter > 0 ? waveForce / distFromCenter : 0;
          p.dispX += px * norm;
          p.dispY += py * norm;
          p.dispZ += pz * norm;
        }
      }

      // Spring return to spherical surface
      p.dispX *= 0.88;
      p.dispY *= 0.88;
      p.dispZ *= 0.88;

      p.projX = screenX;
      p.projY = screenY;
      p.projZ = pz;
      p.projScale = scale;
    }

    // Sort by depth for correct blending
    particles.sort((a, b) => a.projZ - b.projZ);

    // Ambient radial back glow
    const auraGrad = ctx.createRadialGradient(
      sphereCenterX,
      sphereCenterY,
      SPHERE_RADIUS * 0.2,
      sphereCenterX,
      sphereCenterY,
      SPHERE_RADIUS * 1.45
    );
    auraGrad.addColorStop(0, 'rgba(43, 112, 240, 0.16)');
    auraGrad.addColorStop(0.5, 'rgba(37, 99, 235, 0.05)');
    auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(sphereCenterX, sphereCenterY, SPHERE_RADIUS * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Constellation lines for front-facing particles
    ctx.lineWidth = 0.65;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p1 = particles[i];
      if (p1.projZ < 0) continue;

      for (let j = i + 1; j < Math.min(i + 8, PARTICLE_COUNT); j++) {
        const p2 = particles[j];
        if (p2.projZ < 0) continue;

        const ddx = p1.projX - p2.projX;
        const ddy = p1.projY - p2.projY;
        const lineDist = Math.sqrt(ddx * ddx + ddy * ddy);

        if (lineDist < 36) {
          const lineAlpha = (1 - lineDist / 36) * 0.28 * (p1.projZ / SPHERE_RADIUS);
          ctx.strokeStyle = `rgba(96, 165, 250, ${Math.max(0, lineAlpha)})`;
          ctx.beginPath();
          ctx.moveTo(p1.projX, p1.projY);
          ctx.lineTo(p2.projX, p2.projY);
          ctx.stroke();
        }
      }
    }

    // Draw particles with depth-attenuated glow (zero shadowBlur overhead)
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = particles[i];
      const zNorm = (p.projZ + SPHERE_RADIUS) / (SPHERE_RADIUS * 2);
      const alpha = Math.max(0.12, Math.min(0.95, 0.15 + zNorm * 0.8));
      const radius = Math.max(0.8, p.baseSize * p.projScale * (0.6 + zNorm * 0.7));

      if (zNorm > 0.65) {
        // Soft glowing halo for prominent front particles
        ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${alpha * 0.25})`;
        ctx.beginPath();
        ctx.arc(p.projX, p.projY, radius * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp luminous particle core
      ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${zNorm > 0.55 ? alpha : alpha * 0.55})`;
      ctx.beginPath();
      ctx.arc(p.projX, p.projY, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    rafId = requestAnimationFrame(render);
  };

  render();
};

