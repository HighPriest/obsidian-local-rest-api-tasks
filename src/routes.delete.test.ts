import request from "supertest";

import { encodeTaskId } from "./taskId";
import type { FakeHost } from "./testing/fakeHost";
import { readNote } from "./testing/mockVault";
import { authorized, setUpWritableVault } from "./testing/writableVault";

function remove(host: FakeHost, id: string, query = ""): request.Test {
	return authorized(request(host.server).delete(`/tasks/${encodeURIComponent(id)}/${query}`));
}

const PARENT = "- [ ] Plan trip";
const NOTE_WITH_SUBTASKS = [PARENT, "\t- [ ] Book train", "\t\t- note", "- [ ] Call mum", ""].join(
	"\n",
);

describe("DELETE /tasks/{id}/", () => {
	test("removes the task's line and returns it", async () => {
		const { app, host } = setUpWritableVault({
			"Inbox.md": "# Inbox\n- [ ] Buy milk\n- [ ] x\n",
		});

		const response = await remove(host, encodeTaskId("Inbox.md", 2, "- [ ] Buy milk"));

		expect(response.status).toBe(200);
		expect(response.body).toEqual({ deleted: [{ line: 2, raw: "- [ ] Buy milk" }] });
		expect(readNote(app, "Inbox.md")).toBe("# Inbox\n- [ ] x\n");
	});

	test("answers 409 task_has_subtasks and leaves the note alone", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": NOTE_WITH_SUBTASKS });

		const response = await remove(host, encodeTaskId("Inbox.md", 1, PARENT));

		expect(response.status).toBe(409);
		expect(response.body.error).toBe("task_has_subtasks");
		expect(readNote(app, "Inbox.md")).toBe(NOTE_WITH_SUBTASKS);
	});

	test("removes the nested lines too with cascade=true", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": NOTE_WITH_SUBTASKS });

		const response = await remove(host, encodeTaskId("Inbox.md", 1, PARENT), "?cascade=true");

		expect(response.body.deleted).toEqual([
			{ line: 1, raw: PARENT },
			{ line: 2, raw: "\t- [ ] Book train" },
			{ line: 3, raw: "\t\t- note" },
		]);
		expect(readNote(app, "Inbox.md")).toBe("- [ ] Call mum\n");
	});

	test("finds the task by its Tasks id", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "- [ ] a\n- [ ] Report 🆔 rep1\n" });

		await remove(host, "rep1");

		expect(readNote(app, "Inbox.md")).toBe("- [ ] a\n");
	});

	test("answers 400 invalid_query for a cascade that is not true or false", async () => {
		const { host } = setUpWritableVault({ "Inbox.md": "- [ ] x" });

		const response = await remove(host, encodeTaskId("Inbox.md", 1, "- [ ] x"), "?cascade=yes");

		expect(response.status).toBe(400);
		expect(response.body.error).toBe("invalid_query");
	});
});
