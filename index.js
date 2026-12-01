/**
 * 暖纸墨韵 · 日夜轻小说阅读美化 (tt-warm-paper-theme) v1.1.0
 * 专为 TauriTavern (TT酒馆) 移动端优先设计的独立美化扩展
 * - 日间 3 套实体书纸色：宣纸暖白 / 青瓷月白 / 旧书羊皮
 * - 夜间 3 套护眼书斋色：墨夜松烟 / 青灯夜读 / OLED 墨影
 * - 支持手动、跟随系统深色模式、夜间时段自动切换 + 可拖动角落一键浮钮
 */

const EXTENSION_KEY = 'tt_warm_paper_theme';
const LOCAL_STORAGE_KEY = 'tt_warm_paper_theme_settings_v1';

const DAY_PALETTES = ['xuan', 'celadon', 'aged', 'sakura'];
const NIGHT_PALETTES = ['charcoal', 'pine', 'oled', 'rosewood'];

const PALETTE_LABELS = Object.freeze({
    xuan: '宣纸暖白',
    celadon: '青瓷月白',
    aged: '旧书羊皮',
    sakura: '樱纸绯墨',
    charcoal: '墨夜松烟',
    pine: '青灯夜读',
    oled: 'OLED 墨影',
    rosewood: '绯夜樱影',
});

const PALETTE_THEME_COLORS = Object.freeze({
    xuan: '#F6F1E7',
    celadon: '#EEF2EC',
    aged: '#ECE1CD',
    sakura: '#F8F2F4',
    charcoal: '#181512',
    pine: '#131917',
    oled: '#080809',
    rosewood: '#191416',
});

const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    mode: 'day',              // 'day' | 'night'
    autoMode: 'off',          // 'off' | 'system' | 'schedule'
    nightStartHour: 22,       // 0 ~ 23
    nightEndHour: 7,          // 0 ~ 23
    dayPalette: 'xuan',       // 'xuan' | 'celadon' | 'aged'
    nightPalette: 'charcoal', // 'charcoal' | 'pine' | 'oled'
    showFloatToggle: true,    // 角落日夜快捷浮钮
    floatBottom: 96,          // 浮钮距底部像素（可上下拖动持久化）
    bgMode: 'veil',           // 'paper' | 'veil' | 'glass'
    layout: 'book',           // 'book' | 'card'
    font: 'serif',            // 'serif' | 'sans'
    fontSize: 16,             // px (13 ~ 21)
    lineHeight: 1.85,         // 1.5 ~ 2.2
    paraGap: 0.85,            // em (0.4 ~ 1.4)
    indent: false,            // 首行缩进 2em
    paperTexture: 'rice',     // 'off' | 'rice' | 'natural' | 'handmade'
    grainOpacity: 0.75,       // 0.2 ~ 1.0
    compactTop: true,         // 移动端精简顶栏
    highlightQuotes: true,    // 引号台词柔和着色
});

const ICON_MOON_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
const ICON_SUN_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 2.5v2M12 19.5v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2.5 12h2M19.5 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';

let currentSettings = { ...DEFAULT_SETTINGS };
let sessionModeOverride = null; // 自动模式下点击浮钮产生的临时会话覆盖
let lastAutoModeValue = null;
let originalThemeColorMeta = null;
let systemDarkQuery = null;
let scheduleTimerId = null;

function getSTContext() {
    try {
        if (typeof window !== 'undefined' && window.SillyTavern && typeof window.SillyTavern.getContext === 'function') {
            return window.SillyTavern.getContext() || {};
        }
    } catch (err) {
        console.warn('[WarmPaper] 读取 SillyTavern.getContext() 失败:', err);
    }
    return {};
}

