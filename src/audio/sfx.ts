import { LEGACY_MUTE_KEYS, MUTE_KEY } from '../config';
import { portal } from '../sdk/portal';

function readMutePreference(): boolean {
  const current = portal.getStorageItem(MUTE_KEY);
  if (current !== null) return current === '1';
  for (const key of LEGACY_MUTE_KEYS) {
    const legacy = portal.getStorageItem(key);
    if (legacy !== null) return legacy === '1';
  }
  return false;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;
  private suspendedByHost = false;
  private loopTimer: number | null = null;
  private stepIndex = 0;

  constructor() {
    this.muted = readMutePreference();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.startBackgroundLoop();
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(value: boolean): void {
    this.muted = value;
    portal.setStorageItem(MUTE_KEY, value ? '1' : '0');
    if (this.masterGain && this.ctx) {
      const effectiveGain = value || this.suspendedByHost ? 0 : 1;
      this.masterGain.gain.setTargetAtTime(effectiveGain, this.ctx.currentTime, 0.02);
    }
  }

  /** Called when the browser tab is hidden or a portal ad begins. */
  suspendForBackground(): void {
    this.suspendedByHost = true;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
    }
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  /** Called when the browser tab returns to foreground or an ad finishes. */
  resumeFromBackground(): void {
    this.suspendedByHost = false;
    if (this.ctx && this.ctx.state === 'suspended' && !this.muted) {
      this.ctx.resume().catch(() => {});
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
    }
    return this.muted;
  }

  private startBackgroundLoop(): void {
    if (this.loopTimer !== null || typeof window === 'undefined') return;
    // Subtle low-CPU bass/pulse loop (4-step pattern at ~115 BPM)
    const bassNotes = [65.41, 65.41, 73.42, 82.41]; // C2, C2, D2, E2
    this.loopTimer = window.setInterval(() => {
      if (this.muted || this.suspendedByHost || !this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = bassNotes[this.stepIndex % bassNotes.length];
      this.stepIndex += 1;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.032, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);

      osc.connect(gain).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.24);
    }, 520);
  }

  playLock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.065);
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  playCrush(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Low mechanical crunch
    const crunch = ctx.createOscillator();
    const crunchGain = ctx.createGain();
    crunch.type = 'sawtooth';
    crunch.frequency.setValueAtTime(165, now);
    crunch.frequency.exponentialRampToValueAtTime(42, now + 0.18);
    crunchGain.gain.setValueAtTime(0.14, now);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    crunch.connect(crunchGain).connect(this.masterGain);
    crunch.start(now);
    crunch.stop(now + 0.21);

    // Cash chime
    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(660, now + 0.04);
    chime.frequency.setValueAtTime(990, now + 0.1);
    chimeGain.gain.setValueAtTime(0.08, now + 0.04);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    chime.connect(chimeGain).connect(this.masterGain);
    chime.start(now + 0.04);
    chime.stop(now + 0.23);
  }

  playUpgrade(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25];

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.1, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  playZoneUnlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const chord = [392.0, 493.88, 587.33, 783.99]; // G4, B4, D5, G5

    chord.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(gain).connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  playCrateSmash(): void {
    if (this.muted || this.suspendedByHost) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.09);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playNitroPulse(): void {
    if (this.muted || this.suspendedByHost) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(290, now + 0.14);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playCrash(): void {
    if (this.muted || this.suspendedByHost) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.28);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  /** Layered bass thud + metallic bumper clank for hauler-vs-hauler impacts. */
  playRamImpact(playerWon: boolean): void {
    if (this.muted || this.suspendedByHost) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Low bass impact thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(125, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    thudGain.gain.setValueAtTime(0.22, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thud.connect(thudGain).connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.19);

    // Metallic bumper clank
    const clank = ctx.createOscillator();
    const clankGain = ctx.createGain();
    clank.type = 'square';
    clank.frequency.setValueAtTime(playerWon ? 540 : 210, now);
    clank.frequency.exponentialRampToValueAtTime(playerWon ? 820 : 95, now + 0.14);
    clankGain.gain.setValueAtTime(0.1, now);
    clankGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    clank.connect(clankGain).connect(this.masterGain);
    clank.start(now);
    clank.stop(now + 0.17);
  }
}

export const sound = new SoundEngine();

export function initMuteButton(hudRoot: HTMLElement): void {
  const btn = document.createElement('button');
  btn.id = 'mute-toggle';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Toggle sound');
  btn.style.cssText = [
    'position:fixed',
    'top:calc(74px + env(safe-area-inset-top, 0px))',
    'left:calc(12px + env(safe-area-inset-left, 0px))',
    'width:38px',
    'height:38px',
    'border-radius:10px',
    'border:1px solid rgba(148,163,184,0.28)',
    'background:rgba(15,23,42,0.82)',
    'color:#f8fafc',
    'font-size:16px',
    'cursor:pointer',
    'pointer-events:auto',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'backdrop-filter:blur(4px)',
  ].join(';');

  const syncLabel = () => {
    btn.textContent = sound.isMuted() ? '🔇' : '🔊';
  };
  syncLabel();

  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    sound.toggleMute();
    syncLabel();
  });

  hudRoot.appendChild(btn);
}

