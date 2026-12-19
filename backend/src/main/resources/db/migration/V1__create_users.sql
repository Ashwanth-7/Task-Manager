CREATE TABLE users (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email           VARCHAR(254) NOT NULL,
  password_hash   VARCHAR(255) NOT NULL,
  display_name    VARCHAR(100) NULL,
  failed_logins   INT UNSIGNED NOT NULL DEFAULT 0,
  locked_until    TIMESTAMP(6) NULL,
  created_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_users_email UNIQUE (email),
  -- Compare as bytes: the column's case-insensitive collation would otherwise make this always true.
  CONSTRAINT ck_users_email_lower CHECK (CAST(email AS BINARY) = CAST(LOWER(email) AS BINARY)),
  CONSTRAINT ck_users_email_nonempty CHECK (CHAR_LENGTH(email) > 0)
);
