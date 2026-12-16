/**
 * src/app/layout.js
 *
 * Root layout. Wraps every page in AppBridgeProvider so Shopify's
 * App Bridge is initialized for the embedded app context.
 *
 * AppBridgeProvider is a client component — it must be wrapped in
 * Suspense because it uses useSearchParams() which requires it.
 */

import { Suspense } from "react";
import Script from "next/script";
import "./globals.css";
import { headers } from "next/headers";
import AppBridgeProvider from "./components/AppBridgeProvider";
import BrandingProvider from "./components/BrandingContext";
import { supabase } from "@/lib/supabaseClient";
import { getBranding, brandingCss, EMBEDDED_CSS } from "@/lib/branding";
import { SHOPIFY_NATIVE_CHROME } from "@/shared/layoutConfig";

const GA_ID = "G-92VPVTJDC4";

export const metadata = {
  title: "Stock Buddy",
  description: "Inventory and product management for Shopify",
};

// The signed-in store's colors and header logo (Settings -> Account). Pages with no store (sign-in) get the standard look.
async function storeBranding() {
  try {
    const shop = (await headers()).get("x-shop-domain");
    if (!shop) return null;
    const { data: t } = await supabase.from("tenants").select("id").eq("shop_domain", shop).maybeSingle();
    return t?.id ? await getBranding(t.id) : null;
  } catch { return null; }
}

export default async function RootLayout({ children }) {
  const branding = await storeBranding();
  const embedded = SHOPIFY_NATIVE_CHROME && (await headers()).get("sec-fetch-dest") === "iframe";   // opened inside the Shopify admin
  // Inside the Shopify admin the app follows Shopify's look; the store's own colors apply elsewhere
  const css = embedded ? EMBEDDED_CSS : (branding ? brandingCss(branding) : "");
  return (
    <html lang="en">
      <head>
        {/* Shopify App Bridge: must be a plain, synchronous script in <head>, with the
            api-key meta tag. Provides window.shopify (session tokens, user identity). */}
        <meta name="shopify-api-key" content={process.env.NEXT_PUBLIC_SHOPIFY_API_KEY} />
        <script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"></script>
        {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      </head>
      <body className="bg-gray-100">

        {/* Google Analytics */}
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
          strategy="afterInteractive"
        />
        <Script id="ga-init" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${GA_ID}');
          `}
        </Script>

        <div id="app-root" className={`${embedded ? "" : "min-h-screen "}flex flex-col`}>
          <Suspense fallback={null}>
            <AppBridgeProvider>
              <BrandingProvider headerLogo={branding?.headerLogo ?? null} embedded={embedded}>
                {children}
              </BrandingProvider>
            </AppBridgeProvider>
          </Suspense>
        </div>

      </body>
    </html>
  );
}
