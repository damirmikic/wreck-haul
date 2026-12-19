import { ADDON_DEFS, MAX_ADDON_LEVEL } from '../config';
import type { AddonKey, GameState } from '../state';
import { getAddonCost, tryBuyAddon } from '../state';
import { sound } from '../audio/sfx';

export interface AddonsShopHandle {
  updateButton(state: GameState): void;
  isOpen(): boolean;
}

const ADDON_ORDER: AddonKey[] = ['armor', 'bullbar', 'winch', 'turbo'];

export function initAddonsShop(
  hudRoot: HTMLElement,
  state: GameState,
  onAddonBought: (key: AddonKey, newLevel: number) => void,
  onOpenChange?: (open: boolean) => void,
): AddonsShopHandle {
  // Compact "🔧 ADDONS" button at bottom-left so top bar never crowds on mobile
  const btn = document.createElement('button');
  btn.id = 'addons-btn';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Open Hauler Addons Shop');
  btn.style.cssText = [
    'position:fixed',
    'bottom:calc(20px + env(safe-area-inset-bottom, 0px))',
    'left:calc(16px + env(safe-area-inset-left, 0px))',
    'height:46px',
    'padding:0 13px',
    'border-radius:12px',
    'border:2px solid #f59e0b',
    'background:rgba(15,23,42,0.88)',
    'color:#fde047',
    'font-size:12px',
    'font-weight:900',
    'cursor:pointer',
    'pointer-events:auto',
    'display:flex',
    'align-items:center',
    'gap:6px',
    'backdrop-filter:blur(4px)',
    'touch-action:none',
  ].join(';');

  const modal = document.createElement('div');
  modal.id = 'addons-modal';
  modal.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:none',
    'align-items:center',
    'justify-content:center',
    'background:rgba(2,6,23,0.74)',
    'backdrop-filter:blur(6px)',
    'pointer-events:auto',
    'z-index:21',
    'padding:16px',
  ].join(';');

  const card = document.createElement('div');
  card.style.cssText = [
    'width:100%',
    'max-width:390px',
    'background:#0f172a',
    'border:2px solid #f59e0b',
    'border-radius:16px',
    'padding:18px',
    'color:#f8fafc',
    'box-shadow:0 20px 50px rgba(0,0,0,0.65)',
  ].join(';');

  modal.appendChild(card);
  hudRoot.append(btn, modal);

  let open = false;
  let lastBtnKey = '';

  function renderModal(): void {
    const rows = ADDON_ORDER.map((key) => {
      const def = ADDON_DEFS[key];
      const lvl = state.addons[key];
      const cost = getAddonCost(key, lvl);
      const isMax = cost === null;
      const canAfford = !isMax && state.cash >= cost;
      const catColor = def.category === 'DURABILITY' ? '#38bdf8' : '#fb923c';

      const actionHtml = isMax
        ? `<span style="color:#c084fc;font-weight:900;font-size:11px;padding:6px 10px;">MAX</span>`
        : `<button type="button" data-buy-addon="${key}" ${canAfford ? '' : 'disabled'} style="background:${
            canAfford ? '#22c55e' : 'rgba(148,163,184,0.16)'
          };color:${canAfford ? '#052e16' : '#64748b'};border:none;border-radius:8px;padding:7px 11px;font-weight:900;font-size:11px;cursor:${
            canAfford ? 'pointer' : 'not-allowed'
          };white-space:nowrap;">$${cost.toLocaleString()}</button>`;

      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;background:rgba(30,41,59,0.8);border:1px solid rgba(148,163,184,0.2);border-radius:10px;padding:10px 12px;">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="font-size:15px;">${def.icon}</span>
              <strong style="font-size:12.5px;">${def.name}</strong>
              <span style="font-size:9px;font-weight:800;color:${catColor};background:rgba(255,255,255,0.06);padding:1px 5px;border-radius:4px;">${def.category}</span>
            </div>
            <div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">${def.desc}</div>
            <div style="font-size:10px;color:#fde047;font-weight:700;margin-top:3px;">Level ${lvl}/${MAX_ADDON_LEVEL}</div>
          </div>
          ${actionHtml}
        </div>
      `;
    }).join('');

    card.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div>
          <div style="font-size:16px;font-weight:900;color:#fde047;">🔧 HAULER ADDONS</div>
          <div style="font-size:11px;color:#94a3b8;">Bolt-on Durability &amp; Strength · Cash: <strong style="color:#ffd166;">$${state.cash.toLocaleString()}</strong></div>
        </div>
        <button type="button" data-close-addons="1" style="background:rgba(148,163,184,0.18);color:#f8fafc;border:none;border-radius:8px;width:30px;height:30px;font-weight:900;cursor:pointer;">✕</button>
      </div>
      <div style="display:grid;gap:8px;">
        ${rows}
      </div>
    `;
  }

  btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    open = true;
    renderModal();
    modal.style.display = 'flex';
    onOpenChange?.(true);
  });

  modal.addEventListener('pointerdown', (e) => e.stopPropagation());
  modal.addEventListener('click', (e) => {
    e.stopPropagation();
    const target = e.target as HTMLElement | null;
    if (target === modal || target?.closest('[data-close-addons]')) {
      open = false;
      modal.style.display = 'none';
      onOpenChange?.(false);
      return;
    }
    const buyEl = target?.closest('[data-buy-addon]') as HTMLElement | null;
    if (buyEl) {
      const key = buyEl.getAttribute('data-buy-addon') as AddonKey | null;
      if (key) {
        const res = tryBuyAddon(state, key);
        if (res.purchased) {
          sound.playZoneUnlock();
          onAddonBought(key, res.newLevel);
          renderModal();
        }
      }
    }
  });

  return {
    updateButton(curState: GameState) {
      let affordableCount = 0;
      let totalLevels = 0;
      for (const k of ADDON_ORDER) {
        totalLevels += curState.addons[k];
        const cost = getAddonCost(k, curState.addons[k]);
        if (cost !== null && curState.cash >= cost) affordableCount += 1;
      }
      const key = `${affordableCount}|${totalLevels}`;
      if (key === lastBtnKey) return;
      lastBtnKey = key;

      const badge =
        affordableCount > 0
          ? `<span style="background:#22c55e;color:#052e16;font-size:9.5px;font-weight:900;padding:1px 5px;border-radius:99px;">${affordableCount}</span>`
          : '';
      btn.innerHTML = `<span>🔧 ADDONS</span>${badge}`;
      btn.style.borderColor = affordableCount > 0 ? '#22c55e' : '#f59e0b';
    },

    isOpen() {
      return open;
    },
  };
}
