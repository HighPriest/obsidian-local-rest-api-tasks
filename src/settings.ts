import { z } from "zod";

export interface ExtensionSettings {
	/** Heading that tasks created in a daily note go under when the request names none. */
	dailyNoteHeading: string;
}

export const DEFAULT_SETTINGS: ExtensionSettings = { dailyNoteHeading: "Tasks" };

const settingsSchema = z.object({
	dailyNoteHeading: z.string().trim().min(1).catch(DEFAULT_SETTINGS.dailyNoteHeading),
});

/** Reads saved settings, falling back to the defaults for anything missing or invalid. */
export function parseSettings(saved: unknown): ExtensionSettings {
	const settings = settingsSchema.safeParse(saved ?? {});
	return settings.success ? settings.data : { ...DEFAULT_SETTINGS };
}
