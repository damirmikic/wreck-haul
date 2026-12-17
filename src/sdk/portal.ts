export type AdPlacement = 'midgame' | 'rewarded';

export interface PortalAdapter {
  init(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  happytime(): void;
  requestAd(placement: AdPlacement): Promise<boolean>;
}

/**
 * Stubbed CrazyGames / Poki SDK adapter.
 * Swap internals with real CrazyGames.SDK / PokiSDK calls before portal submission.
 */
export const portal: PortalAdapter = {
  init(): void {
    // Ready for CrazyGames / Poki SDK detection
  },

  gameplayStart(): void {
    // Stub: window.PokiSDK?.gameplayStart() / window.CrazyGames?.SDK.game.gameplayStart()
  },

  gameplayStop(): void {
    // Stub: window.PokiSDK?.gameplayStop() / window.CrazyGames?.SDK.game.gameplayStop()
  },

  happytime(): void {
    // Stub: window.CrazyGames?.SDK.game.happytime()
  },

  async requestAd(_placement: AdPlacement): Promise<boolean> {
    // Always resolves true in local dev stub
    return true;
  },
};
