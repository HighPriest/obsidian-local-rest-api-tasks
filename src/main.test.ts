import { App, Notice, type PluginManifest } from "obsidian";

import LocalRestApiTasksPlugin, { HOST_LOADED_EVENT } from "./main";
import { HEALTH_PATH } from "./routes";
import { FakeHost } from "./testing/fakeHost";

const MANIFEST: PluginManifest = {
	id: "local-rest-api-tasks",
	name: "Local REST API: Tasks",
	version: "0.1.0",
	minAppVersion: "1.13.1",
	description: "",
	author: "",
};

function shownNotices(): string[] {
	return (Notice as unknown as { shownMessages: string[] }).shownMessages;
}

function setUp(): { app: App; host: FakeHost; plugin: LocalRestApiTasksPlugin } {
	shownNotices().length = 0;
	const app = new App();
	return { app, host: new FakeHost(app), plugin: new LocalRestApiTasksPlugin(app, MANIFEST) };
}

describe("the plugin's lifecycle", () => {
	test("registers its routes when the host is already loaded", async () => {
		const { host, plugin } = setUp();
		host.install();

		await plugin.onload();

		expect(host.routePaths).toEqual([HEALTH_PATH]);
	});

	test("waits for the host when the host loads later", async () => {
		const { app, host, plugin } = setUp();

		await plugin.onload();
		expect(host.routePaths).toEqual([]);

		host.install();
		app.workspace.trigger(HOST_LOADED_EVENT);

		expect(host.routePaths).toEqual([HEALTH_PATH]);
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
		host.apiVersion = 2;
		host.install();

		await plugin.onload();

		expect(host.routePaths).toEqual([]);
		expect(shownNotices()).toEqual([
			expect.stringContaining("needs extension API version 3"),
		]);
	});
});
