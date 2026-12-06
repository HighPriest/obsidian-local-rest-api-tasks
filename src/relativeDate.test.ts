import { isRelativeDate, resolveDate } from "./relativeDate";

const TODAY = "2026-12-05";

describe("resolveDate", () => {
	test.each([
		["today", "2026-12-05"],
		["Yesterday", "2026-12-04"],
		["TOMORROW", "2026-12-06"],
		["+3d", "2026-12-08"],
		["-1d", "2026-12-04"],
		["+2w", "2026-12-19"],
		["-1W", "2026-11-28"],
		["+30d", "2027-01-04"],
		["+0d", "2026-12-05"],
	])("resolves %s against 2026-12-05 to %s", (expression, expected) => {
		expect(resolveDate(expression, TODAY)).toBe(expected);
	});

	test("returns a YYYY-MM-DD date as it is", () => {
		expect(resolveDate("2026-01-31", TODAY)).toBe("2026-01-31");
	});
});

describe("isRelativeDate", () => {
	test.each(["today", "yesterday", "tomorrow", "+1d", "-12w"])("accepts %s", (expression) => {
		expect(isRelativeDate(expression)).toBe(true);
	});

	test.each(["2026-12-05", "3d", "+1m", "+d", "next week", "constructor", ""])(
		"rejects %s",
		(expression) => {
			expect(isRelativeDate(expression)).toBe(false);
		},
	);
});
