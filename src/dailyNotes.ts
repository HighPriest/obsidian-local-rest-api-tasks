import { type App, moment } from "obsidian";
import { z } from "zod";

const DAILY_NOTES_PLUGIN_ID = "daily-notes";
const DEFAULT_DAILY_NOTE_FORMAT = "YYYY-MM-DD";

const dailyNotesPluginSchema = z.object({
	instance: z.object({
		options: z.object({ folder: z.string().optional(), format: z.string().optional() }),
	}),
});

// obsidian.d.ts types `moment` as a module namespace, which TypeScript does not treat as callable.
const parseMoment = moment as unknown as typeof import("moment");

/** The path of the daily note for a `YYYY-MM-DD` date, as the Daily Notes core plugin names it. */
export function dailyNotePath(app: App, date: string): string {
	const plugin = dailyNotesPluginSchema.safeParse(
		app.internalPlugins.getPluginById(DAILY_NOTES_PLUGIN_ID),
	);
	const { folder = "", format = "" } = plugin.success ? plugin.data.instance.options : {};

	const name = parseMoment(date, "YYYY-MM-DD", true).format(format || DEFAULT_DAILY_NOTE_FORMAT);
	const folderPath = folder.trim().replace(/^\/+|\/+$/g, "");
	return folderPath === "" ? `${name}.md` : `${folderPath}/${name}.md`;
}