function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function clampInt(value, min, max, fallback) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function normalizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const validModes = ['day', 'night'];
    const validAutoModes = ['off', 'system', 'schedule'];
    const validBgModes = ['paper', 'veil', 'glass'];
    const validLayouts = ['book', 'novel', 'card'];
    const validFonts = ['serif', 'sans'];
    const validTextures = ['off', 'rice', 'natural', 'handmade'];

    // 兼容 v1.0.x 旧配置字段 palette 与 v1.2.x 布尔字段 grain
    const legacyDayPalette = DAY_PALETTES.includes(src.palette) ? src.palette : DEFAULT_SETTINGS.dayPalette;
    const dayPalette = DAY_PALETTES.includes(src.dayPalette) ? src.dayPalette : legacyDayPalette;
    const nightPalette = NIGHT_PALETTES.includes(src.nightPalette) ? src.nightPalette : DEFAULT_SETTINGS.nightPalette;
    const legacyTexture = typeof src.grain === 'boolean' ? (src.grain ? 'rice' : 'off') : DEFAULT_SETTINGS.paperTexture;
    const paperTexture = validTextures.includes(src.paperTexture) ? src.paperTexture : legacyTexture;

    return {
        enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.enabled,
        mode: validModes.includes(src.mode) ? src.mode : DEFAULT_SETTINGS.mode,
        autoMode: validAutoModes.includes(src.autoMode) ? src.autoMode : DEFAULT_SETTINGS.autoMode,
        nightStartHour: clampInt(src.nightStartHour, 0, 23, DEFAULT_SETTINGS.nightStartHour),
        nightEndHour: clampInt(src.nightEndHour, 0, 23, DEFAULT_SETTINGS.nightEndHour),
        dayPalette,
        nightPalette,
        showFloatToggle: typeof src.showFloatToggle === 'boolean' ? src.showFloatToggle : DEFAULT_SETTINGS.showFloatToggle,
        floatBottom: clampInt(src.floatBottom, 56, 520, DEFAULT_SETTINGS.floatBottom),
        bgMode: validBgModes.includes(src.bgMode) ? src.bgMode : DEFAULT_SETTINGS.bgMode,
        layout: validLayouts.includes(src.layout) ? src.layout : DEFAULT_SETTINGS.layout,
        font: validFonts.includes(src.font) ? src.font : DEFAULT_SETTINGS.font,
        fontSize: clampNumber(src.fontSize, 13, 21, DEFAULT_SETTINGS.fontSize),
        lineHeight: clampNumber(src.lineHeight, 1.5, 2.2, DEFAULT_SETTINGS.lineHeight),
        paraGap: clampNumber(src.paraGap, 0.4, 1.4, DEFAULT_SETTINGS.paraGap),
        indent: typeof src.indent === 'boolean' ? src.indent : DEFAULT_SETTINGS.indent,
        paperTexture,
        grainOpacity: clampNumber(src.grainOpacity, 0.2, 1.0, DEFAULT_SETTINGS.grainOpacity),
        compactTop: typeof src.compactTop === 'boolean' ? src.compactTop : DEFAULT_SETTINGS.compactTop,
        highlightQuotes: typeof src.highlightQuotes === 'boolean' ? src.highlightQuotes : DEFAULT_SETTINGS.highlightQuotes,
    };
}

function isNightBySchedule(startHour, endHour, date = new Date()) {
    const h = date.getHours();
    if (startHour === endHour) return false;
    if (startHour > endHour) {
        return h >= startHour || h < endHour;
    }
    return h >= startHour && h < endHour;
}

function isNightBySystem() {
    try {
        if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
            return window.matchMedia('(prefers-color-scheme: dark)').matches;
        }
    } catch {
        // 忽略环境限制
    }
    return false;
}

function computeAutoMode(settings) {
    if (settings.autoMode === 'system') {
        return isNightBySystem() ? 'night' : 'day';
    }
    if (settings.autoMode === 'schedule') {
        return isNightBySchedule(settings.nightStartHour, settings.nightEndHour) ? 'night' : 'day';
    }
    return settings.mode;
}

export function resolveEffectiveMode(settings = currentSettings) {
    if (settings.autoMode === 'off') {
        return settings.mode;
    }
    const autoResult = computeAutoMode(settings);
    if (lastAutoModeValue !== null && lastAutoModeValue !== autoResult) {
        // 自动条件跨过边界（系统主题变更或进入/离开夜间时段），自动清除临时覆盖
        sessionModeOverride = null;
    }
    lastAutoModeValue = autoResult;
    return sessionModeOverride || autoResult;
}

function loadSettings() {
    const ctx = getSTContext();
    let stored = null;

    if (ctx.extensionSettings && ctx.extensionSettings[EXTENSION_KEY]) {
        stored = ctx.extensionSettings[EXTENSION_KEY];
    } else {
        try {
            const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
            if (raw) stored = JSON.parse(raw);
        } catch {
            // 忽略存储异常
        }
    }

    currentSettings = normalizeSettings(stored);
    if (ctx.extensionSettings) {
        ctx.extensionSettings[EXTENSION_KEY] = { ...currentSettings };
    }
    return currentSettings;
}

