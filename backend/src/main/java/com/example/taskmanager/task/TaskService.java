package com.example.taskmanager.task;

import com.example.taskmanager.common.ConflictException;
import com.example.taskmanager.common.NotFoundException;
import com.example.taskmanager.common.PagedResponse;
import com.example.taskmanager.user.User;
import com.example.taskmanager.user.UserRepository;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TaskService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of("createdAt", "dueDate", "title");

    private final TaskRepository taskRepository;
    private final UserRepository userRepository;

    public TaskService(TaskRepository taskRepository, UserRepository userRepository) {
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public PagedResponse<TaskResponse> list(
            Long userId,
            TaskStatus status,
            String query,
            String sortParam,
            int page,
            int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), MAX_PAGE_SIZE);
        Sort sort = parseSort(sortParam);
        Pageable pageable = PageRequest.of(safePage, safeSize, sort);

        String normalizedSearch = (query == null || query.isBlank()) ? null : query.trim();
        Page<TaskResponse> results = taskRepository
                .searchByUser(userId, status, normalizedSearch, pageable)
                .map(TaskResponse::from);
        return PagedResponse.from(results);
    }

    @Transactional(readOnly = true)
    public TaskResponse get(Long userId, Long taskId) {
        Task task = findOwnedTask(userId, taskId);
        return TaskResponse.from(task);
    }

    @Transactional
    public TaskResponse create(Long userId, CreateTaskRequest request) {
        User owner = userRepository.getReferenceById(userId);
        String title = request.title().trim();
        if (title.isEmpty()) {
            throw new IllegalArgumentException("Title is required.");
        }
        String description = normalizeOptional(request.description());
        TaskStatus status = request.status() != null ? request.status() : TaskStatus.TODO;

        Task saved = taskRepository.save(new Task(owner, title, description, status, request.dueDate()));
        return TaskResponse.from(saved);
    }

    @Transactional
    public TaskResponse update(Long userId, Long taskId, UpdateTaskRequest request) {
        Task task = findOwnedTask(userId, taskId);
        if (task.getVersion() != request.version()) {
            throw new ConflictException("Task was modified elsewhere. Please reload and try again.");
        }

        if (request.title() != null) {
            String trimmedTitle = request.title().trim();
            if (trimmedTitle.isEmpty()) {
                throw new IllegalArgumentException("Title must not be blank.");
            }
            task.updateTitle(trimmedTitle);
        }
        if (request.description() != null) {
            task.updateDescription(normalizeOptional(request.description()));
        }
        if (request.status() != null) {
            task.updateStatus(request.status());
        }
        if (request.dueDate() != null) {
            task.updateDueDate(request.dueDate());
        }

        Task saved = taskRepository.saveAndFlush(task);
        return TaskResponse.from(saved);
    }

    @Transactional
    public void delete(Long userId, Long taskId) {
        Task task = findOwnedTask(userId, taskId);
        taskRepository.delete(task);
    }

    private Task findOwnedTask(Long userId, Long taskId) {
        // Always return 404 (never 403) when a task does not exist or belongs to another user.
        return taskRepository.findByIdAndUserId(taskId, userId)
                .orElseThrow(() -> new NotFoundException("Task not found."));
    }

    private static Sort parseSort(String sortParam) {
        if (sortParam == null || sortParam.isBlank()) {
            return Sort.by(Sort.Direction.DESC, "createdAt");
        }
        String[] parts = sortParam.split(",", 2);
        String field = parts[0].trim();
        if (!ALLOWED_SORT_FIELDS.contains(field)) {
            return Sort.by(Sort.Direction.DESC, "createdAt");
        }
        Sort.Direction direction = (parts.length > 1 && "asc".equalsIgnoreCase(parts[1].trim()))
                ? Sort.Direction.ASC
                : Sort.Direction.DESC;
        return Sort.by(direction, field);
    }

    private static String normalizeOptional(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
