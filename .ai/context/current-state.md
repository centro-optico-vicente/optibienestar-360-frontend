# Estado actual del frontend (snapshot)

> **Actualizado:** 2027-01-01 (parcial: portales, módulos de negocio, roles y cambios recientes; el resto es del 2026-06-01, ver también la nota del 2026-10-08)

> **Refresh parcial 2026-10-08** (ver [auditoría hub 2026-09-23](https://github.com/fenix-core/centro-optico-vicente/blob/main/.ai/notes/2026-09-23_audit.md) hallazgos H-E-1 y H-D-2): la fila "Portales aliado/afiliado/promotor ❌ Pendientes" de abajo ya no es cierta — `app/pages/` tiene **61 archivos `.vue`** incluyendo `aliado/`, `afiliado/`, `aliados/`, `promotor/` ya en construcción/mergeados (renombrados 2026-10-19 a `allies/`, `members/`, `advisors/` — rutas autenticadas en inglés plural; `aliados/` sigue siendo el directorio público). No se reescribió la tabla completa (requiere inventariar verticales uno por uno, fuera de alcance de esta corrección) — usar `checklists/vertical-*.md` para el estado real por vertical.
>
> **Drift de seguridad — decidido 2026-10-09 (H-D-2 cerrado):** `app/stores/auth.ts` guarda `refreshToken` en `localStorage` y `accessToken`/`user` en `sessionStorage`. El dueño del producto confirmó mantener este storage — es una corrección intencional para continuidad de sesión multi-pestaña, no un descuido — y agregar CSP (`docker/default.conf`) como mitigación XSS. Formalizado en [ADR 0024 del hub](https://github.com/fenix-core/centro-optico-vicente/blob/main/.ai/decisions/0024-jwt-token-storage.md). ADR 0002 local y el hub `specs/03-security.md` deben actualizarse para dejar de describir cookie httpOnly (ya corregido en `specs/03-security.md` del hub).

## Resumen

| Aspecto | Estado |
|---|---|
| Bootstrap Nuxt 4 (SPA, `ssr: false`) | ✅ Hecho |
| Nuxt UI / Tailwind | ✅ Instalados |
| Pinia + VueUse + i18n (`es`) | ✅ Configurados |
| Auth (login, recover/reset password) | ✅ Hecho |
| RBAC editable (usuarios + roles + permisos) | ✅ Hecho |
| Catálogos (gestión de datos maestros) | ✅ Hecho |
| Layouts (`auth`, `dashboard`, `default`) | ✅ Hecho |
| Middleware (`auth.global`, `can`, `role`) | ✅ Hecho |
| Composables (10: `useApi`, `useAuth`, `usePermissions`, `useRoles`, `useUsers`, `useCatalog`…) | ✅ Hecho |
| Imagen Docker (Nginx + config en runtime) | ✅ Hecho (ADR 0006) |
| CI/CD (GitHub Actions) + `.githooks/` | ✅ Hecho |
| Portales aliado (`/allies`), afiliado (`/members`) y asesor (`/advisors`) | ✅ En uso; falta lo que marcan los checklists |
| Módulos de negocio (afiliados, membresías, pagos, validador, comisiones, campañas, subsidios, contratos corporativos) | ✅ Con pantallas; falta lo que marcan los checklists |
| Tests E2E | ❌ Pendientes |

## Estructura del repo HOY

```
optibienestar-360-frontend/
├── app/
│   ├── pages/              # login, recover/reset-password, 403, index
│   │   └── dashboard/      # index, users/, roles/, catalogs/, change-password, [...slug]
│   ├── layouts/            # auth.vue, dashboard.vue, default.vue
│   ├── composables/        # 10 (useApi, useAuth, usePermissions, useRoles, useUsers, useCatalog, …)
│   ├── middleware/         # auth.global.ts, can.ts, role.ts
│   ├── stores/             # auth.ts (Pinia)
│   ├── plugins/            # can.ts (v-can), 00.runtime-config.client.ts
│   ├── utils/              # catalog-registry.ts
│   ├── components/ · types/ · assets/
├── i18n/locales/es.json
├── docker/                 # alpine/debian Dockerfiles + nginx conf + entrypoint
├── .github/workflows/      # ci.yaml + publish.yaml
├── .githooks/              # pre-push (regla cero)
├── public/config.js        # runtime config placeholder (dev)
├── nuxt.config.ts · app.config.ts · package.json · pnpm-lock.yaml
├── CLAUDE.md · README.md · .ai/
└── LICENSE · .gitignore
```

## Roles del sistema

`SYSTEM`, `ADMINISTRADOR`, `OPERADOR`, `ALIADO`, `AFILIADO`, `PROMOTOR`. Hoy el panel
admin (`/dashboard/*`) cubre `SYSTEM`/`ADMINISTRADOR`/`OPERADOR`; `ALIADO`, `AFILIADO` y `PROMOTOR`
tienen su portal en `/allies`, `/members` y `/advisors`.

## Próximos pasos

Por vertical en [`../checklist.md`](../checklist.md) (orden en [`../checklist-vertical.md`](../checklist-vertical.md)):
las vistas 1 (Auth/RBAC) y 2 (Catálogos) están completas; siguen 3 (Aliados),
4 (Afiliados), 5 (Membresías), 6 (Pagos), 7 (Validador), 8 (Promotores),
9 (Portal/Carnet) y 10 (Optimización/Reportes/QA).

## Cambios recientes

- **2027-01-01** — Release 0.1.019, desplegada en test. Subsidios ([hub ADR 0041](https://github.com/centro-optico-vicente/centro-optico-vicente/blob/main/.ai/decisions/0041-organization-subsidy-mode.md)): pantalla admin con bitácora (#387), tarjeta en el portal del afiliado (#388), modo en Organización (#390) y tope del asesor (#391). QA manual pendiente. El proxy de la API dentro de la imagen (#339) se cerró sin mezclar: lo reemplaza Traefik (hub ADR 0043).
- **2026-11-26/28** — Contadores configurables en el login (#393), auto-registro de asesores (#395) y tarjeta de cumpleaños según el rol (#396).
- **2026-11-22** — Contratos corporativos en el panel (#389).
- **2026-11-14** — Campañas con cupos (hub ADR 0038): descuento fijo (#367), cierre configurable y tope compartido (#368), cupos pendientes/confirmados (#369), vales de aliados y canje en el validador (#370, #371), y controles de cupo con pestañas "Cupos" y "Pagos", inconsistencias y estado del cupo en los pagos (#375).
- **2026-11-14** — Pagos y cartera: "Mis pagos" abre con la mensualidad (#372); "Recordar pago" por WhatsApp desde la cartera del asesor (#374).
- **2026-11-14** — Rol de inicio: selector "Iniciar siempre con este rol" (#363) y estrella/insignia en roles y usuarios (#365).
- **2026-11-14** — Notificaciones en el sistema (hub ADR 0039): bandeja `/v1/me/notifications` (`useNotifications`, `types/notifications.ts`, registro de tipos `utils/notificationTypes.ts`); el plugin `notifications.client.ts` consulta el contador de no leídas (al iniciar sesión, al cambiar de rol, al volver a la ventana y cada minuto) y muestra cada notificación nueva de tipo toast con botón de cierre (al cerrarla queda leída). Primer tipo: `REGISTRATION_APPROVED` («¡Ya eres parte de OptiBienestar!»). El plugin `approval-watch.client.ts` detecta la aprobación de un aliado o afiliado pendiente con la sesión abierta (`GET /v1/me`) y renueva el token sin pedir un nuevo login; el contrato del rol nuevo se revisa al cambiar el rol activo. Campana e historial quedan para una fase posterior. Depende del backend «feat: Add in-app notifications inbox».
- **2026-11-14** — Distribuir cartera: página `/dashboard/advisors/portfolio-distribution` (`MEMBER_ASSIGN_PROMOTER`) para repartir afiliados sin asesor o la cartera de un asesor (incluso inactivo) entre varios asesores, en partes iguales o por cantidad, con vista previa; opción «Sin asesor» (`unassigned=true`) en los filtros de asesor de afiliados, aliados, solicitudes de alianza y de afiliación; asignación de asesor en bloque en el listado de aliados (`ALLY_ASSIGN_PROMOTER`); «Cambiar asesor» en el detalle de una solicitud de afiliación no final (`AFFILIATION_REQUEST_ASSIGN_PROMOTER`). Depende de los endpoints del backend «feat: Add portfolio distribution endpoints».
- **2026-10-21** — Solicitudes de afiliación (backend V188): `/afiliarse` envía una solicitud (`POST /v1/public/affiliation-requests`) con vista previa en vivo del contrato; pantallas admin `/dashboard/affiliation-requests` (listado + detalle con corrección, contrato aceptado, bitácora, aprobar/rechazar con motivo) y portal del asesor `/advisors/affiliation-requests`; composable `useAffiliationRequests`, tipos `types/affiliationRequests.ts`, permisos `AFFILIATION_REQUEST_*` en el menú.
- **2026-06-01** — Imagen Docker + CI/CD + config en runtime ([ADR 0006](../decisions/loc-0006-ci-cd-docker-runtime-config.md)); `.githooks/`; ADRs locales 0006–0010; checklist separado por fase/vertical.
- **2026-05-31** — RBAC editable: gestión de usuarios, roles y permisos por dominio.
- **2026-05-18** — Bootstrap del `.ai/` local del frontend.
