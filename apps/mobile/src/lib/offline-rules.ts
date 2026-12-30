/** Read to exhaustion even when the service returns fewer rows than requested. */
export async function readAllPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = 250,
): Promise<T[]> {
  const records: T[] = [];
  for (;;) {
    const result = await fetchPage(records.length, records.length + pageSize - 1);
    if (result.error) throw result.error;
    if (!result.data?.length) return records;
    records.push(...result.data);
  }
}

export type BalanceSale = {
  customer_id?: string | null;
  status?: string;
  sale_date?: string;
  due_date?: string | null;
  total?: number;
  amount_paid?: number;
};

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function todaySalesTotal(sales: BalanceSale[], today: string) {
  return sales.filter((sale) => sale.status === "completed" && sale.sale_date === today)
    .reduce((sum, sale) => sum + Number(sale.total ?? 0), 0);
}

export function customerBalance(sales: BalanceSale[], customerId: string, today: string) {
  let receivable = 0;
  let credit = 0;
  let overdue = 0;
  for (const sale of sales) {
    if (sale.customer_id !== customerId || sale.status !== "completed") continue;
    const balance = Number(sale.total ?? 0) - Number(sale.amount_paid ?? 0);
    receivable += Math.max(0, balance);
    credit += Math.max(0, -balance);
    if (sale.due_date && sale.due_date < today) overdue += Math.max(0, balance);
  }
  return { receivable, credit, overdue };
}
