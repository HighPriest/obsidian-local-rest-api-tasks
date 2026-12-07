import type { LocalRestApiPublicApi, OpenApiDescription } from "obsidian-local-rest-api";

import { TASKS_COMPONENTS } from "./components";
import { TASKS_PATHS, TASKS_TAG } from "./paths";

export const TASKS_OPENAPI: OpenApiDescription = {
	paths: TASKS_PATHS,
	components: TASKS_COMPONENTS,
	tags: [
		{
			name: TASKS_TAG,
			description:
				"Obsidian Tasks: list, create, update, toggle and delete tasks. Needs the Tasks " +
				"plugin; `state` in `GET /` tells whether it is ready.",
		},
	],
};

/** The routes work without their description, so a name another extension took only warns. */
export function registerOpenApi(api: LocalRestApiPublicApi): void {
	try {
		api.addOpenApiDescription(TASKS_OPENAPI);
	} catch (error) {
		console.warn("Local REST API + Tasks could not publish its OpenAPI description.", error);
	}
}
