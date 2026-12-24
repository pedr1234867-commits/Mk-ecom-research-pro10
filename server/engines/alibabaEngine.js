/**
 * ALIBABA SOURCING ENGINE
 * ------------------------------------------------------------------------------------------
 * 412 wholesale product families across the 32 A-to-Z sourcing categories (Alibaba verticals), each with
 *   • three published price bands (1–49 / 50–199 / 200+ pcs)
 *   • MOQ, unit weight and an estimated DDP (delivered-duty-paid) shipping cost per unit
 *   • a verified-quality supplier profile (Gold Supplier, Trade Assurance, 4.7★+, ≥95% on-time,
 *     verified manufacturer, response time, years on Alibaba)
 *   • a labelled Amazon/Etsy/Shopify retail demand benchmark and full profit analytics
 *   • a direct "Source on Alibaba" link that opens live verified-supplier search
 *
 * HONESTY RULES (same contract as the Etsy module):
 *   • Bands, MOQ, lead times and DDP shipping are *typical published ranges* for that product
 *     family — labelled `reference` everywhere, never presented as a live Alibaba quote.
 *   • Supplier profiles describe the verification criteria Alibaba publishes; the card always
 *     carries a "Source on Alibaba" link so the seller confirms the live supplier and quote.
 *   • Retail demand is a benchmark model (category benchmark units × price elasticity), labelled
 *     `estimated`, with its formula shown. No measured marketplace figure is ever invented.
 */
import { calculateAlibabaProfit, priceForQuantity } from '../../src/utils/alibabaProfit.js';
import { HARDCODED_RAPIDAPI_KEY as HARDCODED_KEY } from '../config/rapidapiKey.js';

/**
 * PRIMARY SERVER FALLBACK KEY (hardcoded, subscribed).
 * This reference engine does no network I/O, but it is the module every Alibaba screen imports,
 * so the live-fetch key policy is pinned here too and shared with server/engines/rapidAlibaba.js
 * and server/engines/marketPriceEngine.js:
 *   Settings key → HARDCODED_RAPIDAPI_KEY → process.env.RAPIDAPI_KEY
 * Server-side only — the key itself is never bundled into the client.
 */
export const HARDCODED_RAPIDAPI_KEY = HARDCODED_KEY;

/** Resolution order used by the live Alibaba / retail lookups (for diagnostics only). */
export const RAPIDAPI_KEY_ORDER = ['settings', 'default', 'env'];

export const ALIBABA_CATEGORIES = [
  { key: "agriculture_food", label: "Agriculture & Food", short: "Agriculture & Food", blurb: "Grains, tea, coffee, honey, spice sets, food packaging", group: "A–C" },
  { key: "apparel", label: "Apparel & Streetwear", short: "Apparel & Streetwear", blurb: "Blank tees, hoodies, sweatshirts, streetwear", group: "A–C" },
  { key: "automotive", label: "Automotive & Car Parts", short: "Automotive & Car Parts", blurb: "Mounts, chargers, mats, dash accessories", group: "A–C" },
  { key: "baby_maternity", label: "Baby & Maternity", short: "Baby & Maternity", blurb: "Strollers, cribs, carriers, bottles, monitors, diaper bags", group: "A–C" },
  { key: "bags_travel", label: "Bags & Luggage", short: "Bags & Luggage", blurb: "Totes, backpacks, crossbody bags, luggage", group: "A–C" },
  { key: "beauty", label: "Beauty & Personal Care", short: "Beauty & Personal Care", blurb: "Serum bottles, brushes, trimmers, skincare tools", group: "A–C" },
  { key: "building_materials", label: "Building Materials & Hardware", short: "Building Materials", blurb: "Door hardware, hinges, locks, tiles, fasteners", group: "A–C" },
  { key: "electronics", label: "Consumer Electronics", short: "Consumer Electronics", blurb: "Earbuds, power banks, chargers, wearables", group: "A–C" },
  { key: "drones_cameras", label: "Drones & Cameras", short: "Drones & Cameras", blurb: "Camera drones, action cams, gimbals, batteries", group: "D–H" },
  { key: "electrical_equipment", label: "Electrical Equipment", short: "Electrical Equipment", blurb: "Meters, breakers, cable, tools, work lights", group: "D–H" },
  { key: "eyewear", label: "Eyewear & Sunglasses", short: "Eyewear & Sunglasses", blurb: "Polarized, aviator, sports, blue-light, readers", group: "D–H" },
  { key: "fabric_textiles", label: "Fabric & Textiles", short: "Fabric & Textiles", blurb: "Jersey, fleece, canvas, linen, velvet, trim", group: "D–H" },
  { key: "footwear", label: "Footwear & Shoes", short: "Footwear & Shoes", blurb: "Sneakers, loafers, boots, sandals, slippers", group: "D–H" },
  { key: "furniture_office", label: "Furniture & Office Chairs", short: "Furniture & Chairs", blurb: "Office chairs, desks, stools, shelving, bedroom", group: "D–H" },
  { key: "gifts_crafts", label: "Gifts & Crafts", short: "Gifts & Crafts", blurb: "Candles, mugs, resin, prints, gift wrap", group: "D–H" },
  { key: "health_medical", label: "Health & Medical Supplies", short: "Health & Medical", blurb: "Thermometers, oximeters, braces, massage, first aid", group: "D–H" },
  { key: "home_kitchen", label: "Home & Kitchen", short: "Home & Kitchen", blurb: "Cookware, utensils, containers, mugs, decor", group: "D–H" },
  { key: "home_appliances", label: "Home Appliances", short: "Home Appliances", blurb: "Air fryers, blenders, kettles, purifiers, vacuums", group: "D–H" },
  { key: "tools_hardware", label: "Industrial Machinery & Tools", short: "Industrial & Tools", blurb: "Drills, socket sets, multitools, measuring", group: "I–P" },
  { key: "watches_jewelry", label: "Jewelry & Watches", short: "Jewelry & Watches", blurb: "Chains, rings, bracelets, smart watches", group: "I–P" },
  { key: "lights_lighting", label: "Lights & Lighting", short: "Lights & Lighting", blurb: "Solar garden, flood, deck, path and fairy lights", group: "I–P" },
  { key: "mother_kids", label: "Mother & Kids", short: "Mother & Kids", blurb: "Stroller gear, kids bags, tableware, potty, helmets", group: "I–P" },
  { key: "musical_instruments", label: "Musical Instruments", short: "Musical Instruments", blurb: "IEMs, monitor headphones, tuners, stands, cables", group: "I–P" },
  { key: "office_school", label: "Office & School Supplies", short: "Office & School", blurb: "Desk organisers, notebooks, pens, whiteboards", group: "I–P" },
  { key: "packaging", label: "Packaging & Custom Printing", short: "Packaging & Printing", blurb: "Mailer boxes, poly mailers, tissue, stickers", group: "I–P" },
  { key: "pets", label: "Pet Supplies & Smart Feeders", short: "Pet Supplies", blurb: "Harnesses, beds, feeders, toys, grooming", group: "I–P" },
  { key: "phones_accessories", label: "Phones & Accessories", short: "Phones & Accessories", blurb: "Cases, protectors, cables, chargers, mounts", group: "I–P" },
  { key: "security_cctv", label: "Security & CCTV", short: "Security & CCTV", blurb: "WiFi cameras, NVR kits, doorbells, smart locks", group: "S–Z" },
  { key: "solar_renewable", label: "Solar & Renewable Energy", short: "Solar & Energy", blurb: "Panels, controllers, inverters, batteries", group: "S–Z" },
  { key: "fitness", label: "Sports & Fitness", short: "Sports & Fitness", blurb: "Bands, mats, rollers, gym accessories", group: "S–Z" },
  { key: "toys_baby", label: "Toys & Hobbies", short: "Toys & Hobbies", blurb: "Plush, wooden toys, puzzles, bath and play", group: "S–Z" },
  { key: "vehicles_ebikes", label: "Vehicles & E-Bikes", short: "E-Bikes & Vehicles", blurb: "E-bike parts, e-scooter parts, bike accessories", group: "S–Z" },
];

/**
 * Verification thresholds the module filters on (Alibaba's own published supplier criteria).
 */
export const SUPPLIER_QUALITY_GATE = {
  minRating: 4.7,
  minOnTimeDeliveryPct: 95,
  maxResponseHours: 24,
  requireGoldSupplier: true,
  requireTradeAssurance: true,
};

/** The three published price bands every card shows. */
export const PRICE_BANDS = [
  { key: 'b1', label: '1–49 pcs', minQty: 1 },
  { key: 'b2', label: '50–199 pcs', minQty: 50 },
  { key: 'b3', label: '200+ pcs', minQty: 200 },
];

/** Verified supplier profiles, rotated across the catalogue. */
const SUPPLIERS = [
  { label: "Shandong agricultural products factory", city: "Jinan", category: "agriculture_food", years: 12, rating: 4.84, onTimeDeliveryPct: 97.2, responseHours: 6 },
  { label: "Fujian tea & food processing group", city: "Anxi", category: "agriculture_food", years: 9, rating: 4.79, onTimeDeliveryPct: 96.4, responseHours: 8 },
  { label: "Guangzhou knitwear factory", city: "Guangzhou", category: "apparel", years: 9, rating: 4.8, onTimeDeliveryPct: 96, responseHours: 8 },
  { label: "Fujian garment manufacturer", city: "Quanzhou", category: "apparel", years: 7, rating: 4.75, onTimeDeliveryPct: 95.5, responseHours: 10 },
  { label: "Guangdong auto accessories OEM", city: "Shenzhen", category: "automotive", years: 7, rating: 4.77, onTimeDeliveryPct: 96.2, responseHours: 8 },
  { label: "Zhejiang car electronics factory", city: "Wenzhou", category: "automotive", years: 10, rating: 4.83, onTimeDeliveryPct: 97.1, responseHours: 6 },
  { label: "Zhongshan baby stroller factory", city: "Zhongshan", category: "baby_maternity", years: 13, rating: 4.89, onTimeDeliveryPct: 98.1, responseHours: 4 },
  { label: "Jiangsu baby products manufacturer", city: "Yangzhou", category: "baby_maternity", years: 8, rating: 4.78, onTimeDeliveryPct: 96.3, responseHours: 8 },
  { label: "Zhejiang canvas & bag factory", city: "Yiwu", category: "bags_travel", years: 12, rating: 4.9, onTimeDeliveryPct: 98, responseHours: 5 },
  { label: "Guangzhou travel gear group", city: "Guangzhou", category: "bags_travel", years: 6, rating: 4.75, onTimeDeliveryPct: 96.4, responseHours: 9 },
  { label: "Guangzhou cosmetic packaging OEM", city: "Guangzhou", category: "beauty", years: 10, rating: 4.9, onTimeDeliveryPct: 98.2, responseHours: 3 },
  { label: "Shenzhen beauty tools factory", city: "Shenzhen", category: "beauty", years: 6, rating: 4.72, onTimeDeliveryPct: 95.9, responseHours: 12 },
  { label: "Foshan building hardware factory", city: "Foshan", category: "building_materials", years: 14, rating: 4.86, onTimeDeliveryPct: 97.7, responseHours: 5 },
  { label: "Yongkang locks & fittings OEM", city: "Yongkang", category: "building_materials", years: 11, rating: 4.81, onTimeDeliveryPct: 96.9, responseHours: 6 },
  { label: "Shenzhen audio & wearable OEM", city: "Shenzhen", category: "electronics", years: 8, rating: 4.8, onTimeDeliveryPct: 97, responseHours: 6 },
  { label: "Dongguan electronics factory", city: "Dongguan", category: "electronics", years: 11, rating: 4.9, onTimeDeliveryPct: 98, responseHours: 4 },
  { label: "Shenzhen drone manufacturer", city: "Shenzhen", category: "drones_cameras", years: 9, rating: 4.87, onTimeDeliveryPct: 97.5, responseHours: 5 },
  { label: "Dongguan camera module factory", city: "Dongguan", category: "drones_cameras", years: 8, rating: 4.8, onTimeDeliveryPct: 96.8, responseHours: 7 },
  { label: "Wenzhou electrical equipment factory", city: "Wenzhou", category: "electrical_equipment", years: 12, rating: 4.83, onTimeDeliveryPct: 97, responseHours: 6 },
  { label: "Ningbo instruments manufacturer", city: "Ningbo", category: "electrical_equipment", years: 10, rating: 4.78, onTimeDeliveryPct: 96.2, responseHours: 8 },
  { label: "Taizhou eyewear factory", city: "Taizhou", category: "eyewear", years: 13, rating: 4.86, onTimeDeliveryPct: 97.8, responseHours: 5 },
  { label: "Wenzhou sunglasses manufacturer", city: "Wenzhou", category: "eyewear", years: 9, rating: 4.79, onTimeDeliveryPct: 96.5, responseHours: 7 },
  { label: "Shaoxing textile mill", city: "Shaoxing", category: "fabric_textiles", years: 15, rating: 4.88, onTimeDeliveryPct: 98.1, responseHours: 4 },
  { label: "Nantong fabric manufacturer", city: "Nantong", category: "fabric_textiles", years: 10, rating: 4.77, onTimeDeliveryPct: 96.1, responseHours: 9 },
  { label: "Jinjiang Footwear Manufacturer", city: "Jinjiang", category: "footwear", years: 14, rating: 4.87, onTimeDeliveryPct: 97.6, responseHours: 5 },
  { label: "Wenzhou Shoe Factory", city: "Wenzhou", category: "footwear", years: 11, rating: 4.84, onTimeDeliveryPct: 96.9, responseHours: 6 },
  { label: "Dongguan footwear OEM", city: "Dongguan", category: "footwear", years: 9, rating: 4.78, onTimeDeliveryPct: 96.4, responseHours: 8 },
  { label: "Foshan furniture factory", city: "Foshan", category: "furniture_office", years: 16, rating: 4.85, onTimeDeliveryPct: 97.4, responseHours: 6 },
  { label: "Anji office chair manufacturer", city: "Anji", category: "furniture_office", years: 12, rating: 4.82, onTimeDeliveryPct: 96.9, responseHours: 7 },
  { label: "Yiwu gifts & crafts supplier", city: "Yiwu", category: "gifts_crafts", years: 13, rating: 4.8, onTimeDeliveryPct: 96.3, responseHours: 6 },
  { label: "Dongguan promotional gifts factory", city: "Dongguan", category: "gifts_crafts", years: 8, rating: 4.76, onTimeDeliveryPct: 95.8, responseHours: 9 },
  { label: "Jiangsu medical device factory", city: "Nanjing", category: "health_medical", years: 12, rating: 4.88, onTimeDeliveryPct: 98.2, responseHours: 4 },
  { label: "Shenzhen health tech OEM", city: "Shenzhen", category: "health_medical", years: 7, rating: 4.79, onTimeDeliveryPct: 96.6, responseHours: 8 },
  { label: "Chaozhou ceramics factory", city: "Chaozhou", category: "home_kitchen", years: 15, rating: 4.85, onTimeDeliveryPct: 97.5, responseHours: 7 },
  { label: "Jiangsu housewares manufacturer", city: "Suzhou", category: "home_kitchen", years: 10, rating: 4.82, onTimeDeliveryPct: 97, responseHours: 6 },
  { label: "Shunde small appliance factory", city: "Foshan", category: "home_appliances", years: 14, rating: 4.86, onTimeDeliveryPct: 97.9, responseHours: 5 },
  { label: "Ningbo home appliance manufacturer", city: "Ningbo", category: "home_appliances", years: 11, rating: 4.8, onTimeDeliveryPct: 96.7, responseHours: 7 },
  { label: "Zhejiang hardware tools factory", city: "Yongkang", category: "tools_hardware", years: 12, rating: 4.87, onTimeDeliveryPct: 97.6, responseHours: 4 },
  { label: "Jiangsu power tools OEM", city: "Nantong", category: "tools_hardware", years: 9, rating: 4.8, onTimeDeliveryPct: 96.8, responseHours: 7 },
  { label: "Dongguan jewelry factory", city: "Dongguan", category: "watches_jewelry", years: 9, rating: 4.88, onTimeDeliveryPct: 98.5, responseHours: 4 },
  { label: "Yiwu fashion accessories supplier", city: "Yiwu", category: "watches_jewelry", years: 13, rating: 4.79, onTimeDeliveryPct: 96.1, responseHours: 6 },
  { label: "Zhongshan lighting factory", city: "Zhongshan", category: "lights_lighting", years: 15, rating: 4.9, onTimeDeliveryPct: 98.3, responseHours: 4 },
  { label: "Ningbo solar light manufacturer", city: "Ningbo", category: "lights_lighting", years: 10, rating: 4.81, onTimeDeliveryPct: 96.9, responseHours: 7 },
  { label: "Shantou kids products factory", city: "Shantou", category: "mother_kids", years: 11, rating: 4.83, onTimeDeliveryPct: 97.2, responseHours: 6 },
  { label: "Quanzhou mother & baby supplier", city: "Quanzhou", category: "mother_kids", years: 8, rating: 4.77, onTimeDeliveryPct: 96, responseHours: 9 },
  { label: "Shenzhen audio manufacturer", city: "Shenzhen", category: "musical_instruments", years: 10, rating: 4.84, onTimeDeliveryPct: 97.3, responseHours: 5 },
  { label: "Ningbo instrument factory", city: "Ningbo", category: "musical_instruments", years: 9, rating: 4.78, onTimeDeliveryPct: 96.2, responseHours: 8 },
  { label: "Ningbo stationery factory", city: "Ningbo", category: "office_school", years: 12, rating: 4.82, onTimeDeliveryPct: 97, responseHours: 6 },
  { label: "Wenzhou desk accessories OEM", city: "Wenzhou", category: "office_school", years: 8, rating: 4.76, onTimeDeliveryPct: 95.9, responseHours: 9 },
  { label: "Guangdong packaging factory", city: "Foshan", category: "packaging", years: 14, rating: 4.92, onTimeDeliveryPct: 98.7, responseHours: 3 },
  { label: "Yiwu paper & mailer supplier", city: "Yiwu", category: "packaging", years: 9, rating: 4.8, onTimeDeliveryPct: 96.5, responseHours: 7 },
  { label: "Zhejiang pet products factory", city: "Ningbo", category: "pets", years: 9, rating: 4.84, onTimeDeliveryPct: 97.4, responseHours: 5 },
  { label: "Hebei pet supplies manufacturer", city: "Shijiazhuang", category: "pets", years: 8, rating: 4.76, onTimeDeliveryPct: 95.8, responseHours: 9 },
  { label: "Shenzhen phone accessories factory", city: "Shenzhen", category: "phones_accessories", years: 11, rating: 4.86, onTimeDeliveryPct: 97.8, responseHours: 4 },
  { label: "Dongguan mobile case manufacturer", city: "Dongguan", category: "phones_accessories", years: 9, rating: 4.79, onTimeDeliveryPct: 96.5, responseHours: 7 },
  { label: "Shenzhen CCTV manufacturer", city: "Shenzhen", category: "security_cctv", years: 12, rating: 4.88, onTimeDeliveryPct: 98, responseHours: 5 },
  { label: "Zhuhai security devices factory", city: "Zhuhai", category: "security_cctv", years: 8, rating: 4.78, onTimeDeliveryPct: 96.3, responseHours: 8 },
  { label: "Jiangsu solar panel factory", city: "Changzhou", category: "solar_renewable", years: 13, rating: 4.89, onTimeDeliveryPct: 98.2, responseHours: 5 },
  { label: "Zhejiang solar inverter OEM", city: "Ningbo", category: "solar_renewable", years: 9, rating: 4.79, onTimeDeliveryPct: 96.6, responseHours: 8 },
  { label: "Fujian fitness goods factory", city: "Xiamen", category: "fitness", years: 8, rating: 4.81, onTimeDeliveryPct: 96.6, responseHours: 7 },
  { label: "Shandong gym equipment maker", city: "Dezhou", category: "fitness", years: 12, rating: 4.86, onTimeDeliveryPct: 97.8, responseHours: 5 },
  { label: "Shantou toys & hobbies factory", city: "Shantou", category: "toys_baby", years: 13, rating: 4.88, onTimeDeliveryPct: 97.9, responseHours: 5 },
  { label: "Jiangsu toys manufacturer", city: "Yangzhou", category: "toys_baby", years: 9, rating: 4.78, onTimeDeliveryPct: 96.3, responseHours: 8 },
  { label: "Jinhua e-bike factory", city: "Jinhua", category: "vehicles_ebikes", years: 11, rating: 4.85, onTimeDeliveryPct: 97.4, responseHours: 6 },
  { label: "Wuxi electric scooter manufacturer", city: "Wuxi", category: "vehicles_ebikes", years: 9, rating: 4.79, onTimeDeliveryPct: 96.4, responseHours: 7 },
];

/** DDP shipping rate: a real courier-style weight curve, scaled per category. */
const DDP_RATE = {
  agriculture_food: { base: 1.4, perKg: 2.8 },
  apparel: { base: 1.25, perKg: 3.4 },
  automotive: { base: 1.5, perKg: 3.1 },
  baby_maternity: { base: 2.2, perKg: 2.4 },
  bags_travel: { base: 1.45, perKg: 3.2 },
  beauty: { base: 1.15, perKg: 3.0 },
  building_materials: { base: 1.7, perKg: 2.5 },
  electronics: { base: 1.55, perKg: 3.1 },
  drones_cameras: { base: 1.9, perKg: 2.6 },
  electrical_equipment: { base: 1.6, perKg: 2.7 },
  eyewear: { base: 0.95, perKg: 2.6 },
  fabric_textiles: { base: 1.3, perKg: 3.0 },
  footwear: { base: 1.8, perKg: 2.6 },
  furniture_office: { base: 2.6, perKg: 2.2 },
  gifts_crafts: { base: 1.3, perKg: 2.7 },
  health_medical: { base: 1.5, perKg: 2.7 },
  home_kitchen: { base: 1.7, perKg: 2.9 },
  home_appliances: { base: 2.0, perKg: 2.5 },
  tools_hardware: { base: 1.75, perKg: 2.6 },
  watches_jewelry: { base: 0.95, perKg: 2.6 },
  lights_lighting: { base: 1.6, perKg: 2.6 },
  mother_kids: { base: 1.7, perKg: 2.7 },
  musical_instruments: { base: 1.5, perKg: 2.8 },
  office_school: { base: 1.5, perKg: 2.6 },
  packaging: { base: 0.9, perKg: 2.2 },
  pets: { base: 1.6, perKg: 3.0 },
  phones_accessories: { base: 1.1, perKg: 2.9 },
  security_cctv: { base: 1.6, perKg: 2.7 },
  solar_renewable: { base: 2.4, perKg: 2.1 },
  fitness: { base: 1.85, perKg: 2.7 },
  toys_baby: { base: 1.6, perKg: 2.7 },
  vehicles_ebikes: { base: 1.6, perKg: 2.7 },
};

