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
  backdrop.style.cssText = [
    'position:fixed',
    'inset:0',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'background:radial-gradient(circle at center,rgba(15,23,42,0.58),rgba(2,6,23,0.86))',
    'backdrop-filter:blur(4px)',
    'pointer-events:auto',
    'z-index:30',
    'padding:16px',
  ].join(';');

  const hasProgress = state.wrecksCrushed > 0 || state.cash > 0 || state.prestigeLevel > 0;
  const playLabel = hasProgress ? '▶ CONTINUE HAULING' : '▶ PLAY NOW';

  const card = document.createElement('div');
  card.style.cssText = [
    'width:100%',
    'max-width:340px',
    'background:rgba(15,23,42,0.94)',
    'border:2px solid #f59e0b',
    'border-radius:18px',
    'padding:24px 20px',
    'color:#f8fafc',
    'text-align:center',
    'box-shadow:0 24px 60px rgba(0,0,0,0.7)',
  ].join(';');

  const prestigeLine =
    state.prestigeLevel > 0
      ? `<div style="font-size:11px;font-weight:800;color:#facc15;margin-bottom:6px;">★ PRESTIGE ${state.prestigeLevel}</div>`
      : '';

  card.innerHTML = `
    <div style="font-size:36px;line-height:1;margin-bottom:6px;">🚛</div>
    ${prestigeLine}
    <div style="font-size:26px;font-weight:900;letter-spacing:1px;color:#fde047;">SCRAP HAULER</div>
    <div style="font-size:12px;color:#cbd5e1;margin:6px 0 18px;">
      Magnet-tow wrecks, crush for cash, out-ram rivals &amp; build the Scrap Rocket.
    </div>
    <button type="button" id="play-btn" style="width:100%;background:linear-gradient(90deg,#f59e0b,#eab308);color:#0f172a;border:none;border-radius:12px;padding:13px 16px;font-weight:900;font-size:15px;letter-spacing:0.5px;cursor:pointer;box-shadow:0 6px 20px rgba(245,158,11,0.35);">
      ${playLabel}
    </button>
    <div style="margin-top:14px;font-size:11px;color:#94a3b8;line-height:1.5;">
      <strong style="color:#e2e8f0;">WASD / Arrows / Drag</strong> to drive<br/>
      <strong style="color:#38bdf8;">SPACE / ⚡</strong> for Nitro Boost &amp; Rival Ram
    </div>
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
