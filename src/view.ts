import { Component, ItemView, WorkspaceLeaf, setIcon } from "obsidian";
import type GratitudeJarPlugin from "../main";
import { Entry } from "./entries";
import { JarParts, drawJar, setSlips, slipsToDraw } from "./jar";
import { moment } from "./moment";
import { fly, reducedMotion, renderCard, sleep } from "./slip";
import { countLabel } from "./text";

export const VIEW_TYPE = "gratitude-jar";

let uidCounter = 0;

export class JarView extends ItemView {
	private parts!: JarParts;
	private jarBox!: HTMLElement;
	private countEl!: HTMLElement;
	private sinceEl!: HTMLElement;
	private slot!: HTMLElement;
	private shakeBtn!: HTMLButtonElement;
	private addBtn!: HTMLButtonElement;
	private cardOwner: Component | null = null;
	private busy = false;
	/** The key of the slip on screen, so the next shake shows a different one. */
	private showing: string | null = null;
	private shown = -1;
	private uid = `${++uidCounter}`;

	constructor(leaf: WorkspaceLeaf, private plugin: GratitudeJarPlugin) {
		super(leaf);
	}

	getViewType(): string {
		return VIEW_TYPE;
	}

	getDisplayText(): string {
		return "Gratitude Jar";
	}

	getIcon(): string {
		return "gratitude-jar";
	}

	async onOpen(): Promise<void> {
		const root = this.contentEl;
		root.empty();
		root.addClass("gj-view");
		const stage = root.createDiv({ cls: "gj-stage" });

		this.jarBox = stage.createDiv({ cls: "gj-jar-box", attr: { role: "button", tabindex: "0", "aria-label": "Shake the jar" } });
		this.parts = drawJar(this.jarBox, this.uid);
		this.jarBox.addEventListener("click", () => void this.shake());
		this.jarBox.addEventListener("keydown", (e) => {
			if (e.key === "Enter" || e.key === " ") {
				e.preventDefault();
				void this.shake();
			}
		});

		const panel = stage.createDiv({ cls: "gj-panel" });
		const intro = panel.createDiv({ cls: "gj-intro" });
		const head = intro.createDiv({ cls: "gj-head" });
		head.createEl("h2", { cls: "gj-title", text: "Your Gratitude Jar" });
		this.countEl = head.createDiv({ cls: "gj-count" });
		this.sinceEl = head.createDiv({ cls: "gj-since" });

		const actions = intro.createDiv({ cls: "gj-actions" });
		this.shakeBtn = actions.createEl("button", { cls: "mod-cta gj-shake" });
		setIcon(this.shakeBtn.createSpan({ cls: "gj-btn-icon" }), "sparkles");
		this.shakeBtn.createSpan({ text: "Shake the jar" });
		this.shakeBtn.addEventListener("click", () => void this.shake());
		this.addBtn = actions.createEl("button", { cls: "gj-add" });
		setIcon(this.addBtn.createSpan({ cls: "gj-btn-icon" }), "plus");
		this.addBtn.createSpan({ text: "Add one" });
		this.addBtn.addEventListener("click", () => this.plugin.openAdd());

		this.slot = panel.createDiv({ cls: "gj-slot", attr: { "aria-live": "polite" } });

		this.registerEvent(this.plugin.index.on("changed", () => this.refresh()));
		await this.plugin.index.rebuild();
		this.refresh(true);
	}

	async onClose(): Promise<void> {
		this.dropCard();
	}

	private dropCard(): void {
		if (this.cardOwner) this.removeChild(this.cardOwner);
		this.cardOwner = null;
	}

	private entries(): Entry[] {
		return this.plugin.index.all();
	}

