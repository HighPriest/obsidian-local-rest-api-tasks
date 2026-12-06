import { isOpenTask, type TaskDto } from "./taskDto";

export interface DependencyIndex {
	isBlocked(task: TaskDto): boolean;
	isBlocking(task: TaskDto): boolean;
}

export interface DependencyLinks {
	blockedBy: TaskDto[];
	blocking: TaskDto[];
	missingDependencies: string[];
}

/** Tasks' `is blocked` and `is blocking`, over every task in the vault. */
export function indexDependencies(allTasks: TaskDto[]): DependencyIndex {
	const openTasks = allTasks.filter(isOpenTask);
	const openTaskIds = new Set(openTasks.flatMap((task) => task.taskId ?? []));
	const idsOpenTasksWaitOn = new Set(openTasks.flatMap((task) => task.dependsOn));
	return {
		isBlocked: (task) =>
			isOpenTask(task) && task.dependsOn.some((taskId) => openTaskIds.has(taskId)),
		isBlocking: (task) =>
			isOpenTask(task) && task.taskId !== null && idsOpenTasksWaitOn.has(task.taskId),
	};
}

export function linkDependencies(task: TaskDto, allTasks: TaskDto[]): DependencyLinks {
	const blockedBy = allTasks.filter(
		(other) => other.taskId !== null && task.dependsOn.includes(other.taskId),
	);
	const foundIds = new Set(blockedBy.map((other) => other.taskId));
	const { taskId } = task;
	return {
		blockedBy,
		blocking:
			taskId === null ? [] : allTasks.filter((other) => other.dependsOn.includes(taskId)),
		missingDependencies: task.dependsOn.filter((dependency) => !foundIds.has(dependency)),
	};
}
