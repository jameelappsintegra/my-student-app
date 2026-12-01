// True on phone-width screens (under 640px). False on the server and in
// tests without matchMedia, so the wide layout is the default.
import { useEffect, useState } from "react";

export default function useIsPhone() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    let mq;
    try {
      mq = window.matchMedia && window.matchMedia("(max-width: 639px)");
    } catch {
      mq = null;
    }
    if (!mq) return undefined;
    const update = () => setPhone(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return phone;
}
