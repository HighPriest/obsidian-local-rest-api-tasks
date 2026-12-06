import { App } from "obsidian";
import request from "supertest";

import { registerRoutes, STATUSES_PATH, SUMMARY_PATH, TASKS_PATH } from "./routes";
import { encodeTaskId } from "./taskId";
import type { TasksPluginTask } from "./tasksSource";
import { API_KEY, FakeHost } from "./testing/fakeHost";
import { FakeTasksPlugin, makeTask } from "./testing/fakeTasksPlugin";
import { addNote } from "./testing/mockVault";
import { makeContext, TODAY } from "./testing/testContext";

interface TestSetup {
	host: FakeHost;
	tasksPlugin: FakeTasksPlugin;
}

function setUp(tasks: TasksPluginTask[] = [], notePaths = ["Inbox.md"]): TestSetup {
	const app = new App();
	notePaths.forEach((path) => addNote(app, path));
	const tasksPlugin = new FakeTasksPlugin();
	tasksPlugin.tasks = tasks;
	tasksPlugin.install(app);

	const host = new FakeHost(app);
	registerRoutes(host.api, makeContext(app));
	return { host, tasksPlugin };
}

function get(host: FakeHost, path: string): request.Test {
	return request(host.server).get(path).set("Authorization", `Bearer ${API_KEY}`);
}

function taskAt(path: string, lineNumber: number, overrides: Partial<TasksPluginTask> = {}) {
	return makeTask({ taskLocation: { path, lineNumber, precedingHeader: null }, ...overrides });
}

function taskPath(id: string): string {
	return `/tasks/${encodeURIComponent(id)}/`;
}

describe("GET /tasks/", () => {
	test("lists tasks with paging details", async () => {
		const { host } = setUp([taskAt("Inbox.md", 2), taskAt("Inbox.md", 0)]);

		const response = await get(host, TASKS_PATH);

		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({
			total: 2,
			offset: 0,
			limit: 100,
			nextOffset: null,
			truncated: false,
			ignoredGlobalQuery: [],
		});
		expect(response.body.tasks.map((task: { line: number }) => task.line)).toEqual([1, 3]);
	});

	test("takes a repeated path parameter as several prefixes", async () => {
		const { host } = setUp(
			[taskAt("Work, Home/a.md", 0), taskAt("Archive/b.md", 0), taskAt("Inbox.md", 0)],
			["Work, Home/a.md", "Archive/b.md", "Inbox.md"],
		);

		const response = await get(host, `${TASKS_PATH}?path=Work%2C%20Home%2F&path=Archive%2F`);

		expect(response.status).toBe(200);
		expect(response.body.tasks.map((task: { path: string }) => task.path)).toEqual([
			"Archive/b.md",
			"Work, Home/a.md",
		]);
	});

	test("returns only the fields asked for, with the id", async () => {
		const { host } = setUp([taskAt("Inbox.md", 0)]);

		const response = await get(host, `${TASKS_PATH}?fields=line,description`);

		expect(response.body.tasks).toEqual([
			{ id: expect.any(String), line: 1, description: "Buy milk" },
		]);
	});

	test("applies the Tasks global query unless asked not to", async () => {
		const { host, tasksPlugin } = setUp([
			taskAt("Inbox.md", 0),
			taskAt("Templates/Daily.md", 0),
		]);
		tasksPlugin.data = { globalQuery: "path does not include Templates/" };

		const filtered = await get(host, TASKS_PATH);
		const unfiltered = await get(host, `${TASKS_PATH}?respectGlobalQuery=false`);

		expect(filtered.body.total).toBe(1);
		expect(unfiltered.body.total).toBe(2);
	});

	test("answers 400 for an invalid query", async () => {
		const { host } = setUp();

		const response = await get(host, `${TASKS_PATH}?dueBefore=next-week`);

		expect(response.status).toBe(400);
		expect(response.body).toEqual({ message: expect.any(String), errorCode: 40030 });
	});

	test("answers 503 with Retry-After while the Tasks cache is cold", async () => {
		const { host, tasksPlugin } = setUp();
		tasksPlugin.cacheState = "Cold";

		const response = await get(host, TASKS_PATH);

		expect(response.status).toBe(503);
		expect(response.headers["retry-after"]).toBe("5");
		expect(response.body.errorCode).toBe(50331);
	});

	test("answers 503 when the Tasks plugin is not loaded", async () => {
		const app = new App();
		const host = new FakeHost(app);
		registerRoutes(host.api, makeContext(app));

		const response = await get(host, TASKS_PATH);

		expect(response.status).toBe(503);
		expect(response.body.errorCode).toBe(50330);
	});

	test("requires the API key", async () => {
		const { host } = setUp();

		const response = await request(host.server).get(TASKS_PATH);

		expect(response.status).toBe(401);
	});
});

