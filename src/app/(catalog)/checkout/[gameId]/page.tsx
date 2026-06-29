import { notFound } from "next/navigation";
import { getPublishedGame } from "@/server/catalog/read";
import { CheckoutPlaceholder } from "@/components/catalog/checkout-placeholder";

// Auth is enforced by the proxy (`/checkout(.*)` is protected), so any request
// reaching this server component is from a signed-in user.
export default async function CheckoutPage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  const game = await getPublishedGame(gameId);
  if (!game) notFound();
  return <CheckoutPlaceholder gameId={game.id} title={game.title} price={game.price} />;
}
