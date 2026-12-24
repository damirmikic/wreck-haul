// Port of ../../src/audio/sfx.ts: every sound is generated, there are no audio files.
import { AudioProcessor } from "rive/audio";
import { Ring } from "rive/shared";
import { SFX_BUMP, SFX_CRASH, SFX_CRUSH, SFX_LAUNCH, SFX_LOCK, SFX_NITRO, SFX_RAM_LOST, SFX_RAM_WON, SFX_UNLOCK } from "./sim";

const SINE: i32 = 0;
const SQUARE: i32 = 1;
const SAW: i32 = 2;
const TRIANGLE: i32 = 3;

/// One oscillator with a pitch slide and a fading volume.
export class Note {
    wave: i32 = 0;
    from: f64 = 440;
    to: f64 = 440;
    /// Seconds the pitch takes to get from `from` to `to`.
    slide: f64 = 0;
    /// Whether the pitch jumps to `to` after `slide` seconds instead of gliding there.
    jumps: bool = false;
    gain: f64 = 0.1;
    endGain: f64 = 0.001;
    /// Seconds until the volume reaches `endGain`.
    fade: f64 = 0.1;
    delay: f64 = 0;
    /// Seconds from the note's start to its cut-off.
    length: f64 = 0.1;
}

function note(wave: i32, from: f64, to: f64, slide: f64, gain: f64, fade: f64, length: f64, delay: f64 = 0): Note {
    return new Note()
        ..wave = wave
        ..from = from
        ..to = to
        ..slide = slide
        ..gain = gain
        ..fade = fade
        ..length = length
        ..delay = delay;
}

export function recipe(sound: i32): Note[] {
    if (sound == SFX_LOCK) { return [note(SQUARE, 280, 520, 0.065, 0.075, 0.08, 0.085)]; }
    if (sound == SFX_NITRO) { return [note(TRIANGLE, 140, 290, 0.14, 0.07, 0.16, 0.17)]; }
    if (sound == SFX_CRUSH) {
        let chime = note(SINE, 660, 990, 0.06, 0.08, 0.18, 0.19, 0.04);
        chime.jumps = true;
        return [note(SAW, 165, 42, 0.18, 0.14, 0.2, 0.21), chime];
    }
    // A low rumble with a rising whine. The web game has no launch to take it from.
    if (sound == SFX_LAUNCH) { return [note(SAW, 38, 72, 3.2, 0.15, 3.8, 3.9), note(SAW, 41, 90, 3.2, 0.1, 3.8, 3.9), note(TRIANGLE, 110, 620, 3.4, 0.05, 3.8, 3.9, 0.8)]; }
    if (sound == SFX_BUMP) { return [note(SAW, 220, 70, 0.09, 0.11, 0.11, 0.12)]; }
    if (sound == SFX_CRASH) { return [note(SAW, 135, 32, 0.28, 0.18, 0.3, 0.32)]; }
    if (sound == SFX_RAM_WON || sound == SFX_RAM_LOST) {
        let won = sound == SFX_RAM_WON;
        return [note(TRIANGLE, 125, 34, 0.16, 0.22, 0.18, 0.19), note(SQUARE, won ? 540 : 210, won ? 820 : 95, 0.14, 0.1, 0.16, 0.17)];
    }
    if (sound == SFX_UNLOCK) { return arpeggio([392, 493.88, 587.33, 783.99], 0.065, 0.11, 0.28, 0.3); }
    return arpeggio([440, 554.37, 659.25], 0.045, 0.1, 0.12, 0.13);
}

/// Notes that start one after another, `gap` seconds apart.
function arpeggio(pitches: f64[], gap: f64, gain: f64, fade: f64, length: f64): Note[] {
    let notes: Note[] = [];
    for (let i = 0; i < pitches.length; i++) { notes.push(note(TRIANGLE, pitches[i], pitches[i], 0, gain, fade, length, <f64>i * gap)); }
    return notes;
}

export const BASS_INTERVAL_SEC: f64 = 0.52;
const BASS_LINE: f64[] = [65.41, 65.41, 73.42, 82.41];

export function bassNote(step: i32): Note {
    let pitch = BASS_LINE[step % 4];
    let bass = note(TRIANGLE, pitch, pitch, 0, 0.032, 0.22, 0.24);
    bass.endGain = 0.0008;
    return bass;
}

/// Plays one note, a sample at a time.
export class Voice {
    note: Note = new Note();
    active: bool = false;
    private time: f64 = 0;
    private phase: f64 = 0;

    start(): void {
        this.active = true;
        this.time = -this.note.delay;
        this.phase = 0;
    }

    next(sampleRate: f64): f64 {
        if (!this.active) { return 0; }
        let n = this.note;
        let t = this.time;
        this.time += 1 / sampleRate;
        if (t < 0) { return 0; }
        if (t >= n.length) {
            this.active = false;
            return 0;
        }
        let pitch = n.to;
        if (t < n.slide) { pitch = n.jumps ? n.from : n.from * Math.pow(n.to / n.from, t / n.slide); }
        let gain = n.gain * Math.pow(n.endGain / n.gain, Math.min(1, t / n.fade));
        let p = this.phase;
        this.phase += pitch / sampleRate;
        this.phase -= Math.floor(this.phase);
        if (n.wave == SINE) { return Math.sin(p * Math.PI * 2) * gain; }
        if (n.wave == SQUARE) { return p < 0.5 ? gain : -gain; }
        if (n.wave == SAW) { return (p * 2 - 1) * gain; }
        return (p < 0.5 ? p * 4 - 1 : 3 - p * 4) * gain;
    }
}

/// Runs on the audio thread, so it must not allocate while playing.
export class Synth extends AudioProcessor<Ring<Note>> {
    private ring: Ring<Note>? = null;
    private incoming: Note = new Note();
    private voices: Voice[] = [];
    private sampleRate: f64 = 48000;
    private channels: i32 = 2;
    private oldest: i32 = 0;

    override init(sampleRate: f64, maxFrames: i32, channels: i32, ring: Ring<Note>): void {
        this.ring = ring;
        this.sampleRate = sampleRate;
        this.channels = channels;
        for (let i = 0; i < 16; i++) { this.voices.push(new Voice()); }
    }

    override process(out: StaticArray<f32>, frames: i32, startFrame: f64): void {
        while (this.ring!.receiveInto(this.incoming)) {
            let voice = this.voices[this.oldest];
            this.oldest = (this.oldest + 1) % this.voices.length;
            let spare = voice.note;
            voice.note = this.incoming;
            this.incoming = spare;
            voice.start();
        }
        for (let frame = 0; frame < frames; frame++) {
            let mix: f64 = 0;
            for (let i = 0; i < this.voices.length; i++) { mix += this.voices[i].next(this.sampleRate); }
            for (let c = 0; c < this.channels; c++) { out[frame * this.channels + c] = <f32>mix; }
        }
    }
}
