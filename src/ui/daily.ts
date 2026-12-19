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
  el.className = 'g-plate';
  el.style.cssText = [
    'position:fixed',
    'top:calc(76px + env(safe-area-inset-top, 0px))',
    'right:calc(12px + env(safe-area-inset-right, 0px))',
    'min-width:142px',
    'max-width:224px',
    'color:#f8fafc',
    'font-size:11px',
    'line-height:1.35',
    'pointer-events:auto',
    'cursor:pointer',
    'overflow:hidden',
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
      ? `<span style="background:#22c55e;color:#052e16;font-weight:900;font-size:9.5px;padding:1px 5px;border:1px solid #052e16;">+${unclaimedCount}</span>`
      : '';

  const rowsHtml = collapsed
    ? ''
    : `<div style="padding:5px 10px 8px;background:#0c1017;border-top:1px solid #334155;">${tasks
        .map((t) => {
          const rightSide =
            t.done && !t.claimed
              ? `<button type="button" data-claim-id="${t.id}" class="g-btn g-btn-green" style="padding:2px 7px;font-size:10px;">+$${t.reward}</button>`
              : `<span style="font-variant-numeric:tabular-nums;font-weight:800;color:${t.claimed ? '#4ade80' : '#94a3b8'};">${t.claimed ? '✓' : `${t.progress}/${t.target}`}</span>`;
          return `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:3px 0;color:${t.done ? '#4ade80' : '#e2e8f0'};">
        <span style="font-weight:700;text-decoration:${t.claimed ? 'line-through' : 'none'};opacity:${t.claimed ? '0.7' : '1'};">${t.done ? '✓' : '▸'} ${t.label}</span>
        ${rightSide}
      </div>`;
        })
        .join('')}</div>`;

  containerEl.innerHTML = `
    <div style="height:4px;background:repeating-linear-gradient(-45deg,#f59e0b 0 6px,#111827 6px 12px);"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;">
      <span class="g-display" style="color:#fde047;font-size:12px;">JOBS ${chevron}</span>
      <span style="display:flex;align-items:center;gap:5px;color:#94a3b8;font-weight:800;font-size:11px;">${badgeHtml}${completedCount}/3</span>
    </div>
    ${rowsHtml}
  `;
}
