// Obsidian runs in a browser window; the code calls window.setTimeout for popout window support.
Object.assign(globalThis, { window: globalThis });
