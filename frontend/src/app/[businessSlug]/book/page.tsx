"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarBlank,
  CalendarCheck,
  CheckCircle,
  Clock,
  Globe,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import type { Business, ServiceItem, StaffItem } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SlotItem {
  startTime: string;
  endTime: string;
}

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface CreateBookingResponse {
  manageToken?: string;
  paymentRequired?: boolean;
  appointment?: {
    _id: string;
  };
  razorpay?: {
    keyId: string;
    orderId: string;
    amount: number;
    currency: string;
    businessName: string;
    serviceName: string;
  };
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function ensureRazorpayLoaded(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.remove();
    }

    const timer = window.setTimeout(() => resolve(false), 10000);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => {
      window.clearTimeout(timer);
      resolve(Boolean(window.Razorpay));
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

function PublicBookingContent() {
  const params = useParams<{ businessSlug: string }>();
  const businessSlug = params.businessSlug;

  const [business, setBusiness] = React.useState<Business | null>(null);
  const [services, setServices] = React.useState<ServiceItem[]>([]);
  const [staffList, setStaffList] = React.useState<StaffItem[]>([]);
  const [selectedServiceId, setSelectedServiceId] = React.useState("");
  const [selectedStaffId, setSelectedStaffId] = React.useState("");
  const todayStr = React.useMemo(
    () => new Date().toISOString().slice(0, 10),
    [],
  );
  const [dateStr, setDateStr] = React.useState(todayStr);
  const [slots, setSlots] = React.useState<SlotItem[]>([]);
  const [selectedSlot, setSelectedSlot] = React.useState("");
  const [refreshTick, setRefreshTick] = React.useState(0);

  const [customerName, setCustomerName] = React.useState("");
  const [customerEmail, setCustomerEmail] = React.useState("");
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const [loadingPage, setLoadingPage] = React.useState(true);
  const [loadingSlots, setLoadingSlots] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [confirmedToken, setConfirmedToken] = React.useState<string | null>(
    null,
  );
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;

    async function loadBusiness() {
      try {
        const biz = await apiFetch<Business>(
          `/api/businesses/slug/${businessSlug}`,
        );
        const [svcList, staffData] = await Promise.all([
          apiFetch<ServiceItem[]>(`/api/services?businessId=${biz._id}`),
          apiFetch<StaffItem[]>(`/api/staff?businessId=${biz._id}`),
        ]);
        if (!active) return;
        setBusiness(biz);
        setServices(svcList);
        setStaffList(staffData);
        if (svcList[0]) {
          setSelectedServiceId(svcList[0]._id);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Business page not found.",
          );
        }
      } finally {
        if (active) setLoadingPage(false);
      }
    }

    void loadBusiness();
    return () => {
      active = false;
    };
  }, [businessSlug]);

  const eligibleStaff = React.useMemo(
    () =>
      staffList.filter(
        (member) =>
          (member.serviceIds?.length ?? 0) === 0 ||
          member.serviceIds.includes(selectedServiceId),
      ),
    [staffList, selectedServiceId],
  );

  const effectiveStaffId = eligibleStaff.some(
    (member) => member._id === selectedStaffId,
  )
    ? selectedStaffId
    : "";

  React.useEffect(() => {
    if (!business || !selectedServiceId || !dateStr) return;
    let active = true;

    async function loadAvailability() {
      setLoadingSlots(true);
      try {
        const staffQuery = effectiveStaffId ? `&staffId=${effectiveStaffId}` : "";
        const openSlots = await apiFetch<SlotItem[]>(
          `/api/appointments/availability?businessId=${business!._id}&serviceId=${selectedServiceId}&date=${dateStr}${staffQuery}`,
        );
        if (!active) return;
        setSlots(openSlots);
        setSelectedSlot(openSlots[0]?.startTime ?? "");
      } catch {
        if (active) setSlots([]);
      } finally {
        if (active) setLoadingSlots(false);
      }
    }

    void loadAvailability();
    return () => {
      active = false;
    };
  }, [business, selectedServiceId, effectiveStaffId, dateStr, refreshTick]);

  async function handleBook(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business || !selectedServiceId || !selectedSlot) return;

    if (customerName.trim().length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    if (customerPhone.trim().length < 6) {
      setError("Enter a valid phone number.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const created = await apiFetch<CreateBookingResponse>(
        "/api/appointments",
        {
          method: "POST",
          body: JSON.stringify({
            businessId: business._id,
            serviceId: selectedServiceId,
            staffId: effectiveStaffId || undefined,
            customerName: customerName.trim(),
            customerEmail: customerEmail.trim(),
            customerPhone: customerPhone.trim(),
            startTime: selectedSlot,
            notes: notes.trim() || undefined,
          }),
        },
      );

      if (created.paymentRequired && created.razorpay && created.appointment) {
        const loaded = await ensureRazorpayLoaded();
        if (!loaded || !window.Razorpay) {
          setError(
            "Unable to load Razorpay Checkout. Check your network or disable ad blockers for checkout.razorpay.com.",
          );
          return;
        }

        const rzp = new window.Razorpay({
          key: created.razorpay.keyId,
          amount: created.razorpay.amount,
          currency: created.razorpay.currency,
          name: created.razorpay.businessName,
          description: `Deposit for ${created.razorpay.serviceName}`,
          order_id: created.razorpay.orderId,
          prefill: {
            name: customerName.trim(),
            email: customerEmail.trim(),
            contact: customerPhone.trim(),
          },
          handler: async (response: RazorpaySuccessResponse) => {
            try {
              await apiFetch("/api/appointments/verify-payment", {
                method: "POST",
                body: JSON.stringify({
                  appointmentId: created.appointment!._id,
                  razorpayOrderId: response.razorpay_order_id,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature,
                }),
              });
              setConfirmedToken(created.manageToken ?? "confirmed");
              setRefreshTick((t) => t + 1);
              toast.success("Deposit paid and appointment confirmed.");
            } catch (verifyErr) {
              setError(
                verifyErr instanceof Error
                  ? verifyErr.message
                  : "Payment verification failed.",
              );
            }
          },
          theme: {
            color: "#181818",
          },
        });
        rzp.open();
        return;
      }

      setConfirmedToken(created.manageToken ?? "confirmed");
      setRefreshTick((t) => t + 1);
      toast.success("Appointment confirmed.");
    } catch (err) {
      setRefreshTick((t) => t + 1);
      setError(
        err instanceof Error ? err.message : "Could not complete booking.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingPage) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[960px] flex-col gap-6 px-4 py-12 text-white">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-[#181818]" />
        <div className="h-80 w-full animate-pulse rounded-3xl bg-[#181818]" />
      </main>
    );
  }

  if (!business) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#000000] px-4 py-12 text-white">
        <Card className="flex max-w-md flex-col gap-4 p-8">
          <h1 className="heading-4 text-white">Booking page not found</h1>
          <p className="body-6 text-[#9B9B9B]">
            {error ?? "No business matches this booking URL."}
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
      className="mx-auto flex min-h-screen w-full max-w-[960px] flex-col gap-8 px-4 py-12 text-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <CalendarCheck size={20} weight="bold" />
            <h1 className="heading-4 text-white">{business.name}</h1>
          </div>
          <p className="body-6 text-[#9B9B9B]">
            Choose a service and open time slot to confirm your visit.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Badge>
            <Globe size={14} weight="bold" />
            <span className="font-mono">{business.timezone}</span>
          </Badge>
          <Button asChild variant="secondary" size="sm">
            <Link href={`/${business.slug}/contact`}>Ask a question</Link>
          </Button>
        </div>
      </div>

      {confirmedToken ? (
        <Card className="flex flex-col items-start gap-4 p-8">
          <div className="flex items-center gap-2 text-white">
            <CheckCircle size={24} weight="bold" />
            <h2 className="heading-4">Appointment confirmed</h2>
          </div>
          <p className="body-3 text-[#9B9B9B]">
            We booked your slot for{" "}
            <span className="font-mono text-white">
              {new Date(selectedSlot).toLocaleString()}
            </span>
            . A confirmation message will arrive shortly.
          </p>
          <div className="flex flex-wrap gap-3">
            {confirmedToken !== "confirmed" && (
              <Button asChild size="sm">
                <Link href={`/manage/${confirmedToken}`}>
                  Reschedule or cancel
                </Link>
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setConfirmedToken(null);
                setCustomerName("");
                setCustomerEmail("");
                setCustomerPhone("");
                setNotes("");
              }}
            >
              Book another visit
            </Button>
          </div>
        </Card>
      ) : services.length === 0 ? (
        <Card className="p-8 text-center">
          <h2 className="heading-5 text-white">No services available yet</h2>
          <p className="body-6 mt-2 text-[#9B9B9B]">
            The business owner has not published bookable services yet.
          </p>
        </Card>
      ) : (
        <Card className="p-6">
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Service selector */}
            <div className="flex flex-col gap-3 lg:col-span-5">
              <span className="caption-3 text-[#9B9B9B]">1. Select service</span>
              <div className="flex flex-col gap-2">
                {services.map((svc) => {
                  const active = svc._id === selectedServiceId;
                  return (
                    <button
                      key={svc._id}
                      type="button"
                      onClick={() => setSelectedServiceId(svc._id)}
                      className={cn(
                        "flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors duration-300 cursor-pointer",
                        active
                          ? "border-white bg-[#272727]"
                          : "border-[#313131] bg-[#1F1F1F] hover:bg-[#272727]",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="title-4 text-white">{svc.name}</span>
                        <span className="caption-3 font-mono text-white">
                          ₹{svc.price}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[#9B9B9B]">
                        <Clock size={14} weight="bold" />
                        <span className="caption-5 font-mono">
                          {svc.durationMinutes} min
                          {(svc.depositAmount ?? 0) > 0
                            ? ` · ₹${svc.depositAmount} deposit`
                            : ""}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Date + Slot + Details */}
            <form
              onSubmit={handleBook}
              noValidate
              className="flex flex-col gap-4 lg:col-span-7"
            >
              {eligibleStaff.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="caption-3 text-[#9B9B9B]">
                    Choose specialist
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedStaffId("")}
                      className={cn(
                        "caption-4 rounded-lg border px-3 py-2 transition-colors duration-300 cursor-pointer",
                        effectiveStaffId === ""
                          ? "border-white bg-white text-black"
                          : "border-[#313131] bg-[#1F1F1F] text-white hover:bg-[#272727]",
                      )}
                    >
                      Any available
                    </button>
                    {eligibleStaff.map((member) => (
                      <button
                        key={member._id}
                        type="button"
                        onClick={() => setSelectedStaffId(member._id)}
                        className={cn(
                          "caption-4 rounded-lg border px-3 py-2 transition-colors duration-300 cursor-pointer",
                          effectiveStaffId === member._id
                            ? "border-white bg-white text-black"
                            : "border-[#313131] bg-[#1F1F1F] text-white hover:bg-[#272727]",
                        )}
                      >
                        {member.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <label htmlFor="book-date" className="caption-3 text-[#9B9B9B]">
                  2. Choose date
                </label>
                <Input
                  id="book-date"
                  type="date"
                  min={todayStr}
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 text-[#9B9B9B]">
                  <CalendarBlank size={14} weight="bold" />
                  <span className="caption-3">3. Available slots</span>
                </div>

                {loadingSlots ? (
                  <div className="grid grid-cols-3 gap-2">
                    <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
                    <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
                    <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
                  </div>
                ) : slots.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4 text-center">
                    <p className="body-6 text-[#9B9B9B]">
                      No open slots left on this date.
                    </p>
                    <Button
                      type="button"
                      size="xsm"
                      variant="secondary"
                      onClick={() => {
                        const base = new Date(`${dateStr}T00:00:00.000Z`);
                        base.setUTCDate(base.getUTCDate() + 1);
                        setDateStr(base.toISOString().slice(0, 10));
                      }}
                    >
                      Check next day
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {slots.map((slot) => {
                      const active = slot.startTime === selectedSlot;
                      const label = new Date(slot.startTime).toLocaleTimeString(
                        [],
                        { hour: "2-digit", minute: "2-digit", timeZone: "UTC" },
                      );
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          onClick={() => setSelectedSlot(slot.startTime)}
                          className={cn(
                            "caption-1 font-mono rounded-lg border px-3 py-2 transition-colors duration-300 cursor-pointer",
                            active
                              ? "border-white bg-white text-black"
                              : "border-[#313131] bg-[#1F1F1F] text-white hover:bg-[#272727]",
                          )}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label htmlFor="cust-name" className="title-4 text-white">
                    Your name
                  </label>
                  <Input
                    id="cust-name"
                    placeholder="Maya Patel"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label htmlFor="cust-phone" className="title-4 text-white">
                    Phone number
                  </label>
                  <Input
                    id="cust-phone"
                    placeholder="+1 555 019 4821"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="cust-email" className="title-4 text-white">
                  Email address
                </label>
                <Input
                  id="cust-email"
                  type="email"
                  placeholder="maya@example.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="cust-notes" className="title-4 text-white">
                  Notes (optional)
                </label>
                <Input
                  id="cust-notes"
                  placeholder="Any helpful context for your visit"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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

              <Button
                type="submit"
                size="md"
                disabled={!selectedSlot || submitting}
              >
                {submitting ? "Confirming..." : "Confirm booking"}
              </Button>
            </form>
          </div>
        </Card>
      )}
    </main>
  );
}

export default function PublicBookingPage() {
  return (
    <React.Suspense
      fallback={
        <main className="mx-auto flex min-h-screen w-full max-w-[960px] flex-col gap-6 px-4 py-12">
          <div className="h-10 w-64 animate-pulse rounded-lg bg-[#181818]" />
          <div className="h-80 w-full animate-pulse rounded-3xl bg-[#181818]" />
        </main>
      }
    >
      <PublicBookingContent />
    </React.Suspense>
  );
}
