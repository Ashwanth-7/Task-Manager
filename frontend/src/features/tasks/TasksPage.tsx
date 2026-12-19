import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import type {
  CreateTaskRequest,
  PagedResponse,
  Task,
  TaskSort,
  TaskStatus,
  UpdateTaskRequest,
} from '../../api/types';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { TaskFilters } from './TaskFilters';
import { TaskForm } from './TaskForm';
import { TaskList } from './TaskList';
import { createTask, deleteTask, listTasks, updateTask } from './taskApi';

const PAGE_SIZE = 10;

export function TasksPage() {
  const [pageData, setPageData] = useState<PagedResponse<Task> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<TaskSort>('createdAt,desc');
  const [page, setPage] = useState(0);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [busyTaskId, setBusyTaskId] = useState<number | null>(null);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listTasks({
        status: statusFilter,
        q: search,
        sort,
        page,
        size: PAGE_SIZE,
      });
      setPageData(data);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to load tasks. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, sort, page]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  function handleStatusFilterChange(next: TaskStatus | '') {
    setStatusFilter(next);
    setPage(0);
  }

  function handleSearchChange(next: string) {
    setSearch(next);
    setPage(0);
  }

  function handleSortChange(next: TaskSort) {
    setSort(next);
    setPage(0);
  }

  async function handleCreate(payload: CreateTaskRequest) {
    await createTask(payload);
    setShowCreateForm(false);
    setNotice('Task created.');
    setPage(0);
    await loadTasks();
  }

  async function handleUpdate(id: number, payload: UpdateTaskRequest) {
    await updateTask(id, payload);
    setEditingTask(null);
    setNotice('Task updated.');
    await loadTasks();
  }

  async function handleQuickStatusChange(task: Task, nextStatus: TaskStatus) {
    if (task.status === nextStatus) {
      return;
    }
    setError(null);
    setNotice(null);
    setBusyTaskId(task.id);
    try {
      const updated = await updateTask(task.id, {
        status: nextStatus,
        version: task.version,
      });
      setPageData((prev) =>
        prev
          ? {
              ...prev,
              content: prev.content.map((item) =>
                item.id === updated.id ? updated : item,
              ),
            }
          : prev,
      );
      setNotice(`Marked "${updated.title}" as ${nextStatus.replace('_', ' ').toLowerCase()}.`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setError('This task was modified elsewhere. The list has been refreshed.');
        await loadTasks();
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to update task status.');
      }
    } finally {
      setBusyTaskId(null);
    }
  }

  async function handleDelete(task: Task) {
    setError(null);
    setNotice(null);
    setBusyTaskId(task.id);
    try {
      await deleteTask(task.id);
      setNotice(`Deleted "${task.title}".`);
      if (editingTask?.id === task.id) {
        setEditingTask(null);
      }
      await loadTasks();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to delete task.');
      }
    } finally {
      setBusyTaskId(null);
    }
  }

  const tasks = pageData?.content ?? [];
  const hasFilters = Boolean(statusFilter || search.trim());

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My tasks</h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {pageData
              ? `${pageData.totalElements} ${pageData.totalElements === 1 ? 'task' : 'tasks'}`
              : 'Loading your workspace...'}
          </p>
        </div>

        {!showCreateForm && !editingTask && (
          <Button onClick={() => setShowCreateForm(true)}>New task</Button>
        )}
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      {error && (
        <Alert variant="error" onDismiss={() => setError(null)}>
          <div className="flex flex-wrap items-center gap-3">
            <span>{error}</span>
            <Button variant="secondary" size="sm" onClick={() => void loadTasks()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {showCreateForm && (
        <TaskForm
          onCreate={handleCreate}
          onCancel={() => setShowCreateForm(false)}
        />
      )}

      {editingTask && (
        <TaskForm
          key={`${editingTask.id}-${editingTask.version}`}
          task={editingTask}
          onUpdate={handleUpdate}
          onCancel={() => setEditingTask(null)}
          onConflictReload={async () => {
            setEditingTask(null);
            await loadTasks();
          }}
        />
      )}

      <TaskFilters
        status={statusFilter}
        search={search}
        sort={sort}
        onStatusChange={handleStatusFilterChange}
        onSearchChange={handleSearchChange}
        onSortChange={handleSortChange}
      />

      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="space-y-3"
        >
          <span className="sr-only">Loading tasks...</span>
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      )}

      {!loading && !error && tasks.length === 0 && (
        <EmptyState
          title={hasFilters ? 'No matching tasks' : 'No tasks yet'}
          description={
            hasFilters
              ? 'Try clearing your search or status filter.'
              : 'Create your first task to start tracking what needs to get done.'
          }
          action={
            hasFilters ? (
              <Button
                variant="secondary"
                onClick={() => {
                  setStatusFilter('');
                  setSearch('');
                  setPage(0);
                }}
              >
                Clear filters
              </Button>
            ) : showCreateForm ? undefined : (
              <Button onClick={() => setShowCreateForm(true)}>Create task</Button>
            )
          }
        />
      )}

      {!loading && tasks.length > 0 && (
        <>
          <TaskList
            tasks={tasks}
            onEdit={(task) => {
              setShowCreateForm(false);
              setEditingTask(task);
            }}
            onDelete={(task) => void handleDelete(task)}
            onStatusChange={(task, nextStatus) =>
              void handleQuickStatusChange(task, nextStatus)
            }
            busyTaskId={busyTaskId}
          />

          {pageData && pageData.totalPages > 1 && (
            <nav
              aria-label="Pagination"
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"
            >
              <span className="text-slate-600">
                Page {pageData.page + 1} of {pageData.totalPages}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page <= 0}
                  onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pageData.page + 1 >= pageData.totalPages}
                  onClick={() => setPage((prev) => prev + 1)}
                >
                  Next
                </Button>
              </div>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
