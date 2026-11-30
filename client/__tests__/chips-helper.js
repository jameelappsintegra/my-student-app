import { screen } from "@testing-library/react";

// Picks a choice in a chip group (or, for long lists, the dropdown it falls
// back to) by its value: pick(user, "School", "s1").
export async function pick(user, name, value, root = screen) {
  const group = root.queryByRole("radiogroup", { name });
  if (!group) return user.selectOptions(root.getByRole("combobox", { name }), value);
  const chip = [...group.querySelectorAll("[role=radio]")].find((b) => b.getAttribute("data-value") === String(value));
  if (!chip) throw new Error(`No "${value}" chip in ${name}`);
  return user.click(chip);
}
