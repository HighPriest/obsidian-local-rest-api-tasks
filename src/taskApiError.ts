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
