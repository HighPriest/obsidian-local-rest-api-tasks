import request from "supertest";

import { encodeTaskId } from "./taskId";
import { setDailyNotesOptions } from "./testing/dailyNotesSettings";
import type { FakeHost } from "./testing/fakeHost";
import { readNote } from "./testing/mockVault";
import { authorized, setUpWritableVault } from "./testing/writableVault";

function create(host: FakeHost, body: object): request.Test {
	return authorized(request(host.server).post("/tasks/")).send(body);
}

describe("POST /tasks/", () => {
	test("appends the task after the last line of a note and answers 201", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "# Inbox\n- [ ] Call mum\n\n" });

		const response = await create(host, { path: "Inbox.md", description: "Buy milk" });

		expect(response.status).toBe(201);
		expect(readNote(app, "Inbox.md")).toBe("# Inbox\n- [ ] Call mum\n- [ ] Buy milk\n\n");
		expect(response.body.written).toEqual([
			{ id: encodeTaskId("Inbox.md", 3, "- [ ] Buy milk"), line: 3, raw: "- [ ] Buy milk" },
		]);
		expect(response.body.tasks).toEqual([
			expect.objectContaining({ line: 3, description: "Buy milk" }),
		]);
	});

	test("writes every given field in the Tasks emoji format", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "" });

		await create(host, {
			path: "Inbox.md",
			description: "Buy milk #errand",
			tags: ["errand", "#home"],
			priority: "high",
			recurrence: "every week",
			taskId: "milk1",
			dates: { due: "2026-12-10", created: "2026-12-05" },
		});

		expect(readNote(app, "Inbox.md")).toBe(
			"- [ ] Buy milk #errand #home 🆔 milk1 ⏫ 🔁 every week ➕ 2026-12-05 📅 2026-12-10\n",
		);
	});

	test("resolves relative dates, the daily note's included, against today", async () => {
		const { app, host } = setUpWritableVault({ "Journal/2026-12-06.md": "## Tasks\n" });
		setDailyNotesOptions(app, { folder: "Journal", format: "YYYY-MM-DD" });

		const response = await create(host, {
			dailyNote: "tomorrow",
			description: "Buy milk",
			dates: { due: "+2d", created: "today" },
		});

		expect(response.status).toBe(201);
		expect(readNote(app, "Journal/2026-12-06.md")).toBe(
			"## Tasks\n- [ ] Buy milk ➕ 2026-12-05 📅 2026-12-07\n",
		);
	});

	test("writes under the Tasks heading of a daily note by default", async () => {
		const { app, host } = setUpWritableVault({
			"Journal/2026-12-06.md": "# Sunday\n## Tasks\n- [ ] a\n\n## Notes\ntext\n",
		});
		setDailyNotesOptions(app, { folder: "Journal", format: "YYYY-MM-DD" });

		const response = await create(host, { dailyNote: "2026-12-06", description: "b" });

		expect(response.status).toBe(201);
		expect(readNote(app, "Journal/2026-12-06.md")).toBe(
			"# Sunday\n## Tasks\n- [ ] a\n- [ ] b\n\n## Notes\ntext\n",
		);
	});

	test("writes under the daily note heading set in the settings", async () => {
		const { app, host, settings } = setUpWritableVault({
			"2026-12-06.md": "## Tasks\n## Next actions\n",
		});
		settings.dailyNoteHeading = "Next actions";

		await create(host, { dailyNote: "2026-12-06", description: "b" });

		expect(readNote(app, "2026-12-06.md")).toBe("## Tasks\n## Next actions\n- [ ] b\n");
	});

	test("prepends the Tasks global filter when the description lacks it", async () => {
		const { app, host, tasksPlugin } = setUpWritableVault({ "Inbox.md": "" });
		tasksPlugin.data = { globalFilter: "#task" };

		await create(host, { path: "Inbox.md", description: "Buy milk" });
		await create(host, { path: "Inbox.md", description: "Call mum #task" });

		expect(readNote(app, "Inbox.md")).toBe("- [ ] #task Buy milk\n- [ ] Call mum #task\n");
	});

	test("adds today's created date when Tasks sets created dates", async () => {
		const { app, host, tasksPlugin } = setUpWritableVault({ "Inbox.md": "" });
		tasksPlugin.data = { setCreatedDate: true };

		await create(host, { path: "Inbox.md", description: "a" });
		await create(host, {
			path: "Inbox.md",
			description: "b",
			dates: { created: "2026-12-01" },
		});
		await create(host, { path: "Inbox.md", description: "c", dates: { created: null } });

		expect(readNote(app, "Inbox.md")).toBe(
			"- [ ] a ➕ 2026-12-05\n- [ ] b ➕ 2026-12-01\n- [ ] c\n",
		);
	});

	test("writes under the given heading, keeping the note's CRLF line breaks", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "## Later\r\n## Soon\r\n" });

		await create(host, { path: "Inbox.md", heading: "Later", description: "x" });

		expect(readNote(app, "Inbox.md")).toBe("## Later\r\n- [ ] x\r\n## Soon\r\n");
	});

	test("answers 400 heading_not_found and leaves the note alone", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "## Notes\n" });

		const response = await create(host, {
			path: "Inbox.md",
			heading: "Tasks",
			description: "x",
		});

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40034);
		expect(readNote(app, "Inbox.md")).toBe("## Notes\n");
	});

	test("answers 404 when the daily note does not exist, without creating it", async () => {
		const { app, host } = setUpWritableVault({});

		const response = await create(host, { dailyNote: "2026-12-06", description: "x" });

		expect(response.status).toBe(404);
		expect(response.body.errorCode).toBe(40430);
		expect(readNote(app, "2026-12-06.md")).toBeUndefined();
	});

	test("answers 400 unknown_status for a status Tasks does not know", async () => {
		const { host } = setUpWritableVault({ "Inbox.md": "" });

		const response = await create(host, { path: "Inbox.md", description: "x", status: "?" });

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40033);
	});

	test.each([
		["neither path nor dailyNote", { description: "x" }],
		[
			"both path and dailyNote",
			{ path: "Inbox.md", dailyNote: "2026-12-06", description: "x" },
		],
		["no description", { path: "Inbox.md" }],
		["a description of two lines", { path: "Inbox.md", description: "a\nb" }],
		[
			"a date that does not exist",
			{ path: "Inbox.md", description: "x", dates: { due: "2026-02-30" } },
		],
		["an unknown field", { path: "Inbox.md", description: "x", colour: "red" }],
		["a tag with a space", { path: "Inbox.md", description: "x", tags: ["two words"] }],
	])("answers 400 invalid_body for %s", async (_description, body) => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "" });

		const response = await create(host, body);

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40032);
		expect(readNote(app, "Inbox.md")).toBe("");
	});
});
