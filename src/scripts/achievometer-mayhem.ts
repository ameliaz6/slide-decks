// Achievometer Mayhem: an unreasonable amount of effects and synthesized sound effects
// for the Achievometer slide. Everything is generated at runtime with Canvas and Web Audio.

const SLIDE_W = 1600;
const SLIDE_H = 900;
const NEEDLE_LEN = 342;
const PIVOT = { x: 800, y: 650 };
const FINAL_ANGLE = 171;
const BAR_STEP = 12;

const EMOJI = ["🏆", "🎉", "🔥", "🚀", "⭐", "💯", "🥇", "👑", "✨", "🎊", "💥", "🤩", "🙌", "💎", "🦾", "🛡️"];
const STAMPS = [
    "LEGENDARY!",
    "MEGA ACHIEVE",
    "COMBO ×9.5",
    "UNSTOPPABLE",
    "CRITICAL SUCCESS",
    "NEW PERSONAL BEST",
    "+9.5 XP",
    "ACHIEVEMENT OVERLOAD",
    "S-TIER",
    "ULTRA ACHIEVE",
    "MAXIMUM VIBES",
    "HACKERS HATE THIS",
    "ZERO-DAY? ZERO-WAY",
    "SECURE & SPECTACULAR",
];
const STRAIN_STAMPS = ["ALMOST 10!", "SO CLOSE!", "NEARLY!", "PUSH IT!", "9.5 AND RISING"];
const CONFETTI_COLORS = ["#75cb4f", "#b7d94a", "#f7fbff", "#ed5a5a", "#efb94d", "#4fc45b", "#6fb6ff", "#ff6fd8", "#ffe14d"];

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];
const deg = (d: number) => (d * Math.PI) / 180;

// ---------------------------------------------------------------- Sound

type ToneOptions = {
    type?: OscillatorType;
    freq: number;
    to?: number;
    at?: number;
    dur: number;
    gain?: number;
    attack?: number;
    release?: number;
    detune?: number;
    filter?: number;
};

type NoiseOptions = {
    at?: number;
    dur: number;
    gain?: number;
    type?: BiquadFilterType;
    freq?: number;
    to?: number;
    q?: number;
    attack?: number;
    release?: number;
};

class Synth {
    readonly ctx = new AudioContext();
    private readonly master = this.ctx.createGain();
    private readonly noiseBuffer: AudioBuffer;
    private bus: GainNode | null = null;

    constructor() {
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -16;
        compressor.knee.value = 12;
        compressor.ratio.value = 8;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.25;
        this.master.gain.value = 0.75;
        this.master.connect(compressor).connect(this.ctx.destination);

        const length = this.ctx.sampleRate * 2;
        this.noiseBuffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    }

    get now() {
        return this.ctx.currentTime;
    }

    get live() {
        return this.bus !== null;
    }

    open() {
        this.close();
        void this.ctx.resume().catch(() => {});
        this.bus = this.ctx.createGain();
        this.bus.connect(this.master);
    }

    close() {
        const bus = this.bus;
        if (!bus) return;
        this.bus = null;
        bus.gain.setTargetAtTime(0, this.now, 0.04);
        window.setTimeout(() => bus.disconnect(), 400);
    }

    private envelope(gain: GainNode, t: number, dur: number, peak: number, attack: number, release?: number) {
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
        if (release !== undefined && dur - release > attack) gain.gain.setValueAtTime(peak, t + dur - release);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }

    tone(o: ToneOptions) {
        if (!this.bus) return null;
        const t = this.now + (o.at ?? 0);
        const osc = this.ctx.createOscillator();
        osc.type = o.type ?? "sine";
        osc.frequency.setValueAtTime(o.freq, t);
        if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
        if (o.detune) osc.detune.value = o.detune;
        const gain = this.ctx.createGain();
        this.envelope(gain, t, o.dur, o.gain ?? 0.2, o.attack ?? 0.005, o.release);
        let node: AudioNode = osc;
        if (o.filter) {
            const filter = this.ctx.createBiquadFilter();
            filter.type = "lowpass";
            filter.frequency.value = o.filter;
            osc.connect(filter);
            node = filter;
        }
        node.connect(gain).connect(this.bus);
        osc.start(t);
        osc.stop(t + o.dur + 0.05);
        return { osc, gain, t };
    }

    noise(o: NoiseOptions) {
        if (!this.bus) return null;
        const t = this.now + (o.at ?? 0);
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        const filter = this.ctx.createBiquadFilter();
        filter.type = o.type ?? "bandpass";
        filter.frequency.setValueAtTime(o.freq ?? 1000, t);
        if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
        filter.Q.value = o.q ?? 1;
        const gain = this.ctx.createGain();
        this.envelope(gain, t, o.dur, o.gain ?? 0.2, o.attack ?? 0.003, o.release);
        src.connect(filter).connect(gain).connect(this.bus);
        src.start(t, Math.random() * 1.5);
        src.stop(t + o.dur + 0.05);
        return { src, filter, gain, t };
    }

    lfo(target: AudioParam, rate: number, depth: number, at: number, dur: number, rateTo?: number) {
        if (!this.bus) return;
        const t = this.now + at;
        const osc = this.ctx.createOscillator();
        osc.frequency.setValueAtTime(rate, t);
        if (rateTo) osc.frequency.exponentialRampToValueAtTime(rateTo, t + dur);
        const gain = this.ctx.createGain();
        gain.gain.value = depth;
        osc.connect(gain).connect(target);
        osc.start(t);
        osc.stop(t + dur + 0.05);
    }
}

const NOTE = { C5: 523.25, E5: 659.25, G5: 783.99, B5: 987.77, C6: 1046.5, E6: 1318.5, B6: 1975.5 };

