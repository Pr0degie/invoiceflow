"use client";

import { useLocale } from "next-intl";
import { getPathname, usePathname } from "./navigation";
import type { routing } from "./routing";

type Locale = (typeof routing.locales)[number];

/** Switches the language and stays on the current page, including its query. */
export function useSwitchLocale() {
  const locale = useLocale();
  const pathname = usePathname(); // without the locale prefix

  return (next: string) => {
    if (next === locale) return;

    // Persist the choice in next-intl's locale cookie BEFORE navigating.
    // With localePrefix 'as-needed', the default locale ('en') lives at '/'
    // with no prefix; next-intl's locale detection would otherwise redirect a
    // full-page load of '/' back to the previously chosen locale (e.g. '/de').
    document.cookie = `NEXT_LOCALE=${next}; path=/; max-age=31536000; samesite=lax`;

    // Full-page navigation (not client-side router.push): switching locale
    // remounts the [locale] root layout, which re-renders next-themes' anti-flash
    // <script> on the client and trips React 19's "script tag while rendering"
    // console error. A real page load renders that script server-side instead.
    window.location.assign(
      getPathname({ href: pathname, locale: next as Locale }) + window.location.search
    );
  };
}
