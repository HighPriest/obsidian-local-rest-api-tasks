import { type App, type Plugin, PluginSettingTab, type SettingDefinitionItem } from "obsidian";

import { DEFAULT_SETTINGS, type ExtensionSettings, parseSettings } from "./settings";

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

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				name: "Daily note heading",
				desc: "Heading that tasks created in a daily note go under, when none is given.",
				control: {
					type: "text",
					key: "dailyNoteHeading",
					placeholder: DEFAULT_SETTINGS.dailyNoteHeading,
					defaultValue: DEFAULT_SETTINGS.dailyNoteHeading,
				},
			},
		];
	}

	getControlValue(key: string): unknown {
		return this.owner.settings[key as keyof ExtensionSettings];
	}

	/** Trims the value, and a blank value goes back to the default, as loading settings does. */
	async setControlValue(key: string, value: unknown): Promise<void> {
		this.owner.settings = parseSettings({ ...this.owner.settings, [key]: value });
		await this.owner.saveSettings();
	}
}
