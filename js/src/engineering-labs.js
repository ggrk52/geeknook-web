// GeekNook module: engineering-labs.js
import { escapeHTML, formatPrice, modalManager, showToast, soundEngine, trackGoal } from './core.js';
import { copyToClipboard } from './cart-checkout.js';
import { closeModal, openConfigurator } from './catalog-modals.js';
import { production3DStudio } from './three-studio.js';

// --- PRODUCTION SEQUENTIAL BLOCKS & SCROLLING & EXPLODED BLUEPRINT & FEA STRESS LAB ---
export const scrollToProductionBlock = (blockId) => {
  soundEngine.play('click');
  const mapping = {
    'photos': 'productionPhotosView',
    '3d': 'production3dStudioView',
    'blueprint': 'productionExplodedView',
    'stress': 'productionStressView'
  };
  const targetId = mapping[blockId] || blockId;
  const targetEl = document.getElementById(targetId);
  if (targetEl) {
    const yOffset = -90;
    const y = targetEl.getBoundingClientRect().top + window.pageYOffset + yOffset;
    window.scrollTo({ top: y, behavior: 'smooth' });
  }

  document.querySelectorAll('.production-view-tabs .prod-tab-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  const activeBtn = Array.from(document.querySelectorAll('.production-view-tabs .prod-tab-btn')).find(b => {
    const fn = b.getAttribute('onclick') || '';
    return fn.includes(`'${blockId}'`);
  });
  if (activeBtn) activeBtn.classList.add('active');

  if (blockId === '3d' && !production3DStudio.isInitialized) {
    production3DStudio.init();
  } else if (blockId === 'stress') {
    initFeaLab();
  }
};

export const switchProductionTab = (tab = 'photos') => {
  scrollToProductionBlock(tab);
};

export const toggleHotspot = (btn) => {
  const hotspot = btn.closest('.blueprint-hotspot');
  if (!hotspot) return;
  const wasActive = hotspot.classList.contains('active');
  document.querySelectorAll('.blueprint-hotspot.active').forEach(h => h.classList.remove('active'));
  if (!wasActive) {
    hotspot.classList.add('active');
    soundEngine.play('click');
  }
};

// --- 1. FEA STRESS TEST & SOLID MECHANICS LAB ---
export const feaState = {
  weightKg: 25,
  isShockTesting: false,
  shockStartTime: 0
};

export const calculateFeaPhysics = (weightKg) => {
  const mass = Math.max(0, Math.min(85, Number(weightKg) || 0));
  const g = 9.81;
  const F = mass * g;
  const Leff = 0.72; // effective span between leg brackets
  const E = 12.5e9;  // Caucasian oak modulus 12.5 GPa
  const b = 0.23;    // beam width 230mm
  const h = 0.022;   // thickness 22mm
  const I = (b * Math.pow(h, 3)) / 12;

  const deltaMeters = (F * Math.pow(Leff, 3)) / (48 * E * I);
  const deltaMm = deltaMeters * 1000;

  const Mmax = (F * Leff) / 4;
  const sigmaPa = (Mmax * (h / 2)) / I;
  const sigmaMpa = sigmaPa / 1e6;

  const yieldStrengthMpa = 85.0;
  const safetyFactor = sigmaMpa > 0.1 ? (yieldStrengthMpa / sigmaMpa) : 99.9;

  return {
    mass,
    F,
    deltaMm: Number(deltaMm.toFixed(2)),
    sigmaMpa: Number(sigmaMpa.toFixed(1)),
    safetyFactor: Number(safetyFactor.toFixed(1))
  };
};

export let feaAnimationReq = null;
export let cachedFeaWidth = 0;
export let feaObserver = null;
export let isFeaVisible = true;

export const updateFeaDimensions = () => {
  const canvas = document.getElementById('feaStressCanvas');
  if (!canvas) return;
  cachedFeaWidth = canvas.clientWidth || canvas.parentElement?.clientWidth || 900;
};

