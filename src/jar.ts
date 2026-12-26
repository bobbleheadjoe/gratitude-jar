// The jar illustration: a mason jar with a gingham cloth top, twine bow and a little tag, filling with
// folded paper slips. Drawn in SVG with theme colours (see styles.css).
import { seeded } from "./text";

const NS = "http://www.w3.org/2000/svg";
export const VIEW_W = 300;
export const VIEW_H = 400;

export interface Slot {
	x: number;
	y: number;
	rot: number;
	shape: number;
	/** Slips aren't all cut the same size. */
	scale: number;
	/** 0-2: how strongly the paper is tinted, so one colour isn't one flat block. */
	tone: number;
}

// Points on the inside left edge of the glass's shoulder, from the body up to the neck (y, x).
const SHOULDER: [number, number][] = [
	[154, 41],
	[143, 44],
	[132, 51],
	[125, 60],
	[118, 73],
	[112, 85],
	[106, 96],
	[90, 106],
];

function innerLeft(y: number): number {
	if (y >= SHOULDER[0][0]) return 41;
	for (let i = 1; i < SHOULDER.length; i++) {
		const [y0, x0] = SHOULDER[i - 1];
		const [y1, x1] = SHOULDER[i];
		if (y >= y1) return x0 + ((y0 - y) / (y0 - y1)) * (x1 - x0);
	}
	return 106;
}

let cachedSlots: Slot[] | null = null;

/** Every place a slip can sit, bottom row first, in the order the jar fills up. */
export function slots(): Slot[] {
	if (cachedSlots) return cachedSlots;
	const rnd = seeded(20261225);
	const out: Slot[] = [];
	for (let row = 0, y = 366; y >= 100; row++, y -= y > 150 ? 16 : 14) {
		const left = innerLeft(y) + 4;
		const width = VIEW_W - 2 * left;
		const per = Math.max(1, Math.round(width / 34));
		const step = width / per;
		const rowSlots: Slot[] = [];
		// Slips on the bottom lie nearly flat; higher up they've tumbled in at more of an angle.
		const tumble = row < 2 ? 26 : 58;
		const wildChance = row < 2 ? 0.04 : 0.1;
		for (let c = 0; c < per; c++) {
			const wild = rnd() < wildChance;
			const x = left + step * (c + 0.5) + (row % 2 ? step * 0.3 : -step * 0.15) + (rnd() - 0.5) * 10;
			// The pile heaps up a little in the middle, more so the higher it gets.
			const heap = 9 * Math.min(1, row / 10) * (1 - Math.min(1, ((x - 150) / 105) ** 2));
			// Mostly folded slips; one in ten is a little rolled-up scroll.
			const pick = rnd();
			rowSlots.push({
				x,
				y: y + (row === 0 ? 4 : 0) - heap + (rnd() - 0.5) * 7,
				rot: wild ? (rnd() < 0.5 ? -1 : 1) * (50 + rnd() * 30) : (rnd() - 0.5) * tumble,
				shape: pick < 0.36 ? 0 : pick < 0.62 ? 1 : pick < 0.9 ? 2 : 3,
				scale: 0.88 + rnd() * 0.22,
				tone: Math.floor(rnd() * 3),
			});
		}
		// Each row fills in a scattered order, so a half-full top row looks like slips that landed there.
		for (let i = rowSlots.length - 1; i > 0; i--) {
			const j = Math.floor(rnd() * (i + 1));
			[rowSlots[i], rowSlots[j]] = [rowSlots[j], rowSlots[i]];
		}
		out.push(...rowSlots);
	}
	cachedSlots = out;
	return out;
}

/**
 * How many slips to draw for n entries. Every early entry gets its own slip (1 entry = 1 slip), then the
 * jar fills more slowly so it looks full around a year of daily entries and never overflows.
 */
export function slipsToDraw(n: number, capacity = slots().length): number {
	const exact = Math.min(24, capacity);
	if (n <= exact) return Math.max(0, n);
	const rest = capacity - exact;
	return Math.min(n, exact + Math.round(rest * (1 - Math.exp(-(n - exact) / rest))));
}

