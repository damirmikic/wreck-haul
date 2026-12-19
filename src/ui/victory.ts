import type { GameState } from '../state';
import { getPrestigeMultiplier } from '../state';

export interface VictoryModalHandle {
  show(state: GameState): void;
  hide(): void;
  isOpen(): boolean;
}

function getNextSkinName(nextPrestige: number): string {
  if (nextPrestige >= 3) return 'Plasma Magenta';
  if (nextPrestige === 2) return 'Cyber Neon';
  return 'Gold Chrome';
}

export function initVictoryModal(
  hudRoot: HTMLElement,
  onPrestige: () => void,
  onOpenChange?: (open: boolean) => void,
): VictoryModalHandle {
  const backdrop = document.createElement('div');
  backdrop.id = 'victory-modal';
  backdrop.className = 'g-modal-backdrop';
  backdrop.style.zIndex = '20';

  const card = document.createElement('div');
  card.className = 'g-plate';
  card.style.cssText = 'width:100%;max-width:370px;overflow:hidden;border-color:#facc15;';

  backdrop.appendChild(card);
  hudRoot.appendChild(backdrop);

  let open = false;

  const hide = () => {
    if (!open) return;
    open = false;
    backdrop.style.display = 'none';
    onOpenChange?.(false);
  };

  backdrop.addEventListener('pointerdown', (e) => e.stopPropagation());
  backdrop.addEventListener('click', (e) => {
    e.stopPropagation();
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-action="close"]')) {
      hide();
    } else if (target?.closest('[data-action="prestige"]')) {
      hide();
      onPrestige();
    }
  });

  return {
    show(state: GameState) {
      open = true;
      onOpenChange?.(true);
      const nextStar = state.prestigeLevel + 1;
      const currentMult = getPrestigeMultiplier(state).toFixed(1);
      const nextMult = (1 + nextStar * 0.5).toFixed(1);
      const nextSkin = getNextSkinName(nextStar);

      card.innerHTML = `
        <div class="g-hazard-strip"></div>
        <div style="padding:20px;text-align:center;">
          <div style="font-size:34px;margin-bottom:4px;">🚀</div>
          <div class="g-display" style="font-size:22px;color:#fde047;">SCRAP ROCKET LAUNCHED!</div>
          <div style="font-size:12px;color:#94a3b8;margin:4px 0 14px;">All 4 biomes conquered &amp; Mega-Project complete.</div>
          <div style="background:#0c1017;border:1px solid #334155;padding:10px 12px;margin-bottom:14px;font-size:12px;display:grid;gap:5px;text-align:left;">
            <div style="display:flex;justify-content:space-between;"><span style="color:#94a3b8;">WRECKS CRUSHED</span><strong>${state.wrecksCrushed.toLocaleString()}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span style="color:#94a3b8;">RUN CASH EARNED</span><strong style="color:#fde047;">$${state.totalEarned.toLocaleString()}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span style="color:#94a3b8;">MULTIPLIER</span><strong>×${currentMult}</strong></div>
          </div>
          <div style="background:rgba(250,204,21,0.1);border:1px solid #f59e0b;padding:10px 12px;margin-bottom:16px;font-size:12px;">
            <div class="g-display" style="color:#fde047;font-size:13px;margin-bottom:3px;">★ PRESTIGE ${nextStar} REWARDS</div>
            <div style="color:#e2e8f0;">Permanent <strong>×${nextMult} Cash</strong> + <strong>${nextSkin}</strong> Rig Skin</div>
            <div style="color:#94a3b8;font-size:10px;margin-top:3px;">Resets cash, zones &amp; pads · Keeps daily jobs</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px;">
            <button type="button" data-action="prestige" class="g-btn g-btn-amber" style="padding:12px;font-size:14px;">★ PRESTIGE TO ★${nextStar} (NEW CONTRACT)</button>
            <button type="button" data-action="close" class="g-btn g-btn-steel" style="padding:9px;font-size:12px;">KEEP FREE-ROAMING</button>
          </div>
        </div>
        <div class="g-hazard-strip"></div>
      `;
      backdrop.style.display = 'flex';
    },
    hide,
    isOpen() {
      return open;
    },
  };
}
