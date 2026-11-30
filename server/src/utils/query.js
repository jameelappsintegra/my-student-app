// Escapes user input before it is used inside a RegExp.
function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildPagination(page, limit, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}

// "-createdAt" -> [{ column: "createdAt", order: "desc" }] for qb.orderBy().
// A tie-breaker on id keeps paging stable.
function parseSort(sort, t) {
  const desc = sort.startsWith("-");
  const col = desc ? sort.slice(1) : sort;
  const c = (name) => (t ? `${t}.${name}` : name);
  return [{ column: c(col), order: desc ? "desc" : "asc" }, { column: c("id"), order: "asc" }];
}

const escapeLike = (w) => w.replace(/[\\%_]/g, (c) => `\\${c}`);

// "Aisha Rah" -> every word must start one of the words of the person's
// names or their number (admission / application number). `numberCol` is
// the snake_case column holding the number; `t` the table alias.
function searchFilter(search, numberCol, t) {
  const words = String(search).toLowerCase().split(/\s+/).filter(Boolean).slice(0, 5);
  const c = (name) => (t ? `"${t}".${name}` : name);
  const text = `' ' || lower(concat_ws(' ', ${c("first_name")}, ${c("middle_name")}, ${c("last_name")}, ${c(numberCol)}))`;
  return (b) => {
    for (const w of words) b.whereRaw(`${text} like ?`, [`% ${escapeLike(w)}%`]);
  };
}

module.exports = { escapeRegex, escapeLike, buildPagination, parseSort, searchFilter };