function saveSettings() {
    const ctx = getSTContext();
    if (ctx.extensionSettings) {
        ctx.extensionSettings[EXTENSION_KEY] = { ...currentSettings };
        if (typeof ctx.saveSettingsDebounced === 'function') {
            ctx.saveSettingsDebounced();
        }
    }
    try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(currentSettings));
    } catch {
        // 忽略存储异常
    }
}

function updateThemeColorMeta(enabled, palette) {
    try {
        let meta = document.querySelector('meta[name="theme-color"]');
        if (enabled) {
            if (!meta) {
                meta = document.createElement('meta');
                meta.name = 'theme-color';
                document.head.appendChild(meta);
                originalThemeColorMeta = '';
            } else if (originalThemeColorMeta === null) {
                originalThemeColorMeta = meta.getAttribute('content') || '';
            }
            meta.setAttribute('content', PALETTE_THEME_COLORS[palette] || PALETTE_THEME_COLORS.xuan);
        } else if (meta && originalThemeColorMeta !== null) {
            if (originalThemeColorMeta) {
                meta.setAttribute('content', originalThemeColorMeta);
            } else {
                meta.remove();
            }
        }
    } catch {
        // 忽略无 DOM 环境
    }
}

function syncFloatingToggleUI(effectiveMode) {
    const btn = document.getElementById('tt_wp_float_toggle');
    if (!btn) return;
    const visible = Boolean(currentSettings.enabled && currentSettings.showFloatToggle);
    btn.classList.toggle('is-hidden', !visible);
    btn.style.bottom = `${currentSettings.floatBottom}px`;

    const isNight = effectiveMode === 'night';
    btn.innerHTML = isNight ? ICON_SUN_SVG : ICON_MOON_SVG;
    btn.setAttribute('aria-label', isNight ? '切换到日间暖纸模式' : '切换到夜间书斋模式');
    btn.setAttribute('title', isNight ? '切换日间暖纸（长按可上下拖动）' : '切换夜间书斋（长按可上下拖动）');
}

/** 将当前设置实时应用到 documentElement，关闭时完全移除类名以还原原生外观 */
export function applyTheme(settings = currentSettings) {
    const root = document.documentElement;
    if (!root) return;

    const effectiveMode = resolveEffectiveMode(settings);
    const activePalette = effectiveMode === 'night' ? settings.nightPalette : settings.dayPalette;

    root.classList.toggle('tt-warm-paper-enabled', Boolean(settings.enabled));
    root.dataset.wpMode = effectiveMode;
    root.dataset.wpPalette = activePalette;
    root.dataset.wpBgMode = settings.bgMode;
    root.dataset.wpLayout = settings.layout;
    root.dataset.wpFont = settings.font;
    root.dataset.wpIndent = settings.indent ? 'on' : 'off';
    root.dataset.wpGrain = settings.paperTexture;
    root.dataset.wpCompactTop = settings.compactTop ? 'on' : 'off';
    root.dataset.wpQuoteTint = settings.highlightQuotes ? 'on' : 'off';

    root.style.setProperty('--wp-font-size', `${settings.fontSize}px`);
    root.style.setProperty('--wp-line-height', String(settings.lineHeight));
    root.style.setProperty('--wp-para-gap', `${settings.paraGap}em`);
    root.style.setProperty('--wp-grain-opacity', String(settings.grainOpacity));

    updateThemeColorMeta(settings.enabled, activePalette);
    syncFloatingToggleUI(effectiveMode);
}

function quickToggleDayNight() {
    const currentEffective = resolveEffectiveMode(currentSettings);
    const nextMode = currentEffective === 'night' ? 'day' : 'night';
    const panel = document.getElementById('tt_warm_paper_settings');

    if (currentSettings.autoMode === 'off') {
        updateSetting({ mode: nextMode }, panel);
    } else {
        sessionModeOverride = nextMode;
        applyTheme(currentSettings);
        syncControls(panel);
    }
}

