"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import type { AppointmentItem, LeadItem, ServiceItem } from "@/lib/types";

interface DashboardChartsProps {
  appointments: AppointmentItem[];
  leads: LeadItem[];
  services: ServiceItem[];
}

const trendConfig = {
  bookings: {
    label: "Bookings",
    color: "#FFFFFF",
  },
  leads: {
    label: "Leads",
    color: "#9B9B9B",
  },
} satisfies ChartConfig;

const serviceConfig = {
  bookings: {
    label: "Bookings",
    color: "#FFFFFF",
  },
} satisfies ChartConfig;

const statusConfig = {
  count: {
    label: "Count",
    color: "#FFFFFF",
  },
} satisfies ChartConfig;

export function DashboardCharts({
  appointments,
  leads,
  services,
}: DashboardChartsProps) {
  // 1. Line chart: last 7 days bookings & leads
  const dailyData = React.useMemo(() => {
    const days: { dateKey: string; label: string; bookings: number; leads: number }[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - i);
      const dateKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
      days.push({ dateKey, label, bookings: 0, leads: 0 });
    }

    for (const appt of appointments) {
      const key = appt.startTime.slice(0, 10);
      const match = days.find((d) => d.dateKey === key);
      if (match) match.bookings += 1;
    }

    for (const lead of leads) {
      const key = (lead.createdAt ?? "").slice(0, 10);
      const match = days.find((d) => d.dateKey === key);
      if (match) match.leads += 1;
    }

    return days;
  }, [appointments, leads]);

  // 2. Bar chart: bookings per service
  const serviceData = React.useMemo(() => {
    if (services.length === 0) {
      return [{ name: "No services", bookings: 0 }];
    }
    return services.slice(0, 6).map((svc) => {
      const count = appointments.filter((appt) => {
        const sid =
          typeof appt.serviceId === "object" && appt.serviceId !== null
            ? appt.serviceId._id
            : appt.serviceId;
        return sid === svc._id;
      }).length;
      return {
        name: svc.name.length > 14 ? `${svc.name.slice(0, 14)}…` : svc.name,
        bookings: count,
      };
    });
  }, [appointments, services]);

  // 3. Radar chart: booking & lead status distribution
  const radarData = React.useMemo(() => {
    const countAppt = (status: string) =>
      appointments.filter((a) => a.status === status).length;
    const countLead = (status: string) =>
      leads.filter((l) => l.status === status).length;

    return [
      { stage: "Confirmed", count: countAppt("confirmed") },
      { stage: "Completed", count: countAppt("completed") },
      { stage: "Cancelled", count: countAppt("cancelled") },
      { stage: "New leads", count: countLead("new") },
      { stage: "Qualified", count: countLead("qualified") },
      { stage: "Booked", count: countLead("booked") },
    ];
  }, [appointments, leads]);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Line Chart */}
      <Card className="p-6 lg:col-span-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="heading-6 text-white">7 day activity</h2>
            <p className="caption-2 text-[#9B9B9B]">
              Daily bookings and leads over the past week
            </p>
          </div>
          <ChartContainer config={trendConfig} className="h-[240px] w-full">
            <LineChart data={dailyData} margin={{ left: -16, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Line
                type="monotone"
                dataKey="bookings"
                stroke="#FFFFFF"
                strokeWidth={2}
                dot={{ r: 3, fill: "#FFFFFF" }}
              />
              <Line
                type="monotone"
                dataKey="leads"
                stroke="#9B9B9B"
                strokeWidth={2}
                dot={{ r: 3, fill: "#9B9B9B" }}
              />
            </LineChart>
          </ChartContainer>
        </div>
      </Card>

      {/* Bar Chart */}
      <Card className="p-6 lg:col-span-6">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="heading-6 text-white">Bookings by service</h2>
            <p className="caption-2 text-[#9B9B9B]">
              Total appointments across your active services
            </p>
          </div>
          <ChartContainer config={serviceConfig} className="h-[240px] w-full">
            <BarChart data={serviceData} margin={{ left: -16, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="name" tickLine={false} axisLine={false} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="bookings" fill="#FFFFFF" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ChartContainer>
        </div>
      </Card>

      {/* Radar Chart */}
      <Card className="p-6 lg:col-span-12">
        <div className="grid items-center gap-6 md:grid-cols-12">
          <div className="flex flex-col gap-2 md:col-span-4">
            <h2 className="heading-5 text-white">Pipeline and status radar</h2>
            <p className="body-6 text-[#9B9B9B]">
              Balance across confirmed visits, completed appointments, and lead
              conversion stages.
            </p>
          </div>
          <div className="md:col-span-8">
            <ChartContainer
              config={statusConfig}
              className="mx-auto h-[260px] w-full max-w-[460px]"
            >
              <RadarChart data={radarData}>
                <CartesianGrid />
                <PolarGrid />
                <PolarAngleAxis dataKey="stage" />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Radar
                  dataKey="count"
                  stroke="#FFFFFF"
                  fill="#FFFFFF"
                  fillOpacity={0.25}
                />
              </RadarChart>
            </ChartContainer>
          </div>
        </div>
      </Card>
    </div>
  );
}
