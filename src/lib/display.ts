export function formatIstDateTime(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function formatIstTime(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

export function formatIstDate(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export const FOOD_CATEGORY_LABELS: Record<string, string> = {
  cooked_hot_meal: "Cooked Hot Meal",
  cooked_grain_rice: "Cooked Rice / Biryani / Grain",
  curry_gravy: "Curry / Dal / Gravy",
  bread_roti: "Roti / Chapati / Bread",
  chilled_dairy_sweet: "Chilled Dairy / Sweet",
  dry_packaged: "Dry / Sealed Packaged",
  bakery: "Bakery (Non-cream)",
  fresh_cut_produce: "Fresh Cut Produce / Salad",
};

export const STORAGE_TYPE_LABELS: Record<string, string> = {
  hot_holding: "Hot Holding (≥ 60°C)",
  chilled: "Chilled (0–5°C)",
  ambient_sealed: "Ambient Sealed",
  frozen: "Frozen (≤ -18°C)",
};

export const PACKAGING_LABELS: Record<string, string> = {
  sealed_food_grade: "Sealed Food-Grade Containers",
  stainless_chafing: "Covered Stainless Steel Chafing Pans",
  insulated_box: "Insulated Thermal Carrier Box",
  wrapped_clean: "Clean Wrapped / Covered Trays",
};

export const ORG_TYPE_LABELS: Record<string, string> = {
  wedding_hall: "Wedding Hall",
  banquet_hall: "Banquet Hall",
  caterer: "Caterer",
  restaurant: "Restaurant",
  event_organiser: "Event Organiser",
  orphanage: "Orphanage / Children's Home",
  old_age_home: "Old-Age Home",
  shelter: "Shelter Home",
  community_kitchen: "Community Kitchen",
  charitable_trust: "Charitable Trust / NGO",
};

export const ALLERGEN_OPTIONS = [
  "Dairy",
  "Gluten / Wheat",
  "Peanuts",
  "Tree Nuts",
  "Soy",
  "Sesame",
  "Mustard",
  "Egg",
  "Shellfish",
];

export const EST_KG_PER_PORTION = 0.4;
export const EST_CO2E_PER_KG_FOOD = 2.5;

export function estimateImpact(portions: number) {
  const estimatedWeightKg = Math.round(portions * EST_KG_PER_PORTION * 10) / 10;
  const estimatedCo2eKg = Math.round(estimatedWeightKg * EST_CO2E_PER_KG_FOOD * 10) / 10;
  return { estimatedWeightKg, estimatedCo2eKg };
}