export const renderFeaCanvas = () => {
  const canvas = document.getElementById('feaStressCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (!cachedFeaWidth) {
    cachedFeaWidth = canvas.clientWidth || 900;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = cachedFeaWidth;
  const h = 260;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  // Technical coordinate grid (millimeter rule background)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 25) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += 25) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  const { mass, deltaMm } = calculateFeaPhysics(feaState.weightKg);

  const beamY = 110;
  const beamHeight = 30;
  const padL = 90;
  const padR = w - 90;
  const beamW = padR - padL;
  const legW = 36;
  const legH = 80;

  // Draw Aircraft Aluminum D16T legs with bevels and Portuguese cork pads
  const drawLeg = (lx) => {
    // Cork foot pad (Portugal granulated cork with subtle texture)
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(lx - 2, beamY + beamHeight + legH - 10, legW + 4, 10);
    ctx.fillStyle = '#b45309';
    for (let cx = lx; cx < lx + legW; cx += 5) {
      ctx.fillRect(cx + (cx % 3), beamY + beamHeight + legH - 8, 2, 2);
    }

    // Aluminum leg bracket (D16T satin anodized)
    const legGrad = ctx.createLinearGradient(lx, 0, lx + legW, 0);
    legGrad.addColorStop(0, '#1e293b');
    legGrad.addColorStop(0.25, '#475569');
    legGrad.addColorStop(0.5, '#64748b');
    legGrad.addColorStop(0.75, '#334155');
    legGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = legGrad;
    ctx.fillRect(lx, beamY + beamHeight, legW, legH - 10);

    // Chamfer stroke
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(lx, beamY + beamHeight, legW, legH - 10);

    // Hex mounting bolt M5
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(lx + legW / 2, beamY + beamHeight + 14, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  drawLeg(padL + 18);
  drawLeg(padR - 18 - legW);

  // Shock impulse vibration calculation
  let vibrationDelta = 0;
  const elapsedShock = feaState.shockStartTime ? (performance.now() - feaState.shockStartTime) / 1000 : 999;
  if (feaState.isShockTesting) {
    if (elapsedShock < 0.55) {
      // 25 Hz oscillation damped by cork with exponential decay
      vibrationDelta = Math.sin(elapsedShock * Math.PI * 2 * 25) * Math.exp(-elapsedShock * 9.2) * 20;
    } else {
      feaState.isShockTesting = false;
    }
  }

  const visualDeflection = (deltaMm * 18) + vibrationDelta;

  // Finite Elements: 56 slices along length x 8 vertical thickness layers
  const numSlices = 56;
  const numLayers = 8;
  const sliceWidth = beamW / numSlices;

  for (let i = 0; i < numSlices; i++) {
    const xNorm = (i + 0.5) / numSlices;
    const flexShape = Math.sin(xNorm * Math.PI);
    const currDeflection = visualDeflection * flexShape;

    for (let j = 0; j < numLayers; j++) {
      const yNorm = (j / (numLayers - 1)) * 2 - 1; // -1 (top compression) to +1 (bottom tension)
      const cellX = padL + i * sliceWidth;
      const cellY = beamY + (j * (beamHeight / numLayers)) + currDeflection;
      const cellH = (beamHeight / numLayers) + 0.6;

      // Stress profile: compression on top, tension on bottom
      const stressRatio = -yNorm * flexShape * Math.min(1, mass / 70);

      let color = '#10b981';
      if (stressRatio > 0.05) {
        const blueIntensity = Math.min(1, stressRatio * 1.6);
        color = `rgb(${Math.round(29 * (1 - blueIntensity))}, ${Math.round(78 + 90 * (1 - blueIntensity))}, ${Math.round(216 * blueIntensity + 100)})`;
      } else if (stressRatio < -0.05) {
        const redIntensity = Math.min(1, -stressRatio * 1.6);
        color = `rgb(${Math.round(239 * redIntensity + 16 * (1 - redIntensity))}, ${Math.round(185 * (1 - redIntensity * 0.7))}, 30)`;
      }

      ctx.fillStyle = color;
      ctx.fillRect(cellX, cellY, sliceWidth + 0.6, cellH);
    }
  }

  // Top surface curve highlight (clearcoat reflection)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i <= numSlices; i++) {
    const xNorm = i / numSlices;
    const flexShape = Math.sin(xNorm * Math.PI);
    const currDeflection = visualDeflection * flexShape;
    const px = padL + i * sliceWidth;
    const py = beamY + currDeflection;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Neutral axis dashed line
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= numSlices; i++) {
    const xNorm = i / numSlices;
    const flexShape = Math.sin(xNorm * Math.PI);
    const currDeflection = visualDeflection * flexShape;
    const px = padL + i * sliceWidth;
    const py = beamY + (beamHeight / 2) + currDeflection;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Force vector and pulsating target ring
  if (mass > 0) {
    const centerX = w / 2;
    const centerY = beamY + visualDeflection;
    const arrowLen = 32 + Math.min(45, mass * 0.5);

    // Radar target ring on surface
    const pulseR = 9 + Math.sin(performance.now() * 0.006) * 3;
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(centerX, centerY, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#f59e0b';
    ctx.fillStyle = '#f59e0b';
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    ctx.moveTo(centerX, centerY - arrowLen);
    ctx.lineTo(centerX, centerY - 6);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(centerX - 6, centerY - 14);
    ctx.lineTo(centerX + 6, centerY - 14);
    ctx.lineTo(centerX, centerY - 4);
    ctx.closePath();
    ctx.fill();

    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#f59e0b';
    ctx.textAlign = 'center';
    ctx.fillText(`F = ${(mass * 9.81).toFixed(0)} N (${mass} кг)`, centerX, centerY - arrowLen - 8);
  }

  // High-Tech Vibration Oscilloscope in top-right corner
  const oscW = 210;
  const oscH = 75;
  const oscX = w - oscW - 14;
  const oscY = 12;

  ctx.fillStyle = 'rgba(10, 15, 26, 0.9)';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(oscX, oscY, oscW, oscH, 8) : ctx.rect(oscX, oscY, oscW, oscH);
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Phosphor grid lines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 0.75;
  for (let gx = oscX + 26; gx < oscX + oscW; gx += 26) {
    ctx.beginPath(); ctx.moveTo(gx, oscY + 18); ctx.lineTo(gx, oscY + oscH - 6); ctx.stroke();
  }
  for (let gy = oscY + 22; gy < oscY + oscH; gy += 18) {
    ctx.beginPath(); ctx.moveTo(oscX + 6, gy); ctx.lineTo(oscX + oscW - 6, gy); ctx.stroke();
  }

  // Oscilloscope Header
  ctx.font = 'bold 9px monospace';
  ctx.fillStyle = '#38bdf8';
  ctx.textAlign = 'left';
  ctx.fillText('OSCILLOSCOPE // 25Hz CORK DAMPING', oscX + 8, oscY + 13);
  ctx.textAlign = 'right';
  ctx.fillStyle = feaState.isShockTesting ? '#ef4444' : '#10b981';
  ctx.fillText(feaState.isShockTesting ? '● SAMPLING' : '● DAMPED', oscX + oscW - 8, oscY + 13);

  // Waveform curve
  const midY = oscY + 45;
  const oscPlotW = oscW - 20;
  ctx.beginPath();
  ctx.strokeStyle = feaState.isShockTesting ? '#38bdf8' : '#10b981';
  ctx.lineWidth = 1.5;
  for (let ox = 0; ox <= oscPlotW; ox++) {
    const tSec = (ox / oscPlotW) * 0.45;
    const amp = Math.sin(tSec * Math.PI * 2 * 25) * Math.exp(-tSec * 9.5) * 20;
    const px = oscX + 10 + ox;
    const py = midY + amp;
    if (ox === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Sweep dot cursor if shock test active
  if (feaState.isShockTesting && elapsedShock < 0.45) {
    const dotX = oscX + 10 + (elapsedShock / 0.45) * oscPlotW;
    const dotY = midY + Math.sin(elapsedShock * Math.PI * 2 * 25) * Math.exp(-elapsedShock * 9.5) * 20;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Oscilloscope footer
  ctx.font = '8px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.fillText('ζ = 0.38 (Пробка 2мм)', oscX + 10, oscY + oscH - 4);
  ctx.textAlign = 'right';
  ctx.fillText('Время: 0.14 с', oscX + oscW - 10, oscY + oscH - 4);

  if (feaState.isShockTesting) {
    if (isFeaVisible && activeLabTab === 'fea') {
      feaAnimationReq = requestAnimationFrame(renderFeaCanvas);
    } else {
      feaState.isShockTesting = false;
      feaAnimationReq = null;
    }
  }
};

export const updateFeaWeight = (val) => {
  feaState.weightKg = Number(val);
  const { deltaMm, sigmaMpa, safetyFactor } = calculateFeaPhysics(feaState.weightKg);

  const weightDisplay = document.getElementById('feaWeightDisplay');
  const slider = document.getElementById('feaWeightSlider');
  const deflEl = document.getElementById('feaDeflectionVal');
  const stressEl = document.getElementById('feaStressVal');
  const safetyEl = document.getElementById('feaSafetyVal');

  if (slider && Number(slider.value) !== feaState.weightKg) slider.value = feaState.weightKg;

  if (weightDisplay) {
    let desc = 'Легкая нагрузка';
    if (feaState.weightKg <= 10) desc = 'Монитор 24"';
    else if (feaState.weightKg <= 25) desc = 'Studio Display / Два экрана';
    else if (feaState.weightKg <= 50) desc = 'Два тяжелых моноблока';
    else desc = 'Вес взрослого человека';
    weightDisplay.textContent = `${feaState.weightKg} кг (${desc})`;
  }

  if (deflEl) deflEl.textContent = `${deltaMm} мм`;
  if (stressEl) stressEl.textContent = `${sigmaMpa} МПа`;
  if (safetyEl) {
    safetyEl.textContent = `${safetyFactor}x (${safetyFactor >= 4 ? 'Авиационный' : 'Стандарт'})`;
    safetyEl.style.color = safetyFactor >= 3 ? '#10b981' : '#f59e0b';
  }

  document.querySelectorAll('#feaPresetsRow .fea-preset-chip').forEach(chip => {
    const match = chip.textContent.includes(`${feaState.weightKg} кг`);
    chip.classList.toggle('active', match);
  });

  renderFeaCanvas();
};

export const setFeaPreset = (weight) => {
  soundEngine.play('click');
  trackGoal('FEA_RUN', { weight });
  updateFeaWeight(weight);
};

export const runFeaShockTest = () => {
  soundEngine.play('cart');
  feaState.isShockTesting = true;
  feaState.shockStartTime = performance.now();
  showToast('Дроп-тест: импульс 10 кг погашен пробковыми демпферами за 0.14 с!');
  if (feaAnimationReq) cancelAnimationFrame(feaAnimationReq);
  renderFeaCanvas();
};

export const initFeaLab = () => {
  updateFeaDimensions();
  window.addEventListener('resize', () => {
    updateFeaDimensions();
    renderFeaCanvas();
  }, { passive: true });

  const canvas = document.getElementById('feaStressCanvas');
  if (canvas && 'IntersectionObserver' in window && !feaObserver) {
    feaObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        isFeaVisible = entry.isIntersecting && entry.intersectionRatio > 0;
        if (!isFeaVisible && feaAnimationReq) {
          cancelAnimationFrame(feaAnimationReq);
          feaAnimationReq = null;
          feaState.isShockTesting = false;
        }
      });
    }, { threshold: [0, 0.05] });
    feaObserver.observe(canvas.parentElement || canvas);
  }

  updateFeaWeight(feaState.weightKg);
};

// --- 2. GEEKNOOK 360° STEALTH CABLE MANAGEMENT & DESK WORKBENCH ---
export const cableState = {
  mode: 'magnetic', // 'magnetic' (Stealth Zen), 'chaos', 'xray'
  draggedPoint: null,
  draggedCable: null,
  mousePos: { x: 0, y: 0 },
  hoveredCable: null,
  hoveredPoint: null,
  cables: [],
  isInitialized: false,
  animFrame: null,
  devices: {
    monitor: true,
    macbook: true,
    iphone: true,
    screenbar: true
  },
  stealthProgress: 1.0, // 0 = full chaos, 1 = full stealth
  xrayProgress: 0.0,    // 0 = solid wood, 1 = blueprint glass
  keyboardProgress: 1.0,// 0 = out on desk, 1 = tucked under shelf
  snapSparks: [],
  simTick: 0
};

export const updateCableMetrics = () => {
  const mode = cableState.mode;
  const noiseVal = document.getElementById('cableMetricNoise');
  const noiseBadge = document.getElementById('cableMetricNoiseBadge');
  const noiseDesc = document.getElementById('cableMetricNoiseDesc');

  const spaceVal = document.getElementById('cableMetricSpace');
  const spaceBadge = document.getElementById('cableMetricSpaceBadge');
  const spaceDesc = document.getElementById('cableMetricSpaceDesc');

  const hiddenVal = document.getElementById('cableMetricHidden');
  const hiddenBadge = document.getElementById('cableMetricHiddenBadge');
  const hiddenDesc = document.getElementById('cableMetricHiddenDesc');

  const holdVal = document.getElementById('cableMetricHold');
  const holdBadge = document.getElementById('cableMetricHoldBadge');
  const holdDesc = document.getElementById('cableMetricHoldDesc');

  let activeDevCount = 0;
  if (cableState.devices.monitor) activeDevCount++;
  if (cableState.devices.macbook) activeDevCount++;
  if (cableState.devices.iphone) activeDevCount++;
  if (cableState.devices.screenbar) activeDevCount++;

  if (mode === 'chaos') {
    if (noiseVal) noiseVal.textContent = '94%';
    if (noiseBadge) {
      noiseBadge.textContent = 'Критический хаос';
      noiseBadge.className = 'cable-metric-badge badge-bad';
    }
    if (noiseDesc) noiseDesc.textContent = 'Провода хаотично разбросаны по столу, мешают мыши и создают визуальный шум';

    if (spaceVal) spaceVal.textContent = '-38%';
    if (spaceBadge) {
      spaceBadge.textContent = 'Захламлено';
      spaceBadge.className = 'cable-metric-badge badge-bad';
    }
    if (spaceDesc) spaceDesc.textContent = 'Провода и адаптеры отнимают рабочее место перед экраном';

    if (hiddenVal) hiddenVal.textContent = `0 из ${activeDevCount}`;
    if (hiddenBadge) {
      hiddenBadge.textContent = 'Все на виду';
      hiddenBadge.className = 'cable-metric-badge badge-bad';
    }
    if (hiddenDesc) hiddenDesc.textContent = 'Кабели свисают с торца стола без какой-либо фиксации';

    if (holdVal) holdVal.textContent = '0 кгс';
    if (holdBadge) {
      holdBadge.textContent = 'Нет замка';
      holdBadge.className = 'cable-metric-badge badge-bad';
    }
    if (holdDesc) holdDesc.textContent = 'Опасность случайно задеть шнур ногой или пролить кофе';
  } else if (mode === 'xray') {
    if (noiseVal) noiseVal.textContent = '0%';
    if (noiseBadge) {
      noiseBadge.textContent = 'Скрытая инженерия';
      noiseBadge.className = 'cable-metric-badge badge-tech';
    }
    if (noiseDesc) noiseDesc.textContent = 'Двухканальный Т-паз физически разделяет 220V и высокоскоростные линии данных';

    if (spaceVal) spaceVal.textContent = '+40%';
    if (spaceBadge) {
      spaceBadge.textContent = 'Клиренс 90 мм';
      spaceBadge.className = 'cable-metric-badge badge-good';
    }
    if (spaceDesc) spaceDesc.textContent = 'Под полку легко помещается полноразмерная клавиатура и планшет';

    if (hiddenVal) hiddenVal.textContent = `${activeDevCount} канала`;
    if (hiddenBadge) {
      hiddenBadge.textContent = 'Экранировано';
      hiddenBadge.className = 'cable-metric-badge badge-tech';
    }
    if (hiddenDesc) hiddenDesc.textContent = 'Высокочастотные экраны кабелей исключают электромагнитные наводки';

    if (holdVal) holdVal.textContent = '4× N52';
    if (holdBadge) {
      holdBadge.textContent = 'Т-паз Д16Т';
      holdBadge.className = 'cable-metric-badge badge-tech';
    }
    if (holdDesc) holdDesc.textContent = 'Неодимовые муфты удерживают корд с силой до 12 Ньютонов';
  } else {
    // Stealth Mode (Default Zen)
    if (noiseVal) noiseVal.textContent = '0%';
    if (noiseBadge) {
      noiseBadge.textContent = 'Идеальный Дзен';
      noiseBadge.className = 'cable-metric-badge badge-good';
    }
    if (noiseDesc) noiseDesc.textContent = 'Все провода скрыты под полкой в алюминиевом профиле Т-паза';

    if (spaceVal) spaceVal.textContent = '+40%';
    if (spaceBadge) {
      spaceBadge.textContent = 'Клавиатура спрятана';
      spaceBadge.className = 'cable-metric-badge badge-good';
    }
    if (spaceDesc) spaceDesc.textContent = 'Клавиатура и мышь легко убираются в нишу под подставку (90 мм)';

    if (hiddenVal) hiddenVal.textContent = `${activeDevCount} из ${activeDevCount}`;
    if (hiddenBadge) {
      hiddenBadge.textContent = '100% Stealth';
      hiddenBadge.className = 'cable-metric-badge badge-good';
    }
    if (hiddenDesc) hiddenDesc.textContent = 'Кабели питания, Thunderbolt 4 и MagSafe полностью невидимы';

    if (holdVal) holdVal.textContent = '4× N52';
    if (holdBadge) {
      holdBadge.textContent = '1.2 кг на отрыв';
      holdBadge.className = 'cable-metric-badge badge-good';
    }
    if (holdDesc) holdDesc.textContent = 'Неодимовые фиксаторы надежно удерживают кабели в желобе';
  }
};

export const toggleCableDevice = (deviceId) => {
  if (!cableState.devices.hasOwnProperty(deviceId)) return;
  cableState.devices[deviceId] = !cableState.devices[deviceId];
  soundEngine.play('click');

  const btnIdMap = {
    monitor: 'devToggleMonitor',
    macbook: 'devToggleMacbook',
    iphone: 'devToggleIPhone',
    screenbar: 'devToggleScreenbar'
  };

  const btn = document.getElementById(btnIdMap[deviceId]);
  if (btn) {
    btn.classList.toggle('active', cableState.devices[deviceId]);
  }

  const titles = {
    monitor: 'Studio Display 5K',
    macbook: 'MacBook Pro M3',
    iphone: 'iPhone MagSafe Stand',
    screenbar: 'Лампа ScreenBar'
  };

  showToast(`${titles[deviceId]}: ${cableState.devices[deviceId] ? 'подключен к сетапу' : 'отключен'}`);
  updateCableMetrics();
};

export const initCableSimulator = () => {
  const canvas = document.getElementById('cablePhysicsCanvas');
  if (!canvas || cableState.isInitialized) return;
  cableState.isInitialized = true;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 1200;
  let height = 540;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const parentEl = canvas.parentElement || document.getElementById('cableCanvasBox');
    const parentW = parentEl ? parentEl.clientWidth : 0;
    const parentH = parentEl ? parentEl.clientHeight : 0;

    if (rect.width > 0 && rect.height > 0) {
      width = rect.width;
      height = rect.height;
    } else if (parentW > 0) {
      width = parentW;
      height = parentH > 0 ? parentH : Math.round(Math.min(580, Math.max(340, width * 0.48)));
    } else {
      const container = document.querySelector('#labTabCables .cable-physics-card') || document.querySelector('.container');
      const contW = container ? container.clientWidth : 0;
      if (contW > 0) {
        width = contW;
        height = Math.round(Math.min(580, Math.max(340, width * 0.48)));
      } else {
        width = 1200;
        height = 540;
      }
    }
    width = Math.max(320, Math.round(width));
    height = Math.max(340, Math.round(height));
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
  };
  resize();
  window.addEventListener('resize', resize, { passive: true });

  // 4 Authentic Setup Cables
  const cableConfigs = [
    {
      id: 'tb4',
      device: 'macbook',
      name: 'Thunderbolt 4 Pro (MacBook M3)',
      color: '#334155',
      weaveColor: '#64748b',
      sheenColor: 'rgba(56, 189, 248, 0.6)',
      photonColor: '#38bdf8',
      width: 6.5,
      ledColor: '#38bdf8',
      spec: '40 Gbps // 100W PD // Оплетка Kevlar // Ø6.5mm',
      segs: 26,
      // Relative anchors
      getChaosTargets: (w, h, sX, sW, sY) => {
        const isMob = w < 640;
        const sc = isMob ? Math.max(0.55, Math.min(0.85, w / 520)) : 1.0;
        const mbW = (isMob ? 85 : 100) * sc;
        const mbX = isMob ? (sX - mbW - 8) : (sX - 85);
        const p0 = { x: mbX + mbW - 2, y: h * (isMob ? 0.54 : 0.62) };
        const pEnd = { x: w * 0.44, y: sY + 16 };
        return [p0, { x: sX + 10, y: h * 0.72 }, { x: w * 0.35, y: h * 0.80 }, { x: w * 0.40, y: h * 0.68 }, pEnd];
      },
      getStealthTargets: (w, h, sX, sW, sY) => {
        const isMob = w < 640;
        const sc = isMob ? Math.max(0.55, Math.min(0.85, w / 520)) : 1.0;
        const mbW = (isMob ? 85 : 100) * sc;
        const mbX = isMob ? (sX - mbW - 8) : (sX - 85);
        const p0 = { x: mbX + mbW - 2, y: h * (isMob ? 0.54 : 0.62) };
        const p1 = { x: sX - 6, y: sY + 18 };
        const pEnd = { x: sX + sW * 0.22, y: sY + 16 };
        return [p0, p1, pEnd];
      }
    },
    {
      id: 'display',
      device: 'monitor',
      name: 'DisplayPort 2.1 (Studio Display 5K)',
      color: '#0f172a',
      weaveColor: '#1e293b',
      sheenColor: 'rgba(251, 191, 36, 0.6)',
      photonColor: '#fbbf24',
      width: 7.0,
      ledColor: '#fbbf24',
      spec: '5K Retina @ 120Hz // 80 Gbps // Экранирован // Ø7.0mm',
      segs: 24,
      getChaosTargets: (w, h, sX, sW, sY) => {
        // Drooping messily behind monitor and pooling onto tabletop
        const p0 = { x: w * 0.50, y: sY - 40 };
        const pEnd = { x: w * 0.48, y: sY + 36 };
        return [p0, { x: w * 0.53, y: sY + 12 }, { x: w * 0.55, y: h * 0.66 }, { x: w * 0.51, y: h * 0.68 }, pEnd];
      },
      getStealthTargets: (w, h, sX, sW, sY) => {
        // Perfectly straight drop behind the monitor stand into slot 2
        const p0 = { x: w * 0.50, y: sY - 40 };
        const pEnd = { x: w * 0.50, y: sY + 16 };
        return [p0, pEnd];
      }
    },
    {
      id: 'magsafe',
      device: 'iphone',
      name: 'MagSafe 3 Fast Charge (iPhone Stand)',
      color: '#e2e8f0',
      weaveColor: '#cbd5e1',
      sheenColor: 'rgba(16, 185, 129, 0.7)',
      photonColor: '#10b981',
      width: 4.8,
      ledColor: '#10b981',
      spec: '140W Qi2 Fast Charge // Силикон // Ø4.8mm',
      segs: 24,
      getChaosTargets: (w, h, sX, sW, sY) => {
        const isMob = w < 640;
        const sc = isMob ? Math.max(0.55, Math.min(0.85, w / 520)) : 1.0;
        const phW = 32 * sc;
        const phX = isMob ? (sX + sW + 8 + phW / 2) : (sX + sW + 45);
        const p0 = { x: phX, y: h * (isMob ? 0.54 : 0.64) };
        const pEnd = { x: sX + sW * 0.78, y: sY + 16 };
        return [p0, { x: sX + sW + 6, y: h * 0.74 }, { x: sX + sW - 15, y: h * 0.78 }, { x: sX + sW - 30, y: h * 0.65 }, pEnd];
      },
      getStealthTargets: (w, h, sX, sW, sY) => {
        const isMob = w < 640;
        const sc = isMob ? Math.max(0.55, Math.min(0.85, w / 520)) : 1.0;
        const phW = 32 * sc;
        const phX = isMob ? (sX + sW + 8 + phW / 2) : (sX + sW + 45);
        const p0 = { x: phX, y: h * (isMob ? 0.54 : 0.64) };
        const p1 = { x: sX + sW + 6, y: sY + 18 };
        const pEnd = { x: sX + sW * 0.78, y: sY + 16 };
        return [p0, p1, pEnd];
      }
    },
    {
      id: 'power',
      device: 'monitor',
      name: 'AC Mains 220V (Блок питания)',
      color: '#18181b',
      weaveColor: '#27272a',
      sheenColor: 'rgba(249, 115, 22, 0.5)',
      photonColor: '#f97316',
      width: 8.5,
      ledColor: '#f97316',
      spec: '220V 16A Заземление // Скрытый лоток-ложемент // Ø8.5mm',
      segs: 28,
      getChaosTargets: (w, h, sX, sW, sY) => {
        // Ugly dangling cord to the floor with power brick
        const p0 = { x: w * 0.08, y: h - 25 };
        const pEnd = { x: w * 0.38, y: sY + 16 };
        return [p0, { x: w * 0.16, y: h - 45 }, { x: w * 0.22, y: h * 0.70 }, { x: w * 0.30, y: sY + 35 }, pEnd];
      },
      getStealthTargets: (w, h, sX, sW, sY) => {
        // Concealed vertical run along the back leg into rear cradle
        const p0 = { x: w * 0.08, y: h - 25 };
        const p1 = { x: sX + 24, y: h * 0.58 };
        const pEnd = { x: sX + sW * 0.38, y: sY + 16 };
        return [p0, p1, pEnd];
      }
    }
  ];

  const buildCables = () => {
    const isMobile = width < 640;
    const shelfW = isMobile ? Math.min(width * 0.58, 300) : Math.min(Math.max(width * 0.60, 480), 760);
    const shelfX = (width - shelfW) / 2;
    const shelfY = height * 0.42;

    cableState.cables = cableConfigs.map(cfg => {
      const isChaos = cableState.mode === 'chaos';
      const rawPoints = isChaos
        ? cfg.getChaosTargets(width, height, shelfX, shelfW, shelfY)
        : cfg.getStealthTargets(width, height, shelfX, shelfW, shelfY);

      // Generate smooth sampled points
      const points = [];
      const n = cfg.segs;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const idx = t * (rawPoints.length - 1);
        const i0 = Math.floor(idx);
        const i1 = Math.min(i0 + 1, rawPoints.length - 1);
        const frac = idx - i0;

        const px = rawPoints[i0].x + (rawPoints[i1].x - rawPoints[i0].x) * frac;
        const py = rawPoints[i0].y + (rawPoints[i1].y - rawPoints[i0].y) * frac;

        points.push({
          x: px,
          y: py,
          oldX: px,
          oldY: py,
          targetX: px,
          targetY: py,
          pinned: i === 0 || i === n
        });
      }

      const constraints = [];
      for (let i = 0; i < n; i++) {
        const p1 = points[i];
        const p2 = points[i + 1];
        const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        constraints.push({ p1, p2, length: len });
      }

      return { ...cfg, points, constraints };
    });
  };
  buildCables();

  // Resize rebuild
  window.addEventListener('resize', () => {
    resize();
    buildCables();
  }, { passive: true });

  // Interactive pointer handling with cached rect (zero layout thrashing)
  let cachedCanvasRect = null;
  const updateCanvasRect = () => {
    if (canvas) cachedCanvasRect = canvas.getBoundingClientRect();
  };

  window.addEventListener('resize', () => { cachedCanvasRect = null; }, { passive: true });
  window.addEventListener('scroll', () => { cachedCanvasRect = null; }, { passive: true });

  const getPos = (e) => {
    if (!cachedCanvasRect) updateCanvasRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - (cachedCanvasRect ? cachedCanvasRect.left : 0),
      y: clientY - (cachedCanvasRect ? cachedCanvasRect.top : 0)
    };
  };

  canvas.addEventListener('mousedown', (e) => {
    updateCanvasRect();
    const pos = getPos(e);
    cableState.mousePos = pos;
    let closest = null;
    let closestCable = null;
    let minDist = 40;

    cableState.cables.forEach(c => {
      if (!cableState.devices[c.device]) return;
      c.points.forEach(p => {
        if (p.pinned) return;
        const d = Math.hypot(p.x - pos.x, p.y - pos.y);
        if (d < minDist) {
          minDist = d;
          closest = p;
          closestCable = c;
        }
      });
    });

    cableState.draggedPoint = closest;
    cableState.draggedCable = closestCable;
    if (closest) soundEngine.play('click');
  });

  window.addEventListener('mousemove', (e) => {
    const pos = getPos(e);
    cableState.mousePos = pos;

    let hovered = null;
    let hoveredPt = null;
    let minHovDist = 32;

    cableState.cables.forEach(c => {
      if (!cableState.devices[c.device]) return;
      c.points.forEach(p => {
        const d = Math.hypot(p.x - pos.x, p.y - pos.y);
        if (d < minHovDist) {
          minHovDist = d;
          hovered = c;
          hoveredPt = p;
        }
      });
    });

    cableState.hoveredCable = hovered;
    cableState.hoveredPoint = hoveredPt;
  }, { passive: true });

  window.addEventListener('mouseup', () => {
    if (cableState.draggedPoint && cableState.draggedCable) {
      // If pulled near shelf T-track in Stealth or X-ray, trigger magnetic SNAP
      const shelfY = height * 0.42;
      if (cableState.mode !== 'chaos' && Math.abs(cableState.draggedPoint.y - (shelfY + 18)) < 60) {
        soundEngine.play('snap');
        // Emit spark burst
        for (let s = 0; s < 8; s++) {
          cableState.snapSparks.push({
            x: cableState.draggedPoint.x,
            y: cableState.draggedPoint.y,
            vx: (Math.random() - 0.5) * 6,
            vy: (Math.random() - 0.5) * 6,
            life: 1.0,
            color: '#38bdf8'
          });
        }
        showToast(`${cableState.draggedCable.name} зафиксирован в Т-пазе N52`);
      }
    }
    cableState.draggedPoint = null;
    cableState.draggedCable = null;
  });

  const onActiveTouchMove = (e) => {
    if (!cableState.draggedPoint) return;
    if (e.cancelable) e.preventDefault();
    cableState.mousePos = getPos(e);
  };

  const stopActiveTouchDrag = () => {
    window.removeEventListener('touchmove', onActiveTouchMove, { passive: false });
    cableState.draggedPoint = null;
    cableState.draggedCable = null;
    cableState.hoveredCable = null;
    cableState.hoveredPoint = null;
  };

  canvas.addEventListener('touchstart', (e) => {
    updateCanvasRect();
    const pos = getPos(e);
    cableState.mousePos = pos;
    let closest = null;
    let closestCable = null;
    let minDist = 48;

    cableState.cables.forEach(c => {
      if (!cableState.devices[c.device]) return;
      c.points.forEach(p => {
        if (p.pinned) return;
        const d = Math.hypot(p.x - pos.x, p.y - pos.y);
        if (d < minDist) {
          minDist = d;
          closest = p;
          closestCable = c;
        }
      });
    });

    cableState.draggedPoint = closest;
    cableState.draggedCable = closestCable;
    if (closest) {
      soundEngine.play('click');
      window.addEventListener('touchmove', onActiveTouchMove, { passive: false });
    }
  }, { passive: true });

  window.addEventListener('touchend', stopActiveTouchDrag, { passive: true });
  window.addEventListener('touchcancel', stopActiveTouchDrag, { passive: true });

  // Main Simulation & Rendering Loop
  const stepPhysics = () => {
    cableState.simTick++;
    const isChaos = cableState.mode === 'chaos';
    const isXray = cableState.mode === 'xray';

    // Transition progress easing
    const targetStealth = isChaos ? 0 : 1;
    cableState.stealthProgress += (targetStealth - cableState.stealthProgress) * 0.12;

    const targetXray = isXray ? 1 : 0;
    cableState.xrayProgress += (targetXray - cableState.xrayProgress) * 0.12;

    const targetKeyboard = isChaos ? 0 : 1;
    cableState.keyboardProgress += (targetKeyboard - cableState.keyboardProgress) * 0.08;

    const isMobile = width < 640;
    const uiScale = isMobile ? Math.max(0.55, Math.min(0.85, width / 520)) : 1.0;
    const shelfW = isMobile ? Math.min(width * 0.58, 300) : Math.min(Math.max(width * 0.60, 480), 760);
    const shelfX = (width - shelfW) / 2;
    const shelfY = height * 0.42;

    // Update Cable target interpolation and physics
    cableState.cables.forEach(cable => {
      if (!cableState.devices[cable.device]) return;

      const chaosTargets = cable.getChaosTargets(width, height, shelfX, shelfW, shelfY);
      const stealthTargets = cable.getStealthTargets(width, height, shelfX, shelfW, shelfY);
      const n = cable.points.length - 1;

      cable.points.forEach((p, idx) => {
        if (p === cableState.draggedPoint) {
          p.x = cableState.mousePos.x;
          p.y = cableState.mousePos.y;
          p.oldX = p.x;
          p.oldY = p.y;
          return;
        }

        const t = idx / n;

        // Chaos target
        const cIdx = t * (chaosTargets.length - 1);
        const ci0 = Math.floor(cIdx);
        const ci1 = Math.min(ci0 + 1, chaosTargets.length - 1);
        const cFrac = cIdx - ci0;
        const cx = chaosTargets[ci0].x + (chaosTargets[ci1].x - chaosTargets[ci0].x) * cFrac;
        const cy = chaosTargets[ci0].y + (chaosTargets[ci1].y - chaosTargets[ci0].y) * cFrac;

        // Stealth target
        const sIdx = t * (stealthTargets.length - 1);
        const si0 = Math.floor(sIdx);
        const si1 = Math.min(si0 + 1, stealthTargets.length - 1);
        const sFrac = sIdx - si0;
        const sx = stealthTargets[si0].x + (stealthTargets[si1].x - stealthTargets[si0].x) * sFrac;
        const sy = stealthTargets[si0].y + (stealthTargets[si1].y - stealthTargets[si0].y) * sFrac;

        // Blend targets based on stealthProgress
        const tx = cx + (sx - cx) * cableState.stealthProgress;
        const ty = cy + (sy - cy) * cableState.stealthProgress;

        if (isChaos) {
          // In chaos: springy Verlet physics
          let vx = (p.x - p.oldX) * 0.96;
          let vy = (p.y - p.oldY) * 0.96;
          p.oldX = p.x;
          p.oldY = p.y;
          p.x += vx + (tx - p.x) * 0.08;
          p.y += vy + (ty - p.y) * 0.08 + 0.15; // gravity
        } else {
          // In stealth/x-ray: smooth magnetic rail lock
          p.x += (tx - p.x) * 0.18;
          p.y += (ty - p.y) * 0.18;
          p.oldX = p.x;
          p.oldY = p.y;
        }
      });

      // Verlet constraint relaxation (2 passes)
      if (isChaos) {
        for (let iter = 0; iter < 2; iter++) {
          cable.constraints.forEach(c => {
            const dx = c.p2.x - c.p1.x;
            const dy = c.p2.y - c.p1.y;
            const curDist = Math.hypot(dx, dy) || 1;
            const delta = (curDist - c.length) / curDist;
            if (!c.p1.pinned && c.p1 !== cableState.draggedPoint) {
              c.p1.x += dx * 0.4 * delta;
              c.p1.y += dy * 0.4 * delta;
            }
            if (!c.p2.pinned && c.p2 !== cableState.draggedPoint) {
              c.p2.x -= dx * 0.4 * delta;
              c.p2.y -= dy * 0.4 * delta;
            }
          });
        }
      }
    });

    // --- RENDERING CANVAS SCENE ---
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // 1. Studio Ambient Wall Backdrop & Grid
    const wallGrad = ctx.createLinearGradient(0, 0, 0, height);
    wallGrad.addColorStop(0, '#0c1017');
    wallGrad.addColorStop(0.45, '#131822');
    wallGrad.addColorStop(1, '#090d14');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, height);

    // Fine architectural grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
    }
    for (let y = 0; y < height; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
    }

    // Soft ScreenBar task light glow cone
    if (cableState.devices.screenbar) {
      const lightGrad = ctx.createRadialGradient(width * 0.50, height * 0.16, 20, width * 0.50, height * 0.55, 340);
      lightGrad.addColorStop(0, 'rgba(254, 243, 199, 0.12)');
      lightGrad.addColorStop(0.5, 'rgba(254, 243, 199, 0.04)');
      lightGrad.addColorStop(1, 'rgba(254, 243, 199, 0)');
      ctx.fillStyle = lightGrad;
      ctx.beginPath();
      ctx.moveTo(width * 0.50 - 90, height * 0.18);
      ctx.lineTo(width * 0.50 + 90, height * 0.18);
      ctx.lineTo(width * 0.50 + 320, height * 0.85);
      ctx.lineTo(width * 0.50 - 320, height * 0.85);
      ctx.closePath();
      ctx.fill();
    }

    // 2. The Executive Tabletop (Wood surface in perspective)
    const tableY = height * 0.44;
    const deskBottom = height - 20;

    // Tabletop Wood Gradient
    const deskGrad = ctx.createLinearGradient(0, tableY, 0, deskBottom);
    deskGrad.addColorStop(0, '#1c2430');
    deskGrad.addColorStop(0.3, '#222c3b');
    deskGrad.addColorStop(0.85, '#161c27');
    deskGrad.addColorStop(1, '#0e1219');
    ctx.fillStyle = deskGrad;
    ctx.beginPath();
    ctx.moveTo(0, tableY);
    ctx.lineTo(width, tableY);
    ctx.lineTo(width, deskBottom);
    ctx.lineTo(0, deskBottom);
    ctx.closePath();
    ctx.fill();

    // Front Chamfer Bevel of Desk
    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(0, deskBottom, width, 20);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, deskBottom); ctx.lineTo(width, deskBottom); ctx.stroke();

    // Wood Grain Lines on Tabletop
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    for (let gy = tableY + 20; gy < deskBottom; gy += 18) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(width * 0.3, gy + 3, width * 0.7, gy - 2, width, gy + 1);
      ctx.stroke();
    }

    // 3. Felt Wool Desk Mat
    const matW = Math.min(width * 0.72, 840);
    const matX = (width - matW) / 2;
    const matY = tableY + 35;
    const matH = deskBottom - matY - 14;

    // Soft drop shadow without expensive shadowBlur
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(matX, matY + 4, matW, matH + 4, 10) : ctx.rect(matX, matY + 4, matW, matH + 4);
    ctx.fill();

    // Felt mat body
    ctx.fillStyle = '#171c26';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(matX, matY, matW, matH, 8) : ctx.rect(matX, matY, matW, matH);
    ctx.fill();

    // Mat stitch line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(matX + 4, matY + 4, matW - 8, matH - 8);
    ctx.setLineDash([]);

    // 4. Wall Outlet & Power Brick (Bottom Left)
    const wallX = width * 0.08;
    const wallY = height - 28;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(wallX - 16, wallY - 12, 32, 24, 4) : ctx.rect(wallX - 16, wallY - 12, 32, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.arc(wallX - 6, wallY, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(wallX + 6, wallY, 3, 0, Math.PI * 2); ctx.fill();

    // In Chaos mode: heavy power brick on floor
    if (isChaos) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(width * 0.16, height - 34, 46, 22);
      ctx.strokeStyle = '#334155';
      ctx.strokeRect(width * 0.16, height - 34, 46, 22);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 7px monospace';
      ctx.fillText('140W BRICK', width * 0.16 + 4, height - 20);
    }

    // 5. RENDER CABLES (Underneath the shelf in Stealth, Over desk in Chaos)
    cableState.cables.forEach(cable => {
      if (!cableState.devices[cable.device]) return;
      const pts = cable.points;
      if (pts.length < 2) return;

      // Shadow pass (crisp offset without multi-pass Gaussian blur)
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y + 4);
      for (let i = 1; i < pts.length; i++) {
        const xc = (pts[i].x + pts[i - 1].x) / 2;
        const yc = (pts[i].y + pts[i - 1].y) / 2 + 4;
        ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y + 4, xc, yc);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y + 4);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = cable.width + 2;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Core Cable Jacket
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const xc = (pts[i].x + pts[i - 1].x) / 2;
        const yc = (pts[i].y + pts[i - 1].y) / 2;
        ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.strokeStyle = cable.color;
      ctx.lineWidth = cable.width;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Braided Weave Texture
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const xc = (pts[i].x + pts[i - 1].x) / 2;
        const yc = (pts[i].y + pts[i - 1].y) / 2;
        ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y, xc, yc);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.strokeStyle = cable.weaveColor;
      ctx.lineWidth = cable.width * 0.45;
      ctx.stroke();
      ctx.restore();

      // Specular Crest Light
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y - cable.width * 0.15);
      for (let i = 1; i < pts.length; i++) {
        const xc = (pts[i].x + pts[i - 1].x) / 2;
        const yc = (pts[i].y + pts[i - 1].y) / 2 - cable.width * 0.15;
        ctx.quadraticCurveTo(pts[i - 1].x, pts[i - 1].y - cable.width * 0.15, xc, yc);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y - cable.width * 0.15);
      ctx.strokeStyle = cable.sheenColor;
      ctx.lineWidth = cable.width * 0.25;
      ctx.stroke();

      // X-Ray Animated Energy & Data Photon Pulses
      if (cableState.xrayProgress > 0.05) {
        ctx.save();
        ctx.globalAlpha = cableState.xrayProgress;
        const pulseSpeed = cable.id === 'tb4' ? 0.08 : 0.05;
        const pPhase = (cableState.simTick * pulseSpeed) % 1;

        for (let k = 0; k < 3; k++) {
          const frac = (pPhase + k * 0.33) % 1;
          const ptIdx = frac * (pts.length - 1);
          const p0 = pts[Math.floor(ptIdx)];
          const p1 = pts[Math.min(Math.floor(ptIdx) + 1, pts.length - 1)];
          const sub = ptIdx - Math.floor(ptIdx);
          const px = p0.x + (p1.x - p0.x) * sub;
          const py = p0.y + (p1.y - p0.y) * sub;

          const glow = ctx.createRadialGradient(px, py, 1, px, py, 10);
          glow.addColorStop(0, cable.photonColor);
          glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath(); ctx.arc(px, py, 10, 0, Math.PI * 2); ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(px, py, 2.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      // Metal Connectors at endpoints
      const drawPlug = (pt) => {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(pt.x - 6, pt.y - 6, 12, 12, 2) : ctx.rect(pt.x - 6, pt.y - 6, 12, 12);
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Glowing LED
        ctx.fillStyle = cable.ledColor;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, 2, 0, Math.PI * 2); ctx.fill();
      };
      drawPlug(pts[0]);
      drawPlug(pts[pts.length - 1]);
    });

    // 6. Mechanical Keyboard & Mouse (Slides dynamically!)
    const kbW = 150 * uiScale;
    const kbH = 48 * uiScale;
    const kbTuckedY = shelfY + 12;
    const kbOutY = tableY + 95 * uiScale;
    const kbY = kbOutY + (kbTuckedY - kbOutY) * cableState.keyboardProgress;
    const kbX = width * 0.44;

    // Keyboard shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(kbX - kbW / 2, kbY + 3, kbW, kbH, 6) : ctx.rect(kbX - kbW / 2, kbY + 3, kbW, kbH);
    ctx.fill();

    // Keyboard base
    ctx.fillStyle = '#111620';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(kbX - kbW / 2, kbY, kbW, kbH, 5) : ctx.rect(kbX - kbW / 2, kbY, kbW, kbH);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Keycap rows
    ctx.fillStyle = '#1e293b';
    const kCols = isMobile ? 8 : 12;
    const kRows = 3;
    for (let r = 0; r < kRows; r++) {
      for (let c = 0; c < kCols; c++) {
        const kx = kbX - kbW / 2 + 6 * uiScale + c * (kbW / (kCols + 0.5));
        const ky = kbY + 5 * uiScale + r * (kbH / (kRows + 0.8));
        ctx.fillRect(kx, ky, 8 * uiScale, 7 * uiScale);
      }
    }

    // Mouse on the right
    const mouseX = isMobile ? kbX + kbW / 2 + 18 : kbX + kbW / 2 + 45;
    const mouseY = kbY + 4;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(mouseX - 10 * uiScale, mouseY, 20 * uiScale, 32 * uiScale, 8) : ctx.rect(mouseX - 10 * uiScale, mouseY, 20 * uiScale, 32 * uiScale);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.stroke();

    // 7. THE GEEKNOOK FOCUS STATION SHELF (Solid Oak / X-Ray Blueprint)
    const shelfThickness = 18;
    const legW = 24;
    const legH = 34;
    const leftLegX = shelfX + 24;
    const rightLegX = shelfX + shelfW - 24 - legW;

    // Aluminum D16T Legs
    const drawLeg = (lx) => {
      const legGrad = ctx.createLinearGradient(lx, shelfY + shelfThickness, lx + legW, shelfY + shelfThickness);
      legGrad.addColorStop(0, '#334155');
      legGrad.addColorStop(0.5, '#64748b');
      legGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = legGrad;
      ctx.fillRect(lx, shelfY + shelfThickness, legW, legH);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.strokeRect(lx, shelfY + shelfThickness, legW, legH);

      // Hex bolt
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(lx + legW / 2, shelfY + shelfThickness + legH / 2, 3, 0, Math.PI * 2); ctx.fill();

      // Natural Cork foot pad
      ctx.fillStyle = '#b45309';
      ctx.fillRect(lx, shelfY + shelfThickness + legH - 4, legW, 4);
    };
    drawLeg(leftLegX);
    drawLeg(rightLegX);

    // Under-Shelf T-Track Aluminum Guide Rail (Revealed in X-Ray and partially in Stealth)
    const railH = 14;
    const railY = shelfY + shelfThickness;
    const railX = shelfX + 50;
    const railW = shelfW - 100;

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(railX, railY, railW, railH, 3) : ctx.rect(railX, railY, railW, railH);
    ctx.fill();
    ctx.strokeStyle = cableState.xrayProgress > 0 ? '#38bdf8' : 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 4 Neodymium N52 magnetic brackets on the T-Track
    const slotRels = [0.22, 0.44, 0.62, 0.78];
    const slotLabels = ['N52-A', 'N52-B', 'N52-C', 'N52-D'];
    slotRels.forEach((rel, sIdx) => {
      const sx = shelfX + shelfW * rel;
      ctx.fillStyle = cableState.mode === 'chaos' ? '#334155' : '#0284c7';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(sx - 12, railY + 1, 24, railH - 2, 2) : ctx.rect(sx - 12, railY + 1, 24, railH - 2);
      ctx.fill();

      if (cableState.mode !== 'chaos') {
        // Magnet cyan pulse
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(sx, railY + railH / 2, 2, 0, Math.PI * 2); ctx.fill();
      }

      if (cableState.xrayProgress > 0.3) {
        ctx.save();
        ctx.globalAlpha = cableState.xrayProgress;
        ctx.font = 'bold 7px monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'center';
        ctx.fillText(slotLabels[sIdx].toUpperCase(), sx, railY - 4);
        ctx.restore();
      }
    });

    // The Solid Oak Wood Shelf Plank
    // Drop shadow of shelf on desk (zero blur overhead)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(shelfX, shelfY + 8, shelfW, shelfThickness + 4, 6) : ctx.rect(shelfX, shelfY + 8, shelfW, shelfThickness + 4);
    ctx.fill();

    if (cableState.xrayProgress > 0.02) {
      // X-Ray Mode: Translucent glass blueprint with glowing edge
      ctx.fillStyle = `rgba(15, 23, 42, ${1 - cableState.xrayProgress * 0.75})`;
      ctx.strokeStyle = `rgba(56, 189, 248, ${0.4 + cableState.xrayProgress * 0.6})`;
      ctx.lineWidth = 1.5;
    } else {
      // Normal Solid Oak plank
      const oakGrad = ctx.createLinearGradient(shelfX, shelfY, shelfX, shelfY + shelfThickness);
      oakGrad.addColorStop(0, '#e5be82');
      oakGrad.addColorStop(0.3, '#d4a359');
      oakGrad.addColorStop(0.7, '#c69248');
      oakGrad.addColorStop(1, '#a6722e');
      ctx.fillStyle = oakGrad;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1;
    }

    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(shelfX, shelfY, shelfW, shelfThickness, 4) : ctx.rect(shelfX, shelfY, shelfW, shelfThickness);
    ctx.fill();
    ctx.stroke();

    // Wood Grain Lines on the shelf top (if not fully X-ray)
    if (cableState.xrayProgress < 0.8) {
      ctx.save();
      ctx.globalAlpha = 1 - cableState.xrayProgress;
      ctx.strokeStyle = 'rgba(120, 70, 20, 0.22)';
      ctx.lineWidth = 1;
      for (let gx = shelfX + 20; gx < shelfX + shelfW - 20; gx += 45) {
        ctx.beginPath();
        ctx.moveTo(gx, shelfY + 2);
        ctx.bezierCurveTo(gx + 10, shelfY + 8, gx - 8, shelfY + 12, gx + 5, shelfY + shelfThickness - 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // X-Ray center technical branding
    if (cableState.xrayProgress > 0.2) {
      ctx.save();
      ctx.globalAlpha = cableState.xrayProgress;
      ctx.font = 'bold 8px monospace';
      ctx.fillStyle = '#7dd3fc';
      ctx.textAlign = 'center';
      ctx.fillText('FOCUS STATION // INTERNAL T-TRACK CABLE TRAY & DUAL BUS', width * 0.50, shelfY + 11);
      ctx.restore();
    }

    // 8. THE DEVICES ON THE DESK

    // A. Studio Display 5K (Center, resting on Focus Station)
    if (cableState.devices.monitor) {
      const monW = 200 * uiScale;
      const monH = 125 * uiScale;
      const monX = width * 0.50 - monW / 2;
      const monY = shelfY - monH - 16 * uiScale;

      // Monitor Pedestal
      ctx.fillStyle = '#475569';
      ctx.fillRect(width * 0.50 - 14 * uiScale, shelfY - 16 * uiScale, 28 * uiScale, 16 * uiScale);
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(width * 0.50 - 28 * uiScale, shelfY - 4, 56 * uiScale, 4, 2) : ctx.rect(width * 0.50 - 28 * uiScale, shelfY - 4, 56 * uiScale, 4);
      ctx.fill();

      // Monitor Frame & Screen Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(monX, monY + 4, monW, monH + 4, 8) : ctx.rect(monX, monY + 4, monW, monH + 4);
      ctx.fill();

      // Monitor Frame & Screen Body
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(monX, monY, monW, monH, 8) : ctx.rect(monX, monY, monW, monH);
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Screen Wallpaper
      const screenGrad = ctx.createLinearGradient(monX, monY, monX + monW, monY + monH);
      screenGrad.addColorStop(0, '#1e1b4b');
      screenGrad.addColorStop(0.5, '#4338ca');
      screenGrad.addColorStop(0.85, '#06b6d4');
      screenGrad.addColorStop(1, '#f43f5e');
      ctx.fillStyle = screenGrad;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(monX + 5, monY + 5, monW - 10, monH - 12, 4) : ctx.rect(monX + 5, monY + 5, monW - 10, monH - 12);
      ctx.fill();

      // Screen UI Clock & Status
      ctx.font = `bold ${Math.max(9, Math.round(11 * uiScale))}px system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.textAlign = 'center';
      ctx.fillText('10:42', width * 0.50, monY + 28 * uiScale);

      // ScreenBar Light atop Monitor
      if (cableState.devices.screenbar) {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(width * 0.50 - 50 * uiScale, monY - 6 * uiScale, 100 * uiScale, 5 * uiScale, 2) : ctx.rect(width * 0.50 - 50 * uiScale, monY - 6 * uiScale, 100 * uiScale, 5 * uiScale);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254, 243, 199, 0.6)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // B. MacBook Pro 16" (Left side on desk)
    if (cableState.devices.macbook) {
      const mbW = (isMobile ? 85 : 100) * uiScale;
      const mbH = (isMobile ? 56 : 70) * uiScale;
      const mbX = isMobile ? (shelfX - mbW - 8) : (shelfX - 85);
      const mbY = height * (isMobile ? 0.50 : 0.56);

      // Base Keyboard Deck
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(mbX, mbY + 36 * uiScale, mbW, 12 * uiScale, 3) : ctx.rect(mbX, mbY + 36 * uiScale, mbW, 12 * uiScale);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.stroke();

      // Open Screen Lid
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(mbX + 4, mbY, mbW - 8, 36 * uiScale, 4) : ctx.rect(mbX + 4, mbY, mbW - 8, 36 * uiScale);
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.stroke();

      // MacBook Screen Wallpaper
      const mbGrad = ctx.createLinearGradient(mbX, mbY, mbX + mbW, mbY + 36 * uiScale);
      mbGrad.addColorStop(0, '#0f766e');
      mbGrad.addColorStop(1, '#0284c7');
      ctx.fillStyle = mbGrad;
      ctx.fillRect(mbX + 6, mbY + 3, mbW - 12, 30 * uiScale);

      // MacBook MagSafe/TB4 Port
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(mbX + mbW - 3, mbY + 38 * uiScale, 3, 5 * uiScale);
    }

    // C. iPhone on MagSafe Stand (Right side on desk)
    if (cableState.devices.iphone) {
      const phW = 30 * uiScale;
      const phH = 46 * uiScale;
      const phX = isMobile ? (shelfX + shelfW + 8 + phW / 2) : (shelfX + shelfW + 45);
      const phY = height * (isMobile ? 0.48 : 0.54);

      // Sculpted Stand Pedestal
      ctx.fillStyle = '#475569';
      ctx.fillRect(phX - 3, phY + 32 * uiScale, 6, 22 * uiScale);
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(phX - 14 * uiScale, phY + 54 * uiScale, 28 * uiScale, 4, 2) : ctx.rect(phX - 14 * uiScale, phY + 54 * uiScale, 28 * uiScale, 4);
      ctx.fill();

      // iPhone Body shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(phX - phW / 2, phY + 4, phW, phH, 6) : ctx.rect(phX - phW / 2, phY + 4, phW, phH);
      ctx.fill();

      // iPhone Body in StandBy
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(phX - phW / 2, phY, phW, phH, 5) : ctx.rect(phX - phW / 2, phY, phW, phH);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.stroke();

      // StandBy screen
      ctx.fillStyle = '#042f2e';
      ctx.fillRect(phX - phW / 2 + 2, phY + 2, phW - 4, phH - 4);
      ctx.fillStyle = '#10b981';
      ctx.font = `bold ${Math.max(7, Math.round(8 * uiScale))}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText('⚡ 100%', phX, phY + phH * 0.55);
    }

    // 9. Magnetic Snap Spark Particles
    for (let i = cableState.snapSparks.length - 1; i >= 0; i--) {
      const spark = cableState.snapSparks[i];
      spark.x += spark.vx;
      spark.y += spark.vy;
      spark.life -= 0.04;

      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, Math.max(spark.life * 3, 0.5), 0, Math.PI * 2);
      ctx.fill();

      if (spark.life <= 0) {
        cableState.snapSparks.splice(i, 1);
      }
    }

    // 10. Callout Warning / Success Badges
    if (isChaos) {
      // Red warnings in Chaos mode
      const drawWarning = (wx, wy, text) => {
        ctx.save();
        ctx.font = 'bold 9px system-ui, sans-serif';
        const textW = ctx.measureText(text).width;
        const bw = Math.round(textW + 22);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(wx - bw / 2, wy - 12, bw, 24, 12) : ctx.rect(wx - bw / 2, wy - 12, bw, 24);
        ctx.fill();
        ctx.strokeStyle = '#fca5a5';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(text, wx, wy + 4);
        ctx.restore();
      };

      if (isMobile) {
        drawWarning(width * 0.50, height * 0.86, '⚠️ Хаос: кабели свисают со стола');
      } else {
        drawWarning(width * 0.32, height * 0.78, '⚠️ Провод лежит на мышке');
        drawWarning(width * 0.72, height * 0.76, '⚠️ Кабель цепляет чашку');
      }
    } else if (!isXray) {
      // Green Zen Success Badges in Stealth mode
      const drawZen = (zx, zy, text) => {
        ctx.save();
        ctx.font = 'bold 9px system-ui, sans-serif';
        const textW = ctx.measureText(text).width;
        const bw = Math.round(textW + 22);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.88)';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(zx - bw / 2, zy - 11, bw, 22, 11) : ctx.rect(zx - bw / 2, zy - 11, bw, 22);
        ctx.fill();
        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(text, zx, zy + 4);
        ctx.restore();
      };

      if (isMobile) {
        drawZen(width * 0.50, height * 0.86, '✓ Дзен: 100% кабелей спрятаны в лоток');
      } else {
        drawZen(width * 0.26, height * 0.78, '✓ Стол 100% свободен');
        drawZen(width * 0.74, height * 0.78, '✓ Все кабели убраны в Т-паз');
      }
    }

    // 11. Interactive Drag HUD & Telemetry Reticle
    if (cableState.draggedPoint && cableState.draggedCable) {
      const dp = cableState.draggedPoint;
      const dc = cableState.draggedCable;
      const tensionN = (Math.hypot(dp.x - dp.oldX, dp.y - dp.oldY) * 0.4).toFixed(1);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(dp.x, dp.y, 14, 0, Math.PI * 2); ctx.stroke();

      // Tension readout card
      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(dp.x + 18, dp.y - 20, 200, 40, 6) : ctx.rect(dp.x + 18, dp.y - 20, 200, 40);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.stroke();

      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#38bdf8';
      ctx.textAlign = 'left';
      ctx.fillText(dc.name.toUpperCase(), dp.x + 26, dp.y - 6);

      ctx.font = '9px monospace';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(`ТЯГА: ${tensionN} Н // СИЛА N52: 12 Н`, dp.x + 26, dp.y + 10);
    } else if (cableState.hoveredPoint && cableState.hoveredCable) {
      const hp = cableState.hoveredPoint;
      const hc = cableState.hoveredCable;

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(hp.x, hp.y, 10, 0, Math.PI * 2); ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(hp.x - 110, hp.y - 42, 220, 36, 6) : ctx.rect(hp.x - 110, hp.y - 42, 220, 36);
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
      ctx.stroke();

      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#38bdf8';
      ctx.textAlign = 'center';
      ctx.fillText(hc.name.toUpperCase(), hp.x, hp.y - 26);

      ctx.font = '8px monospace';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(hc.spec, hp.x, hp.y - 12);
    }

    if (!isCableVisible || activeLabTab !== 'cables') {
      cableState.animFrame = null;
      return;
    }
    cableState.animFrame = requestAnimationFrame(stepPhysics);
  };

  let isCableVisible = true;
  if ('IntersectionObserver' in window) {
    const cableObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        const inView = entry.isIntersecting && entry.intersectionRatio > 0;
        if (activeLabTab === 'cables') {
          isCableVisible = inView;
          if (inView) {
            if (!cableState.animFrame) {
              cableState.animFrame = requestAnimationFrame(stepPhysics);
            }
          } else {
            if (cableState.animFrame) {
              cancelAnimationFrame(cableState.animFrame);
              cableState.animFrame = null;
            }
          }
        } else {
          isCableVisible = false;
          if (cableState.animFrame) {
            cancelAnimationFrame(cableState.animFrame);
            cableState.animFrame = null;
          }
        }
      });
    }, { threshold: [0, 0.05] });
    cableObserver.observe(canvas.parentElement || canvas);
  }

  cableState.startAnimation = () => {
    isCableVisible = true;
    if (cableState.animFrame) {
      cancelAnimationFrame(cableState.animFrame);
      cableState.animFrame = null;
    }
    resize();
    buildCables();
    cableState.animFrame = requestAnimationFrame(stepPhysics);
    updateCableMetrics();
  };

  cableState.stopAnimation = () => {
    if (cableState.animFrame) {
      cancelAnimationFrame(cableState.animFrame);
      cableState.animFrame = null;
    }
  };

  if (activeLabTab === 'cables') {
    cableState.startAnimation();
  } else {
    cableState.animFrame = null;
  }
  updateCableMetrics();
};

