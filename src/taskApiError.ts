import type { TaskLocation } from "./taskId";
import { TasksUnavailableError } from "./tasksSource";

export class TaskApiError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
		message: string,
		readonly retryAfterSeconds?: number,
	) {
		super(message);
		this.name = "TaskApiError";
	}
}

export function asTaskApiError(error: unknown): TaskApiError | null {
	if (error instanceof TaskApiError) return error;
	if (error instanceof TasksUnavailableError) {
		return new TaskApiError(503, "tasks_unavailable", error.message);
	}
	return null;
}

export function staleTaskIdError(location: Pick<TaskLocation, "path" | "line">): TaskApiError {
	return new TaskApiError(
		409,
		"stale_task_id",
		`The task at ${location.path}:${location.line} changed since its id was issued. ` +
			"List the tasks again.",
	);
}
