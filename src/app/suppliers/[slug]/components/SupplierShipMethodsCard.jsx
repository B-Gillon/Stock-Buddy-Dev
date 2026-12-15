"use client";
// Suppliers -> Shipping -> Ship Methods: which ship methods this supplier can pick when creating a shipment, and its default.
// The methods themselves are added in Settings -> Shipping.
import { useEffect, useState } from "react";
import { useToast } from "@/shared/components/ui/Toast";
import Button from "@/shared/components/ui/Button";

export default function SupplierShipMethodsCard({ supplierId }) {
  const { showToast } = useToast();
  const [methods, setMethods] = useState(null);
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/suppliers/${supplierId}/ship-methods`).then((r) => r.json()).then((j) => { if (live && j.methods) { setMethods(j.methods); setSaved(JSON.stringify(j.methods)); } }).catch(() => {});
    return () => { live = false; };
  }, [supplierId]);

  const dirty = methods && JSON.stringify(methods) !== saved;
  const toggle = (id) => setMethods((ms) => ms.map((m) => (m.id === id ? { ...m, associated: !m.associated, isDefault: m.associated ? false : m.isDefault } : m)));
  const setCode = (id, code) => setMethods((ms) => ms.map((m) => (m.id === id ? { ...m, code } : m)));
  const makeDefault = (id) => setMethods((ms) => ms.map((m) => ({ ...m, isDefault: m.id === id })));

  async function save() {
    setSaving(true);
    try {
      const ids = methods.filter((m) => m.associated).map((m) => m.id);
      const defaultId = methods.find((m) => m.associated && m.isDefault)?.id ?? null;
      const res = await fetch(`/api/suppliers/${supplierId}/ship-methods`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, defaultId, codes: Object.fromEntries(methods.filter((m) => m.associated).map((m) => [m.id, m.code ?? ""])) }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error ?? "Save failed");
      setMethods(j.methods); setSaved(JSON.stringify(j.methods));
      showToast("Ship methods saved.", "success");
    } catch (err) { showToast(err.message, "error"); } finally { setSaving(false); }
  }

  if (!methods) return null;
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-gray-800">Ship Methods</h3>
          <p className="mt-0.5 text-xs text-gray-500">
            The ship methods this supplier can choose from when creating a shipment, and the one selected by default. The Ship Method Code is the supplier’s own code for the method, used in the Ship Method Code column of its ship file. If none are selected, the supplier types the ship method in.
          </p>
        </div>
        <Button onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save"}</Button>
      </div>
      {methods.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">No ship methods have been added yet. Add them in Settings → Shipping.</p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
              <th className="w-20 py-1 pr-3 font-medium">Use</th><th className="py-1 pr-3 font-medium">Ship Method</th><th className="py-1 pr-3 font-medium">Description</th><th className="w-44 py-1 pr-3 font-medium">Ship Method Code</th><th className="w-20 py-1 font-medium">Default</th>
            </tr>
          </thead>
          <tbody>
            {methods.map((m) => (
              <tr key={m.id} className="border-b border-gray-50 last:border-0">
                <td className="py-1.5 pr-3"><input type="checkbox" checked={m.associated} onChange={() => toggle(m.id)} /></td>
                <td className="py-1.5 pr-3 text-gray-800">{m.name}</td>
                <td className="py-1.5 pr-3 text-gray-500">{m.description || "—"}</td>
                <td className="py-1.5 pr-3"><input type="text" maxLength={30} disabled={!m.associated} value={m.associated ? (m.code ?? "") : ""} onChange={(e) => setCode(m.id, e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm disabled:bg-gray-50" /></td>
                <td className="py-1.5"><input type="radio" name="default-ship-method" disabled={!m.associated} checked={m.associated && m.isDefault} onChange={() => makeDefault(m.id)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
