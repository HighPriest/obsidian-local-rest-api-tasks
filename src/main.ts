import { Notice, Plugin } from "obsidian";
import {
	ApiVersionUnsupportedError,
	getAPI,
	LOCAL_REST_API_PLUGIN_ID,
	type LocalRestApiPublicApi,
} from "obsidian-local-rest-api";

import { registerRoutes } from "./routes";

export const REQUIRED_API_VERSION = 3;

export const HOST_LOADED_EVENT = "obsidian-local-rest-api:loaded";

export default class LocalRestApiTasksPlugin extends Plugin {
	private api: LocalRestApiPublicApi | undefined;

	async onload(): Promise<void> {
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

	private registerExtension(): void {
		// The host returns the same handle until it is unregistered, and registering a
		// route twice on it would duplicate the route.
		this.unregisterExtension();

		const api = this.findApi();
		if (!api) return;
		this.api = api;
		registerRoutes(api);
	}

	private unregisterExtension(): void {
		this.api?.unregister();
		this.api = undefined;
	}

	private findApi(): LocalRestApiPublicApi | undefined {
		try {
			return getAPI(this.app, this.manifest, REQUIRED_API_VERSION);
		} catch (error) {
			if (!(error instanceof ApiVersionUnsupportedError)) throw error;
			new Notice(
				`${this.manifest.name} needs extension API version ${error.requestedVersion}, ` +
					`but the installed Local REST API provides version ${error.availableVersion}.`,
			);
			return undefined;
		}
	}
}

declare module "obsidian" {
	interface App {
		plugins: {
			enabledPlugins: Set<string>;
		};
	}
	interface Workspace {
		on(name: typeof HOST_LOADED_EVENT, callback: () => void, ctx?: unknown): EventRef;
	}
}
