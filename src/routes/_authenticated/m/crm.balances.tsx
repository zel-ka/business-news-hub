import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TaxWorkspace, TaxTable, SummaryStrip } from "@/components/tax/tax-workspace";
import { ModernDialog } from "@/components/ui/modern-dialog";
import { getCustomerBalances } from "@/lib/customer-stock.functions";
import { reminderText } from "@/lib/customer-stock";
import { formatMoney } from "@/components/inventory/inventory-provider";
import { IllustrationPanel } from "@/components/context-illustration";
export const Route = createFileRoute("/_authenticated/m/crm/balances")({
  validateSearch: (s: Record<string, unknown>): { page?: number } => ({
    page: Math.max(1, Number(s.page) || 1),
  }),
  head: () => ({
    meta: [
      { title: "Customer Balances — Bizz" },
      { name: "description", content: "Customer debts, advance credits and payment reminders." },
      { property: "og:title", content: "Customer Balances — Bizz" },
      {
        property: "og:description",
        content: "Customer debts, advance credits and payment reminders.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BalancesPage,
});
function BalancesPage() {
  const { page = 1 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const load = useServerFn(getCustomerBalances);
  const query = useQuery({
    queryKey: ["customer-balances", page],
    queryFn: () => load({ data: { page } }),
  });
  const [reminder, setReminder] = useState<{
    name: string;
    amount: number;
    due: string | null;
    phone: string;
  } | null>(null);
  const overdue =
    query.data?.rows.filter(
      (r) => r.receivable > 0 && r.due_date && r.due_date <= new Date().toISOString().slice(0, 10),
    ) ?? [];
  return (
    <TaxWorkspace
      title="Customer Balances"
      subtitle="Invoice balances · customer debts and advance credits"
      icon={Wallet}
      backTo="/m/crm/customers"
      backLabel="Back to Customers"
    >
      <IllustrationPanel
        kind="payments"
        title="A clearer picture of customer payments"
        description="Review unpaid invoices, advance credits and your in-app payment reminders in one place."
      />
      <SummaryStrip
        items={[
          {
            label: "Customers owe you",
            value: formatMoney(query.data?.receivable ?? 0),
            accent: true,
          },
          { label: "You owe customers", value: formatMoney(query.data?.credit ?? 0) },
        ]}
      />
      <div
        role="status"
        className="my-4 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4"
      >
        Payment reminders · {overdue.length} customers due or overdue on this page. Open a customer
        reminder to review the amount. Arifa hizi ni zako mwenye biashara.
      </div>
      <p className="my-4 text-sm text-white/70">
        Customers owe you is unpaid invoice value. You owe customers is overpaid invoice credit, not
        supplier debt. Cancelled invoices and drafts are excluded. Update invoice payments in Sales
        before reminding customers.
      </p>
      {query.isPending ? (
        <p>Loading balances…</p>
      ) : query.error ? (
        <Button onClick={() => void query.refetch()}>Retry balances</Button>
      ) : (
        <TaxTable
          rows={query.data.rows}
          searchKeys={(r) => `${r.name} ${r.phone}`}
          columns={[
            { key: "name", label: "Customer", render: (r) => r.name },
            {
              key: "receivable",
              label: "Customers owe you",
              render: (r) => formatMoney(r.receivable),
            },
            { key: "credit", label: "You owe customer", render: (r) => formatMoney(r.credit) },
            { key: "due", label: "Earliest due date", render: (r) => r.due_date ?? "—" },
            {
              key: "reminder",
              label: "Payment reminder",
              render: (r) => (
                <Button
                  size="sm"
                  disabled={r.receivable <= 0}
                  onClick={() =>
                    setReminder({
                      name: r.name,
                      amount: r.receivable,
                      due: r.due_date,
                      phone: r.phone ?? "",
                    })
                  }
                >
                  Review reminder
                </Button>
              ),
            },
          ]}
          empty={{
            title: "No customer balances",
            description: "Add customers and record their invoices to see balances.",
            icon: Wallet,
          }}
        />
      )}
      <p className="mt-3 text-xs text-white/50">
        Reminders appear inside this app for the business owner. They require an outstanding
        balance. No customer message or background notification is sent.
      </p>
      <div className="mt-4 flex gap-3">
        <Button
          variant="outline"
          disabled={page <= 1}
          onClick={() => navigate({ search: { page: page - 1 } })}
        >
          Previous
        </Button>
        <span>
          Page {page} · {query.data?.count ?? 0} customers
        </span>
        <Button
          variant="outline"
          disabled={page * 20 >= (query.data?.count ?? 0)}
          onClick={() => navigate({ search: { page: page + 1 } })}
        >
          Next
        </Button>
      </div>
      <ModernDialog
        open={!!reminder}
        onClose={() => setReminder(null)}
        title="Review payment reminder"
        description="In-app payment reminder for the business owner. No message is sent to the customer."
        footer={<Button onClick={() => setReminder(null)}>Close reminder</Button>}
      >
        {reminder ? (
          <p className="whitespace-pre-wrap text-white/80">
            {reminderText(reminder.name, reminder.amount, reminder.due)}
          </p>
        ) : null}
      </ModernDialog>
    </TaxWorkspace>
  );
}
