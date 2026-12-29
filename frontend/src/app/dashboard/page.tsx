"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowClockwise,
  ArrowUpRight,
  CalendarCheck,
  Copy,
  GearSix,
  Lightning,
  ListChecks,
  PaperPlaneTilt,
  Plus,
  SquaresFour,
  Users,
  X,
} from "@phosphor-icons/react";
import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { visitTime } from "@/lib/business-time";
import { useHistoryPage } from "@/components/dashboard/use-history-page";
import { apiFetch } from "@/lib/api";
import type {
  DashboardSummary,
  AppointmentItem,
  AppointmentStatus,
  AutomationLogItem,
  Business,
  LeadItem,
  LeadStatus,
  ServiceItem,
  StaffItem,
} from "@/lib/types";
import { LoadingWorkspace, Workspace, WorkspaceError, WorkspaceSelector, type SessionUser, type WorkspaceProps } from "@/components/workspace/workspace";
import { copyLink } from "@/lib/copy-link";
import { cn } from "@/lib/utils";

type TabId = "overview" | "appointments" | "leads" | "services" | "automations";

const OWNER_TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "appointments", label: "Appointments" },
  { id: "leads", label: "Leads" },
  { id: "services", label: "Services" },
  { id: "automations", label: "Automations" },
];

const STAFF_TABS: { id: TabId; label: string }[] = [
  { id: "appointments", label: "My appointments" },
  { id: "services", label: "My services" },
];

function allowedStatuses(appt: AppointmentItem, now: number): AppointmentStatus[] {
  if (appt.status === "pending") {
    return appt.paymentStatus === "paid" || (appt.paymentStatus === "none" && !appt.depositAmount)
      ? ["confirmed", "cancelled"]
      : ["cancelled"];
  }
  if (appt.status !== "confirmed") return [];
  return new Date(appt.startTime).getTime() <= now
    ? ["completed", "no_show", "cancelled"]
    : ["cancelled"];
}

export default function DashboardPage() {
  return <Workspace view={Dashboard}/>;
}