describe("GET /tasks/summary/", () => {
	test("counts the filtered tasks and groups them, and is not read as a task id", async () => {
		const { host } = setUp(
			[
				taskAt("Inbox.md", 0, { tags: ["#work"] }),
				taskAt("Inbox.md", 1, { tags: ["#work", "#home"] }),
				taskAt("Archive/Old.md", 0, { tags: ["#work"] }),
			],
			["Inbox.md", "Archive/Old.md"],
		);

		const response = await get(host, `${SUMMARY_PATH}?excludePath=Archive%2F&groupBy=tag`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual({
			total: 2,
			open: 2,
			overdue: 0,
			dueToday: 0,
			groups: [
				{ key: "#work", count: 2 },
				{ key: "#home", count: 1 },
			],
			truncated: false,
			ignoredGlobalQuery: [],
		});
	});

	test("answers 400 for a list-only parameter", async () => {
		const { host } = setUp();

		const response = await get(host, `${SUMMARY_PATH}?limit=5`);

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40030);
	});
});

describe("GET /tasks/statuses/", () => {
	test("lists the configured statuses, even while the cache is cold", async () => {
		const { host, tasksPlugin } = setUp();
		tasksPlugin.cacheState = "Cold";

		const response = await get(host, STATUSES_PATH);

		expect(response.status).toBe(200);
		expect(response.body.statuses).toContainEqual({
			symbol: " ",
			name: "Todo",
			type: "TODO",
			nextSymbol: "x",
		});
	});
});

