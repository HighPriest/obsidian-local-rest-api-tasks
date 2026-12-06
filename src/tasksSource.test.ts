import { App } from "obsidian";

import { TASKS_PLUGIN_ID, TasksSource, TasksUnavailableError } from "./tasksSource";
import { FakeTasksPlugin, makeTask } from "./testing/fakeTasksPlugin";

function setUp(): { app: App; plugin: FakeTasksPlugin; source: TasksSource } {
	const app = new App();
	const plugin = new FakeTasksPlugin();
	plugin.install(app);
	return { app, plugin, source: new TasksSource(app) };
}

describe("TasksSource.state", () => {
	test("is unavailable when the Tasks plugin is not loaded", () => {
		expect(new TasksSource(new App()).state()).toBe("unavailable");
	});

	test("is unavailable when the Tasks plugin lacks a member the adapter needs", () => {
		const app = new App();
		app.plugins.plugins[TASKS_PLUGIN_ID] = { getTasks: () => [], getState: () => "Warm" };

		expect(new TasksSource(app).state()).toBe("unavailable");
	});

	test.each([
		["Cold", "cold"],
		["Initializing", "cold"],
		["Warm", "warm"],
	])("maps cache state %s to %s", (cacheState, expected) => {
		const { plugin, source } = setUp();
		plugin.cacheState = cacheState;

		expect(source.state()).toBe(expected);
	});

	test("picks up a Tasks plugin that loads after the source was created", () => {
		const app = new App();
		const source = new TasksSource(app);

		new FakeTasksPlugin().install(app);

		expect(source.state()).toBe("warm");
	});
});

describe("TasksSource.tasks", () => {
	test("returns the Tasks plugin's cached tasks", () => {
		const { plugin, source } = setUp();
		plugin.tasks = [makeTask()];

		expect(source.tasks()).toEqual(plugin.tasks);
	});

	test("throws TasksUnavailableError when the Tasks plugin is not loaded", () => {
		expect(() => new TasksSource(new App()).tasks()).toThrow(TasksUnavailableError);
	});
});

describe("TasksSource.statuses", () => {
	test("lists the core statuses, then the custom ones", async () => {
		const { plugin, source } = setUp();
		plugin.data = {
			statusSettings: {
				coreStatuses: [
					{
						symbol: " ",
						name: "Todo",
						nextStatusSymbol: "/",
						availableAsCommand: true,
						type: "TODO",
					},
				],
				customStatuses: [
					{
						symbol: "-",
						name: "Cancelled",
						nextStatusSymbol: " ",
						availableAsCommand: true,
						type: "CANCELLED",
					},
				],
			},
		};

		expect(await source.statuses()).toEqual([
			{ symbol: " ", name: "Todo", type: "TODO", nextSymbol: "/" },
			{ symbol: "-", name: "Cancelled", type: "CANCELLED", nextSymbol: " " },
		]);
	});

	test("falls back to Todo and Done when the settings hold no statuses", async () => {
		const { source } = setUp();

		expect(await source.statuses()).toEqual([
			{ symbol: " ", name: "Todo", type: "TODO", nextSymbol: "x" },
			{ symbol: "x", name: "Done", type: "DONE", nextSymbol: " " },
		]);
	});
});

describe("TasksSource.newTaskSettings", () => {
	test("reads the global filter and whether Tasks sets created dates", async () => {
		const { plugin, source } = setUp();
		plugin.data = { globalFilter: "#task", setCreatedDate: true, removeGlobalFilter: true };

		expect(await source.newTaskSettings()).toEqual({
			globalFilter: "#task",
			setCreatedDate: true,
		});
	});

	test.each([
		["no settings saved", {}],
		["settings of the wrong type", { globalFilter: 1, setCreatedDate: "yes" }],
		["data that is not an object", null],
	])("falls back to no filter and no created date for %s", async (_description, data) => {
		const { plugin, source } = setUp();
		plugin.data = data;

		expect(await source.newTaskSettings()).toEqual({ globalFilter: "", setCreatedDate: false });
	});
});

describe("TasksSource.toggle", () => {
	test("returns the line text the Tasks plugin produces", () => {
		const { plugin, source } = setUp();
		plugin.toggleResult = "- [x] Buy milk ✅ 2026-12-05";

		expect(source.toggle("- [ ] Buy milk", "Inbox.md")).toBe("- [x] Buy milk ✅ 2026-12-05");
		expect(plugin.toggleCalls).toEqual([{ lineText: "- [ ] Buy milk", path: "Inbox.md" }]);
	});
});
