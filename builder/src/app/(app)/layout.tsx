import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { env } from "@/lib/env";
import { maskPhone } from "@/lib/phone";
import { AppProvider } from "@/components/app/app-context";
import { Sidebar } from "@/components/app/sidebar";
import { ShellSkeleton } from "@/components/app/shell-skeleton";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthGate>{children}</AuthGate>
    </Suspense>
  );
}

/** Every page under (app) requires a signed-in user; nothing below renders without one. */
async function AuthGate({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  return (
    <AppProvider
      value={{
        user: { id: user.id, phoneMasked: maskPhone(user.phone), name: user.name, role: user.role },
        sitesDomain: env().APP_SITES_DOMAIN,
      }}
    >
      <div className="flex min-h-screen flex-col md:flex-row">
        <Sidebar />
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </AppProvider>
  );
}
