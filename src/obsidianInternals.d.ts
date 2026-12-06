import "obsidian";

declare module "obsidian" {
	interface App {
		plugins: {
			enabledPlugins: Set<string>;
			plugins: Record<string, unknown>;
		};
		internalPlugins: {
			getPluginById(id: string): unknown;
		};
	}
	interface Workspace {
		on(name: "obsidian-local-rest-api:loaded", callback: () => void, ctx?: unknown): EventRef;
	}
}
