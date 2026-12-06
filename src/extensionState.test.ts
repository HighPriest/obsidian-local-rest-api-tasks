import { App } from "obsidian";

import { readExtensionState, registerState } from "./extensionState";
import { FakeHost } from "./testing/fakeHost";
import { FakeTasksPlugin, makeTask } from "./testing/fakeTasksPlugin";
import { makeContext } from "./testing/testContext";

const VERSION = "1.2.3";

function setUp(): { app: App; host: FakeHost; tasksPlugin: FakeTasksPlugin } {
	const app = new App();
	const tasksPlugin = new FakeTasksPlugin();
	tasksPlugin.install(app);
	return { app, host: new FakeHost(app), tasksPlugin };
}

describe("registerState", () => {
	test("publishes the extension's state", async () => {
		const { app, host, tasksPlugin } = setUp();
		tasksPlugin.tasks = [makeTask(), makeTask()];

		registerState(host.api, makeContext(app), VERSION);

		expect(host.states).toHaveLength(1);
		expect(host.states[0].schema).toMatchObject({ type: "object" });
		expect(await host.states[0].read()).toEqual({
			version: VERSION,
			tasksPlugin: "warm",
			taskCount: 2,
		});
	});
});

describe("readExtensionState", () => {
	test("reports no task count while Tasks is still indexing", () => {
		const { app, tasksPlugin } = setUp();
		tasksPlugin.cacheState = "Cold";
		tasksPlugin.tasks = [makeTask()];

		expect(readExtensionState(makeContext(app).tasksSource, VERSION)).toEqual({
			version: VERSION,
			tasksPlugin: "cold",
			taskCount: null,
		});
	});

	test("reports when the Tasks plugin is not enabled", () => {
		const app = new App();

		expect(readExtensionState(makeContext(app).tasksSource, VERSION)).toEqual({
			version: VERSION,
			tasksPlugin: "unavailable",
			taskCount: null,
		});
	});
});
