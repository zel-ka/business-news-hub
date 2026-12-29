import { useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";
import * as Network from "expo-network";
import { useSQLiteContext } from "expo-sqlite";
import { connectionContext } from "./connection-context";
import { useSession } from "./session-context";
import {
  refreshOfflineCatalog,
  refreshInventoryWorkspace,
  refreshSalesWorkspace,
  reapplyLocalInventoryOutbox,
  reapplyLocalSalesOutbox,
  syncMediaUploads,
  syncInventoryOperations,
  syncSaleDrafts,
  syncSalesOperations,
} from "../lib/offline-db";
import { supabase } from "../lib/supabase";

export function ConnectionProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const { session, signOut } = useSession();
  const [networkConnected, setNetworkConnected] = useState(false);
  const [networkReady, setNetworkReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState("");
  const syncPromiseRef = useRef<Promise<void> | null>(null);
  const syncRequestedRef = useRef(false);
  const isOnline = networkConnected && networkReady;

  useEffect(() => {
    let mounted = true;
    void Network.getNetworkStateAsync()
      .then((state) => {
        if (!mounted) return;
        setNetworkConnected(state.isConnected === true);
        setNetworkReady(state.isInternetReachable !== false);
      })
      .catch((error: unknown) => {
        if (mounted)
          setSyncError(error instanceof Error ? error.message : "Could not check network status.");
      });
    const subscription = Network.addNetworkStateListener((state) => {
      setNetworkConnected(state.isConnected === true);
      setNetworkReady(state.isInternetReachable !== false);
      setSyncError("");
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const syncNow = useCallback(async () => {
    if (!session || !supabase || !isOnline) return;
    if (syncPromiseRef.current) {
      syncRequestedRef.current = true;
      return syncPromiseRef.current;
    }
    setSyncing(true);
    setSyncError("");
    const syncPromise = (async () => {
      do {
        syncRequestedRef.current = false;
        try {
          const active = await supabase.rpc("is_account_active");
          if (active.error) throw active.error;
          if (active.data !== true) {
            await signOut();
            throw new Error("This account has been deactivated.");
          }
          const failures: string[] = [];
          for (const sync of [
            () => syncInventoryOperations(db, session.user.id),
            () => syncSalesOperations(db, session.user.id),
            () => syncSaleDrafts(db, session.user.id),
            () => syncMediaUploads(db, session.user.id),
          ]) {
            try {
              await sync();
            } catch (error) {
              failures.push(
                error instanceof Error
                  ? error.message
                  : "A part of offline data could not be synced.",
              );
            }
          }
          const refreshResults = await Promise.allSettled([
            refreshOfflineCatalog(db, session.user.id),
            refreshSalesWorkspace(db, session.user.id),
            refreshInventoryWorkspace(db, session.user.id),
          ]);
          for (const result of refreshResults) {
            if (result.status === "rejected") {
              failures.push(
                result.reason instanceof Error
                  ? result.reason.message
                  : "Offline inventory, sales or catalogue data could not refresh.",
              );
            }
          }
          try {
            await reapplyLocalSalesOutbox(db, session.user.id);
          } catch (error) {
            failures.push(
              error instanceof Error
                ? error.message
                : "Pending offline Sales data could not be restored to the local cache.",
            );
          }
          try {
            await reapplyLocalInventoryOutbox(db, session.user.id);
          } catch (error) {
            failures.push(
              error instanceof Error
                ? error.message
                : "Pending offline Inventory data could not be restored to the local cache.",
            );
          }
          setSyncError(failures.join(" · "));
        } catch (error) {
          setSyncError(
            error instanceof Error ? error.message : "Offline data could not be synced.",
          );
        }
      } while (syncRequestedRef.current && isOnline);
    })().finally(() => {
      syncPromiseRef.current = null;
      setSyncing(false);
    });
    syncPromiseRef.current = syncPromise;
    return syncPromise;
  }, [db, isOnline, session, signOut]);

  useEffect(() => {
    if (isOnline && session) void syncNow();
  }, [isOnline, session, syncNow]);

  const value = useMemo(
    () => ({ isOnline, syncing, syncError, syncNow }),
    [isOnline, syncing, syncError, syncNow],
  );
  return <connectionContext.Provider value={value}>{children}</connectionContext.Provider>;
}