function el<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attrs: Record<string, string | number>, cls?: string): SVGElementTagNameMap[K] {
	const e = parent.ownerDocument.createElementNS(NS, tag);
	for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
	if (cls) e.setAttribute("class", cls);
	parent.appendChild(e);
	return e;
}

const W = 26;
const H = 13;

/** The outline of a slip, for the shadow it casts on the slips under it. */
function slipOutline(shape: number): string {
	if (shape === 3) return `M${-W + 4} ${-H + 5} H${W - 3} V${H - 5} H${-W + 4} Z`;
	return `M${-W} ${-H} H${W} V${H} H${-W} Z`;
}

/** One folded slip of paper centred on 0,0. */
function drawSlip(g: SVGGElement, shape: number): void {
	switch (shape) {
		case 0: // folded in half, one side in shadow
			el(g, "path", { d: `M${-W} ${-H} L0 ${-H} L0 ${H} L${-W} ${H} Z` }, "gj-face");
			el(g, "path", { d: `M0 ${-H} L${W} ${-H + 2} L${W} ${H - 2} L0 ${H} Z` }, "gj-face");
			el(g, "path", { d: `M0 ${-H} L${W} ${-H + 2} L${W} ${H - 2} L0 ${H} Z` }, "gj-shade");
			el(g, "path", { d: `M${-W + 5} ${-4} H${-6} M${-W + 5} ${3} H${-10}` }, "gj-writing");
			el(g, "path", { d: `M0 ${-H} L0 ${H}` }, "gj-crease");
			break;
		case 1: // folded in three
			el(g, "path", { d: `M${-W} ${-H + 1} L${-8} ${-H} L${-8} ${H} L${-W} ${H - 1} Z` }, "gj-face");
			el(g, "path", { d: `M${-W} ${-H + 1} L${-8} ${-H} L${-8} ${H} L${-W} ${H - 1} Z` }, "gj-shade");
			el(g, "path", { d: `M${-8} ${-H} L8 ${-H} L8 ${H} L${-8} ${H} Z` }, "gj-face");
			el(g, "path", { d: `M8 ${-H} L${W} ${-H + 1} L${W} ${H - 1} L8 ${H} Z` }, "gj-face");
			el(g, "path", { d: `M8 ${-H} L${W} ${-H + 1} L${W} ${H - 1} L8 ${H} Z` }, "gj-shade gj-shade-soft");
			el(g, "path", { d: `M${-8} ${-H} L${-8} ${H} M8 ${-H} L8 ${H}` }, "gj-crease");
			break;
		case 2: // a corner folded over, a couple of written lines showing
			el(g, "path", { d: `M${-W} ${-H} L${W - 10} ${-H} L${W} ${-H + 10} L${W} ${H} L${-W} ${H} Z` }, "gj-face");
			el(g, "path", { d: `M${W - 10} ${-H} L${W - 10} ${-H + 10} L${W} ${-H + 10} Z` }, "gj-face");
			el(g, "path", { d: `M${W - 10} ${-H} L${W - 10} ${-H + 10} L${W} ${-H + 10} Z` }, "gj-shade");
			el(g, "path", { d: `M${-W + 7} ${-4} L${W - 16} ${-4} M${-W + 7} ${3} L${W - 9} ${3}` }, "gj-writing");
			break;
		default: // rolled into a little scroll and tied round the middle
			el(g, "rect", { x: -W + 6, y: -H + 5, width: 2 * W - 9, height: 2 * H - 10, rx: 2.5 }, "gj-face");
			el(g, "path", { d: `M${-W + 10} ${-H + 8} H${W - 6}` }, "gj-roll-light");
			el(g, "rect", { x: -W + 6, y: 1, width: 2 * W - 9, height: H - 6, rx: 2.5 }, "gj-shade gj-shade-soft");
			el(g, "ellipse", { cx: -W + 6, cy: 0, rx: 3.6, ry: H - 5 }, "gj-face");
			el(g, "ellipse", { cx: -W + 6, cy: 0, rx: 3.6, ry: H - 5 }, "gj-shade");
			el(g, "path", { d: `M${-W + 6.4} -3.4 a1.7 3.4 0 1 0 0.1 0` }, "gj-crease");
			el(g, "path", { d: `M3 ${-H + 5} V${H - 5}` }, "gj-roll-tie");
			break;
	}
}

