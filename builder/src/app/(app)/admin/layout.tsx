import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getSessionUser } from "@/lib/session";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

/** Admin pages render only for ADMIN; others get a 404 so admin pages aren't advertised. */
async function AdminGate({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (user?.role !== "ADMIN") notFound();
  return <>{children}</>;
}
