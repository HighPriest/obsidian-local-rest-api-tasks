import { countNestedLines, findInsertionIndex, outdentLines } from "./noteStructure";

describe("findInsertionIndex", () => {
	test("appends after the last line with content when no heading is given", () => {
		expect(findInsertionIndex(["# Note", "- [ ] a", "", ""], undefined)).toBe(2);
	});

	test("starts an empty note at its first line", () => {
		expect(findInsertionIndex([""], undefined)).toBe(0);
	});

	test("appends at the end of the heading's section, before its trailing blank lines", () => {
		const lines = ["# Day", "## Tasks", "- [ ] a", "", "## Notes", "text"];

		expect(findInsertionIndex(lines, "Tasks")).toBe(3);
	});

	test("appends to the heading's own text, before its first subheading", () => {
		const lines = ["# Tasks", "- [ ] a", "", "## Morning", "- [ ] b", "## Evening", "- [ ] c"];

		expect(findInsertionIndex(lines, "Tasks")).toBe(2);
	});

	test("writes right below a heading that starts with a subheading", () => {
		const lines = ["## Tasks", "### Work", "- [ ] a", "## Notes"];

		expect(findInsertionIndex(lines, "Tasks")).toBe(1);
	});

	test("writes right below a heading whose section is empty", () => {
		expect(findInsertionIndex(["## Tasks", "", "## Notes"], "Tasks")).toBe(1);
	});

	test("runs a section of the last heading to the end of the note", () => {
		expect(findInsertionIndex(["# Day", "## Tasks", "- [ ] a"], "Tasks")).toBe(3);
	});

	test.each(["tasks", "## Tasks", "  Tasks  "])("matches the heading given as %j", (heading) => {
		expect(findInsertionIndex(["## Tasks", "- [ ] a"], heading)).toBe(2);
	});

	test("matches a heading with closing hashes", () => {
		expect(findInsertionIndex(["## Tasks ##", "x"], "Tasks")).toBe(2);
	});

	test("ignores lines that look like headings in frontmatter and code blocks", () => {
		const lines = ["---", "# Tasks", "---", "```", "# Tasks", "```", "#Tasks", "## Tasks", "a"];

		expect(findInsertionIndex(lines, "Tasks")).toBe(9);
	});

	test("returns null when the heading is missing", () => {
		expect(findInsertionIndex(["## Notes", "text"], "Tasks")).toBeNull();
	});
});

describe("countNestedLines", () => {
	test("counts the more indented lines below a line", () => {
		const lines = ["- [ ] parent", "\t- [ ] child", "\t\t- grandchild", "- [ ] sibling"];

		expect(countNestedLines(lines, 0)).toBe(2);
	});

	test("includes blank lines between nested lines, but not trailing ones", () => {
		const lines = ["- [ ] parent", "    - [ ] child", "", "    more", "", "next"];

		expect(countNestedLines(lines, 0)).toBe(3);
	});

	test("is zero for a line with nothing nested", () => {
		expect(countNestedLines(["\t- [ ] a", "\t- [ ] b"], 0)).toBe(0);
	});

	test("treats a tab as four columns", () => {
		expect(countNestedLines(["    - [ ] a", "\t- [ ] b", "\t  - [ ] c"], 0)).toBe(0);
		expect(countNestedLines(["    - [ ] a", "\t  - [ ] c"], 0)).toBe(1);
	});
});

describe("outdentLines", () => {
	test("makes the first line top-level and keeps the depth of the lines below it", () => {
		const lines = ["\t\t- [ ] step", "\t\t\t- [ ] sub", "\t\t\t\tnote"];

		expect(outdentLines(lines)).toEqual(["- [ ] step", "\t- [ ] sub", "\t\tnote"]);
	});

	test("leaves a top-level block as it is", () => {
		const lines = ["- [ ] a", "    - [ ] b"];

		expect(outdentLines(lines)).toBe(lines);
	});

	test("keeps blank lines inside the block", () => {
		expect(outdentLines(["    - [ ] a", "", "        more"])).toEqual([
			"- [ ] a",
			"",
			"    more",
		]);
	});

	test("removes the first line's indent width, whatever mix of tabs and spaces makes it up", () => {
		expect(outdentLines(["\t- [ ] a", "    \t- [ ] b"])).toEqual(["- [ ] a", "\t- [ ] b"]);
	});

	test("never removes a tab wider than the indent left to remove", () => {
		expect(outdentLines(["  - [ ] a", "\t- [ ] b"])).toEqual(["- [ ] a", "\t- [ ] b"]);
	});
});