describe("GET /tasks/{id}/", () => {
	test("returns the task with its parent and child tasks", async () => {
		const parent = taskAt("Inbox.md", 0, { originalMarkdown: "- [ ] Parent" });
		const child = taskAt("Inbox.md", 1, {
			originalMarkdown: "  - [ ] Child",
			findClosestParentTask: () => parent,
		});
		const grandchild = taskAt("Inbox.md", 2, { originalMarkdown: "    - [ ] Grandchild" });
		child.children = [grandchild, { isTask: false }];
		const { host } = setUp([parent, child, grandchild]);

		const response = await get(host, taskPath(encodeTaskId("Inbox.md", 2, "  - [ ] Child")));

		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({ line: 2, raw: "  - [ ] Child", truncated: false });
		expect(response.body.parentTask).toMatchObject({ line: 1, raw: "- [ ] Parent" });
		expect(response.body.childTasks).toEqual([expect.objectContaining({ line: 3 })]);
	});

	test("links the tasks it waits on and those waiting on it", async () => {
		const blocker = taskAt("Inbox.md", 0, { id: "blk", originalMarkdown: "- [ ] Blocker" });
		const middle = taskAt("Inbox.md", 1, {
			id: "mid",
			dependsOn: ["blk", "gone"],
			originalMarkdown: "- [ ] Middle",
		});
		const waiting = taskAt("Inbox.md", 2, {
			dependsOn: ["mid"],
			originalMarkdown: "- [ ] Last",
		});
		const { host } = setUp([blocker, middle, waiting]);

		const response = await get(host, taskPath("mid"));

		expect(response.body.blockedBy).toEqual([expect.objectContaining({ taskId: "blk" })]);
		expect(response.body.blocking).toEqual([expect.objectContaining({ line: 3 })]);
		expect(response.body.missingDependencies).toEqual(["gone"]);
	});

	test("finds a task by its Tasks id", async () => {
		const { host } = setUp([taskAt("Inbox.md", 4, { id: "abc123" })]);

		const response = await get(host, taskPath("abc123"));

		expect(response.status).toBe(200);
		expect(response.body).toMatchObject({ line: 5, taskId: "abc123" });
	});

	test("finds a task whose line moved but whose text is unchanged", async () => {
		const { host } = setUp([taskAt("Inbox.md", 7, { originalMarkdown: "- [ ] Moved" })]);

		const response = await get(host, taskPath(encodeTaskId("Inbox.md", 3, "- [ ] Moved")));

		expect(response.status).toBe(200);
		expect(response.body.line).toBe(8);
	});

	test("answers 409 when the task's text changed", async () => {
		const { host } = setUp([taskAt("Inbox.md", 0, { originalMarkdown: "- [x] Buy milk" })]);

		const response = await get(host, taskPath(encodeTaskId("Inbox.md", 1, "- [ ] Buy milk")));

		expect(response.status).toBe(409);
		expect(response.body.errorCode).toBe(40930);
	});

	test("answers 404 when the note no longer exists", async () => {
		const { host } = setUp([], []);

		const response = await get(host, taskPath(encodeTaskId("Gone.md", 1, "- [ ] x")));

		expect(response.status).toBe(404);
		expect(response.body.errorCode).toBe(40430);
	});

	test("answers 404 for an unknown Tasks id", async () => {
		const { host } = setUp([taskAt("Inbox.md", 0)]);

		const response = await get(host, taskPath("missing"));

		expect(response.status).toBe(404);
		expect(response.body.errorCode).toBe(40431);
	});

	test("answers 409 when two tasks share a Tasks id", async () => {
		const { host } = setUp([
			taskAt("Inbox.md", 0, { id: "dup" }),
			taskAt("Inbox.md", 1, { id: "dup" }),
		]);

		const response = await get(host, taskPath("dup"));

		expect(response.status).toBe(409);
		expect(response.body.errorCode).toBe(40931);
	});

	test("answers 400 for a malformed id", async () => {
		const { host } = setUp();

		const response = await get(host, taskPath("not a valid id"));

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40031);
	});
});

describe("GET /vault/{path}/tasks/", () => {
	test("lists the tasks of one note in line order", async () => {
		const { host } = setUp(
			[taskAt("Work/Q4 Plan.md", 9), taskAt("Inbox.md", 0), taskAt("Work/Q4 Plan.md", 2)],
			["Inbox.md", "Work/Q4 Plan.md"],
		);

		const response = await get(host, `/vault/${encodeURI("Work/Q4 Plan.md")}/tasks/`);

		expect(response.status).toBe(200);
		expect(response.body.path).toBe("Work/Q4 Plan.md");
		expect(response.body.tasks.map((task: { line: number }) => task.line)).toEqual([3, 10]);
	});

	test("returns only the fields asked for, with the id", async () => {
		const { host } = setUp([taskAt("Inbox.md", 0)]);

		const response = await get(host, "/vault/Inbox.md/tasks/?fields=raw");

		expect(response.status).toBe(200);
		expect(response.body.tasks).toEqual([{ id: expect.any(String), raw: "- [ ] Buy milk" }]);
	});

	test("answers 400 for an unknown field", async () => {
		const { host } = setUp([taskAt("Inbox.md", 0)]);

		const response = await get(host, "/vault/Inbox.md/tasks/?fields=colour");

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40030);
	});
});
