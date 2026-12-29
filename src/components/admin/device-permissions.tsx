import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
export function DevicePermissions() {
  const [status, setStatus] = useState<Record<string, string>>({});
  const photo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if ("Notification" in window)
      setStatus((s) => ({ ...s, Notifications: Notification.permission }));
  }, []);
  const request = async (kind: string) => {
    try {
      if (kind === "Notifications") {
        if (!("Notification" in window)) throw new Error("Not supported on this device");
        const result = await Notification.requestPermission();
        setStatus((s) => ({ ...s, [kind]: result }));
      }
      if (kind === "Camera") {
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error("Camera unavailable; use your device settings");
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        stream.getTracks().forEach((t) => t.stop());
        setStatus((s) => ({ ...s, [kind]: "Allowed · camera test ended" }));
      }
      if (kind === "Location") {
        if (!navigator.geolocation) throw new Error("Location unavailable");
        navigator.geolocation.getCurrentPosition(
          () => setStatus((s) => ({ ...s, [kind]: "Allowed · location not stored" })),
          () => setStatus((s) => ({ ...s, [kind]: "Denied or unavailable" })),
        );
      }
      if (kind === "Photos") photo.current?.click();
    } catch (e) {
      setStatus((s) => ({
        ...s,
        [kind]: e instanceof Error ? e.message : "Permission unavailable",
      }));
    }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-white/70">
        Access is requested only when you choose a button. Revoke permissions in your browser or
        device settings. Photos uses a file picker, not full-library access. Notifications here are
        permission only; they do not enable background push.
      </p>
      {["Notifications", "Camera", "Photos", "Location"].map((kind) => (
        <div
          key={kind}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-white/10 p-3"
        >
          <div>
            <p className="font-medium text-white">{kind}</p>
            <p role="status" className="text-xs text-white/60">
              {status[kind] ?? "Not requested"}
            </p>
          </div>
          <Button variant="outline" onClick={() => void request(kind)}>
            Allow {kind.toLowerCase()}
          </Button>
        </div>
      ))}
      <input
        ref={photo}
        type="file"
        accept="image/*"
        aria-label="Choose a photo for permission test"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length)
            setStatus((s) => ({ ...s, Photos: "Selected photo only · not uploaded" }));
          e.target.value = "";
        }}
      />
    </div>
  );
}
