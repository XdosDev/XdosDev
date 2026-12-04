import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { usePathname } from "@/lib/router";
import { HomePage } from "@/pages/HomePage";
import { BookPage } from "@/pages/BookPage";
import { PrivacyPage } from "@/pages/PrivacyPage";
import { NotFoundPage } from "@/pages/NotFoundPage";

function Page({ path }: { path: string }) {
  if (path === "/") return <HomePage />;
  if (path === "/book") return <BookPage />;
  if (path === "/privacy") return <PrivacyPage />;
  return <NotFoundPage />;
}

export default function App() {
  const path = usePathname();
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {/* key: a fresh page (and form state) on every navigation */}
        <Page key={path} path={path} />
      </main>
      <SiteFooter />
    </div>
  );
}
