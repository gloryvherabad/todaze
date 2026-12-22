"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";
import { signOut as endSession, useApp } from "@/lib/app-context";
import { withinLimit } from "@/lib/time-limit";

/** How long to try sending waiting changes before asking. */
const SYNC_LIMIT_MS = 4000;

/** Signs out, after trying to sync. Asks first when some changes can't be sent yet. */
export function useSignOut(): { signOut: () => void; busy: boolean; dialog: ReactNode } {
  const { db, sync } = useApp();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const leave = async () => {
    setBusy(true);
    // On success the page goes to the sign-in screen, so it stays busy until then.
    if (navigator.onLine && (await endSession({ db, sync }))) return;
    setBusy(false);
    setAsking(false);
    toast({
      message: navigator.onLine ? "Couldn't reach todaze to sign you out. Please try again." : "Connect to the internet to sign out.",
      tone: "error",
    });
  };

  const signOut = async () => {
    if (busy) return;
    setBusy(true);
    if (navigator.onLine && db.ops.length > 0) await withinLimit(sync.retry(), SYNC_LIMIT_MS);
    if (db.ops.length === 0) return leave();
    setBusy(false);
    setAsking(true);
  };

  const n = db.ops.length;
  return {
    signOut: () => void signOut(),
    busy,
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
