"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarCheck, CheckCircle, WarningCircle } from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";

interface InviteDetails {
  staffName: string;
  email?: string;
  roleTitle?: string;
  inviteStatus: "none" | "pending" | "accepted";
  businessName: string;
  businessSlug: string;
}

function AcceptInviteContent() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const token = params.token;

  const [details, setDetails] = React.useState<InviteDetails | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;

    async function loadInvite() {
      try {
        const data = await apiFetch<InviteDetails>(
          `/api/staff/invite/${token}`,
        );
        if (active) setDetails(data);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Invite link is invalid or expired.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadInvite();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleAccept(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/staff/invite/${token}/accept`, {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      toast.success("Invite accepted. Welcome to Deskflow.");
      router.replace("/dashboard");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not accept invite.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-12">
        <div className="h-72 w-full animate-pulse rounded-3xl bg-[#181818]" />
      </main>
    );
  }

  if (!details) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#000000] px-4 py-12 text-white">
        <Card className="flex max-w-md flex-col gap-4 p-8">
          <div className="flex items-center gap-2 text-white">
            <WarningCircle size={22} weight="bold" />
            <h1 className="heading-5">Invite unavailable</h1>
          </div>
          <p className="body-6 text-[#9B9B9B]">
            {error ?? "This invite link is invalid or has already been used."}
          </p>
          <Button asChild size="md">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </Card>
      </main>
    );
  }

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-6 px-4 py-12 text-white"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarCheck size={20} weight="bold" />
          <span className="title-3">{details.businessName}</span>
        </div>
        <Badge className="font-mono">{details.roleTitle ?? "Specialist"}</Badge>
      </div>

      <Card className="p-6">
        <form onSubmit={handleAccept} noValidate className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="heading-4 text-white">Accept team invite</h1>
            <p className="body-6 text-[#9B9B9B]">
              Welcome, {details.staffName}. Set a password for {details.email}{" "}
              to view your bookings.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="invite-pw" className="title-4 text-white">
              Create password
            </label>
            <Input
              id="invite-pw"
              type="password"
              placeholder="Minimum 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="invite-pw-confirm" className="title-4 text-white">
              Confirm password
            </label>
            <Input
              id="invite-pw-confirm"
              type="password"
              placeholder="Re enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="body-6 rounded-lg border border-[#313131] bg-[#131209] px-3 py-2 text-white"
            >
              {error}
            </p>
          )}

          <Button type="submit" size="md" disabled={submitting}>
            <CheckCircle size={16} weight="bold" />
            <span>{submitting ? "Activating..." : "Accept invite and sign in"}</span>
          </Button>
        </form>
      </Card>
    </main>
  );
}

export default function AcceptInvitePage() {
  return (
    <React.Suspense
      fallback={
        <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-12">
          <div className="h-72 w-full animate-pulse rounded-3xl bg-[#181818]" />
        </main>
      }
    >
      <AcceptInviteContent />
    </React.Suspense>
  );
}
