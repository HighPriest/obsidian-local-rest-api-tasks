import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { LocalRestApiPublicApi, VaultSubresourceRequest } from "obsidian-local-rest-api";

import type { ExtensionContext } from "./context";
import { getTask, listNoteTasks, listStatuses, listTasks, summarizeTaskList } from "./readTasks";
import { asTaskApiError } from "./taskApiError";
import { createTask, deleteTask, moveTask, runBatch, toggleTask, updateTask } from "./writeTasks";

export const TASKS_PATH = "/tasks/";
export const STATUSES_PATH = "/tasks/statuses/";
export const SUMMARY_PATH = "/tasks/summary/";
export const BATCH_PATH = "/tasks/batch/";
export const TASK_PATH = "/tasks/:id/";
export const TOGGLE_TASK_PATH = "/tasks/:id/toggle/";
export const MOVE_TASK_PATH = "/tasks/:id/move/";
export const NOTE_TASKS_SUBRESOURCE = "tasks";

const HTTP_OK = 200;
const HTTP_CREATED = 201;

export function registerRoutes(api: LocalRestApiPublicApi, context: ExtensionContext): void {
	api.addRoute(TASKS_PATH)
		.get(respondWith((request) => listTasks(context, request.query)))
		.post(respondWith((request) => createTask(context, request.body), HTTP_CREATED));
	// Registered before TASK_PATH, which would otherwise read "statuses", "summary" or "batch" as an id.
	api.addRoute(STATUSES_PATH).get(respondWith(() => listStatuses(context)));
	api.addRoute(SUMMARY_PATH).get(
		respondWith((request) => summarizeTaskList(context, request.query)),
	);
	api.addRoute(BATCH_PATH).post(respondWith((request) => runBatch(context, request.body)));
	api.addRoute(TASK_PATH)
		.get(respondWith((request) => getTask(context, request.params.id)))
		.patch(respondWith((request) => updateTask(context, request.params.id, request.body)))
		.delete(respondWith((request) => deleteTask(context, request.params.id, request.query)));
	api.addRoute(TOGGLE_TASK_PATH).post(
		respondWith((request) => toggleTask(context, request.params.id)),
	);
	api.addRoute(MOVE_TASK_PATH).post(
		respondWith((request) => moveTask(context, request.params.id, request.body)),
	);

	api.addVaultSubresource(NOTE_TASKS_SUBRESOURCE).get(
		"/",
		respondWith((request) =>
			listNoteTasks(
				context,
				(request as VaultSubresourceRequest).vaultFile.path,
				request.query,
			),
		),
	);
}

function respondWith(
	produce: (request: Request) => unknown,
	successStatus = HTTP_OK,
): RequestHandler {
	return async (request, response, next) => {
		try {
			const body = await produce(request);
			response.status(successStatus).json(body);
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
	response
		.status(apiError.status)
		.json({ message: apiError.message, errorCode: apiError.errorCode });
}
