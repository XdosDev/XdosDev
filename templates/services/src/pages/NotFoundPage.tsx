import { Link } from "@/lib/router";

export function NotFoundPage() {
  return (
    <div className="rounded-lg border p-10 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="mt-1 text-sm text-muted-foreground">The page you're looking for isn't here.</p>
      <Link href="/" className="mt-4 inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-foreground">
        Back to the home page
      </Link>
    </div>
  );
}
