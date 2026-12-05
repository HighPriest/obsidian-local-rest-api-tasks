import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { LocalRestApiPublicApi, VaultSubresourceRequest } from "obsidian-local-rest-api";

import type { ExtensionContext } from "./context";
import { getTask, listNoteTasks, listStatuses, listTasks } from "./readTasks";
import { asTaskApiError } from "./taskApiError";
import { toggleTask } from "./writeTasks";

export const TASKS_PATH = "/tasks/";
export const STATUSES_PATH = "/tasks/statuses/";
export const TASK_PATH = "/tasks/:id/";
export const TOGGLE_TASK_PATH = "/tasks/:id/toggle/";
export const NOTE_TASKS_SUBRESOURCE = "tasks";

export function registerRoutes(api: LocalRestApiPublicApi, context: ExtensionContext): void {
	api.addRoute(TASKS_PATH).get(respondWith((request) => listTasks(context, request.query)));
	// Registered before TASK_PATH, which would otherwise read "statuses" as a task id.
	api.addRoute(STATUSES_PATH).get(respondWith(() => listStatuses(context)));
	api.addRoute(TASK_PATH).get(respondWith((request) => getTask(context, request.params.id)));
	api.addRoute(TOGGLE_TASK_PATH).post(
		respondWith((request) => toggleTask(context, request.params.id)),
	);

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
	const apiError = asTaskApiError(error);
	if (!apiError) {
		next(error);
		return;
	}
	if (apiError.retryAfterSeconds !== undefined) {
		response.set("Retry-After", String(apiError.retryAfterSeconds));
	}
	response.status(apiError.status).json({ error: apiError.code, message: apiError.message });
}
