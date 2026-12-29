import { useState } from "react";
import {
  Image,
  ImageBackground,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSession } from "../ctx/session-context";
import { configError } from "../lib/supabase";
import { theme } from "../constants/theme";
import { ActionButton, ButtonText, Card, Screen, Subtitle, Title } from "../components/ui";
import bizzLogo from "../../assets/bizz-logo.png";
import welcomeBackground from "../../assets/welcome-sunset.png";

const inputStyle = {
  minHeight: 50,
  paddingHorizontal: 14,
  borderWidth: 1,
  borderColor: theme.border,
  borderRadius: 14,
  color: theme.text,
  backgroundColor: "#09090b",
  fontSize: 16,
} as const;

export default function LoginScreen() {
  const { signIn } = useSession();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (busy || configError) return;
    setBusy(true);
    setError("");
    try {
      await signIn(phone, password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen contentContainerStyle={styles.screen}>
      <ImageBackground
        source={welcomeBackground}
        resizeMode="cover"
        imageStyle={styles.backgroundImage}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.backgroundOverlay} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.brand}>
          <Image
            source={bizzLogo}
            resizeMode="contain"
            style={styles.brandLogo}
            accessibilityLabel="Bizz Automators"
          />
          <Text style={styles.brandTagline}>Manage your business, customers and operations.</Text>
        </View>
        <Card style={styles.loginCard}>
          <Title>Welcome back</Title>
          <Subtitle>Sign in to your business workspace.</Subtitle>
          {configError ? <Text style={styles.error}>{configError}</Text> : null}
          <View style={styles.field}>
            <Text style={styles.label}>Phone number</Text>
            <TextInput
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              autoComplete="tel"
              placeholder="+255 7XX XXX XXX"
              placeholderTextColor="rgba(255,255,255,0.32)"
              style={inputStyle}
              editable={!busy}
            />
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoComplete="password"
              placeholder="Your password"
              placeholderTextColor="rgba(255,255,255,0.32)"
              style={inputStyle}
              editable={!busy}
              onSubmitEditing={() => void submit()}
            />
          </View>
          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <ActionButton
            onPress={() => void submit()}
            disabled={busy || Boolean(configError)}
            accessibilityRole="button"
          >
            <ButtonText>{busy ? "Signing in..." : "Sign in"}</ButtonText>
          </ActionButton>
          <Text style={styles.hint}>Use the same phone number and password as the web app.</Text>
        </Card>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {
    justifyContent: "center",
    paddingTop: 42,
    paddingBottom: 42,
    backgroundColor: "transparent",
  },
  backgroundImage: { opacity: 0.4 },
  backgroundOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(2,6,23,0.68)",
  },
  brand: { alignItems: "center", marginBottom: 28, gap: 8 },
  brandLogo: { width: 200, height: 108 },
  brandTagline: { color: theme.muted, fontSize: 13 },
  loginCard: { backgroundColor: "rgba(15,23,42,0.82)" },
  field: { gap: 7 },
  label: {
    color: theme.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  error: { color: theme.danger, fontSize: 13, lineHeight: 19 },
  hint: { color: theme.muted, fontSize: 12, lineHeight: 18, textAlign: "center" },
});