export const setCableMode = (mode) => {
  cableState.mode = mode;
  soundEngine.play(mode === 'magnetic' ? 'snap' : (mode === 'xray' ? 'whoosh' : 'toggle'));

  const chaosBtn = document.getElementById('cableModeChaosBtn');
  const magneticBtn = document.getElementById('cableModeMagneticBtn');
  const xrayBtn = document.getElementById('cableModeXrayBtn');

  if (chaosBtn) chaosBtn.classList.toggle('active', mode === 'chaos');
  if (magneticBtn) magneticBtn.classList.toggle('active', mode === 'magnetic');
  if (xrayBtn) xrayBtn.classList.toggle('active', mode === 'xray');

  const statusPill = document.getElementById('cableStatusPill');
  const statusText = document.getElementById('cableStatusText');

  if (statusPill) {
    statusPill.classList.remove('magnetic', 'xray');
    if (mode === 'magnetic') statusPill.classList.add('magnetic');
    if (mode === 'xray') statusPill.classList.add('xray');
  }

  if (mode === 'magnetic') {
    if (statusText) statusText.textContent = 'T-Track замок: 4 канала зафиксированы';
    showToast('GeekNook Stealth: Все кабели уложены в скрытый желоб');
  } else if (mode === 'xray') {
    if (statusText) statusText.textContent = 'Рентген лотка: Разделение шин 220V и данных';
    showToast('Инженерный Рентген: внутренняя архитектура Т-паза');
  } else {
    if (statusText) statusText.textContent = 'Свободное провисание (Хаос на столе)';
    showToast('Режим без GeekNook: хаос проводов на рабочей поверхности');
  }

  updateCableMetrics();
};

