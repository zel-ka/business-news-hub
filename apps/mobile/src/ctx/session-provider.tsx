import { useCallback, useEffect, useMemo, useState, type PropsWithChildren } from "react";
import type { Session } from "@supabase/supabase-js";
import { isValidPhone, normalizePhone, phoneIdentity } from "../lib/phone-auth";
import { configError, supabase } from "../lib/supabase";
import { sessionContext } from "./session-context";

export function SessionProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let mounted = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) console.error("Could not restore the mobile session:", error.message);
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (phone: string, password: string) => {
    if (configError || !supabase) throw new Error(configError ?? "Supabase is not configured.");
    if (!isValidPhone(phone)) throw new Error("Enter a valid phone number.");
    if (!password) throw new Error("Enter your password.");
    const result = await supabase.auth.signInWithPassword({
      email: phoneIdentity(normalizePhone(phone)),
      password,
    });
    if (result.error) throw result.error;
    const active = await supabase.rpc("is_account_active");
    if (active.error || active.data !== true) {
      await supabase.auth.signOut({ scope: "local" });
      throw new Error(active.error?.message ?? "This account has been deactivated.");
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
  }, []);

  const value = useMemo(
    () => ({ session, loading, signIn, signOut }),
    [session, loading, signIn, signOut],
  );
  return <sessionContext.Provider value={value}>{children}</sessionContext.Provider>;
}
