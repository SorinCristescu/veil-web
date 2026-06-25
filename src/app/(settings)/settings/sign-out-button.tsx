"use client";

import { useClerk } from "@clerk/nextjs";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  const { signOut } = useClerk();
  return (
    <Button variant="outline" onClick={() => signOut({ redirectUrl: "/" })}>
      <LogOut className="size-4" aria-hidden="true" />
      Sign out
    </Button>
  );
}
