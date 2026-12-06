// GeekNook module: interactive.js
import { escapeHTML, formatPrice, modalManager, safeStorage, showToast, soundEngine, state, themeManager, toggleSound, trackGoal } from './core.js';
import { holidaySnowManager, toggleHolidaySnow } from './holiday-snow.js';
import { applyCheckoutPromo, applyPromoCode, applyQuickBuyPromo, clearCart, closeCartDrawer, openCartDrawer, removePromoCode } from './cart-checkout.js';
import { addBundleToCart, closeModal, openConfigurator, openLegalModal, openQuickView, openQuiz, selectConfigLength } from './catalog-modals.js';
import { setConfigViewMode } from './three-studio.js';
import { openCadModal, openErgonomicsCalculator, switchLabTab, switchProductionTab } from './engineering-labs.js';


// --- COMMAND PALETTE (Cmd+K / Ctrl+K) ---
export let cmdPaletteActiveIdx = 0;
export let cmdFilteredItems = [];

export const getCommandItems = () => {
  const items = [
    {
      id: 'action-theme-toggle',
      category: 'Настройки',
      title: 'Сменить тему: Тёмная / Светлая',
      sub: `Сейчас: ${themeManager.currentTheme === 'dark' ? 'Тёмная тема' : 'Светлая тема'} (горячая клавиша: T)`,
      badge: 'Тема (T)',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"></circle><path d="M12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"></path></svg>',
      action: () => { closeCommandPalette(); themeManager.toggleTheme(true); }
    },
    {
      id: 'action-theme-system',
      category: 'Настройки',
      title: 'Синхронизировать тему с системой (Auto)',
      sub: 'Автоматически следовать системной теме устройства (тёмная / светлая)',
      badge: 'Системная',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>',
      action: () => { closeCommandPalette(); themeManager.resetToSystem(true); }
    },
    {
      id: 'action-sound-toggle',
      category: 'Настройки',
      title: 'Тактильный звук (Micro-Haptics)',
      sub: `Сейчас: ${soundEngine.enabled ? 'Включен' : 'Выключен'} (горячая клавиша: S)`,
      badge: 'Звук (S)',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>',
      action: () => { closeCommandPalette(); toggleSound(); }
    },
    {
      id: 'action-snow-toggle',
      category: 'Настройки',
      title: 'Новогодний снег и зимнее оформление',
      sub: `Сейчас: ${holidaySnowManager.enabled ? 'Включено' : 'Выключено'}`,
      badge: 'Зима',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="2" x2="12" y2="22"></line><line x1="2" y1="12" x2="22" y2="12"></line><path d="m20 16-4-4 4-4"></path><path d="m4 8 4 4-4 4"></path><path d="m16 4-4 4-4-4"></path><path d="m8 20 4-4 4 4"></path></svg>',
      action: () => { closeCommandPalette(); toggleHolidaySnow(); }
    },
    {
      id: 'action-open-promo',
      category: 'Корзина',
      title: 'Ввести промокод',
      sub: 'Применить скидку к заказу',
      badge: 'Скидка',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>',
      action: () => {
        closeCommandPalette();
        openCartDrawer();
        setTimeout(() => {
          const inp = document.getElementById('promoInput');
          if (inp) inp.focus();
        }, 300);
      }
    },
    ...(state.activePromoCode ? [{
      id: 'action-promo-remove',
      category: 'Корзина',
      title: `Сбросить промокод: ${state.activePromoCode}`,
      sub: `Текущая скидка: ${state.promoDiscountPercent}%`,
      badge: 'Сбросить',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>',
      action: () => {
        closeCommandPalette();
        removePromoCode();
      }
    }] : []),
    {
      id: 'action-bundles',
      category: 'Инструменты',
      title: 'Готовые инженерные комплекты (-15%)',
      sub: 'Developer Pro, Creator Studio, Minimalist Focus',
      badge: 'Скидки',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 8 21 21 3 21 3 8"></polyline><line x1="1" y1="3" x2="23" y2="3"></line><path d="M10 12h4"></path></svg>',
      action: () => {
        closeCommandPalette();
        const el = document.getElementById('bundles');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }
    },
    {
      id: 'action-ergo',
      category: 'Инструменты',
      title: 'Калькулятор эргономики осанки (ISO 9241)',
      sub: 'Расчет высоты монитора и разгрузка шеи под ваш рост',
      badge: 'ISO-9241',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"></path></svg>',
      action: () => { closeCommandPalette(); openErgonomicsCalculator(); }
    },
    {
      id: 'action-b2b',
      category: 'B2B & Опт',
      title: 'B2B Оснащение IT-офисов & Тест-драйв',
      sub: 'Оснащение офисов 5–100+ мест, скидки до 20%, бесплатный тест-драйв 14 дней',
      badge: 'B2B -20%',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path></svg>',
      action: () => {
        closeCommandPalette();
        if (window.location.pathname.endsWith('b2b.html') || window.location.pathname.endsWith('/b2b') || window.location.pathname.includes('/b2b')) {
          const el = document.getElementById('calculator');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        } else {
          window.location.href = '/b2b';
        }
      }
    },
    {
      id: 'action-cad',
      category: 'Инструменты',
      title: '3D CAD-библиотека (.STEP / .GLB / .DWG)',
      sub: 'Файлы для дизайнеров и архитекторов',
      badge: 'CAD Models',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.3 15.3l-6.6 6.6c-.4.4-1 .4-1.4 0l-9.9-9.9c-.4-.4-.4-1 0-1.4l6.6-6.6c.4-.4 1-.4 1.4 0l9.9 9.9c.4.4.4 1 0 1.4z"></path></svg>',
      action: () => { closeCommandPalette(); openCadModal(); }
    },
    {
      id: 'action-blueprint',
      category: 'Инструменты',
      title: 'Взрыв-схема Focus Station (Blueprint)',
      sub: 'Интерактивные узлы: Д16Т, каленые винты 8.8, пробка 2 мм',
      badge: 'Чертеж',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 18h8"></path><path d="M3 22h18"></path><path d="M14 22a7 7 0 1 0-14 0"></path></svg>',
      action: () => {
        closeCommandPalette();
        switchLabTab('blueprint');
        const el = document.getElementById('production');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
        switchProductionTab('blueprint');
      }
    },
    {
      id: 'action-fea-lab',
      category: 'Инструменты',
      title: 'FEA Лаборатория сопромата & Краш-тест',
      sub: 'Интерактивная тепловая карта деформации и тест прочности 5–85 кг',
      badge: 'Сопромат',
      icon: '⚙️',
      action: () => {
        closeCommandPalette();
        const feaEl = document.getElementById('feaStressCanvas');
        if (feaEl) {
          switchLabTab('fea');
          const el = document.getElementById('production');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        } else {
          const isTilda = window.location.hostname.includes('geeknook.ru') || window.location.hostname.includes('tilda');
          window.location.href = (isTilda ? '/lab' : 'lab.html') + '#labTabFea';
        }
      }
    },
    {
      id: 'action-cable-physics',
      category: 'Инструменты',
      title: 'Симулятор кабель-менеджмента 360° (Verlet)',
      sub: 'Интерактивная физика кабелей и магнитная укладка T-Track',
      badge: 'Физика',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 14a8 8 0 0 1 16 0v4a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-4a2 2 0 0 0-4 0v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4z"></path></svg>',
      action: () => {
        closeCommandPalette();
        const cableEl = document.getElementById('cableSimulatorCard');
        if (cableEl) {
          switchLabTab('cables');
          cableEl.scrollIntoView({ behavior: 'smooth' });
        } else {
          const isTilda = window.location.hostname.includes('geeknook.ru') || window.location.hostname.includes('tilda');
          window.location.href = (isTilda ? '/lab' : 'lab.html') + '#labTabCables';
        }
      }
    },
    {
      id: 'action-3d-studio',
      category: 'Инструменты',
      title: '3D Студия Focus Station (WebGL Three.js)',
      sub: 'Орбитальная 3D-модель, монтаж в Т-паз и 3D взрыв-схема',
      badge: 'WebGL 3D',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path></svg>',
      action: () => {
        closeCommandPalette();
        openConfigurator();
        setConfigViewMode('3d');
      }
    },
    {
      id: 'action-config',
      category: 'Инструменты',
      title: '3D-Конструктор Focus Station',
      sub: 'Собрать индивидуальный сетап подставки',
      badge: 'Инструмент',
      icon: '⚙️',
      action: () => { closeCommandPalette(); openConfigurator(); }
    },
    {
      id: 'action-matcher',
      category: 'Инструменты',
      title: 'Примерщик мониторов (Setup Matcher)',
      sub: 'Проверить размер подставки под 24", 27", 34" Ultrawide',
      badge: 'Калькулятор',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21.3 15.3l-6.6 6.6c-.4.4-1 .4-1.4 0l-9.9-9.9c-.4-.4-.4-1 0-1.4l6.6-6.6c.4-.4 1-.4 1.4 0l9.9 9.9c.4.4.4 1 0 1.4z"></path></svg>',
      action: () => { closeCommandPalette(); openSetupMatcher(); }
    },
    {
      id: 'action-quiz',
      category: 'Инструменты',
      title: 'Квиз подбора сетапа',
      sub: 'Ответьте на 3 вопроса для идеальной станции',
      badge: 'Квиз',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><circle cx="12" cy="12" r="6"></circle><circle cx="12" cy="12" r="2"></circle></svg>',
      action: () => { closeCommandPalette(); openQuiz(); }
    },
    {
      id: 'action-cart',
      category: 'Действия',
      title: 'Открыть корзину',
      sub: `В корзине: ${state.cart.reduce((s, i) => s + (parseInt(i.quantity, 10) || 1), 0)} шт.`,
      badge: 'Корзина',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>',
      action: () => { closeCommandPalette(); openCartDrawer(); }
    },
    {
      id: 'action-clear-cart',
      category: 'Действия',
      title: 'Очистить всю корзину',
      sub: 'Удалить все добавленные товары',
      badge: 'Корзина',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>',
      action: () => { closeCommandPalette(); clearCart(); }
    },
    {
      id: 'action-telegram',
      category: 'Действия',
      title: 'Связаться с инженером в Telegram',
      sub: 'Быстрая консультация по сетапу и размерам',
      badge: 'Чат',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>',
      action: () => { closeCommandPalette(); window.open('https://t.me/GEEKNOOK_bot', '_blank'); }
    },
    {
      id: 'action-legal',
      category: 'Информация',
      title: 'Доставка и гарантия 6 месяцев',
      sub: 'СДЭК по всей России, оплата при осмотре',
      badge: 'Сервис',
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>',
      action: () => { closeCommandPalette(); openLegalModal('delivery'); }
    }
  ];

  (GEEKNOOK_DATA.bundles || []).forEach(b => {
    items.push({
      id: `bundle-${b.id}`,
      category: 'Готовые комплекты',
      title: b.title,
      sub: `${formatPrice(b.price)} • ${b.badge} • ${b.savings}`,
      badge: `${formatPrice(b.price)}`,
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 8 21 21 3 21 3 8"></polyline><line x1="1" y1="3" x2="23" y2="3"></line><path d="M10 12h4"></path></svg>',
      action: () => { closeCommandPalette(); addBundleToCart(b.id); }
    });
  });

  (GEEKNOOK_DATA.allProducts || []).forEach(p => {
    items.push({
      id: `product-${p.id}`,
      category: p.category === 'boards' ? 'Доски Focus Station' : (p.category === 'accessories' ? 'Модули T-Track' : 'Коврики'),
      title: p.title,
      sub: `${formatPrice(p.price)} • ${p.materials ? p.materials.split(',')[0] : 'Массив дерева'}`,
      badge: `${formatPrice(p.price)}`,
      icon: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 16 21 21 3 21 3 16"></polyline><line x1="12" y1="1" x2="12" y2="16"></line><line x1="8" y1="12" x2="12" y2="16"></line><line x1="16" y1="12" x2="12" y2="16"></line></svg>',
      action: () => { closeCommandPalette(); openQuickView(p.id); }
    });
  });

  return items;
};

