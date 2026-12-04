export type Locale = "en" | "ar";

export type Localized = {
  en: string;
  ar: string;
};

export type Variant = {
  id: string;
  label: Localized;
  price: number;
  compareAtPrice?: number;
  /** Price is not shown; buyers ask on WhatsApp. `price` is 0 when set. */
  priceOnRequest?: boolean;
  sku: string;
  inStock: boolean;
};

export type Product = {
  id: string;
  slug: string;
  name: Localized;
  brand: string;
  category: string;
  subcategory: string;
  description: Localized;
  images: string[];
  variants: Variant[];
  featured: boolean;
  tags: string[];
  example: boolean;
  hidden?: boolean;
  createdAt: string;
  tdsUrl?: string;
  mixRatio?: string;
  sourceUrl?: string;
};

export type Category = {
  id: string;
  slug: string;
  name: Localized;
  description: Localized;
  featured: boolean;
  count?: number;
};

export type Brand = {
  id: string;
  slug: string;
  name: string;
  description: Localized;
  count?: number;
  /** `/brands/<slug>.webp`, set by the importer from `data/brand-logos.csv`. */
  logo?: string;
  /** Background the logo is drawn for; "dark" for white or light artwork. */
  logoBackground?: "light" | "dark";
};

export type Service = {
  id: string;
  slug: string;
  name: Localized;
  short: Localized;
  body: Localized;
  startingPrice: number | null;
  duration: Localized;
  image: string;
  featured: boolean;
};

export type FaqItem = {
  id: string;
  question: Localized;
  answer: Localized;
  placeholder: boolean;
};

export type AboutContent = {
  title: Localized;
  body: Localized;
  photos: string[];
};
