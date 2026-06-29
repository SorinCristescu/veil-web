"use server";

import { requireRole } from "@/server/auth/roles";
import { approveMerchant, rejectMerchant } from "@/server/merchants/admin";

export type AdminResult = { ok: true } | { ok: false; error: string };

export async function approveAction(merchantId: string): Promise<AdminResult> {
  try {
    const admin = await requireRole("admin");
    await approveMerchant(merchantId, admin.clerkId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Approve failed" };
  }
}

export async function rejectAction(merchantId: string, reason: string): Promise<AdminResult> {
  try {
    const admin = await requireRole("admin");
    await rejectMerchant(merchantId, admin.clerkId, reason);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Reject failed" };
  }
}
