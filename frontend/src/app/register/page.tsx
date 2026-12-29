import { Suspense } from "react";
import { RegisterForm } from "@/components/auth/register-form";

export default function RegisterPage() {
  const siteKey = process.env.CLOUDFLARE_SITE_KEY ?? "";
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#000000]" />}>
      <RegisterForm siteKey={siteKey} />
    </Suspense>
  );
}
