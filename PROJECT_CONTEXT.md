# Nexum — Contexto técnico y operativo

> **Versión del documento:** 2.6  
> **Última actualización:** 2027-01-02  
> **Versión de aplicación (`APP_VERSION`):** `2027.01.02.5`  
> **Repositorio:** `mgesm/nexum` (rama `main`)  
> **Producción:** https://mgesm.github.io/nexum/  
> **Supabase:** proyecto `bpwwjfibxjvrkodhvthe` (`habtrack`, tablas aisladas `nexum_*`)

## Instrucción obligatoria para cualquier chat nuevo

1. Lee este documento completo antes de modificar código, migraciones o despliegue.
2. Contrasta con el código actual y con el estado remoto en GitHub (`mgesm/nexum`) y Supabase (`bpwwjfibxjvrkodhvthe`).
3. **Nunca** anotes aquí secretos, claves privadas, tokens, `service_role` keys ni `geminiApiKey`.
4. **Aislamiento en Supabase:** el proyecto `bpwwjfibxjvrkodhvthe` aloja también tablas de `habtrack`. **Jamás** modifiques, borres ni alteres políticas de tablas que no empiecen por `nexum_`.
5. Tras cada cambio funcional, técnico o publicación, actualiza `APP_VERSION`, `APP_PUBLISHED_AT`, las secciones afectadas y el changelog de este archivo.

---

## 1. Qué es Nexum

**Nexum** es un dashboard de estudio universitario (orientado al grado en ADE: asignaturas cuantitativas como Econometría/Estadística y teóricas/jurídicas como Derecho del Trabajo) diseñado bajo filosofía **Local-First + sincronización multidispositivo**:

- **Almacenamiento local inmediato:** IndexedDB mediante Dexie.js (`NexumDB`), permitiendo uso instantáneo y offline en PC y iPhone (PWA instalable).
- **Sincronización en la nube:** Supabase Auth (Email + Contraseña), Postgres con RLS estricto (`(select auth.uid()) = user_id`), borrado lógico (`deleted_at`), cola offline idempotente (`syncQueue`) y suscripción Realtime.
- **Matemáticas y documentos:** soporte nativo Markdown + GFM + KaTeX (`$...$` y `$$...$$`), extracción local de texto desde PDFs (`pdfjs-dist` con Web Worker ESM) e integración opcional con la API REST de Google Gemini (`geminiApiKey` almacenada **exclusivamente en local**).
- **Planificación y foco:** algoritmo de urgencia de exámenes + alerta de Curva del Olvido ($\ge 7$ días), repetición espaciada SM-2 + modo test, temporizador Deep Work / Pomodoro con Modo Zen y analítica con Recharts.

---

## 2. Stack y Estructura

- **Frontend:** Vite + React 18 + TypeScript estricto + Tailwind CSS (`darkMode: 'class'`, paleta Linear/Notion `#09090B` / `#FAFAFA`).
- **Enrutado:** Hash URL ligero (`useHashRoute`: `#/`, `#/subject/:id`, `#/flashcards`, `#/analytics`, `#/settings`), 100% compatible con la subruta `/nexum/` de GitHub Pages.
- **CI/CD:** `.github/workflows/deploy.yml` compila en push a `main` inyectando variables públicas del repositorio (`VITE_BASE_PATH`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) y despliega en GitHub Pages (`build_type: workflow`).

---

## 3. Esquema Supabase (`bpwwjfibxjvrkodhvthe`)

Migraciones aplicadas:
- `supabase/migrations/0001_nexum_initial_schema.sql` (`nexum_initial_schema`)
- `supabase/migrations/0002_nexum_ucam_canvas_fields.sql` (`nexum_ucam_canvas_fields`)
- `supabase/migrations/0003_nexum_exam_overrides.sql` (`nexum_exam_overrides`)

Edge Function desplegada:
- `supabase/functions/nexum-ucam-proxy/index.ts` (`nexum-ucam-proxy` v3): proxy autenticado por JWT de usuario (`supabase.auth.getUser()`) con CORS restringido a `https://mgesm.github.io` / `localhost` y lista blanca anti-SSRF para `laurea.ucam.edu` (guías docentes y horarios semanales PDS en vivo `laurea-schedule`) y `canvas.ucam.edu` (cursos, módulos completos con expansión de ítems, páginas de texto `canvas-page` convertidas a Markdown, descarga de cualquier archivo por `fileId`, tareas en lote `canvas-all-assignments` y calendario `.ics`).

