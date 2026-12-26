import { App, TFile } from "obsidian";
import { moment } from "./moment";
import type { Moment } from "./moment";

export type { Moment };

export interface DailyConfig {
	folder: string;
	format: string;
	/** The template note's path as the settings give it (often without ".md"), or "" for none. */
	template: string;
	/** Where the settings came from, for the settings tab. */
	source: "periodic-notes" | "daily-notes" | "default";
}

const MIN_YEAR = 1990;
const MIN_FILE_MS = Date.UTC(MIN_YEAR, 0, 1);

function normFolder(folder: string): string {
	return folder.trim().replace(/^\/+|\/+$/g, "");
}

/** The parts of Obsidian this plugin reads that aren't in its public types. All optional, so a change there can't break it. */
interface DailyOptions {
	enabled?: boolean;
	folder?: string;
	format?: string;
	template?: string;
}
interface InternalApp extends App {
	plugins?: { getPlugin?: (id: string) => { settings?: { daily?: DailyOptions } } | null | undefined };
	internalPlugins?: {
		getPluginById?: (id: string) => { enabled?: boolean; instance?: { options?: DailyOptions } } | null | undefined;
	};
}

function plausible(m: Moment): boolean {
	return m.isValid() && m.year() >= MIN_YEAR && m.year() <= moment().year() + 1;
}

/**
 * Reads the daily note folder, format and template from Periodic Notes, else the core Daily notes plugin,
 * else falls back to "YYYY-MM-DD" notes in the vault root with no template (copied from Year-End Review's
 * dates.ts and extended with the template and the fallback).
 */
export function getDailyConfig(app: App): DailyConfig {
	const anyApp = app as InternalApp;
	const periodic = anyApp.plugins?.getPlugin?.("periodic-notes");
	const pd = periodic?.settings?.daily;
	if (periodic && pd && pd.enabled !== false) {
		return { folder: normFolder(pd.folder ?? ""), format: pd.format || "YYYY-MM-DD", template: (pd.template ?? "").trim(), source: "periodic-notes" };
	}
	const core = anyApp.internalPlugins?.getPluginById?.("daily-notes");
	if (core?.enabled) {
		const o = core.instance?.options ?? {};
		return { folder: normFolder(o.folder ?? ""), format: o.format || "YYYY-MM-DD", template: (o.template ?? "").trim(), source: "daily-notes" };
	}
	return { folder: "", format: "YYYY-MM-DD", template: "", source: "default" };
}

/** The path of the daily note for a day, e.g. "Daily Notes/2026-12-11.md". */
export function dailyPath(cfg: DailyConfig, day: Moment): string {
	const name = day.format(cfg.format);
	return (cfg.folder ? cfg.folder + "/" : "") + name + ".md";
}

/** The day a daily note is for, or null if the file isn't one. */
export function dailyDate(file: TFile, cfg: DailyConfig): Moment | null {
	if (!/\d/.test(file.path)) return null;
	const prefix = cfg.folder ? cfg.folder + "/" : "";
	if (!prefix || file.path.startsWith(prefix)) {
		const rel = file.path.slice(prefix.length).replace(/\.md$/, "");
		let m = moment(rel, cfg.format, true);
		if (plausible(m)) return m;
		if (!cfg.format.includes("/")) {
			m = moment(file.basename, cfg.format, true);
			if (plausible(m)) return m;
		}
	}
	// A note named like a date ("2026-03-03", "2026-03-03 Tuesday") is that day's note wherever it lives.
	const lead = /^(\d{4}-\d{2}-\d{2})(?!\d)/.exec(file.basename);
	if (lead) {
		const m = moment(lead[1], "YYYY-MM-DD", true);
		if (plausible(m)) return m;
	}
	return null;
}

/**
 * A usable file time in milliseconds, or 0 when there isn't one. Some sync tools write seconds where
 * milliseconds belong, which dates the file to January 1970; read as seconds those are real dates.
 */
function fileTime(t: number): number {
	if (t >= MIN_FILE_MS) return t;
	const fromSeconds = t * 1000;
	return fromSeconds >= MIN_FILE_MS && fromSeconds <= Date.now() + 86_400_000 ? fromSeconds : 0;
}

/** The file's own date: the earlier of created and modified, since a file can't be made after it was changed. */
export function fileDate(file: TFile): Moment {
	const c = fileTime(file.stat.ctime);
	const m = fileTime(file.stat.mtime);
	const t = c > 0 && m > 0 ? Math.min(c, m) : Math.max(c, m);
	return moment(t > 0 ? t : Date.now());
}

/** "March 3, 2026 · 9 months ago", "Today", "Yesterday · December 10, 2026". */
export function describeDate(day: Moment, now: Moment = moment()): { date: string; ago: string } {
	const date = day.format("MMMM D, YYYY");
	const days = now.clone().startOf("day").diff(day.clone().startOf("day"), "days");
	let ago: string;
	if (days === 0) ago = "today";
	else if (days === 1) ago = "yesterday";
	else if (days > 1 && days < 7) ago = `${days} days ago`;
	else if (days < 0) ago = day.clone().startOf("day").from(now.clone().startOf("day"));
	else ago = day.clone().startOf("day").from(now.clone().startOf("day"));
	return { date, ago };
}

/**
 * Fills in a daily note template the way the core Daily notes plugin (and Periodic Notes) do:
 * {{date}}, {{time}}, {{title}}, {{date:FORMAT}}, {{time:FORMAT}}, offsets like {{date+1d:FORMAT}},
 * {{yesterday}} and {{tomorrow}}. Case doesn't matter ({{DATE:MM}} works too).
 */
export function renderTemplate(tpl: string, day: Moment, format: string, title: string, now: Moment = moment()): string {
	const name = day.format(format);
	return tpl
		.replace(/{{\s*date\s*}}/gi, name)
		.replace(/{{\s*time\s*}}/gi, now.format("HH:mm"))
		.replace(/{{\s*title\s*}}/gi, title)
		.replace(/{{\s*(date|time)\s*(([+-]\d+)([yqmwdhs]))?\s*(:.+?)?}}/gi, (_m: string, _kind: string, calc?: string, delta?: string, unit?: string, fmt?: string) => {
			const d = day.clone().set({ hour: now.get("hour"), minute: now.get("minute"), second: now.get("second") });
			if (calc && delta && unit) d.add(parseInt(delta, 10), unit);
			return fmt ? d.format(fmt.substring(1).trim()) : d.format(format);
		})
		.replace(/{{\s*yesterday\s*}}/gi, day.clone().subtract(1, "day").format(format))
		.replace(/{{\s*tomorrow\s*}}/gi, day.clone().add(1, "day").format(format));
}
