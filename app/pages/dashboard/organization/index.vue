<script setup lang="ts">
import { z } from 'zod'
import type { FormSubmitEvent } from '@nuxt/ui'
import { toSelectItems, type SelectItem } from '~/types/options'
import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'
import { TERM_TYPES, termsVariableToken, type AllySegment, type TermsVariableDto, type TermsVersionDto, type TermType } from '~/types/terms'
import type { ApiError } from '~/types/auth'
import { SUBSIDY_MODES, type AlliesCounterMode, type MembersCounterMode, type SubsidyMode } from '~/types/organizations'

definePageMeta({
  layout: 'dashboard',
  middleware: 'can',
  permission: 'ORGANIZATION_VIEW',
})

const { t } = useI18n()

useSeoMeta({ title: () => t('organization.seoTitle') })

const organizationApi = useOrganization()
const currenciesApi = useCurrencies()
const termsApi = useTerms()
const alliesApi = useAllies()
const { can } = usePermissions()
const { formatDate } = useFormatters()
const toast = useToast()

const canUpdate = computed(() => can('ORGANIZATION_UPDATE'))
const canManageTerms = computed(() => can('TERMS_CREATE') || can('TERMS_UPDATE'))

const loading = ref(false)
const isSubmitting = ref(false)
// Currencies and ally types are searched on the server (`q`) when the dropdown opens and while typing.
const currencyLazy = useLazyOptions(async q => toSelectItems(await currenciesApi.options({ q })))
const currencyItems = computed(() => currencyLazy.items.value)
const loadingCurrencies = computed(() => currencyLazy.loading.value)

const state = reactive({
  name: '',
  legalName: '',
  taxIdentifier: '',
  logoKey: '',
  whatsapp: '',
  instagram: '',
  facebook: '',
  officialCurrencyUuid: undefined as string | undefined,
  referenceCurrencyUuid: undefined as string | undefined,
  autoApproveCommissions: false,
  registryState: '',
  signingCity: '',
  serviceArea: '',
  address: '',
  email: '',
  phones: '',
  signatoryName: '',
  signatoryDocumentType: undefined as string | undefined,
  signatoryDocumentNumber: '',
  signatoryPosition: '',
  publicIdentityVisible: false,
  // Public login counters (ADR 0042); defaults match the backend's V265 defaults.
  alliesCounterMode: 'COMMERCIAL_AND_PROFESSIONAL' as AlliesCounterMode,
  alliesCounterMin: 20 as number | null,
  membersCounterMode: 'HIDDEN' as MembersCounterMode,
  membersCounterMin: 20 as number | null,
  // undefined until loaded (or if the backend predates ADR 0041): omitted on save, so it is left unchanged.
  subsidyMode: undefined as SubsidyMode | undefined,
})

const ALLIES_COUNTER_MODES: AlliesCounterMode[] = ['HIDDEN', 'PROFESSIONAL', 'COMMERCIAL', 'COMMERCIAL_AND_PROFESSIONAL']
const alliesCounterModeItems = computed(() =>
  ALLIES_COUNTER_MODES.map(value => ({ value, label: t(`organization.alliesCounterModes.${value}`) })),
)
const MEMBERS_COUNTER_MODES: MembersCounterMode[] = ['HIDDEN', 'MEMBERS', 'MEMBERS_AND_BENEFICIARIES']
const membersCounterModeItems = computed(() =>
  MEMBERS_COUNTER_MODES.map(value => ({ value, label: t(`organization.membersCounterModes.${value}`) })),
)

// Fixed enum of the backend (hub ADR 0041), not a catalog: labels come from i18n.
const subsidyModeItems = computed(() =>
  SUBSIDY_MODES.map(mode => ({ label: t(`subsidies.modes.${mode}`), value: mode })),
)

const schema = computed(() =>
  z.object({
    name: z.string().min(1, t('validation.required')),
    legalName: z.string().optional().or(z.literal('')),
    taxIdentifier: z.string().optional().or(z.literal('')),
    logoKey: z.string().optional().or(z.literal('')),
    whatsapp: z
      .string()
      .max(30, t('validation.maxChars', { n: 30 }))
      .optional()
      .or(z.literal('')),
    instagram: z
      .string()
      .max(255, t('validation.maxChars', { n: 255 }))
      .optional()
      .or(z.literal('')),
    facebook: z
      .string()
      .max(255, t('validation.maxChars', { n: 255 }))
      .optional()
      .or(z.literal('')),
    officialCurrencyUuid: z.string().optional(),
    referenceCurrencyUuid: z.string().optional(),
    registryState: z
      .string()
      .max(80, t('validation.maxChars', { n: 80 }))
      .optional()
      .or(z.literal('')),
    signingCity: z
      .string()
      .max(80, t('validation.maxChars', { n: 80 }))
      .optional()
      .or(z.literal('')),
    serviceArea: z
      .string()
      .max(150, t('validation.maxChars', { n: 150 }))
      .optional()
      .or(z.literal('')),
    address: z
      .string()
      .max(500, t('validation.maxChars', { n: 500 }))
      .optional()
      .or(z.literal('')),
    email: z
      .string()
      .email(t('validation.emailInvalid'))
      .max(254, t('validation.maxChars', { n: 254 }))
      .optional()
      .or(z.literal('')),
    phones: z
      .string()
      .max(100, t('validation.maxChars', { n: 100 }))
      .optional()
      .or(z.literal('')),
    signatoryName: z
      .string()
      .max(200, t('validation.maxChars', { n: 200 }))
      .optional()
      .or(z.literal('')),
    signatoryDocumentType: z.string().optional(),
    signatoryDocumentNumber: z
      .string()
      .max(20, t('validation.maxChars', { n: 20 }))
      .optional()
      .or(z.literal('')),
    signatoryPosition: z
      .string()
      .max(100, t('validation.maxChars', { n: 100 }))
      .optional()
      .or(z.literal('')),
    alliesCounterMin: z.number({ message: t('validation.required') }).int().min(0),
    membersCounterMin: z.number({ message: t('validation.required') }).int().min(0),
  }).refine(
    v => !!v.signatoryDocumentType === !!v.signatoryDocumentNumber?.trim(),
    { message: t('organization.fields.signatoryDocumentIncomplete'), path: ['signatoryDocumentNumber'] },
  )
)

