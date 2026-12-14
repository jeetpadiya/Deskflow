import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  const siteKey = process.env.CLOUDFLARE_SITE_KEY ?? "";
  return <LoginForm siteKey={siteKey} />;
}
