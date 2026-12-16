import type { Metadata, Viewport } from "next";
import { claimRecord } from "./actions";
import { TabBar } from "@/components/tab-bar";
import { getGate } from "@/lib/auth";
import "./globals.css";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Daybook",
  description: "A private day-to-day record for cystic fibrosis care.",
  applicationName: "Daybook",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Daybook" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f3f5f8",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const gate = await getGate();
  return (
    <html lang="en">
      <body>
        <div className="frame">
          {gate.ok ? (
            <>
              <div className="scroll">
                {gate.hasSample ? (
                  <p className="banner sample">Sample data is on this record. It is labeled Sample and can be removed in Settings.</p>
                ) : null}
                {children}
              </div>
              <TabBar />
            </>
          ) : (
            <main className="gate scroll">
              <p className="eyebrow">Daybook</p>
              <h1>{gate.state === "claim" ? "This is your private record." : "Daybook is private."}</h1>
              <p>{gate.message}</p>
              {gate.state === "claim" ? (
                <form action={claimRecord}>
                  <p><strong>{gate.name || "Signed-in account"}</strong><br />{gate.email}</p>
                  <button className="btn primary" type="submit">This is my private record</button>
                </form>
              ) : null}
              <p className="fine">Daybook records what you enter. It is not medical advice. Contact your CF team about symptoms, medicines, and lung numbers.</p>
            </main>
          )}
        </div>
      </body>
    </html>
  );
}
