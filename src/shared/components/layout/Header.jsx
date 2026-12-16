"use client";

// /src/shared/components/layout/Header.jsx

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Toast, useToast } from "@/shared/components/ui/Toast";
import SignOutButton from "@/app/components/SignOutButton";
import { useBranding, useEmbedded } from "@/app/components/BrandingContext";
import { NavMenu } from "@shopify/app-bridge-react";


const NAV_ITEMS = [
  { label: "Inventory",       href: "/inventory"       },
  { label: "Locations",       href: "/locations"       },
  { label: "Purchase Orders", href: "/purchase-orders" },
];

const PRODUCTS_DROPDOWN = [
  { label: "All Products",          href: "/products" },
  { label: "Supplier Product Data", href: "/products/supplier-variant-data" },
  { label: "Location Product Data", href: "/products/location-variant-data" },
];

const PARTNERS_DROPDOWN = [
  { label: "Suppliers", href: "/suppliers" },
  { label: "Vendors",   href: "/vendors"   },
];

const gradientStyle = {
  background: "linear-gradient(to right, #11E0FC, #0099FF)",
  WebkitBackgroundClip: "text",
  WebkitTextFillColor: "transparent",
  backgroundClip: "text",
};

function NavDropdown({ label, items, activePrefixes }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const pathname = usePathname();

  useEffect(() => {
    function handleClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const isGroupActive = activePrefixes.some((p) => pathname?.startsWith(p));

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={`sb-nav flex items-center gap-1 px-2 py-1.5 text-sm font-medium rounded-md transition ${
          isGroupActive
            ? "text-white bg-white/20"
            : "text-gray-200 hover:text-white hover:bg-white/10"
        }`}
      >
        {label}
        <svg
          className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1 w-52 bg-white border border-gray-200 rounded-lg shadow-lg z-50 py-1 overflow-hidden">
          {items.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block px-4 py-2 text-sm transition ${
                  isActive
                    ? "bg-indigo-50 text-indigo-700 font-medium"
                    : "text-gray-700 hover:bg-gray-50 hover:text-gray-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const { headerLogo } = useBranding();
  const embedded = useEmbedded();
  // Only the website login (not Shopify) has a session to end
  const [webUser, setWebUser] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const { toast, showToast } = useToast();
  const router = useRouter();
  useEffect(() => {
    let live = true;
    fetch("/api/auth/me").then((r) => r.json()).then((j) => { if (live) setWebUser(j.user ?? null); }).catch(() => {});
    // Last sync time, and this store's "sync when the app opens" settings (Settings -> Scheduler -> Sync)
    fetch("/api/sync/status").then((r) => r.json()).then((j) => {
      if (!live) return;
      setLastSyncedAt(j.last_synced_at ?? null);
      if (j.auto_on_open === false) return;
      const gapMs = (Number(j.open_gap_minutes) || 0) * 60000;
      if (gapMs && j.last_synced_at && Date.now() - new Date(j.last_synced_at).getTime() < gapMs) return;
      // Moving between pages must not start a sync each time
      try {
        const last = Number(sessionStorage.getItem("sb-auto-sync-at") || 0);
        if (Date.now() - last < 60 * 1000) return;
        sessionStorage.setItem("sb-auto-sync-at", String(Date.now()));
      } catch { /* storage unavailable: just sync */ }
      runSync("auto", true);
    }).catch(() => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync from any page: brings in what changed in Shopify (a store that has never synced gets a full sync).
  // quiet = the automatic run when the app opens: no message unless something fails.
  async function runSync(mode, quiet = false) {
    setSyncing(true);
    try {
      const res = await fetch("/api/sync/all", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) });
      const body = await res.json().catch(() => ({}));
      if (body.last_synced_at) setLastSyncedAt(body.last_synced_at);
      // The route answers 207 (which counts as res.ok) when some steps fail, so check body.success too.
      if (!res.ok || body.success === false) {
        const detail = Array.isArray(body.errors) && body.errors.length ? body.errors.join("; ") : (body.error ?? res.statusText);
        showToast(`Sync finished with errors: ${detail}`, "error");
      } else if (body.skipped) {
        if (!quiet) showToast("A sync is already running.", "info");
      } else {
        if (!quiet) showToast("Sync complete.", "info");
        if (!quiet) router.refresh();
        else if (body.mode === "full" || Object.values(body.timings ?? {}).length) router.refresh();
      }
    } catch (err) {
      showToast(`Sync failed: ${err.message}`, "error");
    } finally {
      setSyncing(false);
    }
  }
  const pathname = usePathname();

  // Inside the Shopify admin: navigation lives in Shopify's own sidebar menu, so only the sync controls stay here.
  if (embedded) {
    return (
      <div className="w-full">
        <NavMenu>
          <a href="/dashboard" rel="home">Dashboard</a>
          <a href="/products">Products</a>
          <a href="/products/supplier-variant-data">Supplier Data</a>
          <a href="/products/location-variant-data">Location Data</a>
          <a href="/inventory">Inventory</a>
          <a href="/locations">Locations</a>
          <a href="/purchase-orders">Purchase Orders</a>
          <a href="/suppliers">Suppliers</a>
          <a href="/vendors">Vendors</a>
          <a href="/errors">Errors</a>
          <a href="/settings">Settings</a>
        </NavMenu>
        <div className="flex items-center justify-end gap-2">
          <span className="text-xs text-gray-500 whitespace-nowrap">
            {lastSyncedAt ? `Last Sync: ${new Date(lastSyncedAt).toLocaleString()}` : "Last Sync: —"}
          </span>
          <button
            onClick={() => runSync("auto")}
            disabled={syncing}
            className={`whitespace-nowrap px-3 py-1 rounded-md text-sm font-medium text-white transition ${
              syncing ? "bg-gray-400 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {syncing ? "Syncing..." : "Sync"}
          </button>
        </div>
        <Toast message={toast.message} type={toast.type} />
      </div>
    );
  }

  return (
    <header className="sb-header w-full bg-gray-800 text-white px-4 py-3 rounded-lg shadow">
      <div className="flex items-end justify-between gap-4 min-w-0">

        {/* Left: Mascot + Brand — align to end so it sits at the same baseline as the nav */}
        <Link href="/dashboard" className="shrink-0 flex items-center gap-3 hover:opacity-90 transition-opacity self-end pb-0.5">
{headerLogo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={headerLogo} alt="Logo" className="h-16 w-auto max-w-[12rem] object-contain" />
          ) : (
          <Image
              src="/STOCK_BUDDY_LOGO__1_.png"
              alt="Stock Buddy logo"
              width={88}
              height={88}
              className="h-16 w-auto object-contain"
            />
          )}
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <h1 className="sb-accent-text text-2xl font-semibold" style={gradientStyle}>Stock Buddy</h1>
              <span className="text-xs text-gray-400">v1.0</span>
            </div>
            <p className="sb-accent-text text-xs mt-0.5" style={gradientStyle}>
              Inventory Management for the Modern Age
            </p>
          </div>
        </Link>

        {/* Right: sync row (optional) + nav always at bottom */}
        <div className="flex flex-col items-end justify-end gap-1.5 min-w-0">

          {/* Sync row — Sync Everything, on every page */}
          {(
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400 whitespace-nowrap">
                {lastSyncedAt
                  ? `Last Sync: ${new Date(lastSyncedAt).toLocaleString()}`
                  : "Last Sync: —"}
              </span>
              <button
                onClick={() => runSync("auto")}
                disabled={syncing}
                className={`whitespace-nowrap px-3 py-1 rounded-md text-sm font-medium transition ${
                  syncing ? "bg-gray-600 cursor-not-allowed" : "bg-blue-600 hover:bg-blue-700"
                }`}
              >
                {syncing ? "Syncing..." : "Sync"}
              </button>
            </div>
          )}

          {/* Nav — always hugs the bottom of the header */}
          <nav className="flex items-center gap-0.5">
            <NavDropdown label="Products" items={PRODUCTS_DROPDOWN} activePrefixes={["/products"]} />
            <NavDropdown label="Partners" items={PARTNERS_DROPDOWN} activePrefixes={["/suppliers", "/vendors"]} />

            {NAV_ITEMS.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`sb-nav px-2 py-1.5 text-sm font-medium rounded-md transition whitespace-nowrap ${
                    isActive
                      ? "text-white bg-white/20"
                      : "text-gray-200 hover:text-white hover:bg-white/10"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <Link
              href="/errors"
              className={`sb-nav ml-1 px-2 py-1.5 text-sm font-medium rounded-md transition whitespace-nowrap ${
                pathname.startsWith("/errors") ? "text-white bg-white/20" : "text-gray-200 hover:text-white hover:bg-white/10"
              }`}
            >
              Errors
            </Link>

            <Link
              href="/settings"
              className="sb-nav ml-1 p-1.5 text-gray-200 hover:text-white hover:bg-white/10 rounded-md transition"
              title="Settings"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </Link>
            {webUser && (
              <SignOutButton className="sb-nav ml-2 rounded-md border border-white/30 px-2.5 py-1 text-xs text-gray-200 hover:bg-white/10 transition" />
            )}
          </nav>
        </div>

      </div>
      <Toast message={toast.message} type={toast.type} />
    </header>
  );
}