export interface JarParts {
	svg: SVGSVGElement;
	jar: SVGGElement;
	lid: SVGGElement;
	pile: SVGGElement;
}

const BODY = "M100 84 C100 112 34 110 34 150 L34 350 Q34 388 72 388 L228 388 Q266 388 266 350 L266 150 C266 110 200 112 200 84 Z";
const INSIDE = "M106 90 C106 118 41 116 41 154 L41 348 Q41 381 74 381 L226 381 Q259 381 259 348 L259 154 C259 116 194 118 194 90 Z";

// The cloth: a puff above the twine, pulled in where it's tied, then a skirt that flares out to a pinked hem.
function clothPath(): string {
	let hem = "";
	for (let x = 226, i = 0; x >= 74; x -= 4, i++) {
		const wave = 2.6 * Math.sin(((226 - x) / 152) * Math.PI * 4);
		hem += ` L${x} ${(88 + wave + (i % 2 ? 5.5 : 0)).toFixed(1)}`;
	}
	return `M93 62 C78 50 94 25 150 24 C206 25 222 50 207 62 C215 67 222 77 226 88${hem} C78 77 85 67 93 62 Z`;
}

function sparkle(parent: Element, x: number, y: number, r: number, i: number): void {
	const k = (r * 0.2).toFixed(2);
	const g = el(parent, "g", { transform: `translate(${x} ${y})` });
	el(g, "path", { d: `M0 ${-r} Q${k} -${k} ${r} 0 Q${k} ${k} 0 ${r} Q-${k} ${k} ${-r} 0 Q-${k} -${k} 0 ${-r} Z`, style: `animation-delay: ${i * 90}ms` }, "gj-sparkle");
}