export const openCommandPalette = () => {
  trackGoal('COMMAND_PALETTE');
  modalManager.open('commandPaletteModal');
  const input = document.getElementById('cmdPaletteInput');
  if (input) {
    input.value = '';
    setTimeout(() => input.focus(), 50);
  }
  cmdPaletteActiveIdx = 0;
  renderCommandResults('');
};

export const closeCommandPalette = () => {
  modalManager.close('commandPaletteModal');
};

export const renderCommandResults = (query = '') => {
  const container = document.getElementById('cmdPaletteResults');
  if (!container) return;

  const allItems = getCommandItems();
  const cleanQ = query.trim().toLowerCase();

  cmdFilteredItems = cleanQ
    ? allItems.filter(item =>
        item.title.toLowerCase().includes(cleanQ) ||
        item.sub.toLowerCase().includes(cleanQ) ||
        item.category.toLowerCase().includes(cleanQ)
      )
    : allItems;

  if (cmdFilteredItems.length === 0) {
    container.innerHTML = `
      <div style="padding: 32px 16px; text-align: center; color: rgba(255, 255, 255, 0.4); font-size: 0.9375rem;">
        Ничего не найдено по запросу «${escapeHTML(cleanQ)}»
      </div>
    `;
    return;
  }

  if (cmdPaletteActiveIdx >= cmdFilteredItems.length) {
    cmdPaletteActiveIdx = 0;
  }

  const groups = {};
  cmdFilteredItems.forEach((item, idx) => {
    if (!groups[item.category]) groups[item.category] = [];
    groups[item.category].push({ item, globalIdx: idx });
  });

  let html = '';
  Object.entries(groups).forEach(([cat, list]) => {
    html += `<div class="cmd-group-title">${escapeHTML(cat)}</div>`;
    list.forEach(({ item, globalIdx }) => {
      const isActive = globalIdx === cmdPaletteActiveIdx;
      html += `
        <div class="cmd-item ${isActive ? 'active' : ''}" onclick="window.geekNookApp.executeCommand(${globalIdx})">
          <div class="cmd-item-left">
            <span class="cmd-item-icon">${item.icon}</span>
            <div>
              <span class="cmd-item-title">${escapeHTML(item.title)}</span>
              <span class="cmd-item-sub">${escapeHTML(item.sub)}</span>
            </div>
          </div>
          <span class="cmd-item-badge">${escapeHTML(item.badge)}</span>
        </div>
      `;
    });
  });

  container.innerHTML = html;
};

