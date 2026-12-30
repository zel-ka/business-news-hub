import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { File, Paths } from "expo-file-system";
import customers from "../../../../src/assets/illustrations/customers.webp.asset.json";
import inventory from "../../../../src/assets/illustrations/inventory.webp.asset.json";
import records from "../../../../src/assets/illustrations/records.webp.asset.json";
import support from "../../../../src/assets/illustrations/support.webp.asset.json";
import analytics from "../../../../src/assets/illustrations/analytics.webp.asset.json";
import payments from "../../../../src/assets/illustrations/payments.webp.asset.json";
import expiry from "../../../../src/assets/illustrations/expiry.webp.asset.json";
import { theme } from "../constants/theme";

const illustrations = { customers, inventory, records, support, analytics, payments, expiry };
export type IllustrationKind = keyof typeof illustrations;
const pending = new Map<string, Promise<string>>();

function illustrationFile(kind: IllustrationKind) {
  const asset = illustrations[kind];
  // Immutable CDN identifiers prevent a later image from reusing an old local file.
  const name = asset.url.split("/").pop()!.replace(/[^a-zA-Z0-9._-]/g, "-");
  return new File(Paths.document, `bizz-${kind}-${name}`);
}

async function storeIllustration(kind: IllustrationKind): Promise<string> {
  const target = illustrationFile(kind);
  if (target.exists) return target.uri;
  const existing = pending.get(kind);
  if (existing) return existing;
  const download = (async () => {
    const temporary = new File(Paths.cache, `bizz-${kind}.part`);
    if (temporary.exists) temporary.delete();
    try {
      const downloaded = await File.downloadFileAsync(illustrations[kind].url, temporary);
      if (!downloaded.exists || !downloaded.size) throw new Error("Illustration download failed.");
      downloaded.move(target);
      return target.uri;
    } catch (error) {
      if (temporary.exists) temporary.delete();
      throw error;
    }
  })().finally(() => pending.delete(kind));
  pending.set(kind, download);
  return download;
}

/** Cache all shared artwork during the first successful online sync. */
export async function cacheIllustrations() {
  await Promise.allSettled((Object.keys(illustrations) as IllustrationKind[]).map(storeIllustration));
}

export function illustrationFor(title: string): IllustrationKind {
  if (/expir|dated|batch/i.test(title)) return "expiry";
  if (/balance|payment|debt|credit/i.test(title)) return "payments";
  if (/report|analytic|insight|campaign|market/i.test(title)) return "analytics";
  if (/customer|audience|employee|staff|supplier/i.test(title)) return "customers";
  if (/product|stock|inventory|warehouse|categor|purchase|transfer/i.test(title)) return "inventory";
  return "records";
}

export function ContextIllustration({ kind, compact = false }: { kind: IllustrationKind; compact?: boolean }) {
  const [uri, setUri] = useState(() => {
    const file = illustrationFile(kind);
    return file.exists ? file.uri : illustrations[kind].url;
  });
  useEffect(() => {
    let active = true;
    const file = illustrationFile(kind);
    setUri(file.exists ? file.uri : illustrations[kind].url);
    void storeIllustration(kind).then((path) => { if (active) setUri(path); }).catch(() => {
      // Keep the reserved space; network failure must never block the business workflow.
    });
    return () => { active = false; };
  }, [kind]);
  return <Image source={{ uri }} resizeMode="contain" accessible={false} style={[styles.image, compact && styles.compact]} />;
}

export function IllustrationPanel({ kind, title, description }: { kind: IllustrationKind; title: string; description: string }) {
  return <View style={styles.panel}>
    <View style={styles.copy}><Text style={styles.title}>{title}</Text><Text style={styles.description}>{description}</Text></View>
    <ContextIllustration kind={kind} compact />
  </View>;
}
const styles = StyleSheet.create({
  image: { width: "100%", maxWidth: 288, aspectRatio: 4 / 3, alignSelf: "center", borderRadius: 24 },
  compact: { width: 112, borderRadius: 16 },
  panel: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 24, borderWidth: 1, borderColor: theme.border, backgroundColor: "rgba(255,255,255,0.03)", overflow: "hidden" },
  copy: { flex: 1, minWidth: 0, gap: 8 },
  title: { fontSize: 16, color: theme.text, fontWeight: "600" },
  description: { fontSize: 12, lineHeight: 18, color: theme.muted },
});
