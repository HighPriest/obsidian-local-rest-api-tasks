/**
 * A stand-in for the `obsidian` package, trimmed to what this plugin touches.
 *
 * Jest maps the `obsidian` specifier here (see `jest.config.js`), because the real
 * package ships only types.
 */

type Listener = (...data: unknown[]) => unknown;

export interface EventRef {
	event: string;
	callback: Listener;
}

export class Events {
	private listeners = new Map<string, Listener[]>();

	on(event: string, callback: Listener): EventRef {
		this.listeners.set(event, [...(this.listeners.get(event) ?? []), callback]);
		return { event, callback };
	}

	trigger(event: string, ...data: unknown[]): void {
		for (const listener of this.listeners.get(event) ?? []) {
			listener(...data);
		}
	}
}

export class Workspace extends Events {}

export class TFile {
	path: string;

	constructor(path: string) {
		this.path = path;
	}
}

export class Vault {
	files: TFile[] = [];

	getFiles(): TFile[] {
		return this.files;
	}

	addNote(path: string): void {
		this.files.push(new TFile(path));
	}

	getFileByPath(path: string): TFile | null {
		return this.files.find((file) => file.path === path) ?? null;
	}
}

export class App {
	vault = new Vault();
	workspace = new Workspace();
	plugins = {
		enabledPlugins: new Set<string>(),
		plugins: {} as Record<string, unknown>,
	};
}

export interface PluginManifest {
	id: string;
	name: string;
	version: string;
	minAppVersion: string;
	description: string;
	author: string;
}

export class Plugin {
	app: App;
	manifest: PluginManifest;

	constructor(app: App, manifest: PluginManifest) {
		this.app = app;
		this.manifest = manifest;
	}

	registerEvent(_eventRef: EventRef): void {}
}

export class Notice {
	static shownMessages: string[] = [];

	constructor(message: string) {
		Notice.shownMessages.push(message);
	}
}