export const executeCommand = (idx) => {
  if (cmdFilteredItems[idx] && typeof cmdFilteredItems[idx].action === 'function') {
    cmdFilteredItems[idx].action();
  }
};

export const initCommandPalette = () => {
  const input = document.getElementById('cmdPaletteInput');
  if (input) {
    input.addEventListener('input', (e) => {
      cmdPaletteActiveIdx = 0;
      renderCommandResults(e.target.value);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (cmdFilteredItems.length > 0) {
          cmdPaletteActiveIdx = (cmdPaletteActiveIdx + 1) % cmdFilteredItems.length;
          renderCommandResults(input.value);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (cmdFilteredItems.length > 0) {
          cmdPaletteActiveIdx = (cmdPaletteActiveIdx - 1 + cmdFilteredItems.length) % cmdFilteredItems.length;
          renderCommandResults(input.value);
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        executeCommand(cmdPaletteActiveIdx);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeCommandPalette();
      }
    });
  }

  // Global shortcut Cmd+K / Ctrl+K
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const modal = document.getElementById('commandPaletteModal');
      if (modal && modal.classList.contains('active')) {
        closeCommandPalette();
      } else {
        openCommandPalette();
      }
    }
  });
};

// --- SETUP MATCHER (Инженерный примерщик мониторов) ---
export const matcherState = {
  deskWidth: 140,
  deskDepth: 70,
  monitorSetup: 'single-27'
};

export const MONITOR_SETUPS = {
  'single-24': { label: '1x 24"', widthMm: 540, count: 1, desc: 'Компактный монитор' },
  'single-27': { label: '1x 27"', widthMm: 610, count: 1, desc: 'Золотой стандарт' },
  'single-34': { label: '1x 34" UW', widthMm: 810, count: 1, desc: 'Ultrawide' },
  'dual-24': { label: '2x 24" Dual', widthMm: 1080, count: 2, desc: 'Два монитора 24"' },
  'dual-27': { label: '2x 27" Dual', widthMm: 1220, count: 2, desc: 'Два монитора 27"' },
  'mac-27': { label: 'MacBook + 27"', widthMm: 930, count: 2, desc: 'Ноутбук + 27" дисплей' }
};