function mountFloatingToggle() {
    if (document.getElementById('tt_wp_float_toggle')) return;
    if (!document.body) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'tt_wp_float_toggle';
    btn.className = 'tt-wp-float-toggle';
    document.body.appendChild(btn);

    let dragStartY = 0;
    let dragStartBottom = currentSettings.floatBottom;
    let moved = false;
    let pointerActive = false;

    const onPointerDown = (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        pointerActive = true;
        moved = false;
        dragStartY = e.clientY;
        dragStartBottom = currentSettings.floatBottom;
        btn.classList.add('is-dragging');
        if (typeof btn.setPointerCapture === 'function') {
            try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        }
    };

    const onPointerMove = (e) => {
        if (!pointerActive) return;
        const dy = dragStartY - e.clientY;
        if (Math.abs(dy) > 6) {
            moved = true;
        }
        if (moved) {
            const maxBottom = Math.max(140, window.innerHeight - 96);
            const nextBottom = clampInt(dragStartBottom + dy, 56, Math.min(520, maxBottom), currentSettings.floatBottom);
            currentSettings.floatBottom = nextBottom;
            btn.style.bottom = `${nextBottom}px`;
        }
    };

    const onPointerEnd = () => {
        if (!pointerActive) return;
        pointerActive = false;
        btn.classList.remove('is-dragging');
        if (moved) {
            saveSettings();
        } else {
            quickToggleDayNight();
        }
    };

    btn.addEventListener('pointerdown', onPointerDown);
    btn.addEventListener('pointermove', onPointerMove);
    btn.addEventListener('pointerup', onPointerEnd);
    btn.addEventListener('pointercancel', onPointerEnd);

    syncFloatingToggleUI(resolveEffectiveMode(currentSettings));
}

function startAutoWatchers() {
    try {
        if (!systemDarkQuery && typeof window.matchMedia === 'function') {
            systemDarkQuery = window.matchMedia('(prefers-color-scheme: dark)');
            const onSystemChange = () => {
                if (currentSettings.autoMode === 'system') {
                    applyTheme(currentSettings);
                    syncControls(document.getElementById('tt_warm_paper_settings'));
                }
            };
            if (typeof systemDarkQuery.addEventListener === 'function') {
                systemDarkQuery.addEventListener('change', onSystemChange);
            } else if (typeof systemDarkQuery.addListener === 'function') {
                systemDarkQuery.addListener(onSystemChange);
            }
        }
    } catch {
        // 忽略环境限制
    }

    if (!scheduleTimerId) {
        scheduleTimerId = window.setInterval(() => {
            if (currentSettings.autoMode === 'schedule') {
                applyTheme(currentSettings);
                syncControls(document.getElementById('tt_warm_paper_settings'));
            }
        }, 60 * 1000);
    }

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && currentSettings.autoMode !== 'off') {
            applyTheme(currentSettings);
            syncControls(document.getElementById('tt_warm_paper_settings'));
        }
    });
}

function populateHourSelect(selectEl) {
    if (!selectEl || selectEl.options.length > 0) return;
    for (let h = 0; h < 24; h += 1) {
        const opt = document.createElement('option');
        opt.value = String(h);
        opt.textContent = `${String(h).padStart(2, '0')}:00`;
        selectEl.appendChild(opt);
    }
}

