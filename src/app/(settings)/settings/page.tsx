import { currentUser } from "@clerk/nextjs/server";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { DashCard, PageHead } from "@/components/dashboard/widgets";
import { getCurrentUser } from "@/server/auth/roles";
import { initialsFrom } from "@/lib/initials";
import { SignOutButton } from "./sign-out-button";
import { DeleteAccountButton } from "./delete-account-button";

export default async function SettingsPage() {
  const [user, clerk] = await Promise.all([getCurrentUser(), currentUser()]);
  const name = clerk?.fullName ?? clerk?.username ?? clerk?.firstName ?? "You";
  const email = clerk?.primaryEmailAddress?.emailAddress ?? "—";
  const avatarUrl = clerk?.imageUrl ?? null;
  const initials = initialsFrom(name, email[0]?.toUpperCase() ?? "V");
  const roles = user?.roles ?? ["player"];

  return (
    <>
      <PageHead title="Account" subtitle="Manage your account and preferences." />

      <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-2">
        <DashCard title="Account">
          <div className="flex items-center gap-4">
            <Avatar className="size-14">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt={name} /> : null}
              <AvatarFallback className="bg-secondary text-secondary-foreground">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="truncate font-serif text-lg text-heading">{name}</div>
              <div className="truncate text-sm text-muted-foreground">{email}</div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {roles.map((r) => (
              <Badge key={r} variant="default" className="capitalize">
                {r}
              </Badge>
            ))}
          </div>
        </DashCard>

        <DashCard title="Preferences">
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm text-heading">Language</div>
                <div className="text-xs text-muted-foreground">Interface language.</div>
              </div>
              <LanguageToggle />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm text-heading">Theme</div>
                <div className="text-xs text-muted-foreground">Light or dark appearance.</div>
              </div>
              <ThemeToggle />
            </div>
          </div>
        </DashCard>
      </div>

      <div className="mt-[18px] grid grid-cols-1 gap-[18px] lg:grid-cols-2">
        <DashCard title="Session">
          <p className="mb-4 text-sm text-muted-foreground">Sign out of your Veil account on this device.</p>
          <SignOutButton />
        </DashCard>

        <DashCard title="Danger zone" className="border-destructive/30">
          <p className="mb-4 text-sm text-muted-foreground">
            Permanently delete your account and all associated data. This cannot be undone.
          </p>
          <DeleteAccountButton />
        </DashCard>
      </div>
    </>
  );
}
