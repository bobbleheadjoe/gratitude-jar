import { App, Component, Modal, Notice, Platform, setIcon } from "obsidian";
import type GratitudeJarPlugin from "../main";
import { addEntry } from "./daily";
import { reducedMotion, renderCard, sleep } from "./slip";
import { countLabel } from "./text";

/** Three tips for a gratitude habit (from LifeHQ's "How to Add Gratitude Entries"). */
export const TIPS: { lead: string; rest: string }[] = [
	{ lead: "Be specific.", rest: "The more specific you can be, the more effective gratitude becomes." },
	{ lead: "Be unique.", rest: "Try to vary what you're grateful for. It doesn't have to be something big." },
	{ lead: "Be consistent.", rest: "Try to pick something you're grateful for every day." },
];

export class AddModal extends Modal {
	private input!: HTMLTextAreaElement;
	private tipEl!: HTMLElement;
	private doneEl!: HTMLElement;
	private saving = false;
	private added = 0;

	constructor(app: App, private plugin: GratitudeJarPlugin) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass("gj-add-modal");
		const c = this.contentEl;
		c.empty();
		const head = c.createDiv({ cls: "gj-add-head" });
		setIcon(head.createDiv({ cls: "gj-add-icon" }), "gratitude-jar");
		head.createEl("h2", { cls: "gj-add-title", text: "What are you grateful for?" });

		this.input = c.createEl("textarea", {
			cls: "gj-add-input",
			attr: { rows: "3", placeholder: "A person, a moment, something small from today…", "aria-label": "What are you grateful for?", spellcheck: "true" },
		});
		this.input.addEventListener("input", () => this.grow());
		this.input.addEventListener("keydown", (e) => {
			if (e.key !== "Enter" || e.shiftKey || e.isComposing) return;
			e.preventDefault();
			void this.save(e.metaKey || e.ctrlKey);
		});

		this.tipEl = c.createDiv({ cls: "gj-tip" });
		this.showTip(this.plugin.nextTip());
		this.doneEl = c.createDiv({ cls: "gj-add-done", attr: { "aria-live": "polite" } });

		const foot = c.createDiv({ cls: "gj-add-foot" });
		const left = foot.createDiv({ cls: "gj-add-foot-left" });
		if (!Platform.isMobile) {
			const keys = left.createDiv({ cls: "gj-keys" });
			const mod = Platform.isMacOS ? "⌘" : "Ctrl";
			keys.createSpan({ text: "↵ add · ⇧↵ new line · " });
			keys.createSpan({ text: `${mod}↵ add another` });
		}
		const openJar = left.createEl("a", { cls: "gj-open-jar", text: "Open the jar", href: "#" });
		openJar.addEventListener("click", (e) => {
			e.preventDefault();
			this.close();
			void this.plugin.openJar();
		});
		const buttons = foot.createDiv({ cls: "gj-add-buttons" });
		const another = buttons.createEl("button", { text: "Add another" });
		another.addEventListener("click", () => void this.save(true));
		const add = buttons.createEl("button", { cls: "mod-cta", text: "Add to the jar" });
		add.addEventListener("click", () => void this.save(false));

