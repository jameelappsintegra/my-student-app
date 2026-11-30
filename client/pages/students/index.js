import { useEffect, useState } from "react";
import Chips from "../../components/common/Chips";
import Link from "next/link";
import { useRouter } from "next/router";
import Layout from "../../components/layout/layout";
import { Avatar, Card, EmptyState, ErrorState, Loading, PageHeader, Pagination, FilterPanel } from "../../components/common";
import Icon from "../../components/common/Icon";
import useApi from "../../hooks/useApi";
import useSchools from "../../hooks/useSchools";
import { api } from "../../services/api";
import { SortTh } from "../../components/common/SortTh";
import { CLASSES, STUDENT_STATUS, classLabel, formatDate, fullName, humanize } from "../../constants";
import { useAuth } from "../../context/auth";

const Students = () => {
  const { schools } = useSchools();
  const { can } = useAuth();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [school, setSchool] = useState("");
  useEffect(() => {
    const q = router.query;
    if (typeof q.school === "string") setSchool(q.school);
    if (typeof q.className === "string") setClassName(q.className);
    if (typeof q.section === "string") setSection(q.section);
  }, [router.query]);
  const [className, setClassName] = useState("");
  const [section, setSection] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  // "" = automatic (roll order inside a class, otherwise by name).
  const [sort, setSort] = useState("");

  const { data, pagination, loading, error, reload } = useApi(
    () =>
      api.students.list({
        page,
        limit: 20,
        school,
        className,
        section: section.trim(),
        search: query,
        sort: sort || (className ? "rollNumber" : "lastName"),
      }),
    [page, school, className, section, query, sort]
  );
  const filtered = Boolean(school || className || section || query);
  const reset = (fn) => (e) => {
    setPage(1);
    fn(e.target.value);
  };

  return (
    <Layout title="Students">
      <PageHeader
        title="Students"
        subtitle="Every enrolled student across your schools."
        actions={
          <>
            {can("students.import") && (
              <Link href="/students/import"><a className="btn hidden sm:inline-flex">Import CSV</a></Link>
            )}
            {can("students.manage") && (
              <Link href="/students/new"><a className="btn btn-primary hidden sm:inline-flex">Add student</a></Link>
            )}
          </>
        }
      />
      <Card>
        <form
          className="grid gap-2 grid-cols-[1fr_auto] sm:flex sm:flex-wrap mb-4"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setQuery(search.trim());
          }}
        >
          <input
            className="input input-bordered input-sm min-w-0 sm:flex-1 sm:min-w-[12rem]"
            placeholder="Filter by name or admission number"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Filter students"
          />
          <button className="btn btn-sm sm:order-last" type="submit">Search</button>
          <FilterPanel active={[school, className, section, sort].filter(Boolean).length}>
          <Chips className="select select-bordered select-sm col-span-2 sm:col-span-1" value={school} onChange={reset(setSchool)} aria-label="Filter by school">
            <option value="">All schools</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </Chips>
          <Chips max={16} className="select select-bordered select-sm col-span-2 sm:col-span-1" value={className} onChange={reset(setClassName)} aria-label="Filter by class">
            <option value="">All classes</option>
            {CLASSES.map((c) => (
              <option key={c.code} value={c.code}>{c.code}</option>
            ))}
          </Chips>
          <input
            className="input input-bordered input-sm col-span-2 sm:w-24"
            placeholder="Section"
            value={section}
            maxLength={5}
            onChange={(e) => {
              setPage(1);
              setSection(e.target.value.replace(/[^A-Za-z]/g, ""));
            }}
            aria-label="Filter by section"
          />
          <Chips className="select select-bordered select-sm col-span-2 sm:col-span-1 lg:hidden" value={sort} onChange={reset(setSort)} aria-label="Sort by">
            <option value="">Automatic</option>
            <option value="lastName">Name A–Z</option>
            <option value="-lastName">Name Z–A</option>
            <option value="rollNumber">Roll number</option>
            <option value="admissionNumber">Admission number</option>
            <option value="-createdAt">Newest first</option>
          </Chips>
          </FilterPanel>
        </form>

        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : data.length === 0 ? (
          <EmptyState
            title={filtered ? "No matching students" : "No students yet"}
            message={filtered ? "Try a different school, class, section or name." : "Add a student, or enrol an approved admission."}
            action={!filtered && <Link href="/students/new"><a className="btn btn-primary btn-sm">Add student</a></Link>}
          />
        ) : (
          <>
            {/* Phone: tappable cards */}
            <ul className="lg:hidden divide-y divide-slate-100 -mx-2 md:mx-0 md:divide-y-0 md:grid md:grid-cols-2 md:gap-2">
              {data.map((s) => (
                <li key={s.id}>
                  <Link href={`/students/${s.id}`}>
                    <a className="flex items-center gap-3 px-2 py-3 active:bg-slate-50 md:border md:border-slate-100 md:rounded-lg md:px-3">
                      <Avatar student={s} size="w-11 h-11" />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-800 truncate">{fullName(s)}</p>
                        <p className="text-xs text-slate-500 truncate">
                          {classLabel(s.className)}
                          {s.section ? ` ${s.section}` : ""}
                          {s.rollNumber ? ` · Roll ${s.rollNumber}` : ""} · {s.school?.code}
                        </p>
                      </div>
                      <span className={`badge badge-sm ${STUDENT_STATUS[s.status] || ""}`}>{humanize(s.status)}</span>
                    </a>
                  </Link>
                </li>
              ))}
            </ul>
            {/* Desktop: table */}
            <div className="hidden lg:block">
              <table className="table table-compact w-full">
                <thead>
                  <tr>
                    <SortTh label="Student" field="lastName" sort={sort} onSort={(v) => { setPage(1); setSort(v); }} />
                    <SortTh label="Admission no." field="admissionNumber" sort={sort} onSort={(v) => { setPage(1); setSort(v); }} />
                    <th className="hidden xl:table-cell">School</th>
                    <th>Class</th>
                    <SortTh label="Roll" field="rollNumber" descending={false} sort={sort} onSort={(v) => { setPage(1); setSort(v); }} />
                    <th className="hidden 2xl:table-cell">Date of birth</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((s) => (
                    <tr key={s.id} className="hover">
                      <td>
                        <Link href={`/students/${s.id}`}>
                          <a className="flex items-center gap-3 font-medium text-slate-800 hover:text-primary">
                            <Avatar student={s} size="w-8 h-8" text="text-xs" />
                            {fullName(s)}
                          </a>
                        </Link>
                      </td>
                      <td className="font-mono text-xs">{s.admissionNumber}</td>
                      <td className="hidden xl:table-cell max-w-[12rem] truncate" title={s.school?.name}>{s.school?.name}</td>
                      <td>
                        {classLabel(s.className)}
                        {s.section ? ` – ${s.section}` : ""}
                        <div className="text-xs text-slate-500 xl:hidden">{s.school?.code}</div>
                      </td>
                      <td>{s.rollNumber || "—"}</td>
                      <td className="hidden 2xl:table-cell">{formatDate(s.dateOfBirth)}</td>
                      <td>
                        <span className={`badge badge-sm ${STUDENT_STATUS[s.status] || ""}`}>{humanize(s.status)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <Pagination pagination={pagination} onPage={setPage} />
      </Card>

      {can("students.manage") && (
        <Link href="/students/new">
          <a className="sm:hidden btn btn-primary btn-circle btn-lg fixed right-4 bottom-24 z-20 shadow-lg" aria-label="Add student">
            <Icon name="plus" className="w-6 h-6" />
          </a>
        </Link>
      )}
    </Layout>
  );
};

export default Students;
