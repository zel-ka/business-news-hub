const PHONE_DOMAIN = "bizz.local";

export function normalizePhone(input: string) {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("255")) return digits;
  if (digits.startsWith("0")) return `255${digits.slice(1)}`;
  return digits;
}

export function isValidPhone(input: string) {
  const digits = normalizePhone(input);
  return digits.length >= 9 && digits.length <= 15;
}

export function phoneIdentity(input: string) {
  return `${normalizePhone(input)}@${PHONE_DOMAIN}`;
}
