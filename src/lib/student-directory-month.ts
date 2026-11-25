export function bakuMonth(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Baku", year: "numeric", month: "2-digit" }).formatToParts(now);
  return `${parts.find(p=>p.type === "year")!.value}-${parts.find(p=>p.type === "month")!.value}`;
}
export function monthEndExclusive(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("Invalid month");
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value, 1, -4));
}
