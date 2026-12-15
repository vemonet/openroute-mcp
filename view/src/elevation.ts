import { formatDistance } from "../../src/format";
import type { LonLatEle } from "../../src/types";

const SVG = "http://www.w3.org/2000/svg";
const HEIGHT = 96;
const PAD = { top: 14, right: 6, bottom: 16, left: 40 };

const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) => {
  const node = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
};

/** Cumulative distance in metres along the route, one value per coordinate. */
export function cumulativeDistances(coordinates: LonLatEle[]): number[] {
  const rad = Math.PI / 180;
  const out = [0];
  for (let i = 1; i < coordinates.length; i++) {
    const [lon1, lat1] = coordinates[i - 1]!;
    const [lon2, lat2] = coordinates[i]!;
    const a =
      Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
    out.push(out[i - 1]! + 2 * 6371000 * Math.asin(Math.sqrt(a)));
  }
  return out;
}

/**
 * Draw the elevation profile in `container`. Calls `onHover` with the index of
 * the coordinate under the pointer, or null when the pointer leaves.
 */
export function renderElevation(
  container: HTMLElement,
  coordinates: LonLatEle[],
  distances: number[],
  onHover: (index: number | null) => void,
): void {
  container.replaceChildren();
  const total = distances.at(-1) ?? 0;
  if (coordinates.length < 2 || total === 0 || coordinates.some((c) => c[2] === undefined)) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  const elevations = coordinates.map((c) => c[2]!);
  const width = Math.max(container.clientWidth - 20, 200);
  let min = Math.min(...elevations);
  let max = Math.max(...elevations);
  if (max - min < 20) {
    // Avoid exaggerating flat routes
    const mid = (min + max) / 2;
    min = mid - 10;
    max = mid + 10;
  }
  const innerW = width - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const x = (d: number) => PAD.left + (d / total) * innerW;
  const y = (e: number) => PAD.top + (1 - (e - min) / (max - min)) * innerH;

  const svg = el("svg", { viewBox: `0 0 ${width} ${HEIGHT}`, role: "img", "aria-label": "Elevation profile of the route" });
  for (const value of [min, max]) {
    svg.append(el("line", { class: "grid", x1: PAD.left, x2: width - PAD.right, y1: y(value), y2: y(value) }));
    const label = el("text", { x: PAD.left - 6, y: y(value) + 4, "text-anchor": "end" });
    label.textContent = `${Math.round(value)} m`;
    svg.append(label);
  }
  const end = el("text", { x: width - PAD.right, y: HEIGHT - 2, "text-anchor": "end" });
  end.textContent = formatDistance(total);
  const start = el("text", { x: PAD.left, y: HEIGHT - 2 });
  start.textContent = "0";
  svg.append(start, end);

  // One point per horizontal pixel is enough
  const stride = Math.max(1, Math.floor(coordinates.length / innerW));
  let path = "";
  for (let i = 0; i < coordinates.length; i += stride) path += `${path ? "L" : "M"}${x(distances[i]!).toFixed(1)},${y(elevations[i]!).toFixed(1)}`;
  path += `L${x(total).toFixed(1)},${y(elevations.at(-1)!).toFixed(1)}`;
  const base = PAD.top + innerH;
  svg.append(el("path", { class: "area", d: `${path}L${x(total)},${base}L${PAD.left},${base}Z` }), el("path", { class: "line", d: path }));

  const cursor = el("line", { class: "cursor", y1: PAD.top, y2: base, visibility: "hidden" });
  const dot = el("circle", { class: "dot", r: 4, visibility: "hidden" });
  svg.append(cursor, dot);
  const readout = document.createElement("div");
  readout.className = "readout";
  container.append(svg, readout);

  const hide = () => {
    cursor.setAttribute("visibility", "hidden");
    dot.setAttribute("visibility", "hidden");
    readout.textContent = "";
    onHover(null);
  };
  const move = (event: PointerEvent) => {
    const rect = svg.getBoundingClientRect();
    const d = (((event.clientX - rect.left) / rect.width) * width - PAD.left) / innerW;
    if (d < 0 || d > 1) return hide();
    const target = d * total;
    // Binary search for the closest coordinate
    let lo = 0;
    let hi = distances.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (distances[mid]! < target) lo = mid + 1;
      else hi = mid;
    }
    const i = lo;
    const cx = x(distances[i]!);
    cursor.setAttribute("x1", String(cx));
    cursor.setAttribute("x2", String(cx));
    cursor.setAttribute("visibility", "visible");
    dot.setAttribute("cx", String(cx));
    dot.setAttribute("cy", String(y(elevations[i]!)));
    dot.setAttribute("visibility", "visible");
    // Grade over a window of about 100 m to smooth out noise
    let a = i;
    let b = i;
    while (a > 0 && distances[i]! - distances[a]! < 50) a--;
    while (b < distances.length - 1 && distances[b]! - distances[i]! < 50) b++;
    const run = distances[b]! - distances[a]!;
    const grade = run > 0 ? ((elevations[b]! - elevations[a]!) / run) * 100 : 0;
    readout.textContent = `${formatDistance(distances[i]!)} · ${Math.round(elevations[i]!)} m · ${grade >= 0 ? "+" : ""}${grade.toFixed(0)}%`;
    onHover(i);
  };
  svg.addEventListener("pointermove", move);
  svg.addEventListener("pointerdown", move);
  svg.addEventListener("pointerleave", hide);
}
