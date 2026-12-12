"use client";

import Link from "next/link";
import { ClientOnly } from "@/components/client-only";
import { buttonVariants } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/use-current-user";
import { cn } from "@/lib/utils";

export function HomeActions() {
  return (
    <ClientOnly fallback={<GuestActions />}>
      <SessionActions />
    </ClientOnly>
  );
}

function SessionActions() {
  const user = useCurrentUser();

  if (user.isPending) {
    return <GuestActions />;
  }

  if (user.data) {
    return (
      <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }))}>
        Open dashboard
      </Link>
    );
  }

  return <GuestActions />;
}

function GuestActions() {
  return (
    <div className="flex flex-wrap gap-2">
      <Link href="/signup" className={cn(buttonVariants({ size: "lg" }))}>
        Create account
      </Link>
      <Link href="/login" className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
        Sign in
      </Link>
    </div>
  );
}
