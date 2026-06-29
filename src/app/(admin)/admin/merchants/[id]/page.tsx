import { notFound } from "next/navigation";
import { getMerchantForReview } from "@/server/merchants/admin";
import { PageHead } from "@/components/dashboard/widgets";
import { AdminReview } from "@/components/merchant/admin-review";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let data;
  try {
    data = await getMerchantForReview(id);
  } catch {
    notFound();
  }
  const { merchant, venues } = data;
  return (
    <>
      <PageHead eyebrow="Admin · Merchant review" title={merchant.legalName ?? "Unnamed business"} subtitle={merchant.contactEmail ?? ""} />
      <AdminReview
        merchantId={merchant.id}
        vatId={merchant.vatId}
        contactPhone={merchant.contactPhone}
        venues={venues.map((v) => ({ id: v.id, name: v.name, address: v.address, coords: [v.lat, v.lng] as [number, number], radiusM: v.radiusM }))}
      />
    </>
  );
}
