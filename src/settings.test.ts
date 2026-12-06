import { DEFAULT_SETTINGS, parseSettings } from "./settings";

describe("parseSettings", () => {
	test("reads saved settings", () => {
		expect(parseSettings({ dailyNoteHeading: "Todo" })).toEqual({ dailyNoteHeading: "Todo" });
	});

	test.each([
		["nothing saved yet", null],
		["a blank heading", { dailyNoteHeading: "  " }],
		["a heading that is not text", { dailyNoteHeading: 3 }],
		["data that is not an object", "Tasks"],
	])("falls back to the defaults for %s", (_description, saved) => {
		expect(parseSettings(saved)).toEqual(DEFAULT_SETTINGS);
	});
});
