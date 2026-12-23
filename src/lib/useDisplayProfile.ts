import { useEffect, useState } from 'react';
import {
  detectDisplayProfile,
  loadDisplayLayoutOverride,
  saveDisplayLayoutOverride,
  type DisplayLayoutOverride,
  type DisplayProfile,
} from './displayMode';

function readCurrentWindowMetrics(override: DisplayLayoutOverride): DisplayProfile {
  if (typeof window === 'undefined') {
    return detectDisplayProfile({
      width: 1440,
      height: 900,
      hasCoarsePointer: false,
      maxTouchPoints: 0,
      override,
    });
  }

  const hasCoarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches ||
        window.matchMedia('(hover: none)').matches
      : false;
  const maxTouchPoints =
    typeof navigator !== 'undefined' && typeof navigator.maxTouchPoints === 'number'
      ? navigator.maxTouchPoints
      : 0;

  return detectDisplayProfile({
    width: window.innerWidth,
    height: window.innerHeight,
    hasCoarsePointer,
    maxTouchPoints,
    override,
  });
}

export function useDisplayProfile() {
  const [override, setOverride] = useState<DisplayLayoutOverride>(() =>
    loadDisplayLayoutOverride(),
  );
  const [profile, setProfile] = useState<DisplayProfile>(() =>
    readCurrentWindowMetrics(loadDisplayLayoutOverride()),
  );

  useEffect(() => {
    const sync = () => {
      setProfile(readCurrentWindowMetrics(override));
    };
    sync();

    window.addEventListener('resize', sync, { passive: true });
    window.addEventListener('orientationchange', sync, { passive: true });
    const mq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    mq?.addEventListener?.('change', sync);

    return () => {
      window.removeEventListener('resize', sync);
      window.removeEventListener('orientationchange', sync);
      mq?.removeEventListener?.('change', sync);
    };
  }, [override]);

  function updateOverride(next: DisplayLayoutOverride) {
    saveDisplayLayoutOverride(next);
    setOverride(next);
    setProfile(readCurrentWindowMetrics(next));
  }

  return { profile, setDisplayOverride: updateOverride };
}
