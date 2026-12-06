/**
 * The only module that touches the Obsidian Tasks plugin.
 *
 * `getTasks()` and `getState()` are internal members of the Tasks plugin, not its public API, so
 * every member is feature-detected and a Tasks release that drops one reads as "unavailable".
 */
import type { App } from "obsidian";
import { z } from "zod";

export const TASKS_PLUGIN_ID = "obsidian-tasks-plugin";

export type TasksSourceState = "unavailable" | "cold" | "warm";

export interface TasksPluginDate {
	format(pattern: string): string;
}

export interface TasksPluginStatus {
	symbol: string;
	name: string;
	type: string;
	nextStatusSymbol: string;
}

export interface TasksPluginListItem {
	isTask: boolean;
}

export interface TasksPluginTask extends TasksPluginListItem {
	status: TasksPluginStatus;
	description: string;
	tags: string[];
	priority: string;
	createdDate: TasksPluginDate | null;
	startDate: TasksPluginDate | null;
	scheduledDate: TasksPluginDate | null;
	dueDate: TasksPluginDate | null;
	doneDate: TasksPluginDate | null;
	cancelledDate: TasksPluginDate | null;
	recurrence: { toText(): string } | null;
	onCompletion: string;
	dependsOn: string[];
	id: string;
	blockLink: string;
	urgency?: number;
	originalMarkdown: string;
	taskLocation: { path: string; lineNumber: number; precedingHeader: string | null };
	children: TasksPluginListItem[];
	findClosestParentTask(): TasksPluginTask | null;
}

export interface ConfiguredStatus {
	symbol: string;
	name: string;
	type: string;
	nextSymbol: string;
}

export class TasksUnavailableError extends Error {
	constructor() {
		super("The Obsidian Tasks plugin is not enabled, or its version is not supported.");
		this.name = "TasksUnavailableError";
	}
}

interface TasksPlugin {
	getTasks(): TasksPluginTask[];
	getState(): string;
	loadData(): Promise<unknown>;
	apiV1: { executeToggleTaskDoneCommand(lineText: string, path: string): string };
}

const WARM_CACHE_STATE = "Warm";

const DEFAULT_STATUSES: ConfiguredStatus[] = [
	{ symbol: " ", name: "Todo", type: "TODO", nextSymbol: "x" },
	{ symbol: "x", name: "Done", type: "DONE", nextSymbol: " " },
];

const statusConfigurationSchema = z.object({
	symbol: z.string(),
	name: z.string(),
	type: z.string(),
	nextStatusSymbol: z.string(),
});

const globalQuerySettingsSchema = z.object({ globalQuery: z.string() });

const newTaskSettingsSchema = z.object({
	globalFilter: z.string().catch(""),
	setCreatedDate: z.boolean().catch(false),
});

export type NewTaskSettings = z.output<typeof newTaskSettingsSchema>;

const statusSettingsSchema = z.object({
	statusSettings: z.object({
		coreStatuses: z.array(statusConfigurationSchema).default([]),
		customStatuses: z.array(statusConfigurationSchema).default([]),
	}),
});

export class TasksSource {
	constructor(private app: App) {}

	state(): TasksSourceState {
		const plugin = this.findPlugin();
		if (!plugin) return "unavailable";
		return plugin.getState() === WARM_CACHE_STATE ? "warm" : "cold";
	}

	tasks(): TasksPluginTask[] {
		return this.getPlugin().getTasks();
	}

	async statuses(): Promise<ConfiguredStatus[]> {
		const settings = statusSettingsSchema.safeParse(await this.getPlugin().loadData());
		if (!settings.success) return DEFAULT_STATUSES;

		const { coreStatuses, customStatuses } = settings.data.statusSettings;
		const configured = [...coreStatuses, ...customStatuses].map((status) => ({
			symbol: status.symbol,
			name: status.name,
			type: status.type,
			nextSymbol: status.nextStatusSymbol,
		}));
		return configured.length > 0 ? configured : DEFAULT_STATUSES;
	}

	/** The Tasks settings that shape a new task line: its global filter and the `➕` date. */
	async newTaskSettings(): Promise<NewTaskSettings> {
		const settings = newTaskSettingsSchema.safeParse(await this.getPlugin().loadData());
		return settings.success ? settings.data : { globalFilter: "", setCreatedDate: false };
	}

	async globalQuery(): Promise<string> {
		const settings = globalQuerySettingsSchema.safeParse(await this.getPlugin().loadData());
		return settings.success ? settings.data.globalQuery : "";
	}

	toggle(lineText: string, path: string): string {
		return this.getPlugin().apiV1.executeToggleTaskDoneCommand(lineText, path);
	}

	private getPlugin(): TasksPlugin {
		const plugin = this.findPlugin();
		if (!plugin) throw new TasksUnavailableError();
		return plugin;
	}

	private findPlugin(): TasksPlugin | null {
		const candidate = this.app.plugins.plugins[TASKS_PLUGIN_ID];
		return isTasksPlugin(candidate) ? candidate : null;
	}
}

export function isTasksPluginTask(item: TasksPluginListItem): item is TasksPluginTask {
	return item.isTask;
}

function isTasksPlugin(candidate: unknown): candidate is TasksPlugin {
	if (typeof candidate !== "object" || candidate === null) return false;
	const plugin = candidate as Partial<TasksPlugin>;
	return (
		typeof plugin.getTasks === "function" &&
		typeof plugin.getState === "function" &&
		typeof plugin.loadData === "function" &&
		typeof plugin.apiV1?.executeToggleTaskDoneCommand === "function"
	);
}
