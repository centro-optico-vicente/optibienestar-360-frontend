import type { Permission } from '~/types/permissions'
import { ROLES, type UserRole } from '~/types/auth'
import { CATALOGS } from '~/utils/catalog-registry'

// Modelo declarativo del menú de dos niveles (módulo → vista), espejo de los
// permisos: cada hoja declara la llave/rol que exige. Una sola fuente de verdad
// que alimentan tanto el sidebar (acordeón) como las páginas de mosaico por grupo.
//
// - Hoja (NavLeaf): navega directo (Panel, Pagos, Reportes, y cada vista de un grupo).
// - Grupo (NavGroup): se expande/colapsa y ofrece un botón "mosaico" que abre una
//   página con sus vistas en tarjetas (patrón heredado de Catálogos).

/** Una vista navegable. Es también la tarjeta que se pinta en el mosaico. */
export interface NavLeaf {
  /** Default text (es). Fallback when there is no `labelKey`. */
  label: string
  /** i18n key for the label; resolved in `useNav`. Derived catalogs don't have one. */
  labelKey?: string
  to: string
  icon: string
  /** Subtítulo de la tarjeta en el mosaico (por defecto "Gestionar"). */
  description?: string
  /** i18n key for the description; resolved in `useNav`. */
  descriptionKey?: string
  /** Resalta solo con coincidencia exacta de ruta (p.ej. Panel → /dashboard). */
  exact?: boolean
  requires?: Permission | Permission[]
  roles?: UserRole[]
  /** Hidden for these active roles even when nothing else gates the leaf (e.g. the panel for pending roles). */
  hiddenForRoles?: UserRole[]
  /** Shown only while the registration progress says `showCompletionPortal` (hub ADR 0037 §3). */
  registrationPortal?: boolean
  /** Hidden while the organization's subsidy mode is `DISABLED` (hub ADR 0041; `useSubsidySettings`). */
  hiddenWhenSubsidiesDisabled?: boolean
}

/** Roles of a registration still under review (hub ADR 0036 / 0037): no panel, no global menu search. */
export const PENDING_ROLES: readonly UserRole[] = [ROLES.ALLY_PENDING, ROLES.MEMBER_PENDING, ROLES.ADVISOR_PENDING]

/** Un módulo/vertical: agrupa vistas bajo un encabezado colapsable. */
export interface NavGroup {
  /** Slug de ruta para la página de mosaico: /dashboard/modulo/{key}. */
  key: string
  label: string
  /** i18n key for the label; resolved in `useNav`. */
  labelKey?: string
  icon: string
  /** Subtítulo de la página de mosaico del grupo. */
  description?: string
  /** i18n key for the description; resolved in `useNav`. */
  descriptionKey?: string
  /** Sobrescribe el destino del botón mosaico (Datos maestros → /dashboard/catalogs). */
  mosaicTo?: string
  children: NavLeaf[]
}

export type NavEntry = NavLeaf | NavGroup

/** Discrimina grupo vs hoja por la presencia de `children`. */
export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return 'children' in entry
}

// Catálogos que viven en su vertical de negocio (Aliados, Finanzas) y por eso
// NO se repiten en Datos maestros. `currencies` se muda a Finanzas junto con
// Tasas de cambio (mismo dominio multi-moneda, ADR 0015) — hub plan
// payments-unification §"Reorganización de menú".
const CATALOGS_IN_VERTICALS = new Set<string>(['ally-types', 'product-categories', 'professions', 'licensing-bodies', 'advisor-types', 'advisor-ranks', 'banks', 'payment-categories', 'payment-methods', 'currencies'])

// El resto de catálogos alimenta "Datos maestros": derivados del registro, así el
// grupo y su mosaico quedan siempre sincronizados con lo que existe en el sistema.
const catalogChildren: NavLeaf[] = CATALOGS
  .filter(c => !CATALOGS_IN_VERTICALS.has(c.key))
  .map(c => ({
    label: c.label,
    labelKey: c.labelKey,
    to: `/dashboard/catalogs/${c.key}`,
    icon: c.icon,
    // Gated by the catalog's own write key (V33) instead of a hardcoded role
    // list, so a role granted a single catalog sees only that one.
    requires: c.viewPermission,
  }))

