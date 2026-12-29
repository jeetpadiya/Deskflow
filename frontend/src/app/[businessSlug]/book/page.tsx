"use client";

import { businessDate, visitTime } from "@/lib/business-time";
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

import {DepositCheckout,type BookingResult,type Hold} from "@/components/booking/deposit-checkout";
import {useAvailability} from "@/components/booking/use-availability";
import {validEmail,validPhone} from "@/lib/contact";

function PublicBookingContent() {
  const params = useParams<{ businessSlug: string }>();
  const businessSlug = params.businessSlug;

  const [business, setBusiness] = React.useState<Business | null>(null);
  const [services, setServices] = React.useState<ServiceItem[]>([]);
  const [staffList, setStaffList] = React.useState<StaffItem[]>([]);
  const [selectedServiceId, setSelectedServiceId] = React.useState("");
  const [selectedStaffId, setSelectedStaffId] = React.useState("");
  const [todayStr, setTodayStr] = React.useState("");
  const [dateStr, setDateStr] = React.useState(todayStr);
  const [hold,setHold]=React.useState<Hold>();
  const [customerName, setCustomerName] = React.useState("");
  const [customerEmail, setCustomerEmail] = React.useState("");
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [notes, setNotes] = React.useState("");

  const [loadingPage, setLoadingPage] = React.useState(true);

  const [submitting, setSubmitting] = React.useState(false);
  const [confirmedTime, setConfirmedTime] = React.useState("");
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
        const today = businessDate(biz.timezone);
        setTodayStr(today);
        setDateStr(today);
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

  const selectedService = services.find(item=>item._id===selectedServiceId);
  const {slots,loadingSlots,slotError,selectedSlot,setSelectedSlot,refresh}=useAvailability(
    hold || confirmedToken ? undefined : business?._id,selectedServiceId,dateStr >= todayStr ? dateStr : "",effectiveStaffId,
  );

  const confirm=React.useCallback((token:string,start:string)=>{
    setHold(undefined);
    setConfirmedTime(start);
    setConfirmedToken(token);
    toast.success("Appointment confirmed.");
  },[]);

  async function handleBook(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business || submitting || hold || loadingSlots || !dateStr || !selectedServiceId || !selectedSlot) return;

    if (customerName.trim().length < 2) {
      setError("Enter your full name.");
      return;
    }
    if (!validEmail(customerEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!validPhone(customerPhone)) {
      setError("Enter a valid phone number.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const created = await apiFetch<BookingResult>(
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

      if (created.paymentRequired) {
        setHold(created);
      } else if(created.status==="confirmed" && created.manageToken){
        confirm(created.manageToken,created.startTime);
      } else {
        setError("We could not confirm your booking. Check with the business before trying again.");
      }
    } catch (err) {
      refresh();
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
          <h1 className="heading-4 text-white">Booking page unavailable</h1>
          <Button onClick={()=>window.location.reload()}>Try again</Button>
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

      {hold ? <DepositCheckout hold={hold} timezone={business.timezone}
        prefill={{name:customerName.trim(),email:customerEmail.trim(),contact:customerPhone.trim()}}
        onConfirmed={confirm} onReleased={()=>{setHold(undefined);refresh();}} /> : confirmedToken ? (
        <Card className="flex flex-col items-start gap-4 p-8">
          <div className="flex items-center gap-2 text-white">
            <CheckCircle size={24} weight="bold" />
            <h2 className="heading-4">Appointment confirmed</h2>
          </div>
          <p className="body-3 text-[#9B9B9B]">
            We booked your slot for{" "}
            <span className="font-mono text-white">
              {visitTime(confirmedTime, business.timezone)}
            </span>
            . Save the management link below to make changes later.
          </p>
          <div className="flex flex-wrap gap-3">

              <Button asChild size="sm">
                <Link prefetch={false} href={`/manage/${confirmedToken}`}>
                  Reschedule or cancel
                </Link>
              </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setConfirmedToken(null);
                refresh();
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
                      aria-pressed={active} disabled={submitting} onClick={() => setSelectedServiceId(svc._id)}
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
              <fieldset className="flex min-w-0 flex-col gap-4" disabled={submitting}>
              {eligibleStaff.length > 0 && (
                <div className="flex flex-col gap-2">
                  <span className="caption-3 text-[#9B9B9B]">
                    Choose specialist
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={!effectiveStaffId} onClick={() => setSelectedStaffId("")}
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
                        aria-pressed={effectiveStaffId===member._id} onClick={() => setSelectedStaffId(member._id)}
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

                {!dateStr || dateStr < todayStr ? <p role="status" className="body-6">Choose today or a later date.</p> : slotError ? <div role="alert">{slotError} <Button size="sm" type="button" onClick={refresh}>Try again</Button></div> : loadingSlots ? (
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
                        { hour: "2-digit", minute: "2-digit", timeZone: business.timezone, timeZoneName: "short" },
                      );
                      return (
                        <button
                          key={slot.startTime}
                          type="button"
                          aria-pressed={active} onClick={() => setSelectedSlot(slot.startTime)}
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
                    id="cust-name" autoComplete="name" required maxLength={200}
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
                    id="cust-phone" type="tel" autoComplete="tel" maxLength={32} required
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
                  id="cust-email" autoComplete="email" maxLength={254} required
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
                  id="cust-notes" maxLength={2000}
                  placeholder="Any helpful context for your visit"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              {selectedSlot && <div className="flex flex-col gap-2 rounded-lg bg-[#1F1F1F] p-4" aria-live="polite">
                <span className="title-4">{selectedService?.name} · ₹{selectedService?.price}</span>
                <span className="body-6">{visitTime(selectedSlot,business.timezone)}</span>
                {Boolean(selectedService?.depositAmount) && <span className="body-6 text-[#9B9B9B]">Pay ₹{selectedService?.depositAmount} now to confirm. Cancel at least {business.cancellationWindowHours ?? 12} hours before your visit for a refund.</span>}
              </div>}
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
                disabled={loadingSlots || !dateStr || !selectedSlot || submitting}
              >
                {submitting ? "Reserving…" : selectedService?.depositAmount ? "Reserve slot and review deposit" : "Confirm booking"}
              </Button>
              </fieldset>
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
