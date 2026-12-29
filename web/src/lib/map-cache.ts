import "server-only";

import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gzip } from "node:zlib";

import { mapListings } from "./api";
import { toFilter, toQueryString, type SearchState } from "./search-params";
import { TtlCache } from "./ttl-cache";

const MAX_POINTS = 10_000;
const TTL = 2 * 60_000;
/** A full map is about 340 KB gzipped: 50 searches stay under 20 MB. */
const MAX_ENTRIES = 50;

export interface MapPins {
  /** The points as gzipped JSON, ready to send. */
  gzipped: Buffer;
  etag: string;
}

// On globalThis: Next bundles the route and the server actions apart, and each would
// otherwise have its own copy of this module, and of the cache to clear.
const shared = globalThis as typeof globalThis & { griffonMapPins?: TtlCache<MapPins> };
const cache = (shared.griffonMapPins ??= new TtlCache<MapPins>(TTL, MAX_ENTRIES));

const compress = promisify(gzip);

/** The pins of a search, kept two minutes: they mostly change with a scrape. */
export function getMapPins(state: SearchState): Promise<MapPins> {
  // Neither the order of the list nor its grouping changes the pins.
  const key = toQueryString({ ...state, tri: undefined, unites: undefined });
  return cache.get(key, async () => {
    const gzipped = await compress(JSON.stringify(await mapListings(toFilter(state), MAX_POINTS)));
    return { gzipped, etag: `"${createHash("sha1").update(gzipped).digest("base64url")}"` };
  });
}

/** After a listing is hidden or shown again: it leaves or rejoins every search. */
export function clearMapPins() {
  cache.clear();
}
