"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  CalendarBlank,
  CheckCircle,
  Clock,
  Globe,
  Lightning,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface DemoService {
  id: string;
  name: string;
  duration: string;
  price: string;
  provider: string;
}

const SERVICES: DemoService[] = [
  {
    id: "consult",
    name: "New patient consultation",
    duration: "45 min",
    price: "$95",
    provider: "Harbor Dental Studio",
  },
  {
    id: "deep-tissue",
    name: "Deep tissue session",
    duration: "60 min",
    price: "$125",
    provider: "Cedar Wellness Clinic",
  },
  {
    id: "tune-up",
    name: "Seasonal system check",
    duration: "30 min",
    price: "$68",
    provider: "Northside Home Care",
  },
];

const DAYS = [
  { id: "thu", label: "Thu 12", slots: ["09:30 AM", "11:15 AM", "02:30 PM", "04:15 PM"] },
  { id: "fri", label: "Fri 13", slots: ["10:00 AM", "01:00 PM", "03:30 PM"] },
  { id: "sun", label: "Sun 15", slots: [] },
];

export function HeroBookingPreview() {
  const [selectedServiceId, setSelectedServiceId] = React.useState(SERVICES[0].id);
  const [selectedDayId, setSelectedDayId] = React.useState(DAYS[0].id);
  const [selectedSlot, setSelectedSlot] = React.useState("11:15 AM");
  const [isLoading, setIsLoading] = React.useState(false);
  const [workflowQueued, setWorkflowQueued] = React.useState(false);

  const activeService =
    SERVICES.find((service) => service.id === selectedServiceId) ?? SERVICES[0];
  const activeDay = DAYS.find((day) => day.id === selectedDayId) ?? DAYS[0];

  function handleDayChange(dayId: string) {
    setSelectedDayId(dayId);
    const nextDay = DAYS.find((day) => day.id === dayId);
    if (nextDay && nextDay.slots.length > 0) {
      setSelectedSlot(nextDay.slots[0]);
    } else {
      setSelectedSlot("");
    }
    setWorkflowQueued(false);
  }

  function handleConfirmBooking() {
    if (!selectedSlot || isLoading) return;
    setIsLoading(true);
    setWorkflowQueued(false);

    window.setTimeout(() => {
      setIsLoading(false);
      setWorkflowQueued(true);
      toast.success(
        `${activeService.name} confirmed for ${activeDay.label} at ${selectedSlot}`,
        {
          description: "n8n queued SMS confirmation and 24 hour reminder.",
        },
      );
    }, 550);
  }

  return (
    <Card className="w-full p-4">
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left column: Fresha inspired service selector */}
        <div className="flex flex-col gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <span className="caption-3 text-[#9B9B9B]">Select service</span>
            <Badge>
              <Globe size={14} weight="bold" />
              <span className="font-mono">America/Chicago</span>
            </Badge>
          </div>

          <div className="flex flex-col gap-2" role="radiogroup" aria-label="Demo services">
            {SERVICES.map((service) => {
              const selected = service.id === selectedServiceId;
              return (
                <button
                  key={service.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    setSelectedServiceId(service.id);
                    setWorkflowQueued(false);
                  }}
                  className={cn(
                    "flex flex-col gap-1 rounded-lg border p-3 text-left transition-[background-color,border-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 cursor-pointer",
                    selected
                      ? "border-white bg-[#272727]"
                      : "border-[#313131] bg-[#181818] hover:bg-[#272727]",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="title-4 text-white">{service.name}</span>
                    <span className="caption-3 font-mono text-white">
                      {service.price}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[#9B9B9B]">
                    <Clock size={14} weight="bold" />
                    <span className="caption-5 font-mono">{service.duration}</span>
                    <span className="caption-5">{service.provider}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right column: Cal.com inspired slot picker + n8n status */}
        <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4 lg:col-span-7">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarBlank size={18} weight="bold" className="text-white" />
                <span className="title-4 text-white">Pick a date and time</span>
              </div>
              <div className="flex items-center gap-2">
                {DAYS.map((day) => {
                  const active = day.id === selectedDayId;
                  return (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => handleDayChange(day.id)}
                      className={cn(
                        "caption-4 rounded-lg border px-3 py-1 transition-[background-color,border-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 cursor-pointer",
                        active
                          ? "border-white bg-white text-black"
                          : "border-[#313131] bg-[#181818] text-[#9B9B9B] hover:text-white",
                      )}
                    >
                      {day.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {isLoading ? (
              <div className="grid grid-cols-2 gap-2" aria-label="Loading confirmation">
                <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
                <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
                <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
                <div className="h-10 animate-pulse rounded-lg bg-[#272727]" />
              </div>
            ) : activeDay.slots.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-[#313131] bg-[#181818] p-6 text-center">
                <span className="title-4 text-white">Closed on Sunday</span>
                <p className="body-6 text-[#9B9B9B]">
                  Choose Thursday or Friday to preview open booking slots.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {activeDay.slots.map((slot) => {
                  const active = slot === selectedSlot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => {
                        setSelectedSlot(slot);
                        setWorkflowQueued(false);
                      }}
                      className={cn(
                        "caption-1 font-mono rounded-lg border px-3 py-2 transition-[background-color,border-color,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 cursor-pointer",
                        active
                          ? "border-white bg-white text-black"
                          : "border-[#313131] bg-[#181818] text-white hover:bg-[#272727]",
                      )}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-lg border border-[#313131] bg-[#131209] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {workflowQueued ? (
                  <CheckCircle size={18} weight="bold" className="text-white" />
                ) : (
                  <Lightning size={18} weight="bold" className="text-[#9B9B9B]" />
                )}
                <span className="caption-1 text-white">
                  {workflowQueued
                    ? "n8n workflow triggered: SMS confirmation sent"
                    : "n8n trigger ready: appointment.booked"}
                </span>
              </div>
              <Button
                size="sm"
                disabled={!selectedSlot || isLoading}
                onClick={handleConfirmBooking}
              >
                {isLoading ? "Confirming..." : "Confirm demo booking"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
