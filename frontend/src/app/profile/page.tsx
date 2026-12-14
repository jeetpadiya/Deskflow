"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowClockwise,
  ArrowLeft,
  CalendarCheck,
  ShieldCheck,
  SignOut,
  UserCircle,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface ProfileUser {
  id: string;
  name: string;
  businessName: string;
  email: string;
  role: string;
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = React.useState<ProfileUser | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);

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
        if (active) {
          setUser(data.user);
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
      toast.success("Access token rotated from refresh cookie.");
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

  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center bg-[#000000] px-4 py-12 text-white"
    >
      <div className="flex w-full max-w-lg flex-col gap-6">
        <div className="flex items-center justify-between">
          <Link
            href={user ? "/dashboard" : "/"}
            className="title-4 inline-flex items-center gap-2 rounded-lg px-2 py-1 text-[#9B9B9B] transition-colors duration-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <ArrowLeft size={16} weight="bold" />
            <span>{user ? "Back to dashboard" : "Back to home"}</span>
          </Link>
          <div className="flex items-center gap-2 text-white">
            <CalendarCheck size={18} weight="bold" />
            <span className="title-4">Deskflow</span>
          </div>
        </div>

        <Card className="p-6">
          {loading ? (
            <div className="flex flex-col gap-4" aria-label="Loading profile">
              <div className="h-6 w-40 animate-pulse rounded-lg bg-[#272727]" />
              <div className="h-20 w-full animate-pulse rounded-lg bg-[#272727]" />
              <div className="h-10 w-32 animate-pulse rounded-lg bg-[#272727]" />
            </div>
          ) : !user ? (
            <div className="flex flex-col items-start gap-4">
              <h1 className="heading-4 text-white">Sign in required</h1>
              <p className="body-6 text-[#9B9B9B]">
                Your session cookie is missing or expired. Sign in to view your
                profile.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="md">
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button asChild variant="secondary" size="md">
                  <Link href="/register">Create account</Link>
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#313131] bg-[#1F1F1F]">
                    <UserCircle size={26} weight="bold" />
                  </div>
                  <div className="flex flex-col">
                    <h1 className="heading-5 text-white">{user.name}</h1>
                    <span className="caption-2 text-[#9B9B9B]">{user.email}</span>
                  </div>
                </div>
                <Badge>
                  <ShieldCheck size={14} weight="bold" />
                  <span>HS256 cookie auth</span>
                </Badge>
              </div>

              <div className="grid gap-3 rounded-lg border border-[#313131] bg-[#1F1F1F] p-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1">
                  <span className="caption-4 text-[#9B9B9B]">Business name</span>
                  <span className="title-4 text-white">{user.businessName}</span>
                </div>
                <div className="flex flex-col gap-1">
                  <span className="caption-4 text-[#9B9B9B]">Role</span>
                  <span className="title-4 font-mono text-white">{user.role}</span>
                </div>
                <div className="flex flex-col gap-1 sm:col-span-2">
                  <span className="caption-4 text-[#9B9B9B]">Account ID</span>
                  <span className="caption-1 font-mono text-white">{user.id}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <Button asChild size="sm">
                    <Link href="/dashboard">Open dashboard</Link>
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={refreshing}
                    onClick={handleRefreshSession}
                  >
                    <ArrowClockwise size={16} weight="bold" />
                    <span>{refreshing ? "Refreshing..." : "Refresh session"}</span>
                  </Button>
                </div>

                <Button type="button" variant="ghost" size="sm" onClick={handleLogout}>
                  <SignOut size={16} weight="bold" />
                  <span>Log out</span>
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}
