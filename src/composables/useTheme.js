import { ref } from 'vue'
import { cachedConfig, saveThemeOptions } from '../utils/api.js'

// Site title / background / light-dark / language come from /api/config
// (backend appearance settings), never hard-coded in the theme.
// theme_options holds only this theme's own preferences.
export const themeOptions = ref({})
export const site = ref({
  title: '',
  background: '',
  preferredTheme: 'auto',
  language: 'zh-CN',
  version: '',
  isPublic: true,
  turnstileEnabled: false,
  turnstileSiteKey: '',
  wsTimeoutMinutes: 0,
  sysConfig: {},
  customNames: {},
})

export function applyConfig(cfg) {
  const sys = cfg?.sysConfig || cfg?.site_options || {}
  site.value = {
    title: cfg?.site_title || sys.site_title || sys.title || cfg?.title || 'CF Server Monitor',
    background: sys.background_image || sys.background || cfg?.background_image || '',
    preferredTheme: sys.preferred_theme || cfg?.preferred_theme || 'auto',
    language: (cfg?.default_language && cfg.default_language !== 'auto') ? cfg.default_language : (navigator.language || 'zh-CN'),
    version: cfg?.version || '',
    isPublic: cfg?.is_public !== false,
    turnstileEnabled: cfg?.turnstile_enabled === true,
    turnstileSiteKey: cfg?.turnstile_site_key || '',
    wsTimeoutMinutes: Number(cfg?.frontend_ws_timeout_minutes ?? sys.frontend_ws_timeout_minutes ?? 0),
    sysConfig: sys,
    customNames: {
      ct: cfg?.custom_ct_name || sys.custom_ct_name || 'CT',
      cu: cfg?.custom_cu_name || sys.custom_cu_name || 'CU',
      cm: cfg?.custom_cm_name || sys.custom_cm_name || 'CM',
      bgp: cfg?.custom_bd_name || sys.custom_bd_name || cfg?.custom_bgp_name || sys.custom_bgp_name || 'BGP',
      node1: cfg?.node_1_name || sys.node_1_name || 'Node 1',
      node2: cfg?.node_2_name || sys.node_2_name || 'Node 2',
      node3: cfg?.node_3_name || sys.node_3_name || 'Node 3',
      node4: cfg?.node_4_name || sys.node_4_name || 'Node 4',
    },
  }
  // Preserve existing keys (e.g. three_net_panel_count, color_preset
  // set by the current theme); only fill defaults for missing ones.
  const existing = (cfg?.theme_options && typeof cfg.theme_options === 'object' && !Array.isArray(cfg.theme_options))
    ? cfg.theme_options : {}
  themeOptions.value = { three_net_panel_count: 3, color_preset: 'default', ...existing }
  document.title = site.value.title
  document.documentElement.lang = site.value.language
  applyColorScheme()
}

export function applyColorScheme() {
  const pref = site.value.preferredTheme
  const dark = pref === 'dark' || (pref !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

// Persist a theme-only option server-side (POST /api/theme_options).
export async function updateThemeOption(key, value) {
  themeOptions.value = { ...themeOptions.value, [key]: value }
  await saveThemeOptions(themeOptions.value)
}

export function useTheme() {
  if (cachedConfig() && !site.value.title) applyConfig(cachedConfig())
  return { site, themeOptions, updateThemeOption }
}

// sysConfig also arrives inside the /api/servers response
// (show_three_net_details, custom names, display_mode, ...).
export function applySysConfig(sys) {
  if (!sys || typeof sys !== 'object') return
  site.value.sysConfig = { ...site.value.sysConfig, ...sys }
  const n = site.value.customNames
  if (sys.custom_ct_name) n.ct = sys.custom_ct_name
  if (sys.custom_cu_name) n.cu = sys.custom_cu_name
  if (sys.custom_cm_name) n.cm = sys.custom_cm_name
  if (sys.custom_bd_name) n.bgp = sys.custom_bd_name
  if (sys.node_1_name) n.node1 = sys.node_1_name
  if (sys.node_2_name) n.node2 = sys.node_2_name
  if (sys.node_3_name) n.node3 = sys.node_3_name
  if (sys.node_4_name) n.node4 = sys.node_4_name
}
