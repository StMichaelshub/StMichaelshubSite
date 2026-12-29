/**
 * Stock maths that browser pages need. Kept free of database imports:
 * lib/inventory.js loads mongoose models, and importing it from a page
 * crashes the site in the browser.
 */

/**
 * How many whole units the website can sell: stock less what open orders hold.
 * The website sells whole units only. A pack product's count can hold part of a
 * pack (when the till sells singles from a pack, it takes singles / pack size
 * off the count), so 0.29 of a pack is none to sell and 174.5 packs is 174. The
 * small allowance stops a count such as 2.9999999 from rounding drift being
 * read as 2.
 */
export function getAvailableInventoryQuantity(product) {
  const quantity = Number.isFinite(product?.quantity) ? product.quantity : 0;
  const reservedQuantity = Number.isFinite(product?.reservedQuantity)
    ? product.reservedQuantity
    : 0;

  return Math.max(0, Math.floor(quantity - reservedQuantity + 1e-6));
}
