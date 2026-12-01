import { useState } from "react";
import { Card, Details, Dialog } from "../common";
import Icon from "../common/Icon";
import AddressFields from "../forms/AddressFields";
import { api } from "../../services/api";
import { TRANSPORT, ageFrom, classLabel, formatDate } from "../../constants";

// Edit just the addresses (parents for their child, or the school office).
function AddressDialog({ s, onClose, onSaved }) {
  const [f, setF] = useState({ address: s.address || "", previousAddress: s.previousAddress || "", previousAddressSame: Boolean(s.previousAddressSame) });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const save = async () => {
    if (!f.address.trim()) { setErrors({ address: "Enter the current address" }); return; }
    setBusy(true); setError(null);
    try {
      const r = await api.students.updateAddress(s.id, { address: f.address.trim(), previousAddressSame: f.previousAddressSame, ...(f.previousAddressSame ? {} : { previousAddress: f.previousAddress.trim() }) });
      onSaved(r.data, r.message);
    } catch (err) {
      setError(err); setBusy(false);
    }
  };
  return (
    <Dialog
      title="Edit address"
      onClose={onClose}
      footer={<><button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className={`btn btn-primary ${busy ? "loading" : ""}`} disabled={busy} onClick={save}>Save address</button></>}
    >
      <AddressFields idPrefix="edit" value={f} errors={errors} onChange={(k, v) => { setF((x) => ({ ...x, [k]: v })); setErrors({}); }} rows={3} />
      {error && <div className="alert alert-error py-2 mt-3" role="alert"><span>{error.message}</span></div>}
    </Dialog>
  );
}

const sameChip = <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary"><Icon name="check" className="w-3.5 h-3.5" />Same as current</span>;

export default function OverviewTab({ s, canEditAddress = false, onChange }) {
  const [editing, setEditing] = useState(false);
  const age = ageFrom(s.dateOfBirth);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="Personal">
        <Details
          items={[
            ["Date of birth", `${formatDate(s.dateOfBirth)}${age !== null ? ` (${age} years)` : ""}`],
            ["Gender", s.gender && s.gender[0].toUpperCase() + s.gender.slice(1)],
            ["Blood group", s.bloodGroup],
            ["Nationality", s.nationality],
            ["Previous school", s.previousSchool],
          ]}
        />
      </Card>
      <Card title="School">
        <Details
          items={[
            ["School", s.school?.name],
            ["Admission number", s.admissionNumber],
            ["Class", `${classLabel(s.className)}${s.section ? ` – ${s.section}` : ""}`],
            ["Roll number", s.rollNumber],
            ["Academic year", s.academicYear],
            ["Admitted on", formatDate(s.admissionDate)],
          ]}
        />
      </Card>
      <Card title="Address and contact">
        {canEditAddress && (
          <div className="flex justify-end -mt-11 mb-3">
            <button type="button" className="btn btn-ghost btn-sm gap-1" onClick={() => setEditing(true)}><Icon name="edit" className="w-4 h-4" />Edit address</button>
          </div>
        )}
        <Details
          items={[
            ["Current address", s.address],
            ["Previous address", s.previousAddressSame ? sameChip : s.previousAddress],
            ["Student phone", s.phone && <a className="link link-primary" href={`tel:${s.phone.replace(/\s/g, "")}`}>{s.phone}</a>],
            ["Student email", s.email && <a className="link link-primary" href={`mailto:${s.email}`}>{s.email}</a>],
          ]}
        />
      </Card>
      {editing && <AddressDialog s={s} onClose={() => setEditing(false)} onSaved={(updated, msg) => { setEditing(false); onChange?.(updated, msg); }} />}
      <Card title="Transport">
        <Details items={[["Mode", TRANSPORT[s.transport]], ["Bus route", s.busRoute]]} />
      </Card>
    </div>
  );
}
