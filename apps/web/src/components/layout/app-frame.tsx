"use client";

import { Menu } from "lucide-react";
import { useState, type ReactNode } from "react";
import { AuthGate } from "@/components/auth/auth-gate";
import { Brand } from "@/components/brand";
import { Sidebar } from "@/components/layout/sidebar";
import { Button } from "@/components/ui/button";

export function AppFrame({ children }: { children: ReactNode }) {
  return <AuthenticatedFrame>{children}</AuthenticatedFrame>;
}

function AuthenticatedFrame({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <AuthGate mode="user">
      <div className="bg-muted/40 flex h-dvh overflow-hidden">
        <div className="hidden md:flex">
          <Sidebar />
        </div>
        {menuOpen ? (
          <div className="fixed inset-0 z-40 md:hidden">
            <button
              type="button"
              className="absolute inset-0 bg-black/30"
              aria-label="Close menu"
              onClick={() => {
                setMenuOpen(false);
              }}
            />
            <div className="relative h-full shadow-md">
              <Sidebar
                onNavigate={() => {
                  setMenuOpen(false);
                }}
              />
            </div>
          </div>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="bg-card flex h-14 items-center gap-3 border-b px-4 md:hidden">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Open menu"
              onClick={() => {
                setMenuOpen(true);
              }}
            >
              <Menu aria-hidden />
            </Button>
            <Brand href="/dashboard" compact />
          </header>
          <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
        </div>
      </div>
    </AuthGate>
  );
}
