/**
 * 暖纸墨韵 · 轻小说阅读美化 (tt-warm-paper-theme)
 * 专为 TauriTavern (TT酒馆) 移动端优先设计的独立美化扩展
 * 纯前端零依赖，兼容 TauriTavern 与 SillyTavern 上游生态
 */

const EXTENSION_KEY = 'tt_warm_paper_theme';
const LOCAL_STORAGE_KEY = 'tt_warm_paper_theme_settings_v1';

const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    palette: 'xuan',       // 'xuan' | 'celadon' | 'aged'
    bgMode: 'veil',        // 'paper' | 'veil' | 'glass'
    layout: 'book',        // 'book' | 'card'
    font: 'serif',         // 'serif' | 'sans'
    fontSize: 16,          // px (13 ~ 21)
    lineHeight: 1.85,      // 1.5 ~ 2.2
    paraGap: 0.85,         // em (0.4 ~ 1.4)
    indent: false,         // 首行缩进 2em
    grain: true,           // 纸张微颗粒纹理
    compactTop: true,      // 移动端精简顶栏
    highlightQuotes: true, // 引号台词柔和着色
});

const PALETTE_THEME_COLORS = Object.freeze({
    xuan: '#F6F1E7',
    celadon: '#EEF2EC',
    aged: '#EDE2CE',
});

let currentSettings = { ...DEFAULT_SETTINGS };
let originalThemeColorMeta = null;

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

function normalizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const validPalettes = ['xuan', 'celadon', 'aged'];
    const validBgModes = ['paper', 'veil', 'glass'];
    const validLayouts = ['book', 'card'];
    const validFonts = ['serif', 'sans'];

    return {
        enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_SETTINGS.enabled,
        palette: validPalettes.includes(src.palette) ? src.palette : DEFAULT_SETTINGS.palette,
        bgMode: validBgModes.includes(src.bgMode) ? src.bgMode : DEFAULT_SETTINGS.bgMode,
        layout: validLayouts.includes(src.layout) ? src.layout : DEFAULT_SETTINGS.layout,
        font: validFonts.includes(src.font) ? src.font : DEFAULT_SETTINGS.font,
        fontSize: clampNumber(src.fontSize, 13, 21, DEFAULT_SETTINGS.fontSize),
        lineHeight: clampNumber(src.lineHeight, 1.5, 2.2, DEFAULT_SETTINGS.lineHeight),
        paraGap: clampNumber(src.paraGap, 0.4, 1.4, DEFAULT_SETTINGS.paraGap),
        indent: typeof src.indent === 'boolean' ? src.indent : DEFAULT_SETTINGS.indent,
        grain: typeof src.grain === 'boolean' ? src.grain : DEFAULT_SETTINGS.grain,
        compactTop: typeof src.compactTop === 'boolean' ? src.compactTop : DEFAULT_SETTINGS.compactTop,
        highlightQuotes: typeof src.highlightQuotes === 'boolean' ? src.highlightQuotes : DEFAULT_SETTINGS.highlightQuotes,
    };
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
            // 忽略隐私模式或存储受限错误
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

