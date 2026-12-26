import { App, PluginSettingTab } from "obsidian";
import type { Setting, SettingDefinitionItem } from "obsidian";
import { moment } from "./moment";
import type GratitudeJarPlugin from "../main";
import { DEFAULT_SETTINGS, effective, findTemplate } from "./daily";
import { dailyPath, getDailyConfig } from "./dates";

export class JarSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: GratitudeJarPlugin) {
		super(app, plugin);
	}

	/** The box under the heading that says where today's slips go. Set when its row is drawn. */
	private info: HTMLElement | null = null;

	getSettingDefinitions(): SettingDefinitionItem[] {
		const describe = () => {
			if (this.info) this.describe(this.info);
		};
		return [
			{
				type: "group",
				heading: "Where your slips go",
				items: [
					{
						name: " ",
						id: "where",
						searchable: false,
						// Worked out each time the row is drawn: it depends on the daily note settings and on today's date.
						render: (setting: Setting) => {
							this.info = setting.infoEl.createDiv({ cls: "gj-settings-where" });
							this.describe(this.info);
						},
					},
					{
						name: "Heading",
						desc: "New entries go at the end of this section of today's daily note. If the note doesn't have it, it's added at the end.",
						render: (setting: Setting) => {
							setting.addText((t) =>
								t
									.setPlaceholder(DEFAULT_SETTINGS.heading)
									.setValue(this.plugin.settings.heading)
									.onChange(async (v) => {
										this.plugin.settings.heading = v;
										await this.plugin.saveSettings();
										describe();
									}),
							);
						},
					},
					{
						name: "Tag",
						desc: "Added to every entry. Anything tagged with it, or with a tag under it (like #journal/gratitude/family), is a slip in the jar.",
						render: (setting: Setting) => {
							setting.addText((t) =>
								t
									.setPlaceholder(DEFAULT_SETTINGS.tag)
									.setValue(this.plugin.settings.tag)
									.onChange(async (v) => {
										this.plugin.settings.tag = v;
										await this.plugin.saveSettings(true);
										describe();
									}),
							);
						},
					},
				],
			},
		];
	}

	private describe(el: HTMLElement): void {
		el.empty();
		const s = effective(this.plugin.settings);
		const cfg = getDailyConfig(this.app);
		const path = dailyPath(cfg, moment());
		const p = el.createEl("p");
		p.appendText("Today's slips go to ");
		p.createEl("code", { text: path });
		p.appendText(", under ");
		p.createEl("code", { text: `### ${s.heading}` });
		p.appendText(", as ");
		p.createEl("code", { text: `- … #${s.tag}` });
		p.appendText(".");
		const from = el.createEl("p", { cls: "setting-item-description" });
		const tpl = findTemplate(this.app, cfg);
		const src =
			cfg.source === "periodic-notes"
				? "Periodic Notes' daily note settings"
				: cfg.source === "daily-notes"
					? "the Daily notes core plugin's settings"
					: "the default (no daily notes plugin is on), a note named for the date in the vault's top folder";
		from.appendText(`Where and how the note is named comes from ${src}.`);
		if (tpl) from.appendText(` A missing daily note is made from your template, ${tpl.path}.`);
		else if (cfg.template) from.appendText(` The template "${cfg.template}" wasn't found, so a missing daily note starts empty.`);
	}
}
