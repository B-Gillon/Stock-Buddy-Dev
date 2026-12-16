'use client';
// Carries the store's header logo (Settings -> Account) and whether the page is inside the Shopify admin, from the layout to the pages.
import { createContext, useContext, useEffect, useState } from 'react';
import { SHOPIFY_NATIVE_CHROME } from '@/shared/layoutConfig';

const BrandingContext = createContext({ headerLogo: null, embedded: false });
export const useBranding = () => useContext(BrandingContext);

/** True when the page is shown inside the Shopify admin (an iframe). The server tells us on first load; the browser confirms. */
export function useEmbedded() {
  const { embedded } = useContext(BrandingContext);
  const [inFrame, setInFrame] = useState(false);
  useEffect(() => { try { setInFrame(window.self !== window.top); } catch { setInFrame(true); } }, []);
  return SHOPIFY_NATIVE_CHROME && (embedded || inFrame);
}

export default function BrandingProvider({ headerLogo, embedded, children }) {
  return <BrandingContext.Provider value={{ headerLogo: headerLogo ?? null, embedded: !!embedded }}>{children}</BrandingContext.Provider>;
}
