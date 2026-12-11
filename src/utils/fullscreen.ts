import { useCallback, useEffect, useState } from 'react';
import { GameProject, ViewportOrientation } from '../types/engine';

export const STANDALONE_PLAY_STORAGE_KEY = 'pocketforge_standalone_play_v1';

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  msExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenEnabled?: boolean;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
}

interface LockableScreenOrientation extends ScreenOrientation {
  lock?: (orientation: string) => Promise<void>;
}

export function getFullscreenElement(): Element | null {
  const doc = document as FullscreenDocument;
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? doc.msFullscreenElement ?? null;
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.documentElement as FullscreenElement;
  return Boolean(
    el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen
  );
}

export async function enterFullscreen(
  target?: HTMLElement | null,
  preferredOrientation?: ViewportOrientation
): Promise<boolean> {
  const el = (target ?? document.documentElement) as FullscreenElement;
  try {
    if (el.requestFullscreen) {
      await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
    } else if (el.webkitRequestFullscreen) {
      await el.webkitRequestFullscreen();
    } else if (el.msRequestFullscreen) {
      await el.msRequestFullscreen();
    } else {
      return false;
    }

    if (preferredOrientation && typeof screen !== 'undefined' && screen.orientation) {
      const orient = screen.orientation as LockableScreenOrientation;
      try {
        await orient.lock?.(
          preferredOrientation === 'landscape' ? 'landscape' : 'portrait'
        );
      } catch {
        // Orientation lock is optional (desktop / iOS browsers ignore it)
      }
    }
    return true;
  } catch {
    return false;
  }
}

export async function exitFullscreen(): Promise<void> {
  const doc = document as FullscreenDocument;
  try {
    if (typeof screen !== 'undefined' && screen.orientation) {
      const orient = screen.orientation as LockableScreenOrientation;
      try {
        orient.unlock?.();
      } catch {
        // Ignore unlock errors
      }
    }
    if (!getFullscreenElement()) return;
    if (doc.exitFullscreen) {
      await doc.exitFullscreen();
    } else if (doc.webkitExitFullscreen) {
      await doc.webkitExitFullscreen();
    } else if (doc.msExitFullscreen) {
      await doc.msExitFullscreen();
    }
  } catch {
    // Ignore exit errors
  }
}

export function useFullscreen(targetRef?: React.RefObject<HTMLElement | null>) {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(getFullscreenElement()) : false
  );

  useEffect(() => {
    const sync = () => {
      const current = getFullscreenElement();
      if (targetRef?.current) {
        setIsFullscreen(current === targetRef.current || Boolean(current));
      } else {
        setIsFullscreen(Boolean(current));
      }
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    document.addEventListener('MSFullscreenChange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
      document.removeEventListener('MSFullscreenChange', sync);
    };
  }, [targetRef]);

  const toggleFullscreen = useCallback(
    async (preferredOrientation?: ViewportOrientation): Promise<{ ok: boolean; active: boolean }> => {
      if (getFullscreenElement()) {
        await exitFullscreen();
        return { ok: true, active: false };
      }
      const ok = await enterFullscreen(targetRef?.current ?? document.documentElement, preferredOrientation);
      return { ok, active: ok };
    },
    [targetRef]
  );

  return {
    isFullscreen,
    supported: isFullscreenSupported(),
    toggleFullscreen,
    enterFullscreen: (preferredOrientation?: ViewportOrientation) =>
      enterFullscreen(targetRef?.current ?? document.documentElement, preferredOrientation),
    exitFullscreen,
  };
}

export function isStandalonePlayUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('play') === '1';
}

export function saveStandalonePlayPayload(project: GameProject): void {
  try {
    localStorage.setItem(
      STANDALONE_PLAY_STORAGE_KEY,
      JSON.stringify({
        updatedAt: Date.now(),
        project,
      })
    );
  } catch {
    // Ignore quota issues; standalone player can still fall back to saved store state
  }
}

export function loadStandalonePlayPayload(): GameProject | null {
  try {
    const raw = localStorage.getItem(STANDALONE_PLAY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.project && Array.isArray(parsed.project.scenes)) {
      return parsed.project as GameProject;
    }
  } catch {
    // Ignore malformed payload
  }
  return null;
}

export function openGameInNewTab(project: GameProject): boolean {
  saveStandalonePlayPayload(project);
  const url = new URL(window.location.href);
  url.searchParams.set('play', '1');
  url.hash = '';
  const win = window.open(url.toString(), '_blank');
  return Boolean(win);
}
