#!/bin/sh
# Verifies constraints and least-privilege grants against a running MySQL 8 instance.
# Requires: MYSQL_ROOT_PASSWORD, MYSQL_APP_PASSWORD. Run after the migrations are applied.
# Test data is created and removed; run only against a local or test database.
set -u
: "${MYSQL_ROOT_PASSWORD:?}" "${MYSQL_APP_PASSWORD:?}"
HOST=${MYSQL_HOST:-127.0.0.1}
R="mysql -h$HOST -uroot -p$MYSQL_ROOT_PASSWORD taskmanager -N -s"
A="mysql -h$HOST -uapp_runtime -p$MYSQL_APP_PASSWORD taskmanager -N -s"
pass=0; fail=0
check(){ desc="$1"; expect="$2"; shift 2
  if "$@" >/dev/null 2>&1; then got=ok; else got=err; fi
  if [ "$got" = "$expect" ]; then pass=$((pass+1)); echo "PASS  $desc"; else fail=$((fail+1)); echo "FAIL  $desc (expected $expect, got $got)"; fi; }
$R -e "DELETE FROM tasks; DELETE FROM refresh_tokens; DELETE FROM users;"
$R -e "INSERT INTO users(email,password_hash) VALUES('alice@example.com','h'),('bob@example.com','h')"
ALICE=$($R -e "SELECT id FROM users WHERE email='alice@example.com'"); BOB=$($R -e "SELECT id FROM users WHERE email='bob@example.com'")
check "duplicate email rejected" err $R -e "INSERT INTO users(email,password_hash) VALUES('alice@example.com','h')"
check "uppercase email rejected" err $R -e "INSERT INTO users(email,password_hash) VALUES('Carol@Example.com','h')"
check "bad task status rejected" err $R -e "INSERT INTO tasks(user_id,title,status) VALUES($ALICE,'x','ARCHIVED')"
check "blank title rejected" err $R -e "INSERT INTO tasks(user_id,title) VALUES($ALICE,'   ')"
check "orphan task rejected (FK)" err $R -e "INSERT INTO tasks(user_id,title) VALUES(999999,'orphan')"
check "duplicate refresh token hash rejected" err $R -e "INSERT INTO refresh_tokens(user_id,family_id,token_hash,expires_at) VALUES($ALICE,UUID(),REPEAT('a',64),NOW()+INTERVAL 1 DAY),($ALICE,UUID(),REPEAT('a',64),NOW()+INTERVAL 1 DAY)"
check "valid task accepted" ok $R -e "INSERT INTO tasks(user_id,title,status) VALUES($ALICE,'Write plan','TODO')"
check "runtime reads/writes tasks" ok $A -e "INSERT INTO tasks(user_id,title) VALUES($BOB,'bob task'); UPDATE tasks SET status='DONE' WHERE user_id=$BOB; DELETE FROM tasks WHERE user_id=$BOB"
check "runtime cannot DROP" err $A -e "DROP TABLE tasks"
check "runtime cannot ALTER" err $A -e "ALTER TABLE tasks ADD COLUMN pwned INT"
check "runtime cannot CREATE" err $A -e "CREATE TABLE evil(x INT)"
check "runtime cannot CREATE USER" err $A -e "CREATE USER 'x'@'%' IDENTIFIED BY 'y'"
$R -e "INSERT INTO tasks(user_id,title) VALUES($BOB,'bob keeps this')"
check "deleting user cascades to their tasks" ok $R -e "DELETE FROM users WHERE id=$BOB"
$R -e "DELETE FROM tasks; DELETE FROM refresh_tokens; DELETE FROM users;"
echo "== $pass passed, $fail failed"; [ "$fail" = 0 ]
