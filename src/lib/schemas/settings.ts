import { z } from "zod";

// Limits mirror invoice-api (UpdateProfileDto, docs/api-contract.md). Beyond them
// the API answers a 400 the form can't attach to a field, so they are caught
// here. Messages are codes, "<code>" or "<code>:<max>", that the settings view
// translates (app.settings.errors.*).
const text = (max: number) => z.string().trim().max(max, `tooLong:${max}`);

/** Identifiers are often typed in groups; the API counts the spaces, too. */
const compact = (value: string) => value.replace(/\s/g, "");
const identifier = (max: number) =>
  z.string().transform(compact).pipe(z.string().max(max, `tooLong:${max}`));

const SENDER_ADDRESS_MAX = 200;

export const profileSchema = z.object({
  name: text(200).min(2, "nameTooShort"),
});

export const senderSchema = z.object({
  senderName: text(200),
});

export const taxSchema = z
  .object({
    taxNumber: text(50),
    vatId: identifier(20),
    isSmallBusiness: z.boolean(),
    street: text(200),
    postalCode: text(20),
    city: text(100),
    country: text(100),
    phone: text(30),
    iban: identifier(34).refine(
      (v) => v === "" || /^[A-Za-z]{2}[0-9]{2}[A-Za-z0-9]{10,30}$/.test(v),
      "iban"
    ),
    bic: identifier(11),
    bankName: text(100),
  })
  .superRefine((values, ctx) => {
    // Each part can be valid while the address composed from them is not
    if (composeSenderAddress(values).length > SENDER_ADDRESS_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["street"],
        message: `addressTooLong:${SENDER_ADDRESS_MAX}`,
      });
    }
  });

export type TaxFormValues = z.infer<typeof taxSchema>;

// The invoice sender-address prefill (DefaultSenderAddress) is derived from the
// structured tax address so there's a single source of truth for the postal address.
export function composeSenderAddress(v: {
  street: string;
  postalCode: string;
  city: string;
  country: string;
}): string {
  const cityLine = `${v.postalCode} ${v.city}`.trim();
  return [v.street.trim(), cityLine, v.country.trim()]
    .filter((line) => line.length > 0)
    .join("\n");
}
