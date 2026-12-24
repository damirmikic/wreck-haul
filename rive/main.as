// Scrap Hauler on Rive: runs the loop and connects Rive's hooks to the game.
import { Audio, AudioHandle } from "rive/audio";
import { PropertyNumber } from "rive/data";
import { KeyboardEvent, PointerEvent } from "rive/events";
import { Context, Layout } from "rive/host";
import { Renderer } from "rive/renderer";
import { Ring } from "rive/shared";
import {
    Pose, drawChain, drawCrate, drawCrusher, drawDizzy, drawDrone, drawDronePad, drawLaunch, drawMagnetRing, drawPad, drawParticles, drawRival, drawRocketPad, drawTireMarks, drawTruck,
    drawWayfinder, drawWreck
} from "./game/art";
import { PLAYED } from "./game/balance";
import { Wreck } from "./game/chain";
import { FIXED_DT, MAX_FRAME_DT, MAX_STEPS_PER_FRAME, ZONE_SIZE } from "./game/config";
import { Ground } from "./game/ground";
import { Rival } from "./game/rivals";
import { Hud, KEEP_ROAMING, NO_BUTTON, PRESTIGE } from "./game/hud";
import { Input, KEY_ENTER, KEY_ESCAPE } from "./game/input";
import { Intro } from "./game/intro";
import { Pen, fade } from "./game/pen";
import { SAVE_FIELDS, readSave, writeSave } from "./game/save";
import { Sim } from "./game/sim";
import { BASS_INTERVAL_SEC, Note, Synth, bassNote, recipe } from "./game/synth";
import { angleDelta } from "./game/truck";
import { ZONES, dropOffs, nearestDropOff } from "./game/world";

export class Main extends Layout {
    private context: Context? = null;
    private sim: Sim = new Sim(PLAYED);
    private input: Input = new Input();
    private intro: Intro = new Intro();
    private hud: Hud = new Hud();
    private ground: Ground = new Ground();
    private pen: Pen = new Pen();
    private titleOpen: bool = true;

    private width: f64 = 0;
    private height: f64 = 0;
    private scale: f64 = 1;
    private time: f64 = 0;
    private backlog: f64 = 0;
    private cameraX: f64 = 600;
    private cameraY: f64 = 600;

    private saveSlots: PropertyNumber[] = [];
    /// What the view model held after the last write. It may keep fewer digits than the game does.
    private stored: f64[] = [];
    private written: f64[] = [];

    private notes: Ring<Note> = Ring.create<Note>(8192);
    private audio: AudioHandle? = null;
    private bassTimer: f64 = 0;
    private bassStep: i32 = 0;

    override init(context: Context): bool {
        this.context = context;
        this.pen.setFont(context.font("Montserrat"));
        let viewModel = context.viewModel();
        if (viewModel == null) { return true; }
        this.saveSlots = [];
        this.written = writeSave(this.sim.state);
        this.stored = this.written.slice();
        for (let i = 0; i < SAVE_FIELDS.length; i++) {
            let slot = viewModel.getNumber(SAVE_FIELDS[i]);
            if (slot != null) { this.saveSlots.push(slot); }
        }
        return true;
    }

    override resize(width: f64, height: f64, scale: f64): void {
        this.width = width;
        this.height = height;
        this.scale = scale;
    }

    override advance(seconds: f64): bool {
        let dt = Math.min(Math.max(0, seconds), MAX_FRAME_DT);
        this.time += dt;
        this.intro.advance(dt);
        this.loadSave();
        if (!this.titleOpen) {
            if (!this.sim.victory) { this.runSteps(dt); }
            this.playSounds(dt);
        }
        this.storeSave();
        this.followTruck(dt);
        let context = this.context;
        if (context != null) { this.ground.prepare(context, this.scale); }
        return true;
    }

    private runSteps(dt: f64): void {
        this.backlog += dt;
        let steps = 0;
        // The hair of slack keeps 60 Hz frames, whose length is rounded, at one step each.
        while (this.backlog >= FIXED_DT - 0.000001 && steps < MAX_STEPS_PER_FRAME && !this.sim.victory) {
            this.sim.step(this.input.moveX(), this.input.moveY(), this.input.boosting());
            this.backlog = Math.max(0, this.backlog - FIXED_DT);
            steps++;
        }
        if (steps == MAX_STEPS_PER_FRAME || this.sim.victory) { this.backlog = 0; }
        if (this.sim.victory) { this.input.reset(); }
        this.sim.shakeTime = Math.max(0, this.sim.shakeTime - dt);
    }

    // ---- Save ----

