import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OverviewTab from "../components/student/OverviewTab";
import { api } from "../services/api";

jest.mock("../services/api", () => {
  const actual = jest.requireActual("../services/api");
  return { ...actual, api: { ...actual.api, students: { ...actual.api.students, updateAddress: jest.fn() } } };
});

beforeEach(() => jest.clearAllMocks());

const student = { id: "s1", firstName: "Meera", lastName: "Nair", dateOfBirth: "2016-03-03", gender: "female", className: "4", school: { name: "GVPS" }, address: "12 Lake View, Chennai", previousAddress: "4 Old Street, Madurai", previousAddressSame: false };

test("shows current and previous address; 'same as current' shows as a chip", () => {
  const { rerender } = render(<OverviewTab s={student} />);
  expect(screen.getByText("Current address")).toBeInTheDocument();
  expect(screen.getByText("4 Old Street, Madurai")).toBeInTheDocument();
  // Without permission there is no edit button.
  expect(screen.queryByRole("button", { name: /Edit address/ })).not.toBeInTheDocument();
  rerender(<OverviewTab s={{ ...student, previousAddress: undefined, previousAddressSame: true }} />);
  expect(screen.getByText("Same as current")).toBeInTheDocument();
});

test("a parent or the office edits the addresses; 'same as current' hides the previous address box", async () => {
  const user = userEvent.setup();
  const onChange = jest.fn();
  api.students.updateAddress.mockResolvedValue({ message: "Address saved", data: { ...student, address: "8 New Colony", previousAddressSame: true, previousAddress: undefined } });
  render(<OverviewTab s={student} canEditAddress onChange={onChange} />);
  await user.click(screen.getByRole("button", { name: /Edit address/ }));
  const dialog = screen.getByRole("dialog", { name: "Edit address" });
  const current = within(dialog).getByLabelText(/^Current address/);
  await user.clear(current);
  await user.type(current, "8 New Colony");
  expect(within(dialog).getByLabelText("Previous address")).toHaveValue("4 Old Street, Madurai");
  await user.click(within(dialog).getByRole("button", { name: "Same as current address" }));
  expect(within(dialog).getByRole("button", { name: "Same as current address" })).toHaveAttribute("aria-pressed", "true");
  expect(within(dialog).queryByLabelText("Previous address")).not.toBeInTheDocument();
  await user.click(within(dialog).getByRole("button", { name: "Save address" }));
  expect(api.students.updateAddress).toHaveBeenCalledWith("s1", { address: "8 New Colony", previousAddressSame: true });
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ address: "8 New Colony" }), "Address saved");
});

test("the current address can't be left empty", async () => {
  const user = userEvent.setup();
  render(<OverviewTab s={student} canEditAddress onChange={jest.fn()} />);
  await user.click(screen.getByRole("button", { name: /Edit address/ }));
  const dialog = screen.getByRole("dialog", { name: "Edit address" });
  await user.clear(within(dialog).getByLabelText(/^Current address/));
  await user.click(within(dialog).getByRole("button", { name: "Save address" }));
  expect(within(dialog).getByRole("alert")).toHaveTextContent("Enter the current address");
  expect(api.students.updateAddress).not.toHaveBeenCalled();
});