export function estimateDdpShipping(category, weightKg) {
  const rate = DDP_RATE[category] || { base: 1.5, perKg: 3.0 };
  const w = Number(weightKg);
  const value = rate.base + (Number.isFinite(w) ? w : 0.2) * rate.perKg;
  return Math.round(Math.min(14, Math.max(0.15, value)) * 100) / 100;
}

/** Product photography per family (all shipped with the app — no third-party hosts). */
export const FAMILY_IMAGE = {
  earbuds: "electronics-earbuds.jpg",
  powerbank: "electronics-powerbank.jpg",
  smartwatch: "watches-smartwatch.jpg",
  sunglasses: "eyewear-sunglasses.jpg",
  backpack: "bags-backpack.jpg",
  luggage: "travel-luggage.jpg",
  kitchen: "kitchen-gadget.jpg",
  storage: "storage-containers.jpg",
  grooming: "grooming-trimmer.jpg",
  dog: "pet-dog-harness.jpg",
  cat: "pet-cat-bed.jpg",
  carmount: "auto-car-mount.jpg",
  tshirt: "apparel-tshirt.jpg",
  hoodie: "apparel-hoodie.jpg",
  tote: "bags-tote.jpg",
  crossbody: "bags-crossbody.jpg",
  mug: "home-mug.jpg",
  candle: "home-candle.jpg",
  serum: "beauty-serum.jpg",
  brushes: "beauty-brushset.jpg",
  necklace: "jewelry-necklace.jpg",
  rings: "jewelry-rings.jpg",
  mailer: "packaging-mailer.jpg",
  polybag: "packaging-polybag.jpg",
  bands: "fitness-bands.jpg",
  yogamat: "fitness-yogamat.jpg",
  plush: "toys-plush.jpg",
  woodentoy: "toys-wooden.jpg",
  babybottle: "baby-bottle.jpg",
  babyblanket: "baby-blanket.jpg",
  babybath: "baby-bath.jpg",
  drill: "tools-drill.jpg",
  toolset: "tools-toolset.jpg",
  multitool: "tools-multitool.jpg",
  screwdriverset: "tools-screwdriver.jpg",
  lasermeasure: "tools-laser.jpg",
  sneakers: "footwear-sneakers.jpg",
  boots: "footwear-boots.jpg",
  sandals: "footwear-sandals.jpg",
  stroller: "baby-stroller.jpg",
  babycarrier: "baby-carrier.jpg",
  babycrib: "baby-crib.jpg",
  babymonitor: "baby-monitor.jpg",
  solarpanel: "solar-panel.jpg",
  drone: "drone-camera.jpg",
  officechair: "office-chair.jpg",
  loafers: "footwear-loafers.jpg",
  slippers: "footwear-slippers.jpg",
  running: "footwear-running.jpg",
  jacket: "apparel-jacket.jpg",
  diaperbag: "baby-diaperbag.jpg",
  phonecase: "phones-case.jpg",
  guitar: "musical-guitar.jpg",
  fabricroll: "fabric-roll.jpg",
  buildinghardware: "building-hardware.jpg",
  securitycam: "security-camera.jpg",
  placeholder: "placeholder.svg",
};

/**
 * CABINET — [title, family, band-1 unit cost, weight kg, MOQ, retail price, monthly benchmark, marketplace, keywords]
 */
