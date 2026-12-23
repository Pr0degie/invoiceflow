"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isoDateFromToday, issueDateRange } from "@/lib/dates";

interface FinalizeInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Set on a reopened draft, which keeps its number. */
  invoiceNumber: string | null | undefined;
  /** `undefined` = no override → the server stamps its own today. */
  onConfirm: (issueDate: string | undefined) => void;
}

/**
 * Finalize confirmation — after this the invoice is immutable. Used by the
 * detail view, the list's row menu and "Save & finalize" in the invoice form.
 */
export function FinalizeInvoiceDialog({
  open,
  onOpenChange,
  invoiceNumber,
  onConfirm,
}: FinalizeInvoiceDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <FinalizeDialogBody invoiceNumber={invoiceNumber} onConfirm={onConfirm} />
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Mounted only while the dialog is open, so every opening starts with today.
function FinalizeDialogBody({
  invoiceNumber,
  onConfirm,
}: Pick<FinalizeInvoiceDialogProps, "invoiceNumber" | "onConfirm">) {
  const t = useTranslations("invoices.form.finalize");
  const inputId = useId();
  const [issueDate, setIssueDate] = useState("");

  // Ausstellungsdatum: today unless overridden (current year up to today,
  // a reopened invoice also the year of its number)
  const today = isoDateFromToday();
  const { min, numberYear } = issueDateRange(invoiceNumber, today);

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{t("title")}</AlertDialogTitle>
        <AlertDialogDescription>{t("description")}</AlertDialogDescription>
      </AlertDialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor={inputId}>{t("issueDateLabel")}</Label>
        <Input
          id={inputId}
          type="date"
          min={min}
          max={today}
          value={issueDate || today}
          onChange={(e) => setIssueDate(e.target.value)}
        />
        <p className="text-xs text-muted-foreground">
          {numberYear
            ? t("issueDateHintReopened", { year: numberYear })
            : t("issueDateHint")}
        </p>
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
        <AlertDialogAction onClick={() => onConfirm(issueDate || undefined)}>
          {t("confirm")}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
