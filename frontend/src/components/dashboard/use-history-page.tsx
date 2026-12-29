"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { apiResponse } from "@/lib/api";

export function useHistoryPage<T>(
  endpoint: string | undefined,
  revision: number,
  status = "all",
  search = "",
) {
  const params = new URLSearchParams({ limit: "50" });
  if (status !== "all") params.set("status", status);
  if (search.trim()) params.set("q", search.trim());
  const query = endpoint && endpoint + "&" + params;
  const key = query ?? "";
  const [navigation, setNavigation] = React.useState<{
    key: string;
    cursors: string[];
  }>({ key: "", cursors: [] });
  const cursors = navigation.key === key ? navigation.cursors : [];
  const cursor = cursors.at(-1);
  const path = cursor ? query + "&cursor=" + encodeURIComponent(cursor) : query;
  const requestKey = revision + "/" + path;
  const [page, setPage] = React.useState<{
    key: string;
    items: T[];
    next?: string | null;
    error?: string;
  }>();

  React.useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      async () => {
        try {
          const result = await apiResponse<T[]>(path, {
            signal: controller.signal,
          });
          if (!controller.signal.aborted)
            setPage({
              key: requestKey,
              items: result.data,
              next: result.cursor,
            });
        } catch (error) {
          if (!controller.signal.aborted)
            setPage({
              key: requestKey,
              items: [],
              error:
                error instanceof Error
                  ? error.message
                  : "Could not load this page.",
            });
        }
      },
      search ? 250 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [path, requestKey, search]);

  const current = page?.key === requestKey ? page : undefined;
  const next = current?.next;
  const controls = (
    <div className="flex items-center gap-3">
      {cursors.length > 0 && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setNavigation({ key, cursors: cursors.slice(0, -1) })}
        >
          Previous
        </Button>
      )}
      {next && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setNavigation({ key, cursors: [...cursors, next] })}
        >
          Next
        </Button>
      )}
    </div>
  );
  const message = !current ? "Loading…" : current.error;
  return { items: current?.items ?? [], controls, message };
}