    /// Takes over values the host has set. They can arrive at any time after `init`.
    private loadSave(): void {
        if (this.saveSlots.length != SAVE_FIELDS.length) { return; }
        let changed = false;
        let values: f64[] = [];
        for (let i = 0; i < this.saveSlots.length; i++) {
            values.push(this.saveSlots[i].value);
            if (values[i] != this.stored[i]) { changed = true; }
        }
        if (!changed) { return; }
        readSave(this.sim.state, values);
        this.sim.restore();
    }

    private storeSave(): void {
        if (this.saveSlots.length != SAVE_FIELDS.length) { return; }
        let values = writeSave(this.sim.state);
        for (let i = 0; i < this.saveSlots.length; i++) {
            let slot = this.saveSlots[i];
            if (values[i] != this.written[i] || slot.value != this.stored[i]) { slot.value = values[i]; }
            this.stored[i] = slot.value;
        }
        this.written = values;
    }

    // ---- Sound ----

    /// Browsers allow sound only after a press, so this waits for the title to be dismissed.
    private startAudio(): void {
        if (this.audio == null) { this.audio = Audio.start(() => new Synth(), this.notes); }
    }

    private playSounds(dt: f64): void {
        if (this.sim.state.muted) {
            this.sim.sounds.length = 0;
            return;
        }
        // When no processor runs, the ring fills up and further notes are dropped: the game stays silent.
        for (let i = 0; i < this.sim.sounds.length; i++) {
            let notes = recipe(this.sim.sounds[i]);
            for (let n = 0; n < notes.length; n++) { this.notes.send(notes[n]); }
        }
        this.sim.sounds.length = 0;
        this.bassTimer += dt;
        if (this.bassTimer >= BASS_INTERVAL_SEC) {
            this.bassTimer -= BASS_INTERVAL_SEC;
            this.notes.send(bassNote(this.bassStep++));
        }
    }

    // ---- Input ----

    private startGame(): void {
        this.titleOpen = false;
        this.backlog = 0;
        this.startAudio();
    }

    override keyboardEvent(event: KeyboardEvent): bool {
        if (this.intro.key(event.phase)) { return true; }
        if (event.phase == "down") {
            if (this.titleOpen) {
                this.startGame();
            } else if (this.sim.launching()) {
                this.sim.skipLaunch();
            } else if (this.sim.victory) {
                this.answerVictory(event.key == KEY_ENTER ? PRESTIGE : event.key == KEY_ESCAPE ? KEEP_ROAMING : NO_BUTTON);
            }
        }
        if (event.phase != "repeat") { this.input.key(<i32>event.key, event.phase == "down"); }
        return true;
    }

    override pointerDown(event: PointerEvent): void {
        event.hit();
        if (this.intro.blocking()) {
            this.intro.skip();
        } else if (this.titleOpen) {
            this.startGame();
        } else {
            let x = <f64>event.position.x;
            let y = <f64>event.position.y;
            if (this.sim.victory) {
                this.answerVictory(this.hud.victoryButton(x, y, this.width, this.height));
                return;
            }
            if (this.sim.launching()) {
                this.sim.skipLaunch();
                return;
            }
            if (this.hud.onMute(x, y)) {
                this.sim.state.muted = !this.sim.state.muted;
                return;
            }
            this.input.press(<i32>event.id, x, y, this.hud.onNitro(x, y, this.width, this.height));
        }
    }

    private answerVictory(button: i32): void {
        if (button == PRESTIGE) { this.sim.prestige(); }
        if (button == KEEP_ROAMING) { this.sim.victory = false; }
    }

    override pointerMove(event: PointerEvent): void {
        this.input.move(<i32>event.id, <f64>event.position.x, <f64>event.position.y);
    }

    override pointerUp(event: PointerEvent): void { this.input.release(<i32>event.id); }

    override pointerExit(event: PointerEvent): void { this.input.release(<i32>event.id); }

    // ---- Drawing ----

    private poseBetween(prevX: f64, prevY: f64, prevAngle: f64, x: f64, y: f64, angle: f64): Pose {
        let t = this.titleOpen ? 1 : this.backlog / FIXED_DT;
        return new Pose(prevX + (x - prevX) * t, prevY + (y - prevY) * t, prevAngle + angleDelta(prevAngle, angle) * t);
    }

    private truckPose(): Pose {
        let truck = this.sim.truck;
        return this.poseBetween(truck.prevX, truck.prevY, truck.prevAngle, truck.x, truck.y, truck.angle);
    }