		window.setTimeout(() => this.input.focus(), 0);
	}

	private showTip(i: number): void {
		const t = TIPS[i % TIPS.length];
		this.tipEl.empty();
		setIcon(this.tipEl.createSpan({ cls: "gj-tip-icon" }), "lightbulb");
		const body = this.tipEl.createSpan({ cls: "gj-tip-body" });
		body.createEl("strong", { text: t.lead });
		body.appendText(" " + t.rest);
	}

	private grow(): void {
		const el = this.input;
		// Measured at its natural height, not the height it was given last time.
		el.style.removeProperty("--gj-add-height");
		const natural = el.scrollHeight;
		el.setCssProps({ "--gj-add-height": `${Math.min(natural + 2, Math.round(window.innerHeight * 0.4))}px` });
	}

	private async save(keepOpen: boolean): Promise<void> {
		if (this.saving) return;
		const text = this.input.value;
		if (!text.trim()) {
			this.input.addClass("is-empty-nudge");
			window.setTimeout(() => this.input.removeClass("is-empty-nudge"), 400);
			this.input.focus();
			return;
		}
		this.saving = true;
		try {
			const saved = await addEntry(this.app, this.plugin.settings, text);
			if (!saved) return;
			this.added++;
			if (keepOpen) {
				this.input.value = "";
				this.grow();
				this.doneEl.empty();
				setIcon(this.doneEl.createSpan({ cls: "gj-done-icon" }), "check");
				this.doneEl.createSpan({ text: this.added === 1 ? "In the jar. What else?" : `${this.added} slips in the jar. What else?` });
				this.doneEl.removeClass("is-fresh");
				void this.doneEl.offsetWidth;
				this.doneEl.addClass("is-fresh");
				this.showTip(this.plugin.nextTip());
				this.input.focus();
			} else {
				this.close();
				new Notice(this.added === 1 ? "Added to your Gratitude Jar." : `Added ${this.added} slips to your Gratitude Jar.`);
			}
		} catch (e) {
			console.error("Gratitude Jar:", e);
			new Notice(`Couldn't add that to the jar: ${(e as Error).message ?? e}`);
		} finally {
			this.saving = false;
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

/** A random slip from the jar, in a modal. */
export class SlipModal extends Modal {
	private owner: Component | null = null;
	private slot!: HTMLElement;
	private jarIcon!: HTMLElement;
	private busy = false;
	private showing: string | null = null;

	constructor(app: App, private plugin: GratitudeJarPlugin) {
		super(app);
	}

	async onOpen(): Promise<void> {
		this.modalEl.addClass("gj-slip-modal");
		const c = this.contentEl;
		c.empty();
		const head = c.createDiv({ cls: "gj-slip-head" });
		this.jarIcon = head.createDiv({ cls: "gj-slip-jar" });
		setIcon(this.jarIcon, "gratitude-jar");
		const words = head.createDiv();
		words.createDiv({ cls: "gj-slip-title", text: "From your Gratitude Jar" });
		const sub = words.createDiv({ cls: "gj-slip-sub" });
		this.slot = c.createDiv({ cls: "gj-slip-slot", attr: { "aria-live": "polite" } });
		const foot = c.createDiv({ cls: "gj-slip-foot" });
		await this.plugin.index.ready();
		const n = this.plugin.index.count();
		sub.setText(n ? `One of your ${countLabel(n)}` : "The jar is empty, for now");
		if (!n) {
			this.slot.createDiv({ cls: "gj-placeholder-text", text: "Add one thing you're grateful for today, and it'll be waiting in here for you." });
			const add = foot.createEl("button", { cls: "mod-cta", text: "Add your first slip" });
			add.addEventListener("click", () => {
				this.close();
				this.plugin.openAdd();
			});
			add.focus();
			return;
		}
		const jar = foot.createEl("button", { text: "Open the jar" });
		jar.addEventListener("click", () => {
			this.close();
			void this.plugin.openJar();
		});
		const again = foot.createEl("button", { cls: "mod-cta", text: "Pull another" });
		again.addEventListener("click", () => void this.pull(true));
		await this.pull(false);
		again.focus();
	}

	private async pull(shake: boolean): Promise<void> {
		if (this.busy) return;
		this.busy = true;
		try {
			const entry = this.plugin.picker.next(this.plugin.index.all(), this.showing);
			if (!entry) return;
			if (shake && !reducedMotion()) {
				this.jarIcon.removeClass("is-shaking");
				void this.jarIcon.offsetWidth;
				this.jarIcon.addClass("is-shaking");
				await sleep(450);
				this.jarIcon.removeClass("is-shaking");
			}
			this.owner?.unload();
			this.owner = new Component();
			this.owner.load();
			this.slot.empty();
			const card = renderCard(this.app, this.slot, entry, this.owner, () => this.close());
			this.showing = entry.key;
			card.addClass(reducedMotion() ? "is-fading" : "is-unfolding");
		} finally {
			this.busy = false;
		}
	}

	onClose(): void {
		this.owner?.unload();
		this.owner = null;
		this.contentEl.empty();
	}
}
