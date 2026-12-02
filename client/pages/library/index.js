import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import ActionMenu from "../../components/common/ActionMenu";
import SearchInput from "../../components/common/SearchInput";
import Icon from "../../components/common/Icon";
import Layout from "../../components/layout/layout";
import { Card, ConfirmDialog, Dialog, EmptyState, ErrorState, Loading, Notice, PageHeader, useConfirm } from "../../components/common";
import SchoolSelect from "../../components/forms/SchoolSelect";
import StudentPicker from "../../components/forms/StudentPicker";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { classLabel, formatDate, fineText } from "../../constants";
import { Tabs } from "../../components/common/TabBar";

const errText = (err) => (err.errors?.length ? err.errors.map((e) => e.message).join(". ") : err.message);

function BookDialog({ book, school, onClose, onSaved }) {
  const [f, setF] = useState({ title: book?.title || "", author: book?.author || "", isbn: book?.isbn || "", category: book?.category || "", publisher: book?.publisher || "", shelf: book?.shelf || "", copies: book?.copies || 1 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog title={book ? `Edit ${book.title}` : "Add a book"} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        const body = { school: book?.school || school, ...f, copies: Number(f.copies) };
        try { const r = book ? await api.library.updateBook(book.id, body) : await api.library.addBook(body); onSaved(r.message); } catch (err) { setError(errText(err)); setBusy(false); }
      }}>Save</button></>}>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="form-control sm:col-span-2"><span className="label-text mb-1">Title</span><input className="input input-bordered input-sm" value={f.title} onChange={set("title")} /></label>
        <label className="form-control"><span className="label-text mb-1">Author</span><input className="input input-bordered input-sm" value={f.author} onChange={set("author")} /></label>
        <label className="form-control"><span className="label-text mb-1">ISBN</span><input className="input input-bordered input-sm" value={f.isbn} onChange={set("isbn")} /></label>
        <label className="form-control"><span className="label-text mb-1">Category</span><input className="input input-bordered input-sm" value={f.category} onChange={set("category")} placeholder="Fiction, Science…" /></label>
        <label className="form-control"><span className="label-text mb-1">Shelf</span><input className="input input-bordered input-sm" value={f.shelf} onChange={set("shelf")} placeholder="B-3" /></label>
        <label className="form-control"><span className="label-text mb-1">Publisher</span><input className="input input-bordered input-sm" value={f.publisher} onChange={set("publisher")} /></label>
        <label className="form-control"><span className="label-text mb-1">Copies</span><input type="number" min="1" className="input input-bordered input-sm" value={f.copies} onChange={set("copies")} /></label>
      </div>
      {error && <div className="alert alert-error mt-3 py-2" role="alert"><span>{error}</span></div>}
    </Dialog>
  );
}

function LendDialog({ book, onClose, onSaved }) {
  const [student, setStudent] = useState(null);
  const [due, setDue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog title={`Lend "${book.title}"`} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy || !student} onClick={async () => {
        setBusy(true); setError(null);
        try { const r = await api.library.issue({ book: book.id, student: student.id, ...(due ? { dueDate: due } : {}) }); onSaved(r.message); } catch (err) { setError(errText(err)); setBusy(false); }
      }}>Lend book</button></>}>
      <div className="grid gap-3">
        <StudentPicker value={student} onChange={setStudent} school={book.school} />
        <label className="form-control w-48"><span className="label-text mb-1">Return by (optional)</span><input type="date" className="input input-bordered input-sm" value={due} onChange={(e) => setDue(e.target.value)} /></label>
      </div>
      <p className="text-xs text-slate-500 mt-2">Leave the date empty to use the school&apos;s loan period.</p>
      {error && <div className="alert alert-error mt-3 py-2" role="alert"><span>{error}</span></div>}
    </Dialog>
  );
}

