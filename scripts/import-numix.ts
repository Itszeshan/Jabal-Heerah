/**
 * Import Numix (National Paints UAE) products from official catalog CSV.
 *
 * Run:  npx tsx scripts/import-numix.ts
 * Prices: fill data/numix-price-list.csv then
 *         npx tsx scripts/import-numix.ts --prices-only
 *
 * Re-running the full import replaces catalog-imported Numix rows only.
 * The five shop-stocked Numix kits (with real prices) are kept as-is and
 * only receive TDS / mix-ratio metadata.
 */
import fs from "fs";
import path from "path";
import sharp from "sharp";

const MANIFEST_CSV = "/tmp/numix_extract/numix_products.csv";
const IMAGES_DIR = "/tmp/numix_extract/images";
const TDS_DIR = "/tmp/numix_extract/tds";
const OUTPUT_IMAGES = path.join(process.cwd(), "public/products/numix");
const OUTPUT_TDS = path.join(process.cwd(), "public/numix-tds");
const PRODUCTS_EXTRA = path.join(process.cwd(), "data/products-extra.json");
const PRICE_LIST = path.join(process.cwd(), "data/numix-price-list.csv");

const CATEGORY_MAP: Record<string, string> = {
  Putties: "body-fillers",
  Basecoats: "spray-paints",
  Topcoats: "spray-paints",
  "Magic Color Paint": "spray-paints",
  Primers: "primers",
  Clearcoats: "clear-coats",
  Bedliners: "bed-liners",
  Hardeners: "clear-coats",
  "Thinners & Solvents": "thinners",
  "Paint Additives": "other",
  "Color Tools & Equipment": "spray-guns",
};

const BRAND = "numix";

/** Shop-stocked kits already in the catalog with real prices — never replace. */
const KEEP_EXISTING: Record<string, string> = {
  "JAH-NUMIX-POLYESTER-PUTTY": "jah-numix-polyester-putty-beige-3-6kg",
  "JAH-NUMIX-2K-EASY-SANDING-PRIMER": "jah-numix-2k-easy-sanding-primer-grey",
  "JAH-NUMIX-MS-700": "jah-numix-ms700-clearcoat-hardener",
  "JAH-NUMIX-204": "jah-numix-204-slow-thinner",
  "JAH-NUMIX-2K-HS-ANTI-SCRATCH-CLEAR": "jah-numix-anti-scratch-clearcoat-hardener",
};

const KEEP_IDS = new Set(Object.values(KEEP_EXISTING));

interface ManifestRow {
  sku: string;
  brand: string;
  category: string;
  code: string;
  name_en: string;
  description_en: string;
  pack_sizes: string;
  mix_ratio: string;
  image_file: string;
  source_url: string;
  price_aed: string;
  tds_url: string;
  msds_url: string;
  image_note: string;
  notes: string;
}

interface Variant {
  id: string;
  label: { en: string; ar: string };
  price: number;
  priceOnRequest?: boolean;
  sku: string;
  inStock: boolean;
}

interface Product {
  id: string;
  slug: string;
  name: { en: string; ar: string };
  brand: string;
  category: string;
  subcategory: string;
  description: { en: string; ar: string };
  images: string[];
  variants: Variant[];
  featured: boolean;
  tags: string[];
  example: boolean;
  createdAt: string;
  numixCode?: string;
  sourceUrl?: string;
  tdsUrl?: string;
  mixRatio?: string;
  packNote?: string;
}

function parseCSV(content: string): ManifestRow[] {
  const source = content.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = source.trim().split("\n");
  const headers = parseCSVLine(lines[0]);

  return lines.slice(1).map((line) => {
    const values = parseCSVLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = values[i] || "";
    });
    return row as unknown as ManifestRow;
  });
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[''""]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function generateId(sku: string): string {
  return sku.toLowerCase().replace(/_/g, "-");
}

function generateSlug(name: string, code: string): string {
  const base = slugify(name);
  if (!code) return base;
  const codeSlug = slugify(code);
  if (base.includes(codeSlug)) return base;
  return `${base}-${codeSlug}`;
}

/**
 * Official CSV pack_sizes are often photo notes, not sellable sizes.
 * Only keep short, concrete pack labels (e.g. "1 L", "0.5 L").
 * Everything else is stored as packNote and the variant stays "Standard".
 */
function resolvePack(packSizes: string): { labels: string[]; note: string } {
  const raw = packSizes.trim();
  if (!raw) return { labels: [], note: "" };

  const parts = raw.split(/[,;]/).map((s) => s.trim()).filter(Boolean);
  const concrete = parts.filter((part) => {
    if (part.length > 24) return false;
    if (/\b(visible|official|stated|filename|shows|unstated|photo|set)\b/i.test(part)) return false;
    return /^(?:\d+(?:\.\d+)?\s*(?:L|ltr|KG|kg|g|ml|ML)|Standard)$/i.test(part);
  });

  if (concrete.length) return { labels: concrete, note: "" };
  return { labels: [], note: raw };
}

