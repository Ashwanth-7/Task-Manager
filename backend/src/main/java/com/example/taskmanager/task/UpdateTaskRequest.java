package com.example.taskmanager.task;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record UpdateTaskRequest(
        @Size(max = 200, message = "Title must be 200 characters or fewer.")
        String title,

        @Size(max = 2000, message = "Description must be 2000 characters or fewer.")
        String description,

        TaskStatus status,

        LocalDate dueDate,

        @NotNull(message = "Version is required.")
        @Min(value = 0, message = "Version must be non-negative.")
        Long version
) {
}
