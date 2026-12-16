"use client";

// /src/shared/components/layout/AppLayout.jsx

import { useMemo } from "react";
import { usePathname } from "next/navigation";
import Header from "@/shared/components/layout/Header";
import { TitleBar } from "@shopify/app-bridge-react";
import { useEmbedded } from "@/app/components/BrandingContext";
import { PAGE_MAX_W } from "@/shared/layoutConfig";
import SessionTracker from "@/shared/components/layout/SessionTracker";

import {
  SearchIcon,
  FilterIcon,
  ImportIcon,
  RefreshIcon,
} from "@shopify/polaris-icons";

// Pages that are in the app menu. Every other page is a sub-page, and gets a back link to its parent page.
const TOP_LEVEL = new Set([
  "/", "/dashboard", "/products", "/products/supplier-variant-data", "/products/location-variant-data",
  "/inventory", "/locations", "/purchase-orders", "/suppliers", "/vendors", "/errors", "/settings",
]);

function parentPath(pathname) {
  if (!pathname || TOP_LEVEL.has(pathname)) return null;
  if (pathname.startsWith("/product/")) return "/products";
  const parts = pathname.split("/").filter(Boolean);
  parts.pop();
  return parts.length ? "/" + parts.join("/") : "/dashboard";
}

function IconButton({ icon: Icon, onClick, label, disabled }) {
  return (
    <button
      onClick={disabled ? undefined : onClick}
      title={label}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-gray-300 text-sm text-gray-700 transition ${
        disabled ? "opacity-40 cursor-not-allowed" : "hover:bg-gray-200"
      }`}
    >
      <Icon className="w-4 h-4 text-gray-700" />
      {label}
    </button>
  );
}

function PrevNextButton({ onClick, disabled, label }) {
  return (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      className={`px-2 py-1 rounded-md border border-gray-300 text-sm font-medium transition ${
        disabled
          ? "opacity-40 cursor-not-allowed text-gray-400"
          : "hover:bg-gray-200 text-gray-700"
      }`}
    >
      {label}
    </button>
  );
}

export default function AppLayout({
  title,
  actions,
  paginationControls,
  showActionBar = true,
  bareLayout = false,
  children,
}) {
  const {
    pageSize,
    setPageSize,
    totalPages,
    pageLabel,
    goToPage,
    prevPage,
    nextPage,
    currentPage,
  } = useMemo(() => {
    if (!paginationControls) {
      return {
        pageSize:    20,
        setPageSize: () => {},
        totalPages:  1,
        pageLabel:   "",
        goToPage:    () => {},
        prevPage:    () => {},
        nextPage:    () => {},
        currentPage: 1,
      };
    }
    return {
      pageSize:    paginationControls.pageSize    ?? 20,
      setPageSize: paginationControls.setPageSize ?? (() => {}),
      totalPages:  paginationControls.totalPages  ?? 1,
      pageLabel:   paginationControls.pageLabel   ?? "",
      goToPage:    paginationControls.goToPage    ?? (() => {}),
      prevPage:    paginationControls.prevPage    ?? (() => {}),
      nextPage:    paginationControls.nextPage    ?? (() => {}),
      currentPage: paginationControls.currentPage ?? 1,
    };
  }, [paginationControls]);

  const embedded = useEmbedded();
  const pathname = usePathname();
  const backHref = parentPath(pathname);
  const paginationDisabled = !paginationControls;
  const isFirstPage = currentPage <= 1;
  const isLastPage  = currentPage >= totalPages;

  // All sync props come from actions

  return (
    // w-full + overflow-x-hidden: constrains layout to iframe width.
    // Without this, the app side-scrolls inside the Shopify Admin iframe
    // because the outer div has no width boundary.
    <div className={`w-full overflow-x-hidden ${embedded ? "bg-[#f1f1f1]" : "bg-gray-100"} flex flex-col items-center py-6`}>

      {/* Session tracker — silent, non-blocking */}
      <SessionTracker />

      {/* GLOBAL HEADER — sync button lives here */}
      <div className={`w-full ${PAGE_MAX_W} mb-3 px-4`}>
        <Header />
      </div>

      {/* Inside the Shopify admin the page title is shown in Shopify's own title bar */}
      {embedded && (title || backHref) && (
        <TitleBar title={title || "Stock Buddy"}>
          {backHref && <a variant="breadcrumb" href={backHref}>Back</a>}
        </TitleBar>
      )}

      {/* PAGE TITLE — gray area between header and content */}
      {title && !embedded && (
        <div className={`w-full ${PAGE_MAX_W} mb-3 px-4`}>
          <h1 className="text-xl font-semibold text-gray-800">{title}</h1>
        </div>
      )}

      {/* PAGE CARD WRAPPER */}
      <div className={`w-full ${PAGE_MAX_W} px-4`}>
        {bareLayout ? (
          <>
            {/* ACTION BAR — floating pill above content */}
            {(showActionBar || paginationControls) && (
              <div className="px-4 py-2 mb-2 border border-gray-300 rounded-lg bg-white">
                <div className="flex flex-wrap items-center justify-between w-full gap-x-4 gap-y-2">
                  <div className="flex items-center gap-2">
                    {paginationControls && (
                      <>
                        <select
                          value={pageSize}
                          disabled={paginationDisabled}
                          onChange={(e) => setPageSize(Number(e.target.value))}
                          className={`border border-gray-300 rounded px-2 py-1 text-sm ${paginationDisabled ? "opacity-40 cursor-not-allowed" : ""}`}
                        >
                          {[10, 20, 50, 100].map((n) => (
                            <option key={n} value={n}>{n} per page</option>
                          ))}
                        </select>
                        <PrevNextButton onClick={prevPage} disabled={paginationDisabled || isFirstPage} label="Prev" />
                        {pageLabel && <span className="text-sm font-medium text-gray-600 px-1 whitespace-nowrap">{pageLabel}</span>}
                        <PrevNextButton onClick={nextPage} disabled={paginationDisabled || isLastPage} label="Next" />
                        <div className="flex items-center gap-1 text-sm">
                          <span>Go to</span>
                          <input type="number" min="1" max={totalPages} disabled={paginationDisabled} onKeyDown={(e) => { if (e.key === "Enter") goToPage(Number(e.target.value)); }} className={`w-16 border border-gray-300 rounded px-2 py-1 text-sm ${paginationDisabled ? "opacity-40 cursor-not-allowed" : ""}`} />
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <IconButton icon={SearchIcon} onClick={actions?.onSearch} label="Search" />
                    {actions?.columnsMenu && actions.columnsMenu}
                    <IconButton icon={FilterIcon} onClick={actions?.onFilter} label="Filter" />
                    <IconButton icon={ImportIcon} onClick={actions?.onExport} label="Export" />
                  </div>
                </div>
              </div>
            )}
            <div className="py-2">{children}</div>
          </>
        ) : (
          <div className={`bg-white ${embedded ? "rounded-xl border-[#e3e3e3]" : "rounded-lg border-gray-300"} shadow-sm border`}>
            {/* PAGE ACTION BAR */}
            {(showActionBar || paginationControls) && (
              <div className="px-4 py-2 border-b border-gray-300 bg-white rounded-t-lg relative z-10">
                <div className="flex flex-wrap items-center justify-between w-full gap-x-4 gap-y-2">
                  <div className="flex items-center gap-2">
                    {paginationControls && (
                      <>
                        <select
                          value={pageSize}
                          disabled={paginationDisabled}
                          onChange={(e) => setPageSize(Number(e.target.value))}
                          className={`border border-gray-300 rounded px-2 py-1 text-sm ${paginationDisabled ? "opacity-40 cursor-not-allowed" : ""}`}
                        >
                          {[10, 20, 50, 100].map((n) => (
                            <option key={n} value={n}>{n} per page</option>
                          ))}
                        </select>
                        <PrevNextButton onClick={prevPage} disabled={paginationDisabled || isFirstPage} label="Prev" />
                        {pageLabel && <span className="text-sm font-medium text-gray-600 px-1 whitespace-nowrap">{pageLabel}</span>}
                        <PrevNextButton onClick={nextPage} disabled={paginationDisabled || isLastPage} label="Next" />
                        <div className="flex items-center gap-1 text-sm">
                          <span>Go to</span>
                          <input type="number" min="1" max={totalPages} disabled={paginationDisabled} onKeyDown={(e) => { if (e.key === "Enter") goToPage(Number(e.target.value)); }} className={`w-16 border border-gray-300 rounded px-2 py-1 text-sm ${paginationDisabled ? "opacity-40 cursor-not-allowed" : ""}`} />
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <IconButton icon={SearchIcon} onClick={actions?.onSearch} label="Search" />
                    {actions?.columnsMenu && actions.columnsMenu}
                    <IconButton icon={FilterIcon} onClick={actions?.onFilter} label="Filter" />
                    <IconButton icon={ImportIcon} onClick={actions?.onExport} label="Export" />
                  </div>
                </div>
              </div>
            )}
            <div className="px-4 py-2 bg-white rounded-b-lg overflow-hidden">{children}</div>
          </div>
        )}
      </div>
    </div>
  );
}
