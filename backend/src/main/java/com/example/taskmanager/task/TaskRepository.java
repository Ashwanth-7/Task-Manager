package com.example.taskmanager.task;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TaskRepository extends JpaRepository<Task, Long> {

    Optional<Task> findByIdAndUserId(Long id, Long userId);

    @Query("""
            select t from Task t
            where t.user.id = :userId
              and (:status is null or t.status = :status)
              and (:search is null
                   or lower(t.title) like lower(concat('%', :search, '%'))
                   or lower(coalesce(t.description, '')) like lower(concat('%', :search, '%')))
            """)
    Page<Task> searchByUser(
            @Param("userId") Long userId,
            @Param("status") TaskStatus status,
            @Param("search") String search,
            Pageable pageable
    );
}
