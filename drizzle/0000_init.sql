CREATE TABLE IF NOT EXISTS "candidates" (
  "id" serial PRIMARY KEY NOT NULL,
  "register_number" text NOT NULL UNIQUE,
  "name" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "attempts" (
  "id" serial PRIMARY KEY NOT NULL,
  "register_number" text NOT NULL REFERENCES "candidates"("register_number") ON DELETE CASCADE,
  "pin_used" text,
  "status" text DEFAULT 'in_progress' NOT NULL,
  "score" integer,
  "total_marks" integer,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "finished_at" timestamp with time zone,
  "last_heartbeat" timestamp with time zone DEFAULT now() NOT NULL,
  "attempt_number" integer NOT NULL
);

CREATE INDEX IF NOT EXISTS "attempts_register_number_idx"
  ON "attempts" ("register_number");

CREATE INDEX IF NOT EXISTS "attempts_status_heartbeat_idx"
  ON "attempts" ("status", "last_heartbeat");
