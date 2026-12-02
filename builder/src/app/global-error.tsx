"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-NG">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 32 }}>
        <h1>Xdosdev hit a problem</h1>
        <p>Please try again. If it keeps happening, contact support.</p>
        {error.digest && <p style={{ opacity: 0.7, fontSize: 12 }}>Reference: {error.digest}</p>}
        <button onClick={reset} style={{ marginTop: 12, padding: "8px 16px" }}>
          Try again
        </button>
      </body>
    </html>
  );
}
