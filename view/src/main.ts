import { App, type McpUiHostContext, applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from "@modelcontextprotocol/ext-apps";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { formatDistance, formatDuration } from "../../src/format";
import { routeToGpx } from "../../src/gpx";
import {
  type FeaturesData,
  type LonLat,
  type MapData,
  type MapFeature,
  type PoisData,
  ROUTE_TOOL,
  ROUTE_TYPES,
  type ReachableAreaData,
  type RouteData,
  type RouteType,
} from "../../src/types";
import { cumulativeDistances, renderElevation } from "./elevation";
import { poiIcon, poiStyle } from "./poi";
import "./style.css";

const ROUTE_LABELS: Record<RouteType, string> = {
  "foot-hiking": "Hiking",
  "foot-walking": "Walking",
  "cycling-mountain": "Mountain bike",
  "cycling-regular": "Bike",
  "cycling-road": "Road bike",
  "cycling-electric": "E-bike",
  "driving-car": "Car",
  "driving-hgv": "Truck",
  wheelchair: "Wheelchair",
};
// Line icons of the route types, as the content of a 24x24 SVG. The three unpowered bikes share one icon.
const BIKE_ICON =
  '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>';
const ROUTE_ICONS: Record<RouteType, string> = {
  "foot-hiking": '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  "foot-walking":
    '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.800 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/>',
  "cycling-mountain": BIKE_ICON,
  "cycling-regular": BIKE_ICON,
  "cycling-road": BIKE_ICON,
  "cycling-electric":
    '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  "driving-car":
    '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.900A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  "driving-hgv":
    '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.650a1 1 0 0 0-.22-.624l-3.480-4.350A1 1 0 0 0 17.520 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  wheelchair:
    '<circle cx="16" cy="4" r="1"/><path d="m18 19 1-7-6 1"/><path d="m5 8 3-3 5.500 3-2.360 3.500"/><path d="M4.240 14.500a5 5 0 0 0 6.880 6"/><path d="M13.760 17.500a5 5 0 0 0-6.880-6"/>',
};
// Line icons of the statistics, as the content of a 24x24 SVG
const STAT_ICONS = {
  distance: '<path d="m18 8 4 4-4 4"/><path d="M2 12h20"/><path d="m6 8-4 4 4 4"/>',
  duration: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  up: '<path d="M16 7h6v6"/><path d="m22 7-8.500 8.500-5-5L2 17"/>',
  down: '<path d="M16 17h6v-6"/><path d="m22 17-8.500-8.500-5 5L2 7"/>',
};
const AREA_COLORS = ["#2563eb", "#7c3aed", "#db2777", "#ea580c", "#ca8a04", "#059669"];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const appEl = $("app");
const statsEl = $("stats");
const statusEl = $("status");
const hintEl = $("hint");
const elevationEl = $("elevation");
const directionsEl = $<HTMLDetailsElement>("directions");
const stepsEl = $("steps");
const listEl = $<HTMLDetailsElement>("list");
const itemsEl = $("items");
const routeTypeEl = $<HTMLSelectElement>("route-type");
const reverseBtn = $<HTMLButtonElement>("reverse");
const downloadBtn = $<HTMLButtonElement>("download");
const fullscreenBtn = $<HTMLButtonElement>("fullscreen");

// Entries of the route type dropdown, with an icon in browsers supporting customizable selects (others only show the text)
for (const type of Object.keys(ROUTE_LABELS) as RouteType[]) {
  const option = new Option("", type);
  option.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ROUTE_ICONS[type]}</svg><span>${ROUTE_LABELS[type]}</span>`;
  routeTypeEl.add(option);
}

const node = <K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (className) e.className = className;
  return e;
};
const latLng = ([lon, lat]: readonly [number, number, number?]) => L.latLng(lat, lon);
const isLonLat = (v: unknown): v is LonLat => Array.isArray(v) && v.length >= 2 && v.every((n) => typeof n === "number");

// --- Host connection

/** How the view reaches the MCP server, through the host or a local stub in dev. */
interface Host {
  computeRoute(routeType: RouteType, stops: LonLat[]): Promise<RouteData>;
  download(filename: string, mimeType: string, content: string): Promise<boolean>;
  openLink(url: string): void;
  updateContext(text: string): void;
  toggleFullscreen?(): Promise<void>;
}
let host: Host | undefined;

// --- Map

const map = L.map("map", { zoomControl: true, worldCopyJump: true }).setView([46.8, 8.2], 7);
map.attributionControl.setPrefix("Leaflet");
const osmAttribution = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const baseLayers = {
  Standard: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: osmAttribution }),
  Topographic: L.tileLayer("https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", {
    maxZoom: 17,
    attribution: `${osmAttribution}, SRTM | <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)`,
  }),
  Cycling: L.tileLayer("https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png", {
    maxZoom: 20,
    attribution: `${osmAttribution} | <a href="https://www.cyclosm.org">CyclOSM</a>`,
  }),
};
L.control.layers(baseLayers, undefined, { position: "topright" }).addTo(map);
L.control.scale({ imperial: false }).addTo(map);
let baseLayerChosen = false;
map.on("baselayerchange", () => (baseLayerChosen = true));

/** Pick a base map suited to the activity, unless the user already chose one. */
function chooseBaseLayer(routeType?: RouteType) {
  if (baseLayerChosen && Object.values(baseLayers).some((l) => map.hasLayer(l))) return;
  const wanted =
    routeType === "foot-hiking" || routeType === "cycling-mountain"
      ? baseLayers.Topographic
      : routeType?.startsWith("cycling")
        ? baseLayers.Cycling
        : baseLayers.Standard;
  for (const layer of Object.values(baseLayers)) if (layer !== wanted) map.removeLayer(layer);
  wanted.addTo(map);
  baseLayerChosen = false;
}

const overlay = L.featureGroup().addTo(map);
const cursorMarker = L.marker([0, 0], {
  icon: L.divIcon({ className: "", html: '<div class="cursor-dot"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }),
  interactive: false,
  keyboard: false,
  zIndexOffset: 1000,
});

new ResizeObserver(() => map.invalidateSize()).observe($("map-wrap"));

// Links cannot navigate inside the sandboxed iframe: ask the host to open them
document.addEventListener("click", (event) => {
  const link = (event.target as Element).closest?.("a[href^='http']") as HTMLAnchorElement | null;
  if (!link) return;
  event.preventDefault();
  host?.openLink(link.href);
});

// --- State

let current: MapData | undefined;
let busy = false;
let statusTimer: ReturnType<typeof setTimeout> | undefined;

function setStatus(message: string, options: { error?: boolean; timeout?: number } = {}) {
  clearTimeout(statusTimer);
  statusEl.textContent = message;
  statusEl.classList.toggle("error", !!options.error);
  if (options.timeout) statusTimer = setTimeout(() => setStatus(""), options.timeout);
}

function setStats(items: { label: string; value: string; color?: string; icon?: keyof typeof STAT_ICONS }[]) {
  statsEl.replaceChildren(
    ...items.map(({ label, value, color, icon }) => {
      const stat = node("span", undefined, "stat");
      if (icon) {
        stat.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${STAT_ICONS[icon]}</svg>`;
        stat.title = label;
        stat.append(node("b", value));
        return stat;
      }
      if (color) {
        const swatch = node("span", undefined, "swatch");
        swatch.style.background = color;
        stat.append(swatch);
      }
      stat.append(node("b", value), ` ${label}`);
      return stat;
    }),
  );
}

