export type ThemeMode = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'snap_v2_theme';

export function loadThemePreference(storage?: Pick<Storage, 'getItem'> | null): ThemeMode {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    const saved = store?.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors in restricted frames
  }
  return 'light';
}

export function saveThemePreference(
  theme: ThemeMode,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    store?.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage write errors
  }
}

export function applyThemeClass(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (theme === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.dataset.theme = theme;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#0B1220' : '#0E7C7B');
  }
}
