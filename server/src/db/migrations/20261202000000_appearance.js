// App-wide settings (key → jsonb) and each user's chosen look.
//   app_settings "appearance": { defaultTheme, themeSwitchRoles }
//   users.ui_theme: the person's own choice, used when they may switch.

exports.up = async function up(knex) {
  await knex.schema.createTable("app_settings", (t) => {
    t.string("key", 60).primary();
    t.jsonb("value").notNullable().defaultTo("{}");
    t.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.schema.alterTable("users", (t) => {
    t.string("ui_theme", 20);
  });
};

exports.down = async function down(knex) {
  await knex.schema.alterTable("users", (t) => t.dropColumn("ui_theme"));
  await knex.schema.dropTableIfExists("app_settings");
};
