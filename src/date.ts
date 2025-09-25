export function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function stripToUTCDate(d: Date): Date {
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
}

export function diffDaysUTC(a: Date, b: Date): number {
  const au = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const bu = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.floor((au - bu) / 86_400_000);
}

export function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

// Given a startDateISO and an arbitrary calendar date, return the challenge day index (0..29) or -1 if outside window

// Build a 6x7 (42-day) calendar matrix for a given month/year.
// week starts on Sunday (0). Change startOfWeek if you want Monday = 1.

export function startOfDayLocal(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Local diff in whole days (a - b)
export function diffDaysLocal(a: Date, b: Date): number {
  const a0 = startOfDayLocal(a).getTime();
  const b0 = startOfDayLocal(b).getTime();
  return Math.floor((a0 - b0) / 86_400_000);
}

// Local add days
export function addDaysLocal(base: Date, days: number): Date {
  const d = startOfDayLocal(base);
  d.setDate(d.getDate() + days);
  return d;
}

// Day index from start date (0..29), LOCAL TZ (was UTC before)
export function dayIndexFrom(startDateISO: string, now = new Date()): number {
  const start = new Date(startDateISO);
  const idx = diffDaysLocal(now, start);
  return Math.max(0, Math.min(29, idx));
}

// Map a real calendar date → challenge index (0..29) using LOCAL TZ
export function challengeIndexForDate(
  startDateISO: string,
  target: Date
): number {
  const start = new Date(startDateISO);
  const idx = diffDaysLocal(target, start);
  return idx >= 0 && idx <= 29 ? idx : -1;
}

// Build a 6x7 (42-day) month matrix aligned to real weekdays (LOCAL TZ)
// month is 0..11; startOfWeek: 0=Sun, 1=Mon
export function getMonthMatrix(
  year: number,
  month: number,
  startOfWeek: 0 | 1 = 0
): Date[] {
  const firstOfMonth = new Date(year, month, 1);
  const firstDay = firstOfMonth.getDay(); // 0..6, local
  const offset = (firstDay - startOfWeek + 7) % 7;
  const gridStart = addDaysLocal(firstOfMonth, -offset);

  const days: Date[] = [];
  for (let i = 0; i < 42; i++) {
    days.push(addDaysLocal(gridStart, i));
  }
  return days;
}
