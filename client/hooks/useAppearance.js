// The dashboard look for the signed-in person ("classic" or "welcome"),
// loaded once and shared by every component; changing it updates them all.
import { useEffect, useState } from "react";
import { api } from "../services/api";
import { useAuth } from "../context/auth";

let cache = { userId: null, data: null, promise: null };
const listeners = new Set();
const publish = (data) => {
  cache.data = data;
  listeners.forEach((fn) => fn(data));
};

export function setAppearance(data) {
  publish(data);
}

export default function useAppearance() {
  const { user } = useAuth();
  const [data, setData] = useState(cache.userId === user?.id ? cache.data : null);
  useEffect(() => {
    if (!user) return undefined;
    listeners.add(setData);
    if (cache.userId !== user.id) cache = { userId: user.id, data: null, promise: null };
    if (cache.data) setData(cache.data);
    else {
      // On failure show the classic look for now, but don't remember it: the
      // next screen asks again.
      const fallback = () => {
        cache.promise = null;
        listeners.forEach((fn) => fn({ theme: "classic", canSwitch: false, themes: ["classic"] }));
      };
      try {
        cache.promise = cache.promise || api.appearance.get().then((r) => r.data);
        cache.promise.then(publish).catch(fallback);
      } catch {
        fallback();
      }
    }
    return () => listeners.delete(setData);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
}

// Until the server answers, the super admin's menu already leaves out the
// school's day-to-day pages (the server's default), so it doesn't flicker.
const ADMIN_DEFAULT_HIDDEN = ["/attendance", "/homework", "/timetable", "/calendar", "/announcements", "/leave", "/insights",
  "/results", "/students/promote", "/certificates", "/shares", "/library", "/transport",
  "/messages", "/meetings", "/gallery", "/lessons", "/front-office", "/enquiries", "/staff"];

// Links hidden from the signed-in person's menu.
export function useHiddenMenu() {
  const { user } = useAuth();
  const a = useAppearance();
  if (a?.menu) return a.menu.hidden;
  return user?.role === "admin" ? ADMIN_DEFAULT_HIDDEN : [];
}
