"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { deleteGame } from "@/app/(studio)/studio/games/[id]/actions";

/**
 * Destructive delete for a game-in-creation, available at any stage. Never one
 * click — always behind a confirmation modal. On success the creator returns to
 * the Studio dashboard.
 */
export function DeleteGameButton({
  gameId,
  title,
  variant = "ghost",
  compact = false,
}: {
  gameId: string;
  title?: string;
  variant?: "ghost" | "outline" | "destructive";
  compact?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, startDelete] = useTransition();

  function onConfirm() {
    setError(null);
    startDelete(async () => {
      const res = await deleteGame(gameId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      // Always close the modal on success. From a game's own page, leave for the
      // dashboard; from the dashboard list, just refresh so the row drops out — a
      // same-route push there leaves the transition pending forever ("Deleting…").
      setOpen(false);
      if (pathname.startsWith("/studio/games/")) {
        router.push("/studio");
      } else {
        router.refresh();
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={compact ? "sm" : "default"} className="text-destructive hover:text-destructive">
          <Trash2 className="size-4" aria-hidden="true" />
          {compact ? null : "Delete"}
        </Button>
      </DialogTrigger>
      <DialogContent className="dash-grotesk">
        <DialogHeader>
          <DialogTitle>Delete {title ? `“${title}”` : "this game"}?</DialogTitle>
          <DialogDescription>
            This permanently deletes the game and everything created for it so far — places, agent runs, approvals, and
            any drafted steps. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={busy}>
              Cancel
            </Button>
          </DialogClose>
          <Button variant="destructive" onClick={onConfirm} disabled={busy}>
            {busy ? "Deleting…" : "Yes, delete it"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
