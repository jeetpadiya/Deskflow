"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

export default function ProfileRedirectPage() {
  const router = useRouter();

  React.useEffect(() => {
    router.replace("/settings");
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#000000] px-4 text-white">
      <div className="h-8 w-40 animate-pulse rounded-lg bg-[#181818]" />
    </main>
  );
}
