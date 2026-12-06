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

export class SettingContainer {
	settings: Setting[] = [];

	empty(): void {
		this.settings = [];
	}
}

export abstract class PluginSettingTab {
	containerEl = new SettingContainer();

	constructor(
		public app: App,
		public plugin: Plugin,
	) {}

	abstract display(): void;
}

export class TextComponent {
	value = "";
	placeholder = "";
	changeHandler: ((value: string) => unknown) | undefined;

	setValue(value: string): this {
		this.value = value;
		return this;
	}

	setPlaceholder(placeholder: string): this {
		this.placeholder = placeholder;
		return this;
	}

	onChange(handler: (value: string) => unknown): this {
		this.changeHandler = handler;
		return this;
	}

	async type(value: string): Promise<void> {
		this.value = value;
		await this.changeHandler?.(value);
	}
}

export class Setting {
	name = "";
	description = "";
	text: TextComponent | undefined;

	constructor(container: SettingContainer) {
		container.settings.push(this);
	}

	setName(name: string): this {
		this.name = name;
		return this;
	}

	setDesc(description: string): this {
		this.description = description;
		return this;
	}

	addText(build: (text: TextComponent) => unknown): this {
		this.text = new TextComponent();
		build(this.text);
		return this;
	}
}

export class Notice {
	static shownMessages: string[] = [];

	constructor(message: string) {
		Notice.shownMessages.push(message);
	}
}
