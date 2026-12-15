'use client';
// Shown on the very first load after a store installs Stock Buddy. The store is registered in the background
// (AppBridgeProvider -> /api/shopify/token-exchange); once that finishes, the page reloads its data.
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function StoreSettingUp() {
  const router = useRouter();
  useEffect(() => {
    const again = () => router.refresh();
    window.addEventListener('sb-store-ready', again);
    let tries = 0;
    const timer = setInterval(() => { if (++tries > 20) clearInterval(timer); else again(); }, 4000); // backup if the event is missed
    return () => { window.removeEventListener('sb-store-ready', again); clearInterval(timer); };
  }, [router]);
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="text-center">
        <h1 className="text-lg font-semibold text-gray-900">Setting up your store…</h1>
        <p className="mt-1 text-sm text-gray-500">This only happens the first time. It takes a few seconds.</p>
      </div>
    </div>
  );
}
