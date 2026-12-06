import { type App, type Plugin, PluginSettingTab, Setting } from "obsidian";

import { DEFAULT_SETTINGS, type ExtensionSettings } from "./settings";

export interface SettingsOwner extends Plugin {
	settings: ExtensionSettings;
	saveSettings(): Promise<void>;
}

export class TasksExtensionSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private owner: SettingsOwner,
	) {
		super(app, owner);
	}

	display(): void {
		this.containerEl.empty();
		new Setting(this.containerEl)
			.setName("Daily note heading")
			.setDesc("Heading that tasks created in a daily note go under, when none is given.")
			.addText((text) =>
				text
					.setPlaceholder(DEFAULT_SETTINGS.dailyNoteHeading)
					.setValue(this.owner.settings.dailyNoteHeading)
					.onChange(async (value) => {
						this.owner.settings.dailyNoteHeading =
							value.trim() || DEFAULT_SETTINGS.dailyNoteHeading;
						await this.owner.saveSettings();
					}),
			);
	}
}