// Snapshot of the last server-loaded state, used to warn before a refresh
// throws away unsaved edits.
const snapshot = ref('')
function snapshotState() { return JSON.stringify(state) }
const isDirty = computed(() => snapshot.value !== '' && snapshotState() !== snapshot.value)
const discardConfirmOpen = ref(false)


async function load() {
  loading.value = true
  try {
    const org = await organizationApi.ensureLoaded()
    if (org) {
      state.name = org.name
      state.legalName = org.legalName ?? ''
      state.taxIdentifier = org.taxIdentifier ?? ''
      state.logoKey = org.logoKey ?? ''
      state.whatsapp = org.whatsapp ?? ''
      state.instagram = org.instagram ?? ''
      state.facebook = org.facebook ?? ''
      state.officialCurrencyUuid = org.officialCurrency_Uuid ?? undefined
      state.referenceCurrencyUuid = org.referenceCurrency_Uuid ?? undefined
      state.autoApproveCommissions = org.autoApproveCommissions
      state.registryState = org.registryState ?? ''
      state.signingCity = org.signingCity ?? ''
      state.serviceArea = org.serviceArea ?? ''
      state.address = org.address ?? ''
      state.email = org.email ?? ''
      state.phones = org.phones ?? ''
      state.signatoryName = org.signatoryName ?? ''
      state.signatoryDocumentType = org.signatoryDocumentType ?? undefined
      state.signatoryDocumentNumber = org.signatoryDocumentNumber ?? ''
      state.signatoryPosition = org.signatoryPosition ?? ''
      state.publicIdentityVisible = org.publicIdentityVisible
      state.alliesCounterMode = org.alliesCounterMode
      state.alliesCounterMin = org.alliesCounterMin
      state.membersCounterMode = org.membersCounterMode
      state.membersCounterMin = org.membersCounterMin
      state.subsidyMode = org.subsidyMode ?? undefined
    }
    else {
      toast.add({ title: t('organization.loadError'), color: 'error', icon: 'i-lucide-alert-triangle' })
    }
  }
  finally {
    loading.value = false
    snapshot.value = snapshotState()
  }
}

function onRefresh() {
  if (isDirty.value) discardConfirmOpen.value = true
  else load()
}

function discardAndRefresh() {
  discardConfirmOpen.value = false
  load()
}

async function onSubmit(_event: FormSubmitEvent<Record<string, unknown>>) {
  if (!canUpdate.value) return
  isSubmitting.value = true
  try {
    const updated = await organizationApi.update({
      name: state.name,
      legalName: state.legalName || undefined,
      taxIdentifier: state.taxIdentifier || undefined,
      logoKey: state.logoKey || undefined,
      whatsapp: state.whatsapp || undefined,
      instagram: state.instagram || undefined,
      facebook: state.facebook || undefined,
      officialCurrencyUuid: state.officialCurrencyUuid,
      referenceCurrencyUuid: state.referenceCurrencyUuid,
      autoApproveCommissions: state.autoApproveCommissions,
      registryState: state.registryState || undefined,
      signingCity: state.signingCity || undefined,
      serviceArea: state.serviceArea || undefined,
      address: state.address || undefined,
      email: state.email || undefined,
      phones: state.phones || undefined,
      signatoryName: state.signatoryName || undefined,
      signatoryDocumentType: state.signatoryDocumentType || undefined,
      signatoryDocumentNumber: state.signatoryDocumentNumber || undefined,
      signatoryPosition: state.signatoryPosition || undefined,
      publicIdentityVisible: state.publicIdentityVisible,
      alliesCounterMode: state.alliesCounterMode,
      alliesCounterMin: state.alliesCounterMin ?? 0,
      membersCounterMode: state.membersCounterMode,
      membersCounterMin: state.membersCounterMin ?? 0,
      subsidyMode: state.subsidyMode,
    })
    state.name = updated.name
    state.legalName = updated.legalName ?? ''
    state.taxIdentifier = updated.taxIdentifier ?? ''
    state.logoKey = updated.logoKey ?? ''
    state.whatsapp = updated.whatsapp ?? ''
    state.instagram = updated.instagram ?? ''
    state.facebook = updated.facebook ?? ''
    state.officialCurrencyUuid = updated.officialCurrency_Uuid ?? undefined
    state.referenceCurrencyUuid = updated.referenceCurrency_Uuid ?? undefined
    state.autoApproveCommissions = updated.autoApproveCommissions
    state.registryState = updated.registryState ?? ''
    state.signingCity = updated.signingCity ?? ''
    state.serviceArea = updated.serviceArea ?? ''
    state.address = updated.address ?? ''
    state.email = updated.email ?? ''
    state.phones = updated.phones ?? ''
    state.signatoryName = updated.signatoryName ?? ''
    state.signatoryDocumentType = updated.signatoryDocumentType ?? undefined
    state.signatoryDocumentNumber = updated.signatoryDocumentNumber ?? ''
    state.signatoryPosition = updated.signatoryPosition ?? ''
    state.publicIdentityVisible = updated.publicIdentityVisible
    state.alliesCounterMode = updated.alliesCounterMode
    state.alliesCounterMin = updated.alliesCounterMin
    state.membersCounterMode = updated.membersCounterMode
    state.membersCounterMin = updated.membersCounterMin
    state.subsidyMode = updated.subsidyMode ?? undefined
    snapshot.value = snapshotState()
    // Served T&C resolve {{org.*}} from these fields, so the previews are now stale.
    for (const type of TERM_TYPE_TABS) termTabs[type].loaded = false
    loadTermType(activeTermTab.value)
    toast.add({
      title: t('organization.updatedToast'),
      color: 'success',
      icon: 'i-lucide-check-circle',
    })
  }
  catch {
    // handled by useApi
  }
  finally {
    isSubmitting.value = false
  }
}

