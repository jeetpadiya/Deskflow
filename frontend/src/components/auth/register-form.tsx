"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";
import { ArrowLeft, CalendarCheck } from "@phosphor-icons/react";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface RegisterFormProps {
  siteKey: string;
}

export function RegisterForm({ siteKey }: RegisterFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [name, setName] = React.useState("");
  const [businessName, setBusinessName] = React.useState(
    () => searchParams.get("businessName") ?? "",
  );
  const [email, setEmail] = React.useState(
    () => searchParams.get("email") ?? "",
  );
  const [password, setPassword] = React.useState("");
  const [captchaToken, setCaptchaToken] = React.useState("");
  const [resetSignal, setResetSignal] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    apiFetch("/api/auth/profile")
      .then(() => {
        if (active) {
          router.replace("/dashboard");
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [router]);

  const handleVerify = React.useCallback((token: string) => {
    setCaptchaToken(token);
    setError(null);
  }, []);

  const handleExpire = React.useCallback(() => {
    setCaptchaToken("");
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedBusiness = businessName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (trimmedBusiness.length < 2) {
      setError("Enter your business name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (!captchaToken) {
      setError("Complete the Cloudflare verification check.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({
          name: trimmedName,
          businessName: trimmedBusiness,
          email: trimmedEmail,
          password,
          captchaToken,
        }),
      });

      toast.success("Account created. Welcome to Deskflow.");
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete authentication.");
      setCaptchaToken("");
      setResetSignal((prev) => prev + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-[#000000] px-4 py-12 text-white"
    >
      <div className="flex w-full max-w-md flex-col gap-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="title-4 inline-flex items-center gap-2 rounded-lg px-2 py-1 text-[#9B9B9B] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <ArrowLeft size={16} weight="bold" />
            <span>Back to home</span>
          </Link>
          <div className="flex items-center gap-2 text-white">
            <CalendarCheck size={18} weight="bold" />
            <span className="title-4">Deskflow</span>
          </div>
        </div>

        <Card className="p-6">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <h1 className="heading-4 text-white">Create your account</h1>
              <p className="body-6 text-[#9B9B9B]">
                Set up your business workspace with cookie based security.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="register-name" className="title-4 text-white">
                  Full name
                </label>
                <Input
                  id="register-name" required autoComplete="name" maxLength={200}
                  type="text"
                  placeholder="Elena Morales"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="register-business" className="title-4 text-white">
                  Business name
                </label>
                <Input
                  id="register-business" required autoComplete="organization" maxLength={200}
                  type="text"
                  placeholder="Harbor Dental Studio"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="register-email" className="title-4 text-white">
                  Work email
                </label>
                <Input
                  id="register-email"
                  type="email" autoComplete="email" required
                  placeholder="elena@harbordental.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="register-password" className="title-4 text-white">
                  Password
                </label>
                <Input
                  id="register-password"
                  type="password" maxLength={128} required autoComplete="new-password"
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <TurnstileWidget
                siteKey={siteKey}
                resetSignal={resetSignal}
                onVerify={handleVerify}
                onExpire={handleExpire}
              />

              {error && (
                <p
                  role="alert"
                  className="body-6 rounded-lg border border-[#313131] bg-[#131209] px-3 py-2 text-white"
                >
                  {error}
                </p>
              )}

              <Button type="submit" size="md" className="w-full" disabled={submitting}>
                {submitting ? "Creating account..." : "Create account"}
              </Button>
            </form>

            <p className="caption-2 text-center text-[#9B9B9B]">
              Already have an account?{" "}
              <Link
                href="/login"
                className="text-white underline-offset-4 hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </Card>
      </div>
    </main>
  );
}
