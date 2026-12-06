import { Notice, Plugin } from "obsidian";
import {
	ApiVersionUnsupportedError,
	getAPI,
	LOCAL_REST_API_PLUGIN_ID,
} from "obsidian-local-rest-api";

import type { ExtensionContext } from "./context";
import { type HostWithState, registerState } from "./extensionState";
import { registerMcp } from "./mcp";
import { registerOpenApi } from "./openApi";
import { registerRoutes } from "./routes";
import { type ExtensionSettings, parseSettings } from "./settings";
import { TasksExtensionSettingTab } from "./settingTab";
import { TasksSource } from "./tasksSource";

export const REQUIRED_API_VERSION = 4;

/** The first Local REST API release known to provide `REQUIRED_API_VERSION`. */
export const MINIMUM_HOST_VERSION = "5.4.0";

export const HOST_LOADED_EVENT = "obsidian-local-rest-api:loaded";

export default class LocalRestApiTasksPlugin extends Plugin {
	settings: ExtensionSettings = parseSettings({});
	private api: HostWithState | undefined;

	async onload(): Promise<void> {
		this.settings = parseSettings(await this.loadData());
		this.addSettingTab(new TasksExtensionSettingTab(this.app, this));
		if (this.app.plugins.enabledPlugins.has(LOCAL_REST_API_PLUGIN_ID)) {
			this.registerExtension();
		}
		this.registerEvent(
			this.app.workspace.on(HOST_LOADED_EVENT, () => this.registerExtension()),
		);
	}

	onunload(): void {
		this.unregisterExtension();
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}

	private registerExtension(): void {
		// The host returns the same handle until it is unregistered, and registering a
		// route twice on it would duplicate the route.
		this.unregisterExtension();

		const api = this.findApi();
		if (!api) return;
		this.api = api;

		const context: ExtensionContext = {
			app: this.app,
			tasksSource: new TasksSource(this.app),
			today: () => formatLocalDate(new Date()),
			settings: () => this.settings,
		};
		registerRoutes(api, context);
		registerMcp(api, context);
		registerOpenApi(api);
		registerState(api, context, this.manifest.version);
	}

	private unregisterExtension(): void {
		this.api?.unregister();
		this.api = undefined;
	}

	private findApi(): HostWithState | undefined {
		try {
			// getAPI has checked that the host implements REQUIRED_API_VERSION.
			return getAPI(this.app, this.manifest, REQUIRED_API_VERSION) as
				HostWithState | undefined;
		} catch (error) {
			if (!(error instanceof ApiVersionUnsupportedError)) throw error;
			new Notice(
				`${this.manifest.name} needs extension API version ${error.requestedVersion}, ` +
					`but the installed Local REST API provides ${error.availableVersion}. ` +
					`Update Local REST API to ${MINIMUM_HOST_VERSION} or later.`,
			);
			return undefined;
		}
	}
}

function formatLocalDate(date: Date): string {
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${month}-${day}`;
}
