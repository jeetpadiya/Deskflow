"use client";

import * as React from "react";
import Link from "next/link";
import { copyLink } from "@/lib/copy-link";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowSquareOut,
  CalendarCheck,
  Camera,
  CaretDown,
  Clock,
  Copy,
  EnvelopeSimple,
  Globe,
  LinkSimple,
  Plus,
  SignOut,
  SlidersHorizontal,
  Trash,
  UserCircle,
  Users,
  X,
} from "@phosphor-icons/react";
import {
  applyTheme,
  getStoredTheme,
  type DeskflowTheme,
} from "@/components/theme-provider";
import { Badge } from "@/components/ui/badge";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/api";
import type {
  Business,
  EmailTemplatesConfig,
  ServiceItem,
  StaffItem,
  WorkingHour,
} from "@/lib/types";
import { LoadingWorkspace, Workspace, WorkspaceError, WorkspaceSelector, type SessionUser, type WorkspaceProps } from "@/components/workspace/workspace";
import { cn } from "@/lib/utils";

interface CloudinarySignatureResponse {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  signature: string;
}

type SettingsSection =
  | "general"
  | "profile"
  | "team"
  | "hours"
  | "booking"
  | "policy";

const WEEKDAYS: { dayOfWeek: number; label: string }[] = [
  { dayOfWeek: 1, label: "Monday" },
  { dayOfWeek: 2, label: "Tuesday" },
  { dayOfWeek: 3, label: "Wednesday" },
  { dayOfWeek: 4, label: "Thursday" },
  { dayOfWeek: 5, label: "Friday" },
  { dayOfWeek: 6, label: "Saturday" },
  { dayOfWeek: 0, label: "Sunday" },
];

function normalizeWorkingHours(hours?: WorkingHour[]): WorkingHour[] {
  const byDay = new Map((hours ?? []).map((item) => [item.dayOfWeek, item]));
  return WEEKDAYS.map(({ dayOfWeek }) => {
    const existing = byDay.get(dayOfWeek);
    if (existing) return { ...existing };
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
    return {
      dayOfWeek,
      openTime: "09:00",
      closeTime: "17:00",
      isClosed: isWeekend,
    };
  });
}

const DEFAULT_TEMPLATES: Required<EmailTemplatesConfig> = {
  confirmed: {
    subject: "Appointment confirmed: {{serviceName}}",
    body: "Hi {{customerName}}, your {{serviceName}} with {{businessName}} is confirmed for {{startTime}}. Manage your booking: {{manageUrl}}",
  },
  completed: {
    subject: "Thanks for visiting {{businessName}}",
    body: "Hi {{customerName}}, thank you for completing your {{serviceName}} with {{businessName}}. We appreciate your visit.",
  },
  cancelled: {
    subject: "Appointment cancelled: {{serviceName}}",
    body: "Hi {{customerName}}, your {{serviceName}} scheduled for {{startTime}} with {{businessName}} has been cancelled.",
  },
  no_show: {
    subject: "We missed you at {{businessName}}",
    body: "Hi {{customerName}}, we missed you for your {{serviceName}} at {{startTime}}. You can book a new time anytime.",
  },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DF";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function SettingsPage() {
  return <Workspace view={Settings}/>;
}

