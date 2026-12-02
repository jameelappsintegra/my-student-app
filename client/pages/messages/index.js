import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../../components/layout/layout";
import Chips from "../../components/common/Chips";
import StudentPicker from "../../components/forms/StudentPicker";
import { Avatar, Card, Dialog, EmptyState, ErrorState, Loading, NoAccess, Notice, PageHeader } from "../../components/common";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { errText } from "../../lib/errors";
import { classLabel, formatDateTime, humanize } from "../../constants";

const STAFF = ["principal", "schooladmin", "teacher", "librarian"];

// Start a conversation. Parents pick a child and one of that child's
// teachers; staff find a student and pick one of the parents.
function NewMessage({ isParent, onClose, onSent }) {
  const [contacts, setContacts] = useState(null);
  const [student, setStudent] = useState(null);
  const [parents, setParents] = useState(null);
  const [to, setTo] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { if (isParent) api.messages.contacts().then((r) => setContacts(r.data)).catch((e) => setError(errText(e))); }, [isParent]);
  useEffect(() => {
    setParents(null); setTo("");
    if (!isParent && student) api.messages.parents(student.id).then((r) => setParents(r.data)).catch((e) => setError(errText(e)));
  }, [isParent, student]);
  const childId = isParent ? student?.id || contacts?.[0]?.student.id : student?.id;
  const people = isParent ? contacts?.find((c) => c.student.id === childId)?.people || [] : parents || [];
  const send = async () => {
    setBusy(true); setError(null);
    try { const r = await api.messages.start({ student: childId, to: to || people[0]?.id, body: body.trim() }); onSent(r.data.id); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog title="New message" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy || !childId || !people.length || !body.trim()} onClick={send}>Send</button>
    </>}>
      <div className="space-y-3">
        {isParent ? (
          !contacts ? <Loading rows={1} /> : contacts.length === 0 ? <p className="text-sm text-slate-500">No children are linked to your account.</p> : (
            <Chips label="About" className="form-control" value={childId} onChange={(e) => { setStudent({ id: e.target.value }); setTo(""); }}
              options={contacts.map((c) => [c.student.id, c.student.name])} />
          )
        ) : <StudentPicker value={student} onChange={setStudent} label="About student" />}
        {childId && (people.length === 0 ? (
          <p className="text-sm text-slate-500">{isParent ? "No teachers are assigned to this class yet." : parents ? "No parent account is linked to this student." : "Loading…"}</p>
        ) : (
          <Chips label="To" className="form-control" value={to || people[0]?.id} onChange={(e) => setTo(e.target.value)}
            options={people.map((p) => [p.id, `${p.name}${p.role && p.role !== "parent" ? ` (${humanize(p.role)})` : ""}`])} />
        ))}
        <label className="form-control"><span className="label-text mb-1">Message</span><textarea className="textarea textarea-bordered" rows={4} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

