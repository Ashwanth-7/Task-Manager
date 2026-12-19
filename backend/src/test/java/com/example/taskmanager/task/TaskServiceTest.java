package com.example.taskmanager.task;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.example.taskmanager.common.ConflictException;
import com.example.taskmanager.common.NotFoundException;
import com.example.taskmanager.user.User;
import com.example.taskmanager.user.UserRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

class TaskServiceTest {

    private TaskRepository taskRepository;
    private UserRepository userRepository;
    private TaskService taskService;
    private User alice;

    @BeforeEach
    void setUp() {
        taskRepository = mock(TaskRepository.class);
        userRepository = mock(UserRepository.class);
        taskService = new TaskService(taskRepository, userRepository);
        alice = new User("alice@example.com", "hash", "Alice");
    }

    @Test
    void listUsesAllowlistedSortAndClampsPageSize() {
        when(taskRepository.searchByUser(eq(1L), eq(TaskStatus.TODO), eq("demo"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        taskService.list(1L, TaskStatus.TODO, "  demo ", "passwordHash,asc", -2, 500);

        ArgumentCaptor<Pageable> captor = ArgumentCaptor.forClass(Pageable.class);
        verify(taskRepository).searchByUser(eq(1L), eq(TaskStatus.TODO), eq("demo"), captor.capture());
        Pageable pageable = captor.getValue();

        assertThat(pageable.getPageNumber()).isZero();
        assertThat(pageable.getPageSize()).isEqualTo(100);
        // Unknown sort field falls back to createdAt DESC.
        assertThat(pageable.getSort()).isEqualTo(Sort.by(Sort.Direction.DESC, "createdAt"));
    }

    @Test
    void getReturnsNotFoundWhenTaskMissingOrOwnedByAnotherUser() {
        when(taskRepository.findByIdAndUserId(99L, 2L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> taskService.get(2L, 99L))
                .isInstanceOf(NotFoundException.class);
    }

    @Test
    void createDefaultsStatusToTodoAndTrimsTitle() {
        when(userRepository.getReferenceById(1L)).thenReturn(alice);
        when(taskRepository.save(any(Task.class))).thenAnswer(inv -> inv.getArgument(0));

        TaskResponse response = taskService.create(
                1L, new CreateTaskRequest("  Write docs  ", "  details ", null, LocalDate.of(2026, 12, 31)));

        assertThat(response.title()).isEqualTo("Write docs");
        assertThat(response.description()).isEqualTo("details");
        assertThat(response.status()).isEqualTo(TaskStatus.TODO);
    }

    @Test
    void updateThrowsConflictOnStaleVersion() {
        Task task = new Task(alice, "Title", null, TaskStatus.TODO, null);
        when(taskRepository.findByIdAndUserId(10L, 1L)).thenReturn(Optional.of(task));

        assertThatThrownBy(() -> taskService.update(
                1L, 10L, new UpdateTaskRequest("New title", null, null, null, 5L)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void deleteThrowsNotFoundForAnotherUsersTask() {
        when(taskRepository.findByIdAndUserId(10L, 2L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> taskService.delete(2L, 10L))
                .isInstanceOf(NotFoundException.class);
    }
}
