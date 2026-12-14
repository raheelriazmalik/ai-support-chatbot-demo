import Link from "next/link";
import { ChatWidget } from "@/components/chat/ChatWidget";
import { tenant } from "@/config/tenant";
import { getProducts } from "@/lib/data";
import type { Product } from "@/lib/types";

const CATEGORY_ART: Record<string, { emoji: string; bg: string }> = {
  Footwear: { emoji: "🥾", bg: "from-amber-100 to-orange-200" },
  Jackets: { emoji: "🧥", bg: "from-emerald-100 to-teal-200" },
  "Mid-layers": { emoji: "🧶", bg: "from-stone-100 to-stone-300" },
  "Base layers": { emoji: "👕", bg: "from-sky-100 to-cyan-200" },
  Pants: { emoji: "👖", bg: "from-stone-100 to-amber-200" },
  Packs: { emoji: "🎒", bg: "from-lime-100 to-green-200" },
  Tents: { emoji: "⛺", bg: "from-yellow-100 to-amber-200" },
  Sleeping: { emoji: "🛏️", bg: "from-indigo-100 to-blue-200" },
  Cooking: { emoji: "🔥", bg: "from-orange-100 to-red-200" },
  Water: { emoji: "💧", bg: "from-cyan-100 to-sky-200" },
  Electronics: { emoji: "🔦", bg: "from-zinc-100 to-zinc-300" },
  Accessories: { emoji: "🧭", bg: "from-rose-100 to-orange-100" },
};

function ProductCard({ product }: { product: Product }) {
  const art = CATEGORY_ART[product.category] ?? { emoji: "⛰", bg: "from-stone-100 to-stone-200" };
  const inStock = Object.values(product.stock).some((n) => n > 0);
  return (
    <article className="group overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:shadow-md">
      <div className={`flex aspect-[4/3] items-center justify-center bg-gradient-to-br ${art.bg} text-6xl`} aria-hidden>
        <span className="transition group-hover:scale-110">{art.emoji}</span>
      </div>
      <div className="space-y-1 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{product.category}</p>
        <h3 className="font-semibold leading-snug text-stone-900">{product.name}</h3>
        <div className="flex items-center justify-between pt-1">
          <p className="font-semibold text-stone-900">${product.priceCad.toFixed(2)} CAD</p>
          <p className={`text-xs font-medium ${inStock ? "text-emerald-700" : "text-stone-400"}`}>{inStock ? "In stock" : "Sold out"}</p>
        </div>
      </div>
    </article>
  );
}

const PERKS = [
  { title: "Free shipping over $99", body: "Standard shipping anywhere in Canada." },
  { title: "60-day returns", body: "Unused gear, free return label in Canada." },
  { title: "Lifetime guarantee", body: "On every Trailhead-brand product." },
];

export default function Home() {
  const products = getProducts();

  return (
    <>
      <div className="bg-stone-900 px-4 py-2 text-center text-xs text-stone-300">
        Demo store: {tenant.businessName} is fictional. Open the chat (bottom right) to try the AI support assistant.
      </div>

      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <a href="#" className="flex items-center gap-2 font-bold tracking-tight text-stone-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand)] text-white" aria-hidden>
              ⛰
            </span>
            {tenant.businessName}
          </a>
          <nav className="hidden gap-6 text-sm text-stone-600 sm:flex" aria-label="Main">
            <a href="#shop" className="hover:text-stone-900">Shop</a>
            <a href="#help" className="hover:text-stone-900">Help</a>
            <a href="#embed" className="hover:text-stone-900">Add to your site</a>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden bg-[var(--brand)] text-white">
          <div className="absolute inset-0 opacity-20" aria-hidden>
            <svg viewBox="0 0 1200 400" preserveAspectRatio="none" className="h-full w-full">
              <path d="M0 400 L200 180 L330 290 L520 90 L700 260 L860 150 L1040 300 L1200 170 L1200 400 Z" fill="white" />
            </svg>
          </div>
          <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <p className="text-sm font-medium uppercase tracking-widest text-white/70">Squamish, BC · Since 2009</p>
            <h1 className="mt-3 max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">Gear for the long way round.</h1>
            <p className="mt-4 max-w-xl text-lg text-white/85">
              Hiking, camping and climbing gear built to last, with a lifetime guarantee on everything we make.
            </p>
            <a href="#shop" className="mt-8 inline-block rounded-full bg-white px-6 py-3 text-sm font-semibold text-[var(--brand)] transition hover:bg-stone-100">
              Shop the collection
            </a>
          </div>
        </section>

        <section className="border-b border-stone-200 bg-white">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:grid-cols-3 sm:px-6">
            {PERKS.map((p) => (
              <div key={p.title}>
                <p className="font-semibold text-stone-900">{p.title}</p>
                <p className="text-sm text-stone-600">{p.body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="shop" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight text-stone-900">Shop the collection</h2>
          <p className="mt-1 text-stone-600">Ask the assistant about sizing, stock or care for any of these.</p>
          <div className="mt-8 grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>

        <section id="help" className="scroll-mt-20 bg-white">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-2xl font-bold tracking-tight text-stone-900">How the assistant works</h2>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Answers from your data", "Every answer comes from the store's own policies and catalog, with the sources shown."],
                ["Looks up orders", "Customers get live order status after confirming their order number and email."],
                ["Knows when to hand off", "Unsure, upset customer, or asked for a person? It collects details for the team."],
                ["Stays on task", "Declines off-topic requests and ignores attempts to override its instructions."],
              ].map(([title, body]) => (
                <div key={title} className="rounded-2xl border border-stone-200 p-5">
                  <p className="font-semibold text-stone-900">{title}</p>
                  <p className="mt-1 text-sm text-stone-600">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="embed" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight text-stone-900">Add it to any website with one line</h2>
          <p className="mt-1 text-stone-600">Works on Shopify, WordPress, Webflow, Wix or a custom site.</p>
          <pre className="mt-6 overflow-x-auto rounded-xl bg-stone-900 p-4 text-sm text-emerald-300">
            <code>{`<script src="https://your-assistant.vercel.app/widget.js" data-color="${tenant.brand.primaryColor}" async></script>`}</code>
          </pre>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-stone-500 sm:flex-row sm:justify-between sm:px-6">
          <p>© {tenant.businessName} (fictional demo store)</p>
          <p>
            <Link href="/admin" className="hover:text-stone-900">Support dashboard</Link>
          </p>
        </div>
      </footer>

      <ChatWidget />
    </>
  );
}
