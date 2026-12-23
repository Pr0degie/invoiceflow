"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useSwitchLocale } from "@/i18n/use-switch-locale";
import { signOut } from "next-auth/react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { toast } from "sonner";
import { Check, Eye, EyeOff } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { isTaxProfileComplete } from "@/lib/tax-profile";
import {
  composeSenderAddress,
  profileSchema,
  senderSchema,
  taxSchema,
  type TaxFormValues,
} from "@/lib/schemas/settings";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ApiError, isDemoAccountError } from "@/lib/api/errors";
import { useMe, useUpdateProfile, useChangePassword, useDeleteAccount } from "@/lib/api/hooks/useMe";

const TABS = ["profile", "sender", "tax", "security", "language"] as const;
type Tab = (typeof TABS)[number];

function isValidTab(s: string | null): s is Tab {
  return TABS.includes(s as Tab);
}

function taxDefaults(me?: {
  taxNumber?: string | null;
  vatId?: string | null;
  isSmallBusiness?: boolean;
  street?: string | null;
  postalCode?: string | null;
  city?: string | null;
  country?: string | null;
  phone?: string | null;
  iban?: string | null;
  bic?: string | null;
  bankName?: string | null;
}): TaxFormValues {
  return {
    taxNumber: me?.taxNumber ?? "",
    vatId: me?.vatId ?? "",
    isSmallBusiness: me?.isSmallBusiness ?? true,
    street: me?.street ?? "",
    postalCode: me?.postalCode ?? "",
    city: me?.city ?? "",
    country: me?.country ?? "",
    phone: me?.phone ?? "",
    iban: me?.iban ?? "",
    bic: me?.bic ?? "",
    bankName: me?.bankName ?? "",
  };
}

type FieldProblem = { message?: string } | undefined;

// The schemas report codes ("tooLong:50"), see src/lib/schemas/settings.ts
function FieldError({ error }: { error: FieldProblem }) {
  const t = useTranslations("app.settings.errors");
  if (!error?.message) return null;
  const [code, max] = error.message.split(":");
  return (
    <p className="mt-1 text-xs text-destructive">
      {t(code as "tooLong", { max: Number(max) })}
    </p>
  );
}

// --- Tab: Profile ---

