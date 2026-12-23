"use client";

import { useFormatter, useLocale } from "next-intl";
import { formatDistanceToNow } from "date-fns";
import { de, enUS } from "date-fns/locale";
import { parseApiDate } from "@/lib/dates";

export function useFormatCurrency() {
  const format = useFormatter();
  return (amount: number) =>
    format.number(amount, { style: "currency", currency: "EUR" });
}

export function useFormatDate() {
  const format = useFormatter();
  return (date: Date | string) =>
    format.dateTime(parseApiDate(date), { dateStyle: "medium" });
}

export function useFormatRelative() {
  const locale = useLocale();
  return (date: Date | string) =>
    formatDistanceToNow(parseApiDate(date), {
      addSuffix: true,
      locale: locale === "de" ? de : enUS,
    });
}
