import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { venues } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { NotFoundError } from "@/server/authoring/errors";
import { getOwnedMerchant } from "./ownership";

export type Venue = typeof venues.$inferSelect;
export interface VenueInput {
  name: string;
  address?: string;
  lat: number;
  lng: number;
  radiusM?: number;
  category?: string;
  blurb?: string;
  languages?: string[];
}

const clampRadius = (r?: number) => Math.min(500, Math.max(30, Math.round(r ?? 120)));

export async function listVenues(merchantId: string): Promise<Venue[]> {
  return db.select().from(venues).where(eq(venues.merchantId, merchantId));
}

export async function addVenue(clerkId: string, merchantId: string, input: VenueInput): Promise<Venue> {
  await getOwnedMerchant(merchantId, clerkId);
  const [v] = await db
    .insert(venues)
    .values({
      merchantId,
      name: input.name.trim() || "Untitled venue",
      address: input.address?.trim(),
      lat: input.lat,
      lng: input.lng,
      radiusM: clampRadius(input.radiusM),
      category: input.category?.trim(),
      blurb: input.blurb?.trim(),
      languages: input.languages?.length ? input.languages : ["ro", "en"],
    })
    .returning();
  await recordAudit({ actorClerkId: clerkId, action: "venue.created", entityType: "venue", entityId: v.id });
  return v;
}

/** Load a venue and assert the caller owns its merchant. */
async function ownedVenue(clerkId: string, venueId: string): Promise<Venue> {
  const [v] = await db.select().from(venues).where(eq(venues.id, venueId));
  if (!v) throw new NotFoundError("venue", venueId);
  await getOwnedMerchant(v.merchantId, clerkId);
  return v;
}

export async function updateVenue(clerkId: string, venueId: string, patch: Partial<VenueInput>): Promise<Venue> {
  const v = await ownedVenue(clerkId, venueId);
  const [updated] = await db
    .update(venues)
    .set({
      name: patch.name?.trim() ?? v.name,
      address: patch.address?.trim() ?? v.address,
      lat: patch.lat ?? v.lat,
      lng: patch.lng ?? v.lng,
      radiusM: patch.radiusM != null ? clampRadius(patch.radiusM) : v.radiusM,
      category: patch.category?.trim() ?? v.category,
      blurb: patch.blurb?.trim() ?? v.blurb,
      languages: patch.languages?.length ? patch.languages : v.languages,
    })
    .where(eq(venues.id, venueId))
    .returning();
  if (!updated) throw new NotFoundError("venue", venueId);
  await recordAudit({ actorClerkId: clerkId, action: "venue.updated", entityType: "venue", entityId: venueId });
  return updated;
}

export async function removeVenue(clerkId: string, venueId: string): Promise<void> {
  await ownedVenue(clerkId, venueId);
  await db.delete(venues).where(eq(venues.id, venueId));
  await recordAudit({ actorClerkId: clerkId, action: "venue.deleted", entityType: "venue", entityId: venueId });
}
