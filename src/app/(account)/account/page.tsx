import { getCurrentUser } from "@/server/auth/roles";

export default async function AccountPage() {
  const user = await getCurrentUser();
  return <h1>Account — role: {user?.role ?? "none"}</h1>;
}
