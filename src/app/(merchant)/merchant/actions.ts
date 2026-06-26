"use server";

import { getCurrentUser } from "@/server/auth/roles";
import { createDraftMerchant, updateMerchantIdentity, submitMerchant, getMerchantForOwner, type IdentityPatch } from "@/server/merchants/merchant";
import { addVenue, updateVenue, removeVenue, listVenues, type VenueInput, type Venue } from "@/server/merchants/venues";

export type MerchantActionResult = { ok: true } | { ok: false; error: string };
export type VenueListResult = { ok: true; venues: Venue[] } | { ok: false; error: string };

async function ownerOrThrow(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not signed in");
  return user.clerkId;
}

async function merchantId(clerkId: string): Promise<string> {
  const m = (await getMerchantForOwner(clerkId)) ?? (await createDraftMerchant(clerkId));
  return m.id;
}

export async function saveIdentityAction(patch: IdentityPatch): Promise<MerchantActionResult> {
  try {
    await updateMerchantIdentity(await ownerOrThrow(), patch);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Save failed" };
  }
}

export async function addVenueAction(input: VenueInput): Promise<VenueListResult> {
  try {
    const clerkId = await ownerOrThrow();
    const id = await merchantId(clerkId);
    await addVenue(clerkId, id, input);
    return { ok: true, venues: await listVenues(id) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Add venue failed" };
  }
}

export async function updateVenueAction(venueId: string, patch: Partial<VenueInput>): Promise<VenueListResult> {
  try {
    const clerkId = await ownerOrThrow();
    await updateVenue(clerkId, venueId, patch);
    return { ok: true, venues: await listVenues(await merchantId(clerkId)) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Update venue failed" };
  }
}

export async function removeVenueAction(venueId: string): Promise<VenueListResult> {
  try {
    const clerkId = await ownerOrThrow();
    await removeVenue(clerkId, venueId);
    return { ok: true, venues: await listVenues(await merchantId(clerkId)) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Remove venue failed" };
  }
}

export async function submitMerchantAction(): Promise<MerchantActionResult> {
  try {
    await submitMerchant(await ownerOrThrow());
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Submit failed" };
  }
}
