import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(process.cwd()),
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async redirects() {
    return [
      {
        source: "/:locale(en|ar)/product/alva-thinner-blue-1usg",
        destination: "/:locale/product/alva-gp-thinner",
        permanent: true,
      },
      {
        source: "/:locale(en|ar)/product/alva-thinner-blue-drum",
        destination: "/:locale/product/alva-gp-thinner",
        permanent: true,
      },
      {
        source: "/:locale(en|ar)/product/dewalt-devilbiss-spray-gun-gti-pro-lite-dig-te10-12-13-blu",
        destination: "/:locale/product/devilbiss-spray-gun-gti-pro-lite-dig-te10-12-13-blu",
        permanent: true,
      },
      {
        source: "/:locale(en|ar)/product/kapci-polyester-putty-350-1-85kg",
        destination: "/:locale/product/kapci-polyester-putty",
        permanent: true,
      },
      {
        source: "/:locale(en|ar)/product/kapci-polyester-putty-3-5kg",
        destination: "/:locale/product/kapci-polyester-putty",
        permanent: true,
      },
      {
        source: "/:locale(en|ar)/product/kapci-polyester-putty-grey-350-1-85kg",
        destination: "/:locale/product/kapci-polyester-putty",
        permanent: true,
      },
    ];
  },
};

export default withNextIntl(nextConfig);