// ---- Términos y condiciones (uno por TermType) ----
const TERM_TYPE_TABS: TermType[] = [TERM_TYPES.MEMBER, TERM_TYPES.ADVISOR, TERM_TYPES.ALLY]
const activeTermTab = ref<TermType>(TERM_TYPES.MEMBER)

interface TermTabState {
  loaded: boolean
  loading: boolean
  currentTitle: string | null
  currentContent: string | null
  currentValidFrom: string | null
  /** The row being edited: the scheduled (not-yet-vigente) version if one exists, otherwise a fresh draft. */
  editingUuid: string | null
  /** The live version of the stream, if any — its `isMandatory` can change in place (policy, not text). */
  currentUuid: string | null
  title: string
  contentMarkdown: string
  isPublic: boolean
  isMandatory: boolean
  validFrom: string
  /** Server-rendered text (placeholders resolved) of the version shown in the editor, as last saved. */
  previewRendered: string | null
  /** Every version of the type, `validFrom` DESC — the editor works on the stream matching the scope below. */
  versions: TermsVersionDto[]
  /** ALLY-only optional scope (V183): all empty = general template. Picks the stream being edited. */
  allyTypeUuid: string | undefined
  segment: AllySegment | undefined
  allyUuid: string | undefined
  /** Variables a template of this type may use (`GET /v1/admin/terms/variables`), loaded once per tab. */
  variables: TermsVariableDto[]
  variablesLoaded: boolean
  /** Placeholders the backend rejected on the last save (422 `invalidVariables`); cleared on edit. */
  invalidVariables: string[]
}

function emptyTabState(type: TermType): TermTabState {
  return {
    loaded: false,
    loading: false,
    currentTitle: null,
    currentContent: null,
    currentValidFrom: null,
    editingUuid: null,
    currentUuid: null,
    title: '',
    contentMarkdown: '',
    isPublic: false,
    // Same default as the backend when the flag is omitted.
    isMandatory: type === TERM_TYPES.MEMBER,
    validFrom: '',
    previewRendered: null,
    versions: [],
    allyTypeUuid: undefined,
    segment: undefined,
    allyUuid: undefined,
    variables: [],
    variablesLoaded: false,
    invalidVariables: [],
  }
}

const termTabs = reactive<Record<TermType, TermTabState>>({
  [TERM_TYPES.MEMBER]: emptyTabState(TERM_TYPES.MEMBER),
  [TERM_TYPES.ADVISOR]: emptyTabState(TERM_TYPES.ADVISOR),
  [TERM_TYPES.ALLY]: emptyTabState(TERM_TYPES.ALLY),
})

const activeTerm = computed(() => termTabs[activeTermTab.value])
const savingTerm = ref(false)

/** Same stream = same scope combination (MEMBER / ADVISOR rows never carry one). */
function inTabStream(v: TermsVersionDto, tab: TermTabState) {
  // `?? undefined` on both sides: a cleared select may hand back `null`.
  return (v.allyType_Uuid ?? undefined) === (tab.allyTypeUuid ?? undefined)
    && (v.segment ?? undefined) === (tab.segment ?? undefined)
    && (v.ally_Uuid ?? undefined) === (tab.allyUuid ?? undefined)
}

/**
 * Loads the stream selected by the tab's scope into the editor: its live
 * version and its scheduled one (rows are `validFrom` DESC with `isVigent`).
 * A stream with no version yet keeps whatever is typed in the editor, so
 * picking a scope for a brand-new template doesn't wipe the draft.
 */
function applyTermStream(tab: TermTabState) {
  const stream = tab.versions.filter(v => inTabStream(v, tab))
  const current = stream.find(v => v.isVigent)
  const scheduled = stream.find(v => !v.isVigent)

  tab.currentTitle = current?.title ?? null
  tab.currentContent = current?.contentMarkdown ?? null
  tab.currentValidFrom = current?.validFrom ?? null
  tab.editingUuid = scheduled?.uuid ?? null
  tab.currentUuid = current?.uuid ?? null

  if (!current && !scheduled) {
    tab.previewRendered = null
    return
  }
  tab.title = scheduled?.title ?? current?.title ?? ''
  tab.contentMarkdown = scheduled?.contentMarkdown ?? current?.contentMarkdown ?? ''
  tab.isPublic = scheduled?.isPublic ?? current?.isPublic ?? false
  tab.isMandatory = scheduled?.isMandatory ?? current?.isMandatory ?? tab.isMandatory
  tab.validFrom = scheduled ? scheduled.validFrom.slice(0, 16) : ''
  tab.previewRendered = scheduled?.contentRendered ?? current?.contentRendered ?? null
}

/**
 * One request per tab: the list is ordered `validFrom` DESC and each row carries
 * `isVigent`, so both the live version and the scheduled one come from it —
 * `/terms/current/{type}` would only add a 404 for types with no version yet.
 */
async function loadTermType(type: TermType, force = false) {
  const tab = termTabs[type]
  if (tab.loading || (tab.loaded && !force)) return
  tab.loading = true
  try {
    const [versions] = await Promise.all([termsApi.list(type), loadTermVariables(type)])
    tab.versions = versions
    applyTermStream(tab)
    tab.loaded = true
  }
  catch {
    // useApi already notified
  }
  finally {
    tab.loading = false
  }
}

/** The type's variables for the insert list; a failure only leaves the list empty. */
async function loadTermVariables(type: TermType) {
  const tab = termTabs[type]
  if (tab.variablesLoaded) return
  try {
    tab.variables = await termsApi.variables(type)
    tab.variablesLoaded = true
  }
  catch {
    tab.variables = []
  }
}

function selectTermTab(type: TermType) {
  activeTermTab.value = type
  loadTermType(type)
}

/**
 * "Obligatorio" is policy, not contract text: it applies right away to the
 * live version (and the scheduled one, if any) without publishing a new
 * version, so nobody has to accept again. A stream with no version yet just
 * carries it into the next save.
 */
