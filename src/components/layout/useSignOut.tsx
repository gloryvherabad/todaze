"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { signOut as endSession, useApp } from "@/lib/app-context";

/** Signs out, after trying to sync. Asks first when some changes can't be sent yet. */
export function useSignOut(): { signOut: () => void; dialog: ReactNode } {
  const { db, sync } = useApp();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    if (!navigator.onLine) {
      setAsking(false);
      toast({ message: "Connect to the internet to sign out.", tone: "error" });
      return;
    }
    setBusy(true);
    await endSession({ db, sync });
  };

  const signOut = async () => {
    if (navigator.onLine && db.ops.length > 0) await sync.retry();
    if (db.ops.length > 0) setAsking(true);
    else await leave();
  };

  const n = db.ops.length;
  return {
    signOut: () => void signOut(),
    dialog: (
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={n === 1 ? "1 change hasn't synced" : `${n} changes haven't synced`}
        description={`If you sign out now, ${n === 1 ? "it stays" : "they stay"} saved on this device until you sign in here again with this account.`}
        footer={
          <>
            <Button onClick={() => setAsking(false)}>Stay signed in</Button>
            <Button variant="danger" loading={busy} onClick={() => void leave()}>
              Sign out
            </Button>
          </>
        }
      />
    ),
  };
}
