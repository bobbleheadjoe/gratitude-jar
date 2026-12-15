import { App, Component, Keymap, MarkdownRenderer, MarkdownView, TFile, WorkspaceLeaf } from "obsidian";
import { describeDate } from "./dates";
import { Entry } from "./entries";

export function reducedMotion(): boolean {
	return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export function sleep(ms: number): Promise<void> {
	return new Promise((r) => window.setTimeout(r, ms));
}

/** Opens the note an entry came from, scrolled to the entry with its line selected. */
export async function openEntry(app: App, entry: Entry, newTab = true): Promise<void> {
	const file = app.vault.getAbstractFileByPath(entry.file.path);
	if (!(file instanceof TFile)) return;
	let leaf: WorkspaceLeaf | null = null;
	app.workspace.iterateAllLeaves((l) => {
		if (!leaf && l.view instanceof MarkdownView && l.view.file?.path === file.path) leaf = l;
	});
	const target: WorkspaceLeaf = leaf ?? app.workspace.getLeaf(newTab ? "tab" : false);
	await target.openFile(file, { active: true, eState: { line: entry.line } });
	app.workspace.setActiveLeaf(target, { focus: true });
	// In the editor, select the whole entry so it's easy to spot (reading view just scrolls to it).
	const view = target.view;
	if (view instanceof MarkdownView && view.getMode() === "source") {
		const ed = view.editor;
		const last = Math.min(entry.endLine, ed.lineCount() - 1);
		const from = { line: Math.min(entry.line, last), ch: 0 };
		const to = { line: last, ch: ed.getLine(last).length };
		ed.setSelection(from, to);
		ed.scrollIntoView({ from, to }, true);
	}
}

/**
 * The slip of paper an entry is written on: the entry (as markdown), when it was, and a link to the note.
 * Rendered into `parent`; markdown children are tied to `owner` so they're cleaned up with it.
 */
export function renderCard(app: App, parent: HTMLElement, entry: Entry, owner: Component, onOpen?: () => void): HTMLElement {
	const card = parent.createDiv({ cls: `gj-card gj-c${entry.color}` });
	const text = card.createDiv({ cls: "gj-card-text markdown-rendered" });
	void MarkdownRenderer.render(app, entry.text, text, entry.file.path, owner);
	text.addEventListener("click", (evt) => {
		const a = (evt.target as HTMLElement).closest("a.internal-link");
		if (!a) return;
		evt.preventDefault();
		const href = a.getAttribute("data-href") ?? a.getAttribute("href") ?? "";
		void app.workspace.openLinkText(href, entry.file.path, Keymap.isModEvent(evt) || "tab");
		onOpen?.();
	});

	const meta = card.createDiv({ cls: "gj-card-meta" });
	const { date, ago } = describeDate(entry.day);
	const when = meta.createDiv({ cls: "gj-card-when" });
	when.createSpan({ cls: "gj-card-date", text: date });
	when.createSpan({ cls: "gj-card-ago", text: ago });
	const label = entry.fromDaily ? "Open daily note" : `Open “${entry.file.basename}”`;
	const open = meta.createEl("a", { cls: "gj-card-open", text: label, href: "#", attr: { "aria-label": `${label} at this entry`, title: entry.file.path } });
	open.addEventListener("click", (evt) => {
		evt.preventDefault();
		void openEntry(app, entry, true);
		onOpen?.();
	});
	return card;
}

/**
 * A slip flying out of the jar's mouth (`from`) and landing where its card will unfold (`to`).
 * Positioned inside `layer`, which must be the card's and jar's positioned ancestor.
 */
export async function fly(layer: HTMLElement, from: DOMRect, to: DOMRect, color: number): Promise<void> {
	const box = layer.getBoundingClientRect();
	const f = layer.createDiv({ cls: `gj-flyer gj-c${color}` });
	const sx = from.left + from.width / 2 - box.left + layer.scrollLeft - 26;
	const sy = from.top + from.height / 2 - box.top + layer.scrollTop - 13;
	const ex = to.left + to.width / 2 - box.left + layer.scrollLeft - 26;
	const ey = to.top + Math.min(to.height / 2, 60) - box.top + layer.scrollTop - 13;
	const peak = Math.min(sy, ey) - 70;
	const anim = f.animate(
		[
			{ transform: `translate(${sx}px, ${sy + 20}px) rotate(-30deg) scale(0.7)`, opacity: 0 },
			{ transform: `translate(${sx + (ex - sx) * 0.15}px, ${peak}px) rotate(150deg) scale(1.15)`, opacity: 1, offset: 0.38 },
			{ transform: `translate(${ex}px, ${ey}px) rotate(352deg) scale(2.4)`, opacity: 1, offset: 0.88 },
			{ transform: `translate(${ex}px, ${ey}px) rotate(360deg) scale(2.8)`, opacity: 0 },
		],
		{ duration: 680, easing: "cubic-bezier(.25,.7,.3,1)", fill: "forwards" },
	);
	try {
		await anim.finished;
	} finally {
		f.remove();
	}
}
