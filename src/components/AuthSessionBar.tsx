"use client";

import { signIn, signOut, useSession } from "next-auth/react";

export function AuthSessionBar() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return (
      <div className="rounded-full border border-black/10 bg-white/70 px-4 py-2 text-xs text-black/60">
        Checking session...
      </div>
    );
  }

  if (!session) {
    return (
      <button
        type="button"
        onClick={() => signIn("pinterest")}
        className="rounded-full border border-black/20 bg-white px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-black/80 transition hover:border-moss hover:text-moss"
      >
        Sign in with Pinterest
      </button>
    );
  }

  const userName = session.user?.name?.trim() || "Signed-in reviewer";

  return (
    <div className="flex items-center gap-3 rounded-full border border-black/10 bg-white px-4 py-2">
      <p className="max-w-[180px] truncate text-xs text-black/65">{userName}</p>
      <button
        type="button"
        onClick={() => signOut({ callbackUrl: "/" })}
        className="rounded-full border border-black/20 bg-[#fdf9f3] px-3 py-1 text-[11px] uppercase tracking-[0.12em] text-black/75 transition hover:border-ember hover:text-ember"
      >
        Sign out
      </button>
    </div>
  );
}
