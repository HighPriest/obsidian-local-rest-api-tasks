import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { LocalRestApiPublicApi, VaultSubresourceRequest } from "obsidian-local-rest-api";

import type { ExtensionContext } from "./context";
import { getTask, listNoteTasks, listStatuses, listTasks } from "./readTasks";
import { TaskApiError } from "./taskApiError";
import { TasksUnavailableError } from "./tasksSource";

export const TASKS_PATH = "/tasks/";
export const STATUSES_PATH = "/tasks/statuses/";
export const TASK_PATH = "/tasks/:id/";
export const NOTE_TASKS_SUBRESOURCE = "tasks";

export function registerRoutes(api: LocalRestApiPublicApi, context: ExtensionContext): void {
	api.addRoute(TASKS_PATH).get(respondWith((request) => listTasks(context, request.query)));
	// Registered before TASK_PATH, which would otherwise read "statuses" as a task id.
	api.addRoute(STATUSES_PATH).get(respondWith(() => listStatuses(context)));
	api.addRoute(TASK_PATH).get(respondWith((request) => getTask(context, request.params.id)));

	api.addVaultSubresource(NOTE_TASKS_SUBRESOURCE).get(
		"/",
		respondWith((request) =>
			listNoteTasks(context, (request as VaultSubresourceRequest).vaultFile.path),
		),
	);
}

function respondWith(produce: (request: Request) => unknown): RequestHandler {
	return async (request, response, next) => {
		try {
			response.json(await produce(request));
		} catch (error) {
			sendError(error, response, next);
		}
	};
}

function sendError(error: unknown, response: Response, next: NextFunction): void {
	const apiError =
		error instanceof TasksUnavailableError
			? new TaskApiError(503, "tasks_unavailable", error.message)
			: error;
	if (!(apiError instanceof TaskApiError)) {
		next(error);
		return;
	}
	if (apiError.retryAfterSeconds !== undefined) {
		response.set("Retry-After", String(apiError.retryAfterSeconds));
	}
	response.status(apiError.status).json({ error: apiError.code, message: apiError.message });
}
