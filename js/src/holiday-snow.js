// GeekNook module: holiday-snow.js
// Seasonal Antigravity-inspired crystalline snowfall + restrained architectural holiday accents.
import { safeStorage, showToast, soundEngine } from './core.js';

export const HOLIDAY_SNOW_STORAGE_KEY = 'geeknook_holiday_snow_v1';

const CANVAS_ID = 'geeknookSnowCanvas';
const GARLAND_ID = 'geeknookHeaderGarland';
const ACTIVE_CLASS = 'gn-holiday-active';
const LITE_CLASS = 'gn-holiday-lite';
const SQRT3_2 = 0.8660254;

const SNOWFLAKE_SVG = `
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <line x1="12" y1="2" x2="12" y2="22"></line>
    <line x1="2" y1="12" x2="22" y2="12"></line>
    <path d="m20 16-4-4 4-4"></path>
    <path d="m4 8 4 4-4 4"></path>
    <path d="m16 4-4 4-4-4"></path>
    <path d="m8 20 4-4 4 4"></path>
  </svg>
`;

const GARLAND_BULB_CLASSES = ['bulb-amber', 'bulb-pine', 'bulb-ice', 'bulb-ruby', 'bulb-amber', 'bulb-ice'];

const createGarlandMarkup = () => {
  const count = 14;
  const width = 1440;
  const height = 34;
  const step = width / count;
  let paths = '';
  let bulbs = '';

  for (let i = 0; i < count; i++) {
    const x1 = i * step;
    const x2 = (i + 1) * step;
    const cx = x1 + step * 0.5;
    const wireAnchorY = i % 2 === 0 ? 11.5 : 9.5;
    const ctrlY = wireAnchorY + 9.5;
    paths += `M${x1.toFixed(1)},2 Q${cx.toFixed(1)},${ctrlY.toFixed(1)} ${x2.toFixed(1)},2 `;
    const cls = GARLAND_BULB_CLASSES[i % GARLAND_BULB_CLASSES.length];
    const delay = ((i % 4) * 1.1).toFixed(2);
    const socketTop = wireAnchorY + 3.2;
    const bulbCy = socketTop + 8.6;
    bulbs += `
      <g class="gn-garland-node ${cls}" style="--gn-delay:${delay}s">
        <circle cx="${cx.toFixed(1)}" cy="${bulbCy.toFixed(1)}" r="10.5" class="gn-garland-halo" />
        <line x1="${cx.toFixed(1)}" y1="${(wireAnchorY + 1.5).toFixed(1)}" x2="${cx.toFixed(1)}" y2="${socketTop.toFixed(1)}" class="gn-garland-stem" />
        <rect x="${(cx - 2.2).toFixed(1)}" y="${socketTop.toFixed(1)}" width="4.4" height="3.8" rx="1" class="gn-garland-socket" />
        <ellipse cx="${cx.toFixed(1)}" cy="${bulbCy.toFixed(1)}" rx="4.4" ry="6.2" class="gn-garland-bulb" />
        <ellipse cx="${(cx - 1.3).toFixed(1)}" cy="${(bulbCy - 1.7).toFixed(1)}" rx="1.35" ry="2.2" class="gn-garland-specular" />
      </g>
    `;
  }

  return `
    <svg class="gn-garland-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <path d="${paths.trim()}" fill="none" class="gn-garland-wire" />
      ${bulbs}
    </svg>
  `;
};