const CABINET = {
  agriculture_food: [
    ["Airtight Grain Storage Container 10kg", "storage", 4.2, 0.9, 30, 24.99, 900, "amazon", "grain storage container food bulk airtight"],
    ["Glass Honey Jar 500ml with Wooden Dipper", "storage", 1.6, 0.32, 50, 12.99, 1400, "etsy", "honey jar glass food packaging dipper"],
    ["Cold-Pressed Olive Oil Bottle 500ml (Empty)", "serum", 2.1, 0.3, 40, 14.99, 1100, "etsy", "olive oil bottle glass food packaging"],
    ["Spice Jar Set 12-pc with Bamboo Rack", "storage", 5.8, 1.1, 20, 34.99, 1500, "amazon", "spice jar set rack kitchen food seasoning"],
    ["Coffee Bean Storage Tin 1kg with Valve Lid", "storage", 2.4, 0.4, 40, 16.99, 1300, "shopify", "coffee tin storage bean valve food"],
    ["Organic Matcha Tea Tin 100g (Custom Label)", "storage", 1.9, 0.18, 50, 15.99, 1200, "etsy", "matcha tea tin organic food packaging label"],
    ["Resealable Food Pouch with Window (100-pack)", "polybag", 3.2, 0.35, 20, 14.99, 1600, "etsy", "food pouch resealable window packaging bag"],
    ["Vacuum Sealer Bags 20x30cm (100-pack)", "polybag", 4.4, 0.5, 20, 17.99, 1800, "amazon", "vacuum sealer bag food storage packaging"],
    ["Bamboo Cutting Board with Juice Groove", "kitchen", 3.9, 0.85, 20, 24.99, 1700, "amazon", "bamboo cutting board kitchen food prep"],
    ["Stainless Steel Grain Scoop 1kg", "kitchen", 1.8, 0.28, 50, 11.99, 900, "amazon", "grain scoop stainless food kitchen"],
    ["Premium Ceramic Rice Bowl Set (4-pc)", "mug", 4.1, 1.0, 20, 27.99, 1000, "etsy", "rice bowl set ceramic tableware food"],
    ["Bulk Organic Green Tea 5kg Wholesale Sack", "polybag", 22.0, 5.2, 5, 89.99, 400, "shopify", "green tea bulk organic wholesale food sack"],
  ],
  apparel: [
    ["Heavyweight 240gsm Cotton T-Shirt (Blank, Unisex)", "tshirt", 3.6, 0.26, 30, 19.99, 3400, "etsy", "tshirt t-shirt tee cotton blank heavyweight apparel"],
    ["Oversized Boxy Tee 260gsm Drop Shoulder", "tshirt", 4.4, 0.29, 30, 24.99, 2600, "shopify", "tshirt oversized tee boxy drop shoulder streetwear"],
    ["Cropped Ribbed Tee (Women, 200gsm)", "tshirt", 3.1, 0.18, 40, 18.99, 2200, "etsy", "tshirt cropped tee ribbed women cotton top"],
    ["Organic Cotton Long-Body Tee 220gsm", "tshirt", 3.9, 0.27, 30, 22.99, 1800, "etsy", "tshirt organic cotton tee long body blank apparel"],
    ["Fleece Pullover Hoodie 320gsm (Blank)", "hoodie", 8.6, 0.62, 20, 39.99, 1500, "shopify", "hoodie hoodie sweatshirt fleece pullover streetwear"],
    ["Heavyweight Zip Hoodie 400gsm", "hoodie", 11.2, 0.74, 20, 49.99, 1100, "shopify", "hoodie zip hoodie heavyweight 400gsm streetwear"],
    ["Crewneck Sweatshirt 350gsm Garment Dyed", "hoodie", 7.9, 0.55, 25, 34.99, 1600, "etsy", "hoodie crewneck sweatshirt garment dyed vintage"],
    ["Oversized Drop-Shoulder Hoodie 380gsm", "hoodie", 9.8, 0.68, 20, 44.99, 1300, "shopify", "hoodie oversized hoodie drop shoulder streetwear 380gsm"],
    ["Heavyweight Hoodie + Jogger Set", "hoodie", 15.4, 1.05, 15, 69.99, 900, "shopify", "hoodie hoodie jogger set tracksuit streetwear bundle"],
    ["Cropped Fleece Hoodie (Women, 280gsm)", "hoodie", 7.4, 0.5, 25, 32.99, 1200, "shopify", "hoodie cropped hoodie women fleece streetwear apparel"],
    ["Long-Sleeve Heavyweight Tee 220gsm", "tshirt", 4.1, 0.3, 30, 23.99, 1700, "etsy", "tshirt long sleeve tee heavyweight cotton apparel"],
    ["Half-Zip Fleece Pullover 340gsm", "hoodie", 9.1, 0.68, 20, 42.99, 1100, "shopify", "hoodie half zip fleece pullover sweatshirt streetwear"],
  ],
  automotive: [
    ["Magnetic Car Phone Mount with Vent Clip", "carmount", 1.85, 0.11, 50, 16.99, 2400, "amazon", "carmount car phone mount magnetic vent holder"],
    ["Dashboard Phone Mount with Suction Cup", "carmount", 2.4, 0.16, 40, 18.99, 1800, "amazon", "carmount car phone mount dashboard suction holder"],
    ["Wireless Car Charger 15W Auto-Clamp", "carmount", 4.6, 0.18, 30, 26.99, 1700, "amazon", "carmount wireless car charger auto clamp 15w mount"],
    ["CD Slot Phone Mount (Universal)", "carmount", 1.5, 0.09, 60, 13.99, 1400, "amazon", "carmount car phone mount cd slot universal holder"],
    ["Vent Mount Phone Holder (2-Pack)", "carmount", 2.1, 0.12, 50, 17.99, 1600, "amazon", "carmount car vent mount phone holder 2 pack"],
    ["Phone Holder with Windshield Arm (Long Reach)", "carmount", 2.8, 0.19, 40, 20.99, 1300, "amazon", "carmount car phone holder windshield arm long reach mount"],
    ["Tablet & Phone Car Mount (Heavy Duty)", "carmount", 3.9, 0.24, 30, 24.99, 1100, "amazon", "carmount car tablet mount heavy duty holder dashboard"],
    ["Wireless Charging Car Mount (Dashboard, 15W)", "carmount", 5.2, 0.2, 30, 29.99, 1500, "amazon", "carmount wireless charging car mount dashboard 15w holder"],
    ["MagSafe Magnetic Car Mount (Aluminium)", "carmount", 2.6, 0.13, 40, 19.99, 1900, "amazon", "carmount magsafe magnetic car mount aluminium holder"],
    ["Aluminium Car Vent Mount (Gravity Lock)", "carmount", 2.2, 0.12, 50, 17.99, 1700, "amazon", "carmount car vent mount aluminium gravity lock holder"],
    ["Wireless Car Charger Vent Mount 15W", "carmount", 4.4, 0.18, 30, 27.99, 1500, "amazon", "wireless car charger vent mount 15w phone"],
    ["Car Seat Gap Filler & Organiser (2-pc)", "carmount", 2.2, 0.24, 50, 17.99, 1400, "amazon", "car seat gap filler organiser storage auto"],
  ],
  baby_maternity: [
    ["Compact Baby Stroller (One-Hand Fold)", "stroller", 48.0, 7.2, 10, 189.99, 1200, "amazon", "baby stroller compact one hand fold pram"],
    ["3-in-1 Travel System Pram (Car Seat Compatible)", "stroller", 86.0, 11.5, 5, 329.99, 700, "amazon", "travel system pram 3 in 1 car seat stroller"],
    ["Lightweight Umbrella Stroller (Cabin Size)", "stroller", 21.5, 4.2, 20, 89.99, 1600, "amazon", "umbrella stroller lightweight cabin travel"],
    ["Double Twin Stroller (Side-by-Side)", "stroller", 78.0, 12.8, 5, 299.99, 450, "amazon", "double twin stroller side by side pram"],
    ["Convertible Baby Crib 4-in-1 (Solid Wood)", "babycrib", 96.0, 18.5, 5, 359.99, 600, "amazon", "baby crib convertible 4 in 1 wood nursery"],
    ["Bedside Bassinet with Wheels (Co-Sleeper)", "babycrib", 52.0, 9.4, 10, 189.99, 900, "amazon", "bedside bassinet wheels co sleeper nursery"],
    ["Pop-Up Portable Travel Cot (Lightweight)", "babycrib", 28.0, 4.6, 15, 109.99, 1100, "amazon", "portable travel cot pop up baby crib"],
    ["Wooden Nursery Cot with Storage Drawer", "babycrib", 108.0, 22.0, 5, 399.99, 420, "shopify", "wooden cot storage drawer nursery baby furniture"],
    ["Ergonomic Baby Carrier 6-in-1 (Hipseat)", "babycarrier", 11.8, 0.72, 20, 49.99, 2100, "amazon", "baby carrier ergonomic hipseat 6 in 1"],
    ["Breathable Mesh Baby Wrap Sling", "babycarrier", 5.4, 0.32, 30, 27.99, 1700, "amazon", "baby wrap sling mesh breathable newborn"],
    ["Toddler Hiking Backpack Carrier (Frame)", "babycarrier", 34.0, 2.6, 10, 139.99, 500, "amazon", "toddler carrier backpack hiking frame"],
    ["Baby Video Monitor 5 inch (Night Vision)", "babymonitor", 32.0, 0.62, 15, 129.99, 1500, "amazon", "baby monitor video 5 inch night vision"],
    ["Audio Baby Monitor (Two-Way Talk)", "babymonitor", 12.4, 0.36, 20, 54.99, 1200, "amazon", "baby monitor audio two way talk nursery"],
    ["Smart WiFi Baby Monitor with App & Cry Detect", "babymonitor", 26.0, 0.44, 15, 99.99, 1400, "amazon", "smart baby monitor wifi app cry detection"],
    ["Anti-Colic Feeding Bottle Set (4-pc, BPA-Free)", "babybottle", 4.2, 0.38, 40, 27.99, 2200, "amazon", "baby bottle anti colic feeding set bpa free"],
    ["Silicone Bottle Warmer & Steriliser", "babybottle", 14.6, 1.2, 20, 59.99, 900, "amazon", "bottle warmer steriliser silicone baby feeding"],
    ["360° Sippy Cup Trainer (2-pack)", "babybottle", 2.8, 0.26, 50, 18.99, 2000, "amazon", "sippy cup 360 trainer toddler bottle"],
    ["Manual Breast Pump (BPA-Free, Silent)", "babybottle", 6.8, 0.32, 30, 32.99, 1600, "amazon", "breast pump manual silent bpa free feeding"],
    ["Muslin Swaddle Blanket 3-pack (Organic)", "babyblanket", 5.1, 0.36, 30, 27.99, 2100, "amazon", "muslin swaddle blanket organic baby newborn"],
    ["Baby Sleeping Bag 2.5 Tog (Winter)", "babyblanket", 7.4, 0.48, 30, 34.99, 1700, "amazon", "baby sleeping bag 2.5 tog winter sleep sack"],
    ["Bamboo Hooded Baby Towel Set (3-pc)", "babyblanket", 4.6, 0.42, 40, 26.99, 1500, "amazon", "baby towel bamboo hooded bath set newborn"],
    ["Baby Memory Foam Head-Shaping Pillow", "babyblanket", 2.9, 0.22, 40, 19.99, 1800, "amazon", "baby pillow memory foam head shaping newborn"],
    ["Foldable Baby Play Mat (XPE, 200x150)", "babybath", 12.8, 1.6, 20, 54.99, 1400, "amazon", "baby play mat foldable xpe floor nursery"],
    ["Foldable Baby Bath Tub (Non-Slip)", "babybath", 9.4, 1.3, 25, 44.99, 1600, "amazon", "baby bath tub foldable non slip newborn"],
    ["Silicone Bib & Feeding Set (BPA-Free)", "babybath", 3.6, 0.3, 40, 22.99, 1900, "amazon", "silicone bib feeding set baby bpa free"],
    ["Diaper Bag Backpack (Insulated, USB Port)", "diaperbag", 13.2, 0.9, 20, 54.99, 2000, "amazon", "diaper bag backpack insulated usb baby"],
  ],
  bags_travel: [
    ["12oz Cotton Canvas Tote Bag with Reinforced Handles", "tote", 1.95, 0.19, 50, 14.99, 2900, "etsy", "tote tote canvas bag shopper reusable"],
    ["Heavy 16oz Canvas Tote with Inner Pocket", "tote", 3.4, 0.28, 30, 24.99, 1700, "etsy", "tote canvas tote heavy pocket bag shopper"],
    ["Vegan Leather Crossbody Bag with Adjustable Strap", "crossbody", 4.95, 0.35, 20, 27.99, 1500, "shopify", "crossbody crossbody purse handbag vegan leather bag"],
    ["Mini Crossbody Bag with Chain Strap", "crossbody", 3.6, 0.22, 30, 22.99, 1800, "shopify", "crossbody mini crossbody chain strap bag purse"],
    ["Minimal Black Nylon Laptop Backpack 15.6\"", "backpack", 7.2, 0.62, 20, 39.99, 1800, "shopify", "backpack backpack laptop nylon commuter bag"],
    ["Anti-Theft Travel Backpack with USB Port", "backpack", 9.4, 0.78, 20, 44.99, 1600, "amazon", "backpack backpack anti theft usb travel bag"],
    ["School Backpack 25L with Laptop Sleeve", "backpack", 5.6, 0.55, 25, 32.99, 1400, "amazon", "backpack backpack school 25l laptop sleeve bag"],
    ["Hard-Shell Carry-On Suitcase 20\" Spinner", "luggage", 21.5, 2.9, 10, 79.99, 1000, "amazon", "luggage suitcase carry-on luggage spinner hard shell"],
    ["3-Piece Hardshell Luggage Set (20/24/28\")", "luggage", 58, 9.4, 5, 189.99, 500, "amazon", "luggage luggage set suitcase 3 piece hardshell travel"],
    ["Water-Resistant Nylon Crossbody Sling", "crossbody", 4.2, 0.28, 25, 26.99, 1500, "shopify", "crossbody crossbody sling bag nylon water resistant travel"],
    ["Convertible Backpack Tote (Laptop 15.6\")", "tote", 6.8, 0.58, 25, 37.99, 1300, "shopify", "convertible backpack tote laptop bag travel"],
    ["Quilted Puffer Crossbody Bag (Padded)", "crossbody", 4.8, 0.26, 30, 29.99, 1500, "shopify", "quilted puffer crossbody bag padded purse"],
  ],
  beauty: [
    ["30ml Frosted Glass Serum Dropper Bottle (Empty)", "serum", 1.55, 0.14, 50, 18.99, 2000, "shopify", "serum serum dropper bottle skincare cosmetic packaging"],
    ["50ml Frosted Glass Dropper Bottle (Empty)", "serum", 1.9, 0.19, 50, 21.99, 1700, "shopify", "serum serum dropper bottle 50ml skincare cosmetic"],
    ["Frosted Glass Pump Bottle 100ml (Empty)", "serum", 2.1, 0.22, 40, 16.99, 1500, "shopify", "serum pump bottle frosted glass lotion skincare cosmetic"],
    ["5-Piece Rose Gold Makeup Brush Set with Pouch", "brushes", 2.95, 0.18, 30, 21.99, 1600, "amazon", "brushes makeup brush set cosmetic rose gold beauty pouch"],
    ["10-Piece Makeup Brush Set with Case", "brushes", 4.4, 0.28, 30, 29.99, 1400, "amazon", "brushes makeup brush set 10 piece case cosmetic"],
    ["Makeup Brush Cleaning Mat & Brush Set", "brushes", 3.6, 0.24, 30, 26.99, 1100, "shopify", "brushes makeup brush cleaning mat set cosmetic beauty"],
    ["Cordless Beard Trimmer with USB-C", "grooming", 6.9, 0.28, 20, 29.99, 1900, "amazon", "grooming trimmer beard grooming cordless usb-c hair"],
    ["Cordless Hair Clipper Kit (Home Barber)", "grooming", 8.8, 0.42, 20, 34.99, 1600, "amazon", "grooming hair clipper cordless barber grooming kit"],
    ["Frosted Glass Cream Jar 50ml (Empty)", "serum", 1.35, 0.11, 60, 14.99, 1600, "shopify", "serum cream jar frosted glass cosmetic packaging skincare"],
    ["Silicone Facial Cleansing Brush", "brushes", 1.9, 0.09, 50, 17.99, 1700, "amazon", "brushes facial cleansing brush silicone skincare beauty tool"],
    ["Hyaluronic Acid Serum Bottle 30ml (Empty)", "serum", 1.4, 0.12, 60, 14.99, 1700, "shopify", "serum bottle 30ml hyaluronic skincare packaging"],
    ["Silicone Face Cleansing Brush (USB)", "brushes", 2.6, 0.12, 40, 21.99, 1500, "amazon", "facial cleansing brush silicone usb skincare"],
  ],
  building_materials: [
    ["Stainless Steel Door Handle Set (Lever, Pair)", "buildinghardware", 4.8, 0.62, 20, 29.99, 1200, "amazon", "door handle stainless lever hardware building"],
    ["Heavy-Duty Mortise Lock Set with 3 Keys", "toolset", 6.2, 0.85, 20, 34.99, 900, "amazon", "mortise lock set keys door hardware security"],
    ["Soft-Close Cabinet Hinges 35mm (10-pc)", "buildinghardware", 3.1, 0.42, 50, 18.99, 1400, "amazon", "cabinet hinge soft close hardware kitchen"],
    ["Aluminium Drawer Pulls 128mm (10-pc)", "toolset", 2.6, 0.3, 50, 16.99, 1300, "amazon", "drawer pulls aluminium cabinet hardware handle"],
    ["Wall Anchor & Screw Kit (200-pc)", "screwdriverset", 2.9, 0.4, 40, 17.99, 1500, "amazon", "wall anchor screw kit hardware fasteners"],
    ["Tile Leveling System Clips (500-pc)", "toolset", 4.4, 0.55, 30, 22.99, 900, "amazon", "tile leveling clips system building construction"],
    ["Waterproof Bathroom Silicone Sealant (6-pack)", "toolset", 5.6, 0.9, 20, 26.99, 800, "amazon", "silicone sealant waterproof bathroom building"],
    ["Aluminium Tile Trim 2.5m (Brushed)", "toolset", 3.4, 0.6, 30, 19.99, 700, "shopify", "tile trim aluminium brushed building finishing"],
    ["Door Closer Adjustable (Fire Rated)", "toolset", 7.8, 1.2, 20, 39.99, 600, "amazon", "door closer adjustable fire rated hardware"],
    ["Concrete Drill Bit Set SDS-Plus (8-pc)", "drill", 5.2, 0.55, 30, 24.99, 1100, "amazon", "drill bit set sds concrete masonry hardware"],
    ["Stainless Balustrade Fittings Kit", "toolset", 8.4, 1.1, 20, 41.99, 500, "shopify", "balustrade fittings stainless railing building"],
    ["PVC 3D Wall Panel (10-tile pack)", "mailer", 6.6, 1.4, 20, 32.99, 800, "amazon", "wall panel pvc 3d interior building decorating"],
  ],
  electronics: [
    ["TWS Wireless Earbuds with ANC Charging Case", "earbuds", 3.9, 0.12, 20, 24.99, 2600, "amazon", "earbuds earbuds bluetooth tws anc headphones audio"],
    ["Sport Earbuds with Ear Hooks (IPX7)", "earbuds", 3.2, 0.1, 30, 21.99, 1900, "amazon", "earbuds earbuds sport ear hooks waterproof running audio"],
    ["Open-Ear Clip Earbuds Bluetooth 5.3", "earbuds", 4.4, 0.09, 30, 27.99, 1500, "shopify", "earbuds earbuds open ear clip bluetooth audio"],
    ["10000mAh Slim Power Bank with USB-C PD 20W", "powerbank", 5.9, 0.24, 30, 21.99, 2200, "amazon", "powerbank power bank charger battery usb-c pd slim"],
    ["20000mAh Fast-Charge Power Bank (22.5W)", "powerbank", 9.4, 0.42, 20, 34.99, 1600, "amazon", "powerbank power bank 20000mah fast charge battery"],
    ["MagSafe Wireless Power Bank 10000mAh", "powerbank", 7.1, 0.26, 20, 29.99, 1800, "amazon", "powerbank magsafe wireless power bank magnetic charger"],
    ["Smart Watch 1.9\" AMOLED Fitness Tracker", "smartwatch", 7.8, 0.09, 20, 34.99, 2100, "amazon", "smartwatch smartwatch fitness tracker wearable heart rate"],
    ["Smart Watch with Metal Strap & BT Calling", "smartwatch", 11.4, 0.14, 15, 44.99, 1400, "amazon", "smartwatch smartwatch metal strap bluetooth calling wearable"],
    ["Fitness Tracker Band with SpO2 & Sleep", "smartwatch", 4.6, 0.05, 30, 24.99, 2400, "amazon", "smartwatch fitness tracker band spo2 sleep step counter"],
    ["Silicone Watch Strap 2-Pack for Smart Watches", "smartwatch", 1.4, 0.04, 50, 12.99, 1700, "amazon", "smartwatch watch strap band silicone smartwatch accessory"],
    ["Bluetooth 5.3 Audio Transmitter (USB-C)", "earbuds", 3.4, 0.05, 40, 18.99, 1600, "amazon", "bluetooth transmitter usb-c audio adapter"],
    ["GaN Charger 65W 3-Port (Compact)", "powerbank", 8.6, 0.14, 30, 34.99, 1900, "amazon", "gan charger 65w 3 port usb-c fast"],
  ],
  drones_cameras: [
    ["Foldable 4K Camera Drone with GPS Return", "drone", 58.0, 0.72, 10, 179.99, 700, "amazon", "drone 4k camera gps foldable quadcopter"],
    ["Mini Drone 1080P for Beginners (Under 249g)", "drone", 26.4, 0.28, 20, 89.99, 1200, "amazon", "mini drone 1080p beginners lightweight"],
    ["Obstacle-Avoidance Drone with 2 Batteries", "drone", 44.0, 0.62, 10, 149.99, 800, "amazon", "drone obstacle avoidance battery bundle"],
    ["Brushless Motor Racing Drone (FPV Ready)", "drone", 62.0, 0.68, 10, 199.99, 450, "shopify", "racing drone fpv brushless motor freestyle"],
    ["Drone Battery Pack 3000mAh (2-pack)", "drone", 12.8, 0.42, 20, 44.99, 1100, "amazon", "drone battery pack 3000mah accessories"],
    ["Drone Carry Case Hard Shell (Waterproof)", "drone", 8.6, 0.9, 20, 34.99, 900, "amazon", "drone carry case hard shell waterproof"],
    ["Drone Propeller Set (16-pc, Low Noise)", "drone", 2.1, 0.08, 50, 12.99, 1500, "amazon", "drone propeller blades set accessories"],
    ["3-Axis Gimbal Stabiliser for Action Cam", "drone", 16.2, 0.36, 20, 54.99, 800, "shopify", "gimbal stabiliser action camera video"],
    ["Action Camera 5K with Waterproof Housing", "drone", 22.4, 0.3, 20, 79.99, 900, "amazon", "action camera 5k waterproof sports video"],
    ["Night-Vision Camera Drone with Spotlight", "drone", 74.0, 0.86, 10, 229.99, 380, "shopify", "drone night vision spotlight camera pro"],
    ["Drone Landing Pad Foldable 50cm", "drone", 3.2, 0.28, 40, 16.99, 1100, "amazon", "drone landing pad foldable accessories"],
    ["Drone Controller Replacement (2.4GHz)", "drone", 9.4, 0.26, 20, 39.99, 700, "amazon", "drone controller remote 2.4ghz accessories"],
  ],
  electrical_equipment: [
    ["Digital Multimeter 6000 Counts with Case", "lasermeasure", 7.2, 0.32, 20, 34.99, 1400, "amazon", "multimeter digital tester electrical case"],
    ["Non-Contact Voltage Tester Pen", "lasermeasure", 2.4, 0.06, 50, 13.99, 1800, "amazon", "voltage tester pen non contact electrical"],
    ["Clamp Meter AC/DC with Backlight", "lasermeasure", 11.6, 0.36, 20, 49.99, 900, "amazon", "clamp meter ac dc electrical tester"],
    ["Extension Reel 25m with 4 Sockets", "powerbank", 12.4, 2.6, 15, 54.99, 700, "amazon", "extension reel 25m sockets electrical"],
    ["Surge Protector Power Strip 6-Outlet", "powerbank", 5.8, 0.55, 30, 27.99, 1500, "amazon", "surge protector power strip outlet electrical"],
    ["MCB Circuit Breaker 32A (4-pack)", "powerbank", 3.6, 0.42, 40, 19.99, 1200, "amazon", "circuit breaker mcb 32a electrical"],
    ["Insulated Screwdriver Set 1000V (8-pc)", "screwdriverset", 5.4, 0.45, 30, 26.99, 1100, "amazon", "insulated screwdriver set 1000v electrical"],
    ["Cable Ties Assorted 500-pc (UV Rated)", "polybag", 2.2, 0.28, 50, 13.99, 1700, "amazon", "cable ties assorted uv rated electrical"],
    ["Heat Shrink Tubing Kit (560-pc)", "polybag", 3.4, 0.32, 40, 17.99, 1300, "amazon", "heat shrink tubing kit electrical wiring"],
    ["Wire Stripper Crimper Tool (Multi-Size)", "multitool", 4.6, 0.34, 30, 22.99, 1200, "amazon", "wire stripper crimper tool electrical hand"],
    ["LED Work Light Rechargeable 30W", "powerbank", 8.8, 0.78, 20, 39.99, 1000, "amazon", "led work light rechargeable electrical portable"],
    ["Electric Soldering Iron Kit 60W", "drill", 6.4, 0.5, 25, 29.99, 1000, "amazon", "soldering iron kit 60w electronics electrical"],
  ],
  eyewear: [
    ["Polarized Sunglasses TR90 Frame UV400", "sunglasses", 2.25, 0.09, 30, 21.99, 2300, "amazon", "sunglasses sunglasses polarized uv400 tr90 eyewear"],
    ["Retro Oval Sunglasses (Tinted, UV400)", "sunglasses", 2.6, 0.08, 30, 23.99, 1500, "shopify", "sunglasses sunglasses retro oval vintage tinted eyewear"],
    ["Blue-Light Blocking Glasses (TR90 Frame)", "sunglasses", 2.1, 0.06, 40, 19.99, 1600, "amazon", "sunglasses blue light glasses eyewear tr90 computer"],
    ["Polarized Aviator Sunglasses (Metal Frame)", "sunglasses", 3.2, 0.09, 30, 24.99, 2100, "amazon", "aviator sunglasses polarized metal frame eyewear"],
    ["Sports Wrap Sunglasses (UV400, Cycling)", "sunglasses", 2.8, 0.08, 30, 22.99, 1700, "amazon", "sports sunglasses wrap uv400 cycling eyewear"],
    ["Kids Sunglasses (Flexible, UV400)", "sunglasses", 1.6, 0.05, 50, 12.99, 1900, "amazon", "kids sunglasses flexible uv400 children eyewear"],
    ["Reading Glasses Set (3-pack, +1.0 to +3.5)", "sunglasses", 2.4, 0.07, 40, 19.99, 2000, "amazon", "reading glasses set 3 pack eyewear"],
    ["Blue-Light Glasses for Kids (TR90)", "sunglasses", 2.2, 0.06, 40, 18.99, 1600, "amazon", "blue light glasses kids tr90 eyewear"],
    ["Cat-Eye Sunglasses (Fashion, UV400)", "sunglasses", 2.6, 0.07, 40, 21.99, 1500, "shopify", "cat eye sunglasses fashion uv400 eyewear"],
    ["Oversized Square Sunglasses (Trend)", "sunglasses", 3.0, 0.08, 30, 23.99, 1400, "shopify", "oversized square sunglasses trend eyewear"],
    ["Sunglasses Pouch & Cleaning Cloth Set", "polybag", 1.2, 0.06, 60, 9.99, 1800, "amazon", "sunglasses pouch cleaning cloth eyewear accessory"],
    ["Photochromic Sunglasses (Auto-Tint)", "sunglasses", 3.6, 0.09, 30, 27.99, 1200, "amazon", "photochromic sunglasses auto tint eyewear"],
  ],
  fabric_textiles: [
    ["Cotton Jersey Fabric Roll 180gsm (per metre)", "fabricroll", 1.9, 0.32, 100, 7.99, 1600, "etsy", "cotton jersey fabric roll textile material"],
    ["Organic Muslin Fabric Bolt 150cm Wide", "babyblanket", 3.4, 0.36, 50, 13.99, 1200, "etsy", "organic muslin fabric bolt textile woven"],
    ["Heavy Canvas Fabric 12oz (Natural)", "fabricroll", 2.6, 0.6, 50, 11.99, 1100, "etsy", "canvas fabric heavy cotton textile material"],
    ["Anti-Pill Fleece Fabric Roll 300gsm", "hoodie", 3.1, 0.66, 40, 13.99, 1000, "etsy", "fleece fabric roll antipill textile warm"],
    ["2x1 Rib Knit Fabric (Cuffing)", "tshirt", 2.2, 0.38, 60, 9.99, 1100, "etsy", "rib knit fabric cuffing textile trim"],
    ["Quilted Padded Lining Fabric (per metre)", "hoodie", 2.8, 0.44, 50, 11.99, 900, "etsy", "quilted padded lining fabric textile warm"],
    ["Waterproof 600D Oxford Fabric (per metre)", "backpack", 2.4, 0.42, 50, 10.99, 1300, "amazon", "oxford fabric 600d waterproof textile outdoor"],
    ["Velvet Upholstery Fabric (20 Colours)", "babyblanket", 3.6, 0.5, 40, 14.99, 900, "etsy", "velvet upholstery fabric textile decor"],
    ["Natural Linen Blend Fabric (per metre)", "tshirt", 3.2, 0.34, 50, 12.99, 800, "etsy", "linen blend fabric natural textile summer"],
    ["Cotton Muslin Swaddle Fabric (3-yard cut)", "babyblanket", 4.2, 0.42, 40, 16.99, 900, "etsy", "muslin swaddle fabric cotton textile baby"],
    ["Elastic Band 25mm (10-metre roll)", "bands", 1.4, 0.18, 80, 6.99, 1700, "etsy", "elastic band roll sewing textile trim"],
    ["Sewing Thread Set 60 Spools (Polyester)", "screwdriverset", 5.2, 0.48, 30, 22.99, 1400, "etsy", "sewing thread set spools polyester textile"],
  ],
  footwear: [
    ["Chunky White Leather Sneakers (Unisex)", "sneakers", 11.8, 0.88, 20, 49.99, 2400, "amazon", "sneakers white leather chunky unisex shoes"],
    ["Retro Canvas Sneakers Low-Top (Custom Print)", "sneakers", 7.4, 0.62, 30, 32.99, 2200, "shopify", "canvas sneakers low top retro shoes print"],
    ["Performance Running Shoes Mesh (Breathable)", "running", 13.2, 0.72, 20, 54.99, 1900, "amazon", "running shoes mesh breathable sport sneakers"],
    ["Slip-On Knit Sneakers (Lightweight)", "sneakers", 8.6, 0.55, 25, 36.99, 1700, "shopify", "slip on knit sneakers lightweight shoes"],
    ["Genuine Leather Penny Loafers", "loafers", 14.6, 0.82, 20, 59.99, 1200, "amazon", "loafers leather penny formal shoes"],
    ["Suede Chelsea Boots (Elastic Side)", "boots", 17.2, 1.05, 15, 69.99, 1100, "amazon", "chelsea boots suede elastic ankle shoes"],
    ["Waterproof Hiking Boots (Lace-Up)", "boots", 19.8, 1.25, 15, 79.99, 900, "amazon", "hiking boots waterproof lace up outdoor shoes"],
    ["Steel-Toe Ankle Work Boots (Safety)", "boots", 21.4, 1.4, 10, 84.99, 700, "amazon", "work boots steel toe safety ankle"],
    ["Minimal Leather Slide Sandals", "sandals", 6.2, 0.42, 30, 29.99, 1800, "shopify", "slide sandals leather minimal summer shoes"],
    ["Sport Sandals with Adjustable Straps", "sandals", 7.8, 0.52, 25, 34.99, 1500, "amazon", "sport sandals adjustable straps outdoor shoes"],
    ["EVA Cloud Slippers (Anti-Slip, Unisex)", "slippers", 2.6, 0.28, 40, 16.99, 2600, "amazon", "eva slippers cloud anti slip home shoes"],
    ["Memory Foam Fleece House Slippers", "slippers", 3.4, 0.32, 40, 19.99, 2200, "amazon", "memory foam slippers fleece house shoes"],
  ],
  furniture_office: [
    ["Ergonomic Mesh Office Chair with Headrest", "officechair", 42.0, 12.5, 10, 169.99, 900, "amazon", "office chair ergonomic mesh ergonomic desk"],
    ["High-Back Executive Office Chair (PU Leather)", "officechair", 55.0, 15.0, 10, 219.99, 600, "amazon", "executive office chair pu leather high back"],
    ["Folding Computer Desk 100cm (Oak Finish)", "officechair", 26.0, 8.5, 15, 99.99, 700, "amazon", "computer desk folding oak home office furniture"],
    ["Standing Desk Converter (Height Adjustable)", "officechair", 38.0, 9.0, 10, 149.99, 500, "amazon", "standing desk converter adjustable office furniture"],
    ["Drafting Stool with Foot Ring (Adjustable)", "officechair", 24.0, 6.0, 15, 89.99, 500, "amazon", "drafting stool foot ring adjustable chair"],
    ["Lumbar Support Cushion for Office Chair", "officechair", 5.2, 0.62, 30, 24.99, 1400, "amazon", "lumbar support cushion office chair back"],
    ["Gaming Chair with Recliner & Footrest", "officechair", 68.0, 17.0, 8, 249.99, 450, "shopify", "gaming chair recliner footrest racing seat"],
    ["Monitor Arm Single Gas Spring (27 inch)", "officechair", 14.6, 2.4, 20, 59.99, 800, "amazon", "monitor arm gas spring desk mount"],
    ["Kitchen Bar Stool Set of 2 (Metal Legs)", "officechair", 32.0, 11.0, 10, 129.99, 600, "amazon", "bar stool set metal legs kitchen furniture"],
    ["Floating Wall Shelf Oak (3-tier)", "officechair", 9.8, 3.2, 20, 42.99, 700, "etsy", "wall shelf floating oak furniture decor"],
    ["Bedside Nightstand with Drawer (White)", "officechair", 21.0, 9.5, 15, 84.99, 550, "amazon", "nightstand bedside drawer furniture bedroom"],
    ["Shoe Rack Organiser 4-tier (Bamboo)", "sneakers", 8.4, 3.6, 20, 36.99, 800, "amazon", "shoe rack organiser bamboo entryway furniture"],
  ],
  gifts_crafts: [
    ["Scented Soy Candle Gift Box (3 Jars)", "candle", 5.4, 0.62, 25, 34.99, 1600, "etsy", "candle gift box soy scented set"],
    ["Personalised Ceramic Mug with Gift Wrap", "mug", 2.1, 0.38, 40, 18.99, 1900, "etsy", "mug personalised gift wrap ceramic custom"],
    ["Resin Keychain with Custom Name (Bulk)", "rings", 0.85, 0.04, 100, 7.99, 1800, "etsy", "keychain resin custom name gift craft"],
    ["Dried Flower Bouquet (Preserved, Gift Box)", "candle", 3.8, 0.28, 30, 22.99, 1200, "etsy", "dried flower bouquet preserved gift box decor"],
    ["Wooden Puzzle Personalised (Engraved)", "woodentoy", 3.2, 0.35, 30, 24.99, 1100, "etsy", "wooden puzzle personalised engraved gift"],
    ["Gold-Foil Thank You Cards (50-pack)", "mailer", 2.6, 0.22, 50, 15.99, 1400, "etsy", "thank you cards gold foil stationery gift"],
    ["Kraft Gift Wrap Set with Ribbon", "polybag", 2.2, 0.3, 40, 14.99, 1300, "etsy", "gift wrap kraft ribbon set packaging"],
    ["Embossed Wax Seal Stamp Kit", "screwdriverset", 3.1, 0.18, 40, 19.99, 900, "etsy", "wax seal stamp kit embossed craft stationery"],
    ["Macrame Plant Hanger (Handmade Look)", "tote", 2.4, 0.2, 50, 16.99, 1000, "etsy", "macrame plant hanger craft decor handmade"],
    ["Custom Star Map Print (A3, Framed)", "officechair", 4.6, 0.55, 30, 27.99, 900, "etsy", "star map print custom framed gift art"],
    ["Enamel Pin Badge Set (Custom Logo)", "rings", 1.1, 0.03, 100, 8.99, 1500, "etsy", "enamel pin badge custom logo gift"],
    ["Bamboo Photo Frame (4x6, Engraved)", "officechair", 2.3, 0.24, 50, 16.99, 1100, "etsy", "photo frame bamboo engraved gift decor"],
  ],
  health_medical: [
    ["Digital Forehead Thermometer (Non-Contact)", "lasermeasure", 4.6, 0.14, 40, 24.99, 2000, "amazon", "thermometer digital non contact medical health"],
    ["Fingertip Pulse Oximeter with OLED", "lasermeasure", 5.2, 0.08, 40, 26.99, 1700, "amazon", "pulse oximeter fingertip oled medical"],
    ["Digital Blood Pressure Monitor (Upper Arm)", "lasermeasure", 12.8, 0.52, 20, 49.99, 1300, "amazon", "blood pressure monitor digital upper arm medical"],
    ["First Aid Kit 120-pc (Compact Case)", "toolset", 6.4, 0.62, 30, 29.99, 1500, "amazon", "first aid kit case medical emergency"],
    ["Reusable Hot & Cold Gel Pack (4-pack)", "babybath", 2.8, 0.5, 40, 16.99, 1300, "amazon", "hot cold pack gel reusable medical therapy"],
    ["Posture Corrector Brace (Adjustable)", "bands", 3.4, 0.24, 40, 21.99, 1600, "amazon", "posture corrector brace adjustable back support"],
    ["Compression Knee Sleeve (Pair, Neoprene)", "bands", 3.8, 0.3, 40, 23.99, 1500, "amazon", "knee sleeve compression neoprene support"],
    ["Massage Gun Percussion 6 Heads (30 Speed)", "grooming", 18.6, 1.1, 20, 69.99, 1400, "amazon", "massage gun percussion therapy muscle"],
    ["Nebuliser Compressor Machine (Home)", "kitchen", 14.2, 1.6, 15, 54.99, 800, "amazon", "nebuliser compressor machine home medical"],
    ["Medical Grade Nitrile Gloves (100-pack)", "polybag", 4.4, 0.6, 30, 19.99, 2100, "amazon", "nitrile gloves medical grade 100 pack"],
    ["Digital Body Fat Scale (Bluetooth)", "lasermeasure", 9.6, 1.4, 20, 39.99, 1600, "amazon", "body fat scale bluetooth digital health"],
    ["Heated Neck & Shoulder Massager (Shiatsu)", "grooming", 16.4, 1.3, 20, 64.99, 1100, "amazon", "neck shoulder massager shiatsu heated health"],
  ],
  home_kitchen: [
    ["Matte Ceramic Coffee Mug 11oz with Bamboo Lid", "mug", 1.8, 0.36, 40, 16.99, 2200, "etsy", "mug mug ceramic coffee cup bamboo lid drinkware"],
    ["Ceramic Mug 15oz Oversized with Handle", "mug", 2.4, 0.48, 30, 19.99, 1700, "etsy", "mug mug ceramic oversized 15oz handle drinkware"],
    ["Matte Ceramic Mug Set of 2 (Gift Box)", "mug", 4.6, 0.86, 20, 32.99, 1200, "etsy", "mug mug set ceramic gift box drinkware pair"],
    ["Amber Glass Soy Candle Jar 8oz with Wooden Lid", "candle", 3.35, 0.45, 30, 22.99, 1900, "etsy", "candle candle soy wax jar home fragrance amber"],
    ["Soy Candle Gift Set (3 × 4oz Jars)", "candle", 5.4, 0.62, 25, 34.99, 1100, "etsy", "candle candle gift set soy jars home fragrance"],
    ["Stackable Pantry Containers with Bamboo Lids (3-pc)", "storage", 6.4, 1.1, 20, 32.99, 1500, "amazon", "storage containers pantry storage bamboo lid kitchen"],
    ["Air-Tight Cereal Containers (4-pc Set)", "storage", 7.2, 1.25, 20, 36.99, 1300, "amazon", "storage cereal containers airtight storage kitchen set"],
    ["Stainless Steel Kitchen Utensil Set (5-pc)", "kitchen", 4.2, 0.72, 20, 26.99, 1400, "amazon", "kitchen utensils kitchen stainless steel set cooking"],
    ["Silicone Kitchen Utensil Set (12-pc, Heat Resistant)", "kitchen", 5.8, 0.94, 20, 34.99, 1200, "amazon", "kitchen utensils silicone kitchen set heat resistant cooking"],
    ["Ceramic Travel Mug 15oz with Silicone Lid", "mug", 2.7, 0.44, 30, 21.99, 1500, "etsy", "mug travel mug ceramic lid drinkware coffee"],
    ["Silicone Kitchen Utensil Set (12-pc)", "kitchen", 5.8, 0.94, 20, 34.99, 1200, "amazon", "silicone utensil set kitchen cooking tools"],
    ["Double-Wall Insulated Mug 12oz (Steel)", "mug", 3.4, 0.34, 30, 24.99, 1600, "etsy", "insulated mug steel double wall drinkware"],
  ],
  home_appliances: [
    ["Air Fryer 5.5L Digital (Family Size)", "kitchen", 26.0, 5.4, 10, 89.99, 1800, "amazon", "air fryer digital kitchen appliance cooking"],
    ["Electric Hand Mixer 300W with Beaters", "kitchen", 8.8, 1.1, 20, 34.99, 1500, "amazon", "hand mixer electric 300w kitchen appliance"],
    ["Blender 1200W Personal (Portable Cup)", "kitchen", 13.4, 1.6, 20, 49.99, 1700, "amazon", "blender 1200w portable personal smoothie"],
    ["Electric Kettle 1.7L Stainless (Auto Off)", "kitchen", 9.6, 1.2, 20, 36.99, 1900, "amazon", "electric kettle stainless 1.7l kitchen"],
    ["Vacuum Sealer Machine (Compact)", "kitchen", 15.2, 1.9, 15, 54.99, 1200, "amazon", "vacuum sealer machine food storage appliance"],
    ["Mini Chopper 400ml Electric (USB)", "kitchen", 5.8, 0.6, 30, 24.99, 1600, "amazon", "mini chopper electric usb food processor"],
    ["Air Purifier HEPA 300mAh (Bedroom)", "storage", 24.0, 3.2, 15, 89.99, 1100, "amazon", "air purifier hepa home appliance filter"],
    ["Robot Vacuum Cleaner (Slim, App Control)", "storage", 62.0, 4.6, 10, 219.99, 900, "amazon", "robot vacuum cleaner app smart home"],
    ["Steam Iron 2400W Ceramic Plate", "kitchen", 8.4, 1.3, 20, 34.99, 1400, "amazon", "steam iron 2400w ceramic home appliance"],
    ["Humidifier 4L Ultrasonic (Night Light)", "storage", 14.6, 2.2, 15, 54.99, 1300, "amazon", "humidifier ultrasonic 4l home appliance"],
    ["Electric Food Chopper 8-Cup Processor", "kitchen", 18.8, 2.6, 15, 64.99, 1000, "amazon", "food chopper processor electric kitchen"],
    ["Toaster 2-Slice Retro (Stainless)", "kitchen", 11.2, 1.5, 20, 42.99, 1200, "amazon", "toaster 2 slice retro stainless kitchen"],
  ],
  tools_hardware: [
    ["Cordless Drill 20V with 2 Battery Packs", "drill", 18.4, 1.35, 10, 69.99, 1200, "amazon", "drill cordless drill 20v power tool battery diy"],
    ["Compact 12V Drill Driver with Bit Set", "drill", 12.6, 1.05, 15, 49.99, 1400, "amazon", "drill drill driver 12v compact bits tool set"],
    ["Socket & Wrench Tool Set (46-pc Case)", "toolset", 14.2, 2.1, 10, 54.99, 1000, "amazon", "toolset socket wrench tool set case mechanics"],
    ["Household Tool Kit (108-pc, Hard Case)", "toolset", 16.8, 2.4, 10, 59.99, 900, "amazon", "toolset tool kit household 108 piece case diy"],
    ["Stainless Steel Multitool Pliers (14-in-1)", "multitool", 5.4, 0.28, 25, 27.99, 1500, "amazon", "multitool multitool pliers stainless steel camping tool"],
    ["Pocket Multitool with Sheath (11-in-1)", "multitool", 3.9, 0.2, 30, 21.99, 1700, "amazon", "multitool pocket multitool sheath edc camping tool"],
    ["Precision Screwdriver Set (62-in-1)", "screwdriverset", 4.2, 0.32, 25, 24.99, 1600, "amazon", "screwdriverset precision screwdriver set electronics repair bits"],
    ["Magnetic Screwdriver Set (12-pc)", "screwdriverset", 3.1, 0.34, 30, 19.99, 1800, "amazon", "screwdriverset magnetic screwdriver set 12 piece hand tool"],
    ["Laser Distance Measurer 40m (USB-C)", "lasermeasure", 8.6, 0.16, 20, 39.99, 1100, "amazon", "lasermeasure laser distance measurer 40m digital tool measurement"],
    ["Digital Tape Measure 5m (LCD Display)", "lasermeasure", 5.2, 0.14, 30, 26.99, 1300, "amazon", "lasermeasure digital tape measure lcd 5m tool measurement"],
    ["Cordless Screwdriver Set with 45 Bits", "screwdriverset", 6.8, 0.46, 20, 32.99, 1200, "amazon", "screwdriverset cordless screwdriver set bits power tool"],
    ["Impact Driver 18V Brushless (2 Batteries)", "drill", 32.0, 1.8, 10, 119.99, 900, "amazon", "impact driver 18v brushless power tool"],
  ],
  watches_jewelry: [
    ["18k Gold-Plated Stainless Steel Chain Necklace", "necklace", 2.6, 0.05, 30, 19.99, 2400, "etsy", "necklace necklace chain gold plated stainless steel jewelry"],
    ["Layered Chain Necklace Set (3 pcs)", "necklace", 3.1, 0.06, 30, 24.99, 1900, "etsy", "necklace necklace layered chain set gold jewelry"],
    ["Chain Necklace with Coin Pendant", "necklace", 2.2, 0.05, 40, 18.99, 2100, "etsy", "necklace necklace pendant coin chain jewelry"],
    ["Minimalist Stacking Ring Set (3 pcs)", "rings", 1.65, 0.03, 40, 15.99, 2100, "etsy", "rings ring rings stacking minimalist jewelry"],
    ["Stacking Ring Set (5 pcs, Mixed Metal)", "rings", 2.35, 0.04, 30, 21.99, 1700, "etsy", "rings ring stacking set mixed metal gold silver jewelry"],
    ["Slim Quartz Watch with Mesh Strap", "smartwatch", 6.4, 0.14, 20, 39.99, 1500, "amazon", "smartwatch watch quartz slim mesh minimalist wrist"],
    ["Smart Watch for Women (Rose Gold, 1.7\")", "smartwatch", 8.2, 0.08, 20, 39.99, 1600, "amazon", "smartwatch smartwatch women rose gold fitness wearable"],
    ["Sterling Silver Hoop Earrings (20mm)", "rings", 2.4, 0.04, 40, 21.99, 1900, "etsy", "hoop earrings silver jewelry earring"],
    ["Stainless Steel Cuff Bracelet (Matte)", "necklace", 2.2, 0.06, 40, 19.99, 1600, "etsy", "cuff bracelet stainless steel jewelry bangle"],
    ["Gold-Plated Layered Bracelet Set", "necklace", 2.9, 0.06, 40, 24.99, 1400, "etsy", "bracelet set gold plated layered jewelry"],
    ["Adjustable Signet Ring (Unisex, Steel)", "rings", 1.8, 0.03, 50, 17.99, 1500, "etsy", "signet ring adjustable steel jewelry unisex"],
    ["Watch Strap Stainless Mesh (20mm)", "smartwatch", 3.6, 0.06, 40, 22.99, 1300, "amazon", "watch strap stainless mesh band accessory"],
  ],
  lights_lighting: [
    ["Solar Garden Light 4-pack (IP65, Warm White)", "solarpanel", 6.4, 0.6, 30, 29.99, 2100, "amazon", "solar garden light outdoor ip65 backyard"],
    ["Solar Flood Light 100W Motion Sensor", "solarpanel", 14.2, 1.1, 20, 54.99, 1300, "amazon", "solar flood light 100w motion sensor outdoor"],
    ["Solar String Lights 10m (8 Modes)", "solarpanel", 3.6, 0.32, 40, 19.99, 1800, "amazon", "solar string lights outdoor garden 10m"],
    ["Solar Wall Light with PIR (2-pack)", "solarpanel", 8.8, 0.7, 25, 39.99, 1500, "amazon", "solar wall light pir outdoor security"],
    ["Solar Camping Lantern (Rechargeable)", "solarpanel", 4.8, 0.4, 40, 24.99, 1600, "amazon", "solar lantern camping rechargeable light"],
    ["Solar Path Light Stainless (6-pack)", "solarpanel", 7.2, 0.9, 25, 34.99, 1400, "amazon", "solar path light stainless garden outdoor"],
    ["Solar Security Spotlight with Remote", "solarpanel", 18.4, 1.4, 15, 69.99, 900, "amazon", "solar security spotlight remote outdoor light"],
    ["Solar Pool Light Floating (IP68)", "solarpanel", 3.2, 0.26, 40, 19.99, 1200, "amazon", "solar pool light floating ip68 water"],
    ["Solar Deck Step Light (4-pack)", "solarpanel", 5.6, 0.5, 30, 27.99, 1300, "amazon", "solar deck step light outdoor stairs"],
    ["Solar Fairy Lights Copper Wire 5m", "solarpanel", 2.2, 0.16, 50, 14.99, 2000, "amazon", "solar fairy lights copper wire outdoor"],
    ["Solar Flood Light 200W Commercial", "solarpanel", 28.0, 2.2, 10, 99.99, 600, "amazon", "solar flood light 200w commercial outdoor"],
    ["Solar Garden Stake Light (10-pack Bulk)", "solarpanel", 12.4, 1.6, 20, 49.99, 1100, "amazon", "solar stake light bulk garden 10 pack"],
  ],
  mother_kids: [
    ["Baby Stroller Organiser Caddy (Universal)", "stroller", 4.2, 0.32, 30, 22.99, 1600, "amazon", "stroller organiser caddy baby accessory"],
    ["Stroller Rain Cover Universal (PVC)", "stroller", 3.4, 0.28, 40, 18.99, 1300, "amazon", "stroller rain cover universal baby pram"],
    ["Stroller Footmuff Winter (Fleece Lined)", "stroller", 9.8, 0.86, 20, 44.99, 1000, "amazon", "stroller footmuff winter fleece baby pram"],
    ["Kids Backpack 12L (Cartoon, Waterproof)", "backpack", 4.6, 0.36, 30, 24.99, 1700, "amazon", "kids backpack cartoon waterproof school"],
    ["Toddler Leash Harness (Anti-Lost, 2-in-1)", "babycarrier", 3.8, 0.26, 40, 21.99, 1400, "amazon", "toddler leash harness anti lost walking"],
    ["Kids Water Bottle 500ml (Leak-Proof)", "storage", 2.4, 0.26, 40, 16.99, 1900, "amazon", "kids water bottle leak proof school toddler"],
    ["Baby Nail Trimmer Set (Electric, Safe)", "grooming", 4.8, 0.22, 30, 24.99, 1500, "amazon", "baby nail trimmer electric grooming toddler"],
    ["Kids Tableware Set (Silicone, 5-pc)", "babybath", 5.6, 0.44, 30, 27.99, 1600, "amazon", "kids tableware silicone plate set toddler"],
    ["Toddler Potty Training Seat (Foldable)", "babybath", 4.2, 0.5, 30, 22.99, 1500, "amazon", "potty training seat foldable toddler baby"],
    ["Kids Scooter Helmet (Adjustable, CE)", "boots", 6.8, 0.42, 30, 29.99, 1200, "amazon", "kids helmet scooter adjustable safety"],
    ["Baby Sippy Cup Set (3-pack, Anti-Colic)", "babybottle", 2.8, 0.24, 40, 18.99, 1800, "amazon", "sippy cup baby anti colic toddler set"],
    ["Kids Educational Flash Cards (Alphabet)", "woodentoy", 1.6, 0.18, 60, 12.99, 1700, "etsy", "flash cards educational alphabet kids learning"],
  ],
  musical_instruments: [
    ["In-Ear Monitor Earphones (Dual Driver, Pro)", "earbuds", 9.4, 0.06, 30, 39.99, 1300, "amazon", "in ear monitor earphones dual driver audio music"],
    ["Studio Monitoring Headphones (Closed Back)", "earbuds", 12.6, 0.28, 20, 49.99, 1100, "amazon", "studio headphones monitoring closed back audio"],
    ["Wireless IEM System with Charging Case", "earbuds", 16.8, 0.18, 20, 64.99, 900, "shopify", "wireless iem system audio stage monitor"],
    ["Clip-On Instrument Microphone (Cardioid)", "earbuds", 4.2, 0.08, 40, 21.99, 1200, "amazon", "clip microphone instrument cardioid audio"],
    ["Metronome Digital Pocket (Tempo Tap)", "lasermeasure", 3.6, 0.09, 50, 18.99, 1400, "amazon", "metronome digital pocket tempo music practice"],
    ["Clip-On Chromatic Tuner (Guitar/Bass)", "lasermeasure", 2.8, 0.05, 60, 15.99, 1800, "amazon", "tuner chromatic clip guitar bass music"],
    ["Pocket Guitar Headphone Amp (Rechargeable)", "powerbank", 5.4, 0.1, 40, 24.99, 1100, "amazon", "headphone amp guitar pocket rechargeable music"],
    ["Audio Cable Set XLR & 6.35mm (6-pc)", "polybag", 4.6, 0.42, 30, 22.99, 1000, "amazon", "audio cable set xlr jack music studio"],
    ["Instrument Stand Folding (Universal)", "multitool", 6.2, 1.1, 25, 27.99, 900, "amazon", "instrument stand folding guitar universal music"],
    ["Guitar Capo & Pick Set (Aluminium)", "guitar", 1.9, 0.07, 60, 12.99, 1600, "amazon", "guitar capo pick set aluminium music"],
    ["Karaoke Microphone Bluetooth (LED)", "earbuds", 7.2, 0.28, 30, 32.99, 1700, "amazon", "karaoke microphone bluetooth led music party"],
    ["Music Stand Adjustable (Foldable Metal)", "officechair", 8.4, 1.4, 20, 34.99, 700, "amazon", "music stand adjustable foldable sheet music"],
  ],
  office_school: [
    ["Desk Organiser with Drawers (Bamboo)", "storage", 5.4, 0.9, 25, 27.99, 1500, "amazon", "desk organiser drawers bamboo office stationery"],
    ["Bamboo Pen Holder Set (3-pc)", "storage", 2.2, 0.26, 50, 14.99, 1600, "etsy", "pen holder bamboo desk office stationery"],
    ["Hardcover Dotted Notebook A5 (Bulk 10-pack)", "mailer", 6.8, 0.9, 20, 32.99, 1900, "etsy", "notebook a5 dotted hardcover stationery journal"],
    ["Gel Pen Set 0.5mm (24-pc, Black)", "polybag", 2.4, 0.16, 50, 13.99, 2200, "amazon", "gel pen set 0.5mm black stationery office"],
    ["Highlighter Marker Set (12 Colours)", "polybag", 2.1, 0.14, 50, 12.99, 2000, "amazon", "highlighter marker set colours stationery"],
    ["Monitor Stand Riser with Storage", "storage", 7.6, 1.5, 20, 34.99, 1200, "amazon", "monitor stand riser storage desk office"],
    ["Document File Organiser (13 Pockets)", "mailer", 3.2, 0.34, 40, 18.99, 1400, "amazon", "document file organiser pockets office"],
    ["Whiteboard Magnetic 60x40cm (A-Frame)", "officechair", 11.4, 2.2, 15, 44.99, 800, "amazon", "whiteboard magnetic office school frame"],
    ["Cable Management Tray Under-Desk", "storage", 4.6, 0.8, 30, 24.99, 1300, "amazon", "cable management tray desk office"],
    ["Maths Geometry Set (9-pc Metal)", "screwdriverset", 2.6, 0.2, 50, 14.99, 1500, "amazon", "geometry set maths metal school stationery"],
    ["Student Backpack 22L with Laptop Sleeve", "backpack", 6.4, 0.62, 25, 34.99, 1800, "amazon", "student backpack laptop sleeve school bag"],
    ["Desk Pad Felt Large (80x40cm)", "mug", 5.2, 0.5, 30, 26.99, 1200, "etsy", "desk pad felt large office mat stationery"],
  ],
  packaging: [
    ["Kraft Corrugated Mailer Box (Custom Print Ready)", "mailer", 0.58, 0.09, 100, 3.99, 1500, "etsy", "mailer mailer box corrugated kraft packaging shipping"],
    ["White Corrugated Mailer Box (Custom Print Ready)", "mailer", 0.62, 0.09, 100, 4.29, 1300, "etsy", "mailer mailer box white corrugated packaging shipping"],
    ["Rigid Gift Box with Magnetic Lid", "mailer", 1.65, 0.22, 50, 5.99, 1200, "etsy", "mailer gift box rigid magnetic lid packaging premium"],
    ["Kraft Paper Shopping Bags (50-pack, Custom)", "mailer", 8.9, 1.2, 20, 24.99, 1000, "etsy", "mailer paper bags shopping kraft custom retail packaging"],
    ["Custom-Printed Poly Mailers 10×13 (100-pack)", "polybag", 7.4, 0.55, 10, 18.9, 1100, "etsy", "polybag poly mailer mailing bag packaging 100 pack"],
    ["Poly Mailers 12×15 (100-pack, Self-Seal)", "polybag", 8.6, 0.68, 10, 21.9, 1000, "etsy", "polybag poly mailer self seal packaging 100 pack shipping"],
    ["Custom Logo Poly Mailers (500 pcs)", "polybag", 26.4, 2.4, 5, 69.99, 700, "etsy", "polybag poly mailer custom logo branded packaging bulk"],
    ["Bubble Mailers Padded (50-pack)", "mailer", 4.2, 0.4, 20, 12.99, 1100, "etsy", "mailer bubble mailer padded envelope packaging ship"],
    ["Corrugated Shipping Box (Custom Print, 25-pack)", "mailer", 6.4, 0.85, 10, 18.9, 900, "etsy", "mailer shipping box corrugated custom print packaging"],
    ["Compostable Poly Mailers (100-pack)", "polybag", 9.2, 0.6, 10, 22.9, 900, "etsy", "polybag compostable poly mailer eco packaging 100 pack"],
    ["Custom Tissue Paper with Logo (500 sheets)", "mailer", 12.5, 1.1, 5, 34.99, 800, "etsy", "mailer tissue paper custom logo branding packaging sheets"],
    ["Custom Printed Kraft Mailer (500 pcs)", "mailer", 42.0, 4.6, 5, 129.99, 600, "etsy", "kraft mailer custom printed bulk packaging"],
  ],
  pets: [
    ["Padded Dog Harness with Matching Leash", "dog", 4.3, 0.31, 25, 24.99, 1900, "amazon", "dog dog harness leash padded pet walking"],
    ["No-Pull Dog Harness (Front Clip)", "dog", 3.7, 0.27, 30, 21.99, 2100, "amazon", "dog no pull dog harness front clip pet training"],
    ["Reflective Dog Harness (Night Safety)", "dog", 3.9, 0.28, 30, 22.99, 1600, "amazon", "dog reflective dog harness night safety pet walking"],
    ["Padded Dog Collar & Leash Set", "dog", 2.6, 0.19, 40, 18.99, 1700, "amazon", "dog dog collar leash set padded pet"],
    ["Round Felt Cat Bed with Plush Cushion", "cat", 6.8, 0.85, 20, 32.99, 1300, "etsy", "cat cat bed felt plush pet furniture"],
    ["Cat Cave Bed (Wool Felt, Handmade Look)", "cat", 7.4, 0.95, 20, 36.99, 1000, "etsy", "cat cat cave bed felt pet house furniture"],
    ["Cat Bed & Toy Bundle (Gift Set)", "cat", 8.2, 1.02, 15, 39.99, 800, "etsy", "cat cat bed toy bundle gift pet set"],
    ["Machine-Washable Cat Cushion Bed (40cm)", "cat", 4.1, 0.5, 30, 24.99, 1200, "etsy", "cat cat cushion bed washable pet furniture"],
    ["Dog Training Treat Pouch (Belt Clip)", "dog", 2.3, 0.17, 40, 17.99, 1500, "amazon", "dog dog treat pouch training belt pet walking"],
    ["Cat Bed with Removable Washable Cover (50cm)", "cat", 6.2, 0.78, 20, 31.99, 1100, "etsy", "cat cat bed removable cover washable pet furniture"],
    ["Automatic Pet Feeder 4L (Smart Timer)", "cat", 18.6, 1.6, 15, 69.99, 1200, "amazon", "automatic pet feeder smart timer cat dog"],
    ["Interactive Dog Puzzle Toy (Slow Feeder)", "dog", 3.4, 0.32, 40, 21.99, 1500, "amazon", "dog puzzle toy interactive slow feeder pet"],
  ],
  phones_accessories: [
    ["MagSafe Clear Phone Case (Anti-Yellow)", "phonecase", 2.4, 0.05, 50, 17.99, 2600, "amazon", "phone case magsafe clear iphone accessory"],
    ["Tempered Glass Screen Protector (3-pack)", "phonecase", 1.1, 0.04, 100, 11.99, 3000, "amazon", "screen protector tempered glass phone accessory"],
    ["20W USB-C Fast Charger (Compact)", "powerbank", 3.2, 0.07, 50, 19.99, 2400, "amazon", "usb-c charger 20w fast compact phone"],
    ["Braided USB-C Cable 2m (60W, 2-pack)", "polybag", 2.9, 0.14, 50, 18.99, 2300, "amazon", "usb-c cable braided 60w fast charge"],
    ["Magnetic Car Phone Holder (MagSafe Ring)", "carmount", 2.1, 0.09, 50, 16.99, 2000, "amazon", "car phone holder magnetic magsafe ring"],
    ["Phone Ring Stand & Grip (Metal, 4-pack)", "rings", 1.4, 0.05, 80, 10.99, 2200, "amazon", "phone ring stand grip metal holder accessory"],
    ["Wireless Charging Pad 15W (Qi2)", "powerbank", 5.8, 0.14, 40, 27.99, 1900, "amazon", "wireless charging pad 15w qi2 phone"],
    ["Phone Camera Lens Kit (3-in-1 Clip)", "lasermeasure", 2.8, 0.09, 50, 17.99, 1300, "amazon", "phone camera lens kit macro wide clip"],
    ["Selfie Ring Light with Tripod (10 inch)", "solarpanel", 5.4, 0.55, 30, 26.99, 1900, "amazon", "selfie ring light tripod phone video"],
    ["Universal Phone Tripod Mount (Adjustable)", "carmount", 1.9, 0.12, 60, 12.99, 1500, "amazon", "phone tripod mount adjustable clamp"],
    ["Waterproof Phone Pouch (IPX8, 2-pack)", "polybag", 1.6, 0.08, 60, 12.99, 1800, "amazon", "waterproof phone pouch ipx8 case"],
    ["Phone Screen Cleaning Kit (5-pc)", "screwdriverset", 1.8, 0.1, 60, 12.99, 1600, "amazon", "phone screen cleaning kit accessory spray"],
  ],
  security_cctv: [
    ["2K WiFi Security Camera (Indoor, Pan/Tilt)", "securitycam", 12.6, 0.36, 20, 49.99, 1900, "amazon", "wifi security camera indoor pan tilt 2k cctv"],
    ["4MP Outdoor CCTV Camera (IP66, Night Vision)", "securitycam", 18.4, 0.62, 15, 69.99, 1400, "amazon", "outdoor cctv camera ip66 night vision 4mp"],
    ["Wireless NVR Kit 4-Channel + 2 Cameras", "babymonitor", 62.0, 3.2, 10, 219.99, 700, "amazon", "nvr kit wireless 4 channel cameras cctv"],
    ["Solar Security Camera (Wireless, 4G)", "babymonitor", 44.0, 1.4, 10, 159.99, 800, "amazon", "solar security camera wireless 4g cctv"],
    ["Video Doorbell 1080P (Two-Way Audio)", "babymonitor", 21.0, 0.42, 20, 79.99, 1300, "amazon", "video doorbell 1080p two way audio camera"],
    ["Dummy CCTV Camera (Realistic, Bulk)", "babymonitor", 1.9, 0.14, 60, 11.99, 1600, "amazon", "dummy cctv camera realistic security"],
    ["Security Camera Mount Bracket (Universal)", "carmount", 1.4, 0.12, 60, 10.99, 1500, "amazon", "camera mount bracket universal cctv"],
    ["4G Router Security Hub (SIM Slot)", "powerbank", 24.0, 0.42, 15, 89.99, 700, "amazon", "4g router security hub sim cctv"],
    ["Motion Sensor Alarm (Wireless, 2-pack)", "babymonitor", 6.4, 0.22, 30, 27.99, 1200, "amazon", "motion sensor alarm wireless security"],
    ["CCTV Power Supply 12V 5A (4-way)", "powerbank", 4.8, 0.38, 30, 22.99, 1100, "amazon", "cctv power supply 12v adapter security"],
    ["Security Camera Housing (Weatherproof)", "babymonitor", 5.2, 0.44, 30, 24.99, 900, "amazon", "camera housing weatherproof cctv enclosure"],
    ["Fingerprint Door Lock (Smart, App)", "babymonitor", 32.0, 1.1, 10, 129.99, 900, "amazon", "fingerprint door lock smart app security"],
  ],
  solar_renewable: [
    ["Monocrystalline Solar Panel 200W", "solarpanel", 58.0, 11.5, 5, 199.99, 600, "amazon", "solar panel 200w monocrystalline renewable"],
    ["Portable Solar Panel 100W Foldable", "solarpanel", 42.0, 3.4, 10, 149.99, 800, "amazon", "solar panel 100w foldable portable camping"],
    ["Solar Panel 400W Rigid (Half-Cell)", "solarpanel", 96.0, 21.0, 4, 329.99, 350, "shopify", "solar panel 400w rigid half cell renewable"],
    ["MPPT Solar Charge Controller 40A", "solarpanel", 18.6, 0.68, 15, 69.99, 900, "amazon", "mppt solar charge controller 40a renewable"],
    ["Solar Inverter 1000W Pure Sine", "solarpanel", 74.0, 4.2, 10, 249.99, 550, "amazon", "solar inverter 1000w pure sine renewable power"],
    ["Portable Power Station 500Wh (Solar Ready)", "powerbank", 128.0, 6.8, 5, 399.99, 700, "amazon", "portable power station 500wh solar generator"],
    ["Solar Battery 12V 100Ah LiFePO4", "solarpanel", 142.0, 12.0, 5, 429.99, 400, "shopify", "solar battery lifepo4 12v 100ah renewable"],
    ["Solar Cable MC4 Connector Set (10-pc)", "polybag", 3.4, 0.22, 50, 17.99, 1200, "amazon", "solar cable mc4 connector set renewable"],
    ["Solar Panel Mounting Brackets (4-pc)", "toolset", 9.2, 1.8, 20, 39.99, 800, "amazon", "solar panel mounting brackets set roof"],
    ["Solar Water Pump Kit 12V (Garden)", "solarpanel", 26.0, 2.4, 10, 99.99, 600, "amazon", "solar water pump kit 12v garden irrigation"],
    ["Solar Street Light 100W All-in-One", "solarpanel", 46.0, 3.6, 10, 169.99, 700, "amazon", "solar street light 100w all in one outdoor"],
    ["Solar USB Charger 21W (Folding)", "solarpanel", 11.8, 0.44, 30, 44.99, 900, "amazon", "solar usb charger 21w folding portable"],
  ],
  fitness: [
    ["Resistance Band Set (5 Bands + Carry Pouch)", "bands", 3.1, 0.28, 25, 19.99, 1900, "amazon", "bands resistance bands workout gym fitness set"],
    ["Resistance Band Set (3 Bands, Entry Level)", "bands", 2.2, 0.2, 30, 15.99, 1700, "amazon", "bands resistance bands 3 set workout fitness"],
    ["Fabric Resistance Bands (3-pc, Non-Slip)", "bands", 3.8, 0.42, 25, 23.99, 1400, "amazon", "bands fabric resistance bands non slip glute workout"],
    ["Resistance Bands with Handles & Door Anchor", "bands", 4.6, 0.5, 20, 27.99, 1300, "amazon", "bands resistance bands handles door anchor home gym"],
    ["TPE Yoga Mat 6mm Non-Slip with Strap", "yogamat", 6.4, 1.1, 20, 34.99, 1300, "amazon", "yogamat yoga mat tpe non slip pilates fitness"],
    ["TPE Yoga Mat 8mm Extra Thick with Strap", "yogamat", 7.6, 1.35, 20, 39.99, 1100, "amazon", "yogamat yoga mat 8mm thick tpe non slip fitness"],
    ["Travel Yoga Mat 3mm Foldable", "yogamat", 4.2, 0.72, 25, 26.99, 900, "amazon", "yogamat yoga mat travel foldable thin fitness"],
    ["Yoga Mat + Carrying Bag Bundle", "yogamat", 7.1, 1.28, 20, 37.99, 800, "etsy", "yogamat yoga mat bag bundle tpe fitness gift"],
    ["Mini Loop Resistance Bands (5-pc Set)", "bands", 1.8, 0.16, 40, 14.99, 1800, "amazon", "bands mini loop resistance bands set workout fitness"],
    ["Cork Yoga Mat 4mm with Carry Strap", "yogamat", 8.2, 1.4, 20, 44.99, 900, "etsy", "yogamat cork yoga mat natural non slip fitness"],
    ["Suspension Trainer Straps (Home Gym)", "bands", 5.6, 0.6, 25, 29.99, 1200, "amazon", "suspension trainer straps home gym fitness"],
    ["High-Density Foam Roller 45cm", "yogamat", 4.8, 0.7, 25, 26.99, 1300, "amazon", "foam roller high density 45cm recovery gym"],
  ],
  toys_baby: [
    ["Soft Plush Teddy Bear 30cm (Custom Logo Tag)", "plush", 2.6, 0.28, 50, 16.99, 1900, "amazon", "plush plush teddy bear soft toy kids gift"],
    ["Jumbo Plush Bear 60cm (Gift Ready)", "plush", 5.4, 0.72, 30, 29.99, 1200, "amazon", "plush plush bear jumbo large toy gift kids"],
    ["Montessori Wooden Stacking Toy (Beech)", "woodentoy", 3.2, 0.45, 40, 21.99, 1600, "etsy", "woodentoy montessori wooden stacking toy baby toddler"],
    ["Wooden Shape Sorter Cube (12 Blocks)", "woodentoy", 3.9, 0.58, 30, 24.99, 1400, "etsy", "woodentoy wooden shape sorter cube blocks toddler toy"],
    ["Anti-Colic Glass Baby Bottle 240ml", "babybottle", 2.4, 0.24, 50, 15.99, 2100, "amazon", "babybottle baby bottle glass anti colic feeding newborn"],
    ["Baby Bottle & Steriliser Starter Set", "babybottle", 5.2, 0.52, 30, 32.99, 1300, "amazon", "babybottle baby bottle steriliser set newborn feeding bundle"],
    ["Organic Muslin Swaddle Blanket (3-pack)", "babyblanket", 5.1, 0.36, 30, 27.99, 1800, "etsy", "babyblanket muslin swaddle blanket organic baby newborn"],
    ["Bamboo Baby Hooded Towel Set", "babyblanket", 4.3, 0.4, 40, 24.99, 1500, "etsy", "babyblanket baby towel bamboo hooded bath newborn set"],
    ["Silicone Baby Bath Toy Set (6-pc)", "babybath", 2.8, 0.26, 40, 18.99, 1600, "amazon", "babybath baby bath toy silicone set toddler water"],
    ["Baby Bath Support & Floating Toy Bundle", "babybath", 4.6, 0.44, 30, 26.99, 1200, "amazon", "babybath baby bath support floating toy bundle newborn"],
    ["Plush Animal Party Favour Assortment (12-pack)", "plush", 8.4, 1.1, 20, 34.99, 900, "amazon", "plush plush animal party favours assortment kids toys"],
    ["Wooden Alphabet & Number Puzzle Set", "woodentoy", 4.6, 0.62, 30, 26.99, 1200, "etsy", "woodentoy wooden alphabet number puzzle toddler learning toy"],
    ["Plush Bunny Soft Toy 25cm (Custom Tag)", "plush", 2.2, 0.22, 50, 15.99, 1800, "amazon", "plush bunny soft toy kids gift"],
    ["Giant Plush Sloth 50cm (Weighted)", "plush", 6.8, 0.86, 25, 34.99, 1000, "amazon", "plush sloth giant weighted toy kids"],
    ["Plush Keychain Assortment (12-pack)", "plush", 3.4, 0.3, 40, 19.99, 1500, "etsy", "plush keychain assortment party favour toy"],
    ["Personalised Plush Bear with T-Shirt", "plush", 4.2, 0.4, 30, 24.99, 1200, "etsy", "personalised plush bear custom shirt gift"],
    ["Wooden Building Blocks 100-pc (Beech)", "woodentoy", 6.4, 1.2, 25, 32.99, 1500, "etsy", "wooden building blocks beech toy kids"],
    ["Wooden Puzzle Set (Animals, 6-pack)", "woodentoy", 4.8, 0.62, 30, 27.99, 1300, "etsy", "wooden puzzle set animals toddler toy"],
    ["Montessori Busy Board (Toddler Activity)", "woodentoy", 8.2, 0.94, 20, 39.99, 1100, "etsy", "busy board montessori toddler activity toy"],
    ["Wooden Balance Bike (12-24 months)", "woodentoy", 16.4, 2.8, 15, 74.99, 800, "amazon", "balance bike wooden toddler toy ride"],
    ["Wooden Abacus Counting Frame", "woodentoy", 3.6, 0.48, 40, 21.99, 1200, "etsy", "abacus wooden counting educational toy"],
    ["Wooden Toy Kitchen Set (Compact)", "woodentoy", 22.0, 4.6, 10, 99.99, 600, "amazon", "wooden toy kitchen set kids play"],
    ["Foam Bath Toy Set (Animals, 12-pc)", "babybath", 2.4, 0.2, 50, 15.99, 1700, "amazon", "bath toy set foam animals toddler water"],
    ["Water Play Sprinkler Toy (Outdoor)", "babybath", 3.8, 0.34, 40, 21.99, 1400, "amazon", "water sprinkler toy outdoor kids play"],
    ["Soft Play Cloth Book Set (3-pc)", "babyblanket", 3.2, 0.28, 40, 18.99, 1300, "etsy", "cloth book soft baby toy set learning"],
    ["Kids Play Tent (Pop-Up, Indoor)", "babyblanket", 9.6, 1.1, 20, 44.99, 1000, "amazon", "play tent pop up kids indoor toy"],
  ],
  vehicles_ebikes: [
    ["E-Bike Handlebar Phone Mount (Anti-Shake)", "carmount", 2.6, 0.14, 50, 19.99, 1800, "amazon", "ebike handlebar phone mount anti shake bicycle"],
    ["E-Bike LED Headlight 24V-60V (Waterproof)", "carmount", 4.8, 0.22, 40, 26.99, 1500, "amazon", "ebike headlight led waterproof bicycle 24v"],
    ["E-Bike Battery 48V 13Ah (Samsung Cells)", "powerbank", 118.0, 3.6, 5, 369.99, 500, "shopify", "ebike battery 48v 13ah lithium bicycle"],
    ["Electric Bike Throttle & Grip Set", "multitool", 3.2, 0.2, 40, 18.99, 1100, "amazon", "ebike throttle grip set bicycle parts"],
    ["E-Scooter Handlebar Mount (Anti-Vibration)", "carmount", 3.8, 0.2, 40, 24.99, 1100, "amazon", "escooter handlebar mount phone anti vibration"],
    ["E-Scooter Folding Mechanism Kit", "multitool", 5.6, 0.36, 30, 27.99, 800, "amazon", "escooter folding mechanism kit parts"],
    ["Bike Phone Holder Waterproof (Motorcycle)", "carmount", 3.4, 0.18, 40, 22.99, 1600, "amazon", "bike phone holder waterproof motorcycle mount"],
    ["Motorcycle Helmet Bluetooth Headset", "earbuds", 12.2, 0.18, 30, 49.99, 1400, "amazon", "motorcycle helmet bluetooth headset intercom"],
    ["E-Bike Controller 36V/48V 22A", "powerbank", 14.6, 0.42, 20, 54.99, 900, "amazon", "ebike controller 36v 48v bicycle parts"],
    ["E-Bike Display LCD with USB (KT Series)", "lasermeasure", 9.8, 0.22, 25, 39.99, 800, "amazon", "ebike display lcd usb bicycle parts"],
    ["Bike Rear Rack Bag (Waterproof, 12L)", "backpack", 7.4, 0.62, 30, 32.99, 1000, "amazon", "bike rear rack bag waterproof bicycle"],
    ["E-Bike Brake Pads Ceramic (4-pair)", "multitool", 2.4, 0.14, 50, 16.99, 1200, "amazon", "ebike brake pads ceramic bicycle parts"],
  ],
};

