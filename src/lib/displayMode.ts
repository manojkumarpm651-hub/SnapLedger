export type DisplayFormFactor = 'mobile' | 'tablet' | 'desktop';
export type DisplayOrientation = 'portrait' | 'landscape';
export type NavigationShellMode = 'mobile-bottom' | 'tablet-rail' | 'desktop-top';
export type DisplayLayoutOverride = 'auto' | 'mobile' | 'tablet' | 'desktop';

export interface DisplayProfileInput {
  width: number;
  height: number;
  hasCoarsePointer: boolean;
  maxTouchPoints: number;
  override?: DisplayLayoutOverride;
}

export interface DisplayProfile {
  width: number;
  height: number;
  formFactor: DisplayFormFactor;
  detectedFormFactor: DisplayFormFactor;
  orientation: DisplayOrientation;
  isTouch: boolean;
  navShell: NavigationShellMode;
  override: DisplayLayoutOverride;
}

const DISPLAY_OVERRIDE_KEY = 'snap_v2_display_layout';

export function detectDisplayProfile(input: DisplayProfileInput): DisplayProfile {
  const width = Math.max(320, Math.round(input.width || 1024));
  const height = Math.max(320, Math.round(input.height || 768));
  const isTouch = Boolean(input.hasCoarsePointer || input.maxTouchPoints > 0);
  const orientation: DisplayOrientation = width >= height ? 'landscape' : 'portrait';
  const override: DisplayLayoutOverride = input.override ?? 'auto';

  let detectedFormFactor: DisplayFormFactor;
  if (width < 640 || (isTouch && height < 520 && width < 940)) {
    // Portrait smartphones and compact landscape smartphones stay in thumb-first mobile shell
    detectedFormFactor = 'mobile';
  } else if (width < 1024 || (isTouch && width <= 1280)) {
    // Portrait/landscape tablets (640-1023px, or touch tablets up to 1280px like iPad Pro)
    detectedFormFactor = 'tablet';
  } else {
    detectedFormFactor = 'desktop';
  }

  const formFactor: DisplayFormFactor = override === 'auto' ? detectedFormFactor : override;
  const navShell: NavigationShellMode =
    formFactor === 'mobile'
      ? 'mobile-bottom'
      : formFactor === 'tablet'
        ? 'tablet-rail'
        : 'desktop-top';

  return {
    width,
    height,
    formFactor,
    detectedFormFactor,
    orientation,
    isTouch,
    navShell,
    override,
  };
}

export function loadDisplayLayoutOverride(): DisplayLayoutOverride {
  try {
    const raw = localStorage.getItem(DISPLAY_OVERRIDE_KEY);
    if (raw === 'auto' || raw === 'mobile' || raw === 'tablet' || raw === 'desktop') {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'auto';
}

export function saveDisplayLayoutOverride(mode: DisplayLayoutOverride) {
  try {
    localStorage.setItem(DISPLAY_OVERRIDE_KEY, mode);
  } catch {
    // Ignore storage write errors
  }
}

export function formatDisplayProfileSummary(profile: DisplayProfile): string {
  const formLabel =
    profile.detectedFormFactor === 'mobile'
      ? 'Phone'
      : profile.detectedFormFactor === 'tablet'
        ? 'Tablet'
        : 'Desktop';
  const orientLabel = profile.orientation === 'portrait' ? 'Portrait' : 'Landscape';
  const inputLabel = profile.isTouch ? 'Touch' : 'Pointer';
  return `${formLabel} · ${orientLabel} · ${inputLabel}`;
}
