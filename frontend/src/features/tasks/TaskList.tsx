import type { Task, TaskStatus } from '../../api/types';
import { Button } from '../../components/Button';

const STATUS_META: Record<TaskStatus, { label: string; badgeClass: string }> = {
  TODO: {
    label: 'To do',
    badgeClass: 'bg-slate-100 text-slate-700 ring-slate-200',
  },
  IN_PROGRESS: {
    label: 'In progress',
    badgeClass: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
  DONE: {
    label: 'Done',
    badgeClass: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  },
};

export interface TaskListProps {
  tasks: Task[];
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onStatusChange: (task: Task, status: TaskStatus) => void;
  busyTaskId: number | null;
}

function formatDate(dateString: string): string {
  const parts = dateString.split('-');
  if (parts.length !== 3) {
    return dateString;
  }
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) {
    return dateString;
  }
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(year, month - 1, day));
}

export function TaskList({
  tasks,
  onEdit,
  onDelete,
  onStatusChange,
  busyTaskId,
}: TaskListProps) {
  return (
    <ul className="space-y-3" aria-label="Tasks">
      {tasks.map((task) => {
        const meta = STATUS_META[task.status];
        const isBusy = busyTaskId === task.id;
        return (
          <li
            key={task.id}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300 sm:p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    className={`text-base font-semibold ${
                      task.status === 'DONE'
                        ? 'text-slate-500 line-through'
                        : 'text-slate-900'
                    }`}
                  >
                    {task.title}
                  </h3>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </div>

                {task.description && (
                  <p className="whitespace-pre-wrap text-sm text-slate-600">
                    {task.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-slate-500">
                  {task.dueDate && <span>Due {formatDate(task.dueDate)}</span>}
                  <span>v{task.version}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                <label htmlFor={`status-${task.id}`} className="sr-only">
                  Status for {task.title}
                </label>
                <select
                  id={`status-${task.id}`}
                  value={task.status}
                  disabled={isBusy}
                  onChange={(e) => onStatusChange(task, e.target.value as TaskStatus)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-2 focus:outline-indigo-500/30 disabled:opacity-50"
                >
                  <option value="TODO">To do</option>
                  <option value="IN_PROGRESS">In progress</option>
                  <option value="DONE">Done</option>
                </select>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => onEdit(task)}
                >
                  Edit
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => onDelete(task)}
                >
                  Delete
                </Button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