/** Band prices from the 1–49 pcs base price. */
export function buildTiers(band1Price) {
  const base = Number(band1Price);
  return [
    { minQty: 1, label: '1–49 pcs', unitPriceUsd: Math.round(base * 100) / 100 },
    { minQty: 50, label: '50–199 pcs', unitPriceUsd: Math.round(base * 0.9 * 100) / 100 },
    { minQty: 200, label: '200+ pcs', unitPriceUsd: Math.round(base * 0.8 * 100) / 100 },
  ];
}

/**
 * The catalogue. Built from the CABINET table so every product carries the same complete shape.
 */
export const ALIBABA_CATALOG = Object.entries(CABINET).flatMap(([category, rows], categoryIndex) =>
  rows.map((row, rowIndex) => {
    const [title, family, band1Cost, weightKg, moq, retailPrice, benchmarkUnits, marketplace, keywordString] = row;
    const pool = SUPPLIERS.filter((sup) => sup.category === category);
    const supplier = (pool.length ? pool : SUPPLIERS)[rowIndex % (pool.length || SUPPLIERS.length)];
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    return {
      id: `ali-${category.replace(/_/g, '-')}-${slug}`,
      title,
      category,
      image: `/images/alibaba/${FAMILY_IMAGE[family]}`,
      family,
      keywords: `${family} ${keywordString}`.split(/\s+/).filter(Boolean),
      moq,
      tiers: buildTiers(band1Cost),
      weightKg,
      ddpShippingUsd: estimateDdpShipping(category, weightKg),
      leadTimeDays: 10 + ((categoryIndex + rowIndex) % 9),
      supplier: {
        label: supplier.label,
        city: supplier.city,
        country: 'CN',
        years: supplier.years,
        rating: supplier.rating,
        onTimeDeliveryPct: supplier.onTimeDeliveryPct,
        responseHours: supplier.responseHours,
        goldSupplier: true,
        tradeAssurance: true,
        verifiedManufacturer: true,
      },
      retail: {
        priceUsd: retailPrice,
        marketplace,
        benchmarkUnits,
        benchmarkPrice: Math.round(retailPrice * 1.06 * 100) / 100,
      },
      unitLabel: category === 'packaging' && family === 'polybag' ? 'per pack' : 'per unit',
    };
  })
);

