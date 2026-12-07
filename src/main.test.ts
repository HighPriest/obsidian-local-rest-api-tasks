import { App, Notice, type PluginManifest, type PluginSettingTab } from "obsidian";

import LocalRestApiTasksPlugin, { HOST_LOADED_EVENT } from "./main";
import { LIST_TASKS_TOOL } from "./mcp";
import { TASKS_OPENAPI } from "./openApi";
import { TASKS_PATH } from "./routes";
import { FakeHost } from "./testing/fakeHost";

const MANIFEST: PluginManifest = {
	id: "local-rest-api-tasks",
	name: "Local REST API + Tasks",
	version: "0.1.0",
	minAppVersion: "1.13.1",
	description: "",
	author: "",
};

interface MockText {
	type(value: string): Promise<void>;
}

interface MockSettingContainer {
	settings: { name: string; text?: MockText }[];
}

interface MockPluginData {
	savedData: unknown;
	settingTabs: PluginSettingTab[];
}

function mockData(plugin: LocalRestApiTasksPlugin): MockPluginData {
	return plugin as unknown as MockPluginData;
}

function shownNotices(): string[] {
	return (Notice as unknown as { shownMessages: string[] }).shownMessages;
}

function settingText(tab: PluginSettingTab, name: string): MockText {
	const container = tab.containerEl as unknown as MockSettingContainer;
	const text = container.settings.find((setting) => setting.name === name)?.text;
	if (!text) throw new Error(`No text setting named ${name}.`);
	return text;
}

function setUp(): { app: App; host: FakeHost; plugin: LocalRestApiTasksPlugin } {
	shownNotices().length = 0;
	const app = new App();
	return { app, host: new FakeHost(app), plugin: new LocalRestApiTasksPlugin(app, MANIFEST) };
}

describe("the plugin's lifecycle", () => {
	test("registers its routes and MCP tools when the host is already loaded", async () => {
		const { host, plugin } = setUp();
		host.install();

		await plugin.onload();

		expect(host.routePaths).toContain(TASKS_PATH);
		expect(host.tools.map((tool) => tool.name)).toContain(LIST_TASKS_TOOL);
		expect(host.openApiDescriptions).toEqual([TASKS_OPENAPI]);
	});

	test("publishes its state with its manifest version", async () => {
		const { host, plugin } = setUp();
		host.install();

		await plugin.onload();

		expect(host.states).toHaveLength(1);
		expect(await host.states[0].read()).toMatchObject({ version: MANIFEST.version });
	});

	test("waits for the host when the host loads later", async () => {
		const { app, host, plugin } = setUp();

		await plugin.onload();
		expect(host.routePaths).toEqual([]);

		host.install();
		app.workspace.trigger(HOST_LOADED_EVENT);

		expect(host.routePaths).toContain(TASKS_PATH);
	});

	test("unregisters before registering again when the host reloads", async () => {
		const { app, host, plugin } = setUp();
		host.install();
		await plugin.onload();

		app.workspace.trigger(HOST_LOADED_EVENT);

		expect(host.unregisterCalls).toBe(1);
	});

	test("unregisters once when it is unloaded", async () => {
		const { host, plugin } = setUp();
		host.install();
		await plugin.onload();

		plugin.onunload();
		plugin.onunload();

		expect(host.unregisterCalls).toBe(1);
	});

	test("shows a notice instead of registering with a host that is too old", async () => {
		const { host, plugin } = setUp();
		host.apiVersion = 3;
		host.install();

		await plugin.onload();

		expect(host.routePaths).toEqual([]);
		expect(shownNotices()).toEqual([
			expect.stringMatching(
				/needs extension API version 4.*Update Local REST API to 5.4.0 or later/s,
			),
		]);
	});
});

describe("the plugin's settings", () => {
	test("loads its saved settings", async () => {
		const { plugin } = setUp();
		mockData(plugin).savedData = { dailyNoteHeading: "Todo" };

		await plugin.onload();

		expect(plugin.settings).toEqual({ dailyNoteHeading: "Todo" });
	});

	test("saves the daily note heading typed into its settings tab", async () => {
		const { plugin } = setUp();
		await plugin.onload();
		const [tab] = mockData(plugin).settingTabs;

		tab.display();
		await settingText(tab, "Daily note heading").type("  Next actions ");

		expect(plugin.settings.dailyNoteHeading).toBe("Next actions");
		expect(mockData(plugin).savedData).toEqual({ dailyNoteHeading: "Next actions" });
	});

	test("goes back to the default heading when the field is cleared", async () => {
		const { plugin } = setUp();
		mockData(plugin).savedData = { dailyNoteHeading: "Todo" };
		await plugin.onload();
		const [tab] = mockData(plugin).settingTabs;

		tab.display();
		await settingText(tab, "Daily note heading").type("");

		expect(plugin.settings.dailyNoteHeading).toBe("Tasks");
	});
});
