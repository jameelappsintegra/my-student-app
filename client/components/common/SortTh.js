// A table header that sorts by its column. `sort` is "field" (ascending)
// or "-field" (descending); fields without a descending order on the
// server pass `descending={false}`.
export function SortTh({ label, field, sort, onSort, descending = true, className = "" }) {
  const active = sort === field || sort === `-${field}`;
  const desc = sort === `-${field}`;
  const next = !active ? field : !desc && descending ? `-${field}` : "";
  return (
    <th className={className} aria-sort={active ? (desc ? "descending" : "ascending") : "none"}>
      <button type="button" className="inline-flex items-center gap-1 uppercase hover:text-primary" onClick={() => onSort(next)}>
        {label}<span aria-hidden="true" className={active ? "text-primary" : "opacity-30"}>{active ? (desc ? "▼" : "▲") : "↕"}</span>
      </button>
    </th>
  );
}
