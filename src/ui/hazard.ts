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
  // Industrial chamfered switch next to #mute-toggle
  const btn = document.createElement('button');
  btn.id = 'hazard-toggle';
  btn.type = 'button';
  btn.className = 'g-btn g-btn-steel';
  btn.setAttribute('aria-label', 'Toggle Chain Crash Mode');
  btn.style.cssText = [
    'position:fixed',
    'top:calc(76px + env(safe-area-inset-top, 0px))',
    'left:calc(58px + env(safe-area-inset-left, 0px))',
    'height:38px',
    'padding:0 11px',
    'font-size:11.5px',
    'pointer-events:auto',
    'display:flex',
    'align-items:center',
    'gap:5px',
  ].join(';');

  // Armored hearts plate right below #mute-toggle
  const livesEl = document.createElement('div');
  livesEl.id = 'hazard-lives';
  livesEl.className = 'g-plate';
  livesEl.style.cssText = [
    'position:fixed',
    'top:calc(120px + env(safe-area-inset-top, 0px))',
    'left:calc(12px + env(safe-area-inset-left, 0px))',
    'padding:4px 10px',
    'border-color:#ef4444',
    'font-size:13px',
    'letter-spacing:2px',
    'pointer-events:none',
    'display:none',
  ].join(';');

  // Wrecked / Out-of-Lives Modal
  const modal = document.createElement('div');
  modal.id = 'wrecked-modal';
  modal.className = 'g-modal-backdrop';
  modal.style.zIndex = '22';

  const card = document.createElement('div');
  card.className = 'g-plate';
  card.style.cssText = 'width:100%;max-width:340px;overflow:hidden;border-color:#ef4444;';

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
        <div style="height:8px;background:repeating-linear-gradient(-45deg,#ef4444 0 10px,#111827 10px 20px);"></div>
        <div style="padding:20px;text-align:center;">
          <div style="font-size:34px;margin-bottom:4px;">💥</div>
          <div class="g-display" style="font-size:24px;color:#f87171;">RIG WRECKED!</div>
          <div style="font-size:12px;color:#94a3b8;margin:6px 0 14px;">
            You slammed into your own tow chain and lost all ${maxLives} lives.
          </div>
          <div style="background:#0c1017;border:1px solid #7f1d1d;padding:10px;margin-bottom:16px;font-size:12px;">
            REPAIR FEE: <strong style="color:#fde047;">-$${repairCost.toLocaleString()}</strong> (15% cash)<br/>
            <span style="color:#94a3b8;font-size:10px;">All upgrades, addons, zones, drones &amp; prestige are safe.</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            <button type="button" data-action="respawn" class="g-btn g-btn-red" style="padding:12px;font-size:14px;">🔧 REPAIR &amp; RESPAWN (${maxLives} ❤️)</button>
            <button type="button" data-action="safe" class="g-btn g-btn-steel" style="padding:9px;font-size:12px;">SWITCH TO 🛡 CHAIN SAFE</button>
          </div>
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
