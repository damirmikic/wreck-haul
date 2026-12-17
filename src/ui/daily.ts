import type { GameState } from '../state';
import { ensureCurrentDaily, saveGameState } from '../state';
import { sound } from '../audio/sfx';

export interface DailyTaskView {
  id: string;
  label: string;
  progress: number;
  target: number;
  reward: number;
  done: boolean;
  claimed: boolean;
}

let containerEl: HTMLDivElement | null = null;
let collapsed = false;
let lastRenderKey = '';
let activeState: GameState | null = null;

export function getDailyTasks(state: GameState): DailyTaskView[] {
  const zMult = Math.max(1, state.unlockedZones);
  const claimedSet = new Set(state.daily.claimedIds);

  const crushProg = Math.min(20, state.daily.crushedToday);
  const haulProg = Math.min(5, state.daily.maxHaulToday);

  // 3rd task scales with progression so it stays meaningful after Zone 2 is unlocked
  let task3: DailyTaskView;
  if (state.unlockedZones < 2) {
    const done = state.daily.reachedZone2 || state.zoneIndex >= 1;
    task3 = {
      id: 'reach_zone_2',
      label: 'Reach Zone 2',
      progress: done ? 1 : 0,
      target: 1,
      reward: 250,
      done,
      claimed: claimedSet.has('reach_zone_2'),
    };
  } else if (state.unlockedZones < 3) {
    const done = state.zoneIndex >= 2 || state.unlockedZones >= 3;
    task3 = {
      id: 'reach_zone_3',
      label: 'Reach Zone 3',
      progress: done ? 1 : 0,
      target: 1,
      reward: 800,
      done,
      claimed: claimedSet.has('reach_zone_3'),
    };
  } else if (state.unlockedZones < 4) {
    const done = state.zoneIndex >= 3 || state.unlockedZones >= 4;
    task3 = {
      id: 'reach_zone_4',
      label: 'Reach Zone 4',
      progress: done ? 1 : 0,
      target: 1,
      reward: 2500,
      done,
      claimed: claimedSet.has('reach_zone_4'),
    };
  } else {
    const prog50 = Math.min(50, state.daily.crushedToday);
    task3 = {
      id: 'crush_50',
      label: 'Crush 50 cars',
      progress: prog50,
      target: 50,
      reward: 4000,
      done: prog50 >= 50,
      claimed: claimedSet.has('crush_50'),
    };
  }

  return [
    {
      id: 'crush_20',
      label: 'Crush 20 cars',
      progress: crushProg,
      target: 20,
      reward: 150 * zMult,
      done: crushProg >= 20,
      claimed: claimedSet.has('crush_20'),
    },
    {
      id: 'haul_5',
      label: 'Haul 5 at once',
      progress: haulProg,
      target: 5,
      reward: 200 * zMult,
      done: haulProg >= 5,
      claimed: claimedSet.has('haul_5'),
    },
    task3,
  ];
}

function claimDailyTask(state: GameState, taskId: string): void {
  const tasks = getDailyTasks(state);
  const task = tasks.find((t) => t.id === taskId);
  if (!task || !task.done || task.claimed) return;

  state.daily.claimedIds.push(task.id);
  state.cash += task.reward;
  state.totalEarned += task.reward;
  saveGameState(state);
  sound.playZoneUnlock();
  lastRenderKey = '';
}

export function initDailyChecklist(hudRoot: HTMLElement): void {
  if (containerEl) return;
  collapsed = typeof window !== 'undefined' && window.innerWidth < 520;

  const el = document.createElement('div');
  el.id = 'daily-checklist';
  el.style.cssText = [
    'position:fixed',
    'top:calc(74px + env(safe-area-inset-top, 0px))',
    'right:calc(12px + env(safe-area-inset-right, 0px))',
    'min-width:136px',
    'max-width:216px',
    'background:rgba(15,23,42,0.86)',
    'border:1px solid rgba(148,163,184,0.26)',
    'border-radius:10px',
    'padding:7px 10px',
    'color:#f8fafc',
    'font-size:11px',
    'line-height:1.35',
    'pointer-events:auto',
    'cursor:pointer',
    'backdrop-filter:blur(4px)',
  ].join(';');

  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    const target = e.target as HTMLElement | null;
    const claimBtn = target?.closest('[data-claim-id]') as HTMLElement | null;
    if (claimBtn && activeState) {
      const id = claimBtn.getAttribute('data-claim-id');
      if (id) {
        claimDailyTask(activeState, id);
        syncDailyChecklist(activeState);
        return;
      }
    }
    collapsed = !collapsed;
    lastRenderKey = '';
    if (activeState) syncDailyChecklist(activeState);
  });

  hudRoot.appendChild(el);
  containerEl = el;
  lastRenderKey = '';
}

export function syncDailyChecklist(state: GameState): void {
  activeState = state;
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
  const renderKey = `${collapsed ? 1 : 0}|${state.daily.dateKey}|${tasks
    .map((t) => `${t.id}:${t.progress}/${t.target}:${t.claimed ? 1 : 0}`)
    .join(',')}`;
  if (renderKey === lastRenderKey) return;
  lastRenderKey = renderKey;

  const completedCount = tasks.filter((t) => t.done).length;
  const unclaimedCount = tasks.filter((t) => t.done && !t.claimed).length;
  const chevron = collapsed ? '▸' : '▾';
  const badgeHtml =
    unclaimedCount > 0
      ? `<span style="background:#22c55e;color:#052e16;font-weight:900;font-size:9px;padding:1px 5px;border-radius:99px;">+${unclaimedCount}</span>`
      : '';

  const rowsHtml = collapsed
    ? ''
    : tasks
        .map((t) => {
          const rightSide =
            t.done && !t.claimed
              ? `<button type="button" data-claim-id="${t.id}" style="background:#22c55e;color:#052e16;border:none;border-radius:6px;padding:2px 6px;font-size:10px;font-weight:900;cursor:pointer;">+$${t.reward}</button>`
              : `<span style="font-variant-numeric:tabular-nums;color:${t.claimed ? '#4ade80' : '#94a3b8'};">${t.claimed ? '✓' : `${t.progress}/${t.target}`}</span>`;
          return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;color:${t.done ? '#4ade80' : '#e2e8f0'};">
        <span style="text-decoration:${t.claimed ? 'line-through' : 'none'};opacity:${t.claimed ? '0.75' : '1'};">${t.done ? '✓' : '○'} ${t.label}</span>
        ${rightSide}
      </div>`;
        })
        .join('');

  containerEl.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;${collapsed ? '' : 'margin-bottom:5px;'}font-weight:700;color:#ffd166;font-size:11px;">
      <span>DAILY ${chevron}</span>
      <span style="display:flex;align-items:center;gap:5px;color:#94a3b8;font-weight:600;">${badgeHtml}${completedCount}/3</span>
    </div>
    ${rowsHtml}
  `;
}
