// Only retain an already authorized view for an explicitly transient transport failure.
// Unknown, authorization and business errors fail closed.
export function isTransientRefresh(error: {code?:string;message?:string;status?:number} | null | undefined, status?:number) {
  if (!error) return false;
  if (["42501","PGRST301","PGRST302","PGRST303","P0001"].includes(error.code || "")) return false;
  const http = status || error.status || 0;
  if ([401,403].includes(http)) return false;
  return [502,503,504].includes(http) || (!error.code && /failed to fetch|networkerror|network request failed|load failed|fetch failed|timeout|timed out/i.test(error.message || ""));
}