function Settings({account,selected,businesses}:WorkspaceProps) {
  const [loadError,setLoadError] = React.useState<unknown>();
  const [signingOut,setSigningOut]=React.useState(false);
  const [user, setUser] = React.useState<SessionUser>(account);
  const [business, setBusiness] = React.useState<Business | null>(selected);
  const [services, setServices] = React.useState<ServiceItem[]>([]);
  const [staffList, setStaffList] = React.useState<StaffItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [activeSection, setActiveSection] =
    React.useState<SettingsSection>("profile");
  const [generalOpen, setGeneralOpen] = React.useState(true);
  const [generalSubTab, setGeneralSubTab] = React.useState<
    "theme" | "templates"
  >("theme");
  const [theme, setTheme] = React.useState<DeskflowTheme>("dark");
  const [templates, setTemplates] =
    React.useState<Required<EmailTemplatesConfig>>(DEFAULT_TEMPLATES);
  const [activeTemplateStatus, setActiveTemplateStatus] = React.useState<
    "confirmed" | "completed" | "cancelled" | "no_show"
  >("confirmed");
  const [savingGeneral, setSavingGeneral] = React.useState(false);
  const [savingTheme, setSavingTheme] = React.useState(false);

  // Edit Profile Modal
  const [profileModalOpen, setProfileModalOpen] = React.useState(false);
  const [editName, setEditName] = React.useState("");
  const [editAvatarFile, setEditAvatarFile] = React.useState<File | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = React.useState<
    string | null
  >(null);
  const [removeAvatar, setRemoveAvatar] = React.useState(false);
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [profileName, setProfileName] = React.useState("");
  const [profileAbout, setProfileAbout] = React.useState("");
  const [profileLocation, setProfileLocation] = React.useState("");
  const [savingInlineProfile, setSavingInlineProfile] = React.useState(false);
  const avatarInputRef = React.useRef<HTMLInputElement | null>(null);

  // Team creation form
  const [staffName, setStaffName] = React.useState("");
  const [staffRole, setStaffRole] = React.useState("");
  const [staffEmail, setStaffEmail] = React.useState("");
  const [selectedServiceIds, setSelectedServiceIds] = React.useState<string[]>(
    [],
  );
  const [creatingStaff, setCreatingStaff] = React.useState(false);

  // Cancellation policy form
  const [cancelWindowHours, setCancelWindowHours] = React.useState("12");
  const [savingPolicy, setSavingPolicy] = React.useState(false);

  // Working hours form
  const [workingHours, setWorkingHours] = React.useState<WorkingHour[]>(() =>
    normalizeWorkingHours(),
  );
  const [savingHours, setSavingHours] = React.useState(false);

  React.useEffect(() => {
    let active = true;

    async function loadSettings() {
      try {
        setProfileName(account.name);
        setProfileAbout(account.about ?? "");
        setProfileLocation(account.location ?? "");
        const first = selected;
        setTheme(first?.theme ?? getStoredTheme());

        if (first && account.role === "owner") {
          setCancelWindowHours(String(first.cancellationWindowHours ?? 12));
          setWorkingHours(normalizeWorkingHours(first.workingHours));
          if (first.theme) {
            applyTheme(first.theme);
          }
          setTemplates({
            confirmed:
              first.emailTemplates?.confirmed ?? DEFAULT_TEMPLATES.confirmed,
            completed:
              first.emailTemplates?.completed ?? DEFAULT_TEMPLATES.completed,
            cancelled:
              first.emailTemplates?.cancelled ?? DEFAULT_TEMPLATES.cancelled,
            no_show: first.emailTemplates?.no_show ?? DEFAULT_TEMPLATES.no_show,
          });
          const [svcData, staffData] = await Promise.all([
            apiFetch<ServiceItem[]>(
              `/api/services?businessId=${first._id}&includeInactive=true`,
            ),
            apiFetch<StaffItem[]>(
              `/api/staff?businessId=${first._id}&includeInactive=true`,
            ),
          ]);
          if (!active) return;
          setServices(svcData);
          setStaffList(staffData);
        }
      } catch (error) {
        if (active) setLoadError(error);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSettings();
    return () => {
      active = false;
    };
  }, [account,selected]);

  function toggleNewStaffService(serviceId: string) {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [...prev, serviceId],
    );
  }

  async function handleCreateStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business) return;
    if (staffName.trim().length < 2) {
      toast.error("Enter a staff member name.");
      return;
    }

    setCreatingStaff(true);
    try {
      const created = await apiFetch<StaffItem>("/api/staff", {
        method: "POST",
        body: JSON.stringify({
          businessId: business._id,
          name: staffName.trim(),
          roleTitle: staffRole.trim() || undefined,
          email: staffEmail.trim() || undefined,
          serviceIds: selectedServiceIds,
        }),
      });
      setStaffList((prev) => [...prev, created]);
      setStaffName("");
      setStaffRole("");
      setStaffEmail("");
      setSelectedServiceIds([]);
      toast.success(
        created.email
          ? `${created.name} added and invite queued.`
          : `${created.name} added to team.`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to add team member.",
      );
    } finally {
      setCreatingStaff(false);
    }
  }

  async function handleToggleMemberService(
    member: StaffItem,
    serviceId: string,
  ) {
    const current = member.serviceIds ?? [];
    const next = current.includes(serviceId)
      ? current.filter((id) => id !== serviceId)
      : [...current, serviceId];

    try {
      const updated = await apiFetch<StaffItem>(`/api/staff/${member._id}`, {
        method: "PATCH",
        body: JSON.stringify({ serviceIds: next }),
      });
      setStaffList((prev) =>
        prev.map((item) => (item._id === member._id ? updated : item)),
      );
      toast.success(`Updated assigned services for ${member.name}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update services.",
      );
    }
  }

  async function handleResendInvite(member: StaffItem) {
    try {
      const updated = await apiFetch<StaffItem>(
        `/api/staff/${member._id}/resend-invite`,
        { method: "POST" },
      );
      setStaffList((prev) =>
        prev.map((item) => (item._id === member._id ? updated : item)),
      );
      toast.success(`Invite sent to ${member.email}.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to resend invite.",
      );
    }
  }

  async function handleToggleStaff(member: StaffItem) {
    try {
      const updated = await apiFetch<StaffItem>(`/api/staff/${member._id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !member.isActive }),
      });
      setStaffList((prev) =>
        prev.map((item) => (item._id === member._id ? updated : item)),
      );
      toast.success(
        updated.isActive ? `${updated.name} activated.` : `${updated.name} paused.`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to update team member.",
      );
    }
  }

  async function handleDeleteStaff(id: string, name: string) {
    try {
      await apiFetch(`/api/staff/${id}`, { method: "DELETE" });
      setStaffList((prev) => prev.filter((item) => item._id !== id));
      toast.success(`${name} removed.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to remove team member.",
      );
    }
  }

  function updateWorkingDay(
    dayOfWeek: number,
    patch: Partial<WorkingHour>,
  ) {
    setWorkingHours((prev) =>
      prev.map((day) =>
        day.dayOfWeek === dayOfWeek ? { ...day, ...patch } : day,
      ),
    );
  }

  async function handleSaveWorkingHours(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    if (!business) return;

    const invalid = workingHours.find(
      (day) => !day.isClosed && day.openTime >= day.closeTime,
    );
    if (invalid) {
      const label =
        WEEKDAYS.find((d) => d.dayOfWeek === invalid.dayOfWeek)?.label ??
        "Selected day";
      toast.error(`${label}: closing time must be after opening time.`);
      return;
    }

    setSavingHours(true);
    try {
      const updated = await apiFetch<Business>(
        `/api/businesses/${business._id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ workingHours }),
        },
      );
      setBusiness(updated);
      setWorkingHours(normalizeWorkingHours(updated.workingHours));
      toast.success("Working hours saved.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save working hours.",
      );
    } finally {
      setSavingHours(false);
    }
  }

  async function handleSavePolicy(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business) return;
    const hours = Number(cancelWindowHours);
    if (!cancelWindowHours.trim() || !Number.isSafeInteger(hours) || hours < 0) {
      toast.error("Enter a whole number of hours, starting at zero.");
      return;
    }

    setSavingPolicy(true);
    try {
      const updated = await apiFetch<Business>(
        `/api/businesses/${business._id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ cancellationWindowHours: hours }),
        },
      );
      setBusiness(updated);
      setCancelWindowHours(String(updated.cancellationWindowHours ?? hours));
      toast.success(`Cancellation window updated to ${hours} hours.`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save booking policy.",
      );
    } finally {
      setSavingPolicy(false);
    }
  }

  async function handleSaveTheme() {
    applyTheme(theme);
    setSavingTheme(true);
    try {
      if (business && user?.role === "owner") {
        const updated = await apiFetch<Business>(
          `/api/businesses/${business._id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ theme }),
          },
        );
        setBusiness(updated);
      }
      toast.success(
        theme === "system"
          ? "Theme set to System default."
          : theme === "light"
            ? "Theme set to Light."
            : "Theme set to Dark.",
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save theme.",
      );
    } finally {
      setSavingTheme(false);
    }
  }

  async function handleSaveTemplates(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!business) return;

    setSavingGeneral(true);
    try {
      const updated = await apiFetch<Business>(
        `/api/businesses/${business._id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            theme,
            emailTemplates: templates,
          }),
        },
      );
      setBusiness(updated);
      toast.success("Email templates saved.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to save email templates.",
      );
    } finally {
      setSavingGeneral(false);
    }
  }

  async function handleLogout() {
    setSigningOut(true);
    try {
      await apiFetch("/api/auth/logout",{method:"POST"});
      window.location.replace("/login");
    } catch {
      setSigningOut(false);
      toast.error("Could not sign out. Please try again.");
    }
  }

  if (loading) return <LoadingWorkspace/>;
  if (loadError) return <WorkspaceError error={loadError}/>;

  function openProfileModal() {
    if (!user) return;
    setEditName(user.name);
    setEditAvatarFile(null);
    setEditAvatarPreview(user.avatarUrl ?? null);
    setRemoveAvatar(false);
    setProfileModalOpen(true);
  }

  function closeProfileModal() {
    if (savingProfile) return;
    if (editAvatarPreview && editAvatarPreview.startsWith("blob:")) {
      URL.revokeObjectURL(editAvatarPreview);
    }
    setProfileModalOpen(false);
  }

  function handleAvatarFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file (PNG, JPG, WebP, or GIF).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be smaller than 5 MB.");
      return;
    }

    if (editAvatarPreview && editAvatarPreview.startsWith("blob:")) {
      URL.revokeObjectURL(editAvatarPreview);
    }

    setEditAvatarFile(file);
    setEditAvatarPreview(URL.createObjectURL(file));
    setRemoveAvatar(false);
  }

  async function handleSaveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;

    const trimmedName = editName.trim();
    if (trimmedName.length < 2) {
      toast.error("Name must be at least 2 characters.");
      return;
    }

    setSavingProfile(true);
    try {
      let nextAvatarUrl: string | null | undefined = undefined;

      if (editAvatarFile) {
        const sig = await apiFetch<CloudinarySignatureResponse>(
          "/api/auth/cloudinary-signature",
        );

        const formData = new FormData();
        formData.append("file", editAvatarFile);
        formData.append("api_key", sig.apiKey);
        formData.append("timestamp", String(sig.timestamp));
        formData.append("signature", sig.signature);
        formData.append("folder", sig.folder);

        const uploadRes = await fetch(
          `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
          {
            method: "POST",
            body: formData,
          },
        );
        const uploadData = (await uploadRes.json().catch(() => ({}))) as {
          secure_url?: string;
          error?: { message?: string };
        };

        if (!uploadRes.ok || !uploadData.secure_url) {
          throw new Error(
            uploadData.error?.message || "Cloudinary image upload failed.",
          );
        }

        nextAvatarUrl = uploadData.secure_url;
      } else if (removeAvatar) {
        nextAvatarUrl = null;
      }

      const updated = await apiFetch<{ user: SessionUser }>(
        "/api/auth/profile",
        {
          method: "PATCH",
          body: JSON.stringify({
            name: trimmedName,
            ...(nextAvatarUrl !== undefined ? { avatarUrl: nextAvatarUrl } : {}),
          }),
        },
      );

      setUser(updated.user);
      setProfileName(updated.user.name);
      setProfileAbout(updated.user.about ?? "");
      setProfileLocation(updated.user.location ?? "");
      if (editAvatarPreview && editAvatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(editAvatarPreview);
      }
      setProfileModalOpen(false);
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update profile.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleInlineProfileSubmit(
    e: React.FormEvent<HTMLFormElement>,
  ) {
    e.preventDefault();
    if (!user) return;
    const trimmedName = profileName.trim();
    if (trimmedName.length < 2) {
      toast.error("Full name must be at least 2 characters.");
      return;
    }

    setSavingInlineProfile(true);
    try {
      const updated = await apiFetch<{ user: SessionUser }>(
        "/api/auth/profile",
        {
          method: "PATCH",
          body: JSON.stringify({
            name: trimmedName,
            about: profileAbout.trim(),
            location: profileLocation.trim(),
          }),
        },
      );
      setUser(updated.user);
      setProfileName(updated.user.name);
      setProfileAbout(updated.user.about ?? "");
      setProfileLocation(updated.user.location ?? "");
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not update profile.",
      );
    } finally {
      setSavingInlineProfile(false);
    }
  }

  async function handleRemoveAvatarDirect() {
    if (!user || !user.avatarUrl) return;
    setSavingInlineProfile(true);
    try {
      const updated = await apiFetch<{ user: SessionUser }>(
        "/api/auth/profile",
        {
          method: "PATCH",
          body: JSON.stringify({ avatarUrl: null }),
        },
      );
      setUser(updated.user);
      toast.success("Profile picture removed.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not remove photo.",
      );
    } finally {
      setSavingInlineProfile(false);
    }
  }

  const isOwner = user.role === "owner";

  const navItems: {
    id: SettingsSection;
    label: string;
    icon: typeof UserCircle;
    ownerOnly?: boolean;
  }[] = [
    { id: "profile", label: "Profile", icon: UserCircle },
    { id: "general", label: "General", icon: SlidersHorizontal },
    { id: "team", label: "Team and staff", icon: Users, ownerOnly: true },
    { id: "hours", label: "Working hours", icon: Clock, ownerOnly: true },
    { id: "booking", label: "Booking links", icon: LinkSimple },
    { id: "policy", label: "Cancellation policy", icon: Clock, ownerOnly: true },
  ];

  const visibleNav = navItems.filter((item) => !item.ownerOnly || isOwner);

  return (
    <div className="min-h-screen bg-[#000000] text-white">
      <header className="mx-auto flex w-full max-w-[1120px] items-center justify-between px-4 py-6">
        <Link
          href={business ? `/dashboard?business=${business._id}` : "/dashboard"}
          className="title-4 inline-flex items-center gap-2 rounded-lg px-2 py-1 text-[#9B9B9B] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <ArrowLeft size={16} weight="bold" />
          <span>Back to dashboard</span>
        </Link>

        <div className="flex items-center gap-2 text-white">
          <CalendarCheck size={18} weight="bold" />
          <span className="title-4">Deskflow</span>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-[1120px] flex-col gap-8 px-4 pb-16"
      >
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="heading-3 text-white">Settings</h1>
            {business && <WorkspaceSelector businesses={businesses} selected={business} path="/settings" />}
          </div>
          <p className="body-6 text-[#9B9B9B]">
            Manage your profile, team members, booking links, and security.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-12">
          {/* Cal.com style settings sidebar */}
          <aside className="md:col-span-3">
            <Card className="flex flex-col gap-2 p-3">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                if (item.id === "general") {
                  return (
                    <div key={item.id} className="flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveSection("general");
                          setGeneralOpen((prev) => !prev);
                        }}
                        className={cn(
                          "title-4 flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer",
                          active
                            ? "bg-[#272727] text-white"
                            : "text-[#9B9B9B] hover:bg-[#1F1F1F] hover:text-white",
                        )}
                      >
                        <span className="flex items-center gap-3">
                          <Icon size={18} weight="bold" />
                          <span>{item.label}</span>
                        </span>
                        <CaretDown
                          size={14}
                          weight="bold"
                          className={cn(
                            "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                            generalOpen ? "rotate-180" : "rotate-0",
                          )}
                        />
                      </button>

                      {generalOpen && (
                        <div className="ml-4 flex flex-col gap-1 pl-3">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSection("general");
                              setGeneralSubTab("theme");
                            }}
                            className={cn(
                              "caption-1 rounded-lg px-3 py-1.5 text-left transition-colors duration-300 cursor-pointer",
                              active && generalSubTab === "theme"
                                ? "bg-[#1F1F1F] text-white"
                                : "text-[#9B9B9B] hover:bg-[#1F1F1F] hover:text-white",
                            )}
                          >
                            Theme
                          </button>
                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveSection("general");
                                setGeneralSubTab("templates");
                              }}
                              className={cn(
                                "caption-1 rounded-lg px-3 py-1.5 text-left transition-colors duration-300 cursor-pointer",
                                active && generalSubTab === "templates"
                                  ? "bg-[#1F1F1F] text-white"
                                  : "text-[#9B9B9B] hover:bg-[#1F1F1F] hover:text-white",
                              )}
                            >
                              Email templates
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveSection(item.id)}
                    className={cn(
                      "title-4 flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer",
                      active
                        ? "bg-[#272727] text-white"
                        : "text-[#9B9B9B] hover:bg-[#1F1F1F] hover:text-white",
                    )}
                  >
                    <Icon size={18} weight="bold" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start"
                  onClick={handleLogout} disabled={signingOut}
                >
                  <SignOut size={16} weight="bold" />
                  <span>{signingOut ? "Signing out…" : "Sign out"}</span>
                </Button>
              </div>
            </Card>
          </aside>

          {/* Main settings panel */}
          <div className="flex flex-col gap-6 md:col-span-9">
            {activeSection === "general" && (
              <div className="flex flex-col gap-6">
                {generalSubTab === "theme" && (
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-1">
                      <h2 className="heading-5 text-white">Appearance</h2>
                      <p className="body-6 text-[#9B9B9B]">
                        Manage settings for your booking appearance
                      </p>
                    </div>

                    <Card className="p-6">
                      <div className="flex flex-col gap-5">
                        <div className="flex flex-col gap-1">
                          <h3 className="title-3 text-white">Dashboard theme</h3>
                          <p className="body-6 text-[#9B9B9B]">
                            Choose light, dark, or system theme for your
                            logged-in dashboard.
                          </p>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-3">
                          {(
                            [
                              { id: "system", label: "System default" },
                              { id: "light", label: "Light" },
                              { id: "dark", label: "Dark" },
                            ] as const
                          ).map((option) => {
                            const selected = theme === option.id;
                            return (
                              <button
                                key={option.id}
                                type="button"
                                onClick={() => setTheme(option.id)}
                                className="flex flex-col gap-2 text-left cursor-pointer focus-visible:outline-none"
                              >
                                <div
                                  className={cn(
                                    "overflow-hidden rounded-xl border-2 transition-colors duration-300",
                                    selected
                                      ? "border-white"
                                      : "border-[#313131] hover:border-[#9B9B9B]",
                                  )}
                                >
                                  {option.id === "system" ? (
                                    <div className="grid h-28 grid-cols-2">
                                      <div className="flex flex-col gap-2 bg-[#F4F4F5] p-3">
                                        <div className="flex items-center gap-1.5">
                                          <span className="h-2 w-2 rounded bg-[#181818]" />
                                          <span className="h-1.5 w-8 rounded bg-[#D4D4D8]" />
                                        </div>
                                        <div className="flex flex-col gap-1.5 pt-1">
                                          <span className="h-1.5 w-10 rounded bg-[#D4D4D8]" />
                                          <span className="h-1.5 w-8 rounded bg-[#E4E4E7]" />
                                          <span className="h-1.5 w-9 rounded bg-[#E4E4E7]" />
                                        </div>
                                      </div>
                                      <div className="flex flex-col gap-2 bg-[#1F1F1F] p-3">
                                        <div className="flex items-center gap-1.5">
                                          <span className="h-2 w-2 rounded bg-white" />
                                          <span className="h-1.5 w-8 rounded bg-[#3F3F46]" />
                                        </div>
                                        <div className="flex flex-col gap-1.5 pt-1">
                                          <span className="h-1.5 w-10 rounded bg-[#3F3F46]" />
                                          <span className="h-1.5 w-8 rounded bg-[#27272A]" />
                                          <span className="h-1.5 w-9 rounded bg-[#27272A]" />
                                        </div>
                                      </div>
                                    </div>
                                  ) : (
                                    <div
                                      className={cn(
                                        "grid h-28 grid-cols-12",
                                        option.id === "light"
                                          ? "bg-[#F4F4F5]"
                                          : "bg-[#1F1F1F]",
                                      )}
                                    >
                                      <div
                                        className={cn(
                                          "col-span-4 flex flex-col gap-2 p-2.5",
                                          option.id === "light"
                                            ? "bg-[#E4E4E7]"
                                            : "bg-[#181818]",
                                        )}
                                      >
                                        <div className="flex items-center gap-1">
                                          <span
                                            className={cn(
                                              "h-2 w-2 rounded",
                                              option.id === "light"
                                                ? "bg-[#181818]"
                                                : "bg-white",
                                            )}
                                          />
                                          <span
                                            className={cn(
                                              "h-1.5 w-6 rounded",
                                              option.id === "light"
                                                ? "bg-[#A1A1AA]"
                                                : "bg-[#3F3F46]",
                                            )}
                                          />
                                        </div>
                                        <span
                                          className={cn(
                                            "h-1.5 w-8 rounded",
                                            option.id === "light"
                                              ? "bg-[#D4D4D8]"
                                              : "bg-[#27272A]",
                                          )}
                                        />
                                        <span
                                          className={cn(
                                            "h-1.5 w-7 rounded",
                                            option.id === "light"
                                              ? "bg-[#D4D4D8]"
                                              : "bg-[#27272A]",
                                          )}
                                        />
                                      </div>
                                      <div className="col-span-8 flex flex-col gap-2 p-2.5">
                                        <span
                                          className={cn(
                                            "h-2 w-10 rounded",
                                            option.id === "light"
                                              ? "bg-[#D4D4D8]"
                                              : "bg-[#3F3F46]",
                                          )}
                                        />
                                        <div
                                          className={cn(
                                            "flex flex-col gap-1.5 rounded-lg p-2",
                                            option.id === "light"
                                              ? "bg-[#FFFFFF]"
                                              : "bg-[#272727]",
                                          )}
                                        >
                                          <span
                                            className={cn(
                                              "h-1.5 w-14 rounded",
                                              option.id === "light"
                                                ? "bg-[#D4D4D8]"
                                                : "bg-[#3F3F46]",
                                            )}
                                          />
                                          <span
                                            className={cn(
                                              "h-1.5 w-10 rounded",
                                              option.id === "light"
                                                ? "bg-[#E4E4E7]"
                                                : "bg-[#313131]",
                                            )}
                                          />
                                          <span
                                            className={cn(
                                              "h-1.5 w-12 rounded",
                                              option.id === "light"
                                                ? "bg-[#E4E4E7]"
                                                : "bg-[#313131]",
                                            )}
                                          />
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>

                                <div className="flex items-center gap-2">
                                  <span
                                    className={cn(
                                      "flex h-4 w-4 items-center justify-center rounded-full border",
                                      selected
                                        ? "border-white bg-white"
                                        : "border-[#313131] bg-transparent",
                                    )}
                                  >
                                    {selected && (
                                      <span className="h-1.5 w-1.5 rounded-full bg-black" />
                                    )}
                                  </span>
                                  <span
                                    className={cn(
                                      "caption-1",
                                      selected ? "text-white" : "text-[#9B9B9B]",
                                    )}
                                  >
                                    {option.label}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex justify-end pt-1">
                          <Button
                            type="button"
                            size="sm"
                            disabled={savingTheme}
                            onClick={() => void handleSaveTheme()}
                          >
                            {savingTheme ? "Updating..." : "Update"}
                          </Button>
                        </div>
                      </div>
                    </Card>
                  </div>
                )}

                {generalSubTab === "templates" && isOwner && business && (
                  <Card className="p-6">
                    <form
                      onSubmit={handleSaveTemplates}
                      className="flex flex-col gap-5"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <EnvelopeSimple size={20} weight="bold" />
                          <h2 className="heading-5 text-white">
                            Booking status email templates
                          </h2>
                        </div>
                        <p className="body-6 text-[#9B9B9B]">
                          Customize the email sent via n8n when an appointment
                          is confirmed, completed, cancelled, or marked no show.
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { id: "confirmed", label: "Confirmed" },
                            { id: "completed", label: "Completed" },
                            { id: "cancelled", label: "Cancelled" },
                            { id: "no_show", label: "No show" },
                          ] as const
                        ).map((item) => (
                          <Button
                            key={item.id}
                            type="button"
                            size="xsm"
                            variant={
                              activeTemplateStatus === item.id
                                ? "default"
                                : "secondary"
                            }
                            onClick={() => setActiveTemplateStatus(item.id)}
                          >
                            {item.label}
                          </Button>
                        ))}
                      </div>

                      <div className="flex flex-col gap-4 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                        <div className="flex flex-col gap-2">
                          <label
                            htmlFor="tpl-subject"
                            className="title-4 text-white"
                          >
                            Email subject
                          </label>
                          <Input
                            id="tpl-subject"
                            value={templates[activeTemplateStatus].subject}
                            onChange={(e) =>
                              setTemplates((prev) => ({
                                ...prev,
                                [activeTemplateStatus]: {
                                  ...prev[activeTemplateStatus],
                                  subject: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>

                        <div className="flex flex-col gap-2">
                          <label
                            htmlFor="tpl-body"
                            className="title-4 text-white"
                          >
                            Email message
                          </label>
                          <textarea
                            id="tpl-body"
                            rows={4}
                            value={templates[activeTemplateStatus].body}
                            onChange={(e) =>
                              setTemplates((prev) => ({
                                ...prev,
                                [activeTemplateStatus]: {
                                  ...prev[activeTemplateStatus],
                                  body: e.target.value,
                                },
                              }))
                            }
                            className="body-6 w-full rounded-lg border border-[#313131] bg-[#181818] px-3 py-2 text-white placeholder:text-[#9B9B9B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
                          />
                        </div>

                        <p className="caption-5 font-mono text-[#9B9B9B]">
                          Variables: {"{{customerName}}"}, {"{{serviceName}}"},{" "}
                          {"{{businessName}}"}, {"{{startTime}}"},{" "}
                          {"{{manageUrl}}"}
                        </p>
                      </div>

                      <div>
                        <Button
                          type="submit"
                          size="sm"
                          disabled={savingGeneral}
                        >
                          {savingGeneral ? "Saving..." : "Save email templates"}
                        </Button>
                      </div>
                    </form>
                  </Card>
                )}
              </div>
            )}

            {activeSection === "profile" && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="heading-5 text-white">Profile</h2>
                    <p className="body-6 text-[#9B9B9B]">
                      Manage settings for your Deskflow profile
                    </p>
                  </div>
                  <Badge className="font-mono">{user.role}</Badge>
                </div>

                <Card className="p-6">
                  <form
                    onSubmit={handleInlineProfileSubmit}
                    className="flex flex-col gap-5"
                  >
                    {/* Profile picture */}
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={openProfileModal}
                        title="Upload avatar"
                        className="group relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#313131] bg-[#1F1F1F] text-white cursor-pointer"
                      >
                        {user.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={user.avatarUrl}
                            alt={user.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="title-1">
                            {getInitials(user.name)}
                          </span>
                        )}
                        <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
                          <Camera size={18} weight="bold" />
                        </span>
                      </button>

                      <div className="flex flex-col gap-2">
                        <span className="title-4 text-white">
                          Profile picture
                        </span>
                        <div className="flex items-center gap-3">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={openProfileModal}
                          >
                            Upload avatar
                          </Button>
                          {user.avatarUrl && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveAvatarDirect()}
                              disabled={savingInlineProfile}
                              className="title-5 text-[#9B9B9B] transition-colors hover:text-white cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Username / Booking slug */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="profile-username"
                        className="title-4 text-white"
                      >
                        Username
                      </label>
                      <div className="flex h-11 items-center overflow-hidden rounded-lg border border-[#313131] bg-[#1F1F1F]">
                        <span className="flex h-full items-center border-r border-[#313131] bg-[#181818] px-3 font-mono text-sm text-[#9B9B9B]">
                          deskflow/
                        </span>
                        <input
                          id="profile-username"
                          value={
                            business?.slug ??
                            user.businessName
                              .toLowerCase()
                              .replace(/[^a-z0-9]+/g, "-")
                          }
                          readOnly
                          className="h-full w-full bg-transparent px-3 text-sm text-white outline-none"
                        />
                      </div>
                      <p className="caption-4 text-[#9B9B9B]">
                        Tip: Share your public booking page at{" "}
                        <span className="font-mono text-white">
                          /{business?.slug ?? "your-slug"}/book
                        </span>
                        .
                      </p>
                    </div>

                    {/* Full name */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="profile-full-name"
                        className="title-4 text-white"
                      >
                        Full name
                      </label>
                      <Input
                        id="profile-full-name"
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        placeholder="Your full name"
                        required
                        minLength={2}
                        maxLength={80}
                      />
                    </div>

                    {/* Email */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="profile-email"
                        className="title-4 text-white"
                      >
                        Email
                      </label>
                      <div className="flex h-11 items-center justify-between gap-2 rounded-lg border border-[#313131] bg-[#1F1F1F] px-3">
                        <input
                          id="profile-email"
                          value={user.email}
                          readOnly
                          className="w-full bg-transparent text-sm text-white outline-none"
                        />
                        <span className="shrink-0 rounded-md bg-[#2563EB]/20 px-2 py-0.5 text-xs font-medium text-[#60A5FA]">
                          Primary
                        </span>
                      </div>
                    </div>

                    {/* About */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="profile-about"
                        className="title-4 text-white"
                      >
                        About
                      </label>
                      <div className="overflow-hidden rounded-lg border border-[#313131] bg-[#1F1F1F] focus-within:border-[#4A4A4A]">
                        <div className="flex items-center justify-between border-b border-[#313131] bg-[#181818] px-3 py-2 text-xs text-[#9B9B9B]">
                          <span>Bio</span>
                          <span className="font-mono">
                            {profileAbout.length}/500
                          </span>
                        </div>
                        <textarea
                          id="profile-about"
                          rows={4}
                          maxLength={500}
                          value={profileAbout}
                          onChange={(e) => setProfileAbout(e.target.value)}
                          placeholder="Tell customers a little about yourself or your practice..."
                          className="w-full resize-y bg-transparent p-3 text-sm text-white placeholder:text-[#737373] outline-none"
                        />
                      </div>
                    </div>

                    {/* Location */}
                    <div className="flex flex-col gap-1.5">
                      <label
                        htmlFor="profile-location"
                        className="title-4 text-white"
                      >
                        Location
                      </label>
                      <Input
                        id="profile-location"
                        value={profileLocation}
                        onChange={(e) => setProfileLocation(e.target.value)}
                        placeholder="London, UK"
                        maxLength={120}
                      />
                    </div>

                    <div className="flex items-center justify-between border-t border-[#313131] pt-4">
                      <div className="flex items-center gap-2 text-xs text-[#9B9B9B]">
                        <Globe size={14} weight="bold" />
                        <span className="font-mono">
                          {business?.timezone ?? "UTC"}
                        </span>
                      </div>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={savingInlineProfile}
                      >
                        {savingInlineProfile ? "Updating..." : "Update"}
                      </Button>
                    </div>
                  </form>
                </Card>
              </div>
            )}

            {activeSection === "team" && isOwner && (
              <div className="flex flex-col gap-6">
                {!business ? (
                  <Card className="flex flex-col items-start gap-3 p-6">
                    <h2 className="heading-5 text-white">
                      Create your workspace first
                    </h2>
                    <p className="body-6 text-[#9B9B9B]">
                      Set up your business workspace in the dashboard before
                      inviting team members.
                    </p>
                    <Button asChild size="sm">
                      <Link href="/dashboard">Open dashboard</Link>
                    </Button>
                  </Card>
                ) : (
                  <>
                    <Card className="p-6">
                      <form
                        onSubmit={handleCreateStaff}
                        className="flex flex-col gap-4"
                      >
                        <div className="flex flex-col gap-1">
                          <h2 className="heading-5 text-white">
                            Invite team member
                          </h2>
                          <p className="body-6 text-[#9B9B9B]">
                            Add an email to send an invite link and assign which
                            services this specialist handles.
                          </p>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-3">
                          <div className="flex flex-col gap-2">
                            <label
                              htmlFor="staff-name"
                              className="title-4 text-white"
                            >
                              Full name
                            </label>
                            <Input
                              id="staff-name"
                              placeholder="Dr. Elena Morales"
                              value={staffName}
                              onChange={(e) => setStaffName(e.target.value)}
                            />
                          </div>

                          <div className="flex flex-col gap-2">
                            <label
                              htmlFor="staff-role"
                              className="title-4 text-white"
                            >
                              Role title
                            </label>
                            <Input
                              id="staff-role"
                              placeholder="Senior Dentist"
                              value={staffRole}
                              onChange={(e) => setStaffRole(e.target.value)}
                            />
                          </div>

                          <div className="flex flex-col gap-2">
                            <label
                              htmlFor="staff-email"
                              className="title-4 text-white"
                            >
                              Email (for invite)
                            </label>
                            <Input
                              id="staff-email"
                              type="email"
                              placeholder="elena@harbordental.com"
                              value={staffEmail}
                              onChange={(e) => setStaffEmail(e.target.value)}
                            />
                          </div>
                        </div>

                        {services.length > 0 && (
                          <div className="flex flex-col gap-2">
                            <span className="title-4 text-white">
                              Assigned services (leave empty for all services)
                            </span>
                            <div className="flex flex-wrap gap-2">
                              {services.map((svc) => {
                                const checked = selectedServiceIds.includes(
                                  svc._id,
                                );
                                return (
                                  <button
                                    key={svc._id}
                                    type="button"
                                    onClick={() =>
                                      toggleNewStaffService(svc._id)
                                    }
                                    className={cn(
                                      "caption-4 rounded-lg border px-3 py-1.5 transition-colors duration-300 cursor-pointer",
                                      checked
                                        ? "border-white bg-white text-black"
                                        : "border-[#313131] bg-[#1F1F1F] text-[#9B9B9B] hover:text-white",
                                    )}
                                  >
                                    {svc.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div>
                          <Button
                            type="submit"
                            size="sm"
                            disabled={creatingStaff}
                          >
                            <Plus size={16} weight="bold" />
                            <span>
                              {creatingStaff
                                ? "Adding..."
                                : "Add and invite member"}
                            </span>
                          </Button>
                        </div>
                      </form>
                    </Card>

                    <Card className="p-6">
                      <div className="flex flex-col gap-4">
                        <h2 className="heading-5 text-white">
                          Team specialists
                        </h2>
                        {staffList.length === 0 ? (
                          <div className="rounded-lg border border-[#313131] bg-[#1F1F1F] p-6 text-center">
                            <p className="title-3 text-white">
                              No team members yet
                            </p>
                            <p className="body-6 mt-1 text-[#9B9B9B]">
                              Invite your first specialist above to assign
                              services.
                            </p>
                          </div>
                        ) : (
                          <div className="flex flex-col gap-4">
                            {staffList.map((member) => (
                              <div
                                key={member._id}
                                className="flex flex-col gap-3 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div className="flex flex-col gap-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="title-3 text-white">
                                        {member.name}
                                      </span>
                                      <Badge className="font-mono">
                                        {member.isActive ? "Active" : "Paused"}
                                      </Badge>
                                      {member.inviteStatus &&
                                        member.inviteStatus !== "none" && (
                                          <Badge className="font-mono">
                                            Invite {member.inviteStatus}
                                          </Badge>
                                        )}
                                    </div>
                                    <span className="caption-2 text-[#9B9B9B]">
                                      {member.roleTitle ?? "Specialist"}
                                      {member.email ? ` · ${member.email}` : ""}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2">
                                    {member.email &&
                                      member.inviteStatus !== "accepted" && (
                                        <Button
                                          type="button"
                                          size="xsm"
                                          variant="secondary"
                                          onClick={() =>
                                            void handleResendInvite(member)
                                          }
                                        >
                                          Resend invite
                                        </Button>
                                      )}
                                    <Button
                                      type="button"
                                      size="xsm"
                                      variant="secondary"
                                      onClick={() =>
                                        void handleToggleStaff(member)
                                      }
                                    >
                                      {member.isActive ? "Pause" : "Activate"}
                                    </Button>
                                    <ConfirmAction title={`Remove ${member.name}?`} description="This removes the team member and their access to this workspace. Pause them instead if they may return." confirm="Remove member" onConfirm={()=>handleDeleteStaff(member._id,member.name)}>
                                      <Button type="button" size="xsm" variant="ghost">Delete</Button>
                                    </ConfirmAction>
                                  </div>
                                </div>

                                {services.length > 0 && (
                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <span className="caption-5 text-[#9B9B9B]">
                                      Services:
                                    </span>
                                    {services.map((svc) => {
                                      const assigned =
                                        member.serviceIds?.includes(svc._id) ??
                                        false;
                                      return (
                                        <button
                                          key={svc._id}
                                          type="button"
                                          onClick={() =>
                                            void handleToggleMemberService(
                                              member,
                                              svc._id,
                                            )
                                          }
                                          className={cn(
                                            "caption-5 rounded-lg border px-2 py-1 transition-colors duration-300 cursor-pointer",
                                            assigned
                                              ? "border-white bg-white text-black"
                                              : "border-[#313131] bg-[#181818] text-[#9B9B9B] hover:text-white",
                                          )}
                                        >
                                          {svc.name}
                                        </button>
                                      );
                                    })}
                                    {(member.serviceIds?.length ?? 0) === 0 && (
                                      <span className="caption-5 text-[#9B9B9B]">
                                        (All services)
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </Card>
                  </>
                )}
              </div>
            )}

            {activeSection === "hours" && isOwner && (
              <Card className="p-6">
                {!business ? (
                  <div className="flex flex-col items-start gap-3">
                    <h2 className="heading-5 text-white">
                      Create your workspace first
                    </h2>
                    <p className="body-6 text-[#9B9B9B]">
                      Set up your business workspace in the dashboard before
                      configuring weekly hours.
                    </p>
                    <Button asChild size="sm">
                      <Link href="/dashboard">Open dashboard</Link>
                    </Button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSaveWorkingHours}
                    className="flex flex-col gap-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-col gap-1">
                        <h2 className="heading-5 text-white">Working hours</h2>
                        <p className="body-6 text-[#9B9B9B]">
                          Set when customers can book appointments ({business.timezone}).
                        </p>
                      </div>
                      <Button type="submit" size="sm" disabled={savingHours}>
                        {savingHours ? "Saving..." : "Save hours"}
                      </Button>
                    </div>

                    <div className="flex flex-col gap-2.5">
                      {WEEKDAYS.map(({ dayOfWeek, label }) => {
                        const day =
                          workingHours.find((d) => d.dayOfWeek === dayOfWeek) ?? {
                            dayOfWeek,
                            openTime: "09:00",
                            closeTime: "17:00",
                            isClosed: false,
                          };
                        return (
                          <div
                            key={dayOfWeek}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#313131] bg-[#1F1F1F] px-4 py-3"
                          >
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  updateWorkingDay(dayOfWeek, {
                                    isClosed: !day.isClosed,
                                  })
                                }
                                className={cn(
                                  "w-16 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                                  day.isClosed
                                    ? "border-[#313131] bg-[#181818] text-[#9B9B9B]"
                                    : "border-white bg-white text-black",
                                )}
                              >
                                {day.isClosed ? "Closed" : "Open"}
                              </button>
                              <span className="title-4 w-24 text-white">
                                {label}
                              </span>
                            </div>

                            {day.isClosed ? (
                              <span className="caption-4 font-mono text-[#9B9B9B]">
                                Unavailable
                              </span>
                            ) : (
                              <div className="flex items-center gap-2">
                                <input
                                  type="time"
                                  aria-label={`${label} opening time`}
                                  value={day.openTime}
                                  onChange={(e) =>
                                    updateWorkingDay(dayOfWeek, {
                                      openTime: e.target.value,
                                    })
                                  }
                                  className="h-9 rounded-lg border border-[#313131] bg-[#181818] px-2.5 font-mono text-sm text-white outline-none focus:border-[#4A4A4A]"
                                />
                                <span className="text-xs text-[#9B9B9B]">
                                  to
                                </span>
                                <input
                                  type="time"
                                  aria-label={`${label} closing time`}
                                  value={day.closeTime}
                                  onChange={(e) =>
                                    updateWorkingDay(dayOfWeek, {
                                      closeTime: e.target.value,
                                    })
                                  }
                                  className="h-9 rounded-lg border border-[#313131] bg-[#181818] px-2.5 font-mono text-sm text-white outline-none focus:border-[#4A4A4A]"
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </form>
                )}
              </Card>
            )}

            {activeSection === "booking" && (
              <Card className="p-6">
                <div className="flex flex-col gap-6">
                  <div className="flex flex-col gap-1">
                    <h2 className="heading-5 text-white">
                      Public booking links
                    </h2>
                    <p className="body-6 text-[#9B9B9B]">
                      Share these Cal.com style links so customers can book
                      slots or request callbacks.
                    </p>
                  </div>

                  {!business ? (
                    <div className="flex flex-col items-start gap-3 rounded-xl border border-[#313131] bg-[#1F1F1F] p-5">
                      <span className="title-3 text-white">
                        No business workspace yet
                      </span>
                      <p className="body-6 text-[#9B9B9B]">
                        Create your business workspace in the dashboard to
                        generate your public booking link.
                      </p>
                      <Button asChild size="sm">
                        <Link href="/dashboard">Create workspace</Link>
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                        <div className="flex flex-col gap-1">
                          <span className="title-4 text-white">
                            Appointment booking link
                          </span>
                          <span className="caption-1 font-mono text-[#9B9B9B]">
                            /{business.slug}/book
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => copyLink(`/${business.slug}/book`)}
                          >
                            <Copy size={14} weight="bold" />
                            <span>Copy</span>
                          </Button>
                          <Button asChild size="sm">
                            <Link href={`/${business.slug}/book`}>
                              <span>Open</span>
                              <ArrowSquareOut size={14} weight="bold" />
                            </Link>
                          </Button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                        <div className="flex flex-col gap-1">
                          <span className="title-4 text-white">
                            Lead capture link
                          </span>
                          <span className="caption-1 font-mono text-[#9B9B9B]">
                            /{business.slug}/contact
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                              copyLink(`/${business.slug}/contact`)
                            }
                          >
                            <Copy size={14} weight="bold" />
                            <span>Copy</span>
                          </Button>
                          <Button asChild variant="secondary" size="sm">
                            <Link href={`/${business.slug}/contact`}>
                              <span>Open</span>
                              <ArrowSquareOut size={14} weight="bold" />
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </Card>
            )}

            {activeSection === "policy" && isOwner && business && (
              <Card className="p-6">
                <form
                  onSubmit={handleSavePolicy}
                  className="flex flex-wrap items-end justify-between gap-4"
                >
                  <div className="flex max-w-md flex-col gap-1">
                    <h2 className="heading-5 text-white">
                      Cancellation policy
                    </h2>
                    <p className="body-6 text-[#9B9B9B]">
                      Minimum hours before an appointment for free rescheduling
                      and deposit refunds (0 allows anytime).
                    </p>
                  </div>

                  <div className="flex items-end gap-3">
                    <div className="flex flex-col gap-2">
                      <label
                        htmlFor="cancel-window-hours"
                        className="caption-4 text-white"
                      >
                        Window (hours)
                      </label>
                      <Input
                        id="cancel-window-hours"
                        type="number"
                        min={0}
                        value={cancelWindowHours}
                        onChange={(e) => setCancelWindowHours(e.target.value)}
                        className="w-28"
                      />
                    </div>
                    <Button type="submit" size="sm" disabled={savingPolicy}>
                      {savingPolicy ? "Saving..." : "Save policy"}
                    </Button>
                  </div>
                </form>
              </Card>
            )}
          </div>
        </div>
      </main>

      {profileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-profile-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#313131] bg-[#181818] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 id="edit-profile-title" className="heading-5 text-white">
                Edit profile
              </h2>
              <button
                type="button"
                onClick={closeProfileModal}
                disabled={savingProfile}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#9B9B9B] transition-colors hover:bg-[#272727] hover:text-white cursor-pointer"
              >
                <X size={18} weight="bold" />
              </button>
            </div>

            <form
              onSubmit={handleSaveProfile}
              className="mt-5 flex flex-col gap-5"
            >
              <div className="flex items-center gap-4">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#313131] bg-[#1F1F1F] text-white">
                  {editAvatarPreview && !removeAvatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={editAvatarPreview}
                      alt={editName || user.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="heading-5">
                      {getInitials(editName || user.name)}
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={handleAvatarFileChange}
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={savingProfile}
                    >
                      <Camera size={14} weight="bold" />
                      <span>
                        {editAvatarPreview && !removeAvatar
                          ? "Change photo"
                          : "Upload photo"}
                      </span>
                    </Button>
                    {editAvatarPreview && !removeAvatar && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditAvatarFile(null);
                          setEditAvatarPreview(null);
                          setRemoveAvatar(true);
                          if (avatarInputRef.current) {
                            avatarInputRef.current.value = "";
                          }
                        }}
                        disabled={savingProfile}
                      >
                        <Trash size={14} weight="bold" />
                        <span>Remove</span>
                      </Button>
                    )}
                  </div>
                  <span className="caption-4 text-[#9B9B9B]">
                    PNG, JPG, WebP or GIF up to 5 MB.
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="edit-profile-name" className="title-4 text-white">
                  Full name
                </label>
                <Input
                  id="edit-profile-name"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Your name"
                  required
                  minLength={2}
                  maxLength={80}
                />
              </div>

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="edit-profile-email"
                  className="title-4 text-[#9B9B9B]"
                >
                  Email address
                </label>
                <Input
                  id="edit-profile-email"
                  value={user.email}
                  disabled
                  className="opacity-60"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={closeProfileModal}
                  disabled={savingProfile}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={savingProfile}>
                  {savingProfile
                    ? editAvatarFile
                      ? "Uploading & saving..."
                      : "Saving..."
                    : "Save changes"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