const savingMandatory = ref(false)
async function onMandatoryChange(type: TermType, value: boolean) {
  const tab = termTabs[type]
  tab.isMandatory = value
  const targets = [tab.currentUuid, tab.editingUuid].filter((uuid): uuid is string => !!uuid)
  if (!canManageTerms.value || targets.length === 0) return
  savingMandatory.value = true
  try {
    for (const uuid of targets) await termsApi.update(uuid, { isMandatory: value })
    toast.add({ title: t('organization.terms.mandatorySavedToast'), color: 'success', icon: 'i-lucide-check-circle' })
    await loadTermType(type, true)
  }
  catch {
    // useApi already notified; reload to show the stored value again.
    await loadTermType(type, true)
  }
  finally {
    savingMandatory.value = false
  }
}

async function saveTermTab(type: TermType) {
  if (!canManageTerms.value) return
  const tab = termTabs[type]
  if (!tab.title.trim() || !tab.contentMarkdown.trim() || !tab.validFrom) {
    toast.add({ title: t('organization.terms.missingFields'), color: 'error', icon: 'i-lucide-alert-circle' })
    return
  }
  savingTerm.value = true
  try {
    const validFromIso = new Date(tab.validFrom).toISOString()
    if (tab.editingUuid) {
      await termsApi.update(tab.editingUuid, {
        title: tab.title,
        contentMarkdown: tab.contentMarkdown,
        isPublic: tab.isPublic,
        isMandatory: tab.isMandatory,
        validFrom: validFromIso,
      })
    }
    else {
      // The scope only travels on create: an update edits the scheduled row of
      // the stream already selected by that same scope.
      await termsApi.create({
        termType: type,
        title: tab.title,
        contentMarkdown: tab.contentMarkdown,
        isPublic: tab.isPublic,
        isMandatory: tab.isMandatory,
        validFrom: validFromIso,
        ...(type === TERM_TYPES.ALLY
          ? {
              allyTypeUuid: tab.allyTypeUuid || undefined,
              segment: tab.segment || undefined,
              allyUuid: tab.allyUuid || undefined,
            }
          : {}),
      })
    }
    tab.invalidVariables = []
    toast.add({ title: t('organization.terms.savedToast'), color: 'success', icon: 'i-lucide-check-circle' })
    await loadTermType(type, true)
  }
  catch (err) {
    // useApi already notified (e.g. a version is already scheduled — 422). An
    // unknown-variable 422 also lists the offending keys next to the editor.
    const invalid = (err as ApiError)?.problem?.invalidVariables
    tab.invalidVariables = (err as ApiError)?.status === 422 && Array.isArray(invalid) ? invalid.map(String) : []
  }
  finally {
    savingTerm.value = false
  }
}

// ---- ALLY template scope (V183) ----
// Picking a scope switches the editor to that scope's stream.
watch(
  () => [termTabs[TERM_TYPES.ALLY].allyTypeUuid, termTabs[TERM_TYPES.ALLY].segment, termTabs[TERM_TYPES.ALLY].allyUuid],
  () => { if (termTabs[TERM_TYPES.ALLY].loaded) applyTermStream(termTabs[TERM_TYPES.ALLY]) },
)

const segmentItems = computed(() => (['B2B', 'B2P'] as AllySegment[]).map(value => ({
  label: t(`allies.segments.${value}`),
  value,
})))

const allyTypeLazy = useLazyOptions(async q => toSelectItems(await useCatalogOptions('ally-types').options({ q })))

// Server-side ally search. The selected ally is kept in the results so its
// label still shows when it comes from a version row rather than a search.
const selectedAllyItem = ref<SelectItem | null>(null)
async function searchAllies(q: string): Promise<SelectItem[]> {
  const page = await alliesApi.list({ q, size: 20 })
  const items = (page.content ?? []).map(a => ({ label: a.name, value: a.uuid }))
  const selected = selectedAllyItem.value
  return selected && !items.some(i => i.value === selected.value) ? [selected, ...items] : items
}

/** "Aliado X · Tipo Y · Segmento Z", or "General" when the template has no scope. */
function termScopeLabel(v: TermsVersionDto) {
  const parts = [v.ally_Display, v.allyType_Display, v.segment_Display].filter(Boolean)
  return parts.length ? parts.join(' · ') : t('organization.terms.scope.general')
}

/** A vigente row is the stream's live version unless a later vigente row of the same stream exists. */
function termRowStatus(v: TermsVersionDto, versions: TermsVersionDto[]) {
  if (!v.isVigent) return 'scheduled'
  const sameStream = (o: TermsVersionDto) =>
    (o.allyType_Uuid ?? null) === (v.allyType_Uuid ?? null)
    && (o.segment ?? null) === (v.segment ?? null)
    && (o.ally_Uuid ?? null) === (v.ally_Uuid ?? null)
  const live = versions.find(o => o.isVigent && sameStream(o))
  return live?.uuid === v.uuid ? 'current' : 'previous'
}

function editTermStream(v: TermsVersionDto) {
  const tab = termTabs[TERM_TYPES.ALLY]
  selectedAllyItem.value = v.ally_Uuid ? { label: v.ally_Display ?? v.ally_Uuid, value: v.ally_Uuid } : null
  tab.allyTypeUuid = v.allyType_Uuid ?? undefined
  tab.segment = v.segment ?? undefined
  tab.allyUuid = v.ally_Uuid ?? undefined
  applyTermStream(tab)
}

watch(activeTermTab, (type) => { if (type === TERM_TYPES.ALLY) void allyTypeLazy.ensureLoaded() })

// ---- Template variables (insert / copy) + rendered preview ----
const termEditorRef = ref<{ insert: (text: string) => void } | null>(null)
const { copy: copyToClipboard } = useClipboardCopy()
const copiedVariable = ref<string | null>(null)

function insertTermVariable(key: string) {
  if (!canManageTerms.value) return
  termEditorRef.value?.insert(termsVariableToken(key))
}

