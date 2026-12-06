import { toTaskDto } from "../taskDto";
import { makeTask } from "../testing/fakeTasksPlugin";
import { pickTaskFields } from "./pickTaskFields";

describe("pickTaskFields", () => {
	const task = toTaskDto(makeTask());

	test("returns the whole task when no fields are named", () => {
		expect(pickTaskFields(task, [])).toEqual(task);
	});

	test("returns the named fields and the id", () => {
		expect(pickTaskFields(task, ["description", "line"])).toEqual({
			id: task.id,
			description: "Buy milk",
			line: 1,
		});
	});
});
