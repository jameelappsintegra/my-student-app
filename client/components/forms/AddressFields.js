// Current address, and the previous address (or "Same as current" when the
// family hasn't moved). Used by the student forms, the admission form and
// the address dialog on the profile.
import Icon from "../common/Icon";

export default function AddressFields({ value, onChange, errors = {}, idPrefix = "addr", required = true, rows = 2 }) {
  const same = Boolean(value.previousAddressSame);
  const err = (k) => errors[k];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="form-control w-full">
        <label className="label py-1" htmlFor={`${idPrefix}-address`}>
          <span className="label-text font-medium">Current address{required && <span className="text-error"> *</span>}</span>
        </label>
        <textarea
          id={`${idPrefix}-address`}
          rows={rows}
          className={`textarea textarea-bordered w-full ${err("address") ? "textarea-error" : ""}`}
          value={value.address}
          onChange={(e) => onChange("address", e.target.value)}
          aria-invalid={err("address") ? true : undefined}
          placeholder="House, street, area, city, PIN"
        />
        {err("address") && <span className="text-error text-xs mt-1" role="alert">{err("address")}</span>}
      </div>
      <div className="form-control w-full">
        <div className="label py-1 gap-2">
          <label className="label-text font-medium" htmlFor={`${idPrefix}-previous`} id={`${idPrefix}-previous-label`}>Previous address</label>
          <button
            type="button"
            aria-pressed={same}
            onClick={() => onChange("previousAddressSame", !same)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${same ? "border-primary bg-primary text-primary-content" : "border-slate-300 bg-white text-slate-700 hover:border-primary"}`}
          >
            {same && <Icon name="check" className="w-3.5 h-3.5" />}Same as current address
          </button>
        </div>
        {same ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-600">The family still lives at the current address.</p>
        ) : (
          <textarea
            id={`${idPrefix}-previous`}
            rows={rows}
            className={`textarea textarea-bordered w-full ${err("previousAddress") ? "textarea-error" : ""}`}
            value={value.previousAddress || ""}
            onChange={(e) => onChange("previousAddress", e.target.value)}
            placeholder="If they moved, where they lived before (optional)"
          />
        )}
        {err("previousAddress") && <span className="text-error text-xs mt-1" role="alert">{err("previousAddress")}</span>}
      </div>
    </div>
  );
}
