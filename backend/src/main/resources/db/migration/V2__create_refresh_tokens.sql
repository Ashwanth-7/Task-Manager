CREATE TABLE refresh_tokens (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       BIGINT UNSIGNED NOT NULL,
  family_id     CHAR(36) NOT NULL,
  token_hash    CHAR(64) NOT NULL,
  expires_at    TIMESTAMP(6) NOT NULL,
  revoked_at    TIMESTAMP(6) NULL,
  created_at    TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT uq_refresh_token_hash UNIQUE (token_hash),
  CONSTRAINT fk_refresh_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX ix_refresh_user (user_id),
  INDEX ix_refresh_family (family_id)
);