// Returning a book: on time it's one tap to confirm; late, choose what
// happens to the fine.
function ReturnDialog({ loan, onClose, onDone }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = async (fine) => {
    setBusy(true);
    try { const r = await api.library.returnBook(loan.id, fine); onDone(r.message); } catch (err) { setError(err.message); setBusy(false); }
  };
  return (
    <Dialog title={`Return "${loan.book?.title}"`} onClose={onClose}
      footer={loan.overdue ? (
        <>
          <button className="btn btn-ghost" disabled={busy} onClick={() => run("later")}>Fine unpaid for now</button>
          <button className="btn btn-ghost" disabled={busy} onClick={() => run("waive")}>Waive fine</button>
          <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={() => run("collect")}>Fine collected</button>
        </>
      ) : (
        <><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={() => run()}>Mark returned</button></>
      )}>
      <p className="text-sm text-slate-600">{loan.student?.name} · due {formatDate(loan.dueAt)}.</p>
      {loan.overdue && <p className="text-sm mt-2">This book is late, so a fine applies at the school&apos;s daily rate. Has it been paid?</p>}
      {error && <p className="text-error text-sm mt-2" role="alert">{error}</p>}
    </Dialog>
  );
}

// Soft colour for a book's placeholder cover, picked from its title.
const COVERS = ["from-teal-300 to-cyan-500", "from-sky-300 to-blue-500", "from-violet-300 to-indigo-500", "from-amber-200 to-orange-400", "from-rose-300 to-pink-500", "from-emerald-300 to-green-500"];
const coverTone = (t = "") => COVERS[[...t].reduce((n, c) => n + c.charCodeAt(0), 0) % COVERS.length];

