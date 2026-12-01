import { useRouter } from "next/router";
import { useAuth } from "../../context/auth";
import { useEffect, useState } from "react";
import Chips from "../../components/common/Chips";
import SearchInput from "../../components/common/SearchInput";
import Link from "next/link";
import Icon from "../../components/common/Icon";
import Layout from "../../components/layout/layout";
import {
  Card,
  EmptyState,
  ErrorState,
  Loading,
  PageHeader,
  LoadMore, Pagination,
  FilterPanel,
} from "../../components/common";
import { api } from "../../services/api";
import useSchools from "../../hooks/useSchools";
import useIsPhone from "../../hooks/useIsPhone";
import { SchoolKidsIllustration } from "../../components/home/Illustrations";
import usePagedApi from "../../hooks/usePagedApi";
import {
  ADMISSION_STATUS,
  NEXT_ACTIONS,
  classLabel,
  formatDate,
} from "../../constants";

const ACTION_LABEL = {
  submitted: "Submit",
  under_review: "Start review",
  documents_required: "Request documents",
  approved: "Approve",
  rejected: "Reject",
};

// Reopening a rejected application uses its own wording.
const labelFor = (from, to) => (from === "rejected" && to === "under_review" ? "Reopen for review" : ACTION_LABEL[to]);

// Phone cards: colour per status (stripe, initials tile, status pill).
const PHONE_TONE = {
  draft: { bar: "bg-slate-400", tile: "bg-slate-100 text-slate-600", pill: "bg-slate-100 text-slate-600", icon: "edit" },
  submitted: { bar: "bg-blue-500", tile: "bg-blue-100 text-blue-700", pill: "bg-blue-100 text-blue-700", icon: "send" },
  under_review: { bar: "bg-sky-500", tile: "bg-sky-100 text-sky-700", pill: "bg-sky-100 text-sky-700", icon: "eye" },
  documents_required: { bar: "bg-amber-500", tile: "bg-amber-100 text-amber-700", pill: "bg-amber-100 text-amber-700", icon: "fileText" },
  approved: { bar: "bg-emerald-500", tile: "bg-emerald-100 text-emerald-700", pill: "bg-emerald-100 text-emerald-700", icon: "checkCircle" },
  rejected: { bar: "bg-rose-500", tile: "bg-rose-100 text-rose-600", pill: "bg-rose-100 text-rose-600", icon: "circleX" },
  enrolled: { bar: "bg-indigo-500", tile: "bg-indigo-100 text-indigo-700", pill: "bg-indigo-100 text-indigo-700", icon: "cap" },
};

// Softer tiles and pills in dark mode.
for (const t of Object.values(PHONE_TONE)) { t.tile += " dark:bg-white/10"; t.pill += " dark:bg-white/10"; }

function Row({ icon, label, children }) {
  return (
    <div className="flex items-start justify-between gap-3 py-1">
      <span className="flex items-center gap-2 text-sm text-slate-500 shrink-0"><Icon name={icon} className="w-4 h-4 text-slate-400" />{label}</span>
      <span className="min-w-0 text-right text-sm font-semibold text-slate-900">{children}</span>
    </div>
  );
}