const ODE_FREQ: Record<string, number> = { G3: 196, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392 };
const ODE_PHRASE_A = "E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1";
const ODE_MELODY = [
    `${ODE_PHRASE_A} E4:1.5 D4:0.5 D4:2`,
    `${ODE_PHRASE_A} D4:1.5 C4:0.5 C4:2`,
    "D4:1 D4:1 E4:1 C4:1 D4:1 E4:0.5 F4:0.5 E4:1 C4:1 D4:1 E4:0.5 F4:0.5 E4:1 D4:1 C4:1 D4:1 G3:2",
    `${ODE_PHRASE_A} D4:1.5 C4:0.5 C4:2`,
].join(" ");
// One root note per 4-beat bar.
const ODE_BASS = "C4 G3 C4 G3 C4 G3 C4 C4 G3 C4 G3 G3 C4 G3 C4 C4";

const sfx = {
    recordScratch(s: Synth) {
        s.noise({ dur: 0.12, gain: 0.35, freq: 700, to: 3200, q: 3 });
        s.noise({ at: 0.13, dur: 0.18, gain: 0.3, freq: 2600, to: 500, q: 3 });
    },
    heartbeat(s: Synth, at = 0) {
        s.tone({ at, freq: 70, to: 38, dur: 0.2, gain: 0.7 });
        s.tone({ at: at + 0.22, freq: 60, to: 34, dur: 0.24, gain: 0.55 });
    },
    rev(s: Synth, at: number, dur: number) {
        for (const [type, detune, level] of [["sawtooth", 0, 0.12], ["square", 14, 0.06], ["sawtooth", -1200, 0.1]] as const) {
            const voice = s.tone({ type, freq: 45, to: 360, at, dur, gain: level, attack: 0.25, release: 0.06, detune, filter: 1800 });
            if (voice) s.lfo(voice.gain.gain, 22, level * 0.6, at, dur, 70);
        }
    },
    siren(s: Synth, at: number, dur: number) {
        for (let t = 0; t < dur; t += 0.5) {
            s.tone({ type: "square", freq: 720, at: at + t, dur: 0.25, gain: 0.035, release: 0.02, filter: 2400 });
            s.tone({ type: "square", freq: 960, at: at + t + 0.25, dur: 0.25, gain: 0.035, release: 0.02, filter: 2400 });
        }
    },
    drumroll(s: Synth, at: number, dur: number) {
        let t = 0;
        while (t < dur) {
            const progress = t / dur;
            s.noise({ at: at + t, dur: 0.07, gain: 0.05 + progress * 0.28, freq: 1900, q: 0.8 });
            s.tone({ type: "triangle", at: at + t, freq: 190, to: 140, dur: 0.06, gain: 0.04 + progress * 0.08 });
            t += 0.075 - progress * 0.045;
        }
    },
    tick(s: Synth, pitch: number) {
        s.tone({ type: "square", freq: pitch, dur: 0.035, gain: 0.07, filter: 5000 });
        s.noise({ dur: 0.02, gain: 0.12, type: "highpass", freq: 4500 });
    },
    whoosh(s: Synth) {
        s.noise({ dur: 0.45, gain: 0.22, freq: 350, to: 5200, q: 1.4, attack: 0.15 });
    },
    boom(s: Synth) {
        s.tone({ freq: 170, to: 28, dur: 1.6, gain: 1 });
        s.tone({ type: "square", freq: 90, to: 30, dur: 0.35, gain: 0.25, filter: 300 });
        s.noise({ dur: 0.9, gain: 0.7, type: "lowpass", freq: 600, to: 80 });
    },
    crash(s: Synth, at = 0) {
        s.noise({ at, dur: 3, gain: 0.32, type: "highpass", freq: 5500 });
        s.noise({ at, dur: 1.6, gain: 0.18, freq: 9000, q: 0.6 });
    },
    fanfare(s: Synth, at: number) {
        const play = (freq: number, t: number, dur: number, level = 1) => {
            s.tone({ type: "sawtooth", freq, at: at + t, dur, gain: 0.07 * level, attack: 0.02, release: dur * 0.4, filter: 2800 });
            s.tone({ type: "square", freq, at: at + t, dur, gain: 0.035 * level, attack: 0.02, release: dur * 0.4, detune: 8, filter: 2200 });
        };
        const phrase: [number, number, number][] = [
            [NOTE.C5, 0, 0.16], [NOTE.E5, 0.14, 0.16], [NOTE.G5, 0.28, 0.16], [NOTE.C6, 0.42, 0.28],
            [NOTE.G5, 0.72, 0.12], [NOTE.C6, 0.86, 0.12],
        ];
        for (const [freq, t, dur] of phrase) play(freq, t, dur);
        for (const freq of [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6]) play(freq, 1.0, 2.2, 0.9);
        s.tone({ type: "sawtooth", freq: 130.81, at: at + 1.0, dur: 2.2, gain: 0.1, attack: 0.02, release: 1, filter: 900 });
    },
    airhorn(s: Synth, at: number) {
        const blasts: [number, number][] = [[0, 0.16], [0.21, 0.16], [0.42, 0.16], [0.63, 0.95]];
        for (const [t, dur] of blasts) {
            for (const freq of [415, 440, 622, 880]) {
                s.tone({ type: "sawtooth", freq, to: freq * 0.96, at: at + t, dur, gain: 0.06, attack: 0.01, release: 0.05, filter: 3200 });
            }
        }
    },
    chime(s: Synth, at = 0) {
        s.tone({ freq: 220, to: 330, at, dur: 0.4, gain: 0.15 });
        for (const [freq, t] of [[NOTE.E6, 0.05], [NOTE.B6, 0.17]] as const) {
            s.tone({ freq, at: at + t, dur: 1.1, gain: 0.16 });
            s.tone({ freq: freq * 2, at: at + t, dur: 0.6, gain: 0.04 });
        }
    },
    coin(s: Synth, at = 0) {
        s.tone({ type: "square", freq: NOTE.B5, at, dur: 0.08, gain: 0.05, release: 0.01 });
        s.tone({ type: "square", freq: NOTE.E6, at: at + 0.08, dur: 0.38, gain: 0.05 });
    },
    launch(s: Synth) {
        s.tone({ freq: 480, to: 2400, dur: 0.7, gain: 0.035, attack: 0.05 });
        s.noise({ dur: 0.7, gain: 0.04, type: "highpass", freq: 3000, attack: 0.1 });
    },
    pop(s: Synth, level = 1) {
        s.noise({ dur: 0.55, gain: 0.45 * level, type: "lowpass", freq: 1400, to: 200 });
        s.tone({ freq: 130, to: 40, dur: 0.45, gain: 0.35 * level });
        for (let i = 0; i < 14; i++) {
            s.noise({ at: rand(0.12, 1.1), dur: 0.015, gain: rand(0.05, 0.14) * level, type: "highpass", freq: 3500 });
        }
    },
    pew(s: Synth, at = 0) {
        s.tone({ type: "square", freq: rand(1400, 1900), to: 120, at, dur: 0.22, gain: 0.05, filter: 4000 });
    },
    stampHit(s: Synth) {
        s.tone({ type: "square", freq: 220, to: 90, dur: 0.14, gain: 0.12, filter: 1200 });
        s.noise({ dur: 0.09, gain: 0.25, type: "lowpass", freq: 2500 });
        s.tone({ type: "triangle", freq: rand(700, 1200), dur: 0.12, gain: 0.05, at: 0.02 });
    },
    cheer(s: Synth, at: number, dur: number) {
        for (const freq of [650, 1050, 1600, 2400]) {
            const voice = s.noise({ at, dur, gain: 0.07, freq, q: 1.3, attack: 0.5, release: 1.6 });
            if (voice) s.lfo(voice.gain.gain, rand(3, 7), 0.025, at, dur);
        }
        for (let i = 0; i < 10; i++) {
            const start = rand(400, 700);
            s.tone({ type: "triangle", freq: start, to: start * rand(1.3, 1.8), at: at + rand(0.2, dur - 1), dur: rand(0.3, 0.6), gain: 0.025, attack: 0.08 });
        }
        for (let i = 0; i < 40; i++) {
            s.noise({ at: at + rand(0.1, dur - 0.5), dur: 0.03, gain: rand(0.03, 0.08), freq: rand(1500, 3500), q: 2 });
        }
    },
    wub(s: Synth, at: number) {
        for (const detune of [0, 12, -1200]) {
            const voice = s.tone({ type: "sawtooth", freq: 55, at, dur: 1.8, gain: 0.12, attack: 0.02, release: 0.2, detune, filter: 500 });
            if (voice) s.lfo(voice.gain.gain, 4, 0.1, at, 1.8, 12);
        }
    },
    slot(s: Synth, step: number) {
        s.tone({ type: "triangle", freq: 600 + step * 45, dur: 0.035, gain: 0.07 });
    },
    strain(s: Synth) {
        const voice = s.tone({ type: "sawtooth", freq: 85, to: 170, dur: 1.2, gain: 0.07, attack: 0.2, release: 0.1, filter: 700 });
        if (voice) s.lfo(voice.osc.frequency, 9, 12, 0, 1.2, 22);
    },
    boing(s: Synth) {
        const voice = s.tone({ freq: 620, to: 140, dur: 0.5, gain: 0.14 });
        if (voice) s.lfo(voice.osc.frequency, 18, 60, 0, 0.5);
        s.tone({ type: "triangle", freq: 950, to: 300, dur: 0.3, gain: 0.05 });
    },
    twinkle(s: Synth) {
        s.tone({ freq: rand(2200, 4200), dur: 0.3, gain: 0.025 });
    },
    // Beethoven's Ode to Joy as a music box with a soft bass line. Returns its length in seconds.
    odeToJoy(s: Synth, at = 0) {
        const beat = 0.42;
        let t = 0;
        for (const token of ODE_MELODY.split(" ")) {
            const [note, beats] = token.split(":");
            const freq = ODE_FREQ[note] * 2;
            const dur = Number(beats) * beat;
            s.tone({ type: "triangle", freq, at: at + t, dur: dur + 0.25, gain: 0.28, attack: 0.01 });
            s.tone({ freq: freq * 2, at: at + t, dur: 0.5, gain: 0.09, attack: 0.005 });
            t += dur;
        }
        ODE_BASS.split(" ").forEach((root, bar) => {
            const freq = ODE_FREQ[root] / 2;
            for (let i = 0; i < 2; i++) {
                const start = at + (bar * 4 + i * 2) * beat;
                s.tone({ type: "triangle", freq, at: start, dur: beat * 2, gain: 0.2, attack: 0.02 });
                s.tone({ type: "sine", freq: freq * 1.5, at: start + beat, dur: beat, gain: 0.09, attack: 0.02 });
            }
        });
        return t;
    },
};

