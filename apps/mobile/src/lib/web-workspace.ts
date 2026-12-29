import { Alert, Linking } from "react-native";

const WEB_APP_URL =
  process.env.EXPO_PUBLIC_WEB_APP_URL?.trim() || "https://buzz-gallery-hub.lovable.app";

export async function openWebRoute(path: string) {
  let base: URL;
  try {
    base = new URL(WEB_APP_URL);
  } catch {
    throw new Error("Set EXPO_PUBLIC_WEB_APP_URL to the HTTPS URL of the web workspace.");
  }
  if (base.protocol !== "https:") {
    throw new Error("The web workspace URL must use HTTPS.");
  }
  const destination = new URL(path.replace(/^\/+/, ""), `${base.origin}/`);
  if (destination.origin !== base.origin) {
    throw new Error("The requested workspace route is not on the configured web domain.");
  }
  try {
    await Linking.openURL(destination.toString());
  } catch (error) {
    Alert.alert(
      "Could not open the web workspace",
      error instanceof Error ? error.message : "Check your internet connection and try again.",
    );
  }
}
