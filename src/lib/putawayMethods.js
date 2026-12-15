// Put Away methods a location can use (safe to import in client components)
export const PUTAWAY_METHODS = [
  { value: "during_receiving", label: "Put Away during Receiving" },
  { value: "separate",         label: "Put Away Separately" },
  { value: "none",             label: "No Put Away" },
];

// Who updates Shopify's available quantity for stock received at a location (safe to import in client components)
export const RECEIVING_SOURCES = [
  { value: "stock_buddy", label: "Stock Buddy" },
  { value: "external",    label: "External system (warehouse / 3PL)" },
];