async function fetchSettingsHtml() {
    try {
        const url = new URL('./settings.html', import.meta.url);
        const res = await fetch(url.href);
        if (res.ok) {
            return await res.text();
        }
    } catch (err) {
        console.warn('[WarmPaper] 加载 settings.html 失败，使用内置完整兜底模板:', err);
    }

    return `
    <div id="tt_warm_paper_settings" class="tt-wp-settings">
        <div class="inline-drawer">
            <div class="inline-drawer-toggle inline-drawer-header">
                <b>📖 暖纸墨韵 · 日夜轻小说阅读美化</b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content tt-wp-panel">
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group">
                        <span class="tt-wp-title">启用「暖纸墨韵」主题</span>
                        <span class="tt-wp-desc" id="tt_wp_status_text">当前：日间 · 宣纸暖白</span>
                    </div>
                    <label class="tt-wp-switch"><input type="checkbox" id="tt_wp_enabled" /><span class="tt-wp-slider"></span></label>
                </div>
                <div class="tt-wp-divider"></div>
                <div class="tt-wp-block">
                    <div class="tt-wp-title">日夜模式</div>
                    <div class="tt-wp-segmented tt-wp-seg-2" id="tt_wp_mode_group">
                        <button type="button" class="tt-wp-seg-btn" data-value="day">☀️ 日间暖纸</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="night">🌙 夜间书斋</button>
                    </div>
                </div>
                <div class="tt-wp-block">
                    <div class="tt-wp-title">自动日夜切换</div>
                    <div class="tt-wp-segmented" id="tt_wp_auto_mode_group">
                        <button type="button" class="tt-wp-seg-btn" data-value="off">手动切换</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="system">跟随系统</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="schedule">按时段</button>
                    </div>
                </div>
                <div class="tt-wp-schedule-row" id="tt_wp_schedule_box">
                    <div class="tt-wp-schedule-item"><label for="tt_wp_night_start">进入夜间</label><select id="tt_wp_night_start" class="text_pole tt-wp-select"></select></div>
                    <span class="tt-wp-schedule-sep">→</span>
                    <div class="tt-wp-schedule-item"><label for="tt_wp_night_end">恢复日间</label><select id="tt_wp_night_end" class="text_pole tt-wp-select"></select></div>
                </div>
                <div class="tt-wp-block">
                    <div class="tt-wp-title">日间纸色</div>
                    <div class="tt-wp-segmented tt-wp-seg-2" id="tt_wp_day_palette_group">
                        <button type="button" class="tt-wp-seg-btn" data-value="xuan"><span class="tt-wp-swatch tt-wp-swatch-xuan"></span>宣纸暖白</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="celadon"><span class="tt-wp-swatch tt-wp-swatch-celadon"></span>青瓷月白</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="aged"><span class="tt-wp-swatch tt-wp-swatch-aged"></span>旧书羊皮</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="sakura"><span class="tt-wp-swatch tt-wp-swatch-sakura"></span>樱纸绯墨</button>
                    </div>
                </div>
                <div class="tt-wp-block">
                    <div class="tt-wp-title">夜间色板</div>
                    <div class="tt-wp-segmented tt-wp-seg-2" id="tt_wp_night_palette_group">
                        <button type="button" class="tt-wp-seg-btn" data-value="charcoal"><span class="tt-wp-swatch tt-wp-swatch-charcoal"></span>墨夜松烟</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="pine"><span class="tt-wp-swatch tt-wp-swatch-pine"></span>青灯夜读</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="oled"><span class="tt-wp-swatch tt-wp-swatch-oled"></span>OLED 墨影</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="rosewood"><span class="tt-wp-swatch tt-wp-swatch-rosewood"></span>绯夜樱影</button>
                    </div>
                </div>
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group"><span class="tt-wp-title">角落日夜快捷浮钮</span><span class="tt-wp-desc">短按秒切日/夜模式，按住可上下拖动避让</span></div>
                    <label class="tt-wp-switch"><input type="checkbox" id="tt_wp_show_float" /><span class="tt-wp-slider"></span></label>
                </div>
                <div class="tt-wp-divider"></div>
                <div class="tt-wp-block">
                    <div class="tt-wp-title">背景图融合</div>
                    <div class="tt-wp-segmented" id="tt_wp_bg_mode_group">
                        <button type="button" class="tt-wp-seg-btn" data-value="paper">纯纸纯净</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="veil">轻透纸纱</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="glass">毛玻璃纸卡</button>
                    </div>
                </div>
                <div class="tt-wp-grid-2">
                    <div class="tt-wp-block">
                        <label class="tt-wp-title" for="tt_wp_layout">阅读布局</label>
                        <select id="tt_wp_layout" class="text_pole tt-wp-select">
                            <option value="book">轻小说宽幅（头像置顶）</option>
                            <option value="novel">无框长卷（纯书页流）</option>
                            <option value="card">经典卡片（侧边头像）</option>
                        </select>
                    </div>
                    <div class="tt-wp-block">
                        <label class="tt-wp-title" for="tt_wp_font">正文字体</label>
                        <select id="tt_wp_font" class="text_pole tt-wp-select">
                            <option value="serif">书卷衬线（宋体/明朝）</option>
                            <option value="sans">温润无衬线（黑体）</option>
                        </select>
                    </div>
                </div>
                <div class="tt-wp-block">
                    <div class="tt-wp-range-header"><span class="tt-wp-title">正文字号</span><span class="tt-wp-badge" id="tt_wp_font_size_val">16px</span></div>
                    <input type="range" id="tt_wp_font_size" min="13" max="21" step="0.5" value="16" />
                </div>
                <div class="tt-wp-block">
                    <div class="tt-wp-range-header"><span class="tt-wp-title">正文行距</span><span class="tt-wp-badge" id="tt_wp_line_height_val">1.85</span></div>
                    <input type="range" id="tt_wp_line_height" min="1.5" max="2.2" step="0.05" value="1.85" />
                </div>
                <div class="tt-wp-block">
                    <div class="tt-wp-range-header"><span class="tt-wp-title">段落间距</span><span class="tt-wp-badge" id="tt_wp_para_gap_val">0.85em</span></div>
                    <input type="range" id="tt_wp_para_gap" min="0.4" max="1.4" step="0.05" value="0.85" />
                </div>
                <div class="tt-wp-block">
                    <div class="tt-wp-title">纸张实拍纹理</div>
                    <div class="tt-wp-segmented tt-wp-seg-2" id="tt_wp_texture_group">
                        <button type="button" class="tt-wp-seg-btn" data-value="rice">手造宣纸</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="natural">天然纸斑</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="handmade">压纹书页</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="off">关闭无纹</button>
                    </div>
                </div>
                <div class="tt-wp-block" id="tt_wp_grain_opacity_box">
                    <div class="tt-wp-range-header"><span class="tt-wp-title">纸纹浓淡</span><span class="tt-wp-badge" id="tt_wp_grain_opacity_val">75%</span></div>
                    <input type="range" id="tt_wp_grain_opacity" min="0.2" max="1" step="0.05" value="0.75" />
                </div>
                <div class="tt-wp-divider"></div>
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group"><span class="tt-wp-title">轻小说段落首行缩进</span><span class="tt-wp-desc">正文段落自动空两格</span></div>
                    <label class="tt-wp-switch"><input type="checkbox" id="tt_wp_indent" /><span class="tt-wp-slider"></span></label>
                </div>
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group"><span class="tt-wp-title">移动端精简顶栏</span><span class="tt-wp-desc">收紧顶栏高度，增大阅读面积</span></div>
                    <label class="tt-wp-switch"><input type="checkbox" id="tt_wp_compact_top" /><span class="tt-wp-slider"></span></label>
                </div>
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group"><span class="tt-wp-title">高亮中文双引号对话</span><span class="tt-wp-desc">日间朱砂/松烟，夜间暖琥珀/玉青区分台词</span></div>
                    <label class="tt-wp-switch"><input type="checkbox" id="tt_wp_highlight_quotes" /><span class="tt-wp-slider"></span></label>
                </div>
                <div class="tt-wp-footer">
                    <button type="button" id="tt_wp_reset_btn" class="menu_button tt-wp-reset-btn">恢复默认阅读预设</button>
                </div>
            </div>
        </div>
    </div>`;
}