export const initSetupMatcher = () => {
  try {
    const saved = safeStorage.getItem('geeknook_matcher_state');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        if (parsed.deskWidth) matcherState.deskWidth = parsed.deskWidth;
        if (parsed.deskDepth) matcherState.deskDepth = parsed.deskDepth;
        if (parsed.monitorSetup && MONITOR_SETUPS[parsed.monitorSetup]) matcherState.monitorSetup = parsed.monitorSetup;
        document.querySelectorAll('#deskWidthChips .matcher-chip').forEach(btn => {
          btn.classList.toggle('active', parseInt(btn.dataset.width, 10) === matcherState.deskWidth);
        });
        document.querySelectorAll('#deskDepthChips .matcher-chip').forEach(btn => {
          btn.classList.toggle('active', parseInt(btn.dataset.depth, 10) === matcherState.deskDepth);
        });
        document.querySelectorAll('#monitorSetupChips .matcher-chip').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.setup === matcherState.monitorSetup);
        });
      }
    }
  } catch (e) {}

  const svgWrap = document.getElementById('matcherSvgWrap');
  if (svgWrap) {
    renderMatcherVisualizer();
  }
};

export const openSetupMatcher = () => {
  modalManager.open('setupMatcherModal');
  renderMatcherVisualizer();
};

export const selectMatcherDeskWidth = (widthCm) => {
  matcherState.deskWidth = parseInt(widthCm, 10) || 140;
  document.querySelectorAll('#deskWidthChips .matcher-chip').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.width, 10) === matcherState.deskWidth);
  });
  safeStorage.setItem('geeknook_matcher_state', JSON.stringify({
    deskWidth: matcherState.deskWidth,
    deskDepth: matcherState.deskDepth,
    monitorSetup: matcherState.monitorSetup
  }));
  renderMatcherVisualizer();
};

export const selectMatcherDeskDepth = (depthCm) => {
  soundEngine.play('click');
  matcherState.deskDepth = parseInt(depthCm, 10) || 70;
  document.querySelectorAll('#deskDepthChips .matcher-chip').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.depth, 10) === matcherState.deskDepth);
  });
  safeStorage.setItem('geeknook_matcher_state', JSON.stringify({
    deskWidth: matcherState.deskWidth,
    deskDepth: matcherState.deskDepth,
    monitorSetup: matcherState.monitorSetup
  }));
  renderMatcherVisualizer();
};

export const selectMatcherMonitor = (setupKey) => {
  if (!MONITOR_SETUPS[setupKey]) return;
  matcherState.monitorSetup = setupKey;
  document.querySelectorAll('#monitorSetupChips .matcher-chip').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.setup === setupKey);
  });
  safeStorage.setItem('geeknook_matcher_state', JSON.stringify({
    deskWidth: matcherState.deskWidth,
    deskDepth: matcherState.deskDepth,
    monitorSetup: matcherState.monitorSetup
  }));
  renderMatcherVisualizer();
};

