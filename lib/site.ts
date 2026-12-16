/**
 * Owner and contact details shown on the legal pages and in the footer.
 * Every "[FILL IN]" must be replaced before launch: the privacy policy and terms
 * are not valid without a real owner and a way to reach them.
 */
export const SITE = {
  name: "Intrinsic",
  /** Legal owner: your full legal name, or your company's registered name. */
  owner: "[FILL IN: owner's legal name or company name]",
  /** Where the owner is based or the company is registered, e.g. "California, USA". */
  ownerLocation: "[FILL IN: state/country]",
  /** A monitored email address for privacy and legal questions. */
  contactEmail: "[FILL IN: contact email]",
  /** Law that governs the terms, e.g. "the State of California, USA". */
  governingLaw: "[FILL IN: governing law]",
  /** Minimum age to use the site. */
  minimumAge: 13,
  /** Date the current versions of the policy and terms took effect. */
  legalUpdated: "[FILL IN: effective date]",
} as const;