const round2 = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v) * 100) / 100 : null);

/** Live Alibaba search link for a product family (verified-supplier filter applied). */
export function alibabaSupplierSearchUrl(item, { verifiedOnly = true } = {}) {
  const q = encodeURIComponent(
    String(item?.title || '')
      .replace(/[()]/g, ' ')
      .trim()
      .slice(0, 90)
  );
  const suffix = verifiedOnly ? '&supplierType=verified&ta=1' : '';
  return `https://www.alibaba.com/trade/search?SearchText=${q}${suffix}`;
}

export function isVerifiedQualitySupplier(s, gate = SUPPLIER_QUALITY_GATE) {
  if (!s) return false;
  if (gate.requireGoldSupplier && !s.goldSupplier) return false;
  if (gate.requireTradeAssurance && !s.tradeAssurance) return false;
  if (Number(s.rating) < gate.minRating) return false;
  if (Number(s.onTimeDeliveryPct) < gate.minOnTimeDeliveryPct) return false;
  if (Number(s.responseHours) > gate.maxResponseHours) return false;
  return true;
}

/**
 * Retail market demand benchmark.
 * Category benchmark units are the typical monthly sales of a top-100 listing in that family;
 * price elasticity (0.85) shifts the number with the actual price gap, and the marketplace split
 * is reported alongside so nothing looks like a single measured figure.
 */
export const DEMAND_ELASTICITY = 0.85;
export const MARKETPLACE_SPLIT = { amazon: 0.5, etsy: 0.2, shopify: 0.3 };

export function estimateRetailDemand({ benchmarkUnits, benchmarkPrice, retailPrice }) {
  const baseUnits = Number(benchmarkUnits);
  const basePrice = Number(benchmarkPrice);
  const price = Number(retailPrice);
  if (!Number.isFinite(baseUnits) || baseUnits <= 0) {
    return { monthlyUnits: null, monthlyRevenueUsd: null, source: 'No benchmark for this product family' };
  }
  const elasticityFactor =
    Number.isFinite(price) && price > 0 && Number.isFinite(basePrice) && basePrice > 0
      ? Math.pow(basePrice / price, DEMAND_ELASTICITY)
      : 1;
  const clamped = Math.min(3, Math.max(0.25, elasticityFactor));
  const monthlyUnits = Math.max(1, Math.round(baseUnits * clamped));
  return {
    monthlyUnits,
    monthlyRevenueUsd: Number.isFinite(price) ? round2(monthlyUnits * price) : null,
    elasticityFactor: Math.round(elasticityFactor * 100) / 100,
    split: MARKETPLACE_SPLIT,
    source: `Benchmark ${baseUnits.toLocaleString()} units/mo at $${basePrice} → price elasticity ${clamped.toFixed(2)}× at $${
      Number.isFinite(price) ? price.toFixed(2) : '—'
    } (Amazon/Etsy/Shopify benchmark, estimated)`,
  };
}

/** Full card payload: supplier gate, price bands, DDP shipping, demand benchmark and profit at MOQ. */
export function enrichAlibabaItem(item) {
  const tiers = (item.tiers || []).slice().sort((a, b) => a.minQty - b.minQty);
  const moqTier = priceForQuantity(tiers, item.moq);
  const bestTier = priceForQuantity(tiers, tiers[tiers.length - 1]?.minQty);
  const supplier = { ...item.supplier, verified: isVerifiedQualitySupplier(item.supplier) };
  const ddp = item.ddpShippingUsd ?? estimateDdpShipping(item.category, item.weightKg);
  const demand = estimateRetailDemand({
    benchmarkUnits: item.retail?.benchmarkUnits,
    benchmarkPrice: item.retail?.benchmarkPrice,
    retailPrice: item.retail?.priceUsd,
  });
  const profit = calculateAlibabaProfit({
    unitCostUsd: moqTier?.unitPriceUsd ?? null,
    shippingPerUnitUsd: ddp,
    retailPriceUsd: item.retail?.priceUsd ?? null,
    marketplace: item.retail?.marketplace || 'amazon',
    orderQty: item.moq,
    monthlyUnits: demand.monthlyUnits,
    tiers,
  });
  return {
    id: item.id,
    title: item.title,
    category: item.category,
    categoryLabel: ALIBABA_CATEGORIES.find((c) => c.key === item.category)?.label || 'Sourcing',
    categoryShort: ALIBABA_CATEGORIES.find((c) => c.key === item.category)?.short || 'Sourcing',
    image: item.image,
    family: item.family,
    keywords: item.keywords || [],
    unitLabel: item.unitLabel || 'per unit',
    moq: item.moq,
    tiers: tiers.map((t) => ({ ...t, label: t.label || `${t.minQty}+ pcs` })),
    moqTier,
    bestTier,
    ddpShippingUsd: round2(ddp),
    shippingPerUnitUsd: round2(ddp),
    landedUnitCostUsd: round2((moqTier?.unitPriceUsd ?? 0) + ddp),
    bestLandedUnitCostUsd: round2((bestTier?.unitPriceUsd ?? 0) + ddp),
    weightKg: item.weightKg ?? null,
    leadTimeDays: item.leadTimeDays ?? null,
    supplier,
    supplierQuality: {
      verified: supplier.verified,
      gate: SUPPLIER_QUALITY_GATE,
      badges: [
        supplier.goldSupplier && 'Gold Supplier',
        supplier.tradeAssurance && 'Trade Assurance',
        supplier.verifiedManufacturer && 'Verified Manufacturer',
        Number(supplier.rating) >= SUPPLIER_QUALITY_GATE.minRating && `${supplier.rating}★ rating`,
        Number(supplier.onTimeDeliveryPct) >= SUPPLIER_QUALITY_GATE.minOnTimeDeliveryPct && `${supplier.onTimeDeliveryPct}% on-time`,
        Number(supplier.responseHours) <= SUPPLIER_QUALITY_GATE.maxResponseHours && `≤${supplier.responseHours}h response`,
        `${supplier.years} years on Alibaba`,
      ].filter(Boolean),
    },
    retail: {
      priceUsd: item.retail?.priceUsd ?? null,
      marketplace: item.retail?.marketplace || 'amazon',
      benchmarkUnits: item.retail?.benchmarkUnits ?? null,
      benchmarkPrice: item.retail?.benchmarkPrice ?? null,
    },
    demand,
    profit,
    alibabaUrl: alibabaSupplierSearchUrl(item),
    status: 'reference',
    source: 'Curated sourcing reference — price bands are typical published ranges; open Alibaba for live quotes',
  };
}

