/**
 * A stand-in for the Obsidian Tasks plugin in unit tests, shaped like the members of the real
 * plugin and its `Task` objects that `tasksSource.ts` relies on.
 */
import type { App } from "obsidian";

import {
	TASKS_PLUGIN_ID,
	type TasksPluginDate,
	type TasksPluginStatus,
	type TasksPluginTask,
} from "../tasksSource";

export const TODO_STATUS: TasksPluginStatus = {
	symbol: " ",
	name: "Todo",
	type: "TODO",
	nextStatusSymbol: "x",
};

export function fakeDate(isoDate: string): TasksPluginDate {
	return {
		format: (pattern) => {
			if (pattern !== "YYYY-MM-DD") throw new Error(`Unexpected date pattern ${pattern}`);
			return isoDate;
		},
	};
}

export function makeTask(overrides: Partial<TasksPluginTask> = {}): TasksPluginTask {
	return {
		status: TODO_STATUS,
		description: "Buy milk",
		tags: [],
		priority: "3",
		createdDate: null,
		startDate: null,
		scheduledDate: null,
		dueDate: null,
		doneDate: null,
		cancelledDate: null,
		recurrence: null,
		onCompletion: "",
		dependsOn: [],
		id: "",
		blockLink: "",
		originalMarkdown: "- [ ] Buy milk",
		taskLocation: { path: "Inbox.md", lineNumber: 0, precedingHeader: null },
		isTask: true,
		children: [],
		findClosestParentTask: () => null,
		...overrides,
	};
}

export interface ToggleCall {
	lineText: string;
	path: string;
}

export class FakeTasksPlugin {
	cacheState = "Warm";
	tasks: TasksPluginTask[] = [];
	data: unknown = {};
	toggleCalls: ToggleCall[] = [];
	toggleResult = "";
	/** Replaces `toggleResult` when a test needs the result to depend on the toggled line. */
	toggleWith: ((lineText: string) => string) | undefined;

	getTasks(): TasksPluginTask[] {
		return this.tasks;
	}

	getState(): string {
		return this.cacheState;
	}

	async loadData(): Promise<unknown> {
		return this.data;
	}

	get apiV1(): { executeToggleTaskDoneCommand(lineText: string, path: string): string } {
		return {
			executeToggleTaskDoneCommand: (lineText, path) => {
				this.toggleCalls.push({ lineText, path });
				return this.toggleWith ? this.toggleWith(lineText) : this.toggleResult;
			},
		};
	}

	install(app: App): void {
		app.plugins.plugins[TASKS_PLUGIN_ID] = this;
	}
}
