import type { GameState } from '../state';

export interface TitleOverlayHandle {
  isOpen(): boolean;
}

export function initTitleOverlay(
  hudRoot: HTMLElement,
  state: GameState,
  onStart: () => void,
): TitleOverlayHandle {
  const backdrop = document.createElement('div');
  backdrop.id = 'title-overlay';
  backdrop.className = 'g-modal-backdrop';
  backdrop.style.display = 'flex';
  backdrop.style.zIndex = '30';

  const hasProgress = state.wrecksCrushed > 0 || state.cash > 0 || state.prestigeLevel > 0;
  const playLabel = hasProgress ? '▶ CONTINUE HAULING' : '▶ START ENGINE';

  const card = document.createElement('div');
  card.className = 'g-plate';
  card.style.cssText = 'width:100%;max-width:360px;overflow:hidden;border-color:#f59e0b;';

  const prestigeTag =
    state.prestigeLevel > 0
      ? `<div class="g-display" style="display:inline-block;background:#451a03;border:1px solid #f59e0b;color:#fde047;font-size:11px;padding:2px 10px;margin-bottom:8px;">★ PRESTIGE ${state.prestigeLevel}</div>`
      : '';

  card.innerHTML = `
    <div class="g-hazard-strip"></div>
    <div style="padding:22px 22px 20px;text-align:center;">
      <div style="font-size:38px;line-height:1;margin-bottom:6px;filter:drop-shadow(0 3px 0 #090b0f);">🚛</div>
      ${prestigeTag}
      <div class="g-display" style="font-size:34px;line-height:1;color:#fde047;text-shadow:0 4px 0 #78350f,0 6px 14px rgba(0,0,0,0.8);">SCRAP HAULER</div>
      <div style="font-size:11px;font-weight:800;letter-spacing:1.6px;color:#38bdf8;margin:4px 0 14px;text-transform:uppercase;">Magnet · Crush · Out-Ram Rivals</div>
      <div style="background:#0c1017;border:1px solid #334155;padding:10px 12px;margin-bottom:16px;font-size:11.5px;color:#cbd5e1;line-height:1.55;">
        <div><span class="g-keycap">WASD</span> / <span class="g-keycap">ARROWS</span> / <span class="g-keycap">DRAG</span> Steer Rig</div>
        <div style="margin-top:4px;"><span class="g-keycap">SPACE</span> / <span class="g-keycap">⚡</span> Nitro Boost &amp; Ram Rivals</div>
        <div style="margin-top:4px;"><span class="g-keycap">G</span> Garage Addons</div>
      </div>
      <button type="button" id="play-btn" class="g-btn g-btn-amber" style="width:100%;padding:14px 16px;font-size:17px;">
        ${playLabel}
      </button>
    </div>
    <div class="g-hazard-strip"></div>
  `;

  backdrop.appendChild(card);
  hudRoot.appendChild(backdrop);

  let open = true;

  const dismiss = () => {
    if (!open) return;
    open = false;
    backdrop.remove();
    window.removeEventListener('keydown', onKey);
    onStart();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      dismiss();
    }
  };

  backdrop.addEventListener('pointerdown', (e) => e.stopPropagation());
  const playBtn = card.querySelector('#play-btn');
  playBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    dismiss();
  });
  window.addEventListener('keydown', onKey);

  return {
    isOpen() {
      return open;
    },
  };
}