// ---------------------------------------------------------------- Particles

type Kind = "confetti" | "spark" | "glitter" | "rocket" | "coin" | "emoji" | "star";

type Particle = {
    kind: Kind;
    x: number;
    y: number;
    vx: number;
    vy: number;
    g: number;
    drag: number;
    age: number;
    ttl: number;
    size: number;
    color: string;
    rot: number;
    vr: number;
    phase: number;
    text?: string;
    onDie?: (p: Particle) => void;
};

const MAX_PARTICLES = 3000;

// Pixel offsets that spell out the text, used for fireworks that explode into "9.5".
const makeShapePoints = (text: string) => {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 120;
    const ctx = canvas.getContext("2d");
    if (!ctx) return [];
    ctx.fillStyle = "#fff";
    ctx.font = "bold 100px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 120, 64);
    const { data } = ctx.getImageData(0, 0, 240, 120);
    const points: [number, number][] = [];
    for (let y = 0; y < 120; y += 5) {
        for (let x = 0; x < 240; x += 5) {
            if (data[(y * 240 + x) * 4 + 3] > 128) points.push([x - 120, y - 60]);
        }
    }
    return points;
};

// ---------------------------------------------------------------- Mayhem

const el = (tag: string, className: string, parent: HTMLElement, html = "") => {
    const node = document.createElement(tag);
    node.className = className;
    if (html) node.innerHTML = html;
    parent.append(node);
    return node;
};

