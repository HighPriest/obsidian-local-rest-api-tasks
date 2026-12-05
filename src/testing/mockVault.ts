import type { App } from "obsidian";

type NoteWriteListener = (path: string, content: string) => void;

interface MockVault {
	addNote(path: string, content: string): void;
	readNote(path: string): string | undefined;
	onNoteWrite(listener: NoteWriteListener): void;
}

function mockVault(app: App): MockVault {
	return app.vault as unknown as MockVault;
}

export function addNote(app: App, path: string, content = ""): void {
	mockVault(app).addNote(path, content);
}

export function readNote(app: App, path: string): string | undefined {
	return mockVault(app).readNote(path);
}

export function onNoteWrite(app: App, listener: NoteWriteListener): void {
	mockVault(app).onNoteWrite(listener);
}
