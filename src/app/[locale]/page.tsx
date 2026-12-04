import type { Metadata } from "next";
import Image from "next/image";
import { PendingImage } from "@/components/pending-image";
import { Clock, MapPin, Phone, Storefront, WhatsappLogo, Wrench } from "@phosphor-icons/react/ssr";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { site } from "../../../config/site";
import { BrandMedia, brandWellClass } from "@/components/brand-media";
import { HomeCarousel, type HomeSlide } from "@/components/home-carousel";
import { ServiceMark } from "@/components/service-icon";
import { ShelfExplorer } from "@/components/shelf-explorer";
import { JsonLd } from "@/components/json-ld";
import { MapEmbed, mapLink } from "@/components/map-embed";
import { ProductCard } from "@/components/product-card";
import { buttonClass, Container } from "@/components/ui";
import { VisionToggle } from "@/components/vision-toggle";
import { HeroCar } from "@/components/hero-car";
import { HeroTitle } from "@/components/hero-title";
import { Link } from "@/i18n/navigation";
import {
  brandName,
  getBrands,
  getCategories,
  getProducts,
  getService,
  getServices,
  hasExampleProducts,
  minPrice,
  saleProducts,
  text,
} from "@/lib/catalog";
import { formatAed } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { localBusinessJsonLd } from "@/lib/schema";
import { waUrl } from "@/lib/whatsapp";
import type { Locale } from "@/types/content";

