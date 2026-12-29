"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { CalendarCheck, CheckCircle } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {validEmail,validPhone} from "@/lib/contact";
import { apiFetch } from "@/lib/api";
import type { Business } from "@/lib/types";

function PublicContactContent() {
  const params = useParams<{ businessSlug: string }>();
  const businessSlug = params.businessSlug;

  const [business, setBusiness] = React.useState<Business | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [submitted, setSubmitted] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;

    async function loadBusiness() {
      try {
        const biz = await apiFetch<Business>(
          `/api/businesses/slug/${businessSlug}`,
        );
        if (active) setBusiness(biz);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Business page not found.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadBusiness();
    return () => {
      active = false;
    };
  }, [businessSlug]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business) return;

    if (name.trim().length < 2) {
      setError("Enter your name.");
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setError("Enter either an email address or a phone number.");
      return;
    }

    if (email.trim() && !validEmail(email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (phone.trim() && !validPhone(phone)) {
      setError("Enter a valid phone number.");
      return;
    }
    setError(null);
    setSubmitting(true);

    try {
      await apiFetch("/api/leads", {
        method: "POST",
        body: JSON.stringify({
          businessId: business._id,
          name: name.trim(),
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          source: "website_form",
          message: message.trim() || undefined,
        }),
      });
      setSubmitted(true);
      toast.success("Inquiry sent.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send inquiry.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-12">
        <div className="h-80 w-full animate-pulse rounded-3xl bg-[#181818]" />
      </main>
    );
  }

  if (!business) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#000000] px-4 py-12 text-white">
        <Card className="flex max-w-md flex-col gap-4 p-8">
          <h1 className="heading-4 text-white">Business not found</h1>
          <p className="body-6 text-[#9B9B9B]">
            {error ?? "No business matches this link."}
          </p>
          <Button asChild size="md">
            <Link href="/">Back to Deskflow</Link>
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
          <span className="title-3">{business.name}</span>
        </div>
        <Button asChild variant="secondary" size="sm">
          <Link href={`/${business.slug}/book`}>Book directly</Link>
        </Button>
      </div>

      <Card className="p-6">
        {submitted ? (
          <div className="flex flex-col items-start gap-4">
            <div className="flex items-center gap-2 text-white">
              <CheckCircle size={22} weight="bold" />
              <h1 className="heading-5">Request received</h1>
            </div>
            <p className="body-6 text-[#9B9B9B]">
              {business.name} received your inquiry.
            </p>
            <Button asChild size="sm">
              <Link href={`/${business.slug}/book`}>Book an appointment</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="heading-4 text-white">Request a callback</h1>
              <p className="body-6 text-[#9B9B9B]">
                Enter an email address or phone number so the team can reply.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="lead-name" className="title-4 text-white">
                Your name
              </label>
              <Input
                id="lead-name" autoComplete="name" required maxLength={200}
                placeholder="Maya Patel"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="lead-email" className="title-4 text-white">
                Email address
              </label>
              <Input
                id="lead-email" autoComplete="email" maxLength={254}
                type="email"
                placeholder="maya@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="lead-phone" className="title-4 text-white">
                Phone number
              </label>
              <Input
                id="lead-phone" type="tel" autoComplete="tel" maxLength={32}
                placeholder="+1 555 019 4821"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="lead-msg" className="title-4 text-white">
                How can we help?
              </label>
              <Input
                id="lead-msg" maxLength={2000}
                placeholder="Looking for a quote next week"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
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
              {submitting ? "Sending..." : "Send request"}
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}

export default function PublicContactPage() {
  return (
    <React.Suspense
      fallback={
        <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-4 py-12">
          <div className="h-80 w-full animate-pulse rounded-3xl bg-[#181818]" />
        </main>
      }
    >
      <PublicContactContent />
    </React.Suspense>
  );
}