export const MAIN_NAV: NavEntry[] = [
  // A pending ally or member has no panel yet (its home is the wizard or its own portal, utils/roleHome.ts).
  { label: 'Panel', labelKey: 'nav.items.panel.label', to: '/dashboard', icon: 'i-lucide-layout-dashboard', exact: true, hiddenForRoles: [...PENDING_ROLES] },
  {
    key: 'afiliaciones',
    label: 'Afiliaciones',
    labelKey: 'nav.groups.afiliaciones.label',
    icon: 'i-lucide-users',
    description: 'Planes, membresías y afiliados del programa.',
    descriptionKey: 'nav.groups.afiliaciones.description',
    children: [
      { label: 'Planes', labelKey: 'nav.items.plans.label', to: '/dashboard/plans', icon: 'i-lucide-package', description: 'Planes de cobertura disponibles.', descriptionKey: 'nav.items.plans.description', requires: 'PLAN_VIEW_ALL' },
      { label: 'Contratos corporativos', labelKey: 'nav.items.corporateContracts.label', to: '/dashboard/corporate-contracts', icon: 'i-lucide-building', description: 'Instituciones con plan Corporativo: modalidad de pago y miembros inscritos.', descriptionKey: 'nav.items.corporateContracts.description', requires: 'CORPORATE_CONTRACT_VIEW_ALL' },
      { label: 'Membresías', labelKey: 'nav.items.memberships.label', to: '/dashboard/memberships', icon: 'i-lucide-badge-check', description: 'Estado y vigencia de las membresías.', descriptionKey: 'nav.items.memberships.description', requires: 'MEMBERSHIP_VIEW_ALL' },
      { label: 'Afiliados', labelKey: 'nav.items.members.label', to: '/dashboard/members', icon: 'i-lucide-users', description: 'Directorio y expedientes de afiliados.', descriptionKey: 'nav.items.members.description', requires: 'MEMBER_VIEW_ALL' },
      { label: 'Subsidios y exoneraciones', labelKey: 'nav.items.subsidies.label', to: '/dashboard/subsidies', icon: 'i-lucide-hand-heart', description: 'Mensualidad o inscripción cubierta total o parcialmente, con motivo y vigencia.', descriptionKey: 'nav.items.subsidies.description', requires: 'SUBSIDY_VIEW_ALL', hiddenWhenSubsidiesDisabled: true },
      { label: 'Solicitudes de afiliación', labelKey: 'nav.items.affiliationRequests.label', to: '/dashboard/affiliation-requests', icon: 'i-lucide-user-plus', description: 'Revisar, corregir y aprobar las afiliaciones de la página pública.', descriptionKey: 'nav.items.affiliationRequests.description', requires: 'AFFILIATION_REQUEST_VIEW_ALL' },
      { label: 'Solicitudes de alianza', labelKey: 'nav.items.allyRequests.label', to: '/dashboard/ally-requests', icon: 'i-lucide-handshake', description: 'Revisar y aprobar los aliados que se registraron solos o por la plantilla.', descriptionKey: 'nav.items.allyRequests.description', requires: 'ALLY_REGISTRATION_VIEW_ALL' },
      // Self-registered advisors (/quiero-ser-asesor) waiting for an operator to verify them.
      { label: 'Solicitudes de asesor', labelKey: 'nav.items.advisorRequests.label', to: '/dashboard/advisor-requests', icon: 'i-lucide-user-round-check', description: 'Verificar a los asesores que se registraron solos.', descriptionKey: 'nav.items.advisorRequests.description', requires: 'ADVISOR_REGISTRATION_VIEW_ALL' },
      { label: 'Reporte de cobros de afiliados', labelKey: 'nav.items.paymentsReport.label', to: '/dashboard/payments/report', icon: 'i-lucide-file-spreadsheet', description: 'Reporte de recaudación y cobros de afiliados.', descriptionKey: 'nav.items.paymentsReport.description', requires: ['PAYMENT_REPORT_GENERATE', 'REPORT_REPORT_GENERATE', 'PAYMENT_VIEW_ALL'] },
    ],
  },
  {
    key: 'aliados',
    label: 'Aliados',
    labelKey: 'nav.groups.alliances.label',
    icon: 'i-lucide-handshake',
    description: 'Red de aliados, su clasificación y sus productos y servicios.',
    descriptionKey: 'nav.groups.alliances.description',
    children: [
      { label: 'Tipos de aliado', labelKey: 'nav.items.allyTypes.label', to: '/dashboard/catalogs/ally-types', icon: 'i-lucide-tags', description: 'Clasificación de los aliados.', descriptionKey: 'nav.items.allyTypes.description', requires: 'ALLY_TYPE_VIEW_ALL' },
      { label: 'Categorías de productos y servicios', labelKey: 'nav.items.productCategories.label', to: '/dashboard/catalogs/product-categories', icon: 'i-lucide-layers', description: 'Categorías de los productos y servicios ofrecidos.', descriptionKey: 'nav.items.productCategories.description', requires: 'PRODUCT_CATEGORY_VIEW_ALL' },
      { label: 'Productos y servicios', labelKey: 'nav.items.products.label', to: '/dashboard/products', icon: 'i-lucide-package-search', description: 'Catálogo maestro de productos y servicios que ofrecen los aliados.', descriptionKey: 'nav.items.products.description', requires: 'PRODUCT_VIEW_ALL' },
      { label: 'Revisión de ofertas', labelKey: 'nav.items.allyProductReview.label', to: '/dashboard/ally-products/pending', icon: 'i-lucide-clipboard-check', description: 'Ofertas de aliados pendientes de aprobar o rechazar.', descriptionKey: 'nav.items.allyProductReview.description', requires: 'ALLY_PRODUCT_APPROVE' },
      { label: 'Profesiones', labelKey: 'nav.items.professions.label', to: '/dashboard/catalogs/professions', icon: 'i-lucide-stethoscope', description: 'Profesiones de los aliados.', descriptionKey: 'nav.items.professions.description', requires: 'PROFESSION_VIEW_ALL' },
      { label: 'Entes emisores de colegiaturas', labelKey: 'nav.items.licensingBodies.label', to: '/dashboard/catalogs/licensing-bodies', icon: 'i-lucide-badge-check', description: 'Organismos que emiten colegiaturas (M.P.P.S., Colegio de Médicos…).', descriptionKey: 'nav.items.licensingBodies.description', requires: 'LICENSING_BODY_VIEW_ALL' },
      { label: 'Aliados', labelKey: 'nav.items.allies.label', to: '/dashboard/allies', icon: 'i-lucide-handshake', description: 'Comercios y prestadores de la red.', descriptionKey: 'nav.items.allies.description', requires: 'ALLY_VIEW_ALL' },
    ],
  },
  {
    key: 'comercial',
    label: 'Comercial',
    labelKey: 'nav.groups.comercial.label',
    icon: 'i-lucide-megaphone',
    description: 'Asesores del programa y sus comisiones.',
    descriptionKey: 'nav.groups.comercial.description',
    children: [
      { label: 'Tipos de asesor', labelKey: 'nav.items.promoterTypes.label', to: '/dashboard/catalogs/advisor-types', icon: 'i-lucide-badge-percent', description: 'Clasificación de los asesores.', descriptionKey: 'nav.items.promoterTypes.description', requires: 'PROMOTER_TYPE_VIEW_ALL' },
      { label: 'Cargos jerárquicos', labelKey: 'nav.items.promoterRanks.label', to: '/dashboard/catalogs/advisor-ranks', icon: 'i-lucide-network', description: 'Rangos de la jerarquía de asesores.', descriptionKey: 'nav.items.promoterRanks.description', requires: 'PROMOTER_RANK_VIEW_ALL' },
      { label: 'Asesores Comerciales', labelKey: 'nav.items.promoters.label', to: '/dashboard/advisors', icon: 'i-lucide-megaphone', description: 'Equipo comercial y asesores.', descriptionKey: 'nav.items.promoters.description', requires: 'PROMOTER_VIEW_ALL' },
      { label: 'Organigrama de asesores', labelKey: 'nav.items.promoterHierarchy.label', to: '/dashboard/advisors/hierarchy', icon: 'i-lucide-git-fork', description: 'Jerarquía de supervisión y cargos.', descriptionKey: 'nav.items.promoterHierarchy.description', requires: 'PROMOTER_VIEW_ALL' },
      { label: 'Distribuir cartera', labelKey: 'nav.items.portfolioDistribution.label', to: '/dashboard/advisors/portfolio-distribution', icon: 'i-lucide-split', description: 'Repartir afiliados sin asesor o la cartera de un asesor entre uno o varios asesores.', descriptionKey: 'nav.items.portfolioDistribution.description', requires: 'MEMBER_ASSIGN_PROMOTER' },
      { label: 'Campañas', labelKey: 'nav.items.campaigns.label', to: '/dashboard/campaigns', icon: 'i-lucide-rocket', description: 'Campañas comerciales dirigidas o generales con reglas de comisión asociadas.', descriptionKey: 'nav.items.campaigns.description', requires: 'CAMPAIGN_VIEW_ALL' },
      { label: 'Reglas de comisión', labelKey: 'nav.items.commissionRules.label', to: '/dashboard/commission-rules', icon: 'i-lucide-sliders-horizontal', description: 'Bandas de inscripción, bonos por escala y comisión de cobranza.', descriptionKey: 'nav.items.commissionRules.description', requires: ['COMMISSION_TIER_VIEW_ALL', 'BONUS_RULE_VIEW_ALL', 'COLLECTION_COMMISSION_TIER_VIEW_ALL', 'COMPETITIVE_COMMISSION_RULE_VIEW_ALL'] },
      { label: 'Ganadores de reglas competitivas', labelKey: 'nav.items.competitiveWinners.label', to: '/dashboard/commission-rules/competitive-winners', icon: 'i-lucide-trophy', description: 'Empates abiertos y decisiones sobre ganadores de reglas competitivas.', descriptionKey: 'nav.items.competitiveWinners.description', requires: 'COMPETITIVE_COMMISSION_AWARD_VIEW_ALL' },
      { label: 'Comisiones', labelKey: 'nav.items.commissions.label', to: '/dashboard/commissions', icon: 'i-lucide-percent', description: 'Liquidación y estado de comisiones.', descriptionKey: 'nav.items.commissions.description', requires: ['COMMISSION_VIEW_ALL', 'COMMISSION_VIEW_OWN'] },
      { label: 'Aprobación de comisiones', labelKey: 'nav.items.commissionApproval.label', to: '/dashboard/commissions/approval', icon: 'i-lucide-badge-check', description: 'Aprobar o rechazar comisiones calculadas antes de su pago.', descriptionKey: 'nav.items.commissionApproval.description', requires: 'COMMISSION_APPROVE' },
      { label: 'Generar pagos de comisiones', labelKey: 'nav.items.commissionPayoutGenerate.label', to: '/dashboard/commissions/payouts-generate', icon: 'i-lucide-banknote', description: 'Seleccionar comisiones aprobadas y generar su pago.', descriptionKey: 'nav.items.commissionPayoutGenerate.description', requires: 'COMMISSION_PAYOUT' },
      { label: 'Reporte de comisiones', labelKey: 'nav.items.commissionsReport.label', to: '/dashboard/commissions/report', icon: 'i-lucide-file-text', description: 'Reporte general de comisiones devengadas.', descriptionKey: 'nav.items.commissionsReport.description', requires: ['COMMISSION_REPORT_GENERATE', 'REPORT_REPORT_GENERATE', 'COMMISSION_VIEW_ALL', 'COMMISSION_VIEW_OWN'] },
      { label: 'Reporte de pagos de comisiones', labelKey: 'nav.items.commissionPayoutsReport.label', to: '/dashboard/commissions/payouts-report', icon: 'i-lucide-file-check-2', description: 'Reporte de desembolsos y pagos realizados a asesores.', descriptionKey: 'nav.items.commissionPayoutsReport.description', requires: ['COMMISSION_REPORT_GENERATE', 'REPORT_REPORT_GENERATE', 'COMMISSION_VIEW_ALL', 'COMMISSION_VIEW_OWN'] },
    ],
  },
  {
    // Grupo Finanzas (hub plan payments-unification, §"Reorganización de
    // menú") — orden pedido: catálogos primero, vista maestra, luego
    // especializadas. Monedas (ex Datos maestros) y Tasas de cambio (ex
    // Sistema) se mudan aquí por ser el mismo dominio multi-moneda (ADR
    // 0015); Pagos (ex Afiliaciones) se relabelea a "Cobros".
    //
    // Deliberadamente NO se repite ningún `to` en otro grupo (p.ej. Cobros
    // también en Afiliaciones): `useNav.groupKeyOfPath` abre el PRIMER grupo
    // de MAIN_NAV cuyo `to` matchea la ruta actual — con la misma ruta en dos
    // grupos, el sidebar terminaba abriendo Afiliaciones (aparece antes en el
    // array) aunque el clic viniera de Finanzas, y esa inconsistencia
    // desencadenaba errores en cascada del Combobox de filtros al re-montar.
    key: 'finanzas',
    label: 'Finanzas',
    labelKey: 'nav.groups.finanzas.label',
    icon: 'i-lucide-landmark',
    description: 'Monedas, bancos, catálogos de pago, movimientos y cobros/pagos del sistema.',
    descriptionKey: 'nav.groups.finanzas.description',
    children: [
      { label: 'Monedas', labelKey: 'nav.items.currencies.label', to: '/dashboard/catalogs/currencies', icon: 'i-lucide-coins', description: 'Catálogo de monedas.', descriptionKey: 'nav.items.currencies.description', requires: 'CURRENCY_VIEW_ALL' },
      { label: 'Bancos', labelKey: 'nav.items.banks.label', to: '/dashboard/catalogs/banks', icon: 'i-lucide-landmark', description: 'Catálogo de bancos venezolanos (SUDEBAN).', descriptionKey: 'nav.items.banks.description', requires: 'BANK_VIEW_ALL' },
      // Cuentas propias de la empresa (V201): las que ven los pagadores para indicar a dónde pagaron.
      { label: 'Cuentas de la empresa', labelKey: 'nav.items.companyBankAccounts.label', to: '/dashboard/company-bank-accounts', icon: 'i-lucide-piggy-bank', description: 'Cuentas bancarias de OptiBienestar donde se reciben los pagos.', descriptionKey: 'nav.items.companyBankAccounts.description', requires: 'COMPANY_BANK_ACCOUNT_VIEW' },
      // Reclamos sobre el saldo de un pago (ADR 0029): la persona o el personal marca un pago como erróneo, de más o con solicitud de reembolso.
      { label: 'Reclamos de pagos', labelKey: 'nav.items.paymentClaims.label', to: '/dashboard/payment-claims', icon: 'i-lucide-message-square-warning', description: 'Reclamos sobre el saldo de un pago: reembolsos, errores y pagos de más.', descriptionKey: 'nav.items.paymentClaims.description', requires: 'COLLECTION_CLAIM_VIEW_ALL' },
      { label: 'Tasas de cambio', labelKey: 'nav.items.exchangeRates.label', to: '/dashboard/settings/exchange-rates', icon: 'i-lucide-banknote', description: 'Historial de tasas BCV/API + carga manual.', descriptionKey: 'nav.items.exchangeRates.description', requires: 'EXCHANGE_RATE_VIEW_ALL' },
      { label: 'Métodos de pago', labelKey: 'nav.items.paymentMethods.label', to: '/dashboard/catalogs/payment-methods', icon: 'i-lucide-credit-card', description: 'Formas de pago: efectivo, transferencia, Zelle, etc.', descriptionKey: 'nav.items.paymentMethods.description', requires: 'PAYMENT_METHOD_VIEW_ALL' },
      { label: 'Categorías de pago', labelKey: 'nav.items.paymentCategories.label', to: '/dashboard/catalogs/payment-categories', icon: 'i-lucide-tags', description: 'Motivos de cobro y pago (cuota, comisión, bono, etc.).', descriptionKey: 'nav.items.paymentCategories.description', requires: 'PAYMENT_CATEGORY_VIEW_ALL' },
      { label: 'Movimientos', labelKey: 'nav.items.paymentsMovements.label', to: '/dashboard/payments/movements', icon: 'i-lucide-arrow-left-right', description: 'Vista maestra de cobros y pagos, ambas direcciones.', descriptionKey: 'nav.items.paymentsMovements.description', requires: 'PAYMENT_VIEW_ALL' },
      { label: 'Cobros', labelKey: 'nav.items.payments.label', to: '/dashboard/collections', icon: 'i-lucide-credit-card', description: 'Registro y aprobación de cobros de membresía.', descriptionKey: 'nav.items.payments.description', requires: 'PAYMENT_VIEW_ALL' },
      // direction=OUT — commission payouts (CommissionPayoutService). Read-only
      // ledger, no create/approve here (those happen via the commission
      // period-close action).
      { label: 'Pagos', labelKey: 'nav.items.paymentsPayouts.label', to: '/dashboard/payments', icon: 'i-lucide-banknote', description: 'Pagos de comisión ejecutados a asesores.', descriptionKey: 'nav.items.paymentsPayouts.description', requires: 'PAYMENT_VIEW_ALL' },
      { label: 'Reporte general de pagos y cobros', labelKey: 'nav.items.paymentsMovementsReport.label', to: '/dashboard/payments/movements-report', icon: 'i-lucide-arrow-left-right', description: 'Reporte Jasper consolidado de cobros y pagos en ambas direcciones.', descriptionKey: 'nav.items.paymentsMovementsReport.description', requires: ['PAYMENT_REPORT_GENERATE', 'REPORT_REPORT_GENERATE', 'PAYMENT_VIEW_ALL'] },
    ],
  },
  {
    key: 'seguridad',
    label: 'Seguridad',
    labelKey: 'nav.groups.seguridad.label',
    icon: 'i-lucide-shield-check',
    description: 'Control de acceso por roles y usuarios del sistema.',
    descriptionKey: 'nav.groups.seguridad.description',
    children: [
      { label: 'Roles', labelKey: 'nav.items.roles.label', to: '/dashboard/roles', icon: 'i-lucide-shield-check', description: 'Roles y permisos asignables.', descriptionKey: 'nav.items.roles.description', requires: 'ROLE_VIEW' },
      { label: 'Usuarios', labelKey: 'nav.items.users.label', to: '/dashboard/users', icon: 'i-lucide-shield-user', description: 'Cuentas y accesos al sistema.', descriptionKey: 'nav.items.users.description', requires: 'USER_VIEW_ALL' },
      { label: 'Política de seguridad', labelKey: 'nav.items.securityPolicy.label', to: '/dashboard/security/policy', icon: 'i-lucide-lock-keyhole', description: 'Intentos de acceso, bloqueo, expiración e historial de contraseñas.', descriptionKey: 'nav.items.securityPolicy.description', requires: 'SECURITY_POLICY_VIEW' },
      { label: 'Política de registro', labelKey: 'nav.items.onboardingPolicy.label', to: '/dashboard/security/onboarding-policy', icon: 'i-lucide-user-plus', description: 'Auto-registro de afiliados y aliados, aprobación y activación.', descriptionKey: 'nav.items.onboardingPolicy.description', requires: 'ONBOARDING_POLICY_VIEW' },
      { label: 'Accesos y sesiones', labelKey: 'nav.items.auditSessions.label', to: '/dashboard/security/sessions', icon: 'i-lucide-log-in', description: 'Historial de inicios de sesión y sesiones activas.', descriptionKey: 'nav.items.auditSessions.description', requires: 'AUDIT_VIEW_LOGIN' },
      { label: 'Cambios de datos', labelKey: 'nav.items.auditDataChanges.label', to: '/dashboard/security/data-changes', icon: 'i-lucide-history', description: 'Historial global de cambios sobre cualquier registro.', descriptionKey: 'nav.items.auditDataChanges.description', requires: 'AUDIT_VIEW_ALL' },
      { label: 'Reportes generados', labelKey: 'nav.items.auditReports.label', to: '/dashboard/security/reports', icon: 'i-lucide-file-text', description: 'Historial global de reportes generados.', descriptionKey: 'nav.items.auditReports.description', requires: 'REPORT_AUDIT_VIEW_ALL' },
      { label: 'Ejecuciones programadas', labelKey: 'nav.items.auditJobRuns.label', to: '/dashboard/security/job-runs', icon: 'i-lucide-calendar-clock', description: 'Historial global de ejecuciones de tareas programadas.', descriptionKey: 'nav.items.auditJobRuns.description', requires: 'JOB_VIEW_ALL' },
    ],
  },
  {
    key: 'sistema',
    label: 'Sistema',
    labelKey: 'nav.groups.sistema.label',
    icon: 'i-lucide-server-cog',
    description: 'Configuración y operación interna del sistema.',
    descriptionKey: 'nav.groups.sistema.description',
    children: [
      { label: 'Configuración del sistema', labelKey: 'nav.items.systemConfig.label', to: '/dashboard/system-config', icon: 'i-lucide-sliders', description: 'Parámetros globales del sistema como el pie de página de reportes.', descriptionKey: 'nav.items.systemConfig.description', requires: 'JOB_VIEW_ALL' },
      { label: 'Configuración de entidades', labelKey: 'nav.items.entityConfig.label', to: '/dashboard/entity-config', icon: 'i-lucide-database-zap', description: 'Auditoría y orden predeterminado por entidad (solo SYSTEM).', descriptionKey: 'nav.items.entityConfig.description', requires: 'ENTITY_CONFIG_VIEW' },
      { label: 'Organización', labelKey: 'nav.items.organization.label', to: '/dashboard/organization', icon: 'i-lucide-building-2', description: 'Datos legales, fiscales y monedas de la organización, y términos y condiciones por rol.', descriptionKey: 'nav.items.organization.description', requires: 'ORGANIZATION_VIEW' },
      { label: 'Trabajos programados', labelKey: 'nav.items.scheduledJobs.label', to: '/dashboard/scheduled-jobs', icon: 'i-lucide-timer', description: 'Tareas automáticas del sistema y su historial de ejecución.', descriptionKey: 'nav.items.scheduledJobs.description', requires: 'JOB_VIEW_ALL' },
    ],
  },
  {
    key: 'datos-maestros',
    label: 'Datos maestros',
    labelKey: 'nav.groups.datosMaestros.label',
    icon: 'i-lucide-database',
    description: 'Datos maestros del sistema: países, estados, ciudades, tipos de documento, géneros y más.',
    descriptionKey: 'nav.groups.datosMaestros.description',
    mosaicTo: '/dashboard/catalogs',
    children: catalogChildren,
  },
  {
    key: 'reportes',
    label: 'Reportes',
    labelKey: 'nav.groups.reportes.label',
    icon: 'i-lucide-bar-chart-3',
    description: 'Reportes generales del sistema.',
    descriptionKey: 'nav.groups.reportes.description',
    mosaicTo: '/dashboard/reports',
    children: [
      { label: 'Reporte de comisiones', labelKey: 'nav.items.commissionsReport.label', to: '/dashboard/commissions/report', icon: 'i-lucide-file-text', description: 'Reporte general de comisiones devengadas.', descriptionKey: 'nav.items.commissionsReport.description', requires: ['COMMISSION_REPORT_GENERATE', 'REPORT_REPORT_GENERATE', 'COMMISSION_VIEW_ALL', 'COMMISSION_VIEW_OWN'] },
      { label: 'Reporte de pagos de comisiones', labelKey: 'nav.items.commissionPayoutsReport.label', to: '/dashboard/commissions/payouts-report', icon: 'i-lucide-file-check-2', description: 'Reporte de desembolsos y pagos realizados a asesores.', descriptionKey: 'nav.items.commissionPayoutsReport.description', requires: ['COMMISSION_REPORT_GENERATE', 'REPORT_REPORT_GENERATE', 'COMMISSION_VIEW_ALL', 'COMMISSION_VIEW_OWN'] },
      { label: 'Reporte de cobros de afiliados', labelKey: 'nav.items.paymentsReport.label', to: '/dashboard/payments/report', icon: 'i-lucide-file-spreadsheet', description: 'Reporte de recaudación y cobros de afiliados.', descriptionKey: 'nav.items.paymentsReport.description', requires: ['PAYMENT_REPORT_GENERATE', 'REPORT_REPORT_GENERATE', 'PAYMENT_VIEW_ALL'] },
      { label: 'Reporte general de pagos y cobros', labelKey: 'nav.items.paymentsMovementsReport.label', to: '/dashboard/payments/movements-report', icon: 'i-lucide-arrow-left-right', description: 'Reporte Jasper consolidado de cobros y pagos en ambas direcciones.', descriptionKey: 'nav.items.paymentsMovementsReport.description', requires: ['PAYMENT_REPORT_GENERATE', 'REPORT_REPORT_GENERATE', 'PAYMENT_VIEW_ALL'] },
      { label: 'Reportes generados', labelKey: 'nav.items.auditReports.label', to: '/dashboard/security/reports', icon: 'i-lucide-shield-alert', description: 'Historial global de reportes generados.', descriptionKey: 'nav.items.auditReports.description', requires: 'REPORT_AUDIT_VIEW_ALL' },
    ],
  },
  {
    key: 'mis-portales',
    label: 'Mis portales',
    labelKey: 'nav.groups.misPortales.label',
    icon: 'i-lucide-id-card',
    description: 'Accesos a tus portales personales.',
    descriptionKey: 'nav.groups.misPortales.description',
    children: [
      { label: 'Completar registro', labelKey: 'nav.items.completeRegistration.label', to: '/completar-registro', icon: 'i-lucide-clipboard-check', description: 'Termina tu registro paso a paso.', descriptionKey: 'nav.items.completeRegistration.description', registrationPortal: true },
      { label: 'Mi carnet', labelKey: 'nav.items.myCard.label', to: '/members', icon: 'i-lucide-id-card', description: 'Tu carnet de afiliado.', descriptionKey: 'nav.items.myCard.description', requires: 'MEMBER_VIEW_OWN' },
      { label: 'Mis consumos', labelKey: 'nav.items.myUsage.label', to: '/members/usage', icon: 'i-lucide-clipboard-list', description: 'Tus usos del beneficio en aliados.', descriptionKey: 'nav.items.myUsage.description', requires: 'MEMBER_VIEW_OWN' },
      { label: 'Quién vio mi historia', labelKey: 'nav.items.myMedicalAccess.label', to: '/members/medical-access', icon: 'i-lucide-shield-check', description: 'Médicos aliados con acceso a tu historia médica.', descriptionKey: 'nav.items.myMedicalAccess.description', requires: 'ALLY_PATIENT_LINK_VIEW_OWN' },
      // Self-registered advisor not verified yet: only the status of its request (no QR, no commissions). Gated by
      // role, not by ADVISOR_REGISTRATION_VIEW_OWN: SYSTEM holds every permission.
      { label: 'Mi solicitud de asesor', labelKey: 'nav.items.myAdvisorRequest.label', to: '/advisors/pending', icon: 'i-lucide-hourglass', description: 'El estado de la verificación de tu registro como asesor.', descriptionKey: 'nav.items.myAdvisorRequest.description', roles: [ROLES.ADVISOR_PENDING] },
      { label: 'Mi perfil', labelKey: 'nav.items.promoterProfile.label', to: '/advisors', icon: 'i-lucide-qr-code', description: 'Tu foto y tu QR de afiliación.', descriptionKey: 'nav.items.promoterProfile.description', requires: 'PROMOTER_VIEW_OWN' },
      { label: 'Mi espacio de aliado', labelKey: 'nav.items.myAllyCompany.label', to: '/allies', icon: 'i-lucide-building-2', description: 'Panel de tu espacio como aliado, comercial o profesional.', descriptionKey: 'nav.items.myAllyCompany.description', roles: [ROLES.ALLY, ROLES.ALLY_PENDING] },
      // Hub ADR 0038: campaigns open to allies, where the ally adds its own benefits.
      { label: 'Campañas', labelKey: 'nav.items.allyCampaigns.label', to: '/allies/campaigns', icon: 'i-lucide-megaphone', description: 'Campañas donde puedes ofrecer tus propios beneficios.', descriptionKey: 'nav.items.allyCampaigns.description', requires: 'ALLY_CAMPAIGN_VIEW' },
      { label: 'Validador', labelKey: 'nav.items.validator.label', to: '/allies/validator', icon: 'i-lucide-scan-line', description: 'Valida la solvencia de un afiliado.', descriptionKey: 'nav.items.validator.description', requires: 'ALLY_VALIDATE_MEMBER' },
      // ALLY_VIEW_OWN alone is not enough: ALIADO_PENDIENTE (hub ADR 0036) holds it too but has no counter yet.
      { label: 'Consumos', labelKey: 'nav.items.usageHistory.label', to: '/allies/history', icon: 'i-lucide-clipboard-list', description: 'Beneficios registrados en tu aliado.', descriptionKey: 'nav.items.usageHistory.description', requires: ['ALLY_REGISTER_USAGE', 'ALLY_VALIDATE_MEMBER'] },
      // Hub ADR 0032: the backend narrows it to the doctor / OPERADOR_MEDICO of a B2P medical ally.
      { label: 'Mis pacientes', labelKey: 'nav.items.myPatients.label', to: '/allies/patients', icon: 'i-lucide-stethoscope', description: 'Pacientes cuya historia médica puedes consultar.', descriptionKey: 'nav.items.myPatients.description', requires: 'MEMBER_MEDICAL_RECORD_VIEW_PATIENT' },
      // Autoservicio (hub plan payments-unification, §"Pantallas requeridas") —
      // mismo endpoint/tabla que las pantallas de admin, filtrado por el
      // propio afiliado/promotor autenticado.
      { label: 'Mis pagos', labelKey: 'nav.items.myPayments.label', to: '/members/payments', icon: 'i-lucide-receipt', description: 'Tu historial de pagos y tu saldo a favor.', descriptionKey: 'nav.items.myPayments.description', requires: 'COLLECTION_VIEW_OWN' },
      // V201: any portal role can see who advises them (current advisor + history).
      { label: 'Mi asesor', labelKey: 'nav.items.myAdvisor.label', to: '/members/advisor', icon: 'i-lucide-user-round-check', description: 'Tu asesor actual y los anteriores.', descriptionKey: 'nav.items.myAdvisor.description', requires: 'MEMBER_ADVISOR_VIEW_OWN' },
      // Gestión de Cartera del asesor (v2 PDF 2.b): portfolio + collection score,
      // with reminder / payment-promise actions gated by PROMOTER_CONTACT_OWN in-page.
      // Requests that came through the advisor's own QR (backend V188), read-only.
      // Assisted affiliation (hub ADR 0037 §5): the advisor enrolls a person on their own device.
      { label: 'Afiliar persona', labelKey: 'nav.items.affiliatePerson.label', to: '/advisors/affiliate', icon: 'i-lucide-user-plus', description: 'Afilia a una persona o familia desde tu dispositivo.', descriptionKey: 'nav.items.affiliatePerson.description', requires: 'AFFILIATION_REQUEST_CREATE_ASSISTED' },
      { label: 'Mis solicitudes de afiliación', labelKey: 'nav.items.myAffiliationRequests.label', to: '/advisors/affiliation-requests', icon: 'i-lucide-user-plus', description: 'Las solicitudes que llegaron por tu QR y su estado.', descriptionKey: 'nav.items.myAffiliationRequests.description', requires: 'AFFILIATION_REQUEST_VIEW_OWN' },
      // Allies the advisor brought in (backend V235), read-only.
      // Ally capture (hub ADR 0037 §5): the advisor registers a business or professional on its behalf.
      { label: 'Captar aliado', labelKey: 'nav.items.captureAlly.label', to: '/advisors/capture-ally', icon: 'i-lucide-handshake', description: 'Registra un negocio o profesional como aliado desde tu dispositivo.', descriptionKey: 'nav.items.captureAlly.description', requires: 'ALLY_CREATE_ASSISTED' },
      { label: 'Mis aliados', labelKey: 'nav.items.myAllies.label', to: '/advisors/allies', icon: 'i-lucide-handshake', description: 'Los aliados que trajiste y su estado de registro.', descriptionKey: 'nav.items.myAllies.description', requires: 'PROMOTER_ALLY_VIEW_OWN' },
      { label: 'Mi cartera', labelKey: 'nav.items.myPortfolio.label', to: '/advisors/portfolio', icon: 'i-lucide-briefcase', description: 'Gestión de Cartera: tus afiliados y su Cuota de Mantenimiento al día.', descriptionKey: 'nav.items.myPortfolio.description', requires: 'PROMOTER_VIEW_OWN' },
      { label: 'Cobros de mis afiliados', labelKey: 'nav.items.myNetworkCollections.label', to: '/advisors/collections', icon: 'i-lucide-users', description: 'Pagos de membresía de los afiliados de tu red.', descriptionKey: 'nav.items.myNetworkCollections.description', requires: 'PROMOTER_VIEW_OWN' },
      { label: 'Mis pagos de comisiones', labelKey: 'nav.items.myCommissionPayouts.label', to: '/advisors/payouts', icon: 'i-lucide-banknote', description: 'Pagos de comisión que te han sido liquidados.', descriptionKey: 'nav.items.myCommissionPayouts.description', requires: 'PROMOTER_VIEW_OWN' },
    ],
  },
]

export const OTHER_NAV: NavLeaf[] = [
  { label: 'Cambiar contraseña', labelKey: 'nav.other.changePassword', to: '/dashboard/change-password', icon: 'i-lucide-key-round' },
  // Any authenticated user: the origin bank accounts they chose to remember (GET /v1/me/bank-accounts, own data).
  { label: 'Mis cuentas bancarias', labelKey: 'nav.other.myBankAccounts', to: '/dashboard/my-bank-accounts', icon: 'i-lucide-landmark' },
  // Any authenticated user: the contracts they accepted (GET /v1/me/terms/acceptances).
  { label: 'Mis contratos', labelKey: 'nav.other.myContracts', to: '/dashboard/contracts', icon: 'i-lucide-file-check-2' },
]

/** Destino del botón mosaico de un grupo. */
export function mosaicTarget(group: NavGroup): string {
  return group.mosaicTo ?? `/dashboard/modulo/${group.key}`
}