class Mayhem {
    private synth: Synth | null = null;
    private readonly visual = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    private readonly stage: HTMLElement;
    private readonly svg: SVGSVGElement;
    private readonly needle: SVGGElement;
    private readonly bars: SVGPathElement[];
    private readonly score: SVGTextElement;
    private readonly canvas: HTMLCanvasElement;
    private readonly ctx: CanvasRenderingContext2D;
    private readonly fx: HTMLElement;
    private readonly flashEl: HTMLElement;

    private active = false;
    private landed = false;
    private timers: number[] = [];
    private frame = 0;
    private lastTime = 0;
    private particles: Particle[] = [];
    private shakeAmt = 0;
    private punch = 0;
    private totalAngle = 0;
    private lastAngle = 0;
    private lastBar = -1;
    private lastRevolution = 0;
    private fireworkCount = 0;
    private geo = { ratio: 1, left: 0, top: 0, scale: 1, rect: new DOMRect() };
    private readonly shapePoints = makeShapePoints("9.5");

    constructor(private readonly section: HTMLElement) {
        this.stage = section.querySelector<HTMLElement>(".achievometer-stage")!;
        this.svg = section.querySelector<SVGSVGElement>(".achievometer-gauge")!;
        this.needle = section.querySelector<SVGGElement>(".achievometer-needle")!;
        this.bars = [...section.querySelectorAll<SVGPathElement>(".achievometer-bar")];
        this.score = section.querySelector<SVGTextElement>(".achievometer-score")!;

        const backdrop = document.createElement("div");
        backdrop.className = "mayhem-backdrop";
        backdrop.setAttribute("aria-hidden", "true");
        this.stage.before(backdrop);
        el("div", "mayhem-rays", backdrop);
        el("div", "mayhem-disco", backdrop);
        el("div", "mayhem-vignette", backdrop);
        for (let i = 0; i < 6; i++) {
            const laser = el("div", "mayhem-laser", backdrop);
            laser.style.setProperty("--i", String(i));
        }

        const front = document.createElement("div");
        front.className = "mayhem-front";
        front.setAttribute("aria-hidden", "true");
        this.stage.after(front);
        this.canvas = el("canvas", "mayhem-canvas", front) as HTMLCanvasElement;
        this.canvas.width = SLIDE_W;
        this.canvas.height = SLIDE_H;
        this.ctx = this.canvas.getContext("2d")!;
        this.fx = el("div", "mayhem-fx", front);
        this.flashEl = el("div", "mayhem-flash", front);
        el("div", "mayhem-banner", front, "<span>⚠ ACHIEVEMENT LEVELS CRITICAL ⚠</span>");
        const tickerText = "★ ACHIEVING ★ 9.5/10 ★ THE ACHIEVERS ★ SECURE BY DESIGN ★ MAXIMUM ACHIEVEMENT ".repeat(3);
        el("div", "mayhem-ticker", front, `<div><span>${tickerText}</span><span>${tickerText}</span></div>`);

        section.addEventListener("pointerdown", (event) => this.onPointer(event));
        window.addEventListener("resize", () => this.active && this.measure());

        // Browsers only allow audio after a gesture, so create/resume the context on the
        // keypress or click that navigates to this slide (capture runs before Reveal's handler).
        const unlock = () => {
            if (!this.synth) {
                try {
                    this.synth = new Synth();
                } catch {
                    return;
                }
            }
            void this.synth.ctx.resume().catch(() => {});
        };
        document.addEventListener("keydown", unlock, { capture: true });
        document.addEventListener("pointerdown", unlock, { capture: true });
    }

    // ------------------------------------------------------------ lifecycle

    start() {
        this.stop();
        this.active = true;
        this.landed = false;
        this.totalAngle = 0;
        this.lastAngle = 0;
        this.lastBar = -1;
        this.lastRevolution = 0;
        this.fireworkCount = 0;
        this.synth?.open();

        if (this.visual) this.section.classList.add("mayhem-on", "mayhem-spinning");
        this.measure();

        const s = this.synth;
        if (s) {
            sfx.recordScratch(s);
            sfx.heartbeat(s, 0.05);
            sfx.rev(s, 0.35, 3.2);
            sfx.drumroll(s, 0.35, 3.2);
            sfx.siren(s, 0.6, 2.8);
            sfx.pew(s, 0.4);
            sfx.pew(s, 0.55);
        }

        this.later(() => this.land(), this.visual ? 3600 : 400);

        this.lastTime = performance.now();
        this.frame = requestAnimationFrame((t) => this.tick(t));
    }

    stop() {
        this.active = false;
        cancelAnimationFrame(this.frame);
        this.timers.forEach((id) => window.clearTimeout(id));
        this.timers = [];
        this.synth?.close();
        this.particles = [];
        this.ctx.clearRect(0, 0, SLIDE_W, SLIDE_H);
        this.fx.replaceChildren();
        this.section.classList.remove("mayhem-on", "mayhem-spinning", "mayhem-landed", "mayhem-party");
        this.stage.style.transform = "";
        this.score.textContent = "9.5/10";
        for (const node of [this.needle, this.score, this.flashEl, ...this.bars]) {
            node.getAnimations().forEach((animation) => {
                if (!(animation instanceof CSSAnimation)) animation.cancel();
            });
        }
        this.shakeAmt = 0;
        this.punch = 0;
    }

    private later(fn: () => void, ms: number) {
        const id = window.setTimeout(() => {
            if (this.active) fn();
        }, ms);
        this.timers.push(id);
    }

    private every(fn: () => void, ms: number, count = Infinity, jitter = 0) {
        let i = 0;
        const run = () => {
            if (i++ >= count) return;
            fn();
            this.later(run, ms + rand(-jitter, jitter));
        };
        run();
    }

