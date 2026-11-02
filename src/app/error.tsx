"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl space-y-4 px-5 py-12">
      <h1 className="text-xl font-semibold">Er ging iets mis</h1>
      <p className="text-base/7">Probeer het zo nog eens. Blijft het misgaan, laat het ons weten.</p>
      <button type="button" onClick={reset} className="rounded-xl border border-current/30 px-4 py-3 font-semibold">
        Opnieuw proberen
      </button>
    </main>
  );
}