// One loan as a card (phones and tablets).
function LoanCard({ x, onReturn, act }) {
  const [note, setNote] = useState(null);
  const run = async (fn) => {
    const r = await act(fn);
    if (r) setNote(r);
  };
  const open = !x.returnedAt;
  const status = x.returnedAt ? ["badge-ghost", `Returned ${formatDate(x.returnedAt)}`, "check"] : x.overdue ? ["badge-error", "Overdue", "alert"] : ["badge-info", "On loan", "clock"];
  return (
    <li className={`card-soft bg-white rounded-2xl border border-slate-200 p-4 ${open && x.overdue ? "card-accent" : ""}`}>
      <div className="flex gap-3 items-start">
        <span className={`w-16 h-16 shrink-0 rounded-2xl bg-gradient-to-br ${coverTone(x.book?.title)} grid place-items-center text-white shadow-sm`} aria-hidden="true">
          <Icon name="bookOpen" className="w-8 h-8" />
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="text-[17px] leading-snug font-bold text-slate-900 break-words">{x.book?.title}</h3>
          {x.book?.author && <p className="text-sm text-slate-500 truncate">{x.book.author}</p>}
        </div>
        <div className="shrink-0 max-w-[42%] rounded-2xl bg-primary/5 px-3 py-2 flex gap-2">
          <Icon name="person" className="w-4 h-4 mt-0.5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-[11px] text-slate-500">Student</p>
            <p className="text-sm font-semibold text-slate-900 truncate">{x.student?.name}</p>
            <p className="text-xs text-slate-500 truncate">{classLabel(x.student?.className)} {x.student?.section || ""}</p>
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 mt-3 pt-3 border-t border-slate-100">
        <div className="flex gap-2 pr-3 border-r border-slate-100 min-w-0">
          <Icon name="calendarPlain" className="w-5 h-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-xs text-slate-500">Due date</p>
            <p className="text-base font-bold text-slate-900">{formatDate(x.dueAt)}</p>
            {x.remindedAt && open && <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5"><Icon name="clock" className="w-3.5 h-3.5" />Reminded {formatDate(x.remindedAt)}</p>}
            {x.renewals > 0 && <p className="text-xs text-slate-500 mt-0.5">Renewed {x.renewals}×</p>}
          </div>
        </div>
        <div className="flex gap-2 pl-3 min-w-0">
          <Icon name="activity" className="w-5 h-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="text-xs text-slate-500 mb-1">Status</p>
            <span className={`badge ${status[0]} gap-1`}><Icon name={status[2]} className="w-3.5 h-3.5" />{status[1]}</span>
            {x.fine > 0 && <p className="text-xs mt-1">{fineText(x.fine, x.fineStatus, x.currency, x.locale)}</p>}
          </div>
        </div>
      </div>
      {(open || x.fineStatus === "due") && (
        <div className="flex flex-wrap gap-2 mt-3">
          {open && <button className="btn btn-success text-white flex-1 gap-2" onClick={onReturn}><Icon name="refresh" className="w-4 h-4" />Return</button>}
          {open && x.overdue && <button className="btn btn-amber flex-1 gap-2" onClick={() => run(() => api.library.remind(x.id))}><Icon name="clock" className="w-4 h-4" />Remind</button>}
          {open && !x.overdue && <button className="btn btn-outline btn-primary flex-1 gap-2" onClick={() => run(() => api.library.renew(x.id))}><Icon name="calendar" className="w-4 h-4" />Renew</button>}
          {x.fineStatus === "due" && <>
            <button className="btn btn-outline flex-1" onClick={() => run(() => api.library.settleFine(x.id, "collect"))}>Fine paid</button>
            <button className="btn btn-ghost flex-1" onClick={() => run(() => api.library.settleFine(x.id, "waive"))}>Waive</button>
          </>}
        </div>
      )}
      {note && (
        <div className="mt-3" role="status">
          <div className="flex gap-3 items-start rounded-2xl bg-success/10 text-slate-800 px-3 py-2.5">
            <Icon name="link2" className="w-5 h-5 shrink-0 text-success mt-0.5" />
            <p className="text-sm">{note}</p>
          </div>
          <div className="text-center mt-2"><button className="btn btn-sm btn-outline btn-primary rounded-full px-6 gap-1" onClick={() => setNote(null)}><Icon name="info" className="w-4 h-4" />Dismiss</button></div>
        </div>
      )}
    </li>
  );
}

function Loans({ school, initialStatus }) {
  const [status, setStatus] = useState(initialStatus || "open");
  const { data, meta, loading, error, reload } = useApi(() => api.library.issues({ school, status }), [school, status]);
  const [notice, setNotice] = useState(null);
  const [returning, setReturning] = useState(null);
  // Table buttons show the result as a toast; cards show it on the card.
  const act = async (fn, inline) => {
    try { const r = await fn(); if (!inline) setNotice(r.message); reload(); return r.message; } catch (err) { setNotice({ tone: "error", text: err.message }); return null; }
  };
  const counts = meta?.counts || {};
  return (
    <>
      {returning && <ReturnDialog loan={returning} onClose={() => setReturning(null)} onDone={(m) => { setReturning(null); setNotice(m); reload(); }} />}
      <Tabs label="Loan status" className="mb-3" value={status} onChange={setStatus}
        tabs={[["open", "On loan", null, counts.open], ["overdue", "Overdue", null, counts.overdue], ["fines", "Unpaid fines", null, counts.fines], ["returned", "Returned"]]} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      {status === "overdue" && data?.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <button className="btn btn-sm btn-warning" onClick={() => act(() => api.library.remindOverdue(school))}>Remind all overdue</button>
          <span className="text-xs text-slate-500">Sends an EduPro notification to each student and their parents (skips loans reminded in the last 2 days).</span>
        </div>
      )}
      {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? <Card><EmptyState icon="library" title="Nothing here" /></Card> : (
        <>
          <ul className="xl:hidden grid gap-3 md:grid-cols-2" aria-label="Loans">
            {data.map((x) => <LoanCard key={x.id} x={x} onReturn={() => setReturning(x)} act={(fn) => act(fn, true)} />)}
          </ul>
          <Card className="hidden xl:block p-0 sm:p-0 xl:overflow-x-auto">
            <table className="table w-full">
              <thead><tr><th>Book</th><th>Student</th><th>Due</th><th>Status</th><th /></tr></thead>
              <tbody>
                {data.map((x) => (
                  <tr key={x.id}>
                    <td className="max-w-[14rem]"><p className="font-medium truncate">{x.book?.title}</p><p className="text-xs font-normal text-slate-500 truncate">{x.book?.author}</p></td>
                    <td>{x.student?.name}<p className="text-xs text-slate-500">{classLabel(x.student?.className)} {x.student?.section || ""}</p></td>
                    <td>{formatDate(x.dueAt)}{x.renewals > 0 && <p className="text-xs text-slate-500">Renewed {x.renewals}×</p>}{x.remindedAt && !x.returnedAt && <p className="text-xs text-slate-500">Reminded {formatDate(x.remindedAt)}</p>}</td>
                    <td>
                      {x.returnedAt ? <span className="badge badge-ghost badge-sm">Returned {formatDate(x.returnedAt)}</span> : x.overdue ? <span className="badge badge-error badge-sm">Overdue</span> : <span className="badge badge-info badge-sm">On loan</span>}
                      {x.fine > 0 && <p className="text-xs mt-1">{fineText(x.fine, x.fineStatus, x.currency, x.locale)}</p>}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      {!x.returnedAt && <button className="btn btn-xs btn-primary" onClick={() => setReturning(x)}>Return</button>}
                      {!x.returnedAt && !x.overdue && <button className="btn btn-xs ml-1" onClick={() => act(() => api.library.renew(x.id))}>Renew</button>}
                      {!x.returnedAt && x.overdue && <button className="btn btn-xs btn-warning ml-1" onClick={() => act(() => api.library.remind(x.id))}>Remind</button>}
                      {x.fineStatus === "due" && <>
                        <button className="btn btn-xs ml-1" onClick={() => act(() => api.library.settleFine(x.id, "collect"))}>Fine paid</button>
                        <button className="btn btn-xs btn-ghost ml-1" onClick={() => act(() => api.library.settleFine(x.id, "waive"))}>Waive</button>
                      </>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </>
  );
}

function Reservations({ school, staff }) {
  const { data, loading, error, reload } = useApi(() => api.library.reservations(staff ? { school } : {}), [school, staff]);
  const [notice, setNotice] = useState(null);
  const [confirm, confirmDialog] = useConfirm();
  if (loading && !data) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!staff && data.length === 0) return null;
  return (
    <Card title={staff ? "Reservations" : "My reservations"} className="mb-4">
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      {confirmDialog}
      {data.length === 0 ? <EmptyState title="No reservations" message="Students and parents reserve books that are out; you'll see the queue here." /> : (
        <ul className="divide-y divide-slate-100">
          {data.map((r) => (
            <li key={r.id} className="py-2 flex flex-wrap justify-between items-center gap-2 text-sm">
              <span className="min-w-0">
                <span className="block font-medium truncate">{r.book?.title}</span>
                <span className="text-xs text-slate-500">{r.student?.name}{staff ? ` · ${classLabel(r.student?.className)} ${r.student?.section || ""}` : ""} · reserved {formatDate(r.createdAt)}</span>
              </span>
              <span className="flex items-center gap-2">
                {r.status === "ready" ? <span className="badge badge-success badge-sm whitespace-nowrap">Ready · collect by {formatDate(r.readyUntil)}</span> : <span className="badge badge-ghost badge-sm">Waiting</span>}
                <button className="btn btn-ghost btn-xs text-error" onClick={async () => {
                  if (!(await confirm({ title: `Cancel the reservation for "${r.book?.title}"?`, message: r.status === "ready" ? "The copy kept for it goes to the next student in the queue." : "The place in the queue is given up.", confirmLabel: "Cancel reservation", cancelLabel: "Keep it", danger: true }))) return;
                  try { const x = await api.library.cancelReservation(r.id); setNotice(x.message); reload(); } catch (err) { setNotice({ tone: "error", text: err.message }); }
                }}>Cancel</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ImportBooks({ school, onDone }) {
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (dryRun) => {
    setBusy(true);
    try {
      const r = await api.library.importBooks(school, file, dryRun);
      setResult({ ok: true, message: r.message, data: r.data, done: !dryRun });
      if (!dryRun) onDone(r.message);
    } catch (err) {
      setResult({ ok: false, message: err.message, errors: err.errors });
    } finally { setBusy(false); }
  };
  return (
    <Card title="Import books from a spreadsheet">
      <ol className="list-decimal ml-5 text-sm text-slate-600 space-y-1 mb-4">
        <li><a className="link link-primary" href={api.library.importTemplateUrl()}>Download the template</a> and fill it in Excel or Google Sheets: title, author, ISBN, category, publisher, shelf, copies.</li>
        <li>Save it as CSV and choose it below. Check it first; nothing is saved until you import.</li>
        <li>A book with the same ISBN (or the same title and author) as one already in the library gets the extra copies added.</li>
      </ol>
      <input ref={fileRef} type="file" accept=".csv,text/csv" className="file-input file-input-bordered file-input-sm w-full max-w-sm" aria-label="CSV file" onChange={(e) => { setFile(e.target.files?.[0] || null); setResult(null); }} />
      <div className="flex gap-2 mt-3">
        <button className={`btn btn-sm ${busy ? "loading" : ""}`} disabled={!file || busy} onClick={() => run(true)}>Check file</button>
        <button className={`btn btn-sm btn-primary ${busy ? "loading" : ""}`} disabled={!file || busy || (result && !result.ok)} onClick={() => run(false)}>Import</button>
      </div>
      {result && (
        <div className={`alert ${result.ok ? (result.data?.errors?.length ? "alert-warning" : "alert-success") : "alert-error"} mt-3 py-2 text-sm`} role="status">
          <div>
            <p>{result.message}</p>
            {result.ok && result.data && !result.data.errors?.length && <p className="text-xs">{result.data.rows} rows · {result.data.newBooks} new books · {result.data.addedCopiesTo} existing books get more copies · {result.data.copies} copies in total</p>}
            {(result.errors || result.data?.errors || []).slice(0, 10).map((e, i) => <p key={i} className="text-xs">Row {e.row}{e.field ? ` (${e.field})` : ""}: {e.message}</p>)}
          </div>
        </div>
      )}
    </Card>
  );
}

export default function Library() {
  const { can, user } = useAuth();
  const manage = can("library.manage");
  const family = user?.role === "parent" || user?.role === "student";
  const [school, setSchool] = useState("");
  const router = useRouter();
  // Declared before the catalogue query so returning to the tab reloads it
  // (loans and returns change what's on the shelf).
  const [tab, setTab] = useState("books");
  // Deep links from the librarian's dashboard: ?tab=loans&status=overdue.
  useEffect(() => {
    if (["loans", "reservations", "import"].includes(router.query.tab)) setTab(router.query.tab);
  }, [router.query.tab]);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const ready = family || school;
  const { data, loading, error, reload } = useApi(() => (ready ? api.library.books({ ...(school ? { school } : {}), search: search || undefined }) : Promise.resolve({ data: null })), [school, search, ready, tab === "books"]);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);
  const [delError, setDelError] = useState(null);
  const done = (m) => { setDialog(null); setNotice(m); reload(); };
  return (
    <Layout title="Library">
      <PageHeader title="Library" actions={manage && school && tab === "books" && <button className="btn btn-primary gap-1" onClick={() => setDialog({ kind: "book" })}><Icon name="plus" className="w-4 h-4" />Add book</button>} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <div className="flex flex-wrap items-end gap-3 mb-4">
        {!family && <div className="w-full sm:w-64"><SchoolSelect value={school} onChange={setSchool} /></div>}
        {manage && (
          <Tabs label="Library" className="w-full xl:w-auto" value={tab} onChange={setTab}
            tabs={[["books", "Catalogue", "book"], ["loans", "Loans", "swap"], ["reservations", "Reservations", "star"], ["import", "Import", "upload"]]} />
        )}
      </div>
      {tab === "loans" && manage ? (school ? <Loans school={school} initialStatus={router.query.status} /> : null)
        : tab === "reservations" && manage ? (school ? <Reservations school={school} staff /> : null)
        : tab === "import" && manage ? (school ? <ImportBooks school={school} onDone={(m) => { setNotice(m); reload(); }} /> : null) : (
        <>
          {family && <Reservations staff={false} />}
          <SearchInput className="mb-4 max-w-md" value={search} onSearch={setSearch} placeholder="Title, author or ISBN" label="Search books" />
          {loading || !data ? (ready ? <Loading /> : null) : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? <Card><EmptyState title="No books found" message={search ? "Try another search." : "The catalogue is empty."} /></Card> : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {data.map((b) => (
                <Card key={b.id}>
                  <div className="flex justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-semibold text-slate-900 leading-snug">{b.title}</h2>
                      <p className="text-sm text-slate-500 truncate">{b.author || "Unknown author"}</p>
                    </div>
                    <div className="flex items-start gap-1 shrink-0">
                      <span className={`badge badge-sm whitespace-nowrap mt-1 ${b.available ? "badge-success" : "badge-ghost"}`} title={`${b.available} of ${b.copies} on the shelf`}>{b.available ? `${b.available} available` : "All out"}</span>
                      {manage && <ActionMenu label={`More actions for ${b.title}`} items={[
                        { label: "Edit", icon: "edit", onClick: () => setDialog({ kind: "book", book: b }) },
                        { label: "Remove", icon: "trash", danger: true, onClick: () => { setDelError(null); setDialog({ kind: "delete", book: b }); } },
                      ]} />}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{[b.category, b.shelf && `Shelf ${b.shelf}`, b.isbn].filter(Boolean).join(" · ")}</p>
                  {(b.onHold > 0 || b.waiting > 0) && <p className="text-xs text-amber-700 mt-1">{[b.onHold && `${b.onHold} kept for reservations`, b.waiting && `${b.waiting} waiting`].filter(Boolean).join(" · ")}</p>}
                  {family && (
                    <div className="mt-3 flex justify-end">
                      {b.myReservation ? (
                        <span className={`badge ${b.myReservation.status === "ready" ? "badge-success" : "badge-ghost"}`}>{b.myReservation.status === "ready" ? `Ready to collect by ${formatDate(b.myReservation.readyUntil)}` : "Reserved · in the queue"}</span>
                      ) : b.available ? (
                        <span className="text-xs text-success">On the shelf: ask at the library desk</span>
                      ) : (
                        <button className="btn btn-sm btn-outline btn-primary" onClick={async () => { try { const r = await api.library.reserve(b.id); setNotice(r.message); reload(); } catch (err) { setNotice({ tone: "error", text: err.message }); } }}>Reserve</button>
                      )}
                    </div>
                  )}
                  {manage && (
                    <div className="flex gap-2 justify-end mt-3">
                      <button className="btn btn-sm btn-primary gap-1" disabled={b.copies - b.issued <= 0} onClick={() => setDialog({ kind: "lend", book: b })}><Icon name="send" className="w-4 h-4" />Lend</button>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </>
      )}
      {dialog?.kind === "book" && <BookDialog book={dialog.book} school={school} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === "lend" && <LendDialog book={dialog.book} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.kind === "delete" && (
        <ConfirmDialog title={`Remove "${dialog.book.title}"?`} message="Its loan history is removed too. Books with copies out on loan can't be removed." confirmLabel="Remove" error={delError} onClose={() => setDialog(null)}
          onConfirm={async () => { try { const r = await api.library.removeBook(dialog.book.id); done(r.message); } catch (err) { setDelError(err); } }} />
      )}
    </Layout>
  );
}
