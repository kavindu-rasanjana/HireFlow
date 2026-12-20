import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="dark relative min-h-svh bg-[#050817] text-slate-100">
      {/* Shared HireFlow dark atmospheric background */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        aria-hidden="true"
      >
        <div
          style={{ backgroundImage: "url('/images/hireflow-background.svg')" }}
          className="h-full w-full bg-cover bg-center bg-no-repeat"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#050817]/55 via-[#050817]/40 to-[#050817]/75" />
      </div>

      <main className="relative z-10 flex min-h-svh w-full items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