| Tabla | Clave primaria | Propósito y seguridad |
|---|---|---|
| `public.nexum_subjects` | `id (uuid)` | Asignaturas (`quantitative` / `theoretical`), color, fecha/peso de examen, enlaces opcionales `laurea_code`, `canvas_course_id`, `calendar_ics_url`, `guide_imported_at`, `deleted_at`. RLS por `user_id`. |
| `public.nexum_topics` | `id (uuid)` | Temas ordenados (`order_index`), semáforo (`status`), `summary_markdown`, `key_formulas (jsonb)`, `sub_tasks (jsonb)`, `canvas_module_id`, `deleted_at`. RLS por `user_id`. |
| `public.nexum_flashcards` | `id (uuid)` | Tarjetas Markdown+LaTeX con estado SM-2 (`ease_factor`, `interval_days`, `repetitions`, `next_review_date`), `deleted_at`. RLS por `user_id`. |
| `public.nexum_study_sessions` | `id (uuid)` | Sesiones Pomodoro / Libre registradas para racha y analítica, `deleted_at`. RLS por `user_id`. |
| `public.nexum_user_config` | `user_id (uuid)` | Preferencias sincronizadas (`gemini_model`, tiempos Pomodoro, `daily_goal_minutes`, `theme`, `exam_overrides jsonb`). **No incluye `gemini_api_key`**. |
| `public.nexum_canvas_credentials` | `user_id (uuid)` | Credenciales privadas de Canvas LMS por usuario (`canvas_base_url`, `canvas_token` de 30 días, `canvas_token_expires_at`, `calendar_ics_url`). RLS estricto por `user_id`; nunca devuelto en texto plano al navegador ni incluido en backups JSON. |

Todas las tablas cuentan con trigger `trg_nexum_*_updated_at` (`public.nexum_set_updated_at()`, `search_path = public`) y están añadidas a la publicación `supabase_realtime`.

---

## 4. Plan de Fases

- [x] **Fase 1 (Carbon):** Provisionamiento GitHub + Supabase (`nexum_*` + RLS + Realtime), arquitectura Vite/TS/Tailwind, Dexie + motor `sync.ts` + `seedData.ts`, `AuthScreen` y layout responsive (`Sidebar` + `MobileNav`).
- [x] **Fase 2 (Neon):** `planner.ts` (urgencia y curva del olvido), `DashboardPage`, `SubjectModal` y vista de `Temario` en `SubjectDetailPage`.
- [x] **Fase 3 (Carbon):** `MathMarkdown`, `pdfExtractor` (worker `pdfjs-dist`), `geminiClient`, `TopicEditor` y `CheatSheetView` (`@media print`).
- [x] **Fase 4 (Neon):** `spacedRepetition` (SM-2), `FlashcardsPage` (`StudyDeck` + `QuizMode`), `TimerContext`, `FocusTimer`, `ZenModeOverlay` y `AnalyticsPage` (Recharts).
- [x] **Fase 5 (Helium):** `SettingsPage`, `backup.ts` (JSON), auditoría final y despliegue verificado en `https://mgesm.github.io/nexum/`.

---

## 5. Changelog

