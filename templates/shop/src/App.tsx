import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { CartProvider } from "@/lib/cart";
import { usePathname } from "@/lib/router";
import { HomePage } from "@/pages/HomePage";
import { CartPage } from "@/pages/CartPage";
import { CheckoutPage } from "@/pages/CheckoutPage";
import { OrderPage } from "@/pages/OrderPage";
import { PrivacyPage } from "@/pages/PrivacyPage";
import { NotFoundPage } from "@/pages/NotFoundPage";

function Page({ path }: { path: string }) {
  if (path === "/") return <HomePage />;
  if (path === "/cart") return <CartPage />;
  if (path === "/checkout") return <CheckoutPage />;
  if (path === "/privacy") return <PrivacyPage />;
  const order = /^\/order\/([^/]+)$/.exec(path);
  if (order) return <OrderPage reference={decodeURIComponent(order[1]!)} />;
  return <NotFoundPage />;
}

export default function App() {
  const path = usePathname();
  return (
    <CartProvider>
      <div className="flex min-h-screen flex-col">
        <SiteHeader />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
          <Page path={path} />
        </main>
        <SiteFooter />
      </div>
    </CartProvider>
  );
}