function Dashboard({account:sessionUser,selected,businesses}:WorkspaceProps) {
  const [loading, setLoading] = React.useState(true);
  const [loadError,setLoadError] = React.useState<unknown>();
  const [activeTab, setActiveTab] = React.useState<TabId>(sessionUser.role === "staff" ? "appointments" : "overview");
  const [business, setBusiness] = React.useState<Business | null>(selected);
  const [services, setServices] = React.useState<ServiceItem[]>([]);
  const [editingService, setEditingService] =
    React.useState<ServiceItem | null>(null);
  const [editSvcName, setEditSvcName] = React.useState("");
  const [editSvcDuration, setEditSvcDuration] = React.useState("30");
  const [editSvcBuffer, setEditSvcBuffer] = React.useState("0");
  const [editSvcPrice, setEditSvcPrice] = React.useState("0");
  const [editSvcDeposit, setEditSvcDeposit] = React.useState("0");
  const [editSvcDesc, setEditSvcDesc] = React.useState("");
  const [savingSvcEdit, setSavingSvcEdit] = React.useState(false);
  const [now, setNow] = React.useState(0);
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const [revision, setRevision] = React.useState(0);
  const [summary, setSummary] = React.useState<DashboardSummary | null>(null);

  // Filters & search
  const [apptFilter, setApptFilter] = React.useState<AppointmentStatus | "all">(
    "all",
  );
  const [apptSearch, setApptSearch] = React.useState("");
  const [leadFilter, setLeadFilter] = React.useState<LeadStatus | "all">("all");
  const [leadSearch, setLeadSearch] = React.useState("");

  const businessId = business?._id;
  const owner = sessionUser?.role === "owner";
  const appointments = useHistoryPage<AppointmentItem>(
    activeTab === "appointments" && businessId ? `/api/appointments?businessId=${businessId}` : undefined,
    revision, apptFilter, apptSearch,
  );
  const leads = useHistoryPage<LeadItem>(
    owner && activeTab === "leads" && businessId ? `/api/leads?businessId=${businessId}` : undefined,
    revision, leadFilter, leadSearch,
  );
  const logs = useHistoryPage<AutomationLogItem>(
    owner && activeTab === "automations" && businessId ? `/api/automation/logs?businessId=${businessId}` : undefined,
    revision,
  );

  // Business creation form
  const [bizName, setBizName] = React.useState("");
  const [bizSlug, setBizSlug] = React.useState("");
  const [bizTimezone, setBizTimezone] = React.useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const [bizPhone, setBizPhone] = React.useState("");
  const [bizEmail, setBizEmail] = React.useState("");
  const [creatingBiz, setCreatingBiz] = React.useState(false);

  // Service creation form
  const [svcName, setSvcName] = React.useState("");
  const [svcDuration, setSvcDuration] = React.useState("30");
  const [svcBuffer, setSvcBuffer] = React.useState("10");
  const [svcPrice, setSvcPrice] = React.useState("75");
  const [svcDeposit, setSvcDeposit] = React.useState("0");
  const [svcDesc, setSvcDesc] = React.useState("");
  const [creatingSvc, setCreatingSvc] = React.useState(false);

  const [testingWebhook, setTestingWebhook] = React.useState(false);

  const refreshSummary = React.useCallback(async (id: string) => {
    setRevision((value) => value + 1);
    try {
      setSummary(await apiFetch<DashboardSummary>(`/api/dashboard/summary?businessId=${id}`));
    } catch {
      toast.error("Could not refresh dashboard totals.");
    }
  }, []);

  const loadWorkspaceData = React.useCallback(
    async (selected: Business, currentUser: SessionUser) => {
      const id = selected._id;
      const isStaff = currentUser.role === "staff";
      const [svcData, staffProfile] = await Promise.all([
        apiFetch<ServiceItem[]>(`/api/services?businessId=${id}${isStaff ? "" : "&includeInactive=true"}`),
        isStaff && currentUser.staffId
          ? apiFetch<StaffItem>(`/api/staff/${currentUser.staffId}`)
          : Promise.resolve(null),
        refreshSummary(id),
      ]);
      const allowedIds = staffProfile?.serviceIds ?? [];
      setServices(allowedIds.length > 0 ? svcData.filter((svc) => allowedIds.includes(svc._id)) : svcData);
    },
    [refreshSummary],
  );

  React.useEffect(() => {
    let active = true;
    async function init() {
      try {
        if (selected) await loadWorkspaceData(selected,sessionUser);
        if (active) setNow(Date.now());
      } catch (err) {
        if (active) setLoadError(err);
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {active=false;};
  }, [loadWorkspaceData,selected,sessionUser]);

  function refreshWorkspace() {
    if (business) void loadWorkspaceData(business,sessionUser).catch(()=>toast.error("Could not refresh workspace data."));
  }

  async function handleCreateBusiness(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = bizName.trim();
    const cleanSlug = bizSlug.trim().toLowerCase();

    if (cleanName.length < 2) {
      toast.error("Enter a business name.");
      return;
    }
    if (!/^[a-z0-9-]+$/.test(cleanSlug)) {
      toast.error("Slug may only contain lowercase letters, numbers, and dashes.");
      return;
    }

    setCreatingBiz(true);
    try {
      const created = await apiFetch<Business>("/api/businesses", {
        method: "POST",
        body: JSON.stringify({
          name: cleanName,
          slug: cleanSlug,
          timezone: bizTimezone.trim() || "UTC",
          phone: bizPhone.trim() || undefined,
          email: bizEmail.trim() || undefined,
        }),
      });
      setBusiness(created);
      toast.success(`Workspace created for ${created.name}.`);
      await loadWorkspaceData(created, sessionUser);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to create business.",
      );
    } finally {
      setCreatingBiz(false);
    }
  }

  async function handleCreateService(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business) return;
    if (svcName.trim().length < 2) {
      toast.error("Enter a service name.");
      return;
    }

    setCreatingSvc(true);
    try {
      const created = await apiFetch<ServiceItem>("/api/services", {
        method: "POST",
        body: JSON.stringify({
          businessId: business._id,
          name: svcName.trim(),
          description: svcDesc.trim() || undefined,
          durationMinutes: Number(svcDuration) || 30,
          bufferMinutes: Number(svcBuffer) || 0,
          price: Number(svcPrice) || 0,
          depositAmount: Number(svcDeposit) || 0,
        }),
      });
      setServices((prev) => [...prev, created]);
      setSvcName("");
      setSvcDesc("");
      setSvcDeposit("0");
      toast.success(`Service "${created.name}" added.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to add service.",
      );
    } finally {
      setCreatingSvc(false);
    }
  }

  async function handleAppointmentStatus(
    id: string,
    status: AppointmentStatus,
  ) {
    try {
      await apiFetch<AppointmentItem>(
        `/api/appointments/${id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        },
      );
      toast.success(`Appointment marked ${status.replace("_", " ")}.`);
      if (business) await refreshSummary(business._id);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update appointment.",
      );
    }
  }

  async function handleLeadStatus(id: string, status: LeadStatus) {
    try {
      await apiFetch<LeadItem>(`/api/leads/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      if (business) await refreshSummary(business._id);
      toast.success(`Lead moved to ${status}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update lead.",
      );
    }
  }

  function openEditService(svc: ServiceItem) {
    setEditingService(svc);
    setEditSvcName(svc.name);
    setEditSvcDuration(String(svc.durationMinutes));
    setEditSvcBuffer(String(svc.bufferMinutes));
    setEditSvcPrice(String(svc.price));
    setEditSvcDeposit(String(svc.depositAmount ?? 0));
    setEditSvcDesc(svc.description ?? "");
  }

  async function handleUpdateService(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingService) return;
    if (editSvcName.trim().length < 2) {
      toast.error("Enter a service name.");
      return;
    }

    setSavingSvcEdit(true);
    try {
      const updated = await apiFetch<ServiceItem>(
        `/api/services/${editingService._id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            name: editSvcName.trim(),
            description: editSvcDesc.trim(),
            durationMinutes: Math.max(5, Number(editSvcDuration) || 30),
            bufferMinutes: Math.max(0, Number(editSvcBuffer) || 0),
            price: Math.max(0, Number(editSvcPrice) || 0),
            depositAmount: Math.max(0, Number(editSvcDeposit) || 0),
          }),
        },
      );
      setServices((prev) =>
        prev.map((item) => (item._id === updated._id ? updated : item)),
      );
      setEditingService(null);
      toast.success(`Service "${updated.name}" updated.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update service.",
      );
    } finally {
      setSavingSvcEdit(false);
    }
  }

  async function handleToggleService(svc: ServiceItem) {
    try {
      const updated = await apiFetch<ServiceItem>(`/api/services/${svc._id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !svc.isActive }),
      });
      setServices((prev) =>
        prev.map((item) => (item._id === svc._id ? updated : item)),
      );
      toast.success(
        updated.isActive ? `${updated.name} activated.` : `${updated.name} paused.`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update service.",
      );
    }
  }

  async function handleDeleteService(id: string, name: string) {
    try {
      await apiFetch(`/api/services/${id}`, { method: "DELETE" });
      setServices((prev) => prev.filter((item) => item._id !== id));
      toast.success(`${name} deleted.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to delete service.",
      );
    }
  }

  async function handleSendTestWebhook() {
    if (!business) return;
    const targetUrl =
      business.n8nWebhooks?.leadCreatedUrl ||
      "http://localhost:5678/webhook/deskflow-lead-created";

    setTestingWebhook(true);
    try {
      const result = await apiFetch<AutomationLogItem>("/api/automation/test", {
        method: "POST",
        body: JSON.stringify({
          businessId: business._id,
          targetUrl,
          event: "lead.created",
        }),
      });
      await refreshSummary(business._id);
      if (result.status === "failed") toast.error("Test webhook failed. Check your automation configuration.");
      else toast.success("Test event dispatched to n8n.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test webhook failed.");
    } finally {
      setTestingWebhook(false);
    }
  }

  if (loading) return <LoadingWorkspace/>;
  if (loadError) return <WorkspaceError error={loadError}/>;
  const isOwner = sessionUser.role === "owner";
  const visibleTabs = isOwner ? OWNER_TABS : STAFF_TABS;

  if (!business) {
    if (!isOwner) {
      return (
        <main
          id="main-content"
          className="flex min-h-screen items-center justify-center bg-[#000000] px-4 py-12 text-white"
        >
          <Card className="flex max-w-md flex-col items-start gap-4 p-8">
            <h1 className="heading-4 text-white">Workspace unavailable</h1>
            <p className="body-6 text-[#9B9B9B]">
              Ask your business owner to complete workspace setup.
            </p>
            <Button asChild variant="secondary" size="sm">
              <Link href="/settings">Settings</Link>
            </Button>
          </Card>
        </main>
      );
    }

    return (
      <main
        id="main-content"
        className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-12 text-white"
      >
        <Card className="p-6">
          <form onSubmit={handleCreateBusiness} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <h1 className="heading-4 text-white">Create your business</h1>
              <p className="body-6 text-[#9B9B9B]">
                Set up your public booking link and workspace settings.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="biz-name" className="title-4 text-white">
                Business name
              </label>
              <Input
                id="biz-name"
                placeholder="Harbor Dental Studio"
                value={bizName}
                onChange={(e) => {
                  const val = e.target.value;
                  setBizName(val);
                  if (!bizSlug) {
                    setBizSlug(
                      val
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "")
                        .slice(0, 28),
                    );
                  }
                }}
              />
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="biz-slug" className="title-4 text-white">
                Public booking slug
              </label>
              <Input
                id="biz-slug"
                placeholder="harbordental"
                value={bizSlug}
                onChange={(e) => setBizSlug(e.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label htmlFor="biz-tz" className="title-4 text-white">
                  Timezone
                </label>
                <Input
                  id="biz-tz"
                  placeholder="UTC"
                  value={bizTimezone}
                  onChange={(e) => setBizTimezone(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="biz-phone" className="title-4 text-white">
                  Phone
                </label>
                <Input
                  id="biz-phone"
                  placeholder="+1 555 019 4821"
                  value={bizPhone}
                  onChange={(e) => setBizPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="biz-email" className="title-4 text-white">
                Contact email
              </label>
              <Input
                id="biz-email"
                type="email"
                placeholder="hello@harbordental.com"
                value={bizEmail}
                onChange={(e) => setBizEmail(e.target.value)}
              />
            </div>

            <Button type="submit" size="md" disabled={creatingBiz}>
              {creatingBiz ? "Creating..." : "Create business workspace"}
            </Button>
          </form>
        </Card>
      </main>
    );
  }

  const tabMeta: Record<
    TabId,
    { icon: React.ReactNode; count?: number }
  > = {
    overview: {
      icon: <SquaresFour size={16} weight="bold" />,
    },
    appointments: {
      icon: <CalendarCheck size={16} weight="bold" />,
      count: summary?.appointments.total,
    },
    leads: {
      icon: <Users size={16} weight="bold" />,
      count: summary?.leads?.total,
    },
    services: {
      icon: <ListChecks size={16} weight="bold" />,
      count: services.length,
    },
    automations: {
      icon: <Lightning size={16} weight="bold" />,
      count: summary?.logs,
    },
  };

  return (
    <div className="min-h-screen bg-[#000000] text-white">
      <header className="sticky top-0 z-30 border-b border-[#313131] bg-[#000000]/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1120px] flex-col px-4">
          {/* Top workspace bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                href="/"
                className="flex min-w-0 items-center gap-2.5 rounded-lg text-white transition-opacity hover:opacity-85"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#313131] bg-[#181818] text-white">
                  <CalendarCheck size={17} weight="bold" />
                </span>
                <span className="title-3 truncate font-semibold">
                  {business.name}
                </span>
              </Link>

              <WorkspaceSelector businesses={businesses} selected={business} path="/dashboard" />
              <div className="hidden items-center gap-1.5 sm:flex">
                <button
                  type="button"
                  onClick={()=>void copyLink(`/${business.slug}/book`)}
                  title="Copy public booking link"
                  className="caption-4 inline-flex items-center gap-1.5 rounded-md border border-[#313131] bg-[#181818] px-2.5 py-1 font-mono text-[#9B9B9B] transition-colors hover:border-[#4A4A4A] hover:text-white cursor-pointer"
                >
                  <span>/{business.slug}</span>
                  <Copy size={12} weight="bold" />
                </button>
                <Badge className="font-mono">
                  {isOwner ? "Owner" : "Staff"}
                </Badge>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="secondary" size="sm">
                <Link
                  href={`/${business.slug}/book`}
                  className="inline-flex items-center gap-1.5"
                >
                  <span>Booking page</span>
                  <ArrowUpRight size={14} weight="bold" />
                </Link>
              </Button>
              {isOwner && (
                <Button asChild variant="secondary" size="sm">
                  <Link
                    href={`/${business.slug}/contact`}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span>Lead form</span>
                    <ArrowUpRight size={14} weight="bold" />
                  </Link>
                </Button>
              )}
              <Button asChild variant="ghost" size="sm">
                <Link
                  href={`/settings?business=${business._id}`}
                  className="inline-flex items-center gap-1.5"
                >
                  <GearSix size={16} weight="bold" />
                  <span>Settings</span>
                </Link>
              </Button>
            </div>
          </div>

          {/* Section navigation tabs */}
          <nav
            aria-label="Dashboard sections"
            className="-mb-px flex items-center gap-1 overflow-x-auto"
          >
            {visibleTabs.map((tab) => {
              const active = activeTab === tab.id;
              const meta = tabMeta[tab.id];
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? "page" : undefined} onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "title-4 inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-sm transition-colors duration-200 cursor-pointer",
                    active
                      ? "border-white text-white"
                      : "border-transparent text-[#9B9B9B] hover:border-[#313131] hover:text-white",
                  )}
                >
                  {meta.icon}
                  <span>{tab.label}</span>
                  {typeof meta.count === "number" && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 font-mono text-[11px] leading-none",
                        active
                          ? "bg-white text-black"
                          : "bg-[#1F1F1F] text-[#9B9B9B]",
                      )}
                    >
                      {meta.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-4 pt-8 pb-16"
      >

        {/* Overview Tab (Owner only) */}
        {activeTab === "overview" && isOwner && (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-6">
                <div className="flex items-center justify-between text-[#9B9B9B]">
                  <span className="caption-1">Appointments</span>
                  <CalendarCheck size={18} weight="bold" />
                </div>
                <p className="heading-3 mt-2 font-mono text-white">
                  {summary?.appointments.total}
                </p>
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between text-[#9B9B9B]">
                  <span className="caption-1">Leads</span>
                  <Users size={18} weight="bold" />
                </div>
                <p className="heading-3 mt-2 font-mono text-white">
                  {summary?.leads?.total}
                </p>
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between text-[#9B9B9B]">
                  <span className="caption-1">Active services</span>
                  <ListChecks size={18} weight="bold" />
                </div>
                <p className="heading-3 mt-2 font-mono text-white">
                  {services.filter((service) => service.isActive).length}
                </p>
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between text-[#9B9B9B]">
                  <span className="caption-1">n8n events</span>
                  <Lightning size={18} weight="bold" />
                </div>
                <p className="heading-3 mt-2 font-mono text-white">
                  {summary?.logs}
                </p>
              </Card>
            </div>

            {summary?.leads && <DashboardCharts
              timeZone={business.timezone}
              appointments={summary.appointments}
              leads={summary.leads}
              services={services}
            />}

            <Card className="p-6">
              <div className="flex flex-col gap-4">
                <h2 className="heading-5 text-white">Share your customer links</h2>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-3">
                    <div className="flex flex-col">
                      <span className="title-4 text-white">Booking page</span>
                      <span className="caption-2 font-mono text-[#9B9B9B]">
                        /{business.slug}/book
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => copyLink(`/${business.slug}/book`)}
                    >
                      <Copy size={14} weight="bold" />
                      <span>Copy</span>
                    </Button>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-3">
                    <div className="flex flex-col">
                      <span className="title-4 text-white">Lead capture form</span>
                      <span className="caption-2 font-mono text-[#9B9B9B]">
                        /{business.slug}/contact
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => copyLink(`/${business.slug}/contact`)}
                    >
                      <Copy size={14} weight="bold" />
                      <span>Copy</span>
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Appointments Tab */}
        {activeTab === "appointments" && (() => {
          const filteredAppts = appointments.items;
          return (
            <Card className="p-6">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="heading-5 text-white">
                    {isOwner ? "Appointments" : "My assigned appointments"}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      placeholder="Search customer..."
                      maxLength={100}
                      value={apptSearch}
                      onChange={(e) => setApptSearch(e.target.value)}
                      className="w-52"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        refreshWorkspace()
                      }
                    >
                      <ArrowClockwise size={14} weight="bold" />
                      <span>Refresh</span>
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      "all",
                      "pending",
                      "confirmed",
                      "completed",
                      "cancelled",
                      "no_show",
                    ] as const
                  ).map((statusOption) => (
                    <Button
                      key={statusOption}
                      size="xsm"
                      variant={
                        apptFilter === statusOption ? "default" : "secondary"
                      }
                      onClick={() => setApptFilter(statusOption)}
                    >
                      {statusOption.replace("_", " ")}
                    </Button>
                  ))}
                </div>

                {appointments.message ? <p role="status">{appointments.message}</p> : filteredAppts.length === 0 ? (
                  <div className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-6 text-center">
                    <p className="title-3 text-white">No matching appointments</p>
                    <p className="body-6 mt-1 text-[#9B9B9B]">
                      Share /{business.slug}/book so customers can book open
                      slots.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {filteredAppts.map((appt) => {
                      const serviceObj =
                        typeof appt.serviceId === "object" &&
                        appt.serviceId !== null
                          ? appt.serviceId
                          : null;
                      const staffObj =
                        typeof appt.staffId === "object" &&
                        appt.staffId !== null
                          ? appt.staffId
                          : null;
                      return (
                        <div
                          key={appt._id}
                          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4"
                        >
                          <div className="flex flex-col gap-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="title-3 text-white">
                                {appt.customerName}
                              </span>
                              {serviceObj && (
                                <Badge>
                                  {serviceObj.name} · ₹{serviceObj.price}
                                </Badge>
                              )}
                              {staffObj && <Badge>{staffObj.name}</Badge>}
                              <Badge className="font-mono">{appt.status}</Badge>
                              {appt.paymentStatus &&
                                appt.paymentStatus !== "none" && (
                                  <Badge className="font-mono">
                                    {appt.paymentStatus}
                                  </Badge>
                                )}
                            </div>
                            <span className="caption-2 text-[#9B9B9B]">
                              {appt.customerEmail} · {appt.customerPhone}
                            </span>
                            <span className="caption-4 font-mono text-[#9B9B9B]">
                              {visitTime(appt.startTime, business.timezone)}
                            </span>
                            {appt.notes && (
                              <p className="body-6 text-white">{appt.notes}</p>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {allowedStatuses(appt,now).map(nextStatus=>(
                              <ConfirmAction key={nextStatus}
                                title={nextStatus==="cancelled" ? "Cancel this appointment?" : `Mark appointment as ${nextStatus.replace("_"," ")}?`}
                                description={nextStatus==="cancelled" && appt.paymentStatus==="paid" ?
                                  "This releases the slot and applies the business refund policy to the deposit." :
                                  "This changes the booking and may send a notification to the customer."}
                                confirm="Confirm change"
                                onConfirm={()=>handleAppointmentStatus(appt._id,nextStatus)}>
                                <Button size="xsm" variant="secondary">{nextStatus.replace("_"," ")}</Button>
                              </ConfirmAction>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {appointments.controls}
              </div>
            </Card>
          );
        })()}

        {/* Leads Tab (Owner only) */}
        {activeTab === "leads" && isOwner && (() => {
          const filteredLeads = leads.items;
          return (
            <Card className="p-6">
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="heading-5 text-white">Leads pipeline</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      placeholder="Search lead..."
                      maxLength={100}
                      value={leadSearch}
                      onChange={(e) => setLeadSearch(e.target.value)}
                      className="w-52"
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        refreshWorkspace()
                      }
                    >
                      <ArrowClockwise size={14} weight="bold" />
                      <span>Refresh</span>
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    ["all", "new", "contacted", "qualified", "booked", "lost"] as const
                  ).map((statusOption) => (
                    <Button
                      key={statusOption}
                      size="xsm"
                      variant={
                        leadFilter === statusOption ? "default" : "secondary"
                      }
                      onClick={() => setLeadFilter(statusOption)}
                    >
                      {statusOption}
                    </Button>
                  ))}
                </div>

                {leads.message ? <p role="status">{leads.message}</p> : filteredLeads.length === 0 ? (
                  <div className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-6 text-center">
                    <p className="title-3 text-white">No matching leads</p>
                    <p className="body-6 mt-1 text-[#9B9B9B]">
                      Share /{business.slug}/contact to capture inquiries and
                      trigger n8n.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {filteredLeads.map((lead) => (
                      <div
                        key={lead._id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4"
                      >
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className="title-3 text-white">
                              {lead.name}
                            </span>
                            <Badge className="font-mono">{lead.source}</Badge>
                            <Badge className="font-mono">{lead.status}</Badge>
                          </div>
                          <span className="caption-2 text-[#9B9B9B]">
                            {lead.email ?? "No email"} ·{" "}
                            {lead.phone ?? "No phone"}
                          </span>
                          {lead.message && (
                            <p className="body-6 text-white">{lead.message}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {(
                            [
                              "new",
                              "contacted",
                              "qualified",
                              "booked",
                              "lost",
                            ] as const
                          ).map((nextStatus) => (
                            <Button
                              key={nextStatus}
                              size="xsm"
                              variant={
                                lead.status === nextStatus
                                  ? "default"
                                  : "secondary"
                              }
                              onClick={() =>
                                void handleLeadStatus(lead._id, nextStatus)
                              }
                            >
                              {nextStatus}
                            </Button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {leads.controls}
              </div>
            </Card>
          );
        })()}

        {/* Services Tab */}
        {activeTab === "services" && (
          <div className="grid gap-6 lg:grid-cols-12">
            {isOwner && (
              <Card className="p-6 lg:col-span-5">
                <form
                  onSubmit={handleCreateService}
                  className="flex flex-col gap-4"
                >
                  <h2 className="heading-5 text-white">Add a service</h2>

                  <div className="flex flex-col gap-2">
                    <label htmlFor="svc-name" className="title-4 text-white">
                      Service name
                    </label>
                    <Input
                      id="svc-name"
                      placeholder="Dental Cleaning"
                      value={svcName}
                      onChange={(e) => setSvcName(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="flex flex-col gap-2">
                      <label htmlFor="svc-dur" className="title-5 text-white">
                        Minutes
                      </label>
                      <Input
                        id="svc-dur"
                        type="number"
                        min={5}
                        value={svcDuration}
                        onChange={(e) => setSvcDuration(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label htmlFor="svc-buf" className="title-5 text-white">
                        Buffer
                      </label>
                      <Input
                        id="svc-buf"
                        type="number"
                        min={0}
                        value={svcBuffer}
                        onChange={(e) => setSvcBuffer(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label htmlFor="svc-price" className="title-5 text-white">
                        Price (₹)
                      </label>
                      <Input
                        id="svc-price"
                        type="number"
                        min={0}
                        value={svcPrice}
                        onChange={(e) => setSvcPrice(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label htmlFor="svc-dep" className="title-5 text-white">
                        Deposit (₹)
                      </label>
                      <Input
                        id="svc-dep"
                        type="number"
                        min={0}
                        value={svcDeposit}
                        onChange={(e) => setSvcDeposit(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <label htmlFor="svc-desc" className="title-4 text-white">
                      Description
                    </label>
                    <Input
                      id="svc-desc"
                      placeholder="Standard checkup and polish"
                      value={svcDesc}
                      onChange={(e) => setSvcDesc(e.target.value)}
                    />
                  </div>

                  <Button type="submit" size="md" disabled={creatingSvc}>
                    <Plus size={16} weight="bold" />
                    <span>{creatingSvc ? "Adding..." : "Add service"}</span>
                  </Button>
                </form>
              </Card>
            )}

            <Card className={cn("p-6", isOwner ? "lg:col-span-7" : "lg:col-span-12")}>
              <div className="flex flex-col gap-4">
                <h2 className="heading-5 text-white">
                  {isOwner ? "Service catalog" : "Your assigned services"}
                </h2>
                {services.length === 0 ? (
                  <div className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-6 text-center">
                    <p className="title-3 text-white">No services available</p>
                    <p className="body-6 mt-1 text-[#9B9B9B]">
                      {isOwner
                        ? "Add your first service on the left so customers can book."
                        : "Ask your business owner to assign services to your profile."}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {services.map((svc) => (
                      <div
                        key={svc._id}
                        className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4"
                      >
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className="title-3 text-white">
                              {svc.name}
                            </span>
                            <Badge className="font-mono">
                              {svc.isActive ? "Active" : "Paused"}
                            </Badge>
                          </div>
                          {svc.description && (
                            <span className="caption-2 text-[#9B9B9B]">
                              {svc.description}
                            </span>
                          )}
                          <span className="caption-4 font-mono text-[#9B9B9B]">
                            {svc.durationMinutes} min · {svc.bufferMinutes} min
                            buffer · ₹{svc.price}
                            {(svc.depositAmount ?? 0) > 0
                              ? ` · ₹${svc.depositAmount} deposit`
                              : ""}
                          </span>
                        </div>
                        {isOwner && (
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="xsm"
                              variant="secondary"
                              onClick={() => openEditService(svc)}
                            >
                              Edit
                            </Button>
                            <Button
                              type="button"
                              size="xsm"
                              variant="secondary"
                              onClick={() => void handleToggleService(svc)}
                            >
                              {svc.isActive ? "Pause" : "Activate"}
                            </Button>
                            <ConfirmAction title={`Delete ${svc.name}?`} description="This permanently removes the service and its details from existing bookings. Pause it to keep its history." confirm="Delete service" onConfirm={()=>handleDeleteService(svc._id,svc.name)}>
                              <Button type="button" size="xsm" variant="ghost">Delete</Button>
                            </ConfirmAction>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* Automations Tab (Owner only) */}
        {activeTab === "automations" && isOwner && (
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="p-6 lg:col-span-5">
              <div className="flex flex-col gap-5">
                <div className="flex flex-col gap-1">
                  <h2 className="heading-5 text-white">Active workflows</h2>
                  <p className="body-6 text-[#9B9B9B]">
                    Automations run automatically whenever a lead or booking is
                    created.
                  </p>
                </div>

                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="title-4 text-white">
                        Instant lead follow up
                      </span>
                      <span className="caption-5 text-[#9B9B9B]">
                        Triggers on new contact form inquiries
                      </span>
                    </div>
                    <Badge>Active</Badge>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="title-4 text-white">
                        Booking confirmation
                      </span>
                      <span className="caption-5 text-[#9B9B9B]">
                        Triggers when a customer books a slot
                      </span>
                    </div>
                    <Badge>Active</Badge>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="title-4 text-white">
                        Visit status follow up
                      </span>
                      <span className="caption-5 text-[#9B9B9B]">
                        Triggers when you mark completed or cancelled
                      </span>
                    </div>
                    <Badge>Active</Badge>
                  </div>
                </div>

                <div className="pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={testingWebhook}
                    onClick={handleSendTestWebhook}
                  >
                    <PaperPlaneTilt size={14} weight="bold" />
                    <span>
                      {testingWebhook ? "Sending..." : "Send test event"}
                    </span>
                  </Button>
                </div>
              </div>
            </Card>

            <Card className="p-6 lg:col-span-7">
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <h2 className="heading-5 text-white">Automation logs</h2>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => refreshWorkspace()}
                  >
                    <ArrowClockwise size={14} weight="bold" />
                    <span>Refresh</span>
                  </Button>
                </div>

                {logs.message ? <p role="status">{logs.message}</p> : logs.items.length === 0 ? (
                  <div className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-6 text-center">
                    <p className="title-3 text-white">No automation logs yet</p>
                    <p className="body-6 mt-1 text-[#9B9B9B]">
                      Click Send test event to verify your n8n connection.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {logs.items.map((log) => (
                      <div
                        key={log._id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-3"
                      >
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <span className="title-4 font-mono text-white">
                              {log.event}
                            </span>
                            <Badge className="font-mono">{log.status}</Badge>
                          </div>
                          {log.targetUrl && (
                            <span className="caption-5 font-mono text-[#9B9B9B]">
                              {log.targetUrl}
                            </span>
                          )}
                          {log.errorMessage && (
                            <span className="caption-5 text-white">
                              {log.errorMessage}
                            </span>
                          )}
                        </div>
                        {log.responseCode && (
                          <span className="caption-3 font-mono text-[#9B9B9B]">
                            HTTP {log.responseCode}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {logs.controls}
              </div>
            </Card>
          </div>
        )}
      </main>

      {editingService && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-service-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#313131] bg-[#181818] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 id="edit-service-title" className="heading-5 text-white">
                Edit service
              </h2>
              <button
                type="button"
                onClick={() => !savingSvcEdit && setEditingService(null)}
                disabled={savingSvcEdit}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#9B9B9B] transition-colors hover:bg-[#272727] hover:text-white cursor-pointer"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            <form
              onSubmit={handleUpdateService}
              className="mt-5 flex flex-col gap-4"
            >
              <div className="flex flex-col gap-2">
                <label htmlFor="edit-svc-name" className="title-4 text-white">
                  Service name
                </label>
                <Input
                  id="edit-svc-name"
                  value={editSvcName}
                  onChange={(e) => setEditSvcName(e.target.value)}
                  required
                  minLength={2}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="flex flex-col gap-2">
                  <label htmlFor="edit-svc-dur" className="title-5 text-white">
                    Minutes
                  </label>
                  <Input
                    id="edit-svc-dur"
                    type="number"
                    min={5}
                    value={editSvcDuration}
                    onChange={(e) => setEditSvcDuration(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label htmlFor="edit-svc-buf" className="title-5 text-white">
                    Buffer
                  </label>
                  <Input
                    id="edit-svc-buf"
                    type="number"
                    min={0}
                    value={editSvcBuffer}
                    onChange={(e) => setEditSvcBuffer(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label htmlFor="edit-svc-price" className="title-5 text-white">
                    Price (₹)
                  </label>
                  <Input
                    id="edit-svc-price"
                    type="number"
                    min={0}
                    value={editSvcPrice}
                    onChange={(e) => setEditSvcPrice(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <label htmlFor="edit-svc-dep" className="title-5 text-white">
                    Deposit (₹)
                  </label>
                  <Input
                    id="edit-svc-dep"
                    type="number"
                    min={0}
                    value={editSvcDeposit}
                    onChange={(e) => setEditSvcDeposit(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="edit-svc-desc" className="title-4 text-white">
                  Description
                </label>
                <Input
                  id="edit-svc-desc"
                  placeholder="Standard checkup and polish"
                  value={editSvcDesc}
                  onChange={(e) => setEditSvcDesc(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditingService(null)}
                  disabled={savingSvcEdit}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={savingSvcEdit}>
                  {savingSvcEdit ? "Saving..." : "Save changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