/** Draws the empty jar; fill it with setSlips. */
export function drawJar(parent: HTMLElement, uid: string): JarParts {
	const svg = parent.ownerDocument.createElementNS(NS, "svg");
	svg.setAttribute("viewBox", `0 0 ${VIEW_W} ${VIEW_H}`);
	svg.setAttribute("class", "gj-jar-svg");
	svg.setAttribute("aria-hidden", "true");
	parent.appendChild(svg);
	const id = (name: string) => `gj-${name}-${uid}`;
	const url = (name: string) => `url(#${id(name)})`;

	const defs = el(svg, "defs", {});
	const clip = el(defs, "clipPath", { id: id("inside") });
	el(clip, "path", { d: INSIDE });
	const check = el(defs, "pattern", { id: id("check"), width: 12, height: 12, patternUnits: "userSpaceOnUse", patternTransform: "rotate(-4)" });
	el(check, "rect", { width: 12, height: 12 }, "gj-cloth-base");
	el(check, "rect", { width: 12, height: 6 }, "gj-cloth-stripe");
	el(check, "rect", { width: 6, height: 12 }, "gj-cloth-stripe");
	// Soft shadow on the table.
	const ground = el(defs, "radialGradient", { id: id("ground") });
	el(ground, "stop", { offset: "0%" }, "gj-stop-ground");
	el(ground, "stop", { offset: "55%" }, "gj-stop-ground gj-stop-half");
	el(ground, "stop", { offset: "100%" }, "gj-stop-ground gj-stop-none");
	// Glass looks denser towards its sides, where you look through more of it.
	const sides = el(defs, "linearGradient", { id: id("sides"), x1: 0, y1: 0, x2: 1, y2: 0 });
	el(sides, "stop", { offset: "0%" }, "gj-stop-glass");
	el(sides, "stop", { offset: "16%" }, "gj-stop-glass gj-stop-none");
	el(sides, "stop", { offset: "82%" }, "gj-stop-glass gj-stop-none");
	el(sides, "stop", { offset: "100%" }, "gj-stop-glass");
	// Reflections fade out at both ends.
	const fade = el(defs, "linearGradient", { id: id("fade"), x1: 0, y1: 0, x2: 0, y2: 1 });
	el(fade, "stop", { offset: "0%" }, "gj-stop-white gj-stop-none");
	el(fade, "stop", { offset: "18%" }, "gj-stop-white");
	el(fade, "stop", { offset: "78%" }, "gj-stop-white");
	el(fade, "stop", { offset: "100%" }, "gj-stop-white gj-stop-none");
	// Light from the upper left on the cloth.
	const drape = el(defs, "linearGradient", { id: id("drape"), x1: 0.1, y1: 0, x2: 0.9, y2: 1 });
	el(drape, "stop", { offset: "0%", "stop-color": "#fff", "stop-opacity": 0.3 });
	el(drape, "stop", { offset: "42%", "stop-color": "#fff", "stop-opacity": 0 });
	el(drape, "stop", { offset: "58%", "stop-color": "#000", "stop-opacity": 0 });
	el(drape, "stop", { offset: "100%", "stop-color": "#000", "stop-opacity": 0.24 });

	el(svg, "ellipse", { cx: 150, cy: 389, rx: 140, ry: 10, fill: url("ground") }, "gj-shadow");

	const jar = el(svg, "g", {}, "gj-jar");
	// Behind the slips: the tint of the glass.
	el(jar, "path", { d: BODY }, "gj-glass-back");
	el(jar, "path", { d: BODY, fill: url("sides") }, "gj-glass-sides");
	// The slips sit in an inner group so they can jostle while the glass (the clip) stays put.
	const clipped = el(jar, "g", { "clip-path": url("inside") }, "gj-pile");
	const pile = el(clipped, "g", {}, "gj-pile-inner");
	// In front of the slips: a faint film (they're behind glass), the thickness of the wall and base, reflections.
	el(jar, "path", { d: INSIDE }, "gj-glass-film");
	el(jar, "path", { d: `${BODY} ${INSIDE}`, "fill-rule": "evenodd" }, "gj-glass-wall");
	el(jar, "path", { d: "M44 362 Q44 378 74 378 L226 378 Q256 378 256 362" }, "gj-glass-base");
	el(jar, "path", { d: INSIDE }, "gj-glass-inner");
	const shine = el(jar, "g", {}, "gj-shine");
	el(shine, "path", { d: "M52 178 C49 230 49 288 53 332 C55 339 61 337 61 330 C58 288 58 228 60 180 C60 171 53 170 52 178 Z", fill: url("fade") });
	el(shine, "ellipse", { cx: 57, cy: 351, rx: 3.6, ry: 6 }, "gj-shine-dot");
	el(shine, "path", { d: "M58 147 C62 126 78 112 101 103 C83 117 71 130 65 149 C63 154 57 152 58 147 Z" }, "gj-shine-dot");
	el(shine, "path", { d: "M247 188 C249.5 222 249.5 262 247 300", fill: "none" }, "gj-shine-line");
	el(shine, "path", { d: "M238 143 C234 132 227 123 218 116", fill: "none" }, "gj-shine-line");
	el(shine, "path", { d: "M78 384.5 H222", fill: "none" }, "gj-shine-line");
	el(jar, "path", { d: BODY }, "gj-glass-edge");

	// Lid: a gingham cloth over the top, tied with twine. It lifts when a slip goes in or comes out.
	const lid = el(jar, "g", {}, "gj-lid");
	el(lid, "rect", { x: 94, y: 70, width: 112, height: 18, rx: 4 }, "gj-rim");
	const cloth = clothPath();
	el(lid, "path", { d: cloth, fill: url("check") }, "gj-cloth");
	el(lid, "path", { d: cloth, fill: url("drape") });
	// Gathers above the twine and folds in the skirt below it.
	let folds = "";
	for (const x of [106, 122, 138, 150, 162, 178, 194]) {
		const out = (x - 150) * 0.13;
		folds += `M${x} 60 Q${(x + out * 0.3).toFixed(1)} 53 ${(x + out).toFixed(1)} 46 `;
	}
	for (const x of [102, 120, 138, 162, 180, 198]) {
		const bottom = 150 + (x - 150) * 1.42;
		folds += `M${x} 70 Q${((x + bottom) / 2 + (x < 150 ? -1.5 : 1.5)).toFixed(1)} 80 ${bottom.toFixed(1)} 91 `;
	}
	el(lid, "path", { d: folds.trim(), fill: "none" }, "gj-cloth-fold");
	el(lid, "path", { d: cloth }, "gj-cloth-edge");
	el(lid, "path", { d: "M92 65 Q150 73 208 65", fill: "none" }, "gj-cinch");
	el(lid, "path", { d: "M92 63 Q150 71 208 63", fill: "none" }, "gj-twine");
	el(lid, "path", { d: "M92 66.5 Q150 74.5 208 66.5", fill: "none" }, "gj-twine");
	el(lid, "path", { d: "M92 63 Q150 71 208 63 M92 66.5 Q150 74.5 208 66.5", fill: "none" }, "gj-twine-2");
	// Tag hanging from the bow by its hole
	el(lid, "path", { d: "M171 73 C181 82 193 90 204 98", fill: "none" }, "gj-string");
	const tag = el(lid, "g", { transform: "translate(211.4 106.2) rotate(48)" }, "gj-tag");
	const tagShape = "M-20 0 L-10 -13 L18 -13 Q21 -13 21 -10 L21 10 Q21 13 18 13 L-10 13 Z";
	el(tag, "path", { d: tagShape, transform: "translate(2.6 0.4)" }, "gj-tag-shadow");
	el(tag, "path", { d: tagShape }, "gj-tag-paper");
	el(tag, "circle", { cx: -11, cy: 0, r: 2.6 }, "gj-tag-hole");
	el(tag, "path", { d: "M0 7 C-10 0 -10 -6 -6 -8 C-3 -10 -1 -8 0 -6 C1 -8 3 -10 6 -8 C10 -6 10 0 0 7 Z", transform: "translate(6 0) rotate(-40)" }, "gj-tag-heart");
	// Bow, tied over the string
	const bow = el(lid, "g", { transform: "translate(169 70)" }, "gj-bow");
	el(bow, "path", { d: "M-1 1 C-5 9 -6 17 -12 25 M1 1 C6 9 7 16 4 25", fill: "none" }, "gj-twine");
	el(bow, "path", { d: "M0 0 C-6 -13 -25 -14 -24 -4 C-23 4 -8 4 0 0 Z" }, "gj-twine-loop");
	el(bow, "path", { d: "M0 0 C6 -13 25 -14 24 -4 C23 4 8 4 0 0 Z" }, "gj-twine-loop");
	el(bow, "circle", { cx: 0, cy: 0, r: 3.4 }, "gj-twine-knot");

	// A few glints around the jar; they twinkle when it's shaken.
	const sparkles = el(svg, "g", {}, "gj-sparkles");
	sparkle(sparkles, 271, 62, 8.5, 0);
	sparkle(sparkles, 286, 96, 4.5, 2);
	sparkle(sparkles, 36, 104, 6.5, 1);
	sparkle(sparkles, 22, 140, 3.6, 3);

	return { svg, jar, lid, pile };
}

/**
 * Fills the jar with `count` slips coloured from `colors` (one colour index per slip, oldest at the bottom).
 * Returns the slip groups so callers can animate the newest ones.
 */
export function setSlips(parts: JarParts, colors: number[]): SVGGElement[] {
	parts.pile.empty();
	const all = slots();
	const out: SVGGElement[] = [];
	colors.forEach((c, i) => {
		const s = all[Math.min(i, all.length - 1)];
		const place = `rotate(${s.rot.toFixed(1)}) scale(${s.scale.toFixed(2)})`;
		const at = el(parts.pile, "g", { transform: `translate(${s.x.toFixed(1)} ${s.y.toFixed(1)})` });
		const drop = el(at, "g", {}, `gj-slip gj-c${c} gj-t${s.tone}`);
		// The shadow falls straight down whichever way the slip is turned.
		el(drop, "path", { d: slipOutline(s.shape), transform: `translate(1.2 2.6) ${place}` }, "gj-slip-shadow");
		const turn = el(drop, "g", { transform: place });
		drawSlip(turn, s.shape);
		out.push(drop);
	});
	return out;
}
