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
  backdrop.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:none',
    'align-items:center',
    'justify-content:center',
    'background:rgba(2,6,23,0.72)',
    'backdrop-filter:blur(6px)',
    'pointer-events:auto',
    'z-index:20',
    'padding:16px',
  ].join(';');

  const card = document.createElement('div');
  card.style.cssText = [
    'width:100%',
    'max-width:360px',
    'background:#0f172a',
    'border:2px solid #facc15',
    'border-radius:16px',
    'padding:20px',
    'color:#f8fafc',
    'text-align:center',
    'box-shadow:0 20px 50px rgba(0,0,0,0.65)',
  ].join(';');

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
        <div style="font-size:32px;margin-bottom:4px;">🚀</div>
        <div style="font-size:19px;font-weight:900;color:#fde047;letter-spacing:0.4px;">SCRAP ROCKET LAUNCHED!</div>
        <div style="font-size:12px;color:#94a3b8;margin:4px 0 14px;">You conquered all 4 biomes &amp; built the Mega-Project.</div>
        <div style="background:rgba(30,41,59,0.85);border-radius:10px;padding:10px 12px;margin-bottom:14px;font-size:12px;display:grid;gap:5px;text-align:left;">
          <div style="display:flex;justify-content:space-between;"><span style="color:#94a3b8;">Wrecks Crushed</span><strong>${state.wrecksCrushed.toLocaleString()}</strong></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:#94a3b8;">Run Cash Earned</span><strong style="color:#ffd166;">$${state.totalEarned.toLocaleString()}</strong></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:#94a3b8;">Current Multiplier</span><strong>×${currentMult}</strong></div>
        </div>
        <div style="background:rgba(250,204,21,0.12);border:1px solid rgba(250,204,21,0.35);border-radius:10px;padding:10px 12px;margin-bottom:16px;font-size:12px;">
          <div style="font-weight:800;color:#fde047;margin-bottom:3px;">★ PRESTIGE ${nextStar} REWARDS</div>
          <div style="color:#e2e8f0;">Permanent <strong>×${nextMult} Cash</strong> + <strong>${nextSkin}</strong> Rig Skin</div>
          <div style="color:#94a3b8;font-size:10px;margin-top:3px;">Resets cash, zones &amp; pads · Keeps daily tasks</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button type="button" data-action="prestige" style="background:linear-gradient(90deg,#f59e0b,#eab308);color:#0f172a;border:none;border-radius:10px;padding:11px;font-weight:900;font-size:13px;cursor:pointer;">★ PRESTIGE TO ★${nextStar} (NEW CONTRACT)</button>
          <button type="button" data-action="close" style="background:rgba(148,163,184,0.16);color:#e2e8f0;border:1px solid rgba(148,163,184,0.3);border-radius:10px;padding:9px;font-weight:700;font-size:12px;cursor:pointer;">Keep Free-Roaming</button>
        </div>
      `;
      backdrop.style.display = 'flex';
    },
    hide,
    isOpen() {
      return open;
    },
  };
}
