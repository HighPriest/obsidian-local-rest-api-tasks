import type { App, TFile } from "obsidian";
import request from "supertest";

import { encodeTaskId } from "./taskId";
import type { FakeHost } from "./testing/fakeHost";
import { onNoteWrite, readNote } from "./testing/mockVault";
import { authorized, setUpWritableVault } from "./testing/writableVault";

function move(host: FakeHost, id: string, body: object): request.Test {
	return authorized(request(host.server).post(`/tasks/${encodeURIComponent(id)}/move/`)).send(
		body,
	);
}

/** Rewrites `path` once, right after the first write to `afterWriteTo`. */
function rewriteAfterWrite(app: App, afterWriteTo: string, path: string, content: string): void {
	let rewritten = false;
	onNoteWrite(app, (writtenPath) => {
		if (writtenPath !== afterWriteTo || rewritten) return;
		rewritten = true;
		void app.vault.process(app.vault.getFileByPath(path) as TFile, () => content);
	});
}

const PROJECT = "- [ ] project\n\t- [ ] step\n\t\t- [ ] sub\n\t\t\tnote\n- [ ] other\n";
const STEP_ID = encodeTaskId("Work.md", 2, "\t- [ ] step");

describe("POST /tasks/{id}/move/", () => {
	test("moves a task under another heading of the same note", async () => {
		const { app, host } = setUpWritableVault({
			"Inbox.md": "## Today\n- [ ] a\n## Later\n- [ ] b\n",
		});

		const response = await move(host, encodeTaskId("Inbox.md", 2, "- [ ] a"), {
			path: "Inbox.md",
			heading: "Later",
		});

		expect(response.status).toBe(200);
		expect(readNote(app, "Inbox.md")).toBe("## Today\n## Later\n- [ ] b\n- [ ] a\n");
		expect(response.body.written).toEqual([
			{ id: encodeTaskId("Inbox.md", 4, "- [ ] a"), line: 4, raw: "- [ ] a" },
		]);
		expect(response.body.tasks).toEqual([
			expect.objectContaining({ line: 4, description: "a" }),
		]);
	});

	test("moves a task to the end of its own note without a heading", async () => {
		const { app, host } = setUpWritableVault({ "Inbox.md": "- [ ] a\n- [ ] b\n\n" });

		await move(host, encodeTaskId("Inbox.md", 1, "- [ ] a"), { path: "Inbox.md" });

		expect(readNote(app, "Inbox.md")).toBe("- [ ] b\n- [ ] a\n\n");
	});

	test("moves the nested lines with the task to another note, re-indented", async () => {
		const { app, host } = setUpWritableVault({ "Work.md": PROJECT, "Home.md": "# Home\n" });

		const response = await move(host, STEP_ID, { path: "Home.md" });

		expect(response.status).toBe(200);
		expect(readNote(app, "Home.md")).toBe("# Home\n- [ ] step\n\t- [ ] sub\n\t\tnote\n");
		expect(readNote(app, "Work.md")).toBe("- [ ] project\n- [ ] other\n");
		expect(response.body.written.map((line: { raw: string }) => line.raw)).toEqual([
			"- [ ] step",
			"\t- [ ] sub",
			"\t\tnote",
		]);
		expect(response.body.tasks).toEqual([
			expect.objectContaining({ path: "Home.md", line: 2, description: "step" }),
			expect.objectContaining({ path: "Home.md", line: 3, description: "sub" }),
		]);
	});

	test("moves a task under the Tasks heading of a daily note by default", async () => {
		const { app, host } = setUpWritableVault({
			"Inbox.md": "- [ ] a\n",
			"2026-12-06.md": "## Tasks\n- [ ] b\n\n## Notes\n",
		});

		await move(host, encodeTaskId("Inbox.md", 1, "- [ ] a"), { dailyNote: "tomorrow" });

		expect(readNote(app, "2026-12-06.md")).toBe("## Tasks\n- [ ] b\n- [ ] a\n\n## Notes\n");
		expect(readNote(app, "Inbox.md")).toBe("");
	});

	test("answers 400 heading_not_found and leaves both notes alone", async () => {
		const { app, host } = setUpWritableVault({ "Work.md": PROJECT, "Home.md": "# Home\n" });

		const response = await move(host, STEP_ID, { path: "Home.md", heading: "Later" });

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40034);
		expect(readNote(app, "Work.md")).toBe(PROJECT);
		expect(readNote(app, "Home.md")).toBe("# Home\n");
	});

	test("answers 404 when the daily note does not exist, leaving the task in place", async () => {
		const { app, host } = setUpWritableVault({ "Work.md": PROJECT });

		const response = await move(host, STEP_ID, { dailyNote: "2026-12-06" });

		expect(response.status).toBe(404);
		expect(response.body.errorCode).toBe(40430);
		expect(readNote(app, "Work.md")).toBe(PROJECT);
	});

	test("answers 409 and takes the copy back out when the task changes mid-move", async () => {
		const { app, host } = setUpWritableVault({ "Work.md": PROJECT, "Home.md": "# Home\n" });
		const changedProject = PROJECT.replace("\t- [ ] step", "\t- [x] step");
		rewriteAfterWrite(app, "Home.md", "Work.md", changedProject);

		const response = await move(host, STEP_ID, { path: "Home.md" });

		expect(response.status).toBe(409);
		expect(response.body.errorCode).toBe(40930);
		expect(readNote(app, "Home.md")).toBe("# Home\n");
		expect(readNote(app, "Work.md")).toBe(changedProject);
	});

	test("answers 409 move_not_undone, naming both copies, when the copy cannot be taken back", async () => {
		const { app, host } = setUpWritableVault({ "Work.md": PROJECT, "Home.md": "# Home\n" });
		rewriteAfterWrite(app, "Home.md", "Work.md", PROJECT.replace("step", "step!"));
		rewriteAfterWrite(app, "Home.md", "Home.md", "# Home\n- [ ] step edited\n");

		const response = await move(host, STEP_ID, { path: "Home.md" });

		expect(response.status).toBe(409);
		expect(response.body.errorCode).toBe(40934);
		expect(response.body.message).toMatch(/Work\.md:2/);
		expect(response.body.message).toMatch(/Home\.md:2/);
	});

	test.each([
		["neither path nor dailyNote", {}],
		["both path and dailyNote", { path: "Home.md", dailyNote: "2026-12-06" }],
		["an unknown field", { path: "Home.md", description: "x" }],
	])("answers 400 invalid_body for %s", async (_description, body) => {
		const { host } = setUpWritableVault({ "Work.md": PROJECT, "Home.md": "" });

		const response = await move(host, STEP_ID, body);

		expect(response.status).toBe(400);
		expect(response.body.errorCode).toBe(40032);
	});
});