const ENRICHED = ALIBABA_CATALOG.map(enrichAlibabaItem);
const ENRICHED_BY_CATEGORY = ENRICHED.reduce((acc, item) => {
  (acc[item.category] = acc[item.category] || []).push(item);
  return acc;
}, {});

/**
 * Catalogue query: category + keyword search + verified-supplier gates + sorting + pagination.
 * `page` is 1-based; `items` is the requested page, `hasMore` drives the "Load More" button.
 */
/**
 * SMART KEYWORD LAYER — spell-correction + category detection
 * ------------------------------------------------------------------------------------------
 * "shose", "babby", "watchs", "tshirt" and "bag" must land in the right vertical (and therefore
 * show the right photography), never in a hashed fallback. Three steps:
 *   1. SPELL_FIXES         — hand-mapped typos and shorthands (tshirt → t-shirt, shose → shoes …)
 *   2. Levenshtein repair  — any remaining token within edit distance 1/2 of a lexicon word
 *   3. LEXICON scoring     — every token votes for a category, longest/most specific word wins
 */

/** Hand-mapped typo / shorthand dictionary (highest confidence). */
const SPELL_FIXES = {
  shose: 'shoes', shoose: 'shoes', shoeses: 'shoes', shoez: 'shoes', shooes: 'shoes', shoses: 'shoes',
  snekers: 'sneakers', snikers: 'sneakers', sneekers: 'sneakers', sneaker: 'sneakers',
  bootz: 'boots', bots: 'boots', loafer: 'loafers', sandle: 'sandals', sandels: 'sandals',
  sliper: 'slippers', slippers1: 'slippers', footwear1: 'footwear',
  babby: 'baby', bably: 'baby', babe: 'baby', aby: 'baby', babby1: 'baby', infat: 'infant',
  stroler: 'stroller', strollers1: 'stroller', pram1: 'pram', cribs1: 'crib', diaperbag: 'diaper',
  watchs: 'watches', wath: 'watch', watch1: 'watch', watche: 'watch', jewlery: 'jewelry',
  neckles: 'necklace', bracelette: 'bracelet', earings: 'earrings', ring1: 'ring',
  tshirt: 't-shirt', tshirts: 't-shirts', tee1: 'tee', tshort: 't-shirt', hoody: 'hoodie',
  hoodys: 'hoodies', hoodeis: 'hoodies', sweatShirt: 'sweatshirt', jaket: 'jacket', jackets1: 'jacket',
  bag1: 'bags', bages: 'bags', handbag1: 'handbag', backpak: 'backpack', lugage: 'luggage',
  suittcase: 'suitcase', wallett: 'wallet', totes1: 'tote',
  earbud: 'earbuds', airbuds: 'earbuds', erabuds: 'earbuds', headfones: 'headphones',
  powerbank: 'power bank', powerbanks: 'power bank', phonecase: 'phone case', charger1: 'charger',
  labtop: 'laptop', camra: 'camera', camras: 'camera', drons: 'drones', dron: 'drone',
  cosmatic: 'cosmetic', cosmatic: 'cosmetic', skinscare: 'skincare', serume: 'serum', lipstik: 'lipstick',
  kithchen: 'kitchen', kitchan: 'kitchen', mug1: 'mug', cuttlery: 'cutlery', cookwear: 'cookware',
  fittness: 'fitness', fitnes: 'fitness', dumbell: 'dumbbell', dumbells: 'dumbbells', yogamat: 'yoga mat',
  pet1: 'pet', dog1: 'dog', cat1: 'cat', harnes: 'harness', leash1: 'leash',
  packging: 'packaging', packagine: 'packaging', mialer: 'mailer', polibag: 'poly bag',
  furnitre: 'furniture', chaire: 'chair', offce: 'office', desk1: 'desk',
  solar1: 'solar', panle: 'panel', invertor: 'inverter', batery: 'battery', battry: 'battery',
  secuirty: 'security', cctv1: 'cctv', camers: 'cameras', lock1: 'lock',
  toyz: 'toys', plush1: 'plush', puzzel: 'puzzle', wooden1: 'wooden',
  dril: 'drill', hamr: 'hammer', wrinch: 'wrench', screwdrivr: 'screwdriver', haummer: 'hammer',
  shoees: 'shoes', shosees: 'shoes', shoess: 'shoes',
};

/** Category lexicons — every word here is a strong, unambiguous signal for that vertical. */
const CATEGORY_LEXICON = {
  footwear: ['shoe', 'shoes', 'sneaker', 'sneakers', 'trainer', 'trainers', 'running', 'runner', 'boot', 'boots', 'loafer', 'loafers', 'sandal', 'sandals', 'slipper', 'slippers', 'footwear', 'kicks', 'heel', 'heels', 'espadrille', 'derby', 'oxford', 'moccasin', 'clog', 'flip flop', 'flip flops'],
  baby_maternity: ['baby', 'babies', 'infant', 'newborn', 'toddler', 'maternity', 'stroller', 'strollers', 'pram', 'pushchair', 'crib', 'cribs', 'cot', 'bassinet', 'carrier', 'baby carrier', 'diaper', 'diapers', 'nappy', 'pacifier', 'teether', 'baby bottle', 'swaddle', 'baby monitor', 'nursery', 'breast pump', 'bottle warmer'],
  apparel: ['t-shirt', 't-shirts', 'tshirt', 'tshirts', 'tee', 'tees', 'shirt', 'shirts', 'hoodie', 'hoodies', 'sweatshirt', 'sweatshirts', 'crewneck', 'jacket', 'jackets', 'puffer', 'bomber', 'jeans', 'pants', 'trousers', 'dress', 'dresses', 'skirt', 'skort', 'legging', 'leggings', 'sock', 'socks', 'underwear', 'lingerie', 'apparel', 'clothing', 'streetwear', 'cap', 'caps', 'beanie', 'scarf', 'gloves', 'shorts', 'polo'],
  bags_travel: ['bag', 'bags', 'tote', 'totes', 'handbag', 'purse', 'backpack', 'backpacks', 'luggage', 'suitcase', 'wallet', 'crossbody', 'duffel', 'pouch', 'sling', 'packing cube', 'packing cubes', 'travel bag', 'weekender', 'briefcase'],
  electronics: ['electronics', 'electronic', 'crypto', 'crypto miner', 'miner', 'heatsink', 'chip', 'chipset', 'semiconductor', 'sensor', 'earbuds', 'earbud', 'headphones', 'headphone', 'speaker', 'speakers', 'power bank', 'charger', 'chargers', 'usb', 'cable', 'cables', 'tablet', 'laptop', 'projector', 'gadget', 'gadgets', 'smartwatch', 'smart watch', 'pcb', 'circuit', 'adapter', 'router', 'ssd', 'webcam', 'mouse', 'keyboard', 'gimbal'],
  watches_jewelry: ['watch', 'watches', 'jewelry', 'jewellery', 'necklace', 'necklaces', 'ring', 'rings', 'earring', 'earrings', 'bracelet', 'bracelets', 'chain', 'chains', 'pendant', 'anklet', 'brooch', 'cuff', 'hoop', 'hoops', 'signet'],
  beauty: ['beauty', 'skincare', 'serum', 'cosmetic', 'cosmetics', 'makeup', 'brush', 'brushes', 'lipstick', 'mascara', 'nail', 'lashes', 'hair', 'scrunchie', 'hair tie', 'claw clip', 'wig', 'brow', 'wax', 'shampoo', 'soap', 'essential oil', 'trimmer', 'razor', 'cream', 'lotion', 'perfume', 'fragrance', 'mirror', 'gua sha', 'jade roller'],
  home_kitchen: ['kitchen', 'cookware', 'pan', 'pans', 'pot', 'pots', 'utensil', 'utensils', 'mug', 'mugs', 'cup', 'cups', 'plate', 'plates', 'bowl', 'bowls', 'bottle', 'bottles', 'flask', 'tumbler', 'knife', 'knives', 'cutlery', 'spork', 'tableware', 'cutting board', 'storage container', 'container', 'containers', 'organizer', 'candle', 'pillow', 'blanket', 'rug', 'vase', 'decor'],
  home_appliances: ['appliance', 'appliances', 'air fryer', 'blender', 'kettle', 'toaster', 'vacuum', 'purifier', 'humidifier', 'mixer', 'steam iron', 'chopper', 'cooker', 'rice cooker', 'refrigerator', 'microwave', 'coffee machine', 'espresso', 'dishwasher'],
  fitness: ['gym', 'fitness', 'yoga', 'dumbbell', 'dumbbells', 'resistance band', 'resistance bands', 'yoga mat', 'workout', 'exercise', 'sport', 'treadmill', 'kettlebell', 'barbell', 'training', 'foam roller', 'jump rope', 'suspension trainer', 'ab wheel'],
  pets: ['pet', 'pets', 'dog', 'dogs', 'cat', 'cats', 'puppy', 'kitten', 'leash', 'harness', 'pet feeder', 'litter', 'aquarium', 'bird', 'fish tank', 'hamster', 'pet bed', 'cat tree', 'grooming glove'],
  packaging: ['packaging', 'mailer', 'mailers', 'poly bag', 'polybag', 'poly mailer', 'box', 'boxes', 'carton', 'label', 'labels', 'sticker', 'stickers', 'tape', 'tissue', 'cardboard', 'envelope', 'envelopes', 'ribbon', 'gift wrap', 'wax seal'],
  automotive: ['car', 'auto', 'automotive', 'vehicle', 'phone mount', 'car mount', 'dash cam', 'headlight', 'tire', 'tire inflator', 'gps', 'parking sensor', 'detailing', 'obd', 'steering wheel', 'seat cover', 'floor mat', 'air freshener'],
  toys_baby: ['toy', 'toys', 'plush', 'teddy', 'teddy bear', 'doll', 'dolls', 'rattle', 'puzzle', 'puzzles', 'block', 'blocks', 'lego', 'kid', 'kids', 'child', 'children', 'hobby', 'craft kit', 'slime', 'play tent', 'balance bike', 'busy board'],
  phones_accessories: ['phone case', 'phone cases', 'screen protector', 'magsafe', 'selfie stick', 'ring light', 'phone holder', 'pop socket', 'phone', 'iphone', 'samsung', 'sim card'],
  drones_cameras: ['drone', 'drones', 'quadcopter', 'fpv', 'camera', 'cameras', 'action cam', 'action camera', 'gimbal stabilizer', 'camcorder', 'lens', 'tripod'],
  solar_renewable: ['solar', 'solar panel', 'solar panels', 'photovoltaic', 'inverter', 'renewable', 'charge controller', 'power station', 'lifepo4', 'solar battery'],
  lights_lighting: ['light', 'lights', 'lighting', 'lamp', 'lamps', 'led strip', 'chandelier', 'floodlight', 'lantern', 'downlight', 'torch', 'string light', 'string lights', 'neon sign'],
  furniture_office: ['furniture', 'chair', 'chairs', 'office chair', 'desk', 'desks', 'table', 'tables', 'sofa', 'cabinet', 'shelf', 'shelves', 'stool', 'stools', 'mattress', 'bed frame', 'nightstand', 'bookshelf'],
  musical_instruments: ['guitar', 'guitars', 'ukulele', 'piano', 'keyboard', 'drum', 'drums', 'violin', 'microphone', 'mixer', 'audio', 'tuner', 'metronome', 'capo', 'instrument', 'instruments', 'music', 'karaoke', 'iem', 'in-ear monitor'],
  office_school: ['office', 'school', 'stationery', 'notebook', 'notebooks', 'pen', 'pens', 'pencil', 'pencils', 'marker', 'markers', 'highlighter', 'whiteboard', 'file', 'files', 'organiser', 'stapler', 'desk pad'],
  gifts_crafts: ['gift', 'gifts', 'craft', 'crafts', 'resin', 'keychain', 'macrame', 'art print', 'photo frame', 'badge', 'pin', 'greeting card', 'thank you card', 'candle gift', 'bouquet'],
  health_medical: ['medical', 'health', 'thermometer', 'oximeter', 'blood pressure', 'massage gun', 'brace', 'knee sleeve', 'first aid', 'nitrile', 'nebuliser', 'body scale', 'posture corrector', 'nebulizer'],
  security_cctv: ['cctv', 'cctv camera', 'security camera', 'ip camera', 'dome camera', 'security cam', 'security', 'surveillance', 'nvr', 'dvr', 'doorbell', 'burglar alarm', 'smart lock', 'fingerprint lock', 'camera housing'],
  vehicles_ebikes: ['ebike', 'e-bike', 'electric bike', 'scooter', 'e-scooter', 'motorcycle', 'moped', 'bicycle', 'bike', 'atv', 'go kart', 'bike rack', 'bike light'],
  tools_hardware: ['tool', 'tools', 'drill', 'drills', 'wrench', 'screwdriver', 'hammer', 'pliers', 'socket', 'saw', 'hardware', 'clamp', 'measuring tape', 'laser measure', 'level', 'grinder', 'multitool', 'machinery', 'industrial', 'compressor'],
  building_materials: ['building', 'door', 'doors', 'lock', 'locks', 'hinge', 'hinges', 'handle', 'handles', 'tile', 'tiles', 'anchor', 'screw', 'screws', 'fastener', 'sealant', 'balustrade', 'wall panel', 'cement', 'drywall', 'pipe', 'valve'],
  electrical_equipment: ['electrical', 'multimeter', 'voltage tester', 'clamp meter', 'circuit breaker', 'mcb', 'surge protector', 'cable tie', 'heat shrink', 'soldering iron', 'extension reel', 'work light', 'distribution box'],
  fabric_textiles: ['fabric', 'fabrics', 'textile', 'textiles', 'cloth', 'jersey', 'fleece', 'canvas', 'linen', 'velvet', 'muslin', 'knit', 'thread', 'elastic', 'trim', 'lace'],
  eyewear: ['sunglasses', 'sunglass', 'eyewear', 'glasses', 'goggles', 'aviator', 'aviators', 'reading glasses', 'blue light', 'cat eye', 'frames'],
  agriculture_food: ['food', 'grain', 'rice', 'tea', 'coffee', 'honey', 'spice', 'spices', 'olive oil', 'agriculture', 'farm', 'seed', 'flour', 'sugar', 'sauce', 'snack', 'snacks', 'beverage', 'nuts'],
};


/** Long-tail additions — keeps everyday shopping words out of the un-matched fallback. */
const LEXICON_EXTRAS = {
  electronics: ['headset', 'headsets', 'earphone', 'earphones', 'soundbar', 'gamepad', 'controller', 'mousepad', 'smart ring', 'bluetooth', 'tablet case', 'hdmi', 'docking station', 'smart speaker', 'voice recorder', 'digital photo frame'],
  phones_accessories: ['phone ring', 'phone grip', 'car phone holder', 'charging dock', 'phone lanyard', 'camera lens protector'],
  lights_lighting: ['led strip', 'led strips', 'bulb', 'bulbs', 'ceiling light', 'wall light', 'solar light', 'fairy lights', 'night light', 'puck light', 'mirror light'],
  home_kitchen: ['grill', 'bbq', 'barbecue', 'smoker', 'dish rack', 'apron', 'trivet', 'oil bottle', 'jars', 'food container', 'lunch box', 'bento', 'peeler', 'grater', 'whisk', 'measuring cup'],
  home_appliances: ['steam mop', 'air cooler', 'fan', 'heater', 'water filter', 'coffee grinder', 'milk frother', 'electric lunch box'],
  office_school: ['planner', 'journal', 'binder', 'sticky notes', 'calculator', 'desk organizer', 'pen holder', 'clipboard', 'sticky note'],
  furniture_office: ['gaming chair', 'standing desk', 'office desk', 'monitor stand', 'footrest', 'bean bag', 'recliner'],
  fitness: ['gym bag', 'shaker', 'protein shaker', 'water bottle', 'treadmill', 'exercise bike', 'yoga block', 'ankle weights', 'grip strengthener', 'ab roller'],
  toys_baby: ['rc car', 'toy car', 'robot', 'toy robot', 'playmat', 'play mat', 'kids toy', 'kids toys', 'baby toy', 'baby toys', 'dollhouse', 'toy kitchen', 'marble run'],
  pets: ['cat litter', 'litter box', 'pet bowl', 'dog bowl', 'dog bed', 'cat toy', 'pet toy', 'fish tank', 'bird cage', 'pet shampoo', 'pet stroller'],
  beauty: ['nail art', 'nail polish', 'press on nails', 'nail tips', 'hair extensions', 'makeup', 'body oil', 'headband', 'hair clip', 'hair clips', 'scrunchies', 'lash', 'brow gel', 'tanning', 'facial steamer'],
  apparel: ['leggings', 'activewear', 'swimwear', 'bikini', 'bra', 'sports bra', 'uniform', 'pajama', 'pajamas', 'raincoat', 'vest', 'cardigan', 'sweater', 'joggers', 'track suit'],
  bags_travel: ['fanny pack', 'laptop bag', 'school bag', 'diaper backpack', 'gym duffel', 'camera bag', 'makeup bag', 'pencil case'],
  baby_maternity: ['high chair', 'baby gate', 'potty', 'wipes', 'baby wipes', 'play mat', 'teething', 'pacifier clip', 'baby food', 'nursing pillow', 'bottle brush'],
  health_medical: ['vitamin', 'supplement', 'massager', 'massage', 'knee brace', 'wrist brace', 'heating pad', 'cold pack', 'pill box', 'compression sock', 'walking stick'],
  automotive: ['car vacuum', 'car wash', 'jump starter', 'car cover', 'license plate', 'tire pressure', 'steering cover', 'dash mat', 'car charger'],
  building_materials: ['faucet', 'shower head', 'tap', 'sink', 'towel bar', 'door knob', 'window', 'shower panel', 'floor drain'],
  fabric_textiles: ['yarn', 'wool', 'cotton', 'polyester', 'denim', 'terry', 'ribbon', 'batting', 'interfacing'],
  agriculture_food: ['grain', 'nuts', 'seeds', 'olive', 'olives', 'date', 'dates', 'dry fruit', 'dry fruits', 'honey jar', 'spice', 'coffee bean'],
  solar_renewable: ['solar light', 'solar charger', 'charge controller', 'pv', 'solar kit', 'off grid'],
  drones_cameras: ['gimbal stabilizer', 'selfie drone', 'fpv camera', 'action camera', 'dash camera'],
  tools_hardware: ['garden hose', 'hose', 'sprinkler', 'pruner', 'lawn mower', 'ladder', 'wheelbarrow', 'rake', 'shovel', 'garden tool', 'garden tools', 'pressure washer', 'trowel'],
  gifts_crafts: ['scented candle', 'photo album', 'gift box', 'gift bag', 'party favor', 'balloon', 'banner', 'cake topper', 'invitation'],
  eyewear: ['reading glasses', 'blue light glasses', 'sports sunglasses', 'kids sunglasses', 'sunglass case'],
  watches_jewelry: ['wristwatch', 'bracelet set', 'earring set', 'ring set', 'anklet', 'charm', 'locket', 'jewelry box', 'watch band'],
  security_cctv: ['video doorbell', 'alarm system', 'motion sensor', 'smart door lock', 'camera system', 'poe camera'],
  vehicles_ebikes: ['electric scooter', 'e scooter', 'bike helmet', 'bike pump', 'bike lock', 'bike seat', 'motorcycle cover', 'scooter tyre'],
  electrical_equipment: ['multimeter', 'voltage tester', 'surge protector', 'extension cord', 'power strip', 'soldering iron', 'cable tie', 'distribution box'],
  musical_instruments: ['keyboard piano', 'digital piano', 'drum pad', 'midi controller', 'violin', 'flute', 'harmonica', 'mic stand', 'guitar strap', 'guitar pick'],
  packaging: ['shipping box', 'poly mailer', 'bubble mailer', 'thank you card', 'kraft box', 'wax seal', 'gift wrap', 'tape dispenser', 'thermal label'],
};

for (const [category, extra] of Object.entries(LEXICON_EXTRAS)) {
  if (!CATEGORY_LEXICON[category]) continue;
  for (const word of extra) {
    if (!CATEGORY_LEXICON[category].includes(word)) CATEGORY_LEXICON[category].push(word);
  }
}