/** 将当前设置实时应用到 documentElement，关闭时完全移除类名以还原原生外观 */
export function applyTheme(settings = currentSettings) {
    const root = document.documentElement;
    if (!root) return;

    root.classList.toggle('tt-warm-paper-enabled', Boolean(settings.enabled));
    root.dataset.wpPalette = settings.palette;
    root.dataset.wpBgMode = settings.bgMode;
    root.dataset.wpLayout = settings.layout;
    root.dataset.wpFont = settings.font;
    root.dataset.wpIndent = settings.indent ? 'on' : 'off';
    root.dataset.wpGrain = settings.grain ? 'on' : 'off';
    root.dataset.wpCompactTop = settings.compactTop ? 'on' : 'off';
    root.dataset.wpQuoteTint = settings.highlightQuotes ? 'on' : 'off';

    root.style.setProperty('--wp-font-size', `${settings.fontSize}px`);
    root.style.setProperty('--wp-line-height', String(settings.lineHeight));
    root.style.setProperty('--wp-para-gap', `${settings.paraGap}em`);

    updateThemeColorMeta(settings.enabled, settings.palette);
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
                <b>📖 暖纸墨韵 · 轻小说阅读美化</b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content tt-wp-panel">
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group">
                        <span class="tt-wp-title">启用「暖纸墨韵」主题</span>
                        <span class="tt-wp-desc">关闭后立即恢复 TT 酒馆原始外观，无需重启</span>
                    </div>
                    <label class="tt-wp-switch">
                        <input type="checkbox" id="tt_wp_enabled" />
                        <span class="tt-wp-slider"></span>
                    </label>
                </div>
                <div class="tt-wp-divider"></div>
                <div class="tt-wp-block">
                    <div class="tt-wp-title">纸张色调</div>
                    <div class="tt-wp-segmented" id="tt_wp_palette_group">
                        <button type="button" class="tt-wp-seg-btn" data-value="xuan"><span class="tt-wp-swatch tt-wp-swatch-xuan"></span>宣纸暖白</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="celadon"><span class="tt-wp-swatch tt-wp-swatch-celadon"></span>青瓷月白</button>
                        <button type="button" class="tt-wp-seg-btn" data-value="aged"><span class="tt-wp-swatch tt-wp-swatch-aged"></span>旧书羊皮</button>
                    </div>
                </div>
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
                <div class="tt-wp-divider"></div>
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group"><span class="tt-wp-title">轻小说段落首行缩进</span><span class="tt-wp-desc">正文段落自动空两格</span></div>
                    <label class="tt-wp-switch"><input type="checkbox" id="tt_wp_indent" /><span class="tt-wp-slider"></span></label>
                </div>
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group"><span class="tt-wp-title">细腻纸张纤维纹理</span><span class="tt-wp-desc">纯本地 SVG 噪点叠加</span></div>
                    <label class="tt-wp-switch"><input type="checkbox" id="tt_wp_grain" /><span class="tt-wp-slider"></span></label>
                </div>
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group"><span class="tt-wp-title">移动端精简顶栏</span><span class="tt-wp-desc">收紧顶栏高度，增大阅读面积</span></div>
                    <label class="tt-wp-switch"><input type="checkbox" id="tt_wp_compact_top" /><span class="tt-wp-slider"></span></label>
                </div>
                <div class="tt-wp-row tt-wp-row-switch">
                    <div class="tt-wp-label-group"><span class="tt-wp-title">高亮中文双引号对话</span><span class="tt-wp-desc">朱砂/松烟墨色区分人物台词</span></div>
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

    setChecked('tt_wp_enabled', currentSettings.enabled);
    setChecked('tt_wp_indent', currentSettings.indent);
    setChecked('tt_wp_grain', currentSettings.grain);
    setChecked('tt_wp_compact_top', currentSettings.compactTop);
    setChecked('tt_wp_highlight_quotes', currentSettings.highlightQuotes);

    setSegmented('tt_wp_palette_group', currentSettings.palette);
    setSegmented('tt_wp_bg_mode_group', currentSettings.bgMode);

    setValue('tt_wp_layout', currentSettings.layout);
    setValue('tt_wp_font', currentSettings.font);
    setValue('tt_wp_font_size', currentSettings.fontSize);
    setValue('tt_wp_line_height', currentSettings.lineHeight);
    setValue('tt_wp_para_gap', currentSettings.paraGap);

    setText('tt_wp_font_size_val', `${currentSettings.fontSize}px`);
    setText('tt_wp_line_height_val', currentSettings.lineHeight.toFixed(2));
    setText('tt_wp_para_gap_val', `${currentSettings.paraGap.toFixed(2)}em`);
}

function updateSetting(patch, container) {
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

    const bindSelect = (id, key) => {
        const el = container.querySelector(`#${id}`);
        if (!el) return;
        el.addEventListener('change', () => updateSetting({ [key]: el.value }, container));
    };

    const bindRange = (id, key) => {
        const el = container.querySelector(`#${id}`);
        if (!el) return;
        el.addEventListener('input', () => updateSetting({ [key]: Number(el.value) }, container));
    };

    const bindSegmented = (groupId, key) => {
        const group = container.querySelector(`#${groupId}`);
        if (!group) return;
        group.querySelectorAll('.tt-wp-seg-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.dataset.value) {
                    updateSetting({ [key]: btn.dataset.value }, container);
                }
            });
        });
    };

    bindCheckbox('tt_wp_enabled', 'enabled');
    bindCheckbox('tt_wp_indent', 'indent');
    bindCheckbox('tt_wp_grain', 'grain');
    bindCheckbox('tt_wp_compact_top', 'compactTop');
    bindCheckbox('tt_wp_highlight_quotes', 'highlightQuotes');

    bindSelect('tt_wp_layout', 'layout');
    bindSelect('tt_wp_font', 'font');

    bindRange('tt_wp_font_size', 'fontSize');
    bindRange('tt_wp_line_height', 'lineHeight');
    bindRange('tt_wp_para_gap', 'paraGap');

    bindSegmented('tt_wp_palette_group', 'palette');
    bindSegmented('tt_wp_bg_mode_group', 'bgMode');

    const resetBtn = container.querySelector('#tt_wp_reset_btn');
    if (resetBtn) {
        resetBtn.addEventListener('click', () => {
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
        applyTheme(currentSettings);
        ensurePanelMountedWithRetry();

        // 暴露调试与外部联动接口
        window.TTWarmPaperTheme = {
            getSettings: () => ({ ...currentSettings }),
            setSettings: (patch) => {
                const panel = document.getElementById('tt_warm_paper_settings');
                updateSetting(patch, panel);
            },
            toggle: (force) => {
                const next = typeof force === 'boolean' ? force : !currentSettings.enabled;
                const panel = document.getElementById('tt_warm_paper_settings');
                updateSetting({ enabled: next }, panel);
            },
            reset: () => {
                const panel = document.getElementById('tt_warm_paper_settings');
                updateSetting({ ...DEFAULT_SETTINGS }, panel);
            },
        };

        console.log('[WarmPaper] 暖纸墨韵 · 轻小说阅读美化 v1.0.0 已加载。');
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
