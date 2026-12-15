"use client";
import { RECEIVABLE_STATUSES, RESENDABLE_STATUSES, OPEN_STATUSES } from '@/lib/poStatus';

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/shared/components/ui/Button";
import { Toast, useToast } from "@/shared/components/ui/Toast";

// Parse date as local time to avoid UTC shift
function fmtDate(val) {
  if (!val) return null;
  const str = String(val).substring(0, 10);
  const [yyyy, mm, dd] = str.split('-');
  return `${mm}/${dd}/${yyyy}`;
}

function ReleaseConfirmModal({ isOpen, onClose, onConfirm, po, isReleasing }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="border-b border-gray-100 px-6 py-4">
          <h2 className="text-base font-semibold text-gray-900">Release Purchase Order</h2>
          <p className="mt-1 text-sm text-gray-500">
            This will mark <span className="font-medium text-gray-800">{po.po_number}</span> as
            released and track its incoming inventory quantities in Stock Buddy.
          </p>
        </div>
        <div className="px-6 py-4">
          <div className="rounded-lg bg-blue-50 px-4 py-3 text-sm text-blue-800">
            <p className="font-medium">What happens when you release:</p>
            <ul className="mt-1.5 list-inside list-disc space-y-1 text-blue-700">
              <li>PO status changes from Draft → Released</li>
              <li>Incoming quantities are tracked in Stock Buddy for each line item (Shopify is updated when you receive)</li>
              <li>PO email is sent to the supplier</li>
            </ul>
          </div>
          {po.expected_date && (
            <p className="mt-3 text-sm text-gray-500">
              Expected arrival:{" "}
              <span className="font-medium text-gray-800">
                {fmtDate(po.expected_date)}
              </span>
            </p>
          )}
        </div>
        <div className="flex justify-end gap-3 border-t border-gray-100 px-6 py-4">
          <Button variant="secondary" onClick={onClose} disabled={isReleasing}>Cancel</Button>
          <Button onClick={onConfirm} disabled={isReleasing}>
            {isReleasing ? "Releasing…" : "Release PO"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function CancelConfirmModal({ isOpen, onClose, onConfirm, po, isCancelling }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-md rounded-xl bg-white shadow-xl">
        <div className="border-b border-gray-100 px-6 py-4">
          <h2 className="text-base font-semibold text-gray-900">Cancel Purchase Order</h2>
          <p className="mt-1 text-sm text-gray-500">
            Are you sure you want to cancel{" "}
            <span className="font-medium text-gray-800">{po.po_number}</span>?
          </p>
        </div>
        <div className="px-6 py-4">
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
            <p className="font-medium">What happens when you cancel:</p>
            <ul className="mt-1.5 list-inside list-disc space-y-1 text-red-700">
              <li>PO status changes to Cancelled</li>
              <li>Any remaining incoming quantities will no longer count toward incoming inventory</li>
              <li>This action cannot be undone</li>
            </ul>
          </div>
        </div>
        <div className="flex justify-end gap-3 border-t border-gray-100 px-6 py-4">
          <Button variant="secondary" onClick={onClose} disabled={isCancelling}>Keep PO</Button>
          <Button variant="danger" onClick={onConfirm} disabled={isCancelling}>
            {isCancelling ? "Cancelling…" : "Cancel PO"}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function PODetailActions({ po, slug, view = "details", hasReceivable = true, hasPutaway = false }) {
  const router = useRouter();
  const { toast, showToast } = useToast();
  const [showReleaseModal, setShowReleaseModal] = useState(false);
  const [noDeliveryMsg,    setNoDeliveryMsg]    = useState(null);
  const [showCancelModal,  setShowCancelModal]  = useState(false);
  const [isReleasing,      setIsReleasing]      = useState(false);
  const [isCancelling,     setIsCancelling]     = useState(false);
  const [isResending,      setIsResending]      = useState(false);

  // Before the confirm box: a PO can't be released if its supplier has no way to be sent it
  const startRelease = async () => {
    try {
      const res  = await fetch(`/api/purchase-orders/${po.id}/release-check`);
      const data = await res.json();
      if (data.code === "no_delivery_method") { setNoDeliveryMsg(data.error); return; }
    } catch { /* the release itself checks again */ }
    setShowReleaseModal(true);
  };

  const handleRelease = async () => {
    setIsReleasing(true);
    try {
      const res  = await fetch(`/api/purchase-orders/${po.id}/release`, { method: "POST" });
      const data = await res.json();
      if (data.code === "no_delivery_method") { setShowReleaseModal(false); setNoDeliveryMsg(data.error); return; }
      if (!res.ok || !data.success) throw new Error(data.error ?? "Release failed.");
      setShowReleaseModal(false);
      showToast("PO Released.", "info");
      setTimeout(() => router.refresh(), 1000);
    } catch (err) {
      setShowReleaseModal(false);
      showToast(err.message, "error");
    } finally {
      setIsReleasing(false);
    }
  };

  const handleCancel = async () => {
    setIsCancelling(true);
    try {
      const res  = await fetch(`/api/purchase-orders/${po.id}/cancel`, { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error ?? "Cancel failed.");
      setShowCancelModal(false);
      showToast("PO cancelled.", "info");
      setTimeout(() => router.refresh(), 1000);
    } catch (err) {
      setShowCancelModal(false);
      showToast(err.message, "error");
    } finally {
      setIsCancelling(false);
    }
  };

  const handleResend = async () => {
    setIsResending(true);
    try {
      const res  = await fetch(`/api/purchase-orders/${po.id}/resend`, { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error ?? "Resend failed.");
      showToast("PO email sent.", "info");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setIsResending(false);
    }
  };

  const canRelease = po.status === "draft";
  const canReceive = RECEIVABLE_STATUSES.includes(po.status) && hasReceivable;
  const canPutaway = hasPutaway && po.status !== "cancelled";
  const canResend  = RESENDABLE_STATUSES.includes(po.status);
  const canEdit    = po.status !== "cancelled";
  const canCancel  = OPEN_STATUSES.includes(po.status);

  return (
    <>
      <Toast message={toast.message} type={toast.type} />
      <ReleaseConfirmModal
        isOpen={showReleaseModal}
        onClose={() => setShowReleaseModal(false)}
        onConfirm={handleRelease}
        po={po}
        isReleasing={isReleasing}
      />
      {noDeliveryMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
            <h2 className="text-base font-semibold text-gray-900">Can’t release this PO</h2>
            <p className="mt-2 text-sm text-gray-700">{noDeliveryMsg}</p>
            <div className="mt-4 flex justify-end"><Button onClick={() => setNoDeliveryMsg(null)}>OK</Button></div>
          </div>
        </div>
      )}
      <CancelConfirmModal
        isOpen={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        onConfirm={handleCancel}
        po={po}
        isCancelling={isCancelling}
      />
      <div className="flex items-center gap-2">
        <Button variant="secondary" active={view === "details"} onClick={() => router.push(`/purchase-orders/${slug}`)}>Details</Button>
        <Button variant="secondary" active={view === "shipments"} onClick={() => router.push(`/purchase-orders/${slug}?view=shipments`)}>Shipments</Button>
        <Button variant="secondary" active={view === "history"} onClick={() => router.push(`/purchase-orders/${slug}?view=history`)}>History</Button>
        {canCancel  && <Button variant="secondary" onClick={() => setShowCancelModal(true)}>Cancel PO</Button>}
        {canEdit    && <Button variant="secondary" onClick={() => router.push(`/purchase-orders/${slug}/edit`)}>Edit</Button>}
        {canResend  && <Button variant="secondary" onClick={handleResend} disabled={isResending}>{isResending ? "Sending…" : "Resend PO"}</Button>}
        {canRelease && <Button onClick={startRelease}>Release PO</Button>}
        {canReceive && <Button onClick={() => router.push(`/purchase-orders/${slug}/receive`)}>Receive Items</Button>}
        {canPutaway && <Button onClick={() => router.push(`/purchase-orders/${slug}/putaway`)}>Putaway</Button>}
      </div>
    </>
  );
}
