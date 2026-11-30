// Initial PostgreSQL schema for EduPro.
//
// Conventions: uuid primary keys (gen_random_uuid), timestamptz for every
// date (dates of birth, due dates and attendance days are stored as UTC
// midnight, as before), created_at/updated_at on most tables, foreign keys
// for every reference. Small value objects that are always read with their
// parent (a parent's contact details, school settings, exam subject marks,
// bus stops, an application's status history) are jsonb.

exports.up = async function up(knex) {
  const now = knex.fn.now();
  const uuid = knex.raw("gen_random_uuid()");
  const stamps = (t) => {
    t.timestamp("created_at", { useTz: true }).notNullable().defaultTo(now);
    t.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(now);
  };
  const id = (t) => t.uuid("id").primary().defaultTo(uuid);
  const ref = (t, name, table, { nullable = false, onDelete = "RESTRICT" } = {}) => {
    const c = t.uuid(name);
    if (!nullable) c.notNullable();
    c.references("id").inTable(table).onDelete(onDelete);
    return c;
  };

  await knex.schema.createTable("schools", (t) => {
    id(t);
    t.string("name", 120).notNullable();
    t.string("code", 8).notNullable().unique();
    t.string("board", 40).notNullable().defaultTo("State Board");
    t.string("address", 300);
    t.string("city", 80);
    t.string("phone", 20);
    t.string("email", 254);
    t.string("principal_name", 120);
    t.boolean("active").notNullable().defaultTo(true);
    t.jsonb("settings").notNullable().defaultTo("{}");
    stamps(t);
    t.index(["name"]);
  });

  // Photos (students and users), stored as small re-encoded JPEGs.
  await knex.schema.createTable("photos", (t) => {
    id(t);
    t.string("kind", 20).notNullable(); // "student" | "user"
    t.uuid("owner_id").notNullable();
    t.binary("data").notNullable();
    t.string("content_type", 40).notNullable().defaultTo("image/jpeg");
    t.boolean("demo").notNullable().defaultTo(false);
    t.timestamp("created_at", { useTz: true }).notNullable().defaultTo(now);
  });

  await knex.schema.createTable("transport_routes", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    t.string("name", 60).notNullable();
    t.string("vehicle_number", 20);
    t.string("driver_name", 80);
    t.string("driver_phone", 20);
    t.string("attendant_name", 80);
    t.string("attendant_phone", 20);
    t.integer("capacity").notNullable();
    t.jsonb("stops").notNullable().defaultTo("[]");
    t.boolean("active").notNullable().defaultTo(true);
    stamps(t);
    t.unique(["school_id", "name"]);
  });

  const personal = (t) => {
    t.string("first_name", 60).notNullable();
    t.string("middle_name", 60);
    t.string("last_name", 60).notNullable();
    t.timestamp("date_of_birth", { useTz: true }).notNullable();
    t.string("gender", 10).notNullable();
    t.string("blood_group", 5);
    t.string("nationality", 60);
    t.string("address", 500).notNullable();
    t.string("previous_school", 200);
    t.jsonb("father");
    t.jsonb("mother");
    t.jsonb("guardian");
    t.jsonb("emergency_contact");
    t.string("dedupe_key", 200).notNullable();
  };

  await knex.schema.createTable("admissions", (t) => {
    id(t);
    t.string("application_number", 30).notNullable().unique();
    ref(t, "school_id", "schools");
    personal(t);
    t.string("class_applied", 5).notNullable();
    t.string("academic_year", 9).notNullable();
    t.string("status", 30).notNullable().defaultTo("submitted");
    t.jsonb("status_history").notNullable().defaultTo("[]");
    t.uuid("student_id"); // FK added after students exists
    t.boolean("is_active_application").notNullable().defaultTo(true);
    stamps(t);
    t.index(["status", "created_at"]);
    t.index(["created_at"]);
    t.index(["school_id", "created_at"]);
  });
  await knex.raw("create unique index admissions_active_dedupe on admissions (dedupe_key, academic_year) where is_active_application");

  await knex.schema.createTable("students", (t) => {
    id(t);
    t.string("admission_number", 30).notNullable().unique();
    ref(t, "school_id", "schools");
    personal(t);
    t.string("email", 254);
    t.string("phone", 20);
    t.string("transport", 20);
    t.string("bus_route", 60);
    ref(t, "transport_route_id", "transport_routes", { nullable: true, onDelete: "SET NULL" });
    t.string("transport_stop", 80);
    t.uuid("photo_id").references("id").inTable("photos").onDelete("SET NULL");
    t.timestamp("photo_updated_at", { useTz: true });
    t.timestamp("admission_date", { useTz: true }).notNullable().defaultTo(now);
    t.string("academic_year", 9).notNullable();
    t.string("class_name", 5).notNullable();
    t.string("section", 5);
    t.integer("roll_number");
    t.string("medical_notes", 2000);
    t.string("status", 20).notNullable().defaultTo("active");
    ref(t, "admission_id", "admissions", { nullable: true, onDelete: "SET NULL" });
    t.timestamp("deleted_at", { useTz: true });
    t.integer("version").notNullable().defaultTo(0);
    stamps(t);
    t.index(["school_id", "deleted_at", "class_name", "section"]);
    t.index(["dedupe_key"]);
    t.index(["deleted_at", "last_name", "first_name"]);
    t.index(["deleted_at", "status"]);
    t.index(["transport_route_id"]);
  });
  await knex.raw("create unique index students_roll_unique on students (school_id, academic_year, class_name, coalesce(section, ''), roll_number) where roll_number is not null");
  await knex.schema.alterTable("admissions", (t) => {
    t.foreign("student_id").references("id").inTable("students").onDelete("SET NULL");
  });

  await knex.schema.createTable("users", (t) => {
    id(t);
    t.string("username", 40).notNullable().unique();
    t.string("name", 120);
    t.string("password_hash", 100).notNullable();
    t.string("role", 20).notNullable().defaultTo("admin");
    t.specificType("grants", "text[]").notNullable().defaultTo("{}");
    ref(t, "student_id", "students", { nullable: true, onDelete: "SET NULL" });
    t.string("phone", 20);
    t.uuid("photo_id").references("id").inTable("photos").onDelete("SET NULL");
    t.timestamp("photo_updated_at", { useTz: true });
    t.boolean("active").notNullable().defaultTo(true);
    t.integer("failed_logins").notNullable().defaultTo(0);
    t.timestamp("locked_until", { useTz: true });
    t.timestamp("last_login_at", { useTz: true });
    stamps(t);
    t.index(["role"]);
  });
  await knex.raw("create unique index users_student_unique on users (student_id) where student_id is not null");

  // A teacher's classes; a section left empty means every section.
  await knex.schema.createTable("user_assignments", (t) => {
    id(t);
    ref(t, "user_id", "users", { onDelete: "CASCADE" });
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.string("class_name", 5).notNullable();
    t.string("section", 5);
    t.integer("position").notNullable().defaultTo(0);
    t.index(["user_id"]);
    t.index(["school_id", "class_name"]);
  });
  // Principals, librarians and school admins: the schools they work for.
  await knex.schema.createTable("user_schools", (t) => {
    ref(t, "user_id", "users", { onDelete: "CASCADE" });
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.integer("position").notNullable().defaultTo(0);
    t.primary(["user_id", "school_id"]);
    t.index(["school_id"]);
  });
  // Parents: their children.
  await knex.schema.createTable("user_children", (t) => {
    ref(t, "user_id", "users", { onDelete: "CASCADE" });
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    t.integer("position").notNullable().defaultTo(0);
    t.primary(["user_id", "student_id"]);
    t.index(["student_id"]);
  });

  await knex.schema.createTable("sessions", (t) => {
    id(t);
    t.string("token_hash", 100).notNullable().unique();
    ref(t, "user_id", "users", { onDelete: "CASCADE" });
    t.timestamp("expires_at", { useTz: true }).notNullable();
    t.string("ip", 64);
    t.string("user_agent", 300);
    stamps(t);
    t.index(["user_id"]);
    t.index(["expires_at"]);
  });

  // Sequences for application, admission and receipt numbers.
  await knex.schema.createTable("counters", (t) => {
    t.string("key", 120).primary();
    t.integer("seq").notNullable().defaultTo(0);
  });

  await knex.schema.createTable("access_shares", (t) => {
    id(t);
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    ref(t, "owner_school_id", "schools", { onDelete: "CASCADE" });
    ref(t, "requester_id", "users", { onDelete: "CASCADE" });
    t.specificType("scopes", "text[]").notNullable();
    t.string("reason", 500).notNullable();
    t.integer("days").notNullable().defaultTo(30);
    t.string("status", 20).notNullable().defaultTo("pending");
    t.timestamp("expires_at", { useTz: true });
    ref(t, "decided_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.timestamp("decided_at", { useTz: true });
    t.string("decision_note", 500);
    stamps(t);
    t.index(["requester_id", "student_id", "status"]);
    t.index(["owner_school_id", "status", "created_at"]);
  });

  await knex.schema.createTable("announcements", (t) => {
    id(t);
    t.string("title", 160).notNullable();
    t.string("body", 4000).notNullable();
    ref(t, "school_id", "schools", { nullable: true, onDelete: "CASCADE" });
    t.string("class_name", 5);
    t.string("audience", 20).notNullable().defaultTo("everyone");
    t.boolean("pinned").notNullable().defaultTo(false);
    t.timestamp("event_date", { useTz: true });
    t.timestamp("expires_at", { useTz: true });
    ref(t, "author_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.index(["school_id", "created_at"]);
  });

  await knex.schema.createTable("attendance", (t) => {
    id(t);
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.timestamp("date", { useTz: true }).notNullable();
    t.string("status", 20).notNullable();
    t.string("note", 200);
    stamps(t);
    t.unique(["student_id", "date"]);
    t.index(["school_id", "date"]);
  });

  await knex.schema.createTable("audit_logs", (t) => {
    id(t);
    t.timestamp("at", { useTz: true }).notNullable().defaultTo(now);
    t.string("event", 60).notNullable();
    ref(t, "actor_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.string("actor_name", 120);
    t.string("actor_role", 20);
    t.string("ip", 64);
    t.string("request_id", 100);
    t.jsonb("details");
    t.index(["at"]);
    t.index(["event", "at"]);
    t.index(["actor_id", "at"]);
  });

  await knex.schema.createTable("books", (t) => {
    id(t);
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.string("title", 200).notNullable();
    t.string("author", 120);
    t.string("isbn", 20);
    t.string("category", 60);
    t.string("publisher", 120);
    t.string("shelf", 30);
    t.integer("copies").notNullable();
    t.integer("issued").notNullable().defaultTo(0);
    stamps(t);
    t.index(["school_id", "title"]);
    t.index(["school_id", "isbn"]);
  });

  await knex.schema.createTable("book_issues", (t) => {
    id(t);
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    ref(t, "book_id", "books", { onDelete: "CASCADE" });
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    t.timestamp("issued_at", { useTz: true }).notNullable();
    t.timestamp("due_at", { useTz: true }).notNullable();
    t.timestamp("returned_at", { useTz: true });
    t.decimal("fine", 12, 2).notNullable().defaultTo(0);
    t.string("fine_status", 10).notNullable().defaultTo("none");
    ref(t, "issued_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.integer("renewals").notNullable().defaultTo(0);
    t.timestamp("reminded_at", { useTz: true });
    t.timestamp("fine_settled_at", { useTz: true });
    ref(t, "returned_to_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.index(["school_id", "returned_at", "due_at"]);
    t.index(["student_id", "returned_at"]);
    t.index(["book_id"]);
  });

  await knex.schema.createTable("book_reservations", (t) => {
    id(t);
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    ref(t, "book_id", "books", { onDelete: "CASCADE" });
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    ref(t, "requested_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.string("status", 20).notNullable().defaultTo("waiting");
    t.timestamp("ready_at", { useTz: true });
    t.timestamp("ready_until", { useTz: true });
    stamps(t);
    t.index(["book_id", "status", "created_at"]);
    t.index(["student_id", "status"]);
  });
  await knex.raw("create unique index book_reservations_open on book_reservations (book_id, student_id) where status in ('waiting', 'ready')");

  await knex.schema.createTable("certificates", (t) => {
    id(t);
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    t.string("type", 20).notNullable();
    t.string("serial_number", 60).notNullable().unique();
    t.string("verification_code", 40).notNullable().unique();
    t.timestamp("issued_at", { useTz: true }).notNullable();
    ref(t, "issued_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.string("purpose", 200);
    t.jsonb("snapshot").notNullable();
    t.timestamp("leaving_date", { useTz: true });
    t.string("reason", 200);
    t.string("conduct", 60);
    t.string("remarks", 500);
    t.boolean("dues_cleared");
    t.string("previous_status", 20);
    t.string("status", 20).notNullable().defaultTo("issued");
    t.timestamp("cancelled_at", { useTz: true });
    t.string("cancel_reason", 300);
    stamps(t);
    t.index(["school_id", "type", "issued_at"]);
    t.index(["student_id", "type", "status"]);
  });

  await knex.schema.createTable("exam_results", (t) => {
    id(t);
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.string("academic_year", 9).notNullable();
    t.string("exam", 60).notNullable();
    t.timestamp("exam_date", { useTz: true });
    t.jsonb("subjects").notNullable();
    t.string("remarks", 500);
    t.string("status", 20).notNullable().defaultTo("draft");
    t.timestamp("published_at", { useTz: true });
    ref(t, "published_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.unique(["student_id", "academic_year", "exam"]);
    t.index(["school_id", "academic_year", "exam", "status"]);
  });

  await knex.schema.createTable("fee_invoices", (t) => {
    id(t);
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.string("academic_year", 9).notNullable();
    t.string("title", 80).notNullable();
    t.decimal("amount", 12, 2).notNullable();
    t.timestamp("due_date", { useTz: true }).notNullable();
    t.integer("version").notNullable().defaultTo(0);
    stamps(t);
    t.index(["student_id", "academic_year", "due_date"]);
    t.index(["school_id", "due_date"]);
  });
  await knex.schema.createTable("fee_payments", (t) => {
    id(t);
    ref(t, "invoice_id", "fee_invoices", { onDelete: "CASCADE" });
    t.decimal("amount", 12, 2).notNullable();
    t.timestamp("paid_at", { useTz: true }).notNullable();
    t.string("method", 20).notNullable();
    t.string("reference", 60);
    t.string("receipt_number", 60).notNullable();
    stamps(t);
    t.index(["invoice_id"]);
    t.index(["paid_at"]);
  });

  await knex.schema.createTable("homework", (t) => {
    id(t);
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.string("class_name", 5).notNullable();
    t.string("section", 5);
    t.string("subject", 60).notNullable();
    t.string("title", 160).notNullable();
    t.string("details", 4000);
    t.timestamp("due_date", { useTz: true }).notNullable();
    t.integer("max_marks");
    t.boolean("online_submission").notNullable().defaultTo(false);
    ref(t, "author_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.index(["school_id", "class_name", "section", "due_date"]);
  });
  await knex.schema.createTable("homework_submissions", (t) => {
    id(t);
    ref(t, "homework_id", "homework", { onDelete: "CASCADE" });
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.string("text", 8000);
    t.string("link", 500);
    ref(t, "submitted_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.timestamp("submitted_at", { useTz: true }).notNullable();
    t.boolean("late").notNullable().defaultTo(false);
    t.string("status", 20).notNullable().defaultTo("submitted");
    t.decimal("marks", 8, 2);
    t.string("feedback", 2000);
    ref(t, "graded_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.timestamp("graded_at", { useTz: true });
    stamps(t);
    t.unique(["homework_id", "student_id"]);
    t.index(["student_id", "created_at"]);
  });

  await knex.schema.createTable("leave_requests", (t) => {
    id(t);
    ref(t, "student_id", "students", { onDelete: "CASCADE" });
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.timestamp("from", { useTz: true }).notNullable();
    t.timestamp("to", { useTz: true }).notNullable();
    t.string("reason", 500).notNullable();
    t.string("status", 20).notNullable().defaultTo("pending");
    ref(t, "requested_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    ref(t, "decided_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.timestamp("decided_at", { useTz: true });
    t.string("note", 300);
    stamps(t);
    t.index(["student_id", "from"]);
    t.index(["school_id", "status"]);
  });

  await knex.schema.createTable("notifications", (t) => {
    id(t);
    ref(t, "user_id", "users", { onDelete: "CASCADE" });
    t.string("type", 20).notNullable().defaultTo("general");
    t.string("title", 160).notNullable();
    t.string("body", 1000);
    t.string("link", 300);
    t.timestamp("read_at", { useTz: true });
    stamps(t);
    t.index(["user_id", "created_at"]);
    t.index(["user_id", "read_at"]);
    t.index(["created_at"]);
  });

  await knex.schema.createTable("timetable_entries", (t) => {
    id(t);
    ref(t, "school_id", "schools", { onDelete: "CASCADE" });
    t.string("class_name", 5).notNullable();
    t.string("section", 5).notNullable().defaultTo("");
    t.integer("day").notNullable();
    t.integer("period").notNullable();
    t.string("subject", 60).notNullable();
    ref(t, "teacher_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.string("room", 30);
    stamps(t);
    t.unique(["school_id", "class_name", "section", "day", "period"]);
  });
  await knex.raw("create unique index timetable_teacher_slot on timetable_entries (teacher_id, day, period) where teacher_id is not null");
  await knex.raw("create unique index timetable_room_slot on timetable_entries (school_id, room, day, period) where room is not null and room <> ''");
};

exports.down = async function down(knex) {
  for (const t of [
    "timetable_entries", "notifications", "leave_requests", "homework_submissions", "homework", "fee_payments", "fee_invoices",
    "exam_results", "certificates", "book_reservations", "book_issues", "books", "audit_logs", "attendance", "announcements",
    "access_shares", "counters", "sessions", "user_children", "user_schools", "user_assignments", "users",
  ]) await knex.schema.dropTableIfExists(t);
  await knex.raw("alter table if exists admissions drop constraint if exists admissions_student_id_foreign");
  for (const t of ["students", "admissions", "transport_routes", "photos", "schools"]) await knex.schema.dropTableIfExists(t);
};
