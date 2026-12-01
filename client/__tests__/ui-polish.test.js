import { act, render, screen, waitFor, within } from "@testing-library/react";
import { pick } from "./chips-helper";
import userEvent from "@testing-library/user-event";
import { AuthProvider } from "../context/auth";
import Account from "../pages/account";
import Login from "../pages/login";
import GettingStarted from "../components/home/GettingStarted";
import { FilterPanel, Notice, useConfirm } from "../components/common";
import { setPref } from "../lib/preferences";
import { permissionsFor } from "./permissions-helper";
import { api } from "../services/api";

jest.mock("../services/api", () => {
  const actual = jest.requireActual("../services/api");
  return { ...actual, api: { ...actual.api, auth: { me: jest.fn(), login: jest.fn() }, notifications: { list: jest.fn(() => Promise.resolve({ data: { items: [], unread: 0 } })), read: jest.fn() } } };
});

const as = (role) => api.auth.me.mockResolvedValue({ data: { user: { id: `u-${role}`, name: "Meena Raj", username: "meena", role, permissions: permissionsFor(role) } } });
beforeEach(() => {
  jest.clearAllMocks();
  window.localStorage.clear();
  act(() => { setPref("mode", "system"); setPref("lang", "en"); });
  document.documentElement.className = "";
});

test("dark mode switches the role theme to its dark variant and back", async () => {
  as("parent");
  const user = userEvent.setup();
  render(<AuthProvider><Account /></AuthProvider>);
  await screen.findByRole("heading", { name: "My account" });
  expect(document.documentElement.getAttribute("data-theme")).toBe("edupro-parent");
  await user.click(screen.getByRole("radio", { name: "Dark" }));
  await waitFor(() => expect(document.documentElement.getAttribute("data-theme")).toBe("edupro-parent-dark"));
  expect(document.documentElement.classList.contains("dark")).toBe(true);
  expect(window.localStorage.getItem("edupro.mode")).toBe("dark");
  await user.click(screen.getByRole("radio", { name: "Light" }));
  await waitFor(() => expect(document.documentElement.classList.contains("dark")).toBe(false));
});

test("choosing Tamil translates the menu and sets the page language", async () => {
  as("parent");
  const user = userEvent.setup();
  render(<AuthProvider><Account /></AuthProvider>);
  // The page's own menu (sidebar) and phone tabs.
  expect((await screen.findAllByRole("link", { name: "Progress" })).length).toBeGreaterThan(0);
  await pick(user, "Language", "ta");
  expect((await screen.findAllByRole("link", { name: "முன்னேற்றம்" })).length).toBeGreaterThan(0);
  expect(screen.getByRole("heading", { name: "என் கணக்கு" })).toBeInTheDocument();
  expect(screen.getAllByRole("button", { name: "வெளியேறு" }).length).toBeGreaterThan(0);
  expect(document.documentElement.getAttribute("lang")).toBe("ta");
  await pick(user, "மொழி", "hi");
  expect((await screen.findAllByRole("link", { name: "प्रगति" })).length).toBeGreaterThan(0);
});

test("the sign-in page offers a language and no longer says staff only", async () => {
  const user = userEvent.setup();
  render(<Login />);
  expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  expect(screen.queryByText(/staff only/i)).not.toBeInTheDocument();
  await pick(user, "Language", "hi");
  expect(await screen.findByRole("button", { name: "साइन इन" })).toBeInTheDocument();
});

