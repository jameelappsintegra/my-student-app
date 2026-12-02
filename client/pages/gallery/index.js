import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../../components/layout/layout";
import Chips from "../../components/common/Chips";
import SchoolSelect from "../../components/forms/SchoolSelect";
import { Card, Dialog, EmptyState, ErrorState, Loading, Notice, PageHeader, useConfirm } from "../../components/common";
import Icon from "../../components/common/Icon";
import useApi from "../../hooks/useApi";
import { useAuth } from "../../context/auth";
import { api } from "../../services/api";
import { errText } from "../../lib/errors";
import { CLASSES, classLabel, formatDate, todayIso } from "../../constants";

function NewAlbum({ onClose, onDone }) {
  const { user } = useAuth();
  const teacher = user?.role === "teacher";
  const mine = (user?.assignments || []);
  const [f, setF] = useState({ school: teacher ? mine[0]?.school || "" : "", className: teacher ? mine[0]?.className || "" : "", title: "", description: "", eventDate: todayIso() });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Dialog title="New album" onClose={onClose} footer={<>
      <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
      <button className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy || !f.school} onClick={async () => {
        setBusy(true); setError(null);
        try { const r = await api.gallery.create({ ...f, title: f.title.trim(), description: f.description.trim() }); onDone(r.message, r.data.id); } catch (e) { setError(errText(e)); } finally { setBusy(false); }
      }}>Create</button>
    </>}>
      <div className="space-y-3">
        {teacher ? (
          <Chips label="Class" value={`${f.school}|${f.className}`} onChange={(e) => { const [school, className] = e.target.value.split("|"); setF({ ...f, school, className }); }}
            options={[...new Map(mine.map((a) => [`${a.school}|${a.className}`, classLabel(a.className)])).entries()]} />
        ) : (
          <>
            <SchoolSelect value={f.school} onChange={(school) => setF((x) => ({ ...x, school }))} />
            <Chips label="Who can see it" value={f.className} onChange={(e) => setF({ ...f, className: e.target.value })} max={0}>
              <option value="">Whole school</option>
              {CLASSES.map((c) => <option key={c.code} value={c.code}>{c.label} only</option>)}
            </Chips>
          </>
        )}
        <label className="form-control"><span className="label-text mb-1">Title</span><input className="input input-bordered input-sm" placeholder="Annual Day 2026" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label className="form-control"><span className="label-text mb-1">Event date</span><input type="date" className="input input-bordered input-sm" value={f.eventDate} onChange={(e) => setF({ ...f, eventDate: e.target.value })} /></label>
        <label className="form-control"><span className="label-text mb-1">About (optional)</span><textarea className="textarea textarea-bordered" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        {error && <div className="alert alert-error py-2" role="alert"><span>{error}</span></div>}
      </div>
    </Dialog>
  );
}

