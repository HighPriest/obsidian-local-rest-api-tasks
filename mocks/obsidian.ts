/**
 * A stand-in for the `obsidian` package, trimmed to what this plugin touches.
 *
 * Jest maps the `obsidian` specifier here (see `jest.config.js`), because the real
 * package ships only types.
 */

export { default as moment } from "moment";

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

type NoteWriteListener = (path: string, content: string) => void;

export class Vault {
	private contents = new Map<TFile, string>();
	private writeListeners: NoteWriteListener[] = [];

	getFiles(): TFile[] {
		return [...this.contents.keys()];
	}

	getFileByPath(path: string): TFile | null {
		return this.getFiles().find((file) => file.path === path) ?? null;
	}

	async read(file: TFile): Promise<string> {
		return this.contents.get(file) ?? "";
	}

	async process(file: TFile, transform: (content: string) => string): Promise<string> {
		const content = transform(this.contents.get(file) ?? "");
		this.contents.set(file, content);
		this.writeListeners.forEach((listener) => listener(file.path, content));
		return content;
	}

	addNote(path: string, content: string): void {
		this.contents.set(new TFile(path), content);
	}

	readNote(path: string): string | undefined {
		const file = this.getFileByPath(path);
		return file ? this.contents.get(file) : undefined;
	}

	onNoteWrite(listener: NoteWriteListener): void {
		this.writeListeners.push(listener);
	}
}

export class InternalPlugins {
	plugins: Record<string, unknown> = {};

	getPluginById(id: string): unknown {
		return this.plugins[id] ?? null;
	}
}

export class App {
	vault = new Vault();
	workspace = new Workspace();
	plugins = {
		enabledPlugins: new Set<string>(),
		plugins: {} as Record<string, unknown>,
	};
	internalPlugins = new InternalPlugins();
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

	savedData: unknown = null;
	settingTabs: PluginSettingTab[] = [];

	registerEvent(_eventRef: EventRef): void {}

	async loadData(): Promise<unknown> {
		return this.savedData;
	}

	async saveData(data: unknown): Promise<void> {
		this.savedData = structuredClone(data);
	}

	addSettingTab(tab: PluginSettingTab): void {
		this.settingTabs.push(tab);
	}
}

export abstract class PluginSettingTab {
	constructor(
		public app: App,
		public plugin: Plugin,
	) {}

	getSettingDefinitions(): unknown[] {
		return [];
	}

	getControlValue(_key: string): unknown {
		return undefined;
	}

	setControlValue(_key: string, _value: unknown): void | Promise<void> {}
}

export class Notice {
	static shownMessages: string[] = [];

	constructor(message: string) {
		Notice.shownMessages.push(message);
	}
}
