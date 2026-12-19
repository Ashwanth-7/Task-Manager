import { useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import type { CreateTaskRequest, Task, TaskStatus, UpdateTaskRequest } from '../../api/types';
import { Alert } from '../../components/Alert';
import { Button } from '../../components/Button';
import { Field, inputBaseClasses } from '../../components/Field';

export interface TaskFormProps {
  task?: Task | null;
  onCreate?: (payload: CreateTaskRequest) => Promise<void>;
  onUpdate?: (id: number, payload: UpdateTaskRequest) => Promise<void>;
  onCancel: () => void;
  onConflictReload?: () => Promise<void>;
}

export function TaskForm({
  task = null,
  onCreate,
  onUpdate,
  onCancel,
  onConflictReload,
}: TaskFormProps) {
  const isEditing = task !== null;

  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'TODO');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isConflict, setIsConflict] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsConflict(false);

    const nextFieldErrors: Record<string, string> = {};
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      nextFieldErrors.title = 'Title is required.';
    } else if (trimmedTitle.length > 200) {
      nextFieldErrors.title = 'Title must be 200 characters or fewer.';
    }
    if (description.length > 2000) {
      nextFieldErrors.description = 'Description must be 2000 characters or fewer.';
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const normalizedDescription = description.trim() || null;
      const normalizedDueDate = dueDate || null;

      if (isEditing && task && onUpdate) {
        await onUpdate(task.id, {
          title: trimmedTitle,
          description: normalizedDescription,
          status,
          dueDate: normalizedDueDate,
          version: task.version,
        });
      } else if (onCreate) {
        await onCreate({
          title: trimmedTitle,
          description: normalizedDescription,
          status,
          dueDate: normalizedDueDate,
        });
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setIsConflict(true);
          setError(
            'This task was updated in another tab or session. Reload the latest version and try again.',
          );
        } else {
          setError(err.message);
        }
        if (Object.keys(err.fieldErrors).length > 0) {
          setFieldErrors(err.fieldErrors);
        }
      } else {
        setError('Unable to save task. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      noValidate
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-900">
          {isEditing ? 'Edit task' : 'New task'}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          className="text-sm font-medium text-slate-500 hover:text-slate-700"
        >
          Cancel
        </button>
      </div>

      {error && (
        <Alert variant="error">
          <div className="space-y-2">
            <p>{error}</p>
            {isConflict && onConflictReload && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void onConflictReload()}
              >
                Reload latest task
              </Button>
            )}
          </div>
        </Alert>
      )}

      <Field id="task-title" label="Title" error={fieldErrors.title} required>
        <input
          id="task-title"
          name="title"
          type="text"
          maxLength={200}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputBaseClasses}
          aria-invalid={Boolean(fieldErrors.title)}
          aria-describedby={fieldErrors.title ? 'task-title-error' : undefined}
          placeholder="Prepare sprint demo"
        />
      </Field>

      <Field
        id="task-description"
        label="Description"
        hint={`${description.length}/2000 characters`}
        error={fieldErrors.description}
      >
        <textarea
          id="task-description"
          name="description"
          rows={3}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className={inputBaseClasses}
          aria-invalid={Boolean(fieldErrors.description)}
          aria-describedby={
            fieldErrors.description ? 'task-description-error' : 'task-description-hint'
          }
          placeholder="Add details or acceptance criteria..."
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field id="task-status" label="Status" error={fieldErrors.status}>
          <select
            id="task-status"
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
            className={inputBaseClasses}
          >
            <option value="TODO">To do</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="DONE">Done</option>
          </select>
        </Field>

        <Field id="task-due-date" label="Due date" error={fieldErrors.dueDate}>
          <input
            id="task-due-date"
            name="dueDate"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className={inputBaseClasses}
          />
        </Field>
      </div>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" isLoading={submitting}>
          {isEditing ? 'Save changes' : 'Create task'}
        </Button>
      </div>
    </form>
  );
}