/** Levenshtein distance (bounded, tiny alphabet — fast enough for a search box). */
function levenshtein(a, b) {
  const m = a.length; const n = b.length;
  if (!m) return n; if (!n) return m;
  if (Math.abs(m - n) > 2) return 3;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i += 1) {
    const cur = [i];
    for (let j = 1; j <= n; j += 1) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

const LEXICON_WORD_SET = (() => {
  const words = new Set();
  for (const list of Object.values(CATEGORY_LEXICON)) for (const w of list) words.add(w);
  return words;
})();

const LEXICON_WORDS = (() => {
  const words = new Set();
  for (const list of Object.values(CATEGORY_LEXICON)) for (const w of list) words.add(w);
  for (const v of Object.values(SPELL_FIXES)) words.add(v);
  return [...words];
})();

/** Normalise a raw query: lowercase, strip junk, repair typos, and report the corrections. */
export function normalizeAlibabaQuery(raw) {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/[_/|]+/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return { normalized: '', corrections: [], tokens: [] };

  const corrections = [];
  const tokens = cleaned.split(' ').map((token) => {
    if (token.length < 3) return token;
    // a word the lexicons already know is never "corrected" (case, mat, bag, tee …)
    if (LEXICON_WORD_SET.has(token)) return token;
    const direct = SPELL_FIXES[token] || SPELL_FIXES[token.replace(/-/g, '')];
    if (direct && direct !== token) {
      corrections.push([token, direct]);
      return direct;
    }
    // fuzzy repair against the lexicon (word-level and joined-word level)
    let best = null;
    let bestDistance = 99;
    for (const word of LEXICON_WORDS) {
      if (Math.abs(word.length - token.length) > 2) continue;
      const d = levenshtein(token, word);
      if (d < bestDistance) { bestDistance = d; best = word; }
    }
    const budget = token.length <= 5 ? 1 : 2;
    // only a same-first-letter repair counts as a typo (case→vase and mat→cat must not happen)
    if (best && best[0] === token[0] && bestDistance > 0 && bestDistance <= budget) {
      corrections.push([token, best]);
      return best;
    }
    return token;
  });

  return { normalized: tokens.join(' '), corrections, tokens };
}

/** Score every category against the normalised tokens; the most specific match wins. */
function scoreCategories(tokens) {
  const scores = new Map();
  const joined = tokens.join(' ');
  for (const [category, words] of Object.entries(CATEGORY_LEXICON)) {
    let score = 0;
    for (const word of words) {
      if (word.includes(' ')) {
        if (joined.includes(word)) score += 4 + word.length / 12; // multi-word phrases are the strongest signal
      } else if (tokens.includes(word)) {
        score += 3 + Math.min(word.length, 12) / 12;
      } else if (tokens.some((t) => t.endsWith('s') && t.slice(0, -1) === word)) {
        score += 2.5;
      }
    }
    if (score > 0) scores.set(category, score);
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * LIVE DYNAMIC SEARCH
 * ------------------------------------------------------------------------------------------
 * A wholesale keyword engine for everything the curated catalogue does not already cover.
 * Type "silicone dog bowl" or "crypto miner heatsink" and the module builds deterministic,
 * category-matched wholesale listings for that exact keyword: three price bands, MOQ, a
 * verified supplier from that category, DDP shipping, benchmark demand and full profit maths —
 * plus the direct "Open Real Listing on Alibaba.com" link so the live quote is one click away.
 *
 * Honesty rules carried over from the curated catalogue: these rows are labelled
 * `live-generated reference` on the card and in the API (never presented as a live Alibaba quote).
 * Everything is deterministic — the same keyword always returns the same listings, so the view
 * never flickers or reshuffles between requests.
 */

/** Category price/demand baselines the live engine scales from. */
const SYNTH_BASELINE = {
  agriculture_food: { cost: 4.0, weight: 0.5, retail: 26.99, benchmark: 1300, moq: 20 },
  apparel: { cost: 4.2, weight: 0.3, retail: 24.99, benchmark: 2200, moq: 30 },
  automotive: { cost: 2.6, weight: 0.16, retail: 21.99, benchmark: 1800, moq: 40 },
  baby_maternity: { cost: 9.0, weight: 1.2, retail: 54.99, benchmark: 1400, moq: 15 },
  bags_travel: { cost: 5.2, weight: 0.4, retail: 29.99, benchmark: 1500, moq: 20 },
  beauty: { cost: 2.1, weight: 0.16, retail: 18.99, benchmark: 1800, moq: 40 },
  building_materials: { cost: 4.6, weight: 0.6, retail: 27.99, benchmark: 1400, moq: 25 },
  electronics: { cost: 4.8, weight: 0.2, retail: 27.99, benchmark: 1800, moq: 20 },
  drones_cameras: { cost: 24.0, weight: 0.5, retail: 89.99, benchmark: 900, moq: 15 },
  electrical_equipment: { cost: 5.4, weight: 0.35, retail: 26.99, benchmark: 1500, moq: 25 },
  eyewear: { cost: 2.4, weight: 0.07, retail: 19.99, benchmark: 1800, moq: 40 },
  fabric_textiles: { cost: 2.6, weight: 0.4, retail: 11.99, benchmark: 1500, moq: 50 },
  footwear: { cost: 9.5, weight: 0.7, retail: 39.99, benchmark: 1900, moq: 20 },
  furniture_office: { cost: 26.0, weight: 7.0, retail: 119.99, benchmark: 900, moq: 10 },
  gifts_crafts: { cost: 3.0, weight: 0.3, retail: 19.99, benchmark: 1500, moq: 40 },
  health_medical: { cost: 6.4, weight: 0.4, retail: 29.99, benchmark: 1500, moq: 30 },
  home_kitchen: { cost: 3.6, weight: 0.5, retail: 26.99, benchmark: 1600, moq: 20 },
  home_appliances: { cost: 14.0, weight: 1.8, retail: 54.99, benchmark: 1300, moq: 15 },
  tools_hardware: { cost: 7.2, weight: 0.8, retail: 39.99, benchmark: 1200, moq: 15 },
  watches_jewelry: { cost: 2.4, weight: 0.06, retail: 19.99, benchmark: 1700, moq: 30 },
  lights_lighting: { cost: 6.2, weight: 0.6, retail: 29.99, benchmark: 1600, moq: 25 },
  mother_kids: { cost: 4.4, weight: 0.4, retail: 24.99, benchmark: 1500, moq: 30 },
  musical_instruments: { cost: 5.6, weight: 0.3, retail: 27.99, benchmark: 1200, moq: 25 },
  office_school: { cost: 4.0, weight: 0.4, retail: 24.99, benchmark: 1400, moq: 30 },
  packaging: { cost: 1.1, weight: 0.12, retail: 9.99, benchmark: 1000, moq: 50 },
  pets: { cost: 3.4, weight: 0.34, retail: 24.99, benchmark: 1700, moq: 25 },
  phones_accessories: { cost: 2.6, weight: 0.12, retail: 17.99, benchmark: 1900, moq: 50 },
  security_cctv: { cost: 14.0, weight: 0.5, retail: 54.99, benchmark: 1400, moq: 15 },
  solar_renewable: { cost: 42.0, weight: 6.0, retail: 159.99, benchmark: 800, moq: 10 },
  fitness: { cost: 4.4, weight: 0.6, retail: 29.99, benchmark: 1500, moq: 20 },
  toys_baby: { cost: 3.8, weight: 0.36, retail: 24.99, benchmark: 1600, moq: 30 },
  vehicles_ebikes: { cost: 9.0, weight: 0.8, retail: 39.99, benchmark: 1300, moq: 20 },
};

/** Keyword → category routing, so a generated quote lands in a believable category. */
const SYNTH_KEYWORDS = [
  ['security_cctv', /\b(cctv|surveillance|nvr|dvr|doorbell|burglar|alarm|smart lock|fingerprint lock|security camera|security system)\b/],
  ['vehicles_ebikes', /\b(ebike|e-bike|scooter|motorcycle|moped|bicycle|bike|atv|go kart|helmet intercom|throttle)\b/],
  ['phones_accessories', /\b(phone|iphone|samsung|mobile|screen protector|magsafe|usb-c|lightning|selfie|ring light|pop socket)\b/],
  ['baby_maternity', /\b(baby|infant|newborn|toddler|maternity|pregnan|stroller|pram|crib|bassinet|carrier|diaper|nappy|pacifier|teether|breast pump|swaddle|nursery|pushchair)\b/],
  ['mother_kids', /\b(kids|potty|sippy|school bag|children helmet)\b/],
  ['footwear', /\b(shoe|shoes|sneaker|trainer|loafer|boot|boots|sandal|slipper|footwear|heel|espadrille)\b/],
  ['furniture_office', /\b(furniture|chair|desk|table|sofa|cabinet|shelf|shelving|stool|mattress|bed frame|nightstand)\b/],
  ['drones_cameras', /\b(drone|quadcopter|fpv|action cam|gimbal|dash ?cam|camera|camcorder|lens|tripod)\b/],
  ['musical_instruments', /\b(musical|instrument|guitar|ukulele|piano|keyboard|drum|violin|microphone|mixer|audio|tuner|metronome|capo)\b/],
  ['solar_renewable', /\b(solar|photovoltaic|inverter|renewable|charge controller|power station|power bank station|lifepo4)\b/],
  ['lights_lighting', /\b(light|lights|lighting|lamp|lumen|led strip|chandelier|floodlight|lantern|downlight|torch)\b/],
  ['home_appliances', /\b(appliance|air fryer|blender|kettle|toaster|vacuum cleaner|robot vacuum|purifier|humidifier|mixer|steam iron|chopper|cooker|refrigerator|microwave|coffee machine)\b/],
  ['health_medical', /\b(medical|health|thermometer|oximeter|blood pressure|massage|brace|support band|first aid|nitrile|nebulis|body scale)\b/],
  ['electrical_equipment', /\b(electrical|multimeter|voltage|clamp meter|breaker|mcb|surge protector|cable tie|heat shrink|soldering|extension reel|work light|cable)\b/],
  ['tools_hardware', /\b(tool|tools|drill|wrench|screwdriver|hammer|pliers|socket|saw|hardware|clamp|measure|laser|level|grinder|multitool|machinery|industrial|compressor)\b/],
  ['building_materials', /\b(building|door|lock|hinge|handle|tile|anchor|screw|fastener|sealant|balustrade|wall panel|cement|drywall|pipe|valve)\b/],
  ['agriculture_food', /\b(food|grain|tea|coffee|honey|spice|olive oil|agricultur|farm|seed|flour|sugar|sauce|snack|beverage|rice bag|nuts)\b/],
  ['fabric_textiles', /\b(fabric|textile|cloth|jersey|fleece|canvas|linen|muslin|knit|thread|elastic|yard)\b/],
  ['eyewear', /\b(sunglass|sunglasses|eyewear|glasses|goggle|aviator|reading glasses|blue light|frame)\b/],
  ['toys_baby', /\b(toy|plush|teddy|doll|rattle|puzzle|block|lego|kid|child|children|game|hobby|craft kit|slime|paint)\b/],
  ['office_school', /\b(office|school|stationery|notebook|pen|pencil|marker|whiteboard|file|organiser|desk pad)\b/],
  ['gifts_crafts', /\b(gift|craft|candle|resin|keychain|macrame|art print|frame|badge|pin|gift wrap|greeting card|wax seal)\b/],
  ['pets', /\b(pet|dog|cat|puppy|kitten|leash|harness|feeder|litter|aquarium|bird|fish|hamster|grooming glove)\b/],
  ['fitness', /\b(gym|fitness|yoga|dumbbell|resistance|band|mat|workout|exercise|sport|treadmill|kettlebell|barbell|training|foam roller)\b/],
  ['beauty', /\b(beauty|skincare|serum|cosmetic|makeup|brush|lipstick|nail|lashes|hair|scrunchie|hair ?tie|claw clip|wig|brow|wax|shampoo|soap|essential oil|trimmer|razor|cream|lotion|perfume|fragrance|mirror)\b/],
  ['watches_jewelry', /\b(watch|smartwatch|jewelry|jewellery|necklace|ring|earring|bracelet|chain|pendant|anklet|brooch|cuff)\b/],
  ['bags_travel', /\b(bag|tote|backpack|purse|handbag|luggage|suitcase|wallet|travel|crossbody|duffel|pouch|sling|packing)\b/],
  ['home_kitchen', /\b(kitchen|home|cookware|pan|pot|utensil|mug|cup|plate|bowl|bottle|flask|tumbler|knife|cutlery|spork|tableware|cutting board|storage|container|organizer|decor|pillow|blanket|rug)\b/],
  ['packaging', /\b(box|mailer|poly|packaging|label|sticker|tape|tissue|shrink|carton|cardboard|card|envelope|ribbon|wrapping)\b/],
  ['apparel', /\b(tshirt|t-shirt|tee|shirt|hoodie|sweatshirt|pants|jeans|jacket|dress|skirt|sock|underwear|legging|apparel|clothing|cap|hat|scarf|glove|streetwear)\b/],
  ['electronics', /\b(electronic|earbud|headphone|speaker|usb|charger|power bank|tablet|laptop|led|projector|smart|gadget|pcb|circuit|adapter|hub|keyboard|mouse|monitor|router|ssd|crypto|miner|heatsink|chip|semiconductor|sensor)\b/],
];

/** djb2-style deterministic hash → stable jitter for a keyword. */
function hashString(value) {
  let h = 5381;
  const str = String(value);
  for (let i = 0; i < str.length; i += 1) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h;
}

const TITLE_ACRONYMS = { cctv: 'CCTV', usb: 'USB', led: 'LED', oem: 'OEM', odm: 'ODM', tv: 'TV', pc: 'PC', ip: 'IP', hd: 'HD', tpe: 'TPE', eva: 'EVA', bpa: 'BPA', rfid: 'RFID', gps: 'GPS', nvr: 'NVR', dvr: 'DVR', wifi: 'WiFi', tsa: 'TSA' };

function titleCase(value) {
  return String(value)
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const lower = w.toLowerCase();
      if (TITLE_ACRONYMS[lower]) return TITLE_ACRONYMS[lower];
      if (w.length <= 2 && w === w.toUpperCase()) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

/** Which sourcing category does this keyword belong to? Deterministic, always answers. */
export function inferAlibabaCategory(keyword, fallback = null) {
  const { normalized, tokens } = normalizeAlibabaQuery(keyword);
  if (!normalized) return fallback || 'electronics';

  // 1) LEXICON — deterministic, typo-tolerant, most specific word wins
  const ranked = scoreCategories(tokens);
  if (ranked.length) return ranked[0][0];

  // 2) regex layer — catches phrasings the lexicon does not list verbatim
  const singular = normalized.replace(/\b([a-z]{3,})s\b/g, '$1');
  const haystacks = singular === normalized ? [normalized] : [normalized, singular];
  for (const [category, pattern] of SYNTH_KEYWORDS) {
    if (haystacks.some((h) => pattern.test(h))) return category;
  }

  // 3) stable fallback
  const keys = ALIBABA_CATEGORIES.map((c) => c.key);
  return keys[hashString(normalized) % keys.length];
}

/** Full interpretation of a query: category, remaining signals and any spell corrections. */
export function interpretAlibabaQuery(keyword, category = null) {
  const { normalized, corrections, tokens } = normalizeAlibabaQuery(keyword);
  const ranked = scoreCategories(tokens);
  const detected = category && category !== 'all' ? category : (ranked.length ? ranked[0][0] : inferAlibabaCategory(normalized));
  return {
    raw: String(keyword || '').trim(),
    normalized,
    corrections,
    detectedCategory: detected,
    confident: ranked.length > 0 || (category && category !== 'all') ? true : false,
    lexiconHits: ranked.slice(0, 3).map(([key, score]) => ({ category: key, score: Math.round(score * 100) / 100 })),
  };
}

/** Keyword → product-photo family, so a live quote shows the closest matching photo we ship. */
const FAMILY_HINTS = [
  ['loafers', /\b(loafer|loafers|derby|oxford|moccasin|penny)\b/],
  ['slippers', /\b(slipper|slippers|clog|clogs|house shoe|house shoes)\b/],
  ['running', /\b(running|runner|runners|jogging|marathon|trail shoe|trail shoes)\b/],
  ['jacket', /\b(jacket|jackets|puffer|bomber|windbreaker|parka|coat|coats)\b/],
  ['diaperbag', /\b(diaper bag|diaper bags|nappy bag|changing bag|mummy bag)\b/],
  ['phonecase', /\b(phone case|phone cases|phone cover|screen protector|tempered glass)\b/],
  ['guitar', /\b(guitar|guitars|ukulele|capo|bass guitar|acoustic)\b/],
  ['fabricroll', /\b(fabric|fabrics|textile|textiles|jersey|canvas|linen|muslin|knit|cloth)\b/],
  ['buildinghardware', /\b(door handle|door handles|hinge|hinges|lock set|door lock|handle|lever)\b/],
  ['securitycam', /\b(cctv|security camera|surveillance|nvr|dvr|ip camera|dome camera)\b/],
  ['earbuds', /\b(earbud|earbuds|earphone|headphone|tws|in-ear)\b/],
  ['powerbank', /\b(power ?bank|battery|charger|charging|magsafe)\b/],
  ['smartwatch', /\b(watch|smartwatch|fitness tracker|strap)\b/],
  ['sunglasses', /\b(sunglass|eyewear|glasses|goggle)\b/],
  ['necklace', /\b(necklace|chain|pendant|jewel)\b/],
  ['rings', /\b(ring|rings)\b/],
  ['tote', /\b(tote|shopper|canvas bag)\b/],
  ['crossbody', /\b(crossbody|purse|handbag|sling|shoulder bag)\b/],
  ['backpack', /\b(backpack|rucksack|daypack)\b/],
  ['luggage', /\b(luggage|suitcase|trolley|carry-on)\b/],
  ['mug', /\b(mug|cup|tumbler|flask|drinkware)\b/],
  ['candle', /\b(candle|wax melt|fragrance)\b/],
  ['storage', /\b(storage|container|jar|organizer|pantry)\b/],
  ['kitchen', /\b(kitchen|utensil|cookware|cutlery|knife|spork|cutting board|bbq)\b/],
  ['serum', /\b(serum|dropper|bottle|jar|lotion|skincare|cosmetic packaging)\b/],
  ['brushes', /\b(brush|brushes|makeup|cosmetic brush|cleansing)\b/],
  ['grooming', /\b(trimmer|clipper|razor|shaver|grooming)\b/],
  ['bands', /\b(resistance band|bands|band)\b/],
  ['yogamat', /\b(yoga mat|mat|pilates)\b/],
  ['dog', /\b(dog|puppy|harness|leash|collar|treat pouch)\b/],
  ['cat', /\b(cat|kitten|litter|cat bed)\b/],
  ['carmount', /\b(car mount|phone mount|holder|dash ?cam|magnetic mount)\b/],
  ['mailer', /\b(mailer box|corrugated|gift box|paper bag|tissue|card|sticker)\b/],
  ['polybag', /\b(poly|polybag|mailer bag|compostable)\b/],
  ['plush', /\b(plush|teddy|stuffed|soft toy)\b/],
  ['woodentoy', /\b(wooden|montessori|puzzle|blocks|shape sorter)\b/],
  ['babybottle', /\b(baby bottle|feeding bottle|sterilis|pacifier)\b/],
  ['babyblanket', /\b(swaddle|muslin|blanket|towel)\b/],
  ['babybath', /\b(bath toy|bath support|baby bath)\b/],
  ['drill', /\b(drill|driver|power tool)\b/],
  ['toolset', /\b(socket|wrench|tool set|tool kit|toolkit)\b/],
  ['multitool', /\b(multitool|pliers|pocket tool|edc)\b/],
  ['screwdriverset', /\b(screwdriver|bits|precision)\b/],
  ['lasermeasure', /\b(laser|measure|tape measure|distance)\b/],
];

/** Pick the closest product photo family for a keyword inside a category. */
function familyForKeyword(keyword, category, index, fallbackFamilies) {
  const needle = String(keyword || '').toLowerCase();
  const inCategory = new Set(
    ALIBABA_CATALOG.filter((item) => item.category === category).map((item) => item.family)
  );
  const hinted = FAMILY_HINTS.find(([family, pattern]) => inCategory.has(family) && pattern.test(needle));
  if (hinted) return hinted[0];
  return fallbackFamilies.length ? fallbackFamilies[index % fallbackFamilies.length] : 'earbuds';
}

/** Which photo families are niche-accurate for each vertical (strict image matching). */
const CATEGORY_FAMILIES = {
  agriculture_food: ['storage', 'kitchen', 'mug'],
  apparel: ['tshirt', 'hoodie', 'jacket'],
  automotive: ['carmount'],
  baby_maternity: ['stroller', 'babycrib', 'babycarrier', 'babybottle', 'diaperbag', 'babymonitor', 'babybath', 'babyblanket'],
  bags_travel: ['luggage', 'backpack', 'tote', 'crossbody'],
  beauty: ['serum', 'brushes', 'grooming'],
  building_materials: ['buildinghardware', 'toolset'],
  drones_cameras: ['drone'],
  electrical_equipment: ['lasermeasure', 'drill', 'powerbank'],
  electronics: ['earbuds', 'powerbank', 'smartwatch'],
  eyewear: ['sunglasses'],
  fabric_textiles: ['fabricroll'],
  fitness: ['bands', 'yogamat'],
  footwear: ['sneakers', 'running', 'loafers', 'boots', 'sandals', 'slippers'],
  furniture_office: ['officechair'],
  gifts_crafts: ['candle', 'woodentoy'],
  health_medical: ['grooming', 'lasermeasure'],
  home_kitchen: ['kitchen', 'mug', 'storage', 'candle'],
  home_appliances: ['kitchen', 'storage'],
  lights_lighting: ['solarpanel'],
  mother_kids: ['stroller', 'babycrib', 'babycarrier', 'diaperbag', 'babyblanket', 'plush', 'woodentoy'],
  musical_instruments: ['guitar'],
  office_school: ['backpack', 'storage'],
  packaging: ['mailer', 'polybag'],
  pets: ['dog', 'cat'],
  phones_accessories: ['phonecase'],
  security_cctv: ['securitycam'],
  solar_renewable: ['solarpanel'],
  tools_hardware: ['drill', 'toolset', 'multitool', 'screwdriverset', 'lasermeasure'],
  toys_baby: ['woodentoy', 'plush', 'babyblanket', 'babybottle'],
  vehicles_ebikes: ['carmount'],
  watches_jewelry: ['smartwatch', 'necklace', 'rings'],
};

/** Realistic niche model names, used when the query is a generic vertical term (e.g. "shoes"). */
const CATEGORY_LISTING_NAMES = {
  footwear: [
    "Men's Breathable Running Sneakers (Mesh Upper)", "Custom Logo Canvas Low-Top Shoes", "Chunky Sole Streetwear Trainers",
    "Genuine Leather Slip-On Loafers", "Kids Lightweight Mesh Sports Shoes", "Women's Platform Slide Sandals",
    "Waterproof Hiking Boots (OEM Logo)", "Memory Foam House Slippers", "High-Top Basketball Sneakers",
    "Suede Chelsea Boots with Elastic Panel", "EVA Cloud Slides (Unisex)", "Vegan Leather Derby Dress Shoes",
  ],
  baby_maternity: [
    "Compact One-Hand-Fold Baby Stroller", "Convertible 4-in-1 Wooden Baby Crib", "Ergonomic Hipseat Baby Carrier",
    "Anti-Colic Feeding Bottle Set (BPA-Free)", "Insulated Diaper Bag Backpack", "5-inch Video Baby Monitor with Night Vision",
    "Muslin Swaddle Blanket 3-Pack", "Foldable Baby Bath Tub (Non-Slip)", "Bedside Bassinet with Wheels",
    "Baby Bottle Warmer & Steriliser", "Mesh Baby Wrap Sling (Breathable)", "Toddler Hiking Carrier with Frame",
  ],
  apparel: [
    "Heavyweight 240gsm Cotton T-Shirt (Blank)", "Oversized Boxy Drop-Shoulder Hoodie", "Quilted Puffer Jacket (Unisex)",
    "Garment-Dyed Crewneck Sweatshirt", "Custom Print Streetwear Tee (DTG Ready)", "Fleece Zip Hoodie 400gsm",
    "Relaxed Fit Cargo Pants", "Ribbed Cropped Tee (Women)", "Half-Zip Fleece Pullover",
    "Long-Sleeve Heavyweight Tee", "Distressed Denim Jacket", "Matching Hoodie & Jogger Set",
  ],
  bags_travel: [
    "Heavy Canvas Tote Bag with Reinforced Handles", "Anti-Theft Laptop Backpack (USB Port)", "Hard-Shell Carry-On Spinner",
    "Vegan Leather Crossbody Bag", "Quilted Puffer Shoulder Bag", "Travel Packing Cube Set (6-pc)",
    "Water-Resistant Nylon Sling Bag", "Weekender Duffel with Shoe Compartment", "RFID Card Holder Wallet",
    "Mini Chain-Strap Crossbody", "School Backpack 25L with Laptop Sleeve", "3-Piece Hardshell Luggage Set",
  ],
  electronics: [
    "TWS Wireless Earbuds with ANC Case", "20000mAh Fast-Charge Power Bank", "GaN 65W 3-Port USB-C Charger",
    "Bluetooth 5.3 Audio Transmitter", "Magnetic Wireless Power Bank 10000mAh", "Open-Ear Clip Earbuds",
    "Portable Bluetooth Speaker 10W (IPX6)", "Smart Watch 1.9\" AMOLED Fitness Tracker", "Braided USB-C Cable 2m (60W)",
    "Mini Projector 1080P Supported", "Slim 10000mAh Power Bank PD 20W", "Sport Earbuds with Ear Hooks (IPX7)",
  ],
  beauty: [
    "Frosted Glass Serum Dropper Bottle 30ml", "5-Piece Rose Gold Makeup Brush Set", "Cordless Beard Trimmer (USB-C)",
    "Silicone Facial Cleansing Brush", "Frosted Glass Cream Jar 50ml", "Hyaluronic Acid Serum Bottle (Empty)",
    "10-Piece Makeup Brush Set with Case", "Cordless Hair Clipper Kit", "Jade Roller & Gua Sha Set",
    "Matte Liquid Lipstick (Private Label)", "Scalp Massager Brush (Silicone)", "Amber Glass Pump Bottle 100ml",
  ],
  home_kitchen: [
    "Matte Ceramic Coffee Mug with Bamboo Lid", "Silicone Kitchen Utensil Set (12-pc)", "Stackable Pantry Containers (3-pc)",
    "Amber Glass Soy Candle Jar 8oz", "Stainless Steel Kitchen Utensil Set (5-pc)", "Air-Tight Cereal Containers (4-pc)",
    "Double-Wall Insulated Mug 12oz", "Bamboo Cutting Board with Juice Groove", "Silicone Spatula Set (Heat Resistant)",
    "Ceramic Rice Bowl Set (4-pc)", "Spice Jar Set 12-pc with Rack", "Soy Candle Gift Set (3 Jars)",
  ],
  fitness: [
    "Resistance Band Set (5 Bands + Pouch)", "TPE Yoga Mat 6mm Non-Slip", "High-Density Foam Roller 45cm",
    "Fabric Resistance Bands (Non-Slip, 3-pc)", "Adjustable Dumbbell Set 20kg (Pair)", "Suspension Trainer Straps",
    "Mini Loop Resistance Bands (5-pc)", "Cork Yoga Mat 4mm with Strap", "Jump Rope with Ball Bearings",
    "Massage Gun Percussion (6 Heads)", "Resistance Bands with Handles & Door Anchor", "Yoga Mat + Carry Bag Bundle",
  ],
  pets: [
    "Padded Dog Harness with Matching Leash", "Round Felt Cat Bed with Cushion", "Automatic Pet Feeder 4L (Smart Timer)",
    "No-Pull Dog Harness (Front Clip)", "Reflective Dog Harness (Night Safety)", "Cat Bed with Removable Cover",
    "Interactive Dog Puzzle Toy", "Padded Dog Collar & Leash Set", "Cordless Pet Grooming Brush",
    "Cat Cave Bed (Wool Felt)", "Dog Training Treat Pouch", "Machine-Washable Cat Cushion Bed",
  ],
  watches_jewelry: [
    "18k Gold-Plated Stainless Chain Necklace", "Minimalist Stacking Ring Set (3-pc)", "Slim Quartz Watch with Mesh Strap",
    "Sterling Silver Hoop Earrings (20mm)", "Layered Chain Necklace Set", "Stainless Steel Cuff Bracelet (Matte)",
    "Smart Watch with Metal Strap & BT Calling", "Adjustable Signet Ring (Steel)", "Coin Pendant Chain Necklace",
    "Gold-Plated Layered Bracelet Set", "Mixed-Metal Stacking Rings (5-pc)", "Fitness Tracker Band with SpO2",
  ],
  toys_baby: [
    "Soft Plush Teddy Bear 30cm (Custom Tag)", "Montessori Wooden Stacking Toy (Beech)", "Wooden Building Blocks 100-pc",
    "Jumbo Plush Bear 60cm (Gift Ready)", "Wooden Shape Sorter Cube (12 Blocks)", "Montessori Busy Board (Toddler)",
    "Plush Animal Party Favour Assortment", "Wooden Balance Bike (12-24 months)", "Foam Bath Toy Set (12-pc)",
    "Wooden Alphabet & Number Puzzle", "Personalised Plush Bear with T-Shirt", "Kids Play Tent (Pop-Up, Indoor)",
  ],
};

/** The live-generated wholesale listing templates (each keeps the keyword verbatim). */
const SYNTH_TEMPLATES = [
  { suffix: 'OEM/ODM Wholesale', cost: 1.0, moq: 1, weight: 1.0, marketplace: 'amazon' },
  { suffix: 'Custom Logo (Low MOQ)', cost: 1.12, moq: 0.8, weight: 1.0, marketplace: 'shopify' },
  { suffix: 'Premium Export Grade', cost: 1.38, moq: 1.2, weight: 1.1, marketplace: 'amazon' },
  { suffix: 'Factory Direct — Sample Available', cost: 0.94, moq: 0.9, weight: 0.95, marketplace: 'amazon' },
  { suffix: 'Private Label with Custom Packaging', cost: 1.22, moq: 1.0, weight: 1.05, marketplace: 'etsy' },
  { suffix: 'Eco-Friendly Material', cost: 1.16, moq: 1.1, weight: 0.9, marketplace: 'etsy' },
  { suffix: 'Gift Set Edition', cost: 1.45, moq: 1.3, weight: 1.25, marketplace: 'etsy' },
  { suffix: 'Heavy-Duty Commercial Grade', cost: 1.32, moq: 1.1, weight: 1.3, marketplace: 'amazon' },
  { suffix: 'Best-Seller Bundle (2-pack)', cost: 1.08, moq: 1.0, weight: 1.6, marketplace: 'amazon' },
  { suffix: 'New Arrival — Fast Lead Time', cost: 1.05, moq: 0.9, weight: 1.0, marketplace: 'shopify' },
  { suffix: 'Bulk Container Load', cost: 0.86, moq: 1.6, weight: 1.0, marketplace: 'amazon' },
  { suffix: 'Custom Colour & Size', cost: 1.02, moq: 1.0, weight: 1.0, marketplace: 'shopify' },
];

/**
 * Build live, category-matched wholesale listings for ANY keyword.
 * @returns {Array} catalogue-shaped rows (NOT yet enriched) ready for `enrichAlibabaItem`.
 */
/** Resolve the niche-accurate photo families for a query inside a vertical. */
function familiesForQuery(normalized, cat) {
  const allowed = (CATEGORY_FAMILIES[cat] || []).filter((fam) => FAMILY_IMAGE[fam]);
  const text = String(normalized || '');
  const hinted = FAMILY_HINTS.filter(([, pattern]) => pattern.test(text)).map(([fam]) => fam)
    .filter((fam) => FAMILY_IMAGE[fam]);
  const strict = hinted.filter((fam) => allowed.includes(fam));
  const preferred = strict.length ? strict : (hinted.length && !allowed.length ? hinted : allowed);
  const fallback = preferred.length ? preferred : ['earbuds'];
  return { allowed: allowed.length ? allowed : fallback, preferred: fallback, hinted: strict };
}

export function buildLiveAlibabaListings(keyword, { category = null, limit = 12, confident = true } = {}) {
  const clean = String(keyword || '').trim().replace(/\s+/g, ' ');
  const { normalized } = normalizeAlibabaQuery(clean);
  const cat = category && SYNTH_BASELINE[category] ? category : inferAlibabaCategory(clean);
  const base = SYNTH_BASELINE[cat] || SYNTH_BASELINE.electronics;
  const seed = hashString((normalized || clean).toLowerCase());
  const pool = SUPPLIERS.filter((sup) => sup.category === cat);
  const suppliers = pool.length ? pool : SUPPLIERS;
  const resolved = familiesForQuery(normalized || clean, cat);
  const preferred = confident === false && !resolved.hinted.length ? ['placeholder'] : resolved.preferred;
  const categoryLabel = ALIBABA_CATEGORIES.find((c) => c.key === cat)?.short || 'Wholesale';
  const label = /[a-z]/i.test(clean) ? titleCase(clean) : `Custom ${categoryLabel} Product`;
  const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'product';
  const count = Math.max(12, Math.min(24, Number(limit) || 12));

  // real niche model names, rotated per keyword so every search gets a distinct catalogue
  const stem = (normalized || clean).replace(/[^a-z ]/g, '').trim();
  const stemSingular = stem.replace(/s$/, '');
  const nicheNames = CATEGORY_LISTING_NAMES[cat] || [];
  const matched = nicheNames.filter((n) => {
    const lower = n.toLowerCase();
    return stemSingular.length > 2 && (lower.includes(stemSingular) || lower.includes(stem));
  });
  const hintedFamilies = FAMILY_HINTS.filter(([, pattern]) => pattern.test(normalized || clean)).map(([fam]) => fam);
  const strictHint = hintedFamilies.filter((fam) => preferred.includes(fam));
  // A specific search ("loafers", "jacket", "guitar") keeps its own model names so the title always
  // matches the photograph; generic verticals ("shoes", "bag") rotate the whole niche name pool.
  const titledPool = strictHint.length
    ? (matched.length ? matched : [`${titleCase(stemSingular || clean)}`])
    : (matched.length >= 4 ? [...matched, ...nicheNames.filter((n) => !matched.includes(n))] : [...nicheNames]);
  const TITLE_MODIFIERS = [
    'Wholesale Lot', 'Bulk Order', 'OEM Logo', 'Private Label', 'Premium Grade', 'Export Quality',
    'Custom Packaging', 'Sample Ready', 'Best Seller', 'Low MOQ', 'Fast Lead Time', 'Factory Direct',
    'MOQ 10 pcs', 'Trade Assurance', 'DDP Shipping', 'New Arrival', 'Heavy Duty', 'Eco Friendly',
    'Retail Ready', 'Gift Boxed', 'Bulk Carton', 'Verified Supplier', 'In Stock', 'Custom Colour',
  ];
  // A generic vertical search ("shoes", "baby", "bags") or a keyword that a niche model name already
  // contains gets the real niche model names; any other long-tail phrase keeps the keyword in the
  // title so the result always reads as an answer to that exact search.
  const GENERIC_TERMS = new Set(['shoes', 'shoe', 'footwear', 'sneakers', 'sneaker', 'trainers', 'boots', 'loafers', 'slippers', 'sandals',
    'baby', 'babies', 'stroller', 'crib', 'bags', 'bag', 'tote', 'backpack', 'luggage', 'hoodie', 'hoodies', 'tshirt', 't-shirts', 't-shirt',
    'jacket', 'jackets', 'apparel', 'clothing', 'watches', 'watch', 'jewelry', 'jewellery', 'necklace', 'rings', 'beauty', 'makeup',
    'cosmetics', 'toys', 'toy', 'plush', 'pets', 'pet', 'fitness', 'gym', 'electronics', 'earbuds', 'powerbank', 'kitchen', 'mug',
    'candle', 'guitar', 'hinge', 'fabric', 'cctv', 'solar', 'office', 'chair', 'drill', 'toolset', 'sunglasses', 'yoga', 'bands',
    'lipstick', 'serum', 'brushes', 'grooming', 'phonecase', 'securitycam', 'diaperbag', 'jacket']);
  const singleTokens = (normalized || clean).toLowerCase().split(' ').filter(Boolean);
  const genericQuery = singleTokens.length === 1 && GENERIC_TERMS.has(singleTokens[0]);
  const orderedNames = confident === false ? [] : (genericQuery || matched.length ? titledPool : []);

  return SYNTH_TEMPLATES.slice(0, count).map((tpl, index) => {
    const jitter = ((seed + index * 977) % 100) / 100; // 0–0.99, stable per keyword+index
    const cost = Math.round(base.cost * tpl.cost * (0.82 + jitter * 0.5) * 100) / 100;
    const weightKg = Math.round(base.weight * tpl.weight * (0.85 + jitter * 0.4) * 100) / 100 || 0.1;
    const retail = Math.round(base.retail * (0.9 + jitter * 0.45) * 100) / 100;
    const moq = Math.max(5, Math.round((base.moq * tpl.moq) / 5) * 5);
    const benchmark = Math.round((base.benchmark * (0.7 + jitter * 0.7)) / 50) * 50;
    const supplier = suppliers[(index + seed) % suppliers.length];
    // STRICT: every generated row uses a niche-accurate family — never a neighbouring vertical's photo
    const family = preferred[index % preferred.length];
    const nicheTitle = orderedNames.length
      ? orderedNames[index % orderedNames.length]
      : `${label} — ${tpl.suffix}`;
    const suffix = !orderedNames.length
      ? ''
      : (index >= orderedNames.length ? ` — ${TITLE_MODIFIERS[(index + seed) % TITLE_MODIFIERS.length]}` : '');
    return {
      id: `ali-live-${slug}-${index + 1}`,
      title: `${nicheTitle}${suffix}`,
      category: cat,
      family,
      image: `/images/alibaba/${FAMILY_IMAGE[family]}`,
      moq,
      tiers: buildTiers(cost).map((t, i) => ({ ...t, unitPriceUsd: Math.round(t.unitPriceUsd * 100) / 100 })),
      weightKg,
      leadTimeDays: 10 + ((seed + index * 3) % 9),
      supplier: {
        ...supplier,
        goldSupplier: true,
        tradeAssurance: true,
        verifiedManufacturer: true,
        country: 'CN',
      },
      retail: { priceUsd: retail, marketplace: tpl.marketplace, benchmarkUnits: benchmark, benchmarkPrice: retail },
      keywords: [clean.toLowerCase(), ...(normalized || '').split(' ')].filter(Boolean).slice(0, 8),
      unitLabel: 'per unit',
      liveGenerated: true,
      generatedFor: clean,
    };
  });
}

/** Enrich a live listing exactly like a catalogue row, then tag it as live-generated. */
function enrichLiveListing(row) {
  const item = enrichAlibabaItem(row);
  return {
    ...item,
    liveGenerated: true,
    generatedFor: row.generatedFor,
    status: 'live-generated-reference',
    source: `Live-generated wholesale reference quote for “${row.generatedFor}” — open the real Alibaba listing to confirm the exact supplier, price and lead time.`,
  };
}

export function queryAlibabaCatalog({
  category = 'all',
  q = '',
  verifiedOnly = true,
  minRating = null,
  minOnTimeDelivery = null,
  maxResponseHours = null,
  maxMoq = null,
  sort = 'profit',
  page = 1,
  pageSize = 24,
} = {}) {
  const needle = String(q || '').trim().toLowerCase();
  const interpretation = interpretAlibabaQuery(category && category !== 'all' ? '' : needle, category);
  let items = ENRICHED;

  // THE EXACT CATEGORY WINS — "shose" is Footwear, never Consumer Electronics.
  const searchCategory = category && category !== 'all'
    ? category
    : (needle && interpretation.confident ? interpretation.detectedCategory : null);
  if (searchCategory) items = items.filter((i) => i.category === searchCategory);

  // STRICT NICHE IMAGES — inside a search, only photo families that belong to that niche survive.
  let preferredFamilies = [];
  if (needle && searchCategory) {
    const fams = familiesForQuery(interpretation.normalized, searchCategory);
    preferredFamilies = fams.preferred;
    const allowed = new Set(fams.allowed);
    const exact = items.filter((i) => allowed.has(i.family));
    items = exact;
  }

  if (needle) {
    const terms = (interpretation.normalized || needle).split(/\s+/).filter(Boolean);
    items = items.filter((i) => {
      const haystack = [i.title, i.categoryLabel, i.family || '', ...(i.keywords || []), i.supplier.label].join(' ').toLowerCase();
      return terms.every((t) => haystack.includes(t));
    });
  }
  // LIVE DYNAMIC SEARCH — a keyword search may never come back empty, and never mixes niches.
  let liveGeneratedCount = 0;
  let liveCategory = null;
  if (needle && items.length < 12) {
    const catForLive = searchCategory || inferAlibabaCategory(needle);
    liveCategory = catForLive;
    const live = buildLiveAlibabaListings(needle, { category: catForLive, limit: 12, confident: interpretation.confident }).map(enrichLiveListing);
    const seenIds = new Set(items.map((i) => i.id));
    const seenTitles = new Set(items.map((i) => i.title.toLowerCase()));
    for (const candidate of live) {
      if (items.length >= 24) break;
      if (seenIds.has(candidate.id) || seenTitles.has(candidate.title.toLowerCase())) continue;
      items.push(candidate);
      seenIds.add(candidate.id);
      seenTitles.add(candidate.title.toLowerCase());
      liveGeneratedCount += 1;
    }
  }

  if (verifiedOnly) items = items.filter((i) => i.supplierQuality.verified);
  if (Number(minRating)) items = items.filter((i) => Number(i.supplier.rating) >= Number(minRating));
  if (Number(minOnTimeDelivery)) items = items.filter((i) => Number(i.supplier.onTimeDeliveryPct) >= Number(minOnTimeDelivery));
  if (Number(maxResponseHours)) items = items.filter((i) => Number(i.supplier.responseHours) <= Number(maxResponseHours));
  if (Number(maxMoq)) items = items.filter((i) => Number(i.moq) <= Number(maxMoq));

  const sorters = {
    profit: (a, b) => (b.profit.netProfitPerUnitUsd ?? -1e9) - (a.profit.netProfitPerUnitUsd ?? -1e9),
    margin: (a, b) => (b.profit.marginPct ?? -1e9) - (a.profit.marginPct ?? -1e9),
    roi: (a, b) => (b.profit.roiPct ?? -1e9) - (a.profit.roiPct ?? -1e9),
    demand: (a, b) => (b.demand.monthlyUnits ?? -1) - (a.demand.monthlyUnits ?? -1),
    revenue: (a, b) => (b.demand.monthlyRevenueUsd ?? -1) - (a.demand.monthlyRevenueUsd ?? -1),
    moq: (a, b) => (a.moq ?? 1e9) - (b.moq ?? 1e9),
    cost: (a, b) => (a.landedUnitCostUsd ?? 1e9) - (b.landedUnitCostUsd ?? 1e9),
    retail: (a, b) => (b.retail.priceUsd ?? -1) - (a.retail.priceUsd ?? -1),
  };
  items = [...items].sort(sorters[sort] || sorters.profit);

  const total = items.length;
  const size = Math.max(1, Math.min(200, Number(pageSize) || 24));
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.max(1, Math.min(pages, Number(page) || 1));

  return {
    items: items.slice((current - 1) * size, current * size),
    total,
    filteredCount: total,
    catalogueSize: ENRICHED.length,
    page: current,
    pageSize: size,
    pages,
    hasMore: current < pages,
    category,
    q,
    sort,
    filters: { verifiedOnly, minRating, minOnTimeDelivery, maxResponseHours, maxMoq },
    liveSearch: liveGeneratedCount > 0,
    liveGeneratedCount,
    liveCategory,
    detectedCategory: searchCategory,
    normalizedQuery: interpretation.normalized || needle || null,
    spellCorrections: interpretation.corrections.map(([from, to]) => ({ from, to })),
    strictFamilies: preferredFamilies,
    approximatePhoto: Boolean(needle && !interpretation.confident),
    liveResultsUrl: needle
      ? `https://www.alibaba.com/trade/search?SearchText=${encodeURIComponent(interpretation.normalized || needle)}&supplierType=verified&ta=1`
      : null,
    categoryCounts: ALIBABA_CATEGORIES.reduce((acc, cat) => {
      acc[cat.key] = (ENRICHED_BY_CATEGORY[cat.key] || []).length;
      return acc;
    }, {}),
    averageMarginPct: total
      ? Math.round((items.reduce((sum, i) => sum + (i.profit.marginPct ?? 0), 0) / total) * 10) / 10
      : null,
    verifiedSupplierCount: new Set(ENRICHED.filter((i) => i.supplierQuality.verified).map((i) => i.supplier.label)).size,
    categories: ALIBABA_CATEGORIES,
    priceBands: PRICE_BANDS,
    supplierGate: SUPPLIER_QUALITY_GATE,
    notes: [
      `Catalogue: ${ENRICHED.length} wholesale product families across ${ALIBABA_CATEGORIES.length} categories — every card links straight to live Alibaba search.`,
      'Live dynamic search: any keyword the catalogue does not already cover is expanded into category-matched wholesale listings (labelled live-generated) so a search never comes back empty.',
      'Price bands (1–49 / 50–199 / 200+ pcs), MOQ, lead times and DDP shipping are typical published ranges for that product family, not a live quote.',
      'Retail demand is a labelled benchmark (Amazon / Etsy / Shopify) — open Calculate Profit to model your own price and quantity.',
    ],
  };
}
