'use client';
// Carries the store's header logo (Settings -> Account) from the layout to the page headers.
import { createContext, useContext } from 'react';

const BrandingContext = createContext({ headerLogo: null });
export const useBranding = () => useContext(BrandingContext);
export default function BrandingProvider({ headerLogo, children }) {
  return <BrandingContext.Provider value={{ headerLogo: headerLogo ?? null }}>{children}</BrandingContext.Provider>;
}