    private wreckPose(wreck: Wreck): Pose {
        if (wreck.isFree()) { return new Pose(wreck.x, wreck.y, wreck.angle); }
        return this.poseBetween(wreck.prevX, wreck.prevY, wreck.prevAngle, wreck.x, wreck.y, wreck.angle);
    }

    private rivalPose(rival: Rival): Pose {
        return this.poseBetween(rival.prevX, rival.prevY, rival.prevAngle, rival.x, rival.y, rival.angle);
    }

    private followTruck(dt: f64): void {
        let pose = this.truckPose();
        let follow = 1 - Math.exp(-8 * dt);
        this.cameraX += (keepInside(pose.x, this.width, this.worldRight()) - this.cameraX) * follow;
        this.cameraY += (keepInside(pose.y, this.height, ZONE_SIZE) - this.cameraY) * follow;
    }

    /// How far right the camera may see: a little past the next gate.
    private worldRight(): f64 {
        return Math.min(<f64>ZONES.length * ZONE_SIZE, <f64>this.sim.state.unlockedZones * ZONE_SIZE + 140);
    }

    override draw(renderer: Renderer): void {
        let pen = this.pen;
        pen.begin(renderer);
        pen.rect(0, 0, this.width, this.height, 0xFF14171C);
        this.drawWorld(pen);
        if (!this.titleOpen) { this.hud.drawStick(pen, this.input); }
        let vfx = this.sim.vfx;
        if (vfx.flashAlpha > 0.005) { pen.rect(0, 0, this.width, this.height, fade(vfx.flashColor, vfx.flashAlpha)); }
        this.hud.drawBar(pen, this.sim.state, this.sim.truckZone(), this.width);
        this.hud.drawNitro(pen, this.sim.nitro, this.sim.boosting, this.width, this.height);
        this.hud.drawMute(pen, this.sim.state.muted);
        this.hud.drawGoal(pen, this.sim.state, this.width);
        this.hud.drawTow(pen, this.sim.chained.length, this.sim.state.towCapacity());
        if (this.titleOpen) { this.hud.drawTitle(pen, this.sim.state, this.width, this.height, this.time); } else { this.drawHint(pen); }
        if (this.sim.victory) { this.hud.drawVictory(pen, this.sim.state, this.sim.result(), this.width, this.height); }
        if (this.intro.visible()) { this.intro.draw(pen, this.width, this.height); }
    }

    private drawWorld(pen: Pen): void {
        let sim = this.sim;
        let shaking = sim.shakeTime > 0;
        let shakeX = shaking ? (Math.random() - 0.5) * 2 * sim.shakeSize : 0;
        let shakeY = shaking ? (Math.random() - 0.5) * 2 * sim.shakeSize : 0;
        pen.push(this.width / 2 - this.cameraX + shakeX, this.height / 2 - this.cameraY + shakeY);
        let halfW = this.width / 2 + 12;
        let halfH = this.height / 2 + 12;
        this.ground.draw(pen, sim.state, this.cameraX - halfW, this.cameraY - halfH, this.cameraX + halfW, this.cameraY + halfH);
        drawTireMarks(pen, sim.vfx);
        let drops = dropOffs(sim.state.unlockedZones);
        for (let i = 0; i < drops.length; i++) { drawCrusher(pen, drops[i], sim.vfx.slam, sim.chained.length > 0, this.time); }
        for (let i = 0; i < sim.world.crates.length; i++) { drawCrate(pen, sim.world.crates[i]); }
        for (let key = 0; key < sim.pads.length; key++) { drawPad(pen, sim.pads[key], key, sim.state, this.time); }
        if (sim.state.unlockedZones >= 2) { drawDronePad(pen, sim.dronePad, sim.state, this.time); }
        if (sim.state.unlockedZones >= ZONES.length) { drawRocketPad(pen, sim.rocketPad, sim.state, this.time); }

        let pose = this.truckPose();
        let tier = sim.state.tier();
        drawMagnetRing(pen, pose.x, pose.y, sim.state.magnetRadius() + sim.truck.radius, this.time);
        let links: Pose[] = [];
        for (let i = 0; i < sim.chained.length; i++) { links.push(this.wreckPose(sim.chained[i])); }
        drawChain(pen, pose.x - Math.cos(pose.angle) * tier.hitchOffset, pose.y - Math.sin(pose.angle) * tier.hitchOffset, links);
        for (let i = 0; i < sim.world.wrecks.length; i++) { drawWreck(pen, sim.world.wrecks[i], this.wreckPose(sim.world.wrecks[i]), this.time); }
        for (let i = 0; i < sim.drones.length; i++) {
            let drone = sim.drones[i];
            let carried = drone.carried;
            drawDrone(pen, drone, this.poseBetween(drone.prevX, drone.prevY, drone.prevAngle, drone.x, drone.y, drone.angle),
                carried == null ? null : this.wreckPose(carried), this.time);
        }
        for (let i = 0; i < sim.rivals.length; i++) {
            let carried: Pose[] = [];
            for (let c = 0; c < sim.rivals[i].carried.length; c++) { carried.push(this.wreckPose(sim.rivals[i].carried[c])); }
            drawRival(pen, sim.rivals[i], this.rivalPose(sim.rivals[i]), carried, this.time);
        }
        pen.renderer.save();
        if (sim.invulnerable > 0 && <i32>(this.time * 16) % 2 == 0) { pen.alpha(0.55); }
        drawTruck(pen, pose, sim.truck.radius, tier, sim.state.tierIndex(), sim.state.truckColor(), this.time);
        pen.pop();
        if (sim.stun > 0) { drawDizzy(pen, pose, this.time); }
        this.drawGuide(pen, pose, tier.bodyScale);
        drawParticles(pen, sim.vfx);
        if (sim.launching()) { drawLaunch(pen, sim.rocketPad, sim.launchTime); }

        for (let i = 0; i < sim.feedbacks.length; i++) {
            let feedback = sim.feedbacks[i];
            let left = feedback.life / feedback.maxLife;
            pen.text(feedback.text, feedback.x + 1.5, feedback.y + 1.5, 15, 900, fade(0xFF000000, 0.72 * left));
            pen.text(feedback.text, feedback.x, feedback.y, 15, 900, fade(feedback.color, left));
        }
        pen.pop();
    }

