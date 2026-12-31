// Staff-controlled inventory exclusions never change a listing, its owner,
// photographs or existing bookings. Only service-side callers can read them.
export class PublicInventoryError extends Error {
  constructor() {
    super('Parking availability could not be confirmed. Please try again.');
    this.status = 503;
    this.code = 'public_inventory_unavailable';
  }
}

function listingId(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !/^[1-9]\d*$/.test(value)) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export async function excludedPublicListingIds(db, values) {
  if (!Array.isArray(values) || values.length > 100) throw new PublicInventoryError();
  const ids = values.map(listingId);
  if (ids.some(id => id === null)) throw new PublicInventoryError();
  const requested = new Set(ids);
  if (!requested.size) return new Set();
  let result;
  try {
    result = await db.rpc('excluded_public_listing_ids', {p_listing_ids: [...requested]});
  } catch {
    throw new PublicInventoryError();
  }
  if (result?.error || !Array.isArray(result?.data)) throw new PublicInventoryError();
  const excluded = new Set();
  for (const row of result.data) {
    const id = row && typeof row === 'object' && !Array.isArray(row) ? listingId(row.listing_id) : null;
    if (id === null || !requested.has(id) || excluded.has(id)) throw new PublicInventoryError();
    excluded.add(id);
  }
  return excluded;
}

export async function isPublicListingExcluded(db, id) {
  return (await excludedPublicListingIds(db, [id])).has(Number(id));
}
