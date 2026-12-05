import { App } from "obsidian";
import type { McpToolDefinition, McpToolResult } from "obsidian-local-rest-api";

import { LIST_TASKS_TOOL, GET_TASK_TOOL, LIST_STATUSES_TOOL, registerMcp } from "./mcp";
import { encodeTaskId } from "./taskId";
import { TasksSource, type TasksPluginTask } from "./tasksSource";
import { FakeHost } from "./testing/fakeHost";
import { fakeDate, FakeTasksPlugin, makeTask } from "./testing/fakeTasksPlugin";
import { addNote } from "./testing/mockVault";

interface TestSetup {
	host: FakeHost;
	tasksPlugin: FakeTasksPlugin;
}

function setUp(tasks: TasksPluginTask[] = []): TestSetup {
	const app = new App();
	addNote(app, "Inbox.md");
	const tasksPlugin = new FakeTasksPlugin();
	tasksPlugin.tasks = tasks;
	tasksPlugin.install(app);

	const host = new FakeHost(app);
	registerMcp(host.api, { app, tasksSource: new TasksSource(app), today: () => "2026-12-05" });
	return { host, tasksPlugin };
}

function findTool(host: FakeHost, name: string): McpToolDefinition {
	const tool = host.tools.find((candidate) => candidate.name === name);
	if (!tool) throw new Error(`Tool ${name} is not registered.`);
	return tool;
}

async function callTool(
	host: FakeHost,
	name: string,
	args: Record<string, unknown> = {},
): Promise<{ result: McpToolResult; body: unknown }> {
	const result = await findTool(host, name).callback(args);
	const [content] = result.content;
	const body = content.type === "text" && !result.isError ? JSON.parse(content.text) : undefined;
	return { result, body };
}

function errorText(result: McpToolResult): string {
	const [content] = result.content;
	return content.type === "text" ? content.text : "";
}

function taskAt(lineNumber: number, overrides: Partial<TasksPluginTask> = {}): TasksPluginTask {
	return makeTask({
		taskLocation: { path: "Inbox.md", lineNumber, precedingHeader: null },
		originalMarkdown: `- [ ] Task on line ${lineNumber + 1}`,
		...overrides,
	});
}

describe("registerMcp", () => {
	test("registers three read-only tools", () => {
		const { host } = setUp();

		expect(host.tools.map((tool) => tool.name)).toEqual([
			LIST_TASKS_TOOL,
			GET_TASK_TOOL,
			LIST_STATUSES_TOOL,
		]);
		for (const tool of host.tools) {
			expect(tool.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false });
		}
	});
});

describe("tasks_list", () => {
	test("applies typed arguments the way the REST query parameters do", async () => {
		const dueYesterday = taskAt(0, { dueDate: fakeDate("2026-12-04"), priority: "1" });
		const dueLater = taskAt(1, { dueDate: fakeDate("2026-12-20"), priority: "1" });
		const lowPriority = taskAt(2, { dueDate: fakeDate("2026-12-01"), priority: "4" });
		const { host } = setUp([dueYesterday, dueLater, lowPriority]);

		const { result, body } = await callTool(host, LIST_TASKS_TOOL, {
			priority: ["high", "highest"],
			overdue: true,
			status: ["todo"],
			limit: 10,
		});

		expect(result.isError).toBeUndefined();
		expect(body).toMatchObject({ total: 1, limit: 10, tasks: [{ line: 1 }] });
	});

	test("reports invalid arguments as a tool error", async () => {
		const { host } = setUp();

		const { result } = await callTool(host, LIST_TASKS_TOOL, { dueBefore: "tomorrow" });

		expect(result.isError).toBe(true);
		expect(errorText(result)).toMatch(/^invalid_query: /);
	});

	test("reports a cold Tasks cache as a tool error", async () => {
		const { host, tasksPlugin } = setUp();
		tasksPlugin.cacheState = "Cold";

		const { result } = await callTool(host, LIST_TASKS_TOOL);

		expect(result.isError).toBe(true);
		expect(errorText(result)).toMatch(/^tasks_cache_cold: /);
	});
});

describe("tasks_get", () => {
	test("returns the task with its context", async () => {
		const { host } = setUp([taskAt(3)]);

		const { body } = await callTool(host, GET_TASK_TOOL, {
			id: encodeTaskId("Inbox.md", 4, "- [ ] Task on line 4"),
		});

		expect(body).toMatchObject({ line: 4, parentTask: null, childTasks: [] });
	});

	test("reports an unknown Tasks id as a tool error", async () => {
		const { host } = setUp([taskAt(0)]);

		const { result } = await callTool(host, GET_TASK_TOOL, { id: "missing" });

		expect(result.isError).toBe(true);
		expect(errorText(result)).toMatch(/^task_not_found: /);
	});
});

describe("tasks_statuses", () => {
	test("lists the configured statuses", async () => {
		const { host } = setUp();

		const { body } = await callTool(host, LIST_STATUSES_TOOL);

		expect(body).toEqual({
			statuses: [
				{ symbol: " ", name: "Todo", type: "TODO", nextSymbol: "x" },
				{ symbol: "x", name: "Done", type: "DONE", nextSymbol: " " },
			],
		});
	});
});
