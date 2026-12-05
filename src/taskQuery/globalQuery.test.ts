import { toTaskDto } from "../taskDto";
import { makeTask } from "../testing/fakeTasksPlugin";
import { isExcludedByGlobalQuery, parseGlobalQuery } from "./globalQuery";

function taskAt(path: string) {
	return toTaskDto(makeTask({ taskLocation: { path, lineNumber: 0, precedingHeader: null } }));
}

describe("parseGlobalQuery", () => {
	test("reads path exclusions and lists the lines it cannot apply", () => {
		const globalQuery = parseGlobalQuery(
			[
				"path does not include Templates/",
				"",
				"# a comment",
				"not done",
				"PATH DOES NOT INCLUDE Archive",
			].join("\n"),
		);

		expect(globalQuery).toEqual({
			excludedPathFragments: ["Templates/", "Archive"],
			ignoredLines: ["not done"],
		});
	});

	test("reads an empty global query as no filter", () => {
		expect(parseGlobalQuery("")).toEqual({ excludedPathFragments: [], ignoredLines: [] });
	});
});

describe("isExcludedByGlobalQuery", () => {
	const globalQuery = parseGlobalQuery("path does not include Archive");

	test("excludes a task whose path includes the fragment, regardless of case", () => {
		expect(isExcludedByGlobalQuery(taskAt("archive/Old.md"), globalQuery)).toBe(true);
	});

	test("keeps a task whose path does not include the fragment", () => {
		expect(isExcludedByGlobalQuery(taskAt("Projects/Live.md"), globalQuery)).toBe(false);
	});
});