async function copyTermVariable(key: string) {
  await copyToClipboard(termsVariableToken(key))
  copiedVariable.value = key
  setTimeout(() => { if (copiedVariable.value === key) copiedVariable.value = null }, 1500)
}

// Editing the text clears the last save's invalid-variable notice.
watch(() => activeTerm.value.contentMarkdown, () => { activeTerm.value.invalidVariables = [] })

const showTermPreview = ref(false)
const md = new MarkdownIt({ html: false, linkify: true, breaks: true })
const termPreviewHtml = computed(() => DOMPurify.sanitize(md.render(activeTerm.value.previewRendered || '')))

onMounted(() => {
  load()
  void currencyLazy.ensureLoaded()
  loadTermType(activeTermTab.value)
})
</script>

<template>
  <div class="space-y-5">
    <!-- Header -->
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-extrabold text-prohealth-900">{{ t('organization.title') }}</h1>
        <p class="text-sm text-prohealth-700/70 mt-1">
          {{ t('organization.subtitle') }}
        </p>
      </div>
      <div class="flex items-center gap-2">
        <RefreshButton
          :loading="loading"
          :icon-only="false"
          :label="t('common.refresh')"
          :title="t('common.refreshRecord')"
          @refresh="onRefresh"
        />
        <UButton
          v-if="canUpdate"
          type="submit"
          form="organization-form"
          color="info"
          variant="outline"
          icon="i-lucide-save"
          :loading="isSubmitting"
          :disabled="loading"
        >
          {{ t('organization.saveButton') }}
        </UButton>
      </div>
    </div>

    <div v-if="loading" class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm py-12 flex flex-col items-center justify-center gap-2 text-prohealth-500">
      <UIcon name="i-lucide-loader-circle" class="w-6 h-6 animate-spin" />
      <span class="text-sm">{{ t('common.loading') }}</span>
    </div>

    <UForm
      v-else
      id="organization-form"
      :schema="schema"
      :state="state"
      class="space-y-5"
      @submit="onSubmit"
    >
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <!-- Datos generales -->
        <div class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm space-y-4">
          <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.general') }}</h2>

          <UFormField :label="t('organization.fields.name')" name="name">
            <UInput
              v-model="state.name"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>

          <UFormField :label="t('organization.fields.legalName')" name="legalName">
            <UInput
              v-model="state.legalName"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>

          <UFormField :label="t('organization.fields.taxIdentifier')" name="taxIdentifier">
            <UInput
              v-model="state.taxIdentifier"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>

          <UFormField
            :label="t('organization.fields.registryState')"
            :help="t('organization.fields.registryStateHelp')"
            name="registryState"
          >
            <UInput
              v-model="state.registryState"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>

          <UFormField
            :label="t('organization.fields.signingCity')"
            :help="t('organization.fields.signingCityHelp')"
            name="signingCity"
          >
            <UInput
              v-model="state.signingCity"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>

          <UFormField
            :label="t('organization.fields.serviceArea')"
            :help="t('organization.fields.serviceAreaHelp')"
            name="serviceArea"
          >
            <UInput
              v-model="state.serviceArea"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>

          <UFormField
            :label="t('organization.fields.logoKey')"
            :help="t('organization.fields.logoKeyHelp')"
            name="logoKey"
          >
            <UInput
              v-model="state.logoKey"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>
        </div>

        <!-- Monedas -->
        <div class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm space-y-4">
          <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.currencies') }}</h2>

          <UFormField
            :label="t('organization.fields.officialCurrency')"
            :help="t('organization.fields.officialCurrencyHelp')"
            name="officialCurrencyUuid"
          >
            <USelectMenu
              clear
              v-model="state.officialCurrencyUuid"
              :items="currencyItems"
              v-model:search-term="currencyLazy.searchTerm.value"
              ignore-filter
              label-key="label"
              value-key="value"
              :loading="loadingCurrencies"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
              @update:model-value="currencyLazy.remember($event)"
            />
          </UFormField>

          <UFormField
            :label="t('organization.fields.referenceCurrency')"
            :help="t('organization.fields.referenceCurrencyHelp')"
            name="referenceCurrencyUuid"
          >
            <USelectMenu
              clear
              v-model="state.referenceCurrencyUuid"
              :items="currencyItems"
              v-model:search-term="currencyLazy.searchTerm.value"
              ignore-filter
              label-key="label"
              value-key="value"
              :loading="loadingCurrencies"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
              @update:model-value="currencyLazy.remember($event)"
            />
          </UFormField>
        </div>

        <!-- Identidad pública -->
        <div class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm space-y-4">
          <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.publicIdentity') }}</h2>

          <UFormField :label="t('organization.fields.publicIdentityVisible')" name="publicIdentityVisible">
            <div class="flex items-start gap-3">
              <USwitch v-model="state.publicIdentityVisible" :disabled="!canUpdate || isSubmitting" />
              <p class="text-xs text-prohealth-700/70">{{ t('organization.fields.publicIdentityVisibleHelp') }}</p>
            </div>
          </UFormField>
        </div>

        <!-- Contadores públicos (login, ADR 0042) -->
        <div class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm space-y-4">
          <div>
            <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.publicCounters') }}</h2>
            <p class="text-xs text-prohealth-700/70 mt-0.5">{{ t('organization.sections.publicCountersHelp') }}</p>
          </div>

          <UFormField
            :label="t('organization.fields.alliesCounterMode')"
            :help="t('organization.fields.alliesCounterModeHelp')"
            name="alliesCounterMode"
          >
            <USelectMenu
              v-model="state.alliesCounterMode"
              :items="alliesCounterModeItems"
              value-key="value"
              label-key="label"
              :search-input="false"
              class="w-full sm:w-72"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>
          <UFormField
            :label="t('organization.fields.alliesCounterMin')"
            :help="t('organization.fields.alliesCounterMinHelp')"
            name="alliesCounterMin"
          >
            <UInputNumber
              v-model="state.alliesCounterMin"
              :min="0"
              :step="1"
              class="w-full sm:w-40"
              :disabled="!canUpdate || isSubmitting || state.alliesCounterMode === 'HIDDEN'"
            />
          </UFormField>

          <UFormField
            :label="t('organization.fields.membersCounterMode')"
            :help="t('organization.fields.membersCounterModeHelp')"
            name="membersCounterMode"
          >
            <USelectMenu
              v-model="state.membersCounterMode"
              :items="membersCounterModeItems"
              value-key="value"
              label-key="label"
              :search-input="false"
              class="w-full sm:w-72"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>
          <UFormField
            :label="t('organization.fields.membersCounterMin')"
            :help="t('organization.fields.membersCounterMinHelp')"
            name="membersCounterMin"
          >
            <UInputNumber
              v-model="state.membersCounterMin"
              :min="0"
              :step="1"
              class="w-full sm:w-40"
              :disabled="!canUpdate || isSubmitting || state.membersCounterMode === 'HIDDEN'"
            />
          </UFormField>
        </div>

        <!-- Comisiones -->
        <div class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm space-y-4">
          <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.commissions') }}</h2>

          <UFormField :label="t('organization.fields.autoApproveCommissions')" name="autoApproveCommissions">
            <div class="flex items-start gap-3">
              <USwitch v-model="state.autoApproveCommissions" :disabled="!canUpdate || isSubmitting" />
              <p class="text-xs text-prohealth-700/70">{{ t('organization.fields.autoApproveCommissionsHelp') }}</p>
            </div>
          </UFormField>
        </div>

        <!-- Subsidios (hub ADR 0041) -->
        <div class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm space-y-4">
          <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.subsidies') }}</h2>

          <UFormField
            :label="t('organization.fields.subsidyMode')"
            :help="t('organization.fields.subsidyModeHelp')"
            name="subsidyMode"
          >
            <USelectMenu
              v-model="state.subsidyMode"
              :items="subsidyModeItems"
              label-key="label"
              value-key="value"
              :search-input="false"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>
        </div>

        <!-- Redes sociales -->
        <div class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm space-y-4">
          <div>
            <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.socialLinks') }}</h2>
            <p class="text-xs text-prohealth-700/70 mt-0.5">{{ t('organization.sections.socialLinksHelp') }}</p>
          </div>
          <UFormField :label="t('organization.fields.whatsapp')" name="whatsapp">
            <UInput
              v-model="state.whatsapp"
              icon="i-simple-icons-whatsapp"
              :placeholder="t('organization.fields.whatsappPlaceholder')"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>
          <UFormField :label="t('organization.fields.instagram')" name="instagram">
            <UInput
              v-model="state.instagram"
              icon="i-simple-icons-instagram"
              :placeholder="t('organization.fields.instagramPlaceholder')"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>
          <UFormField :label="t('organization.fields.facebook')" name="facebook">
            <UInput
              v-model="state.facebook"
              icon="i-simple-icons-facebook"
              :placeholder="t('organization.fields.facebookPlaceholder')"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>
        </div>

        <!-- Contacto institucional (pie de los contratos) -->
        <div class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm space-y-4 lg:col-span-2">
          <div>
            <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.contact') }}</h2>
            <p class="text-xs text-prohealth-700/70 mt-0.5">{{ t('organization.sections.contactHelp') }}</p>
          </div>
          <UFormField :label="t('organization.fields.address')" name="address">
            <UTextarea
              v-model="state.address"
              :rows="2"
              :placeholder="t('organization.fields.addressPlaceholder')"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <UFormField :label="t('organization.fields.email')" name="email">
              <UInput
                v-model="state.email"
                type="email"
                icon="i-lucide-mail"
                :placeholder="t('organization.fields.emailPlaceholder')"
                class="w-full"
                :disabled="!canUpdate || isSubmitting"
              />
            </UFormField>
            <UFormField
              :label="t('organization.fields.phones')"
              :help="t('organization.fields.phonesHelp')"
              name="phones"
            >
              <UInput
                v-model="state.phones"
                icon="i-lucide-phone"
                :placeholder="t('organization.fields.phonesPlaceholder')"
                class="w-full"
                :disabled="!canUpdate || isSubmitting"
              />
            </UFormField>
          </div>
        </div>

        <!-- Firmante autorizado (firma por la empresa en los contratos) -->
        <div class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm space-y-4 lg:col-span-2">
          <div>
            <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.signatory') }}</h2>
            <p class="text-xs text-prohealth-700/70 mt-0.5">{{ t('organization.sections.signatoryHelp') }}</p>
          </div>
          <UFormField :label="t('organization.fields.signatoryName')" name="signatoryName">
            <UInput
              v-model="state.signatoryName"
              icon="i-lucide-signature"
              :placeholder="t('organization.fields.signatoryNamePlaceholder')"
              class="w-full"
              :disabled="!canUpdate || isSubmitting"
            />
          </UFormField>
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <UFormField :label="t('organization.fields.signatoryDocument')" name="signatoryDocumentNumber">
              <div class="flex gap-2">
                <DocumentTypePrefixSelect
                  v-model="state.signatoryDocumentType"
                  :codes="DOCUMENT_TYPE_CODES"
                  :placeholder="t('organization.fields.signatoryDocumentType')"
                  class="w-28"
                  :disabled="!canUpdate || isSubmitting"
                />
                <UInput
                  v-model="state.signatoryDocumentNumber"
                  :placeholder="t('organization.fields.signatoryDocumentNumberPlaceholder')"
                  class="flex-1"
                  :disabled="!canUpdate || isSubmitting"
                />
              </div>
            </UFormField>
            <UFormField :label="t('organization.fields.signatoryPosition')" name="signatoryPosition">
              <UInput
                v-model="state.signatoryPosition"
                :placeholder="t('organization.fields.signatoryPositionPlaceholder')"
                class="w-full"
                :disabled="!canUpdate || isSubmitting"
              />
            </UFormField>
          </div>
        </div>
      </div>
    </UForm>

    <!-- Términos y condiciones por tipo de contrato -->
    <div v-if="!loading" class="bg-white rounded-2xl border border-prohealth-100 p-6 shadow-sm">
      <h2 class="text-base font-bold text-prohealth-900">{{ t('organization.sections.terms') }}</h2>
      <p class="text-xs text-prohealth-700/70 mt-0.5 mb-4">{{ t('organization.terms.help') }}</p>

      <div class="flex gap-2 border-b border-prohealth-100 mb-5">
        <button
          v-for="type in TERM_TYPE_TABS"
          :key="type"
          type="button"
          class="px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors"
          :class="activeTermTab === type
            ? 'border-prohealth-600 text-prohealth-900'
            : 'border-transparent text-prohealth-400 hover:text-prohealth-700'"
          @click="selectTermTab(type)"
        >
          {{ t(`organization.terms.types.${type}`) }}
        </button>
      </div>

      <div v-if="activeTerm.loading" class="py-12 flex flex-col items-center justify-center gap-2 text-prohealth-500">
        <UIcon name="i-lucide-loader-circle" class="w-6 h-6 animate-spin" />
        <span class="text-sm">{{ t('common.loading') }}</span>
      </div>

      <!-- Keyed on the active type so switching tabs remounts the editor with that
           tab's own state instead of patching the previous tab's inputs. -->
      <div v-else :key="activeTermTab" class="space-y-4">
        <p class="text-xs text-prohealth-700 bg-prohealth-50 rounded-lg p-3">
          {{ t(`organization.terms.audience.${activeTermTab}`) }}
        </p>

        <!-- ALLY: every template (one stream per scope) with its scope; "Editar" loads that stream. -->
        <div v-if="activeTermTab === TERM_TYPES.ALLY" class="space-y-2">
          <h3 class="text-sm font-bold text-prohealth-900">{{ t('organization.terms.versionsList.title') }}</h3>
          <p v-if="!activeTerm.versions.length" class="text-xs text-prohealth-700/70">
            {{ t('organization.terms.versionsList.empty') }}
          </p>
          <div v-else class="overflow-x-auto rounded-lg border border-prohealth-100">
            <table class="w-full text-xs">
              <thead class="bg-prohealth-50 text-prohealth-700">
                <tr>
                  <th class="text-left font-semibold px-3 py-2">{{ t('organization.terms.fields.title') }}</th>
                  <th class="text-left font-semibold px-3 py-2">{{ t('organization.terms.versionsList.scope') }}</th>
                  <th class="text-left font-semibold px-3 py-2">{{ t('organization.terms.fields.validFrom') }}</th>
                  <th class="text-left font-semibold px-3 py-2">{{ t('organization.terms.versionsList.status') }}</th>
                  <th class="text-left font-semibold px-3 py-2">{{ t('organization.terms.versionsList.public') }}</th>
                  <th class="text-left font-semibold px-3 py-2">{{ t('organization.terms.versionsList.mandatory') }}</th>
                  <th class="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                <tr v-for="v in activeTerm.versions" :key="v.uuid" class="border-t border-prohealth-100">
                  <td class="px-3 py-2 text-prohealth-900">{{ v.title }}</td>
                  <td class="px-3 py-2 text-prohealth-700">{{ termScopeLabel(v) }}</td>
                  <td class="px-3 py-2 text-prohealth-700 whitespace-nowrap">{{ formatDate(v.validFrom, 'datetime') }}</td>
                  <td class="px-3 py-2 text-prohealth-700">
                    {{ t(`organization.terms.versionsList.statuses.${termRowStatus(v, activeTerm.versions)}`) }}
                  </td>
                  <td class="px-3 py-2 text-prohealth-700">{{ v.isPublic ? t('common.yes') : t('common.no') }}</td>
                  <td class="px-3 py-2 text-prohealth-700">{{ v.isMandatory ? t('common.yes') : t('common.no') }}</td>
                  <td class="px-3 py-2 text-right">
                    <UButton size="xs" color="neutral" variant="ghost" icon="i-lucide-pencil" @click="editTermStream(v)">
                      {{ t('organization.terms.versionsList.edit') }}
                    </UButton>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- ALLY: optional scope. Picks which template stream the editor below works on. -->
        <div v-if="activeTermTab === TERM_TYPES.ALLY" class="rounded-lg border border-prohealth-100 p-3 space-y-3">
          <div>
            <h3 class="text-sm font-bold text-prohealth-900">{{ t('organization.terms.scope.title') }}</h3>
            <p class="text-xs text-prohealth-700/70 mt-0.5">{{ t('organization.terms.scope.help') }}</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <UFormField :label="t('organization.terms.scope.segment')">
              <USelectMenu
                v-model="activeTerm.segment"
                clear
                :items="segmentItems"
                label-key="label"
                value-key="value"
                :placeholder="t('organization.terms.scope.any')"
                :disabled="!canManageTerms"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="t('organization.terms.scope.allyType')">
              <CommonEntityReferenceSelect
                v-model="activeTerm.allyTypeUuid"
                entity="ally_type"
                icon="i-lucide-tags"
                :placeholder="t('organization.terms.scope.any')"
                :disabled="!canManageTerms"
                :lazy="allyTypeLazy"
              />
            </UFormField>
            <UFormField :label="t('organization.terms.scope.ally')">
              <CommonEntityReferenceSelect
                v-model="activeTerm.allyUuid"
                :search="searchAllies"
                entity="ally"
                icon="i-lucide-handshake"
                :placeholder="t('organization.terms.scope.any')"
                :disabled="!canManageTerms"
              />
            </UFormField>
          </div>
        </div>

        <div v-if="activeTerm.currentContent" class="text-xs text-prohealth-600 bg-prohealth-50 rounded-lg p-3">
          {{ t('organization.terms.currentSince', { date: formatDate(activeTerm.currentValidFrom, 'datetime') }) }}
        </div>
        <div v-else class="text-xs text-amber-600 bg-amber-50 rounded-lg p-3">
          {{ t('organization.terms.noCurrent') }}
        </div>
        <div v-if="activeTerm.editingUuid" class="text-xs text-prohealth-600 bg-cyan-50 rounded-lg p-3">
          {{ t('organization.terms.editingScheduled') }}
        </div>

        <UFormField :label="t('organization.terms.fields.title')">
          <UInput v-model="activeTerm.title" class="w-full" :disabled="!canManageTerms" />
        </UFormField>

        <!-- Variables of this contract type, from the backend. Tokens are built in
             JS, not i18n: `{` `}` are vue-i18n interpolation syntax. -->
        <div class="text-xs text-prohealth-700 bg-prohealth-50 rounded-lg p-3 space-y-2">
          <p>{{ t('organization.terms.variables.help') }}</p>
          <p v-if="!activeTerm.variablesLoaded && !activeTerm.variables.length" class="text-prohealth-700/70">
            {{ activeTerm.loading ? t('organization.terms.variables.loading') : t('organization.terms.variables.empty') }}
          </p>
          <ul v-else class="grid grid-cols-1 lg:grid-cols-2 gap-x-4 gap-y-1">
            <li v-for="variable in activeTerm.variables" :key="variable.key" class="flex items-start gap-1 min-w-0">
              <button
                type="button"
                class="font-mono text-prohealth-900 hover:text-prohealth-600 hover:underline disabled:no-underline disabled:cursor-default text-left break-all"
                :title="t('organization.terms.variables.insert', { variable: termsVariableToken(variable.key) })"
                :disabled="!canManageTerms"
                @click="insertTermVariable(variable.key)"
              >
                {{ termsVariableToken(variable.key) }}
              </button>
              <UButton
                size="xs"
                color="neutral"
                variant="link"
                :icon="copiedVariable === variable.key ? 'i-lucide-check' : 'i-lucide-copy'"
                :aria-label="copiedVariable === variable.key ? t('organization.terms.variables.copied') : t('organization.terms.variables.copy')"
                class="shrink-0 -my-0.5"
                @click="copyTermVariable(variable.key)"
              />
              <span class="text-prohealth-700/80">— {{ variable.description }}</span>
            </li>
          </ul>
        </div>

        <UFormField :label="t('organization.terms.fields.content')">
          <MarkdownEditor ref="termEditorRef" v-model="activeTerm.contentMarkdown" :disabled="!canManageTerms" />
        </UFormField>

        <UAlert
          v-if="activeTerm.invalidVariables.length"
          color="error"
          variant="soft"
          icon="i-lucide-circle-alert"
          :title="t('organization.terms.variables.invalidTitle')"
        >
          <template #description>
            <p>{{ t('organization.terms.variables.invalidHelp') }}</p>
            <ul class="mt-1 flex flex-wrap gap-2">
              <li v-for="key in activeTerm.invalidVariables" :key="key">
                <code class="font-mono">{{ termsVariableToken(key) }}</code>
              </li>
            </ul>
          </template>
        </UAlert>

        <div class="space-y-2">
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            :icon="showTermPreview ? 'i-lucide-eye-off' : 'i-lucide-eye'"
            :disabled="!activeTerm.previewRendered"
            @click="showTermPreview = !showTermPreview"
          >
            {{ showTermPreview ? t('organization.terms.preview.hide') : t('organization.terms.preview.show') }}
          </UButton>
          <p v-if="!activeTerm.previewRendered" class="text-xs text-prohealth-700/70">
            {{ t('organization.terms.preview.empty') }}
          </p>
          <template v-else-if="showTermPreview">
            <p class="text-xs text-prohealth-700/70">{{ t('organization.terms.preview.help') }}</p>
            <div
              class="terms-content max-h-96 overflow-y-auto rounded-lg border border-prohealth-100 bg-prohealth-50/40 p-4 text-sm text-prohealth-800"
              v-html="termPreviewHtml"
            />
          </template>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <UFormField :label="t('organization.terms.fields.validFrom')">
            <UInput v-model="activeTerm.validFrom" type="datetime-local" class="w-full" :disabled="!canManageTerms" />
          </UFormField>
          <UFormField :label="t('organization.terms.fields.isPublic')" :help="t('organization.terms.isPublicHelp')">
            <USwitch v-model="activeTerm.isPublic" :disabled="!canManageTerms" />
          </UFormField>
          <UFormField :label="t('organization.terms.fields.isMandatory')" :help="t('organization.terms.isMandatoryHelp')">
            <USwitch
              :model-value="activeTerm.isMandatory"
              :disabled="!canManageTerms || savingMandatory"
              @update:model-value="onMandatoryChange(activeTermTab, $event)"
            />
          </UFormField>
        </div>

        <UButton
          color="primary"
          variant="outline"
          icon="i-lucide-save"
          :loading="savingTerm"
          :disabled="!canManageTerms"
          @click="saveTermTab(activeTermTab)"
        >
          {{ activeTerm.editingUuid ? t('organization.terms.saveScheduled') : t('organization.terms.publishNew') }}
        </UButton>
      </div>
    </div>

    <!-- Discard unsaved changes before refreshing -->
    <UModal v-model:open="discardConfirmOpen" :title="t('common.discardChangesTitle')">
      <template #body>
        <p class="text-sm text-prohealth-700">{{ t('common.discardChangesBody') }}</p>
        <div class="flex items-center justify-end gap-3 pt-5">
          <UButton color="neutral" variant="ghost" @click="discardConfirmOpen = false">
            {{ t('common.cancel') }}
          </UButton>
          <UButton color="warning" icon="i-lucide-refresh-cw" @click="discardAndRefresh">
            {{ t('common.discardAndRefresh') }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>

<style scoped>
.terms-content :deep(h1) { font-size: 1.2rem; font-weight: 800; margin: 0.6em 0 0.4em; }
.terms-content :deep(h2) { font-size: 1.05rem; font-weight: 700; margin: 0.6em 0 0.4em; }
.terms-content :deep(p) { margin: 0.5em 0; line-height: 1.6; }
.terms-content :deep(ul), .terms-content :deep(ol) { margin: 0.4em 0 0.4em 1.3em; }
.terms-content :deep(li) { margin: 0.2em 0; }
.terms-content :deep(strong) { font-weight: 700; }
</style>
