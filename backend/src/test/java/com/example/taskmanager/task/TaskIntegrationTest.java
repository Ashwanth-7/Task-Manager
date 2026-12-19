package com.example.taskmanager.task;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import java.util.Base64;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.MySQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class TaskIntegrationTest {

    @Container
    static final MySQLContainer<?> MYSQL = new MySQLContainer<>("mysql:8.0")
            .withDatabaseName("taskmanager")
            .withUsername("test_user")
            .withPassword("test_pass");

    @DynamicPropertySource
    static void configureProperties(DynamicPropertyRegistry registry) {
        String secret = Base64.getEncoder()
                .encodeToString("integration-test-secret-at-least-32-bytes!".getBytes());
        registry.add("spring.datasource.url", MYSQL::getJdbcUrl);
        registry.add("spring.datasource.username", MYSQL::getUsername);
        registry.add("spring.datasource.password", MYSQL::getPassword);
        registry.add("spring.flyway.url", MYSQL::getJdbcUrl);
        registry.add("spring.flyway.user", MYSQL::getUsername);
        registry.add("spring.flyway.password", MYSQL::getPassword);
        registry.add("app.jwt.secret", () -> secret);
        registry.add("app.cookies.secure", () -> "false");
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void enforcesOwnershipWith404AndSupportsOptimisticLocking() throws Exception {
        // Unauthenticated requests are denied.
        mockMvc.perform(get("/api/tasks")).andExpect(status().isUnauthorized());

        Cookie aliceAccess = registerAndLogin("alice-tasks@example.com", "strong-password-123");
        Cookie bobAccess = registerAndLogin("bob-tasks@example.com", "strong-password-456");

        // Alice creates a task.
        MvcResult createResult = mockMvc.perform(post("/api/tasks")
                        .with(csrf())
                        .cookie(aliceAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Alice private task",
                                "description", "Only Alice should see this",
                                "status", "TODO"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.version").value(0))
                .andReturn();

        JsonNode created = objectMapper.readTree(createResult.getResponse().getContentAsString());
        long taskId = created.get("id").asLong();

        // Bob cannot read, update, or delete Alice's task (always 404, never 403).
        mockMvc.perform(get("/api/tasks/{id}", taskId).cookie(bobAccess))
                .andExpect(status().isNotFound());

        mockMvc.perform(patch("/api/tasks/{id}", taskId)
                        .with(csrf())
                        .cookie(bobAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Tampered",
                                "version", 0))))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/tasks/{id}", taskId)
                        .with(csrf())
                        .cookie(bobAccess))
                .andExpect(status().isNotFound());

        // Bob's list does not include Alice's task.
        mockMvc.perform(get("/api/tasks").cookie(bobAccess))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));

        // Alice updates task with version 0 -> succeeds, version increments to 1.
        mockMvc.perform(patch("/api/tasks/{id}", taskId)
                        .with(csrf())
                        .cookie(aliceAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "status", "DONE",
                                "version", 0))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DONE"))
                .andExpect(jsonPath("$.version").value(1));

        // Stale update with version 0 -> 409 Conflict.
        mockMvc.perform(patch("/api/tasks/{id}", taskId)
                        .with(csrf())
                        .cookie(aliceAccess)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Stale write",
                                "version", 0))))
                .andExpect(status().isConflict());

        // Alice deletes her task.
        mockMvc.perform(delete("/api/tasks/{id}", taskId)
                        .with(csrf())
                        .cookie(aliceAccess))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/tasks/{id}", taskId).cookie(aliceAccess))
                .andExpect(status().isNotFound());
    }

    private Cookie registerAndLogin(String email, String password) throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password))))
                .andExpect(status().isCreated());

        MvcResult loginResult = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password))))
                .andExpect(status().isOk())
                .andReturn();

        return loginResult.getResponse().getCookie("TM_ACCESS");
    }
}