export const shakeCables = () => {
  soundEngine.play('snap');
  cableState.cables.forEach(c => {
    c.points.forEach(p => {
      if (!p.pinned) {
        p.x += (Math.random() - 0.5) * 80;
        p.y += (Math.random() - 0.5) * 70;
      }
    });
  });
  // Add sparks
  if (cableState.cables.length > 0) {
    const p = cableState.cables[0].points[10];
    if (p) {
      for (let i = 0; i < 10; i++) {
        cableState.snapSparks.push({
          x: p.x + (Math.random() - 0.5) * 60,
          y: p.y + (Math.random() - 0.5) * 40,
          vx: (Math.random() - 0.5) * 8,
          vy: (Math.random() - 0.5) * 8,
          life: 1.0,
          color: '#38bdf8'
        });
      }
    }
  }
  showToast('⚡ Импульс: проверка упругости оплетки и неодимовых магнитов');
};

// --- 2.1 GEEKNOOK ENGINEERING LAB HUB TAB CONTROLLER ---
export let activeLabTab = 'fea'; // 'fea' | 'cables' | 'blueprint'

export const switchLabTab = (tabId) => {
  if (!['fea', 'cables', 'blueprint'].includes(tabId)) return;
  activeLabTab = tabId;
  soundEngine.play('click');

  const btnFea = document.getElementById('labTabBtnFea');
  const btnCables = document.getElementById('labTabBtnCables');
  const btnBlueprint = document.getElementById('labTabBtnBlueprint');

  if (btnFea) {
    btnFea.classList.toggle('active', tabId === 'fea');
    btnFea.setAttribute('aria-selected', tabId === 'fea' ? 'true' : 'false');
  }
  if (btnCables) {
    btnCables.classList.toggle('active', tabId === 'cables');
    btnCables.setAttribute('aria-selected', tabId === 'cables' ? 'true' : 'false');
  }
  if (btnBlueprint) {
    btnBlueprint.classList.toggle('active', tabId === 'blueprint');
    btnBlueprint.setAttribute('aria-selected', tabId === 'blueprint' ? 'true' : 'false');
  }

  const panelFea = document.getElementById('labTabFea');
  const panelCables = document.getElementById('labTabCables');
  const panelBlueprint = document.getElementById('labTabBlueprint');

  if (panelFea) panelFea.style.display = tabId === 'fea' ? 'block' : 'none';
  if (panelCables) panelCables.style.display = tabId === 'cables' ? 'block' : 'none';
  if (panelBlueprint) panelBlueprint.style.display = tabId === 'blueprint' ? 'block' : 'none';

  if (tabId === 'fea') {
    if (typeof cableState.stopAnimation === 'function') {
      cableState.stopAnimation();
    }
    updateFeaDimensions();
    requestAnimationFrame(() => {
      renderFeaCanvas();
    });
  } else {
    if (feaAnimationReq) {
      cancelAnimationFrame(feaAnimationReq);
      feaAnimationReq = null;
      feaState.isShockTesting = false;
    }
    if (tabId === 'cables') {
      if (!cableState.isInitialized) {
        initCableSimulator();
      }
      requestAnimationFrame(() => {
        if (typeof cableState.startAnimation === 'function') {
          cableState.startAnimation();
        }
      });
      setTimeout(() => {
        if (activeLabTab === 'cables' && typeof cableState.startAnimation === 'function' && !cableState.animFrame) {
          cableState.startAnimation();
        }
      }, 60);
    } else if (tabId === 'blueprint') {
      if (typeof cableState.stopAnimation === 'function') {
        cableState.stopAnimation();
      }
    }
  }
};

