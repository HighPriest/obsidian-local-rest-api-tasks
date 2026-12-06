import { indexDependencies, linkDependencies } from "./taskDependencies";
import { toTaskDto, type TaskDto } from "./taskDto";
import type { TasksPluginTask } from "./tasksSource";
import { makeTask } from "./testing/fakeTasksPlugin";

const DONE = { symbol: "x", name: "Done", type: "DONE", nextStatusSymbol: " " };

function taskAt(lineNumber: number, overrides: Partial<TasksPluginTask> = {}): TaskDto {
	return toTaskDto(
		makeTask({
			taskLocation: { path: "a.md", lineNumber, precedingHeader: null },
			...overrides,
		}),
	);
}

describe("indexDependencies", () => {
	const blocker = taskAt(0, { id: "blk" });
	const waiting = taskAt(1, { dependsOn: ["blk"] });
	const doneBlocker = taskAt(2, { id: "old", status: DONE });
	const waitingOnDone = taskAt(3, { dependsOn: ["old"] });
	const doneWaiting = taskAt(4, { dependsOn: ["blk"], status: DONE });
	const waitingOnNothing = taskAt(5, { dependsOn: ["gone"] });
	const dependencies = indexDependencies([
		blocker,
		waiting,
		doneBlocker,
		waitingOnDone,
		doneWaiting,
		waitingOnNothing,
	]);

	test("an open task waiting on an open task is blocked", () => {
		expect(dependencies.isBlocked(waiting)).toBe(true);
	});

	test.each([
		["waits on a done task", waitingOnDone],
		["is done itself", doneWaiting],
		["waits on a task that does not exist", waitingOnNothing],
		["waits on nothing", blocker],
	])("a task that %s is not blocked", (_description, task) => {
		expect(dependencies.isBlocked(task)).toBe(false);
	});

	test("an open task an open task waits on is blocking", () => {
		expect(dependencies.isBlocking(blocker)).toBe(true);
	});

	test.each([
		["only done tasks wait on", doneBlocker],
		["has no Tasks id", waiting],
	])("a task that %s is not blocking", (_description, task) => {
		expect(dependencies.isBlocking(task)).toBe(false);
	});
});

describe("linkDependencies", () => {
	test("lists the tasks a task waits on, those waiting on it, and missing ids", () => {
		const blocker = taskAt(0, { id: "blk", status: DONE });
		const middle = taskAt(1, { id: "mid", dependsOn: ["blk", "gone"] });
		const waiting = taskAt(2, { dependsOn: ["mid"] });
		const unrelated = taskAt(3);

		const links = linkDependencies(middle, [blocker, middle, waiting, unrelated]);

		expect(links).toEqual({
			blockedBy: [blocker],
			blocking: [waiting],
			missingDependencies: ["gone"],
		});
	});

	test("finds nothing waiting on a task without a Tasks id", () => {
		const plain = taskAt(0);

		expect(linkDependencies(plain, [plain, taskAt(1, { dependsOn: [] })])).toEqual({
			blockedBy: [],
			blocking: [],
			missingDependencies: [],
		});
	});
});
