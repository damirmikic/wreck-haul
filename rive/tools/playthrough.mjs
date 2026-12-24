// Times whole runs of the real game, from $0 to the launch, played by tests/autoplayer.as at two paces.
//   node rive/tools/playthrough.mjs [seeds] [--waits]
// It works on a copy in build/playthrough, so nothing in the project changes. Needs the rive CLI.
import { spawn } from "node:child_process";
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const project = join(dirname(fileURLToPath(import.meta.url)), "..");
const seeds = Number(process.argv[2] ?? 5);
const copy = join(project, "build/playthrough");
const runs = [];

mkdirSync(copy, { recursive: true });
for (const part of ["rive.yaml", "scene.rml", "Montserrat.ttf", "game", "tests"]) {
    cpSync(join(project, part), join(copy, part), { recursive: true });
}
cpSync(join(project, "tools/playthrough-main.as.txt"), join(copy, "main.as"));

/// Everything one process printed. Script logs come on stderr.
function play(seed) {
    return new Promise((resolve, reject) => {
        const child = spawn("rive", [copy, "--commands", `--seed=${seed}`]);
        let output = "";
        child.stdout.on("data", (text) => { output += text; });
        child.stderr.on("data", (text) => { output += text; });
        child.on("error", reject);
        child.on("close", () => resolve(output));
        child.stdin.end("advance 900\nquit\n");
    });
}

const outputs = [await play(1)];
for (let seed = 2; seed <= seeds; seed += 4) {
    outputs.push(...await Promise.all([0, 1, 2, 3].filter((i) => seed + i <= seeds).map((i) => play(seed + i))));
}

for (const output of outputs) {
    const open = new Map();
    for (const line of output.split("\n")) {
        if (line.includes("wasm call trapped")) throw new Error(line);
        const match = line.match(/RUN (\d+) (\w+) (\w+) (\d+) (\d+) (\d+) (\d+)/);
        if (!match) continue;
        const [, id, pace, what, ...numbers] = match;
        const [time, wrecks, earned, haul] = numbers.map(Number);
        if (!open.has(id)) open.set(id, { pace, buys: [0] });
        const run = open.get(id);
        if (what === "buy") run.buys.push(time);
        else if (what === "end" || what === "stuck") runs.push(Object.assign(run, { end: what === "end" ? time : Infinity, wrecks, earned, haul }));
        else run[what] = time;
    }
}

const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}` : "never");
const pick = (values, share) => values.toSorted((a, b) => a - b)[Math.round((values.length - 1) * share)];
const spread = (values) => [0, 0.5, 1].map((share) => clock(pick(values, share)).padStart(6)).join(" ");
const gaps = (run) => run.buys.slice(1).map((time, i) => time - run.buys[i]);

for (const pace of new Set(runs.map((run) => run.pace))) {
    const mine = runs.filter((run) => run.pace === pace);
    console.log(`\n${pace}: ${mine.length} runs   fastest median slowest`);
    for (const step of ["zone2", "zone3", "zone4", "stage1", "stage2", "end"]) {
        console.log(`  ${step.padEnd(22)}${spread(mine.map((run) => run[step] ?? Infinity))}`);
    }
    console.log(`  ${"longest wait to buy".padEnd(22)}${spread(mine.map((run) => Math.max(...gaps(run))))}`);
    const all = mine.flatMap(gaps);
    console.log(`  waits over 45 s: ${(all.filter((gap) => gap > 45).length / mine.length).toFixed(1)} per run, buys per run: ${Math.round(all.length / mine.length)}`);
    console.log(`  wrecks ${pick(mine.map((r) => r.wrecks), 0.5)}, earned $${pick(mine.map((r) => r.earned), 0.5)}, biggest haul $${pick(mine.map((r) => r.haul), 0.5)} (medians)`);
    if (process.argv.includes("--waits")) console.log("  " + mine.slice(0, 3).map((run) => run.buys.map(clock).join(" ")).join("\n  "));
}