// --- ERGONOMICS POSTURE CALCULATOR (ISO 9241-5) ---
export const ergoState = {
  heightCm: 178,
  deskCm: 75,
  monitorDiag: 27
};

export const openErgonomicsCalculator = () => {
  updateErgonomicsCalc();
  modalManager.open('ergonomicsModal');
  soundEngine.play('click');
};

export const selectErgoMonitor = (diag) => {
  ergoState.monitorDiag = Number(diag) || 27;
  document.querySelectorAll('#ergoMonitorChips .ergo-chip').forEach(chip => {
    if (Number(chip.getAttribute('data-diag')) === ergoState.monitorDiag) {
      chip.classList.add('active');
    } else {
      chip.classList.remove('active');
    }
  });
  updateErgonomicsCalc();
  soundEngine.play('click');
};

export const updateErgonomicsCalc = () => {
  const heightEl = document.getElementById('ergoUserHeight');
  const deskEl = document.getElementById('ergoDeskHeight');
  const heightDisplay = document.getElementById('ergoUserHeightDisplay');
  const deskDisplay = document.getElementById('ergoDeskHeightDisplay');

  if (heightEl) ergoState.heightCm = Number(heightEl.value) || 178;
  if (deskEl) ergoState.deskCm = Number(deskEl.value) || 75;

  if (heightDisplay) heightDisplay.textContent = `${ergoState.heightCm} см`;
  if (deskDisplay) deskDisplay.textContent = `${ergoState.deskCm} см`;

  // Ergonomic ISO 9241 formula
  const seatedEyeLevelFromFloor = Math.round((ergoState.heightCm * 0.43) + 42);
  const monitorBaseHeights = { 24: 36, 27: 41, 32: 45, 34: 43 };
  const monitorHeightFromDesk = monitorBaseHeights[ergoState.monitorDiag] || 41;
  const currentTopBezelFromFloor = ergoState.deskCm + monitorHeightFromDesk;

  const deltaCm = seatedEyeLevelFromFloor - currentTopBezelFromFloor;
  const recommendedLift = Math.max(7, Math.min(12, Math.round(deltaCm > 0 ? deltaCm : 9)));

  const rawNeckTiltDeg = Math.round(Math.max(12, (ergoState.heightCm - 160) * 0.5 + (75 - ergoState.deskCm) * 0.4));
  const spineLoadKg = Math.round(rawNeckTiltDeg * 0.65 + 4);

  const eyeValEl = document.getElementById('ergoEyeLevelVal');
  const liftValEl = document.getElementById('ergoLiftDeltaVal');
  const neckValEl = document.getElementById('ergoNeckAngleVal');
  const textEl = document.getElementById('ergoRecommendationText');

  if (eyeValEl) eyeValEl.textContent = `${seatedEyeLevelFromFloor} см`;
  if (liftValEl) liftValEl.textContent = `+${recommendedLift}.0 см`;
  if (neckValEl) neckValEl.textContent = `0–3° (Норма)`;

  if (textEl) {
    textEl.innerHTML = `Без подставки при вашем росте (${ergoState.heightCm} см) угол наклона головы составляет <strong>${rawNeckTiltDeg}°</strong>, создавая статическое давление до <strong>${spineLoadKg} кг</strong> на шейные позвонки C1–C7. Подставка Focus Station высотой 9 см выравнивает линию взгляда строго по ISO 9241, разгружая плечевой пояс.`;
  }
};

export const applyErgonomicsRecommendation = () => {
  closeModal('ergonomicsModal');
  openConfigurator();
  soundEngine.play('click');
  showToast('Параметры эргономики применены к конфигуратору!');
};

// --- 3D CAD LIBRARY & B2B ASSET DOWNLOAD ---
export const switchCadModalTab = (tabId) => {
  const calcPanel = document.getElementById('cadTabPanelCalc');
  const assetsPanel = document.getElementById('cadTabPanelAssets');
  const calcBtn = document.getElementById('cadTabBtnCalc');
  const assetsBtn = document.getElementById('cadTabBtnAssets');

  if (!calcPanel || !assetsPanel) return;

  if (tabId === 'assets') {
    calcPanel.classList.add('hidden');
    calcPanel.style.display = 'none';
    assetsPanel.classList.remove('hidden');
    assetsPanel.style.display = 'block';

    if (calcBtn) {
      calcBtn.classList.remove('active');
      calcBtn.setAttribute('aria-selected', 'false');
    }
    if (assetsBtn) {
      assetsBtn.classList.add('active');
      assetsBtn.setAttribute('aria-selected', 'true');
    }
  } else {
    assetsPanel.classList.add('hidden');
    assetsPanel.style.display = 'none';
    calcPanel.classList.remove('hidden');
    calcPanel.style.display = 'block';

    if (assetsBtn) {
      assetsBtn.classList.remove('active');
      assetsBtn.setAttribute('aria-selected', 'false');
    }
    if (calcBtn) {
      calcBtn.classList.add('active');
      calcBtn.setAttribute('aria-selected', 'true');
    }
  }
  if (typeof soundEngine !== 'undefined' && soundEngine.play) {
    soundEngine.play('click');
  }
};

