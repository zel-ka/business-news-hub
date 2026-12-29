import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { ImageBackground, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import backgroundImage from "../../assets/desert-sunset-bg.jpg";
import { ConnectionProvider } from "../ctx/connection-provider";
import { SessionProvider } from "../ctx/session-provider";
import { useSession } from "../ctx/session-context";
import { initializeOfflineDatabase } from "../lib/offline-db";
import { theme } from "../constants/theme";
import { LoadingState } from "../components/ui";

function AppRoutes() {
  const { session, loading } = useSession();
  if (loading) return <LoadingState label="Restoring your secure session..." />;
  const navigator = (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: session ? "transparent" : theme.background },
        animation: "fade",
      }}
    >
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={Boolean(session)}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
    </Stack>
  );

  return (
    <>
      <StatusBar style="light" />
      {session ? (
        <ImageBackground
          source={backgroundImage}
          resizeMode="cover"
          imageStyle={styles.backgroundImage}
          style={styles.background}
        >
          <LinearGradient
            colors={["rgba(0,0,0,0.40)", "rgba(0,0,0,0.45)", "rgba(0,0,0,0.65)"]}
            locations={[0, 0.48, 1]}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          {navigator}
        </ImageBackground>
      ) : (
        navigator
      )}
    </>
  );
}

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="bizz-automators.db" onInit={initializeOfflineDatabase}>
      <SessionProvider>
        <ConnectionProvider>
          <AppRoutes />
        </ConnectionProvider>
      </SessionProvider>
    </SQLiteProvider>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: theme.background },
  backgroundImage: { opacity: 0.72 },
});
