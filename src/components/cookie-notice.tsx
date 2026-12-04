"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { Link } from "@/i18n/navigation";

const KEY = "jah-cookie-v1";

function subscribe(onStoreChange: () => void) {
  window.addEventListener("jah-cookie", onStoreChange);
  return () => window.removeEventListener("jah-cookie", onStoreChange);
}

function getSnapshot() {
  return localStorage.getItem(KEY) ?? "";
}

function save(value: string) {
  localStorage.setItem(KEY, value);
  window.dispatchEvent(new Event("jah-cookie"));
}

export function CookieNotice() {
  const t = useTranslations("cookie");
  const stored = useSyncExternalStore(subscribe, getSnapshot, () => "unknown");
  if (stored) return null;

  return (
    <div className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-sm font-semibold">{t("title")}</p>
          <p className="text-sm">{t("text")}</p>
          <p className="text-sm">
            <Link href="/privacy" className="underline">
              {t("privacy")}
            </Link>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <button
            type="button"
            className="min-h-11 bg-charcoal px-4 text-sm font-semibold text-white"
            onClick={() => save("all")}
          >
            {t("acceptAll")}
          </button>
          <button
            type="button"
            className="min-h-11 border border-line bg-white px-4 text-sm font-semibold text-ink"
            onClick={() => save("necessary")}
          >
            {t("necessaryOnly")}
          </button>
        </div>
      </div>
    </div>
  );
}