export const renderMatcherVisualizer = () => {
  const svgWrap = document.getElementById('matcherSvgWrap');
  const specsRow = document.getElementById('matcherSpecsRow');
  const recEl = document.getElementById('matcherRecommendation');
  if (!svgWrap || !specsRow) return;

  const deskWidthMm = matcherState.deskWidth * 10;
  const deskDepthCm = matcherState.deskDepth || 70;
  const freeDepthCm = deskDepthCm - 23;
  const mon = MONITOR_SETUPS[matcherState.monitorSetup];
  const monWidthMm = mon.widthMm;

  const recommendedShelfMm = monWidthMm >= 800 ? 1160 : 850;
  const recommendedShelfName = recommendedShelfMm === 1160 ? 'Focus Station 116 (116 см)' : 'Focus Station 85 (85 см)';
  const remainingSideCm = Math.max(0, Math.round(((deskWidthMm - Math.max(recommendedShelfMm, monWidthMm)) / 2) / 10));

  const svgW = 860;
  const svgH = 200;
  const padX = 40;
  const availableW = svgW - padX * 2;
  const scale = availableW / deskWidthMm;

  const deskPx = deskWidthMm * scale;
  const deskX = padX;
  const deskY = 158;
  const deskH = 22;

  const shelfPx = recommendedShelfMm * scale;
  const shelfX = deskX + (deskPx - shelfPx) / 2;
  const shelfY = 120;
  const shelfH = 14;
  const legsH = 24;

  const monPx = monWidthMm * scale;
  const monX = deskX + (deskPx - monPx) / 2;
  const monY = 28;
  const monH = 80;

  let monitorsSvg = '';
  if (mon.count === 1) {
    monitorsSvg = `
      <rect x="${monX + monPx / 2 - 10}" y="${monY + monH}" width="20" height="${shelfY - (monY + monH)}" fill="#334155" rx="2"/>
      <rect x="${monX + monPx / 2 - 35}" y="${shelfY - 4}" width="70" height="6" fill="#1e293b" rx="2"/>
      <rect x="${monX}" y="${monY}" width="${monPx}" height="${monH}" rx="6" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
      <rect x="${monX + 4}" y="${monY + 4}" width="${monPx - 8}" height="${monH - 8}" rx="4" fill="#1e293b" opacity="0.8"/>
      <text x="${monX + monPx / 2}" y="${monY + monH / 2 + 5}" fill="#94a3b8" font-family="monospace" font-size="12" font-weight="bold" text-anchor="middle">${mon.label}</text>
    `;
  } else if (matcherState.monitorSetup === 'mac-27') {
    const macW = 280 * scale;
    const screen27W = 610 * scale;
    const gap = 12 * scale;
    const totalW = macW + gap + screen27W;
    const startX = deskX + (deskPx - totalW) / 2;

    monitorsSvg = `
      <rect x="${startX}" y="${monY + 24}" width="${macW}" height="${monH - 24}" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.8"/>
      <text x="${startX + macW / 2}" y="${monY + 60}" fill="#94a3b8" font-family="monospace" font-size="11" text-anchor="middle">MacBook</text>
      <rect x="${startX + macW + gap + screen27W / 2 - 10}" y="${monY + monH}" width="20" height="${shelfY - (monY + monH)}" fill="#334155"/>
      <rect x="${startX + macW + gap}" y="${monY}" width="${screen27W}" height="${monH}" rx="6" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
      <text x="${startX + macW + gap + screen27W / 2}" y="${monY + monH / 2 + 5}" fill="#94a3b8" font-family="monospace" font-size="12" font-weight="bold" text-anchor="middle">27" Display</text>
    `;
  } else {
    const singleW = (monPx - 10 * scale) / 2;
    const m1X = monX;
    const m2X = monX + singleW + 10 * scale;
    monitorsSvg = `
      <rect x="${m1X + singleW / 2 - 8}" y="${monY + monH}" width="16" height="${shelfY - (monY + monH)}" fill="#334155"/>
      <rect x="${m1X}" y="${monY}" width="${singleW}" height="${monH}" rx="5" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
      <text x="${m1X + singleW / 2}" y="${monY + monH / 2 + 5}" fill="#94a3b8" font-family="monospace" font-size="11" text-anchor="middle">${mon.label.split(' ')[0]}</text>
      <rect x="${m2X + singleW / 2 - 8}" y="${monY + monH}" width="16" height="${shelfY - (monY + monH)}" fill="#334155"/>
      <rect x="${m2X}" y="${monY}" width="${singleW}" height="${monH}" rx="5" fill="#0f172a" stroke="#3b82f6" stroke-width="2"/>
      <text x="${m2X + singleW / 2}" y="${monY + monH / 2 + 5}" fill="#94a3b8" font-family="monospace" font-size="11" text-anchor="middle">${mon.label.split(' ')[0]}</text>
    `;
  }

  svgWrap.innerHTML = `
    <svg viewBox="0 0 ${svgW} ${svgH}" width="100%" height="190" preserveAspectRatio="xMidYMid meet">
      <!-- Desk Top Plate -->
      <rect x="${deskX}" y="${deskY}" width="${deskPx}" height="${deskH}" rx="4" fill="#1e2532" stroke="#334155" stroke-width="1.5"/>
      <text x="${deskX + 16}" y="${deskY + 15}" fill="#64748b" font-family="monospace" font-size="10" font-weight="bold">СТОЛ ${matcherState.deskWidth}×${deskDepthCm} СМ</text>

      <!-- Monitors -->
      ${monitorsSvg}

      <!-- GeekNook Focus Station Shelf -->
      <rect x="${shelfX + 22}" y="${shelfY + shelfH}" width="14" height="${legsH}" rx="2" fill="#0f172a" stroke="#475569" stroke-width="1.2"/>
      <rect x="${shelfX + shelfPx - 36}" y="${shelfY + shelfH}" width="14" height="${legsH}" rx="2" fill="#0f172a" stroke="#475569" stroke-width="1.2"/>
      <rect x="${shelfX}" y="${shelfY}" width="${shelfPx}" height="${shelfH}" rx="3" fill="#2563eb" stroke="#60a5fa" stroke-width="1.5"/>
      <text x="${shelfX + shelfPx / 2}" y="${shelfY + 11}" fill="#ffffff" font-family="monospace" font-size="10" font-weight="bold" text-anchor="middle">GEEKNOOK ${recommendedShelfMm} ММ</text>

      <!-- Dimension Arrow lines -->
      <line x1="${shelfX}" y1="${shelfY - 6}" x2="${shelfX + shelfPx}" y2="${shelfY - 6}" stroke="#60a5fa" stroke-width="1.2" stroke-dasharray="3 3"/>
      <text x="${shelfX + shelfPx / 2}" y="${shelfY - 10}" fill="#60a5fa" font-family="monospace" font-size="10" text-anchor="middle">↔ ${recommendedShelfMm} мм</text>

      <line x1="${deskX}" y1="${deskY + deskH + 10}" x2="${deskX + deskPx}" y2="${deskY + deskH + 10}" stroke="#94a3b8" stroke-width="1.2"/>
      <text x="${deskX + deskPx / 2}" y="${deskY + deskH + 22}" fill="#94a3b8" font-family="monospace" font-size="10" text-anchor="middle">Столешница: ширина ${matcherState.deskWidth} см • глубина ${deskDepthCm} см</text>
    </svg>
  `;

  let depthTip = '';
  if (deskDepthCm === 60) {
    depthTip = ' 💡 Стол 60 см: Focus Station экономит +40% площади стола благодаря 90 мм нише под клавиатуру.';
  } else if (deskDepthCm === 70) {
    depthTip = ' 💡 Стол 70 см: идеальная глубина, свободно помещается коврик Desk Mat 80×40 см.';
  } else {
    depthTip = ` 💡 Стол ${deskDepthCm} см: профессиональный простор, комфортная дистанция до монитора (65–75 см до глаз).`;
  }

  specsRow.innerHTML = `
    <div class="matcher-spec-col">
      <div class="matcher-spec-title">Ширина столешницы</div>
      <div class="matcher-spec-val">${matcherState.deskWidth} см</div>
    </div>
    <div class="matcher-spec-col">
      <div class="matcher-spec-title">Глубина столешницы</div>
      <div class="matcher-spec-val highlight">${deskDepthCm} см (зона перед полкой: ${freeDepthCm} см)</div>
    </div>
    <div class="matcher-spec-col">
      <div class="matcher-spec-title">Размах мониторов</div>
      <div class="matcher-spec-val">${Math.round(monWidthMm / 10)} см</div>
    </div>
    <div class="matcher-spec-col">
      <div class="matcher-spec-title">Свободно по бокам</div>
      <div class="matcher-spec-val highlight">${remainingSideCm} см с каждой стороны</div>
    </div>
    <div class="matcher-spec-col">
      <div class="matcher-spec-title">Ниша под клавиатуру</div>
      <div class="matcher-spec-val">90 мм (прячет кейборд до 48 см)</div>
    </div>
  `;

  if (recEl) {
    recEl.innerHTML = `Рекомендуемая модель: <strong>${recommendedShelfName}</strong> — оптимальная посадка под ваш сетап.${depthTip}`;
  }
};

