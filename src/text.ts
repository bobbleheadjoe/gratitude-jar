// Plain text helpers with no Obsidian dependency, so the unit tests can run them in Node.

/** "#Journal/Gratitude " -> "journal/gratitude". Empty when nothing usable is left. */
export function normalizeTag(tag: string): string {
	return tag.trim().replace(/^#+/, "").replace(/\/+$/, "").replace(/\s+/g, "");
}

function escapeRe(s: string): string {
	return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Characters Obsidian allows inside a tag. A tag ends at the first character that isn't one of these.
const TAG_CHAR = "[\\p{L}\\p{N}\\p{M}_\\-/]";

/** Matches the tag or any tag under it (#journal/gratitude, #journal/gratitude/family), case-insensitively. */
export function tagRegex(tag: string, flags = "giu"): RegExp {
	return new RegExp(`(^|[^\\p{L}\\p{N}_\\-/&#])#${escapeRe(normalizeTag(tag))}(?:/${TAG_CHAR}*)?(?!${TAG_CHAR})`, flags);
}

/** True when a cached tag ("#journal/gratitude/family") is the tag or sits under it. */
export function tagMatches(cachedTag: string, tag: string): boolean {
	const want = normalizeTag(tag).toLowerCase();
	const got = cachedTag.replace(/^#/, "").toLowerCase();
	return want.length > 0 && (got === want || got.startsWith(want + "/"));
}

const HEADING_RE = /^(#{1,6})[ \t]+(.*?)[ \t]*$/;
const FENCE_RE = /^[ \t]{0,3}(`{3,}|~{3,})/;

function headingText(raw: string): string {
	// Drops an optional closing run of #s ("## Gratitude ##") and normalizes case and spacing.
	return raw.replace(/[ \t]+#+$/, "").replace(/^#+$/, "").trim().replace(/\s+/g, " ").toLowerCase();
}

interface Heading {
	line: number;
	level: number;
	text: string;
}

/** The headings of a note, skipping frontmatter and fenced code blocks. */
export function findHeadings(lines: string[]): Heading[] {
	const out: Heading[] = [];
	let i = 0;
	if (lines[0]?.trim() === "---") {
		for (let j = 1; j < lines.length; j++) {
			if (/^(---|\.\.\.)\s*$/.test(lines[j])) {
				i = j + 1;
				break;
			}
		}
	}
	let fence: string | null = null;
	for (; i < lines.length; i++) {
		const line = lines[i];
		const f = FENCE_RE.exec(line);
		if (fence) {
			if (f && f[1][0] === fence[0] && f[1].length >= fence.length && line.trim() === f[1]) fence = null;
			continue;
		}
		if (f) {
			fence = f[1];
			continue;
		}
		const h = HEADING_RE.exec(line);
		if (h) out.push({ line: i, level: h[1].length, text: headingText(h[2]) });
	}
	return out;
}

/**
 * Formats what someone typed as one list item ending in the tag, the way LifeHQ's QuickAdd capture writes it:
 * "- So nice being back at Menlo #journal/gratitude". Extra lines become continuation lines of the same item.
 * Returns the item's lines, or [] when there's nothing to save.
 */
export function formatEntry(text: string, tag: string): string[] {
	const t = normalizeTag(tag);
	const lines = text
		.replace(/\r\n?/g, "\n")
		.split("\n")
		.map((l) => l.trim())
		.filter((l) => l.length > 0);
	if (!lines.length || !t) return [];
	// Someone who types "- grateful for…" shouldn't get "- - grateful for…".
	lines[0] = lines[0].replace(/^[-*+](?:[ \t]+|$)/, "");
	if (!lines[0]) lines.shift();
	if (!lines.length) return [];
	// A continuation line that looks like the start of a heading, list, quote or numbered item would break
	// out of the list item, so its first character is escaped. The first line only needs this for headings.
	const out = lines.map((l, i) => {
		if (i === 0) return "- " + (/^#{1,6}(\s|$)/.test(l) ? "\\" + l : l);
		const safe = /^(#{1,6}(\s|$)|[-*+>](\s|$)|\d+[.)](\s|$))/.test(l) ? "\\" + l : l;
		return "  " + safe;
	});
	const already = tagRegex(t, "iu").test(lines.join("\n"));
	if (!already) out[out.length - 1] += ` #${t}`;
	return out;
}

/**
 * Puts the entry at the end of the heading's section (before the next heading of the same or a higher
 * level), right after the section's last non-blank line, so blank lines before the next heading stay.
 * If the note has no such heading, adds "### <heading>" at the end of the note.
 */
export function insertIntoSection(content: string, heading: string, entry: string[], newLevel = 3): string {
	if (!entry.length) return content;
	const eol = content.includes("\r\n") ? "\r\n" : "\n";
	const lines = content.split(/\r?\n/);
	const want = headingText(heading);
	const headings = findHeadings(lines);
	const at = headings.findIndex((h) => h.text === want);

	if (at === -1) {
		const title = `${"#".repeat(Math.min(6, Math.max(1, newLevel)))} ${heading.trim()}`;
		if (!content.trim()) return [title, ...entry, ""].join(eol);
		const body = content.replace(/(\r?\n)*$/, "");
		return body + eol + eol + [title, ...entry, ""].join(eol);
	}

	const h = headings[at];
	const next = headings.slice(at + 1).find((x) => x.level <= h.level);
	const end = next ? next.line : lines.length;
	let last = h.line;
	for (let i = end - 1; i > h.line; i--) {
		if (lines[i].trim() !== "") {
			last = i;
			break;
		}
	}
	const add = [...entry];
	// A list item right after a quote or callout line would be read as part of it.
	if (last > h.line && /^\s*>/.test(lines[last])) add.unshift("");
	lines.splice(last + 1, 0, ...add);
	return lines.join(eol);
}

const MARKER_RE = /^[ \t]*((?:>[ \t]?)*)[ \t]*(?:[-*+]|\d+[.)])[ \t]+(?:\[.\][ \t]+)?/;
const QUOTE_RE = /^[ \t]*(?:>[ \t]?)*/;
const BLOCK_ID_RE = /[ \t]+\^[A-Za-z0-9-]+[ \t]*$/;

function indentOf(line: string): number {
	const m = /^[ \t]*/.exec(line.replace(QUOTE_RE, (q) => q.replace(/>/g, "")))![0];
	let n = 0;
	for (const c of m) n += c === "\t" ? 4 : 1;
	return n;
}

function dedent(line: string, by: number): string {
	const body = line.replace(QUOTE_RE, (q) => (q.includes(">") ? "" : q));
	let n = 0;
	let i = 0;
	while (i < body.length && n < by && (body[i] === " " || body[i] === "\t")) {
		n += body[i] === "\t" ? 4 : 1;
		i++;
	}
	return body.slice(i);
}

/**
 * The text to show for an entry: its own lines with the bullet, checkbox, quote marks, block id and the
 * gratitude tag taken off, plus any nested items under it (kept as a list). Everything else stays markdown.
 * `own` is the item's own lines (first line plus continuation lines), `children` the lines of items nested under it.
 */
export function cleanEntry(own: string[], tag: string, children: string[] = []): string {
	const re = tagRegex(tag);
	const strip = (l: string) =>
		l
			.replace(re, "$1")
			.replace(BLOCK_ID_RE, "")
			.replace(/[ \t]{2,}/g, " ")
			.replace(/[ \t]+$/, "");
	const body: string[] = [];
	own.forEach((l, i) => {
		const s = i === 0 ? l.replace(MARKER_RE, "") : l.replace(QUOTE_RE, "").trimStart();
		body.push(strip(s).trim());
	});
	const kids = children.filter((l) => l.replace(QUOTE_RE, "").trim() !== "");
	if (kids.length) {
		const min = Math.min(...kids.map(indentOf));
		for (const k of kids) {
			const s = strip(dedent(k, min));
			// A nested item that was nothing but the tag leaves an empty bullet behind.
			if (!/^[-*+][ \t]*$/.test(s.trim())) body.push(s);
		}
	}
	while (body.length && !body[0]) body.shift();
	while (body.length && !body[body.length - 1]) body.pop();
	const text = body.join("\n");
	return /\S/.test(text.replace(/^[-*+]\s*$/gm, "")) ? text : "";
}

/** "1 moment of gratitude" / "93 moments of gratitude". */
export function countLabel(n: number): string {
	return `${n.toLocaleString()} ${n === 1 ? "moment" : "moments"} of gratitude`;
}

/** A small, stable, non-negative hash for picking colours and layouts. */
export function hash(s: string): number {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i);
		h = Math.imul(h, 16777619);
	}
	return h >>> 0;
}

/** A seeded random number generator (mulberry32), so the jar's pile looks the same every time. */
export function seeded(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
