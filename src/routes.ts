import type { LocalRestApiPublicApi } from "obsidian-local-rest-api";

export const HEALTH_PATH = "/tasks/health/";

export function registerRoutes(api: LocalRestApiPublicApi): void {
	api.addRoute(HEALTH_PATH).get((_request, response) => {
		response.json({ ok: true });
	});
}
