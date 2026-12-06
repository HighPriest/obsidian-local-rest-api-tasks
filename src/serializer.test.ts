import {
	NEW_TASK_LAYOUT,
	readStatusSymbol,
	readTaskLineLayout,
	serializeTaskLine,
	type TaskLineFields,
	taskLineFieldsOf,
} from "./serializer";
import { toTaskDto } from "./taskDto";
import { fakeDate, makeTask } from "./testing/fakeTasksPlugin";
import type { TasksPluginTask } from "./tasksSource";

function roundTrip(raw: string, task: Partial<TasksPluginTask>): string {
	const dto = toTaskDto(makeTask({ originalMarkdown: raw, ...task }));
	const layout = readTaskLineLayout(raw);
	if (!layout) throw new Error(`Not a task line: ${raw}`);
	return serializeTaskLine(taskLineFieldsOf(dto), layout);
}

function status(symbol: string): TasksPluginTask["status"] {
	return { symbol, name: symbol, type: "TODO", nextStatusSymbol: " " };
}

const NEW_TASK: TaskLineFields = {
	status: " ",
	description: "Buy milk",
	priority: "none",
	recurrence: null,
	onCompletion: null,
	taskId: null,
	dependsOn: [],
	dates: { due: null, scheduled: null, start: null, created: null, done: null, cancelled: null },
	blockLink: null,
};

describe("serializeTaskLine", () => {
	test.each<[string, Partial<TasksPluginTask>]>([
		[
			"- [x] Pay the bill ✅ 2026-11-03",
			{ status: status("x"), description: "Pay the bill", doneDate: fakeDate("2026-11-03") },
		],
		[
			"\t\t- [x] Renew insurance 🔁 every year 🛫 2026-10-01 📅 2026-10-15 ✅ 2026-10-14",
			{
				status: status("x"),
				description: "Renew insurance",
				recurrence: { toText: () => "every year" },
				startDate: fakeDate("2026-10-01"),
				dueDate: fakeDate("2026-10-15"),
				doneDate: fakeDate("2026-10-14"),
			},
		],
		[
			"\t\t- [x] Pay rent 🔁 every month on the 17th 📅 2026-11-17 ✅ 2026-11-16",
			{
				status: status("x"),
				description: "Pay rent",
				recurrence: { toText: () => "every month on the 17th" },
				dueDate: fakeDate("2026-11-17"),
				doneDate: fakeDate("2026-11-16"),
			},
		],
		[
			"- [-] Old idea ➕ 2026-09-01",
			{ status: status("-"), description: "Old idea", createdDate: fakeDate("2026-09-01") },
		],
		[
			"\t- [ ] Plan trip 🛫 2026-12-20",
			{ description: "Plan trip", startDate: fakeDate("2026-12-20") },
		],
		[
			"- [ ] Write report #work 🆔 rep1 ⛔ a1,b2 ⏫ 🔁 every week 🏁 delete ➕ 2026-12-01 " +
				"🛫 2026-12-02 ⏳ 2026-12-03 📅 2026-12-04 ❌ 2026-12-05 ✅ 2026-12-06 ^blk1",
			{
				description: "Write report #work",
				id: "rep1",
				dependsOn: ["a1", "b2"],
				priority: "1",
				recurrence: { toText: () => "every week" },
				onCompletion: "delete",
				createdDate: fakeDate("2026-12-01"),
				startDate: fakeDate("2026-12-02"),
				scheduledDate: fakeDate("2026-12-03"),
				dueDate: fakeDate("2026-12-04"),
				cancelledDate: fakeDate("2026-12-05"),
				doneDate: fakeDate("2026-12-06"),
				blockLink: " ^blk1",
			},
		],
		["1. [ ] Numbered", { description: "Numbered" }],
		["> * [ ] Quoted 🔺", { description: "Quoted", priority: "0" }],
		["- [ ] Hard break  ", { description: "Hard break" }],
	])("round-trips %j", (raw, task) => {
		expect(roundTrip(raw, task)).toBe(raw);
	});

	test.each([
		["highest", "🔺"],
		["high", "⏫"],
		["medium", "🔼"],
		["low", "🔽"],
		["lowest", "⏬"],
	] as const)("writes %s priority as %s", (priority, symbol) => {
		expect(serializeTaskLine({ ...NEW_TASK, priority }, NEW_TASK_LAYOUT)).toBe(
			`- [ ] Buy milk ${symbol}`,
		);
	});

	test("writes a new task with no fields as a plain checkbox line", () => {
		expect(serializeTaskLine(NEW_TASK, NEW_TASK_LAYOUT)).toBe("- [ ] Buy milk");
	});
});

describe("readTaskLineLayout", () => {
	test.each([
		["\t- [ ] x", { indentation: "\t", listMarker: "-", hardBreak: "" }],
		["  12) [x] x   ", { indentation: "  ", listMarker: "12)", hardBreak: "   " }],
		["> > + [/] x", { indentation: "> > ", listMarker: "+", hardBreak: "" }],
	])("reads the layout of %j", (line, layout) => {
		expect(readTaskLineLayout(line)).toEqual(layout);
	});

	test.each(["# Heading", "- plain item", "- [] x", "text - [ ] x"])(
		"returns null for the non-task line %j",
		(line) => {
			expect(readTaskLineLayout(line)).toBeNull();
		},
	);
});

describe("readStatusSymbol", () => {
	test("reads the status symbol of a task line", () => {
		expect(readStatusSymbol("\t- [/] Started")).toBe("/");
	});

	test("returns null for a non-task line", () => {
		expect(readStatusSymbol("Just text")).toBeNull();
	});
});
