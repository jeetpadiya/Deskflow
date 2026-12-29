"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError, apiFetch } from "@/lib/api";
import type { Business } from "@/lib/types";

export interface SessionUser {
  id: string;
  name: string;
  businessName: string;
  email: string;
  role: "owner" | "staff";
  businessId?: string;
  staffId?: string;
  avatarUrl?: string | null;
  about?: string;
  location?: string;
}

export interface WorkspaceProps {
  account: SessionUser;
  businesses: Business[];
  selected: Business | null;
}

export function LoadingWorkspace() {
  return (
    <main id="main-content" role="status" className="mx-auto flex min-h-screen w-full max-w-[1120px] flex-col gap-6 px-4 py-12">
      <span className="sr-only">Loading workspace</span>
      <div className="h-10 w-56 animate-pulse rounded-lg bg-[#181818]" />
      <div className="grid gap-4 md:grid-cols-3">
        {[1,2,3].map(i => <div key={i} className="h-28 animate-pulse rounded-3xl bg-[#181818]" />)}
      </div>
    </main>
  );
}

export function WorkspaceError({ error, retry }: { error: unknown; retry?: () => void }) {
  const signIn = error instanceof ApiError && error.status === 401;
  const unavailable = error instanceof ApiError && error.status === 404;
  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center px-4">
      <Card className="flex max-w-md flex-col items-start gap-4 p-8">
        <h1 className="heading-4">{signIn ? "Sign in required" : unavailable ? "Workspace unavailable" : "Could not load workspace"}</h1>
        <p role="alert" className="body-6 text-[#9B9B9B]">
          {signIn ? "Sign in to continue to your workspace." : unavailable ? "Choose an available business from your dashboard." : "Check your connection and try again. Your saved data is unchanged."}
        </p>
        {signIn ? <Button asChild><Link href="/login">Sign in</Link></Button> :
          unavailable ? <Button asChild><Link href="/dashboard">Go to dashboard</Link></Button> :
          <Button onClick={retry ?? (() => window.location.reload())}>Try again</Button>}
      </Card>
    </main>
  );
}

type View = React.ComponentType<WorkspaceProps>;

function WorkspaceLoader({id, view:View}: {id:string | null; view:View}) {
  const [data, setData] = React.useState<WorkspaceProps>();
  const [error,setError] = React.useState<unknown>();
  const [attempt,setAttempt] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    async function load() {
      const { user } = await apiFetch<{ user: SessionUser }>("/api/auth/profile");
      if (!active) return;
      if (user.role !== "owner" && user.role !== "staff") {
        throw new ApiError("Invalid account", 401);
      }
      const businesses = await apiFetch<Business[]>("/api/businesses");
      if (!active) return;
      if (!Array.isArray(businesses)) throw new Error("Invalid workspace list");
      const selected =
        id === null
          ? businesses[0]
          : businesses.find((item) => item._id === id);
      if (id !== null && !selected) throw new ApiError("Unknown workspace", 404);
      if (active) {
        setData({ account: user, businesses, selected: selected ?? null });
      }
    }
    void load().catch((err) => {
      if (active) setError(err);
    });
    return () => {
      active = false;
    };
  }, [id, attempt]);
  if (error) return <WorkspaceError error={error} retry={()=>{setError(undefined);setAttempt(n=>n+1)}}/>;
  return data ? <View {...data}/> : <LoadingWorkspace/>;
}

function SelectedWorkspace({view}:{view:View}) {
  const id = useSearchParams().get("business");
  // Discard forms, selections and pending history requests on every workspace change.
  return <WorkspaceLoader key={JSON.stringify(id)} id={id} view={view}/>;
}

export function Workspace({view}:{view:View}) {
  return <React.Suspense fallback={<LoadingWorkspace/>}><SelectedWorkspace view={view}/></React.Suspense>;
}

export function WorkspaceSelector({businesses, selected, path}:{businesses:Business[]; selected:Business; path:"/dashboard"|"/settings"}) {
  const router=useRouter();
  if (businesses.length < 2) return null;
  return <select
    aria-label="Switch business"
    className="title-4 max-w-full min-w-0 cursor-pointer rounded-lg border border-[#313131] bg-[#181818] px-3 py-2 text-white hover:bg-[#272727] focus-visible:ring-2 focus-visible:ring-white sm:max-w-56"
    value={selected._id}
    onChange={e=>router.push(path+"?business="+encodeURIComponent(e.target.value))}
  >
    {businesses.map(b=><option key={b._id} value={b._id}>{b.name} (/{b.slug})</option>)}
  </select>;
}
