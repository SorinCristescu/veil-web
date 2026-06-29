import { Bell, MapPin, Store, Trophy, type LucideIcon } from "lucide-react";
import { DashCard, PageHead } from "@/components/dashboard/widgets";
import { cn } from "@/lib/utils";

type Notification = {
  id: string;
  icon: LucideIcon;
  title: string;
  body: string;
  time: string;
  unread: boolean;
};

const NOTIFICATIONS: Notification[] = [
  {
    id: "n1",
    icon: Trophy,
    title: "You climbed to #3 in București",
    body: "Whispers of 1724 pushed you past @vladp this week.",
    time: "2h ago",
    unread: true,
  },
  {
    id: "n2",
    icon: MapPin,
    title: "New game near you",
    body: "“The Lipscani Cipher” just went live in your area.",
    time: "Yesterday",
    unread: true,
  },
  {
    id: "n3",
    icon: Store,
    title: "Offer unlocked",
    body: "Caru' cu Bere attached a reward to a game on your route.",
    time: "3 days ago",
    unread: false,
  },
];

export default function NotificationsPage() {
  const unreadCount = NOTIFICATIONS.filter((n) => n.unread).length;

  return (
    <>
      <PageHead
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up."}
      />

      {NOTIFICATIONS.length === 0 ? (
        <DashCard>
          <div className="flex flex-col items-center gap-3 py-10 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-primary/10">
              <Bell className="size-6 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">No notifications yet.</p>
          </div>
        </DashCard>
      ) : (
        <DashCard padded={false}>
          <ul className="divide-y divide-border">
            {NOTIFICATIONS.map((n) => {
              const Icon = n.icon;
              return (
                <li key={n.id} className={cn("flex gap-3.5 px-[18px] py-4", n.unread && "bg-primary/[0.03]")}>
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10">
                    <Icon className="size-4 text-primary" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-heading">{n.title}</div>
                    <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>
                    <div className="mt-1 text-xs text-muted-foreground">{n.time}</div>
                  </div>
                  {n.unread ? (
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand-relic" aria-label="Unread" />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </DashCard>
      )}
    </>
  );
}
