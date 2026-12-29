export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

let refresh: Promise<void> | undefined;
let sessionVersion = 0;

async function request(path: string, init: RequestInit) {
  const timeout = AbortSignal.timeout(30_000);
  try {
    return await fetch(path, {
      ...init,
      signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
      credentials: "include",
      cache: "no-store",
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new ApiError(timeout.aborted ? "The request timed out. Check its status before retrying." : "Could not reach Deskflow. Check your connection.", 0);
  }
}

function renewSession() {
  refresh ??= request("/api/auth/refresh", {method:"POST"}).then(response=>{
    if (!response.ok) throw new ApiError(response.status===401 ? "Sign in to continue." : "Could not refresh your session. Try again shortly.", response.status);
    sessionVersion++;
  }).finally(()=>{refresh=undefined;});
  return refresh;
}

export async function apiResponse<T>(
  path: string, options: RequestInit = {},
): Promise<{ data: T; cursor: string | null }> {
  const headers = new Headers(options.headers);
  if (typeof options.body === "string" && !headers.has("Content-Type")) headers.set("Content-Type","application/json");
  const init = { ...options, headers };
  const version = sessionVersion;
  let response = await request(path, init);

  const isSessionAction = /^\/api\/auth\/(login|register|refresh|logout)(?:\?|$)/.test(path);
  if (response.status === 401 && !isSessionAction) {
    if (version === sessionVersion) await renewSession();
    response = await request(path, init);
  }

  const data = response.status === 204 ? undefined : await response.json().catch(()=>null);
  if (!response.ok) {
    const message = Array.isArray(data?.message) ? data.message[0] : data?.message;
    if (response.status===429) throw new ApiError("Too many requests. Wait a minute and try again.",429);
    throw new ApiError(typeof message==="string" && response.status<500 ? message : "Deskflow could not complete the request. Please try again.", response.status);
  }
  if (data === null) throw new ApiError("Deskflow returned an unexpected response.",502);
  return {data:data as T, cursor:response.headers.get("X-Next-Cursor")};
}

export async function apiFetch<T>(path:string,options:RequestInit={}):Promise<T>{
  return (await apiResponse<T>(path, options)).data;
}
