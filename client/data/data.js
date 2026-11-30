// Navigation. Items show only to people with the permission (the API checks
// again), and, when `roles` is set, only to those roles. `mobile` items
// appear in the phone's bottom tab bar.
const menuItems = [
  { name: "Home", group: "", short: "Home", link: "/", icon: "home", mobile: true },
  { name: "Attendance", group: "Daily", short: "Attendance", link: "/attendance", icon: "userCheck", mobile: true, perm: "attendance.mark" },
  { name: "Homework", group: "Daily", short: "Homework", link: "/homework", icon: "book", mobile: ["teacher", "parent", "student"], roles: ["admin", "principal", "teacher", "parent", "student"] },
  { name: "Timetable", group: "Daily", short: "Timetable", link: "/timetable", icon: "clock", mobile: "student" },
  { name: "Calendar", group: "Daily", short: "Calendar", link: "/calendar", icon: "calendar" },
  { name: "Announcements", group: "Daily", link: "/announcements", icon: "megaphone" },
  { name: "Leave requests", group: "Daily", short: "Leave", link: "/leave", icon: "leave", perm: ["leave.request", "leave.decide"], mobile: "parent" },
  { name: "Students", group: "Students", short: "Students", link: "/students", icon: "students", mobile: true, perm: "students.search", roles: ["admin", "schooladmin", "principal", "teacher"] },
  { name: "Progress", group: "Students", short: "Progress", link: "/progress", icon: "chart", roles: ["parent", "student"], mobile: ["parent", "student"] },
  { name: "Fees & receipts", group: "Students", short: "Fees", link: "/fees", icon: "wallet", perm: "fees.view", roles: ["parent"] },
  { name: "Class insights", group: "Students", short: "Insights", link: "/insights", icon: "trendUp", perm: "reports.view", roles: ["teacher", "principal", "admin"] },
  { name: "Admissions", group: "Students", short: "Admissions", link: "/admissions", icon: "admissions", mobile: true, perm: ["admissions.manage", "admissions.view"] },
  { name: "Publish results", group: "Students", link: "/results", icon: "award", perm: "results.publish" },
  { name: "Promote students", group: "Students", link: "/students/promote", icon: "promote", perm: "students.promote" },
  { name: "Reports", group: "Students", short: "Reports", link: "/reports", icon: "report", perm: "reports.view", mobile: "principal" },
  { name: "Certificates", group: "Students", link: "/certificates", icon: "certificate", perm: "certificates.issue" },
  { name: "Shared records", group: "Students", link: "/shares", icon: "share", perm: ["shares.request", "shares.approve"] },
  { name: "Library", group: "Library & transport", short: "Library", link: "/library", icon: "library", mobile: "librarian" },
  { name: "Transport", group: "Library & transport", link: "/transport", icon: "bus", perm: "transport.manage" },
  { name: "Schools", group: "Admin", link: "/schools", icon: "schools", perm: "schools.manage" },
  { name: "Users", group: "Admin", link: "/users", icon: "users", perm: "users.manage" },
  { name: "School settings", group: "Admin", link: "/settings", icon: "settings", perm: "settings.manage" },
  { name: "Audit log", group: "Admin", link: "/audit", icon: "shield", perm: "audit.view" },
  // Reached from the name in the sidebar; a bottom tab for parents.
  { name: "My account", group: "", short: "Account", link: "/account", icon: "account", mobile: ["parent", "student", "librarian"], sidebar: false },
];

const allowed = (can, perm) => !perm || (Array.isArray(perm) ? perm.some(can) : can(perm));
export const visibleItems = (can, role) => menuItems.filter((m) => allowed(can, m.perm) && (!m.roles || m.roles.includes(role)));
export const sidebarItems = (can, role) => visibleItems(can, role).filter((m) => m.sidebar !== false);
export const tabItems = (can, role) =>
  visibleItems(can, role).filter((m) => m.mobile === true || m.mobile === role || (Array.isArray(m.mobile) && m.mobile.includes(role))).slice(0, 5);

export default menuItems;
