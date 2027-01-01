import mongoose from "mongoose";

const LocationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    address: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "" },
    code: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
    // Which public website uses this location's details: "store", "hotel" or none.
    publicSite: { type: String, enum: ["", "store", "hotel"], default: "" },
  },
  { _id: true }
);

const StoreSchema = new mongoose.Schema(
  {
    storeName: { type: String, default: "" },
    companyName: { type: String, default: "" },
    companyDisplayName: { type: String, default: "" },
    email: { type: String, default: "" },
    website: { type: String, default: "" },
    logo: { type: String, default: "" },
    locations: [LocationSchema],
    // Set when an admin gives each location its own stock (lib/locationStock.js)
    separateStock: {
      since: { type: Date },
      mainLocationId: { type: mongoose.Schema.Types.ObjectId },
      by: { type: String },
    },
    shippingBaseCost: { type: Number, default: 2000 },
    shippingRatePerKm: { type: Number, default: 100 },
    shippingFallbackCost: { type: Number, default: 2000 },
  },
  { timestamps: true }
);

export default mongoose.models.Store || mongoose.model("Store", StoreSchema);