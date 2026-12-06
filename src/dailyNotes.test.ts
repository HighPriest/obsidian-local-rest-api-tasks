import { App } from "obsidian";

import { dailyNotePath } from "./dailyNotes";
import { setDailyNotesOptions } from "./testing/dailyNotesSettings";

describe("dailyNotePath", () => {
	test("uses the folder and format from the Daily Notes settings", () => {
		const app = new App();
		setDailyNotesOptions(app, { folder: "Journal", format: "YYYY-MM-DD" });

		expect(dailyNotePath(app, "2026-12-06")).toBe("Journal/2026-12-06.md");
	});

	test("supports formats that make subfolders", () => {
		const app = new App();
		setDailyNotesOptions(app, { folder: "/Journal/", format: "YYYY/MM/DD-ddd" });

		expect(dailyNotePath(app, "2026-12-06")).toBe("Journal/2026/12/06-Sun.md");
	});

	test("falls back to Obsidian's defaults when the settings are empty", () => {
		const app = new App();
		setDailyNotesOptions(app, { folder: "", format: "" });

		expect(dailyNotePath(app, "2026-12-06")).toBe("2026-12-06.md");
	});

	test("falls back to Obsidian's defaults without the Daily Notes plugin", () => {
		expect(dailyNotePath(new App(), "2026-12-06")).toBe("2026-12-06.md");
	});
});