function syncControls(container) {
    if (!container) return;

    const effectiveMode = resolveEffectiveMode(currentSettings);
    const activePalette = effectiveMode === 'night' ? currentSettings.nightPalette : currentSettings.dayPalette;

    const setChecked = (id, val) => {
        const el = container.querySelector(`#${id}`);
        if (el) el.checked = Boolean(val);
    };
    const setValue = (id, val) => {
        const el = container.querySelector(`#${id}`);
        if (el) el.value = String(val);
    };
    const setText = (id, text) => {
        const el = container.querySelector(`#${id}`);
        if (el) el.textContent = text;
    };
    const setSegmented = (groupId, activeVal) => {
        const group = container.querySelector(`#${groupId}`);
        if (!group) return;
        group.querySelectorAll('.tt-wp-seg-btn').forEach(btn => {
            btn.classList.toggle('is-active', btn.dataset.value === activeVal);
        });
    };

    populateHourSelect(container.querySelector('#tt_wp_night_start'));
    populateHourSelect(container.querySelector('#tt_wp_night_end'));

    setChecked('tt_wp_enabled', currentSettings.enabled);
    setChecked('tt_wp_show_float', currentSettings.showFloatToggle);
    setChecked('tt_wp_indent', currentSettings.indent);
    setChecked('tt_wp_compact_top', currentSettings.compactTop);
    setChecked('tt_wp_highlight_quotes', currentSettings.highlightQuotes);

    setSegmented('tt_wp_mode_group', effectiveMode);
    setSegmented('tt_wp_auto_mode_group', currentSettings.autoMode);
    setSegmented('tt_wp_day_palette_group', currentSettings.dayPalette);
    setSegmented('tt_wp_night_palette_group', currentSettings.nightPalette);
    setSegmented('tt_wp_bg_mode_group', currentSettings.bgMode);
    setSegmented('tt_wp_texture_group', currentSettings.paperTexture);

    setValue('tt_wp_night_start', currentSettings.nightStartHour);
    setValue('tt_wp_night_end', currentSettings.nightEndHour);
    setValue('tt_wp_layout', currentSettings.layout);
    setValue('tt_wp_font', currentSettings.font);
    setValue('tt_wp_font_size', currentSettings.fontSize);
    setValue('tt_wp_line_height', currentSettings.lineHeight);
    setValue('tt_wp_para_gap', currentSettings.paraGap);
    setValue('tt_wp_grain_opacity', currentSettings.grainOpacity);

    setText('tt_wp_font_size_val', `${currentSettings.fontSize}px`);
    setText('tt_wp_line_height_val', currentSettings.lineHeight.toFixed(2));
    setText('tt_wp_para_gap_val', `${currentSettings.paraGap.toFixed(2)}em`);
    setText('tt_wp_grain_opacity_val', `${Math.round(currentSettings.grainOpacity * 100)}%`);

    const grainBox = container.querySelector('#tt_wp_grain_opacity_box');
    if (grainBox) {
        grainBox.style.display = currentSettings.paperTexture === 'off' ? 'none' : 'flex';
    }

    const autoHint = currentSettings.autoMode === 'system'
        ? (sessionModeOverride ? ' · 临时切换' : ' · 跟随系统')
        : currentSettings.autoMode === 'schedule'
            ? (sessionModeOverride ? ' · 临时切换' : ' · 时段自动')
            : '';
    const modeLabel = effectiveMode === 'night' ? '夜间' : '日间';
    setText('tt_wp_status_text', currentSettings.enabled
        ? `当前：${modeLabel} · ${PALETTE_LABELS[activePalette] || activePalette}${autoHint}`
        : '已关闭，当前为 TT 酒馆原始外观');

    const scheduleBox = container.querySelector('#tt_wp_schedule_box');
    if (scheduleBox) {
        scheduleBox.style.display = currentSettings.autoMode === 'schedule' ? 'flex' : 'none';
    }
}

