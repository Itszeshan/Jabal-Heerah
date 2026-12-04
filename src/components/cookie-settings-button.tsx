"use client";

export function CookieSettingsButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="hover:underline"
      onClick={() => {
        localStorage.removeItem("jah-cookie-v1");
        window.dispatchEvent(new Event("jah-cookie"));
        window.scrollTo({ top: 0, behavior: "smooth" });
      }}
    >
      {label}
    </button>
  );
}
