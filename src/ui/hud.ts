import type { GameState } from '../state';
import type { WorldZones } from '../world/zones';

let cashEl: HTMLElement | null = null;
let zoneEl: HTMLElement | null = null;
let silhouetteEl: HTMLElement | null = null;

export function initHud(root: HTMLElement): void {
  const bar = document.createElement('div');
  bar.style.cssText =
    'display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;';

  cashEl = document.createElement('div');
  cashEl.style.cssText =
    'background:rgba(15,23,42,0.82);padding:8px 14px;border-radius:10px;font-weight:700;font-size:18px;color:#ffd166;';

  zoneEl = document.createElement('div');
  zoneEl.style.cssText =
    'background:rgba(15,23,42,0.82);padding:8px 14px;border-radius:10px;font-size:13px;color:#e2e8f0;';

  silhouetteEl = document.createElement('div');
  silhouetteEl.style.cssText =
    'background:rgba(15,23,42,0.82);padding:8px 12px;border-radius:10px;font-size:12px;color:#94a3b8;';

  bar.append(cashEl, zoneEl, silhouetteEl);
  root.appendChild(bar);
}

export function updateHud(state: GameState, zones: WorldZones): void {
  if (cashEl) {
    cashEl.textContent = `$${state.cash.toLocaleString()}`;
  }
  if (zoneEl) {
    const current = zones.biomes[state.unlockedZoneIndex] ?? zones.biomes[0];
    zoneEl.textContent = `Zone ${state.unlockedZoneIndex + 1}/${zones.biomes.length}: ${current.name}`;
  }
  if (silhouetteEl) {
    const { engine, magnet, chain, crusher } = state.upgrades;
    silhouetteEl.textContent = `ENG ${engine} · MAG ${magnet} · CHN ${chain} · CRS ${crusher}`;
  }
}