function updateSetting(patch, container) {
    if ('autoMode' in patch || 'nightStartHour' in patch || 'nightEndHour' in patch) {
        sessionModeOverride = null;
    }
    currentSettings = normalizeSettings({ ...currentSettings, ...patch });
    applyTheme(currentSettings);
    syncControls(container);
    saveSettings();
}

function bindControls(container) {
    if (!container) return;

    const bindCheckbox = (id, key) => {
        const el = container.querySelector(`#${id}`);
        if (!el) return;
        el.addEventListener('change', () => updateSetting({ [key]: el.checked }, container));
    };

    const bindSelect = (id, key, asNumber = false) => {
        const el = container.querySelector(`#${id}`);
        if (!el) return;
        el.addEventListener('change', () => {
            updateSetting({ [key]: asNumber ? Number(el.value) : el.value }, container);
        });
    };

    const bindRange = (id, key) => {
        const el = container.querySelector(`#${id}`);
        if (!el) return;
        el.addEventListener('input', () => updateSetting({ [key]: Number(el.value) }, container));
    };

    const bindSegmented = (groupId, key, onPick) => {
        const group = container.querySelector(`#${groupId}`);
        if (!group) return;
        group.querySelectorAll('.tt-wp-seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (!btn.dataset.value) return;
                if (typeof onPick === 'function') {
                    onPick(btn.dataset.value);
                } else {
                    updateSetting({ [key]: btn.dataset.value }, container);
                }
            });
        });
    };

    bindCheckbox('tt_wp_enabled', 'enabled');
    bindCheckbox('tt_wp_show_float', 'showFloatToggle');
    bindCheckbox('tt_wp_indent', 'indent');
    bindCheckbox('tt_wp_compact_top', 'compactTop');
    bindCheckbox('tt_wp_highlight_quotes', 'highlightQuotes');

    bindSelect('tt_wp_night_start', 'nightStartHour', true);
    bindSelect('tt_wp_night_end', 'nightEndHour', true);
    bindSelect('tt_wp_layout', 'layout');
    bindSelect('tt_wp_font', 'font');

    bindRange('tt_wp_font_size', 'fontSize');
    bindRange('tt_wp_line_height', 'lineHeight');
    bindRange('tt_wp_para_gap', 'paraGap');
    bindRange('tt_wp_grain_opacity', 'grainOpacity');

    // 点击日间/夜间切换按钮：若正在自动模式，做即时临时覆盖；否则持久化手动模式
    bindSegmented('tt_wp_mode_group', 'mode', (val) => {
        if (currentSettings.autoMode === 'off') {
            updateSetting({ mode: val }, container);
        } else {
            sessionModeOverride = val;
            applyTheme(currentSettings);
            syncControls(container);
        }
    });

    bindSegmented('tt_wp_auto_mode_group', 'autoMode');

    // 选日间色板时顺手切到日间预览，选夜间色板时顺手切到夜间预览
    bindSegmented('tt_wp_day_palette_group', 'dayPalette', (val) => {
        if (currentSettings.autoMode !== 'off') sessionModeOverride = 'day';
        updateSetting({ dayPalette: val, mode: 'day' }, container);
    });
    bindSegmented('tt_wp_night_palette_group', 'nightPalette', (val) => {
        if (currentSettings.autoMode !== 'off') sessionModeOverride = 'night';
        updateSetting({ nightPalette: val, mode: 'night' }, container);
    });

    bindSegmented('tt_wp_bg_mode_group', 'bgMode');
    bindSegmented('tt_wp_texture_group', 'paperTexture');

    const resetBtn = container.querySelector('#tt_wp_reset_btn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
            sessionModeOverride = null;
            updateSetting({ ...DEFAULT_SETTINGS }, container);
        });
    }
}