| Fecha | Fase / Versión | Cambios | Validación |
|---|---|---|---|
| 2027-01-01 | Fase 1 (`2027.01.01.1`) | Creación de `mgesm/nexum`, configuración de GitHub Pages y variables de Actions, migración `nexum_initial_schema` en Supabase `bpwwjfibxjvrkodhvthe`, base Vite+React+TS+Tailwind, Dexie + motor de sincronización bidireccional/offline/Realtime, semilla protegida multidispositivo, pantalla de acceso Auth y layout responsive PC/iPhone. | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y `get_advisors` en Supabase sin alertas en `nexum_*`. |
| 2027-01-01 | Fase 2 (`2027.01.01.2`) | Implementación de `planner.ts` (progreso ponderado, índice de urgencia, top 3 temas diarios, alerta Curva del Olvido $\ge 7$d, racha y objetivo diario), `SubjectModal.tsx`, `DashboardPage.tsx` (Command Center + temporizador rápido funcional) y `SubjectDetailPage.tsx` (temario CRUD, reordenación, semáforo de dominio y checklist de subtareas). | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
| 2027-01-01 | Fase 3 (`2027.01.01.3`) | Motor Markdown+GFM+KaTeX (`MathMarkdown.tsx` + `FormulaLatex`), extractor local de PDFs con worker ESM empaquetado para `/nexum/` (`pdfExtractor.ts`), cliente REST de Google Gemini con prompts diferenciados por perfil cuantitativo/teórico (`geminiClient.ts`), editor dividido con autoguardado y panel temporal PDF/IA (`TopicEditor.tsx`) y formulario rápido imprimible (`CheatSheetView.tsx` + `@media print`). | `tsc --noEmit`, verificación del asset `pdf.worker.min-*.mjs` en `dist/assets/` y despliegue en GitHub Pages. |
| 2027-01-01 | Fase 4 (`2027.01.01.4`) | Algoritmo SM-2 (`spacedRepetition.ts`), Flashcards con flip 3D/LaTeX/atajos y Modo Test de 10 preguntas (`StudyDeck.tsx`, `QuizMode.tsx`, `FlashcardsPage.tsx`), `TimerContext` global persistente en `localStorage` con aviso sonoro Web Audio API y mini-indicador en navegación, `FocusTimer.tsx`, `ZenModeOverlay.tsx` y `AnalyticsPage.tsx` con gráficas Recharts (barras apiladas 7 días + Horas vs `% dominio`). | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
| 2027-01-01 | Fase 5 (`2027.01.01.5`) | `backup.ts` (exportación/importación JSON validada con exclusión estricta de `geminiApiKey`, transacción atómica Dexie y propagación a Supabase), `SettingsPage.tsx` (estado/control Sync Supabase, API Key Gemini local con mostrar/ocultar y prueba de conexión, tiempos Pomodoro/objetivo diario, selector tema Oscuro/Claro, backup JSON con confirmación previa y versión), integración final en `App.tsx`, auditoría de `src/` sin `TODOs` y verificación de build/worker/KaTeX en producción. | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/`, verificación de assets (`pdf.worker.min-*.mjs` + fuentes KaTeX) y despliegue verde en GitHub Pages. |
| 2027-01-01 | Integración UCAM & Canvas (`2027.01.01.6`) | Migración `0002_nexum_ucam_canvas_fields.sql` (`laurea_code`, `canvas_course_id`, `calendar_ics_url`, `guide_imported_at`, `canvas_module_id` y tabla privada `nexum_canvas_credentials` con RLS), Edge Function `nexum-ucam-proxy` (guías docentes de `laurea.ucam.edu` + cursos/módulos/PDFs/tareas/`.ics` de `canvas.ucam.edu`), catálogo oficial ADE Online 2026/27 (Plan en Extinción + 1º Nuevo Plan, 53 asignaturas) en `ucamCatalog.ts`, `UcamImporterModal.tsx`, `CanvasModulePicker.tsx` integrado en `TopicEditor`, botón de Guía Docente en `SubjectDetailPage`, configuración Canvas + `.ics` en `SettingsPage` y banner de renovación 30d en `DashboardPage`. | `tsc --noEmit`, `npm run build`, auditoría de seguridad Supabase (0 alertas en `nexum_*`), verificación CORS/401 en `nexum-ucam-proxy` y despliegue en GitHub Pages. |
| 2027-01-01 | Horarios y Exámenes 26/27 (`2027.01.01.7`) | Catálogo completo de exámenes oficiales UCAM 2026/27 (`ucamExams2026.ts`: Parciales 1C/2C, Finales 1C/2C y Recuperación Julio con fecha, hora y aula exacta + asignación automática al importar), acción `laurea-schedule` en `nexum-ucam-proxy` (horarios semanales en vivo de 1º–4º desde Laurea PDS), nueva pantalla `SchedulePage.tsx` (`#/schedule`), pills de convocatorias oficiales en `SubjectDetailPage.tsx` y hora/aula en las tarjetas del Dashboard. | `tsc --noEmit`, `npm run build`, Edge Function v2 desplegada y publicación en GitHub Pages. |
| 2027-01-01 | Calendario de Exámenes (`2027.01.01.8`) | Nuevo componente `ExamCalendarView.tsx` en `SchedulePage.tsx` con selector **Lista / Calendario**, 4 vistas de calendario (**Semanal**, **Mensual**, **Trimestral** y **Curso 26/27**), saltos rápidos por mes con exámenes, inclusión de exámenes manuales, filtro *Todo el curso* y panel de detalle interactivo para actualizar el planificador en 1 clic. | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
| 2027-01-01 | Edición de Exámenes (`2027.01.01.9`) | Migración aditiva `0003_nexum_exam_overrides.sql` (`exam_overrides jsonb` en `nexum_user_config`), sincronización Dexie + Supabase + backups JSON, nuevo modal `ExamEditModal.tsx` accesible al pinchar sobre cualquier examen en Lista o Calendario (Semanal, Mensual, detalle del día) para editar fecha, franja horaria, aula y nota de incidencia, restaurar dato oficial UCAM y propagar al planificador/Dashboard/SubjectDetailPage. | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
| 2027-01-01 | Materiales, Páginas y Tareas Canvas (`2027.01.01.10`) | Edge Function `nexum-ucam-proxy` v3 (expansión completa de ítems por módulo, lectura de páginas Wiki `canvas-page` convertidas a Markdown, tareas en lote `canvas-all-assignments` y descarga de cualquier formato `.docx`/`.pptx`/`.xlsx`/`.pdf`), nuevo panel visible al entrar en cada asignatura (`CanvasMaterialsPanel.tsx`), importador selectivo de contenidos (`CanvasBulkImporterModal.tsx` con checkboxes por módulo/archivo y extracción PDF/Página), tareas Canvas integradas junto a exámenes en `SchedulePage.tsx` + `ExamCalendarView.tsx` (Semanal/Mensual/Trimestral/Curso) y tarjeta *Próximas entregas Canvas* en `DashboardPage.tsx`. | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/`, Edge Function v3 activa y despliegue en GitHub Pages. |
| 2027-01-01 | Nueva Identidad Visual (`2027.01.01.11` → `2027.01.01.12`) | Rediseño del icono PWA/favicon (`public/icon.svg`) y nuevo componente vectorial `NexumBrand.tsx` con las proporciones exactas de la Propuesta 1 (*Monolith Geometric* `NEXUM.` + isotipo `N.`), integrado en `Sidebar.tsx`, cabecera móvil (`App.tsx`) y pantalla de acceso (`AuthScreen.tsx`). | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
| 2027-01-02 | Navegación Móvil (`2027.01.02.1`) | Añadida la pestaña **Agenda** (`#/schedule`, Exámenes, Tareas y Horarios) directamente en la barra inferior móvil (`MobileNav.tsx`, 6 pestañas adaptadas con `safe-area`) y limpiado el botón duplicado en la cabecera móvil (`App.tsx`). | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
| 2027-01-02 | Lector PDF Interno (`2027.01.02.2`) | Nuevo visor nativo `PdfReaderModal.tsx` sobre `pdfjs-dist` (compatible con escritorio e iPhone/PWA sin descargar archivos): renderizado HiDPI con lazy-load por `IntersectionObserver`, modo scroll continuo o página única, salto de página, zoom adaptable, rotación 90°, filtro lectura nocturna y caché LRU en memoria (`fetchCanvasPdfInMemory`), conectado a `CanvasMaterialsPanel.tsx`, `CanvasModulePicker.tsx` y `TopicEditor.tsx`. | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
| 2027-01-02 | UX Command Center (`2027.01.02.3`) | Tarjetas de asignaturas en `DashboardPage.tsx` convertidas en accesos directos clicables a la asignatura (con `stopPropagation` en el icono de edición) y eliminación del botón redundante *Estudiar ahora*. | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
| 2027-01-02 | Fix vínculo Canvas y Tareas (`2027.01.02.4`) | Corregido bug en `SubjectModal.tsx` que omitía `...initialSubject` y borraba `canvasCourseId`/`laureaCode` al editar una asignatura; añadido `autoRelinkSubjectsWithCanvas` en `ucamClient.ts`, `App.tsx` y `SchedulePage.tsx` para restaurar automáticamente los vínculos con Canvas y mostrar todas las tareas (con y sin fecha límite). | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
| 2027-01-02 | Flashcards y Tests desde PDFs Canvas (`2027.01.02.5`) | Nuevo generador de examen desde los PDFs reales del Aula Virtual (`generateExamDeckFromPdfs` en `geminiClient.ts` + motor local fallback sin API Key en `pdfQuestionGenerator.ts`), modal selector `CanvasPdfStudyGeneratorModal.tsx`, y `QuizMode.tsx` mejorado con preguntas tipo test de 4 opciones, etiqueta del PDF fuente y explicación al responder. | `tsc --noEmit`, `npm run build` con `VITE_BASE_PATH=/nexum/` y despliegue en GitHub Pages. |
