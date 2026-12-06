import type { App } from "obsidian";

import type { ExtensionContext } from "../context";
import { DEFAULT_SETTINGS } from "../settings";
import { TasksSource } from "../tasksSource";

export const TODAY = "2026-12-05";

export function makeContext(app: App, overrides: Partial<ExtensionContext> = {}): ExtensionContext {
	const settings = { ...DEFAULT_SETTINGS };
	return {
		app,
		tasksSource: new TasksSource(app),
		today: () => TODAY,
		settings: () => settings,
		...overrides,
	};
}
