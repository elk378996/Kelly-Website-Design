import Link from "next/link";
import { getGate } from "@/lib/auth";

const links = [
  ["/lungs", "Lung function", "FEV1, FVC, clinic and home"],
  ["/history", "Health history", "Conditions, care team, labs"],
  ["/visit", "Visit summary", "A page to print or share"],
  ["/alerts", "Alerts", "Patterns worth a call"],
  ["/settings", "Settings", "Goals, import, export, reminders"],
];

export default async function MorePage() {
  const gate = await getGate();
  if (!gate.ok) return null;
  return (
    <main>
      <p className="eyebrow">{gate.viewer.clinicName}</p>
      <h1>More</h1>
      <div className="links">
        {links.map(([href, title, detail]) => (
          <Link key={href} href={href}>{title}<span className="muted">{detail}</span></Link>
        ))}
      </div>
    </main>
  );
}
