import type { App } from "obsidian";

import type { ExtensionSettings } from "./settings";
import type { TasksSource } from "./tasksSource";

export interface ExtensionContext {
	app: App;
	tasksSource: TasksSource;
	/** Today's local date as `YYYY-MM-DD`. */
	today: () => string;
	settings: () => ExtensionSettings;
}
