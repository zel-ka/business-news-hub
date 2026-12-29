import { useCallback, useState } from "react";
import { useFocusEffect, router, useLocalSearchParams } from "expo-router";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as Crypto from "expo-crypto";
import { Camera, ScanLine } from "lucide-react-native";
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSQLiteContext } from "expo-sqlite";
import { useSession } from "../../ctx/session-context";
import { useConnection } from "../../ctx/connection-context";
import {
  addMediaUpload,
  readCachedRecords,
  readMediaUploads,
  type CachedProduct,
  type QueuedMediaUpload,
} from "../../lib/offline-db";
import { theme } from "../../constants/theme";
import {
  ActionButton,
  ButtonText,
  Card,
  OfflineBanner,
  Screen,
  Subtitle,
  Title,
} from "../../components/ui";
import { ui } from "../../constants/ui";

const BARCODE_TYPES = ["qr", "ean13", "ean8", "code128", "code39", "upc_a", "upc_e"] as const;
const DOCUMENT_CATEGORIES = [
  "EFD Receipts",
  "Receipts",
  "Invoices",
  "Certificates",
  "Returns",
  "Other",
];

export default function ScanScreen() {
  const { for: scanFor } = useLocalSearchParams<{ for?: string }>();
  const db = useSQLiteContext();
  const { session } = useSession();
  const { isOnline, syncNow } = useConnection();
  const [permission, requestPermission] = useCameraPermissions();
  const [active, setActive] = useState(false);
  const [products, setProducts] = useState<CachedProduct[]>([]);
  const [uploads, setUploads] = useState<QueuedMediaUpload[]>([]);
  const [code, setCode] = useState("");
  const [target, setTarget] = useState<"product" | "document">("product");
  const [productId, setProductId] = useState("");
  const [category, setCategory] = useState("EFD Receipts");
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const [photoMessage, setPhotoMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const match = products.find((product) => product.barcode === code || product.sku === code);
  const selectedProduct = products.find((product) => product.id === productId);

  useFocusEffect(
    useCallback(() => {
      setActive(true);
      setCode("");
      return () => setActive(false);
    }, []),
  );

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      if (!session) return;
      setLoading(true);
      void readCachedRecords<CachedProduct>(db, session.user.id, "products")
        .then((rows) => {
          if (mounted) {
            setProducts(rows);
            setProductId((current) => current || rows[0]?.id || "");
          }
        })
        .catch((cause: unknown) => {
          if (mounted)
            setError(cause instanceof Error ? cause.message : "Could not load saved products.");
        })
        .finally(() => {
          if (mounted) setLoading(false);
        });
      return () => {
        mounted = false;
      };
    }, [db, session]),
  );

  const refreshUploads = useCallback(async () => {
    if (!session) return;
    setUploads(await readMediaUploads(db, session.user.id));
  }, [db, session]);

  useFocusEffect(
    useCallback(() => {
      void refreshUploads().catch((cause: unknown) => {
        setError(cause instanceof Error ? cause.message : "Could not load queued photos.");
      });
    }, [refreshUploads]),
  );

  const onBarcodeScanned = useCallback((result: BarcodeScanningResult) => {
    setCode(result.data);
  }, []);

  const choosePhoto = async (source: "camera" | "library") => {
    setError("");
    setPhotoMessage("");
    try {
      if (source === "camera") {
        const permissionResult = await ImagePicker.requestCameraPermissionsAsync();
        if (!permissionResult.granted) {
          throw new Error("Camera permission is required to take a photo.");
        }
      }
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              allowsEditing: true,
              quality: 0.7,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              allowsEditing: true,
              quality: 0.7,
              base64: true,
            });
      if (!result.canceled) setPhoto(result.assets[0] ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not open the image picker.");
    }
  };

  const savePhoto = async () => {
    if (!session || !photo) return;
    if (!photo.base64) {
      setError(
        "The selected image could not be encoded for offline-safe upload. Please retake it.",
      );
      return;
    }
    if (target === "product" && !selectedProduct) {
      setError("Choose a saved product before attaching its photo.");
      return;
    }
    const targetId = target === "product" ? selectedProduct?.id : Crypto.randomUUID();
    if (!targetId) {
      setError("The selected product is unavailable. Refresh the saved catalogue and try again.");
      return;
    }
    setSavingPhoto(true);
    setError("");
    setPhotoMessage("");
    try {
      const now = new Date().toISOString();
      await addMediaUpload(db, session.user.id, {
        id: Crypto.randomUUID(),
        target,
        targetId,
        category,
        name: photo.fileName || `Scan ${now.slice(0, 10)}.jpg`,
        mimeType: photo.mimeType || "image/jpeg",
        fileSize: photo.fileSize ?? 0,
        base64: photo.base64,
        uploadedAt: now,
      });
      setPhoto(null);
      setPhotoMessage(
        isOnline
          ? "Photo queued securely; syncing now."
          : "Photo saved securely for upload when online.",
      );
      if (isOnline) await syncNow();
      await refreshUploads();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this photo offline.");
    } finally {
      setSavingPhoto(false);
    }
  };

  return (
    <Screen>
      <OfflineBanner />
      <View style={styles.heading}>
        <View>
          <Title>Scan</Title>
          <Subtitle>Scan a product barcode or QR code, online or offline.</Subtitle>
        </View>
        <ScanLine size={22} color={theme.accent} />
      </View>

      {!permission ? (
        <Card>
          <Text style={ui.muted}>Checking camera permission…</Text>
        </Card>
      ) : !permission.granted ? (
        <Card>
          <Camera size={24} color={theme.accent} />
          <Text style={styles.cardTitle}>Camera access needed</Text>
          <Text style={ui.muted}>
            Allow camera access to scan barcodes and QR codes. The camera is only active on this
            screen.
          </Text>
          <ActionButton onPress={() => void requestPermission()}>
            <ButtonText>Allow camera</ButtonText>
          </ActionButton>
        </Card>
      ) : active ? (
        <View style={styles.cameraFrame}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
            onBarcodeScanned={code ? undefined : onBarcodeScanned}
          />
          <View pointerEvents="none" style={styles.scanGuide}>
            <View style={styles.scanCorners} />
          </View>
          <Text style={styles.cameraHint}>Align a barcode or QR code inside the frame</Text>
        </View>
      ) : (
        <Card>
          <Text style={ui.muted}>Camera paused while this screen is not active.</Text>
        </Card>
      )}

      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <Card>
        <Text style={styles.cardTitle}>Capture a photo</Text>
        <Text style={ui.muted}>
          Photos are stored in encrypted local storage first and uploaded when the connection
          returns.
        </Text>
        <View style={styles.choiceRow}>
          <Choice
            label="Product photo"
            selected={target === "product"}
            onPress={() => setTarget("product")}
          />
          <Choice
            label="Document"
            selected={target === "document"}
            onPress={() => setTarget("document")}
          />
        </View>
        {target === "product" ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.choiceRow}
          >
            {products.map((product) => (
              <Choice
                key={product.id}
                label={product.name}
                selected={product.id === productId}
                onPress={() => setProductId(product.id)}
              />
            ))}
            {!products.length ? (
              <Text style={ui.muted}>Sync the product list before attaching product photos.</Text>
            ) : null}
          </ScrollView>
        ) : (
          <View style={styles.choiceRow}>
            {DOCUMENT_CATEGORIES.map((value) => (
              <Choice
                key={value}
                label={value}
                selected={value === category}
                onPress={() => setCategory(value)}
              />
            ))}
          </View>
        )}
        {photo ? (
          <Image source={{ uri: photo.uri }} resizeMode="contain" style={styles.photoPreview} />
        ) : null}
        <View style={styles.photoActions}>
          <ActionButton variant="secondary" onPress={() => void choosePhoto("camera")}>
            <ButtonText>Take photo</ButtonText>
          </ActionButton>
          <ActionButton variant="secondary" onPress={() => void choosePhoto("library")}>
            <ButtonText>Choose image</ButtonText>
          </ActionButton>
        </View>
        {photo ? (
          <ActionButton disabled={savingPhoto} onPress={() => void savePhoto()}>
            <ButtonText>{savingPhoto ? "Saving securely…" : "Save photo"}</ButtonText>
          </ActionButton>
        ) : null}
        {photoMessage ? <Text style={styles.photoMessage}>{photoMessage}</Text> : null}
      </Card>
      {uploads.length ? (
        <Card>
          <Text style={styles.cardTitle}>Recent photo uploads</Text>
          {uploads.slice(0, 5).map((upload) => (
            <View key={upload.id} style={styles.uploadRow}>
              <Text numberOfLines={1} style={ui.muted}>
                {upload.payload.name}
              </Text>
              <Text style={upload.status === "synced" ? styles.synced : styles.stock}>
                {upload.status === "synced"
                  ? "Synced"
                  : upload.status === "failed"
                    ? "Retry"
                    : "Queued"}
              </Text>
              {upload.error ? <Text style={styles.error}>{upload.error}</Text> : null}
            </View>
          ))}
        </Card>
      ) : null}
      {loading ? <Text style={ui.muted}>Loading saved product codes…</Text> : null}
      {code ? (
        <Card>
          <View style={ui.row}>
            <View style={styles.resultText}>
              <Text style={styles.cardTitle}>{match?.name ?? "Code scanned"}</Text>
              <Text selectable style={ui.muted}>
                {code}
              </Text>
              {match ? (
                <Text style={styles.stock}>
                  SKU {match.sku || "—"} · stock {match.stockQuantity}
                </Text>
              ) : (
                <Text style={ui.muted}>
                  {products.length
                    ? "No saved product matches this barcode or SKU."
                    : "Connect and sync the catalogue to look up saved products offline."}
                </Text>
              )}
            </View>
            <Camera size={20} color={theme.accent} />
          </View>
          {scanFor === "inventory" ? (
            <ActionButton
              onPress={() =>
                router.replace({
                  pathname: "/(tabs)/inventory-products",
                  params: { barcode: code },
                })
              }
            >
              <ButtonText>Use code for product</ButtonText>
            </ActionButton>
          ) : match ? (
            <ActionButton
              onPress={() =>
                router.push({
                  pathname: "/(tabs)/sales",
                  params: { barcode: code },
                })
              }
            >
              <ButtonText>Continue to sale</ButtonText>
            </ActionButton>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => setCode("")}
            style={styles.scanAgain}
          >
            <Text style={styles.scanAgainText}>Scan another code</Text>
          </Pressable>
        </Card>
      ) : null}
    </Screen>
  );
}