export const openCadModal = (defaultTab = 'calc') => {
  renderB2bCalculatorUI();
  switchCadModalTab(defaultTab);
  modalManager.open('cadLibraryModal');
  if (typeof soundEngine !== 'undefined' && soundEngine.play) {
    soundEngine.play('click');
  }
};

export const downloadCadAsset = (filename) => {
  soundEngine.play('click');
  const reqTypeSelect = document.getElementById('b2bRequestType');
  if (reqTypeSelect) reqTypeSelect.value = 'cad_library';
  const emailInput = document.getElementById('b2bEmail') || document.getElementById('b2bLandingEmail');
  if (emailInput) {
    emailInput.focus();
  }
  showToast(`Запрос CAD «${filename}»: укажите рабочий email студии — мы вышлем архив с текстурами и условиями агентской программы.`, 'info');
};

// --- B2B OFFICE PACK CONFIGURATOR & OFFICIAL PROPOSAL (FEATURE 4) ---
export const b2bCalcState = {
  workplaces: 15,
  selectedTierId: 'growth',
  addonBranding: false,
  addonMatBranding: false,
  clientCompany: '',
  clientInn: '',
  clientContactName: '',
  clientEmail: ''
};

export const getPlacesPlural = (n) => {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 19) return 'мест';
  if (mod10 === 1) return 'место';
  if (mod10 >= 2 && mod10 <= 4) return 'места';
  return 'мест';
};

export const calculateB2bPricing = () => {
  const places = b2bCalcState.workplaces;
  const tiers = (GEEKNOOK_DATA.b2b && GEEKNOOK_DATA.b2b.tiers) ? GEEKNOOK_DATA.b2b.tiers : [];
  const tier = tiers.find(t => t.id === b2bCalcState.selectedTierId) || tiers[1] || tiers[0] || {
    id: 'growth',
    name: 'Growth Team',
    subtitle: 'Оптимальный сетап для продуктовой разработки',
    discountPercent: 15,
    itemsPerPlace: [
      { name: "Focus Station 85 / 116 (Дуб / Орех)", price: 21999 },
      { name: "Держатель ноутбука Laptop Stand Open", price: 4999 },
      { name: "Кронштейн для наушников Headphone Stand", price: 2999 }
    ]
  };

  const basePlaceCost = tier.itemsPerPlace.reduce((sum, item) => sum + item.price, 0);

  let discountPercent = 10;
  if (places >= 51) discountPercent = 25;
  else if (places >= 26) discountPercent = 20;
  else if (places >= 11) discountPercent = 15;
  else discountPercent = 10;

  const brandingPerPlace = (places >= 25) ? 0 : 600;
  const brandingTotal = b2bCalcState.addonBranding ? (brandingPerPlace * places) : 0;
  const matBrandingTotal = b2bCalcState.addonMatBranding ? (400 * places) : 0;

  const retailSubtotal = (basePlaceCost * places) + (b2bCalcState.addonBranding ? (600 * places) : 0) + matBrandingTotal;
  const discountAmount = Math.round((basePlaceCost * places) * (discountPercent / 100));
  const brandingSavings = (b2bCalcState.addonBranding && places >= 25) ? (600 * places) : 0;
  const grandTotal = (basePlaceCost * places - discountAmount) + brandingTotal + matBrandingTotal;
  const totalSavings = discountAmount + brandingSavings;

  return {
    tier,
    places,
    basePlaceCost,
    discountPercent,
    retailSubtotal,
    discountAmount,
    brandingTotal,
    matBrandingTotal,
    brandingSavings,
    grandTotal,
    totalSavings
  };
};

export const renderB2bCalculatorUI = () => {
  const pricing = calculateB2bPricing();
  const tiers = (GEEKNOOK_DATA.b2b && GEEKNOOK_DATA.b2b.tiers) ? GEEKNOOK_DATA.b2b.tiers : [];

  const badge = document.getElementById('b2bWorkplacesCountBadge') || document.getElementById('b2bPlacesCount');
  if (badge) badge.textContent = `${pricing.places} ${getPlacesPlural(pricing.places)}`;
  const slider = document.getElementById('b2bWorkplacesSlider') || document.getElementById('b2bSliderInput');
  if (slider && Number(slider.value) !== pricing.places) slider.value = pricing.places;

  document.querySelectorAll('#b2bQuickChipsRow .b2b-quick-chip, .b2b-quick-chips-row .b2b-quick-chip').forEach(btn => {
    const count = Number(btn.getAttribute('data-count') || btn.getAttribute('data-places'));
    btn.classList.toggle('active', count === pricing.places);
  });

  const tierGrid = document.getElementById('b2bTierGrid');
  if (tierGrid && tiers.length) {
    tierGrid.innerHTML = tiers.map(t => {
      const isActive = t.id === b2bCalcState.selectedTierId;
      const placeSum = t.itemsPerPlace.reduce((s, i) => s + i.price, 0);
      return `
        <div class="b2b-tier-card ${isActive ? 'active' : ''}" onclick="window.geekNookApp.selectB2bTier('${t.id}')">
          <div class="b2b-tier-header">
            <span class="b2b-tier-name">${escapeHTML(t.name)}</span>
            <span class="b2b-tier-badge">${escapeHTML(t.badge)}</span>
          </div>
          <div class="b2b-tier-desc">${escapeHTML(t.subtitle)}</div>
          <ul class="b2b-tier-items-list">
            ${t.itemsPerPlace.map(item => `<li>${escapeHTML(item.name)}</li>`).join('')}
          </ul>
          <div class="b2b-tier-price-unit">
            ${formatPrice(placeSum)} / место
          </div>
        </div>
      `;
    }).join('');
  }

  const brandingCost = document.getElementById('b2bBrandingCost');
  if (brandingCost) {
    brandingCost.textContent = pricing.places >= 25 ? 'Бесплатно (от 25 мест)' : '+600 ₽ / место';
    brandingCost.style.color = pricing.places >= 25 ? '#10b981' : 'var(--primary)';
  }

  const subtotalEl = document.getElementById('b2bSubtotalVal') || document.getElementById('b2bRetailTotal');
  if (subtotalEl) subtotalEl.textContent = formatPrice(pricing.retailSubtotal);

  const discPercEl = document.getElementById('b2bDiscountPercentVal');
  if (discPercEl) discPercEl.textContent = `${pricing.discountPercent}%`;

  const discAmtEl = document.getElementById('b2bDiscountAmountVal');
  if (discAmtEl) discAmtEl.textContent = `-${formatPrice(pricing.discountAmount)}`;

  const totalEl = document.getElementById('b2bTotalAmountVal') || document.getElementById('b2bGrandTotal');
  if (totalEl) totalEl.textContent = formatPrice(pricing.grandTotal);

  const savingsBadge = document.getElementById('b2bSavingsBadge');
  if (savingsBadge) {
    savingsBadge.textContent = `-${pricing.discountPercent}% • Экономия ${formatPrice(pricing.totalSavings)}`;
  }
};

export const updateB2bWorkplaces = (val) => {
  b2bCalcState.workplaces = Math.max(5, Math.min(100, parseInt(val, 10) || 15));
  renderB2bCalculatorUI();
};

export const setB2bWorkplacesPreset = (count) => {
  b2bCalcState.workplaces = count;
  trackGoal('B2B_CALC', { count: b2bCalcState.workplaces, tier: b2bCalcState.selectedTierId });
  soundEngine.play('click');
  renderB2bCalculatorUI();
};
export const setB2bWorkplaces = setB2bWorkplacesPreset;

export const selectB2bTier = (tierId) => {
  b2bCalcState.selectedTierId = tierId;
  soundEngine.play('click');
  renderB2bCalculatorUI();
};

export const toggleB2bAddon = (key, checked) => {
  if (key === 'branding') b2bCalcState.addonBranding = Boolean(checked);
  if (key === 'matBranding') b2bCalcState.addonMatBranding = Boolean(checked);
  soundEngine.play('toggle');
  renderB2bCalculatorUI();
};

export const rublesToWordsRu = (amount) => {
  const unitsM = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
  const unitsF = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
  const teens = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
  const tens = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
  const hundreds = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];

  const triad = (num, isFemale) => {
    let res = '';
    const h = Math.floor(num / 100);
    const rem = num % 100;
    const t = Math.floor(rem / 10);
    const u = rem % 10;
    if (h > 0) res += hundreds[h] + ' ';
    if (rem >= 10 && rem <= 19) {
      res += teens[rem - 10] + ' ';
    } else {
      if (t > 0) res += tens[t] + ' ';
      if (u > 0) res += (isFemale ? unitsF[u] : unitsM[u]) + ' ';
    }
    return res.trim();
  };

  const n = Math.floor(amount);
  if (n === 0) return 'Ноль рублей 00 копеек';

  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const ones = n % 1000;
  const parts = [];

  if (millions > 0) {
    const str = triad(millions, false);
    const mRem = millions % 10;
    const mRem100 = millions % 100;
    let word = 'миллионов';
    if (mRem100 < 10 || mRem100 > 20) {
      if (mRem === 1) word = 'миллион';
      else if (mRem >= 2 && mRem <= 4) word = 'миллиона';
    }
    parts.push(str + ' ' + word);
  }

  if (thousands > 0) {
    const str = triad(thousands, true);
    const tRem = thousands % 10;
    const tRem100 = thousands % 100;
    let word = 'тысяч';
    if (tRem100 < 10 || tRem100 > 20) {
      if (tRem === 1) word = 'тысяча';
      else if (tRem >= 2 && tRem <= 4) word = 'тысячи';
    }
    parts.push(str + ' ' + word);
  }

  if (ones > 0) {
    const str = triad(ones, false);
    const oRem = ones % 10;
    const oRem100 = ones % 100;
    let word = 'рублей';
    if (oRem100 < 10 || oRem100 > 20) {
      if (oRem === 1) word = 'рубль';
      else if (oRem >= 2 && oRem <= 4) word = 'рубля';
    }
    parts.push(str + ' ' + word);
  } else {
    parts.push('рублей');
  }

  let fullStr = parts.join(' ').trim();
  fullStr = fullStr.charAt(0).toUpperCase() + fullStr.slice(1);
  return `${fullStr} 00 копеек`;
};

export const getB2bSealSvg = () => `
  <svg class="b2b-kp-stamp-svg" viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <path id="sealCircleOuter" d="M 100, 100 m -85, 0 a 85,85 0 1,1 170,0 a 85,85 0 1,1 -170,0"/>
      <path id="sealCircleInner" d="M 100, 100 m -62, 0 a 62,62 0 1,1 124,0 a 62,62 0 1,1 -124,0"/>
    </defs>
    <circle cx="100" cy="100" r="95" fill="none" stroke="#1d4ed8" stroke-width="2.5" stroke-dasharray="8 2"/>
    <circle cx="100" cy="100" r="88" fill="none" stroke="#1d4ed8" stroke-width="1.5"/>
    <circle cx="100" cy="100" r="66" fill="none" stroke="#1d4ed8" stroke-width="1.2"/>
    <text fill="#1d4ed8" font-size="8.8" font-weight="bold" font-family="Arial, sans-serif" letter-spacing="1">
      <textPath href="#sealCircleOuter" startOffset="0%">
        * ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ * «ГИК НУК»
      </textPath>
    </text>
    <text fill="#1d4ed8" font-size="7.8" font-family="Arial, sans-serif" letter-spacing="0.8">
      <textPath href="#sealCircleInner" startOffset="0%">
        * ОГРН 1247700620265 * МОСКВА * ИНН 9723239478 *
      </textPath>
    </text>
    <circle cx="100" cy="100" r="48" fill="none" stroke="#1d4ed8" stroke-width="1" stroke-dasharray="3 3"/>
    <text x="100" y="88" text-anchor="middle" fill="#1d4ed8" font-size="11" font-weight="900" font-family="Arial, sans-serif" letter-spacing="2">GEEK NOOK</text>
    <text x="100" y="104" text-anchor="middle" fill="#1d4ed8" font-size="7.5" font-weight="bold" font-family="Arial, sans-serif">ДЛЯ ДОКУМЕНТОВ</text>
    <text x="100" y="118" text-anchor="middle" fill="#1d4ed8" font-size="7" font-family="Arial, sans-serif">№ 1</text>
  </svg>
`;

export const getB2bSignatureSvg = () => `
  <svg width="120" height="50" viewBox="0 0 120 50" fill="none" xmlns="http://www.w3.org/2000/svg" style="position:absolute;left:20px;bottom:10px;pointer-events:none;">
    <path d="M10 32C22 18 28 8 36 24C44 40 40 48 54 28C68 8 62 38 78 22C86 14 96 28 112 18" stroke="#1e3a8a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M42 36C56 32 80 34 105 26" stroke="#1e3a8a" stroke-width="1.8" stroke-linecap="round"/>
  </svg>
`;