export const applyMatcherToConfigurator = () => {
  const mon = MONITOR_SETUPS[matcherState.monitorSetup];
  const targetLen = (mon && mon.widthMm >= 800) ? '116' : '85';
  closeModal('setupMatcherModal');
  openConfigurator();
  selectConfigLength(targetLen);
  showToast(`Выбрана длина подставки ${targetLen} см под ваш сетап!`, 'success');
};

// --- TELEPHONE NUMBER AUTO-FORMATTING MASK ---
export const initPhoneMasks = () => {
  const attachMask = (el) => {
    if (!el || el.dataset.maskAttached) return;
    el.dataset.maskAttached = 'true';
    el.addEventListener('input', () => {
      let val = el.value.replace(/\D/g, '');
      if (!val) {
        el.value = '';
        return;
      }
      if (val.startsWith('7') || val.startsWith('8')) {
        val = val.substring(1);
      }
      val = val.substring(0, 10);
      let formatted = '+7';
      if (val.length > 0) formatted += ' (' + val.substring(0, 3);
      if (val.length >= 3) formatted += ') ' + val.substring(3, 6);
      if (val.length >= 6) formatted += '-' + val.substring(6, 8);
      if (val.length >= 8) formatted += '-' + val.substring(8, 10);
      el.value = formatted;
    });
  };

  attachMask(document.getElementById('checkoutPhone'));
  attachMask(document.getElementById('quickBuyPhone'));

  // Attach error clear listeners
  const nameInp = document.getElementById('checkoutName');
  if (nameInp && !nameInp.dataset.errListenerAttached) {
    nameInp.dataset.errListenerAttached = 'true';
    nameInp.addEventListener('input', () => {
      nameInp.classList.remove('input-error');
      const err = document.getElementById('checkoutNameError');
      if (err) err.style.display = 'none';
    });
  }

  const phoneInp = document.getElementById('checkoutPhone');
  if (phoneInp && !phoneInp.dataset.errListenerAttached) {
    phoneInp.dataset.errListenerAttached = 'true';
    phoneInp.addEventListener('input', () => {
      phoneInp.classList.remove('input-error');
      const err = document.getElementById('checkoutPhoneError');
      if (err) err.style.display = 'none';
    });
  }

  const emailInp = document.getElementById('checkoutEmail');
  if (emailInp && !emailInp.dataset.errListenerAttached) {
    emailInp.dataset.errListenerAttached = 'true';
    emailInp.addEventListener('input', () => {
      emailInp.classList.remove('input-error');
      const err = document.getElementById('checkoutEmailError');
      if (err) err.style.display = 'none';
    });
  }

  const addrInp = document.getElementById('checkoutAddressInput');
  if (addrInp && !addrInp.dataset.errListenerAttached) {
    addrInp.dataset.errListenerAttached = 'true';
    addrInp.addEventListener('input', () => {
      addrInp.classList.remove('input-error');
      const err = document.getElementById('checkoutAddressError');
      if (err) err.style.display = 'none';
    });
  }
};

export const initPromoListeners = () => {
  const pInp = document.getElementById('promoInput');
  if (pInp && !pInp.dataset.listenerAttached) {
    pInp.dataset.listenerAttached = 'true';
    pInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyPromoCode();
      }
    });
  }

  const cInp = document.getElementById('checkoutPromoInput');
  if (cInp && !cInp.dataset.listenerAttached) {
    cInp.dataset.listenerAttached = 'true';
    cInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyCheckoutPromo();
      }
    });
  }

  const qInp = document.getElementById('quickBuyPromo');
  if (qInp && !qInp.dataset.listenerAttached) {
    qInp.dataset.listenerAttached = 'true';
    qInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        applyQuickBuyPromo();
      }
    });
  }
};

// --- SNAKE MINI-GAME (5% PROMO REWARD) ---
export const scrollToSnakeGame = () => {
  closeCartDrawer();
  const sec = document.getElementById('snake-challenge');
  if (sec) {
    sec.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => document.getElementById('gnSnakeCanvas')?.focus({ preventScroll: true }), 450);
  }
};

export const applySnakePromo = async () => {
  const ok = await applyPromoCode('SNAKE5');
  if (ok && state.cart.length > 0) {
    openCartDrawer();
  }
};

