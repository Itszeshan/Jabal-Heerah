/**
 * Import Kapci Coatings products from manifest CSV
 * Run: npx tsx scripts/import-kapci.ts
 */
import fs from "fs";
import path from "path";
import sharp from "sharp";

const MANIFEST_PART1 = "/tmp/kapci_extract/part1/products_manifest.csv";
const MANIFEST_PART2 = "/tmp/kapci_extract/part2/products_manifest.csv";
const IMAGES_PART1 = "/tmp/kapci_extract/part1/images";
const IMAGES_PART2 = "/tmp/kapci_extract/part2/images";
const OUTPUT_DIR = path.join(process.cwd(), "public/products/kapci");
const PRODUCTS_EXTRA = path.join(process.cwd(), "data/products-extra.json");

const CATEGORY_MAP: Record<string, string> = {
  "Primers": "primers",
  "Putties / Body Fillers": "body-fillers",
  "Fillers / Surfacers": "body-fillers",
  "Ancillaries / Surface Preparation": "other",
  "Ancillaries / Blend-in": "other",
  "Mixing Systems (Basecoats / 2K Acrylics)": "spray-paints",
  "Hardeners": "clear-coats",
  "Thinners / Reducers": "thinners",
  "Clearcoats": "clear-coats",
  "Nitrocellulose Topcoats": "spray-paints",
  "Synthetic Enamel / TPA Topcoats": "spray-paints",
  "Polishes": "polishing",
};

// All products use "kapci" as brand - systems are product lines under Kapci Coatings
const BRAND = "kapci";

interface ManifestRow {
  system: string;
  category: string;
  code: string;
  name: string;
  description: string;
  filename: string;
  relpath: string;
  image_px: string;
  image_format: string;
  background: string;
  filesize_bytes: string;
  pack_hint: string;
  page_url: string;
  source_image_url: string;
  tds_url: string;
  msds_url: string;
  download_ok: string;
  sha256: string;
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
  variants: Array<{
    id: string;
    label: { en: string; ar: string };
    price: number;
    priceOnRequest: boolean;
    sku: string;
    inStock: boolean;
  }>;
  featured: boolean;
  tags: string[];
  example: boolean;
  createdAt: string;
  kapciSystem?: string;
  kapciCode?: string;
  sourceUrl?: string;
}

function parseCSV(content: string): ManifestRow[] {
  const lines = content.trim().split("\n");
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
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function generateId(system: string, code: string): string {
  const prefix = system.toLowerCase();
  return `jah-${prefix}-${code.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;
}

function generateSlug(system: string, name: string, code: string): string {
  const prefix = system.toLowerCase();
  return `${prefix}-${code.toLowerCase().replace(/[^a-z0-9]/g, "-")}-${slugify(name)}`;
}

function generateSKU(system: string, code: string): string {
  return `JAH-${system.toUpperCase()}-${code.toUpperCase()}`;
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

async function main() {
  // Create output directory
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  // Read manifest (both zips contain the same full manifest)
  const manifest = fs.readFileSync(MANIFEST_PART1, "utf-8");
  const allRows = parseCSV(manifest);

  console.log(`Found ${allRows.length} products in manifests`);

  // Read existing products-extra.json
  const existingProducts: Product[] = JSON.parse(
    fs.readFileSync(PRODUCTS_EXTRA, "utf-8")
  );
  
  // Filter out existing Kapci catalog products (keep Glory Abrasives and manual Kapci products)
  // Remove products that have kapciSystem field (from previous imports) or match the pattern
  const nonKapciProducts = existingProducts.filter(p => {
    // Keep the manually-added Kapci putty products
    if (p.id === "jah-kapci-putty-3-5kg" || p.id === "jah-kapci-putty-1-85kg") {
      return true;
    }
    // Remove any product with kapciSystem (from catalog import)
    if ((p as any).kapciSystem) {
      return false;
    }
    // Remove products matching any Kapci system pattern
    if (p.id.match(/^jah-(kapci|prima|dima|latico|refinix)-/)) {
      return false;
    }
    return true;
  });

  const newProducts: Product[] = [];
  const today = new Date().toISOString().split("T")[0];
  
  for (const row of allRows) {
    const system = row.system;
    const category = CATEGORY_MAP[row.category] || "other";
    
    const id = generateId(system, row.code);
    const slug = generateSlug(system, row.name, row.code);
    
    // Handle image conversion - KAPCI in part1, others in part2
    const imageBaseDir = system === "KAPCI" ? IMAGES_PART1 : IMAGES_PART2;
    const systemFolder = system.toLowerCase();
    const srcImagePath = path.join(imageBaseDir, systemFolder, row.filename);
    const destFilename = `${slug}.webp`;
    const destImagePath = path.join(OUTPUT_DIR, destFilename);
    
    let imageConverted = false;
    if (fs.existsSync(srcImagePath)) {
      imageConverted = await convertImage(srcImagePath, destImagePath);
    } else {
      console.warn(`Image not found: ${srcImagePath}`);
    }
    
    const imagePath = imageConverted ? `/products/kapci/${destFilename}` : "";
    
    // Format system name for display
    const systemName = system === "KAPCI" ? "Kapci" : `Kapci ${system.charAt(0) + system.slice(1).toLowerCase()}`;
    const displayName = `${systemName} ${row.code} ${row.name}`;
    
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
        en: row.description || `${row.name}. Part of the ${system} automotive refinish system by Kapci Coatings.`,
        ar: `[AR_PLACEHOLDER] ${row.description || row.name}`,
      },
      images: imagePath ? [imagePath] : [],
      variants: [
        {
          id: `${id}-default`,
          label: { en: "Standard", ar: "قياسي" },
          price: 0,
          priceOnRequest: true,
          sku: generateSKU(system, row.code),
          inStock: false,
        },
      ],
      featured: false,
      tags: [BRAND, category, system.toLowerCase(), row.code.toLowerCase()],
      example: false,
      createdAt: today,
      kapciSystem: system,
      kapciCode: row.code,
      sourceUrl: row.page_url,
    };
    
    newProducts.push(product);
  }

  // Combine with existing products
  const allProducts = [...nonKapciProducts, ...newProducts];
  
  // Write updated products-extra.json
  fs.writeFileSync(
    PRODUCTS_EXTRA,
    JSON.stringify(allProducts, null, 2)
  );
  
  console.log(`Added ${newProducts.length} Kapci products`);
  console.log(`Total products in products-extra.json: ${allProducts.length}`);
  
  // Copy manifest to data folder for reference
  const manifestDest = path.join(process.cwd(), "data/kapci-products-manifest.csv");
  fs.writeFileSync(manifestDest, manifest);
  console.log(`Manifest saved to ${manifestDest}`);
}

main().catch(console.error);
