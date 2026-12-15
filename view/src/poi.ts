// Colour and icon of a point of interest, from its category: an OpenRouteService category name or the value of an OSM tag.
import L from "leaflet";

interface PoiType {
  color: string;
  /** Content of a 24x24 stroked SVG icon */
  icon: string;
  /** Categories drawn with this type, in lower case with underscores */
  categories: string[];
}

const POI_TYPES: PoiType[] = [
  {
    // Fork and knife
    color: "#e11d48",
    icon: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
    categories: ["restaurant", "food_court"],
  },
  {
    // Burger
    color: "#ea580c",
    icon: '<path d="M4 10a8 5.5 0 0 1 16 0zM3 14h18M5 18h14"/>',
    categories: ["fast_food"],
  },
  {
    // Cup
    color: "#92400e",
    icon: '<path d="M10 2v2M14 2v2M6 2v2M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/>',
    categories: ["cafe", "tea", "ice_cream", "bakery", "pastry"],
  },
  {
    // Glass
    color: "#7c3aed",
    icon: '<path d="M8 22h8M7 10h10M12 15v7M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z"/>',
    categories: ["bar", "pub", "biergarten", "nightclub", "wine"],
  },
  {
    // Shopping cart
    color: "#0891b2",
    icon: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2 2h2l2.7 12.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L22 7H5.1"/>',
    categories: ["supermarket", "convenience", "greengrocer", "butcher", "general", "kiosk", "mall", "department_store", "marketplace", "grocery"],
  },
  {
    // Drop
    color: "#0284c7",
    icon: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7z"/>',
    categories: ["drinking_water", "fountain", "spring", "water_point", "water_tap", "watering_place"],
  },
  {
    // House
    color: "#b45309",
    icon: '<path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/>',
    categories: ["alpine_hut", "wilderness_hut", "hut", "chalet"],
  },
  {
    // Bed
    color: "#be185d",
    icon: '<path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9"/>',
    categories: ["hotel", "hostel", "guest_house", "motel", "apartment"],
  },
  {
    // Tent
    color: "#65a30d",
    icon: '<path d="M3.5 21 14 3M20.5 21 10 3M15.5 21 12 15l-3.5 6M2 21h20"/>',
    categories: ["camp_site", "caravan_site", "shelter", "picnic_site", "picnic_table"],
  },
  {
    // Eye
    color: "#059669",
    icon: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    categories: ["viewpoint", "attraction", "artwork", "museum", "castle", "ruins", "monument", "memorial"],
  },
  {
    // Mountain
    color: "#57534e",
    icon: '<path d="m8 3 4 8 5-5 5 15H2z"/>',
    categories: ["peak", "saddle", "mountain_pass", "volcano", "glacier", "cave_entrance"],
  },
  {
    // Train
    color: "#4f46e5",
    icon: '<rect x="4" y="3" width="16" height="16" rx="2"/><path d="M4 11h16M12 3v8M8 19l-2 3M18 22l-2-3M8 15h.01M16 15h.01"/>',
    categories: ["station", "halt", "tram_stop", "bus_stop", "bus_station", "ferry_terminal", "cable_car", "gondola", "chair_lift", "funicular"],
  },
  {
    // P
    color: "#2563eb",
    icon: '<path d="M9 19V5h4.5a4 4 0 0 1 0 8H9"/>',
    categories: ["parking", "parking_entrance", "bicycle_parking", "motorcycle_parking"],
  },
  {
    // Cross
    color: "#dc2626",
    icon: '<path d="M12 5v14M5 12h14"/>',
    categories: ["pharmacy", "hospital", "clinic", "doctors", "dentist"],
  },
];

// Colours of the categories without a type of their own
const OTHER_COLORS = ["#db2777", "#0d9488", "#ca8a04", "#9333ea", "#475569"];

/** Colour and icon of the first known category, or a colour derived from the category so that each kind stays distinct. */
export function poiStyle(categories: (string | undefined)[]): { color: string; icon?: string } {
  const keys = categories.filter((c): c is string => !!c).map((c) => c.toLowerCase().trim().replaceAll(" ", "_"));
  for (const key of keys) {
    const type = POI_TYPES.find((t) => t.categories.includes(key));
    if (type) return type;
  }
  const hash = (keys[0] ?? "").split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return { color: OTHER_COLORS[hash % OTHER_COLORS.length]! };
}

/** Round marker in the colour of the category, with its icon when it has one. */
export function poiIcon(categories: (string | undefined)[]): L.DivIcon {
  const { color, icon } = poiStyle(categories);
  const size = icon ? 26 : 16;
  const html = `<div class="poi" style="background:${color}">${icon ? `<svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>` : ""}</div>`;
  return L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}
