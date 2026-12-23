"use client";

import { Link } from "@/i18n/navigation";
import { Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme-toggle";
import { Logo } from "@/components/brand/logo";

export function Header() {
  const t = useTranslations("common");

  const navLinks = [
    { name: t("nav.features"), href: "#features" },
    { name: t("nav.pricing"), href: "#pricing" },
    { name: t("nav.docs"), href: "#" },
  ];

  return (
    <header className="sticky top-0 z-50 border-b border-border/50 bg-background/80 backdrop-blur-md">
      <div className="container mx-auto max-w-6xl px-4">
        <div className="flex h-14 items-center justify-between gap-4">
          {/* Logo */}
          <Link
            href="/"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="shrink-0"
          >
            <Logo />
          </Link>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-6">
            {navLinks.map(({ name, href }) => (
              <Link
                key={name}
                href={href}
                className="text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                {name}
              </Link>
            ))}
          </nav>

          {/* Desktop actions */}
          <div className="hidden md:flex items-center gap-2">
            <ThemeToggle />
            <Link href="/auth/login">
              <Button variant="ghost" size="sm">
                {t("actions.signIn")}
              </Button>
            </Link>
            <Link href="/auth/register">
              <Button size="sm">{t("actions.getStarted")}</Button>
            </Link>
          </div>

          {/* Mobile actions */}
          <div className="flex md:hidden items-center gap-1">
            <ThemeToggle />
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={t("nav.openMenu")}>
                  <Menu className="size-4" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72 p-0">
                {/* Sheet header with logo */}
                <div className="flex items-center px-5 py-4 border-b border-border/50">
                  <Logo />
                </div>

                {/* Nav links */}
                <nav className="flex flex-col px-3 py-3">
                  {navLinks.map(({ name, href }) => (
                    <SheetClose key={name} asChild>
                      <Link
                        href={href}
                        className="px-3 py-2.5 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                      >
                        {name}
                      </Link>
                    </SheetClose>
                  ))}
                </nav>

                {/* CTA buttons */}
                <div className="px-5 pt-2 pb-6 border-t border-border/50 mt-2 flex flex-col gap-2">
                  <SheetClose asChild>
                    <Link href="/auth/login">
                      <Button variant="outline" className="w-full">
                        {t("actions.signIn")}
                      </Button>
                    </Link>
                  </SheetClose>
                  <SheetClose asChild>
                    <Link href="/auth/register">
                      <Button className="w-full">{t("actions.getStarted")}</Button>
                    </Link>
                  </SheetClose>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}
