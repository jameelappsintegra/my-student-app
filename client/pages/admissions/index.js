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
  Pagination,
  FilterPanel,
} from "../../components/common";
import useApi from "../../hooks/useApi";
import { api } from "../../services/api";
import useSchools from "../../hooks/useSchools";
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

  const { data, pagination, loading, error, reload } = useApi(
    () => api.admissions.list({ page, limit: 10, status, school, search: query }),
    [page, status, school, query]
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

  return (
    <Layout title="Admissions">
      <PageHeader
        title="Admissions"
        actions={manage && (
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

      <Card>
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
        <Pagination pagination={pagination} onPage={setPage} />
      </Card>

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
