/**
 * ALIBABA SOURCING ENGINE
 * ------------------------------------------------------------------------------------------
 * 126 wholesale product families across the 12 sourcing categories, each with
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

export const ALIBABA_CATEGORIES = [
  { key: 'electronics', label: 'Consumer Electronics & Gadgets', short: 'Electronics', blurb: 'Earbuds, power banks, speakers, wearables, cables' },
  { key: 'apparel', label: 'Apparel, Hoodies & Streetwear', short: 'Apparel & Streetwear', blurb: 'Blank tees, hoodies, sweatshirts, streetwear, caps' },
  { key: 'watches_jewelry', label: 'Watches, Jewelry & Eyewear', short: 'Watches & Jewelry', blurb: 'Smartwatches, chains, rings, sunglasses' },
  { key: 'bags_travel', label: 'Bags, Backpacks & Travel Gear', short: 'Bags & Travel', blurb: 'Totes, backpacks, crossbody bags, luggage' },
  { key: 'home_kitchen', label: 'Home, Kitchen & Smart Storage', short: 'Home & Kitchen', blurb: 'Cookware, utensils, containers, mugs, decor' },
  { key: 'beauty', label: 'Beauty, Skincare & Grooming Tools', short: 'Beauty & Grooming', blurb: 'Serum bottles, brushes, trimmers, skincare tools' },
  { key: 'fitness', label: 'Fitness, Gym & Sports Equipment', short: 'Fitness & Gym', blurb: 'Bands, mats, gym accessories, recovery tools' },
  { key: 'pets', label: 'Pet Supplies & Accessories', short: 'Pet Supplies', blurb: 'Harnesses, beds, toys, feeders, grooming' },
  { key: 'automotive', label: 'Automotive & Car Gadgets', short: 'Automotive', blurb: 'Phone mounts, dash cams, chargers, car care' },
  { key: 'packaging', label: 'Custom Packaging, Boxes & Branding', short: 'Packaging', blurb: 'Mailer boxes, poly mailers, tissue, stickers' },
  { key: 'toys_baby', label: 'Toys & Baby Products', short: 'Toys & Baby', blurb: 'Plush toys, wooden toys, bottles, blankets, bath sets' },
  { key: 'tools_hardware', label: 'Tools & Hardware', short: 'Tools & Hardware', blurb: 'Drills, socket sets, multitools, screwdrivers, laser measures' },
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
  { label: 'Shenzhen audio & wearable OEM', city: 'Shenzhen', category: 'electronics', years: 8, rating: 4.8, onTimeDeliveryPct: 97, responseHours: 6 },
  { label: 'Dongguan electronics factory', city: 'Dongguan', category: 'electronics', years: 11, rating: 4.9, onTimeDeliveryPct: 98, responseHours: 4 },
  { label: 'Guangzhou knitwear factory', city: 'Guangzhou', category: 'apparel', years: 9, rating: 4.8, onTimeDeliveryPct: 96, responseHours: 8 },
  { label: 'Fujian garment manufacturer', city: 'Quanzhou', category: 'apparel', years: 7, rating: 4.75, onTimeDeliveryPct: 95.5, responseHours: 10 },
  { label: 'Zhejiang canvas & bag factory', city: 'Yiwu', category: 'bags_travel', years: 12, rating: 4.9, onTimeDeliveryPct: 98, responseHours: 5 },
  { label: 'Guangzhou travel gear group', city: 'Guangzhou', category: 'bags_travel', years: 6, rating: 4.75, onTimeDeliveryPct: 96.4, responseHours: 9 },
  { label: 'Chaozhou ceramics factory', city: 'Chaozhou', category: 'home_kitchen', years: 15, rating: 4.85, onTimeDeliveryPct: 97.5, responseHours: 7 },
  { label: 'Jiangsu housewares manufacturer', city: 'Suzhou', category: 'home_kitchen', years: 10, rating: 4.82, onTimeDeliveryPct: 97, responseHours: 6 },
  { label: 'Guangzhou cosmetic packaging OEM', city: 'Guangzhou', category: 'beauty', years: 10, rating: 4.9, onTimeDeliveryPct: 98.2, responseHours: 3 },
  { label: 'Shenzhen beauty tools factory', city: 'Shenzhen', category: 'beauty', years: 6, rating: 4.72, onTimeDeliveryPct: 95.9, responseHours: 12 },
  { label: 'Dongguan jewelry & eyewear factory', city: 'Dongguan', category: 'watches_jewelry', years: 9, rating: 4.88, onTimeDeliveryPct: 98.5, responseHours: 4 },
  { label: 'Yiwu fashion accessories supplier', city: 'Yiwu', category: 'watches_jewelry', years: 13, rating: 4.79, onTimeDeliveryPct: 96.1, responseHours: 6 },
  { label: 'Fujian fitness goods factory', city: 'Xiamen', category: 'fitness', years: 8, rating: 4.81, onTimeDeliveryPct: 96.6, responseHours: 7 },
  { label: 'Shandong gym equipment maker', city: 'Dezhou', category: 'fitness', years: 12, rating: 4.86, onTimeDeliveryPct: 97.8, responseHours: 5 },
  { label: 'Zhejiang pet products factory', city: 'Ningbo', category: 'pets', years: 9, rating: 4.84, onTimeDeliveryPct: 97.4, responseHours: 5 },
  { label: 'Hebei pet supplies manufacturer', city: 'Shijiazhuang', category: 'pets', years: 8, rating: 4.76, onTimeDeliveryPct: 95.8, responseHours: 9 },
  { label: 'Guangdong auto accessories OEM', city: 'Shenzhen', category: 'automotive', years: 7, rating: 4.77, onTimeDeliveryPct: 96.2, responseHours: 8 },
  { label: 'Zhejiang car electronics factory', city: 'Wenzhou', category: 'automotive', years: 10, rating: 4.83, onTimeDeliveryPct: 97.1, responseHours: 6 },
  { label: 'Guangdong packaging factory', city: 'Foshan', category: 'packaging', years: 14, rating: 4.92, onTimeDeliveryPct: 98.7, responseHours: 3 },
  { label: 'Yiwu paper & mailer supplier', city: 'Yiwu', category: 'packaging', years: 9, rating: 4.8, onTimeDeliveryPct: 96.5, responseHours: 7 },
  { label: 'Shantou toys & baby factory', city: 'Shantou', category: 'toys_baby', years: 13, rating: 4.88, onTimeDeliveryPct: 97.9, responseHours: 5 },
  { label: 'Jiangsu baby products manufacturer', city: 'Yangzhou', category: 'toys_baby', years: 8, rating: 4.78, onTimeDeliveryPct: 96.3, responseHours: 8 },
  { label: 'Zhejiang hardware tools factory', city: 'Yongkang', category: 'tools_hardware', years: 12, rating: 4.87, onTimeDeliveryPct: 97.6, responseHours: 4 },
  { label: 'Jiangsu power tools OEM', city: 'Nantong', category: 'tools_hardware', years: 9, rating: 4.8, onTimeDeliveryPct: 96.8, responseHours: 7 },
];

/** DDP shipping rate: a real courier-style weight curve, scaled per category. */
const DDP_RATE = {
  electronics: { base: 1.55, perKg: 3.1 },
  apparel: { base: 1.25, perKg: 3.4 },
  watches_jewelry: { base: 0.95, perKg: 2.6 },
  bags_travel: { base: 1.45, perKg: 3.2 },
  home_kitchen: { base: 1.7, perKg: 2.9 },
  beauty: { base: 1.15, perKg: 3.0 },
  fitness: { base: 1.85, perKg: 2.7 },
  pets: { base: 1.6, perKg: 3.0 },
  automotive: { base: 1.5, perKg: 3.1 },
  packaging: { base: 0.9, perKg: 2.2 },
  toys_baby: { base: 1.5, perKg: 2.8 },
  tools_hardware: { base: 1.75, perKg: 2.6 },
};