const createSnowParticle = (width, height, randomY = false) => {
  const layerRoll = Math.random();
  const layer = layerRoll < 0.52 ? 0 : layerRoll < 0.86 ? 1 : 2;
  const radius =
    layer === 0 ? 0.9 + Math.random() * 0.7 :
    layer === 1 ? 1.6 + Math.random() * 1.0 :
    2.7 + Math.random() * 1.2;

  return {
    layer,
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -12 - Math.random() * 40,
    vx: 0,
    vy:
      layer === 0 ? 18 + Math.random() * 12 :
      layer === 1 ? 30 + Math.random() * 18 :
      46 + Math.random() * 24,
    radius,
    alpha:
      layer === 0 ? 0.34 + Math.random() * 0.22 :
      layer === 1 ? 0.52 + Math.random() * 0.26 :
      0.66 + Math.random() * 0.24,
    swayAmp: layer === 0 ? 8 + Math.random() * 8 : 12 + Math.random() * 14,
    swayFreq: 0.45 + Math.random() * 0.65,
    phase: Math.random() * Math.PI * 2,
    angle: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.75
  };
};

export const holidaySnowManager = {
  enabled: true,
  initialized: false,
  reducedMotion: false,
  saveDataMode: false,
  isLowEnd: false,
  degraded: false,
  slowFrameStreak: 0,
  minFrameMs: 16,
  isDarkTheme: false,
  isModalOpen: false,
  canvas: null,
  ctx: null,
  rafId: 0,
  lastTime: 0,
  lastRenderTime: 0,
  width: 0,
  height: 0,
  dpr: 1,
  particles: [],
  pointerX: -9999,
  pointerY: -9999,
  pointerActive: false,
  motionMedia: null,
  themeObserver: null,
  bodyObserver: null,
  viewportObserver: null,
  resizeTimer: null,

  detectDeviceProfile() {
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    this.saveDataMode = Boolean(conn && conn.saveData);
    const cores = Number(navigator.hardwareConcurrency || 0);
    const mem = Number(navigator.deviceMemory || 0);
    const isNarrow = (window.innerWidth || 1024) < 640;
    this.isLowEnd = this.saveDataMode || (cores > 0 && cores <= 4) || (mem > 0 && mem <= 4) || isNarrow;
    this.minFrameMs = this.isLowEnd ? 32 : 16;
  },

  readPreference() {
    const saved = safeStorage.getItem(HOLIDAY_SNOW_STORAGE_KEY);
    return saved !== 'off';
  },

  syncHtmlState() {
    const root = document.documentElement;
    if (!root) return;
    if (this.enabled) root.classList.add(ACTIVE_CLASS);
    else root.classList.remove(ACTIVE_CLASS);
    root.classList.toggle(LITE_CLASS, Boolean(this.saveDataMode || this.degraded));
    this.isDarkTheme = root.getAttribute('data-theme') === 'dark';
  },

  ensureHeaderGarland() {
    const header = document.getElementById('siteHeader');
    if (!header || document.getElementById(GARLAND_ID)) return;
    const garland = document.createElement('div');
    garland.id = GARLAND_ID;
    garland.className = 'gn-holiday-garland';
    garland.setAttribute('aria-hidden', 'true');
    garland.innerHTML = createGarlandMarkup();
    header.appendChild(garland);

    const brandLogo = header.querySelector('.brand-logo');
    if (brandLogo && !brandLogo.querySelector('.gn-brand-holiday-pin')) {
      const pin = document.createElement('span');
      pin.className = 'gn-brand-holiday-pin';
      pin.setAttribute('aria-hidden', 'true');
      pin.innerHTML = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M8 1v14M1 8h14M3.2 3.2l9.6 9.6M12.8 3.2 3.2 12.8" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>`;
      brandLogo.appendChild(pin);
    }
  },

  ensureToggleButtons() {
    const navActions = document.querySelector('.site-header .nav-actions');
    if (navActions && !document.getElementById('snowToggleBtn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'snowToggleBtn';
      btn.className = 'nav-icon-btn snow-toggle-btn';
      btn.setAttribute('aria-label', 'Переключить новогодний снег');
      btn.setAttribute('onclick', 'window.geekNookApp && window.geekNookApp.toggleHolidaySnow()');
      btn.innerHTML = SNOWFLAKE_SVG;
      const anchor = document.getElementById('soundToggleBtn') || document.getElementById('themeToggleBtn');
      if (anchor && anchor.parentNode === navActions) {
        navActions.insertBefore(btn, anchor);
      } else {
        navActions.prepend(btn);
      }
    }

    const mobileActions = document.querySelector('#mobileNavDrawer .mobile-header-actions, .mobile-nav-drawer .mobile-header-actions');
    if (mobileActions && !document.getElementById('mobileSnowToggleBtn')) {
      const mBtn = document.createElement('button');
      mBtn.type = 'button';
      mBtn.id = 'mobileSnowToggleBtn';
      mBtn.className = 'mobile-icon-btn snow-toggle-btn';
      mBtn.setAttribute('aria-label', 'Переключить новогодний снег');
      mBtn.setAttribute('onclick', 'window.geekNookApp && window.geekNookApp.toggleHolidaySnow()');
      mBtn.innerHTML = SNOWFLAKE_SVG;
      const mAnchor = document.getElementById('mobileSoundToggleBtn') || mobileActions.firstElementChild;
      if (mAnchor) mobileActions.insertBefore(mBtn, mAnchor);
      else mobileActions.appendChild(mBtn);
    }
  },

  updateButtonUI() {
    const btns = [
      document.getElementById('snowToggleBtn'),
      document.getElementById('mobileSnowToggleBtn')
    ].filter(Boolean);

    btns.forEach((btn) => {
      btn.setAttribute('aria-pressed', this.enabled ? 'true' : 'false');
      btn.classList.toggle('is-active', this.enabled);
      btn.title = this.enabled
        ? 'Новогодний снег включён (нажмите, чтобы скрыть)'
        : 'Новогодний снег выключен (нажмите, чтобы включить)';
    });
  },

  ensureCanvas() {
    if (this.canvas && document.body.contains(this.canvas)) return this.canvas;
    let canvas = document.getElementById(CANVAS_ID);
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = CANVAS_ID;
      canvas.className = 'gn-holiday-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
    }
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    return canvas;
  },

  resizeCanvas() {
    if (!this.canvas || !this.ctx) return;
    this.width = window.innerWidth || document.documentElement.clientWidth || 375;
    this.height = window.innerHeight || document.documentElement.clientHeight || 667;
    const rawDpr = window.devicePixelRatio || 1;
    this.dpr = this.isLowEnd || this.degraded ? 1 : Math.min(rawDpr, 1.5);
    this.canvas.width = Math.max(1, Math.round(this.width * this.dpr));
    this.canvas.height = Math.max(1, Math.round(this.height * this.dpr));
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    let targetCount = this.width < 640 ? 34 : this.width < 1024 ? 52 : 74;
    if (this.isLowEnd) {
      targetCount = this.width < 640 ? 22 : this.width < 1024 ? 32 : 42;
    }
    if (this.degraded) {
      targetCount = Math.max(14, Math.floor(targetCount * 0.6));
    }

    if (this.particles.length === 0) {
      for (let i = 0; i < targetCount; i++) {
        this.particles.push(createSnowParticle(this.width, this.height, true));
      }
    } else if (this.particles.length < targetCount) {
      while (this.particles.length < targetCount) {
        this.particles.push(createSnowParticle(this.width, this.height, true));
      }
    } else if (this.particles.length > targetCount) {
      this.particles.length = targetCount;
    }
  },

  drawCrystal(ctx, x, y, r, angle, alpha) {
    const arm = r * 1.15;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const dx1 = arm * c;
    const dy1 = arm * s;
    const dx2 = arm * (0.5 * c - SQRT3_2 * s);
    const dy2 = arm * (SQRT3_2 * c + 0.5 * s);
    const dx3 = arm * (-0.5 * c - SQRT3_2 * s);
    const dy3 = arm * (SQRT3_2 * c - 0.5 * s);

    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    ctx.strokeStyle = this.isDarkTheme
      ? `rgba(218, 234, 255, ${alpha.toFixed(3)})`
      : `rgba(104, 150, 212, ${(alpha * 0.85).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(x - dx1, y - dy1);
    ctx.lineTo(x + dx1, y + dy1);
    ctx.moveTo(x - dx2, y - dy2);
    ctx.lineTo(x + dx2, y + dy2);
    ctx.moveTo(x - dx3, y - dy3);
    ctx.lineTo(x + dx3, y + dy3);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.75, r * 0.28), 0, Math.PI * 2);
    ctx.fill();
  },

  stepFrame(now) {
    if (!this.enabled || this.reducedMotion || this.saveDataMode || document.hidden || !this.ctx || !this.canvas) {
      this.rafId = 0;
      return;
    }

    const effectiveMinMs = this.isModalOpen ? Math.max(this.minFrameMs, 64) : this.minFrameMs;
    if (this.lastRenderTime && now - this.lastRenderTime < effectiveMinMs) {
      this.rafId = window.requestAnimationFrame((ts) => this.stepFrame(ts));
      return;
    }

    const rawDtMs = this.lastTime ? now - this.lastTime : 16;
    if (rawDtMs > Math.max(48, effectiveMinMs * 1.65) && rawDtMs < 400) {
      this.slowFrameStreak++;
      if (!this.degraded && this.slowFrameStreak >= 6) {
        this.degraded = true;
        this.minFrameMs = 36;
        this.particles.length = Math.max(14, Math.floor(this.particles.length * 0.6));
        this.syncHtmlState();
      }
    } else if (rawDtMs <= Math.max(36, effectiveMinMs * 1.25)) {
      this.slowFrameStreak = 0;
    }

    const dt = this.lastTime ? Math.min(rawDtMs / 1000, 0.05) : 0.016;
    this.lastTime = now;
    this.lastRenderTime = now;
    const tSec = now * 0.001;

    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    const dark = this.isDarkTheme;
    const hasPointer = !this.isLowEnd && !this.degraded && this.pointerActive && w >= 768;
    const px = this.pointerX;
    const py = this.pointerY;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const sway = Math.sin(tSec * p.swayFreq + p.phase) * p.swayAmp * dt;
      p.y += p.vy * dt;
      p.x += sway + p.vx * dt;
      p.angle += p.rotSpeed * dt;

      if (hasPointer) {
        const dx = p.x - px;
        const dy = p.y - py;
        const distSq = dx * dx + dy * dy;
        if (distSq > 4 && distSq < 12100) {
          const dist = Math.sqrt(distSq);
          const push = (1 - dist / 110) * 140 * dt;
          p.vx += (dx / dist) * push;
        }
      }
      p.vx *= 0.94;

      if (p.y > h + 16) {
        p.y = -12 - Math.random() * 18;
        p.x = Math.random() * w;
        p.vx = 0;
      } else if (p.x < -20) {
        p.x = w + 16;
      } else if (p.x > w + 20) {
        p.x = -16;
      }

      const twinkle = 0.86 + 0.14 * Math.sin(tSec * 1.4 + p.phase);
      const a = p.alpha * twinkle;

      if (p.layer === 2) {
        this.drawCrystal(ctx, p.x, p.y, p.radius, p.angle, a);
      } else {
        ctx.fillStyle = dark
          ? `rgba(232, 242, 255, ${a.toFixed(3)})`
          : `rgba(104, 150, 212, ${Math.min(0.95, a * 0.84).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();

        if (p.layer === 1) {
          ctx.fillStyle = dark
            ? `rgba(255, 255, 255, ${Math.min(1, a * 0.9).toFixed(3)})`
            : `rgba(255, 255, 255, ${(a * 0.9).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 0.52, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    this.rafId = window.requestAnimationFrame((ts) => this.stepFrame(ts));
  },

  startLoop() {
    if (!this.enabled || this.reducedMotion || this.saveDataMode || document.hidden) return;
    const canvas = this.ensureCanvas();
    canvas.style.display = 'block';
    this.resizeCanvas();
    if (!this.rafId) {
      this.lastTime = 0;
      this.lastRenderTime = 0;
      this.rafId = window.requestAnimationFrame((ts) => this.stepFrame(ts));
    }
  },

  stopLoop() {
    if (this.rafId) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.lastTime = 0;
    this.lastRenderTime = 0;
    if (this.ctx && this.canvas) {
      this.ctx.clearRect(0, 0, this.width, this.height);
      if (!this.enabled || this.reducedMotion || this.saveDataMode) {
        this.canvas.style.display = 'none';
      }
    }
  },

  setEnabled(nextEnabled, withFeedback = false) {
    this.enabled = Boolean(nextEnabled);
    safeStorage.setItem(HOLIDAY_SNOW_STORAGE_KEY, this.enabled ? 'on' : 'off');
    this.syncHtmlState();
    this.updateButtonUI();
    if (this.enabled && !this.reducedMotion && !this.saveDataMode) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
    if (withFeedback) {
      if (soundEngine && typeof soundEngine.play === 'function') soundEngine.play('toggle');
      showToast(this.enabled ? 'Новогодний снег включён' : 'Новогодний снег выключен');
    }
    return this.enabled;
  },

  toggle(withFeedback = true) {
    return this.setEnabled(!this.enabled, withFeedback);
  },

  init() {
    if (this.initialized) return;
    this.initialized = true;

    this.motionMedia = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this.reducedMotion = Boolean(this.motionMedia && this.motionMedia.matches);
    this.detectDeviceProfile();
    this.enabled = this.readPreference();

    this.ensureHeaderGarland();
    this.ensureToggleButtons();
    this.syncHtmlState();
    this.updateButtonUI();

    this.themeObserver = new MutationObserver(() => {
      this.isDarkTheme = document.documentElement.getAttribute('data-theme') === 'dark';
    });
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme']
    });

    if (document.body) {
      this.isModalOpen = document.body.classList.contains('modal-open');
      this.bodyObserver = new MutationObserver(() => {
        this.isModalOpen = document.body.classList.contains('modal-open');
      });
      this.bodyObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class']
      });
    }

    if (this.motionMedia) {
      const onMotionChange = (e) => {
        this.reducedMotion = Boolean(e.matches);
        if (this.reducedMotion) this.stopLoop();
        else if (this.enabled && !this.saveDataMode) this.startLoop();
      };
      if (typeof this.motionMedia.addEventListener === 'function') {
        this.motionMedia.addEventListener('change', onMotionChange);
      } else if (typeof this.motionMedia.addListener === 'function') {
        this.motionMedia.addListener(onMotionChange);
      }
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.stopLoop();
      else if (this.enabled && !this.reducedMotion && !this.saveDataMode) this.startLoop();
    });

    window.addEventListener('resize', () => {
      clearTimeout(this.resizeTimer);
      this.resizeTimer = setTimeout(() => {
        this.detectDeviceProfile();
        this.syncHtmlState();
        if (this.enabled && !this.reducedMotion && !this.saveDataMode) this.resizeCanvas();
      }, 150);
    }, { passive: true });

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || this.isLowEnd || this.degraded) {
        this.pointerActive = false;
        return;
      }
      this.pointerX = e.clientX;
      this.pointerY = e.clientY;
      this.pointerActive = true;
    }, { passive: true });

    window.addEventListener('pointerleave', () => {
      this.pointerActive = false;
    }, { passive: true });

    if (typeof IntersectionObserver === 'function') {
      this.viewportObserver = new IntersectionObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting && this.enabled && !this.reducedMotion && !this.saveDataMode && !document.hidden) {
          this.startLoop();
        } else if (!entry.isIntersecting) {
          this.stopLoop();
        }
      });
      this.viewportObserver.observe(document.documentElement);
    }

    if (this.enabled && !this.reducedMotion && !this.saveDataMode) {
      this.startLoop();
    }
  }
};

export const initHolidaySnow = () => holidaySnowManager.init();
export const toggleHolidaySnow = (withFeedback = true) => holidaySnowManager.toggle(withFeedback);
