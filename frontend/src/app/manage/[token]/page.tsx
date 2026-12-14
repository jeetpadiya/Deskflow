"use client";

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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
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
  };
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
  paymentStatus?: "none" | "pending" | "paid" | "refunded";
  depositAmount?: number;
}

interface SlotItem {
  startTime: string;
  endTime: string;
}

function ManageBookingContent() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const todayStr = React.useMemo(
    () => new Date().toISOString().slice(0, 10),
    [],
  );

  const [appointment, setAppointment] =
    React.useState<ManagedAppointment | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [dateStr, setDateStr] = React.useState(todayStr);
  const [slots, setSlots] = React.useState<SlotItem[]>([]);
  const [loadingSlots, setLoadingSlots] = React.useState(false);
  const [selectedSlot, setSelectedSlot] = React.useState("");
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

  React.useEffect(() => {
    if (!rescheduleOpen || !appointment || !dateStr) return;
    let active = true;

    async function loadSlots() {
      setLoadingSlots(true);
      try {
        const staffQuery = appointment!.staffId?._id
          ? `&staffId=${appointment!.staffId._id}`
          : "";
        const openSlots = await apiFetch<SlotItem[]>(
          `/api/appointments/availability?businessId=${appointment!.businessId._id}&serviceId=${appointment!.serviceId._id}&date=${dateStr}${staffQuery}`,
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

    void loadSlots();
    return () => {
      active = false;
    };
  }, [rescheduleOpen, appointment, dateStr]);

  async function handleReschedule() {
    if (!selectedSlot) return;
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

  const isClosed =
    appointment.status === "cancelled" || appointment.status === "completed";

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
                {appointment.serviceId.name}
              </span>
              <span className="title-4 font-mono text-white">
                ₹{appointment.serviceId.price}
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
                {new Date(appointment.startTime).toLocaleString()} (
                {appointment.serviceId.durationMinutes} min)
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
                This appointment is {appointment.status}. You can book a new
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
              {rescheduleOpen && (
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

                    {loadingSlots ? (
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
                            timeZone: "UTC",
                          });
                          return (
                            <button
                              key={slot.startTime}
                              type="button"
                              onClick={() => setSelectedSlot(slot.startTime)}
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
                      disabled={!selectedSlot || saving}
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
                {!rescheduleOpen && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setRescheduleOpen(true)}
                  >
                    Reschedule
                  </Button>
                )}

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={saving}
                  onClick={() => void handleCancel()}
                >
                  <XCircle size={16} weight="bold" />
                  <span>Cancel appointment</span>
                </Button>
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
