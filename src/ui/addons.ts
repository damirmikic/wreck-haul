import { ADDON_DEFS, MAX_ADDON_LEVEL } from '../config';
import type { AddonKey, GameState } from '../state';
import { getAddonCost, tryBuyAddon } from '../state';
import { sound } from '../audio/sfx';

export interface AddonsShopHandle {
  updateButton(state: GameState): void;
  toggle(): void;
  close(): void;
  isOpen(): boolean;
}

const ADDON_ORDER: AddonKey[] = ['armor', 'bullbar', 'winch', 'turbo'];

export function initAddonsShop(
  hudRoot: HTMLElement,
  state: GameState,
  onAddonBought: (key: AddonKey, newLevel: number) => void,
  onOpenChange?: (open: boolean) => void,
): AddonsShopHandle {
  // Industrial chamfered GARAGE / ADDONS button at bottom-left
  const btn = document.createElement('button');
  btn.id = 'addons-btn';
  btn.type = 'button';
  btn.className = 'g-btn g-btn-steel';
  btn.setAttribute('aria-label', 'Open Hauler Addons Shop');
  btn.style.cssText = [
    'position:fixed',
    'bottom:calc(20px + env(safe-area-inset-bottom, 0px))',
    'left:calc(16px + env(safe-area-inset-left, 0px))',
    'height:48px',
    'padding:0 15px',
    'border-color:#f59e0b',
    'color:#fde047',
    'font-size:14px',
    'pointer-events:auto',
    'display:flex',
    'align-items:center',
    'gap:7px',
    'touch-action:none',
  ].join(';');

  const modal = document.createElement('div');
  modal.id = 'addons-modal';
  modal.className = 'g-modal-backdrop';
  modal.style.zIndex = '21';

  const card = document.createElement('div');
  card.className = 'g-plate';
  card.style.cssText = 'width:100%;max-width:400px;overflow:hidden;border-color:#f59e0b;';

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
        ? `<span class="g-display" style="color:#c084fc;font-size:12px;padding:6px 10px;">MAXED</span>`
        : `<button type="button" data-buy-addon="${key}" ${canAfford ? '' : 'disabled'} class="g-btn ${
            canAfford ? 'g-btn-green' : 'g-btn-steel'
          }" style="padding:7px 12px;font-size:12px;opacity:${
            canAfford ? '1' : '0.45'
          };cursor:${canAfford ? 'pointer' : 'not-allowed'};white-space:nowrap;">$${cost.toLocaleString()}</button>`;

      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;background:#0c1017;border:1px solid #334155;border-left:4px solid ${catColor};padding:10px 12px;">
          <div style="min-width:0;">
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="font-size:15px;">${def.icon}</span>
              <strong style="font-size:12.5px;text-transform:uppercase;">${def.name}</strong>
              <span style="font-size:9px;font-weight:900;color:${catColor};background:#1e293b;padding:1px 5px;border:1px solid #334155;">${def.category}</span>
            </div>
            <div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">${def.desc}</div>
            <div style="font-size:10px;color:#fde047;font-weight:800;margin-top:3px;">TIER ${lvl}/${MAX_ADDON_LEVEL}</div>
          </div>
          ${actionHtml}
        </div>
      `;
    }).join('');

    card.innerHTML = `
      <div class="g-hazard-strip"></div>
      <div style="padding:16px 18px 18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <div class="g-display" style="font-size:20px;color:#fde047;">🔧 GARAGE ADDONS</div>
            <div style="font-size:11px;color:#94a3b8;">Bolt-on Rig Parts · Cash: <strong style="color:#fde047;">$${state.cash.toLocaleString()}</strong></div>
          </div>
          <button type="button" data-close-addons="1" class="g-btn g-btn-steel" style="width:34px;height:32px;font-size:14px;">✕</button>
        </div>
        <div style="display:grid;gap:8px;">
          ${rows}
        </div>
      </div>
    `;
  }

  const openModal = () => {
    if (open) return;
    open = true;
    renderModal();
    modal.style.display = 'flex';
    onOpenChange?.(true);
  };

  const closeModal = () => {
    if (!open) return;
    open = false;
    modal.style.display = 'none';
    onOpenChange?.(false);
  };

  btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    openModal();
  });

  modal.addEventListener('pointerdown', (e) => e.stopPropagation());
  modal.addEventListener('click', (e) => {
    e.stopPropagation();
    const target = e.target as HTMLElement | null;
    if (target === modal || target?.closest('[data-close-addons]')) {
      closeModal();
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
          ? `<span style="background:#22c55e;color:#052e16;font-size:9.5px;font-weight:900;padding:1px 5px;border:1px solid #052e16;">${affordableCount}</span>`
          : '';
      btn.innerHTML = `<span>🔧 ADDONS</span><span style="font-family:'Trebuchet MS',sans-serif;font-size:10px;color:#94a3b8;font-weight:900;">[G]</span>${badge}`;
      btn.style.borderColor = affordableCount > 0 ? '#22c55e' : '#f59e0b';
    },

    toggle() {
      if (open) closeModal();
      else openModal();
    },

    close: closeModal,

    isOpen() {
      return open;
    },
  };
}
