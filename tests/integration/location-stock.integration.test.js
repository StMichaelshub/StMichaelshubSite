import Order from "@/models/Order";
import { Product } from "@/models/Product";
import Store from "@/models/Store";
import { finalizeInventoryForSale } from "@/lib/inventory";
import { getStorefrontProducts } from "@/lib/storefrontCatalog";
import ordersHandler from "@/pages/api/orders/index";
import { createApiMocks } from "./test-helpers";

const customer = { name: "Chioma Tester", email: "chioma@example.com", phone: "08011112222", address: "14 Market Road", city: "Lagos" };

/** A shop whose Warehouse serves the store website and whose Hotel serves the hotel website. */
async function createShop({ separate }) {
  const store = await Store.create({
    storeName: "Test",
    locations: [
      { name: "Warehouse", publicSite: "store", isActive: true },
      { name: "Hotel", publicSite: "hotel", isActive: true },
    ],
  });
  const [warehouse, hotel] = store.locations;
  if (separate) {
    await Store.collection.updateOne({ _id: store._id }, { $set: { separateStock: { since: new Date(), mainLocationId: warehouse._id, by: "Test" } } });
  }
  const product = (fields) =>
    Product.create({ description: "x", category: "Drinks", costPrice: 100, locations: ["Warehouse", "Hotel"], reservedQuantity: 0, ...fields });
  const coke = await product({ name: "Coke", salePriceIncTax: 300, hotelPrice: 500, quantity: 10, stockByLocation: separate ? { [hotel._id]: 7 } : undefined });
  const pack = await product({ name: "Water pack", salePriceIncTax: 1000, packType: "pack", qtyPerPack: 10, quantity: 5, stockByLocation: separate ? { [hotel._id]: 4 } : undefined });
  const single = await product({ name: "Water", salePriceIncTax: 120, isChildProduct: true, parentProduct: pack._id, quantity: 50 });
  return { warehouse, hotel, coke, pack, single };
}

async function placeOrder(product, quantity) {
  const { req, res } = createApiMocks({ method: "POST", body: { customer, cartProducts: [{ _id: String(product._id), quantity }], siteKey: "store" } });
  await ordersHandler(req, res);
  return { status: res.statusCode, body: res._getJSONData() };
}

const stockOf = async (product, location) => {
  const saved = await Product.findById(product._id).lean();
  return { total: saved.quantity, there: saved.stockByLocation?.[String(location._id)] ?? 0, held: saved.reservedQuantity || 0 };
};

describe("stock and price of each location", () => {
  it("shows each website what its own location has and charges, and nothing about the other", async () => {
    await createShop({ separate: true });
    const find = (products, name) => products.find((product) => product.name === name);
    const store = await getStorefrontProducts({ site: "store" });
    const hotel = await getStorefrontProducts({ site: "hotel" });
    expect(find(store, "Coke")).toMatchObject({ quantity: 3, salePriceIncTax: 300 });
    expect(find(hotel, "Coke")).toMatchObject({ quantity: 7, salePriceIncTax: 500 });
    expect(find(store, "Water").quantity).toBe(10);
    expect(JSON.stringify([...store, ...hotel])).not.toMatch(/stockByLocation|hotelPrice/i);
  });

  it("sells only what the Warehouse has once stock is separate", async () => {
    const { coke, single, pack, hotel, warehouse } = await createShop({ separate: true });
    expect((await placeOrder(coke, 4)).status).toBeGreaterThanOrEqual(400);
    const placed = await placeOrder(coke, 3);
    expect(placed.status).toBe(201);
    const order = await Order.findById(placed.body.orderId).lean();
    expect(order.items[0].price).toBe(300);
    expect((await placeOrder(coke, 1)).status).toBeGreaterThanOrEqual(400);

    await finalizeInventoryForSale(order.items, { orderId: order._id, locationId: order.locationId, locationName: order.locationName });
    expect(await stockOf(coke, hotel)).toEqual({ total: 7, there: 7, held: 0 });

    await finalizeInventoryForSale([{ productId: single._id, quantity: 5 }], { locationId: warehouse._id });
    expect(await stockOf(pack, hotel)).toMatchObject({ total: 4.5, there: 4 });
  });

  it("sells from the shared stock until it is separate", async () => {
    const { coke, hotel } = await createShop({ separate: false });
    const placed = await placeOrder(coke, 8);
    expect(placed.status).toBe(201);
    const order = await Order.findById(placed.body.orderId).lean();
    await finalizeInventoryForSale(order.items, { orderId: order._id, locationId: order.locationId, locationName: order.locationName });
    expect(await stockOf(coke, hotel)).toEqual({ total: 2, there: 0, held: 0 });
  });
});
