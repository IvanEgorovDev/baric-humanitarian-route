/** Shared by the app and scripts/fetch-stops.ts — keep to erasable TS syntax only. */
export const STOP_CATEGORIES = [
  "aid_post",
  "grocery",
  "bus_stop",
  "mesna_zajednica",
  "dom_kulture",
  "health",
  "church",
] as const;

export type StopCategory = (typeof STOP_CATEGORIES)[number];

export const STOP_CATEGORY_META: Record<
  StopCategory,
  { label: string; color: string }
> = {
  aid_post: { label: "Aid posts", color: "#d62828" },
  grocery: { label: "Grocery shops", color: "#2a9d8f" },
  bus_stop: { label: "Bus stops", color: "#457b9d" },
  mesna_zajednica: { label: "Mesna zajednica", color: "#7b2cbf" },
  dom_kulture: { label: "Dom kulture", color: "#c77dff" },
  health: { label: "Pharmacies & clinics", color: "#e76f51" },
  church: { label: "Churches", color: "#8d6e63" },
};
