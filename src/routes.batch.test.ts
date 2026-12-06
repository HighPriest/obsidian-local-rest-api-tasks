import request from "supertest";

import { encodeTaskId } from "./taskId";
import type { FakeHost } from "./testing/fakeHost";
import { readNote } from "./testing/mockVault";
import { authorized, setUpWritableVault } from "./testing/writableVault";

function batch(host: FakeHost, body: object): request.Test {
	return authorized(request(host.server).post("/tasks/batch/")).send(body);
}

const NOTE = "- [ ] a\n- [ ] b\n";
const A_ID = encodeTaskId("Inbox.md", 1, "- [ ] a");
const B_ID = encodeTaskId("Inbox.md", 2, "- [ ] b");

describe("POST /tasks/batch/", () => {
	test("runs the operations in order, with ids of the lines where they end up", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": NOTE });

		const response = await batch(host, {
			operations: [
				{ op: "create", path: "Inbox.md", description: "c" },
				{ op: "update", id: B_ID, priority: "high" },
				{ op: "delete", id: A_ID },
			],
		});

		expect(response.status).toBe(200);
		expect(readNote(app, "Inbox.md")).toBe("- [ ] b ⏫\n- [ ] c\n");
		expect(response.body.results).toEqual([
			{
				index: 0,
				ok: true,
				written: [{ id: encodeTaskId("Inbox.md", 2, "- [ ] c"), line: 2, raw: "- [ ] c" }],
				tasks: [expect.objectContaining({ line: 2, description: "c" })],
			},
			{
				index: 1,
				ok: true,
				written: [
					{ id: encodeTaskId("Inbox.md", 1, "- [ ] b ⏫"), line: 1, raw: "- [ ] b ⏫" },
				],
				tasks: [expect.objectContaining({ line: 1 })],
			},
			{ index: 2, ok: true, deleted: [{ line: 1, raw: "- [ ] a" }] },
		]);
	});

	test("finds a task in the same note after an earlier operation shifted its line", async () => {
		const water = "- [ ] water 🔁 every day";
		const { app, host, tasksPlugin } = setUpWritableVault({
			"Inbox.md": `${water}\n- [ ] b\n`,
		});
		tasksPlugin.toggleWith = (line) =>
			line === water ? `${water}\n- [x] water 🔁 every day ✅ 2026-12-05` : "- [x] b";

		const response = await batch(host, {
			operations: [
				{ op: "toggle", id: encodeTaskId("Inbox.md", 1, water) },
				{ op: "toggle", id: B_ID },
			],
		});

		expect(response.body.results.map((result: { ok: boolean }) => result.ok)).toEqual([
			true,
			true,
		]);
		expect(readNote(app, "Inbox.md")).toBe(
			`${water}\n- [x] water 🔁 every day ✅ 2026-12-05\n- [x] b\n`,
		);
	});

	test("moves and deletes with cascade", async () => {
		const { app, host } = setUpWritableVault({
			"Inbox.md": "- [ ] a\n\t- [ ] sub\n- [ ] b\n",
			"Home.md": "",
		});

		await batch(host, {
			operations: [
				{ op: "move", id: encodeTaskId("Inbox.md", 3, "- [ ] b"), path: "Home.md" },
				{ op: "delete", id: A_ID, cascade: true },
			],
		});

		expect(readNote(app, "Inbox.md")).toBe("");
		expect(readNote(app, "Home.md")).toBe("- [ ] b\n");
	});

	test("waits for the Tasks cache once for the whole batch, not once per operation", async () => {
		const { host, tasksPlugin } = setUpWritableVault({ "Inbox.md": "" });
		jest.spyOn(tasksPlugin, "getTasks").mockReturnValue([]);
		const started = Date.now();

		const response = await batch(host, {
			operations: ["a", "b", "c"].map((description) => ({
				op: "create",
				path: "Inbox.md",
				description,
			})),
		});

		expect(Date.now() - started).toBeLessThan(4000);
		expect(response.body.results.map((result: { tasks: unknown[] }) => result.tasks)).toEqual([
			[],
			[],
			[],
		]);
	});

	test("skips the operations after a failed one by default", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": NOTE });

		const response = await batch(host, {
			operations: [
				{ op: "toggle", id: encodeTaskId("Inbox.md", 1, "- [ ] gone") },
				{ op: "delete", id: B_ID },
			],
		});

		expect(response.status).toBe(200);
		expect(response.body.results).toEqual([
			{ index: 0, ok: false, error: { message: expect.any(String), errorCode: 40930 } },
			{ index: 1, skipped: true },
		]);
		expect(readNote(app, "Inbox.md")).toBe(NOTE);
	});

	test("runs on past a failed operation with stopOnError false", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": NOTE });

		const response = await batch(host, {
			stopOnError: false,
			operations: [
				{ op: "toggle", id: encodeTaskId("Inbox.md", 1, "- [ ] gone") },
				{ op: "delete", id: B_ID },
			],
		});

		expect(response.body.results[1]).toEqual({
			index: 1,
			ok: true,
			deleted: [{ line: 2, raw: "- [ ] b" }],
		});
		expect(readNote(app, "Inbox.md")).toBe("- [ ] a\n");
	});

	test("answers 400 and runs nothing when one operation is invalid", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": NOTE });

		const response = await batch(host, {
			operations: [
				{ op: "delete", id: A_ID },
				{ op: "update", id: B_ID },
			],
		});

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40032);
		expect(response.body.message).toMatch(/^operations\[1\]: /);
		expect(readNote(app, "Inbox.md")).toBe(NOTE);
	});

	test.each([
		["no operations", { operations: [] }],
		["more than 100 operations", { operations: Array(101).fill({ op: "toggle", id: A_ID }) }],
		["an unknown op", { operations: [{ op: "rename", id: A_ID }] }],
		["a field the op does not take", { operations: [{ op: "toggle", id: A_ID, path: "x" }] }],
		["an unknown top-level field", { operations: [], atomic: true }],
	])("answers 400 invalid_body for %s", async (_description, body) => {
		const { host } = setUpWritableVault({ "Inbox.md": NOTE });

		const response = await batch(host, body);

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40032);
	});

	test("answers 400 invalid_task_id for a malformed id, naming the operation", async () => {
		const { host } = setUpWritableVault({ "Inbox.md": NOTE });

		const response = await batch(host, { operations: [{ op: "toggle", id: "not an id!" }] });

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40031);
		expect(response.body.message).toMatch(/^operations\[0\]: /);
	});
});
