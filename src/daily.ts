import { App, TFile, TFolder, normalizePath } from "obsidian";
import { moment } from "./moment";
import { DailyConfig, Moment, dailyPath, getDailyConfig, renderTemplate } from "./dates";
import { formatEntry, insertIntoSection, normalizeTag } from "./text";

export interface JarSettings {
	heading: string;
	tag: string;
}

export const DEFAULT_SETTINGS: JarSettings = {
	heading: "Gratitude",
	tag: "journal/gratitude",
};

/** The settings with blanks filled back in, so a cleared field never breaks saving. */
export function effective(s: JarSettings): JarSettings {
	return {
		heading: s.heading.trim().replace(/^#+\s*/, "") || DEFAULT_SETTINGS.heading,
		tag: normalizeTag(s.tag) || DEFAULT_SETTINGS.tag,
	};
}

/** The template note the daily note settings point at, if it exists. */
export function findTemplate(app: App, cfg: DailyConfig): TFile | null {
	const t = cfg.template.trim();
	if (!t) return null;
	const direct = app.vault.getAbstractFileByPath(normalizePath(t)) ?? app.vault.getAbstractFileByPath(normalizePath(t + ".md"));
	if (direct instanceof TFile) return direct;
	return app.metadataCache.getFirstLinkpathDest(t.replace(/\.md$/, ""), "") ?? null;
}

async function ensureFolder(app: App, folder: string): Promise<void> {
	if (!folder) return;
	const parts = folder.split("/");
	let path = "";
	for (const p of parts) {
		path = path ? `${path}/${p}` : p;
		const existing = app.vault.getAbstractFileByPath(path);
		if (existing instanceof TFolder) continue;
		if (existing) throw new Error(`"${path}" is a file, so the daily note can't go in it`);
		try {
			await app.vault.createFolder(path);
		} catch (e) {
			// Another plugin may have made it a moment ago.
			if (!(app.vault.getAbstractFileByPath(path) instanceof TFolder)) throw e;
		}
	}
}

export interface Saved {
	file: TFile;
	created: boolean;
	/** The lines written, as they appear in the note. */
	lines: string[];
}

/**
 * Adds an entry at the end of the gratitude section of today's daily note, creating the note (from the
 * daily note template, if there is one) when it doesn't exist yet. Returns null when there's nothing to save.
 */
export async function addEntry(app: App, settings: JarSettings, text: string, now: Moment = moment()): Promise<Saved | null> {
	const s = effective(settings);
	const lines = formatEntry(text, s.tag);
	if (!lines.length) return null;
	const cfg = getDailyConfig(app);
	const path = normalizePath(dailyPath(cfg, now));

	const existing = app.vault.getAbstractFileByPath(path);
	if (existing instanceof TFile) {
		await app.vault.process(existing, (data) => insertIntoSection(data, s.heading, lines));
		return { file: existing, created: false, lines };
	}
	if (existing) throw new Error(`"${path}" is a folder, not a note`);

	const tplFile = findTemplate(app, cfg);
	const title = path.split("/").pop()!.replace(/\.md$/, "");
	const tpl = tplFile ? await app.vault.read(tplFile) : "";
	const body = tpl ? renderTemplate(tpl, now, cfg.format, title, now) : "";
	const slash = path.lastIndexOf("/");
	await ensureFolder(app, slash > 0 ? path.slice(0, slash) : "");
	try {
		const file = await app.vault.create(path, insertIntoSection(body, s.heading, lines));
		return { file, created: true, lines };
	} catch (e) {
		// Something else (Periodic Notes, Templater, a sync) made today's note while we were reading the template.
		const now2 = app.vault.getAbstractFileByPath(path);
		if (now2 instanceof TFile) {
			await app.vault.process(now2, (data) => insertIntoSection(data, s.heading, lines));
			return { file: now2, created: false, lines };
		}
		throw e;
	}
}
