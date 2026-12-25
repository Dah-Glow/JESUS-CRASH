import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/AuthContext";
import { applyReferral } from "@/lib/fns/referral";

const STORAGE_KEY = "jc2_ref_code";

// Captures ?ref=CODE from any public entry point (landing, register, login) and
// applies it once the visitor is signed in. The server validates everything.
export default function ReferralCapture() {
  const { user } = useAuth();
  const apply = useServerFn(applyReferral);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const code = new URLSearchParams(window.location.search).get("ref");
    if (code && code.trim().length >= 3) {
      window.localStorage.setItem(STORAGE_KEY, code.trim().toUpperCase());
    }
  }, []);

  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    const code = window.localStorage.getItem(STORAGE_KEY);
    if (!code) return;
    window.localStorage.removeItem(STORAGE_KEY);
    apply({ data: { code } }).catch(() => null);
  }, [user?.id, apply]);

  return null;
}