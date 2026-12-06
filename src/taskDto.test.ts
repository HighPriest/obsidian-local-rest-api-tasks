import { isOpenTask, TASK_FIELDS, toTaskDto } from "./taskDto";
import { encodeTaskId } from "./taskId";
import { fakeDate, makeTask } from "./testing/fakeTasksPlugin";

describe("toTaskDto", () => {
	test("maps every field of a fully populated task", () => {
		const raw =
			"  - [/] Write report #work ⏫ 🔁 every week 📅 2026-12-06 🆔 rep1 🏁 delete ^blk";
		const task = makeTask({
			status: {
				symbol: "/",
				name: "In Progress",
				type: "IN_PROGRESS",
				nextStatusSymbol: "x",
			},
			description: "Write report #work",
			tags: ["#work"],
			priority: "1",
			createdDate: fakeDate("2026-12-01"),
			startDate: fakeDate("2026-12-02"),
			scheduledDate: fakeDate("2026-12-03"),
			dueDate: fakeDate("2026-12-06"),
			doneDate: fakeDate("2026-12-07"),
			cancelledDate: fakeDate("2026-12-08"),
			recurrence: { toText: () => "every week" },
			onCompletion: "delete",
			dependsOn: ["abc"],
			id: "rep1",
			blockLink: " ^blk",
			urgency: 14.3,
			originalMarkdown: raw,
			taskLocation: { path: "Work/Reports.md", lineNumber: 4, precedingHeader: "This week" },
		});

		expect(toTaskDto(task)).toEqual({
			id: encodeTaskId("Work/Reports.md", 5, raw),
			path: "Work/Reports.md",
			line: 5,
			status: { symbol: "/", name: "In Progress", type: "IN_PROGRESS" },
			description: "Write report #work",
			tags: ["#work"],
			priority: "high",
			urgency: 14.3,
			dates: {
				due: "2026-12-06",
				scheduled: "2026-12-03",
				start: "2026-12-02",
				created: "2026-12-01",
				done: "2026-12-07",
				cancelled: "2026-12-08",
			},
			recurrence: "every week",
			onCompletion: "delete",
			taskId: "rep1",
			dependsOn: ["abc"],
			blockLink: "^blk",
			heading: "This week",
			raw,
		});
	});

	test("uses null for every field a plain task leaves empty", () => {
		const dto = toTaskDto(makeTask());

		expect(dto.dates).toEqual({
			due: null,
			scheduled: null,
			start: null,
			created: null,
			done: null,
			cancelled: null,
		});
		expect(dto).toMatchObject({
			recurrence: null,
			onCompletion: null,
			taskId: null,
			blockLink: null,
			heading: null,
			priority: "none",
		});
	});

	test("numbers lines from 1", () => {
		const taskLocation = { path: "a.md", lineNumber: 0, precedingHeader: null };

		expect(toTaskDto(makeTask({ taskLocation })).line).toBe(1);
	});

	test.each([
		["0", "highest"],
		["1", "high"],
		["2", "medium"],
		["3", "none"],
		["4", "low"],
		["5", "lowest"],
	])("names Tasks priority %s %s", (tasksPriority, priority) => {
		expect(toTaskDto(makeTask({ priority: tasksPriority })).priority).toBe(priority);
	});
});

describe("urgency", () => {
	test("is Tasks' own urgency score", () => {
		expect(toTaskDto(makeTask({ urgency: 10.285714 })).urgency).toBe(10.285714);
	});

	test("is null when the Tasks release has no urgency", () => {
		expect(toTaskDto(makeTask({ urgency: undefined })).urgency).toBeNull();
	});
});

describe("isOpenTask", () => {
	test.each([
		["TODO", true],
		["IN_PROGRESS", true],
		["ON_HOLD", true],
		["DONE", false],
		["CANCELLED", false],
		["NON_TASK", false],
	])("calls a %s task open: %s", (type, expected) => {
		const status = { symbol: "?", name: type, type, nextStatusSymbol: " " };

		expect(isOpenTask(toTaskDto(makeTask({ status })))).toBe(expected);
	});
});

describe("TASK_FIELDS", () => {
	test("names every field of the task JSON", () => {
		expect([...TASK_FIELDS].sort()).toEqual(Object.keys(toTaskDto(makeTask())).sort());
	});
});