function Album({ id, onBack, onChanged }) {
  const { data, loading, error, reload } = useApi(() => api.gallery.get(id), [id]);
  const [view, setView] = useState(null);
  const [upload, setUpload] = useState(null);
  const [notice, setNotice] = useState(null);
  const [confirm, dialog] = useConfirm();
  const input = useRef(null);
  // Keys move between photos in the viewer.
  useEffect(() => {
    if (view === null || !data) return undefined;
    const onKey = (e) => {
      if (e.key === "ArrowRight") setView((v) => Math.min(v + 1, data.photos.length - 1));
      if (e.key === "ArrowLeft") setView((v) => Math.max(v - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, data]);
  if (loading && !data) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const add = async (files) => {
    const list = [...files];
    let ok = 0;
    for (let i = 0; i < list.length; i++) {
      setUpload({ done: i, total: list.length });
      try { await api.gallery.upload(id, list[i]); ok++; } catch (e) { setNotice({ text: `${list[i].name}: ${errText(e)}`, tone: "error" }); break; }
    }
    setUpload(null);
    if (ok) setNotice(`${ok} photo${ok > 1 ? "s" : ""} added`);
    reload(); onChanged();
  };
  const photo = view !== null ? data.photos[view] : null;
  return (
    <div>
      {dialog}
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>‹ Albums</button>
        <div className="flex-1 min-w-0">
          <h2 className="font-semibold text-slate-900 truncate">{data.title}</h2>
          <p className="text-xs text-slate-500">{data.className ? classLabel(data.className) : "Whole school"}{data.eventDate ? ` · ${formatDate(data.eventDate)}` : ""} · {data.photos.length} photos</p>
        </div>
        {data.canEdit && (
          <>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => { if (e.target.files.length) add(e.target.files); e.target.value = ""; }} />
            <button className={`btn btn-primary btn-sm ${upload ? "loading" : ""}`} disabled={Boolean(upload)} onClick={() => input.current?.click()}>
              {upload ? `Uploading ${upload.done + 1} of ${upload.total}` : <><Icon name="upload" className="w-4 h-4" /> Add photos</>}
            </button>
            <button className="btn btn-ghost btn-sm text-error" onClick={async () => {
              if (!(await confirm({ title: `Delete ${data.title}?`, message: "The album and all its photos are removed.", confirmLabel: "Delete", danger: true }))) return;
              try { await api.gallery.remove(id); onChanged("Album deleted"); onBack(); } catch (e) { setNotice({ text: errText(e), tone: "error" }); }
            }}>Delete album</button>
          </>
        )}
      </div>
      {data.description && <p className="text-sm text-slate-600 mb-3">{data.description}</p>}
      {data.photos.length === 0 ? <Card><EmptyState icon="gallery" title="No photos yet" message={data.canEdit ? "Add photos; families are told when the first one is up." : ""} /></Card> : (
        <ul className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-1.5 sm:gap-2">
          {data.photos.map((p, i) => (
            <li key={p.id}>
              <button type="button" className="block w-full aspect-square overflow-hidden rounded-lg bg-slate-100" onClick={() => setView(i)} aria-label={`Open photo ${i + 1}${p.caption ? `: ${p.caption}` : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={p.caption || ""} loading="lazy" className="w-full h-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {photo && (
        <div className="fixed inset-0 z-50 bg-black/90 flex flex-col" role="dialog" aria-modal="true" aria-label="Photo viewer">
          <div className="flex items-center gap-2 p-2 text-white">
            <span className="text-sm flex-1">{view + 1} / {data.photos.length}{photo.caption ? ` · ${photo.caption}` : ""}</span>
            <a className="btn btn-ghost btn-sm text-white" href={photo.url} download>Download</a>
            {data.canEdit && <button className="btn btn-ghost btn-sm text-white" onClick={async () => {
              if (!(await confirm({ title: "Remove this photo?", confirmLabel: "Remove", danger: true }))) return;
              await api.gallery.removePhoto(id, photo.id); setView(null); reload(); onChanged();
            }}>Remove</button>}
            <button className="btn btn-ghost btn-sm btn-circle text-white" onClick={() => setView(null)} aria-label="Close">✕</button>
          </div>
          <div className="flex-1 flex items-center justify-center min-h-0 relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={photo.caption || `Photo ${view + 1}`} className="max-w-full max-h-full object-contain" />
            {view > 0 && <button className="btn btn-circle btn-ghost text-white absolute left-2" onClick={() => setView(view - 1)} aria-label="Previous photo">‹</button>}
            {view < data.photos.length - 1 && <button className="btn btn-circle btn-ghost text-white absolute right-2" onClick={() => setView(view + 1)} aria-label="Next photo">›</button>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Gallery() {
  const { can } = useAuth();
  const router = useRouter();
  const open = router.query.album || null;
  const setOpen = (id) => router.push(id ? `/gallery?album=${id}` : "/gallery", undefined, { shallow: true });
  const { data, loading, error, reload } = useApi(() => api.gallery.list(), []);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState(null);
  return (
    <Layout title="Photo gallery">
      <PageHeader title="Photo gallery" subtitle="Photos from school events and class activities."
        actions={!open && can("gallery.manage") && <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>+ New album</button>} />
      <Notice message={notice} onDismiss={() => setNotice(null)} />
      {open ? <Album id={open} onBack={() => setOpen(null)} onChanged={(m) => { if (m) setNotice(m); reload(); }} /> : loading && !data ? <Loading /> : error ? <ErrorState error={error} onRetry={reload} /> : data.length === 0 ? (
        <Card><EmptyState icon="gallery" title="No albums yet" message={can("gallery.manage") ? "Create an album for an event, then add photos." : "When the school shares photos, they show here."} /></Card>
      ) : (
        <ul className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
          {data.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => setOpen(a.id)} className="w-full text-left bg-white rounded-2xl border border-slate-200 overflow-hidden hover:border-primary/50 transition-colors">
                <span className="block aspect-[4/3] bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {a.coverUrl ? <img src={a.coverUrl} alt="" loading="lazy" className="w-full h-full object-cover" /> : <span className="w-full h-full grid place-items-center text-slate-300"><Icon name="gallery" className="w-10 h-10" /></span>}
                </span>
                <span className="block p-3">
                  <span className="block font-medium text-slate-900 truncate">{a.title}</span>
                  <span className="block text-xs text-slate-500 truncate">{a.className ? classLabel(a.className) : a.school.name} · {a.photoCount} photos{a.eventDate ? ` · ${formatDate(a.eventDate)}` : ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {creating && <NewAlbum onClose={() => setCreating(false)} onDone={(m, id) => { setCreating(false); setNotice(m); reload(); setOpen(id); }} />}
    </Layout>
  );
}
