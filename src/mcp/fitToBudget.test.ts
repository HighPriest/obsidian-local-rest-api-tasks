import type { TaskDetailDto } from "../readTasks";
import { toTaskDto } from "../taskDto";
import type { TaskSelection } from "../taskQuery";
import { makeTask } from "../testing/fakeTasksPlugin";
import { fitDetailToBudget, fitSelectionToBudget } from "./fitToBudget";
import { toToolText } from "./toolParts";

function taskAt(lineNumber: number) {
	return toTaskDto(
		makeTask({ taskLocation: { path: "Inbox.md", lineNumber, precedingHeader: null } }),
	);
}

function selectionOf(taskCount: number, offset = 0): TaskSelection {
	const tasks = Array.from({ length: taskCount }, (_, index) => taskAt(offset + index));
	return {
		total: offset + taskCount,
		offset,
		limit: taskCount,
		nextOffset: null,
		truncated: false,
		tasks,
		ignoredGlobalQuery: [],
	};
}

function detailWithChildren(childCount: number, blockingCount = 0): TaskDetailDto {
	const childTasks = Array.from({ length: childCount }, (_, index) => taskAt(index + 1));
	const blocking = Array.from({ length: blockingCount }, (_, index) => taskAt(index + 100));
	return {
		...taskAt(0),
		parentTask: null,
		childTasks,
		blockedBy: [],
		blocking,
		missingDependencies: [],
		truncated: false,
	};
}

describe("fitSelectionToBudget", () => {
	test("returns a selection that fits unchanged", () => {
		const selection = selectionOf(3);

		expect(fitSelectionToBudget(selection, 100_000)).toBe(selection);
	});

	test("keeps the whole tasks that fit and points nextOffset at the first left out", () => {
		const selection = selectionOf(50, 10);
		const budget = toToolText(selectionOf(20)).length;

		const fitted = fitSelectionToBudget(selection, budget);

		expect(toToolText(fitted).length).toBeLessThanOrEqual(budget);
		expect(fitted.tasks.length).toBeGreaterThan(10);
		expect(fitted.tasks).toEqual(selection.tasks.slice(0, fitted.tasks.length));
		expect(fitted).toMatchObject({ truncated: true, nextOffset: 10 + fitted.tasks.length });
	});

	test("always returns at least one task", () => {
		const fitted = fitSelectionToBudget(selectionOf(5), 10);

		expect(fitted.tasks).toHaveLength(1);
		expect(fitted).toMatchObject({ truncated: true, nextOffset: 1 });
	});
});

describe("fitDetailToBudget", () => {
	test("returns a task that fits unchanged", () => {
		const detail = detailWithChildren(2);

		expect(fitDetailToBudget(detail, 100_000)).toBe(detail);
	});

	test("cuts child tasks from the end until the task fits", () => {
		const detail = detailWithChildren(40);
		const budget = toToolText(detailWithChildren(10)).length;

		const fitted = fitDetailToBudget(detail, budget);

		expect(toToolText(fitted).length).toBeLessThanOrEqual(budget);
		expect(fitted.childTasks).toEqual(detail.childTasks.slice(0, fitted.childTasks.length));
		expect(fitted.truncated).toBe(true);
	});

	test("cuts the tasks waiting on it as well", () => {
		const detail = detailWithChildren(2, 60);
		const budget = toToolText(detailWithChildren(2, 10)).length;

		const fitted = fitDetailToBudget(detail, budget);

		expect(toToolText(fitted).length).toBeLessThanOrEqual(budget);
		expect(fitted.blocking.length).toBeLessThan(60);
		expect(fitted.childTasks).toHaveLength(2);
		expect(fitted.truncated).toBe(true);
	});

	test("drops every child task if even one does not fit", () => {
		const fitted = fitDetailToBudget(detailWithChildren(3), 10);

		expect(fitted).toMatchObject({ childTasks: [], truncated: true });
	});
});
