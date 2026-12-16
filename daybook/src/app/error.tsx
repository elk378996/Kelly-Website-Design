"use client";

export default function ErrorScreen({ reset }: { error: Error; reset: () => void }) {
  return (
    <main>
      <h1>Something went wrong</h1>
      <p>This screen could not be loaded. Nothing new was saved.</p>
      <button className="btn" type="button" onClick={() => reset()}>Try again</button>
    </main>
  );
}
