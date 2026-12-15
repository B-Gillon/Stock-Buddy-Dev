// /src/lib/sync/syncSettings.js
// Per-store sync settings (Settings -> Scheduler -> Sync), kept as one JSON value in `settings` under key "sync_schedule":
//   auto_on_open       sync when the app is opened
//   open_gap_minutes   ...but not if the last sync finished less than this many minutes ago (0 = every time it is opened)
//   incremental_minutes  scheduled sync of what changed, every N minutes (0 = off)
//   full               scheduled full sync: "off" | "nightly" | "weekly"
//   full_day / full_hour  weekly day (0 = Sunday) and hour (0-23) of the full sync, in time zone `tz`
import { supabase } from "@/lib/supabaseClient";

export const DEFAULT_SYNC_SETTINGS = {
  auto_on_open: true, open_gap_minutes: 5, incremental_minutes: 0,
  full: "weekly", full_day: 0, full_hour: 6, tz: "UTC",
};
export const OPEN_GAPS = [0, 5, 15, 30, 60, 120];
export const INCREMENTAL_CHOICES = [0, 15, 30, 60, 120, 240, 360, 720, 1440];
const KEY = "sync_schedule";

const validTz = (tz) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; } };

/** Cleans whatever was stored or sent into a complete, valid settings object. */
export function normalizeSyncSettings(raw) {
  const d = DEFAULT_SYNC_SETTINGS, r = raw && typeof raw === "object" ? raw : {};
  const int = (v, fallback, min, max) => { const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : fallback; };
  return {
    auto_on_open: typeof r.auto_on_open === "boolean" ? r.auto_on_open : d.auto_on_open,
    open_gap_minutes: OPEN_GAPS.includes(Number(r.open_gap_minutes)) ? Number(r.open_gap_minutes) : d.open_gap_minutes,
    incremental_minutes: INCREMENTAL_CHOICES.includes(Number(r.incremental_minutes)) ? Number(r.incremental_minutes) : d.incremental_minutes,
    full: ["off", "nightly", "weekly"].includes(r.full) ? r.full : d.full,
    full_day: int(r.full_day, d.full_day, 0, 6),
    full_hour: int(r.full_hour, d.full_hour, 0, 23),
    tz: typeof r.tz === "string" && validTz(r.tz) ? r.tz : d.tz,
  };
}

export async function readSyncSettings(tenantId) {
  const { data } = await supabase.from("settings").select("value").eq("tenant_id", tenantId).eq("key", KEY).maybeSingle();
  let parsed = null;
  try { parsed = data?.value ? JSON.parse(data.value) : null; } catch { /* unreadable: use the defaults */ }
  return normalizeSyncSettings(parsed);
}

export async function saveSyncSettings(tenantId, input) {
  const clean = normalizeSyncSettings(input);
  const { error } = await supabase.from("settings").upsert(
    { tenant_id: tenantId, key: KEY, value: JSON.stringify(clean), updated_at: new Date().toISOString() },
    { onConflict: "tenant_id,key" }
  );
  if (error) throw error;
  return clean;
}

// --- Schedule math (time zones without a library) ---
const parts = (ms, tz) => {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  const o = Object.fromEntries(f.formatToParts(new Date(ms)).map((p) => [p.type, Number(p.value)]));
  return { y: o.year, mo: o.month, d: o.day, h: o.hour, mi: o.minute, s: o.second };
};
// The instant at which the wall clock in `tz` reads y-mo-d h:00
function wallToInstant(y, mo, d, h, tz) {
  const guess = Date.UTC(y, mo - 1, d, h);
  const p = parts(guess, tz);
  const shown = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  let t = guess - (shown - guess);
  const p2 = parts(t, tz);   // second pass settles days where the offset changes (daylight saving)
  t -= Date.UTC(p2.y, p2.mo - 1, p2.d, p2.h, p2.mi, p2.s) - Date.UTC(y, mo - 1, d, h);
  return t;
}
const weekday = (y, mo, d) => new Date(Date.UTC(y, mo - 1, d)).getUTCDay();

/** The most recent scheduled full-sync time at or before `nowMs` (a Date), or null when the full sync is off. */
export function lastFullDue(s, nowMs = Date.now()) {
  if (s.full === "off") return null;
  for (let back = 0; back <= 8; back++) {
    const p = parts(nowMs - back * 86400000, s.tz);
    if (s.full === "weekly" && weekday(p.y, p.mo, p.d) !== s.full_day) continue;
    const at = wallToInstant(p.y, p.mo, p.d, s.full_hour, s.tz);
    if (at <= nowMs) return new Date(at);
  }
  return null;
}
/** The next scheduled full-sync time after `nowMs`, or null when off. */
export function nextFullDue(s, nowMs = Date.now()) {
  if (s.full === "off") return null;
  for (let ahead = 0; ahead <= 8; ahead++) {
    const p = parts(nowMs + ahead * 86400000, s.tz);
    if (s.full === "weekly" && weekday(p.y, p.mo, p.d) !== s.full_day) continue;
    const at = wallToInstant(p.y, p.mo, p.d, s.full_hour, s.tz);
    if (at > nowMs) return new Date(at);
  }
  return null;
}
