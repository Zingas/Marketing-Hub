import { PRODUCTS } from "./jobs";

// The words HQ files library photos and videos under. Search filters use the same lists.

export const LIBRARY_PRODUCTS = PRODUCTS.filter((p) => p !== "Something else");
export const SETTINGS = ["Backyard or patio", "Pool", "Deck or balcony", "Front of house", "Living room", "Bedroom", "Kitchen or dining", "Business or restaurant", "Close-up or detail", "Not a place"] as const;
