import { createContext, useContext } from "react";

export type ConnectionContextValue = {
  isOnline: boolean;
  syncing: boolean;
  syncError: string;
  syncNow: () => Promise<void>;
};

export const connectionContext = createContext<ConnectionContextValue | null>(null);

export function useConnection() {
  const value = useContext(connectionContext);
  if (!value) throw new Error("useConnection must be used inside ConnectionProvider.");
  return value;
}