function setRouteControls(visible: boolean) {
  routeTypeEl.hidden = reverseBtn.hidden = downloadBtn.hidden = !visible;
  if (!visible) {
    elevationEl.hidden = directionsEl.hidden = hintEl.hidden = true;
  }
  listEl.hidden = true;
}

function setBusy(value: boolean) {
  busy = value;
  routeTypeEl.disabled = reverseBtn.disabled = downloadBtn.disabled = value;
}

// --- Route

const stopIcon = (index: number, count: number) => {
  const kind = index === 0 ? "start" : index === count - 1 ? "end" : "via";
  const label = kind === "start" ? "A" : kind === "end" ? "B" : String(index);
  const size = kind === "via" ? 22 : 26;
  return L.divIcon({ className: "", html: `<div class="stop ${kind}">${label}</div>`, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
};

function stopPopup(route: RouteData, index: number): HTMLElement {
  const count = route.stops.length;
  const [lon, lat] = route.stops[index]!;
  const box = node("div");
  box.append(
    node("b", index === 0 ? "Start" : index === count - 1 ? "Destination" : `Waypoint ${index}`),
    node("span", `${lat.toFixed(5)}, ${lon.toFixed(5)}`, "muted"),
  );
  if (index > 0 && index < count - 1) {
    const remove = node("button", "Remove waypoint");
    remove.type = "button";
    remove.onclick = () => {
      map.closePopup();
      void updateRoute(route.route_type, route.stops.toSpliced(index, 1));
    };
    box.append(node("br"), remove);
  }
  return box;
}

function drawStops(route: RouteData, editable: boolean) {
  route.stops.forEach((stop, index) => {
    const marker = L.marker(latLng(stop), {
      icon: stopIcon(index, route.stops.length),
      draggable: editable,
      autoPan: true,
      zIndexOffset: 500,
      title: editable ? "Drag to move" : undefined,
    }).addTo(overlay);
    if (!editable) return;
    marker.bindPopup(() => stopPopup(route, index));
    marker.on("dragend", () => {
      const { lat, lng } = marker.getLatLng();
      void updateRoute(route.route_type, route.stops.with(index, [+lng.toFixed(6), +lat.toFixed(6)]));
    });
  });
}

function renderRoute(route: RouteData, fit: boolean) {
  current = route;
  overlay.clearLayers();
  cursorMarker.remove();
  chooseBaseLayer(route.route_type);
  const points = route.coordinates.map(latLng);
  L.polyline(points, { color: "#fff", weight: 8, opacity: 0.9, interactive: false }).addTo(overlay);
  const line = L.polyline(points, { color: "#2563eb", weight: 4.5, interactive: false }).addTo(overlay);
  // Wide transparent line to make the route easy to click
  const hit = L.polyline(points, { color: "#000", opacity: 0, weight: 24 }).addTo(overlay);
  hit.on("click", (event) => {
    if (busy) return;
    L.DomEvent.stop(event);
    let nearest = 0;
    let best = Infinity;
    points.forEach((p, i) => {
      const d = (p.lat - event.latlng.lat) ** 2 + ((p.lng - event.latlng.lng) * Math.cos((p.lat * Math.PI) / 180)) ** 2;
      if (d < best) {
        best = d;
        nearest = i;
      }
    });
    // Insert the waypoint between the two stops it falls between along the route
    const position = Math.max(1, route.stop_indexes.slice(0, -1).filter((i) => i <= nearest).length);
    const point: LonLat = [+event.latlng.lng.toFixed(6), +event.latlng.lat.toFixed(6)];
    void updateRoute(route.route_type, route.stops.toSpliced(position, 0, point));
  });
  drawStops(route, !!host);
  if (fit) map.fitBounds(line.getBounds(), { padding: [28, 28] });

  routeTypeEl.value = route.route_type;
  setRouteControls(true);
  setStats([
    { label: "Distance", value: formatDistance(route.distance), icon: "distance" },
    { label: "Duration", value: formatDuration(route.duration), icon: "duration" },
    ...(route.ascent !== undefined ? [{ label: "Ascent", value: `${Math.round(route.ascent)} m`, icon: "up" as const }] : []),
    ...(route.descent !== undefined ? [{ label: "Descent", value: `${Math.round(route.descent)} m`, icon: "down" as const }] : []),
  ]);

  const distances = cumulativeDistances(route.coordinates);
  const drawElevation = () =>
    renderElevation(elevationEl, route.coordinates, distances, (index) => {
      if (index === null) cursorMarker.remove();
      else cursorMarker.setLatLng(points[index]!).addTo(map);
    });
  drawElevation();
  redrawElevation = drawElevation;

  stepsEl.replaceChildren(
    ...route.steps.map((step) => {
      const item = node("li", step.instruction);
      if (step.distance > 0) item.append(node("small", formatDistance(step.distance)));
      item.onclick = () => {
        const point = points[step.index];
        if (!point) return;
        map.flyTo(point, Math.max(map.getZoom(), 15), { duration: 0.6 });
        cursorMarker.setLatLng(point).addTo(map);
      };
      return item;
    }),
  );
  directionsEl.hidden = route.steps.length === 0;
  directionsEl.querySelector("summary span")!.textContent = `Directions (${route.steps.length} steps)`;
}

let redrawElevation: (() => void) | undefined;
let lastWidth = 0;
new ResizeObserver(([entry]) => {
  const width = Math.round(entry!.contentRect.width);
  if (width !== lastWidth && current?.kind === "route") redrawElevation?.();
  lastWidth = width;
}).observe(appEl);

/** Show the requested stops right away, while the route is being computed. */
function previewStops(routeType: RouteType, stops: LonLat[]) {
  overlay.clearLayers();
  chooseBaseLayer(routeType);
  const points = stops.map(latLng);
  L.polyline(points, { color: "#2563eb", weight: 3, dashArray: "6 8", opacity: 0.7, interactive: false }).addTo(overlay);
  drawStops({ stops } as RouteData, false);
  map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
}

function describeForModel(route: RouteData): string {
  return (
    `The user edited the route on the interactive map. Current route (${route.route_type}): ` +
    `${formatDistance(route.distance)}, about ${formatDuration(route.duration)}` +
    (route.ascent !== undefined ? `, ${Math.round(route.ascent)} m ascent, ${Math.round(route.descent ?? 0)} m descent` : "") +
    `. It goes through, as [longitude, latitude]: ${route.stops.map((s) => `[${s.join(", ")}]`).join(" > ")}`
  );
}

/** Recompute the route after an edit made in the view. */
async function updateRoute(routeType: RouteType, stops: LonLat[]) {
  if (!host || busy) return;
  const previous = current?.kind === "route" ? current : undefined;
  setBusy(true);
  setStatus("Updating route…");
  hintEl.classList.add("fade");
  try {
    const route = await host.computeRoute(routeType, stops);
    renderRoute(route, false);
    setStatus("");
    host.updateContext(describeForModel(route));
  } catch (e) {
    if (previous) renderRoute(previous, false);
    setStatus(e instanceof Error ? e.message : String(e), { error: true, timeout: 7000 });
  } finally {
    setBusy(false);
  }
}

routeTypeEl.addEventListener("change", () => {
  if (current?.kind === "route") void updateRoute(routeTypeEl.value as RouteType, current.stops);
});
reverseBtn.addEventListener("click", () => {
  if (current?.kind === "route") void updateRoute(current.route_type, current.stops.toReversed());
});
downloadBtn.addEventListener("click", async () => {
  if (current?.kind !== "route" || !host) return;
  const ok = await host.download(`${current.route_type}-route.gpx`, "application/gpx+xml", routeToGpx(current));
  const label = downloadBtn.querySelector("span")!;
  label.textContent = ok ? "Saved" : "Failed";
  setTimeout(() => (label.textContent = "GPX"), 2000);
});
fullscreenBtn.addEventListener("click", () => void host?.toggleFullscreen?.());

// --- Reachable areas

function renderReachableArea(data: ReachableAreaData) {
  current = data;
  overlay.clearLayers();
  setRouteControls(false);
  chooseBaseLayer(data.route_type);
  const values = [...new Set(data.areas.map((a) => a.value))].sort((a, b) => a - b);
  const color = (value: number) => AREA_COLORS[values.indexOf(value) % AREA_COLORS.length]!;
  const format = (value: number) => (data.range_type === "time" ? formatDuration(value) : formatDistance(value));
  // Largest areas first so that smaller ones stay visible and clickable on top
  for (const area of [...data.areas].sort((a, b) => b.value - a.value)) {
    const popup = node("div");
    popup.append(node("b", `Within ${format(area.value)}`), node("span", ROUTE_LABELS[data.route_type], "muted"));
    if (area.area !== undefined) popup.append(node("br"), `${(area.area / 1e6).toFixed(1)} km²`);
    L.polygon(
      area.polygon.map((ring) => ring.map(latLng)),
      { color: color(area.value), weight: 2, fillOpacity: 0.18 },
    )
      .bindPopup(popup)
      .addTo(overlay);
  }
  const centers = new Map(data.areas.map((a) => [a.group, a.center]));
  for (const center of centers.values()) {
    L.circleMarker(latLng(center), { radius: 6, color: "#fff", weight: 2, fillColor: "#1a1a18", fillOpacity: 1 }).addTo(overlay);
  }
  map.fitBounds(overlay.getBounds(), { padding: [24, 24] });
  setStats([{ label: "", value: ROUTE_LABELS[data.route_type] }, ...values.map((value) => ({ label: "", value: format(value), color: color(value) }))]);
}

// --- Points of interest

function renderPois(data: PoisData) {
  current = data;
  overlay.clearLayers();
  setRouteControls(false);
  chooseBaseLayer();
  const [[west, south], [east, north]] = data.bbox;
  L.rectangle(
    [
      [south, west],
      [north, east],
    ],
    { color: "#2563eb", weight: 1.5, dashArray: "5 6", fill: false, interactive: false },
  ).addTo(overlay);
  for (const poi of data.pois) {
    const popup = node("div");
    popup.append(node("b", poi.name));
    if (poi.categories.length) popup.append(node("span", poi.categories.join(", ").replaceAll("_", " "), "muted"));
    for (const key of ["opening_hours", "phone", "address"]) {
      if (poi.tags[key]) popup.append(node("div", poi.tags[key]));
    }
    if (/^https?:\/\//.test(poi.tags.website ?? "")) {
      const link = node("a", "Website");
      link.href = poi.tags.website!;
      popup.append(link);
    }
    L.marker([poi.latitude, poi.longitude], { icon: poiIcon(poi.categories) })
      .bindPopup(popup)
      .bindTooltip(poi.name)
      .addTo(overlay);
  }
  map.fitBounds(overlay.getBounds(), { padding: [24, 24] });
  setStats([{ label: data.pois.length === 1 ? "point of interest" : "points of interest", value: String(data.pois.length) }]);
}

// --- Generic features: places and trails

const FEATURE_COLORS = ["#db2777", "#7c3aed", "#ea580c", "#059669", "#0891b2", "#ca8a04", "#4f46e5", "#be123c"];
const TAG_LABELS: Record<string, string> = {
  ele: "Elevation (m)",
  opening_hours: "Open",
  "addr:street": "Street",
  "addr:city": "City",
  "osmc:symbol": "Waymark",
};

function featurePopup(feature: MapFeature): HTMLElement {
  const popup = node("div");
  popup.append(node("b", feature.name));
  if (feature.category) popup.append(node("span", feature.category, "muted"));
  for (const [key, value] of Object.entries(feature.tags ?? {})) {
    if (key === "website") continue;
    const label = TAG_LABELS[key] ?? key[0]!.toUpperCase() + key.slice(1).replaceAll("_", " ");
    popup.append(node("div", key === "address" || key === "description" ? value : `${label}: ${value}`));
  }
  if (/^https?:\/\//.test(feature.url ?? "")) {
    const link = node("a", feature.url!.includes("openstreetmap.org") ? "View on OpenStreetMap" : "Website");
    link.href = feature.url!;
    popup.append(link);
  }
  return popup;
}

function renderFeatures(data: FeaturesData) {
  current = data;
  overlay.clearLayers();
  cursorMarker.remove();
  setRouteControls(false);
  chooseBaseLayer(data.route?.route_type);
  const outline = { color: "#2563eb", weight: 1.5, dashArray: "5 6", fill: false, interactive: false };
  if (data.bbox) {
    const [[west, south], [east, north]] = data.bbox;
    L.rectangle(
      [
        [south, west],
        [north, east],
      ],
      outline,
    ).addTo(overlay);
  }
  if (data.around) L.circle(latLng(data.around.center), { ...outline, radius: data.around.radius }).addTo(overlay);
  if (data.route) {
    const points = data.route.coordinates.map(latLng);
    L.polyline(points, { color: "#fff", weight: 8, opacity: 0.9, interactive: false }).addTo(overlay);
    L.polyline(points, { color: "#2563eb", weight: 4.5, interactive: false }).addTo(overlay);
    drawStops(data.route, false);
  }

  const hasLines = data.features.some((f) => f.lines?.length);
  let lineCount = 0;
  const items = data.features.map((feature) => {
    const group = L.featureGroup().addTo(overlay);
    const item = node("li", feature.name);
    if (feature.category) item.append(node("small", feature.category));
    if (feature.lines?.length) {
      const color = FEATURE_COLORS[lineCount++ % FEATURE_COLORS.length]!;
      const swatch = node("span", undefined, "swatch");
      swatch.style.background = color;
      item.prepend(swatch);
      L.polyline(
        feature.lines.map((line) => line.map(latLng)),
        { color: "#fff", weight: 7, opacity: 0.8, interactive: false },
      ).addTo(group);
      L.polyline(
        feature.lines.map((line) => line.map(latLng)),
        { color, weight: 4, opacity: 0.9 },
      )
        .bindTooltip(feature.name, { sticky: true })
        .addTo(group);
    }
    if (feature.point && hasLines) {
      // Points listed with trails are landmarks (start, destination): keep them neutral
      L.circleMarker(latLng(feature.point), { radius: 7, color: "#fff", weight: 2, fillColor: "#1a1a18", fillOpacity: 0.95 })
        .bindTooltip(feature.name)
        .addTo(group);
    } else if (feature.point) {
      // Places get the colour and icon of their category, repeated in the list
      const swatch = node("span", undefined, "swatch round");
      swatch.style.background = poiStyle([feature.category]).color;
      item.prepend(swatch);
      L.marker(latLng(feature.point), { icon: poiIcon([feature.category]) })
        .bindTooltip(feature.name)
        .addTo(group);
    }
    group.bindPopup(() => featurePopup(feature));
    item.onclick = () => {
      const bounds = group.getBounds();
      if (!bounds.isValid()) return;
      if (feature.lines?.length) map.fitBounds(bounds, { padding: [30, 30] });
      else map.setView(bounds.getCenter(), Math.max(map.getZoom(), 15));
      group.openPopup(feature.point ? latLng(feature.point) : bounds.getCenter());
    };
    return item;
  });
  const bounds = overlay.getBounds();
  if (bounds.isValid()) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });

  itemsEl.replaceChildren(...items);
  listEl.hidden = items.length === 0;
  listEl.open = items.length > 0 && items.length <= 12;
  listEl.querySelector("summary span")!.textContent = `${data.title} (${items.length})`;
  setStats([
    { label: items.length === 1 ? "result" : "results", value: String(items.length) },
    ...(data.route ? [{ label: "route", value: formatDistance(data.route.distance) }] : []),
  ]);
  if (!items.length) setStatus("Nothing found in this area", { timeout: 6000 });
}

