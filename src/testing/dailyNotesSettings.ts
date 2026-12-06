import type { App } from "obsidian";

interface DailyNotesOptions {
	folder?: string;
	format?: string;
}

interface MockInternalPlugins {
	plugins: Record<string, unknown>;
}

export function setDailyNotesOptions(app: App, options: DailyNotesOptions): void {
	const internalPlugins = app.internalPlugins as unknown as MockInternalPlugins;
	internalPlugins.plugins["daily-notes"] = { instance: { options } };
}
