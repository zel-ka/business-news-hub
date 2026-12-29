import { ContextIllustration } from "@/components/context-illustration";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: "Help & Support — Bizz" },
      { name: "description", content: "Help with stock, customer balances and account access." },
      { property: "og:title", content: "Help & Support — Bizz" },
      {
        property: "og:description",
        content: "Help with stock, customer balances and account access.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Help,
});
function Help() {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-12">
      <div className="mb-8 grid items-center gap-6 rounded-3xl border border-border bg-card p-6 sm:grid-cols-[1fr_220px]">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
            Here to help
          </p>
          <h1 className="font-display text-3xl font-bold">Help & Support</h1>
          <p className="mt-3 text-muted-foreground">
            Clear guidance for your everyday business tasks.
          </p>
        </div>
        <ContextIllustration kind="support" priority />
      </div>
      <div className="space-y-4">
        {[
          [
            "Stock adjustment",
            "Open Inventory → Stock, choose a product and record a movement. Adjustment sets counted stock; Stock In adds and Stock Out removes. A reason is required.",
          ],
          [
            "Expiring stock",
            "Open Inventory → Expiring Stock and add a dated batch for goods already in stock. Recording a batch does not increase stock. Remove expired goods using Stock Out.",
          ],
          [
            "Customer balances",
            "Open Customers → Customer Balances. Unpaid invoices are Customers owe you; overpayments are You owe customers. Record payments in Sales to update balances.",
          ],
          [
            "Payment reminders",
            "The app shows outstanding and overdue balances to the business owner. It does not send messages to customers or work while closed.",
          ],
          [
            "Device permissions",
            "Open Settings → Preferences → App permissions. Choose the permission you need; you can revoke it in device or browser settings.",
          ],
          [
            "Account closure",
            "Account closure deactivates access. Business records may be retained; it is not physical deletion.",
          ],
        ].map(([title, text]) => (
          <section key={title} className="rounded-3xl border border-border bg-card p-5">
            <h2 className="font-display text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{text}</p>
          </section>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button asChild>
          <a href="https://wa.me/255752519974" target="_blank" rel="noopener noreferrer">
            Contact support on WhatsApp
          </a>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/privacy">Privacy Policy</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/m/admin/settings" search={{ section: "preferences" }}>
            Back to Settings
          </Link>
        </Button>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Do not send passwords or sensitive customer records to support.
      </p>
    </main>
  );
}
