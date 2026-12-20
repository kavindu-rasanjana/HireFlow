import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";

async function RootRedirect(): Promise<React.ReactNode> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (data?.claims) {
    redirect("/dashboard");
  }

  redirect("/auth/login");
  return null;
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050817]" />}>
      <RootRedirect />
    </Suspense>
  );
}
