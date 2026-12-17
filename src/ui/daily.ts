import type { GameState } from '../state';
import { ensureCurrentDaily, saveGameState } from '../state';

export interface DailyTaskView {
  id: string;
  label: string;
  progress: number;
  target: number;
  done: boolean;
}

let containerEl: HTMLDivElement | null = null;
let lastRenderKey = '';

export function getDailyTasks(state: GameState): DailyTaskView[] {
  const crushProg = Math.min(20, state.daily.crushedToday);
  const haulProg = Math.min(5, state.daily.maxHaulToday);
  const zone2Done = state.daily.reachedZone2 || state.zoneIndex >= 1 || state.unlockedZones >= 2;

  return [
    {
      id: 'crush_20',
      label: 'Crush 20 cars',
      progress: crushProg,
      target: 20,
      done: crushProg >= 20,
    },
    {
      id: 'haul_5',
      label: 'Haul 5 at once',
      progress: haulProg,
      target: 5,
      done: haulProg >= 5,
    },
    {
      id: 'reach_zone_2',
      label: 'Reach Zone 2',
      progress: zone2Done ? 1 : 0,
      target: 1,
      done: zone2Done,
    },
  ];
}

export function initDailyChecklist(hudRoot: HTMLElement): void {
  if (containerEl) return;
  const el = document.createElement('div');
  el.id = 'daily-checklist';
  el.style.cssText = [
    'position:fixed',
    'top:72px',
    'right:12px',
    'width:196px',
    'background:rgba(15,23,42,0.82)',
    'border:1px solid rgba(148,163,184,0.22)',
    'border-radius:10px',
    'padding:8px 10px',
    'color:#f8fafc',
    'font-size:11px',
    'line-height:1.35',
    'pointer-events:none',
    'backdrop-filter:blur(4px)',
  ].join(';');
  hudRoot.appendChild(el);
  containerEl = el;
  lastRenderKey = '';
}

export function syncDailyChecklist(state: GameState): void {
  const resetHappened = ensureCurrentDaily(state);

  let changed = resetHappened;
  if (!state.daily.reachedZone2 && (state.zoneIndex >= 1 || state.unlockedZones >= 2)) {
    state.daily.reachedZone2 = true;
    changed = true;
  }

  if (changed) {
    saveGameState(state);
  }

  if (!containerEl) return;

  const tasks = getDailyTasks(state);
  const renderKey = `${state.daily.dateKey}|${tasks.map((t) => `${t.progress}/${t.target}`).join(',')}`;
  if (renderKey === lastRenderKey) return;
  lastRenderKey = renderKey;

  const completedCount = tasks.filter((t) => t.done).length;
  containerEl.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;font-weight:700;color:#ffd166;font-size:11px;">
      <span>DAILY TASKS</span>
      <span style="color:#94a3b8;font-weight:600;">${completedCount}/3</span>
    </div>
    ${tasks
      .map(
        (t) => `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;padding:2px 0;color:${t.done ? '#4ade80' : '#e2e8f0'};">
        <span style="text-decoration:${t.done ? 'line-through' : 'none'};">${t.done ? '✓' : '○'} ${t.label}</span>
        <span style="font-variant-numeric:tabular-nums;color:${t.done ? '#4ade80' : '#94a3b8'};">${t.progress}/${t.target}</span>
      </div>`,
      )
      .join('')}
  `;
}
