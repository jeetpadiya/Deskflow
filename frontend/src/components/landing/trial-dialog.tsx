"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

interface TrialDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TrialDialog({ open, onOpenChange }: TrialDialogProps) {
  const router = useRouter();
  const [businessName, setBusinessName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = businessName.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setError("Enter your business name with at least 2 characters.");
      return;
    }

    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);
    if (!emailValid) {
      setError("Enter a valid work email address.");
      return;
    }

    setError(null);
    setSubmitting(true);
    const params = new URLSearchParams({
      businessName: trimmedName,
      email: trimmedEmail,
    });
    onOpenChange(false);
    setBusinessName("");
    setEmail("");
    setSubmitting(false);
    router.push(`/register?${params.toString()}`);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 pr-8">
            <DialogTitle>Start your 14 day free trial</DialogTitle>
            <DialogDescription>
              Create your booking page and connect your first n8n workflow in
              under five minutes. No card required.
            </DialogDescription>
          </div>

          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label htmlFor="trial-business" className="title-4 text-white">
                Business name
              </label>
              <Input
                id="trial-business"
                type="text"
                placeholder="Harbor Dental Studio"
                value={businessName}
                onChange={(event) => {
                  setBusinessName(event.target.value);
                  if (error) setError(null);
                }}
                aria-invalid={error !== null}
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="trial-email" className="title-4 text-white">
                Work email
              </label>
              <Input
                id="trial-email"
                type="email"
                placeholder="owner@harbordental.com"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (error) setError(null);
                }}
                aria-invalid={error !== null}
              />
            </div>

            {error && (
              <p role="alert" className="body-6 text-white rounded-lg border border-[#313131] bg-[#131209] px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="md" disabled={submitting}>
                {submitting ? "Creating workspace..." : "Start free trial"}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