function render(data: MapData) {
  setStatus("");
  if (data.kind === "route") {
    renderRoute(data, true);
    if (host) {
      hintEl.hidden = false;
      hintEl.classList.remove("fade");
      setTimeout(() => hintEl.classList.add("fade"), 6000);
    }
  } else if (data.kind === "reachable_area") renderReachableArea(data);
  else if (data.kind === "pois") renderPois(data);
  else if (data.kind === "features") renderFeatures(data);
}

const isMapData = (value: unknown): value is MapData =>
  typeof value === "object" && value !== null && ["route", "reachable_area", "pois", "features"].includes((value as { kind?: string }).kind ?? "");

// --- Connect to the host

function applyHostContext(ctx: McpUiHostContext) {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
  if (ctx.availableDisplayModes) fullscreenBtn.hidden = !ctx.availableDisplayModes.includes("fullscreen");
  if (ctx.displayMode) {
    // The icon of the fullscreen button follows this class
    appEl.classList.toggle("fullscreen", ctx.displayMode === "fullscreen");
  }
  if (ctx.safeAreaInsets) {
    const { top, right, bottom, left } = ctx.safeAreaInsets;
    appEl.style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
  }
}

const textOf = (content: unknown) =>
  (Array.isArray(content) ? content : [])
    .map((c: { type?: string; text?: string }) => (c.type === "text" ? c.text : ""))
    .filter(Boolean)
    .join("\n");

