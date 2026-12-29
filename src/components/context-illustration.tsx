import customers from "@/assets/illustrations/customers.webp.asset.json";
import inventory from "@/assets/illustrations/inventory.webp.asset.json";
import records from "@/assets/illustrations/records.webp.asset.json";
import support from "@/assets/illustrations/support.webp.asset.json";

const illustrations = { customers, inventory, records, support };
export type IllustrationKind = keyof typeof illustrations;
export function illustrationFor(title: string): IllustrationKind {
  if (/customer|audience|employee|staff|supplier/i.test(title)) return "customers";
  if (/product|stock|batch|inventory|warehouse|categor|purchase|transfer/i.test(title))
    return "inventory";
  return "records";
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