	/** Redraws the count and the pile. A slip or two added while the jar is open drop in from the top. */
	refresh(first = false): void {
		if (!this.parts) return;
		const entries = this.entries();
		const n = entries.length;
		this.countEl.setText(n ? countLabel(n) : "Empty, for now");
		if (n) {
			const firstDay = entries[0].day;
			const today = moment().startOf("day");
			this.sinceEl.setText(firstDay.clone().startOf("day").isSame(today) ? "starting today" : `since ${firstDay.format("MMMM D, YYYY")}`);
		} else this.sinceEl.setText("");
		this.jarBox.setAttr("aria-label", n ? `Shake the jar (${countLabel(n)})` : "Shake the jar (it's empty)");
		this.addBtn.toggleClass("mod-cta", n === 0);
		this.shakeBtn.toggleClass("mod-cta", n > 0);

		const draw = slipsToDraw(n);
		const colors: number[] = [];
		for (let i = 0; i < draw; i++) colors.push(entries[Math.min(n - 1, Math.floor(((i + 1) * n) / draw) - 1)].color);
		const groups = setSlips(this.parts, colors);

		const added = this.shown >= 0 ? n - this.shown : 0;
		this.shown = n;
		if (!this.slot.hasChildNodes() || this.slot.querySelector(".gj-placeholder")) this.showPlaceholder();
		if (first && !reducedMotion()) {
			this.jarBox.addClass("is-settling");
			window.setTimeout(() => this.jarBox.removeClass("is-settling"), 900);
		}
		if (added > 0 && added <= 5 && groups.length && !reducedMotion()) this.dropIn(groups.slice(-Math.min(added, groups.length)));
	}

	private dropIn(groups: SVGGElement[]): void {
		this.lidHop();
		groups.forEach((g, i) => {
			const ty = g.parentElement?.getAttribute("transform")?.match(/translate\([\d.]+ ([\d.]+)\)/);
			const y = ty ? parseFloat(ty[1]) : 200;
			g.style.setProperty("--gj-drop", `${-(y - 40)}px`);
			g.style.animationDelay = `${120 + i * 140}ms`;
			g.addClass("is-dropping");
			g.addEventListener("animationend", () => g.removeClass("is-dropping"), { once: true });
		});
	}

	private lidHop(): void {
		const lid = this.parts.lid;
		lid.removeClass("is-hopping");
		void lid.getBoundingClientRect();
		lid.addClass("is-hopping");
		lid.addEventListener("animationend", () => lid.removeClass("is-hopping"), { once: true });
	}

	private showPlaceholder(message?: string): void {
		this.dropCard();
		this.showing = null;
		this.slot.empty();
		const n = this.plugin.index.count();
		const ph = this.slot.createDiv({ cls: "gj-placeholder" });
		if (message) ph.createDiv({ cls: "gj-placeholder-text", text: message });
		else if (n === 0) {
			ph.createDiv({ cls: "gj-placeholder-text", text: "Drop in one thing you're grateful for today. Each one becomes a slip of paper in the jar." });
			ph.createDiv({ cls: "gj-placeholder-sub", text: "Then, on a hard day, give it a shake." });
		} else {
			ph.createDiv({ cls: "gj-placeholder-text", text: "Give the jar a shake to pull out a moment you were grateful for." });
		}
	}

	/** Shakes the jar; a random slip flies out and unfolds. */
	async shake(): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		this.shakeBtn.disabled = true;
		try {
			const entries = this.entries();
			const entry = this.plugin.picker.next(entries, this.showing);
			const still = reducedMotion();
			if (!still) {
				const jar = this.parts.jar;
				jar.removeClass("is-shaking");
				void jar.getBoundingClientRect();
				jar.addClass("is-shaking");
				await sleep(620);
				jar.removeClass("is-shaking");
			}
			if (!entry) {
				this.showPlaceholder("Just air in here so far. Add your first slip and it'll be waiting for you.");
				return;
			}
			this.dropCard();
			const owner = new Component();
			this.addChild(owner);
			this.cardOwner = owner;
			this.slot.empty();
			const card = renderCard(this.app, this.slot, entry, owner);
			this.showing = entry.key;
			// In a narrow pane the slip sits under the jar; bring it into view before it lands.
			card.scrollIntoView({ block: "nearest" });
			if (!still) {
				card.addClass("is-waiting");
				this.lidHop();
				await fly(this.contentEl, this.parts.lid.getBoundingClientRect(), card.getBoundingClientRect(), entry.color);
				card.removeClass("is-waiting");
				card.addClass("is-unfolding");
				card.addEventListener("animationend", () => card.removeClass("is-unfolding"), { once: true });
			} else card.addClass("is-fading");
		} finally {
			this.busy = false;
			this.shakeBtn.disabled = false;
		}
	}
}
