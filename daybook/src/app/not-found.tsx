import Link from "next/link";

export default function Missing() {
  return (
    <main>
      <h1>That page is not here</h1>
      <Link className="btn" href="/">Back to today</Link>
    </main>
  );
}
