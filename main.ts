import { Plugin, WorkspaceLeaf, addIcon, debounce } from "obsidian";
import { DEFAULT_SETTINGS, JarSettings, effective } from "./src/daily";
import { EntryIndex, Picker } from "./src/entries";
import { AddModal, SlipModal, TIPS } from "./src/modals";
import { JarSettingTab } from "./src/settings";
import { JarView, VIEW_TYPE } from "./src/view";

// A small jar with a heart, drawn like Obsidian's own (Lucide) icons: 100 x 100, round 8-unit strokes.
const JAR_ICON = `<g fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
<path d="M30 10h40v13H30z"/>
<path d="M34 23v5c0 5-14 9-14 20v35a9 9 0 0 0 9 9h42a9 9 0 0 0 9-9V48c0-11-14-15-14-20v-5"/>
<path d="M50 76c-11-7-14-12-11-17 2.5-4 8-3.5 11 1 3-4.5 8.5-5 11-1 3 5 0 10-11 17z"/>
</g>`;

export default class GratitudeJarPlugin extends Plugin {
	settings: JarSettings = { ...DEFAULT_SETTINGS };
	index!: EntryIndex;
	picker = new Picker();
	private tip = Math.floor(Math.random() * TIPS.length);

	async onload(): Promise<void> {
		await this.loadSettings();
		addIcon("gratitude-jar", JAR_ICON);
		this.index = new EntryIndex(this.app, () => effective(this.settings).tag);

		this.registerView(VIEW_TYPE, (leaf: WorkspaceLeaf) => new JarView(leaf, this));
		this.addRibbonIcon("gratitude-jar", "Add to the Gratitude Jar", () => this.openAdd());
		this.addCommand({ id: "add", name: "Add to the Gratitude Jar", callback: () => this.openAdd() });
		this.addCommand({ id: "open", name: "Open the Gratitude Jar", callback: () => void this.openJar() });
		this.addCommand({ id: "pull", name: "Pull a slip from the jar", callback: () => new SlipModal(this.app, this).open() });
		this.addSettingTab(new JarSettingTab(this.app, this));

		this.registerEvent(this.app.metadataCache.on("changed", (file, data, cache) => this.index.onChanged(file, data, cache)));
		this.registerEvent(this.app.vault.on("delete", (file) => this.index.onDeleted(file)));
		this.registerEvent(this.app.vault.on("rename", (file, oldPath) => this.index.onRenamed(file, oldPath)));
		// If the jar was read before Obsidian finished indexing the vault, read it again once it has.
		const ref = this.app.metadataCache.on("resolved", () => {
			this.app.metadataCache.offref(ref);
			if (this.index.isBuilt()) void this.index.rebuild();
		});
		this.registerEvent(ref);
	}

	onunload(): void {
		this.index?.destroy();
	}

	/** Which tip to show next; they take turns. */
	nextTip(): number {
		this.tip = (this.tip + 1) % TIPS.length;
		return this.tip;
	}

	openAdd(): void {
		void this.index.ready();
		new AddModal(this.app, this).open();
	}

	async openJar(): Promise<void> {
		const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
		const leaf = existing ?? this.app.workspace.getLeaf("tab");
		if (!existing) await leaf.setViewState({ type: VIEW_TYPE, active: true });
		await this.app.workspace.revealLeaf(leaf);
		this.app.workspace.setActiveLeaf(leaf, { focus: true });
	}

	async loadSettings(): Promise<void> {
		const data = (await this.loadData()) as Partial<JarSettings> | null;
		this.settings = { ...DEFAULT_SETTINGS, ...(data ?? {}) };
	}

	private rebuildSoon = debounce(() => void this.index.rebuild(), 400, true);

	async saveSettings(tagChanged = false): Promise<void> {
		await this.saveData(this.settings);
		if (tagChanged && this.index.isBuilt()) this.rebuildSoon();
	}
}
