CREATE TABLE tasks (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      BIGINT UNSIGNED NOT NULL,
  title        VARCHAR(200) NOT NULL,
  description  VARCHAR(2000) NULL,
  status       VARCHAR(20) NOT NULL DEFAULT 'TODO',
  due_date     DATE NULL,
  version      BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at   TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at   TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_tasks_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT ck_tasks_status CHECK (status IN ('TODO','IN_PROGRESS','DONE')),
  CONSTRAINT ck_tasks_title CHECK (CHAR_LENGTH(TRIM(title)) > 0),
  INDEX ix_tasks_user_status (user_id, status),
  INDEX ix_tasks_user_created (user_id, created_at)
);
