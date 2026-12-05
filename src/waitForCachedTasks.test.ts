import { App } from "obsidian";

import { encodeTaskId } from "./taskId";
import { TasksSource } from "./tasksSource";
import { FakeTasksPlugin, makeTask } from "./testing/fakeTasksPlugin";
import { waitForCachedTasks, type WrittenLine } from "./waitForCachedTasks";

function setUp(): { plugin: FakeTasksPlugin; source: TasksSource } {
	const app = new App();
	const plugin = new FakeTasksPlugin();
	plugin.install(app);
	return { plugin, source: new TasksSource(app) };
}

function written(line: number, raw: string): WrittenLine {
	return { id: encodeTaskId("Inbox.md", line, raw), line, raw };
}

function cachedTask(lineNumber: number, originalMarkdown: string) {
	return makeTask({
		taskLocation: { path: "Inbox.md", lineNumber, precedingHeader: null },
		originalMarkdown,
	});
}

describe("waitForCachedTasks", () => {
	test("returns the written tasks once the cache holds them", async () => {
		const { plugin, source } = setUp();
		plugin.tasks = [cachedTask(0, "- [ ] Other"), cachedTask(2, "- [x] Done ✅ 2026-12-05")];

		const tasks = await waitForCachedTasks(source, "Inbox.md", [
			written(3, "- [x] Done ✅ 2026-12-05"),
		]);

		expect(tasks.map((task) => task.line)).toEqual([3]);
	});

	test("matches a cached line that still carries its carriage return", async () => {
		const { plugin, source } = setUp();
		plugin.tasks = [cachedTask(0, "- [x] Done\r")];

		const tasks = await waitForCachedTasks(source, "Inbox.md", [written(1, "- [x] Done")]);

		expect(tasks).toHaveLength(1);
	});

	test("waits for the cache to catch up", async () => {
		const { plugin, source } = setUp();
		setTimeout(() => {
			plugin.tasks = [cachedTask(0, "- [x] Done")];
		}, 20);

		const tasks = await waitForCachedTasks(source, "Inbox.md", [written(1, "- [x] Done")], {
			timeoutMs: 1000,
			intervalMs: 5,
		});

		expect(tasks).toHaveLength(1);
	});

	test("returns what it found when the cache does not catch up in time", async () => {
		const { source } = setUp();

		const tasks = await waitForCachedTasks(source, "Inbox.md", [written(1, "- [x] Done")], {
			timeoutMs: 20,
			intervalMs: 5,
		});

		expect(tasks).toEqual([]);
	});
});
