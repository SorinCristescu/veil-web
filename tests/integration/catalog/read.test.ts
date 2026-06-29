import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, games } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep } from "@/server/authoring/steps";
import { setPricing } from "@/server/authoring/pricing";
import { createMediaUpload, confirmMediaUpload } from "@/server/media/media";
import { setGameCover } from "@/server/authoring/cover";
import {
  listPublishedGames,
  getPublishedGame,
  listCitiesWithPublishedGames,
} from "@/server/catalog/read";

const CREATOR = "user_creator_catalog";
let cityId: string;
let cityName: string;

async function publish(gameId: string) {
  await db.update(games).set({ status: "published" }).where(eq(games.id, gameId));
}

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  cityName = `Cluj ${Date.now()}`;
  const [city] = await db.insert(cities).values({ name: cityName, country: "RO" }).returning({ id: cities.id });
  cityId = city.id;
});

describe("listPublishedGames", () => {
  it("returns only published games, with city, price and step count", async () => {
    // a published, priced game with two steps
    const paid = await createGame({ creatorClerkId: CREATOR, cityId, title: "Published Paid" });
    await addStep(paid.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await addStep(paid.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await setPricing(paid.gameId, CREATOR, { priceCents: 1500, currency: "EUR" });
    await publish(paid.gameId);

    // a draft game that must NOT appear
    const draft = await createGame({ creatorClerkId: CREATOR, cityId, title: "Still Draft" });

    const rows = await listPublishedGames();
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(paid.gameId);
    expect(ids).not.toContain(draft.gameId);

    const card = rows.find((r) => r.id === paid.gameId)!;
    expect(card.title).toBe("Published Paid");
    expect(card.cityName).toBe(cityName);
    expect(card.price).toEqual({ cents: 1500, currency: "EUR" });
    expect(card.stepCount).toBe(2);
    // spoiler guard: no step content keys on the card
    expect(card).not.toHaveProperty("narrative");
    expect(card).not.toHaveProperty("answerSpec");
    expect(card).not.toHaveProperty("hints");
    expect(card).not.toHaveProperty("steps");
  });

  it("treats a published game with no pricing row as free (price null)", async () => {
    const free = await createGame({ creatorClerkId: CREATOR, cityId, title: "Published Free" });
    await addStep(free.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await publish(free.gameId);

    const rows = await listPublishedGames();
    const card = rows.find((r) => r.id === free.gameId)!;
    expect(card.price).toBeNull();
    expect(card.stepCount).toBe(1);
  });

  it("filters by city; unknown city yields an empty list", async () => {
    const [other] = await db
      .insert(cities)
      .values({ name: `Iasi ${Date.now()}`, country: "RO" })
      .returning({ id: cities.id });
    const g = await createGame({ creatorClerkId: CREATOR, cityId: other.id, title: "Other City" });
    await publish(g.gameId);

    const inOther = await listPublishedGames({ cityId: other.id });
    expect(inOther.map((r) => r.id)).toContain(g.gameId);
    expect(inOther.every((r) => r.cityId === other.id)).toBe(true);

    const none = await listPublishedGames({ cityId: "00000000-0000-0000-0000-000000000000" });
    expect(none).toHaveLength(0);
  });
});

describe("getPublishedGame", () => {
  it("returns full marketing detail for a published game", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "Detail Me" });
    await addStep(g.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await publish(g.gameId);

    const detail = await getPublishedGame(g.gameId);
    expect(detail).not.toBeNull();
    expect(detail!.title).toBe("Detail Me");
    expect(detail!.cityName).toBe(cityName);
    expect(detail!.stepCount).toBe(1);
    expect(detail!.languageTags).toEqual(["en"]);
    expect(detail).not.toHaveProperty("steps");
    expect(detail).not.toHaveProperty("narrative");
    expect(detail).not.toHaveProperty("answerSpec");
    expect(detail).not.toHaveProperty("hints");
  });

  it("returns null for a draft (unpublished) game", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "Hidden" });
    expect(await getPublishedGame(g.gameId)).toBeNull();
  });

  it("returns null for an unknown id", async () => {
    expect(await getPublishedGame("00000000-0000-0000-0000-000000000000")).toBeNull();
  });
});

describe("listCitiesWithPublishedGames", () => {
  it("returns cities that have at least one published game", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "City Lister" });
    await publish(g.gameId);
    const list = await listCitiesWithPublishedGames();
    expect(list.find((c) => c.id === cityId)?.name).toBe(cityName);
  });
});

describe("cover images", () => {
  it("returns coverImageUrl + coverAlt for a READY cover asset", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "Cover Ready" });
    await addStep(g.gameId, CREATOR, { answerSpec: { type: "photo" } });
    const media = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/jpeg", altText: "A gate" });
    await confirmMediaUpload(media.assetId, CREATOR);
    await setGameCover(g.gameId, media.assetId, CREATOR);
    await publish(g.gameId);

    const detail = await getPublishedGame(g.gameId);
    expect(detail!.coverImageUrl).toBe(`https://cdn.test/${media.key}`);
    expect(detail!.coverAlt).toBe("A gate");

    const card = (await listPublishedGames()).find((r) => r.id === g.gameId)!;
    expect(card.coverImageUrl).toBe(`https://cdn.test/${media.key}`);
    expect(card.coverAlt).toBe("A gate");
  });

  it("returns null cover when the asset is still PENDING (not confirmed)", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "Cover Pending" });
    await addStep(g.gameId, CREATOR, { answerSpec: { type: "photo" } });
    const media = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/jpeg", altText: "x" });
    await setGameCover(g.gameId, media.assetId, CREATOR); // not confirmed -> status 'pending'
    await publish(g.gameId);

    const detail = await getPublishedGame(g.gameId);
    expect(detail!.coverImageUrl).toBeNull();
    expect(detail!.coverAlt).toBeNull();
  });

  it("returns null cover when no cover is set", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "No Cover" });
    await addStep(g.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await publish(g.gameId);
    const detail = await getPublishedGame(g.gameId);
    expect(detail!.coverImageUrl).toBeNull();
    expect(detail!.coverAlt).toBeNull();
  });
});