function Thread({ id, onBack, onRead }) {
  const { data, loading, error, reload } = useApi(() => api.messages.get(id), [id]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState(null);
  const end = useRef(null);
  useEffect(() => { if (data) { onRead(); end.current?.scrollIntoView({ block: "end" }); } }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  // New replies show up without reloading the page.
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === "visible") reload(); }, 20000); return () => clearInterval(t); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (loading && !data) return <Loading rows={3} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const c = data.conversation;
  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setSendError(null);
    try { await api.messages.reply(id, text.trim()); setText(""); reload(); } catch (err) { setSendError(errText(err)); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col min-h-[60vh]">
      <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
        <button className="btn btn-ghost btn-sm btn-square lg:hidden" onClick={onBack} aria-label="Back to conversations">‹</button>
        <Avatar person={c.with} />
        <div className="min-w-0">
          <p className="font-semibold truncate">{c.with.name} <span className="text-xs font-normal text-slate-500">{humanize(c.with.role)}</span></p>
          <p className="text-xs text-slate-500 truncate">About {c.student.name} · {classLabel(c.student.className)}{c.student.section ? ` ${c.student.section}` : ""}</p>
        </div>
      </div>
      <ol className="flex-1 py-3 space-y-2" aria-label="Messages">
        {data.messages.map((m) => (
          <li key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.mine ? "bg-primary text-primary-content rounded-br-sm" : "bg-slate-100 text-slate-800 rounded-bl-sm"}`}>
              <p className="whitespace-pre-line break-words">{m.body}</p>
              <p className={`text-[11px] mt-1 ${m.mine ? "text-primary-content/80" : "text-slate-500"}`}>{m.mine ? "You" : m.from} · {formatDateTime(m.at)}</p>
            </div>
          </li>
        ))}
        <li ref={end} aria-hidden="true" />
      </ol>
      <form onSubmit={send} className="flex gap-2 pt-3 border-t border-slate-100">
        <label className="sr-only" htmlFor="reply">Reply</label>
        <textarea id="reply" rows={1} className="textarea textarea-bordered flex-1 min-h-[2.5rem]" maxLength={2000} placeholder="Write a reply" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) send(e); }} />
        <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy || !text.trim()}>Send</button>
      </form>
      {sendError && <p className="text-sm text-error mt-2" role="alert">{sendError}</p>}
    </div>
  );
}

export default function Messages() {
  const { user } = useAuth();
  const router = useRouter();
  const isParent = user?.role === "parent";
  const allowed = isParent || STAFF.includes(user?.role);
  const { data, meta, loading, error, reload } = useApi(() => (allowed ? api.messages.list() : Promise.resolve({ data: [] })), [allowed]);
  const open = router.query.c || null;
  const setOpen = (id) => router.replace(id ? `/messages?c=${id}` : "/messages", undefined, { shallow: true });
  const [composing, setComposing] = useState(false);
  const [notice, setNotice] = useState(null);
  if (user && !allowed) return <Layout title="Messages"><NoAccess /></Layout>;
  return (
    <Layout title="Messages">
      <PageHeader title="Messages" subtitle={isParent ? "Write to your child's teachers and principal." : "Messages with parents about their children."}
        actions={<button className="btn btn-primary btn-sm" onClick={() => setComposing(true)}>+ New message</button>} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Card className={open ? "hidden lg:block" : ""}>
          {loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? (
            <EmptyState icon="messages" title="No messages yet" message={isParent ? "Start a conversation with your child's class teacher." : "Parents' messages to you show here."} />
          ) : (
            <>
              {meta?.unread > 0 && <p className="text-xs text-primary font-medium mb-2">{meta.unread} unread</p>}
              <ul className="divide-y divide-slate-100 -mx-1" aria-label="Conversations">
                {data.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => setOpen(c.id)} aria-current={open === c.id ? "true" : undefined}
                      className={`w-full text-left flex gap-3 items-center px-1 py-2.5 rounded-xl hover:bg-slate-50 ${open === c.id ? "bg-primary/5" : ""}`}>
                      <Avatar person={c.with} />
                      <span className="min-w-0 flex-1">
                        <span className="flex justify-between gap-2">
                          <span className={`truncate ${c.unread ? "font-semibold" : "font-medium"}`}>{c.with.name}</span>
                          <span className="text-[11px] text-slate-500 shrink-0">{formatDateTime(c.lastMessageAt)}</span>
                        </span>
                        <span className="block text-xs text-slate-500 truncate">About {c.student.name}</span>
                        {c.last && <span className={`block text-sm truncate ${c.unread ? "text-slate-900" : "text-slate-500"}`}>{c.last}</span>}
                      </span>
                      {c.unread > 0 && <span className="badge badge-primary badge-sm" aria-label={`${c.unread} unread`}>{c.unread}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
        <Card className={open ? "" : "hidden lg:block"}>
          {open ? <Thread key={open} id={open} onBack={() => setOpen(null)} onRead={reload} /> : <EmptyState icon="messages" title="Choose a conversation" message="Or start a new message." />}
        </Card>
      </div>
      {composing && <NewMessage isParent={isParent} onClose={() => setComposing(false)} onSent={(id) => { setComposing(false); setNotice("Message sent"); reload(); setOpen(id); }} />}
    </Layout>
  );
}