test("success toasts fade after 6 seconds; error toasts stay", () => {
  jest.useFakeTimers();
  const dismiss = jest.fn();
  const { rerender } = render(<Notice message="Saved" onDismiss={dismiss} />);
  expect(screen.getByRole("status")).toHaveTextContent("Saved");
  act(() => { jest.advanceTimersByTime(6100); });
  expect(dismiss).toHaveBeenCalledTimes(1);
  dismiss.mockClear();
  rerender(<Notice message={{ tone: "error", text: "Couldn't save" }} onDismiss={dismiss} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Couldn't save");
  act(() => { jest.advanceTimersByTime(10000); });
  expect(dismiss).not.toHaveBeenCalled();
  jest.useRealTimers();
});

test("getting-started tips show once per person until dismissed", async () => {
  as("librarian");
  const user = userEvent.setup();
  const { unmount } = render(<AuthProvider><GettingStarted /></AuthProvider>);
  expect(await screen.findByRole("heading", { name: "Getting Started" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Remind overdue readers/ })).toHaveAttribute("href", "/library?tab=loans&status=overdue");
  await user.click(screen.getByRole("button", { name: /View Guide/ }));
  const guide = screen.getByRole("dialog", { name: "Getting Started" });
  await user.click(within(guide).getByRole("button", { name: "Hide Getting Started" }));
  expect(screen.queryByText(/Getting Started/)).not.toBeInTheDocument();
  unmount();
  render(<AuthProvider><GettingStarted /></AuthProvider>);
  await waitFor(() => expect(api.auth.me).toHaveBeenCalledTimes(2));
  expect(screen.queryByText(/Getting Started/)).not.toBeInTheDocument();
});

test("filter panel opens on phones and shows how many filters are on", async () => {
  const user = userEvent.setup();
  render(<FilterPanel active={2}><select aria-label="School" /></FilterPanel>);
  const toggle = screen.getByRole("button", { name: /Filters \(2\)/ });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  await user.click(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "true");
});

function ConfirmDemo({ onYes }) {
  const [confirm, dialog] = useConfirm();
  return <>{dialog}<button onClick={async () => { if (await confirm({ title: "Remove it?", confirmLabel: "Remove", danger: true })) onYes(); }}>Remove</button></>;
}
test("confirmations: nothing happens until confirmed", async () => {
  const yes = jest.fn();
  const user = userEvent.setup();
  render(<ConfirmDemo onYes={yes} />);
  await user.click(screen.getByRole("button", { name: "Remove" }));
  expect(screen.getByRole("dialog")).toHaveTextContent("Remove it?");
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(yes).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Remove" }));
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove" }));
  expect(yes).toHaveBeenCalledTimes(1);
});

test("the side menu hides to an icon rail and shows again, remembered on this device", async () => {
  as("admin");
  act(() => setPref("sidebar", "open"));
  const user = userEvent.setup();
  render(<AuthProvider><Account /></AuthProvider>);
  const nav = await screen.findByRole("navigation", { name: "Main" });
  const hide = within(nav).getByRole("button", { name: "Hide menu" });
  expect(hide).toHaveAttribute("aria-expanded", "true");
  expect(nav.className).not.toMatch(/lg:w-20/);
  await user.click(hide);
  const show = within(nav).getByRole("button", { name: "Show menu" });
  expect(show).toHaveAttribute("aria-expanded", "false");
  expect(nav.className).toMatch(/lg:w-20/);
  expect(window.localStorage.getItem("edupro.sidebar")).toBe("collapsed");
  // Labels stay readable to screen readers and as tooltips.
  expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute("title", "Home");
  await user.click(show);
  expect(within(nav).getByRole("button", { name: "Hide menu" })).toBeInTheDocument();
  expect(window.localStorage.getItem("edupro.sidebar")).toBe("open");
});

describe("dashboard look", () => {
  const appearance = (data) => {
    api.appearance = {
      get: jest.fn(() => Promise.resolve({ data })),
      setMine: jest.fn((theme) => Promise.resolve({ data: { ...data, theme } })),
      save: jest.fn((body) => Promise.resolve({ message: "Appearance settings saved", data: { ...data, settings: { ...data.settings, ...body } } })),
    };
  };

  test("the super admin picks a look, the default and which roles may switch", async () => {
    as("admin");
    appearance({ theme: "classic", canSwitch: true, themes: ["classic", "welcome"], settings: { defaultTheme: "classic", themeSwitchRoles: [] }, grantableRoles: ["schooladmin", "principal", "teacher"] });
    const user = userEvent.setup();
    render(<AuthProvider><Account /></AuthProvider>);
    const mine = await screen.findByRole("radiogroup", { name: "Your dashboard look" });
    await user.click(within(mine).getByRole("radio", { name: /Welcome/ }));
    expect(api.appearance.setMine).toHaveBeenCalledWith("welcome");
    await user.click(within(screen.getByRole("radiogroup", { name: "Default look" })).getByRole("radio", { name: /Welcome/ }));
    await user.click(screen.getByRole("checkbox", { name: "Teachers" }));
    await user.click(screen.getByRole("checkbox", { name: "Principals" }));
    expect(screen.getByRole("checkbox", { name: "Super admin (always)" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Save for everyone" }));
    expect(api.appearance.save).toHaveBeenCalledWith({ defaultTheme: "welcome", themeSwitchRoles: ["teacher", "principal"] });
    expect(await screen.findByText("Appearance settings saved")).toBeInTheDocument();
  });

  test("people whose role may not switch don't see the choice", async () => {
    as("teacher");
    appearance({ theme: "welcome", canSwitch: false, themes: ["classic", "welcome"] });
    render(<AuthProvider><Account /></AuthProvider>);
    await screen.findByRole("heading", { name: "My account" });
    await waitFor(() => expect(api.appearance.get).toHaveBeenCalled());
    expect(screen.queryByRole("radiogroup", { name: "Your dashboard look" })).not.toBeInTheDocument();
  });
});

test("the welcome banner greets by name with one next step for the role", async () => {
  const WelcomeHero = require("../components/home/WelcomeHero").default;
  as("teacher");
  render(<AuthProvider><WelcomeHero /></AuthProvider>);
  expect(await screen.findByRole("heading", { name: "Welcome back, Meena Raj!" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Take attendance" })).toHaveAttribute("href", "/attendance");
  expect(document.querySelectorAll("a a")).toHaveLength(0);
});
