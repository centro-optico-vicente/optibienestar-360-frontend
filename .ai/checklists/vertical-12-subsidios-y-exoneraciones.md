# Vista 12 — Subsidios y Exoneraciones (Adicionales v2)

> 🆕 **Vista nueva, parte de Adicionales v2.** Equivalente UI del [backend vertical-12](https://github.com/fenix-core/optibienestar-360-backend/blob/main/.ai/checklists/vertical-12-subsidios-y-exoneraciones.md). Ítem PDF #1 — "Gestión de Subsidios y Exoneraciones".
> Mapa de trazabilidad: [`../scope-additions-v2.md`](../scope-additions-v2.md) · Índice: [../checklist.md](../checklist.md) · Orden: [../checklist-vertical.md](../checklist-vertical.md)
>
> **Caso de uso (PDF):** controles para omitir o subsidiar el pago de mensualidades a perfiles especiales (fundaciones, iglesias, casos de bajos recursos) manteniendo registro formal en auditoría. UI con permisos por acción (`SUBSIDY_CREATE` / `_UPDATE` / `_DELETE`, que reemplazan a `SUBSIDY_APPROVE`) y `ALLOWS_DISCOUNT`.

## Admin — gestión de subsidios

- [x] [v2] [P0/C3] Página `pages/admin/subsidies/index.vue` — tabla de subsidios (filtro por afiliado, estado activo/revocado, vigencia) contra `GET /v1/admin/subsidies?memberId=...` (RSQL + paginación). Columnas: afiliado, `percentage` (badge "100% exonerado" vs "X% subsidio"), vigencia (`valid_from`–`valid_until`), autorizó, estado. _(`app/pages/dashboard/subsidies.vue`, [#387](https://github.com/centro-optico-vicente/optibienestar-360-frontend/pull/387). Filtros: texto, afiliado y vigencia. El listado solo trae subsidios no revocados; ver el pendiente de abajo.)_
- [x] [v2] [P0/C2] Modal/página `new.vue` — crear subsidio (`POST /v1/admin/subsidies`): selector de afiliado, `percentage` (slider/input 0–100), `reason` **obligatorio**, `valid_from`, `valid_until` (opcional = indefinido). Solo visible/habilitado con permiso `SUBSIDY_APPROVE`. _(Modal en la misma página con `monthlyPercentage` e `inscriptionPercentage`; permiso `SUBSIDY_CREATE`. #387.)_
- [x] [v2] [P0/C2] Editar subsidio (`PUT /v1/admin/subsidies/{uuid}`) y revocar (`DELETE` soft → `active=false`) con confirmación + `reason`. Gated por `SUBSIDY_APPROVE`. _(Permisos `SUBSIDY_UPDATE` / `SUBSIDY_DELETE`. Revocar pide confirmación pero no motivo: el `DELETE` no lo recibe. #387.)_
- [x] [v2] [P0/C2] Vista de **historial de auditoría** del subsidio (`GET /v1/admin/subsidies/{uuid}/log`) — timeline inmutable CREATED/REVOKED/MODIFIED con actor, fecha, before/after, reason. El PDF exige "registro formal en auditoría". _(Línea de tiempo con antes → después por campo. #387.)_

- [ ] [P2/C2] Consultar subsidios revocados y mostrar quién autorizó: el listado no tiene filtro de estado ni columna "autorizó" (hoy solo se ve en la bitácora).

## Modo de subsidios por organización ([hub ADR 0041](https://github.com/centro-optico-vicente/centro-optico-vicente/blob/main/.ai/decisions/0041-organization-subsidy-mode.md))

> Desplegado en test el 2027-01-01 (0.1.019).

- [x] [P1/C2] Selector del modo en Organización (Inactivo / Mensualidad / Inscripción / Inscripción + mensualidad). _([#390](https://github.com/centro-optico-vicente/optibienestar-360-frontend/pull/390).)_
- [x] [P1/C3] La pantalla de subsidios sigue el modo (oculta del menú si está inactivo, solo los porcentajes habilitados), muestra el origen y aplica el tope del asesor, con confirmación si tiene `SUBSIDY_EXCEED_DISCOUNT_CAP`. _([#391](https://github.com/centro-optico-vicente/optibienestar-360-frontend/pull/391).)_
- [ ] [P1/C2] QA manual en test de los cuatro modos, el tope del asesor y la tarjeta del afiliado.

## Admin — descuentos puntuales (permiso `ALLOWS_DISCOUNT`)

- [x] [v2] [P0/C2] En la vista de un pago PENDING (vista-6 Pagos), acción "Aplicar descuento" → `POST /v1/admin/payments/{uuid}/discount` con `reason` obligatorio. Distinto de subsidio: aplica a UN pago, no es recurrente. Botón gated por `ALLOWS_DISCOUNT`. _(`PaymentDiscountPopover` en `dashboard/collections/[uuid].vue`; respeta el tope de `GET /v1/admin/payments/discount-authority`.)_

## Portal afiliado — transparencia

- [x] [v2] [P0/C2] En `pages/members/` mostrar los subsidios activos del titular (`GET /v1/me/subsidies`) — solo lectura, sin edición. Badge "Tu mensualidad está exonerada/subsidiada X%". _(`MySubsidiesCard`, permiso `SUBSIDY_VIEW_OWN`. [#388](https://github.com/centro-optico-vicente/optibienestar-360-frontend/pull/388).)_

## Cambios asociados en otras vistas

> Subsidios no es módulo aislado: afecta cómo se ve la solvencia y los recibos.

- [ ] [v2] [P0/C2] **vista-5 (Membresías)** — el badge de estado debe reflejar `ACTIVE/SOLVENT` por subsidio 100% aunque NO exista pago (el backend lo computa así). Mostrar "Solvente por subsidio" diferenciado de "Solvente por pago" cuando el backend lo exponga.
- [ ] [v2] [P0/C2] **vista-6 (Pagos) / carnet** — los recibos generados muestran "Subsidio aplicado: X%" como línea separada del monto base.

## Pendientes (TBD) — dependen de decisión de negocio

- [x] [v2] [P0/C1] **TBD:** ¿UI soporta subsidios parciales (X%) o solo exoneración 100%? (la columna `percentage` del backend ya lo permite — alinear con contrato comercial). _(Resuelto: 0–100 % en mensualidad e inscripción por separado.)_
- [ ] [v2] [P0/C1] **TBD:** ¿se notifica al titular (in-app/email) cuando se le otorga/revoca un subsidio? — depende del módulo de notificaciones (vista-9).
