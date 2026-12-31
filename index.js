/**
 * ============================================================================
 * SillyTavern 美化管理助手 3.0 (v3.2.0 - Full Production Plugin)
 * ============================================================================
 * 1. 仅将去除前后括号及后缀后同名称的美化文件自动识别为一张卡片
 * 2. 极简整理面板：每个版本无需二次展开，单行集成「原生调色盘 + 选填版本名称 + 日夜胶囊 + 实时应用」
 * 3. 支持版本名称显示：填写版本名称后卡片底部直接显示文字胶囊（如「双线框」「宽屏版」），未填则显示调色盘色点
 * 4. 卡片标题旁直接以小灰字显示作者，移除冗余的「n 个版本」单行说明，卡片标签仅作纯展示
 * 5. 多选支持批量修改卡片标签/作者/系列、批量删除、批量导出所选卡片内的原版 .json 美化文件为 .zip 包
 * 6. 自动将原下拉框旁的保存/另存按钮移入「UI 主题」顶栏右侧，并升级原生导入按钮支持一次性多选批量导入
 * 7. 搜索框独立 DOM + 中文输入法 compositionstart/compositionend 保护，彻底解决中文拼音吞首字 Bug
 */
import { RECOGNITION_LABELS, RECOGNITION_WRAPPERS, normalizeBlocks, recognitionFormula, recognitionRegexSource, parseRecognition, normalizeRecognitionRules, parseRecognitionRules } from './recognition.js';
import { extension_settings } from '../../../extensions.js';
import { saveSettingsDebounced, getRequestHeaders, doNavbarIconClick } from '../../../../script.js';
import * as PowerUser from '../../../power-user.js';
const { power_user } = PowerUser;
const syncThemeFromExtension = (...args) => PowerUser.syncThemeFromExtension?.(...args);
import { Popup, POPUP_RESULT } from '../../../popup.js';

const STORAGE_KEY = 'themeManager_library';
const COLOR_PALETTE_MAP = {
  绯红: '#c85a56', 红: '#c85a56', 朱砂: '#c85a56', 赤: '#c85a56',
  樱粉: '#d88aa3', 粉: '#d88aa3', 桃: '#d88aa3', 玫瑰: '#c9738b',
  橙: '#d4844a', 琥珀: '#d4844a', 橘: '#d4844a',
  流金: '#c59b27', 金: '#c59b27', 黄: '#c9a63b', 暗金: '#b08938', 血珀: '#a8423f',
  松绿: '#6a8e58', 绿: '#6a8e58', 森: '#537a5a', 薄荷: '#6eb59f',
  青瓷: '#68a3a6', 青: '#68a3a6', 黛青: '#4e7c85',
  雾蓝: '#5278a6', 蓝: '#5278a6', 海蓝: '#466c99', 霓虹蓝: '#3b82f6',
  暮紫: '#8775b5', 紫: '#8775b5', 丁香: '#9683bd',
  岩灰: '#7d7f84', 灰: '#7d7f84', 银: '#9ca3af',
  月白: '#cbd5e1', 白: '#e2e8f0', 黑: '#334155', 暗夜: '#334155', 棕: '#8c6751', 焦糖: '#8c6751',
  red: '#c85a56', pink: '#d88aa3', orange: '#d4844a', gold: '#c59b27',
  yellow: '#c9a63b', green: '#6a8e58', cyan: '#68a3a6', teal: '#68a3a6',
  blue: '#5278a6', purple: '#8775b5', violet: '#8775b5', gray: '#7d7f84',
  grey: '#7d7f84', white: '#e2e8f0', black: '#334155', azure: '#5278a6'
};

const RECOGNITION_COLOR_MAP = {
  ...COLOR_PALETTE_MAP,
  红: '#c85a56', 绯红: '#c85a56', 暗红: '#9e3e3b', 酒红: '#842d3b',
  粉: '#d88c9a', 樱粉: '#e2a3b2', 玫瑰: '#c96f82',
  橙: '#d9824b', 琥珀: '#d18e42', 橘: '#d9824b',
  黄: '#c9a648', 金: '#c9a648', 流金: '#d4af37', 奶黄: '#dfd196',
  绿: '#6b9466', 森林: '#4d7c5b', 薄荷: '#7ebea5', 抹茶: '#829c68', 青: '#5b9ea6',
  蓝: '#537ea2', 雾蓝: '#6b8eae', 深蓝: '#3b5b84', 冰蓝: '#8ab2d4', 海蓝: '#48769c',
  紫: '#8a6fa8', 罗兰: '#967bb6', 丁香: '#a58cc4',
  棕: '#947155', 拿铁: '#a8896c', 焦糖: '#9c6644', 卡其: '#b5a188',
  黑: '#3a3c42', 暗黑: '#26282c', 曜石: '#2b2d33',
  白: '#d8dadf', 纯白: '#eceef2', 奶白: '#e6e2d8', 米: '#dcd6c8',
  灰: '#7d7f84', 银: '#9ea2a8', 工业灰: '#6c7078',
};

const DAY_WORDS = new Set(['日间', '白天', '日', '亮色', '浅色', 'day', 'light']);
const NIGHT_WORDS = new Set(['夜间', '夜晚', '夜', '暗色', '深色', 'night', 'dark']);
const AUTO_MODE_WORDS = new Set(['日夜自动', '自动日夜', '日夜自适应', '自适应日夜', '自动适配日夜', '日夜自动适配', '日夜自适配', '日夜自动切换', '日夜自适应切换', '自动切换日夜', '日夜切换', '日夜随系统', '随系统日夜', '日夜', '日/夜', '日-夜', 'auto', 'automatic']);

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveColorDotStyle(colorName, colorHex) {
  if (colorHex && String(colorHex).startsWith('#')) return colorHex;
  const clean = String(colorName || '').trim();
  if (!clean || clean === '默认') return 'var(--SmartThemeQuoteColor)';
  if (COLOR_PALETTE_MAP[clean]) return COLOR_PALETTE_MAP[clean];
  const lower = clean.toLowerCase();
  for (const [k, v] of Object.entries(COLOR_PALETTE_MAP)) {
    if (lower.includes(k)) return v;
  }
  let hash = 0;
  for (let i = 0; i < clean.length; i++) hash = clean.charCodeAt(i) + ((hash << 5) - hash);
  return `hsl(${Math.abs(hash) % 360}, 42%, 54%)`;
}

// The theme's quote color is its native accent color.
function themeAccentColor(theme) {
  for (const raw of [theme?.quote_text_color, theme?.main_text_color, theme?.blur_tint_color]) {
    const value = String(raw || '').trim();
    const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
    if (hex) {
      const h = hex[1].toLowerCase();
      if (h.length === 8 && h.slice(6) === '00') continue;
      return h.length === 3 ? '#' + [...h].map(c => c + c).join('') : '#' + h.slice(0, 6);
    }
    const rgb = value.match(/^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([\d.]+))?\s*\)$/i);
    if (rgb && (rgb[4] === undefined || Number(rgb[4]) > 0) && [rgb[1], rgb[2], rgb[3]].every(x => Number(x) <= 255)) return '#' + [rgb[1], rgb[2], rgb[3]].map(x => Number(x).toString(16).padStart(2, '0')).join('');
  }
  return '#7d7f84';
}

function parseFilenameFallback(rawName) {
  const bracketTags = [];
  let detectedMode = '';
  let detectedColor = '';

  const inspectToken = (rawToken) => {
    const t = String(rawToken || '').trim();
    if (!t) return true;
    const cleanMode = t.replace(/(版|模式|主题)$/u, '').toLowerCase();
    if (!detectedMode && AUTO_MODE_WORDS.has(cleanMode)) { detectedMode = 'auto'; return true; }
    if (!detectedMode && DAY_WORDS.has(cleanMode)) { detectedMode = 'day'; return true; }
    if (!detectedMode && NIGHT_WORDS.has(cleanMode)) { detectedMode = 'night'; return true; }
    const cleanColor = t.replace(/(色|版|配色)$/u, '').toLowerCase();
    if (!detectedColor && COLOR_PALETTE_MAP[cleanColor]) { detectedColor = t.replace(/(色|版|配色)$/u, ''); return true; }
    return false;
  };

  let working = String(rawName || '').replace(/\.json$/i, '').trim();

  // 1. 剥离前后的 [] 【】 () （） 「」 『』 <> 《》 括号内容并提取其中的日夜/颜色/标签信息
  working = working.replace(/日\s*[\/_-]\s*夜/gu, '日夜自动');
  const bracketRegex = /\[([^\]]*)\]|【([^】]*)】|\(([^)]*)\)|（([^）]*)）|「([^」]*)」|『([^』]*)』|<([^>]*)>|《([^》]*)》/g;
  working = working.replace(bracketRegex, (...args) => {
    const content = args.slice(1, 9).find(x => typeof x === 'string' && x.length > 0) || '';
    const subTokens = content.split(/[\s\-_·/顿、,+|]+/).map(s => s.trim()).filter(Boolean);
    for (const sub of subTokens) {
      if (!inspectToken(sub)) {
        if (!/^(default|st|theme|ui|v\d+|\d+(\.\d+)?)$/i.test(sub)) {
          bracketTags.push(sub);
        }
      }
    }
    return ' ';
  });

  // 2. 分词并剥离尾部的日夜或颜色后缀
  const tokens = working.split(/[\s\-_·/()（）\[\]【】顿、,+]+/).map(t => t.trim()).filter(Boolean);
  const remaining = [];
  for (const token of tokens) {
    if (inspectToken(token)) continue;
    let stem = token;
    const modeSuffix = stem.match(/^(.{2,}?)(日夜自动(?:版|模式)?|自动日夜(?:版|模式)?|日夜(?:版|模式)?|日夜自适应(?:版|模式)?|自适应日夜(?:版|模式)?|自动适配日夜(?:版|模式)?|日夜自动适配(?:版|模式)?|日夜自适配(?:版|模式)?|日夜自动切换(?:版|模式)?|日夜自适应切换(?:版|模式)?|自动切换日夜(?:版|模式)?|日夜切换(?:版|模式)?|日间版?|夜间版?|白天版?|夜晚版?|亮色版?|暗色版?|深色版?|浅色版?)$/u);
    if (modeSuffix) {
      stem = modeSuffix[1].trim();
      inspectToken(modeSuffix[2]);
    }
    remaining.push(stem);
  }
  const fallbackClean = working.replace(/^[\s\-_·]+|[\s\-_·]+$/g, '').trim();
  return {
    designName: remaining.length > 0 ? remaining.join(' · ') : (fallbackClean || String(rawName || '').replace(/\.json$/i, '').trim()),
    color: detectedColor,
    mode: detectedMode,
    bracketTags,
  };
}

// ============================================================================
// 零依赖纯 JS 标准 ZIP 打包器（用于多选导出最小单位的酒馆原版 .json 美化文件包）
// ============================================================================
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function buildStandardZipBlob(fileEntries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of fileEntries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localParts.push(localHeader, dataBytes);
    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const p of centralParts) centralSize += p.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, fileEntries.length, true);
  ev.setUint16(10, fileEntries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
}

// 运行时状态
const state = {
  themesMap: {}, // fileName -> themeObj
  searchQuery: '',
  isComposing: false,
  filterPanelOpen: false,
  selectedAuthors: [],
  selectedStyles: [],
  editingAuthorTag: false,
  deletingAuthorTag: false,
  authorTagDraft: '',
  sortBy: 'name-asc',
  pageSize: 20,
  page: 1,
  filterKey: '',
  librarySnapshot: null,
  editingStyleTag: false,
  styleTagDraft: '',
  deletingStyleTag: false,
  onlyFavorites: false,
  activeSeriesView: null,
  selectedVariantByDesign: {},
  selectedVariantByGroup: new Map(),
  renamingCardKey: null,
  renameInputValue: '',
  deletingCardInProgress: false,
  multiSelectMode: false,
  checkedDesignKeys: new Set(),
  batchDeleteInProgress: false,
  rollVisitedKeys: new Set(),
};

function getLibrary() {
  if (!extension_settings[STORAGE_KEY]) {
    extension_settings[STORAGE_KEY] = { designs: {}, themes: {} };
  }
  const lib = extension_settings[STORAGE_KEY];
  if (!lib.designs) lib.designs = {};
  if (!lib.themes) lib.themes = {};
  return lib;
}

function libraryContentSnapshot(lib) {
  return Object.fromEntries(Object.entries(lib.themes).map(([file, meta]) => {
    const { modifiedAt, lastUsedAt, ...content } = meta;
    return [file, JSON.stringify({ content, design: lib.designs[meta.design] || null })];
  }));
}

function saveLibrary() {
  const lib = getLibrary();
  mergeSameNamedCards();
  const current = libraryContentSnapshot(lib);
  if (state.librarySnapshot) {
    for (const file of Object.keys(current)) {
      if (current[file] !== state.librarySnapshot[file]) lib.themes[file].modifiedAt = Date.now();
    }
  }
  state.librarySnapshot = current;
  const used = new Set(Object.values(lib.themes || {}).map(t => t.design).filter(Boolean));
  for (const id of Object.keys(lib.designs || {})) {
    if (!used.has(id)) delete lib.designs[id];
  }
  saveSettingsDebounced();
}

export function getTagsFromThemeName(file) {
  const lib = getLibrary();
  const meta = lib.themes?.[file];
  if (meta?.design && Array.isArray(lib.designs?.[meta.design]?.styles)) {
    return lib.designs[meta.design].styles;
  }
  if (Array.isArray(meta?.styles)) return meta.styles;
  const fb = parseFilenameFallback(file);
  return fb.bracketTags.length ? fb.bracketTags : [];
}

function showToast(msg) {
  toastr.info(msg);
}

// TT and optional theme lazy-loading integrations keep their own native theme cache.
function syncNativeTheme(theme) {
  if (!theme?.name || theme.__baibaokuLazyTheme) return;
  if (typeof PowerUser.syncThemeFromExtension === 'function') PowerUser.syncThemeFromExtension(theme);
  else if (typeof window.baibaokuHydrateTheme === 'function') window.baibaokuHydrateTheme(theme);
  else if (typeof window.__TAURITAVERN_ADD_THEME__ === 'function') window.__TAURITAVERN_ADD_THEME__(theme);
}

async function getCompleteTheme(name, supplied = state.themesMap[name]) {
  if (supplied && !supplied.__baibaokuLazyTheme) return supplied;
  const response = await fetch('/api/plugins/baibaoku/v1/themes/get', {
    method: 'POST', headers: getRequestHeaders(), body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error(`无法读取完整美化文件「${name}」`);
  const payload = await response.json();
  const theme = payload?.data;
  if (!payload?.ok || !theme || theme.name !== name || theme.__baibaokuLazyTheme) throw new Error(`无法读取完整美化文件「${name}」`);
  state.themesMap[name] = theme;
  return theme;
}

let themeApplySequence = 0;
let themeChromeRefreshTimer;
const TT_SHELL_APPEARANCE_EVENT = 'tt-shell-appearance-change';

function getTavernShellWindow() {
  try {
    return [window, window.parent, window.top].find(candidate => candidate?.__TAURITAVERN__?.iosPolicy?.scope === 'ios') || null;
  } catch {
    return window.__TAURITAVERN__?.iosPolicy?.scope === 'ios' ? window : null;
  }
}

function getTavernShellAppearance() {
  const mode = getTavernShellWindow()?.__TAURITAVERN_SHELL_APPEARANCE__?.mode;
  return mode === 'light' || mode === 'dark' ? mode : null;
}

function currentAppearanceIsDark() {
  const ttMode = getTavernShellAppearance();
  return ttMode ? ttMode === 'dark' : window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
}

function refreshTavernShellChrome() {
  const host = getTavernShellWindow();
  if (!host) return;
  clearTimeout(themeChromeRefreshTimer);
  themeChromeRefreshTimer = setTimeout(() => {
    fetch('/api/ios/shell/refresh-chrome', { method: 'POST', headers: getRequestHeaders() })
      .catch(error => console.warn('[ThemeManager] TT 状态栏同步失败', error));
  }, 300);
}
// 从酒馆 #themes 与 /api/settings/get 同步真实主题列表
async function syncThemesFromSillyTavern() {
  const select = document.getElementById('themes');
  const currentOptionNames = new Set();
  if (select) {
    Array.from(select.options).forEach(opt => {
      const name = opt.value;
      if (name) {
        currentOptionNames.add(name);
        if (!state.themesMap[name]) {
          state.themesMap[name] = {
            name,
            main_text_color: '#f2ebe3',
            quote_text_color: '#5278a6',
            blur_tint_color: '#1c1618',
            custom_css: '',
          };
        }
      }
    });
  }
  try {
    const res = await fetch('/api/settings/get', {
      method: 'POST',
      headers: getRequestHeaders(),
      body: JSON.stringify({}),
    });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.themes)) {
        for (const t of data.themes) {
          if (t?.name) { state.themesMap[t.name] = t; if (!t.__baibaokuLazyTheme) syncThemeFromExtension(t); }
        }
      }
    }
  } catch (err) {
    console.warn('[ThemeManager 3.0] Using #themes options fallback', err);
  }
}

const MOBILE_MEDIA_QUERY = '(max-width: 1000px)';

function getDeviceSwitchMode() {
  const mode = getLibrary().deviceSwitchMode;
  return ['viewport', 'device', 'off'].includes(mode) ? mode : 'viewport';
}

function isMobileEnvironment() {
  const mode = getDeviceSwitchMode();
  if (mode === 'off') return false;
  if (mode === 'device') {
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse) and (hover: none)').matches;
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    return coarse || mobileUa;
  }
  return typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function isMobileViewport() {
  return typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_MEDIA_QUERY).matches;
}

