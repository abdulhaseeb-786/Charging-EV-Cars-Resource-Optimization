/**
 * Answers the two API requests the site makes from files in public/data
 * (written by export_web_data.py), for hosting without a backend.
 * Filtering and paging match GET /api/sessions in api/main.py.
 */
import type { SessionPage } from "./api";
import type { Visit } from "./sim/types";

const files = new Map<string, Promise<unknown>>();

function load<T>(name: string): Promise<T> {
  let file = files.get(name);
  if (!file) {
    file = fetch(`/data/${name}`).then((res) => {
      if (!res.ok) throw new Error(`Couldn't load the saved results (${res.status})`);
      return res.json();
    });
    // A failed download is tried again next time.
    file.catch(() => files.delete(name));
    files.set(name, file);
  }
  return file as Promise<T>;
}

export function queryVisits(visits: Visit[], params: URLSearchParams): SessionPage {
  const day = params.has("day") ? Number(params.get("day")) : null;
  const status = params.get("status") ?? "all";
  const query = (params.get("q") ?? "").trim().toLowerCase();
  const page = Number(params.get("page") ?? 1);
  const pageSize = Number(params.get("page_size") ?? 25);
  const matching = visits.filter(
    (v) =>
      (day === null || v.day === day) &&
      (status === "all" || v.outcome === status) &&
      (!query || `${v.request_id} ${v.driver_id} ${v.driver_type} ${v.action}`.toLowerCase().includes(query)),
  );
  return {
    items: matching.slice((page - 1) * pageSize, page * pageSize),
    total: matching.length,
    page,
    pages: Math.ceil(matching.length / pageSize),
  };
}

export async function staticRequest<T>(url: string): Promise<T> {
  const { pathname, searchParams: params } = new URL(url, "http://static.invalid");
  const scenario = params.get("scenario");
  const policy = params.get("policy");
  if (pathname === "/api/overview") {
    const all = await load<Record<string, T>>("overview.json");
    const found = all[`${scenario}-${policy}-${params.get("seed")}`];
    if (!found) throw new Error("No results match the selected experiment.");
    return found;
  }
  // The same limits the API enforces on the day number.
  const day = params.has("day") ? Number(params.get("day")) : null;
  if (day !== null && (!Number.isInteger(day) || day < 1 || day > 60)) throw new Error("Choose a day from 1 to 60.");
  return queryVisits(await load<Visit[]>(`visits-${scenario}-${policy}.json`), params) as T;
}
