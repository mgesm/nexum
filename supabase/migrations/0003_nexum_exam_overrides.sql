-- Nexum: Personalización y correcciones de exámenes (cambios de fecha, hora, aula o incidencias)
-- Migración estrictamente aditiva sobre public.nexum_user_config (sin tocar tablas ajenas)

ALTER TABLE public.nexum_user_config
  ADD COLUMN IF NOT EXISTS exam_overrides jsonb NOT NULL DEFAULT '{}'::jsonb;
