"use client";

import { useEffect, useState } from "react";

export function PushToggle() {
  const [message, setMessage] = useState("");
  const [showInstallHint, setShowInstallHint] = useState(false);
  useEffect(() => {
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setShowInstallHint(ios && !standalone);
  }, []);

  async function enable() {
    setMessage("");
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setMessage("This browser can't deliver web push. In-app reminders on Today still work.");
      return;
    }
    const registration = await navigator.serviceWorker.register("/sw.js");
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setMessage("Notifications stay off. Today still lists what is due.");
      return;
    }
    const keyResponse = await fetch("/api/push/key");
    const key = (await keyResponse.json()) as { publicKey?: string };
    if (!key.publicKey) {
      setMessage("Push isn't available right now.");
      return;
    }
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: bytes(key.publicKey) as BufferSource,
    });
    const json = subscription.toJSON();
    await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
    });
    setMessage("Push is on for this device. Lock-screen text stays general.");
  }

  return (
    <div className="stack">
      {showInstallHint ? (
        <p className="fine">On iPhone, add Daybook to the Home Screen first (Share, then Add to Home Screen). Web push only works from the installed app.</p>
      ) : null}
      <button className="btn" type="button" onClick={() => void enable()}>Allow reminders on this device</button>
      {message ? <p className="fine">{message}</p> : null}
    </div>
  );
}

function bytes(value: string): Uint8Array {
  const padded = `${value}${"=".repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}
