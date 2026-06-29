import { getCurrentUser } from "@/server/auth/roles";
import { getMerchantForOwner } from "@/server/merchants/merchant";
import { listVenues } from "@/server/merchants/venues";
import { OnboardingWizard } from "@/components/merchant/onboarding-wizard";
import { PendingScreen, ApprovedScreen } from "@/components/merchant/merchant-status-screens";

export default async function MerchantPage() {
  const user = await getCurrentUser();
  const merchant = user ? await getMerchantForOwner(user.clerkId) : null;

  if (merchant?.status === "pending_review") return <PendingScreen />;
  if (merchant?.status === "approved") return <ApprovedScreen name={merchant.legalName ?? ""} />;

  const venues = merchant ? await listVenues(merchant.id) : [];
  return (
    <OnboardingWizard
      identity={{
        legalName: merchant?.legalName ?? "",
        vatId: merchant?.vatId ?? "",
        contactEmail: merchant?.contactEmail ?? "",
        contactPhone: merchant?.contactPhone ?? "",
      }}
      venues={venues.map((v) => ({
        id: v.id, name: v.name, address: v.address ?? "", coords: [v.lat, v.lng], radiusM: v.radiusM,
        category: v.category ?? "", blurb: v.blurb ?? "", languages: v.languages,
      }))}
      rejectionReason={merchant?.status === "rejected" ? merchant.rejectionReason ?? null : null}
    />
  );
}
