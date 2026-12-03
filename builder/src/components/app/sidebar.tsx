"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Coins, FolderKanban, LogOut, Menu, Plug, ScrollText, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { NAV } from "./nav";
import { useApp } from "./app-context";

const ICONS = { projects: FolderKanban, credits: Coins, plug: Plug, log: ScrollText };

export function Sidebar() {
  const { user } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setSigningOut(true);
    setError(null);
    try {
      await apiFetch("/api/auth/sign-out", { method: "POST" });
      router.replace("/sign-in");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
      setSigningOut(false);
    }
  }

  const sections = NAV.map((s) => ({ ...s, items: s.items.filter((i) => i.roles.includes(user.role)) })).filter(
    (s) => s.items.length > 0,
  );

  return (
    <>
      <header className="flex h-14 items-center justify-between border-b bg-card px-4 md:hidden">
        <Link href="/projects" className="font-semibold">
          Xdosdev
        </Link>
        <Button variant="ghost" size="icon" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X /> : <Menu />}
        </Button>
      </header>
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r bg-card transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-14 items-center px-5 font-semibold tracking-tight">
          <Link href="/projects" onClick={() => setOpen(false)}>
            Xdosdev <span className="font-normal text-muted-foreground">builder</span>
          </Link>
        </div>
        <nav className="flex-1 space-y-6 px-3 py-4" aria-label="Main">
          {sections.map((section) => (
            <div key={section.section}>
              <p className="px-2 pb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{section.section}</p>
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const Icon = ICONS[item.icon];
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-accent",
                          active && "bg-accent font-medium text-accent-foreground",
                        )}
                      >
                        <Icon className="size-4" />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        <div className="border-t p-4 text-sm">
          <p className="font-medium">{user.name ?? user.phoneMasked}</p>
          <p className="text-xs text-muted-foreground">{user.role === "ADMIN" ? "Xdosdev admin" : "Business owner"}</p>
          {error && <p className="mt-2 text-xs text-destructive" role="alert">{error}</p>}
          <Button variant="outline" size="sm" className="mt-3 w-full" onClick={signOut} disabled={signingOut}>
            <LogOut /> {signingOut ? "Signing out…" : "Sign out"}
          </Button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 md:hidden" onClick={() => setOpen(false)} aria-hidden />}
    </>
  );
}
