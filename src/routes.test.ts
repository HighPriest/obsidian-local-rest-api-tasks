import { App } from "obsidian";
import request from "supertest";

import { HEALTH_PATH, registerRoutes } from "./routes";
import { API_KEY, FakeHost } from "./testing/fakeHost";

function setUp(): FakeHost {
	const host = new FakeHost(new App());
	registerRoutes(host.api);
	return host;
}

describe("GET /tasks/health/", () => {
	test("answers ok", async () => {
		const response = await request(setUp().server)
			.get(HEALTH_PATH)
			.set("Authorization", `Bearer ${API_KEY}`);

		expect(response.status).toBe(200);
		expect(response.body).toEqual({ ok: true });
	});

	test("requires the API key", async () => {
		const response = await request(setUp().server).get(HEALTH_PATH);

		expect(response.status).toBe(401);
	});
});
