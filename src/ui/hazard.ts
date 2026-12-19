import type { GameState } from '../state';
import { saveGameState } from '../state';

export const MAX_HAZARD_LIVES = 3;

export interface HazardUiHandle {
  update(enabled: boolean, lives: number, maxLives: number): void;
  showWreckedModal(repairCost: number, maxLives: number): void;
  hideWreckedModal(): void;
  isModalOpen(): boolean;
}

export function initHazardUi(
  hudRoot: HTMLElement,
  state: GameState,
  onToggle: (enabled: boolean) => void,
  onRespawn: () => void,
  onOpenChange?: (open: boolean) => void,
): HazardUiHandle {
  // Compact toggle button placed cleanly to the right of #mute-toggle
  const btn = document.createElement('button');
  btn.id = 'hazard-toggle';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Toggle Chain Crash Mode');
  btn.style.cssText = [
    'position:fixed',
    'top:calc(74px + env(safe-area-inset-top, 0px))',
    'left:calc(58px + env(safe-area-inset-left, 0px))',
    'height:38px',
    'padding:0 10px',
    'border-radius:10px',
    'border:1px solid rgba(148,163,184,0.28)',
    'background:rgba(15,23,42,0.84)',
    'color:#e2e8f0',
    'font-size:11px',
    'font-weight:800',
    'cursor:pointer',
    'pointer-events:auto',
    'display:flex',
    'align-items:center',
    'gap:5px',
    'backdrop-filter:blur(4px)',
  ].join(';');

  // Hearts indicator right below #mute-toggle / #hazard-toggle when Hazard mode is ON
  const livesEl = document.createElement('div');
  livesEl.id = 'hazard-lives';
  livesEl.style.cssText = [
    'position:fixed',
    'top:calc(118px + env(safe-area-inset-top, 0px))',
    'left:calc(12px + env(safe-area-inset-left, 0px))',
    'padding:4px 9px',
    'border-radius:9px',
    'border:1px solid rgba(239,68,68,0.45)',
    'background:rgba(15,23,42,0.84)',
    'font-size:13px',
    'letter-spacing:2px',
    'pointer-events:none',
    'display:none',
    'backdrop-filter:blur(4px)',
  ].join(';');

  // Wrecked / Out-of-Lives Modal
  const modal = document.createElement('div');
  modal.id = 'wrecked-modal';
  modal.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:none',
    'align-items:center',
    'justify-content:center',
    'background:rgba(2,6,23,0.72)',
    'backdrop-filter:blur(6px)',
    'pointer-events:auto',
    'z-index:22',
    'padding:16px',
  ].join(';');

  const card = document.createElement('div');
  card.style.cssText = [
    'width:100%',
    'max-width:330px',
    'background:#0f172a',
    'border:2px solid #ef4444',
    'border-radius:16px',
    'padding:20px',
    'color:#f8fafc',
    'text-align:center',
    'box-shadow:0 20px 50px rgba(0,0,0,0.65)',
  ].join(';');

  modal.appendChild(card);
  hudRoot.append(btn, livesEl, modal);

  let modalOpen = false;
  let lastKey = '';

  btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    state.chainHazardMode = !state.chainHazardMode;
    saveGameState(state);
    onToggle(state.chainHazardMode);
  });

  modal.addEventListener('pointerdown', (e) => e.stopPropagation());
  modal.addEventListener('click', (e) => {
    e.stopPropagation();
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-action="respawn"]')) {
      modalOpen = false;
      modal.style.display = 'none';
      onOpenChange?.(false);
      onRespawn();
    } else if (target?.closest('[data-action="safe"]')) {
      modalOpen = false;
      modal.style.display = 'none';
      state.chainHazardMode = false;
      saveGameState(state);
      onToggle(false);
      onOpenChange?.(false);
      onRespawn();
    }
  });

  return {
    update(enabled: boolean, lives: number, maxLives: number) {
      const compact = typeof window !== 'undefined' && window.innerWidth < 460;
      const key = `${enabled ? 1 : 0}|${lives}|${maxLives}|${compact ? 1 : 0}`;
      if (key === lastKey) return;
      lastKey = key;

      if (enabled) {
        btn.textContent = compact ? '💀 +25%' : '💀 CHAIN CRASH +25%';
        btn.style.borderColor = '#ef4444';
        btn.style.color = '#fca5a5';
        livesEl.style.display = 'block';
        const full = '❤️'.repeat(Math.max(0, lives));
        const empty = '🖤'.repeat(Math.max(0, maxLives - lives));
        livesEl.textContent = `${full}${empty}`;
      } else {
        btn.textContent = compact ? '🛡 SAFE' : '🛡 CHAIN SAFE';
        btn.style.borderColor = 'rgba(148,163,184,0.28)';
        btn.style.color = '#e2e8f0';
        livesEl.style.display = 'none';
      }
    },

    showWreckedModal(repairCost: number, maxLives: number) {
      modalOpen = true;
      onOpenChange?.(true);
      card.innerHTML = `
        <div style="font-size:34px;margin-bottom:4px;">💥</div>
        <div style="font-size:19px;font-weight:900;color:#f87171;">RIG WRECKED!</div>
        <div style="font-size:12px;color:#94a3b8;margin:6px 0 14px;">
          You slammed into your own tow chain and lost all ${maxLives} lives.
        </div>
        <div style="background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.35);border-radius:10px;padding:10px;margin-bottom:16px;font-size:12px;">
          Repair Fee: <strong style="color:#ffd166;">-$${repairCost.toLocaleString()}</strong> (15% cash)<br/>
          <span style="color:#94a3b8;font-size:10px;">All upgrades, addons, zones, drones &amp; prestige are safe.</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button type="button" data-action="respawn" style="background:#ef4444;color:#fff;border:none;border-radius:10px;padding:11px;font-weight:900;font-size:13px;cursor:pointer;">🔧 REPAIR &amp; RESPAWN (${maxLives} ❤️)</button>
          <button type="button" data-action="safe" style="background:rgba(148,163,184,0.16);color:#e2e8f0;border:1px solid rgba(148,163,184,0.3);border-radius:10px;padding:9px;font-weight:700;font-size:12px;cursor:pointer;">Switch to 🛡 Chain Safe Mode</button>
        </div>
      `;
      modal.style.display = 'flex';
    },

    hideWreckedModal() {
      modalOpen = false;
      modal.style.display = 'none';
    },

    isModalOpen() {
      return modalOpen;
    },
  };
}
