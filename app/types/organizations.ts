// Types for the single-row organization/company master (ADR 0015 §4),
// aligned with the backend (OrganizationDto). `officialCurrency`/
// `referenceCurrency` are FK refs serialized as the `_Uuid`/`_Display`/`_Code`
// flat triple (hub ADR 0014), same convention as `PaymentDto.plan`.

/**
 * Which fees manually granted subsidies may cover (hub ADR 0041 §1).
 * Referral-reward subsidies always apply, whatever the mode.
 */
export const SUBSIDY_MODES = ['DISABLED', 'MONTHLY', 'INSCRIPTION', 'MONTHLY_AND_INSCRIPTION'] as const
export type SubsidyMode = typeof SUBSIDY_MODES[number]

export interface OrganizationDto {
  uuid: string
  name: string
  legalName: string | null
  taxIdentifier: string | null
  logoKey: string | null
  whatsapp: string | null
  instagram: string | null
  facebook: string | null
  officialCurrency_Uuid?: string | null
  officialCurrency_Display?: string | null
  /** The country's legal tender (VES) — facturación/reportes fiscales. */
  officialCurrency_Code?: string | null
  referenceCurrency_Uuid?: string | null
  referenceCurrency_Display?: string | null
  /** Pricing/quoting currency (USD per ADR 0008) — what plans/commissions/prizes are denominated in. */
  referenceCurrency_Code?: string | null
  /**
   * Auto-approves "regular" commissions (no campaign attribution) straight
   * to APPROVED at calculation time, skipping the gerencia comercial queue
   * — a campaign-linked commission always stays manual regardless of this
   * setting (hub plan competitive-commission-rules, V171).
   */
  autoApproveCommissions: boolean
  /** State of the Registro Mercantil — `{{org.registryState}}` in the contracts (V181). */
  registryState: string | null
  /** City where contracts are signed — `{{org.city}}`. */
  signingCity: string | null
  /** Coverage area of the allies network — `{{org.serviceArea}}`. */
  serviceArea: string | null
  /** Institutional address — `{{org.address}}`, footer of the contracts (V217). */
  address: string | null
  /** Contact email — `{{org.email}}`. */
  email: string | null
  /** Contact phones as printed in the contracts — `{{org.phones}}`. */
  phones: string | null
  /** Authorized signatory of the company — `{{org.signatoryName}}` in the contracts (V219). */
  signatoryName: string | null
  /** Document type of the signatory: J, V, E, G or P. */
  signatoryDocumentType: string | null
  /** Document number of the signatory; with the type forms `{{org.signatoryDocument}}`. */
  signatoryDocumentNumber: string | null
  /** Position of the signatory — `{{org.signatoryPosition}}`. */
  signatoryPosition: string | null
  /** Publishes nombre comercial / razón social / RIF on GET /v1/public/organization (contact data is always public). */
  publicIdentityVisible: boolean
  /** Which public allies the login allies card counts; `HIDDEN` hides it (ADR 0042, V265). */
  alliesCounterMode: AlliesCounterMode
  alliesCounterMode_Display?: string | null
  /** Below this number of public allies the login shows a generic phrase instead of the figure. */
  alliesCounterMin: number
  /** What the login members card counts; `HIDDEN` hides it (ADR 0042). */
  membersCounterMode: MembersCounterMode
  membersCounterMode_Display?: string | null
  /** Below this count the login shows a generic phrase instead of the figure. */
  membersCounterMin: number
  /** Fees that manual subsidies may cover (hub ADR 0041); referral rewards ignore it. */
  subsidyMode?: SubsidyMode
}

/**
 * Which public allies the login allies counter counts (ADR 0042): professional (segment
 * B2P), commercial (B2B) or both.
 */
export type AlliesCounterMode = 'HIDDEN' | 'PROFESSIONAL' | 'COMMERCIAL' | 'COMMERCIAL_AND_PROFESSIONAL'

/** What the public members counter of the login counts (ADR 0042). */
export type MembersCounterMode = 'HIDDEN' | 'MEMBERS' | 'MEMBERS_AND_BENEFICIARIES'

/** A currency stripped to what an unprivileged caller needs — no uuid, no active flag. */
export interface OrganizationCurrencyRef {
  code: string
  symbol: string
  decimalPlaces: number
}

/**
 * Response of GET /v1/organizations/currencies — the org's two system
 * currencies only, open to any authenticated caller regardless of role
 * (unlike `OrganizationDto`, which requires `ORGANIZATION_VIEW`). Either
 * field can be `null` if the org hasn't configured that currency yet.
 */
export interface OrganizationCurrenciesDto {
  official: OrganizationCurrencyRef | null
  reference: OrganizationCurrencyRef | null
}

/** Body of PUT /v1/admin/organizations/me. `officialCurrencyUuid`/`referenceCurrencyUuid` omitted (undefined) leave the existing value unchanged. */
export interface OrganizationUpdateRequest {
  name: string
  legalName?: string
  taxIdentifier?: string
  logoKey?: string
  whatsapp?: string
  instagram?: string
  facebook?: string
  officialCurrencyUuid?: string
  referenceCurrencyUuid?: string
  autoApproveCommissions: boolean
  registryState?: string
  signingCity?: string
  serviceArea?: string
  address?: string
  email?: string
  phones?: string
  signatoryName?: string
  signatoryDocumentType?: string
  signatoryDocumentNumber?: string
  signatoryPosition?: string
  publicIdentityVisible: boolean
  alliesCounterMode: AlliesCounterMode
  alliesCounterMin: number
  membersCounterMode: MembersCounterMode
  membersCounterMin: number
  /** Omitted (undefined) leaves the stored mode unchanged. */
  subsidyMode?: SubsidyMode
}

/**
 * Response of GET /v1/public/organization/contact (no authentication), also the
 * `contact` block of GET /v1/public/organization. Always public.
 */
export interface PublicOrganizationContactDto {
  address: string | null
  email: string | null
  phones: string | null
  whatsapp: string | null
  instagram: string | null
  facebook: string | null
}

/**
 * Response of GET /v1/public/organization (no authentication). The identity is
 * `null` unless the admin ticked "public identity": `name` is the commercial
 * name, `legalName` the registered one (razón social), `taxIdentifier` the RIF.
 */
export interface PublicOrganizationDto {
  name: string | null
  legalName: string | null
  taxIdentifier: string | null
  contact: PublicOrganizationContactDto
}

/**
 * Response of GET /v1/public/organization/stats (no authentication, ADR 0042): the
 * login counters. The backend applies the configured minimum, so `count` is `null`
 * while the real figure is below it (show a generic phrase) and also when the card is
 * hidden (`visible = false`).
 */
export interface PublicOrganizationStatsDto {
  allies: {
    visible: boolean
    count: number | null
    mode: Exclude<AlliesCounterMode, 'HIDDEN'> | null
  }
  members: {
    visible: boolean
    count: number | null
    mode: Exclude<MembersCounterMode, 'HIDDEN'> | null
  }
}
