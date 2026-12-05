import { App } from "obsidian";
import request from "supertest";

import { registerRoutes } from "./routes";
import { encodeTaskId } from "./taskId";
import { TasksSource } from "./tasksSource";
import { API_KEY, FakeHost } from "./testing/fakeHost";
import { FakeTasksPlugin, makeTask } from "./testing/fakeTasksPlugin";
import { addNote, onNoteWrite, readNote } from "./testing/mockVault";

const TASK_LINE = /^\s*- \[.\] /;

interface TestSetup {
	app: App;
	host: FakeHost;
	tasksPlugin: FakeTasksPlugin;
}

function setUp(notes: Record<string, string>): TestSetup {
	const app = new App();
	const tasksPlugin = new FakeTasksPlugin();
	tasksPlugin.install(app);
	for (const [path, content] of Object.entries(notes)) {
		addNote(app, path, content);
		reindex(tasksPlugin, path, content);
	}
	onNoteWrite(app, (path, content) => reindex(tasksPlugin, path, content));

	const host = new FakeHost(app);
	registerRoutes(host.api, { app, tasksSource: new TasksSource(app), today: () => "2026-12-05" });
	return { app, host, tasksPlugin };
}

function reindex(tasksPlugin: FakeTasksPlugin, path: string, content: string): void {
	const otherNotesTasks = tasksPlugin.tasks.filter((task) => task.taskLocation.path !== path);
	const noteTasks = content.split("\n").flatMap((line, lineNumber) =>
		TASK_LINE.test(line)
			? [
					makeTask({
						originalMarkdown: line,
						id: /🆔 (\S+)/.exec(line)?.[1] ?? "",
						taskLocation: { path, lineNumber, precedingHeader: null },
					}),
				]
			: [],
	);
	tasksPlugin.tasks = [...otherNotesTasks, ...noteTasks];
}

function toggle(host: FakeHost, id: string): request.Test {
	return request(host.server)
		.post(`/tasks/${encodeURIComponent(id)}/toggle/`)
		.set("Authorization", `Bearer ${API_KEY}`);
}

describe("POST /tasks/{id}/toggle/", () => {
	test("writes the toggled line and returns the re-indexed task", async () => {
		const { app, host, tasksPlugin } = setUp({ "Inbox.md": "# Inbox\n- [ ] Buy milk\n" });
		tasksPlugin.toggleResult = "- [x] Buy milk ✅ 2026-12-05";

		const response = await toggle(host, encodeTaskId("Inbox.md", 2, "- [ ] Buy milk"));

		expect(response.status).toBe(200);
		expect(readNote(app, "Inbox.md")).toBe("# Inbox\n- [x] Buy milk ✅ 2026-12-05\n");
		expect(tasksPlugin.toggleCalls).toEqual([{ lineText: "- [ ] Buy milk", path: "Inbox.md" }]);
		expect(response.body.written).toEqual([
			{
				id: encodeTaskId("Inbox.md", 2, "- [x] Buy milk ✅ 2026-12-05"),
				line: 2,
				raw: "- [x] Buy milk ✅ 2026-12-05",
			},
		]);
		expect(response.body.tasks).toEqual([
			expect.objectContaining({ line: 2, raw: "- [x] Buy milk ✅ 2026-12-05" }),
		]);
	});

	test("writes both lines of a recurring task", async () => {
		const { app, host, tasksPlugin } = setUp({
			"Inbox.md": "- [ ] Water plants 🔁 every week\n",
		});
		tasksPlugin.toggleResult = [
			"- [ ] Water plants 🔁 every week 📅 2026-12-12",
			"- [x] Water plants 🔁 every week ✅ 2026-12-05",
		].join("\n");

		const response = await toggle(
			host,
			encodeTaskId("Inbox.md", 1, "- [ ] Water plants 🔁 every week"),
		);

		expect(readNote(app, "Inbox.md")).toBe(`${tasksPlugin.toggleResult}\n`);
		expect(response.body.written.map((line: { line: number }) => line.line)).toEqual([1, 2]);
		expect(response.body.tasks).toHaveLength(2);
	});

	test("removes the line when the task deletes itself on completion", async () => {
		const { app, host, tasksPlugin } = setUp({
			"Inbox.md": "- [ ] Once 🏁 delete\n- [ ] Keep\n",
		});
		tasksPlugin.toggleResult = "";

		const response = await toggle(host, encodeTaskId("Inbox.md", 1, "- [ ] Once 🏁 delete"));

		expect(readNote(app, "Inbox.md")).toBe("- [ ] Keep\n");
		expect(response.body).toEqual({ written: [], tasks: [] });
	});

	test("toggles a task found by its Tasks id", async () => {
		const { app, host, tasksPlugin } = setUp({ "Inbox.md": "- [ ] Report 🆔 rep1\n" });
		tasksPlugin.toggleResult = "- [x] Report 🆔 rep1";

		const response = await toggle(host, "rep1");

		expect(response.status).toBe(200);
		expect(readNote(app, "Inbox.md")).toBe("- [x] Report 🆔 rep1\n");
	});

	test("keeps the note's CRLF line breaks", async () => {
		const { app, host, tasksPlugin } = setUp({ "Inbox.md": "# Inbox\r\n- [ ] Buy milk\r\n" });
		tasksPlugin.toggleResult = "- [x] Buy milk";

		await toggle(host, encodeTaskId("Inbox.md", 2, "- [ ] Buy milk"));

		expect(readNote(app, "Inbox.md")).toBe("# Inbox\r\n- [x] Buy milk\r\n");
	});

	test("answers 409 and leaves the note alone when the task changed", async () => {
		const { app, host, tasksPlugin } = setUp({ "Inbox.md": "- [x] Buy milk\n" });
		tasksPlugin.toggleResult = "- [ ] Buy milk";

		const response = await toggle(host, encodeTaskId("Inbox.md", 1, "- [ ] Buy milk"));

		expect(response.status).toBe(409);
		expect(response.body.error).toBe("stale_task_id");
		expect(readNote(app, "Inbox.md")).toBe("- [x] Buy milk\n");
		expect(tasksPlugin.toggleCalls).toEqual([]);
	});

	test("answers 404 when the note does not exist", async () => {
		const { host } = setUp({});

		const response = await toggle(host, encodeTaskId("Gone.md", 1, "- [ ] x"));

		expect(response.status).toBe(404);
		expect(response.body.error).toBe("note_not_found");
	});
});
