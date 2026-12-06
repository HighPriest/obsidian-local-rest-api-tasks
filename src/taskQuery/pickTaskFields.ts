import type { TaskDto, TaskField } from "../taskDto";

export type PartialTaskDto = Pick<TaskDto, "id"> & Partial<TaskDto>;

export function pickTaskFields(task: TaskDto, fields: TaskField[]): PartialTaskDto {
	if (fields.length === 0) return task;
	const picked = Object.fromEntries(fields.map((field) => [field, task[field]]));
	return { id: task.id, ...picked };
}
