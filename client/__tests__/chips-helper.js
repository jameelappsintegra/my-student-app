import { act, screen } from "@testing-library/react";

// Picks a choice in a chip group (or, for long lists, the dropdown it falls
// back to) by its value: pick(user, "School", "s1").
export async function pick(user, name, value, root = screen) {
  const group = root.queryByRole("radiogroup", { name });
  if (!group) {
    const select = root.queryByRole("combobox", { name });
    if (select) return user.selectOptions(select, value);
    // A single choice is picked automatically and not shown.
    return act(async () => {});
  }
  const chip = [...group.querySelectorAll("[role=radio]")].find((b) => b.getAttribute("data-value") === String(value));
  if (!chip) throw new Error(`No "${value}" chip in ${name}`);
  return user.click(chip);
}
