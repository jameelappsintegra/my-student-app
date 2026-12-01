import { useState } from "react";
import Chips from "../../components/common/Chips";
import Layout from "../../components/layout/layout";
import { Card, EmptyState, ErrorState, Loading, NoAccess, PageHeader, LoadMore, Pagination } from "../../components/common";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { formatDateTime } from "../../constants";
import usePagedApi from "../../hooks/usePagedApi";
import useIsPhone from "../../hooks/useIsPhone";

// "fee.payment.remove" -> "Fee payment removed"
const VERB = { create: "added", delete: "deleted", update: "changed", mark: "marked", clear: "cleared", remove: "removed", reset: "reset", set: "changed", request: "requested", revoke: "revoked", decision: "decided", payment: "payment recorded", login: "signed in", logout: "signed out", publish: "published", promote: "promoted", issue: "issued", return: "returned", lend: "lent", submit: "submitted", review: "reviewed", import: "imported", renew: "renewed", approve: "approved", reject: "rejected", enroll: "enrolled", cancel: "cancelled", send: "sent", remind: "reminded" };
function eventLabel(e = "") {
  const parts = e.split(".");
  const last = parts[parts.length - 1];
  const words = (VERB[last] ? [...parts.slice(0, -1), VERB[last]] : parts).join(" ").replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export default function Audit() {
  const { can } = useAuth();
  const [f, setF] = useState({ event: "", actor: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const phone = useIsPhone();
  const { data, pagination, loading, loadingMore, error, reload } = usePagedApi(
    (p) => (can("audit.view") ? api.audit.list({ ...f, page: p }) : Promise.resolve({ data: { items: [], events: [] } })),
    [f],
    { page, append: phone, itemsKey: "items" }
  );
  if (!can("audit.view")) return <Layout title="Audit log"><NoAccess /></Layout>;
  const set = (k) => (e) => { setPage(1); setF({ ...f, [k]: e.target.value }); };
  return (
    <Layout title="Audit log">
      <PageHeader title="Audit log" subtitle="Kept 12 months" />
      <Card>
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-4 mb-4">
          <Chips className="select select-bordered select-sm" aria-label="Action" value={f.event} onChange={set("event")}>
            <option value="">All actions</option>
            {(data?.events || []).map((e) => <option key={e} value={e}>{eventLabel(e)}</option>)}
          </Chips>
          <input className="input input-bordered input-sm" placeholder="Person" aria-label="Person" value={f.actor} onChange={set("actor")} />
          <input type="date" className="input input-bordered input-sm" aria-label="From" value={f.from} onChange={set("from")} />
          <input type="date" className="input input-bordered input-sm" aria-label="To" value={f.to} onChange={set("to")} />
        </div>
        {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.items.length === 0 ? <EmptyState title="No matching entries" /> : (
          <div className="xl:overflow-x-auto">
            <table className="table table-compact w-full table-stack">
              <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Details</th><th>IP</th></tr></thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id}>
                    <td data-label="When" className="whitespace-nowrap text-xs">{formatDateTime(a.at)}</td>
                    <td data-label="Who">{a.actorName || "—"}<div className="text-xs text-slate-500 capitalize">{a.actorRole}</div></td>
                    <td data-primary className="font-medium" title={a.event}>{eventLabel(a.event)}</td>
                    <td data-label="Details" className="text-xs text-slate-600 xl:max-w-md xl:truncate" title={JSON.stringify(a.details)}>{Object.entries(a.details || {}).filter(([k]) => !["actor"].includes(k)).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(" · ")}</td>
                    <td data-label="IP" className="text-xs font-mono">{a.ip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {phone ? <LoadMore pagination={pagination} loading={loadingMore} onMore={() => setPage(pagination.page + 1)} /> : <Pagination pagination={pagination} onPage={setPage} />}
      </Card>
    </Layout>
  );
}
