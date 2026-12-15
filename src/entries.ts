import { App, CachedMetadata, Events, ListItemCache, TAbstractFile, TFile } from "obsidian";
import { DailyConfig, Moment, dailyDate, fileDate, getDailyConfig } from "./dates";
import { cleanEntry, hash, tagMatches } from "./text";

export const COLORS = 8;

export interface Entry {
	/** "path#line", unique while the note doesn't change. */
	key: string;
	file: TFile;
	/** First line of the entry (0-based). */
	line: number;
	/** Last line of the entry, nested items included. */
	endLine: number;
	/** The entry as markdown, without its bullet and tag. */
	text: string;
	day: Moment;
	/** True when the day came from a daily note's name, false when it's the file's own date. */
	fromDaily: boolean;
	color: number;
}

/** Finds the list item a line belongs to: the innermost one that starts at or before it and ends at or after it. */
function itemAt(items: ListItemCache[], line: number): ListItemCache | null {
	let best: ListItemCache | null = null;
	for (const li of items) {
		if (li.position.start.line <= line && li.position.end.line >= line) {
			if (!best || li.position.start.line > best.position.start.line) best = li;
		}
	}
	return best;
}

/** Indentation of a line in columns (tabs count 4), after any quote/callout markers. */
function lead(line: string | undefined): number {
	const m = /^[ \t]*/.exec((line ?? "").replace(/^[ \t]*(?:>[ \t]?)+/, ""))![0];
	let n = 0;
	for (const c of m) n += c === "\t" ? 4 : 1;
	return n;
}

