// Exams, messaging, wellbeing, front office, staff, gallery, enquiries and
// lesson plans.
exports.up = async function up(knex) {
  const now = knex.fn.now();
  const uuid = knex.raw("gen_random_uuid()");
  const id = (t) => t.uuid("id").primary().defaultTo(uuid);
  const stamps = (t) => {
    t.timestamp("created_at", { useTz: true }).notNullable().defaultTo(now);
    t.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(now);
  };
  const ref = (t, name, table, { nullable = false, onDelete = "CASCADE" } = {}) => {
    const c = t.uuid(name);
    if (!nullable) c.notNullable();
    c.references("id").inTable(table).onDelete(onDelete);
    return c;
  };

  // ---- Exams ------------------------------------------------------------
  // The subjects taught in a class (and, optionally, who teaches them).
  await knex.schema.createTable("subjects", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    t.string("class_name", 5).notNullable();
    t.string("name", 60).notNullable();
    t.integer("max_marks").notNullable().defaultTo(100);
    ref(t, "teacher_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.integer("sort").notNullable().defaultTo(0);
    stamps(t);
    t.unique(["school_id", "class_name", "name"]);
  });
  // An exam for a class: its papers make the exam timetable.
  await knex.schema.createTable("exams", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    t.string("name", 60).notNullable();
    t.string("academic_year", 9).notNullable();
    t.string("class_name", 5).notNullable();
    t.string("status", 20).notNullable().defaultTo("draft"); // draft | published
    t.string("instructions", 1000);
    ref(t, "created_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.unique(["school_id", "academic_year", "class_name", "name"]);
  });
  await knex.schema.createTable("exam_papers", (t) => {
    id(t);
    ref(t, "exam_id", "exams");
    t.string("subject", 60).notNullable();
    t.date("date").notNullable();
    t.string("start_time", 5).notNullable();
    t.string("end_time", 5).notNullable();
    t.string("room", 30);
    t.integer("max_marks").notNullable().defaultTo(100);
    t.unique(["exam_id", "subject"]);
  });

  // ---- Parent–teacher messages and meetings -----------------------------
  await knex.schema.createTable("conversations", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    ref(t, "student_id", "students");
    ref(t, "parent_id", "users");
    ref(t, "staff_id", "users");
    t.timestamp("last_message_at", { useTz: true }).notNullable().defaultTo(now);
    t.integer("parent_unread").notNullable().defaultTo(0);
    t.integer("staff_unread").notNullable().defaultTo(0);
    stamps(t);
    t.unique(["student_id", "parent_id", "staff_id"]);
  });
  await knex.schema.createTable("messages", (t) => {
    id(t);
    ref(t, "conversation_id", "conversations");
    ref(t, "sender_id", "users");
    t.string("body", 2000).notNullable();
    t.timestamp("created_at", { useTz: true }).notNullable().defaultTo(now);
    t.index(["conversation_id", "created_at"]);
  });
  await knex.schema.createTable("meeting_slots", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    ref(t, "teacher_id", "users");
    t.timestamp("starts_at", { useTz: true }).notNullable();
    t.integer("minutes").notNullable().defaultTo(15);
    t.string("place", 80);
    ref(t, "parent_id", "users", { nullable: true, onDelete: "SET NULL" });
    ref(t, "student_id", "students", { nullable: true, onDelete: "SET NULL" });
    t.string("note", 300);
    stamps(t);
    t.unique(["teacher_id", "starts_at"]);
  });

  // ---- Student wellbeing ------------------------------------------------
  await knex.schema.createTable("health_records", (t) => {
    ref(t, "student_id", "students").primary();
    t.string("allergies", 500);
    t.string("conditions", 500);
    t.string("medications", 500);
    t.jsonb("vaccinations").notNullable().defaultTo("[]");
    t.string("doctor_name", 120);
    t.string("doctor_phone", 20);
    t.string("notes", 1000);
    ref(t, "updated_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
  });
  await knex.schema.createTable("sick_visits", (t) => {
    id(t);
    ref(t, "student_id", "students");
    ref(t, "school_id", "schools");
    t.timestamp("at", { useTz: true }).notNullable().defaultTo(now);
    t.string("complaint", 300).notNullable();
    t.string("action", 500);
    t.boolean("sent_home").notNullable().defaultTo(false);
    ref(t, "recorded_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
  });
  await knex.schema.createTable("behaviour_notes", (t) => {
    id(t);
    ref(t, "student_id", "students");
    ref(t, "school_id", "schools");
    t.string("kind", 20).notNullable(); // achievement | positive | concern | incident
    t.string("title", 120).notNullable();
    t.string("details", 1000);
    t.date("date").notNullable();
    t.boolean("share_with_parents").notNullable().defaultTo(true);
    ref(t, "recorded_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.index(["student_id", "date"]);
  });

  // ---- Front office -----------------------------------------------------
  await knex.schema.createTable("visitors", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    t.string("name", 120).notNullable();
    t.string("phone", 20);
    t.string("purpose", 200).notNullable();
    t.string("meeting_with", 120);
    t.integer("badge_number");
    t.timestamp("in_at", { useTz: true }).notNullable().defaultTo(now);
    t.timestamp("out_at", { useTz: true });
    ref(t, "recorded_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.index(["school_id", "in_at"]);
  });
  await knex.schema.createTable("gate_passes", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    ref(t, "student_id", "students");
    t.string("reason", 300).notNullable();
    t.string("collected_by", 120).notNullable();
    t.string("relation", 40).notNullable();
    t.string("phone", 20);
    t.timestamp("out_at", { useTz: true }).notNullable().defaultTo(now);
    ref(t, "issued_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
  });

  // ---- Staff ------------------------------------------------------------
  await knex.schema.createTable("staff_attendance", (t) => {
    id(t);
    ref(t, "user_id", "users");
    ref(t, "school_id", "schools");
    t.date("date").notNullable();
    t.string("status", 20).notNullable(); // present | absent | half_day | leave | late
    ref(t, "marked_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.unique(["user_id", "date"]);
  });
  await knex.schema.createTable("staff_leave", (t) => {
    id(t);
    ref(t, "user_id", "users");
    ref(t, "school_id", "schools");
    t.date("from").notNullable();
    t.date("to").notNullable();
    t.string("kind", 20).notNullable(); // casual | sick | earned | unpaid
    t.string("reason", 500).notNullable();
    t.string("status", 20).notNullable().defaultTo("pending");
    ref(t, "decided_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.timestamp("decided_at", { useTz: true });
    t.string("decision_note", 300);
    stamps(t);
  });
  await knex.schema.createTable("salaries", (t) => {
    ref(t, "user_id", "users").primary();
    t.decimal("basic", 12, 2).notNullable();
    t.decimal("allowances", 12, 2).notNullable().defaultTo(0);
    t.decimal("deductions", 12, 2).notNullable().defaultTo(0);
    stamps(t);
  });
  await knex.schema.createTable("payslips", (t) => {
    id(t);
    ref(t, "user_id", "users");
    ref(t, "school_id", "schools");
    t.string("month", 7).notNullable(); // YYYY-MM
    t.integer("working_days").notNullable();
    t.decimal("paid_days", 6, 1).notNullable();
    t.decimal("gross", 12, 2).notNullable();
    t.decimal("leave_deduction", 12, 2).notNullable();
    t.decimal("deductions", 12, 2).notNullable();
    t.decimal("net", 12, 2).notNullable();
    ref(t, "generated_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.unique(["user_id", "month"]);
  });

  // ---- Photo gallery ----------------------------------------------------
  await knex.schema.createTable("albums", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    t.string("class_name", 5); // empty = whole school
    t.string("title", 120).notNullable();
    t.string("description", 500);
    t.date("event_date");
    ref(t, "created_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
  });
  await knex.schema.createTable("album_photos", (t) => {
    id(t);
    ref(t, "album_id", "albums");
    t.uuid("photo_id").notNullable().references("id").inTable("photos").onDelete("CASCADE");
    t.string("caption", 200);
    ref(t, "added_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    t.timestamp("created_at", { useTz: true }).notNullable().defaultTo(now);
  });

  // ---- Admission enquiries ----------------------------------------------
  await knex.schema.createTable("enquiries", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    t.string("child_name", 120).notNullable();
    t.string("parent_name", 120).notNullable();
    t.string("phone", 20).notNullable();
    t.string("email", 120);
    t.string("class_wanted", 5).notNullable();
    t.string("source", 40);
    t.string("status", 20).notNullable().defaultTo("new"); // new | contacted | visited | applied | closed
    t.date("follow_up_on");
    t.jsonb("notes").notNullable().defaultTo("[]");
    ref(t, "created_by_id", "users", { nullable: true, onDelete: "SET NULL" });
    stamps(t);
    t.index(["school_id", "status"]);
  });

  // ---- Lesson plans -----------------------------------------------------
  await knex.schema.createTable("lesson_plans", (t) => {
    id(t);
    ref(t, "school_id", "schools");
    t.string("class_name", 5).notNullable();
    t.string("section", 5);
    t.string("subject", 60).notNullable();
    t.string("topic", 160).notNullable();
    t.date("planned_on").notNullable();
    t.string("status", 20).notNullable().defaultTo("planned"); // planned | done | skipped
    t.string("notes", 1000);
    ref(t, "teacher_id", "users");
    stamps(t);
    t.index(["school_id", "class_name", "planned_on"]);
  });
};

exports.down = async function down(knex) {
  for (const t of ["lesson_plans", "enquiries", "album_photos", "albums", "payslips", "salaries", "staff_leave", "staff_attendance",
    "gate_passes", "visitors", "behaviour_notes", "sick_visits", "health_records", "meeting_slots", "messages", "conversations",
    "exam_papers", "exams", "subjects"]) {
    await knex.schema.dropTableIfExists(t);
  }
};
