export type PortalTarget = 'none' | 'crazygames' | 'poki';
export type AdPlacement = 'midgame' | 'rewarded';

export interface PortalAdCallbacks {
  onStart?: () => void;
  onFinish?: () => void;
}

interface CrazyGamesSDKv3 {
  init?: () => Promise<void>;
  game?: {
    sdkGameLoadingStart?: () => void;
    sdkGameLoadingStop?: () => void;
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
  };
  ad?: {
    requestAd?: (
      type: AdPlacement,
      callbacks?: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: unknown) => void;
      },
    ) => void;
  };
  data?: {
    getItem?: (key: string) => string | null;
    setItem?: (key: string, value: string) => void;
  };
}

declare global {
  interface Window {
    CrazyGames?: { SDK?: CrazyGamesSDKv3 };
  }
}

export const PORTAL_TARGET: PortalTarget =
  (import.meta.env.VITE_PORTAL as PortalTarget | undefined) ?? 'none';

/** Ads stay disabled for CrazyGames Basic Launch; set VITE_ENABLE_ADS=true when monetizing. */
export const ADS_ENABLED = import.meta.env.VITE_ENABLE_ADS === 'true';

class PortalService {
  private initialized = false;
  private gameplayActive = false;

  private get cg(): CrazyGamesSDKv3 | undefined {
    if (typeof window === 'undefined') return undefined;
    return window.CrazyGames?.SDK;
  }

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    try {
      this.cg?.game?.sdkGameLoadingStart?.();
      if (this.cg?.init) {
        await this.cg.init();
      }
      this.cg?.game?.sdkGameLoadingStop?.();
    } catch {
      // Never block boot if portal SDK fails or is absent locally
    }
  }

  gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.cg?.game?.gameplayStart?.();
    } catch {
      // Safe fallback
    }
  }

  gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.cg?.game?.gameplayStop?.();
    } catch {
      // Safe fallback
    }
  }

  happytime(): void {
    try {
      this.cg?.game?.happytime?.();
    } catch {
      // Safe fallback
    }
  }

  async requestAd(placement: AdPlacement, callbacks?: PortalAdCallbacks): Promise<boolean> {
    if (!ADS_ENABLED || !this.cg?.ad?.requestAd) {
      return false;
    }

    return new Promise<boolean>((resolve) => {
      try {
        this.cg!.ad!.requestAd!(placement, {
          adStarted: () => {
            this.gameplayStop();
            callbacks?.onStart?.();
          },
          adFinished: () => {
            callbacks?.onFinish?.();
            resolve(true);
          },
          adError: () => {
            callbacks?.onFinish?.();
            resolve(false);
          },
        });
      } catch {
        callbacks?.onFinish?.();
        resolve(false);
      }
    });
  }

  /** Reads from CrazyGames Data SDK (cross-device saves) with localStorage fallback. */
  getStorageItem(key: string): string | null {
    try {
      const cgVal = this.cg?.data?.getItem?.(key);
      if (typeof cgVal === 'string') return cgVal;
    } catch {
      // Fall through to localStorage
    }
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  /** Writes to CrazyGames Data SDK and mirrors to localStorage safely. */
  setStorageItem(key: string, value: string): void {
    try {
      this.cg?.data?.setItem?.(key, value);
    } catch {
      // Ignore portal data errors
    }
    try {
      localStorage.setItem(key, value);
    } catch {
      // Safe fallback for sandboxed/private iframes
    }
  }
}

export const portal = new PortalService();