    // ------------------------------------------------------------ geometry

    private measure() {
        const transform = this.stage.style.transform;
        this.stage.style.transform = "";
        const rect = this.section.getBoundingClientRect();
        const svgRect = this.svg.getBoundingClientRect();
        this.stage.style.transform = transform;
        if (!rect.width) return;
        const ratio = SLIDE_W / rect.width;
        this.geo = {
            ratio,
            rect,
            left: (svgRect.left - rect.left) * ratio,
            top: (svgRect.top - rect.top) * ratio,
            scale: (svgRect.width * ratio) / SLIDE_W,
        };
        const [px, py] = this.toSlide(PIVOT.x, PIVOT.y);
        this.section.style.setProperty("--mayhem-px", `${px}px`);
        this.section.style.setProperty("--mayhem-py", `${py}px`);
    }

    private toSlide(x: number, y: number): [number, number] {
        return [this.geo.left + x * this.geo.scale, this.geo.top + y * this.geo.scale];
    }

    private tip(angle: number) {
        const r = deg(angle);
        return this.toSlide(PIVOT.x - NEEDLE_LEN * Math.cos(r), PIVOT.y - NEEDLE_LEN * Math.sin(r));
    }

    private needleAngle() {
        const match = getComputedStyle(this.needle).transform.match(/matrix\(([^)]+)\)/);
        if (!match) return this.lastAngle;
        const [a, b] = match[1].split(",").map(Number);
        return (Math.atan2(b, a) * 180) / Math.PI;
    }

    // ------------------------------------------------------------ frame loop

    private tick(now: number) {
        if (!this.active) return;
        const dt = Math.min((now - this.lastTime) / 1000, 0.05);
        this.lastTime = now;

        if (!this.landed && this.visual) this.trackNeedle(dt);

        this.shakeAmt *= Math.exp(-5 * dt);
        this.punch *= Math.exp(-7 * dt);
        if (this.visual) {
            const s = this.shakeAmt;
            this.stage.style.transform =
                s < 0.1 && this.punch < 0.002
                    ? ""
                    : `translate(${rand(-s, s)}px, ${rand(-s, s)}px) rotate(${rand(-s, s) * 0.06}deg) scale(${1 + this.punch})`;
        }

        this.updateParticles(dt);
        this.draw();
        this.frame = requestAnimationFrame((t) => this.tick(t));
    }

    // Follows the CSS needle spin so ticks, sparks and bar flashes line up with it.
    private trackNeedle(dt: number) {
        const angle = this.needleAngle();
        let delta = angle - this.lastAngle;
        if (delta < -180) delta += 360;
        if (delta > 180) delta -= 360;
        this.lastAngle = angle;
        this.totalAngle += delta;
        const speed = Math.abs(delta) / Math.max(dt, 0.001);

        this.shakeAmt = Math.max(this.shakeAmt, Math.min(16, speed / 110));

        const wrapped = ((this.totalAngle % 360) + 360) % 360;
        const bar = wrapped < 180 ? Math.min(14, Math.floor(wrapped / BAR_STEP)) : -1;
        if (bar !== this.lastBar && bar >= 0) {
            this.zapBar(bar);
            if (this.synth) sfx.tick(this.synth, 500 + this.totalAngle * 1.1);
        }
        this.lastBar = bar;

        const revolution = Math.floor(this.totalAngle / 360);
        if (revolution > this.lastRevolution) {
            this.lastRevolution = revolution;
            if (this.synth) sfx.whoosh(this.synth);
            this.rings(["#b7d94a", "#f7fbff"], 0.5);
            this.flash("rgba(183, 217, 74, 0.35)", 250);
            const [x, y] = this.tip(wrapped);
            this.burst(x, y, 50, rand(40, 140));
        }

        if (speed > 30) {
            const [x, y] = this.tip(wrapped);
            const tangent = deg(wrapped + 90);
            const count = Math.min(10, Math.ceil(speed / 120));
            for (let i = 0; i < count; i++) {
                const v = rand(80, 260) + speed * 0.4;
                const spread = rand(-0.5, 0.5);
                this.spawn({
                    kind: Math.random() < 0.2 ? "star" : "spark",
                    x,
                    y,
                    vx: Math.cos(tangent + Math.PI + spread) * v,
                    vy: Math.sin(tangent + Math.PI + spread) * v,
                    g: 500,
                    drag: 1.5,
                    ttl: rand(0.4, 0.9),
                    size: rand(2, 4.5),
                    color: pick(["#fff7c2", "#ffe14d", "#b7d94a", "#ffffff", "#ff9b4d"]),
                });
            }
        }
    }

    // ------------------------------------------------------------ the big moment

    private land() {
        if (!this.active || this.landed) return;
        this.landed = true;
        const s = this.synth;

        if (s) {
            sfx.boom(s);
            sfx.crash(s);
            sfx.fanfare(s, 0.25);
            sfx.cheer(s, 0.15, 5);
            sfx.airhorn(s, 0.95);
            sfx.wub(s, 1.9);
            sfx.crash(s, 1.9);
        }
        this.playOdeToJoy();

        if (!this.visual) {
            if (s) this.later(() => sfx.chime(s), 1300);
            return;
        }

        this.section.classList.remove("mayhem-spinning");
        this.section.classList.add("mayhem-landed");
        this.shakeAmt = 30;
        this.punch = 0.09;
        this.flash("#ffffff", 600);
        this.later(() => this.flash("rgba(117, 203, 79, 0.6)", 500), 140);
        this.rings(["#ffffff", "#b7d94a", "#75cb4f", "#efb94d", "#ff6fd8"], 1);
        this.confettiCannon(-1);
        this.confettiCannon(1);
        const [tx, ty] = this.tip(FINAL_ANGLE);
        this.burst(tx, ty, 160, 90);
        this.rollScore();
        this.bars.forEach((_, i) => this.later(() => this.zapBar(i), i * 40));

        this.later(() => {
            this.confettiCannon(-1);
            this.confettiCannon(1);
        }, 700);
        this.later(() => {
            this.section.classList.add("mayhem-party");
            this.shakeAmt = 22;
            this.punch = 0.05;
            this.flash("rgba(255, 111, 216, 0.4)", 400);
        }, 1900);
        this.later(() => {
            this.toast("🏆", "Achievement unlocked", "Achieved 9.5/10 · 950G");
            if (s) sfx.chime(s);
        }, 1250);
        this.later(() => {
            this.toast("💎", "Ultra rare achievement", "Only 0.01% of teams have this");
            if (s) sfx.chime(s);
        }, 6200);

        this.every(() => this.firework(), 650, 14, 250);
        this.later(() => this.every(() => this.firework(true), 1700, Infinity, 500), 10500);
        this.every(() => this.coinShower(), 350, 10);
        this.every(() => this.emojiRise(), 220, Infinity, 80);
        this.every(() => this.confettiRain(6), 160);
        this.later(() => this.every(() => this.stamp(pick(STAMPS)), 650, Infinity, 250), 2300);
        this.later(() => this.every(() => this.strain(), 4200, Infinity, 600), 3600);
        this.every(() => {
            if (s && Math.random() < 0.5) sfx.twinkle(s);
        }, 300, Infinity, 150);
        this.later(() => this.every(() => s && sfx.pew(s), 180, 12), 2000);
    }

    // Loops once the big moment is over; stops with the audio bus when the slide is left.
    private playOdeToJoy() {
        const length = this.synth ? sfx.odeToJoy(this.synth) : 1;
        this.later(() => this.playOdeToJoy(), length * 1000);
    }

    private rollScore() {
        let step = 0;
        const roll = () => {
            if (step < 16) {
                this.score.textContent = `${rand(0, 10).toFixed(1)}/10`;
                if (this.synth) sfx.slot(this.synth, step);
                step++;
                this.later(roll, 45);
                return;
            }
            this.score.textContent = "9.5/10";
            this.score.animate(
                [
                    { transform: "scale(4)", opacity: 0, filter: "blur(8px)" },
                    { transform: "scale(0.85)", opacity: 1, filter: "blur(0)", offset: 0.65 },
                    { transform: "scale(1.08)", offset: 0.85 },
                    { transform: "scale(1)" },
                ],
                { duration: 520, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
            );
            this.shakeAmt = 24;
            this.punch = 0.06;
            this.later(() => this.rings(["#ffe14d", "#ffffff"], 0.7), 300);
            if (this.synth) {
                sfx.coin(this.synth);
                sfx.boom(this.synth);
            }
        };
        roll();
    }

    // The needle periodically strains towards 10, then snaps back to 9.5.
    private strain() {
        this.needle.animate(
            [
                { transform: `rotate(${FINAL_ANGLE}deg)` },
                { transform: "rotate(175deg)", offset: 0.25 },
                { transform: "rotate(178.5deg)", offset: 0.5 },
                { transform: "rotate(176.5deg)", offset: 0.56 },
                { transform: "rotate(179.4deg)", offset: 0.68 },
                { transform: `rotate(${FINAL_ANGLE - 3}deg)`, offset: 0.8 },
                { transform: `rotate(${FINAL_ANGLE + 2}deg)`, offset: 0.9 },
                { transform: `rotate(${FINAL_ANGLE}deg)` },
            ],
            { duration: 1700, easing: "ease-in-out" },
        );
        if (this.synth) sfx.strain(this.synth);
        this.shakeAmt = Math.max(this.shakeAmt, 4);
        this.later(() => {
            if (this.synth) sfx.boing(this.synth);
            this.shakeAmt = 12;
            const [x, y] = this.tip(179);
            this.burst(x, y, 70, 60);
            this.stamp(pick(STRAIN_STAMPS));
        }, 1360);
    }

    // ------------------------------------------------------------ DOM effects

    private flash(color: string, duration: number) {
        if (!this.visual) return;
        this.flashEl.style.background = color;
        this.flashEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: "ease-out", fill: "forwards" });
    }

    private rings(colors: string[], size: number) {
        if (!this.visual) return;
        colors.forEach((color, i) => {
            const ring = el("div", "mayhem-ring", this.fx);
            ring.style.borderColor = color;
            ring.animate(
                [
                    { transform: "translate(-50%, -50%) scale(0.05)", opacity: 1 },
                    { transform: `translate(-50%, -50%) scale(${9 * size})`, opacity: 0 },
                ],
                { duration: 1100, delay: i * 120, easing: "cubic-bezier(0.1, 0.7, 0.3, 1)", fill: "both" },
            ).onfinish = () => ring.remove();
        });
    }

    private stamp(text: string) {
        if (!this.visual) return;
        const left = Math.random() < 0.5;
        const x = left ? rand(190, 380) : rand(1220, 1410);
        const y = rand(330, 640);
        const node = el("div", "mayhem-stamp", this.fx);
        node.textContent = text;
        node.style.left = `${x}px`;
        node.style.top = `${y}px`;
        node.style.setProperty("--hue", String(Math.floor(rand(0, 360))));
        const r = rand(-22, 22);
        node.animate(
            [
                { transform: `translate(-50%, -50%) rotate(${r}deg) scale(4)`, opacity: 0 },
                { transform: `translate(-50%, -50%) rotate(${r}deg) scale(0.9)`, opacity: 1, offset: 0.12 },
                { transform: `translate(-50%, -50%) rotate(${r}deg) scale(1)`, opacity: 1, offset: 0.2 },
                { transform: `translate(-50%, -50%) rotate(${r * 0.7}deg) scale(1.05)`, opacity: 1, offset: 0.8 },
                { transform: `translate(-50%, -70%) rotate(${r * 0.5}deg) scale(1.4)`, opacity: 0 },
            ],
            { duration: 2000, easing: "ease-out", fill: "both" },
        ).onfinish = () => node.remove();
        this.shakeAmt = Math.max(this.shakeAmt, 7);
        if (this.synth) sfx.stampHit(this.synth);
        this.burst(x, y, 24, Math.floor(rand(0, 360)));
    }

    private toast(icon: string, title: string, body: string) {
        if (!this.visual) return;
        const node = el(
            "div",
            "mayhem-toast",
            this.fx,
            `<span class="mayhem-toast-icon">${icon}</span><span><strong>${title}</strong><em>${body}</em></span>`,
        );
        node.animate(
            [
                { transform: "translate(-50%, 180%)", opacity: 0 },
                { transform: "translate(-50%, -8%)", opacity: 1, offset: 0.08 },
                { transform: "translate(-50%, 0)", opacity: 1, offset: 0.11 },
                { transform: "translate(-50%, 0)", opacity: 1, offset: 0.9 },
                { transform: "translate(-50%, 180%)", opacity: 0 },
            ],
            { duration: 4600, easing: "ease-in-out", fill: "both" },
        ).onfinish = () => node.remove();
    }

    private zapBar(index: number) {
        const bar = this.bars[index];
        if (!bar || !this.visual) return;
        bar.animate(
            [
                { strokeWidth: "48px", filter: "brightness(2.4) drop-shadow(0 0 16px #ffffff)" },
                { strokeWidth: "24px", filter: "brightness(1) drop-shadow(0 0 0 transparent)" },
            ],
            { duration: 450, easing: "ease-out" },
        );
    }

    // Clicking the slide after the big moment launches bonus fireworks.
    private onPointer(event: PointerEvent) {
        if (!this.active || !this.landed || !this.visual) return;
        const { rect, ratio } = this.geo;
        const x = (event.clientX - rect.left) * ratio;
        const y = (event.clientY - rect.top) * ratio;
        this.explode(x, y, Math.random() < 0.4);
        this.stamp(pick(STAMPS));
    }

    // ------------------------------------------------------------ particle spawners

    private spawn(p: Partial<Particle> & Pick<Particle, "kind" | "x" | "y">) {
        if (this.particles.length >= MAX_PARTICLES) return;
        this.particles.push({
            vx: 0,
            vy: 0,
            g: 0,
            drag: 0,
            age: 0,
            ttl: 1,
            size: 4,
            color: "#fff",
            rot: rand(0, Math.PI * 2),
            vr: rand(-8, 8),
            phase: rand(0, Math.PI * 2),
            ...p,
        });
    }

    private burst(x: number, y: number, count: number, hue: number) {
        if (!this.visual) return;
        for (let i = 0; i < count; i++) {
            const a = rand(0, Math.PI * 2);
            const v = rand(80, 520);
            this.spawn({
                kind: Math.random() < 0.15 ? "star" : "spark",
                x,
                y,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v,
                g: 260,
                drag: 1.8,
                ttl: rand(0.5, 1.3),
                size: rand(2, 5),
                color: `hsl(${hue + rand(-30, 30)}, 100%, ${rand(55, 80)}%)`,
            });
        }
    }

    private confettiCannon(side: -1 | 1) {
        const x = side < 0 ? 30 : SLIDE_W - 30;
        const base = side < 0 ? -62 : -118;
        for (let i = 0; i < 220; i++) {
            const a = deg(base + rand(-16, 16));
            const v = rand(800, 1700);
            this.spawn({
                kind: "confetti",
                x,
                y: SLIDE_H - 20,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v,
                g: 700,
                drag: 1.7,
                ttl: rand(4, 7),
                size: rand(9, 18),
                color: pick(CONFETTI_COLORS),
            });
        }
        if (this.synth) {
            this.synth.noise({ dur: 0.35, gain: 0.35, type: "lowpass", freq: 1800, to: 300 });
            this.synth.tone({ freq: 90, to: 45, dur: 0.3, gain: 0.3 });
        }
    }

    private confettiRain(count: number) {
        for (let i = 0; i < count; i++) {
            this.spawn({
                kind: "confetti",
                x: rand(0, SLIDE_W),
                y: -20,
                vx: rand(-40, 40),
                vy: rand(60, 200),
                g: 80,
                drag: 0.6,
                ttl: 9,
                size: rand(8, 15),
                color: pick(CONFETTI_COLORS),
            });
        }
    }

    private coinShower() {
        for (let i = 0; i < 9; i++) {
            this.spawn({
                kind: "coin",
                x: rand(40, SLIDE_W - 40),
                y: rand(-120, -20),
                vx: rand(-60, 60),
                vy: rand(150, 400),
                g: 650,
                ttl: 3,
                size: rand(14, 24),
                color: "#f5c542",
                vr: rand(6, 14),
            });
        }
        if (this.synth) sfx.coin(this.synth, rand(0, 0.1));
    }

    private emojiRise() {
        this.spawn({
            kind: "emoji",
            x: rand(40, SLIDE_W - 40),
            y: SLIDE_H + 60,
            vx: rand(-30, 30),
            vy: rand(-380, -200),
            g: -15,
            ttl: rand(3.5, 5.5),
            size: rand(36, 84),
            text: pick(EMOJI),
            vr: rand(-1.5, 1.5),
            rot: rand(-0.4, 0.4),
        });
    }

    private firework(quiet = false) {
        const x = rand(150, SLIDE_W - 150);
        const targetY = rand(110, 420);
        const g = 420;
        const vy = -Math.sqrt(2 * g * (SLIDE_H - targetY));
        this.spawn({
            kind: "rocket",
            x,
            y: SLIDE_H,
            vx: rand(-60, 60),
            vy,
            g,
            ttl: -vy / g,
            size: 4,
            color: "#fff7c2",
            onDie: (p) => this.explode(p.x, p.y, this.fireworkCount++ % 3 === 2, quiet ? 0.45 : 1),
        });
        if (this.synth && !quiet) sfx.launch(this.synth);
    }

    private explode(x: number, y: number, shaped: boolean, level = 1) {
        const hue = rand(0, 360);
        if (shaped && this.shapePoints.length) {
            const scale = rand(1.4, 2);
            for (const [px, py] of this.shapePoints) {
                this.spawn({
                    kind: "glitter",
                    x,
                    y,
                    vx: px * scale * 2.2,
                    vy: py * scale * 2.2,
                    g: 25,
                    drag: 2.2,
                    ttl: rand(1.6, 2.2),
                    size: 3,
                    color: `hsl(${hue + rand(-15, 15)}, 100%, 70%)`,
                });
            }
        } else {
            for (let i = 0; i < 110; i++) {
                const a = rand(0, Math.PI * 2);
                const v = rand(120, 560) * (Math.random() < 0.5 ? 1 : 0.7);
                this.spawn({
                    kind: Math.random() < 0.3 ? "glitter" : "spark",
                    x,
                    y,
                    vx: Math.cos(a) * v,
                    vy: Math.sin(a) * v,
                    g: 180,
                    drag: 1.3,
                    ttl: rand(1.1, 1.9),
                    size: rand(2, 4),
                    color: `hsl(${hue + rand(-25, 25)}, 100%, ${rand(55, 75)}%)`,
                });
            }
        }
        this.shakeAmt = Math.max(this.shakeAmt, 5 * level);
        if (this.synth) sfx.pop(this.synth, level);
    }

    // ------------------------------------------------------------ simulation + rendering

    private updateParticles(dt: number) {
        const next: Particle[] = [];
        const born: Particle[] = [];
        for (const p of this.particles) {
            p.age += dt;
            if (p.age >= p.ttl) {
                p.onDie?.(p);
                continue;
            }
            p.vy += p.g * dt;
            if (p.drag) {
                const k = Math.exp(-p.drag * dt);
                p.vx *= k;
                p.vy *= k;
            }
            if (p.kind === "confetti") p.vx += Math.sin(p.age * 7 + p.phase) * 90 * dt;
            if (p.kind === "emoji") p.vx += Math.sin(p.age * 3 + p.phase) * 40 * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.rot += p.vr * dt;
            if (p.kind === "rocket") {
                born.push({ ...p, kind: "spark", vx: rand(-30, 30), vy: rand(10, 60), g: 100, drag: 2, age: 0, ttl: rand(0.3, 0.6), size: 2, color: "#ffcf6b", onDie: undefined });
            }
            if (p.y > SLIDE_H + 140 || p.x < -200 || p.x > SLIDE_W + 200) continue;
            next.push(p);
        }
        // Explosions push into this.particles mid-loop; for...of visits them, so they land in `next`.
        this.particles = next.concat(born).slice(0, MAX_PARTICLES);
    }

    private draw() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, SLIDE_W, SLIDE_H);
        for (const p of this.particles) {
            const life = 1 - p.age / p.ttl;
            switch (p.kind) {
                case "confetti": {
                    ctx.globalCompositeOperation = "source-over";
                    ctx.globalAlpha = Math.min(1, life * 3);
                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.scale(1, Math.cos(p.age * 9 + p.phase));
                    ctx.fillStyle = p.color;
                    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
                    ctx.restore();
                    break;
                }
                case "spark":
                case "rocket":
                case "glitter": {
                    ctx.globalCompositeOperation = "lighter";
                    ctx.globalAlpha = p.kind === "glitter" ? (Math.random() < 0.5 ? life : life * 0.2) : life;
                    ctx.strokeStyle = p.color;
                    ctx.lineWidth = p.size;
                    ctx.lineCap = "round";
                    ctx.beginPath();
                    ctx.moveTo(p.x, p.y);
                    ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
                    ctx.stroke();
                    break;
                }
                case "star": {
                    ctx.globalCompositeOperation = "lighter";
                    ctx.globalAlpha = life;
                    ctx.fillStyle = p.color;
                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.beginPath();
                    for (let i = 0; i < 10; i++) {
                        const r = i % 2 ? p.size * 1.2 : p.size * 3;
                        const a = (i * Math.PI) / 5;
                        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
                    }
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();
                    break;
                }
                case "coin": {
                    ctx.globalCompositeOperation = "source-over";
                    ctx.globalAlpha = Math.min(1, life * 4);
                    const w = Math.max(1, Math.abs(Math.cos(p.rot)) * p.size);
                    ctx.fillStyle = "#f5c542";
                    ctx.strokeStyle = "#b07d12";
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.ellipse(p.x, p.y, w, p.size, 0, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    if (w > p.size * 0.5) {
                        ctx.fillStyle = "#b07d12";
                        ctx.font = `bold ${p.size}px system-ui, sans-serif`;
                        ctx.textAlign = "center";
                        ctx.textBaseline = "middle";
                        ctx.fillText("A", p.x, p.y + 1);
                    }
                    break;
                }
                case "emoji": {
                    ctx.globalCompositeOperation = "source-over";
                    ctx.globalAlpha = Math.min(1, life * 2.5, p.age * 4);
                    ctx.save();
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.font = `${p.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
                    ctx.textAlign = "center";
                    ctx.textBaseline = "middle";
                    ctx.fillText(p.text ?? "⭐", 0, 0);
                    ctx.restore();
                    break;
                }
            }
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
    }
}

export const initAchievometerMayhem = () => {
    // Speaker-view previews are iframes; keep them calm and silent.
    if (window.self !== window.top) return;
    const section = document.querySelector<HTMLElement>(".achievometer-slide:not(.achievometer-quiet-slide)");
    if (!section?.querySelector(".achievometer-stage")) return;

    const mayhem = new Mayhem(section);
    let wasPresent = false;
    const sync = () => {
        const isPresent = section.classList.contains("present");
        if (isPresent && !wasPresent) mayhem.start();
        if (!isPresent && wasPresent) mayhem.stop();
        wasPresent = isPresent;
    };
    new MutationObserver(sync).observe(section, { attributes: true, attributeFilter: ["class"] });
    sync();
};
