import { type TaskDto, toTaskDto } from "./taskDto";
import { hashLine } from "./taskId";
import type { TasksPluginTask, TasksSource } from "./tasksSource";

export interface WrittenLine {
	id: string;
	line: number;
	raw: string;
}

export interface CacheWaitOptions {
	timeoutMs: number;
	intervalMs: number;
}

const DEFAULT_CACHE_WAIT: CacheWaitOptions = { timeoutMs: 2000, intervalMs: 50 };

export async function waitForCachedTasks(
	tasksSource: TasksSource,
	path: string,
	writtenLines: WrittenLine[],
	options = DEFAULT_CACHE_WAIT,
): Promise<TaskDto[]> {
	const deadline = Date.now() + options.timeoutMs;
	let cachedTasks = findCachedTasks(tasksSource.tasks(), path, writtenLines);
	while (cachedTasks.length < writtenLines.length && Date.now() < deadline) {
		await new Promise((resolve) => window.setTimeout(resolve, options.intervalMs));
		cachedTasks = findCachedTasks(tasksSource.tasks(), path, writtenLines);
	}
	return cachedTasks.map(toTaskDto);
}

function findCachedTasks(
	tasks: TasksPluginTask[],
	path: string,
	writtenLines: WrittenLine[],
): TasksPluginTask[] {
	return writtenLines.flatMap((writtenLine) => {
		const cachedTask = tasks.find(
			(task) =>
				task.taskLocation.path === path &&
				task.taskLocation.lineNumber + 1 === writtenLine.line &&
				hashLine(task.originalMarkdown) === hashLine(writtenLine.raw),
		);
		return cachedTask ? [cachedTask] : [];
	});
}
