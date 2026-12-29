"use client";

import { businessDate, visitTime } from "@/lib/business-time";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarBlank,
  CalendarCheck,
  Clock,
  WarningCircle,
  XCircle,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import type { AppointmentItem } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ManagedAppointment {
  _id: string;
  businessId: {
    _id: string;
    name: string;
    slug: string;
    timezone: string;
    cancellationWindowHours?: number;
  };
  serviceId: {
    _id: string;
    name: string;
    durationMinutes: number;
    bufferMinutes: number;
    price: number;
  } | null;
  staffId?: {
    _id: string;
    name: string;
    roleTitle?: string;
  };
  customerName: string;
  customerEmail: string;
  startTime: string;
  endTime: string;
  status: string;
  paymentStatus?: AppointmentItem["paymentStatus"];
  depositAmount?: number;
}

import { useAvailability } from "@/components/booking/use-availability";

function ManageBookingContent() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [now, setNow] = React.useState(0);
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const [todayStr, setTodayStr] = React.useState("");

  const [appointment, setAppointment] =
    React.useState<ManagedAppointment | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [dateStr, setDateStr] = React.useState(todayStr);
  const {slots,loadingSlots,slotError,selectedSlot,setSelectedSlot,refresh}=useAvailability(
    rescheduleOpen ? appointment?.businessId._id : undefined,appointment?.serviceId?._id,dateStr >= todayStr ? dateStr : "",appointment?.staffId?._id,
  );
  const [saving, setSaving] = React.useState(false);

  React.useEffect(() => {
    let active = true;

    async function load() {
      try {
        const data = await apiFetch<ManagedAppointment>(
          `/api/appointments/manage/${token}`,
        );
        if (active) {
          setAppointment(data);
          setNow(Date.now());
          const today = businessDate(data.businessId.timezone);
          setTodayStr(today);
          setDateStr(today);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Booking management link not found.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleReschedule() {
    if (loadingSlots || !dateStr || !selectedSlot) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await apiFetch<ManagedAppointment>(
        `/api/appointments/manage/${token}/reschedule`,
        {
          method: "PATCH",
          body: JSON.stringify({ startTime: selectedSlot }),
        },
      );
      setAppointment(updated);
      setRescheduleOpen(false);
      toast.success("Appointment rescheduled.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not reschedule booking.",
      );
      refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel() {
    setSaving(true);
    setError(null);
    try {
      const updated = await apiFetch<ManagedAppointment>(
        `/api/appointments/manage/${token}/cancel`,
        { method: "PATCH" },
      );
      setAppointment(updated);
      setRescheduleOpen(false);
      toast.success(
        updated.paymentStatus === "refunded"
          ? "Appointment cancelled and deposit refunded."
          : "Appointment cancelled.",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not cancel booking.",
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-12">
        <div className="h-72 w-full animate-pulse rounded-3xl bg-[#181818]" />
      </main>
    );
  }

  if (!appointment) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#000000] px-4 py-12 text-white">
        <Card className="flex max-w-md flex-col gap-4 p-8">
          <div className="flex items-center gap-2 text-white">
            <WarningCircle size={22} weight="bold" />
            <h1 className="heading-5">Link unavailable</h1>
          </div>
          <p className="body-6 text-[#9B9B9B]">
            {error ?? "This booking link is invalid or expired."}
          </p>
          <Button asChild size="md">
            <Link href="/">Back to Deskflow</Link>
          </Button>
        </Card>
      </main>
    );
  }

  const remaining = new Date(appointment.startTime).getTime() - now;
  const canMove = appointment.status === "confirmed" && !!appointment.serviceId &&
    remaining >= (appointment.businessId.cancellationWindowHours ?? 12) * 3_600_000;
  const isClosed = remaining <= 0 ||
    appointment.status === "cancelled" || appointment.status === "completed" || appointment.status === "no_show";

  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center gap-6 px-4 py-12 text-white"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarCheck size={20} weight="bold" />
          <span className="title-3">{appointment.businessId.name}</span>
        </div>
        <Badge className="font-mono">{appointment.status}</Badge>
      </div>

      <Card className="p-6">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h1 className="heading-4 text-white">Manage your booking</h1>
            <p className="body-6 text-[#9B9B9B]">
              Booked for {appointment.customerName} ({appointment.customerEmail})
            </p>
          </div>

          <div className="grid gap-3 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="title-3 text-white">
                {appointment.serviceId?.name ?? "Appointment"}
              </span>
              <span className="title-4 font-mono text-white">
                {appointment.serviceId && `₹${appointment.serviceId.price}`}
              </span>
            </div>

            {appointment.paymentStatus &&
              appointment.paymentStatus !== "none" && (
                <div className="flex items-center gap-2">
                  <Badge className="font-mono">
                    Deposit ₹{appointment.depositAmount ?? 0} ·{" "}
                    {appointment.paymentStatus}
                  </Badge>
                </div>
              )}

            <div className="flex items-center gap-2 text-[#9B9B9B]">
              <Clock size={14} weight="bold" />
              <span className="caption-2 font-mono">
                {visitTime(appointment.startTime, appointment.businessId.timezone)}
                {appointment.serviceId && ` (${appointment.serviceId.durationMinutes} min)`}
              </span>
            </div>

            {appointment.staffId && (
              <span className="caption-2 text-[#9B9B9B]">
                Specialist: {appointment.staffId.name}
              </span>
            )}

            {(appointment.businessId.cancellationWindowHours ?? 0) > 0 && (
              <span className="caption-5 text-[#9B9B9B]">
                Free reschedule and deposit refund up to{" "}
                {appointment.businessId.cancellationWindowHours} hours before
                visit.
              </span>
            )}
          </div>

          {error && (
            <p
              role="alert"
              className="body-6 rounded-lg border border-[#313131] bg-[#131209] px-3 py-2 text-white"
            >
              {error}
            </p>
          )}

          {isClosed ? (
            <div className="flex flex-col items-start gap-3">
              <p className="body-6 text-[#9B9B9B]">
                Online changes are closed for this appointment. You can book a new
                visit anytime.
              </p>
              <Button asChild size="sm">
                <Link href={`/${appointment.businessId.slug}/book`}>
                  Book a new visit
                </Link>
              </Button>
            </div>
          ) : (
            <>
              {rescheduleOpen && canMove && (
                <div className="flex flex-col gap-4 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                  <div className="flex flex-col gap-2">
                    <label
                      htmlFor="reschedule-date"
                      className="caption-3 text-[#9B9B9B]"
                    >
                      Pick a new date
                    </label>
                    <Input
                      id="reschedule-date"
                      type="date"
                      min={todayStr}
                      value={dateStr}
                      onChange={(e) => setDateStr(e.target.value)}
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-2 text-[#9B9B9B]">
                      <CalendarBlank size={14} weight="bold" />
                      <span className="caption-3">Available slots</span>
                    </div>

                    {!dateStr || dateStr < todayStr ? <p role="status" className="body-6">Choose today or a later date.</p> : slotError ? <div role="alert">{slotError} <Button size="sm" type="button" onClick={refresh}>Try again</Button></div> : loadingSlots ? (
                      <div className="grid grid-cols-3 gap-2">
                        <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
                        <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
                        <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
                      </div>
                    ) : slots.length === 0 ? (
                      <p className="body-6 text-[#9B9B9B]">
                        No open slots on this date. Pick another day.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        {slots.map((slot) => {
                          const active = slot.startTime === selectedSlot;
                          const label = new Date(
                            slot.startTime,
                          ).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone: appointment.businessId.timezone,
                            timeZoneName: "short",
                          });
                          return (
                            <button
                              key={slot.startTime}
                              type="button"
                              aria-pressed={active} onClick={() => setSelectedSlot(slot.startTime)}
                              className={cn(
                                "caption-1 font-mono rounded-lg border px-3 py-2 transition-colors duration-300 cursor-pointer",
                                active
                                  ? "border-white bg-white text-black"
                                  : "border-[#313131] bg-[#181818] text-white hover:bg-[#272727]",
                              )}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={loadingSlots || !dateStr || !selectedSlot || saving}
                      onClick={() => void handleReschedule()}
                    >
                      {saving ? "Saving..." : "Confirm new time"}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRescheduleOpen(false)}
                    >
                      Close
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                {!rescheduleOpen && canMove && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setRescheduleOpen(true)}
                  >
                    Reschedule
                  </Button>
                )}

                <ConfirmAction title="Cancel this appointment?" description={
                    appointment.paymentStatus === "paid" ? remaining >= (appointment.businessId.cancellationWindowHours ?? 12)*3600000 ?
                    "Your deposit is eligible for a refund if you cancel before the cutoff." : "The refund window has closed. You will lose your deposit if you cancel." :
                    "Your time slot will be released. You will need to book again to get another slot."
                  } confirm="Yes, cancel" onConfirm={handleCancel}>
                  <Button type="button" variant="secondary" size="sm" disabled={saving}>
                    <XCircle size={16} weight="bold" />
                    <span>Cancel appointment</span>
                  </Button>
                </ConfirmAction>
              </div>
            </>
          )}
        </div>
      </Card>
    </main>
  );
}

export default function ManageBookingPage() {
  return (
    <React.Suspense
      fallback={
        <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-12">
          <div className="h-72 w-full animate-pulse rounded-3xl bg-[#181818]" />
        </main>
      }
    >
      <ManageBookingContent />
    </React.Suspense>
  );
}