/** Pulls the entries (lines carrying the tag) out of one note. Pure apart from the TFile it's handed. */
export function entriesIn(file: TFile, content: string, cache: CachedMetadata | null, tag: string, daily: DailyConfig): Entry[] {
	const tags = (cache?.tags ?? []).filter((t) => tagMatches(t.tag, tag));
	if (!tags.length) return [];
	const lines = content.split(/\r?\n/);
	const items = cache?.listItems ?? [];
	const seen = new Set<number>();
	const out: Entry[] = [];
	let day: Moment | null | undefined;
	let fromDaily = false;
	// List items by the line of the item they're nested under.
	const below = new Map<number, ListItemCache[]>();
	for (const li of items) {
		const arr = below.get(li.parent) ?? [];
		arr.push(li);
		below.set(li.parent, arr);
	}
	for (const t of tags) {
		const line = t.position.start.line;
		const item = itemAt(items, line);
		let text: string;
		let start: number;
		let end: number;
		if (item) {
			start = item.position.start.line;
			if (seen.has(start)) continue;
			seen.add(start);
			// Items nested under this one: their lines are part of the entry, kept as a list.
			let lastLine = item.position.end.line;
			let firstChild = Infinity;
			// A list that starts on line 0 has root items whose parent is -0, which reads as "under line 0",
			// so a nested item must also be indented further than the item it's under.
			const under = (li: ListItemCache) => (below.get(li.position.start.line) ?? []).filter((c) => c.position.start.line > li.position.start.line && lead(lines[c.position.start.line]) > lead(lines[li.position.start.line]));
			const stack = under(item);
			while (stack.length) {
				const c = stack.pop()!;
				firstChild = Math.min(firstChild, c.position.start.line);
				lastLine = Math.max(lastLine, c.position.end.line);
				stack.push(...under(c));
			}
			const ownEnd = Math.min(item.position.end.line, firstChild - 1);
			const own = lines.slice(start, ownEnd + 1);
			const kids = firstChild === Infinity ? [] : lines.slice(firstChild, lastLine + 1);
			text = cleanEntry(own, tag, kids);
			end = lastLine;
		} else {
			start = end = line;
			if (seen.has(start)) continue;
			seen.add(start);
			const raw = lines[line] ?? "";
			if (/^\s*\|/.test(raw)) continue;
			text = cleanEntry([raw.replace(/^(\s*>)*\s*#{1,6}\s+/, "")], tag);
		}
		if (!text) continue;
		if (day === undefined) {
			day = dailyDate(file, daily);
			fromDaily = !!day;
			if (!day) day = fileDate(file);
		}
		out.push({ key: `${file.path}#${start}`, file, line: start, endLine: end, text, day: day!, fromDaily, color: hash(text) % COLORS });
	}
	return out;
}

/**
 * Every gratitude entry in the vault, kept up to date as notes change. Fires "changed" (debounced) after
 * anything that changes the list.
 */
export class EntryIndex extends Events {
	private byPath = new Map<string, Entry[]>();
	private built: Promise<void> | null = null;
	private timer: number | null = null;
	private daily: DailyConfig;
	private version = 0;

	constructor(private app: App, private getTag: () => string) {
		super();
		this.daily = getDailyConfig(app);
	}

	/** Builds the index the first time it's needed. */
	ready(): Promise<void> {
		if (!this.built) this.built = this.build();
		return this.built;
	}

	isBuilt(): boolean {
		return this.built !== null;
	}

	/** Reads everything again (after the tag setting or the daily note settings change). */
	rebuild(): Promise<void> {
		this.built = this.build();
		return this.built;
	}

	private async build(): Promise<void> {
		const v = ++this.version;
		this.daily = getDailyConfig(this.app);
		const tag = this.getTag();
		const next = new Map<string, Entry[]>();
		const files = this.app.vault.getMarkdownFiles().filter((f) => (this.app.metadataCache.getFileCache(f)?.tags ?? []).some((t) => tagMatches(t.tag, tag)));
		await Promise.all(
			files.map(async (f) => {
				const cache = this.app.metadataCache.getFileCache(f);
				const found = entriesIn(f, await this.app.vault.cachedRead(f), cache, tag, this.daily);
				if (found.length) next.set(f.path, found);
			}),
		);
		if (v !== this.version) return;
		this.byPath = next;
		this.changed();
	}

	/** One note changed: its entries are read again from the content Obsidian just parsed. */
	onChanged(file: TFile, data: string, cache: CachedMetadata): void {
		if (!this.built) return;
		const found = entriesIn(file, data, cache, this.getTag(), this.daily);
		const had = this.byPath.has(file.path);
		if (found.length) this.byPath.set(file.path, found);
		else this.byPath.delete(file.path);
		if (found.length || had) this.changed();
	}

	onDeleted(file: TAbstractFile): void {
		if (this.byPath.delete(file.path)) this.changed();
	}

	onRenamed(file: TAbstractFile, oldPath: string): void {
		if (!this.built) return;
		const had = this.byPath.delete(oldPath);
		if (!(file instanceof TFile) || file.extension !== "md") {
			if (had) this.changed();
			return;
		}
		// A renamed daily note can land on a different day, so it's read again.
		const cache = this.app.metadataCache.getFileCache(file);
		if (!cache?.tags?.some((t) => tagMatches(t.tag, this.getTag()))) {
			if (had) this.changed();
			return;
		}
		void this.app.vault.cachedRead(file).then((data) => this.onChanged(file, data, cache));
	}

	private changed(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.timer = window.setTimeout(() => {
			this.timer = null;
			this.trigger("changed");
		}, 60);
	}

	/** All entries, oldest first. */
	all(): Entry[] {
		const out: Entry[] = [];
		for (const arr of this.byPath.values()) out.push(...arr);
		out.sort((a, b) => a.day.valueOf() - b.day.valueOf() || (a.file.path < b.file.path ? -1 : a.file.path > b.file.path ? 1 : 0) || a.line - b.line);
		return out;
	}

	count(): number {
		let n = 0;
		for (const arr of this.byPath.values()) n += arr.length;
		return n;
	}

	destroy(): void {
		if (this.timer !== null) window.clearTimeout(this.timer);
		this.version++;
	}
}

/**
 * Picks slips at random without repeats until every slip has come out once, then starts over. Never picks
 * the slip it picked last, or the one on screen (`avoid`), unless it's the only slip in the jar.
 */
export class Picker {
	private deck: string[] = [];
	private last: string | null = null;

	next(entries: Entry[], avoid: string | null = null): Entry | null {
		if (!entries.length) return null;
		const byKey = new Map(entries.map((e) => [e.key, e]));
		const skip = (k: string) => entries.length > 1 && (k === avoid || k === this.last);
		for (let round = 0; round < 2; round++) {
			for (let i = this.deck.length - 1; i >= 0; i--) {
				const k = this.deck[i];
				if (!byKey.has(k)) {
					this.deck.splice(i, 1);
					continue;
				}
				if (skip(k)) continue;
				this.deck.splice(i, 1);
				this.last = k;
				return byKey.get(k)!;
			}
			const keys = entries.map((e) => e.key);
			for (let i = keys.length - 1; i > 0; i--) {
				const j = Math.floor(Math.random() * (i + 1));
				[keys[i], keys[j]] = [keys[j], keys[i]];
			}
			this.deck = keys;
		}
		const e = entries.find((x) => !skip(x.key)) ?? entries[0];
		this.last = e.key;
		return e;
	}
}
