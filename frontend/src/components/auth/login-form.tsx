"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CalendarCheck } from "@phosphor-icons/react";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface LoginFormProps {
  siteKey: string;
}

export function LoginForm({ siteKey }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [captchaToken, setCaptchaToken] = React.useState("");
  const [resetSignal, setResetSignal] = React.useState(0);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    fetch("/api/auth/profile", { credentials: "include" })
      .then((res) => {
        if (active && res.ok) {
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
    const trimmedEmail = email.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    if (!captchaToken) {
      setError("Complete the Cloudflare verification check.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          email: trimmedEmail,
          password,
          captchaToken,
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        message?: string | string[];
      };

      if (!response.ok) {
        const msg = Array.isArray(data.message)
          ? data.message[0]
          : data.message ?? "Sign in failed. Check your email and password.";
        setError(msg);
        setCaptchaToken("");
        setResetSignal((prev) => prev + 1);
        return;
      }

      toast.success("Signed in to Deskflow.");
      router.replace("/dashboard");
    } catch {
      setError("Unable to reach the server. Confirm the backend is running.");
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
              <h1 className="heading-4 text-white">Sign in to Deskflow</h1>
              <p className="body-6 text-[#9B9B9B]">
                Access your booking workspace and automation logs.
              </p>
            </div>

            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="login-email" className="title-4 text-white">
                  Work email
                </label>
                <Input
                  id="login-email"
                  type="email"
                  placeholder="elena@harbordental.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="login-password" className="title-4 text-white">
                  Password
                </label>
                <Input
                  id="login-password"
                  type="password"
                  placeholder="Your password"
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
                {submitting ? "Signing in..." : "Sign in"}
              </Button>
            </form>

            <p className="caption-2 text-center text-[#9B9B9B]">
              New to Deskflow?{" "}
              <Link
                href="/register"
                className="text-white underline-offset-4 hover:underline"
              >
                Create an account
              </Link>
            </p>
          </div>
        </Card>
      </div>
    </main>
  );
}
