export function businessDate(timeZone: string, date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function visitTime(iso: string, timeZone: string) {
  return new Date(iso).toLocaleString([], { timeZone, timeZoneName: "short" });
}
