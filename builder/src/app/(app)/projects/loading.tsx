import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading projects">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-6 h-72 w-full" />
    </div>
  );
}