function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, selected && styles.choiceSelected]}
    >
      <Text numberOfLines={1} style={[styles.choiceText, selected && styles.choiceTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  cameraFrame: {
    height: 340,
    overflow: "hidden",
    borderRadius: 24,
    backgroundColor: "#000",
    justifyContent: "flex-end",
    alignItems: "center",
    padding: 18,
  },
  scanGuide: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  scanCorners: {
    width: "72%",
    height: 150,
    borderWidth: 2,
    borderColor: theme.accent,
    borderRadius: 18,
  },
  cameraHint: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
    backgroundColor: "rgba(0,0,0,0.65)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  cardTitle: { color: theme.text, fontSize: 16, fontWeight: "700" },
  resultText: { flex: 1, gap: 6 },
  stock: { color: theme.accent, fontSize: 12, fontWeight: "600" },
  synced: { color: theme.success, fontSize: 12, fontWeight: "700" },
  error: { color: theme.danger, fontSize: 13 },
  scanAgain: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  scanAgainText: { color: theme.accent, fontWeight: "700", fontSize: 13 },
  choiceRow: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  choice: {
    maxWidth: "100%",
    minHeight: 35,
    justifyContent: "center",
    paddingHorizontal: 11,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: "#0d0c0e",
  },
  choiceSelected: {
    borderColor: "rgba(251,191,36,0.55)",
    backgroundColor: "rgba(251,191,36,0.14)",
  },
  choiceText: { color: theme.muted, fontSize: 11, fontWeight: "600" },
  choiceTextSelected: { color: theme.accent },
  photoPreview: {
    width: "100%",
    height: 180,
    backgroundColor: "#0d0c0e",
    borderRadius: 12,
  },
  photoActions: { flexDirection: "row", gap: 8 },
  photoMessage: { color: theme.success, fontSize: 12, lineHeight: 18 },
  uploadRow: {
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.border,
    paddingVertical: 8,
  },
});
