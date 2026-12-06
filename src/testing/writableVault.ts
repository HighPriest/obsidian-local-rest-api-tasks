/**
 * A mock vault whose notes the fake Tasks plugin re-indexes after every write, the way the real
 * Tasks cache follows file changes, for tests of the write routes and tools.
 */
import { App } from "obsidian";
import request from "supertest";

import { registerMcp } from "../mcp";
import { registerRoutes } from "../routes";
import type { ExtensionSettings } from "../settings";
import type { TasksPluginTask } from "../tasksSource";
import { API_KEY, FakeHost } from "./fakeHost";
import { fakeDate, FakeTasksPlugin, makeTask } from "./fakeTasksPlugin";
import { addNote, onNoteWrite } from "./mockVault";
import { makeContext } from "./testContext";

export interface WritableVault {
	app: App;
	host: FakeHost;
	tasksPlugin: FakeTasksPlugin;
	settings: ExtensionSettings;
}

const TASK_LINE = /^[\s>]*(?:[-*+]|\d+[.)]) +\[(.)\] (.*?)( \^[\w-]+)?\s*$/u;
const FIELD = / (🆔|⛔|🔺|⏫|🔼|🔽|⏬|🔁|🏁|➕|🛫|⏳|📅|❌|✅)/u;
const DATE_FIELDS = {
	"➕": "createdDate",
	"🛫": "startDate",
	"⏳": "scheduledDate",
	"📅": "dueDate",
	"❌": "cancelledDate",
	"✅": "doneDate",
} as const;

export function setUpWritableVault(notes: Record<string, string>): WritableVault {
	const app = new App();
	const tasksPlugin = new FakeTasksPlugin();
	tasksPlugin.install(app);
	for (const [path, content] of Object.entries(notes)) {
		addNote(app, path, content);
		reindex(tasksPlugin, path, content);
	}
	onNoteWrite(app, (path, content) => reindex(tasksPlugin, path, content));

	const host = new FakeHost(app);
	const context = makeContext(app);
	registerRoutes(host.api, context);
	registerMcp(host.api, context);
	return { app, host, tasksPlugin, settings: context.settings() };
}

export function authorized(test: request.Test): request.Test {
	return test.set("Authorization", `Bearer ${API_KEY}`);
}

function reindex(tasksPlugin: FakeTasksPlugin, path: string, content: string): void {
	const otherNotesTasks = tasksPlugin.tasks.filter((task) => task.taskLocation.path !== path);
	const noteTasks = content.split("\n").flatMap((line, lineNumber) => {
		const task = parseTaskLine(line);
		return task
			? [makeTask({ ...task, taskLocation: { path, lineNumber, precedingHeader: null } })]
			: [];
	});
	tasksPlugin.tasks = [...otherNotesTasks, ...noteTasks];
}

function parseTaskLine(line: string): Partial<TasksPluginTask> | null {
	const match = TASK_LINE.exec(line);
	if (!match) return null;

	const [, symbol, body, blockLink = ""] = match;
	const fieldStart = body.search(FIELD);
	const task: Partial<TasksPluginTask> = {
		originalMarkdown: line,
		status: {
			symbol,
			name: symbol === "x" ? "Done" : "Todo",
			type: symbol === "x" ? "DONE" : "TODO",
			nextStatusSymbol: symbol === "x" ? " " : "x",
		},
		description: fieldStart === -1 ? body : body.slice(0, fieldStart),
		id: /🆔 (\S+)/u.exec(body)?.[1] ?? "",
		blockLink,
	};
	for (const [symbolOfDate, field] of Object.entries(DATE_FIELDS)) {
		const date = new RegExp(`${symbolOfDate} (\\d{4}-\\d{2}-\\d{2})`, "u").exec(body)?.[1];
		if (date) task[field] = fakeDate(date);
	}
	return task;
}
