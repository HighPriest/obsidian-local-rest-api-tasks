import type { TaskLocation } from "./taskId";
import { TasksUnavailableError } from "./tasksSource";

/** The host's error code scheme: HTTP status × 100, plus a number in the task area's x3x block. */
export enum TaskErrorCode {
	InvalidQuery = 40030,
	InvalidTaskId = 40031,
	InvalidBody = 40032,
	UnknownStatus = 40033,
	HeadingNotFound = 40034,
	NoteNotFound = 40430,
	TaskNotFound = 40431,
	StaleTaskId = 40930,
	AmbiguousTaskId = 40931,
	StatusNotReachable = 40932,
	TaskHasSubtasks = 40933,
	MoveNotUndone = 40934,
	OperationFailed = 50030,
	TasksUnavailable = 50330,
	TasksCacheCold = 50331,
}

/** The host's error shape. */
export interface TaskErrorBody {
	message: string;
	errorCode: number;
}

export class TaskApiError extends Error {
	constructor(
		readonly errorCode: TaskErrorCode,
		message: string,
		readonly retryAfterSeconds?: number,
	) {
		super(message);
		this.name = "TaskApiError";
	}

	get status(): number {
		return Math.floor(this.errorCode / 100);
	}

	toBody(): TaskErrorBody {
		return { message: this.message, errorCode: this.errorCode };
	}
}

export function asTaskApiError(error: unknown): TaskApiError | null {
	if (error instanceof TaskApiError) return error;
	if (error instanceof TasksUnavailableError) {
		return new TaskApiError(TaskErrorCode.TasksUnavailable, error.message);
	}
	return null;
}

export function staleTaskIdError(location: Pick<TaskLocation, "path" | "line">): TaskApiError {
	return new TaskApiError(
		TaskErrorCode.StaleTaskId,
		`The task at ${location.path}:${location.line} changed since its id was issued. ` +
			"List the tasks again.",
	);
}
