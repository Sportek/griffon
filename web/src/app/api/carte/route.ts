import { gunzipSync } from "node:zlib";

import { ApiError } from "@/lib/api";
import { getMapPins, type MapPins } from "@/lib/map-cache";
import { parseSearch } from "@/lib/search-params";

export const dynamic = "force-dynamic";

/**
 * The map's pins for a search, with the page's query string. Fetched by the map once the
 * list is on screen: thousands of points weigh megabytes, and inlined in the page they
 * held back its first paint.
 */
export async function GET(request: Request) {
  const params: Record<string, string> = {};
  new URL(request.url).searchParams.forEach((value, key) => (params[key] = value));
  let pins: MapPins;
  try {
    pins = await getMapPins(parseSearch(params));
  } catch (e) {
    const message = e instanceof ApiError ? e.message : "Une erreur inattendue est survenue.";
    return Response.json({ error: message }, { status: 502 });
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    // The browser asks every time, so a listing just hidden does not linger; when nothing
    // changed the answer is an empty 304.
    "Cache-Control": "private, no-cache",
    ETag: pins.etag,
    Vary: "Accept-Encoding",
  };
  // A proxy may have weakened the tag (W/"...") on its way.
  if (request.headers.get("if-none-match")?.includes(pins.etag)) {
    return new Response(null, { status: 304, headers });
  }
  // Next compresses its pages but not a route's response: 10 000 points are 2 MB of JSON,
  // a sixth of that gzipped.
  if (/\bgzip\b/.test(request.headers.get("accept-encoding") ?? "")) {
    return new Response(new Uint8Array(pins.gzipped), { headers: { ...headers, "Content-Encoding": "gzip" } });
  }
  return new Response(new Uint8Array(gunzipSync(pins.gzipped)), { headers });
}