function ProfileTab() {
  const t = useTranslations("app.settings");
  const { data: me, isLoading } = useMe();
  const updateProfile = useUpdateProfile();

  const {
    register,
    reset,
    handleSubmit,
    formState: { isDirty, errors },
  } = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: { name: me?.name ?? "" },
  });

  useEffect(() => {
    if (me?.name != null) reset({ name: me.name });
  }, [me?.name, reset]);

  async function onSubmit(values: z.infer<typeof profileSchema>) {
    await updateProfile.mutateAsync({ name: values.name });
    reset(values);
    toast.success(t("profile.saved"));
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-4 w-48 mt-1" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("profile.title")}</CardTitle>
        <CardDescription>{t("profile.description")}</CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="profile-name">{t("profile.name")}</Label>
            <Input
              id="profile-name"
              {...register("name")}
              placeholder={t("profile.namePlaceholder")}
            />
            <FieldError error={errors.name} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-email">{t("profile.email")}</Label>
            <Input
              id="profile-email"
              type="email"
              value={me?.email ?? ""}
              readOnly
              className="bg-muted text-muted-foreground cursor-default"
            />
            <p className="text-xs text-muted-foreground">{t("profile.emailNote")}</p>
          </div>
        </CardContent>
        <CardFooter className="justify-end border-t bg-muted/30">
          <Button
            type="submit"
            disabled={!isDirty || updateProfile.isPending}
          >
            {updateProfile.isPending ? t("profile.saving") : t("profile.save")}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// --- Tab: Sender defaults ---

function SenderTab() {
  const t = useTranslations("app.settings");
  const { data: me, isLoading } = useMe();
  const updateProfile = useUpdateProfile();

  const {
    register,
    reset,
    handleSubmit,
    formState: { isDirty, errors },
  } = useForm<z.infer<typeof senderSchema>>({
    resolver: zodResolver(senderSchema),
    defaultValues: {
      senderName: me?.defaultSenderName ?? "",
    },
  });

  useEffect(() => {
    reset({
      senderName: me?.defaultSenderName ?? "",
    });
  }, [me?.defaultSenderName, reset]);

  async function onSubmit(values: z.infer<typeof senderSchema>) {
    await updateProfile.mutateAsync({
      defaultSenderName: values.senderName,
    });
    reset(values);
    toast.success(t("sender.saved"));
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-4 w-64 mt-1" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("sender.title")}</CardTitle>
        <CardDescription>{t("sender.description")}</CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit(onSubmit)}>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sender-name">{t("sender.name")}</Label>
            <Input
              id="sender-name"
              {...register("senderName")}
              placeholder={t("sender.namePlaceholder")}
            />
            <FieldError error={errors.senderName} />
          </div>
          <p className="text-muted-foreground text-sm">{t("sender.addressHint")}</p>
        </CardContent>
        <CardFooter className="justify-end border-t bg-muted/30">
          <Button
            type="submit"
            disabled={!isDirty || updateProfile.isPending}
          >
            {updateProfile.isPending ? t("sender.saving") : t("sender.save")}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// --- Tab: Taxes & invoice data (Steuern & Rechnungsdaten) ---

function TaxTab() {
  const t = useTranslations("app.settings");
  const { data: me, isLoading } = useMe();
  const updateProfile = useUpdateProfile();

  const {
    register,
    reset,
    handleSubmit,
    watch,
    setValue,
    formState: { isDirty, errors },
  } = useForm<TaxFormValues>({
    resolver: zodResolver(taxSchema),
    defaultValues: taxDefaults(me ?? undefined),
  });

  useEffect(() => {
    if (me) reset(taxDefaults(me));
  }, [me, reset]);

  const isSmallBusiness = watch("isSmallBusiness");
  const complete = isTaxProfileComplete(me);

  async function onSubmit(values: TaxFormValues) {
    // "" clears a field on the backend; null would leave it unchanged
    await updateProfile.mutateAsync({
      taxNumber: values.taxNumber,
      vatId: values.vatId,
      isSmallBusiness: values.isSmallBusiness,
      street: values.street,
      postalCode: values.postalCode,
      city: values.city,
      country: values.country,
      phone: values.phone,
      // Keep the invoice sender-address prefill in sync with the structured address.
      defaultSenderAddress: composeSenderAddress(values),
      iban: values.iban,
      bic: values.bic,
      bankName: values.bankName,
    });
    reset(values);
    toast.success(t("tax.saved"));
  }

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-64 mt-1" />
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {!complete && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-400">
          {t("tax.incompleteHint")}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("tax.title")}</CardTitle>
          <CardDescription>{t("tax.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tax-number">{t("tax.taxNumber")}</Label>
              <Input
                id="tax-number"
                {...register("taxNumber")}
                placeholder="143/262/12345"
              />
              <FieldError error={errors.taxNumber} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tax-vatid">{t("tax.vatId")}</Label>
              <Input id="tax-vatid" {...register("vatId")} placeholder="DE123456789" />
              <FieldError error={errors.vatId} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("tax.taxIdNote")}</p>

          <div className="flex items-start justify-between gap-4 rounded-lg border p-4">
            <div className="space-y-1">
              <Label htmlFor="tax-small-business">{t("tax.smallBusiness")}</Label>
              <p className="text-sm text-muted-foreground">
                {isSmallBusiness
                  ? t("tax.smallBusinessOn")
                  : t("tax.smallBusinessOff")}
              </p>
            </div>
            <Switch
              id="tax-small-business"
              checked={isSmallBusiness}
              onCheckedChange={(checked) =>
                setValue("isSmallBusiness", checked, { shouldDirty: true })
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("tax.addressTitle")}</CardTitle>
          <CardDescription>{t("tax.addressDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tax-street">{t("tax.street")}</Label>
            <Input id="tax-street" {...register("street")} placeholder="Musterstraße 42" />
            <FieldError error={errors.street} />
          </div>
          <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
            <div className="space-y-1.5">
              <Label htmlFor="tax-zip">{t("tax.postalCode")}</Label>
              <Input id="tax-zip" {...register("postalCode")} placeholder="80331" />
              <FieldError error={errors.postalCode} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tax-city">{t("tax.city")}</Label>
              <Input id="tax-city" {...register("city")} placeholder="München" />
              <FieldError error={errors.city} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tax-country">{t("tax.country")}</Label>
            <Input id="tax-country" {...register("country")} placeholder="Deutschland" />
            <FieldError error={errors.country} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="tax-phone">{t("tax.phone")}</Label>
            <Input id="tax-phone" {...register("phone")} placeholder="+49 89 1234567" />
            <FieldError error={errors.phone} />
          </div>
          <p className="text-muted-foreground text-xs">{t("tax.eRechnungHint")}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("tax.bankTitle")}</CardTitle>
          <CardDescription>{t("tax.bankDescription")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="tax-iban">{t("tax.iban")}</Label>
            <Input id="tax-iban" {...register("iban")} placeholder="DE89 3704 0044 0532 0130 00" />
            <FieldError error={errors.iban} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tax-bic">{t("tax.bic")}</Label>
              <Input id="tax-bic" {...register("bic")} placeholder="COBADEFFXXX" />
              <FieldError error={errors.bic} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tax-bank">{t("tax.bankName")}</Label>
              <Input id="tax-bank" {...register("bankName")} placeholder="Commerzbank" />
              <FieldError error={errors.bankName} />
            </div>
          </div>
        </CardContent>
        <CardFooter className="justify-end border-t bg-muted/30">
          <Button type="submit" disabled={!isDirty || updateProfile.isPending}>
            {updateProfile.isPending ? t("tax.saving") : t("tax.save")}
          </Button>
        </CardFooter>
      </Card>
    </form>
  );
}

// --- Tab: Security ---

// Module-level on purpose: a component defined inside SecurityTab is a new type
// on every render, so its input was remounted and lost the focus after the
// first character.
function PasswordInput({
  id,
  label,
  visible,
  onToggle,
  registration,
}: {
  id: string;
  label: string;
  visible: boolean;
  onToggle: () => void;
  registration: UseFormRegisterReturn;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          {...registration}
          className="pr-10"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={onToggle}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}

function SecurityTab() {
  const t = useTranslations("app.settings");
  const changePassword = useChangePassword();
  const [show, setShow] = useState({ current: false, new: false, confirm: false });

  const schema = useMemo(
    () =>
      z
        .object({
          current: z.string().min(1).max(128, t("errors.tooLong", { max: 128 })),
          newPassword: z
            .string()
            .min(8, t("security.errors.passwordTooShort"))
            .max(128, t("errors.tooLong", { max: 128 })),
          confirm: z.string().min(1),
        })
        .refine((d) => d.newPassword === d.confirm, {
          path: ["confirm"],
          message: t("security.errors.passwordMismatch"),
        }),
    [t]
  );

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { isDirty, errors },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { current: "", newPassword: "", confirm: "" },
  });

  async function onSubmit(values: z.infer<typeof schema>) {
    try {
      await changePassword.mutateAsync({
        currentPassword: values.current,
        newPassword: values.newPassword,
      });
      reset({ current: "", newPassword: "", confirm: "" });
      toast.success(t("security.saved"));
    } catch (err) {
      if (err instanceof ApiError && err.isBadRequest) {
        const body = err.body as { error?: string } | null;
        if (body?.error === "invalid_current_password") {
          setError("current", {
            type: "server",
            message: t("security.errors.invalidCurrent"),
          });
          return;
        }
      }
      toast.error(
        isDemoAccountError(err) ? t("demoAccountLocked") : t("security.error")
      );
    }
  }

  function toggle(field: keyof typeof show) {
    setShow((prev) => ({ ...prev, [field]: !prev[field] }));
  }

  return (
    <Card>
      <form onSubmit={handleSubmit(onSubmit)}>
        <CardHeader>
          <CardTitle>{t("security.title")}</CardTitle>
          <CardDescription>{t("security.description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PasswordInput
            id="pw-current"
            label={t("security.current")}
            visible={show.current}
            onToggle={() => toggle("current")}
            registration={register("current")}
          />
          {errors.current && (
            <p className="text-sm text-destructive">{errors.current.message}</p>
          )}
          <PasswordInput
            id="pw-new"
            label={t("security.new")}
            visible={show.new}
            onToggle={() => toggle("new")}
            registration={register("newPassword")}
          />
          {errors.newPassword && (
            <p className="text-sm text-destructive">{errors.newPassword.message}</p>
          )}
          <PasswordInput
            id="pw-confirm"
            label={t("security.confirm")}
            visible={show.confirm}
            onToggle={() => toggle("confirm")}
            registration={register("confirm")}
          />
          {errors.confirm && (
            <p className="text-sm text-destructive">{errors.confirm.message}</p>
          )}
        </CardContent>
        <CardFooter className="justify-end border-t bg-muted/30">
          <Button type="submit" disabled={!isDirty || changePassword.isPending}>
            {changePassword.isPending ? t("security.saving") : t("security.save")}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}

// --- Tab: Language ---

function LanguageTab() {
  const t = useTranslations("app.settings");
  const locale = useLocale();
  const switchLocale = useSwitchLocale();

  const locales = [
    { code: "en", label: t("language.en") },
    { code: "de", label: t("language.de") },
  ] as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("language.title")}</CardTitle>
        <CardDescription>{t("language.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
          {locales.map(({ code, label }) => (
            <button
              key={code}
              onClick={() => switchLocale(code)}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors",
                locale === code
                  ? "border-foreground bg-foreground/5 text-foreground"
                  : "border-input text-muted-foreground hover:border-foreground/40 hover:text-foreground"
              )}
            >
              {locale === code && <Check className="size-3.5 shrink-0" />}
              {label}
            </button>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

// --- Danger zone ---

function DangerZone() {
  const t = useTranslations("app.settings");
  const { data: user } = useMe();
  const deleteAccount = useDeleteAccount();
  const [open, setOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");

  function handleOpenChange(next: boolean) {
    if (!next) setConfirmEmail("");
    setOpen(next);
  }

  async function handleDelete() {
    try {
      await deleteAccount.mutateAsync();
      await signOut({ callbackUrl: "/auth/login" });
    } catch (err) {
      toast.error(
        isDemoAccountError(err) ? t("demoAccountLocked") : t("danger.error")
      );
    }
  }

  return (
    <Card className="border-destructive/50">
      <CardHeader>
        <CardTitle className="text-destructive">{t("danger.title")}</CardTitle>
        <CardDescription>{t("danger.description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-medium">{t("danger.deleteAccount")}</p>
          <p className="text-sm text-muted-foreground">{t("danger.deleteDescription")}</p>
        </div>
        <AlertDialog open={open} onOpenChange={handleOpenChange}>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="shrink-0">
              {t("danger.deleteAccount")}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t("danger.confirmTitle")}</AlertDialogTitle>
              <AlertDialogDescription>{t("danger.confirmDescription")}</AlertDialogDescription>
            </AlertDialogHeader>
            <Input
              placeholder={t("danger.confirmEmailPlaceholder")}
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              type="email"
              autoComplete="off"
            />
            <AlertDialogFooter>
              <AlertDialogCancel>{t("danger.cancel")}</AlertDialogCancel>
              <Button
                variant="destructive"
                disabled={confirmEmail !== user?.email || deleteAccount.isPending}
                onClick={handleDelete}
              >
                {deleteAccount.isPending ? "…" : t("danger.confirmAction")}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

// --- Main export ---

export function SettingsView() {
  const tPages = useTranslations("app.pages");
  const tSettings = useTranslations("app.settings");
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const activeTab: Tab = isValidTab(searchParams.get("tab"))
    ? (searchParams.get("tab") as Tab)
    : "profile";

  function setTab(tab: Tab) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", tab);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="max-w-2xl space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">
        {tPages("settings")}
      </h1>

      {/* Tab navigation — scrollable on mobile */}
      <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
        <div className="flex min-w-max border-b">
          {TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setTab(tab)}
              className={cn(
                "shrink-0 px-4 py-2.5 -mb-px text-sm font-medium border-b-2 transition-colors whitespace-nowrap",
                activeTab === tab
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/50"
              )}
            >
              {tSettings(`tabs.${tab}` as `tabs.${Tab}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Active tab content */}
      <div>
        {activeTab === "profile" && (
          <ProfileTab />
        )}
        {activeTab === "sender" && <SenderTab />}
        {activeTab === "tax" && <TaxTab />}
        {activeTab === "security" && <SecurityTab />}
        {activeTab === "language" && <LanguageTab />}
      </div>

      {/* Danger zone — always visible at the bottom */}
      <DangerZone />
    </div>
  );
}