export const initSnakeChallenge = () => {
  const canvas = document.getElementById('gnSnakeCanvas');
  const wrap = document.getElementById('snakeCanvasWrap');
  if (!canvas || !wrap) return;
  if (canvas.dataset.snakeReady === '1') return;
  canvas.dataset.snakeReady = '1';

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const scoreEl = document.getElementById('snakeScoreVal');
  const bestEl = document.getElementById('snakeBestVal');
  const badgeEl = document.getElementById('snakeStatusBadge');
  const rewardPanel = document.getElementById('snakeRewardPanel');
  const startBtn = document.getElementById('snakeStartBtn');
  const overlay = document.getElementById('snakeOverlayMsg');
  const overlayTitle = document.getElementById('snakeOverlayTitle');
  const overlaySub = document.getElementById('snakeOverlaySub');
  const overlayBtn = document.getElementById('snakeOverlayBtn');

  const GRID = 16;
  const TARGET_SCORE = 5;
  const STEP_MS = 145;

  let canvasCssSize = 320;
  let cellSize = 20;
  let snake = [];
  let dir = { x: 1, y: 0 };
  let dirQueue = [];
  let food = { x: 10, y: 8 };
  let score = 0;
  let bestScore = parseInt(safeStorage.getItem('geeknook_snake_best') || '0', 10) || 0;
  let wonBefore = safeStorage.getItem('geeknook_snake_won') === '1';
  let status = 'idle'; // idle | running | paused | won | lost
  let inViewport = true;
  let rafId = null;
  let lastTickTs = 0;

  const syncRewardUI = () => {
    if (bestEl) bestEl.textContent = String(bestScore);
    if (wonBefore) {
      if (badgeEl) badgeEl.textContent = 'SNAKE5 (−5%)';
      if (rewardPanel) rewardPanel.hidden = false;
    } else {
      if (badgeEl) badgeEl.textContent = 'Закрыта';
    }
  };

  const resizeCanvas = () => {
    const w = wrap.clientWidth || 320;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasCssSize = w;
    cellSize = w / GRID;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(w * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  };

  const spawnFood = () => {
    const free = [];
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        if (!snake.some(seg => seg.x === x && seg.y === y)) {
          free.push({ x, y });
        }
      }
    }
    food = free.length ? free[Math.floor(Math.random() * free.length)] : { x: 0, y: 0 };
  };

  const resetRound = () => {
    snake = [
      { x: 5, y: 8 },
      { x: 4, y: 8 },
      { x: 3, y: 8 }
    ];
    dir = { x: 1, y: 0 };
    dirQueue = [];
    score = 0;
    if (scoreEl) scoreEl.textContent = '0';
    spawnFood();
  };

  const showOverlay = (title, sub, btnText) => {
    if (overlayTitle) overlayTitle.textContent = title;
    if (overlaySub) overlaySub.textContent = sub;
    if (overlayBtn) overlayBtn.textContent = btnText;
    if (overlay) overlay.hidden = false;
  };

  const hideOverlay = () => {
    if (overlay) overlay.hidden = true;
  };

  const draw = () => {
    ctx.fillStyle = '#090b0e';
    ctx.fillRect(0, 0, canvasCssSize, canvasCssSize);

    // Subtle CAD grid lines (no shadowBlur for crisp 60fps mobile perf)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < GRID; i++) {
      const pos = Math.round(i * cellSize) + 0.5;
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, canvasCssSize);
      ctx.moveTo(0, pos);
      ctx.lineTo(canvasCssSize, pos);
    }
    ctx.stroke();

    // Target module (warm amber square)
    const pad = Math.max(2, cellSize * 0.16);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(food.x * cellSize + pad, food.y * cellSize + pad, cellSize - pad * 2, cellSize - pad * 2);
    ctx.fillStyle = '#fbbf24';
    const innerPad = Math.max(4, cellSize * 0.34);
    ctx.fillRect(food.x * cellSize + innerPad, food.y * cellSize + innerPad, Math.max(2, cellSize - innerPad * 2), Math.max(2, cellSize - innerPad * 2));

    // Snake segments
    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const segPad = Math.max(1.5, cellSize * 0.1);
      ctx.fillStyle = i === 0 ? '#2b70f0' : (i % 2 === 0 ? '#4f8df7' : '#3566c9');
      ctx.fillRect(
        seg.x * cellSize + segPad,
        seg.y * cellSize + segPad,
        cellSize - segPad * 2,
        cellSize - segPad * 2
      );
    }
  };

  const stopLoop = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  };

  const startGame = () => {
    resetRound();
    status = 'running';
    lastTickTs = performance.now();
    hideOverlay();
    if (startBtn) startBtn.textContent = 'Сбросить';
    window.geekNookAnalytics?.reachGoal?.('GAME_START', { game: 'snake' });
    try { soundEngine?.play?.('click'); } catch (_) {}
    draw();
    canvas.focus({ preventScroll: true });
    stopLoop();
    rafId = requestAnimationFrame(loop);
  };

  const finishGame = (didWin) => {
    stopLoop();
    status = didWin ? 'won' : 'lost';
    if (score > bestScore) {
      bestScore = score;
      safeStorage.setItem('geeknook_snake_best', String(bestScore));
    }
    if (didWin) {
      wonBefore = true;
      safeStorage.setItem('geeknook_snake_won', '1');
      window.geekNookAnalytics?.reachGoal?.('GAME_WIN', { game: 'snake', score });
      try { soundEngine?.play?.('success'); } catch (_) {}
      syncRewardUI();
      showOverlay('Промокод SNAKE5 открыт', 'Скидка 5% разблокирована. Нажмите кнопку слева или под экраном.', 'Сыграть ещё');
    } else {
      syncRewardUI();
      showOverlay('Столкновение', `Собрано модулей: ${score} из ${TARGET_SCORE}. Попробуйте ещё раз.`, 'Повторить');
    }
    if (startBtn) startBtn.textContent = 'Начать игру';
  };

  const step = () => {
    if (dirQueue.length) {
      dir = dirQueue.shift();
    }
    const next = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    const hitWall = next.x < 0 || next.y < 0 || next.x >= GRID || next.y >= GRID;
    const eating = next.x === food.x && next.y === food.y;
    const bodyToCheck = eating ? snake : snake.slice(0, -1);
    const hitSelf = bodyToCheck.some(seg => seg.x === next.x && seg.y === next.y);
    if (hitWall || hitSelf) {
      finishGame(false);
      return;
    }
    snake.unshift(next);
    if (eating) {
      score += 1;
      if (scoreEl) scoreEl.textContent = String(score);
      if (score > bestScore) {
        bestScore = score;
        if (bestEl) bestEl.textContent = String(bestScore);
        safeStorage.setItem('geeknook_snake_best', String(bestScore));
      }
      try { soundEngine?.play?.('snap'); } catch (_) {}
      if (score >= TARGET_SCORE) {
        draw();
        finishGame(true);
        return;
      }
      spawnFood();
    } else {
      snake.pop();
    }
  };

  const loop = (ts) => {
    if (status !== 'running' || !inViewport) {
      rafId = null;
      return;
    }
    if (ts - lastTickTs >= STEP_MS) {
      lastTickTs = ts;
      step();
      draw();
    }
    if (status === 'running' && inViewport) {
      rafId = requestAnimationFrame(loop);
    } else {
      rafId = null;
    }
  };

  const queueDirection = (nextName) => {
    const map = {
      up: { x: 0, y: -1 },
      down: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 }
    };
    const candidate = map[nextName];
    if (!candidate) return;
    if (status !== 'running') {
      startGame();
    }
    const prev = dirQueue.length ? dirQueue[dirQueue.length - 1] : dir;
    if (candidate.x === -prev.x && candidate.y === -prev.y) return;
    if (candidate.x === prev.x && candidate.y === prev.y) return;
    if (dirQueue.length < 2) dirQueue.push(candidate);
  };

  const onKeyDown = (e) => {
    const k = e.key;
    const lower = String(k || '').toLowerCase();
    let mapped = '';
    if (k === 'ArrowUp' || lower === 'w' || lower === 'ц') mapped = 'up';
    else if (k === 'ArrowDown' || lower === 's' || lower === 'ы') mapped = 'down';
    else if (k === 'ArrowLeft' || lower === 'a' || lower === 'ф') mapped = 'left';
    else if (k === 'ArrowRight' || lower === 'd' || lower === 'в') mapped = 'right';
    if (!mapped) return;
    const activeEl = document.activeElement;
    const focusedHere = wrap.contains(activeEl) || document.getElementById('snakeConsoleCard')?.contains(activeEl);
    if (status === 'running' || focusedHere) {
      e.preventDefault();
      queueDirection(mapped);
    }
  };

  window.addEventListener('keydown', onKeyDown, { passive: false });

  wrap.querySelectorAll('[data-dir]').forEach(() => {});
  document.querySelectorAll('.snake-dpad-btn[data-dir]').forEach(btn => {
    btn.addEventListener('click', () => queueDirection(btn.getAttribute('data-dir')));
  });

  let touchStartX = 0;
  let touchStartY = 0;
  const preventSnakeScroll = (e) => {
    if (status === 'running' && e.cancelable) e.preventDefault();
  };
  wrap.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches[0]) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
    if (status === 'running') {
      wrap.addEventListener('touchmove', preventSnakeScroll, { passive: false });
    }
  }, { passive: true });
  wrap.addEventListener('touchend', (e) => {
    wrap.removeEventListener('touchmove', preventSnakeScroll, { passive: false });
    if (!e.changedTouches || !e.changedTouches[0]) return;
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      queueDirection(dx > 0 ? 'right' : 'left');
    } else {
      queueDirection(dy > 0 ? 'down' : 'up');
    }
  }, { passive: true });

  if (startBtn) startBtn.addEventListener('click', startGame);
  if (overlayBtn) overlayBtn.addEventListener('click', startGame);

  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        inViewport = entry.isIntersecting;
        if (inViewport && status === 'running' && rafId === null) {
          lastTickTs = performance.now();
          rafId = requestAnimationFrame(loop);
        } else if (!inViewport) {
          stopLoop();
        }
      });
    }, { threshold: 0.15 });
    obs.observe(wrap);
  }

  window.addEventListener('resize', resizeCanvas, { passive: true });
  resetRound();
  syncRewardUI();
  resizeCanvas();
};