export interface NitroButtonHandle {
  update(charge: number, active: boolean): void;
}

export function initNitroButton(
  hudRoot: HTMLElement,
  onBoostChange: (active: boolean) => void,
): NitroButtonHandle {
  const btn = document.createElement('button');
  btn.id = 'nitro-btn';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Nitro Boost');
  btn.style.cssText = [
    'position:fixed',
    'bottom:calc(20px + env(safe-area-inset-bottom, 0px))',
    'right:calc(16px + env(safe-area-inset-right, 0px))',
    'width:76px',
    'height:54px',
    'border-radius:14px',
    'border:2px solid #38bdf8',
    'background:rgba(15,23,42,0.88)',
    'color:#f8fafc',
    'font-weight:900',
    'font-size:11px',
    'cursor:pointer',
    'pointer-events:auto',
    'overflow:hidden',
    'display:flex',
    'flex-direction:column',
    'align-items:center',
    'justify-content:center',
    'gap:3px',
    'backdrop-filter:blur(4px)',
    'touch-action:none',
  ].join(';');

  const fillBar = document.createElement('div');
  fillBar.style.cssText =
    'position:absolute;left:0;bottom:0;top:0;width:100%;background:linear-gradient(90deg,rgba(14,165,233,0.45),rgba(56,189,248,0.65));pointer-events:none;transition:width 0.06s linear;';

  const label = document.createElement('span');
  label.style.cssText = 'position:relative;z-index:1;letter-spacing:0.4px;';
  label.textContent = '⚡ NITRO';

  const hint = document.createElement('span');
  hint.style.cssText = 'position:relative;z-index:1;font-size:9px;color:#bae6fd;font-weight:700;';
  hint.textContent = 'SPACE';

  btn.append(fillBar, label, hint);

  let activePtr: number | null = null;
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    activePtr = e.pointerId;
    try {
      btn.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors
    }
    onBoostChange(true);
  });

  const endBoost = (e: PointerEvent) => {
    if (e.pointerId !== activePtr) return;
    activePtr = null;
    onBoostChange(false);
  };
  btn.addEventListener('pointerup', endBoost);
  btn.addEventListener('pointercancel', endBoost);
  btn.addEventListener('lostpointercapture', () => {
    activePtr = null;
    onBoostChange(false);
  });

  hudRoot.appendChild(btn);

  let lastPct = -1;
  let lastActive = false;
  return {
    update(charge: number, active: boolean) {
      const pct = Math.round(Math.max(0, Math.min(1, charge)) * 100);
      if (pct !== lastPct) {
        lastPct = pct;
        fillBar.style.width = `${pct}%`;
      }
      if (active !== lastActive) {
        lastActive = active;
        btn.style.borderColor = active ? '#fde047' : '#38bdf8';
        btn.style.boxShadow = active ? '0 0 14px rgba(56,189,248,0.85)' : 'none';
      }
    },
  };
}
