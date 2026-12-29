import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Calculator } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge, SummaryStrip, TaxTable, TaxWorkspace } from "@/components/tax/tax-workspace";
import { formatMoney, useSales } from "@/components/sales/sales-provider";

export const Route = createFileRoute("/_authenticated/m/sales/register")({ component: CashRegisterPage });

function CashRegisterPage() {
  const { cashShifts, activeCashShift, openCashShift, closeCashShift, sales, payments } = useSales();
  const [openingAmount, setOpeningAmount] = useState(0);
  const [closingAmount, setClosingAmount] = useState(0);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const expectedCash = useMemo(() => {
    if (!activeCashShift) return 0;
    const salesCash = sales
      .filter((sale) => sale.status === "Completed" && sale.shiftId === activeCashShift.id && sale.paymentMethod.toLowerCase() === "cash")
      .reduce((sum, sale) => sum + sale.amountPaid, 0);
    const paymentsCash = payments
      .filter((payment) => payment.status === "Received" && payment.shiftId === activeCashShift.id && payment.method.toLowerCase().includes("cash"))
      .reduce((sum, payment) => sum + payment.amount, 0);
    return activeCashShift.openedAmount + salesCash + paymentsCash;
  }, [activeCashShift, sales, payments]);

  const openShift = async () => {
    setBusy(true);
    const shift = await openCashShift(openingAmount, notes);
    setBusy(false);
    if (shift) {
      toast.success("Cash register shift opened");
      setNotes("");
    }
  };

  const closeShift = async () => {
    if (!activeCashShift) return;
    setBusy(true);
    await closeCashShift(activeCashShift.id, closingAmount, notes);
    setBusy(false);
    setClosingAmount(0);
    setNotes("");
  };

  return (
    <TaxWorkspace
      title="Cash Register"
      subtitle="Open shifts and compare counted cash with expected cash"
      icon={Calculator}
      backTo="/m/sales"
      backLabel="Back to Sales"
    >
      <SummaryStrip
        items={[
          { label: "Shift status", value: activeCashShift ? "Open" : "Closed", accent: Boolean(activeCashShift) },
          { label: "Opening cash", value: formatMoney(activeCashShift?.openedAmount ?? 0) },
          { label: "Expected cash", value: formatMoney(expectedCash) },
        ]}
      />

      <section className="mt-4 rounded-3xl border border-white/15 bg-white/[0.06] p-4">
        {activeCashShift ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs uppercase tracking-[0.14em] text-white/55">Counted closing cash</Label>
                <Input type="number" value={closingAmount} onChange={(event) => setClosingAmount(Number(event.target.value))} className="mt-1 border-white/15 bg-black/25 text-white" />
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
                <p className="text-xs text-white/55">Difference</p>
                <p className="mt-1 text-lg font-semibold text-amber-300">{formatMoney(closingAmount - expectedCash)}</p>
              </div>
            </div>
            <div className="mt-3">
              <Label className="text-xs uppercase tracking-[0.14em] text-white/55">Closing notes</Label>
              <Textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} className="mt-1 border-white/15 bg-black/25 text-white" />
            </div>
            <Button disabled={busy} onClick={() => void closeShift()} className="mt-4 bg-amber-400 text-black hover:bg-amber-300">
              Close shift
            </Button>
          </>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs uppercase tracking-[0.14em] text-white/55">Opening cash</Label>
                <Input type="number" value={openingAmount} onChange={(event) => setOpeningAmount(Number(event.target.value))} className="mt-1 border-white/15 bg-black/25 text-white" />
              </div>
              <div>
                <Label className="text-xs uppercase tracking-[0.14em] text-white/55">Opening notes</Label>
                <Input value={notes} onChange={(event) => setNotes(event.target.value)} className="mt-1 border-white/15 bg-black/25 text-white" />
              </div>
            </div>
            <Button disabled={busy} onClick={() => void openShift()} className="mt-4 bg-amber-400 text-black hover:bg-amber-300">
              Open shift
            </Button>
          </>
        )}
      </section>

      <div className="mt-4">
        <TaxTable
          rows={cashShifts}
          searchKeys={(row) => `${row.openedAt} ${row.notes} ${row.status}`}
          columns={[
            { key: "openedAt", label: "Opened", render: (row) => <span className="text-white">{row.openedAt ? new Date(row.openedAt).toLocaleString() : "—"}</span> },
            { key: "openedAmount", label: "Opening", render: (row) => formatMoney(row.openedAmount) },
            { key: "closingAmount", label: "Counted", render: (row) => row.status === "closed" ? formatMoney(row.closingAmount) : "—" },
            { key: "differenceAmount", label: "Difference", render: (row) => row.status === "closed" ? formatMoney(row.differenceAmount) : "—" },
            { key: "status", label: "Status", render: (row) => <StatusBadge value={row.status} /> },
          ]}
          empty={{ title: "No shifts yet", description: "Open a cash register shift to begin.", icon: Calculator }}
        />
      </div>
    </TaxWorkspace>
  );
}
