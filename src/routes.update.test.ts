import request from "supertest";

import { encodeTaskId } from "./taskId";
import type { FakeHost } from "./testing/fakeHost";
import { readNote } from "./testing/mockVault";
import { authorized, setUpWritableVault } from "./testing/writableVault";

function update(host: FakeHost, id: string, body: object): request.Test {
	return authorized(request(host.server).patch(`/tasks/${encodeURIComponent(id)}/`)).send(body);
}

const DONE_STATUSES = {
	statusSettings: {
		coreStatuses: [
			{ symbol: " ", name: "Todo", type: "TODO", nextStatusSymbol: "x" },
			{ symbol: "x", name: "Done", type: "DONE", nextStatusSymbol: " " },
		],
		customStatuses: [{ symbol: "X", name: "Done too", type: "DONE", nextStatusSymbol: " " }],
	},
};

describe("PATCH /tasks/{id}/", () => {
	test("changes the given fields and keeps the rest of the line", async () => {
		const line = "\t- [ ] Buy milk ⏳ 2026-12-08 📅 2026-12-10 ^b1";
		const { app, host } = setUpWritableVault({ "Inbox.md": `# Inbox\n${line}\n` });

		const response = await update(host, encodeTaskId("Inbox.md", 2, line), {
			description: "Buy oat milk",
			dates: { due: "2026-12-12" },
		});

		expect(response.status).toBe(200);
		const updated = "\t- [ ] Buy oat milk ⏳ 2026-12-08 📅 2026-12-12 ^b1";
		expect(readNote(app, "Inbox.md")).toBe(`# Inbox\n${updated}\n`);
		expect(response.body.written).toEqual([
			{ id: encodeTaskId("Inbox.md", 2, updated), line: 2, raw: updated },
		]);
		expect(response.body.tasks).toEqual([expect.objectContaining({ raw: updated })]);
	});

	test("clears a date that is set to null", async () => {
		const line = "- [ ] Buy milk 📅 2026-12-10";
		const { app, host } = setUpWritableVault({ "Inbox.md": line });

		await update(host, encodeTaskId("Inbox.md", 1, line), { dates: { due: null } });

		expect(readNote(app, "Inbox.md")).toBe("- [ ] Buy milk");
	});

	test("completes a task through the Tasks toggle after the other changes", async () => {
		const line = "- [ ] Water plants 🔁 every week";
		const { app, host, tasksPlugin } = setUpWritableVault({ "Inbox.md": `${line}\n` });
		tasksPlugin.toggleResult = [
			"- [ ] Water herbs 🔁 every week 📅 2026-12-12",
			"- [x] Water herbs 🔁 every week ✅ 2026-12-05",
		].join("\n");

		const response = await update(host, encodeTaskId("Inbox.md", 1, line), {
			description: "Water herbs",
			status: "x",
		});

		expect(response.status).toBe(200);
		expect(tasksPlugin.toggleCalls).toEqual([
			{ lineText: "- [ ] Water herbs", path: "Inbox.md" },
		]);
		expect(readNote(app, "Inbox.md")).toBe(`${tasksPlugin.toggleResult}\n`);
		expect(response.body.written).toHaveLength(2);
	});

	test("reopening a done task drops its done date", async () => {
		const line = "- [x] Pay rent ✅ 2026-12-01";
		const { app, host, tasksPlugin } = setUpWritableVault({ "Inbox.md": line });

		await update(host, encodeTaskId("Inbox.md", 1, line), { status: " " });

		expect(readNote(app, "Inbox.md")).toBe("- [ ] Pay rent");
		expect(tasksPlugin.toggleCalls).toEqual([]);
	});

	test("answers 409 status_not_reachable when the toggle gives another done status", async () => {
		const line = "- [ ] Pay rent";
		const { app, host, tasksPlugin } = setUpWritableVault({ "Inbox.md": line });
		tasksPlugin.data = DONE_STATUSES;
		tasksPlugin.toggleResult = "- [x] Pay rent ✅ 2026-12-05";

		const response = await update(host, encodeTaskId("Inbox.md", 1, line), { status: "X" });

		expect(response.status).toBe(409);
		expect(response.body.error).toBe("status_not_reachable");
		expect(readNote(app, "Inbox.md")).toBe(line);
	});

	test("finds the task by its Tasks id", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "- [ ] Report 🆔 rep1" });

		await update(host, "rep1", { priority: "highest" });

		expect(readNote(app, "Inbox.md")).toBe("- [ ] Report 🆔 rep1 🔺");
	});

	test("answers 409 stale_task_id when the task changed since its id was issued", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "- [x] Buy milk" });

		const response = await update(host, encodeTaskId("Inbox.md", 1, "- [ ] Buy milk"), {
			description: "Buy bread",
		});

		expect(response.status).toBe(409);
		expect(response.body.error).toBe("stale_task_id");
		expect(readNote(app, "Inbox.md")).toBe("- [x] Buy milk");
	});

	test.each([
		["an empty change", {}, "invalid_body"],
		["an unknown priority", { priority: "urgent" }, "invalid_body"],
		["an unknown status", { status: "?" }, "unknown_status"],
	])("answers 400 for %s", async (_description, body, error) => {
		const line = "- [ ] Buy milk";
		const { app, host } = setUpWritableVault({ "Inbox.md": line });

		const response = await update(host, encodeTaskId("Inbox.md", 1, line), body);

		expect(response.status).toBe(400);
		expect(response.body.error).toBe(error);
		expect(readNote(app, "Inbox.md")).toBe(line);
	});
});