async function mountSettingsPanel() {
    if (document.getElementById('tt_warm_paper_settings')) return;

    const host = document.getElementById('extensions_settings2')
        || document.getElementById('extensions_settings');
    if (!host) return;

    const html = await fetchSettingsHtml();
    const wrapper = document.createElement('div');
    wrapper.innerHTML = html.trim();
    const panelRoot = wrapper.firstElementChild;
    if (!panelRoot) return;

    host.appendChild(panelRoot);
    syncControls(panelRoot);
    bindControls(panelRoot);
}

/** 等待扩展设置容器挂载（适配 TauriTavern 异步渲染设置面板的场景） */
function ensurePanelMountedWithRetry(maxAttempts = 12, intervalMs = 500) {
    let attempts = 0;
    const tryMount = async () => {
        if (document.getElementById('tt_warm_paper_settings')) return;
        const host = document.getElementById('extensions_settings2')
            || document.getElementById('extensions_settings');
        if (host) {
            await mountSettingsPanel();
            return;
        }
        attempts += 1;
        if (attempts < maxAttempts) {
            window.setTimeout(tryMount, intervalMs);
        }
    };
    tryMount();
}

function bootstrap() {
    try {
        loadSettings();
        mountFloatingToggle();
        applyTheme(currentSettings);
        startAutoWatchers();
        ensurePanelMountedWithRetry();

        window.TTWarmPaperTheme = {
            getSettings: () => ({ ...currentSettings }),
            getEffectiveMode: () => resolveEffectiveMode(currentSettings),
            setSettings: (patch) => {
                const panel = document.getElementById('tt_warm_paper_settings');
                updateSetting(patch, panel);
            },
            toggle: (force) => {
                const next = typeof force === 'boolean' ? force : !currentSettings.enabled;
                const panel = document.getElementById('tt_warm_paper_settings');
                updateSetting({ enabled: next }, panel);
            },
            toggleDayNight: () => quickToggleDayNight(),
            reset: () => {
                sessionModeOverride = null;
                const panel = document.getElementById('tt_warm_paper_settings');
                updateSetting({ ...DEFAULT_SETTINGS }, panel);
            },
        };

        console.log('[WarmPaper] 暖纸墨韵 · 日夜轻小说阅读美化 v1.3.0 已加载。');
    } catch (err) {
        console.error('[WarmPaper] 初始化失败:', err);
    }
}

if (typeof window.jQuery === 'function') {
    window.jQuery(() => bootstrap());
} else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
} else {
    bootstrap();
}
