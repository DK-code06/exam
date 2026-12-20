import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export type AttemptStatus =
  | "in_progress"
  | "finished"
  | "violation"
  | "timed_out";

export const candidates = pgTable("candidates", {
  id: serial("id").primaryKey(),
  registerNumber: text("register_number").notNull().unique(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const attempts = pgTable(
  "attempts",
  {
    id: serial("id").primaryKey(),
    registerNumber: text("register_number")
      .notNull()
      .references(() => candidates.registerNumber, { onDelete: "cascade" }),
    pinUsed: text("pin_used"),
    status: text("status")
      .$type<AttemptStatus>()
      .notNull()
      .default("in_progress"),
    score: integer("score"),
    totalMarks: integer("total_marks"),
    startedAt: timestamp("started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    lastHeartbeat: timestamp("last_heartbeat", { withTimezone: true })
      .defaultNow()
      .notNull(),
    attemptNumber: integer("attempt_number").notNull(),
  },
  (table) => [
    index("attempts_register_number_idx").on(table.registerNumber),
    index("attempts_status_heartbeat_idx").on(
      table.status,
      table.lastHeartbeat
    ),
  ]
);

export type Candidate = typeof candidates.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
