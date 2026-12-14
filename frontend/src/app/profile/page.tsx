"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowClockwise,
  ArrowLeft,
  ArrowSquareOut,
  CalendarCheck,
  Copy,
  Globe,
  LinkSimple,
  ShieldCheck,
  SignOut,
  UserCircle,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { Business } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ProfileUser {
  id: string;
  name: string;
  businessName: string;
  email: string;
  role: string;
}

type ProfileSection = "profile" | "booking" | "security";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DF";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = React.useState<ProfileUser | null>(null);
  const [business, setBusiness] = React.useState<Business | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [activeSection, setActiveSection] =
    React.useState<ProfileSection>("profile");

  React.useEffect(() => {
    let active = true;

    async function fetchProfile() {
      try {
        let res = await fetch("/api/auth/profile", {
          credentials: "include",
        });

        if (res.status === 401) {
          const refreshRes = await fetch("/api/auth/refresh", {
            method: "POST",
            credentials: "include",
          });

          if (refreshRes.ok) {
            res = await fetch("/api/auth/profile", {
              credentials: "include",
            });
          }
        }

        if (!active) return;

        if (!res.ok) {
          setUser(null);
          return;
        }

        const data = (await res.json()) as { user: ProfileUser };
        if (!active) return;
        setUser(data.user);

        const bizRes = await fetch("/api/businesses", {
          credentials: "include",
        });
        if (bizRes.ok && active) {
          const businesses = (await bizRes.json()) as Business[];
          setBusiness(businesses[0] ?? null);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void fetchProfile();
    return () => {
      active = false;
    };
  }, []);

  async function handleRefreshSession() {
    setRefreshing(true);
    try {
      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) {
        toast.error("Session expired. Please sign in again.");
        router.push("/login");
        return;
      }
      const data = (await res.json()) as { user: ProfileUser };
      setUser(data.user);
      toast.success("Session token rotated.");
    } catch {
      toast.error("Unable to reach server to refresh session.");
    } finally {
      setRefreshing(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
    toast.success("Signed out.");
    router.push("/login");
  }

  function copyLink(path: string) {
    const fullUrl = `${window.location.origin}${path}`;
    void navigator.clipboard.writeText(fullUrl);
    toast.success(`Copied ${fullUrl}`);
  }

  if (loading) {
    return (
      <main
        id="main-content"
        className="mx-auto flex min-h-screen w-full max-w-[1040px] flex-col gap-6 px-4 py-12 text-white"
      >
        <div className="h-8 w-44 animate-pulse rounded-lg bg-[#181818]" />
        <div className="grid gap-6 md:grid-cols-12">
          <div className="h-48 animate-pulse rounded-3xl bg-[#181818] md:col-span-4" />
          <div className="h-80 animate-pulse rounded-3xl bg-[#181818] md:col-span-8" />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main
        id="main-content"
        className="flex min-h-screen items-center justify-center bg-[#000000] px-4 py-12 text-white"
      >
        <Card className="flex max-w-md flex-col items-start gap-4 p-8">
          <h1 className="heading-4 text-white">Sign in required</h1>
          <p className="body-6 text-[#9B9B9B]">
            Your session cookie is missing or expired. Sign in to view your
            profile settings.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="md">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild variant="secondary" size="md">
              <Link href="/register">Create account</Link>
            </Button>
          </div>
        </Card>
      </main>
    );
  }

  const navItems: {
    id: ProfileSection;
    label: string;
    icon: typeof UserCircle;
  }[] = [
    { id: "profile", label: "Profile", icon: UserCircle },
    { id: "booking", label: "Booking links", icon: LinkSimple },
    { id: "security", label: "Security", icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-[#000000] text-white">
      <header className="mx-auto flex w-full max-w-[1040px] items-center justify-between px-4 py-6">
        <Link
          href="/dashboard"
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
        className="mx-auto flex w-full max-w-[1040px] flex-col gap-8 px-4 pb-16"
      >
        <div className="flex flex-col gap-2">
          <h1 className="heading-3 text-white">Profile settings</h1>
          <p className="body-6 text-[#9B9B9B]">
            Manage your account details, public booking links, and cookie
            session.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-12">
          {/* Cal.com style settings sidebar */}
          <aside className="md:col-span-4">
            <Card className="flex flex-col gap-2 p-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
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
                  onClick={handleLogout}
                >
                  <SignOut size={16} weight="bold" />
                  <span>Sign out</span>
                </Button>
              </div>
            </Card>
          </aside>

          {/* Main settings panel */}
          <div className="flex flex-col gap-6 md:col-span-8">
            {activeSection === "profile" && (
              <Card className="p-6">
                <div className="flex flex-col gap-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <div className="title-1 flex h-14 w-14 items-center justify-center rounded-full border border-[#313131] bg-[#1F1F1F] text-white">
                        {getInitials(user.name)}
                      </div>
                      <div className="flex flex-col gap-1">
                        <h2 className="heading-5 text-white">{user.name}</h2>
                        <span className="body-6 text-[#9B9B9B]">
                          {user.email}
                        </span>
                      </div>
                    </div>

                    <Badge className="font-mono">{user.role}</Badge>
                  </div>

                  <div className="grid gap-4 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1">
                      <span className="caption-4 text-[#9B9B9B]">Full name</span>
                      <span className="title-4 text-white">{user.name}</span>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="caption-4 text-[#9B9B9B]">
                        Email address
                      </span>
                      <span className="title-4 text-white">{user.email}</span>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="caption-4 text-[#9B9B9B]">
                        Workspace name
                      </span>
                      <span className="title-4 text-white">
                        {business?.name ?? user.businessName}
                      </span>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="caption-4 text-[#9B9B9B]">Timezone</span>
                      <div className="flex items-center gap-2 text-white">
                        <Globe size={14} weight="bold" className="text-[#9B9B9B]" />
                        <span className="title-4 font-mono">
                          {business?.timezone ?? "UTC"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="caption-2 text-[#9B9B9B]">
                      Manage services, hours, and webhooks in your workspace.
                    </span>
                    <Button asChild size="sm">
                      <Link href="/dashboard">Open dashboard</Link>
                    </Button>
                  </div>
                </div>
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

            {activeSection === "security" && (
              <Card className="p-6">
                <div className="flex flex-col gap-6">
                  <div className="flex flex-col gap-1">
                    <h2 className="heading-5 text-white">
                      Session and security
                    </h2>
                    <p className="body-6 text-[#9B9B9B]">
                      Your session uses HS256 signed httpOnly cookies with
                      refresh token rotation.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#313131] bg-[#1F1F1F] p-4">
                    <div className="flex flex-col gap-1">
                      <span className="title-4 text-white">
                        Active cookie session
                      </span>
                      <span className="caption-2 text-[#9B9B9B]">
                        15 minute access token · 7 day rotating refresh token
                      </span>
                    </div>
                    <Badge>
                      <ShieldCheck size={14} weight="bold" />
                      <span>Verified</span>
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={refreshing}
                      onClick={handleRefreshSession}
                    >
                      <ArrowClockwise size={16} weight="bold" />
                      <span>
                        {refreshing ? "Rotating..." : "Rotate session token"}
                      </span>
                    </Button>

                    <Button type="button" size="sm" onClick={handleLogout}>
                      <SignOut size={16} weight="bold" />
                      <span>Sign out</span>
                    </Button>
                  </div>
                </div>
              </Card>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