async function convertImage(srcPath: string, destPath: string): Promise<boolean> {
  try {
    await sharp(srcPath)
      .resize(800, 800, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toFile(destPath);
    return true;
  } catch (err) {
    console.error(`Failed to convert ${srcPath}:`, err);
    return false;
  }
}

function findTdsFile(tdsUrl: string): string | null {
  if (!tdsUrl) return null;
  const match = tdsUrl.match(/\/([^/]+\.pdf)$/i);
  if (!match) return null;
  const filename = decodeURIComponent(match[1]);
  const tdsPath = path.join(TDS_DIR, filename);
  if (fs.existsSync(tdsPath)) return tdsPath;
  const slugName = `${slugify(filename.replace(/\.pdf$/i, ""))}.pdf`;
  const slugPath = path.join(TDS_DIR, slugName);
  if (fs.existsSync(slugPath)) return slugPath;
  return null;
}

function resolveImageSrc(imageFile: string): string | null {
  if (!imageFile) return null;
  const candidates = [
    path.join(IMAGES_DIR, imageFile),
    path.join(IMAGES_DIR, "tools", path.basename(imageFile)),
    path.join(IMAGES_DIR, "category", path.basename(imageFile)),
    path.join(IMAGES_DIR, imageFile.replace(/^tools\//, "tools/")),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function copyTds(row: ManifestRow, slug: string): string {
  if (!row.tds_url) return "";
  const tdsFile = findTdsFile(row.tds_url);
  if (!tdsFile) return "";
  const tdsFilename = `${slugify(row.name_en)}-tds.pdf`;
  const tdsDestPath = path.join(OUTPUT_TDS, tdsFilename);
  fs.copyFileSync(tdsFile, tdsDestPath);
  return `/numix-tds/${tdsFilename}`;
}

function isCatalogImportProduct(p: Product): boolean {
  if (KEEP_IDS.has(p.id)) return false;
  if (p.brand !== BRAND) return false;
  // Products from this catalog import carry numixCode or JAH-NUMIX-* ids
  if ((p as Product).numixCode !== undefined) return true;
  if (/^jah-numix-/.test(p.id) && !KEEP_IDS.has(p.id)) return true;
  return false;
}

function applyPrices() {
  if (!fs.existsSync(PRICE_LIST)) {
    console.error(`Price list not found: ${PRICE_LIST}`);
    process.exit(1);
  }

  const priceData = fs.readFileSync(PRICE_LIST, "utf-8");
  const rows = parseCSV(priceData);
  const priceMap = new Map<string, number>();
  for (const row of rows) {
    const sku = (row as ManifestRow).sku || (row as unknown as Record<string, string>).sku;
    const price = parseFloat((row as unknown as Record<string, string>).price_aed);
    if (sku && !Number.isNaN(price) && price > 0) priceMap.set(sku, price);
  }

  const products: Product[] = JSON.parse(fs.readFileSync(PRODUCTS_EXTRA, "utf-8"));
  let updated = 0;
  for (const product of products) {
    if (product.brand !== BRAND) continue;
    for (const variant of product.variants) {
      const price = priceMap.get(variant.sku);
      if (price) {
        variant.price = price;
        variant.priceOnRequest = false;
        updated += 1;
      }
    }
  }

  fs.writeFileSync(PRODUCTS_EXTRA, JSON.stringify(products, null, 2));
  console.log(`Updated ${updated} variant prices`);
}

async function main() {
  if (process.argv.includes("--prices-only")) {
    console.log("Re-applying prices from numix-price-list.csv...");
    applyPrices();
    return;
  }

  fs.mkdirSync(OUTPUT_IMAGES, { recursive: true });
  fs.mkdirSync(OUTPUT_TDS, { recursive: true });

  const allRows = parseCSV(fs.readFileSync(MANIFEST_CSV, "utf-8"));
  console.log(`Found ${allRows.length} products in manifest`);

  const existingProducts: Product[] = JSON.parse(fs.readFileSync(PRODUCTS_EXTRA, "utf-8"));

  // Drop previous catalog import rows; keep shop kits + every other brand
  const retained = existingProducts.filter((p) => !isCatalogImportProduct(p));
  const removed = existingProducts.length - retained.length;
  console.log(`Retained ${retained.length} products (removed ${removed} previous Numix catalog rows)`);

  const newProducts: Product[] = [];
  const updatedExisting: string[] = [];
  const skippedDuplicates: string[] = [];
  const priceListRows: string[] = ["sku,name_en,pack_size,price_aed"];
  const today = new Date().toISOString().split("T")[0];
  const usedIds = new Set(retained.map((p) => p.id));
  const usedSlugs = new Set(retained.map((p) => p.slug));

  for (const row of allRows) {
    const keepId = KEEP_EXISTING[row.sku];
    if (keepId) {
      skippedDuplicates.push(`${row.sku} → keep ${keepId}`);
      const existing = retained.find((p) => p.id === keepId);
      if (existing) {
        const tdsPath = copyTds(row, existing.slug);
        if (tdsPath) existing.tdsUrl = tdsPath;
        if (row.mix_ratio) existing.mixRatio = row.mix_ratio;
        if (row.source_url) existing.sourceUrl = row.source_url;
        if (row.code) existing.numixCode = row.code;
        updatedExisting.push(keepId);
        for (const v of existing.variants) {
          priceListRows.push(`${v.sku},${existing.name.en},${v.label.en},${v.price || ""}`);
        }
      }
      continue;
    }

    const category = CATEGORY_MAP[row.category] || "other";
    let id = generateId(row.sku);
    let slug = generateSlug(row.name_en, row.code);

    if (usedIds.has(id)) {
      console.warn(`Skip duplicate id ${id}`);
      skippedDuplicates.push(`${row.sku} (id collision ${id})`);
      continue;
    }
    if (usedSlugs.has(slug)) {
      slug = `${slug}-${slugify(row.sku.replace(/^JAH-NUMIX-/, ""))}`;
    }

    const srcImage = resolveImageSrc(row.image_file);
    let imagePath = "";
    if (srcImage) {
      const destFilename = `${slug}.webp`;
      const destImagePath = path.join(OUTPUT_IMAGES, destFilename);
      if (await convertImage(srcImage, destImagePath)) {
        imagePath = `/products/numix/${destFilename}`;
      }
    } else if (row.image_file) {
      console.warn(`Image not found: ${row.image_file}`);
    }

    const tdsPath = copyTds(row, slug);
    const displayName = row.name_en;
    const { labels, note } = resolvePack(row.pack_sizes);

    const variants: Variant[] =
      labels.length > 0
        ? labels.map((size, idx) => ({
            id: `${id}-${slugify(size) || idx}`,
            label: { en: size, ar: `[AR] ${size}` },
            price: 0,
            priceOnRequest: true,
            sku: `${row.sku}-${slugify(size).toUpperCase() || idx}`,
            inStock: false,
          }))
        : [
            {
              id: `${id}-default`,
              label: { en: "Standard", ar: "قياسي" },
              price: 0,
              priceOnRequest: true,
              sku: row.sku,
              inStock: false,
            },
          ];

    for (const v of variants) {
      priceListRows.push(`${v.sku},${displayName},${v.label.en},`);
    }

    const product: Product = {
      id,
      slug,
      name: {
        en: displayName,
        ar: `[AR_PLACEHOLDER] ${displayName}`,
      },
      brand: BRAND,
      category,
      subcategory: "",
      description: {
        en:
          row.description_en ||
          `${row.name_en}. Part of the Numix automotive refinish range by National Paints UAE.`,
        ar: `[AR_PLACEHOLDER] ${row.description_en || row.name_en}`,
      },
      images: imagePath ? [imagePath] : [],
      variants,
      featured: false,
      tags: [BRAND, "national-paints", category, row.code?.toLowerCase()].filter(Boolean) as string[],
      example: false,
      createdAt: today,
      numixCode: row.code || undefined,
      sourceUrl: row.source_url || undefined,
      tdsUrl: tdsPath || undefined,
      mixRatio: row.mix_ratio || undefined,
      packNote: note || undefined,
    };

    usedIds.add(id);
    usedSlugs.add(slug);
    newProducts.push(product);
  }

  const allProducts = [...retained, ...newProducts];
  fs.writeFileSync(PRODUCTS_EXTRA, JSON.stringify(allProducts, null, 2));
  fs.writeFileSync(PRICE_LIST, `${priceListRows.join("\n")}\n`);

  console.log(`\nImport summary:`);
  console.log(`  Added ${newProducts.length} new Numix products`);
  console.log(`  Updated ${updatedExisting.length} existing shop kits with TDS/metadata`);
  console.log(`  Skipped ${skippedDuplicates.length} (kept / duplicate):`);
  for (const dup of skippedDuplicates) console.log(`    - ${dup}`);
  console.log(`  Total in products-extra.json: ${allProducts.length}`);
  console.log(`\nPrice list → ${PRICE_LIST}`);
  console.log(`Fill prices, then: npx tsx scripts/import-numix.ts --prices-only`);
}

main().catch(console.error);
