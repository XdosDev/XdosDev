import Link from "next/link";
import { Button } from "@/components/ui/button";

const STEPS = [
  { title: "Describe it", body: "Tell us about your shop, clinic, church or school in your own words." },
  { title: "Watch it build", body: "See your website appear in a live preview beside the chat." },
  { title: "Change it in plain words", body: "\"Make the buttons green\", \"add my Lekki branch\" — it updates." },
  { title: "Publish and get paid", body: "Go live at your own address and take payments with Paystack." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <span className="text-lg font-semibold tracking-tight">Xdosdev</span>
        <Button asChild variant="outline" size="sm">
          <Link href="/sign-in">Sign in</Link>
        </Button>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 md:py-20">
        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight md:text-5xl">
          Your business website, built by chatting.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
          Describe the website or app your business needs. Xdosdev builds it, you change it in plain words, and it goes
          live — with WhatsApp orders and Paystack payments straight to your own account.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link href="/sign-in">Start building</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/projects">Go to my projects</Link>
          </Button>
        </div>
        <ol className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-lg border bg-card p-5">
              <span className="text-sm font-medium text-primary">Step {i + 1}</span>
              <p className="mt-1 font-medium">{s.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </main>
      <footer className="mx-auto w-full max-w-5xl px-4 py-6 text-sm text-muted-foreground">
        © Xdosdev Digital LTD
      </footer>
    </div>
  );
}
