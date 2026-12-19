package com.example.taskmanager.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
        @NotBlank(message = "Email is required.")
        @Email(message = "Enter a valid email address.")
        @Size(max = 254, message = "Email must be 254 characters or fewer.")
        String email,

        @NotBlank(message = "Password is required.")
        @Size(max = 128, message = "Password must be 128 characters or fewer.")
        String password
) {
    @Override
    public String toString() {
        return "LoginRequest[redacted]";
    }
}