export const generateB2bKp = () => {
  soundEngine.play('cart');
  const company = document.getElementById('b2bCompany')?.value.trim() || 'ООО «Заказчик»';
  const inn = document.getElementById('b2bInn')?.value.trim() || '';
  const contact = document.getElementById('b2bContactName')?.value.trim() || 'Руководитель департамента';
  const email = document.getElementById('b2bEmail')?.value.trim() || 'procurement@company.ru';

  b2bCalcState.clientCompany = company;
  b2bCalcState.clientInn = inn;
  b2bCalcState.clientContactName = contact;
  b2bCalcState.clientEmail = email;

  const pricing = calculateB2bPricing();
  const sheet = document.getElementById('b2bKpSheet');
  if (!sheet) return;

  const today = new Date();
  const dateFormatted = today.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  const kpNumber = `КП-ГН-${today.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  let tableRowsHtml = pricing.tier.itemsPerPlace.map((item, idx) => {
    const lineRetail = item.price * pricing.places;
    const lineDisc = Math.round(lineRetail * (pricing.discountPercent / 100));
    const lineTotal = lineRetail - lineDisc;
    return `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td><strong>${escapeHTML(item.name)}</strong></td>
        <td style="text-align:center;">${pricing.places} шт.</td>
        <td style="text-align:right;">${formatPrice(item.price)}</td>
        <td style="text-align:center;color:#10b981;font-weight:700;">-${pricing.discountPercent}%</td>
        <td style="text-align:right;font-weight:700;">${formatPrice(lineTotal)}</td>
      </tr>
    `;
  }).join('');

  let itemCounter = pricing.tier.itemsPerPlace.length + 1;

  if (b2bCalcState.addonBranding) {
    const isFree = pricing.places >= 25;
    tableRowsHtml += `
      <tr>
        <td style="text-align:center;">${itemCounter++}</td>
        <td><strong>Фирменная лазерная гравировка логотипа компании на металлическом шильдике</strong></td>
        <td style="text-align:center;">${pricing.places} шт.</td>
        <td style="text-align:right;">${isFree ? '0 ₽' : '600 ₽'}</td>
        <td style="text-align:center;color:#10b981;font-weight:700;">${isFree ? '100%' : '0%'}</td>
        <td style="text-align:right;font-weight:700;">${isFree ? '0 ₽ (Бонус)' : formatPrice(600 * pricing.places)}</td>
      </tr>
    `;
  }

  if (b2bCalcState.addonMatBranding) {
    tableRowsHtml += `
      <tr>
        <td style="text-align:center;">${itemCounter++}</td>
        <td><strong>Фирменное блинтовое тиснение корпоративной айдентики на ковриках</strong></td>
        <td style="text-align:center;">${pricing.places} шт.</td>
        <td style="text-align:right;">400 ₽</td>
        <td style="text-align:center;">0%</td>
        <td style="text-align:right;font-weight:700;">${formatPrice(400 * pricing.places)}</td>
      </tr>
    `;
  }

  sheet.innerHTML = `
    <div class="b2b-kp-header-row">
      <div class="b2b-kp-logo-area">
        <div class="b2b-kp-logo-title">GEEK NOOK</div>
        <div class="b2b-kp-logo-sub">Engineering Workspace Solutions</div>
      </div>
      <div class="b2b-kp-requisites-block">
        <strong>Общество с ограниченной ответственностью «ГИК НУК»</strong><br>
        ОГРН: 1247700620265 | ИНН: 9723239478 | КПП: 772301001<br>
        115193, г. Москва, ул. Петра Романова, д. 7, стр. 1, пом. 20/5<br>
        Р/с: 40702810938000123456 в ПАО Сбербанк | БИК: 044525225<br>
        Тел: +7 (000) 000-00-00 | Email: b2b@geeknook.ru | Сайт: geeknook.ru
      </div>
    </div>

    <div class="b2b-kp-doc-meta">
      <div>
        <div class="b2b-kp-doc-number">КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ № ${kpNumber}</div>
        <div class="b2b-kp-doc-date">от ${dateFormatted} • Срок действия: 30 календарных дней</div>
      </div>
      <div style="font-size:0.8rem;color:#1e293b;text-align:right;">
        Пакет: <strong>${escapeHTML(pricing.tier.name)}</strong> (${pricing.places} рабочих мест)
      </div>
    </div>

    <div class="b2b-kp-recipient-box">
      <strong>Заказчик:</strong> ${escapeHTML(company)}${inn ? ` (ИНН: ${escapeHTML(inn)})` : ''}<br>
      <strong>Контактное лицо:</strong> ${escapeHTML(contact)} | <strong>Email:</strong> ${escapeHTML(email)}
    </div>

    <div class="b2b-kp-table-wrap">
      <table class="b2b-kp-table">
        <thead>
          <tr>
            <th style="width:36px;text-align:center;">№</th>
            <th>Наименование оборудования и спецификация</th>
            <th style="width:70px;text-align:center;">Кол-во</th>
            <th style="width:90px;text-align:right;">Цена, руб</th>
            <th style="width:75px;text-align:center;">Скидка</th>
            <th style="width:110px;text-align:right;">Сумма, руб</th>
          </tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>
    </div>

    <div class="b2b-kp-total-summary">
      <div class="b2b-kp-summary-line">Базовая розничная стоимость: ${formatPrice(pricing.retailSubtotal)}</div>
      <div class="b2b-kp-summary-line" style="color:#10b981;font-weight:700;">Корпоративная скидка (${pricing.discountPercent}%): -${formatPrice(pricing.discountAmount)}</div>
      <div class="b2b-kp-grand-total">ИТОГО К ОПЛАТЕ: ${formatPrice(pricing.grandTotal)}</div>
      <div class="b2b-kp-words-sum">(${rublesToWordsRu(pricing.grandTotal)})</div>
      <div style="font-size:0.75rem;color:#64748b;margin-top:4px;">НДС не облагается в связи с применением упрощенной системы налогообложения (УСН)</div>
    </div>

    <div class="b2b-kp-conditions">
      <h4>Условия поставки и гарантийные обязательства:</h4>
      <ol style="padding-left:18px;margin:0;">
        <li><strong>Порядок расчетов:</strong> Безналичный расчет в рублях РФ по выставленному счету. Предоставляется полный комплект закрывающих документов (УПД).</li>
        <li><strong>Электронный документооборот (ЭДО):</strong> Диадок (АО «ПФ «СКБ Контур») или СБИС (ООО «Компания «Тензор»).</li>
        <li><strong>Сроки производства и комплектации:</strong> 3–7 рабочих дней с даты зачисления денежных средств на расчетный счет.</li>
        <li><strong>Логистика:</strong> Прямая доставка логистической службой СДЭК / Деловые Линии до офиса заказчика с обязательным страхованием груза.</li>
        <li><strong>Гарантия производителя:</strong> 12 месяцев на все несущие алюминиевые кронштейны Д16Т, массив древесины и систему T-Track. Замена любых элементов при рекламации за счет производителя.</li>
      </ol>
    </div>

    <div class="b2b-kp-signatures-row">
      <div class="b2b-kp-sign-info">
        <strong>Поставщик:</strong> ООО «ГИК НУК»<br>
        Генеральный директор / Затовка С. В.
      </div>
      <div class="b2b-kp-stamp-wrap">
        ${getB2bSignatureSvg()}
        ${getB2bSealSvg()}
      </div>
    </div>
  `;

  modalManager.open('b2bKpModal');
  showToast(`✓ Официальное КП № ${kpNumber} сформировано!`, 'success');

  if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackB2bLead === 'function') {
    window.geekNookAnalytics.trackB2bLead(company, email, `${pricing.places} мест, сумма ${pricing.grandTotal}`);
  }

  if (email || (company && company !== 'ООО «Корпорация»')) {
    submitB2bLeadData({
      company: company || 'Клиент B2B (Генерация КП)',
      email: email || '',
      workplaces: pricing.places,
      package_tier: pricing.tier.name,
      request_type: 'kp_calculation',
      comment: `Сформировано КП № ${kpNumber} на сумму ${pricing.grandTotal} руб.`
    }).catch(() => {});
  }
};

export const printB2bKp = () => {
  soundEngine.play('click');
  window.print();
};

export const copyB2bKpLink = () => {
  soundEngine.play('click');
  const pricing = calculateB2bPricing();
  const text = `Коммерческое предложение GeekNook для ${b2bCalcState.clientCompany || 'компании'}\nПакет: ${pricing.tier.name} (${pricing.places} мест)\nСумма со скидкой: ${formatPrice(pricing.grandTotal)}\nЭкономия: ${formatPrice(pricing.totalSavings)}\nКонтакты: b2b@geeknook.ru | https://geeknook.ru`;
  copyToClipboard(text);
  showToast('Спецификация КП скопирована в буфер обмена!', 'success');
};

