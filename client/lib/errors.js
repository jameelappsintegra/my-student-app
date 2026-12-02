// One readable line from an API error (field errors joined).
export const errText = (err) => (err?.errors?.length ? err.errors.map((e) => e.message).join(". ") : err?.message || "Something went wrong.");
