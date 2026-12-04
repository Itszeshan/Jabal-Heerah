/**
 * Import Numix (National Paints UAE) products from manifest CSV
 * Run: npx tsx scripts/import-numix.ts
 * 
 * This script imports products from /tmp/numix_extract/ and also handles
 * re-applying prices from data/numix-price-list.csv when run with --prices-only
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
  "Putties": "body-fillers",
  "Basecoats": "spray-paints",
  "Topcoats": "spray-paints",
  "Magic Color Paint": "spray-paints",
  "Primers": "primers",
  "Clearcoats": "clear-coats",
  "Bedliners": "bed-liners",
  "Hardeners": "clear-coats",
  "Thinners & Solvents": "thinners",
  "Paint Additives": "other",
  "Color Tools & Equipment": "spray-guns",
};

const BRAND = "numix";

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
}

function parseCSV(content: string): ManifestRow[] {
  const source = content.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = source.trim().split("\n");
  const headers = parseCSVLine(lines[0]);
  
  return lines.slice(1).map(line => {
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
  return code ? `${base}-${slugify(code)}` : base;
}

async function convertImage(
  srcPath: string,
  destPath: string
): Promise<boolean> {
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
  const slugName = slugify(filename.replace(/\.pdf$/i, "")) + ".pdf";
  const slugPath = path.join(TDS_DIR, slugName);
  if (fs.existsSync(slugPath)) return slugPath;
  return null;
}

const EXISTING_PRODUCT_MAP: Record<string, string> = {
  "JAH-NUMIX-2K-EASY-SANDING-PRIMER": "jah-numix-2k-easy-sanding-primer-grey",
  "JAH-NUMIX-POLYESTER-PUTTY": "jah-numix-polyester-putty-beige-3-6kg",
  "JAH-NUMIX-MS-700": "jah-numix-ms700-clearcoat-hardener",
  "JAH-NUMIX-204": "jah-numix-204-slow-thinner",
  "JAH-NUMIX-2K-HS-ANTI-SCRATCH-CLEAR": "jah-numix-anti-scratch-clearcoat-hardener",
};

async function main() {
  const pricesOnly = process.argv.includes("--prices-only");
  
  if (pricesOnly) {
    console.log("Re-applying prices from numix-price-list.csv...");
    applyPrices();
    return;
  }

  fs.mkdirSync(OUTPUT_IMAGES, { recursive: true });
  fs.mkdirSync(OUTPUT_TDS, { recursive: true });

  const manifest = fs.readFileSync(MANIFEST_CSV, "utf-8");
  const allRows = parseCSV(manifest);

  console.log(`Found ${allRows.length} products in manifest`);

  const existingProducts: Product[] = JSON.parse(
    fs.readFileSync(PRODUCTS_EXTRA, "utf-8")
  );
  
  const existingNumixIds = new Set(
    existingProducts.filter(p => p.brand === BRAND).map(p => p.id)
  );
  console.log(`Found ${existingNumixIds.size} existing Numix products`);

  const newProducts: Product[] = [];
  const updatedProducts: string[] = [];
  const skippedDuplicates: string[] = [];
  const priceListRows: string[] = ["sku,name_en,pack_size,price_aed"];
  const today = new Date().toISOString().split("T")[0];
  
  for (const row of allRows) {
    const existingId = EXISTING_PRODUCT_MAP[row.sku];
    
    if (existingId && existingNumixIds.has(existingId)) {
      skippedDuplicates.push(`${row.sku} (existing: ${existingId})`);
      const existing = existingProducts.find(p => p.id === existingId);
      if (existing) {
        if (row.tds_url && !existing.tdsUrl) {
          const tdsFile = findTdsFile(row.tds_url);
          if (tdsFile) {
            const tdsFilename = `${slugify(row.name_en)}-tds.pdf`;
            const tdsDestPath = path.join(OUTPUT_TDS, tdsFilename);
            fs.copyFileSync(tdsFile, tdsDestPath);
            existing.tdsUrl = `/numix-tds/${tdsFilename}`;
          }
        }
        if (row.mix_ratio && !existing.mixRatio) {
          existing.mixRatio = row.mix_ratio;
        }
        if (row.source_url && !existing.sourceUrl) {
          existing.sourceUrl = row.source_url;
        }
        updatedProducts.push(existingId);
      }
      for (const v of existing?.variants || []) {
        priceListRows.push(`${v.sku},${existing?.name.en || row.name_en},${v.label.en},${v.price || ""}`);
      }
      continue;
    }

    const category = CATEGORY_MAP[row.category] || "other";
    const id = generateId(row.sku);
    const slug = generateSlug(row.name_en, row.code);
    
    let imageConverted = false;
    let imagePath = "";
    
    if (row.image_file) {
      let srcImagePath = path.join(IMAGES_DIR, row.image_file);
      if (!fs.existsSync(srcImagePath)) {
        srcImagePath = path.join(IMAGES_DIR, "tools", row.image_file);
      }
      if (!fs.existsSync(srcImagePath)) {
        srcImagePath = path.join(IMAGES_DIR, "category", row.image_file);
      }
      
      if (fs.existsSync(srcImagePath)) {
        const destFilename = `${slug}.webp`;
        const destImagePath = path.join(OUTPUT_IMAGES, destFilename);
        imageConverted = await convertImage(srcImagePath, destImagePath);
        if (imageConverted) {
          imagePath = `/products/numix/${destFilename}`;
        }
      } else {
        console.warn(`Image not found: ${row.image_file}`);
      }
    }
    
    let tdsPath = "";
    if (row.tds_url) {
      const tdsFile = findTdsFile(row.tds_url);
      if (tdsFile) {
        const tdsFilename = `${slugify(row.name_en)}-tds.pdf`;
        const tdsDestPath = path.join(OUTPUT_TDS, tdsFilename);
        fs.copyFileSync(tdsFile, tdsDestPath);
        tdsPath = `/numix-tds/${tdsFilename}`;
      }
    }
    
    const displayName = row.code 
      ? `Numix ${row.code} ${row.name_en.replace(/^Numix\s*/i, "")}`
      : row.name_en;
    
    const packSizes = row.pack_sizes ? row.pack_sizes.split(/[,;]/).map(s => s.trim()).filter(Boolean) : [];
    
    const variants: Variant[] = packSizes.length > 0
      ? packSizes.map((size, idx) => ({
          id: `${id}-${slugify(size) || idx}`,
          label: { en: size, ar: `[AR] ${size}` },
          price: 0,
          priceOnRequest: true,
          sku: `${row.sku}-${slugify(size).toUpperCase() || idx}`,
          inStock: false,
        }))
      : [{
          id: `${id}-default`,
          label: { en: "Standard", ar: "قياسي" },
          price: 0,
          priceOnRequest: true,
          sku: row.sku,
          inStock: false,
        }];
    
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
        en: row.description_en || `${row.name_en}. Part of the Numix automotive refinish range by National Paints UAE.`,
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
    };
    
    newProducts.push(product);
  }

  const allProducts = [...existingProducts, ...newProducts];
  
  fs.writeFileSync(
    PRODUCTS_EXTRA,
    JSON.stringify(allProducts, null, 2)
  );
  
  fs.writeFileSync(PRICE_LIST, priceListRows.join("\n") + "\n");
  
  console.log(`\nImport summary:`);
  console.log(`  Added ${newProducts.length} new Numix products`);
  console.log(`  Updated ${updatedProducts.length} existing products with TDS/metadata`);
  console.log(`  Skipped ${skippedDuplicates.length} duplicates:`);
  for (const dup of skippedDuplicates) {
    console.log(`    - ${dup}`);
  }
  console.log(`  Total products in products-extra.json: ${allProducts.length}`);
  console.log(`\nPrice list saved to ${PRICE_LIST}`);
  console.log(`Fill in prices and run: npx tsx scripts/import-numix.ts --prices-only`);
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
    const sku = (row as any).sku;
    const price = parseFloat((row as any).price_aed);
    if (sku && !isNaN(price) && price > 0) {
      priceMap.set(sku, price);
    }
  }
  
  const products: Product[] = JSON.parse(
    fs.readFileSync(PRODUCTS_EXTRA, "utf-8")
  );
  
  let updated = 0;
  for (const product of products) {
    if (product.brand !== BRAND) continue;
    for (const variant of product.variants) {
      const price = priceMap.get(variant.sku);
      if (price) {
        variant.price = price;
        variant.priceOnRequest = false;
        updated++;
      }
    }
  }
  
  fs.writeFileSync(
    PRODUCTS_EXTRA,
    JSON.stringify(products, null, 2)
  );
  
  console.log(`Updated ${updated} variant prices`);
}

main().catch(console.error);