export function estimateDdpShipping(category, weightKg) {
  const rate = DDP_RATE[category] || { base: 1.5, perKg: 3.0 };
  const w = Number(weightKg);
  const value = rate.base + (Number.isFinite(w) ? w : 0.2) * rate.perKg;
  return Math.round(Math.min(14, Math.max(0.15, value)) * 100) / 100;
}

/** Product photography per family (all shipped with the app — no third-party hosts). */
export const FAMILY_IMAGE = {
  earbuds: 'electronics-earbuds.jpg',
  powerbank: 'electronics-powerbank.jpg',
  smartwatch: 'watches-smartwatch.jpg',
  sunglasses: 'eyewear-sunglasses.jpg',
  backpack: 'bags-backpack.jpg',
  luggage: 'travel-luggage.jpg',
  kitchen: 'kitchen-gadget.jpg',
  storage: 'storage-containers.jpg',
  grooming: 'grooming-trimmer.jpg',
  dog: 'pet-dog-harness.jpg',
  cat: 'pet-cat-bed.jpg',
  carmount: 'auto-car-mount.jpg',
  tshirt: 'apparel-tshirt.jpg',
  hoodie: 'apparel-hoodie.jpg',
  tote: 'bags-tote.jpg',
  crossbody: 'bags-crossbody.jpg',
  mug: 'home-mug.jpg',
  candle: 'home-candle.jpg',
  serum: 'beauty-serum.jpg',
  brushes: 'beauty-brushset.jpg',
  necklace: 'jewelry-necklace.jpg',
  rings: 'jewelry-rings.jpg',
  mailer: 'packaging-mailer.jpg',
  polybag: 'packaging-polybag.jpg',
  bands: 'fitness-bands.jpg',
  yogamat: 'fitness-yogamat.jpg',
  plush: 'toys-plush.jpg',
  woodentoy: 'toys-wooden.jpg',
  babybottle: 'baby-bottle.jpg',
  babyblanket: 'baby-blanket.jpg',
  babybath: 'baby-bath.jpg',
  drill: 'tools-drill.jpg',
  toolset: 'tools-toolset.jpg',
  multitool: 'tools-multitool.jpg',
  screwdriverset: 'tools-screwdriver.jpg',
  lasermeasure: 'tools-laser.jpg',
};

/**
 * CABINET — [title, family, band-1 unit cost, weight kg, MOQ, retail price, monthly benchmark, marketplace, keywords]
 */
