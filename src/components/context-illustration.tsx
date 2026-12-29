import customers from "@/assets/illustrations/customers.webp.asset.json";
import inventory from "@/assets/illustrations/inventory.webp.asset.json";
import records from "@/assets/illustrations/records.webp.asset.json";
import support from "@/assets/illustrations/support.webp.asset.json";
import analytics from "@/assets/illustrations/analytics.webp.asset.json";
import payments from "@/assets/illustrations/payments.webp.asset.json";
import expiry from "@/assets/illustrations/expiry.webp.asset.json";

const illustrations = { customers, inventory, records, support, analytics, payments, expiry };
export type IllustrationKind = keyof typeof illustrations;
export function illustrationFor(title: string): IllustrationKind {
  if (/expir|dated|batch/i.test(title)) return "expiry";
  if (/balance|payment|debt|credit/i.test(title)) return "payments";
  if (/report|analytic|insight|campaign|market/i.test(title)) return "analytics";
  if (/customer|audience|employee|staff|supplier/i.test(title)) return "customers";
  if (/product|stock|batch|inventory|warehouse|categor|purchase|transfer/i.test(title))
    return "inventory";
  return "records";
}
export function IllustrationPanel({
  kind,
  title,
  description,
}: {
  kind: IllustrationKind;
  title: string;
  description: string;
}) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)_112px] items-center gap-3 overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-[minmax(0,1fr)_200px] sm:gap-6 sm:px-6">
      <div className="min-w-0">
        <h2 className="font-display text-base font-semibold text-white sm:text-xl">{title}</h2>
        <p className="mt-2 text-xs leading-relaxed text-white/60 sm:max-w-lg sm:text-sm">
          {description}
        </p>
      </div>
      <ContextIllustration kind={kind} priority className="!max-w-none !rounded-2xl" />
    </section>
  );
}
export function ContextIllustration({
  kind,
  className = "",
  priority = false,
}: {
  kind: IllustrationKind;
  className?: string;
  priority?: boolean;
}) {
  return (
    <img
      src={illustrations[kind].url}
      alt=""
      aria-hidden="true"
      width={736}
      height={552}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      className={`mx-auto aspect-4/3 w-full max-w-72 rounded-3xl object-contain ${className}`}
    />
  );
}
