import type { TaskSort, TaskStatus } from '../../api/types';
import { inputBaseClasses } from '../../components/Field';

export interface TaskFiltersProps {
  status: TaskStatus | '';
  search: string;
  sort: TaskSort;
  onStatusChange: (status: TaskStatus | '') => void;
  onSearchChange: (search: string) => void;
  onSortChange: (sort: TaskSort) => void;
}

export function TaskFilters({
  status,
  search,
  sort,
  onStatusChange,
  onSearchChange,
  onSortChange,
}: TaskFiltersProps) {
  return (
    <section
      aria-label="Task filters"
      className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-12"
    >
      <div className="sm:col-span-6">
        <label htmlFor="task-search" className="mb-1 block text-xs font-medium text-slate-600">
          Search
        </label>
        <input
          id="task-search"
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search title or description..."
          className={inputBaseClasses}
        />
      </div>

      <div className="sm:col-span-3">
        <label htmlFor="task-status-filter" className="mb-1 block text-xs font-medium text-slate-600">
          Status
        </label>
        <select
          id="task-status-filter"
          value={status}
          onChange={(e) => onStatusChange(e.target.value as TaskStatus | '')}
          className={inputBaseClasses}
        >
          <option value="">All statuses</option>
          <option value="TODO">To do</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="DONE">Done</option>
        </select>
      </div>

      <div className="sm:col-span-3">
        <label htmlFor="task-sort" className="mb-1 block text-xs font-medium text-slate-600">
          Sort by
        </label>
        <select
          id="task-sort"
          value={sort}
          onChange={(e) => onSortChange(e.target.value as TaskSort)}
          className={inputBaseClasses}
        >
          <option value="createdAt,desc">Newest first</option>
          <option value="createdAt,asc">Oldest first</option>
          <option value="dueDate,asc">Due date (soonest)</option>
          <option value="dueDate,desc">Due date (latest)</option>
          <option value="title,asc">Title (A–Z)</option>
        </select>
      </div>
    </section>
  );
}
