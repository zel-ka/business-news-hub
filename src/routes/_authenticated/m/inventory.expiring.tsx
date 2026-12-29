import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CalendarClock, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useInventory } from "@/components/inventory/inventory-provider";
import { TaxWorkspace, TaxTable, StatusBadge } from "@/components/tax/tax-workspace";
import { RecordDialog, num, str } from "@/components/tax/record-dialog";
import { getStockBatches, saveStockBatch } from "@/lib/customer-stock.functions";
import { expiryStatus } from "@/lib/customer-stock";
import { IllustrationPanel } from "@/components/context-illustration";
export const Route = createFileRoute("/_authenticated/m/inventory/expiring")({
  validateSearch: (s: Record<string, unknown>): { page?: number } => ({
    page: Math.max(1, Number(s.page) || 1),
  }),
  head: () => ({
    meta: [
      { title: "Expiring Stock — Bizz" },
      { name: "description", content: "Track dated product batches and expiry warnings." },
      { property: "og:title", content: "Expiring Stock — Bizz" },
      { property: "og:description", content: "Track dated product batches and expiry warnings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ExpiringPage,
});
function ExpiringPage() {
  const { products } = useInventory();
  const { page = 1 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const load = useServerFn(getStockBatches);
  const save = useServerFn(saveStockBatch);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["stock-batches", page],
    queryFn: () => load({ data: { page } }),
  });
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["stock-batches"] });
      toast.success("Batch saved");
    },
    onError: (e) => toast.error(e.message),
  });
  const today = new Date().toISOString().slice(0, 10);
  return (
    <TaxWorkspace
      title="Expiring Stock"
      subtitle="Dated stock batches · tracking does not add or remove stock"
      icon={CalendarClock}
      backTo="/m/inventory"
      backLabel="Back to Inventory"
      actions={
        <Button disabled={!products.length || mutation.isPending} onClick={() => setOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          Add batch
        </Button>
      }
    >
      <IllustrationPanel
        kind="expiry"
        title="Keep an eye on every expiry date"
        description="Organise dated batches and review upcoming expiry warnings alongside your stock records."
      />
      <p className="mb-4 text-sm text-white/70">
        Record batches already included in your stock. Remove expired goods through Stock → Stock
        Out, with reason Expired. Dates within the warning period include today.
      </p>
      {query.error ? (
        <Button onClick={() => void query.refetch()}>Retry batches</Button>
      ) : query.isPending ? (
        <p>Loading batches…</p>
      ) : (
        <TaxTable
          rows={query.data.rows}
          searchKeys={(r) => `${r.batch_number} ${r.products?.name}`}
          columns={[
            { key: "product", label: "Product", render: (r) => r.products?.name ?? "—" },
            { key: "batch", label: "Batch", render: (r) => r.batch_number },
            { key: "expiry", label: "Expiry date", render: (r) => r.expiry_date },
            { key: "quantity", label: "Batch quantity", render: (r) => r.quantity },
            {
              key: "status",
              label: "Status",
              render: (r) => (
                <StatusBadge
                  value={expiryStatus(r.expiry_date, today, r.products?.expiry_warning_days ?? 30)}
                />
              ),
            },
          ]}
          empty={{
            title: "No dated stock batches",
            description: "Add a batch to track its expiry date.",
            icon: CalendarClock,
          }}
        />
      )}
      <div className="mt-4 flex items-center gap-3">
        <Button
          variant="outline"
          disabled={page <= 1}
          onClick={() => navigate({ search: { page: page - 1 } })}
        >
          Previous
        </Button>
        <span>
          Page {page} · {query.data?.count ?? 0} batches
        </span>
        <Button
          variant="outline"
          disabled={page * 20 >= (query.data?.count ?? 0)}
          onClick={() => navigate({ search: { page: page + 1 } })}
        >
          Next
        </Button>
      </div>
      <RecordDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Add stock batch"
        submitLabel="Save batch"
        fields={[
          {
            name: "product",
            label: "Product",
            type: "select",
            options: products.map((p) => `${p.name} · ${p.id}`),
            required: true,
          },
          { name: "batch", label: "Batch number", type: "text", required: true },
          { name: "expiry", label: "Expiry date", type: "date", required: true },
          { name: "quantity", label: "Batch quantity", type: "number", required: true },
        ]}
        onSubmit={(v) =>
          mutation.mutate({
            data: {
              productId: str(v.product).split(" · ").pop() ?? "",
              batchNumber: str(v.batch),
              expiryDate: str(v.expiry),
              quantity: num(v.quantity),
            },
          })
        }
      />
    </TaxWorkspace>
  );
}
