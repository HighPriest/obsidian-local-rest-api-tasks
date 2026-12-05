import type { App } from "obsidian";

interface MockVault {
	addNote(path: string): void;
}

export function addNote(app: App, path: string): void {
	(app.vault as unknown as MockVault).addNote(path);
}
