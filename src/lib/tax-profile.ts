import type { components } from "@/lib/api/schema";

type UserDto = components["schemas"]["UserDto"];

// Mirrors the backend's finalization gate: complete postal address plus at
// least one of Steuernummer / USt-IdNr. (§ 14 Abs. 4 UStG), and the phone
// number the E-Rechnung requires.
export function isTaxProfileComplete(me: UserDto | null | undefined): boolean {
  if (!me) return false;
  const hasTaxId = !!(me.taxNumber || me.vatId);
  return (
    hasTaxId &&
    !!me.street &&
    !!me.postalCode &&
    !!me.city &&
    !!me.country &&
    !!me.phone
  );
}
