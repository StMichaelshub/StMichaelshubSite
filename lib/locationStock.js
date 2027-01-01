/**
 * Stock and price at each location.
 *
 * This file is the same in the inventory app, both tills and the website: change one, change all.
 *
 * Product.quantity is the stock of the whole business. Once an admin has given each location its own
 * stock (Store.separateStock, switched on at Stock > Stock by Location):
 *   - Product.stockByLocation holds what every location except the main one has, by location id;
 *   - the main location (the Warehouse) has the rest of quantity.
 * So the parts always add up to quantity, and a stock change that names no location is the Warehouse's.
 * Before it is switched on, every location shares quantity.
 *
 * Product.hotelPrice is what the Hotel charges when that differs from the normal price.
 */

const token = (value) => String(value?._id || value || "").trim().toLowerCase();

/** Parts of a pack add up to figures such as 2.9999999999999996: this drops the rounding noise only. */
const tidy = (value) => Math.round((Number(value) || 0) * 1e10) / 1e10 + 0;

/** The location a shop rule is about: by its name first, then by the website it serves. */
const pick = (locations, name, match, site) =>
  locations.find((location) => token(location.name) === name) ||
  locations.find((location) => match.test(location.name || "")) ||
  locations.find((location) => location.publicSite === site) ||
  null;

/** What is needed to read or change stock, from the store's settings. */
export function stockRulesOf(store) {
  const locations = (Array.isArray(store?.locations) ? store.locations : []).filter((location) => location?._id && location.name);
  const active = locations.filter((location) => location.isActive !== false);
  const separate = Boolean(store?.separateStock?.since && store.separateStock.mainLocationId);
  const main = separate
    ? { _id: store.separateStock.mainLocationId }
    : pick(active, "warehouse", /warehouse/i, "store") || active[0] || null;
  const hotel = pick(active, "hotel", /hotel/i, "hotel");
  return {
    separate,
    since: store?.separateStock?.since || null,
    mainId: main ? String(main._id) : "",
    hotelId: hotel ? String(hotel._id) : "",
    locations: locations.map((location) => ({ _id: String(location._id), name: String(location.name).trim(), isActive: location.isActive !== false })),
  };
}

/** Reads the rules. Takes the Store model to use, so the desktop till can ask its cloud database. */
export async function loadStockRules(Store, { session } = {}) {
  const store = await Store.findOne({ "locations.0": { $exists: true } })
    .select("locations._id locations.name locations.isActive locations.publicSite separateStock")
    .session(session || null)
    .lean();
  return stockRulesOf(store);
}

/**
 * The location a saved record belongs to: by its id, else by its name. Website orders and old records
 * that name no location belong to the main one.
 */
export function locationIdOf(rules, ...values) {
  for (const value of values) {
    const wanted = token(value?.name && !value._id ? value.name : value);
    if (!wanted) continue;
    const found = rules.locations.find((location) => location._id === wanted) || rules.locations.find((location) => token(location.name) === wanted);
    if (found) return found._id;
  }
  return rules.mainId;
}

/** A single sold out of a pack has no stock of its own: it is part of the pack's. */
export const isUnitOfPack = (product) => Boolean(product?.isChildProduct && product.parentProduct && product.packType !== "pack");

const partsOf = (product) => {
  const parts = product?.stockByLocation;
  return parts instanceof Map ? Object.fromEntries(parts) : parts || {};
};

/** Stock of a product (not a single out of a pack) at a location; of the whole business without one. */
export function stockAt(product, rules, locationId) {
  const total = Number(product?.quantity) || 0;
  if (!rules?.separate || !locationId) return tidy(total);
  const parts = partsOf(product);
  const id = String(locationId);
  if (id !== rules.mainId) return tidy(parts[id]);
  return tidy(total - Object.entries(parts).reduce((sum, [key, value]) => (key === rules.mainId ? sum : sum + (Number(value) || 0)), 0));
}

/** The same, for any product: a single out of a pack is given its pack (`parent`). */
export function stockAtFor(product, parent, rules, locationId) {
  if (!isUnitOfPack(product)) return stockAt(product, rules, locationId);
  if (!parent) return tidy(product?.quantity);
  return tidy(stockAt(parent, rules, locationId) * (Number(parent.qtyPerPack) || 1));
}

/** What to $inc when stock comes into (+) or leaves (-) a location. */
export function stockChange(rules, locationId, amount) {
  const id = String(locationId || "");
  if (!rules?.separate || !id || id === rules.mainId) return { quantity: amount };
  return { quantity: amount, [`stockByLocation.${id}`]: amount };
}

/** What to $inc when stock moves between two locations, or null when that changes nothing. */
export function transferChange(rules, fromId, toId, amount) {
  const from = String(fromId || "");
  const to = String(toId || "");
  if (!rules?.separate || from === to || !amount) return null;
  const change = {};
  if (from && from !== rules.mainId) change[`stockByLocation.${from}`] = -amount;
  if (to && to !== rules.mainId) change[`stockByLocation.${to}`] = amount;
  return Object.keys(change).length > 0 ? change : null;
}

/** What a product sells for at a location. Rooms have one price. */
export function priceAt(product, rules, locationId) {
  const normal = Number(product?.salePriceIncTax) || 0;
  const hotelPrice = Number(product?.hotelPrice) || 0;
  const atHotel = Boolean(rules?.hotelId) && String(locationId || "") === rules.hotelId;
  return atHotel && hotelPrice > 0 && product.productType !== "room" ? hotelPrice : normal;
}

/**
 * Stock and price at every location, by location id: { [id]: { stock, price } }. Sent with a product to
 * the till, which keeps its products offline and may be used at either location.
 */
export function placesOf(product, parent, rules) {
  return Object.fromEntries(
    rules.locations.map((location) => [
      location._id,
      { stock: stockAtFor(product, parent, rules, location._id), price: priceAt(product, rules, location._id) },
    ])
  );
}

/** A product as it is at one location: `quantity` and `salePriceIncTax` become that location's. */
export function atLocation(product, locationId) {
  const place = product?.places?.[String(locationId || "")];
  return place ? { ...product, quantity: place.stock, salePriceIncTax: place.price } : product;
}
