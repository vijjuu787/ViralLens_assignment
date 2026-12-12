"use client";

import { Files, LayoutDashboard, LogOut, MessagesSquare, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useLogout } from "@/hooks/use-logout";
import { getErrorMessage } from "@/lib/api/errors";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const items = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    active: (pathname: string) => pathname === "/dashboard",
  },
  {
    href: "/documents",
    label: "My Documents",
    icon: Files,
    active: (pathname: string) => pathname.startsWith("/documents"),
  },
  {
    href: "/chat",
    label: "Chat History",
    icon: MessagesSquare,
    active: (pathname: string) => pathname === "/chat" || pathname.startsWith("/chat/"),
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    active: (pathname: string) => pathname === "/settings",
  },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const user = useCurrentUser();
  const logoutMutation = useLogout();

  return (
    <aside className="bg-card flex h-full w-64 shrink-0 flex-col border-r">
      <div className="px-4 py-4">
        <Brand href="/dashboard" />
      </div>
      <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Primary">
        {items.map((item) => {
          const Icon = item.icon;
          const active = item.active(pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm transition-colors",
                active ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t p-3">
        <div className="flex items-center gap-2 px-1 py-1">
          <span className="bg-muted flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium">
            {initials(user.data?.name ?? "")}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{user.data?.name ?? "Account"}</span>
            <span className="text-muted-foreground block truncate text-xs">{user.data?.email}</span>
          </span>
        </div>
        {logoutMutation.isError ? (
          <p className="text-destructive px-1 py-1 text-xs" role="alert">
            {getErrorMessage(logoutMutation.error, "Could not log out.")}
          </p>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          className="mt-1 w-full justify-start"
          disabled={logoutMutation.isPending}
          onClick={() => {
            logoutMutation.mutate();
          }}
        >
          <LogOut aria-hidden />
          {logoutMutation.isPending ? "Logging out…" : "Log out"}
        </Button>
      </div>
    </aside>
  );
}
