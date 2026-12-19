#!/bin/sh
# Creates least-privilege database accounts. Runs once on first container start
# (mounted into /docker-entrypoint-initdb.d). Passwords come from the environment.
set -eu
: "${MYSQL_APP_PASSWORD:?MYSQL_APP_PASSWORD is required}"
: "${MYSQL_MIGRATOR_PASSWORD:?MYSQL_MIGRATOR_PASSWORD is required}"
mysql -uroot -p"${MYSQL_ROOT_PASSWORD}" <<SQL
CREATE USER IF NOT EXISTS 'app_runtime'@'%' IDENTIFIED BY '${MYSQL_APP_PASSWORD}';
CREATE USER IF NOT EXISTS 'app_migrator'@'%' IDENTIFIED BY '${MYSQL_MIGRATOR_PASSWORD}';
-- Runtime: data manipulation only. No DDL, no schema ownership.
GRANT SELECT, INSERT, UPDATE, DELETE ON taskmanager.* TO 'app_runtime'@'%';
-- Migrator: schema changes for Flyway. Not used by the running application.
GRANT CREATE, ALTER, DROP, INDEX, REFERENCES, SELECT, INSERT, UPDATE, DELETE ON taskmanager.* TO 'app_migrator'@'%';
FLUSH PRIVILEGES;
SQL