function connectToHost() {
  const app = new App({ name: "OpenRoute map", version: "1.0.0" });

  app.ontoolinput = ({ arguments: args }) => {
    setStatus("Loading…");
    const from = args?.from_coordinates;
    const to = args?.to_coordinates;
    if (isLonLat(from) && isLonLat(to)) {
      const via = Array.isArray(args?.waypoints) ? args.waypoints.filter(isLonLat) : [];
      const routeType = ROUTE_TYPES.includes(args?.route_type as RouteType) ? (args!.route_type as RouteType) : "foot-hiking";
      setStatus("Computing route…");
      previewStops(routeType, [from, ...via, to]);
    }
  };
  app.ontoolresult = (result) => {
    if (result.isError) setStatus(textOf(result.content) || "The tool call failed", { error: true });
    else if (isMapData(result.structuredContent)) render(result.structuredContent);
    else setStatus("Nothing to show on the map", { error: true });
  };
  app.ontoolcancelled = () => setStatus("Cancelled", { timeout: 4000 });
  app.onhostcontextchanged = applyHostContext;
  app.onteardown = async () => ({});
  app.onerror = console.error;

  host = {
    async computeRoute(routeType, stops) {
      const result = await app.callServerTool({
        name: ROUTE_TOOL,
        arguments: {
          route_type: routeType,
          from_coordinates: stops[0],
          to_coordinates: stops.at(-1),
          waypoints: stops.slice(1, -1),
        },
      });
      const data = result.structuredContent;
      if (result.isError || !isMapData(data) || data.kind !== "route") throw new Error(textOf(result.content) || "Could not compute the route");
      return data;
    },
    async download(filename, mimeType, content) {
      if (app.getHostCapabilities()?.downloadFile) {
        try {
          const { isError } = await app.downloadFile({
            contents: [{ type: "resource", resource: { uri: `file:///${filename}`, mimeType, text: content } }],
          });
          if (!isError) return true;
        } catch (e) {
          console.warn("Host download failed, trying a direct download", e);
        }
      }
      return browserDownload(filename, mimeType, content);
    },
    openLink(url) {
      app.openLink({ url }).catch(console.warn);
    },
    updateContext(text) {
      if (app.getHostCapabilities()?.updateModelContext) app.updateModelContext({ content: [{ type: "text", text }] }).catch(console.warn);
    },
    async toggleFullscreen() {
      const mode = app.getHostContext()?.displayMode === "fullscreen" ? "inline" : "fullscreen";
      const result = await app.requestDisplayMode({ mode });
      applyHostContext({ displayMode: result.mode });
    },
  };

  app
    .connect()
    .then(() => {
      const ctx = app.getHostContext();
      if (ctx) applyHostContext(ctx);
    })
    .catch((e) => setStatus(`Could not connect to the host: ${e instanceof Error ? e.message : e}`, { error: true }));
}

function browserDownload(filename: string, mimeType: string, content: string): boolean {
  try {
    const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
    const link = node("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    return false;
  }
}

if (import.meta.env.DEV && window.parent === window) {
  // `npm run dev:view`: preview the view in a browser with sample data, without a host
  void import("./demo").then(({ demoHost, demoData }) => {
    host = { ...demoHost, download: async (...args) => browserDownload(...args) };
    fullscreenBtn.hidden = false;
    fullscreenBtn.onclick = () => appEl.classList.toggle("fullscreen");
    render(demoData(new URLSearchParams(location.search).get("demo") ?? "route"));
  });
} else {
  connectToHost();
}