function openRenamePrompt({ title = '重命名', value = '', placeholder = '输入名称' } = {}) {
  return new Promise(resolve => {
    const backdrop = document.createElement('div');
    backdrop.className = 'tm2-popup-backdrop tm2-rename-prompt-backdrop';
    backdrop.innerHTML = `
      <div class="tm2-popup-dialog tm2-rename-prompt-dialog" role="dialog" aria-modal="true" aria-labelledby="tm2-rename-prompt-title">
        <div class="tm2-rename-prompt-header">
          <strong id="tm2-rename-prompt-title">${escapeHtml(title)}</strong>
          <button type="button" class="tm2-settings-close" data-rename-act="cancel" aria-label="关闭"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <input type="text" class="text_pole tm2-rename-prompt-input" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" aria-label="${escapeHtml(title)}" />
        <div class="tm2-rename-prompt-actions">
          <button type="button" class="menu_button" data-rename-act="cancel">取消</button>
          <button type="button" class="menu_button tm2-rename-prompt-confirm" data-rename-act="confirm">确认</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    const input = backdrop.querySelector('.tm2-rename-prompt-input');
    let settled = false;
    const close = result => {
      if (settled) return;
      settled = true;
      backdrop.remove();
      resolve(result);
    };
    for (const type of ['mousedown', 'touchstart']) {
      backdrop.addEventListener(type, ev => ev.stopPropagation(), { passive: true });
    }
    backdrop.addEventListener('click', ev => {
      ev.stopPropagation();
      if (ev.target === backdrop) { close(null); return; }
      const actBtn = ev.target.closest('[data-rename-act]');
      if (!actBtn) return;
      if (actBtn.getAttribute('data-rename-act') === 'confirm') close(input.value);
      else close(null);
    });
    input.addEventListener('keydown', ev => {
      if (ev.isComposing || ev.keyCode === 229) { ev.stopPropagation(); return; }
      if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); close(input.value); }
      else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(null); }
    });
    backdrop.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); close(null); }
    });
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
  });
}

function fileVariantSignature(fileName, lib) {
  const meta = lib.themes?.[fileName] || {};
  const defaultColor = themeAccentColor(state.themesMap[fileName]);
  const v = {
    label: meta.label ? String(meta.label).trim() : '',
    colorTransparent: Boolean(meta.colorTransparent),
    colorHex: meta.colorHex || COLOR_PALETTE_MAP[meta.color || ''] || defaultColor,
    color: meta.color || meta.colorHex || defaultColor,
  };
  return JSON.stringify([variantGroupKey(v), meta.mode !== undefined ? meta.mode : '']);
}

function getDevicePair(fileName) {
  const lib = getLibrary();
  const meta = lib.themes?.[fileName];
  if (!['desktop', 'mobile'].includes(meta?.device)) return null;
  const expectedDesign = meta.design && lib.designs?.[meta.design] ? meta.design : '';
  const sig = fileVariantSignature(fileName, lib);
  const sameCardFiles = Object.keys(state.themesMap).filter(file => {
    const m = lib.themes?.[file];
    const d = m?.design && lib.designs?.[m.design] ? m.design : '';
    if (expectedDesign) return d === expectedDesign;
    return !d && !m?.detachedFromCard && parseFilenameFallback(file).designName === parseFilenameFallback(fileName).designName;
  });
  const bucket = { desktop: [], mobile: [], universal: [] };
  for (const file of sameCardFiles) {
    if (fileVariantSignature(file, lib) !== sig) continue;
    const dev = lib.themes?.[file]?.device;
    if (dev === 'desktop') bucket.desktop.push(file);
    else if (dev === 'mobile') bucket.mobile.push(file);
    else bucket.universal.push(file);
  }
  if (bucket.desktop.length === 1 && bucket.mobile.length === 1 && bucket.universal.length === 0) {
    return { desktopFile: bucket.desktop[0], mobileFile: bucket.mobile[0] };
  }
  return null;
}

function resolveDeviceFile(fileName) {
  if (!fileName || getDeviceSwitchMode() === 'off') return fileName;
  const pair = getDevicePair(fileName);
  if (!pair) return fileName;
  return isMobileEnvironment() ? pair.mobileFile : pair.desktopFile;
}

function variantFiles(variant) {
  return Array.isArray(variant?.files) && variant.files.length ? variant.files : (variant?.fileName ? [variant.fileName] : []);
}

function variantMatchesFile(variant, fileName) {
  return Boolean(fileName) && variantFiles(variant).includes(fileName);
}

function cardAllFiles(card) {
  return (card?.variants || []).flatMap(variantFiles);
}

function getTavernHelperScripts() {
  const helper = window.TavernHelper;
  if (typeof helper?.getScriptTrees !== 'function') {
    return { available: false, trees: [], flat: [], byId: new Map(), folders: [], hasUngrouped: false };
  }
  try {
    const trees = helper.getScriptTrees({ type: 'global' }) || [];
    const flat = [];
    const byId = new Map();
    const folders = [];
    let hasUngrouped = false;
    for (const node of trees) {
      if (!node || typeof node !== 'object') continue;
      if (node.type === 'folder') {
        const folderName = String(node.name || '未命名文件夹');
        if (!folders.includes(folderName)) folders.push(folderName);
        for (const child of (Array.isArray(node.scripts) ? node.scripts : [])) {
          if (!child || typeof child !== 'object' || !child.id) continue;
          const entry = { id: child.id, name: String(child.name || '未命名脚本'), enabled: Boolean(child.enabled && node.enabled), rawEnabled: Boolean(child.enabled), folderName };
          flat.push(entry);
          byId.set(entry.id, entry);
        }
      } else if (node.type === 'script' && node.id) {
        hasUngrouped = true;
        const entry = { id: node.id, name: String(node.name || '未命名脚本'), enabled: Boolean(node.enabled), rawEnabled: Boolean(node.enabled), folderName: '' };
        flat.push(entry);
        byId.set(entry.id, entry);
      }
    }
    return { available: true, trees, flat, byId, folders, hasUngrouped };
  } catch (err) {
    console.warn('[ThemeManager] 读取酒馆助手脚本列表失败', err);
    return { available: false, trees: [], flat: [], byId: new Map(), folders: [], hasUngrouped: false };
  }
}

function syncBoundScriptsForTheme(fileName) {
  const helper = window.TavernHelper;
  if (typeof helper?.getScriptTrees !== 'function' || typeof helper?.updateScriptTreesWith !== 'function') return;
  const lib = getLibrary();
  const allBoundSet = new Set();
  for (const design of Object.values(lib.designs || {})) {
    if (Array.isArray(design?.boundScripts)) {
      for (const id of design.boundScripts) if (id) allBoundSet.add(id);
    }
  }
  if (allBoundSet.size === 0) return;

  const meta = fileName ? lib.themes?.[fileName] : null;
  const activeDesign = meta?.design ? lib.designs?.[meta.design] : null;
  const activeSet = new Set(Array.isArray(activeDesign?.boundScripts) ? activeDesign.boundScripts : []);

  try {
    const trees = helper.getScriptTrees({ type: 'global' }) || [];
    let needsUpdate = false;
    for (const node of trees) {
      if (!node || typeof node !== 'object') continue;
      if (node.type === 'folder') {
        for (const child of (Array.isArray(node.scripts) ? node.scripts : [])) {
          if (!child || !allBoundSet.has(child.id)) continue;
          const want = activeSet.has(child.id);
          if (Boolean(child.enabled) !== want || (want && !node.enabled)) { needsUpdate = true; break; }
        }
      } else if (node.type === 'script' && allBoundSet.has(node.id)) {
        if (Boolean(node.enabled) !== activeSet.has(node.id)) needsUpdate = true;
      }
      if (needsUpdate) break;
    }
    if (!needsUpdate) return;

    helper.updateScriptTreesWith(draft => {
      for (const node of draft) {
        if (!node || typeof node !== 'object') continue;
        if (node.type === 'folder') {
          let shouldEnableFolder = false;
          for (const child of (Array.isArray(node.scripts) ? node.scripts : [])) {
            if (!child || !allBoundSet.has(child.id)) continue;
            const want = activeSet.has(child.id);
            child.enabled = want;
            if (want) shouldEnableFolder = true;
          }
          if (shouldEnableFolder) node.enabled = true;
        } else if (node.type === 'script' && allBoundSet.has(node.id)) {
          node.enabled = activeSet.has(node.id);
        }
      }
      return draft;
    }, { type: 'global' });
  } catch (err) {
    console.warn('[ThemeManager] 同步绑定脚本开关失败', err);
  }
}

function pickSinglePreviewFile(onPicked) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  document.body.appendChild(input);
  let handled = false;
  const cleanup = () => { if (input.isConnected) input.remove(); };
  input.addEventListener('change', async () => {
    if (handled) return;
    handled = true;
    const image = input.files?.[0];
    cleanup();
    if (!image) return;
    toastr.info('正在处理预览图…');
    try {
      const data = await readPreviewImage(image);
      await onPicked(data);
    } catch {
      toastr.error('无法读取预览图，请重试');
    }
  }, { once: true });
  input.addEventListener('cancel', cleanup, { once: true });
  input.click();
}

function openPreviewLightbox(url, title = '预览图', { onReplace = null, onDelete = null } = {}) {
  if (!url) return;
  document.querySelector('.tm2-lightbox-backdrop')?.remove();
  const backdrop = document.createElement('div');
  backdrop.className = 'tm2-popup-backdrop tm2-lightbox-backdrop';
  backdrop.innerHTML = `
    <div class="tm2-lightbox-dialog" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="tm2-lightbox-header">
        <span class="tm2-lightbox-title" title="${escapeHtml(title)}">${escapeHtml(title)}</span>
        <div class="tm2-lightbox-actions">
          ${onReplace ? '<button type="button" class="tm2-lightbox-btn" data-lb-act="replace" title="更换预览图" aria-label="更换预览图"><i class="fa-solid fa-image"></i></button>' : ''}
          ${onDelete ? '<button type="button" class="tm2-lightbox-btn tm2-lightbox-btn-danger" data-lb-act="delete" title="删除预览图" aria-label="删除预览图"><i class="fa-solid fa-trash"></i></button>' : ''}
          <button type="button" class="tm2-lightbox-btn tm2-lightbox-close" data-lb-act="close" title="关闭" aria-label="关闭"><i class="fa-solid fa-xmark"></i></button>
        </div>
      </div>
      <div class="tm2-lightbox-stage">
        <img src="${escapeHtml(url)}" alt="${escapeHtml(title)}" class="tm2-lightbox-img" />
      </div>
    </div>
  `;
  const close = () => {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
  };
  const updateImage = nextUrl => {
    const img = backdrop.querySelector('.tm2-lightbox-img');
    if (img && nextUrl) img.src = nextUrl;
  };
  const onKeyDown = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };
  ['mousedown', 'touchstart'].forEach(evt => backdrop.addEventListener(evt, e => e.stopPropagation(), { passive: true }));
  backdrop.addEventListener('click', async e => {
    e.stopPropagation();
    if (e.target === backdrop || e.target.classList.contains('tm2-lightbox-stage')) {
      close();
      return;
    }
    const actBtn = e.target.closest('[data-lb-act]');
    if (!actBtn) return;
    const act = actBtn.getAttribute('data-lb-act');
    if (act === 'close') {
      close();
    } else if (act === 'replace' && onReplace) {
      await onReplace(updateImage);
    } else if (act === 'delete' && onDelete) {
      const confirmed = await Popup.show.confirm('删除预览图', `确定删除「${escapeHtml(title)}」的预览图吗？`, { okButton: '删除', cancelButton: '取消' });
      if (confirmed === POPUP_RESULT.AFFIRMATIVE) {
        await onDelete();
        close();
      }
    }
  });
  document.addEventListener('keydown', onKeyDown);
  document.body.appendChild(backdrop);
}

function getEffectiveBoundBackground(fileName) {
  if (!fileName) return null;
  const lib = getLibrary();
  const pair = getDevicePair(fileName);
  const boundSource = lib.themes?.[fileName]?.boundBackground
    ? lib.themes[fileName]
    : (pair ? (lib.themes?.[pair.desktopFile]?.boundBackground ? lib.themes[pair.desktopFile] : lib.themes?.[pair.mobileFile]) : null);
  if (!boundSource?.boundBackground) return null;
  return {
    bg: boundSource.boundBackground,
    custom: boundSource.boundBackgroundCustom,
  };
}

function resolvePreferredModeFile(fileName, currentApplied) {
  if (!fileName) return fileName;
  const lib = getLibrary();
  const allCards = buildDesignCards();
  const targetCard = allCards.find(card => card.variants.some(variant => variantMatchesFile(variant, fileName)));
  const targetVariant = targetCard?.variants.find(variant => variantMatchesFile(variant, fileName));
  if (!targetCard || !targetVariant || !['day', 'night'].includes(targetVariant.mode)) return fileName;

  let desiredMode = '';
  if (lib.followSystem) {
    desiredMode = currentAppearanceIsDark() ? 'night' : 'day';
  } else if (currentApplied) {
    const currentCard = allCards.find(card => card.variants.some(variant => variantMatchesFile(variant, currentApplied)));
    const currentVariant = currentCard?.variants.find(variant => variantMatchesFile(variant, currentApplied));
    if (currentVariant && ['day', 'night'].includes(currentVariant.mode)) {
      desiredMode = currentVariant.mode;
    }
  }
  if (!desiredMode || targetVariant.mode === desiredMode) return fileName;
  const matched = findModeTarget(targetCard.variants, targetVariant, desiredMode);
  if (!matched) return fileName;
  state.selectedVariantByDesign[targetCard.designId] = matched.fileName;
  rememberGroupVariant(targetCard, matched);
  return matched.fileName;
}

async function applyThemeByFile(fileName, panel, exactFile = false, options = {}) {
  const currentApplied = document.getElementById('themes')?.value || power_user?.theme || '';
  const modeResolvedFile = (exactFile || options.skipModeMatch)
    ? fileName
    : resolvePreferredModeFile(fileName, currentApplied);
  const targetFile = exactFile ? modeResolvedFile : resolveDeviceFile(modeResolvedFile);
  const libBefore = getLibrary();
  if (libBefore.confirmBeforeApply && !options.skipConfirm && targetFile && targetFile !== currentApplied) {
    const meta = libBefore.themes?.[targetFile];
    const designName = (meta?.design && libBefore.designs?.[meta.design]?.name) || '';
    const displayLabel = designName && designName !== targetFile
      ? `${designName}（${targetFile}）`
      : targetFile;
    const confirmed = await Popup.show.confirm(
      '切换主题确认',
      `确定要切换到「${escapeHtml(displayLabel)}」吗？`,
      { okButton: '切换主题', cancelButton: '取消' }
    );
    if (confirmed !== POPUP_RESULT.AFFIRMATIVE) return false;
  }
  const sequence = ++themeApplySequence;
  const cached = state.themesMap[targetFile];
  if (cached?.__baibaokuLazyTheme) {
    try {
      const theme = await getCompleteTheme(targetFile, cached);
      if (sequence !== themeApplySequence) return false;
      syncNativeTheme(theme);
    } catch (error) {
      if (sequence === themeApplySequence) toastr.error(error.message || '无法读取完整美化文件');
      return false;
    }
  }
  if (sequence !== themeApplySequence) return false;
  const select = document.getElementById('themes');
  if (!select) return false;
  if (!Array.from(select.options).some(option => option.value === targetFile)) {
    toastr.error(`找不到美化文件「${targetFile}」，请刷新页面后重试`);
    return false;
  }
  state.manualExactFile = exactFile ? targetFile : null;
  select.value = targetFile;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  if (select.value !== targetFile) return false;

  const lib = getLibrary();
  const pair = getDevicePair(targetFile);
  const targetDevice = lib.themes?.[targetFile]?.device;
  if (!pair && (targetDevice === 'desktop' || targetDevice === 'mobile')) {
    const currentlyMobile = getDeviceSwitchMode() === 'off' ? isMobileViewport() : isMobileEnvironment();
    if (currentlyMobile && targetDevice === 'desktop') {
      toastr.info('当前应用的是 PC 端美化（未配对移动端版本），在移动端下显示可能异常');
    } else if (!currentlyMobile && targetDevice === 'mobile') {
      toastr.info('当前应用的是移动端美化（未配对 PC 端版本），在 PC 端下显示可能异常');
    }
  }
  if (!options.skipBoundBackground) {
    const bound = getEffectiveBoundBackground(targetFile);
    if (bound?.bg) {
      const candidates = Array.from(document.querySelectorAll('#bg_menu_content .bg_example, #bg_custom_content .bg_example'));
      const bgEl = candidates.find(el => el.getAttribute('bgfile') === bound.bg && (bound.custom === undefined || (el.getAttribute('custom') === 'true') === bound.custom));
      if (bgEl) bgEl.click();
    }
  }
  renderBodyOnly(panel);
  return true;
}

function applyDeviceMatchedTheme(panel, force = false) {
  if (getDeviceSwitchMode() === 'off') return false;
  const currentFile = document.getElementById('themes')?.value;
  if (!currentFile || !state.themesMap[currentFile]) return false;
  if (!force && state.manualExactFile === currentFile) return false;
  const target = resolveDeviceFile(currentFile);
  if (!target || target === currentFile) return false;
  applyThemeByFile(target, panel, false, { skipConfirm: true, skipModeMatch: true, skipBoundBackground: true });
  return true;
}


// A label identifies a version group; otherwise use the exact color value.
function variantGroupKey(v) {
  const label = String(v.label || '').trim();
  if (label) return `label:${label}`;
  if (v.colorTransparent) return 'color:transparent';
  return `color:${String(v.colorHex || v.color || '默认').toLowerCase()}`;
}

function rememberGroupVariant(card, variant) {
  if (card && variant) state.selectedVariantByGroup.set(JSON.stringify([card.designId, variantGroupKey(variant)]), variant.fileName);
}

function findGroupVariant(group, currentMode, rememberedFile) {
  const sameMode = group.filter(v => v.mode === currentMode);
  if (sameMode.length > 1) return null;
  if (sameMode.length === 1) return sameMode[0];
  if (group.length === 1) return group[0];
  const day = group.filter(v => v.mode === 'day');
  const night = group.filter(v => v.mode === 'night');
  if (!currentMode && group.length === 2 && day.length === 1 && night.length === 1) {
    return group.find(v => variantMatchesFile(v, rememberedFile)) || day[0];
  }
  return null;
}

function findModeTarget(variants, current, mode) {
  const modeVariants = variants.filter(v => v.mode === mode);
  const sameGroup = modeVariants.filter(v => variantGroupKey(v) === variantGroupKey(current));
  if (sameGroup.length === 1) return sameGroup[0];
  if (sameGroup.length > 1) return null;
  // A single day and a single night form a pair even with different groups.
  const days = variants.filter(v => v.mode === 'day');
  const nights = variants.filter(v => v.mode === 'night');
  return days.length <= 1 && nights.length <= 1 && modeVariants.length === 1 ? modeVariants[0] : null;
}

function validateDevicePairs(variants) {
  const groups = new Map();
  for (const v of variants) {
    const key = JSON.stringify([variantGroupKey(v), v.mode || '']);
    if (!groups.has(key)) groups.set(key, { desktop: 0, mobile: 0, universal: 0 });
    const dev = v.device === 'desktop' || v.device === 'mobile' ? v.device : 'universal';
    groups.get(key)[dev]++;
  }
  for (const group of groups.values()) {
    if (group.desktop > 1 || group.mobile > 1) return false;
    if ((group.desktop > 0 || group.mobile > 0) && group.universal > 0) return false;
  }
  return true;
}

function validateModePairs(variants) {
  const byGroup = new Map();
  for (const variant of variants) {
    const key = variantGroupKey(variant);
    if (!byGroup.has(key)) byGroup.set(key, { auto: 0, day: 0, night: 0 });
    const bucket = byGroup.get(key);
    if (variant.mode === 'auto' || variant.mode === 'day' || variant.mode === 'night') bucket[variant.mode]++;
  }
  if ([...byGroup.values()].some(group => group.auto > 1 || (group.auto > 0 && (group.day > 0 || group.night > 0)))) return false;
  const timed = variants.filter(v => v.mode === 'day' || v.mode === 'night');
  const days = timed.filter(v => v.mode === 'day');
  const nights = timed.filter(v => v.mode === 'night');
  if (days.length <= 1 && nights.length <= 1) return true;
  const groups = new Map();
  for (const v of timed) {
    const key = variantGroupKey(v);
    if (!groups.has(key)) groups.set(key, { day: 0, night: 0 });
    groups.get(key)[v.mode]++;
  }
  return [...groups.values()].every(group => group.day === 1 && group.night === 1);
}

// Only the applied variant may drive system-following changes.
function applySystemColorMode(panel, isDark) {
  const currentFile = document.getElementById('themes')?.value;
  if (!currentFile) return false;
  const card = buildDesignCards().find(item => item.variants.some(variant => variantMatchesFile(variant, currentFile)));
  const current = card?.variants.find(variant => variantMatchesFile(variant, currentFile));
  if (!getLibrary().followSystem || !current || !['day', 'night'].includes(current.mode)) return false;
  const mode = isDark ? 'night' : 'day';
  if (current.mode === mode) return false;
  const target = findModeTarget(card.variants, current, mode);
  if (!target) return false;
  state.selectedVariantByDesign[card.designId] = target.fileName;
  rememberGroupVariant(card, target);
  const prevBound = getEffectiveBoundBackground(currentFile);
  const nextBound = getEffectiveBoundBackground(target.fileName);
  const sameBound = prevBound?.bg && nextBound?.bg && prevBound.bg === nextBound.bg && prevBound.custom === nextBound.custom;
  applyThemeByFile(target.fileName, panel, false, { skipConfirm: true, skipModeMatch: true, skipBoundBackground: Boolean(sameBound) });
  return true;
}

// Use a whole name segment shared by multiple distinct names, never a substring.
// If a name has several possible shared segments, leave all affected groups alone.
function findAggressiveBasicMatches(names) {
  const distinct = [...new Set(names)];
  const segments = new Map(distinct.map(name => [name, [...new Set(name.split(' · ').map(part => part.trim()).filter(Boolean))]]));
  const members = new Map();
  for (const [name, parts] of segments) for (const part of parts) {
    if (!members.has(part)) members.set(part, []);
    members.get(part).push(name);
  }
  const candidates = new Map([...members].filter(([, values]) => values.length > 1));
  const choices = new Map(distinct.map(name => [name, segments.get(name).filter(part => candidates.has(part))]));
  const result = new Map();
  for (const [part, values] of candidates) {
    if (values.every(name => choices.get(name).length === 1)) {
      for (const name of values) result.set(name, part);
    }
  }
  return result;
}

function collapsePairedVariants(rawVariants) {
  const buckets = new Map();
  for (const v of rawVariants) {
    const key = JSON.stringify([variantGroupKey(v), v.mode || '']);
    if (!buckets.has(key)) buckets.set(key, { desktop: [], mobile: [], universal: [] });
    const dev = v.device === 'desktop' || v.device === 'mobile' ? v.device : 'universal';
    buckets.get(key)[dev].push(v);
  }
  const consumed = new Set();
  const collapsed = [];
  for (const v of rawVariants) {
    if (consumed.has(v.fileName)) continue;
    const key = JSON.stringify([variantGroupKey(v), v.mode || '']);
    const bucket = buckets.get(key);
    if (bucket && bucket.desktop.length === 1 && bucket.mobile.length === 1 && bucket.universal.length === 0) {
      const desktop = bucket.desktop[0];
      const mobile = bucket.mobile[0];
      consumed.add(desktop.fileName);
      consumed.add(mobile.fileName);
      const resolvedFile = isMobileEnvironment() ? mobile.fileName : desktop.fileName;
      const activeSide = resolvedFile === mobile.fileName ? mobile : desktop;
      collapsed.push({
        ...desktop,
        ...activeSide,
        fileName: resolvedFile,
        files: [desktop.fileName, mobile.fileName],
        desktopFile: desktop.fileName,
        mobileFile: mobile.fileName,
        favorite: Boolean(desktop.favorite || mobile.favorite),
        boundBackground: activeSide.boundBackground || desktop.boundBackground || mobile.boundBackground,
        previewUrl: activeSide.previewUrl || desktop.previewUrl || mobile.previewUrl,
      });
    } else {
      collapsed.push({ ...v, files: [v.fileName] });
    }
  }
  return collapsed;
}

// 仅自动识别同名称的为一张卡片，支持可选版本名称（label）或颜色色点
function buildDesignCards() {
  const lib = getLibrary();
  const grouped = {};
  const sameNameGroups = {};
  const eligibleNames = lib.aggressiveBasicRecognition ? Object.keys(state.themesMap).filter(file => {
    const meta = lib.themes[file] || {};
    return !(meta.design && lib.designs[meta.design]) && !meta.detachedFromCard;
  }).map(file => parseFilenameFallback(file).designName || file) : [];
  const aggressiveMatches = lib.aggressiveBasicRecognition ? findAggressiveBasicMatches(eligibleNames) : new Map();

  for (const fileName of Object.keys(state.themesMap)) {
    const meta = lib.themes[fileName] || {};
    const fb = parseFilenameFallback(fileName);
    const cleanLabel = meta.label ? String(meta.label).trim() : '';
    const defaultColor = themeAccentColor(state.themesMap[fileName]);
    const slotKey = cleanLabel || (meta.colorTransparent ? '__tm2_transparent__' : (meta.color || meta.colorHex || defaultColor));
    const device = ['desktop', 'mobile'].includes(meta.device) ? meta.device : '';

    if (meta.design && lib.designs[meta.design]) {
      const dId = meta.design;
      const dData = lib.designs[dId];
      if (!grouped[dId]) {
        grouped[dId] = {
          designId: dId,
          isUnorganized: false,
          name: dData.name || fileName,
          author: dData.author || '未署名',
          series: dData.series || '',
          note: typeof dData.note === 'string' ? dData.note : '',
          styles: Array.isArray(dData.styles) ? dData.styles : [],
          boundScripts: Array.isArray(dData.boundScripts) ? [...dData.boundScripts] : [],
          variants: [],
        };
      }
      grouped[dId].variants.push({
        fileName,
        color: slotKey,
        pairingColor: meta.colorTransparent ? '__tm2_transparent__' : (meta.color || meta.colorHex || defaultColor),
        colorTransparent: Boolean(meta.colorTransparent),
        colorHex: meta.colorHex || COLOR_PALETTE_MAP[meta.color || ''] || defaultColor,
        label: cleanLabel || undefined,
        mode: meta.mode !== undefined ? meta.mode : '',
        device,
        favorite: Boolean(meta.favorite),
        boundBackground: meta.boundBackground,
        previewUrl: meta.previewUrl,
        followSystem: Boolean(meta.followSystem),
      });
    } else {
      const originalName = fb.designName || fileName;
      const aggressiveName = !meta.detachedFromCard ? aggressiveMatches.get(originalName) : undefined;
      const baseName = aggressiveName || originalName;
      const autoKey = (aggressiveName ? '__aggressive__:' : '__autoname__:') + baseName + (meta.detachedFromCard ? ':detached:' + fileName : '');
      if (!sameNameGroups[autoKey]) {
        sameNameGroups[autoKey] = {
          designId: autoKey,
          isUnorganized: true,
          isDetached: Boolean(meta.detachedFromCard),
          isAggressiveMatch: Boolean(aggressiveName),
          name: baseName,
          author: '未整理',
          series: '',
          styles: Array.isArray(meta.styles) ? meta.styles : [],
          boundScripts: [],
          variants: [],
        };
      }
      sameNameGroups[autoKey].variants.push({
        fileName,
        color: slotKey,
        pairingColor: meta.colorTransparent ? '__tm2_transparent__' : (meta.color || meta.colorHex || defaultColor),
        colorTransparent: Boolean(meta.colorTransparent),
        colorHex: meta.colorHex || COLOR_PALETTE_MAP[meta.color || ''] || defaultColor,
        label: cleanLabel || undefined,
        mode: meta.mode !== undefined ? meta.mode : '',
        device,
        favorite: Boolean(meta.favorite),
        boundBackground: meta.boundBackground,
        previewUrl: meta.previewUrl,
        followSystem: Boolean(meta.followSystem),
      });
    }
  }

  const list = [...Object.values(grouped), ...Object.values(sameNameGroups)];
  for (const card of list) {
    card.variants = collapsePairedVariants(card.variants);
    const savedFavorite = lib.designs[card.designId]?.favorite;
    card.favorite = typeof savedFavorite === 'boolean' ? savedFavorite : card.variants.some(v => v.favorite);
    const variantOrder = v => Math.min(...variantFiles(v).map(file => {
      const order = lib.themes[file]?.versionOrder;
      return Number.isFinite(order) ? order : Number.MAX_SAFE_INTEGER;
    }));
    card.variants.sort((a, b) => variantOrder(a) - variantOrder(b));
  }
  list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  return list;
}

// Explicitly detached versions stay independent until the user organizes them again.
function setCardFavorite(card, favorite) {
  const lib = getLibrary();
  if (!card.isUnorganized && lib.designs[card.designId]) lib.designs[card.designId].favorite = favorite;
  for (const fileName of cardAllFiles(card)) {
    lib.themes[fileName] = { ...(lib.themes[fileName] || {}), favorite };
  }
}

function mergeSameNamedCards() {
  const lib = getLibrary();
  const groups = new Map();
  for (const card of buildDesignCards()) {
    if (card.isDetached || card.isAggressiveMatch) continue;
    const name = card.name?.trim();
    if (!name) continue;
    const key = JSON.stringify([name, card.series?.trim() || '', knownAuthor(card.author)]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(card);
  }
  let changed = false;
  for (const [, cards] of groups) {
    if (cards.length < 2) continue;
    const name = cards[0].name.trim();
    const knownAuthors = new Set(cards.map(card => card.author?.trim()).filter(author => author && !['未署名', '未整理'].includes(author)));
    if (knownAuthors.size > 1) continue;
    const primary = cards.find(card => !card.isUnorganized) || cards[0];
    const id = primary.isUnorganized ? ('d_' + Math.random().toString(36).slice(2, 10)) : primary.designId;
    const original = lib.designs[id] || {};
    const meaningfulAuthor = card => card.author && !['未署名', '未整理'].includes(card.author);
    const author = meaningfulAuthor(primary) ? primary.author : (cards.find(meaningfulAuthor)?.author || '未署名');
    const series = primary.series || cards.find(card => card.series)?.series || '';
    const styles = [...new Set(cards.flatMap(card => card.styles || []))];
    const boundScripts = [...new Set(cards.flatMap(card => card.boundScripts || []))];
    const notes = [...new Set(cards.map(card => card.note?.trim()).filter(Boolean))];
    const preserved = cards.filter(card => card.designId !== id).map(card => ({ name: card.name, author: card.author, series: card.series, styles: [...card.styles], ...(lib.designs[card.designId] || {}) }));
    lib.designs[id] = { ...original, name, author, series, styles, ...(boundScripts.length ? { boundScripts } : {}), favorite: cards.some(card => card.favorite), note: notes.join('\n'), mergedSources: [...(original.mergedSources || []), ...preserved] };
    for (const card of cards) {
      for (const fileName of cardAllFiles(card)) {
        lib.themes[fileName] = { ...(lib.themes[fileName] || {}), design: id };
        delete lib.themes[fileName].detachedFromCard;
      }
      if (card.designId !== id) {
        if (!state.selectedVariantByDesign[id] && state.selectedVariantByDesign[card.designId]) state.selectedVariantByDesign[id] = state.selectedVariantByDesign[card.designId];
        delete state.selectedVariantByDesign[card.designId];
        if (state.checkedDesignKeys.delete(card.designId)) state.checkedDesignKeys.add(id);
      }
    }
    changed = true;
  }
  return changed;
}

function knownAuthor(author) {
  const value = String(author || '').trim();
  return ['未署名', '未整理'].includes(value) ? '' : value;
}

function getActiveVariant(card, currentTheme) {
  const saved = state.selectedVariantByDesign[card.designId];
  if (saved) {
    const hit = card.variants.find(v => variantMatchesFile(v, saved));
    if (hit) return hit;
  }
  const activeHit = card.variants.find(v => variantMatchesFile(v, currentTheme));
  if (activeHit) return activeHit;
  return card.variants[0];
}

// ============================================================================
// 极简可视化整理面板（无需二次展开：单行集成原生调色盘 + 选填版本名 + 日夜胶囊 + 实时应用）
// ============================================================================
const PREVIEW_COMPRESSION_VERSION = 1;

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('读取失败'));
    reader.onerror = () => reject(reader.error || new Error('读取失败'));
    reader.onabort = () => reject(new Error('读取已取消'));
    reader.readAsDataURL(blob);
  });
}

// Preserve animation: canvas exports only the first frame.
async function isAnimatedPreview(blob) {
  const type = blob.type.toLowerCase().split(';')[0];
  if (type === 'image/gif' || type === 'image/svg+xml') return true;
  if (!['image/png', 'image/webp', 'image/avif'].includes(type)) return false;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset, n = 4) => String.fromCharCode(...bytes.subarray(offset, offset + n));
  if (type === 'image/avif') return tag(4) === 'ftyp' && tag(8, Math.min(56, bytes.length - 8)).includes('avis');
  if (type === 'image/png') {
    for (let p = 8; p + 12 <= bytes.length;) {
      const length = view.getUint32(p, false);
      if (tag(p + 4) === 'acTL') return true;
      if (length > bytes.length - p - 12) break;
      p += length + 12;
    }
  } else if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    for (let p = 12; p + 8 <= bytes.length;) {
      const length = view.getUint32(p + 4, true);
      if (tag(p) === 'ANIM' || tag(p) === 'ANMF') return true;
      if (length > bytes.length - p - 8) break;
      p += 8 + length + (length % 2);
    }
  }
  return false;
}

async function optimizePreviewBlob(blob) {
  if (!blob.type.startsWith('image/') || await isAnimatedPreview(blob)) return blob;
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
    if (!image.naturalWidth || !image.naturalHeight) return blob;
    const scale = Math.min(1, 600 / image.naturalWidth, 1200 / image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return blob;
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let transparent = false;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 255) { transparent = true; break; }
    let smallest = previewFileExtension(blob.type) ? blob : null;
    for (const format of ['image/webp', ...(transparent ? [] : ['image/jpeg']), 'image/png']) {
      const candidate = await new Promise(resolve => canvas.toBlob(resolve, format, 0.84));
      if (candidate?.type === format && (!smallest || candidate.size < smallest.size)) smallest = candidate;
    }
    return smallest || blob;
  } catch (error) {
    console.warn('[ThemeManager] 预览图压缩失败，保留原图', error);
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

function previewFileExtension(type) {
  return ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/bmp': 'bmp' })[String(type || '').toLowerCase().split(';')[0]] || '';
}

async function savePreviewBlob(blob) {
  const format = previewFileExtension(blob.type);
  if (!format) throw new Error('酒馆暂不支持将此图片格式存入预览图文件夹');
  const encoded = await blobToDataUrl(blob);
  const base64 = encoded.slice(encoded.indexOf(',') + 1);
  const random = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  const response = await fetch('/api/images/upload', {
    method: 'POST', headers: getRequestHeaders(),
    body: JSON.stringify({ image: base64, format, ch_name: 'ThemeManager-Previews', filename: `preview-${random}` }),
  });
  if (!response.ok) throw new Error('预览图上传失败');
  const { path } = await response.json();
  const normalizedPath = typeof path === 'string'
    ? (path.startsWith('/') ? path : `/${path}`)
    : '';
  if (!normalizedPath.startsWith('/user/images/ThemeManager-Previews/')) throw new Error('预览图保存路径无效');
  try {
    const verification = await fetch(normalizedPath, { cache: 'no-store' });
    if (!verification.ok) throw new Error('无法验证保存的预览图');
    const saved = new Uint8Array(await verification.arrayBuffer());
    const original = new Uint8Array(await blob.arrayBuffer());
    if (saved.length !== original.length || !original.every((byte, index) => byte === saved[index])) throw new Error('保存的预览图校验失败');
  } catch (fetchErr) {
    // TavernShell (Tauri) 的 /user/images/ 走原生资源协议，部分环境下 fetch 回读会失败，改用 <img> 加载校验
    await new Promise((resolve, reject) => {
      const img = new Image();
      const timer = setTimeout(() => reject(fetchErr), 4000);
      img.onload = () => {
        clearTimeout(timer);
        if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve();
        else reject(fetchErr);
      };
      img.onerror = () => {
        clearTimeout(timer);
        reject(fetchErr);
      };
      img.src = `${normalizedPath}?v=${Date.now()}`;
    });
  }
  return normalizedPath;
}

async function readPreviewImage(file) {
  const optimized = await optimizePreviewBlob(file);
  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await savePreviewBlob(optimized);
    } catch (error) {
      lastError = error;
      if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 250));
    }
  }
  console.warn('[ThemeManager] 预览图存储失败，暂时保存在设置中', lastError);
  toastr.warning('预览图暂时保存在酒馆设置中，稍后会尝试迁移到文件夹。');
  return blobToDataUrl(optimized);
}

// Move embedded previews only after the uploaded file can be read back.
async function migrateEmbeddedPreviews(panel) {
  const lib = getLibrary();
  let changed = false, failed = 0;
  for (const [file, meta] of Object.entries(lib.themes)) {
    const original = meta?.previewUrl;
    if (typeof original !== 'string' || !original.startsWith('data:image/')) continue;
    try {
      const blob = await (await fetch(original)).blob();
      // Already compressed previews do not go through another lossy encode.
      const optimized = meta.previewCompressionVersion === PREVIEW_COMPRESSION_VERSION && previewFileExtension(blob.type)
        ? blob : await optimizePreviewBlob(blob);
      const path = await savePreviewBlob(optimized);
      if (lib.themes[file]?.previewUrl !== original) continue;
      lib.themes[file].previewUrl = path;
      lib.themes[file].previewCompressionVersion = PREVIEW_COMPRESSION_VERSION;
      changed = true;
      saveSettingsDebounced();
    } catch (error) {
      failed++;
      console.warn('[ThemeManager] 旧预览图迁移失败，保留原图', error);
    }
  }
  if (changed) renderBodyOnly(panel);
  if (failed) toastr.warning(`${failed} 张预览图未能迁移，已保留在设置中。`);
}

function getRecognitionConfig() {
  const lib = getLibrary();
  if (!lib.autoRecognition || typeof lib.autoRecognition !== 'object') lib.autoRecognition = {};
  const config = lib.autoRecognition;
  config.blocks = normalizeBlocks(config.blocks);
  normalizeRecognitionRules(config);
  return config;
}

function mergeRecognizedNotes(existing, additions) {
  const text = typeof existing === 'string' ? existing.trim() : '';
  const lines = new Set(text.split('\n').map(line => line.trim()).filter(Boolean));
  const extra = [];
  for (const raw of additions) {
    const note = String(raw || '').trim();
    if (!note || note === text || lines.has(note) || extra.includes(note)) continue;
    extra.push(note);
  }
  return [text, ...extra].filter(Boolean).join('\n');
}

function collapseRecognizedLogicalVariants(items) {
  const buckets = new Map();
  for (const item of items) {
    const key = JSON.stringify([variantGroupKey(item), item.mode || '']);
    if (!buckets.has(key)) buckets.set(key, { desktop: [], mobile: [], universal: [] });
    const dev = item.device === 'desktop' || item.device === 'mobile' ? item.device : 'universal';
    buckets.get(key)[dev].push(item);
  }
  const logical = [];
  for (const bucket of buckets.values()) {
    if (bucket.desktop.length === 1 && bucket.mobile.length === 1 && bucket.universal.length === 0) {
      logical.push(bucket.desktop[0]);
    } else {
      logical.push(...bucket.desktop, ...bucket.mobile, ...bucket.universal);
    }
  }
  return logical;
}

function organizeRecognizedFiles(files, panel, notify = true) {
  const config = getRecognitionConfig();
  if (!config.enabled) return;
  const lib = getLibrary();
  const candidates = new Map();
  let skipped = 0, organized = 0;
  for (const file of [...new Set(files)]) {
    const meta = lib.themes[file] || {};
    if (!state.themesMap[file] || meta.design || meta.detachedFromCard) continue;
    const parsed = parseRecognitionRules(file, config, RECOGNITION_COLOR_MAP);
    if (parsed.error) { skipped++; continue; }
    const key = JSON.stringify([parsed.name, parsed.series, knownAuthor(parsed.author)]);
    if (!candidates.has(key)) candidates.set(key, []);
    candidates.get(key).push({ file, ...parsed });
  }
  for (const [, group] of candidates) {
    const { name, series, author } = group[0];
    const matches = Object.entries(lib.designs).filter(([, design]) => design.name?.trim() === name && (design.series?.trim() || '') === series && knownAuthor(design.author) === knownAuthor(author));
    const authors = new Set(group.map(x => x.author).filter(Boolean));
    const existingAuthor = matches[0]?.[1]?.author;
    if (existingAuthor && !['未署名', '未整理'].includes(existingAuthor)) authors.add(existingAuthor);
    if (matches.length > 1 || authors.size > 1) { skipped += group.length; continue; }
    const id = matches[0]?.[0];
    const existing = id ? buildDesignCards().find(card => card.designId === id)?.variants || [] : [];
    const pending = group.map(x => ({ ...x, colorHex: x.colorHex || themeAccentColor(state.themesMap[x.file]) }));
    if (!validateDevicePairs(pending) || !validateModePairs([...existing, ...collapseRecognizedLogicalVariants(pending)])) { skipped += group.length; continue; }
    const designId = id || ('d_' + Math.random().toString(36).slice(2, 10));
    const recognizedStyles = [...new Set(group.flatMap(item => item.styles))];
    const recognizedNotes = group.map(item => item.note).filter(Boolean);
    if (!id) lib.designs[designId] = { name, author: [...authors][0] || '未署名', series, styles: recognizedStyles, note: mergeRecognizedNotes('', recognizedNotes) };
    else if (recognizedStyles.length) {
      const currentStyles = Array.isArray(lib.designs[id].styles) ? lib.designs[id].styles : [];
      lib.designs[id].styles = [...new Set([...currentStyles.filter(style => style !== '未分类'), ...recognizedStyles])];
    }
    if (id && recognizedNotes.length) lib.designs[id].note = mergeRecognizedNotes(lib.designs[id].note, recognizedNotes);
    for (const item of group) {
      lib.themes[item.file] = { ...(lib.themes[item.file] || {}), design: designId,
        color: item.color || themeAccentColor(state.themesMap[item.file]), colorHex: item.colorHex || themeAccentColor(state.themesMap[item.file]),
        label: item.label || undefined, mode: item.mode };
      delete lib.themes[item.file].pairId;
      if (item.device === 'desktop' || item.device === 'mobile') lib.themes[item.file].device = item.device;
      else delete lib.themes[item.file].device;
      organized++;
    }
  }
  if (organized) { saveLibrary(); renderBodyOnly(panel); }
  if (notify) toastr.info(`自动整理：已整理 ${organized} 个，跳过 ${skipped} 个无法安全识别的文件`);
  return { organized, skipped };
}

// Build a preview without changing the library. Files that cannot be safely
// assigned stay in their current cards, including deliberately detached files.
function buildReorganizationPlan(lib, config, cards, files) {
  const groups = new Map();
  const skipped = [];
  for (const file of files) {
    const result = parseRecognitionRules(file, config, RECOGNITION_COLOR_MAP);
    if (result.error) { skipped.push({ file, reason: result.error }); continue; }
    const currentCard = cardsForFile(file, cards);
    const series = result.series || currentCard?.series?.trim() || '';
    const author = result.author || knownAuthor(currentCard?.author);
    const key = JSON.stringify([result.name, series, knownAuthor(author)]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ file, ...result, series, author });
  }
  for (const [key, group] of [...groups]) {
    const authors = new Set(group.map(item => item.author).filter(Boolean));
    const normalized = group.map(item => ({ ...item, colorHex: item.colorHex || themeAccentColor(state.themesMap[item.file]) }));
    const deviceValid = validateDevicePairs(normalized);
    const modeValid = deviceValid && validateModePairs(collapseRecognizedLogicalVariants(normalized));
    if (authors.size > 1 || !deviceValid || !modeValid) {
      const reason = authors.size > 1 ? '作者不一致' : (!deviceValid ? '双端配置存在冲突' : '日夜配对存在歧义');
      skipped.push(...group.map(item => ({ file: item.file, reason })));
      groups.delete(key);
    }
  }
  // The existing same-name merge must not absorb a file excluded from this plan.
  let changed = true;
  while (changed) {
    changed = false;
    const included = new Set([...groups.values()].flat().map(item => item.file));
    for (const [key, group] of [...groups]) {
      const { name, series, author } = group[0];
      const conflict = cards.some(card => !card.isDetached && !card.isAggressiveMatch && card.name?.trim() === name && (card.series?.trim() || '') === series && knownAuthor(card.author) === knownAuthor(author) && cardAllFiles(card).some(file => !included.has(file)));
      if (conflict) {
        skipped.push(...group.map(item => ({ file: item.file, reason: '同名卡片中有未识别文件' })));
        groups.delete(key); changed = true;
      }
    }
  }
  return { groups, skipped };
}

async function previewAndReorganize(panel, backdrop) {
  const config = getRecognitionConfig();
  if (!config.enabled || backdrop._reorganizing) return;
  backdrop._reorganizing = true;
  try {
    const lib = getLibrary();
    const files = Object.keys(state.themesMap);
    const signature = JSON.stringify({ config, files, themes: lib.themes, designs: lib.designs });
    const originalCards = buildDesignCards();
    const { groups, skipped } = buildReorganizationPlan(lib, config, originalCards, files);
    const count = [...groups.values()].reduce((sum, group) => sum + group.length, 0);
    if (!count) { toastr.info(`没有可重新整理的文件，跳过 ${skipped.length} 个。`); return; }
    const plans = [...groups].map(([, items]) => {
      const { name, series } = items[0];
      const previousIds = [...new Set(items.map(item => lib.themes[item.file]?.design).filter(Boolean))];
      const previous = previousIds.length === 1 ? lib.designs[previousIds[0]] : null;
      const previousStyles = [...new Set(items.flatMap(item => cardsForFile(item.file, originalCards)?.styles || []).filter(x => x !== '未分类'))];
      const notes = [...new Set(items.map(item => cardsForFile(item.file, originalCards)?.note?.trim()).filter(Boolean))];
      const styles = [...new Set(items.flatMap(item => item.styles))];
      const boundScripts = [...new Set(items.flatMap(item => cardsForFile(item.file, originalCards)?.boundScripts || []))];
      const design = { name, author: items.find(item => item.author)?.author || previous?.author || '未署名',
        series, favorite: items.some(item => cardsForFile(item.file, originalCards)?.favorite), note: mergeRecognizedNotes(notes.join('\n'), items.map(item => item.note)), styles: styles.length ? styles : previousStyles, ...(boundScripts.length ? { boundScripts } : {}) };
      return { name, items, design };
    });
    const preview = plans.map(({ name, items, design }) => `<div class="tm2-reorganize-group"><strong>${escapeHtml(name)}</strong>${items.map(item => `<div>${escapeHtml(item.file)} → ${escapeHtml(name)}<br><small>作者：${escapeHtml(design.author)} · 版本：${escapeHtml(item.color || item.label || themeAccentColor(state.themesMap[item.file]))}${item.device ? ` · 双端：${item.device === 'desktop' ? 'PC 端' : '移动端'}` : ''} · 日夜：${item.mode === 'day' ? '日间' : item.mode === 'night' ? '夜间' : item.mode === 'auto' ? '自动适配' : '不限'} · 风格：${escapeHtml(design.styles.join('、') || '无')} · 系列：${escapeHtml(design.series || '无')} · 备注：${escapeHtml(design.note || '无')}</small></div>`).join('')}</div>`).join('');
    const skippedHtml = skipped.length ? `<details><summary>跳过 ${skipped.length} 个文件</summary>${skipped.map(item => `<div>${escapeHtml(item.file)}：${escapeHtml(item.reason)}</div>`).join('')}</details>` : '';
    const result = await Popup.show.confirm('重新整理预览', `将按新规则重新整理 ${count} 个文件到 ${groups.size} 张卡片。款名、作者、风格、颜色/版本、日夜、双端及备注可能改变；未识别或冲突的文件会保留原状。<div class="tm2-reorganize-preview">${preview}${skippedHtml}</div>`, { okButton: '确认重新整理', cancelButton: '取消' });
    if (result !== POPUP_RESULT.AFFIRMATIVE) return;
    if (signature !== JSON.stringify({ config: getRecognitionConfig(), files: Object.keys(state.themesMap), themes: lib.themes, designs: lib.designs })) {
      toastr.warning('数据或识别规则已变化，请重新预览'); return;
    }
    for (const { items, design } of plans) {
      const id = 'd_' + Math.random().toString(36).slice(2, 10);
      lib.designs[id] = design;
      for (const item of items) {
        lib.themes[item.file] = { ...(lib.themes[item.file] || {}), design: id, detachedFromCard: undefined,
          color: item.color || themeAccentColor(state.themesMap[item.file]), colorHex: item.colorHex || themeAccentColor(state.themesMap[item.file]), colorTransparent: undefined,
          label: item.label || undefined, mode: item.mode };
        delete lib.themes[item.file].pairId;
        if (item.device === 'desktop' || item.device === 'mobile') lib.themes[item.file].device = item.device;
        else delete lib.themes[item.file].device;
      }
    }
    saveLibrary(); renderToolbar(panel); renderBodyOnly(panel);
    toastr.success(`已重新整理 ${count} 个文件，跳过 ${skipped.length} 个。`);
  } finally { backdrop._reorganizing = false; }
}

function cardsForFile(file, cards) {
  return cards.find(card => card.variants.some(variant => variantMatchesFile(variant, file)));
}


function editingRecognitionConfig(backdrop) {
  const root = getRecognitionConfig();
  return root.rules.find(rule => rule.id === backdrop._ruleId) || root;
}

function recognitionResultHtml(result) {
  if (result.error) return `<div class="tm2-rule-error">${escapeHtml(result.error)}</div>${result.conflicts ? result.conflicts.map(m => `<div class="tm2-rule-conflict"><span>${escapeHtml(m.rule)}</span>${recognitionResultHtml(m.result)}</div>`).join('') : ''}`;
  const fields = [['美化名', result.name], ['作者', result.author], ['系列', result.series], ['版本', result.color || result.label], ['双端', result.device === 'desktop' ? 'PC 端' : result.device === 'mobile' ? '移动端' : ''], ['日夜', result.mode === 'day' ? '日间' : result.mode === 'night' ? '夜间' : result.mode === 'auto' ? '自动适配' : ''], ['风格', result.styles?.join('、')], ['备注', result.note]];
  return `${result.matchedRules?.length ? `<div class="tm2-rule-matched">${escapeHtml(result.matchedRules.join(' · '))}</div>` : ''}<div class="tm2-rule-results">${fields.filter(([, value]) => value).map(([label, value]) => `<div><span>${label}</span><span>${escapeHtml(value)}</span></div>`).join('')}</div>`;
}

function addRecognitionWords(config, role, text) {
  const words = [...new Set(String(text || '').split(/[,，、\n]+/u).map(word => word.trim()).filter(Boolean))];
  if (!words.length) return false;
  config.wordMappings = config.wordMappings.filter(m => m.role !== role || m.word.trim());
  for (const word of words) if (!config.wordMappings.some(m => m.role === role && m.word === word)) config.wordMappings.push({role, word, enabled:true});
  return true;
}

function recognitionWordsHtml(config, drafts = {}, entryRole = null) {
  const roles = [...new Set(config.wordMappings.map(m => m.role))];
  const options = selected => Object.entries(RECOGNITION_LABELS).filter(([role]) => !['name', 'mode', 'device'].includes(role) && (role === selected || !roles.includes(role))).map(([role,label]) => `<option value="${role}" ${role === selected ? 'selected' : ''}>${label}</option>`).join('');
  return `<div class="tm2-rule-section-heading"><span>通用词语映射</span><button type="button" class="tm2-info-button tm2-word-help" title="词语映射说明" aria-label="词语映射说明"><i class="fa-solid fa-circle-info"></i></button><button type="button" class="tm2-rule-tool" data-rule-action="add-word" title="添加字段" aria-label="添加映射字段" ${roles.length >= Object.keys(RECOGNITION_LABELS).length - 1 ? 'disabled' : ''}><i class="fa-solid fa-plus"></i></button></div><div class="tm2-word-list">${roles.map(role => role === 'mode' ? `<div class="tm2-word-row tm2-word-builtin ${config.wordFieldEnabled?.mode === false ? 'tm2-word-row-off' : ''}"><label class="tm2-setting-switch tm2-word-row-switch" aria-label="启用内置日夜识别"><input type="checkbox" role="switch" data-word-row-enabled="mode" ${config.wordFieldEnabled?.mode !== false ? 'checked' : ''}><span class="tm2-setting-track"></span></label><span class="tm2-word-builtin-label">日/夜 <i class="fa-solid fa-lock" title="内置规则" aria-label="内置规则"></i></span><span class="tm2-word-builtin-values">日间 / 夜间 / 自动</span><button type="button" class="tm2-info-button tm2-mode-help" title="内置日夜识别说明" aria-label="内置日夜识别说明"><i class="fa-solid fa-circle-info"></i></button></div>` : role === 'device' ? `<div class="tm2-word-row tm2-word-builtin ${config.wordFieldEnabled?.device === false ? 'tm2-word-row-off' : ''}"><label class="tm2-setting-switch tm2-word-row-switch" aria-label="启用内置双端识别"><input type="checkbox" role="switch" data-word-row-enabled="device" ${config.wordFieldEnabled?.device !== false ? 'checked' : ''}><span class="tm2-setting-track"></span></label><span class="tm2-word-builtin-label">PC/移动 <i class="fa-solid fa-lock" title="内置规则" aria-label="内置规则"></i></span><span class="tm2-word-builtin-values">PC 端 / 移动端</span><button type="button" class="tm2-info-button tm2-device-word-help" title="内置双端识别说明" aria-label="内置双端识别说明"><i class="fa-solid fa-circle-info"></i></button></div>` : `<div class="tm2-word-row ${config.wordFieldEnabled?.[role] === false ? 'tm2-word-row-off' : ''}"><label class="tm2-setting-switch tm2-word-row-switch" aria-label="启用${RECOGNITION_LABELS[role]}映射"><input type="checkbox" role="switch" data-word-row-enabled="${role}" ${config.wordFieldEnabled?.[role] !== false ? 'checked' : ''}><span class="tm2-setting-track"></span></label><select class="text_pole" data-word-field="${role}" aria-label="映射字段">${options(role)}</select><div class="tm2-word-tags">${config.wordMappings.map((m,i) => m.role === role && m.word.trim() ? `<span class="tm2-word-tag ${m.enabled === false ? 'tm2-word-tag-off' : ''}"><button type="button" data-word-toggle="${i}" title="${m.enabled === false ? '启用' : '停用'}词语" aria-pressed="${m.enabled !== false}">${escapeHtml(m.word)}</button><button type="button" data-word-remove="${i}" title="删除词语" aria-label="删除${escapeHtml(m.word)}"><i class="fa-solid fa-xmark"></i></button></span>` : '').join('')}<button type="button" class="tm2-word-entry-add" data-word-entry-open="${role}" title="添加词语" aria-label="添加${RECOGNITION_LABELS[role]}词语" ${entryRole === role ? 'hidden' : ''}><i class="fa-solid fa-plus"></i></button><input type="text" class="tm2-word-entry" ${entryRole === role ? '' : 'hidden'} data-word-entry="${role}" value="${escapeHtml(drafts[role] || '')}" placeholder="输入词语" aria-label="添加${RECOGNITION_LABELS[role]}词语" /></div><button type="button" class="tm2-rule-tool" data-word-field-remove="${role}" title="删除字段" aria-label="删除${RECOGNITION_LABELS[role]}映射字段"><i class="fa-solid fa-xmark"></i></button></div>`).join('')}</div>`;
}

function renderRecognitionLibrary(backdrop, panel) {
  const root = getRecognitionConfig();
  const host = backdrop.querySelector('.tm2-recognition-host');
  const rule = root.rules.find(r => r.id === backdrop._ruleId);
  const tool = (action, icon, label) => `<button type="button" class="tm2-rule-tool" data-rule-action="${action}" aria-label="${label}" title="${label}"><i class="fa-solid fa-${icon}"></i></button>`;
  const test = `<label class="tm2-recognition-test">测试文件名<input class="text_pole" data-library-test value="${escapeHtml(backdrop._recognitionTest || '')}" placeholder="输入文件名" /></label><div class="tm2-library-result" aria-live="polite"></div>`;
  host.classList.toggle('tm2-rule-editing', Boolean(rule));
  if (rule) return false;
  {
    host.innerHTML = `<div class="tm2-rule-library-bar"><span>命名规则</span><button type="button" class="tm2-info-button" data-rule-action="rules-help" title="规则冲突说明" aria-label="规则冲突说明"><i class="fa-solid fa-circle-info"></i></button>${tool('create', 'plus', '新建规则')}</div>
      <div class="tm2-rule-library-list">${root.rules.map(r => `<div class="tm2-rule-library-row ${r.enabled ? '' : 'tm2-rule-disabled'}"><label class="tm2-setting-switch" aria-label="启用${escapeHtml(r.name)}"><input type="checkbox" role="switch" data-rule-toggle="${escapeHtml(r.id)}" ${r.enabled ? 'checked' : ''}><span class="tm2-setting-track"></span></label>${backdrop._renameRuleId === r.id ? `<input type="text" class="text_pole tm2-rule-rename-input" data-rule-rename-input aria-label="规则名称" value="${escapeHtml(backdrop._renameRuleDraft)}"><button type="button" class="tm2-rule-tool" data-rule-action="confirm-rule-rename" title="确认修改" aria-label="确认修改"><i class="fa-solid fa-check"></i></button><button type="button" class="tm2-rule-tool" data-rule-action="cancel-rule-rename" title="取消修改" aria-label="取消修改"><i class="fa-solid fa-xmark"></i></button>` : `<button type="button" class="tm2-rule-open" data-open-rule="${escapeHtml(r.id)}"><span>${escapeHtml(r.name)}</span></button><button type="button" class="tm2-rule-tool" data-rename-rule="${escapeHtml(r.id)}" title="修改规则名称" aria-label="修改${escapeHtml(r.name)}的名称"><i class="fa-solid fa-pen"></i></button><button type="button" class="tm2-rule-tool" data-delete-rule="${escapeHtml(r.id)}" title="删除规则" aria-label="删除${escapeHtml(r.name)}"><i class="fa-solid fa-trash-can"></i></button>`}</div>`).join('')}</div>
      <div class="tm2-global-words">${recognitionWordsHtml(root, backdrop._wordDrafts, backdrop._wordEntryRole)}</div>
      <div class="tm2-rule-test-area tm2-word-test">${test}</div><div class="tm2-recognition-prefs">${[['autoMapStandardColors','自动识别标准色名称',root.autoMapStandardColors !== false],['autoRecognizeOnImport','导入时自动整理',root.autoRecognizeOnImport]].map(([key,label,on]) => `<div class="tm2-recognition-pref"><span>${label}</span><label class="tm2-setting-switch" aria-label="${label}"><input type="checkbox" role="switch" data-recognition="${key}" ${on ? 'checked' : ''}><span class="tm2-setting-track"></span></label></div>`).join('')}</div>`;
  }
  const refresh = () => {
    const out = host.querySelector('.tm2-library-result');
    if (out) out.innerHTML = backdrop._recognitionTest?.trim() ? recognitionResultHtml(parseRecognitionRules(backdrop._recognitionTest, rule ? { ...root, rules: [{ ...rule, enabled: true }], enabled: true } : root, RECOGNITION_COLOR_MAP)) : '';
  };
  host.querySelector('[data-library-test]')?.addEventListener('input', e => { backdrop._recognitionTest = e.target.value; refresh(); });
  const renameInput = host.querySelector('[data-rule-rename-input]');
  renameInput?.addEventListener('input', e => { backdrop._renameRuleDraft = e.target.value; });
  renameInput?.addEventListener('keydown', e => {
    if (e.isComposing || e.keyCode === 229) { e.stopPropagation(); return; }
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      host.querySelector(`[data-rule-action="${e.key === 'Enter' ? 'confirm-rule-rename' : 'cancel-rule-rename'}"]`)?.click();
    }
  });
  host.querySelectorAll('[data-word-entry]').forEach(input => {
    const role = input.dataset.wordEntry;
    const commit = () => {
      const value = backdrop._wordDrafts?.[role] || '';
      if (!addRecognitionWords(root, role, value)) return;
      delete backdrop._wordDrafts[role];
      saveSettingsDebounced(); renderRecognitionSettings(backdrop, panel);
    };
    input.addEventListener('input', () => { (backdrop._wordDrafts ||= {})[role] = input.value; });
    input.addEventListener('keydown', event => {
      if (event.isComposing || event.keyCode === 229 || event.key !== 'Enter') return;
      event.preventDefault(); event.stopPropagation(); commit();
      host.querySelector(`[data-word-entry="${role}"]`)?.focus();
    });
    input.addEventListener('blur', () => {
      setTimeout(() => {
        if (!input.isConnected) return;
        commit();
        if (backdrop._wordEntryRole === role) {
          backdrop._wordEntryRole = null;
          renderRecognitionSettings(backdrop, panel);
        }
      }, 0);
    });
  });
  refresh();
  return true;
}

function renderRecognitionSettings(backdrop, panel) {
  if (renderRecognitionLibrary(backdrop, panel)) return;
  const config = editingRecognitionConfig(backdrop);
  const host = backdrop.querySelector('.tm2-recognition-host');
  const scroll = backdrop.querySelector('.tm2-settings-dialog').scrollTop;
  const custom = config.kind === 'regex';
  host.innerHTML = backdrop._regexView ? `
    <div class="tm2-regex-view">
      <div class="tm2-regex-view-header">
        <button type="button" class="tm2-regex-back" aria-label="返回自定义识别设置" title="返回"><i class="fa-solid fa-chevron-left"></i></button>
        <span class="tm2-rule-title">${escapeHtml(config.name)}</span>
      </div>
      <div class="tm2-rule-section-heading"><span>正则表达式</span>
        <button type="button" class="tm2-info-button tm2-regex-help" title="正则表达式说明" aria-label="正则表达式说明"><i class="fa-solid fa-circle-info"></i></button>
        <div class="tm2-regex-actions">${backdrop._regexEditing ? `
          <button type="button" class="tm2-regex-cancel" title="取消修改" aria-label="取消修改"><i class="fa-solid fa-xmark"></i></button>
          <button type="button" class="tm2-regex-confirm" title="确认修改" aria-label="确认修改"><i class="fa-solid fa-check"></i></button>
        ` : `
          <button type="button" class="tm2-regex-edit" title="编辑正则" aria-label="编辑正则"><i class="fa-solid fa-pen"></i></button>
          <button type="button" class="tm2-regex-reset" title="恢复可视化规则" aria-label="恢复可视化规则"><i class="fa-solid fa-rotate-right"></i></button>
        `}</div>
      </div>
      <textarea id="tm2-regex-input" class="text_pole tm2-recognition-regex" spellcheck="false" aria-label="正则表达式" ${backdrop._regexEditing ? '' : 'readonly'}>${escapeHtml(backdrop._regexEditing ? backdrop._regexDraft : (config.kind === 'regex' ? config.customRegex : recognitionRegexSource(config.blocks)))}</textarea>
      <label class="tm2-recognition-test">测试文件名<input type="text" class="text_pole" data-recognition-test placeholder="输入文件名" value="${escapeHtml(backdrop._recognitionTest || '')}"></label>
      <div class="tm2-recognition-result" aria-live="polite"></div>
    </div>` : `
    <div class="tm2-recognition-options">
      <div style="${custom ? 'display:none' : ''}" class="tm2-recognition-list ${custom ? 'tm2-recognition-inactive' : ''}">${config.blocks.filter(b => b.role !== 'mode').map(b => `
        <div class="tm2-recognition-row ${!b.enabled ? 'tm2-recognition-field-off' : ''}" data-rec-role="${b.role}">
          <span class="tm2-recognition-drag tm2-version-drag" role="button" tabindex="${custom ? '-1' : '0'}" ${custom ? 'aria-disabled="true"' : ''} aria-label="调整${RECOGNITION_LABELS[b.role]}顺序，可拖动或使用上下方向键" title="拖动调整顺序"><i class="fa-solid fa-grip-vertical"></i></span>
          <input type="checkbox" class="tm2-recognition-check" data-recognition="block-enabled" data-role="${b.role}" aria-label="识别${RECOGNITION_LABELS[b.role]}" ${b.enabled ? 'checked' : ''} ${custom || b.role === 'name' ? 'disabled' : ''}>
          <span class="tm2-recognition-name">${RECOGNITION_LABELS[b.role]}${b.role === 'mode' ? '<button type="button" class="tm2-info-button tm2-mode-help" title="日夜识别说明" aria-label="日夜识别说明"><i class="fa-solid fa-circle-info"></i></button>' : ''}</span>
          ${b.role === 'name' ? '<span class="tm2-recognition-anchor">核心主体</span>' : `<div class="tm2-recognition-delimiter">${b.wrapper === 'custom' && backdrop._separatorPickerRole !== b.role ? `<div class="tm2-custom-separator-control"><input type="text" class="text_pole tm2-custom-separator" data-custom-separator="${b.role}" value="${escapeHtml(b.customSeparator || '')}" maxlength="12" placeholder="输入符号" aria-label="${RECOGNITION_LABELS[b.role]}自定义分隔符" ${custom || !b.enabled ? 'disabled' : ''}><button type="button" class="tm2-separator-picker" data-separator-picker="${b.role}" aria-label="更换${RECOGNITION_LABELS[b.role]}分隔方式" title="更换分隔方式" ${custom || !b.enabled ? 'disabled' : ''}><i class="fa-solid fa-chevron-down"></i></button></div>` : `<select class="text_pole" data-recognition="wrapper" data-role="${b.role}" aria-label="${RECOGNITION_LABELS[b.role]}分隔方式" ${custom || !b.enabled ? 'disabled' : ''}>${Object.entries(RECOGNITION_WRAPPERS).map(([value, label]) => `<option value="${escapeHtml(value)}" ${value === b.wrapper ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}</select>`}</div>`}
        </div>`).join('')}</div>
      <div class="tm2-formula-line" style="${custom ? 'display:none' : ''}">
        <div class="tm2-recognition-formula ${custom ? 'tm2-recognition-inactive' : ''}"><span>命名公式</span><span class="tm2-formula-value">${escapeHtml(recognitionFormula(config.blocks))}</span></div>
      </div>
      <label class="tm2-recognition-test tm2-word-test">测试文件名<input type="text" class="text_pole" data-recognition-test placeholder="输入文件名" value="${escapeHtml(backdrop._recognitionTest || '')}"></label>
      <div class="tm2-recognition-result" aria-live="polite"></div>
    </div>`;
  if (!backdrop._regexView) host.insertAdjacentHTML('afterbegin', `<div class="tm2-rule-editor-head"><button type="button" class="tm2-rule-tool" data-rule-action="back" aria-label="返回规则库"><i class="fa-solid fa-chevron-left"></i></button><span class="tm2-rule-title">${escapeHtml(config.name)}</span><button type="button" class="tm2-rule-tool tm2-regex-open" title="高级正则" aria-label="高级正则"><i class="fa-solid fa-code"></i></button></div>`);
  backdrop.querySelector('.tm2-settings-dialog').scrollTop = scroll;
  const refreshTest = () => {
    const out = host.querySelector('.tm2-recognition-result');
    if (!out) return;
    const text = backdrop._recognitionTest || '';
    if (!text.trim()) { out.textContent = ''; return; }
    if (backdrop._regexEditing && !backdrop._regexDraft.trim()) { out.textContent = '正则表达式不能为空'; return; }
    const draft = backdrop._regexEditing ? { ...config, kind: 'regex', customRegex: backdrop._regexDraft } : config;
    const result = parseRecognitionRules(text, { ...getRecognitionConfig(), rules: [{ ...draft, enabled: true }] }, RECOGNITION_COLOR_MAP);
    out.innerHTML = recognitionResultHtml(result);
  };
  host.querySelector('[data-recognition-test]')?.addEventListener('input', e => { backdrop._recognitionTest = e.target.value; refreshTest(); });
  const picker = backdrop._separatorPickerRole && host.querySelector(`select[data-recognition="wrapper"][data-role="${backdrop._separatorPickerRole}"]`);
  picker?.addEventListener('blur', () => {
    setTimeout(() => {
      if (backdrop.isConnected && backdrop._separatorPickerRole === picker.dataset.role) {
        backdrop._separatorPickerRole = null;
        renderRecognitionSettings(backdrop, panel);
      }
    }, 0);
  }, { once: true });
  host.querySelectorAll('[data-custom-separator]').forEach(input => {
    input.addEventListener('input', () => {
      const current = editingRecognitionConfig(backdrop);
      const block = current.blocks.find(b => b.role === input.dataset.customSeparator);
      if (!block) return;
      block.customSeparator = input.value;
      const formula = host.querySelector('.tm2-formula-value');
      if (formula) formula.textContent = recognitionFormula(current.blocks);
      saveSettingsDebounced();
    });
  });
  host.querySelector('#tm2-regex-input')?.addEventListener('input', e => {
    backdrop._regexDraft = e.target.value;
    refreshTest();
  });
  refreshTest();
}

const CONFIG_EXPORT_FORMAT = 'sillytavern-theme-manager';
const CONFIG_EXPORT_VERSION = 1;

async function exportManagerConfiguration() {
  const library = JSON.parse(JSON.stringify(getLibrary()));
  const cache = new Map();
  for (const meta of Object.values(library.themes || {})) {
    const url = meta?.previewUrl;
    if (typeof url !== 'string' || !url.startsWith('/user/images/')) continue;
    if (!cache.has(url)) {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error('有预览图无法读取，请检查图片文件后再导出');
      const blob = await response.blob();
      if (!blob.type.startsWith('image/')) throw new Error('预览图格式无效，无法导出');
      cache.set(url, await blobToDataUrl(blob));
    }
    meta.previewUrl = cache.get(url);
  }
  const data = { format: CONFIG_EXPORT_FORMAT, version: CONFIG_EXPORT_VERSION, exportedAt: new Date().toISOString(), library };
  const objectUrl = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = `主题管理配置-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(anchor);
  anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
  toastr.success('配置已导出');
}

function validateManagerConfiguration(data) {
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!object(data) || data.format !== CONFIG_EXPORT_FORMAT || data.version !== CONFIG_EXPORT_VERSION || !object(data.library) || !object(data.library.designs) || !object(data.library.themes)) throw new Error('不是有效的主题管理配置文件');
  for (const [name, design] of Object.entries(data.library.designs)) {
    if (['__proto__', 'constructor', 'prototype'].includes(name) || !object(design) || typeof design.name !== 'string' || (design.styles !== undefined && (!Array.isArray(design.styles) || design.styles.some(style => typeof style !== 'string'))) || (design.boundScripts !== undefined && (!Array.isArray(design.boundScripts) || design.boundScripts.some(id => typeof id !== 'string')))) throw new Error('配置中的卡片数据格式不正确');
  }
  for (const [name, meta] of Object.entries(data.library.themes)) {
    if (['__proto__', 'constructor', 'prototype'].includes(name) || !object(meta) || (meta.design !== undefined && typeof meta.design !== 'string') || (meta.previewUrl !== undefined && typeof meta.previewUrl !== 'string')) throw new Error('配置中的美化文件数据格式不正确');
    if (meta.design && !Object.hasOwn(data.library.designs, meta.design)) throw new Error('配置中的卡片关联不存在');
  }
  for (const key of ['__proto__', 'constructor', 'prototype']) if (Object.hasOwn(data.library, key)) throw new Error('配置包含不支持的字段');
  return data.library;
}

async function importManagerConfiguration(file, panel, backdrop) {
  let data;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('配置文件不是有效的 JSON'); }
  const incoming = validateManagerConfiguration(data);
  const cardCount = Object.keys(incoming.designs).length;
  const fileCount = Object.keys(incoming.themes).length;
  const previews = Object.values(incoming.themes).filter(meta => meta.previewUrl).length;
  const missing = Object.keys(incoming.themes).filter(name => !state.themesMap[name]).length;
  const lib = getLibrary();
  const before = JSON.stringify(lib);
  const answer = await Popup.show.confirm('导入主题管理配置', `配置包含 ${cardCount} 张卡片、${fileCount} 个美化文件的整理数据和 ${previews} 张预览图。<br>${missing ? `当前酒馆缺少 ${missing} 个对应美化文件，导入后需要另行导入这些文件。<br>` : ''}导入会替换当前插件的整理数据与设置，美化文件本身不会被删除。建议先导出当前配置。`, { okButton: '确认导入', cancelButton: '取消' });
  if (answer !== POPUP_RESULT.AFFIRMATIVE) return;
  let embeddedFallback = 0;
  const cache = new Map();
  for (const meta of Object.values(incoming.themes)) {
    const dataUrl = meta.previewUrl;
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) continue;
    try {
      if (!cache.has(dataUrl)) {
        const response = await fetch(dataUrl);
        const blob = await response.blob();
        const saved = await savePreviewBlob(blob);
        cache.set(dataUrl, saved);
      }
      meta.previewUrl = cache.get(dataUrl);
      meta.previewCompressionVersion = PREVIEW_COMPRESSION_VERSION;
    } catch (error) {
      embeddedFallback++;
      console.warn('[ThemeManager] 导入预览图保存失败，保留内嵌图片', error);
    }
  }
  if (JSON.stringify(getLibrary()) !== before) throw new Error('当前整理数据已变化，请重新导入并确认');
  for (const key of Object.keys(lib)) delete lib[key];
  Object.assign(lib, incoming);
  state.selectedVariantByDesign = {};
  state.selectedVariantByGroup.clear();
  state.checkedDesignKeys.clear();
  state.multiSelectMode = false;
  state.activeSeriesView = null;
  state.page = 1;
  state.filterKey = null;
  state.sortBy = ['name-asc', 'name-desc', 'modified', 'used', 'imported'].includes(lib.view?.sortBy) ? lib.view.sortBy : 'name-asc';
  state.pageSize = [4, 8, 12, 16, 20].includes(lib.view?.pageSize) ? lib.view.pageSize : 8;
  state.librarySnapshot = libraryContentSnapshot(lib);
  saveSettingsDebounced();
  backdrop.remove();
  renderToolbar(panel); renderBodyOnly(panel);
  if (embeddedFallback) toastr.warning(`${embeddedFallback} 张预览图暂存于设置中，刷新后会再次尝试迁移。`);
  else toastr.success('配置已导入');
}

function openSettingsModal(panel, recognitionOnly = false) {
  const lib = getLibrary();
  const backdrop = document.createElement('div');
  backdrop.className = 'tm2-popup-backdrop';
  backdrop.addEventListener('pointerdown', () => backdrop.classList.remove('tm2-keyboard-focus'));
  backdrop.addEventListener('keydown', e => { if (e.key === 'Tab') backdrop.classList.add('tm2-keyboard-focus'); });
  backdrop.innerHTML = `
    <div class="tm2-popup-dialog tm2-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="tm2-settings-title">
      <div class="tm2-settings-header">
        <div class="tm2-settings-title-wrap"><strong id="tm2-settings-title">${recognitionOnly ? '自定义识别整理' : '主题管理设置'}</strong>${recognitionOnly ? '<button type="button" class="tm2-info-button tm2-recognition-help" title="自定义识别整理说明" aria-label="自定义识别整理说明"><i class="fa-solid fa-circle-info"></i></button>' : ''}</div>
        <div class="tm2-settings-header-actions">${recognitionOnly ? '<button type="button" class="menu_button tm2-recognition-run">重新整理</button>' : ''}<button type="button" class="tm2-settings-close" aria-label="关闭设置"><i class="fa-solid fa-xmark"></i></button></div>
      </div>
      ${!recognitionOnly ? `
      <div class="tm2-settings-row">
        <label for="tm2-setting-card-style">卡片样式</label>
        <select id="tm2-setting-card-style" class="text_pole tm2-settings-select" data-setting="cardStyle">
          <option value="panel" ${lib.cardStyle !== 'overlay' ? 'selected' : ''}>信息区</option>
          <option value="overlay" ${lib.cardStyle === 'overlay' ? 'selected' : ''}>透明悬浮</option>
        </select>
      </div>
      <div class="tm2-settings-row">
        <label for="tm2-setting-card-height">卡片高度</label>
        <div class="tm2-height-control">
          <input class="tm2-height-range" type="range" min="180" max="600" step="1" aria-label="调整卡片高度" />
          <input id="tm2-setting-card-height" class="text_pole" type="number" min="180" max="600" step="1" inputmode="numeric" value="${Number.isInteger(lib.cardHeight) && lib.cardHeight >= 180 && lib.cardHeight <= 600 ? lib.cardHeight : ''}" data-setting="cardHeight" aria-label="卡片高度，留空使用默认值" />
          <span>px</span>
          <button type="button" class="tm2-height-reset" title="恢复默认高度" aria-label="恢复默认高度"><i class="fa-solid fa-rotate-right"></i></button>
        </div>
      </div>
      <div class="tm2-settings-row">
        <label for="tm2-setting-follow">日夜版本跟随系统</label>
        <label class="tm2-setting-switch" aria-label="日夜版本跟随系统">
          <input id="tm2-setting-follow" type="checkbox" role="switch" data-setting="followSystem" ${lib.followSystem ? 'checked' : ''} />
          <span class="tm2-setting-track" aria-hidden="true"></span>
        </label>
      </div>
      <div class="tm2-settings-row">
        <div class="tm2-settings-label">
          <label for="tm2-setting-device-switch">双端版本自动切换</label>
          <button type="button" class="tm2-info-button tm2-device-help" aria-label="双端自动切换说明" title="双端自动切换说明"><i class="fa-solid fa-circle-info"></i></button>
        </div>
        <select id="tm2-setting-device-switch" class="text_pole tm2-settings-select" data-setting="deviceSwitchMode">
          <option value="viewport" ${getDeviceSwitchMode() === 'viewport' ? 'selected' : ''}>按窗口宽度</option>
          <option value="device" ${getDeviceSwitchMode() === 'device' ? 'selected' : ''}>按设备类型</option>
          <option value="off" ${getDeviceSwitchMode() === 'off' ? 'selected' : ''}>关闭</option>
        </select>
      </div>
      <div class="tm2-settings-row">
        <label for="tm2-setting-pin-current">正在应用的美化置顶</label>
        <label class="tm2-setting-switch" aria-label="正在应用的美化置顶">
          <input id="tm2-setting-pin-current" type="checkbox" role="switch" data-setting="pinCurrentTheme" ${lib.pinCurrentTheme ? 'checked' : ''} />
          <span class="tm2-setting-track" aria-hidden="true"></span>
        </label>
      </div>
      <div class="tm2-settings-row">
        <label for="tm2-setting-confirm-apply">切换主题前确认（防误触）</label>
        <label class="tm2-setting-switch" aria-label="切换主题前确认（防误触）">
          <input id="tm2-setting-confirm-apply" type="checkbox" role="switch" data-setting="confirmBeforeApply" ${lib.confirmBeforeApply ? 'checked' : ''} />
          <span class="tm2-setting-track" aria-hidden="true"></span>
        </label>
      </div>
      <div class="tm2-settings-row">
        <div class="tm2-settings-label">
          <label for="tm2-setting-apply">切换颜色/版本和日夜时直接应用</label>
          <button type="button" class="tm2-info-button tm2-settings-help" aria-label="版本切换说明" title="版本切换说明"><i class="fa-solid fa-circle-info"></i></button>
        </div>
        <label class="tm2-setting-switch" aria-label="切换颜色/版本和日夜时直接应用">
          <input id="tm2-setting-apply" type="checkbox" role="switch" data-setting="applyOnVariantSelect" ${lib.applyOnVariantSelect !== false ? 'checked' : ''} />
          <span class="tm2-setting-track" aria-hidden="true"></span>
        </label>
      </div>
      <div class="tm2-settings-row">
        <div class="tm2-settings-label">
          <label for="tm2-setting-aggressive">更激进的基础识别规则</label>
          <button type="button" class="tm2-info-button tm2-basic-recognition-help" aria-label="基础识别规则说明" title="基础识别规则说明"><i class="fa-solid fa-circle-info"></i></button>
        </div>
        <label class="tm2-setting-switch" aria-label="更激进的基础识别规则"><input id="tm2-setting-aggressive" type="checkbox" role="switch" data-setting="aggressiveBasicRecognition" ${lib.aggressiveBasicRecognition ? 'checked' : ''}><span class="tm2-setting-track"></span></label>
      </div>
      <div class="tm2-settings-row">
        <label for="tm2-setting-recognition">启用自定义识别整理</label>
        <label class="tm2-setting-switch" aria-label="启用自定义识别整理"><input id="tm2-setting-recognition" type="checkbox" role="switch" data-recognition="enabled" ${editingRecognitionConfig(backdrop).enabled ? 'checked' : ''}><span class="tm2-setting-track"></span></label>
      </div>
      <div class="tm2-settings-row">
        <label for="tm2-setting-random-roll">启用主题随机 Roll</label>
        <label class="tm2-setting-switch" aria-label="启用主题随机 Roll"><input id="tm2-setting-random-roll" type="checkbox" role="switch" data-setting="randomRollEnabled" ${getRollConfig().enabled ? 'checked' : ''}><span class="tm2-setting-track"></span></label>
      </div>
      <div class="tm2-settings-config-actions">
        <button type="button" class="menu_button tm2-config-import"><i class="fa-solid fa-file-import"></i> 导入配置</button>
        <button type="button" class="menu_button tm2-config-export"><i class="fa-solid fa-file-export"></i> 导出配置</button>
      </div>
      ` : `<div class="tm2-recognition-host"></div>`}
    </div>`;
  document.body.appendChild(backdrop);
  if (recognitionOnly) renderRecognitionSettings(backdrop, panel);
  const heightRange = backdrop.querySelector('.tm2-height-range');
  const heightNumber = backdrop.querySelector('#tm2-setting-card-height');
  const updateHeightRange = () => {
    const defaultHeight = 245;
    const value = lib.cardHeight || defaultHeight;
    if (heightRange) heightRange.value = value;
    if (heightNumber) heightNumber.value = value;
  };
  updateHeightRange();
  heightRange?.addEventListener('input', () => {
    lib.cardHeight = Number(heightRange.value);
    heightNumber.value = lib.cardHeight;
    panel.querySelector('.tm2-shelf-grid')?.style.setProperty('--tm2-card-height', `${lib.cardHeight}px`);
    saveSettingsDebounced();
  });
  for (const type of ['mousedown', 'touchstart']) {
    backdrop.addEventListener(type, event => event.stopPropagation(), { passive: true });
  }
  let recognitionDrag = null;
  const moveRecognition = (role, index) => {
    const config = editingRecognitionConfig(backdrop);
    const from = config.blocks.findIndex(b => b.role === role);
    if (from < 0 || index < 0 || index >= config.blocks.length) return;
    const [item] = config.blocks.splice(from, 1);
    config.blocks.splice(index, 0, item);
    saveSettingsDebounced();
    renderRecognitionSettings(backdrop, panel);
  };
  const updateRecognitionDrag = drag => {
    if (!drag.active) return;
    const list = backdrop.querySelector('.tm2-recognition-list');
    if (!list?.isConnected) return;
    const bounds = list.getBoundingClientRect();
    drag.ghost.style.transform = `translate3d(${drag.left}px, ${drag.y - drag.offsetY}px, 0)`;
    if (drag.x < bounds.left - 80 || drag.x > bounds.right + 80) { drag.indicator.hidden = true; drag.index = null; return; }
    const rows = [...list.querySelectorAll('.tm2-recognition-row')].filter(row => row !== drag.source);
    drag.index = rows.findIndex(row => drag.y < row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2);
    if (drag.index < 0) drag.index = rows.length;
    drag.indicator.hidden = false;
    list.insertBefore(drag.indicator, rows[drag.index] || null);
  };
  const finishRecognitionDrag = (cancelled = false) => {
    const drag = recognitionDrag;
    if (!drag) return;
    recognitionDrag = null;
    if (drag.frame) cancelAnimationFrame(drag.frame);
    drag.ghost?.remove(); drag.indicator?.remove();
    drag.source.classList.remove('tm2-version-drag-source');
    if (!cancelled && drag.active && drag.index !== null) moveRecognition(drag.role, drag.index);
  };
  const scrollRecognitionDrag = drag => {
    if (recognitionDrag !== drag || !drag.active) return;
    const dialog = backdrop.querySelector('.tm2-settings-dialog');
    const bounds = dialog.getBoundingClientRect();
    const edge = 44;
    if (drag.y < bounds.top + edge) dialog.scrollTop -= Math.min(14, Math.max(2, (bounds.top + edge - drag.y) / 3));
    else if (drag.y > bounds.bottom - edge) dialog.scrollTop += Math.min(14, Math.max(2, (drag.y - bounds.bottom + edge) / 3));
    updateRecognitionDrag(drag);
    drag.frame = requestAnimationFrame(() => scrollRecognitionDrag(drag));
  };
  backdrop.addEventListener('pointerdown', event => {
    const handle = event.target.closest('.tm2-recognition-drag');
    if (!handle || handle.getAttribute('aria-disabled') === 'true' || event.button !== 0 || recognitionDrag) return;
    const row = handle.closest('.tm2-recognition-row');
    const bounds = row.getBoundingClientRect();
    recognitionDrag = { role: row.dataset.recRole, source: row, pointerId: event.pointerId,
      startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY,
      left: bounds.left, offsetY: event.clientY - bounds.top, width: bounds.width, active: false, index: null };
    handle.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  backdrop.addEventListener('pointermove', event => {
    const drag = recognitionDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    drag.x = event.clientX; drag.y = event.clientY;
    if (!drag.active && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) >= 4) {
      drag.active = true;
      drag.source.classList.add('tm2-version-drag-source');
      drag.ghost = drag.source.cloneNode(true);
      drag.ghost.classList.remove('tm2-version-drag-source');
      drag.ghost.classList.add('tm2-version-drag-ghost');
      drag.ghost.style.width = `${drag.width}px`;
      drag.ghost.setAttribute('aria-hidden', 'true');
      document.body.appendChild(drag.ghost);
      drag.indicator = document.createElement('div');
      drag.indicator.className = 'tm2-version-drag-indicator';
      navigator.vibrate?.(10);
      scrollRecognitionDrag(drag);
    }
    if (drag.active) { event.preventDefault(); updateRecognitionDrag(drag); }
  });
  backdrop.addEventListener('pointerup', event => { if (recognitionDrag?.pointerId === event.pointerId) finishRecognitionDrag(); });
  backdrop.addEventListener('pointercancel', event => { if (recognitionDrag?.pointerId === event.pointerId) finishRecognitionDrag(true); });
  backdrop.addEventListener('keydown', event => {
    if (event.key === 'Escape' && recognitionDrag) { event.preventDefault(); event.stopImmediatePropagation(); finishRecognitionDrag(true); return; }
    const handle = event.target.closest('.tm2-recognition-drag');
    if (!handle || handle.getAttribute('aria-disabled') === 'true' || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const config = editingRecognitionConfig(backdrop);
    const role = handle.closest('.tm2-recognition-row').dataset.recRole;
    const index = config.blocks.findIndex(b => b.role === role);
    const next = index + (event.key === 'ArrowUp' ? -1 : 1);
    if (next < 0 || next >= config.blocks.length) return;
    event.preventDefault();
    moveRecognition(role, next);
    backdrop.querySelector(`[data-rec-role="${role}"] .tm2-recognition-drag`)?.focus();
  });
  backdrop.addEventListener('change', event => {
    const root = getRecognitionConfig();
    const target = event.target;
    if (target.matches('[data-rule-toggle]')) root.rules.find(r => r.id === target.dataset.ruleToggle).enabled = target.checked;
    else if (target.matches('[data-word-row-enabled]')) (root.wordFieldEnabled ||= {})[target.dataset.wordRowEnabled] = target.checked;
    else if (target.matches('[data-word-field]')) {
      const role = target.dataset.wordField;
      if (target.value !== role && root.wordMappings.some(m => m.role === target.value)) return;
      root.wordMappings.filter(m => m.role === role).forEach(m => { m.role = target.value; if (target.value !== 'mode') { delete m.builtinMode; delete m.aliases; } });
      (root.wordFieldEnabled ||= {})[target.value] = root.wordFieldEnabled[role] !== false;
      if (target.value !== role) delete root.wordFieldEnabled[role];
      if (backdrop._wordDrafts?.[role]) { backdrop._wordDrafts[target.value] = backdrop._wordDrafts[role]; delete backdrop._wordDrafts[role]; }
    }
    else return;
    saveSettingsDebounced();
    renderRecognitionSettings(backdrop, panel);
  });
  backdrop.addEventListener('click', async event => {
    const button = event.target.closest('[data-rule-action], [data-open-rule], [data-rename-rule], [data-delete-rule], [data-word-remove], [data-word-toggle], [data-word-field-remove], [data-word-entry-open]');
    if (!button) return;
    event.stopImmediatePropagation();
    const root = getRecognitionConfig();
    const action = button.dataset.ruleAction;
    if (button.dataset.wordEntryOpen) {
      backdrop._wordEntryRole = button.dataset.wordEntryOpen;
      renderRecognitionSettings(backdrop, panel);
      backdrop.querySelector(`[data-word-entry="${backdrop._wordEntryRole}"]`)?.focus();
      return;
    }
    if (button.dataset.openRule) { backdrop._ruleId = button.dataset.openRule; backdrop._regexEditing = false; backdrop._regexView = editingRecognitionConfig(backdrop).kind === 'regex'; }
    else if (button.dataset.renameRule) {
      const rule = root.rules.find(r => r.id === button.dataset.renameRule);
      if (!rule) return;
      if (isMobileViewport()) {
        const next = await openRenamePrompt({ title: '修改规则名称', value: rule.name, placeholder: '输入规则名称' });
        if (next === null) return;
        const name = next.trim();
        if (!name) { toastr.warning('请输入规则名称'); return; }
        rule.name = name;
        saveSettingsDebounced();
        renderRecognitionSettings(backdrop, panel);
        return;
      }
      backdrop._renameRuleId = rule.id; backdrop._renameRuleDraft = rule.name;
      renderRecognitionSettings(backdrop, panel);
      const input = backdrop.querySelector('[data-rule-rename-input]');
      input?.focus(); input?.select();
      return;
    }
    else if (action === 'confirm-rule-rename') {
      const rule = root.rules.find(r => r.id === backdrop._renameRuleId);
      const name = (backdrop._renameRuleDraft || '').trim();
      if (!rule) return;
      if (!name) { toastr.warning('请输入规则名称'); backdrop.querySelector('[data-rule-rename-input]')?.focus(); return; }
      rule.name = name; backdrop._renameRuleId = null; backdrop._renameRuleDraft = '';
    }
    else if (action === 'cancel-rule-rename') { backdrop._renameRuleId = null; backdrop._renameRuleDraft = ''; }
    else if (button.dataset.deleteRule) {
      const rule = root.rules.find(r => r.id === button.dataset.deleteRule);
      if (await Popup.show.confirm('删除规则', `删除「${escapeHtml(rule.name)}」？已整理的数据会保留。`) !== POPUP_RESULT.AFFIRMATIVE) return;
      root.rules = root.rules.filter(r => r !== rule);
    } else if (button.dataset.wordRemove !== undefined) {
      const [removed] = root.wordMappings.splice(Number(button.dataset.wordRemove), 1);
      if (removed && !root.wordMappings.some(m => m.role === removed.role)) root.wordMappings.push({ role:removed.role, word:'', enabled:true });
    } else if (button.dataset.wordToggle !== undefined) {
      const mapping = root.wordMappings[Number(button.dataset.wordToggle)];
      mapping.enabled = mapping.enabled === false;
    } else if (button.dataset.wordFieldRemove) {
      const role = button.dataset.wordFieldRemove;
      root.wordMappings = root.wordMappings.filter(m => m.role !== role);
      if (root.wordFieldEnabled) delete root.wordFieldEnabled[role];
      if (backdrop._wordDrafts) delete backdrop._wordDrafts[role];
    }
    else if (action === 'back') { backdrop._ruleId = null; backdrop._regexView = false; backdrop._regexEditing = false; }
    else if (action === 'create') {
      const rule = { id: 'r_' + Math.random().toString(36).slice(2,10), name: '新识别规则', enabled: false, kind: 'format', blocks: normalizeBlocks(), mappings: [], customRegex: '' };
      root.rules.push(rule); backdrop._ruleId = rule.id; backdrop._regexView = false;
    }
    else if (action === 'add-word') {
      const role = ['note', ...Object.keys(RECOGNITION_LABELS)].find(role => !['name', 'mode', 'device'].includes(role) && !root.wordMappings.some(m => m.role === role));
      if (role) root.wordMappings.push({ word:'', role, enabled:true });
    }
    else if (action === 'rules-help') { Popup.show.text('规则如何配合', '命名规则负责拆分文件名，可使用排序与分隔符，或直接编写正则。多条命名规则解释不一致时会跳过文件。确定命名结果后，再应用通用词语映射；映射只从美化名移出捕获词，不覆盖已经识别出的不同作者、系列等信息。没有启用的命名规则时，以完整文件名作为美化名，再应用词语映射。新规则默认关闭，测试后可启用。'); return; }
    saveSettingsDebounced(); renderRecognitionSettings(backdrop, panel);
  });
  backdrop.addEventListener('click', event => {
    event.stopPropagation();
    if (event.target === backdrop || event.target.closest('.tm2-settings-close')) { finishRecognitionDrag(true); backdrop.remove(); }
    else if (event.target.closest('[data-separator-picker]')) {
      const role = event.target.closest('[data-separator-picker]').dataset.separatorPicker;
      backdrop._separatorPickerRole = role;
      renderRecognitionSettings(backdrop, panel);
      const select = backdrop.querySelector(`select[data-recognition="wrapper"][data-role="${role}"]`);
      select?.focus();
      try { select?.showPicker?.(); } catch { /* The focused select remains usable. */ }
    }
    else if (event.target.closest('.tm2-config-export')) {
      const button = event.target.closest('.tm2-config-export');
      if (button.disabled) return;
      button.disabled = true;
      exportManagerConfiguration().catch(error => toastr.error(error.message || '配置导出失败')).finally(() => { button.disabled = false; });
    } else if (event.target.closest('.tm2-config-import')) {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = '.json,application/json'; input.hidden = true;
      backdrop.appendChild(input);
      input.addEventListener('change', async () => {
        try { if (input.files?.[0]) await importManagerConfiguration(input.files[0], panel, backdrop); }
        catch (error) { toastr.error(error.message || '配置导入失败'); }
        finally { input.remove(); }
      }, { once: true });
      input.click();
    }
    else if (event.target.closest('.tm2-recognition-run')) previewAndReorganize(panel, backdrop);
    else if (event.target.closest('.tm2-recognition-help')) Popup.show.text('自定义识别整理', '双击魔法棒：按当前规则整理未归属卡片的文件。重新整理：预览并重新识别所有文件，确认后应用；无法识别或存在冲突的文件保留原状。关闭功能不会删除识别规则。');
    else if (event.target.closest('.tm2-regex-open')) { backdrop._regexView = true; renderRecognitionSettings(backdrop, panel); }
    else if (event.target.closest('.tm2-regex-back')) { backdrop._regexView = false; backdrop._regexEditing = false; if (editingRecognitionConfig(backdrop).kind === 'regex') backdrop._ruleId = null; renderRecognitionSettings(backdrop, panel); }
    else if (event.target.closest('.tm2-mode-help')) {
      Popup.show.text('日夜识别', '这是一条固定的内置映射，只能开关。自动将文件名任意位置的独立日夜词段归为日间、夜间或自动适配，不需要配置排序或分隔符。日间：日、日间、白天、昼、亮、亮色、浅、浅色、白昼、day、light；夜间：夜、夜间、夜晚、晚、暗、暗色、深、深色、黑夜、night、dark；自动适配：日夜自动、日/夜、日夜自适应、自动日夜、日夜切换、日夜随系统、auto。自动适配表示 CSS 自己响应系统明暗，不会在日间/夜间文件间切换。英文不区分大小写，按独立词段匹配，避免误识别款名。未捕获到则日夜不限，同时出现冲突词语会提示冲突。');
    }
    else if (event.target.closest('.tm2-device-word-help')) {
      Popup.show.text('双端识别', '这是一条固定的内置映射，只能开关。自动识别文件名任意位置的独立双端词段（PC端、电脑端、桌面端、PC、电脑、桌面、desktop；移动端、手机端、PE端、移动、手机、PE、mobile、phone）。同款同版本同时识别到 PC 与移动端时，会自动配对为同一个双端自适应版本。');
    }
    else if (event.target.closest('.tm2-device-help')) {
      Popup.show.text('双端版本自动切换', '当一个版本绑定了 PC 端与移动端两个文件时，卡片上仍只显示为一个版本，插件会根据当前环境无感切换对应文件。<br><br>按窗口宽度：与酒馆自带的 1000px 移动端断点保持一致，窗口缩放或换设备打开都会自动切换。<br>按设备类型：按触屏/移动设备类型判定，电脑窄窗口仍保留 PC 版。<br>关闭：停用自动切换。');
    }
    else if (event.target.closest('.tm2-word-help')) {
      Popup.show.text('词语映射', '每行选择一个字段，点击右侧的小加号输入词语，按回车或离开输入框生成标签；多个词可用逗号分隔。加号添加尚未使用的字段。点击标签可停用或启用词语，叉号删除。每行开关只控制该字段的词语映射，关闭会保留词语和单个标签的停用状态。日/夜为内置规则，只能开关，支持的词语可点击该行的信息按钮查看；“自动”表示 CSS 自己适配系统明暗。通用映射作用于所有命名规则，按原文精确查找任意位置的词语；捕获词若位于美化名中，会移入对应字段并清理残留分隔符。风格和备注可收集多个词，作者、系列、颜色/款式和日夜等字段若得到不同信息，会提示冲突并跳过。');
    }
    else if (event.target.closest('.tm2-regex-help')) {
      Popup.show.text('正则表达式', '使用命名分组 name（美化名）、series（系列）、author（作者）、variant（颜色或款式）、mode（日夜）、style（风格标签）和 note（备注）。name 为必填。初始表达式来自分隔与排序。确认手动正则会取代这条命名规则的排序配置，通用词语映射仍在解析后应用。恢复按钮可回到排序配置。');
    } else if (event.target.closest('.tm2-regex-edit')) {
      backdrop._regexEditing = true;
      backdrop._regexDraft = (editingRecognitionConfig(backdrop).kind === 'regex' ? editingRecognitionConfig(backdrop).customRegex : recognitionRegexSource(editingRecognitionConfig(backdrop).blocks));
      renderRecognitionSettings(backdrop, panel);
      backdrop.querySelector('#tm2-regex-input')?.focus();
    } else if (event.target.closest('.tm2-regex-cancel')) {
      backdrop._regexEditing = false;
      renderRecognitionSettings(backdrop, panel);
    } else if (event.target.closest('.tm2-regex-confirm')) {
      const draft = (backdrop._regexDraft || '').trim();
      try {
        if (!draft) throw new Error('正则表达式不能为空');
        new RegExp(draft, 'u');
        if (!draft.includes('(?<name>')) throw new Error('正则须包含命名分组 (?<name>...)');
      } catch (error) { toastr.warning(error.message); return; }
      const config = editingRecognitionConfig(backdrop);
      if (config.kind !== 'regex') config.visualKind = config.kind;
      config.kind = 'regex';
      config.customRegex = draft;
      backdrop._regexEditing = false;
      saveSettingsDebounced(); renderRecognitionSettings(backdrop, panel);
    } else if (event.target.closest('.tm2-regex-reset')) {
      const rule = editingRecognitionConfig(backdrop);
      rule.kind = 'format';
      backdrop._regexEditing = false; backdrop._regexView = false;
      saveSettingsDebounced(); renderRecognitionSettings(backdrop, panel);
    }
    else if (event.target.closest('.tm2-height-reset')) {
      delete lib.cardHeight;
      heightNumber.value = '';
      panel.querySelector('.tm2-shelf-grid')?.style.removeProperty('--tm2-card-height');
      updateHeightRange();
      saveSettingsDebounced();
    } else if (event.target.closest('.tm2-basic-recognition-help')) {
      Popup.show.text('基础识别规则', '默认只将基础规则提取出的完整款名相同的未整理文件归为一张卡片。开启后，如果多个不同名称中有唯一相同的完整名称段，也会暂时归为一张卡片，例如「星空-圆形」和「方形-星空」归为「星空」。如果有多个可能的共同名称则保持独立。这个规则无法判断作者、系列或原版与二改，可能把不同作品放在一起；已整理和手动拆分的卡片不会按激进规则重新分组。');
    } else if (event.target.closest('.tm2-settings-help')) {
      Popup.show.text('版本切换', '关闭后，切换颜色/版本或日夜仅预览对应版本；点击卡片应用美化。');
    }
  });
  backdrop.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); backdrop.remove(); }
  });
  backdrop.addEventListener('change', event => {
    const rec = event.target.dataset.recognition;
    if (rec) {
      const config = ['enabled', 'autoMapStandardColors', 'autoRecognizeOnImport'].includes(rec) ? getRecognitionConfig() : editingRecognitionConfig(backdrop);
      if (rec === 'block-enabled' || rec === 'wrapper') {
        const block = config.blocks.find(b => b.role === event.target.dataset.role);
        if (block && block.role !== 'name') {
          if (rec === 'block-enabled') block.enabled = event.target.checked;
          else if (RECOGNITION_WRAPPERS[event.target.value]) block.wrapper = event.target.value;
        }
      } else if (['enabled', 'autoMapStandardColors', 'autoRecognizeOnImport'].includes(rec)) config[rec] = event.target.checked;
      const customRole = rec === 'wrapper' && event.target.value === 'custom' ? event.target.dataset.role : null;
      if (rec === 'wrapper') backdrop._separatorPickerRole = null;
      saveSettingsDebounced(); if (recognitionOnly) renderRecognitionSettings(backdrop, panel); renderToolbar(panel);
      if (customRole) backdrop.querySelector(`[data-custom-separator="${customRole}"]`)?.focus();
      return;
    }
    const setting = event.target.dataset.setting;
    if (setting === 'pinCurrentTheme') {
      lib.pinCurrentTheme = event.target.checked;
      if (lib.pinCurrentTheme) state.page = 1;
      saveSettingsDebounced();
      renderBodyOnly(panel);
      return;
    }
    if (setting === 'aggressiveBasicRecognition') {
      lib.aggressiveBasicRecognition = event.target.checked;
      saveSettingsDebounced();
      renderToolbar(panel);
      renderBodyOnly(panel);
      return;
    }
    if (setting === 'confirmBeforeApply') {
      lib.confirmBeforeApply = event.target.checked;
      saveSettingsDebounced();
      return;
    }
    if (setting === 'randomRollEnabled') {
      saveRollConfig({ enabled: event.target.checked });
      renderToolbar(panel);
      return;
    }
    if (setting === 'cardHeight') {
      const value = event.target.value.trim();
      if (!value) delete lib.cardHeight;
      else {
        const height = Number(value);
        if (!Number.isFinite(height)) return;
        lib.cardHeight = Math.min(600, Math.max(180, Math.round(height)));
        event.target.value = lib.cardHeight;
      }
      saveSettingsDebounced();
      renderBodyOnly(panel);
      updateHeightRange();
      return;
    }
    if (setting === 'cardStyle') {
      lib.cardStyle = event.target.value === 'overlay' ? 'overlay' : 'panel';
      saveSettingsDebounced();
      renderBodyOnly(panel);
      return;
    }
    if (setting === 'deviceSwitchMode') {
      lib.deviceSwitchMode = ['viewport', 'device', 'off'].includes(event.target.value) ? event.target.value : 'viewport';
      saveSettingsDebounced();
      applyDeviceMatchedTheme(panel, true);
      renderBodyOnly(panel);
      return;
    }
    if (!['followSystem', 'applyOnVariantSelect'].includes(setting)) return;
    lib[setting] = event.target.checked;
    saveSettingsDebounced();
    if (setting === 'followSystem' && lib.followSystem && typeof window.matchMedia === 'function') {
      applySystemColorMode(panel, currentAppearanceIsDark());
      const appliedFile = document.getElementById('themes')?.value;
      const appliedCard = buildDesignCards().find(card => card.variants.some(variant => variantMatchesFile(variant, appliedFile)));
      if (appliedCard) {
        state.selectedVariantByDesign[appliedCard.designId] = appliedFile;
        rememberGroupVariant(appliedCard, appliedCard.variants.find(variant => variantMatchesFile(variant, appliedFile)));
      }
    }
    if (setting === 'followSystem') renderBodyOnly(panel);
  });
  backdrop.querySelector('.tm2-settings-close').focus();
}

function openOrganizeModal(mode, targetFiles, targetDesignIds, allCards, panel) {
  const lib = getLibrary();
  const singleFile = targetFiles[0] || '';
  const singleMeta = lib.themes[singleFile] || {};
  const fb = parseFilenameFallback(singleFile);

  const currentCardDesignId = (singleMeta.design && lib.designs[singleMeta.design]) ? singleMeta.design : null;
  const existingDesign = currentCardDesignId ? lib.designs[currentCardDesignId] : null;

  const originalCard = allCards.find(card => cardAllFiles(card).includes(singleFile));
  let cardVariantFiles = originalCard ? cardAllFiles(originalCard) : [...targetFiles];
  if (cardVariantFiles.length === 0) cardVariantFiles = [singleFile];
  const originalCardFiles = [...cardVariantFiles];

  const variantSettings = Object.create(null);
  Object.keys(state.themesMap).forEach(f => {
    const m = lib.themes[f] || {};
    const col = m.color || '';
    const hex = m.colorHex || COLOR_PALETTE_MAP[col] || themeAccentColor(state.themesMap[f]);
    variantSettings[f] = {
      color: col || hex,
      colorHex: hex,
      colorTransparent: Boolean(m.colorTransparent),
      previewUrl: m.previewUrl,
      originalPreviewUrl: m.previewUrl,
      previewCompressionVersion: m.previewCompressionVersion,
      boundBackground: m.boundBackground,
      boundBackgroundCustom: m.boundBackgroundCustom,
      label: m.label || '',
      mode: m.mode !== undefined ? m.mode : '',
      device: ['desktop', 'mobile'].includes(m.device) ? m.device : '',
    };
  });

  const allAuthors = Array.from(new Set(allCards.map(c => c.author).filter(a => a && !['未整理', '未署名'].includes(a))));
  const allSeries = Array.from(new Set(allCards.map(c => c.series).filter(Boolean)));
  const stylePoolSet = new Set(allCards.flatMap(c => c.styles).filter(Boolean));
  let stylePool = Array.from(stylePoolSet);

  let cardName = existingDesign?.name || fb.designName || singleFile;
  let authorInput = existingDesign?.author && !['未整理', '未署名'].includes(existingDesign.author) ? existingDesign.author : '';
  let seriesInput = existingDesign?.series || '';
  let noteInput = typeof existingDesign?.note === 'string' ? existingDesign.note : '';
  let selectedStyles = [...(originalCard?.styles || [])];
  let boundScripts = Array.isArray(existingDesign?.boundScripts) ? [...existingDesign.boundScripts] : [];
  let activeOrganizeTab = 'basic';
  let showScriptDrawer = false;
  let scriptSearch = '';
  let scriptFolderView = null;
  let showAddDrawer = false;
  let addFileSearch = '';
  let bgClickTimer = null;
  let lastBgClickFile = null;
  let lastBgClickAt = 0;

  function versionDisplayGroups() {
    const buckets = new Map();
    for (const fileName of cardVariantFiles) {
      const vs = variantSettings[fileName];
      if (!vs) continue;
      const key = JSON.stringify([variantGroupKey(vs), vs.mode || '']);
      if (!buckets.has(key)) buckets.set(key, { desktop: [], mobile: [], universal: [] });
      const dev = vs.device === 'desktop' || vs.device === 'mobile' ? vs.device : 'universal';
      buckets.get(key)[dev].push(fileName);
    }
    const consumed = new Set();
    const groups = [];
    for (const fileName of cardVariantFiles) {
      if (consumed.has(fileName) || !variantSettings[fileName]) continue;
      const vs = variantSettings[fileName];
      const key = JSON.stringify([variantGroupKey(vs), vs.mode || '']);
      const bucket = buckets.get(key);
      if (bucket && bucket.desktop.length === 1 && bucket.mobile.length === 1 && bucket.universal.length === 0) {
        const desktopFile = bucket.desktop[0];
        const mobileFile = bucket.mobile[0];
        consumed.add(desktopFile);
        consumed.add(mobileFile);
        groups.push({ paired: true, files: [desktopFile, mobileFile] });
      } else {
        consumed.add(fileName);
        groups.push({ paired: false, files: [fileName] });
      }
    }
    return groups;
  }

  function moveVersionRow(file, index) {
    const ordered = versionDisplayGroups().flatMap(g => g.files);
    const from = ordered.indexOf(file);
    if (from < 0) return;
    ordered.splice(from, 1);
    ordered.splice(index, 0, file);
    cardVariantFiles = ordered;
    renderModal();
  }

  let editingVersion = null;
  let editingVersionName = '';
  let removingVersion = false;

  let batchAuthor = '';
  let batchSeries = '';
  let batchStyleAction = 'append';
  let batchSelectedStyles = [];

  const backdrop = document.createElement('div');
  backdrop.className = 'tm2-popup-backdrop';
  backdrop.addEventListener('pointerdown', e => {
    backdrop.classList.remove('tm2-keyboard-focus');
    backdrop.querySelectorAll('.tm2-version-menu[open]').forEach(menu => {
      if (!menu.contains(e.target)) menu.open = false;
    });
  });
  backdrop.addEventListener('keydown', e => {
    if (e.key === 'Tab') backdrop.classList.add('tm2-keyboard-focus');
    if (e.key === 'Escape') backdrop.querySelectorAll('.tm2-version-menu[open]').forEach(menu => { menu.open = false; });
  });
  document.body.appendChild(backdrop);
  for (const type of ['mousedown', 'touchstart']) {
    backdrop.addEventListener(type, event => event.stopPropagation(), { passive: true });
  }

  let draggedVersion = null;

  function updateVersionDrag(drag) {
    if (!drag.active) return;
    const list = backdrop.querySelector('.tm2-version-list');
    if (!list?.isConnected) return;
    const bounds = list.getBoundingClientRect();
    const rows = Array.from(list.querySelectorAll('.tm2-version-row')).filter(row => row !== drag.source);
    drag.ghost.style.transform = `translate3d(${drag.startLeft}px, ${drag.y - drag.offsetY}px, 0)`;
    if (drag.x < bounds.left - 80 || drag.x > bounds.right + 80) {
      drag.indicator.hidden = true;
      drag.index = null;
      return;
    }
    drag.indicator.hidden = false;
    const index = rows.findIndex(row => drag.y < row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2);
    drag.index = index < 0 ? rows.length : index;
    const targetRow = rows[drag.index] || null;
    if (targetRow && targetRow.parentNode) targetRow.parentNode.insertBefore(drag.indicator, targetRow);
    else list.appendChild(drag.indicator);
  }

  function scrollVersionDrag(drag) {
    if (draggedVersion !== drag || !drag.active) return;
    const list = backdrop.querySelector('.tm2-version-list');
    if (!list) return;
    const bounds = list.getBoundingClientRect();
    const edge = Math.min(44, bounds.height / 3);
    let delta = 0;
    if (drag.y < bounds.top + edge) delta = -Math.min(14, Math.max(2, (bounds.top + edge - drag.y) / 3));
    else if (drag.y > bounds.bottom - edge) delta = Math.min(14, Math.max(2, (drag.y - bounds.bottom + edge) / 3));
    if (delta) { list.scrollTop += delta; updateVersionDrag(drag); }
    drag.frame = requestAnimationFrame(() => scrollVersionDrag(drag));
  }

  function finishVersionDrag(cancelled = false) {
    const drag = draggedVersion;
    if (!drag) return;
    draggedVersion = null;
    if (drag.frame) cancelAnimationFrame(drag.frame);
    drag.ghost?.remove();
    drag.indicator?.remove();
    drag.source?.classList.remove('tm2-version-drag-source');
    if (cancelled || !drag.active) return;
    if (drag.index !== null) moveVersionRow(drag.file, drag.index);
  }

  backdrop.addEventListener('pointerdown', e => {
    const handle = e.target.closest('.tm2-version-drag');
    if (!handle || e.button !== 0 || draggedVersion) return;
    const row = handle.closest('.tm2-version-row');
    if (!row) return;
    const bounds = row.getBoundingClientRect();
    draggedVersion = { file: row.getAttribute('data-version-file'), source: row, pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, startLeft: bounds.left,
      offsetY: e.clientY - bounds.top, width: bounds.width, active: false, index: null };
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  backdrop.addEventListener('pointermove', e => {
    const drag = draggedVersion;
    if (!drag || drag.pointerId !== e.pointerId) return;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.active && Math.hypot(drag.x - drag.startX, drag.y - drag.startY) >= 4) {
      drag.active = true;
      drag.source.classList.add('tm2-version-drag-source');
      drag.ghost = drag.source.cloneNode(true);
      drag.ghost.classList.remove('tm2-version-drag-source');
      drag.ghost.classList.add('tm2-version-drag-ghost');
      drag.ghost.style.width = `${drag.width}px`;
      drag.ghost.setAttribute('aria-hidden', 'true');
      document.body.appendChild(drag.ghost);
      drag.indicator = document.createElement('div');
      drag.indicator.className = 'tm2-version-drag-indicator';
      navigator.vibrate?.(10);
      scrollVersionDrag(drag);
    }
    if (drag.active) { e.preventDefault(); updateVersionDrag(drag); }
  });
  backdrop.addEventListener('pointerup', e => {
    if (draggedVersion?.pointerId === e.pointerId) finishVersionDrag();
  });
  backdrop.addEventListener('pointercancel', e => {
    if (draggedVersion?.pointerId === e.pointerId) finishVersionDrag(true);
  });
  backdrop.addEventListener('keydown', e => {
    if (e.key === 'Escape' && draggedVersion) { e.preventDefault(); e.stopPropagation(); finishVersionDrag(true); return; }
    if (!e.target.closest('.tm2-version-drag') || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    const file = e.target.closest('.tm2-version-row')?.dataset.versionFile;
    const ordered = versionDisplayGroups().flatMap(g => g.files);
    const index = ordered.indexOf(file);
    const next = index + (e.key === 'ArrowUp' ? -1 : 1);
    if (index < 0 || next < 0 || next >= ordered.length) return;
    e.preventDefault();
    moveVersionRow(file, next);
    backdrop.querySelectorAll('.tm2-version-drag')[next]?.focus();
  });

  function renderAddCandidates() {
    const query = addFileSearch.trim().toLowerCase();
    const files = Object.keys(state.themesMap).filter(file => {
      if (query && !file.toLowerCase().includes(query)) return false;
      return !cardVariantFiles.includes(file);
    });
    return files.map(f => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;padding:3px 6px;">
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">${escapeHtml(f)}</span>
        <div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">
          <button type="button" class="menu_button tm2-apply-version" data-org-act="apply-preview-file" data-file="${escapeHtml(f)}">应用</button>
          <button type="button" class="menu_button menu_button_icon" data-org-act="add-file-to-card" data-file="${escapeHtml(f)}" title="加入此卡" aria-label="加入此卡" style="min-width:22px !important;min-height:22px !important;width:22px !important;height:22px !important;padding:0 !important;margin:0 !important;"><i class="fa-solid fa-plus" style="font-size:12px;"></i></button>
        </div>
      </div>`).join('');
  }

  function renderScriptCandidates() {
    const info = getTavernHelperScripts();
    if (!info.available) return '<div class="tm2-script-empty">未检测到酒馆助手（JS-Slash-Runner）</div>';
    if (!info.flat.length) return '<div class="tm2-script-empty">暂无全局脚本</div>';

    const query = scriptSearch.trim().toLowerCase();
    if (query) {
      const matched = info.flat.filter(item => item.name.toLowerCase().includes(query) || item.folderName.toLowerCase().includes(query));
      if (!matched.length) return '<div class="tm2-script-empty">没有匹配的脚本</div>';
      return matched.map(renderScriptCandidate).join('');
    }

    if (scriptFolderView !== null) {
      const scripts = scriptFolderView === '__ungrouped__'
        ? info.flat.filter(item => !item.folderName)
        : info.flat.filter(item => item.folderName === scriptFolderView);
      if (!scripts.length) return '<div class="tm2-script-empty">该分组下暂无脚本</div>';
      return scripts.map(renderScriptCandidate).join('');
    }

    const groups = info.folders.map(name => ({
      key: name,
      name,
      count: info.flat.filter(item => item.folderName === name).length,
    })).filter(group => group.count);
    const ungroupedCount = info.flat.filter(item => !item.folderName).length;
    if (ungroupedCount) groups.push({ key: '__ungrouped__', name: '未分组', count: ungroupedCount });
    return groups.map(group => `
      <button type="button" class="tm2-script-folder-row" data-org-act="open-script-folder" data-script-folder-name="${escapeHtml(group.key)}">
        <i class="fa-regular fa-folder" aria-hidden="true"></i>
        <span>${escapeHtml(group.name)}</span>
        <small>${group.count}</small>
        <i class="fa-solid fa-chevron-right tm2-script-folder-arrow" aria-hidden="true"></i>
      </button>`).join('');
  }

  function renderScriptCandidate(item) {
    const checked = boundScripts.includes(item.id);
    return `
      <button type="button" class="tm2-script-candidate ${checked ? 'tm2-script-checked' : ''}" data-org-act="toggle-bound-script" data-script-id="${escapeHtml(item.id)}">
        <span class="tm2-script-check"><i class="fa-solid ${checked ? 'fa-square-check' : 'fa-regular fa-square'}"></i></span>
        <span class="tm2-script-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
        <span class="tm2-script-state ${item.enabled ? 'tm2-script-on' : ''}">${item.enabled ? '已启用' : '未启用'}</span>
      </button>`;
  }

  function versionTool(action, icon, label, attrs = '') {
    return `<button type="button" class="tm2-version-rename" data-org-act="${action}" aria-label="${label}" title="${label}" ${attrs}><i class="fa-solid fa-${icon}" aria-hidden="true"></i></button>`;
  }

  function renderVersionRow(fileName, currentAppliedTheme, dragHandle) {
    const file = escapeHtml(fileName);
    const v = variantSettings[fileName];
    const dotBg = resolveColorDotStyle(v.color, v.colorHex);
    const applied = currentAppliedTheme === fileName;
    const dev = v.device === 'desktop' || v.device === 'mobile' ? v.device : '';
    const bound = Boolean(v.boundBackground);
    const hasPreview = Boolean(v.previewUrl);
    const canRemove = cardVariantFiles.length > 1;
    return `
      <div class="tm2-version-row" data-version-file="${file}" style="padding:8px 9px;border-radius:8px;border:1px solid var(--SmartThemeBorderColor);display:flex;flex-direction:column;gap:6px;background:color-mix(in srgb, var(--SmartThemeBodyColor) 3%, var(--SmartThemeBlurTintColor));">
        <div class="tm2-variant-file">
          <div class="tm2-variant-name">${dragHandle}
            ${editingVersion === fileName ? `
              <input class="text_pole tm2-variant-rename-input" value="${escapeHtml(editingVersionName)}" aria-label="美化文件名称" />
              ${versionTool('confirm-version-rename', 'check', '保存文件名称', `data-file="${file}"`)}
              ${versionTool('cancel-version-rename', 'xmark', '取消重命名')}
            ` : `
              <span class="tm2-variant-title" title="${file}">${file}</span>
            `}
          </div>
          <div class="tm2-version-file-actions">
            <button type="button" class="menu_button tm2-apply-version ${applied ? 'tm2-version-file-current' : ''}" data-org-act="apply-preview-file" data-file="${file}" title="预览应用${file}" aria-label="应用${file}">${applied ? '当前' : '应用'}</button>
            <details class="tm2-version-menu">
              <summary class="tm2-version-more-btn" title="更多操作" aria-label="更多操作"><i class="fa-solid fa-ellipsis"></i></summary>
              <div class="tm2-version-menu-icons">
                <button type="button" class="tm2-version-menu-icon" data-org-act="rename-version" data-file="${file}" title="重命名文件" aria-label="重命名文件"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>
                <button type="button" class="tm2-version-menu-icon ${hasPreview ? 'tm2-icon-highlight' : ''}" data-org-act="upload-version-image" data-file="${file}" title="${hasPreview ? '已上传预览图（点击查看 / 更换 / 删除）' : '上传预览图'}" aria-label="${hasPreview ? '已上传预览图（点击查看 / 更换 / 删除）' : '上传预览图'}"><i class="fa-solid fa-image" aria-hidden="true"></i></button>
                <button type="button" class="tm2-version-menu-icon ${bound ? 'tm2-icon-highlight' : ''}" data-org-act="bind-version-background" data-file="${file}" title="${bound ? '已绑定背景（单击解除，双击重选）' : '绑定背景（单击绑定当前，双击选择背景）'}" aria-label="绑定背景"><i class="fa-solid fa-link" aria-hidden="true"></i></button>
                <button type="button" class="tm2-version-menu-icon tm2-icon-danger" data-org-act="remove-file-from-card" data-file="${file}" title="${canRemove ? '移出卡片' : '卡片至少保留一个文件'}" aria-label="移出卡片" ${canRemove ? '' : 'disabled'}><i class="fa-solid fa-minus" aria-hidden="true"></i></button>
              </div>
            </details>
          </div>
        </div>
        <div class="tm2-variant-controls" style="display:flex;align-items:center;gap:5px;">
          <button type="button" class="tm2-color-picker-button ${v.colorTransparent ? 'tm2-transparent-swatch' : ''}" data-org-act="open-version-color" data-file="${file}" title="选择颜色或透明" aria-label="选择颜色或透明" ${v.colorTransparent ? '' : `style="background:${dotBg}"`}></button>

          <div style="position:relative;flex:1;min-width:0;">
            <input type="text" class="text_pole tm2-inp-v-label" data-file="${file}"
              value="${escapeHtml(v.label || '')}"
              placeholder="版本标签"
              style="width:100% !important;height:26px !important;padding:2px 20px 2px 8px !important;margin:0 !important;" />
            ${v.label ? `
              <button type="button" data-org-act="clear-v-label" data-file="${file}" title="清空版本名（恢复显示色点）"
                style="position:absolute;right:4px;top:50%;transform:translateY(-50%);border:none;background:transparent;color:var(--SmartThemeBodyColor);opacity:0.55;cursor:pointer;font-size:10px;padding:2px;">
                <i class="fa-solid fa-xmark"></i>
              </button>
            ` : ''}
          </div>

          <button type="button" class="tm2-device-cycle-btn ${dev ? 'tm2-device-active' : ''}" data-org-act="cycle-v-device" data-file="${file}" title="${dev === 'desktop' ? 'PC 端（点击切换为移动端）' : dev === 'mobile' ? '移动端（点击切换为双端通用）' : '双端通用（点击切换为 PC 端）'}" aria-label="${dev === 'desktop' ? 'PC 端' : dev === 'mobile' ? '移动端' : '双端通用'}"><i class="fa-solid ${dev === 'desktop' ? 'fa-desktop' : dev === 'mobile' ? 'fa-mobile-screen-button' : 'fa-globe'}" aria-hidden="true"></i></button>

          <div style="display:inline-flex;border-radius:999px;border:1px solid var(--SmartThemeBorderColor);padding:1.5px;gap:1px;flex-shrink:0;background:color-mix(in srgb, var(--SmartThemeBodyColor) 3%, var(--SmartThemeBlurTintColor));">
            ${[
              { val: 'day', icon: 'fa-sun', tip: '日间版本' },
              { val: 'night', icon: 'fa-moon', tip: '夜间版本' },
              { val: 'auto', icon: 'fa-circle-half-stroke', tip: 'CSS 自动适配日夜' },
              { val: '', icon: '', text: '不限', tip: '不区分日夜' },
            ].map(item => `
              <button type="button" data-org-act="set-v-mode" data-file="${file}" data-mode="${item.val}"
                title="${item.tip}"
                style="height:22px;padding:0 6px;border-radius:999px;border:0;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;
                background:${v.mode === item.val ? 'color-mix(in srgb, var(--SmartThemeQuoteColor) 34%, var(--SmartThemeBlurTintColor))' : 'transparent'};
                color:var(--SmartThemeBodyColor);font-weight:${v.mode === item.val ? '700' : '400'};">
                ${item.icon ? `<i class="fa-solid ${item.icon}" style="font-size:13px;"></i>` : `<span>${item.text}</span>`}
              </button>
            `).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function renderModal() {
    const displayGroups = versionDisplayGroups();
    const totalFiles = cardVariantFiles.length;
    const previousScroll = backdrop.querySelector('.tm2-popup-dialog')?.scrollTop || 0;
    const previousVersionScroll = backdrop.querySelector('.tm2-version-list')?.scrollTop || 0;
    const previousBasicScroll = backdrop.querySelector('.tm2-basic-fields')?.scrollTop || 0;
    const selectEl = document.getElementById('themes');
    const currentAppliedTheme = selectEl ? selectEl.value : (power_user?.theme || '');
    const dragHandle = totalFiles > 1 ? '<span class="tm2-version-drag" role="button" tabindex="0" title="拖动版本" aria-label="拖动版本，可使用上下方向键排序"><i class="fa-solid fa-grip-vertical"></i></span>' : '';

    backdrop.innerHTML = `
      <div class="tm2-popup-dialog ${mode === 'single' ? 'tm2-organize-dialog' : ''}">
        ${mode === 'single' ? `
          <div class="tm2-organize-tabs" role="tablist">
            <button type="button" role="tab" class="tm2-organize-tab ${activeOrganizeTab === 'basic' ? 'tm2-tab-active' : ''}" data-org-act="switch-organize-tab" data-tab="basic" aria-selected="${activeOrganizeTab === 'basic'}">基本信息</button>
            <button type="button" role="tab" class="tm2-organize-tab ${activeOrganizeTab === 'versions' ? 'tm2-tab-active' : ''}" data-org-act="switch-organize-tab" data-tab="versions" aria-selected="${activeOrganizeTab === 'versions'}">美化文件 (${displayGroups.length})</button>
          </div>
          <div class="tm2-organize-body" data-active-tab="${activeOrganizeTab}">
          <div class="tm2-basic-fields">
          <div class="tm2-popup-grid-2">
            <div style="display:flex;flex-direction:column;gap:4px;">
              <span style="font-size:11px;opacity:0.7;">卡片名称</span>
              <input id="tm2-inp-cardname" type="text" class="text_pole" value="${escapeHtml(cardName)}" placeholder="输入款名" style="margin:0 !important;" />
            </div>
            <div style="display:flex;flex-direction:column;gap:4px;">
              <span style="font-size:11px;opacity:0.7;">作者</span>
              <input id="tm2-inp-author" type="text" class="text_pole" value="${escapeHtml(authorInput)}" placeholder="输入或点选下方作者" style="margin:0 !important;" />
            </div>
          </div>

          ${allAuthors.length > 0 ? `
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:11px;">
              <span style="opacity:0.55;">常用作者:</span>
              ${allAuthors.map(a => `
                <button type="button" data-org-act="pick-author" data-val="${escapeHtml(a)}"
                  style="padding:2px 8px;border-radius:999px;cursor:pointer;color:var(--SmartThemeBodyColor);
                  border:1px solid ${authorInput === a ? 'var(--SmartThemeQuoteColor)' : 'var(--SmartThemeBorderColor)'};
                  background:${authorInput === a ? 'color-mix(in srgb, var(--SmartThemeQuoteColor) 25%, var(--SmartThemeBlurTintColor))' : 'transparent'};">
                  ${escapeHtml(a)}
                </button>
              `).join('')}
            </div>
          ` : ''}

          <div style="display:flex;flex-direction:column;gap:4px;">
            <span style="font-size:11px;opacity:0.7;">所属系列</span>
            <input id="tm2-inp-series" type="text" class="text_pole" value="${escapeHtml(seriesInput)}" placeholder="选填系列名" style="margin:0 !important;" />
            ${allSeries.length > 0 ? `
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:5px;font-size:11px;margin-top:2px;">
                <span style="opacity:0.55;">已有系列:</span>
                ${allSeries.map(s => `
                  <button type="button" data-org-act="pick-series" data-val="${escapeHtml(s)}"
                    style="padding:2px 8px;border-radius:999px;cursor:pointer;color:var(--SmartThemeBodyColor);
                    border:1px solid ${seriesInput === s ? 'var(--SmartThemeQuoteColor)' : 'var(--SmartThemeBorderColor)'};
                    background:${seriesInput === s ? 'color-mix(in srgb, var(--SmartThemeQuoteColor) 25%, var(--SmartThemeBlurTintColor))' : 'transparent'};">
                    ${escapeHtml(s)}
                  </button>
                `).join('')}
              </div>
            ` : ''}
          </div>

          <div class="tm2-note-field">
            <label for="tm2-inp-note">备注</label>
            <textarea id="tm2-inp-note" class="text_pole" rows="2" placeholder="添加备注（选填）">${escapeHtml(noteInput)}</textarea>
          </div>

          <div style="display:flex;flex-direction:column;gap:6px;">
            <span style="font-size:11px;opacity:0.7;">风格标签</span>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
              ${stylePool.map(st => {
                const act = selectedStyles.includes(st);
                return `
                  <button type="button" data-org-act="toggle-style" data-val="${escapeHtml(st)}"
                    style="padding:3px 10px;border-radius:999px;font-size:12px;cursor:pointer;color:var(--SmartThemeBodyColor);
                    border:1px solid ${act ? 'var(--SmartThemeQuoteColor)' : 'var(--SmartThemeBorderColor)'};
                    background:${act ? 'color-mix(in srgb, var(--SmartThemeQuoteColor) 28%, var(--SmartThemeBlurTintColor))' : 'transparent'};
                    font-weight:${act ? '600' : '400'};">
                    ${escapeHtml(st)}
                  </button>
                `;
              }).join('')}
              <input id="tm2-inp-newtag" type="text" class="text_pole" placeholder="+回车"
                     style="margin:0 !important;" />
            </div>
          </div>

          <div class="tm2-script-bind-field">
            <div class="tm2-script-bind-head">
              <span>绑定脚本</span>
              <button type="button" class="menu_button tm2-script-drawer-btn" data-org-act="toggle-script-drawer" aria-expanded="${showScriptDrawer}">
                <i class="fa-solid ${showScriptDrawer ? 'fa-chevron-up' : 'fa-code'}"></i>
                <span>${showScriptDrawer ? '收起' : '选择脚本'}</span>
              </button>
            </div>
            <div class="tm2-bound-scripts-chips">
              ${(() => {
                const info = getTavernHelperScripts();
                if (!boundScripts.length) return '<span class="tm2-script-empty-inline">未绑定（切换至此美化时不改变脚本开关）</span>';
                return boundScripts.map(id => {
                  const item = info.byId.get(id);
                  const label = item ? item.name : `未知脚本 (${id.slice(0, 6)})`;
                  return `
                    <span class="tm2-bound-script-chip">
                      <i class="fa-solid fa-code"></i>
                      <span>${escapeHtml(label)}</span>
                      <button type="button" data-org-act="remove-bound-script" data-script-id="${escapeHtml(id)}" title="解除绑定" aria-label="解除绑定 ${escapeHtml(label)}"><i class="fa-solid fa-xmark"></i></button>
                    </span>`;
                }).join('');
              })()}
            </div>
            ${showScriptDrawer ? `
              <div class="tm2-script-drawer">
                <input id="tm2-inp-scriptsearch" type="text" class="text_pole" value="${escapeHtml(scriptSearch)}" placeholder="搜索全局脚本名称或文件夹" aria-label="搜索全局脚本" />
                ${scriptFolderView !== null && !scriptSearch.trim() ? `
                  <button type="button" class="tm2-script-folder-back" data-org-act="back-script-folders">
                    <i class="fa-solid fa-arrow-left" aria-hidden="true"></i>
                    <span>${scriptFolderView === '__ungrouped__' ? '未分组' : escapeHtml(scriptFolderView)}</span>
                  </button>` : ''}
                <div class="tm2-script-candidates">${renderScriptCandidates()}</div>
              </div>
            ` : ''}
          </div>

          </div>
          <!-- 美化文件版本：单行集成 调色盘 + 版本标签 + 日夜胶囊，同组 PC/移动自动配对 -->
          <div class="tm2-organize-versions">
            <div style="display:flex;align-items:center;justify-content:space-between;">
              <div class="tm2-versions-heading"><span>美化文件版本 (${displayGroups.length})</span><button type="button" class="tm2-info-button" data-org-act="background-help" aria-label="双端与更多操作说明" title="双端与更多操作说明"><i class="fa-solid fa-circle-info"></i></button></div>
              <button type="button" class="menu_button menu_button_icon" data-org-act="toggle-add-drawer"
                title="添加版本" aria-label="添加版本" aria-expanded="${showAddDrawer}"
                style="min-width:26px !important;min-height:24px !important;width:26px !important;height:24px !important;padding:0 !important;margin:0 !important;">
                <i class="fa-solid ${showAddDrawer ? 'fa-minus' : 'fa-plus'}" style="font-size:11px;"></i>
              </button>
            </div>

            ${showAddDrawer ? `
              <div style="padding:8px;border-radius:8px;border:1px solid var(--SmartThemeBorderColor);display:flex;flex-direction:column;gap:6px;background:color-mix(in srgb, var(--SmartThemeQuoteColor) 10%, var(--SmartThemeBlurTintColor));">
                <input id="tm2-inp-addsearch" type="text" class="text_pole" value="${escapeHtml(addFileSearch)}" placeholder="搜索要加入此卡片的其他美化文件" aria-label="搜索美化文件" style="margin:0 !important;height:28px !important;font-size:12px !important;" />
                <div class="tm2-add-candidates" style="max-height:130px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;">${renderAddCandidates()}</div>
              </div>
            ` : ''}

            <div class="tm2-version-list">
              ${displayGroups.map(group => group.paired
                ? `<div class="tm2-paired-group" title="已自动配对为双端版本">${group.files.map(f => renderVersionRow(f, currentAppliedTheme, dragHandle)).join('')}</div>`
                : renderVersionRow(group.files[0], currentAppliedTheme, dragHandle)
              ).join('')}
            </div>
          </div>
          </div>
        ` : `
          <!-- 多选批量整理（直接批量设置所选卡片的作者/系列/风格标签） -->
          <div class="tm2-batch-fields">
            <div class="tm2-batch-field">
              <span class="tm2-batch-label">批量设置作者</span>
              <input id="tm2-batch-author" type="text" class="text_pole" value="${escapeHtml(batchAuthor)}" placeholder="输入作者或点选下方已有作者" style="margin:0 !important;" />
              ${allAuthors.length > 0 ? `
                <div class="tm2-batch-options">
                  <span class="tm2-batch-hint">常用作者:</span>
                  ${allAuthors.map(a => `
                    <button type="button" data-org-act="pick-batch-author" data-val="${escapeHtml(a)}"
                      style="padding:2px 8px;border-radius:999px;font-size:11px;cursor:pointer;color:var(--SmartThemeBodyColor);
                      border:1px solid ${batchAuthor === a ? 'var(--SmartThemeQuoteColor)' : 'var(--SmartThemeBorderColor)'};
                      background:${batchAuthor === a ? 'color-mix(in srgb, var(--SmartThemeQuoteColor) 25%, var(--SmartThemeBlurTintColor))' : 'transparent'};">
                      ${escapeHtml(a)}
                    </button>
                  `).join('')}
                </div>
              ` : ''}
            </div>

            <div class="tm2-batch-field">
              <span class="tm2-batch-label">批量设置系列</span>
              <input id="tm2-batch-series" type="text" class="text_pole" value="${escapeHtml(batchSeries)}" placeholder="留空保持不变，或输入系列名" style="margin:0 !important;" />
              ${allSeries.length ? `
                <div class="tm2-batch-options">
                  <span class="tm2-batch-hint">已有系列:</span>
                  ${allSeries.map(series => `
                    <button type="button" data-org-act="pick-batch-series" data-val="${escapeHtml(series)}"
                      style="padding:2px 8px;border-radius:999px;cursor:pointer;color:var(--SmartThemeBodyColor);
                      border:1px solid ${batchSeries === series ? 'var(--SmartThemeQuoteColor)' : 'var(--SmartThemeBorderColor)'};
                      background:${batchSeries === series ? 'color-mix(in srgb, var(--SmartThemeQuoteColor) 25%, var(--SmartThemeBlurTintColor))' : 'transparent'};">${escapeHtml(series)}</button>
                  `).join('')}
                </div>
              ` : ''}
            </div>

            <div class="tm2-batch-field">
              <div class="tm2-batch-style-heading">
                <label class="tm2-batch-label" for="tm2-batch-style-mode">批量设置风格标签</label>
                <select id="tm2-batch-style-mode" class="text_pole" aria-label="风格标签操作">
                  ${[
                    { id: 'append', label: '追加' },
                    { id: 'replace', label: '替换' },
                    { id: 'remove', label: '移除' },
                    { id: 'keep', label: '不改' },
                  ].map(m => `<option value="${m.id}" ${batchStyleAction === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}
                </select>
              </div>
              ${batchStyleAction !== 'keep' ? `
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                  ${stylePool.map(st => {
                    const act = batchSelectedStyles.includes(st);
                    return `
                      <button type="button" data-org-act="toggle-batch-style" data-val="${escapeHtml(st)}"
                        style="padding:3px 10px;border-radius:999px;font-size:12px;cursor:pointer;color:var(--SmartThemeBodyColor);
                        border:1px solid ${act ? 'var(--SmartThemeQuoteColor)' : 'var(--SmartThemeBorderColor)'};
                        background:${act ? 'color-mix(in srgb, var(--SmartThemeQuoteColor) 28%, var(--SmartThemeBlurTintColor))' : 'transparent'};">
                        ${escapeHtml(st)}
                      </button>
                    `;
                  }).join('')}
                  <input id="tm2-inp-newtag" type="text" class="text_pole" placeholder="+回车"
                         style="margin:0 !important;" />
                </div>
              ` : ''}
            </div>
          </div>
        `}

        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:8px;border-top:1px solid var(--SmartThemeBorderColor);">
          <button type="button" data-org-act="cancel" class="menu_button menu_button_icon" style="min-width:36px !important;min-height:32px !important;"><i class="fa-solid fa-xmark"></i></button>
          <button type="button" data-org-act="save" class="menu_button menu_button_icon" style="min-width:36px !important;min-height:32px !important;background:color-mix(in srgb, var(--SmartThemeQuoteColor) 32%, var(--SmartThemeBlurTintColor));border-color:var(--SmartThemeQuoteColor);"><i class="fa-solid fa-check"></i></button>
        </div>
      </div>
    `;

    backdrop.querySelector('.tm2-popup-dialog').scrollTop = previousScroll;
    const basicFields = backdrop.querySelector('.tm2-basic-fields');
    if (basicFields) basicFields.scrollTop = previousBasicScroll;
    const versionList = backdrop.querySelector('.tm2-version-list');
    if (versionList) versionList.scrollTop = previousVersionScroll;
    const versionInput = backdrop.querySelector('.tm2-variant-rename-input');
    if (versionInput) {
      versionInput.focus();
      versionInput.setSelectionRange(versionInput.value.length, versionInput.value.length);
      versionInput.addEventListener('input', e => { editingVersionName = e.target.value; });
      versionInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); backdrop.querySelector('[data-org-act="confirm-version-rename"]')?.click(); }
        if (e.key === 'Escape') { e.preventDefault(); backdrop.querySelector('[data-org-act="cancel-version-rename"]')?.click(); }
      });
    }

    backdrop.querySelector('#tm2-inp-cardname')?.addEventListener('input', e => { cardName = e.target.value; });
    backdrop.querySelector('#tm2-inp-author')?.addEventListener('input', e => { authorInput = e.target.value; });
    backdrop.querySelector('#tm2-inp-series')?.addEventListener('input', e => { seriesInput = e.target.value; });
    backdrop.querySelector('#tm2-inp-note')?.addEventListener('input', e => { noteInput = e.target.value; });
    backdrop.querySelector('#tm2-batch-author')?.addEventListener('input', e => { batchAuthor = e.target.value; });
    backdrop.querySelector('#tm2-batch-series')?.addEventListener('input', e => { batchSeries = e.target.value; });
    backdrop.querySelector('#tm2-batch-style-mode')?.addEventListener('change', e => {
      batchStyleAction = e.target.value;
      renderModal();
    });
    const addSearch = backdrop.querySelector('#tm2-inp-addsearch');
    if (addSearch) {
      let composing = false;
      const updateCandidates = () => {
        addFileSearch = addSearch.value;
        const list = backdrop.querySelector('.tm2-add-candidates');
        if (list) list.innerHTML = renderAddCandidates();
      };
      addSearch.addEventListener('compositionstart', () => { composing = true; });
      addSearch.addEventListener('compositionend', () => { composing = false; updateCandidates(); });
      addSearch.addEventListener('input', e => { if (!composing && !e.isComposing) updateCandidates(); });
    }

    const scriptSearchInp = backdrop.querySelector('#tm2-inp-scriptsearch');
    if (scriptSearchInp) {
      let composing = false;
      const updateScriptCandidates = () => {
        scriptSearch = scriptSearchInp.value;
        const list = backdrop.querySelector('.tm2-script-candidates');
        if (list) list.innerHTML = renderScriptCandidates();
      };
      scriptSearchInp.addEventListener('compositionstart', () => { composing = true; });
      scriptSearchInp.addEventListener('compositionend', () => { composing = false; updateScriptCandidates(); });
      scriptSearchInp.addEventListener('input', e => { if (!composing && !e.isComposing) updateScriptCandidates(); });
    }

    backdrop.querySelectorAll('.tm2-inp-v-label').forEach(inp => {
      inp.addEventListener('input', e => {
        const f = inp.getAttribute('data-file');
        if (f && variantSettings[f]) variantSettings[f].label = e.target.value;
      });
    });

    const newTagEl = backdrop.querySelector('#tm2-inp-newtag');
    if (newTagEl) {
      newTagEl.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const val = newTagEl.value.trim().replace(/^#/, '');
          if (val) {
            if (!stylePool.includes(val)) stylePool.push(val);
            if (mode === 'batch') {
              if (!batchSelectedStyles.includes(val)) batchSelectedStyles.push(val);
            } else {
              if (!selectedStyles.includes(val)) selectedStyles.push(val);
            }
            renderModal();
          }
        }
      });
    }
  }

  function openVersionColorPicker(file, sourceButton) {
    const setting = variantSettings[file];
    if (!setting) return;
    if (!customElements.get('toolcool-color-picker')) { toastr.error('酒馆调色板尚未加载'); return; }
    const layer = document.createElement('div');
    layer.className = 'tm2-color-picker-layer';
    layer.innerHTML = `<div class="tm2-color-picker-anchor"><toolcool-color-picker aria-label="选择版本颜色"></toolcool-color-picker></div>`;
    document.body.appendChild(layer);
    const picker = layer.querySelector('toolcool-color-picker');
    const initial = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(setting.colorHex || '') ? setting.colorHex : '#c85a56';
    picker.color = setting.colorTransparent ? `${initial.slice(0, 7)}00` : initial;
    const trigger = picker.shadowRoot?.querySelector('.button');
    if (trigger) trigger.style.display = 'none';
    picker.opened = true;
    const anchor = layer.querySelector('.tm2-color-picker-anchor');
    const popupRoot = picker.shadowRoot?.querySelector('toolcool-color-picker-popup')?.shadowRoot;
    const popup = popupRoot?.querySelector('.popup');
    let eyeDropperController = null;
    const fieldsRoot = popup?.querySelector('toolcool-color-picker-fields')?.shadowRoot;
    const hexInput = fieldsRoot?.querySelector('input[data-type="hex"]');
    const hexLabel = hexInput && fieldsRoot.querySelector(`label[for="${hexInput.id}"]`);
    if (hexLabel && fieldsRoot) {
      const style = document.createElement('style');
      style.textContent = `.tm2-eye-button { justify-self:center; display:inline-flex; align-items:center; justify-content:center; width:28px; height:16px; padding:1px; border:0; border-radius:4px; background:transparent; color:var(--tool-cool-color-picker-field-label-color, #000); cursor:pointer; opacity:.75; }
        .tm2-eye-button:hover { opacity:1; background:rgba(128,128,128,.14); }
        .tm2-eye-button svg { width:13px; height:13px; }
        .tm2-eye-button:disabled { opacity:.6; cursor:wait; }`;
      fieldsRoot.appendChild(style);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tm2-eye-button';
      button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 22 1-4L15.5 5.5a3.5 3.5 0 0 1 5 5L8 23l-4-1Z"/><path d="m13 8 3 3"/></svg>';
      button.title = '从屏幕取色';
      button.setAttribute('aria-label', '从屏幕取色');
      hexInput.setAttribute('aria-label', 'HEX 颜色值');
      hexLabel.replaceWith(button);
      button.addEventListener('click', async event => {
        event.stopPropagation();
        if (!window.isSecureContext || typeof window.EyeDropper !== 'function') {
          toastr.info('当前浏览器不支持屏幕取色，请使用调色板手动选色');
          return;
        }
        button.disabled = true;
        eyeDropperController = new AbortController();
        try {
          const result = await new window.EyeDropper().open({ signal: eyeDropperController.signal });
          if (!layer.isConnected || !/^#[0-9a-f]{6}$/i.test(result.sRGBHex)) return;
          const color = result.sRGBHex.toLowerCase();
          setting.colorTransparent = false;
          setting.colorHex = color;
          setting.color = color;
          picker.setAttribute('color', color);
        } catch (error) {
          if (error.name !== 'AbortError') toastr.warning('取色未能完成，请重试或手动选色');
        } finally {
          eyeDropperController = null;
          button.disabled = false;
        }
      });
    }
    const reposition = () => {
      const source = sourceButton.getBoundingClientRect();
      const width = popup?.getBoundingClientRect().width || 230;
      const height = popup?.getBoundingClientRect().height || 240;
      const gap = 6;
      const left = Math.max(8, Math.min(source.left, window.innerWidth - width - 8));
      const below = source.bottom + gap;
      const top = below + height <= window.innerHeight - 8 ? below : Math.max(8, source.top - height - gap);
      anchor.style.left = `${left}px`;
      anchor.style.top = `${top}px`;
    };
    reposition();
    window.addEventListener('resize', reposition);
    const close = () => {
      eyeDropperController?.abort();
      window.removeEventListener('resize', reposition);
      document.removeEventListener('keydown', onKey, true);
      picker.opened = false;
      layer.remove();
      if (backdrop.isConnected) renderModal();
    };
    const onKey = e => { if (e.key === 'Escape' && !eyeDropperController) { e.preventDefault(); e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    picker.addEventListener('change', e => {
      const value = String(e.detail?.hex8 || '').toLowerCase();
      if (!/^#[0-9a-f]{8}$/.test(value)) return;
      setting.colorTransparent = value.endsWith('00');
      setting.colorHex = value.endsWith('ff') || setting.colorTransparent ? value.slice(0, 7) : value;
      setting.color = setting.colorHex;
    });
    layer.addEventListener('mousedown', e => e.stopPropagation());
    layer.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
    layer.addEventListener('click', e => { e.stopPropagation(); if (e.target === layer) close(); });
  }

  function bindBackground(file, element) {
    const background = element?.getAttribute('bgfile');
    if (!background) { toastr.warning('未找到当前背景，请先选择背景'); return; }
    const isCustom = element.getAttribute('custom') === 'true';
    lib.themes[file] = lib.themes[file] || {};
    lib.themes[file].boundBackground = background;
    lib.themes[file].boundBackgroundCustom = isCustom;
    if (variantSettings[file]) {
      variantSettings[file].boundBackground = background;
      variantSettings[file].boundBackgroundCustom = isCustom;
    }
    saveLibrary();
    renderBodyOnly(panel);
    renderModal();
    toastr.success(`已绑定背景：${background}`);
  }


  async function chooseVersionBackground(file) {
    const backgroundDrawer = document.getElementById('Backgrounds');
    const backgroundToggle = document.getElementById('backgrounds-drawer-toggle');
    const userToggle = document.querySelector('#user-settings-button > .drawer-toggle');
    if (!backgroundDrawer || !backgroundToggle || !userToggle) { toastr.error('无法打开背景页面'); return; }
    backdrop.style.display = 'none';
    if (!backgroundDrawer.classList.contains('openDrawer')) await doNavbarIconClick.call(backgroundToggle);
    if (backgroundDrawer.classList.contains('bg-selection-mode')) document.getElementById('bg_selection_mode_button')?.click();
    const notice = document.createElement('div');
    notice.className = 'tm2-background-pick-notice';
    notice.innerHTML = `<span>选择背景以绑定「${escapeHtml(file)}」</span><button type="button" class="menu_button">取消</button>`;
    backgroundDrawer.prepend(notice);
    let finished = false;
    let observer;
    const finish = async (selected) => {
      if (finished) return;
      finished = true;
      document.removeEventListener('click', onBackgroundClick, true);
      document.removeEventListener('keydown', onKey, true);
      observer?.disconnect();
      notice.remove();
      if (selected) bindBackground(file, selected);
      if (!document.getElementById('user-settings-block')?.classList.contains('openDrawer')) await doNavbarIconClick.call(userToggle);
      if (backdrop.isConnected) backdrop.style.display = '';
    };
    const onBackgroundClick = event => {
      if (event.target.closest('.jg-button, .mobile-only-menu-toggle, button, input, a')) return;
      const selected = event.target.closest('#bg_menu_content .bg_example, #bg_custom_content .bg_example');
      if (!selected || !selected.getAttribute('bgfile') || backgroundDrawer.classList.contains('bg-selection-mode')) return;
      setTimeout(() => finish(selected), 0);
    };
    const onKey = event => { if (event.key === 'Escape') { event.preventDefault(); finish(null); } };
    notice.querySelector('button').addEventListener('click', event => { event.stopPropagation(); finish(null); });
    document.addEventListener('click', onBackgroundClick, true);
    document.addEventListener('keydown', onKey, true);
    observer = new MutationObserver(() => { if (!backgroundDrawer.classList.contains('openDrawer')) finish(null); });
    observer.observe(backgroundDrawer, { attributes: true, attributeFilter: ['class'] });
  }

  async function performVersionRename(oldName, rawNextName, triggerBtn = null) {
    const nextName = String(rawNextName || '').trim();
    if (!nextName) { toastr.error('名称不能为空'); return; }
    if (nextName === oldName) { editingVersion = null; renderModal(); return; }
    if (/[\\/:*?"<>|\x00-\x1f]/.test(nextName) || /[. ]$/.test(nextName) || Object.keys(state.themesMap).some(name => name.toLowerCase() === nextName.toLowerCase())) {
      toastr.error('名称无效或已存在，请使用其他名称');
      return;
    }
    if (triggerBtn) triggerBtn.disabled = true;
    try {
      const settingsResponse = await fetch('/api/settings/get', { method: 'POST', headers: getRequestHeaders(), body: JSON.stringify({}) });
      if (!settingsResponse.ok) throw new Error('无法读取原美化文件');
      const settings = await settingsResponse.json();
      const stored = settings.themes?.find(t => t.name === oldName);
      if (!stored) throw new Error('未找到原美化文件');
      const original = await getCompleteTheme(oldName, stored);
      if (settings.themes.some(t => t.name.toLowerCase() === nextName.toLowerCase())) throw new Error('名称已存在');
      const theme = { ...original, name: nextName };
      const saved = await fetch('/api/themes/save', { method: 'POST', headers: getRequestHeaders(), body: JSON.stringify(theme) });
      if (!saved.ok) throw new Error('保存新文件失败');
      const deleted = await fetch('/api/themes/delete', { method: 'POST', headers: getRequestHeaders(), body: JSON.stringify({ name: oldName }) });
      if (!deleted.ok) {
        await fetch('/api/themes/delete', { method: 'POST', headers: getRequestHeaders(), body: JSON.stringify({ name: nextName }) });
        throw new Error('删除旧文件失败');
      }
      syncThemeFromExtension(theme, oldName);
      state.themesMap[nextName] = theme;
      delete state.themesMap[oldName];
      if (lib.themes[oldName]) { lib.themes[nextName] = lib.themes[oldName]; delete lib.themes[oldName]; }
      variantSettings[nextName] = variantSettings[oldName];
      delete variantSettings[oldName];
      cardVariantFiles = cardVariantFiles.map(f => f === oldName ? nextName : f);
      for (const key of Object.keys(state.selectedVariantByDesign)) {
        if (state.selectedVariantByDesign[key] === oldName) state.selectedVariantByDesign[key] = nextName;
      }
      const select = document.getElementById('themes');
      const option = select && Array.from(select.options).find(o => o.value === oldName);
      if (option) { option.value = nextName; option.textContent = nextName; }
      if (typeof PowerUser.syncThemeFromExtension !== 'function') syncNativeTheme(theme);
      if (power_user.theme === oldName) { power_user.theme = nextName; saveSettingsDebounced(); }
      saveLibrary();
      editingVersion = null;
      renderBodyOnly(panel);
      renderModal();
    } catch (error) {
      toastr.error(error.message || '重命名失败');
      if (triggerBtn) triggerBtn.disabled = false;
    }
  }

  async function handleOrganizeAction(act, dataFile, btn) {
    if (act === 'cancel') {
      clearTimeout(bgClickTimer);
      backdrop.remove();
    } else if (act === 'background-help') {
      await Popup.show.text('双端与更多操作', '<b>双端适配：</b>点击日夜切换左侧的图标按钮可在「通用 / PC 端 / 移动端」之间循环切换。同一卡片内，颜色/标签与日夜完全相同的 1 个 PC 文件和 1 个移动文件会自动配对为同一个版本（左侧出现连线提示），按当前设备无感切换。<br><br><b>更多操作（⋯）：</b>点开每个文件右侧的「⋯」可展开三个图标——上传预览图、绑定背景（单击绑定/解除当前背景，双击前往选择背景）以及移出卡片。');
    } else if (act === 'cycle-v-device') {
      const f = dataFile;
      if (f && variantSettings[f]) {
        const cur = variantSettings[f].device || '';
        variantSettings[f].device = cur === '' ? 'desktop' : cur === 'desktop' ? 'mobile' : '';
        renderModal();
      }
    } else if (act === 'bind-version-background') {
      const file = dataFile;
      const now = Date.now();
      if (lastBgClickFile === file && now - lastBgClickAt < 320) {
        clearTimeout(bgClickTimer);
        bgClickTimer = null;
        lastBgClickFile = null;
        lastBgClickAt = 0;
        chooseVersionBackground(file);
        return;
      }
      lastBgClickFile = file;
      lastBgClickAt = now;
      clearTimeout(bgClickTimer);
      bgClickTimer = setTimeout(() => {
        bgClickTimer = null;
        lastBgClickFile = null;
        lastBgClickAt = 0;
        if (!backdrop.isConnected) return;
        if (variantSettings[file]?.boundBackground || lib.themes[file]?.boundBackground) {
          if (lib.themes[file]) {
            delete lib.themes[file].boundBackground;
            delete lib.themes[file].boundBackgroundCustom;
          }
          if (variantSettings[file]) {
            delete variantSettings[file].boundBackground;
            delete variantSettings[file].boundBackgroundCustom;
          }
          saveLibrary();
          renderBodyOnly(panel);
          renderModal();
          toastr.info('已解除背景绑定');
        } else {
          const selected = document.querySelector('.bg_example.locked-background') || document.querySelector('.bg_example.selected-background');
          bindBackground(file, selected);
        }
      }, 260);
    } else if (act === 'upload-version-image') {
      const fileName = dataFile;
      const menu = btn?.closest?.('.tm2-version-menu');
      if (menu) menu.open = false;
      const previewUrl = variantSettings[fileName]?.previewUrl;
      const applyReplacedPreview = (data, updateImage) => {
        if (backdrop.isConnected && variantSettings[fileName]) {
          variantSettings[fileName].previewUrl = data;
          variantSettings[fileName].previewCompressionVersion = PREVIEW_COMPRESSION_VERSION;
          if (updateImage) updateImage(data);
          renderModal();
          toastr.success('预览图已上传，点击右下角保存后生效');
        }
      };
      if (!previewUrl) {
        pickSinglePreviewFile(data => applyReplacedPreview(data));
        return;
      }
      openPreviewLightbox(previewUrl, fileName, {
        onReplace: updateImage => pickSinglePreviewFile(data => applyReplacedPreview(data, updateImage)),
        onDelete: () => {
          if (backdrop.isConnected && variantSettings[fileName]) {
            variantSettings[fileName].previewUrl = undefined;
            variantSettings[fileName].previewCompressionVersion = undefined;
            renderModal();
            toastr.info('已删除预览图，点击右下角保存后生效');
          }
        },
      });
    } else if (act === 'pick-author') {
      const v = btn.getAttribute('data-val');
      authorInput = authorInput === v ? '' : v;
      renderModal();
    } else if (act === 'pick-series') {
      const v = btn.getAttribute('data-val');
      seriesInput = seriesInput === v ? '' : v;
      renderModal();
    } else if (act === 'toggle-style') {
      const st = btn.getAttribute('data-val');
      if (selectedStyles.includes(st)) selectedStyles = selectedStyles.filter(x => x !== st);
      else selectedStyles.push(st);
      renderModal();
    } else if (act === 'switch-organize-tab') {
      activeOrganizeTab = btn.getAttribute('data-tab') === 'versions' ? 'versions' : 'basic';
      const bodyEl = backdrop.querySelector('.tm2-organize-body');
      if (bodyEl) {
        bodyEl.setAttribute('data-active-tab', activeOrganizeTab);
        backdrop.querySelectorAll('.tm2-organize-tab').forEach(tabBtn => {
          const active = tabBtn.getAttribute('data-tab') === activeOrganizeTab;
          tabBtn.classList.toggle('tm2-tab-active', active);
          tabBtn.setAttribute('aria-selected', String(active));
        });
      } else {
        renderModal();
      }
    } else if (act === 'toggle-script-drawer') {
      showScriptDrawer = !showScriptDrawer;
      renderModal();
    } else if (act === 'open-script-folder') {
      scriptFolderView = btn.dataset.scriptFolderName || '__ungrouped__';
      scriptSearch = '';
      renderModal();
    } else if (act === 'back-script-folders') {
      scriptFolderView = null;
      scriptSearch = '';
      renderModal();
    } else if (act === 'toggle-bound-script') {
      const sid = btn.getAttribute('data-script-id');
      if (sid) {
        if (boundScripts.includes(sid)) boundScripts = boundScripts.filter(x => x !== sid);
        else boundScripts.push(sid);
        renderModal();
      }
    } else if (act === 'remove-bound-script') {
      const sid = btn.getAttribute('data-script-id');
      if (sid) {
        boundScripts = boundScripts.filter(x => x !== sid);
        renderModal();
      }
    } else if (act === 'toggle-add-drawer') {
      showAddDrawer = !showAddDrawer;
      renderModal();
    } else if (act === 'apply-preview-file') {
      const f = dataFile;
      if (f) {
        const ok = await applyThemeByFile(f, panel, true);
        if (ok && backdrop.isConnected) renderModal();
      }
    } else if (act === 'rename-version') {
      const menu = btn?.closest?.('.tm2-version-menu');
      if (menu) menu.open = false;
      if (isMobileViewport()) {
        const next = await openRenamePrompt({ title: '重命名美化文件', value: dataFile, placeholder: '输入美化文件名称' });
        if (next === null) return;
        await performVersionRename(dataFile, next);
        return;
      }
      editingVersion = dataFile;
      editingVersionName = editingVersion;
      renderModal();
    } else if (act === 'cancel-version-rename') {
      editingVersion = null;
      renderModal();
    } else if (act === 'confirm-version-rename') {
      await performVersionRename(dataFile, editingVersionName, btn);
    } else if (act === 'add-file-to-card') {
      const f = dataFile;
      if (f && !cardVariantFiles.includes(f)) {
        cardVariantFiles.push(f);
        renderModal();
      }
    } else if (act === 'remove-file-from-card') {
      const f = dataFile;
      if (removingVersion) return;
      removingVersion = true;
      try {
        const result = await Popup.show.confirm('移出美化版本', `确定将「${escapeHtml(f)}」移出当前卡片？<br>美化文件会保留。`, { okButton: '移出', cancelButton: '取消' });
        if (result === POPUP_RESULT.AFFIRMATIVE && cardVariantFiles.includes(f) && cardVariantFiles.length > 1) {
          if (variantSettings[f]) variantSettings[f].device = '';
          cardVariantFiles = cardVariantFiles.filter(x => x !== f);
          renderModal();
        }
      } finally { removingVersion = false; }
    } else if (act === 'open-version-color') {
      openVersionColorPicker(dataFile, btn);
    } else if (act === 'clear-v-label') {
      const f = dataFile;
      if (f && variantSettings[f]) {
        variantSettings[f].label = '';
        renderModal();
      }
    } else if (act === 'set-v-mode') {
      const f = dataFile;
      variantSettings[f].mode = btn.getAttribute('data-mode');
      renderModal();
    } else if (act === 'pick-batch-author') {
      const v = btn.getAttribute('data-val');
      batchAuthor = batchAuthor === v ? '' : v;
      renderModal();
    } else if (act === 'pick-batch-series') {
      const v = btn.getAttribute('data-val');
      batchSeries = batchSeries === v ? '' : v;
      renderModal();
    } else if (act === 'toggle-batch-style') {
      const st = btn.getAttribute('data-val');
      if (batchSelectedStyles.includes(st)) batchSelectedStyles = batchSelectedStyles.filter(x => x !== st);
      else batchSelectedStyles.push(st);
      renderModal();
    } else if (act === 'save') {
      if (mode === 'single') {
        const entries = cardVariantFiles.map(fileName => ({ ...variantSettings[fileName], fileName }));
        if (!validateDevicePairs(entries)) {
          toastr.warning('双端设置存在冲突：同一颜色/版本标签与日夜下，不能同时存在多个 PC 或多个移动文件，也不能将「通用」与单端文件混用。');
          return;
        }
        if (!validateModePairs(collapsePairedVariants(entries))) {
          toastr.warning('存在无法确定的日夜版本：多组日夜版本需按完全相同的颜色或版本标签一一配对，每组各一个日间和夜间。');
          return;
        }
        const dId = currentCardDesignId || ('d_' + Math.random().toString(36).slice(2, 8));
        lib.designs[dId] = {
          name: cardName.trim() || singleFile,
          author: authorInput.trim() || '未署名',
          series: seriesInput.trim(),
          note: noteInput.trim(),
          styles: [...selectedStyles],
          ...(boundScripts.length ? { boundScripts: [...boundScripts] } : {}),
          favorite: Boolean(originalCard?.favorite),
        };
        for (const fName of originalCardFiles.filter(file => !cardVariantFiles.includes(file))) {
          lib.themes[fName] = { ...(lib.themes[fName] || {}), detachedFromCard: true };
          delete lib.themes[fName].design;
          delete lib.themes[fName].pairId;
          delete lib.themes[fName].device;
        }
        cardVariantFiles.forEach((fName, versionOrder) => {
          const vs = variantSettings[fName];
          const cleanLbl = (vs.label || '').trim();
          lib.themes[fName] = {
            ...(lib.themes[fName] || {}),
            design: dId,
            detachedFromCard: undefined,
            versionOrder,
            favorite: Boolean(originalCard?.favorite),
            previewUrl: vs.previewUrl === vs.originalPreviewUrl ? lib.themes[fName]?.previewUrl : vs.previewUrl,
            previewCompressionVersion: vs.previewUrl === vs.originalPreviewUrl ? lib.themes[fName]?.previewCompressionVersion : vs.previewCompressionVersion,
            color: vs.color || vs.colorHex || '默认',
            colorHex: vs.colorHex,
            colorTransparent: vs.colorTransparent || undefined,
            label: cleanLbl || undefined,
            mode: vs.mode,
          };
          if (vs.boundBackground) {
            lib.themes[fName].boundBackground = vs.boundBackground;
            lib.themes[fName].boundBackgroundCustom = vs.boundBackgroundCustom;
          } else {
            delete lib.themes[fName].boundBackground;
            delete lib.themes[fName].boundBackgroundCustom;
          }
          delete lib.themes[fName].pairId;
          if (vs.device === 'desktop' || vs.device === 'mobile') lib.themes[fName].device = vs.device;
          else delete lib.themes[fName].device;
        });
      } else {
        // 批量保存卡片属性
        const touched = new Set();
        for (const fName of targetFiles) {
          const m = lib.themes[fName] || {};
          if (m.design && lib.designs[m.design]) {
            touched.add(m.design);
          } else {
            const newId = 'd_' + Math.random().toString(36).slice(2, 8);
            const fbf = parseFilenameFallback(fName);
            lib.designs[newId] = {
              name: fbf.designName || fName,
              author: '未署名',
              series: '',
              styles: [],
            };
            lib.themes[fName] = {
              ...m,
              design: newId,
              color: m.color || themeAccentColor(state.themesMap[fName]),
              colorHex: m.colorHex || themeAccentColor(state.themesMap[fName]),
              mode: m.mode !== undefined ? m.mode : '',
            };
            touched.add(newId);
          }
        }
        for (const dId of touched) {
          const d = lib.designs[dId];
          if (!d) continue;
          if (batchAuthor.trim()) d.author = batchAuthor.trim();
          if (batchSeries.trim()) d.series = batchSeries.trim();
          if (batchStyleAction === 'replace' && batchSelectedStyles.length) {
            d.styles = [...batchSelectedStyles];
          } else if (batchStyleAction === 'append' && batchSelectedStyles.length) {
            d.styles = Array.from(new Set([...(d.styles || []), ...batchSelectedStyles]));
          } else if (batchStyleAction === 'remove' && batchSelectedStyles.length) {
            const left = (d.styles || []).filter(s => !batchSelectedStyles.includes(s));
            d.styles = left;
          }
        }
        state.multiSelectMode = false;
        state.checkedDesignKeys.clear();
      }
      saveLibrary();
      clearTimeout(bgClickTimer);
      backdrop.remove();
      applyDeviceMatchedTheme(panel);
      const appliedAfterSave = document.getElementById('themes')?.value;
      if (appliedAfterSave) syncBoundScriptsForTheme(appliedAfterSave);
      renderToolbar(panel);
      renderBodyOnly(panel);
      showToast('已保存卡片整理设置', panel);
    }
  }

  backdrop.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === backdrop) { clearTimeout(bgClickTimer); backdrop.remove(); return; }
    const btn = e.target.closest('[data-org-act]');
    if (!btn) return;
    const act = btn.getAttribute('data-org-act');
    handleOrganizeAction(act, btn.getAttribute('data-file'), btn);
  });

  renderModal();
}

// ============================================================================
// 将顶部搜索栏与下方动态内容区彻底分离，打字时绝不重建 <input id="tm2-search-box">
// ============================================================================
// 主题随机 Roll
// ============================================================================
function getRollConfig() {
  const lib = getLibrary();
  const raw = lib.rollConfig || {};
  return {
    enabled: Boolean(raw.enabled),
    onlyFavorites: Boolean(raw.onlyFavorites),
    authors: Array.isArray(raw.authors) ? raw.authors.filter(Boolean) : [],
    series: Array.isArray(raw.series) ? raw.series.filter(Boolean) : [],
    styles: Array.isArray(raw.styles) ? raw.styles.filter(Boolean) : [],
    randomVariant: raw.randomVariant !== false,
    noRepeat: raw.noRepeat !== false,
  };
}

function saveRollConfig(patch) {
  const lib = getLibrary();
  const next = { ...getRollConfig(), ...patch };
  lib.rollConfig = next;
  state.rollVisitedKeys.clear();
  saveSettingsDebounced();
  return next;
}

function hasCustomRollScope(cfg = getRollConfig()) {
  return Boolean(cfg.onlyFavorites || cfg.authors.length || cfg.series.length || cfg.styles.length);
}

function formatRollScopeTooltip(cfg = getRollConfig()) {
  const parts = [];
  if (cfg.onlyFavorites) parts.push('仅收藏');
  if (cfg.styles.length) parts.push(`风格 ${cfg.styles.length} 项`);
  if (cfg.authors.length) parts.push(`作者 ${cfg.authors.length} 项`);
  if (cfg.series.length) parts.push(`系列 ${cfg.series.length} 项`);
  const scopeDesc = parts.length ? `当前范围：${parts.join('、')}` : '当前范围：全部主题';
  return `单击随机 Roll 主题，双击设置抽取范围（${scopeDesc}）`;
}

function matchesCardFilters(card) {
  const q = state.searchQuery.trim().toLowerCase();
  if (q) {
    const hit = card.name.toLowerCase().includes(q)
      || card.author.toLowerCase().includes(q)
      || card.series.toLowerCase().includes(q)
      || (card.note || '').toLowerCase().includes(q)
      || card.styles.some(s => s.toLowerCase().includes(q))
      || card.variants.some(v =>
        variantFiles(v).some(file => file.toLowerCase().includes(q))
        || (v.color || '').toLowerCase().includes(q)
        || (v.label || '').toLowerCase().includes(q)
      );
    if (!hit) return false;
  }
  if (state.onlyFavorites && !card.favorite) return false;
  if (state.selectedAuthors.length > 0 && !state.selectedAuthors.includes(card.author)) return false;
  if (state.selectedStyles.length > 0 && !state.selectedStyles.every(s => card.styles.includes(s))) return false;
  return true;
}

function buildSortedShelfEntries(filteredCards, currentTheme) {
  const lib = getLibrary();
  const metric = (card, field) => Math.max(0, ...cardAllFiles(card).map(file => {
    const meta = lib.themes[file] || {};
    return Number(meta[field]) || 0;
  }));
  const importRank = cards => {
    const imported = Math.max(0, ...cards.map(card => metric(card, 'importedAt')));
    return { hasRecord: imported > 0, time: imported || Math.max(0, ...cards.map(card => metric(card, 'modifiedAt'))) };
  };
  const compareImportRank = (a, b) => {
    const left = importRank(a), right = importRank(b);
    return Number(right.hasRecord) - Number(left.hasRecord) || right.time - left.time;
  };
  const isAppliedCard = card => Boolean(currentTheme) && card.variants.some(variant => variantMatchesFile(variant, currentTheme));
  const compareCards = (a, b) => {
    if (lib.pinCurrentTheme) {
      const pinned = Number(isAppliedCard(b)) - Number(isAppliedCard(a));
      if (pinned) return pinned;
    }
    const nameOrder = a.name.localeCompare(b.name, 'zh-Hans-CN');
    if (state.sortBy === 'name-desc') return -nameOrder;
    if (state.sortBy === 'modified') return metric(b, 'modifiedAt') - metric(a, 'modifiedAt') || nameOrder;
    if (state.sortBy === 'used') return metric(b, 'lastUsedAt') - metric(a, 'lastUsedAt') || nameOrder;
    if (state.sortBy === 'imported') return compareImportRank([a], [b]) || nameOrder;
    return nameOrder;
  };
  const sorted = [...filteredCards].sort(compareCards);
  const shelfEntries = [];
  if (state.activeSeriesView) {
    sorted.filter(c => c.series === state.activeSeriesView).forEach(card => {
      shelfEntries.push({ type: 'card', card });
    });
  } else {
    const bySeries = {};
    sorted.forEach(c => {
      if (c.series) {
        bySeries[c.series] = bySeries[c.series] || [];
        bySeries[c.series].push(c);
      }
    });
    const emitted = new Set();
    for (const card of sorted) {
      if (!card.series || (bySeries[card.series]?.length || 0) < 2) {
        shelfEntries.push({ type: 'card', card });
        continue;
      }
      if (emitted.has(card.series)) continue;
      emitted.add(card.series);
      const sCards = bySeries[card.series];
      const cover = sCards.find(c => c.variants.some(v => variantMatchesFile(v, currentTheme))) || sCards[0];
      shelfEntries.push({ type: 'stack', seriesName: card.series, cards: sCards, coverCard: cover });
    }
    shelfEntries.sort((a, b) => {
      if (lib.pinCurrentTheme) {
        const isAppliedEntry = entry => entry.type === 'stack' ? entry.cards.some(isAppliedCard) : isAppliedCard(entry.card);
        const pinned = Number(isAppliedEntry(b)) - Number(isAppliedEntry(a));
        if (pinned) return pinned;
      }
      const nameA = a.type === 'stack' ? a.seriesName : a.card.name;
      const nameB = b.type === 'stack' ? b.seriesName : b.card.name;
      const nameOrder = nameA.localeCompare(nameB, 'zh-Hans-CN');
      if (state.sortBy === 'name-desc') return -nameOrder;
      if (state.sortBy === 'imported') return compareImportRank(a.type === 'stack' ? a.cards : [a.card], b.type === 'stack' ? b.cards : [b.card]) || nameOrder;
      if (state.sortBy === 'modified' || state.sortBy === 'used') {
        const field = state.sortBy === 'modified' ? 'modifiedAt' : 'lastUsedAt';
        const score = entry => Math.max(0, ...(entry.type === 'stack' ? entry.cards : [entry.card]).map(card => metric(card, field)));
        return score(b) - score(a) || nameOrder;
      }
      return nameOrder;
    });
  }
  return shelfEntries;
}

function getRollCandidateCards(allCards, cfg = getRollConfig(), selectedOnly = false) {
  if (selectedOnly) {
    return allCards.filter(c => state.checkedDesignKeys.has(c.designId) && c.variants.length > 0);
  }
  return allCards.filter(card => {
    if (!card.variants.length) return false;
    if (cfg.onlyFavorites && !card.favorite) return false;
    if (cfg.authors.length > 0 && !cfg.authors.includes(card.author)) return false;
    if (cfg.series.length > 0 && !cfg.series.includes(card.series)) return false;
    if (cfg.styles.length > 0 && !card.styles.some(s => cfg.styles.includes(s))) return false;
    return true;
  });
}

function pickRollVariant(card, randomVariant, currentTheme, avoidCurrentVariant = false) {
  const variants = card.variants || [];
  if (!variants.length) return null;
  if (!randomVariant) {
    return getActiveVariant(card, currentTheme) || variants[0];
  }
  const groups = new Map();
  for (const v of variants) {
    const key = variantGroupKey(v);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(v);
  }
  let groupEntries = Array.from(groups.values());
  if (avoidCurrentVariant && currentTheme && groupEntries.length > 1) {
    const nonCurrentGroups = groupEntries.filter(list => !list.some(v => variantMatchesFile(v, currentTheme)));
    if (nonCurrentGroups.length) groupEntries = nonCurrentGroups;
  }
  const chosenGroup = groupEntries[Math.floor(Math.random() * groupEntries.length)];
  if (chosenGroup.length === 1) return chosenGroup[0];
  if (getLibrary().followSystem) {
    const targetMode = currentAppearanceIsDark() ? 'night' : 'day';
    const matched = chosenGroup.find(v => v.mode === targetMode);
    if (matched) return matched;
  }
  let pool = chosenGroup;
  if (avoidCurrentVariant && currentTheme && pool.length > 1) {
    const nonCurrent = pool.filter(v => !variantMatchesFile(v, currentTheme));
    if (nonCurrent.length) pool = nonCurrent;
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

function formatRollVariantLabel(variant) {
  if (!variant) return '';
  const parts = [];
  const color = (variant.color || '').trim();
  const label = (variant.label || '').trim();
  if (color && color !== '默认') parts.push(color);
  if (label && label !== color) parts.push(label);
  if (variant.mode === 'day') parts.push('日间');
  else if (variant.mode === 'night') parts.push('夜间');
  return parts.join(' / ');
}

function triggerDiceSpinAnimation(panel) {
  panel.querySelectorAll('.tm2-roll-dice-icon').forEach(icon => {
    icon.classList.remove('tm2-dice-spin');
    void icon.offsetWidth;
    icon.classList.add('tm2-dice-spin');
  });
}

async function rollRandomTheme(panel, selectedOnly = false) {
  const allCards = buildDesignCards();
  const cfg = getRollConfig();
  const candidates = getRollCandidateCards(allCards, cfg, selectedOnly);

  if (!candidates.length) {
    toastr.info(selectedOnly ? '请先勾选至少一张卡片再随机 Roll' : '当前抽取范围内没有符合条件的主题，双击骰子可调整范围');
    return;
  }

  const select = document.getElementById('themes');
  const currentTheme = select ? select.value : (power_user?.theme || '');
  const isCurrentCard = card => Boolean(currentTheme) && card.variants.some(v => variantMatchesFile(v, currentTheme));

  let pool = candidates;
  if (cfg.noRepeat && candidates.length > 1) {
    const unvisited = candidates.filter(c => !state.rollVisitedKeys.has(c.designId) && !isCurrentCard(c));
    if (unvisited.length > 0) {
      pool = unvisited;
    } else {
      state.rollVisitedKeys.clear();
      const notCurrent = candidates.filter(c => !isCurrentCard(c));
      pool = notCurrent.length ? notCurrent : candidates;
    }
  } else if (candidates.length > 1) {
    const notCurrent = candidates.filter(c => !isCurrentCard(c));
    if (notCurrent.length) pool = notCurrent;
  }

  const pickedCard = pool[Math.floor(Math.random() * pool.length)];
  const pickedVariant = pickRollVariant(pickedCard, cfg.randomVariant, currentTheme, candidates.length === 1);
  if (!pickedVariant?.fileName) {
    toastr.warning('未能找到可应用的主题文件');
    return;
  }

  if (candidates.length === 1 && variantMatchesFile(pickedVariant, currentTheme)) {
    triggerDiceSpinAnimation(panel);
    toastr.info(`当前抽取范围内仅有「${pickedCard.name}」这 1 款主题`);
    return;
  }

  if (cfg.noRepeat) state.rollVisitedKeys.add(pickedCard.designId);
  state.selectedVariantByDesign[pickedCard.designId] = pickedVariant.fileName;
  rememberGroupVariant(pickedCard, pickedVariant);
  const variantText = formatRollVariantLabel(pickedVariant);

  await applyThemeByFile(pickedVariant.fileName, panel, false, { skipConfirm: true, skipModeMatch: true });
  triggerDiceSpinAnimation(panel);
  showToast(`随机抽中：${pickedCard.name}${variantText ? ` (${variantText})` : ''}`);
}

function openRollSettingsModal(panel) {
  const allCards = buildDesignCards();
  const allStyles = Array.from(new Set(allCards.flatMap(c => c.styles).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
  const allAuthors = Array.from(new Set(allCards.map(c => c.author).filter(a => a && !['未整理', '未署名'].includes(a)))).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
  const allSeries = Array.from(new Set(allCards.map(c => c.series).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));

  const backdrop = document.createElement('div');
  backdrop.className = 'tm2-popup-backdrop';
  backdrop.addEventListener('pointerdown', () => backdrop.classList.remove('tm2-keyboard-focus'));
  backdrop.addEventListener('keydown', e => { if (e.key === 'Tab') backdrop.classList.add('tm2-keyboard-focus'); });

  const renderGroup = (title, field, items, selected) => {
    if (!items.length) return '';
    return `
      <div class="tm2-roll-group">
        <div class="tm2-roll-group-head">
          <span>${title}</span>
          <small>${selected.length ? `已选 ${selected.length} 项` : '不限'}</small>
        </div>
        <div class="tm2-roll-tags">
          ${items.map(item => `
            <button type="button" class="tm2-tag-btn ${selected.includes(item) ? 'tm2-selected' : ''}"
                    data-roll-field="${field}" data-roll-value="${escapeHtml(item)}">
              <span>${escapeHtml(item)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  };

  function renderDialog() {
    const cfg = getRollConfig();
    const matchedCount = getRollCandidateCards(allCards, cfg).length;
    backdrop.innerHTML = `
      <div class="tm2-popup-dialog tm2-settings-dialog tm2-roll-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="tm2-roll-settings-title">
        <div class="tm2-settings-header">
          <div class="tm2-settings-title-wrap">
            <strong id="tm2-roll-settings-title">随机 Roll 抽取范围</strong>
            <span class="tm2-roll-match-badge ${matchedCount === 0 ? 'tm2-roll-match-empty' : ''}">命中 ${matchedCount} 张</span>
          </div>
          <div class="tm2-settings-header-actions">
            <button type="button" class="tm2-settings-close" data-roll-act="close" aria-label="关闭"><i class="fa-solid fa-xmark"></i></button>
          </div>
        </div>
        <div class="tm2-roll-settings-body">
          <div class="tm2-settings-row">
            <label for="tm2-roll-only-fav">仅抽取收藏主题</label>
            <label class="tm2-setting-switch" aria-label="仅抽取收藏主题">
              <input id="tm2-roll-only-fav" type="checkbox" role="switch" data-roll-switch="onlyFavorites" ${cfg.onlyFavorites ? 'checked' : ''} />
              <span class="tm2-setting-track" aria-hidden="true"></span>
            </label>
          </div>
          ${renderGroup('风格', 'styles', allStyles, cfg.styles)}
          ${renderGroup('作者', 'authors', allAuthors, cfg.authors)}
          ${renderGroup('系列', 'series', allSeries, cfg.series)}
          <div class="tm2-settings-row">
            <label for="tm2-roll-random-variant">同时随机颜色 / 款式版本</label>
            <label class="tm2-setting-switch" aria-label="同时随机颜色或款式版本">
              <input id="tm2-roll-random-variant" type="checkbox" role="switch" data-roll-switch="randomVariant" ${cfg.randomVariant ? 'checked' : ''} />
              <span class="tm2-setting-track" aria-hidden="true"></span>
            </label>
          </div>
          <div class="tm2-settings-row">
            <label for="tm2-roll-no-repeat">本轮防重复抽取</label>
            <label class="tm2-setting-switch" aria-label="本轮防重复抽取">
              <input id="tm2-roll-no-repeat" type="checkbox" role="switch" data-roll-switch="noRepeat" ${cfg.noRepeat ? 'checked' : ''} />
              <span class="tm2-setting-track" aria-hidden="true"></span>
            </label>
          </div>
        </div>
        <div class="tm2-roll-settings-footer">
          <button type="button" class="menu_button" data-roll-act="reset" ${hasCustomRollScope(cfg) ? '' : 'disabled'}>重置范围</button>
          <div class="tm2-roll-settings-footer-right">
            <button type="button" class="menu_button tm2-roll-now-btn" data-roll-act="roll-now" ${matchedCount === 0 ? 'disabled' : ''}>
              <i class="fa-solid fa-dice"></i> 立即 Roll
            </button>
            <button type="button" class="menu_button" data-roll-act="close">完成</button>
          </div>
        </div>
      </div>
    `;
  }

  const close = () => {
    document.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
  };
  const onKeyDown = e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  ['mousedown', 'touchstart'].forEach(evt => backdrop.addEventListener(evt, e => e.stopPropagation()));
  backdrop.addEventListener('click', async e => {
    e.stopPropagation();
    if (e.target === backdrop) { close(); return; }
    const actEl = e.target.closest('[data-roll-act]');
    if (actEl) {
      const act = actEl.getAttribute('data-roll-act');
      if (act === 'close') {
        close();
      } else if (act === 'reset') {
        saveRollConfig({ onlyFavorites: false, authors: [], series: [], styles: [] });
        renderToolbar(panel);
        renderDialog();
      } else if (act === 'roll-now') {
        close();
        await rollRandomTheme(panel);
      }
      return;
    }
    const tagBtn = e.target.closest('[data-roll-field]');
    if (tagBtn) {
      const field = tagBtn.getAttribute('data-roll-field');
      const value = tagBtn.getAttribute('data-roll-value');
      const cfg = getRollConfig();
      const list = Array.isArray(cfg[field]) ? [...cfg[field]] : [];
      const idx = list.indexOf(value);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(value);
      saveRollConfig({ [field]: list });
      renderToolbar(panel);
      renderDialog();
    }
  });

  backdrop.addEventListener('change', e => {
    const sw = e.target.closest('[data-roll-switch]');
    if (!sw) return;
    const key = sw.getAttribute('data-roll-switch');
    saveRollConfig({ [key]: sw.checked });
    renderToolbar(panel);
    renderDialog();
  });

  renderDialog();
  document.addEventListener('keydown', onKeyDown);
  document.body.appendChild(backdrop);
}

// ============================================================================
function renderToolbar(panel) {
  let toolbarWrap = panel.querySelector('.tm2-toolbar-host');
  if (!toolbarWrap) {
    toolbarWrap = document.createElement('div');
    toolbarWrap.className = 'tm2-toolbar-host';
    panel.prepend(toolbarWrap);
  }

  const allCards = buildDesignCards();
  const rollCfg = getRollConfig();
  const selectedFilesCount = allCards
    .filter(c => state.checkedDesignKeys.has(c.designId))
    .reduce((acc, c) => acc + cardAllFiles(c).length, 0);

  if (!state.multiSelectMode) {
    toolbarWrap.innerHTML = `
      <div class="tm2-toolbar">
        ${state.activeSeriesView ? `
          <button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="exit-series" title="返回全部书架">
            <i class="fa-solid fa-chevron-left"></i>
          </button>
        ` : ''}
        <div class="tm2-search-wrap">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="text" id="tm2-search-box" class="text_pole tm2-search-input"
                 placeholder="搜索美化" title="搜索款名、作者、系列、版本、风格和备注"
                 value="${escapeHtml(state.searchQuery)}" />
          <button type="button" id="tm2-search-clear-btn" class="tm2-search-clear" data-action="clear-search"
                  style="display:${state.searchQuery ? 'flex' : 'none'};" title="清空搜索">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        ${rollCfg.enabled ? `<button type="button" id="tm2-random-roll-btn"
                class="menu_button menu_button_icon tm2-icon-btn ${hasCustomRollScope(rollCfg) ? 'tm2-active' : ''}"
                data-action="random-roll" title="${escapeHtml(formatRollScopeTooltip(rollCfg))}" aria-label="主题随机 Roll">
          <i class="fa-solid fa-dice tm2-roll-dice-icon"></i>
        </button>` : ''}
        ${getRecognitionConfig().enabled ? `<button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="auto-recognition" title="单击打开自定义识别设置，双击整理未归属文件" aria-label="自定义识别整理"><i class="fa-solid fa-wand-magic-sparkles"></i></button>` : ''}
        <button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="open-settings" title="主题管理设置" aria-label="主题管理设置"><i class="fa-solid fa-gear"></i></button>
        <span class="menu_button menu_button_icon tm2-icon-btn tm2-sort-control" title="排序方式">
          <i class="fa-solid fa-arrow-down-a-z" aria-hidden="true"></i>
          <select id="tm2-sort-select" aria-label="排序方式" title="最近导入：没有导入记录的旧文件按最近修改时间估算">
            ${[['name-asc','名称 A–Z'], ['name-desc','名称 Z–A'], ['modified','最近修改'], ['used','最近使用'], ['imported','最近导入']].map(([value, label]) => `<option value="${value}" ${state.sortBy === value ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
        </span>
        <button type="button" id="tm2-filter-toggle-btn"
                class="menu_button menu_button_icon tm2-icon-btn ${state.filterPanelOpen || state.selectedAuthors.length || state.selectedStyles.length || state.onlyFavorites ? 'tm2-active' : ''}"
                data-action="toggle-filter" title="展开/收起标签筛选">
          <i class="fa-solid fa-sliders"></i>
        </button>
        <button type="button" class="menu_button menu_button_icon tm2-icon-btn"
                data-action="enter-multiselect" title="进入多选模式（批量设置标签/作者/系列、批量导出原美化文件 zip、批量删除）">
          <i class="fa-solid fa-square-check"></i>
        </button>
      </div>
    `;

    const searchInput = toolbarWrap.querySelector('#tm2-search-box');
    const clearBtn = toolbarWrap.querySelector('#tm2-search-clear-btn');
    if (searchInput) {
      searchInput.addEventListener('compositionstart', () => {
        state.isComposing = true;
      });
      searchInput.addEventListener('compositionend', (e) => {
        state.isComposing = false;
        state.searchQuery = e.target.value;
        if (clearBtn) clearBtn.style.display = state.searchQuery ? 'flex' : 'none';
        renderBodyOnly(panel);
      });
      searchInput.addEventListener('input', (e) => {
        if (state.isComposing || e.isComposing) return;
        state.searchQuery = e.target.value;
        if (clearBtn) clearBtn.style.display = state.searchQuery ? 'flex' : 'none';
        renderBodyOnly(panel);
      });
    }
  } else {
    toolbarWrap.innerHTML = `
      <div class="tm2-toolbar" style="justify-content:space-between;">
        <span style="font-size:12px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
          已选 ${state.checkedDesignKeys.size} 张卡 (${selectedFilesCount} 个文件)
        </span>
          <div style="display:flex;gap:4px;flex-shrink:0;">
            ${rollCfg.enabled ? '<button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="random-roll-selected" title="在已选卡片中随机 Roll"><i class="fa-solid fa-dice tm2-roll-dice-icon"></i></button>' : ''}
            <button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="batch-select-all" title="全选/取消全选"><i class="fa-solid fa-check-double"></i></button>
            <button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="batch-organize" title="批量设置卡片标签/作者/系列"><i class="fa-solid fa-tag"></i></button>
            <button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="batch-fav" title="批量收藏"><i class="fa-solid fa-star"></i></button>
            <button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="batch-export-zip" title="导出所选卡片/系列包含的全部原版酒馆美化文件 (.zip)"><i class="fa-solid fa-file-zipper"></i></button>
            <button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="start-batch-del" title="批量删除所选文件"><i class="fa-solid fa-trash"></i></button>
            <button type="button" class="menu_button menu_button_icon tm2-icon-btn" data-action="exit-multiselect" title="退出多选"><i class="fa-solid fa-xmark"></i></button>
          </div>
      </div>
    `;
  }
}

function renderBodyOnly(panel) {
  if (!panel) return;
  let bodyWrap = panel.querySelector('.tm2-body-host');
  if (!bodyWrap) {
    bodyWrap = document.createElement('div');
    bodyWrap.className = 'tm2-body-host';
    panel.appendChild(bodyWrap);
  }

  const select = document.getElementById('themes');
  const currentTheme = select ? select.value : (power_user?.theme || '');
  const allCards = buildDesignCards();

  if (currentTheme) {
    for (const c of allCards) {
      if (c.variants.some(v => variantMatchesFile(v, currentTheme))) {
        if (!c.variants.some(v => variantMatchesFile(v, state.selectedVariantByDesign[c.designId]))) {
          state.selectedVariantByDesign[c.designId] = currentTheme;
        }
        break;
      }
    }
  }

  const allAuthors = Array.from(new Set(allCards.map(c => c.author).filter(a => a && !['未整理', '未署名'].includes(a))));
  const allStyles = Array.from(new Set(allCards.flatMap(c => c.styles).filter(Boolean)));

  const filteredCards = allCards.filter(matchesCardFilters);

  const lib = getLibrary();
  const key = JSON.stringify([state.searchQuery, state.selectedAuthors, state.selectedStyles, state.onlyFavorites, state.activeSeriesView, state.sortBy]);
  if (state.filterKey !== key) { state.page = 1; state.filterKey = key; }
  const shelfEntries = buildSortedShelfEntries(filteredCards, currentTheme);
  const totalPages = Math.max(1, Math.ceil(shelfEntries.length / state.pageSize));
  state.page = Math.max(1, Math.min(state.page, totalPages));
  const pageEntries = shelfEntries.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);

  const renderCardHtml = (card, stackMeta = null) => {
    const activeVar = getActiveVariant(card, currentTheme);
    const curFile = activeVar?.fileName || '';
    const isCurrent = card.variants.some(v => variantMatchesFile(v, currentTheme));
    const isChecked = stackMeta
      ? stackMeta.cards.every(c => state.checkedDesignKeys.has(c.designId))
      : state.checkedDesignKeys.has(card.designId);

    const uniqueColors = [];
    for (const v of card.variants) {
      if (!uniqueColors.some(u => u.key === variantGroupKey(v))) {
        uniqueColors.push({ key: variantGroupKey(v), color: v.color, colorHex: v.colorHex, colorTransparent: v.colorTransparent, label: v.label });
      }
    }
    const curColor = activeVar?.color || '默认';
    const curGroup = activeVar ? variantGroupKey(activeVar) : '';
    const hasAnyDayNight = card.variants.some(v => v.mode === 'day' || v.mode === 'night' || v.mode === 'auto');
    const hasDay = activeVar && Boolean(findModeTarget(card.variants, activeVar, 'day'));
    const hasNight = activeVar && Boolean(findModeTarget(card.variants, activeVar, 'night'));
    const effectivePreview = activeVar?.previewUrl;

    const swatchCss = resolveColorDotStyle(curColor, activeVar?.colorHex);
    const bgStyle = card.isUnorganized || activeVar?.colorTransparent
      ? 'color-mix(in srgb, #888888 22%, var(--SmartThemeBlurTintColor))'
      : `color-mix(in srgb, ${swatchCss} 26%, var(--SmartThemeBlurTintColor))`;
    const isRenaming = state.renamingCardKey === card.designId;

    const innerCard = `
      <div class="tm2-card ${getLibrary().cardStyle === 'overlay' ? 'tm2-card-overlay' : ''} ${isCurrent ? 'tm2-card-current' : ''} ${state.multiSelectMode && isChecked ? 'tm2-card-checked' : ''}"
           data-card-id="${escapeHtml(card.designId)}"
           data-series="${stackMeta ? escapeHtml(stackMeta.seriesName) : ''}"
           data-value="${escapeHtml(curFile)}">
        <div class="tm2-preview" data-action="${stackMeta ? 'apply-or-open' : 'preview-activate'}" ${!stackMeta ? 'title="单击应用，双击更换预览图"' : ''} style="background: ${bgStyle};">
          ${effectivePreview ? `
            <img src="${escapeHtml(effectivePreview)}" class="tm2-preview-img" alt="${escapeHtml(card.name)}" loading="lazy" decoding="async" />
          ` : `
            <div class="tm2-wire-bar" style="width: 68%;"></div>
            <div class="tm2-wire-bar tm2-wire-right" style="width: 46%;"></div>
            <div class="tm2-wire-bar" style="width: 58%;"></div>
          `}
          ${state.multiSelectMode ? `
            <div class="tm2-check-badge ${isChecked ? 'tm2-checked' : ''}">
              ${isChecked ? '<i class="fa-solid fa-check"></i>' : ''}
            </div>
          ` : (!stackMeta ? `
            <button type="button" class="tm2-fav-btn ${card.favorite ? 'tm2-fav-on' : ''}" data-action="toggle-fav" title="收藏此卡片" aria-label="收藏此卡片" aria-pressed="${card.favorite ? 'true' : 'false'}">
              <i class="${card.favorite ? 'fa-solid' : 'fa-regular'} fa-star"></i>
            </button>
          ` : '')}
          <div class="tm2-top-right-badge">
            ${stackMeta ? `<span class="tm2-pill-count">${stackMeta.cards.length}</span>` : `
              ${card.boundScripts?.length ? `<span class="tm2-link-badge tm2-script-badge" title="已绑定 ${card.boundScripts.length} 个脚本"><i class="fa-solid fa-code"></i></span>` : ''}
              ${activeVar?.boundBackground ? `<span class="tm2-link-badge" title="已绑定背景：${escapeHtml(activeVar.boundBackground)}"><i class="fa-solid fa-link"></i></span>` : ''}
              ${(!state.multiSelectMode && effectivePreview) ? `<button type="button" class="tm2-preview-zoom-btn" data-action="view-preview" title="放大查看预览图" aria-label="放大查看预览图"><i class="fa-solid fa-magnifying-glass-plus"></i></button>` : ''}
            `}
          </div>
        </div>

        <div class="tm2-card-body">
          <div class="tm2-title-row">
            ${isRenaming ? `
              <div style="display:flex;align-items:center;gap:3px;width:100%;">
                <input type="text" id="tm2-inline-rename-inp" class="text_pole" value="${escapeHtml(state.renameInputValue)}"
                       style="flex:1;min-width:0;height:24px !important;padding:2px 6px !important;font-size:12px !important;margin:0 !important;" />
                <button type="button" class="tm2-action-icon" data-action="confirm-rename" style="max-width:24px;"><i class="fa-solid fa-check"></i></button>
                <button type="button" class="tm2-action-icon" data-action="cancel-rename" style="max-width:24px;"><i class="fa-solid fa-xmark"></i></button>
              </div>
            ` : `
              <div class="tm2-title-name">
                <div class="tm2-design-title" data-action="apply-or-open" title="${escapeHtml(curFile)}">${escapeHtml(stackMeta ? (stackMeta.seriesName + ' · 系列') : card.name)}</div>
                ${!stackMeta && card.note ? `<button type="button" class="tm2-card-note" data-action="show-note" aria-label="查看备注" aria-expanded="false"><i class="fa-regular fa-note-sticky" aria-hidden="true"></i></button>` : ''}
              </div>
              ${(!state.multiSelectMode && !stackMeta) ? `
                <details class="tm2-inline-actions tm2-card-menu">
                  <summary class="tm2-action-icon tm2-menu-trigger" title="卡片操作" aria-label="卡片操作"><i class="fa-solid fa-ellipsis"></i></summary>
                  <div class="tm2-menu-actions">
                    <button type="button" class="tm2-action-icon" data-action="start-rename" title="重命名卡片" aria-label="重命名卡片"><i class="fa-solid fa-pen"></i></button>
                    <button type="button" class="tm2-action-icon" data-action="open-organize" title="整理卡片与版本" aria-label="整理卡片与版本"><i class="fa-solid fa-tag"></i></button>
                    <button type="button" class="tm2-action-icon" data-action="start-del" title="删除卡片及其全部美化文件" aria-label="删除卡片及其全部美化文件"><i class="fa-solid fa-trash"></i></button>
                  </div>
                </details>
              ` : ''}
            `}
          </div>

          ${card.styles.length || (card.author && !['未署名', '未整理'].includes(card.author)) ? `<div class="tm2-style-row">
            ${card.styles.map(st => `
              <span class="tm2-style-chip">${escapeHtml(st)}</span>
            `).join('')}
                ${card.author && !['未署名', '未整理'].includes(card.author) ? `<span class="tm2-author-inline">${escapeHtml(card.author)}</span>` : ''}
          </div>` : ''}

          ${(!stackMeta && (uniqueColors.length > 1 || uniqueColors.some(u => u.label) || hasAnyDayNight)) ? `
            <div class="tm2-control-row">
              <div class="tm2-color-list">
                ${uniqueColors.filter(cItem => cItem.label || !cItem.colorTransparent || uniqueColors.length > 1).map(cItem => cItem.label ? `
                  <button type="button"
                          class="tm2-version-label-btn ${cItem.key === curGroup ? 'tm2-version-label-active' : ''}"
                          data-action="select-color"
                          data-color="${escapeHtml(cItem.key)}"
                          title="切换版本：${escapeHtml(cItem.label)}">
                    ${escapeHtml(cItem.label)}
                  </button>
                ` : `
                  <button type="button"
                          class="tm2-color-dot-hit ${cItem.key === curGroup ? 'tm2-color-active' : ''}"
                          data-action="select-color"
                          data-color="${escapeHtml(cItem.key)}"
                          title="${cItem.colorTransparent ? '切换无颜色版本' : '切换颜色版本'}">
                    <span class="tm2-color-pill ${cItem.colorTransparent ? 'tm2-transparent-swatch' : ''}" ${cItem.colorTransparent ? '' : `style="background: ${resolveColorDotStyle(cItem.color, cItem.colorHex)};"`}></span>
                  </button>
                `).join('')}
              </div>
              ${activeVar?.mode === 'auto' ? `
                <span class="tm2-mode-auto-indicator" title="此文件的 CSS 会自动适配系统日夜" aria-label="CSS 自动适配日夜"><i class="fa-solid fa-circle-half-stroke" aria-hidden="true"></i><span>自动</span></span>
              ` : activeVar?.mode === 'day' || activeVar?.mode === 'night' ? `
                <div class="tm2-mode-group ${lib.followSystem ? 'tm2-mode-following' : ''}" ${lib.followSystem ? 'title="日夜跟随系统已开启"' : ''}>
                  <button type="button"
                          class="tm2-mode-btn ${activeVar?.mode === 'day' ? 'tm2-mode-active' : ''} ${!hasDay ? 'tm2-mode-unavailable' : ''}"
                          data-action="select-mode"
                          data-mode="day"
                          title="${lib.followSystem ? '日夜跟随系统已开启' : '日间版本'}"
                          ${lib.followSystem ? 'disabled' : ''}>
                    <i class="fa-solid fa-sun"></i>
                  </button>
                  <button type="button"
                          class="tm2-mode-btn ${activeVar?.mode === 'night' ? 'tm2-mode-active' : ''} ${!hasNight ? 'tm2-mode-unavailable' : ''}"
                          data-action="select-mode"
                          data-mode="night"
                          title="${lib.followSystem ? '日夜跟随系统已开启' : '夜间版本'}"
                          ${lib.followSystem ? 'disabled' : ''}>
                    <i class="fa-solid fa-moon"></i>
                  </button>
                </div>
              ` : ''}
            </div>
          ` : ''}
        </div>

      </div>
    `;

    if (!stackMeta) return innerCard;
    return `
      <div class="tm2-stack-wrap">
        <div class="tm2-stack-layer-2" style="background: ${bgStyle};"></div>
        <div class="tm2-stack-layer-1" style="background: ${bgStyle};"></div>
        ${innerCard}
      </div>
    `;
  };

  bodyWrap.innerHTML = `
    ${state.filterPanelOpen ? `
      <div class="tm2-filter-panel">
        <div class="tm2-tag-row">
          <span class="tm2-row-label">作者</span>
          ${allAuthors.map(a => `
            <button type="button" class="tm2-tag-btn ${state.selectedAuthors.includes(a) ? 'tm2-selected' : ''}"
                    data-action="filter-author" data-author="${escapeHtml(a)}">
              <span>${escapeHtml(a)}</span>
            </button>
          `).join('')}
          ${state.selectedAuthors.length === 1 ? `
            <div class="tm2-tag-tools">
              ${state.editingAuthorTag ? `
                <input class="text_pole tm2-tag-edit tm2-author-edit" aria-label="作者名称" value="${escapeHtml(state.authorTagDraft)}">
                <button type="button" class="tm2-tag-tool" data-action="save-author-tag" title="保存"><i class="fa-solid fa-check"></i></button>
                <button type="button" class="tm2-tag-tool" data-action="cancel-author-tag" title="取消"><i class="fa-solid fa-xmark"></i></button>
              ` : state.deletingAuthorTag ? `
                <span>移除作者？</span>
                <button type="button" class="tm2-tag-tool" data-action="confirm-delete-author-tag" title="确认移除"><i class="fa-solid fa-check"></i></button>
                <button type="button" class="tm2-tag-tool" data-action="cancel-author-tag" title="取消"><i class="fa-solid fa-xmark"></i></button>
              ` : `
                <button type="button" class="tm2-tag-tool" data-action="edit-author-tag" title="重命名作者"><i class="fa-solid fa-pen"></i></button>
                <button type="button" class="tm2-tag-tool" data-action="delete-author-tag" title="移除作者，保留卡片"><i class="fa-solid fa-xmark"></i></button>
              `}
            </div>
          ` : ''}
          ${state.selectedAuthors.length > 1 ? '<button type="button" class="tm2-tag-tool" data-action="reset-author-filters" title="清除作者筛选" aria-label="清除作者筛选"><i class="fa-solid fa-rotate-right"></i></button>' : ''}
        </div>
        <div class="tm2-tag-row">
          <span class="tm2-row-label">风格</span>
          <button type="button" class="tm2-tag-btn ${state.onlyFavorites ? 'tm2-selected' : ''}"
                  data-action="toggle-only-fav">
            <span>收藏</span>
          </button>
          ${allStyles.map(s => `
            <button type="button" class="tm2-tag-btn ${state.selectedStyles.includes(s) ? 'tm2-selected' : ''}"
                    data-action="filter-style" data-style="${escapeHtml(s)}">
              <span>${escapeHtml(s)}</span>
            </button>
          `).join('')}
          ${state.selectedStyles.length === 1 ? `
            <div class="tm2-tag-tools">
              ${state.editingStyleTag ? `
                <input class="text_pole tm2-tag-edit" aria-label="标签名称" value="${escapeHtml(state.styleTagDraft)}">
                <button type="button" class="tm2-tag-tool" data-action="save-style-tag" title="保存"><i class="fa-solid fa-check"></i></button>
                <button type="button" class="tm2-tag-tool" data-action="cancel-style-tag" title="取消"><i class="fa-solid fa-xmark"></i></button>
              ` : state.deletingStyleTag ? `
                <span>移除标签？</span>
                <button type="button" class="tm2-tag-tool" data-action="confirm-delete-style-tag" title="确认移除"><i class="fa-solid fa-check"></i></button>
                <button type="button" class="tm2-tag-tool" data-action="cancel-style-tag" title="取消"><i class="fa-solid fa-xmark"></i></button>
              ` : `
                <button type="button" class="tm2-tag-tool" data-action="edit-style-tag" title="重命名标签"><i class="fa-solid fa-pen"></i></button>
                <button type="button" class="tm2-tag-tool" data-action="delete-style-tag" title="移除标签，保留卡片"><i class="fa-solid fa-xmark"></i></button>
              `}
            </div>
          ` : ''}
          ${state.selectedStyles.length + Number(state.onlyFavorites) > 1 ? '<button type="button" class="tm2-tag-tool" data-action="reset-style-filters" title="清除风格和收藏筛选" aria-label="清除风格和收藏筛选"><i class="fa-solid fa-rotate-right"></i></button>' : ''}
        </div>
      </div>
    ` : ''}

    ${!state.filterPanelOpen && (state.selectedAuthors.length > 0 || state.selectedStyles.length > 0 || state.onlyFavorites) ? `
      <div class="tm2-active-chips">
        ${state.selectedAuthors.map(a => `
          <button type="button" class="tm2-tag-btn tm2-selected" data-action="filter-author" data-author="${escapeHtml(a)}">
            <span>作者: ${escapeHtml(a)}</span> <i class="fa-solid fa-xmark" style="font-size:10px;"></i>
          </button>
        `).join('')}
        ${state.selectedStyles.map(s => `
          <button type="button" class="tm2-tag-btn tm2-selected" data-action="filter-style" data-style="${escapeHtml(s)}">
            <span>风格: ${escapeHtml(s)}</span> <i class="fa-solid fa-xmark" style="font-size:10px;"></i>
          </button>
        `).join('')}
        ${state.onlyFavorites ? `
          <button type="button" class="tm2-tag-btn tm2-selected" data-action="toggle-only-fav">
            <span>收藏</span> <i class="fa-solid fa-xmark" style="font-size:10px;"></i>
          </button>
        ` : ''}
      </div>
    ` : ''}

    <div class="tm2-shelf-grid" ${Number.isInteger(getLibrary().cardHeight) && getLibrary().cardHeight >= 180 && getLibrary().cardHeight <= 600 ? `style="--tm2-card-height:${getLibrary().cardHeight}px"` : ''}>
      ${pageEntries.map(entry => entry.type === 'card'
        ? renderCardHtml(entry.card)
        : renderCardHtml(entry.coverCard, entry)
      ).join('')}
    </div>
    <div class="tm2-pagination" aria-label="分页">
      <span class="paginationjs-nav tm2-page-count">${shelfEntries.length ? (state.page - 1) * state.pageSize + 1 : 0}-${Math.min(state.page * state.pageSize, shelfEntries.length)} .. ${shelfEntries.length}</span>
      <div class="paginationjs-pages tm2-page-buttons">
        <button type="button" class="menu_button" data-action="page" data-page="1" ${state.page === 1 ? 'disabled' : ''} aria-label="首页"><i class="fa-solid fa-angles-left"></i></button>
        <button type="button" class="menu_button" data-action="page" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''} aria-label="上一页"><i class="fa-solid fa-chevron-left"></i></button>
        <button type="button" class="menu_button" data-action="page" data-page="${state.page + 1}" ${state.page === totalPages ? 'disabled' : ''} aria-label="下一页"><i class="fa-solid fa-chevron-right"></i></button>
        <button type="button" class="menu_button" data-action="page" data-page="${totalPages}" ${state.page === totalPages ? 'disabled' : ''} aria-label="末页"><i class="fa-solid fa-angles-right"></i></button>
      </div>
      <select class="text_pole tm2-page-size" aria-label="每页数量">${[4, 8, 12, 16, 20].map(n => `<option value="${n}" ${state.pageSize === n ? 'selected' : ''}>${n} / 页</option>`).join('')}</select>
    </div>
  `;

  const renameInp = bodyWrap.querySelector('#tm2-inline-rename-inp');
  if (renameInp) {
    renameInp.focus();
    renameInp.addEventListener('input', e => { state.renameInputValue = e.target.value; });
  }
}

// 面板事件委托
function bindPanelEvents(panel) {
  let recognitionClickTimer;
  let rollClickTimer;
  let notePopover = null;
  let noteAnchor = null;
  let notePinned = false;
  function hideNotePopover() {
    noteAnchor?.setAttribute('aria-expanded', 'false');
    noteAnchor?.removeAttribute('aria-describedby');
    notePopover?.remove();
    notePopover = null;
    noteAnchor = null;
    notePinned = false;
  }
  function showNotePopover(button, pinned = false) {
    const cardId = button.closest('.tm2-card')?.getAttribute('data-card-id');
    const note = buildDesignCards().find(card => card.designId === cardId)?.note;
    if (!note) return;
    hideNotePopover();
    noteAnchor = button;
    notePinned = pinned;
    notePopover = document.createElement('div');
    notePopover.className = 'tm2-note-popover';
    notePopover.id = 'tm2-note-popover';
    notePopover.setAttribute('role', 'tooltip');
    const content = document.createElement('div');
    content.className = 'tm2-note-popover-content';
    content.textContent = note;
    notePopover.appendChild(content);
    document.body.appendChild(notePopover);
    button.setAttribute('aria-expanded', 'true');
    button.setAttribute('aria-describedby', 'tm2-note-popover');
    const rect = button.getBoundingClientRect();
    const width = notePopover.offsetWidth;
    const height = notePopover.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + rect.width / 2 - width / 2));
    const above = rect.top >= height + 12;
    notePopover.dataset.placement = above ? 'above' : 'below';
    notePopover.style.setProperty('--tm2-note-arrow-x', `${Math.max(14, Math.min(width - 14, rect.left + rect.width / 2 - left))}px`);
    notePopover.style.left = `${left}px`;
    notePopover.style.top = `${Math.max(8, above ? rect.top - height - 8 : Math.min(window.innerHeight - height - 8, rect.bottom + 8))}px`;
  }
  panel.addEventListener('pointerover', event => {
    const button = event.target.closest('.tm2-card-note');
    if (button && event.pointerType === 'mouse' && !notePinned && button !== noteAnchor) showNotePopover(button);
  });
  panel.addEventListener('pointerout', event => {
    if (!notePinned && noteAnchor && event.target.closest('.tm2-card-note') === noteAnchor && !noteAnchor.contains(event.relatedTarget)) hideNotePopover();
  });
  document.addEventListener('pointerdown', event => {
    if (notePopover && !notePopover.contains(event.target) && !event.target.closest('.tm2-card-note')) hideNotePopover();
  });
  document.addEventListener('scroll', event => { if (notePopover && !notePopover.contains(event.target)) hideNotePopover(); }, true);
  window.addEventListener('resize', hideNotePopover);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && notePopover) hideNotePopover(); });
  const imgInput = document.createElement('input');
  imgInput.type = 'file';
  imgInput.accept = 'image/*';
  imgInput.multiple = true;
  imgInput.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
  document.body.appendChild(imgInput);
  let uploadTargetFiles = null;
  let uploadActiveFile = null;
  let previewClickTimer = null;
  let lastPreviewTouchTap = null;
  let suppressedPreviewClick = null;
  let pickerCooldownUntil = 0;
  let activePointerTrack = null;
  let lastDragSuppressUntil = 0;
  let lastScrollSuppressUntil = 0;

  document.getElementById('user-settings-block')?.addEventListener('scroll', () => {
    lastScrollSuppressUntil = Date.now() + 200;
    clearTimeout(previewClickTimer);
  }, { passive: true });

  panel.addEventListener('pointerdown', event => {
    activePointerTrack = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
  }, { passive: true });

  panel.addEventListener('pointermove', event => {
    if (!activePointerTrack || activePointerTrack.id !== event.pointerId || activePointerTrack.moved) return;
    if (Math.hypot(event.clientX - activePointerTrack.x, event.clientY - activePointerTrack.y) > 10) {
      activePointerTrack.moved = true;
      lastDragSuppressUntil = Date.now() + 360;
      clearTimeout(previewClickTimer);
      lastPreviewTouchTap = null;
    }
  }, { passive: true });

  panel.addEventListener('pointercancel', () => {
    activePointerTrack = null;
    clearTimeout(previewClickTimer);
  }, { passive: true });

  function isGestureSuppressed() {
    const now = Date.now();
    return Boolean(activePointerTrack?.moved || now < lastDragSuppressUntil || now < lastScrollSuppressUntil);
  }

  function openPreviewImagePicker(card, activeFile) {
    if (!card || state.multiSelectMode) return;
    const now = Date.now();
    if (now < pickerCooldownUntil) return;
    const activeVar = card.variants.find(variant => variantMatchesFile(variant, activeFile));
    uploadActiveFile = activeVar ? variantFiles(activeVar) : (activeFile ? [activeFile] : []);
    uploadTargetFiles = card.variants.map(variant => variantFiles(variant));
    if (uploadActiveFile.length && uploadTargetFiles.length) {
      pickerCooldownUntil = now + 450;
      imgInput.value = '';
      imgInput.click();
    }
  }

  panel.addEventListener('dblclick', e => {
    const preview = e.target.closest('.tm2-preview[data-action="preview-activate"]');
    if (!preview || e.target.closest('button') || state.multiSelectMode) return;
    if (suppressedPreviewClick && Date.now() < suppressedPreviewClick.until) {
      e.preventDefault();
      return;
    }
    e.preventDefault();
    clearTimeout(previewClickTimer);
    const cardElement = preview.closest('.tm2-card');
    const card = buildDesignCards().find(c => c.designId === cardElement?.getAttribute('data-card-id'));
    openPreviewImagePicker(card, cardElement?.getAttribute('data-value'));
  });

  panel.addEventListener('pointerup', event => {
    const wasMoved = Boolean(activePointerTrack && activePointerTrack.id === event.pointerId && activePointerTrack.moved);
    if (activePointerTrack?.id === event.pointerId) activePointerTrack = null;
    if (wasMoved || isGestureSuppressed()) {
      lastPreviewTouchTap = null;
      return;
    }
    if (event.pointerType !== 'touch') return;
    const preview = event.target.closest('.tm2-preview[data-action="preview-activate"]');
    if (!preview || event.target.closest('button') || state.multiSelectMode) {
      lastPreviewTouchTap = null;
      return;
    }
    const cardElement = preview.closest('.tm2-card');
    const cardId = cardElement?.getAttribute('data-card-id');
    const activeFile = cardElement?.getAttribute('data-value');
    const now = Date.now();
    if (lastPreviewTouchTap?.cardId === cardId && now - lastPreviewTouchTap.at <= 320) {
      clearTimeout(previewClickTimer);
      lastPreviewTouchTap = null;
      suppressedPreviewClick = { cardId, until: now + 360 };
      const card = buildDesignCards().find(item => item.designId === cardId);
      openPreviewImagePicker(card, activeFile);
    } else {
      lastPreviewTouchTap = { cardId, at: now };
    }
  });

  imgInput.addEventListener('change', async e => {
    const images = Array.from(e.target.files || []);
    const orderedGroups = uploadTargetFiles ? [...uploadTargetFiles] : [];
    const activeGroup = uploadActiveFile ? [...uploadActiveFile] : [];
    imgInput.value = '';
    if (!images.length || !orderedGroups.length) return;
    uploadTargetFiles = null;
    uploadActiveFile = null;
    if (images.length > orderedGroups.length) {
      toastr.warning(`选择了 ${images.length} 张图片，但此卡片只有 ${orderedGroups.length} 个版本，请重新选择`);
      return;
    }
    const targetGroups = images.length === 1 ? [activeGroup] : orderedGroups.slice(0, images.length);
    toastr.info('正在处理预览图…');
    try {
      const contents = await Promise.all(images.map(readPreviewImage));
      if (targetGroups.some(group => !group.length || group.some(file => !state.themesMap[file]))) { toastr.warning('部分美化文件已不存在，请重新选择图片'); return; }
      const lib = getLibrary();
      targetGroups.forEach((group, index) => {
        for (const file of group) {
          lib.themes[file] = lib.themes[file] || {};
          lib.themes[file].previewUrl = contents[index];
          lib.themes[file].previewCompressionVersion = PREVIEW_COMPRESSION_VERSION;
        }
      });
      saveLibrary();
      renderBodyOnly(panel);
      showToast(images.length === 1 ? '已更新预览图' : `已按版本顺序更新 ${images.length} 张预览图`);
    } catch (error) {
      console.error('[ThemeManager] 读取预览图失败', error);
      toastr.error(error.message || '无法读取或保存图片，请重新选择');
    }
  });

  for (const type of ['mousedown', 'touchstart']) {
    panel.addEventListener(type, e => {
      if (e.target.closest('[data-action="batch-organize"], [data-action="open-organize"]')) e.stopPropagation();
    }, { passive: true });
  }

  document.addEventListener('pointerdown', e => {
    panel.querySelectorAll('.tm2-card-menu[open]').forEach(menu => {
      if (!menu.contains(e.target)) menu.open = false;
    });
  });
  panel.addEventListener('pointerdown', () => panel.classList.remove('tm2-keyboard-focus'));
  panel.addEventListener('keydown', e => {
    if (e.key === 'Tab') panel.classList.add('tm2-keyboard-focus');
    if (e.key === 'Escape') panel.querySelectorAll('.tm2-card-menu[open]').forEach(menu => { menu.open = false; });
    if (!e.target.matches('.tm2-tag-edit')) return;
    const author = e.target.classList.contains('tm2-author-edit');
    if (e.key === 'Enter') { e.preventDefault(); panel.querySelector(author ? '[data-action="save-author-tag"]' : '[data-action="save-style-tag"]')?.click(); }
    if (e.key === 'Escape') { e.preventDefault(); panel.querySelector(author ? '[data-action="cancel-author-tag"]' : '[data-action="cancel-style-tag"]')?.click(); }
  });

  panel.addEventListener('change', e => {
    if (e.target.matches('#tm2-sort-select')) {
      state.sortBy = e.target.value;
      getLibrary().view = { ...(getLibrary().view || {}), sortBy: state.sortBy };
      saveSettingsDebounced();
      if (!panel.classList.contains('tm2-keyboard-focus')) e.target.blur();
      renderBodyOnly(panel);
    } else if (e.target.matches('.tm2-page-size')) {
      const size = Number(e.target.value);
      if (![4, 8, 12, 16, 20].includes(size)) return;
      state.pageSize = size;
      state.page = 1;
      getLibrary().view = { ...(getLibrary().view || {}), pageSize: size };
      saveSettingsDebounced();
      renderBodyOnly(panel);
      document.getElementById('user-settings-block')?.scrollTo({ top: 0 });
    }
  });

  panel.addEventListener('click', async (e) => {
    const actionEl = e.target.closest('[data-action]');
    const cardEl = e.target.closest('.tm2-card');

    if (state.multiSelectMode && cardEl && !e.target.closest('.tm2-toolbar') && !e.target.closest('[data-action="show-note"]')) {
      const series = cardEl.getAttribute('data-series');
      const allCards = buildDesignCards();
      if (series) {
        const sCards = allCards.filter(c => c.series === series);
        const allChecked = sCards.every(c => state.checkedDesignKeys.has(c.designId));
        sCards.forEach(c => allChecked ? state.checkedDesignKeys.delete(c.designId) : state.checkedDesignKeys.add(c.designId));
      } else {
        const id = cardEl.getAttribute('data-card-id');
        if (state.checkedDesignKeys.has(id)) state.checkedDesignKeys.delete(id);
        else state.checkedDesignKeys.add(id);
      }
      renderToolbar(panel);
      renderBodyOnly(panel);
      return;
    }

    if (!actionEl) return;
    const action = actionEl.getAttribute('data-action');
    if (isGestureSuppressed() && ['preview-activate', 'apply-or-open', 'select-color', 'select-mode'].includes(action)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const openMenu = actionEl.closest('.tm2-card-menu');
    if (openMenu) openMenu.open = false;
    const cardId = cardEl?.getAttribute('data-card-id');
    const curFile = cardEl?.getAttribute('data-value') || '';
    const needCards = Boolean(cardId) || ['batch-select-all', 'batch-organize', 'batch-fav', 'batch-export-zip', 'start-batch-del', 'confirm-batch-del', 'save-author-tag', 'confirm-delete-author-tag', 'save-style-tag', 'confirm-delete-style-tag'].includes(action);
    const allCards = needCards ? buildDesignCards() : [];
    const cardObj = cardId ? allCards.find(c => c.designId === cardId) : null;

    if (action === 'clear-search') {
      state.searchQuery = '';
      const inp = panel.querySelector('#tm2-search-box');
      if (inp) inp.value = '';
      actionEl.style.display = 'none';
      renderBodyOnly(panel);
    } else if (action === 'random-roll') {
      if (e.detail > 1) {
        clearTimeout(rollClickTimer);
        e.stopPropagation();
        openRollSettingsModal(panel);
      } else {
        rollClickTimer = setTimeout(() => { rollRandomTheme(panel); }, 250);
      }
    } else if (action === 'random-roll-selected') {
      await rollRandomTheme(panel, true);
    } else if (action === 'auto-recognition') {
      if (e.detail > 1) {
        clearTimeout(recognitionClickTimer);
        if (getRecognitionConfig().enabled) organizeRecognizedFiles(Object.keys(state.themesMap), panel);
        else openSettingsModal(panel, true);
      } else recognitionClickTimer = setTimeout(() => openSettingsModal(panel, true), 250);
    } else if (action === 'open-settings') {
      e.stopPropagation();
      openSettingsModal(panel);
    } else if (action === 'page') {
      state.page = Number(actionEl.getAttribute('data-page')) || 1;
      renderBodyOnly(panel);
      document.getElementById('user-settings-block')?.scrollTo({ top: 0 });
    } else if (action === 'toggle-filter') {
      state.filterPanelOpen = !state.filterPanelOpen;
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'toggle-only-fav') {
      state.onlyFavorites = !state.onlyFavorites;
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'exit-series') {
      state.activeSeriesView = null;
      const saved = state.seriesReturnPosition;
      const key = JSON.stringify([state.searchQuery, state.selectedAuthors, state.selectedStyles, state.onlyFavorites, null, state.sortBy]);
      if (saved && saved.filterKey === key) {
        state.page = saved.page;
        state.filterKey = key;
      }
      state.seriesReturnPosition = null;
      renderToolbar(panel);
      renderBodyOnly(panel);
      document.getElementById('user-settings-block')?.scrollTo({ top: saved?.scrollTop || 0 });
    } else if (action === 'enter-multiselect') {
      state.multiSelectMode = true;
      state.checkedDesignKeys.clear();
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'exit-multiselect') {
      state.multiSelectMode = false;
      state.checkedDesignKeys.clear();
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'batch-select-all') {
      if (state.checkedDesignKeys.size === allCards.length) state.checkedDesignKeys.clear();
      else allCards.forEach(c => state.checkedDesignKeys.add(c.designId));
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'batch-organize') {
      e.stopPropagation();
      const files = [...new Set(allCards.filter(c => state.checkedDesignKeys.has(c.designId)).flatMap(cardAllFiles))];
      const dIds = Array.from(state.checkedDesignKeys).filter(id => !id.startsWith('__'));
      if (files.length > 0) openOrganizeModal('batch', files, dIds, allCards, panel);
    } else if (action === 'batch-fav') {
      const cards = allCards.filter(c => state.checkedDesignKeys.has(c.designId));
      if (cards.length) {
        const favorite = cards.some(card => !card.favorite);
        cards.forEach(card => setCardFavorite(card, favorite));
        saveLibrary();
        renderBodyOnly(panel);
        showToast(favorite ? `已批量收藏 ${cards.length} 张卡片` : `已取消收藏 ${cards.length} 张卡片`, panel);
      }
    } else if (action === 'batch-export-zip') {
      const files = [...new Set(allCards.filter(c => state.checkedDesignKeys.has(c.designId)).flatMap(cardAllFiles))];
      if (files.length === 0) return;
      let entries;
      try {
        entries = await Promise.all(files.map(async fName => ({
          name: fName.endsWith('.json') ? fName : (fName + '.json'),
          content: JSON.stringify(await getCompleteTheme(fName), null, 4),
        })));
      } catch (error) { toastr.error(error.message || '无法读取完整美化文件'); return; }
      const zipBlob = buildStandardZipBlob(entries);
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SillyTavern-Themes-${files.length}files.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast(`已打包导出 ${files.length} 个原版酒馆美化文件 (.zip)`, panel);
    } else if (action === 'start-batch-del') {
      if (state.batchDeleteInProgress) return;
      const selectedCards = allCards.filter(c => state.checkedDesignKeys.has(c.designId));
      const files = [...new Set(selectedCards.flatMap(cardAllFiles))];
      if (!files.length) return;
      state.batchDeleteInProgress = true;
      try {
        const confirmed = await Popup.show.confirm('批量删除卡片', `确定删除所选 ${selectedCards.length} 张卡片及其全部 ${files.length} 个美化文件？<br>此操作无法撤销。`, { okButton: '删除', cancelButton: '取消' });
        if (confirmed !== POPUP_RESULT.AFFIRMATIVE) return;
        const lib = getLibrary();
        const select = document.getElementById('themes');
        const failed = [];
        for (const f of files) {
          try {
            const response = await fetch('/api/themes/delete', { method: 'POST', headers: getRequestHeaders(), body: JSON.stringify({ name: f }) });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            delete lib.themes[f];
            delete state.themesMap[f];
            const option = select && Array.from(select.options).find(o => o.value === f);
            option?.remove();
          } catch (error) {
            console.error('[ThemeManager] 删除美化文件失败:', f, error);
            failed.push(f);
          }
        }
        state.multiSelectMode = false;
        state.checkedDesignKeys.clear();
        saveLibrary();
        renderToolbar(panel);
        renderBodyOnly(panel);
        if (failed.length) toastr.error(`已删除 ${files.length - failed.length} 个文件，${failed.length} 个文件删除失败：${failed.join('、')}`);
        else showToast(`已批量删除 ${files.length} 个美化文件`);
      } finally { state.batchDeleteInProgress = false; }
    } else if (action === 'reset-author-filters') {
      state.selectedAuthors = [];
      state.editingAuthorTag = false;
      state.deletingAuthorTag = false;
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'reset-style-filters') {
      state.selectedStyles = [];
      state.onlyFavorites = false;
      state.editingStyleTag = false;
      state.deletingStyleTag = false;
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'filter-author') {
      const a = actionEl.getAttribute('data-author');
      if (state.selectedAuthors.includes(a)) state.selectedAuthors = state.selectedAuthors.filter(x => x !== a);
      else state.selectedAuthors.push(a);
      state.editingAuthorTag = false;
      state.deletingAuthorTag = false;
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'edit-author-tag') {
      const oldAuthor = state.selectedAuthors[0];
      if (isMobileViewport()) {
        const next = await openRenamePrompt({ title: '重命名作者', value: oldAuthor, placeholder: '输入作者名称' });
        if (next === null) return;
        const newAuthor = next.trim();
        if (!newAuthor) { toastr.error('作者名称不能为空'); return; }
        if (newAuthor === oldAuthor) return;
        const lib = getLibrary();
        for (const card of allCards.filter(c => c.author === oldAuthor)) {
          const id = card.isUnorganized ? ('d_' + Math.random().toString(36).slice(2, 10)) : card.designId;
          lib.designs[id] = { ...(lib.designs[id] || {}), name: card.name, author: newAuthor, series: card.series, styles: card.styles };
          for (const fileName of cardAllFiles(card)) lib.themes[fileName] = { ...(lib.themes[fileName] || {}), design: id };
        }
        state.selectedAuthors = [newAuthor];
        state.editingAuthorTag = false;
        state.deletingAuthorTag = false;
        saveLibrary();
        renderToolbar(panel);
        renderBodyOnly(panel);
        return;
      }
      state.editingAuthorTag = true;
      state.authorTagDraft = oldAuthor;
      renderBodyOnly(panel);
      const input = panel.querySelector('.tm2-author-edit');
      input?.focus();
      input?.select();
    } else if (action === 'delete-author-tag') {
      state.deletingAuthorTag = true;
      renderBodyOnly(panel);
    } else if (action === 'cancel-author-tag') {
      state.editingAuthorTag = false;
      state.deletingAuthorTag = false;
      renderBodyOnly(panel);
    } else if (action === 'save-author-tag' || action === 'confirm-delete-author-tag') {
      const oldAuthor = state.selectedAuthors[0];
      const newAuthor = action === 'save-author-tag' ? (panel.querySelector('.tm2-author-edit')?.value || '').trim() : '未署名';
      if (!newAuthor) { toastr.error('作者名称不能为空'); return; }
      const lib = getLibrary();
      for (const card of allCards.filter(c => c.author === oldAuthor)) {
        const id = card.isUnorganized ? ('d_' + Math.random().toString(36).slice(2, 10)) : card.designId;
        lib.designs[id] = { ...(lib.designs[id] || {}), name: card.name, author: newAuthor, series: card.series, styles: card.styles };
        for (const fileName of cardAllFiles(card)) lib.themes[fileName] = { ...(lib.themes[fileName] || {}), design: id };
      }
      state.selectedAuthors = action === 'save-author-tag' ? [newAuthor] : [];
      state.editingAuthorTag = false;
      state.deletingAuthorTag = false;
      saveLibrary();
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'filter-style') {
      const s = actionEl.getAttribute('data-style');
      if (state.selectedStyles.includes(s)) state.selectedStyles = state.selectedStyles.filter(tag => tag !== s);
      else state.selectedStyles.push(s);
      state.editingStyleTag = false;
      state.deletingStyleTag = false;
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'edit-style-tag') {
      const oldTag = state.selectedStyles[0];
      if (isMobileViewport()) {
        const next = await openRenamePrompt({ title: '重命名标签', value: oldTag, placeholder: '输入标签名称' });
        if (next === null) return;
        const newTag = next.trim();
        if (!newTag) { toastr.error('标签名称不能为空'); return; }
        if (newTag === oldTag) return;
        const lib = getLibrary();
        for (const card of allCards.filter(c => c.styles.includes(oldTag))) {
          const id = card.isUnorganized ? ('d_' + Math.random().toString(36).slice(2, 10)) : card.designId;
          const styles = [...new Set(card.styles.flatMap(tag => tag === oldTag ? [newTag] : [tag]))];
          lib.designs[id] = { ...(lib.designs[id] || {}), name: card.name, author: card.author, series: card.series, styles };
          for (const fileName of cardAllFiles(card)) {
            lib.themes[fileName] = { ...(lib.themes[fileName] || {}), design: id };
          }
        }
        state.selectedStyles = [newTag];
        state.editingStyleTag = false;
        state.deletingStyleTag = false;
        saveLibrary();
        renderToolbar(panel);
        renderBodyOnly(panel);
        return;
      }
      state.editingStyleTag = true;
      state.styleTagDraft = oldTag;
      renderBodyOnly(panel);
      const input = panel.querySelector('.tm2-tag-edit');
      input?.focus();
      input?.select();
    } else if (action === 'delete-style-tag') {
      state.deletingStyleTag = true;
      renderBodyOnly(panel);
    } else if (action === 'cancel-style-tag') {
      state.editingStyleTag = false;
      state.deletingStyleTag = false;
      renderBodyOnly(panel);
    } else if (action === 'save-style-tag' || action === 'confirm-delete-style-tag') {
      const oldTag = state.selectedStyles[0];
      const newTag = action === 'save-style-tag' ? (panel.querySelector('.tm2-tag-edit')?.value || '').trim() : '';
      if (action === 'save-style-tag' && !newTag) { toastr.error('标签名称不能为空'); return; }
      const lib = getLibrary();
      for (const card of allCards.filter(c => c.styles.includes(oldTag))) {
        const id = card.isUnorganized ? ('d_' + Math.random().toString(36).slice(2, 10)) : card.designId;
        const styles = [...new Set(card.styles.flatMap(tag => tag === oldTag ? (newTag ? [newTag] : []) : [tag]))];
        lib.designs[id] = { ...(lib.designs[id] || {}), name: card.name, author: card.author, series: card.series, styles };
        for (const fileName of cardAllFiles(card)) {
          lib.themes[fileName] = { ...(lib.themes[fileName] || {}), design: id };
        }
      }
      state.selectedStyles = newTag ? [newTag] : [];
      state.editingStyleTag = false;
      state.deletingStyleTag = false;
      saveLibrary();
      renderToolbar(panel);
      renderBodyOnly(panel);
    } else if (action === 'show-note' && cardObj?.note) {
      e.stopPropagation();
      if (notePinned && noteAnchor === actionEl) hideNotePopover();
      else showNotePopover(actionEl, true);
    } else if (action === 'preview-activate' && cardObj) {
      if (suppressedPreviewClick?.cardId === cardId && Date.now() < suppressedPreviewClick.until) {
        e.stopPropagation();
        return;
      }
      clearTimeout(previewClickTimer);
      const touchTap = lastPreviewTouchTap?.cardId === cardId && Date.now() - lastPreviewTouchTap.at < 100;
      const delay = touchTap ? 320 : 250;
      const tapRecord = touchTap ? lastPreviewTouchTap : null;
      previewClickTimer = setTimeout(() => {
        if (lastPreviewTouchTap === tapRecord) lastPreviewTouchTap = null;
        applyThemeByFile(curFile, panel);
      }, delay);
    } else if (action === 'apply-or-open' && cardObj) {
      const series = cardEl?.getAttribute('data-series');
      if (series) {
        state.seriesReturnPosition = {
          page: state.page,
          filterKey: state.filterKey,
          scrollTop: document.getElementById('user-settings-block')?.scrollTop || 0,
        };
        state.activeSeriesView = series;
        renderToolbar(panel);
        renderBodyOnly(panel);
        document.getElementById('user-settings-block')?.scrollTo({ top: 0 });
      } else {
        applyThemeByFile(curFile, panel);
      }
    } else if (action === 'toggle-fav' && cardObj) {
      setCardFavorite(cardObj, !cardObj.favorite);
      saveLibrary();
      renderBodyOnly(panel);
    } else if (action === 'select-color' && cardObj) {
      const targetColor = actionEl.getAttribute('data-color');
      const curVar = getActiveVariant(cardObj, '');
      const curMode = curVar?.mode || '';
      rememberGroupVariant(cardObj, curVar);
      const group = cardObj.variants.filter(v => variantGroupKey(v) === targetColor);
      const remembered = state.selectedVariantByGroup.get(JSON.stringify([cardObj.designId, targetColor]));
      const nextVar = findGroupVariant(group, curMode, remembered);
      if (!nextVar) { showToast('此颜色或版本存在多个匹配文件，请先整理卡片', panel); return; }
      if (nextVar) {
        state.selectedVariantByDesign[cardObj.designId] = nextVar.fileName;
        rememberGroupVariant(cardObj, nextVar);
        if (getLibrary().applyOnVariantSelect !== false) applyThemeByFile(nextVar.fileName, panel);
        else renderBodyOnly(panel);
      }
    } else if (action === 'select-mode' && cardObj) {
      if (getLibrary().followSystem) return;
      const targetMode = actionEl.getAttribute('data-mode');
      const curVar = getActiveVariant(cardObj, '');
      const hit = curVar && findModeTarget(cardObj.variants, curVar, targetMode);
      if (!hit) {
        showToast(`当前版本没有${targetMode === 'day' ? '日间' : '夜间'}配置`, panel);
        return;
      }
      state.selectedVariantByDesign[cardObj.designId] = hit.fileName;
      rememberGroupVariant(cardObj, hit);
      if (getLibrary().applyOnVariantSelect !== false) applyThemeByFile(hit.fileName, panel, false, { skipModeMatch: true });
      else renderBodyOnly(panel);
    } else if (action === 'view-preview' && cardObj) {
      e.stopPropagation();
      const activeVar = getActiveVariant(cardObj, document.getElementById('themes')?.value || '');
      const previewUrl = activeVar?.previewUrl;
      const targetFiles = activeVar ? variantFiles(activeVar) : (curFile ? [curFile] : []);
      if (previewUrl) {
        openPreviewLightbox(previewUrl, cardObj.name || curFile, {
          onReplace: updateImage => pickSinglePreviewFile(data => {
            const lib = getLibrary();
            for (const file of targetFiles) {
              lib.themes[file] = lib.themes[file] || {};
              lib.themes[file].previewUrl = data;
              lib.themes[file].previewCompressionVersion = PREVIEW_COMPRESSION_VERSION;
            }
            saveLibrary();
            renderBodyOnly(panel);
            updateImage(data);
            showToast('已更新预览图');
          }),
          onDelete: () => {
            const lib = getLibrary();
            for (const file of targetFiles) {
              if (lib.themes[file]) {
                delete lib.themes[file].previewUrl;
                delete lib.themes[file].previewCompressionVersion;
              }
            }
            saveLibrary();
            renderBodyOnly(panel);
            showToast('已删除预览图');
          },
        });
      }
    } else if (action === 'open-organize' && curFile) {
      e.stopPropagation();
      const orderedFiles = [curFile, ...cardAllFiles(cardObj).filter(f => f !== curFile)];
      openOrganizeModal('single', orderedFiles, cardObj && !cardObj.isUnorganized ? [cardObj.designId] : [], allCards, panel);
    } else if (action === 'start-rename' && cardId && curFile) {
      if (isMobileViewport()) {
        const next = await openRenamePrompt({ title: '重命名卡片', value: cardObj.name, placeholder: '输入卡片名称' });
        if (next === null) return;
        const nextName = next.trim();
        if (!nextName) { toastr.error('卡片名称不能为空'); return; }
        if (nextName !== cardObj.name) {
          const lib = getLibrary();
          const id = cardObj.isUnorganized ? ('d_' + Math.random().toString(36).slice(2, 8)) : cardObj.designId;
          lib.designs[id] = { ...(lib.designs[id] || {}), name: nextName, author: cardObj.author, series: cardObj.series, styles: cardObj.styles };
          for (const fileName of cardAllFiles(cardObj)) {
            lib.themes[fileName] = { ...(lib.themes[fileName] || {}), design: id, detachedFromCard: undefined };
          }
          saveLibrary();
          showToast(`卡片已重命名为「${nextName}」`, panel);
          renderBodyOnly(panel);
        }
        return;
      }
      state.renamingCardKey = cardId;
      state.renameInputValue = cardObj.name;
      renderBodyOnly(panel);
    } else if (action === 'cancel-rename') {
      state.renamingCardKey = null;
      renderBodyOnly(panel);
    } else if (action === 'confirm-rename' && cardObj) {
      const nextName = state.renameInputValue.trim();
      state.renamingCardKey = null;
      if (nextName && nextName !== cardObj.name) {
        const lib = getLibrary();
        const id = cardObj.isUnorganized ? ('d_' + Math.random().toString(36).slice(2, 8)) : cardObj.designId;
        lib.designs[id] = { ...(lib.designs[id] || {}), name: nextName, author: cardObj.author, series: cardObj.series, styles: cardObj.styles };
        for (const fileName of cardAllFiles(cardObj)) {
          lib.themes[fileName] = { ...(lib.themes[fileName] || {}), design: id, detachedFromCard: undefined };
        }
        saveLibrary();
        showToast(`卡片已重命名为「${nextName}」`, panel);
      }
      renderBodyOnly(panel);
    } else if (action === 'start-del' && cardObj) {
      if (state.deletingCardInProgress) return;
      state.deletingCardInProgress = true;
      const allCardFiles = [...new Set(cardAllFiles(cardObj))];
      let confirmation;
      try {
        confirmation = await Popup.show.confirm('删除卡片', `确定删除「${escapeHtml(cardObj.name)}」及其全部 ${allCardFiles.length} 个美化文件？<br>此操作无法撤销。`, { okButton: '删除', cancelButton: '取消' });
      } catch (error) {
        state.deletingCardInProgress = false;
        toastr.error('无法打开删除确认');
        return;
      }
      if (confirmation !== POPUP_RESULT.AFFIRMATIVE) {
        state.deletingCardInProgress = false;
        return;
      }
      const lib = getLibrary();
      const select = document.getElementById('themes');
      const failed = [];
      let deleted = 0;
      for (const file of allCardFiles) {
        try {
          const response = await fetch('/api/themes/delete', {
            method: 'POST', headers: getRequestHeaders(), body: JSON.stringify({ name: file }),
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          delete lib.themes[file];
          delete state.themesMap[file];
          const option = select && Array.from(select.options).find(o => o.value === file);
          option?.remove();
          deleted++;
        } catch (error) {
          console.error('[ThemeManager] 删除美化文件失败:', file, error);
          failed.push(file);
        }
      }
      state.deletingCardInProgress = false;
      saveLibrary();
      renderBodyOnly(panel);
      if (failed.length) toastr.error(`已删除 ${deleted} 个文件，${failed.length} 个文件删除失败：${failed.join('、')}`);
      else showToast(`已删除卡片「${cardObj.name}」及 ${deleted} 个美化文件`);

    }
  });
}

// ============================================================================
// Point 8：将原版下拉框旁的两个按钮移到「UI 主题」标题栏右侧，并升级原生导入支持多选批量导入
// ============================================================================
function relocateNativeButtonsAndEnableBatchImport(themesSelect, panel) {
  const selectRow = themesSelect.parentElement;
  if (!selectRow) return;

  // 1. 找到原版 #themes 旁边的两个按钮（如 💾 保存、📄+ 另存为）
  const siblingButtons = Array.from(selectRow.querySelectorAll('.menu_button'));
  // 找到上方的「UI 主题」标题栏容器
  const prevHeader = selectRow.previousElementSibling;
  if (prevHeader && siblingButtons.length > 0) {
    // 寻找标题栏右侧放那三个按钮（导入/导出/删除）的容器
    const existingRightBtn = prevHeader.querySelector('.menu_button');
    const targetBtnContainer = existingRightBtn ? existingRightBtn.parentElement : prevHeader;
    if (targetBtnContainer) {
      siblingButtons.reverse().forEach(btn => {
        targetBtnContainer.insertBefore(btn, targetBtnContainer.firstChild);
      });
    }
    // 隐藏已经没有可见控件的原下拉框所在行
    selectRow.classList.add('tm2-hidden-select-row');
  }

  // 2. 升级酒馆原生的导入美化功能：允许一次性多选导入多个 .json 美化文件！
  const rootScope = selectRow.parentElement || document;
  const fileInputs = Array.from(rootScope.querySelectorAll('input[type="file"]'));
  fileInputs.forEach(inp => {
    inp.setAttribute('multiple', 'multiple');
    inp.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (files.length === 1) {
        state.recognitionSingleImport = true;
        clearTimeout(state.recognitionImportTimer);
        state.recognitionImportTimer = setTimeout(() => { state.recognitionSingleImport = false; }, 30000);
        return; // 单文件仍由酒馆处理
      }
      if (!files.length) return;
      e.stopImmediatePropagation();
      e.preventDefault();

      let importedCount = 0;
      const importedNames = [];
      state.recognitionBatchImport = true;
      for (const file of files) {
        try {
          const text = await file.text();
          const themeObj = JSON.parse(text);
          if (!themeObj || typeof themeObj !== 'object') continue;
          if (!themeObj.name) themeObj.name = file.name.replace(/\.json$/i, '');

          const alreadyExists = Boolean(state.themesMap[themeObj.name]);
          const response = await fetch('/api/themes/save', {
            method: 'POST',
            headers: getRequestHeaders(),
            body: JSON.stringify(themeObj),
          });

          if (!response.ok) throw new Error('保存主题失败');
          syncNativeTheme(themeObj);
          state.themesMap[themeObj.name] = themeObj;
          if (!Array.from(themesSelect.options).some(o => o.value === themeObj.name)) {
            const opt = document.createElement('option');
            opt.value = themeObj.name;
            opt.textContent = themeObj.name;
            themesSelect.appendChild(opt);
          }
          if (!alreadyExists) { const lib = getLibrary(); lib.themes[themeObj.name] = { ...(lib.themes[themeObj.name] || {}), importedAt: Date.now() }; }
          importedCount++;
          importedNames.push(themeObj.name);
        } catch (err) {
          console.error('[ThemeManager 3.0] Batch import error on file:', file.name, err);
        }
      }
      state.recognitionBatchImport = false;
      if (importedCount) saveSettingsDebounced();
      if (getRecognitionConfig().enabled && getRecognitionConfig().autoRecognizeOnImport) organizeRecognizedFiles(importedNames, panel, false);
      e.target.value = '';
      renderBodyOnly(panel);
      showToast(`已一次性批量导入 ${importedCount} 个酒馆美化主题！`, panel);
    }, true);
  });
}

jQuery(async () => {
  const themesSelect = document.getElementById('themes');
  if (!themesSelect || document.getElementById('theme-manager-panel')) return;

  themesSelect.style.setProperty('display', 'none', 'important');

  const panel = document.createElement('div');
  panel.id = 'theme-manager-panel';
  const selectRow = themesSelect.parentElement;
  if (!selectRow?.parentElement) return;
  const drawer = document.createElement('div');
  drawer.className = 'inline-drawer wide100p flexFlowColumn';
  drawer.innerHTML = `
    <div class="inline-drawer-toggle inline-drawer-header userSettingsInnerExpandable" role="button" tabindex="0" aria-expanded="false" aria-controls="theme-manager-drawer-content">
      <b><span>主题管理</span></b>
      <div class="fa-solid fa-circle-chevron-down inline-drawer-icon down" aria-hidden="true"></div>
    </div>
    <div id="theme-manager-drawer-content" class="inline-drawer-content"></div>`;
  const drawerHeader = drawer.querySelector('.inline-drawer-header');
  const drawerContent = drawer.querySelector('.inline-drawer-content');
  selectRow.insertAdjacentElement('afterend', drawer);
  drawerContent.appendChild(panel);
  const expanded = getLibrary().view?.drawerExpanded === true;
  drawerHeader.setAttribute('aria-expanded', String(expanded));
  drawerContent.style.display = expanded ? 'block' : 'none';
  const drawerIcon = drawerHeader.querySelector('.inline-drawer-icon');
  drawerIcon.classList.toggle('down', !expanded);
  drawerIcon.classList.toggle('fa-circle-chevron-down', !expanded);
  drawerIcon.classList.toggle('up', expanded);
  drawerIcon.classList.toggle('fa-circle-chevron-up', expanded);
  drawerHeader.addEventListener('click', () => {
    const next = drawerHeader.getAttribute('aria-expanded') !== 'true';
    drawerHeader.setAttribute('aria-expanded', String(next));
    const lib = getLibrary();
    lib.view = { ...(lib.view || {}), drawerExpanded: next };
    saveSettingsDebounced();
  });
  drawerHeader.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); drawerHeader.click(); }
  });

  relocateNativeButtonsAndEnableBatchImport(themesSelect, panel);
  bindPanelEvents(panel);
  panel.innerHTML = '<div class="tm2-loading" role="status">正在加载主题…</div>';
  await syncThemesFromSillyTavern();
  panel.querySelector('.tm2-loading')?.remove();
  if (mergeSameNamedCards()) saveLibrary();
  const library = getLibrary();
  if (typeof library.followSystem !== 'boolean') {
    library.followSystem = Object.values(library.themes).some(meta => meta.followSystem === true);
    saveSettingsDebounced();
  }
  const view = library.view || {};
  if (['name-asc', 'name-desc', 'modified', 'used', 'imported'].includes(view.sortBy)) state.sortBy = view.sortBy;
  if ([4, 8, 12, 16, 20].includes(view.pageSize)) state.pageSize = view.pageSize;
  state.librarySnapshot = libraryContentSnapshot(getLibrary());
  renderToolbar(panel);
  renderBodyOnly(panel);
  void migrateEmbeddedPreviews(panel);

  themesSelect.addEventListener('change', () => {
    refreshTavernShellChrome();
    const file = themesSelect.value;
    if (file && getLibrary().pinCurrentTheme) state.page = 1;
    if (file && state.themesMap[file]) {
      const appliedCard = buildDesignCards().find(card => card.variants.some(variant => variantMatchesFile(variant, file)));
      if (appliedCard) {
        state.selectedVariantByDesign[appliedCard.designId] = file;
        rememberGroupVariant(appliedCard, appliedCard.variants.find(variant => variantMatchesFile(variant, file)));
      }
      const lib = getLibrary();
      lib.themes[file] = lib.themes[file] || {};
      lib.themes[file].lastUsedAt = Date.now();
      saveSettingsDebounced();
      syncBoundScriptsForTheme(file);
    }
    renderBodyOnly(panel);
  });

  const ttShellWindow = getTavernShellWindow();
  if (ttShellWindow) {
    const onTtShellAppearanceChange = event => {
      const mode = event.detail?.mode || getTavernShellAppearance();
      if (mode === 'light' || mode === 'dark') applySystemColorMode(panel, mode === 'dark');
    };
    window.addEventListener(TT_SHELL_APPEARANCE_EVENT, onTtShellAppearanceChange);
    const initialAppearance = getTavernShellAppearance();
    if (initialAppearance) applySystemColorMode(panel, initialAppearance === 'dark');
  } else if (typeof window.matchMedia === 'function') {
    const systemColorScheme = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemColorSchemeChange = event => applySystemColorMode(panel, event.matches);
    if (systemColorScheme.addEventListener) systemColorScheme.addEventListener('change', onSystemColorSchemeChange);
    else systemColorScheme.addListener(onSystemColorSchemeChange);
    applySystemColorMode(panel, systemColorScheme.matches);

    const mobileMedia = window.matchMedia(MOBILE_MEDIA_QUERY);
    const onMobileMediaChange = () => {
      if (getDeviceSwitchMode() === 'viewport') applyDeviceMatchedTheme(panel, true);
    };
    if (mobileMedia.addEventListener) mobileMedia.addEventListener('change', onMobileMediaChange);
    else mobileMedia.addListener(onMobileMediaChange);
  }
  if (!applyDeviceMatchedTheme(panel) && themesSelect.value) syncBoundScriptsForTheme(themesSelect.value);

  const observer = new MutationObserver(async records => {
    if (state.recognitionBatchImport) return;
    const added = records.flatMap(record => [...record.addedNodes]).filter(node => node.nodeType === 1 && node.tagName === 'OPTION').map(node => node.value).filter(Boolean);
    const fromSingleImport = Boolean(state.recognitionSingleImport && added.length);
    if (fromSingleImport) {
      state.recognitionSingleImport = false;
      clearTimeout(state.recognitionImportTimer);
    }
    await syncThemesFromSillyTavern();
    if (fromSingleImport) {
      const lib = getLibrary();
      for (const file of added) lib.themes[file] = { ...(lib.themes[file] || {}), importedAt: Date.now() };
      saveSettingsDebounced();
      if (getRecognitionConfig().enabled && getRecognitionConfig().autoRecognizeOnImport) organizeRecognizedFiles(added, panel, false);
    }
    if (!state.recognitionBatchImport && mergeSameNamedCards()) saveLibrary();
    renderBodyOnly(panel);
  });
  // ============================================================================
  // TavernShell 美化库上传与元数据同步接口
  // ============================================================================
  async function importThemeFromTavernShell(themeName, classification = {}) {
    const cleanName = String(themeName || classification?.themeName || '').trim();
    if (!cleanName) throw new Error('缺少主题名称');

    const lib = getLibrary();
    if (!state.themesMap[cleanName]) {
      await syncThemesFromSillyTavern();
    }
    if (!state.themesMap[cleanName]) {
      state.themesMap[cleanName] = {
        name: cleanName,
        main_text_color: '#f2ebe3',
        quote_text_color: '#5278a6',
        blur_tint_color: '#1c1618',
        custom_css: '',
      };
    }
    if (!Array.from(themesSelect.options).some(opt => opt.value === cleanName)) {
      const opt = document.createElement('option');
      opt.value = cleanName;
      opt.textContent = cleanName;
      themesSelect.appendChild(opt);
    }

    // 1. 若传入了预览图（base64 PNG 或 data URL），压缩并存入 ThemeManager-Previews 目录
    let savedPreviewUrl;
    const rawPreview = typeof classification?.previewBase64 === 'string' ? classification.previewBase64.trim() : '';
    if (rawPreview) {
      const base64Body = rawPreview.startsWith('data:') ? rawPreview.slice(rawPreview.indexOf(',') + 1) : rawPreview;
      const binary = atob(base64Body);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: 'image/png' });
      savedPreviewUrl = await readPreviewImage(blob);
    }

    // 仅更新预览图时，不改动已有分类/卡片归属
    if (classification?.previewOnly) {
      lib.themes[cleanName] = {
        ...(lib.themes[cleanName] || {}),
        ...(savedPreviewUrl ? { previewUrl: savedPreviewUrl, previewCompressionVersion: PREVIEW_COMPRESSION_VERSION } : {}),
      };
      saveLibrary();
      renderBodyOnly(panel);
      return { ok: true, themeName: cleanName, previewUrl: savedPreviewUrl || lib.themes[cleanName]?.previewUrl || '' };
    }

    const existingMeta = lib.themes[cleanName] || {};
    const fb = parseFilenameFallback(cleanName);
    const cardName = String(classification?.cardName || fb.designName || cleanName).trim();
    const incomingAuthor = typeof classification?.author === 'string' ? classification.author.trim() : '';
    const incomingSeries = typeof classification?.series === 'string' ? classification.series.trim() : '';
    const incomingNote = typeof classification?.note === 'string' ? classification.note.trim() : '';
    const incomingStyles = Array.isArray(classification?.styles)
      ? [...new Set(classification.styles.map(s => String(s || '').trim()).filter(Boolean))]
      : [];

    // 2. 匹配或创建对应的卡片 designId（优先沿用已有绑定 / 同 designId / 同名同系列同作者卡片）
    let designId = (existingMeta.design && lib.designs[existingMeta.design]) ? existingMeta.design : '';
    const requestedDesignId = typeof classification?.designId === 'string' ? classification.designId.trim() : '';
    if (!designId && requestedDesignId && lib.designs[requestedDesignId]) {
      designId = requestedDesignId;
    }
    if (!designId) {
      const matchedEntry = Object.entries(lib.designs).find(([, d]) =>
        (d?.name || '').trim() === cardName
        && (d?.series || '').trim() === incomingSeries
        && knownAuthor(d?.author) === knownAuthor(incomingAuthor)
      );
      if (matchedEntry) designId = matchedEntry[0];
    }
    if (!designId) {
      designId = requestedDesignId || ('d_' + Math.random().toString(36).slice(2, 10));
    }

    const prevDesign = lib.designs[designId] || {};
    const mergedStyles = incomingStyles.length
      ? incomingStyles
      : (Array.isArray(prevDesign.styles) ? prevDesign.styles : []);

    // 将美化库传来的配套脚本名/ID 映射到酒馆助手全局脚本 ID
    const prevBoundScripts = Array.isArray(prevDesign.boundScripts) ? [...prevDesign.boundScripts] : [];
    if (Array.isArray(classification?.boundScripts) && classification.boundScripts.length) {
      const helperInfo = getTavernHelperScripts();
      if (helperInfo.available && helperInfo.flat.length) {
        for (const rawScript of classification.boundScripts) {
          const token = String(rawScript || '').trim();
          if (!token) continue;
          const stem = token.replace(/\.(json|js)$/i, '').toLowerCase();
          const hit = helperInfo.byId.get(token)
            || helperInfo.flat.find(item => item.name === token || item.name.toLowerCase() === stem);
          if (hit && !prevBoundScripts.includes(hit.id)) prevBoundScripts.push(hit.id);
        }
      }
    }

    lib.designs[designId] = {
      ...prevDesign,
      name: cardName || prevDesign.name || cleanName,
      author: incomingAuthor || prevDesign.author || '未署名',
      series: incomingSeries !== '' ? incomingSeries : (prevDesign.series || ''),
      note: incomingNote !== '' ? incomingNote : (prevDesign.note || ''),
      styles: mergedStyles,
      favorite: Boolean(classification?.favorite || prevDesign.favorite),
      ...(prevBoundScripts.length ? { boundScripts: prevBoundScripts } : {}),
    };

    // 3. 写入单文件版本元数据（颜色/色点/版本标签/日夜/双端/绑定背景/预览图）
    const defaultAccent = themeAccentColor(state.themesMap[cleanName]);
    const colorHex = (typeof classification?.colorHex === 'string' && classification.colorHex.trim())
      ? classification.colorHex.trim().toLowerCase()
      : (COLOR_PALETTE_MAP[classification?.color || ''] || existingMeta.colorHex || defaultAccent);
    const color = (typeof classification?.color === 'string' && classification.color.trim())
      ? classification.color.trim()
      : (existingMeta.color || colorHex);
    const label = typeof classification?.label === 'string' ? classification.label.trim() : '';
    const modeVal = ['day', 'night', 'auto', ''].includes(classification?.mode) ? classification.mode : (existingMeta.mode ?? '');
    const deviceVal = ['desktop', 'mobile'].includes(classification?.device) ? classification.device : '';

    const nextThemeMeta = {
      ...existingMeta,
      design: designId,
      detachedFromCard: undefined,
      color,
      colorHex,
      colorTransparent: classification?.colorTransparent === true ? true : undefined,
      label: label || undefined,
      mode: modeVal,
      favorite: Boolean(classification?.favorite || lib.designs[designId].favorite),
      importedAt: existingMeta.importedAt || Date.now(),
      ...(Number.isFinite(classification?.versionOrder) ? { versionOrder: classification.versionOrder } : {}),
      ...(savedPreviewUrl ? { previewUrl: savedPreviewUrl, previewCompressionVersion: PREVIEW_COMPRESSION_VERSION } : {}),
    };
    delete nextThemeMeta.pairId;
    if (deviceVal) nextThemeMeta.device = deviceVal;
    else delete nextThemeMeta.device;

    if (typeof classification?.boundBackground === 'string' && classification.boundBackground.trim()) {
      nextThemeMeta.boundBackground = classification.boundBackground.trim();
    }

    lib.themes[cleanName] = nextThemeMeta;
    saveLibrary();
    renderToolbar(panel);
    renderBodyOnly(panel);

    return { ok: true, themeName: cleanName, designId, previewUrl: nextThemeMeta.previewUrl || '' };
  }

  window.__TAURITAVERN_THEME_DECK_IMPORT__ = importThemeFromTavernShell;
  window.__TAURITAVERN_THEME_MANAGER_IMPORT_CLASSIFICATION__ = importThemeFromTavernShell;
  window.__TAURITAVERN_THEME_DECK_API__ = {
    version: '3.2.0-tt',
    importTheme: importThemeFromTavernShell,
    getLibrary: () => getLibrary(),
    refresh: async () => {
      await syncThemesFromSillyTavern();
      renderToolbar(panel);
      renderBodyOnly(panel);
    },
  };

  observer.observe(themesSelect, { childList: true });
});
