// Moving between students on the profile: the next and previous student
// in the list you came from (as it was filtered and sorted), or, when the
// profile was opened another way (search, a notification), the student's
// own class in roll order. Kept for this browser tab only.
import { useEffect, useState } from "react";
import { api } from "../services/api";

const KEY = "edupro.studentList";
const DIR = "edupro.studentSwipe";
const nameOf = (s) => [s.firstName, s.lastName].filter(Boolean).join(" ");

function read() {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}

// Called by the students list with the rows it shows.
export function rememberStudents(rows) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ items: rows.map((s) => ({ id: s.id, name: nameOf(s) })) }));
  } catch {
    // Not saved: the profile falls back to the student's class.
  }
}

// Which way the last move went, for the slide-in.
export function setDirection(dir) {
  try { window.sessionStorage.setItem(DIR, dir); } catch { /* fine */ }
}
export function takeDirection() {
  try {
    const d = window.sessionStorage.getItem(DIR);
    window.sessionStorage.removeItem(DIR);
    return d;
  } catch {
    return null;
  }
}

const around = (items, id) => {
  const i = items.findIndex((x) => x.id === id);
  if (i < 0) return null;
  return { prev: items[i - 1] || null, next: items[i + 1] || null, position: i + 1, total: items.length };
};

// { prev, next, position, total } for this student, or null when there is
// nowhere to go (a shared record from another school, or a class of one).
export function useStudentNeighbours(student, enabled = true) {
  const [nav, setNav] = useState(null);
  const id = student?.id;
  useEffect(() => {
    if (!id || !enabled) { setNav(null); return undefined; }
    const stored = read();
    const fromList = stored && around(stored.items, id);
    if (fromList) { setNav(fromList); return undefined; }
    // Opened from elsewhere: use the student's class.
    let gone = false;
    const school = student.school?.id || student.school;
    if (!school || !student.className) { setNav(null); return undefined; }
    Promise.resolve()
      .then(() => api.students.list({ school, className: student.className, section: student.section || "", sort: "rollNumber", limit: 100 }))
      .then((r) => {
        if (gone) return;
        const rows = r.data || [];
        rememberStudents(rows);
        setNav(around(rows.map((s) => ({ id: s.id, name: nameOf(s) })), id));
      })
      .catch(() => { if (!gone) setNav(null); });
    return () => { gone = true; };
  }, [id, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return nav && nav.total > 1 ? nav : null;
}

// A sideways swipe on a phone. Ignores swipes that start on something that
// scrolls sideways itself (tab bars, tables, calendars) or on a form field,
// and mostly-vertical movements (ordinary scrolling).
export function swipeHandlers(onSwipe) {
  let start = null;
  return {
    onTouchStart: (e) => {
      const t = e.touches[0];
      const busy = e.target.closest?.("input, textarea, select, [contenteditable], .tabs-scroll, .overflow-x-auto, [data-no-swipe]");
      start = !busy && e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
    },
    onTouchEnd: (e) => {
      if (!start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      const quick = Date.now() - start.at < 800;
      start = null;
      if (quick && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) onSwipe(dx < 0 ? "next" : "prev");
    },
  };
}