export const submitB2bLeadData = async (payload) => {
  const response = await fetch(`${(window.GEEKNOOK_API_BASE_URL || '').replace(/\/$/, '')}/api/b2b-lead.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error('Lead delivery failed');
  const result = await response.json();
  if (result.success !== true) throw new Error('Lead delivery was not acknowledged');
  return result;
};

export const handleB2bSubmit = async (e) => {
  if (e && e.preventDefault) e.preventDefault();
  soundEngine.play('cart');

  const form = e?.target || document.getElementById('b2bLeadForm');
  const submitBtn = form?.querySelector('button[type="submit"]') || document.getElementById('b2bSubmitBtn');
  const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';

  const company = document.getElementById('b2bCompany')?.value.trim() || document.getElementById('b2bLandingCompany')?.value.trim() || '';
  const inn = document.getElementById('b2bInn')?.value.trim() || document.getElementById('b2bLandingInn')?.value.trim() || '';
  const contactName = document.getElementById('b2bContactName')?.value.trim() || document.getElementById('b2bLandingContact')?.value.trim() || '';
  const email = document.getElementById('b2bEmail')?.value.trim() || document.getElementById('b2bLandingEmail')?.value.trim() || '';
  const phone = document.getElementById('b2bPhone')?.value.trim() || document.getElementById('b2bLandingPhone')?.value.trim() || '';
  const workplaces = b2bCalcState.workplaces || document.getElementById('b2bLandingPlaces')?.value || 15;
  const requestType = document.getElementById('b2bRequestType')?.value || 'test_drive';
  const comment = document.getElementById('b2bComment')?.value?.trim() || '';

  if (!company) {
    showToast('Пожалуйста, укажите название компании', 'warning');
    return;
  }
  if (!email && !phone) {
    showToast('Укажите корпоративный email или телефон для связи', 'warning');
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>Отправка заявки...</span>';
  }

  const payload = {
    company: company || 'Компания',
    inn,
    contact_name: contactName,
    email,
    phone,
    workplaces,
    package_tier: b2bCalcState.selectedTierId || 'growth',
    request_type: requestType,
    comment
  };

  try {
    await submitB2bLeadData(payload);

    if (window.geekNookAnalytics && typeof window.geekNookAnalytics.trackB2bLead === 'function') {
      window.geekNookAnalytics.trackB2bLead(company, email, `${workplaces} мест, ${requestType}`);
    }

    closeModal('cadLibraryModal');
    showToast(`✓ Заявка для «${escapeHTML(company)}» успешно принята! Мы свяжемся с вами.`, 'success');

    if (form && typeof form.reset === 'function') {
      form.reset();
    }
  } catch (err) {
    showToast('Не удалось отправить заявку. Попробуйте ещё раз или напишите на b2b@geeknook.ru.', 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml;
    }
  }
};

export const toggleSupportWidget = () => {
  const dropdown = document.getElementById('supportWidgetDropdown');
  const trigger = document.getElementById('supportTriggerBtn');
  if (!dropdown || !trigger) return;
  
  const isHidden = dropdown.style.display === 'none' || !dropdown.style.display;
  dropdown.style.display = isHidden ? 'block' : 'none';
  
  const chatIcon = trigger.querySelector('.support-icon-chat');
  const closeIcon = trigger.querySelector('.support-icon-close');
  const ping = trigger.querySelector('.support-btn-ping');
  
  if (chatIcon && closeIcon) {
    chatIcon.style.display = isHidden ? 'none' : 'block';
    closeIcon.style.display = isHidden ? 'block' : 'none';
  }
  if (ping) {
    ping.style.display = isHidden ? 'none' : 'block';
  }
  if (soundEngine && typeof soundEngine.play === 'function') {
    soundEngine.play('click');
  }
};


// --- 2.1. HARDWARE-ACCELERATED PINNED ANATOMY SHOWCASE MODULE ---
export let anatomyState = {
  activeIndex: 0,
  totalSlides: 5,
  isDesktop: false
};

export const jumpToAnatomyStep = (index) => {
  const idx = Math.max(0, Math.min(anatomyState.totalSlides - 1, index));
  anatomyState.activeIndex = idx;
  if (typeof soundEngine !== 'undefined' && soundEngine.play) {
    soundEngine.play('click');
  }
  trackGoal('ANATOMY_STEP', { step: idx + 1 });

  const pills = document.querySelectorAll('.anatomy-step-pill');
  pills.forEach((p, i) => {
    const isActive = i === idx;
    p.classList.toggle('active', isActive);
    p.setAttribute('aria-selected', isActive ? 'true' : 'false');
    if (isActive) {
      const pillsWrap = p.parentElement;
      if (pillsWrap && pillsWrap.scrollTo) {
        const targetLeft = p.offsetLeft - (pillsWrap.clientWidth - p.offsetWidth) / 2;
        pillsWrap.scrollTo({ left: targetLeft, behavior: 'smooth' });
      }
    }
  });

  const counterEl = document.getElementById('anatomyCounterDisplay');
  if (counterEl) {
    counterEl.textContent = `0${idx + 1} / 05`;
  }

  const progressFill = document.getElementById('anatomyProgressFill');
  if (progressFill) {
    progressFill.style.width = `${((idx + 1) / anatomyState.totalSlides) * 100}%`;
  }

  const section = document.getElementById('anatomy');
  if (section) {
    const rect = section.getBoundingClientRect();
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    const sectionTop = rect.top + scrollTop;
    const scrollRange = Math.max(1, section.offsetHeight - window.innerHeight);
    const DWELL_START = 0.85;
    const targetRatio = (idx / Math.max(1, anatomyState.totalSlides - 1)) * DWELL_START;
    const targetScroll = sectionTop + (targetRatio * scrollRange);
    window.scrollTo({ top: targetScroll, behavior: 'smooth' });
  }
};

export const stepAnatomySlide = (delta) => {
  jumpToAnatomyStep(anatomyState.activeIndex + delta);
};

export const initAnatomyScroll = () => {
  const section = document.getElementById('anatomy');
  const stickyContainer = section ? section.querySelector('.anatomy-sticky-container') : null;
  const track = document.getElementById('anatomyTrack');
  const viewport = document.getElementById('anatomyViewport');
  const progressFill = document.getElementById('anatomyProgressFill');
  const counterEl = document.getElementById('anatomyCounterDisplay');
  const pills = document.querySelectorAll('.anatomy-step-pill');

  if (!section || !track) return;

  let ticking = false;
  let maxTranslate = 0;
  const DWELL_START = 0.85;

  const measure = () => {
    const trackWidth = track.scrollWidth;
    const viewportWidth = viewport ? viewport.clientWidth : window.innerWidth;
    maxTranslate = Math.max(0, trackWidth - viewportWidth + 32);
  };

  measure();
  window.addEventListener('resize', measure, { passive: true });

  // Touch Swipe gesture support on mobile viewport
  if (viewport) {
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartTime = 0;

    viewport.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches.length === 1) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartTime = Date.now();
      }
    }, { passive: true });

    viewport.addEventListener('touchend', (e) => {
      if (e.changedTouches && e.changedTouches.length === 1) {
        const deltaX = e.changedTouches[0].clientX - touchStartX;
        const deltaY = e.changedTouches[0].clientY - touchStartY;
        const deltaTime = Date.now() - touchStartTime;
        if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3 && deltaTime < 600) {
          if (deltaX < 0) {
            stepAnatomySlide(1);
          } else {
            stepAnatomySlide(-1);
          }
        }
      }
    }, { passive: true });
  }

  const updateScroll = () => {
    const rect = section.getBoundingClientRect();
    const scrollRange = Math.max(1, section.offsetHeight - window.innerHeight);
    const currentScroll = -rect.top;
    const rawProgress = Math.max(0, Math.min(1, currentScroll / scrollRange));
    const slideProgress = Math.min(1, rawProgress / DWELL_START);
    const currentX = slideProgress * maxTranslate;

    track.style.transform = `translate3d(-${currentX}px, 0, 0)`;

    if (progressFill) {
      progressFill.style.width = `${Math.round(20 + slideProgress * 80)}%`;
    }

    const activeIdx = Math.min(anatomyState.totalSlides - 1, Math.floor(slideProgress * anatomyState.totalSlides));
    if (activeIdx !== anatomyState.activeIndex) {
      anatomyState.activeIndex = activeIdx;
      pills.forEach((p, i) => {
        const isActive = i === activeIdx;
        p.classList.toggle('active', isActive);
        p.setAttribute('aria-selected', isActive ? 'true' : 'false');
        if (isActive) {
          const pillsWrap = p.parentElement;
          if (pillsWrap && pillsWrap.scrollTo) {
            const targetLeft = p.offsetLeft - (pillsWrap.clientWidth - p.offsetWidth) / 2;
            pillsWrap.scrollTo({ left: targetLeft, behavior: 'smooth' });
          }
        }
      });
      if (counterEl) {
        counterEl.textContent = `0${activeIdx + 1} / 05`;
      }
    }

    // Defensive Pinning Fallback (ensures smooth pinning across WebKit/Safari/Tilda)
    if (stickyContainer) {
      if (rect.top <= 1 && rect.bottom >= window.innerHeight - 2) {
        stickyContainer.style.position = 'fixed';
        stickyContainer.style.top = '0';
        stickyContainer.style.left = '0';
        stickyContainer.style.width = '100%';
        stickyContainer.style.bottom = '';
      } else if (rect.bottom < window.innerHeight - 2) {
        stickyContainer.style.position = 'absolute';
        stickyContainer.style.top = 'auto';
        stickyContainer.style.bottom = '0';
        stickyContainer.style.left = '0';
        stickyContainer.style.width = '100%';
      } else {
        stickyContainer.style.position = 'absolute';
        stickyContainer.style.top = '0';
        stickyContainer.style.bottom = 'auto';
        stickyContainer.style.left = '0';
        stickyContainer.style.width = '100%';
      }
    }

    ticking = false;
  };

  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateScroll);
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  updateScroll();
};

// --- 2.1.5. INTERACTIVE SCROLL ASSEMBLY BLOCK ---
export const initScrollAssembly = () => {
  // Enforce clip on html/body and Tilda wrappers to prevent sticky breakage
  try {
    document.documentElement.style.setProperty('overflow-x', 'clip', 'important');
    document.body.style.setProperty('overflow-x', 'clip', 'important');
    const wrappers = document.querySelectorAll(
      '.t-records, #allrecords, .r.t-rec, .r, .t123, .t-container_100, .t-width, .t-col, .t-col_100, #geeknook-mount-point, .geeknook-tilda-wrapper'
    );
    wrappers.forEach(el => {
      if (el) {
        el.style.setProperty('overflow', 'visible', 'important');
        el.style.setProperty('overflow-x', 'clip', 'important');
        el.style.setProperty('overflow-y', 'visible', 'important');
        el.style.setProperty('max-width', '100%', 'important');
      }
    });
  } catch (_) {}

  const track = document.getElementById('assemblyTrack');
  if (!track) return;

  const sticky = track.querySelector('.scroll-assembly-sticky');

  const slider = document.getElementById('assemblySlider');
  const percentLbl = document.getElementById('percentLbl');
  const badgeText = document.getElementById('badgeText');
  const assemblyTitle = document.getElementById('assemblyTitle');
  const assemblySub = document.getElementById('assemblySub');

  const svgDeck = document.getElementById('svgGroupDeck');
  const svgLegs = document.getElementById('svgGroupLegs');
  const svgCork = document.getElementById('svgGroupCork');
  const svgTray = document.getElementById('svgGroupTray');
  const assemblySvg = document.getElementById('assemblySvg');
  const realImg = document.getElementById('assemblyRealImg');
  const floorShadow = document.getElementById('floorShadow');

  const calloutDeck = document.getElementById('calloutDeck');
  const calloutTtrack = document.getElementById('calloutTtrack');
  const calloutLegs = document.getElementById('calloutLegs');
  const calloutCork = document.getElementById('calloutCork');

  const snapLegL = document.getElementById('snapLegL');
  const snapLegR = document.getElementById('snapLegR');
  const snapDeck = document.getElementById('snapDeck');
  const ctaRow = document.getElementById('ctaRow');

  const navPills = track.querySelectorAll('.assembly-nav-pill');

  let userIsScrubbing = false;
  let hasSnappedLegs = false;
  let hasSnappedDeck = false;

  const STAGES = [
    {
      threshold: 0.0,
      badge: '01 // ВЗРЫВ-СХЕМА (EXPLODED CAD VIEW)',
      title: 'Разобранный вид компонентов',
      sub: 'Каждая деталь спроектирована по стандарту ISO-9241 для максимальной жесткости и нулевого люфта.'
    },
    {
      threshold: 0.25,
      badge: '02 // КАРКАС ИЗ АЛЮМИНИЯ Д16Т',
      title: 'Монтаж силовых опор шасси',
      sub: 'Цельнофрезерованные стойки Д16Т толщиной 25 мкм матового анодирования выдерживают 50+ кг.'
    },
    {
      threshold: 0.50,
      badge: '03 // МАССИВ АМЕРИКАНСКОГО ОРЕХА',
      title: 'Посадка столешницы и фаска 45°',
      sub: 'Отборные цельные ламели твёрдых пород с 11 слоями немецкого экологичного масла Osmo.'
    },
    {
      threshold: 0.75,
      badge: '04 // T-TRACK & КАБЕЛЬ-КАНАЛ',
      title: 'Интеграция модулей и скрытой разводки',
      sub: 'Направляющий паз под углом 45° для крепления держателей без единого винта за 1 секунду.'
    },
    {
      threshold: 0.95,
      badge: '05 // ГОТОВЫЙ МОНОЛИТНЫЙ СЕТАП',
      title: 'Focus Station готов к работе',
      sub: 'Идеальный визуальный дзен, эргономичный подъём экрана на 9 см и 100% защита от царапин.'
    }
  ];

  const clamp = (val, min = 0, max = 1) => Math.min(max, Math.max(min, val));

  const updateAssembly = (p, syncSlider = true) => {
    p = clamp(p);

    if (syncSlider && slider) {
      slider.value = Math.round(p * 100);
    }
    if (percentLbl) {
      percentLbl.textContent = Math.round(p * 100) + '%';
    }

    const pDeck = clamp(p / 0.65);
    const deckY = (1 - pDeck) * -90;
    if (svgDeck) svgDeck.style.transform = `translateY(${deckY}px)`;

    const pLegs = clamp(p / 0.45);
    const legsY = (1 - pLegs) * 80;
    if (svgLegs) svgLegs.style.transform = `translateY(${legsY}px)`;

    const pCork = clamp(p / 0.40);
    const corkY = (1 - pCork) * 130;
    if (svgCork) svgCork.style.transform = `translateY(${corkY}px)`;

    const pTray = clamp(p / 0.75);
    const trayY = (1 - pTray) * 160;
    if (svgTray) svgTray.style.transform = `translateY(${trayY}px)`;

    if (p >= 0.42 && !hasSnappedLegs) {
      hasSnappedLegs = true;
      if (snapLegL && snapLegR) {
        snapLegL.classList.remove('is-snapping');
        snapLegR.classList.remove('is-snapping');
        void snapLegL.offsetWidth;
        snapLegL.classList.add('is-snapping');
        snapLegR.classList.add('is-snapping');
      }
    } else if (p < 0.35) {
      hasSnappedLegs = false;
    }

    if (p >= 0.62 && !hasSnappedDeck) {
      hasSnappedDeck = true;
      if (snapDeck) {
        snapDeck.classList.remove('is-snapping');
        void snapDeck.offsetWidth;
        snapDeck.classList.add('is-snapping');
      }
    } else if (p < 0.55) {
      hasSnappedDeck = false;
    }

    const pCrossfade = clamp((p - 0.65) / 0.28);
    if (assemblySvg) assemblySvg.style.opacity = String(1 - pCrossfade * 0.92);
    if (realImg) {
      realImg.style.opacity = String(pCrossfade);
      realImg.style.transform = `scale(${0.96 + 0.04 * pCrossfade})`;
    }

    if (floorShadow) {
      floorShadow.style.opacity = String(0.3 + 0.65 * p);
      floorShadow.style.transform = `scale(${0.85 + 0.15 * p})`;
    }

    if (calloutDeck) {
      calloutDeck.style.opacity = String(p < 0.7 ? 1 : clamp((0.85 - p) / 0.15));
      calloutDeck.style.transform = `translateY(${deckY * 0.5}px)`;
    }
    if (calloutLegs) {
      calloutLegs.style.opacity = String(p < 0.7 ? 1 : clamp((0.85 - p) / 0.15));
      calloutLegs.style.transform = `translateY(${legsY * 0.5}px)`;
    }
    if (calloutCork) {
      calloutCork.style.opacity = String(p < 0.6 ? 1 : clamp((0.75 - p) / 0.15));
      calloutCork.style.transform = `translateY(${corkY * 0.5}px)`;
    }
    if (calloutTtrack) {
      calloutTtrack.style.opacity = String(p < 0.8 ? 1 : clamp((0.9 - p) / 0.1));
    }

    if (ctaRow) {
      if (p >= 0.92) {
        ctaRow.classList.add('is-visible');
      } else {
        ctaRow.classList.remove('is-visible');
      }
    }

    let currentStage = STAGES[0];
    for (let i = STAGES.length - 1; i >= 0; i--) {
      if (p >= STAGES[i].threshold - 0.05) {
        currentStage = STAGES[i];
        break;
      }
    }
    if (badgeText) badgeText.textContent = currentStage.badge;
    if (assemblyTitle) assemblyTitle.textContent = currentStage.title;
    if (assemblySub) assemblySub.textContent = currentStage.sub;

    navPills.forEach(pill => {
      const pillP = parseFloat(pill.dataset.progress);
      if (Math.abs(p - pillP) < 0.15) {
        pill.classList.add('active');
      } else {
        pill.classList.remove('active');
      }
    });
  };

  const updatePinning = () => {
    if (!sticky) return;
    const rect = track.getBoundingClientRect();
    if (rect.top <= 0 && rect.bottom >= window.innerHeight) {
      sticky.style.position = 'fixed';
      sticky.style.top = '0';
      sticky.style.left = '0';
      sticky.style.width = '100%';
      sticky.style.bottom = '';
    } else if (rect.bottom < window.innerHeight) {
      sticky.style.position = 'absolute';
      sticky.style.top = 'auto';
      sticky.style.bottom = '0';
      sticky.style.left = '0';
      sticky.style.width = '100%';
    } else {
      sticky.style.position = 'absolute';
      sticky.style.top = '0';
      sticky.style.bottom = 'auto';
      sticky.style.left = '0';
      sticky.style.width = '100%';
    }
  };

  const onScroll = () => {
    updatePinning();
    if (userIsScrubbing) return;
    const rect = track.getBoundingClientRect();
    const totalScrollable = track.offsetHeight - window.innerHeight;
    if (totalScrollable <= 0) return;

    const currentScroll = -rect.top;
    const p = clamp(currentScroll / totalScrollable);
    updateAssembly(p, true);
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  if (slider) {
    slider.addEventListener('input', (e) => {
      userIsScrubbing = true;
      const p = parseFloat(e.target.value) / 100;
      updateAssembly(p, false);
    });

    slider.addEventListener('change', (e) => {
      userIsScrubbing = false;
      const p = parseFloat(e.target.value) / 100;
      const totalScrollable = track.offsetHeight - window.innerHeight;
      const trackTop = track.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop);
      window.scrollTo({ top: trackTop + p * totalScrollable, behavior: 'auto' });
    });
  }

  navPills.forEach(pill => {
    pill.addEventListener('click', () => {
      const targetP = parseFloat(pill.dataset.progress);
      const totalScrollable = track.offsetHeight - window.innerHeight;
      const trackTop = track.getBoundingClientRect().top + (window.pageYOffset || document.documentElement.scrollTop);
      const targetScrollTop = trackTop + targetP * totalScrollable;
      window.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
      updateAssembly(targetP, true);
    });
  });

  updateAssembly(0);
  onScroll();
};

// --- 2.2. LIVE NUMBER COUNTER ROLLERS ---
export const initNumberCounters = () => {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
  const counters = document.querySelectorAll('[data-counter]');
  if (!counters.length) return;

  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      obs.unobserve(entry.target);

      const el = entry.target;
      const target = parseFloat(el.getAttribute('data-counter'));
      if (isNaN(target)) return;

      const suffix = el.getAttribute('data-counter-suffix') || '';
      const prefix = el.getAttribute('data-counter-prefix') || '';
      const decimals = parseInt(el.getAttribute('data-counter-decimals') || '0', 10);
      const duration = 1200;
      const startTime = performance.now();

      const animate = (currentTime) => {
        const elapsed = currentTime - startTime;
        const progress = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = (target * eased).toFixed(decimals);
        el.textContent = `${prefix}${current}${suffix}`;

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          el.textContent = `${prefix}${target.toFixed(decimals)}${suffix}`;
        }
      };

      requestAnimationFrame(animate);
    });
  }, { threshold: 0.15 });

  counters.forEach(c => observer.observe(c));
};

// --- 2.3. CAD SPECS TICKER INTERSECTION OBSERVER (Off-screen Culling) ---
export const initTickerObserver = () => {
  if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return;
  const tickerWrap = document.getElementById('heroSpecsTicker');
  if (!tickerWrap) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        tickerWrap.classList.remove('paused');
      } else {
        tickerWrap.classList.add('paused');
      }
    });
  }, { threshold: 0.05 });

  observer.observe(tickerWrap);
};

// --- 2.4. MAGNETIC BUTTON HOVER (Desktop Micro-Pull) ---
export const initMagneticButtons = () => {
  if (typeof window === 'undefined') return;
  const isFinePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  if (!isFinePointer) return;

  const selectors = [
    '.btn-hero-primary',
    '.btn-checkout',
    '.btn-bundle-buy',
    '.btn-cad-download',
    '.btn-kp-action',
    '.anatomy-arrow-btn',
    '.btn-header-catalog',
    '.btn-journal-cta'
  ];

  const elements = document.querySelectorAll(selectors.join(', '));
  elements.forEach(btn => {
    // Dynamic boosted magnetic travel specifically for journal CTA button (user requested ONLY for this button)
    const isJournalBtn = btn.classList.contains('btn-journal-cta') || btn.id === 'journalCtaBtn';
    let rect = null;

    btn.addEventListener('mouseenter', () => {
      rect = btn.getBoundingClientRect();
      btn.style.transition = isJournalBtn
        ? 'transform 0.1s cubic-bezier(0.16, 1, 0.3, 1)'
        : 'transform 0.12s cubic-bezier(0.16, 1, 0.3, 1)';
    }, { passive: true });

    btn.addEventListener('mousemove', (e) => {
      if (!rect) return;
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      let dx, dy;
      if (isJournalBtn) {
        // Boosted magnetic travel: high-response displacement horizontally (dx) and vertically (dy)
        dx = (e.clientX - centerX) * 0.45;
        dy = (e.clientY - centerY) * 0.75;
        // Fluid bounding clamp to prevent drifting outside visual layout
        dx = Math.max(-55, Math.min(55, dx));
        dy = Math.max(-28, Math.min(28, dy));
      } else {
        dx = (e.clientX - centerX) * 0.24;
        dy = (e.clientY - centerY) * 0.24;
      }

      btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }, { passive: true });

    btn.addEventListener('mouseleave', () => {
      rect = null;
      btn.style.transition = isJournalBtn
        ? 'transform 0.6s cubic-bezier(0.34, 1.56, 0.64, 1)'
        : 'transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1)';
      btn.style.transform = 'translate3d(0, 0, 0)';
    }, { passive: true });
  });
};

