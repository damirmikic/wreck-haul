export type DailyTaskType = 'crush' | 'earn' | 'upgrade';

export interface DailyTask {
  id: string;
  type: DailyTaskType;
  label: string;
  target: number;
  progress: number;
  claimed: boolean;
}

export interface DailyState {
  dateKey: string;
  tasks: DailyTask[];
}

const DAILY_STORAGE_KEY = 'wreck_haul_daily_v1';

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function createDefaultTasks(): DailyTask[] {
  return [
    { id: 'd1', type: 'crush', label: 'Crush 10 wrecks', target: 10, progress: 0, claimed: false },
    { id: 'd2', type: 'earn', label: 'Earn $500 cash', target: 500, progress: 0, claimed: false },
    { id: 'd3', type: 'upgrade', label: 'Buy 3 upgrades', target: 3, progress: 0, claimed: false },
  ];
}

function loadOrResetDaily(): DailyState {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(DAILY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DailyState;
      if (parsed.dateKey === today && Array.isArray(parsed.tasks)) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage errors
  }
  const fresh: DailyState = { dateKey: today, tasks: createDefaultTasks() };
  saveDaily(fresh);
  return fresh;
}

function saveDaily(daily: DailyState): void {
  try {
    localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(daily));
  } catch {
    // Ignore storage errors
  }
}

export function initDailyTasks(_hudRoot: HTMLElement): DailyState {
  return loadOrResetDaily();
}

export function recordDailyProgress(daily: DailyState, type: DailyTaskType, amount: number): void {
  if (daily.dateKey !== getTodayKey()) {
    daily.dateKey = getTodayKey();
    daily.tasks = createDefaultTasks();
  }
  let changed = false;
  for (const task of daily.tasks) {
    if (task.type === type && task.progress < task.target) {
      task.progress = Math.min(task.target, task.progress + amount);
      changed = true;
    }
  }
  if (changed) saveDaily(daily);
}
