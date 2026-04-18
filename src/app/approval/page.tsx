import { ApprovalQueue } from "@/components/ApprovalQueue";

export default function ApprovalPage() {
  return (
    <main className="min-h-screen px-6 py-10 md:px-10">
      <div className="mx-auto max-w-6xl">
        <section className="rounded-[32px] border border-black/10 bg-white/80 p-8 shadow-card">
          <p className="text-sm uppercase tracking-[0.28em] text-moss">
            Human in the loop
          </p>
          <h1 className="mt-4 font-display text-4xl">Approval dashboard</h1>
          <p className="mt-6 max-w-3xl leading-8 text-black/70">
            Review generated drafts, approve or reject with one click, and
            publish approved pins through the guarded API flow. This keeps the
            publish decision explicitly human-controlled for compliance and
            quality. Use the session control in the top-right to sign in with
            Pinterest when reviewer authentication is enabled.
          </p>
        </section>
        <ApprovalQueue />
      </div>
    </main>
  );
}
