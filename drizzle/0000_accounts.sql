CREATE TABLE users (id TEXT PRIMARY KEY NOT NULL, username TEXT NOT NULL, username_key TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, salt TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('learner','admin')), created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE site_owner (id INTEGER PRIMARY KEY CHECK(id=1), user_id TEXT NOT NULL UNIQUE REFERENCES users(id), platform_user_id TEXT);
--> statement-breakpoint
CREATE TABLE login_sessions (token_hash TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX login_sessions_user ON login_sessions(user_id);
--> statement-breakpoint
CREATE TABLE learner_progress (user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id), snapshot TEXT NOT NULL, revision INTEGER NOT NULL, mutation_id TEXT NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE sync_receipts (user_id TEXT NOT NULL REFERENCES users(id), mutation_id TEXT NOT NULL, revision INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(user_id,mutation_id));
--> statement-breakpoint
CREATE TABLE shared_library (id TEXT PRIMARY KEY NOT NULL, document TEXT NOT NULL, revision INTEGER NOT NULL, updated_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE auth_limits (id TEXT PRIMARY KEY NOT NULL, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL);
