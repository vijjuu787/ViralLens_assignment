import type { ReactNode } from "react";
import { AuthGate } from "@/components/auth/auth-gate";
import { Brand } from "@/components/brand";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-12">
      <div className="bg-card w-full max-w-md rounded-xl border p-6 shadow-sm">
        <Brand />
        <div className="mt-6">
          <AuthGate mode="guest">{children}</AuthGate>
        </div>
      </div>
    </main>
  );
}