import { createContext, useContext } from "react";
import type { Session } from "@supabase/supabase-js";

export type SessionContextValue = {
  session: Session | null;
  loading: boolean;
  signIn: (phone: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

export const sessionContext = createContext<SessionContextValue | null>(null);

export function useSession() {
  const value = useContext(sessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider.");
  return value;
}