// One application as a card on phones.
function ApplicationCard({ a, actions, onAction }) {
  const tone = PHONE_TONE[a.status] || PHONE_TONE.draft;
  const { primary, canEnroll, canReject } = actions;
  const st = ADMISSION_STATUS[a.status] || { label: a.status };
  const initials = `${a.firstName?.[0] || ""}${a.lastName?.[0] || ""}`.toUpperCase();
  return (
    <article className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 pl-5 shadow-[0_2px_10px_rgba(15,23,42,0.05)]" aria-label={`${a.firstName} ${a.lastName}, ${st.label}`}>
      <span className={`absolute left-0 inset-y-0 w-1.5 ${tone.bar}`} aria-hidden="true" />
      <div className="flex gap-3">
        <span className={`w-14 h-14 shrink-0 rounded-2xl grid place-items-center text-lg font-bold ${tone.tile}`} aria-hidden="true">{initials}</span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-semibold text-slate-900 leading-snug">{a.firstName} {a.lastName}</h2>
          <p className="flex items-center gap-1.5 text-sm text-slate-500 mt-0.5"><Icon name="calendar" className="w-4 h-4 text-slate-400" />Born {formatDate(a.dateOfBirth)}</p>
        </div>
      </div>
      <div className="mt-3 pt-2 border-t border-slate-100">
        <Row icon="fileText" label="Application"><span className="font-mono text-[13px]">{a.applicationNumber}</span></Row>
        <Row icon="cap" label="Class">
          {classLabel(a.classApplied)}
          <span className="block text-xs font-normal text-slate-500">{a.school?.code} · {a.academicYear}</span>
        </Row>
      </div>
      <div className="mt-2 pt-2 border-t border-slate-100">
        <Row icon="checkCircle" label="Submitted">{formatDate(a.createdAt)}</Row>
        <Row icon="activity" label="Status">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${tone.pill}`}><Icon name={tone.icon} className="w-3.5 h-3.5" />{st.label}</span>
        </Row>
      </div>
      {(primary.length > 0 || canEnroll || canReject) && (
        <div className="mt-3 flex flex-wrap justify-end gap-2">
          {primary.map((x) => (
            <button key={x} type="button" className="btn btn-sm rounded-xl" onClick={() => onAction(x)}>{labelFor(a.status, x)}</button>
          ))}
          {canEnroll && (
            <button type="button" className="btn btn-sm btn-primary rounded-xl gap-1.5" onClick={() => onAction("enroll")}><Icon name="filePlus" className="w-4 h-4" />Enrol</button>
          )}
          {canReject && (
            <button type="button" className="btn btn-sm btn-outline btn-error rounded-xl gap-1.5" onClick={() => onAction("rejected")}><Icon name="circleX" className="w-4 h-4" />Reject</button>
          )}
        </div>
      )}
    </article>
  );
}

function StatusBadge({ status }) {
  const s = ADMISSION_STATUS[status] || { label: status, badge: "" };
  return <span className={`badge ${s.badge} whitespace-nowrap`}>{s.label}</span>;
}

// Dialog for a status change (with optional note) or for enrolment.
function ActionDialog({ admission, action, onClose, onDone }) {
  const [note, setNote] = useState("");
  const [section, setSection] = useState("A");
  const [rollNumber, setRollNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const enrolling = action === "enroll";
  const destructive = action === "rejected";
  const reopening = admission.status === "rejected";

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = enrolling
        ? await api.admissions.enroll(admission.id, {
            section: section || undefined,
            rollNumber: rollNumber || undefined,
          })
        : await api.admissions.setStatus(admission.id, action, note || undefined);
      onDone(res.message);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true">
      <div className="modal-box">
        <h3 className="font-semibold text-lg">
          {enrolling ? "Enrol student" : labelFor(admission.status, action)}:{" "}
          {admission.firstName} {admission.lastName}
        </h3>
        <p className="text-sm text-slate-500 mt-1">
          {admission.applicationNumber} · {classLabel(admission.classApplied)} ·{" "}
          {admission.academicYear}
        </p>

        {error && (
          <div className="alert alert-error mt-4">
            <span>{error.message}</span>
          </div>
        )}

        {enrolling ? (
          <div className="grid grid-cols-2 gap-3 mt-4">
            <label className="form-control">
              <span className="label-text mb-1">Section</span>
              <input
                className="input input-bordered"
                value={section}
                maxLength={5}
                onChange={(e) => setSection(e.target.value)}
              />
            </label>
            <label className="form-control">
              <span className="label-text mb-1">Roll number (optional)</span>
              <input
                className="input input-bordered"
                type="number"
                min={1}
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
              />
            </label>
            <p className="col-span-2 text-sm text-slate-500">
              This creates the student record and assigns an admission number.
            </p>
          </div>
        ) : (
          <label className="form-control mt-4">
            <span className="label-text mb-1">{reopening ? "Why is it being reopened?" : "Note (optional)"}</span>
            <textarea
              className="textarea textarea-bordered"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                destructive ? "Reason for rejection" : reopening ? "For example: documents received after the decision" : "Visible in the history"
              }
            />
          </label>
        )}

        <div className="modal-action">
          <button className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            className={`btn ${destructive ? "btn-error" : "btn-primary"} ${
              busy ? "loading" : ""
            }`}
            onClick={confirm}
            disabled={busy || (reopening && !note.trim())}
          >
            {enrolling ? "Enrol" : labelFor(admission.status, action)}
          </button>
        </div>
      </div>
    </div>
  );
}

const Admissions = () => {
  const router = useRouter();
  const { can } = useAuth();
  const manage = can("admissions.manage");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [school, setSchool] = useState("");
  const { schools } = useSchools();
  const [query, setQuery] = useState("");
  // Opened from a "New application" notification.
  useEffect(() => { if (router.query.search) { setPage(1); setQuery(String(router.query.search)); } }, [router.query.search]);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState(null);

  const phone = useIsPhone();
  const { data, pagination, loading, loadingMore, error, reload } = usePagedApi(
    (p) => api.admissions.list({ page: p, limit: 10, status, school, search: query }),
    [status, school, query],
    { page, append: phone }
  );

  const actionsFor = (a) => {
    if (!manage) return { primary: [], canEnroll: false, canReject: false };
    const list = NEXT_ACTIONS[a.status].filter((s) => s !== "rejected");
    return {
      primary: list,
      canEnroll: a.status === "approved",
      canReject: NEXT_ACTIONS[a.status].includes("rejected"),
    };
  };

  const Wrap = phone ? "div" : Card;

  return (
    <Layout title="Admissions">
      {phone && manage && (
        <section className="admission-banner relative overflow-hidden rounded-2xl mb-3 flex items-center gap-3 p-3 pr-4">
          <span className="shrink-0 rounded-xl bg-white/60 p-1"><SchoolKidsIllustration className="w-24 h-20" /></span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 leading-tight">New Admission</h2>
            <p className="text-xs text-slate-600 mt-0.5">Start a child&apos;s learning journey</p>
            <Link href="/newadmission">
              <a className="btn btn-primary btn-sm rounded-full mt-2 gap-1 normal-case"><Icon name="plus" className="w-4 h-4" />New admission<Icon name="chevronRight" className="w-4 h-4" /></a>
            </Link>
          </div>
        </section>
      )}
      <PageHeader
        title="Admissions"
        actions={manage && !phone && (
          <Link href="/newadmission">
            <a className="btn btn-primary gap-1"><Icon name="plus" className="w-4 h-4" />New admission</a>
          </Link>
        )}
      />

      {notice && (
        <div className="alert alert-success mb-4" role="status">
          <span>{notice}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </div>
      )}

      <Wrap>
        <form
          className="grid grid-cols-2 gap-2 mb-4 sm:flex sm:flex-wrap sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            // Search runs as you type (SearchInput).
          }}
        >
          <SearchInput className="col-span-full sm:flex-1 sm:min-w-[14rem]" label="Search admissions" placeholder="Name or application no." value={query} onSearch={(q) => { setPage(1); setQuery(q); }} />
          <FilterPanel active={[status, school].filter(Boolean).length}>
          <Chips
            className="select select-bordered select-sm col-span-2 sm:col-span-1"
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value);
            }}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {Object.entries(ADMISSION_STATUS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Chips>
          <Chips
            className="select select-bordered select-sm col-span-2 sm:col-span-1"
            value={school}
            onChange={(e) => {
              setPage(1);
              setSchool(e.target.value);
            }}
            aria-label="Filter by school"
          >
            <option value="">All schools</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </Chips>
          </FilterPanel>
        </form>

        {loading && !data ? (
          <Loading />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : data.length === 0 ? (
          <EmptyState
            title={query || status ? "No matching applications" : "No applications yet"}
            message={
              query || status
                ? "Try a different search or status filter."
                : "Applications submitted from New Admission will appear here."
            }
          />
        ) : phone ? (
          <div className="space-y-3">
            {data.map((a) => <ApplicationCard key={a.id} a={a} actions={actionsFor(a)} onAction={(action) => setDialog({ admission: a, action })} />)}
          </div>
        ) : (
          <div className="xl:overflow-x-auto">
            <table className="table table-compact w-full table-stack">
              <thead>
                <tr>
                  <th>Application</th>
                  <th>Applicant</th>
                  <th>Class</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.map((a) => {
                  const { primary, canEnroll, canReject } = actionsFor(a);
                  return (
                    <tr key={a.id}>
                      <td className="font-mono text-xs" data-label="Application">{a.applicationNumber}</td>
                      <td data-primary>
                        {a.firstName} {a.lastName}
                        <div className="text-xs text-slate-500">
                          Born {formatDate(a.dateOfBirth)}
                        </div>
                      </td>
                      <td data-label="Class">
                        {classLabel(a.classApplied)}
                        <div className="text-xs text-slate-500">{a.school?.code} · {a.academicYear}</div>
                      </td>
                      <td data-label="Submitted">{formatDate(a.createdAt)}</td>
                      <td data-label="Status">
                        <StatusBadge status={a.status} />
                      </td>
                      <td data-actions>
                        <div className="flex justify-end gap-1 flex-wrap">
                          {primary.map((s) => (
                            <button
                              key={s}
                              className="btn btn-xs"
                              onClick={() => setDialog({ admission: a, action: s })}
                            >
                              {labelFor(a.status, s)}
                            </button>
                          ))}
                          {canEnroll && (
                            <button
                              className="btn btn-xs btn-primary"
                              onClick={() =>
                                setDialog({ admission: a, action: "enroll" })
                              }
                            >
                              Enrol
                            </button>
                          )}
                          {canReject && (
                            <button
                              className="btn btn-xs btn-ghost text-error"
                              onClick={() =>
                                setDialog({ admission: a, action: "rejected" })
                              }
                            >
                              Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {phone ? <LoadMore pagination={pagination} loading={loadingMore} onMore={() => setPage(pagination.page + 1)} /> : <Pagination pagination={pagination} onPage={setPage} />}
      </Wrap>

      {dialog && (
        <ActionDialog
          {...dialog}
          onClose={() => setDialog(null)}
          onDone={(message) => {
            setDialog(null);
            setNotice(message);
            reload();
          }}
        />
      )}
    </Layout>
  );
};

export default Admissions;
