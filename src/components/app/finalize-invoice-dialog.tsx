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
import {
  isIssueDateAllowed,
  isoDateFromToday,
  issueDateRange,
  proposedIssueDate,
} from "@/lib/dates";
import { cn } from "@/lib/utils";

interface FinalizeInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Set on a reopened draft, which keeps its number. */
  invoiceNumber: string | null | undefined;
  /** Proposed when it lies within the limits; otherwise the dialog proposes today. */
  suggestedIssueDate: string | undefined;
  /** `undefined` = today → the server stamps its own. */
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
  suggestedIssueDate,
  onConfirm,
}: FinalizeInvoiceDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <FinalizeDialogBody
          invoiceNumber={invoiceNumber}
          suggestedIssueDate={suggestedIssueDate}
          onConfirm={onConfirm}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Mounted only while the dialog is open, so every opening starts with the proposal.
function FinalizeDialogBody({
  invoiceNumber,
  suggestedIssueDate,
  onConfirm,
}: Pick<
  FinalizeInvoiceDialogProps,
  "invoiceNumber" | "suggestedIssueDate" | "onConfirm"
>) {
  const t = useTranslations("invoices.form.finalize");
  const inputId = useId();
  const hintId = useId();
  // Ausstellungsdatum: any day of the current year up to today, for a reopened
  // invoice also of the year of its number
  const today = isoDateFromToday();
  const { min, numberYear } = issueDateRange(invoiceNumber, today);
  const [issueDate, setIssueDate] = useState(() =>
    proposedIssueDate(suggestedIssueDate, invoiceNumber, today)
  );
  // min/max only bind the picker. A typed date can lie outside, and the field is
  // empty while a typed date is incomplete.
  const allowed = isIssueDateAllowed(issueDate, invoiceNumber, today);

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
          value={issueDate}
          onChange={(e) => setIssueDate(e.target.value)}
          aria-invalid={!allowed}
          aria-describedby={hintId}
        />
        <p
          id={hintId}
          className={cn(
            "text-xs",
            allowed ? "text-muted-foreground" : "text-destructive"
          )}
        >
          {numberYear
            ? t("issueDateHintReopened", { year: numberYear })
            : t("issueDateHint")}
        </p>
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
        <AlertDialogAction
          disabled={!allowed}
          onClick={() => onConfirm(issueDate === today ? undefined : issueDate)}
        >
          {t("confirm")}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