const activityIds = ["colour-matching", "denting", "polishing"] as const;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const loc = locale as Locale;
  const t = await getTranslations({ locale: loc, namespace: "meta" });
  return {
    ...pageMetadata(loc, "", t("homeTitle"), t("homeDescription")),
    title: { absolute: site.name[loc] },
  };
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const loc = locale as Locale;
  setRequestLocale(loc);
  const t = await getTranslations("home");
  const common = await getTranslations("common");
  const servicesT = await getTranslations("services");
  const contact = await getTranslations("contact");
  const categories = getCategories().filter((category) => category.featured && (category.count ?? 1) > 0);
  const shelves = categories
    .map((category) => ({
      id: category.id,
      name: text(category.name, loc),
      href: `/shop/${category.slug}`,
      products: getProducts()
        .filter((product) => product.category === category.slug && product.images.some((image) => image.startsWith("/")))
        .slice(0, 6)
        .map((product) => ({
          href: `/product/${product.slug}`,
          name: text(product.name, loc),
          image: product.images.find((image) => image.startsWith("/")) ?? "",
        })),
    }))
    .filter((shelf) => shelf.products.length > 0);
  const colour = getService("colour-matching");
  const products = getProducts().filter((product) => product.featured).slice(0, 4);
  const services = getServices().filter((service) => service.featured);
  const brands = [...getBrands()].sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 8);
  const sales = saleProducts().slice(0, 2);
  const newest = [...getProducts()]
    .filter((product) => product.images.some((image) => image.startsWith("/")) && product.brand !== "other" && product.brand !== "generic")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || Number(b.id.replace(/\D/g, "")) - Number(a.id.replace(/\D/g, "")))[0];
  const slides: HomeSlide[] = [
    ...products
      .filter((product) => product.images.some((image) => image.startsWith("/")) && minPrice(product) != null)
      .slice(0, 2)
      .map((product) => ({
        id: `deal-${product.id}`,
        kind: "highlight" as const,
        href: `/product/${product.slug}`,
        title: text(product.name, loc),
        body: brandName(product.brand),
        image: product.images.find((image) => image.startsWith("/")) ?? "",
        meta: formatAed(minPrice(product) ?? 0, loc),
        cta: t("bestDealCta"),
      })),
    ...sales.map((product) => {
      const variant = product.variants.find((item) => item.compareAtPrice != null && item.compareAtPrice > item.price) ?? product.variants[0];
      return {
        id: product.id,
        kind: "sale" as const,
        href: `/product/${product.slug}`,
        title: text(product.name, loc),
        body: brandName(product.brand),
        image: product.images.find((image) => image.startsWith("/")) ?? "",
        meta: formatAed(variant?.price ?? minPrice(product) ?? 0, loc),
        compare: variant?.compareAtPrice ? formatAed(variant.compareAtPrice, loc) : undefined,
        cta: t("viewProduct"),
      };
    }),
    {
      id: "national-day",
      kind: "offers" as const,
      href: waUrl(
        "Hello - National Day offer (2–31 Dec): colour match 20% off / full body paint material 25% off (Jabal Al Heerah website)",
      ),
      title: t("nationalDayOffersTitle"),
      body: t("nationalDayOffersBody"),
      image: "",
      meta: t("nationalDayDates"),
      cta: t("nationalDayCta"),
      external: true,
    },
    ...(newest
      ? [
          {
            id: "new-stock",
            kind: "new" as const,
            href: "/shop?sort=newest",
            title: t("newTitle"),
            body: t("newBody"),
            image: newest.images.find((image) => image.startsWith("/")) ?? "",
            meta: brandName(newest.brand),
            cta: t("viewNew"),
          },
        ]
      : []),
    ...activityIds.flatMap((id) => {
      const service = services.find((item) => item.id === id);
      if (!service) return [];
      return [
        {
          id: service.id,
          kind: "activity" as const,
          href: `/services/${service.slug}`,
          title: text(service.name, loc),
          body: text(service.short, loc),
          image: service.image,
          meta: "",
          cta: servicesT("book"),
        },
      ];
    }),
  ];

  return (
    <>
      <JsonLd data={localBusinessJsonLd(loc)} />
      <section className="relative isolate min-h-[calc(100dvh-6rem)] overflow-hidden bg-charcoal text-white">
        <Image
          src="/home/hero-stage.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-charcoal/70 via-charcoal/30 to-transparent rtl:bg-gradient-to-l" />
        <Container className="relative grid min-h-[calc(100dvh-6rem)] content-between gap-10 pt-6 pb-10 md:py-14 lg:content-start lg:pt-8">
          {/* z-10 so the opened vision panel covers the buttons below it on lg. */}
          <div className="relative z-10 lg:w-1/2 lg:pe-6">
            <HeroTitle name={site.name[loc]} tagline={site.tagline[loc]} locale={loc} />
            <VisionToggle label={t("visionButton")} title={t("visionTitle")} text={t("vision")} />
          </div>
          {/* Buttons stand on the stage floor: right above the car on phones, by the car's tyres on lg. */}
          <div className="flex flex-col gap-6 lg:contents">
            <div className="flex flex-wrap gap-3 lg:absolute lg:start-4 lg:bottom-[14%]">
              <Link href="/shop" className={buttonClass("inverse")}>
                <Storefront size={18} weight="regular" aria-hidden />
                {t("shopCta")}
              </Link>
              <Link href="/services" className={buttonClass("inverse")}>
                <Wrench size={18} weight="regular" aria-hidden />
                {t("serviceCta")}
              </Link>
            </div>
            <HeroCar
              alt={t("carAlt")}
              pickLabel={t("carPick")}
              names={{
                lightGrey: t("carColours.lightGrey"),
                white: t("carColours.white"),
                black: t("carColours.black"),
                red: t("carColours.red"),
                blue: t("carColours.blue"),
                orange: t("carColours.orange"),
                green: t("carColours.green"),
                gold: t("carColours.gold"),
              }}
            />
          </div>
        </Container>
      </section>

      {hasExampleProducts() ? (
        <p className="border-b border-line bg-white py-3 text-sm">
          <Container>{common("sampleBanner")}</Container>
        </p>
      ) : null}

      <section className="accident-banner relative isolate overflow-hidden bg-charcoal text-white">
        <div className="absolute inset-0">
          <Image
            src="/home/camry-before-after.webp"
            alt=""
            fill
            sizes="100vw"
            className="accident-banner-photo object-cover object-[center_40%]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-charcoal/95 via-charcoal/35 to-transparent md:bg-gradient-to-r md:from-charcoal/90 md:via-charcoal/40 md:to-transparent rtl:md:bg-gradient-to-l" />
          <div
            className="accident-banner-shine pointer-events-none absolute inset-y-0 start-0 w-1/4 bg-gradient-to-r from-orange/15 to-transparent rtl:bg-gradient-to-l"
            aria-hidden
          />
        </div>
        <Container className="relative grid min-h-[34rem] content-end gap-10 py-12 md:min-h-[40rem] md:grid-cols-[minmax(0,26rem)_1fr] md:content-end md:pb-14 md:pt-20 lg:min-h-[44rem]">
          <div className="accident-banner-copy max-w-xl rounded-sm bg-charcoal/55 p-5 backdrop-blur-sm md:p-6">
            <p className="inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-orange">
              <span className="accident-banner-mark size-1.5 rounded-full bg-orange" aria-hidden />
              {t("accidentLabel")}
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white md:text-4xl lg:text-[2.75rem] lg:leading-tight">
              {t("accidentTitle")}
            </h2>
            <p className="mt-4 max-w-md text-base leading-7 text-white/85">{t("accidentBody")}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a
                href={waUrl("Hello - accident car repair price (Jabal Al Heerah website)")}
                className={buttonClass("primary")}
                target="_blank"
                rel="noopener noreferrer"
              >
                <WhatsappLogo size={18} weight="regular" aria-hidden />
                {common("whatsapp")}
              </a>
              <a href={`tel:${site.phoneTel}`} className={buttonClass("inverse")} aria-label={t("accidentCall")}>
                <Phone size={18} weight="regular" aria-hidden />
                <span dir="ltr" className="tabular-nums">
                  {site.phoneDisplay}
                </span>
              </a>
            </div>
          </div>
          <div className="accident-banner-tags pointer-events-none relative min-h-[4rem] md:min-h-[16rem]" aria-hidden>
            <p className="accident-banner-before absolute start-0 top-0 bg-black/70 px-3 py-1.5 text-xs font-semibold tracking-[0.18em] text-white uppercase md:start-[6%] md:top-[14%]">
              {t("accidentBefore")}
            </p>
            <p className="accident-banner-after absolute end-0 top-0 bg-orange px-3 py-1.5 text-xs font-semibold tracking-[0.18em] text-white uppercase md:end-[8%] md:top-auto md:bottom-[18%]">
              {t("accidentAfter")}
            </p>
            <div className="accident-banner-split absolute inset-y-[8%] start-1/2 hidden w-0.5 -translate-x-1/2 bg-gradient-to-b from-transparent via-white to-transparent md:block" />
          </div>
        </Container>
        <span className="sr-only">{t("accidentAlt")}</span>
      </section>

      <section className="py-12 md:py-16">
        <Container className="space-y-6">
          <h2 className="sr-only">{t("carouselTitle")}</h2>
          <aside className="national-day relative overflow-hidden text-white" aria-labelledby="national-day-title">
            <div className="absolute inset-0 grid grid-cols-[0.22fr_1fr]" aria-hidden>
              <div className="national-day-red bg-[#c8102e]" />
              <div className="grid grid-rows-3">
                <div className="national-day-band-green bg-[#00732f]" />
                <div className="national-day-band-white bg-white" />
                <div className="national-day-band-black bg-black" />
              </div>
            </div>
            <div className="national-day-stripes absolute inset-x-0 top-0 z-10 h-1 opacity-90" aria-hidden />
            <div
              className="national-day-glow pointer-events-none absolute -end-10 top-1/4 z-10 size-64 rounded-full bg-white/20 blur-3xl"
              aria-hidden
            />
            <div
              className="national-day-glow national-day-glow-delay pointer-events-none absolute -bottom-16 start-1/3 z-10 size-52 rounded-full bg-[#c8102e]/35 blur-3xl"
              aria-hidden
            />
            <div className="relative z-20 grid gap-8 p-5 md:grid-cols-[1.05fr_0.95fr] md:p-8 lg:gap-10 lg:p-10">
              <div className="national-day-rise flex flex-col justify-center">
                <div className="flex flex-wrap items-center gap-4">
                  <svg
                    className="national-day-flag h-16 w-[96px] overflow-hidden rounded-sm shadow-[0_10px_28px_rgb(0_0_0_/0.28)] ring-2 ring-white/80 md:h-24 md:w-[144px]"
                    viewBox="0 0 12 6"
                    role="img"
                    aria-label={t("nationalDayFlagAlt")}
                  >
                    <title>{t("nationalDayFlagAlt")}</title>
                    <rect width="12" height="2" y="0" fill="#00732f" />
                    <rect width="12" height="2" y="2" fill="#ffffff" />
                    <rect width="12" height="2" y="4" fill="#000000" />
                    <rect width="3" height="6" x="0" fill="#c8102e" />
                  </svg>
                  <p className="national-day-badge inline-flex items-center gap-2 rounded-sm bg-black px-3 py-1.5 text-xs font-semibold tracking-wide text-white uppercase ring-2 ring-white/30">
                    <span className="national-day-dot size-1.5 rounded-full bg-[#c8102e]" aria-hidden />
                    {t("nationalDayLabel")}
                  </p>
                </div>
                <h3
                  id="national-day-title"
                  className="mt-5 text-4xl font-semibold tracking-tight text-white drop-shadow-[0_2px_8px_rgb(0_0_0_/0.35)] md:text-5xl"
                >
                  <span className="rounded-sm bg-black/55 px-2 py-1 box-decoration-clone">{t("nationalDayTitle")}</span>
                </h3>
                <p className="mt-3 inline-flex w-fit bg-[#c8102e] px-3 py-1 text-sm font-semibold tabular-nums text-white shadow-lg">
                  {t("nationalDayDates")}
                </p>
                <a
                  href={waUrl(
                    "Hello - National Day offer (2–31 Dec): colour match 20% off / full body paint material 25% off (Jabal Al Heerah website)",
                  )}
                  className="national-day-cta mt-6 inline-flex w-fit items-center gap-2 bg-white px-5 py-3 text-sm font-semibold text-black shadow-lg transition hover:bg-[#00732f] hover:text-white"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <WhatsappLogo size={18} weight="regular" aria-hidden />
                  {t("nationalDayCta")}
                </a>
              </div>
              <div className="grid gap-3 self-center">
                <div className="national-day-deal national-day-deal-a border-2 border-white/40 bg-[#00732f] p-4 shadow-xl md:p-5">
                  <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="national-day-pct text-4xl font-semibold tabular-nums text-white md:text-5xl">20%</span>
                    <span className="national-day-discount rounded-sm bg-white px-2.5 py-1 text-sm font-bold tracking-[0.14em] text-[#00732f] uppercase md:text-base">
                      {t("nationalDayMatchDiscount")}
                    </span>
                  </p>
                  <p className="mt-3 text-base font-semibold text-white">{t("nationalDayMatchTitle")}</p>
                  <p className="mt-1 text-sm leading-6 text-white/90">{t("nationalDayMatchBody")}</p>
                </div>
                <div className="national-day-deal national-day-deal-b border-2 border-white/40 bg-[#c8102e] p-4 shadow-xl md:p-5">
                  <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="national-day-pct text-4xl font-semibold tabular-nums text-white md:text-5xl">25%</span>
                    <span className="national-day-discount rounded-sm bg-white px-2.5 py-1 text-sm font-bold tracking-[0.14em] text-[#c8102e] uppercase md:text-base">
                      {t("nationalDayMaterialDiscount")}
                    </span>
                  </p>
                  <p className="mt-3 text-base font-semibold text-white">{t("nationalDayMaterialTitle")}</p>
                  <p className="mt-1 text-sm leading-6 text-white/90">{t("nationalDayMaterialBody")}</p>
                </div>
              </div>
            </div>
          </aside>
          <HomeCarousel
            slides={slides}
            dir={loc === "ar" ? "rtl" : "ltr"}
            labels={{
              sale: t("saleLabel"),
              highlight: t("highlightLabel"),
              offers: t("nationalDayLabel"),
              activity: t("activityLabel"),
              fresh: t("newLabel"),
              previous: t("previous"),
              next: t("next"),
              position: t.raw("slidePosition") as string,
            }}
          />
        </Container>
      </section>

      <section className="pb-12 md:pb-16">
        <Container>
          <h2 className="text-3xl font-semibold tracking-tight">{t("categoriesTitle")}</h2>
          <div className="mt-6">
            <ShelfExplorer shelves={shelves} openLabel={t("openShelf")} />
          </div>
        </Container>
      </section>

      {products.length ? (
        <section className="pb-12 md:pb-16">
          <Container>
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-3xl font-semibold tracking-tight">{t("productsTitle")}</h2>
              <Link href="/shop" className="text-sm font-semibold text-orange-ink">
                {t("productsLink")}
              </Link>
            </div>
            <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} locale={loc} />
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      {colour?.image ? (
        <section className="bg-white">
          <Link href={`/services/${colour.slug}`} className="grid lg:grid-cols-2">
            <span className="relative block min-h-72 bg-well">
              <PendingImage src={colour.image} alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
            </span>
            <span className="flex flex-col justify-center px-4 py-12 md:px-12">
              <h2 className="max-w-md text-3xl font-semibold tracking-tight md:text-4xl">{text(colour.name, loc)}</h2>
              <p className="mt-3 max-w-md text-base leading-relaxed text-muted">{text(colour.short, loc)}</p>
            </span>
          </Link>
        </section>
      ) : null}

      <section className="bg-white py-12 md:py-16">
        <Container>
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-3xl font-semibold tracking-tight">{t("servicesTitle")}</h2>
            <Link href="/services" className="text-sm font-semibold text-orange-ink">
              {t("servicesLink")}
            </Link>
          </div>
          <ol className="mt-6 border-b border-line">
            {services.map((service) => (
              <li key={service.id} className="grid gap-3 border-t border-line py-5 sm:grid-cols-[2.5rem_1fr_auto] sm:items-center">
                <ServiceMark id={service.id} />
                <div>
                  <h3 className="text-lg font-semibold">{text(service.name, loc)}</h3>
                  <p className="mt-1 max-w-xl text-sm leading-6 text-muted">{text(service.short, loc)}</p>
                </div>
                <Link href={`/services/${service.slug}`} className={buttonClass("secondary")}>
                  {servicesT("book")}
                </Link>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="py-12 md:py-16">
        <Container>
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-3xl font-semibold tracking-tight">{t("brandsTitle")}</h2>
            <Link href="/brands" className="text-sm font-semibold text-orange-ink">
              {t("brandsLink")}
            </Link>
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {brands.map((brand) => {
              return (
              <li key={brand.id}>
                <Link href={`/shop?brand=${brand.slug}`} className="shelf-card block">
                  <span className={`${brandWellClass(brand)} relative block aspect-[4/3] border-b border-line`}>
                    <BrandMedia brand={brand} alt="" sizes="(min-width: 1024px) 20vw, 50vw" />
                  </span>
                  <span className="flex flex-col items-center px-3 py-3 text-center">
                    <span className="text-sm font-semibold">{brand.name}</span>
                    {brand.count != null ? <span className="mt-1 text-xs tabular-nums text-muted">{common("results", { count: brand.count })}</span> : null}
                  </span>
                </Link>
              </li>
              );
            })}
          </ul>
        </Container>
      </section>

      <section className="bg-white">
        <div className="grid lg:grid-cols-2">
          <div className="px-4 py-12 md:px-8 md:py-16 lg:px-12">
            <h2 className="text-3xl font-semibold tracking-tight">{t("locationTitle")}</h2>
            <dl className="mt-6 max-w-md">
              <div className="flex gap-4 border-b border-line py-4">
                <span className="flex size-10 shrink-0 items-center justify-center border border-line bg-well" aria-hidden>
                  <MapPin size={20} weight="regular" />
                </span>
                <div>
                  <dt className="text-xs font-semibold text-muted">{contact("address")}</dt>
                  <dd className="mt-1 text-sm leading-6">{site.address[loc]}</dd>
                </div>
              </div>
              <div className="flex gap-4 border-b border-line py-4">
                <span className="flex size-10 shrink-0 items-center justify-center border border-line bg-well" aria-hidden>
                  <Clock size={20} weight="regular" />
                </span>
                <div>
                  <dt className="text-xs font-semibold text-muted">{contact("hours")}</dt>
                  <dd className="mt-1 whitespace-pre-line text-sm leading-6">{site.hours[loc]}</dd>
                </div>
              </div>
              <div className="flex gap-4 py-4">
                <span className="flex size-10 shrink-0 items-center justify-center border border-line bg-well" aria-hidden>
                  <Phone size={20} weight="regular" />
                </span>
                <div>
                  <dt className="text-xs font-semibold text-muted">{contact("phone")}</dt>
                  <dd className="mt-1">
                    <a href={`tel:${site.phoneTel}`} dir="ltr" className="inline-block text-base font-semibold tabular-nums tracking-tight">
                      {site.phoneDisplay}
                    </a>
                  </dd>
                </div>
              </div>
            </dl>
            <div className="mt-2 flex flex-wrap gap-3">
              <a href={`tel:${site.phoneTel}`} className={buttonClass("dark")}>
                <Phone size={18} weight="regular" aria-hidden />
                {common("call")}
              </a>
              <a href={mapLink()} className={buttonClass("secondary")} target="_blank" rel="noopener noreferrer">
                {contact("openMap")}
              </a>
            </div>
          </div>
          <MapEmbed title={t("mapTitle")} />
        </div>
      </section>

      <section className="bg-charcoal text-white">
        <Container className="py-10">
          <p className="max-w-3xl text-2xl font-semibold leading-snug md:text-3xl">{common("walkIn")}</p>
        </Container>
      </section>
    </>
  );
}
