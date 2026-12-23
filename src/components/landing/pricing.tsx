import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { AnimatedSection } from "@/components/landing/animated-section";

type PlanKey = "free" | "pro" | "selfHosted";

const planMeta: Record<
  PlanKey,
  // No href = the plan can't be booked: no plan or billing logic exists yet.
  { href: string | null; external: boolean; variant: "outline" | "default" }
> = {
  free: { href: "/auth/register", external: false, variant: "default" },
  pro: { href: null, external: false, variant: "outline" },
  selfHosted: {
    href: "https://github.com/Pr0degie/invoiceflow",
    external: true,
    variant: "outline",
  },
};

export async function Pricing() {
  const t = await getTranslations("landing.pricing");

  const plans = (Object.keys(planMeta) as PlanKey[]).map((key) => ({
    key,
    name: t(`plans.${key}.name`),
    description: t(`plans.${key}.description`),
    price: t(`plans.${key}.price`),
    period: key !== "selfHosted" ? t(`plans.${key}.period`) : null,
    features: t.raw(`plans.${key}.features`) as string[],
    cta: t(`plans.${key}.cta`),
    ...planMeta[key],
  }));

  return (
    <section id="pricing" className="py-20 md:py-28">
      <div className="container mx-auto max-w-6xl px-4">
        {/* Section header */}
        <AnimatedSection className="mb-12 md:mb-16 max-w-2xl mx-auto text-center">
          <h2 className="text-4xl md:text-5xl font-semibold tracking-tight leading-tight mb-4">
            {t("eyebrow")}
          </h2>
          <p className="text-muted-foreground text-lg leading-relaxed">
            {t("sub")}
          </p>
        </AnimatedSection>

        {/* Cards grid */}
        <AnimatedSection delay={100} className="grid md:grid-cols-3 gap-6 md:gap-8">
          {plans.map((plan) => (
            <div
              key={plan.key}
              className={cn(
                "flex flex-col rounded-xl border p-6 md:p-8",
                plan.href
                  ? "border-border/60 bg-card"
                  : "border-dashed border-border bg-muted/30"
              )}
            >
              {/* Plan header */}
              <div className="mb-6">
                <div className="mb-1 flex items-center gap-2">
                  <h3 className="font-semibold text-lg">{plan.name}</h3>
                  {!plan.href && <Badge variant="secondary">{t("planned")}</Badge>}
                </div>
                <p className="text-sm text-muted-foreground mb-5">
                  {plan.description}
                </p>
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-bold tracking-tight">
                    {plan.price}
                  </span>
                  {plan.period && (
                    <span className="text-muted-foreground text-sm">
                      {plan.period}
                    </span>
                  )}
                </div>
              </div>

              {/* Feature list */}
              <ul className="flex-1 space-y-3 mb-8">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-center gap-2.5">
                    <Check className="size-4 text-primary shrink-0" />
                    <span className="text-sm text-foreground">{feature}</span>
                  </li>
                ))}
              </ul>

              {/* CTA */}
              {plan.href ? (
                <Link
                  href={plan.href}
                  className="w-full"
                  {...(plan.external
                    ? { target: "_blank", rel: "noopener noreferrer" }
                    : {})}
                >
                  <Button variant={plan.variant} className="w-full" size="lg">
                    {plan.cta}
                  </Button>
                </Link>
              ) : (
                <Button variant={plan.variant} className="w-full" size="lg" disabled>
                  {plan.cta}
                </Button>
              )}
            </div>
          ))}
        </AnimatedSection>
      </div>
    </section>
  );
}
