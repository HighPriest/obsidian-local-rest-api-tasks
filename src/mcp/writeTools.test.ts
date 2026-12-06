import { encodeTaskId } from "../taskId";
import { callTool, toolError } from "../testing/mcpTools";
import { readNote } from "../testing/mockVault";
import { setUpWritableVault } from "../testing/writableVault";
import {
	BATCH_TASKS_TOOL,
	CREATE_TASK_TOOL,
	DELETE_TASK_TOOL,
	GET_TASK_TOOL,
	LIST_STATUSES_TOOL,
	LIST_TASKS_TOOL,
	MOVE_TASK_TOOL,
	SUMMARIZE_TASKS_TOOL,
	TOGGLE_TASK_TOOL,
	UPDATE_TASK_TOOL,
} from ".";

describe("registerMcp", () => {
	test("registers the read and write tools", () => {
		const { host } = setUpWritableVault({});

		expect(host.tools.map((tool) => tool.name)).toEqual([
			LIST_TASKS_TOOL,
			SUMMARIZE_TASKS_TOOL,
			GET_TASK_TOOL,
			LIST_STATUSES_TOOL,
			CREATE_TASK_TOOL,
			UPDATE_TASK_TOOL,
			TOGGLE_TASK_TOOL,
			MOVE_TASK_TOOL,
			DELETE_TASK_TOOL,
			BATCH_TASKS_TOOL,
		]);
	});

	test.each([
		[CREATE_TASK_TOOL, false],
		[UPDATE_TASK_TOOL, false],
		[TOGGLE_TASK_TOOL, false],
		[MOVE_TASK_TOOL, false],
		[DELETE_TASK_TOOL, true],
		[BATCH_TASKS_TOOL, true],
	])("marks %s as a write tool with destructiveHint %s", (name, destructive) => {
		const { host } = setUpWritableVault({});

		const tool = host.tools.find((candidate) => candidate.name === name);

		expect(tool?.annotations).toEqual({
			readOnlyHint: false,
			destructiveHint: destructive,
			idempotentHint: false,
			openWorldHint: false,
		});
	});
});

describe("task_create", () => {
	test("adds the task and returns the written line", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "## Tasks\n" });

		const { body } = await callTool(host, CREATE_TASK_TOOL, {
			path: "Inbox.md",
			heading: "Tasks",
			description: "Buy milk",
			tags: ["errand"],
			dates: { due: "2026-12-10" },
		});

		const raw = "- [ ] Buy milk #errand 📅 2026-12-10";
		expect(readNote(app, "Inbox.md")).toBe(`## Tasks\n${raw}\n`);
		expect(body).toMatchObject({
			written: [{ id: encodeTaskId("Inbox.md", 2, raw), line: 2 }],
		});
	});

	test("reports invalid arguments as a tool error", async () => {
		const { host } = setUpWritableVault({ "Inbox.md": "" });

		const { result } = await callTool(host, CREATE_TASK_TOOL, {
			path: "Inbox.md",
			dailyNote: "2026-12-06",
			description: "x",
		});

		expect(result.isError).toBe(true);
		expect(toolError(result)).toEqual({
			message: "Give either path or dailyNote, not both.",
			errorCode: 40032,
		});
	});
});

describe("task_update", () => {
	test("changes the given fields of the task", async () => {
		const line = "- [ ] Buy milk 📅 2026-12-10";
		const { app, host } = setUpWritableVault({ "Inbox.md": line });

		const { result } = await callTool(host, UPDATE_TASK_TOOL, {
			id: encodeTaskId("Inbox.md", 1, line),
			priority: "high",
			dates: { due: null },
		});

		expect(result.isError).toBeUndefined();
		expect(readNote(app, "Inbox.md")).toBe("- [ ] Buy milk ⏫");
	});

	test("reports a stale id as a tool error", async () => {
		const { host } = setUpWritableVault({ "Inbox.md": "- [x] Buy milk" });

		const { result } = await callTool(host, UPDATE_TASK_TOOL, {
			id: encodeTaskId("Inbox.md", 1, "- [ ] Buy milk"),
			description: "Buy bread",
		});

		expect(toolError(result)).toEqual({
			message: expect.stringMatching(/changed since its id was issued/),
			errorCode: 40930,
		});
	});
});

describe("task_toggle", () => {
	test("toggles the task through Tasks", async () => {
		const { app, host, tasksPlugin } = setUpWritableVault({
			"Inbox.md": "- [ ] Report 🆔 rep1",
		});
		tasksPlugin.toggleResult = "- [x] Report 🆔 rep1 ✅ 2026-12-05";

		const { body } = await callTool(host, TOGGLE_TASK_TOOL, { id: "rep1" });

		expect(readNote(app, "Inbox.md")).toBe(tasksPlugin.toggleResult);
		expect(body).toMatchObject({ written: [{ line: 1, raw: tasksPlugin.toggleResult }] });
	});
});

describe("task_move", () => {
	test("moves the task under a heading of another note", async () => {
		const { app, host } = setUpWritableVault({
			"Inbox.md": "- [ ] Buy milk\n",
			"Home.md": "## Errands\n",
		});

		const { body } = await callTool(host, MOVE_TASK_TOOL, {
			id: encodeTaskId("Inbox.md", 1, "- [ ] Buy milk"),
			path: "Home.md",
			heading: "Errands",
		});

		expect(readNote(app, "Home.md")).toBe("## Errands\n- [ ] Buy milk\n");
		expect(readNote(app, "Inbox.md")).toBe("");
		expect(body).toMatchObject({
			written: [{ id: encodeTaskId("Home.md", 2, "- [ ] Buy milk"), line: 2 }],
		});
	});
});

describe("task_batch", () => {
	test("runs the operations and answers a result for each", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "- [ ] a\n" });

		const { body } = await callTool(host, BATCH_TASKS_TOOL, {
			operations: [
				{ op: "create", path: "Inbox.md", description: "b" },
				{ op: "delete", id: encodeTaskId("Inbox.md", 1, "- [ ] a"), cascade: false },
			],
		});

		expect(readNote(app, "Inbox.md")).toBe("- [ ] b\n");
		expect(body).toMatchObject({
			results: [
				{ index: 0, ok: true, written: [{ id: encodeTaskId("Inbox.md", 1, "- [ ] b") }] },
				{ index: 1, ok: true, deleted: [{ line: 1, raw: "- [ ] a" }] },
			],
		});
	});
});

describe("task_delete", () => {
	const note = "- [ ] Plan trip\n\t- [ ] Book train\n";
	const id = encodeTaskId("Inbox.md", 1, "- [ ] Plan trip");

	test("refuses a task with nested lines without cascade", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": note });

		const { result } = await callTool(host, DELETE_TASK_TOOL, { id });

		expect(toolError(result)).toEqual({
			message: expect.stringMatching(/^The task has 1 nested line/),
			errorCode: 40933,
		});
		expect(readNote(app, "Inbox.md")).toBe(note);
	});

	test("deletes the nested lines too with cascade", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": note });

		const { body } = await callTool(host, DELETE_TASK_TOOL, { id, cascade: true });

		expect(body).toEqual({
			deleted: [
				{ line: 1, raw: "- [ ] Plan trip" },
				{ line: 2, raw: "\t- [ ] Book train" },
			],
		});
		expect(readNote(app, "Inbox.md")).toBe("");
	});
});