    /// Points at the crusher when there is something to deliver, else at the nearest wreck.
    private drawGuide(pen: Pen, truck: Pose, bodyScale: f64): void {
        let sim = this.sim;
        let towed = sim.chained.length;
        for (let i = 0; i < sim.world.wrecks.length; i++) {
            let wreck = sim.world.wrecks[i];
            if (wreck.golden && !wreck.chained) { drawWayfinder(pen, truck.x, truck.y, wreck.x, wreck.y, 66 * bodyScale, 0xFFFACC15, this.time); }
        }
        let drop = nearestDropOff(truck.x, truck.y, sim.state.unlockedZones);
        let crusherX = drop.centerX;
        let crusherY = drop.centerY;
        if (towed > 0) {
            let offScreen = Math.abs(crusherX - this.cameraX) > this.width * 0.45 || Math.abs(crusherY - this.cameraY) > this.height * 0.45;
            if (offScreen || towed >= sim.state.towCapacity()) {
                drawWayfinder(pen, truck.x, truck.y, crusherX, crusherY, 58 * bodyScale, 0xFFFFD166, this.time);
            }
            return;
        }
        let nearest: Wreck? = null;
        let nearestDistance: f64 = Infinity;
        for (let i = 0; i < sim.world.wrecks.length; i++) {
            let wreck = sim.world.wrecks[i];
            if (!wreck.isFree()) { continue; }
            let distance = Math.hypot(wreck.x - truck.x, wreck.y - truck.y);
            if (distance < nearestDistance) {
                nearestDistance = distance;
                nearest = wreck;
            }
        }
        if (nearest != null && (sim.state.wrecksCrushed < 6 || nearestDistance > Math.min(this.width, this.height) * 0.48)) {
            drawWayfinder(pen, truck.x, truck.y, nearest.x, nearest.y, 54 * bodyScale, 0xFF38BDF8, this.time);
        }
    }

    private drawHint(pen: Pen): void {
        let state = this.sim.state;
        let towed = this.sim.chained.length;
        if (towed >= state.towCapacity()) {
            this.hud.drawHint(pen, "CHAIN FULL: HAUL TO THE CRUSHER!", 0xFFFFD166, this.width, this.height);
        } else if (towed == 0 && state.wrecksCrushed == 0) {
            this.hud.drawHint(pen, "DRIVE NEAR WRECKS TO MAGNET-LOCK THEM!", 0xFF38BDF8, this.width, this.height);
        } else if (state.cash >= 30 && state.levels[0] + state.levels[1] + state.levels[2] + state.levels[3] == 4) {
            this.hud.drawHint(pen, "DRIVE OVER A GLOWING PAD TO UPGRADE!", 0xFF2ECC71, this.width, this.height);
        }
    }
}

/// Where the camera may look along one axis so that the view stays inside a world of this size.
function keepInside(target: f64, view: f64, size: f64): f64 {
    let low = Math.min(view / 2, size / 2);
    return Math.max(low, Math.min(Math.max(low, size - view / 2), target));
}
