// Previous address next to the current one (students and applications).
// previous_address_same: the family hasn't moved, so the previous address
// is the current one (shown as "Same as current"; no text kept).

exports.up = async function up(knex) {
  for (const table of ["students", "admissions"]) {
    await knex.schema.alterTable(table, (t) => {
      t.string("previous_address", 500);
      t.boolean("previous_address_same").notNullable().defaultTo(false);
    });
  }
};

exports.down = async function down(knex) {
  for (const table of ["students", "admissions"]) {
    await knex.schema.alterTable(table, (t) => {
      t.dropColumn("previous_address");
      t.dropColumn("previous_address_same");
    });
  }
};