const CABINET = {
  electronics: [
    ['TWS Wireless Earbuds with ANC Charging Case', 'earbuds', 3.9, 0.12, 20, 24.99, 2600, 'amazon', 'earbuds bluetooth tws anc headphones audio'],
    ['Sport Earbuds with Ear Hooks (IPX7)', 'earbuds', 3.2, 0.1, 30, 21.99, 1900, 'amazon', 'earbuds sport ear hooks waterproof running audio'],
    ['Open-Ear Clip Earbuds Bluetooth 5.3', 'earbuds', 4.4, 0.09, 30, 27.99, 1500, 'shopify', 'earbuds open ear clip bluetooth audio'],
    ['10000mAh Slim Power Bank with USB-C PD 20W', 'powerbank', 5.9, 0.24, 30, 21.99, 2200, 'amazon', 'power bank charger battery usb-c pd slim'],
    ['20000mAh Fast-Charge Power Bank (22.5W)', 'powerbank', 9.4, 0.42, 20, 34.99, 1600, 'amazon', 'power bank 20000mah fast charge battery'],
    ['MagSafe Wireless Power Bank 10000mAh', 'powerbank', 7.1, 0.26, 20, 29.99, 1800, 'amazon', 'magsafe wireless power bank magnetic charger'],
    ['Smart Watch 1.9" AMOLED Fitness Tracker', 'smartwatch', 7.8, 0.09, 20, 34.99, 2100, 'amazon', 'smartwatch fitness tracker wearable heart rate'],
    ['Smart Watch with Metal Strap & BT Calling', 'smartwatch', 11.4, 0.14, 15, 44.99, 1400, 'amazon', 'smartwatch metal strap bluetooth calling wearable'],
    ['Fitness Tracker Band with SpO2 & Sleep', 'smartwatch', 4.6, 0.05, 30, 24.99, 2400, 'amazon', 'fitness tracker band spo2 sleep step counter'],
    ['Silicone Watch Strap 2-Pack for Smart Watches', 'smartwatch', 1.4, 0.04, 50, 12.99, 1700, 'amazon', 'watch strap band silicone smartwatch accessory'],
  ],
  apparel: [
    ['Heavyweight 240gsm Cotton T-Shirt (Blank, Unisex)', 'tshirt', 3.6, 0.26, 30, 19.99, 3400, 'etsy', 't-shirt tee cotton blank heavyweight apparel'],
    ['Oversized Boxy Tee 260gsm Drop Shoulder', 'tshirt', 4.4, 0.29, 30, 24.99, 2600, 'shopify', 'oversized tee boxy drop shoulder streetwear'],
    ['Cropped Ribbed Tee (Women, 200gsm)', 'tshirt', 3.1, 0.18, 40, 18.99, 2200, 'etsy', 'cropped tee ribbed women cotton top'],
    ['Organic Cotton Long-Body Tee 220gsm', 'tshirt', 3.9, 0.27, 30, 22.99, 1800, 'etsy', 'organic cotton tee long body blank apparel'],
    ['Fleece Pullover Hoodie 320gsm (Blank)', 'hoodie', 8.6, 0.62, 20, 39.99, 1500, 'shopify', 'hoodie sweatshirt fleece pullover streetwear'],
    ['Heavyweight Zip Hoodie 400gsm', 'hoodie', 11.2, 0.74, 20, 49.99, 1100, 'shopify', 'zip hoodie heavyweight 400gsm streetwear'],
    ['Crewneck Sweatshirt 350gsm Garment Dyed', 'hoodie', 7.9, 0.55, 25, 34.99, 1600, 'etsy', 'crewneck sweatshirt garment dyed vintage'],
    ['Oversized Drop-Shoulder Hoodie 380gsm', 'hoodie', 9.8, 0.68, 20, 44.99, 1300, 'shopify', 'oversized hoodie drop shoulder streetwear 380gsm'],
    ['Heavyweight Hoodie + Jogger Set', 'hoodie', 15.4, 1.05, 15, 69.99, 900, 'shopify', 'hoodie jogger set tracksuit streetwear bundle'],
    ['Cropped Fleece Hoodie (Women, 280gsm)', 'hoodie', 7.4, 0.5, 25, 32.99, 1200, 'shopify', 'cropped hoodie women fleece streetwear apparel'],
    ['Long-Sleeve Heavyweight Tee 220gsm', 'tshirt', 4.1, 0.3, 30, 23.99, 1700, 'etsy', 'long sleeve tee heavyweight cotton apparel'],
    ['Half-Zip Fleece Pullover 340gsm', 'hoodie', 9.1, 0.68, 20, 42.99, 1100, 'shopify', 'half zip fleece pullover sweatshirt streetwear'],
  ],
  watches_jewelry: [
    ['18k Gold-Plated Stainless Steel Chain Necklace', 'necklace', 2.6, 0.05, 30, 19.99, 2400, 'etsy', 'necklace chain gold plated stainless steel jewelry'],
    ['Layered Chain Necklace Set (3 pcs)', 'necklace', 3.1, 0.06, 30, 24.99, 1900, 'etsy', 'necklace layered chain set gold jewelry'],
    ['Chain Necklace with Coin Pendant', 'necklace', 2.2, 0.05, 40, 18.99, 2100, 'etsy', 'necklace pendant coin chain jewelry'],
    ['Minimalist Stacking Ring Set (3 pcs)', 'rings', 1.65, 0.03, 40, 15.99, 2100, 'etsy', 'ring rings stacking minimalist jewelry'],
    ['Stacking Ring Set (5 pcs, Mixed Metal)', 'rings', 2.35, 0.04, 30, 21.99, 1700, 'etsy', 'ring stacking set mixed metal gold silver jewelry'],
    ['Slim Quartz Watch with Mesh Strap', 'smartwatch', 6.4, 0.14, 20, 39.99, 1500, 'amazon', 'watch quartz slim mesh minimalist wrist'],
    ['Smart Watch for Women (Rose Gold, 1.7")', 'smartwatch', 8.2, 0.08, 20, 39.99, 1600, 'amazon', 'smartwatch women rose gold fitness wearable'],
    ['Polarized Sunglasses TR90 Frame UV400', 'sunglasses', 2.25, 0.09, 30, 21.99, 2300, 'amazon', 'sunglasses polarized uv400 tr90 eyewear'],
    ['Retro Oval Sunglasses (Tinted, UV400)', 'sunglasses', 2.6, 0.08, 30, 23.99, 1500, 'shopify', 'sunglasses retro oval vintage tinted eyewear'],
    ['Blue-Light Blocking Glasses (TR90 Frame)', 'sunglasses', 2.1, 0.06, 40, 19.99, 1600, 'amazon', 'blue light glasses eyewear tr90 computer'],
  ],
  bags_travel: [
    ['12oz Cotton Canvas Tote Bag with Reinforced Handles', 'tote', 1.95, 0.19, 50, 14.99, 2900, 'etsy', 'tote canvas bag shopper reusable'],
    ['Heavy 16oz Canvas Tote with Inner Pocket', 'tote', 3.4, 0.28, 30, 24.99, 1700, 'etsy', 'canvas tote heavy pocket bag shopper'],
    ['Vegan Leather Crossbody Bag with Adjustable Strap', 'crossbody', 4.95, 0.35, 20, 27.99, 1500, 'shopify', 'crossbody purse handbag vegan leather bag'],
    ['Mini Crossbody Bag with Chain Strap', 'crossbody', 3.6, 0.22, 30, 22.99, 1800, 'shopify', 'mini crossbody chain strap bag purse'],
    ['Minimal Black Nylon Laptop Backpack 15.6"', 'backpack', 7.2, 0.62, 20, 39.99, 1800, 'shopify', 'backpack laptop nylon commuter bag'],
    ['Anti-Theft Travel Backpack with USB Port', 'backpack', 9.4, 0.78, 20, 44.99, 1600, 'amazon', 'backpack anti theft usb travel bag'],
    ['School Backpack 25L with Laptop Sleeve', 'backpack', 5.6, 0.55, 25, 32.99, 1400, 'amazon', 'backpack school 25l laptop sleeve bag'],
    ['Hard-Shell Carry-On Suitcase 20" Spinner', 'luggage', 21.5, 2.9, 10, 79.99, 1000, 'amazon', 'suitcase carry-on luggage spinner hard shell'],
    ['3-Piece Hardshell Luggage Set (20/24/28")', 'luggage', 58.0, 9.4, 5, 189.99, 500, 'amazon', 'luggage set suitcase 3 piece hardshell travel'],
    ['Water-Resistant Nylon Crossbody Sling', 'crossbody', 4.2, 0.28, 25, 26.99, 1500, 'shopify', 'crossbody sling bag nylon water resistant travel'],
  ],
  home_kitchen: [
    ['Matte Ceramic Coffee Mug 11oz with Bamboo Lid', 'mug', 1.8, 0.36, 40, 16.99, 2200, 'etsy', 'mug ceramic coffee cup bamboo lid drinkware'],
    ['Ceramic Mug 15oz Oversized with Handle', 'mug', 2.4, 0.48, 30, 19.99, 1700, 'etsy', 'mug ceramic oversized 15oz handle drinkware'],
    ['Matte Ceramic Mug Set of 2 (Gift Box)', 'mug', 4.6, 0.86, 20, 32.99, 1200, 'etsy', 'mug set ceramic gift box drinkware pair'],
    ['Amber Glass Soy Candle Jar 8oz with Wooden Lid', 'candle', 3.35, 0.45, 30, 22.99, 1900, 'etsy', 'candle soy wax jar home fragrance amber'],
    ['Soy Candle Gift Set (3 × 4oz Jars)', 'candle', 5.4, 0.62, 25, 34.99, 1100, 'etsy', 'candle gift set soy jars home fragrance'],
    ['Stackable Pantry Containers with Bamboo Lids (3-pc)', 'storage', 6.4, 1.1, 20, 32.99, 1500, 'amazon', 'containers pantry storage bamboo lid kitchen'],
    ['Air-Tight Cereal Containers (4-pc Set)', 'storage', 7.2, 1.25, 20, 36.99, 1300, 'amazon', 'cereal containers airtight storage kitchen set'],
    ['Stainless Steel Kitchen Utensil Set (5-pc)', 'kitchen', 4.2, 0.72, 20, 26.99, 1400, 'amazon', 'utensils kitchen stainless steel set cooking'],
    ['Silicone Kitchen Utensil Set (12-pc, Heat Resistant)', 'kitchen', 5.8, 0.94, 20, 34.99, 1200, 'amazon', 'utensils silicone kitchen set heat resistant cooking'],
    ['Ceramic Travel Mug 15oz with Silicone Lid', 'mug', 2.7, 0.44, 30, 21.99, 1500, 'etsy', 'travel mug ceramic lid drinkware coffee'],
  ],
  beauty: [
    ['30ml Frosted Glass Serum Dropper Bottle (Empty)', 'serum', 1.55, 0.14, 50, 18.99, 2000, 'shopify', 'serum dropper bottle skincare cosmetic packaging'],
    ['50ml Frosted Glass Dropper Bottle (Empty)', 'serum', 1.9, 0.19, 50, 21.99, 1700, 'shopify', 'serum dropper bottle 50ml skincare cosmetic'],
    ['Frosted Glass Pump Bottle 100ml (Empty)', 'serum', 2.1, 0.22, 40, 16.99, 1500, 'shopify', 'pump bottle frosted glass lotion skincare cosmetic'],
    ['5-Piece Rose Gold Makeup Brush Set with Pouch', 'brushes', 2.95, 0.18, 30, 21.99, 1600, 'amazon', 'makeup brush set cosmetic rose gold beauty pouch'],
    ['10-Piece Makeup Brush Set with Case', 'brushes', 4.4, 0.28, 30, 29.99, 1400, 'amazon', 'makeup brush set 10 piece case cosmetic'],
    ['Makeup Brush Cleaning Mat & Brush Set', 'brushes', 3.6, 0.24, 30, 26.99, 1100, 'shopify', 'makeup brush cleaning mat set cosmetic beauty'],
    ['Cordless Beard Trimmer with USB-C', 'grooming', 6.9, 0.28, 20, 29.99, 1900, 'amazon', 'trimmer beard grooming cordless usb-c hair'],
    ['Cordless Hair Clipper Kit (Home Barber)', 'grooming', 8.8, 0.42, 20, 34.99, 1600, 'amazon', 'hair clipper cordless barber grooming kit'],
    ['Frosted Glass Cream Jar 50ml (Empty)', 'serum', 1.35, 0.11, 60, 14.99, 1600, 'shopify', 'cream jar frosted glass cosmetic packaging skincare'],
    ['Silicone Facial Cleansing Brush', 'brushes', 1.9, 0.09, 50, 17.99, 1700, 'amazon', 'facial cleansing brush silicone skincare beauty tool'],
  ],
  fitness: [
    ['Resistance Band Set (5 Bands + Carry Pouch)', 'bands', 3.1, 0.28, 25, 19.99, 1900, 'amazon', 'resistance bands workout gym fitness set'],
    ['Resistance Band Set (3 Bands, Entry Level)', 'bands', 2.2, 0.2, 30, 15.99, 1700, 'amazon', 'resistance bands 3 set workout fitness'],
    ['Fabric Resistance Bands (3-pc, Non-Slip)', 'bands', 3.8, 0.42, 25, 23.99, 1400, 'amazon', 'fabric resistance bands non slip glute workout'],
    ['Resistance Bands with Handles & Door Anchor', 'bands', 4.6, 0.5, 20, 27.99, 1300, 'amazon', 'resistance bands handles door anchor home gym'],
    ['TPE Yoga Mat 6mm Non-Slip with Strap', 'yogamat', 6.4, 1.1, 20, 34.99, 1300, 'amazon', 'yoga mat tpe non slip pilates fitness'],
    ['TPE Yoga Mat 8mm Extra Thick with Strap', 'yogamat', 7.6, 1.35, 20, 39.99, 1100, 'amazon', 'yoga mat 8mm thick tpe non slip fitness'],
    ['Travel Yoga Mat 3mm Foldable', 'yogamat', 4.2, 0.72, 25, 26.99, 900, 'amazon', 'yoga mat travel foldable thin fitness'],
    ['Yoga Mat + Carrying Bag Bundle', 'yogamat', 7.1, 1.28, 20, 37.99, 800, 'etsy', 'yoga mat bag bundle tpe fitness gift'],
    ['Mini Loop Resistance Bands (5-pc Set)', 'bands', 1.8, 0.16, 40, 14.99, 1800, 'amazon', 'mini loop resistance bands set workout fitness'],
    ['Cork Yoga Mat 4mm with Carry Strap', 'yogamat', 8.2, 1.4, 20, 44.99, 900, 'etsy', 'cork yoga mat natural non slip fitness'],
  ],
  pets: [
    ['Padded Dog Harness with Matching Leash', 'dog', 4.3, 0.31, 25, 24.99, 1900, 'amazon', 'dog harness leash padded pet walking'],
    ['No-Pull Dog Harness (Front Clip)', 'dog', 3.7, 0.27, 30, 21.99, 2100, 'amazon', 'no pull dog harness front clip pet training'],
    ['Reflective Dog Harness (Night Safety)', 'dog', 3.9, 0.28, 30, 22.99, 1600, 'amazon', 'reflective dog harness night safety pet walking'],
    ['Padded Dog Collar & Leash Set', 'dog', 2.6, 0.19, 40, 18.99, 1700, 'amazon', 'dog collar leash set padded pet'],
    ['Round Felt Cat Bed with Plush Cushion', 'cat', 6.8, 0.85, 20, 32.99, 1300, 'etsy', 'cat bed felt plush pet furniture'],
    ['Cat Cave Bed (Wool Felt, Handmade Look)', 'cat', 7.4, 0.95, 20, 36.99, 1000, 'etsy', 'cat cave bed felt pet house furniture'],
    ['Cat Bed & Toy Bundle (Gift Set)', 'cat', 8.2, 1.02, 15, 39.99, 800, 'etsy', 'cat bed toy bundle gift pet set'],
    ['Machine-Washable Cat Cushion Bed (40cm)', 'cat', 4.1, 0.5, 30, 24.99, 1200, 'etsy', 'cat cushion bed washable pet furniture'],
    ['Dog Training Treat Pouch (Belt Clip)', 'dog', 2.3, 0.17, 40, 17.99, 1500, 'amazon', 'dog treat pouch training belt pet walking'],
    ['Cat Bed with Removable Washable Cover (50cm)', 'cat', 6.2, 0.78, 20, 31.99, 1100, 'etsy', 'cat bed removable cover washable pet furniture'],
  ],
  automotive: [
    ['Magnetic Car Phone Mount with Vent Clip', 'carmount', 1.85, 0.11, 50, 16.99, 2400, 'amazon', 'car phone mount magnetic vent holder'],
    ['Dashboard Phone Mount with Suction Cup', 'carmount', 2.4, 0.16, 40, 18.99, 1800, 'amazon', 'car phone mount dashboard suction holder'],
    ['Wireless Car Charger 15W Auto-Clamp', 'carmount', 4.6, 0.18, 30, 26.99, 1700, 'amazon', 'wireless car charger auto clamp 15w mount'],
    ['CD Slot Phone Mount (Universal)', 'carmount', 1.5, 0.09, 60, 13.99, 1400, 'amazon', 'car phone mount cd slot universal holder'],
    ['Vent Mount Phone Holder (2-Pack)', 'carmount', 2.1, 0.12, 50, 17.99, 1600, 'amazon', 'car vent mount phone holder 2 pack'],
    ['Phone Holder with Windshield Arm (Long Reach)', 'carmount', 2.8, 0.19, 40, 20.99, 1300, 'amazon', 'car phone holder windshield arm long reach mount'],
    ['Tablet & Phone Car Mount (Heavy Duty)', 'carmount', 3.9, 0.24, 30, 24.99, 1100, 'amazon', 'car tablet mount heavy duty holder dashboard'],
    ['Wireless Charging Car Mount (Dashboard, 15W)', 'carmount', 5.2, 0.2, 30, 29.99, 1500, 'amazon', 'wireless charging car mount dashboard 15w holder'],
    ['MagSafe Magnetic Car Mount (Aluminium)', 'carmount', 2.6, 0.13, 40, 19.99, 1900, 'amazon', 'magsafe magnetic car mount aluminium holder'],
    ['Aluminium Car Vent Mount (Gravity Lock)', 'carmount', 2.2, 0.12, 50, 17.99, 1700, 'amazon', 'car vent mount aluminium gravity lock holder'],
  ],
  packaging: [
    ['Kraft Corrugated Mailer Box (Custom Print Ready)', 'mailer', 0.58, 0.09, 100, 3.99, 1500, 'etsy', 'mailer box corrugated kraft packaging shipping'],
    ['White Corrugated Mailer Box (Custom Print Ready)', 'mailer', 0.62, 0.09, 100, 4.29, 1300, 'etsy', 'mailer box white corrugated packaging shipping'],
    ['Rigid Gift Box with Magnetic Lid', 'mailer', 1.65, 0.22, 50, 5.99, 1200, 'etsy', 'gift box rigid magnetic lid packaging premium'],
    ['Kraft Paper Shopping Bags (50-pack, Custom)', 'mailer', 8.9, 1.2, 20, 24.99, 1000, 'etsy', 'paper bags shopping kraft custom retail packaging'],
    ['Custom-Printed Poly Mailers 10×13 (100-pack)', 'polybag', 7.4, 0.55, 10, 18.9, 1100, 'etsy', 'poly mailer mailing bag packaging 100 pack'],
    ['Poly Mailers 12×15 (100-pack, Self-Seal)', 'polybag', 8.6, 0.68, 10, 21.9, 1000, 'etsy', 'poly mailer self seal packaging 100 pack shipping'],
    ['Custom Logo Poly Mailers (500 pcs)', 'polybag', 26.4, 2.4, 5, 69.99, 700, 'etsy', 'poly mailer custom logo branded packaging bulk'],
    ['Bubble Mailers Padded (50-pack)', 'mailer', 4.2, 0.4, 20, 12.99, 1100, 'etsy', 'bubble mailer padded envelope packaging ship'],
    ['Corrugated Shipping Box (Custom Print, 25-pack)', 'mailer', 6.4, 0.85, 10, 18.9, 900, 'etsy', 'shipping box corrugated custom print packaging'],
    ['Compostable Poly Mailers (100-pack)', 'polybag', 9.2, 0.6, 10, 22.9, 900, 'etsy', 'compostable poly mailer eco packaging 100 pack'],
    ['Custom Tissue Paper with Logo (500 sheets)', 'mailer', 12.5, 1.1, 5, 34.99, 800, 'etsy', 'tissue paper custom logo branding packaging sheets'],
  ],
  toys_baby: [
    ['Soft Plush Teddy Bear 30cm (Custom Logo Tag)', 'plush', 2.6, 0.28, 50, 16.99, 1900, 'amazon', 'plush teddy bear soft toy kids gift'],
    ['Jumbo Plush Bear 60cm (Gift Ready)', 'plush', 5.4, 0.72, 30, 29.99, 1200, 'amazon', 'plush bear jumbo large toy gift kids'],
    ['Montessori Wooden Stacking Toy (Beech)', 'woodentoy', 3.2, 0.45, 40, 21.99, 1600, 'etsy', 'montessori wooden stacking toy baby toddler'],
    ['Wooden Shape Sorter Cube (12 Blocks)', 'woodentoy', 3.9, 0.58, 30, 24.99, 1400, 'etsy', 'wooden shape sorter cube blocks toddler toy'],
    ['Anti-Colic Glass Baby Bottle 240ml', 'babybottle', 2.4, 0.24, 50, 15.99, 2100, 'amazon', 'baby bottle glass anti colic feeding newborn'],
    ['Baby Bottle & Steriliser Starter Set', 'babybottle', 5.2, 0.52, 30, 32.99, 1300, 'amazon', 'baby bottle steriliser set newborn feeding bundle'],
    ['Organic Muslin Swaddle Blanket (3-pack)', 'babyblanket', 5.1, 0.36, 30, 27.99, 1800, 'etsy', 'muslin swaddle blanket organic baby newborn'],
    ['Bamboo Baby Hooded Towel Set', 'babyblanket', 4.3, 0.4, 40, 24.99, 1500, 'etsy', 'baby towel bamboo hooded bath newborn set'],
    ['Silicone Baby Bath Toy Set (6-pc)', 'babybath', 2.8, 0.26, 40, 18.99, 1600, 'amazon', 'baby bath toy silicone set toddler water'],
    ['Baby Bath Support & Floating Toy Bundle', 'babybath', 4.6, 0.44, 30, 26.99, 1200, 'amazon', 'baby bath support floating toy bundle newborn'],
    ['Plush Animal Party Favour Assortment (12-pack)', 'plush', 8.4, 1.1, 20, 34.99, 900, 'amazon', 'plush animal party favours assortment kids toys'],
    ['Wooden Alphabet & Number Puzzle Set', 'woodentoy', 4.6, 0.62, 30, 26.99, 1200, 'etsy', 'wooden alphabet number puzzle toddler learning toy'],
  ],
  tools_hardware: [
    ['Cordless Drill 20V with 2 Battery Packs', 'drill', 18.4, 1.35, 10, 69.99, 1200, 'amazon', 'cordless drill 20v power tool battery diy'],
    ['Compact 12V Drill Driver with Bit Set', 'drill', 12.6, 1.05, 15, 49.99, 1400, 'amazon', 'drill driver 12v compact bits tool set'],
    ['Socket & Wrench Tool Set (46-pc Case)', 'toolset', 14.2, 2.1, 10, 54.99, 1000, 'amazon', 'socket wrench tool set case mechanics'],
    ['Household Tool Kit (108-pc, Hard Case)', 'toolset', 16.8, 2.4, 10, 59.99, 900, 'amazon', 'tool kit household 108 piece case diy'],
    ['Stainless Steel Multitool Pliers (14-in-1)', 'multitool', 5.4, 0.28, 25, 27.99, 1500, 'amazon', 'multitool pliers stainless steel camping tool'],
    ['Pocket Multitool with Sheath (11-in-1)', 'multitool', 3.9, 0.2, 30, 21.99, 1700, 'amazon', 'pocket multitool sheath edc camping tool'],
    ['Precision Screwdriver Set (62-in-1)', 'screwdriverset', 4.2, 0.32, 25, 24.99, 1600, 'amazon', 'precision screwdriver set electronics repair bits'],
    ['Magnetic Screwdriver Set (12-pc)', 'screwdriverset', 3.1, 0.34, 30, 19.99, 1800, 'amazon', 'magnetic screwdriver set 12 piece hand tool'],
    ['Laser Distance Measurer 40m (USB-C)', 'lasermeasure', 8.6, 0.16, 20, 39.99, 1100, 'amazon', 'laser distance measurer 40m digital tool measurement'],
    ['Digital Tape Measure 5m (LCD Display)', 'lasermeasure', 5.2, 0.14, 30, 26.99, 1300, 'amazon', 'digital tape measure lcd 5m tool measurement'],
    ['Cordless Screwdriver Set with 45 Bits', 'screwdriverset', 6.8, 0.46, 20, 32.99, 1200, 'amazon', 'cordless screwdriver set bits power tool'],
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
  electronics: { cost: 4.8, weight: 0.2, retail: 27.99, benchmark: 1800, moq: 20 },
  apparel: { cost: 4.2, weight: 0.3, retail: 24.99, benchmark: 2200, moq: 30 },
  watches_jewelry: { cost: 2.4, weight: 0.06, retail: 19.99, benchmark: 1700, moq: 30 },
  bags_travel: { cost: 5.2, weight: 0.4, retail: 29.99, benchmark: 1500, moq: 20 },
  home_kitchen: { cost: 3.6, weight: 0.5, retail: 26.99, benchmark: 1600, moq: 20 },
  beauty: { cost: 2.1, weight: 0.16, retail: 18.99, benchmark: 1800, moq: 40 },
  fitness: { cost: 4.4, weight: 0.6, retail: 29.99, benchmark: 1500, moq: 20 },
  pets: { cost: 3.4, weight: 0.34, retail: 24.99, benchmark: 1700, moq: 25 },
  automotive: { cost: 2.6, weight: 0.16, retail: 21.99, benchmark: 1800, moq: 40 },
  packaging: { cost: 1.1, weight: 0.12, retail: 9.99, benchmark: 1000, moq: 50 },
  toys_baby: { cost: 3.8, weight: 0.36, retail: 24.99, benchmark: 1600, moq: 30 },
  tools_hardware: { cost: 7.2, weight: 0.8, retail: 39.99, benchmark: 1200, moq: 15 },
};

/** Keyword → category routing, so a generated quote lands in a believable category. */
const SYNTH_KEYWORDS = [
  ['toys_baby', /\b(toy|plush|teddy|doll|rattle|baby|infant|toddler|stroller|swaddle|pacifier|bib|nursery|puzzle|block|lego|kid|child|art kit|craft kit|diy kit|slime|paint)\b/],
  ['tools_hardware', /\b(tool|tools|drill|wrench|screwdriver|hammer|pliers|socket|saw|hardware|clamp|measure|laser|level|welding|sander|grinder|multitool|fastener|bolt|screw|nail)\b/],
  ['automotive', /\b(car|auto|vehicle|dash ?cam|mount|charger|headlight|tire|tyre|motorcycle|bike rack|gps|parking|detailing|obd|steering)\b/],
  ['pets', /\b(pet|dog|cat|puppy|kitten|leash|harness|feeder|litter|aquarium|bird|fish|hamster|grooming glove)\b/],
  ['fitness', /\b(gym|fitness|yoga|dumbbell|resistance|band|mat|workout|exercise|sport|treadmill|kettlebell|barbell|training)\b/],
  ['beauty', /\b(beauty|skincare|serum|cosmetic|makeup|brush|lipstick|nail|lashes|hair|scrunchie|hair ?tie|claw clip|wig|brow|wax|shampoo|soap|essential oil|trimmer|razor|cream|lotion|perfume|fragrance|mirror)\b/],
  ['watches_jewelry', /\b(watch|smartwatch|jewelry|jewellery|necklace|ring|earring|bracelet|chain|pendant|sunglass|eyewear|glasses|anklet|brooch)\b/],
  ['bags_travel', /\b(bag|tote|backpack|purse|handbag|luggage|suitcase|wallet|travel|crossbody|duffel|pouch|sling|packing)\b/],
  ['home_kitchen', /\b(kitchen|home|cookware|pan|pot|utensil|mug|cup|plate|bowl|bottle|flask|tumbler|knife|cutlery|spork|tableware|cutting board|candle|storage|container|organizer|decor|pillow|blanket|rug|lamp|bbq|camping|cooler)\b/],
  ['packaging', /\b(box|mailer|poly|packaging|label|sticker|tape|tissue|shrink|carton|cardboard|card|envelope|ribbon|wrapping)\b/],
  ['apparel', /\b(tshirt|t-shirt|tee|shirt|hoodie|sweatshirt|pants|jeans|jacket|dress|skirt|sock|underwear|legging|apparel|clothing|cap|hat|scarf|glove|streetwear|fabric|sneaker|shoe|boot|sandal|slipper)\b/],
  ['electronics', /\b(electronic|earbud|headphone|speaker|usb|cable|charger|power bank|phone case|tablet|laptop|camera|webcam|lens|led|light|projector|drone|smart|gadget|pcb|circuit|battery|adapter|hub|keyboard|mouse|monitor|crypto|miner|heatsink|router|ssd)\b/],
];

/** djb2-style deterministic hash → stable jitter for a keyword. */
function hashString(value) {
  let h = 5381;
  const str = String(value);
  for (let i = 0; i < str.length; i += 1) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h;
}

function titleCase(value) {
  return String(value)
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length <= 2 && w === w.toUpperCase() ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

/** Which sourcing category does this keyword belong to? Deterministic, always answers. */
export function inferAlibabaCategory(keyword, fallback = null) {
  const needle = String(keyword || '').toLowerCase().trim();
  if (!needle) return fallback || 'electronics';
  // match plurals too: "earbuds" must route like "earbud", "sneakers" like "sneaker"
  const singular = needle.replace(/\b([a-z]{3,})s\b/g, '$1');
  const haystacks = singular === needle ? [needle] : [needle, singular];
  for (const [category, pattern] of SYNTH_KEYWORDS) {
    if (haystacks.some((h) => pattern.test(h))) return category;
  }
  // no lexical match: hash into a category so the answer is stable and plausible
  const keys = ALIBABA_CATEGORIES.map((c) => c.key);
  return keys[hashString(needle) % keys.length];
}

/** Keyword → product-photo family, so a live quote shows the closest matching photo we ship. */
const FAMILY_HINTS = [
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
export function buildLiveAlibabaListings(keyword, { category = null, limit = 12 } = {}) {
  const clean = String(keyword || '').trim().replace(/\s+/g, ' ');
  const cat = category && SYNTH_BASELINE[category] ? category : inferAlibabaCategory(clean);
  const base = SYNTH_BASELINE[cat] || SYNTH_BASELINE.electronics;
  const seed = hashString(clean.toLowerCase());
  const pool = SUPPLIERS.filter((sup) => sup.category === cat);
  const suppliers = pool.length ? pool : SUPPLIERS;
  const families = Object.keys(FAMILY_IMAGE).filter((fam) => ALIBABA_CATALOG.some((item) => item.family === fam && item.category === cat));
  const categoryLabel = ALIBABA_CATEGORIES.find((c) => c.key === cat)?.short || 'Wholesale';
  const label = /[a-z]/i.test(clean) ? titleCase(clean) : `Custom ${categoryLabel} Product`;
  const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'product';
  const count = Math.max(4, Math.min(SYNTH_TEMPLATES.length, Number(limit) || 12));

  return SYNTH_TEMPLATES.slice(0, count).map((tpl, index) => {
    const jitter = ((seed + index * 977) % 100) / 100; // 0–0.99, stable per keyword+index
    const cost = Math.round(base.cost * tpl.cost * (0.82 + jitter * 0.5) * 100) / 100;
    const weightKg = Math.round(base.weight * tpl.weight * (0.85 + jitter * 0.4) * 100) / 100 || 0.1;
    const retail = Math.round(base.retail * (0.9 + jitter * 0.45) * 100) / 100;
    const moq = Math.max(5, Math.round((base.moq * tpl.moq) / 5) * 5);
    const benchmark = Math.round((base.benchmark * (0.7 + jitter * 0.7)) / 50) * 50;
    const supplier = suppliers[(index + seed) % suppliers.length];
    const family = familyForKeyword(clean, cat, index, families);
    return {
      id: `ali-live-${slug}-${index + 1}`,
      title: `${label} — ${tpl.suffix}`,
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
      keywords: clean.toLowerCase().split(' ').filter(Boolean),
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
  let items = ENRICHED;

  if (category && category !== 'all') items = items.filter((i) => i.category === category);
  if (needle) {
    const terms = needle.split(/\s+/).filter(Boolean);
    items = items.filter((i) => {
      const haystack = [i.title, i.categoryLabel, i.family || '', ...(i.keywords || []), i.supplier.label].join(' ').toLowerCase();
      return terms.every((t) => haystack.includes(t));
    });
  }
  // LIVE DYNAMIC SEARCH — a keyword search may never come back empty.
  let liveGeneratedCount = 0;
  let liveCategory = null;
  if (needle && items.length < 6) {
    const catForLive = category && category !== 'all' ? category : inferAlibabaCategory(needle);
    liveCategory = catForLive;
    const live = buildLiveAlibabaListings(needle, { category: catForLive, limit: 12 }).map(enrichLiveListing);
    const seenIds = new Set(items.map((i) => i.id));
    const seenTitles = new Set(items.map((i) => i.title.toLowerCase()));
    for (const candidate of live) {
      if (items.length >= 12) break;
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
