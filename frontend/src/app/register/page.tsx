import { RegisterForm } from "@/components/auth/register-form";

export default function RegisterPage() {
  const siteKey = process.env.CLOUDFLARE_SITE_KEY ?? "";
  return <RegisterForm siteKey={siteKey} />;
}