// --- COOKIE CONSENT BANNER (152-ФЗ) ---
export const initCookieConsent = () => {
  try {
    const choice = safeStorage.getItem('geeknook_analytics_choice_v1');
    const legacy = safeStorage.getItem('geeknook_cookie_consent');
    if (choice === 'allow' || legacy === 'true') {
      if (typeof window.initGeekNookMetrika === 'function') window.initGeekNookMetrika();
      return;
    }
    if (choice === 'deny') return;
  } catch (e) {}

  let banner = document.getElementById('cookieBanner');
  if (!banner && document.body) {
    banner = document.createElement('aside');
    banner.id = 'cookieBanner';
    banner.className = 'cookie-consent-banner';
    banner.setAttribute('aria-label', 'Настройки cookie и аналитики');
    banner.innerHTML =
      '<div class="cookie-consent-header">' +
        '<span class="cookie-consent-title">Настройки cookie (152-ФЗ)</span>' +
      '</div>' +
      '<p class="cookie-consent-text">Используем cookies и Яндекс.Метрику только с вашего согласия. <a href="/legal#privacy" data-cookie-legal="privacy">Политика</a></p>' +
      '<div class="cookie-consent-actions">' +
        '<button type="button" class="btn-cookie-accept" data-cookie-act="allow">Принять</button>' +
        '<button type="button" class="btn-cookie-details" data-cookie-act="deny">Только важные</button>' +
      '</div>';
    banner.addEventListener('click', (e) => {
      const legalLink = e.target.closest('[data-cookie-legal]');
      if (legalLink) {
        e.preventDefault();
        openLegalModal('privacy');
        return;
      }
      const btn = e.target.closest('[data-cookie-act]');
      if (!btn) return;
      if (btn.dataset.cookieAct === 'allow') {
        acceptCookies();
      } else {
        try { safeStorage.setItem('geeknook_analytics_choice_v1', 'deny'); } catch (_) {}
        banner.classList.remove('visible');
        setTimeout(() => { banner.remove(); }, 350);
      }
    });
    document.body.appendChild(banner);
  }
  if (!banner) return;

  setTimeout(() => {
    banner.classList.add('visible');
  }, 900);
};

export const acceptCookies = () => {
  try {
    safeStorage.setItem('geeknook_cookie_consent', 'true');
    safeStorage.setItem('geeknook_analytics_choice_v1', 'allow');
  } catch (e) {}
  if (typeof window.initGeekNookMetrika === 'function') {
    window.initGeekNookMetrika();
  }
  const banner = document.getElementById('cookieBanner');
  if (banner) {
    banner.classList.remove('visible');
    setTimeout(() => {
      banner.style.display = 'none';
    }, 400);
  }
};

