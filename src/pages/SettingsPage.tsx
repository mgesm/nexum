import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  LogOut,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { saveUserConfig } from '../db/database';
import { syncNow, teardownSyncAndSignOut } from '../db/sync';
import {
  APP_PUBLISHED_AT,
  APP_VERSION,
  type CanvasCredentialsStatus,
  type ParsedIcsEvent,
  type SyncState,
  type UserConfig,
} from '../types/study';
import {
  applyBackupPayload,
  exportBackupJson,
  parseAndValidateBackupFile,
  type BackupPreview,
} from '../utils/backup';
import { testGeminiConnection } from '../utils/geminiClient';
import {
  clearCanvasCredentials,
  fetchCanvasIcsEvents,
  getTokenDaysRemaining,
  saveCanvasCredentials,
  testCanvasConnection,
} from '../utils/ucamClient';

interface SettingsPageProps {
  userConfig: UserConfig;
  syncState: SyncState;
  userEmail?: string;
  canvasStatus: CanvasCredentialsStatus | null;
  onCanvasStatusUpdated: (next: CanvasCredentialsStatus) => void;
  onOpenUcamImporter: (tab?: 'catalog' | 'canvas') => void;
}

const GEMINI_MODEL_SUGGESTIONS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  userConfig,
  syncState,
  userEmail,
  canvasStatus,
  onCanvasStatusUpdated,
  onOpenUcamImporter,
}) => {
  // --- Estado local formulario Canvas UCAM (guardado en Supabase RLS) ---
  const [canvasTokenInput, setCanvasTokenInput] = useState('');
  const [showCanvasToken, setShowCanvasToken] = useState(false);
  const [canvasExpiresAt, setCanvasExpiresAt] = useState(
    canvasStatus?.expiresAt ??
      new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10)
  );
  const [canvasIcsUrl, setCanvasIcsUrl] = useState(canvasStatus?.icsUrl ?? '');
  const [savingCanvas, setSavingCanvas] = useState(false);
  const [testingCanvas, setTestingCanvas] = useState(false);
  const [canvasTestResult, setCanvasTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [loadingIcs, setLoadingIcs] = useState(false);
  const [icsEvents, setIcsEvents] = useState<ParsedIcsEvent[] | null>(null);

  useEffect(() => {
    if (!canvasStatus) return;
    if (canvasStatus.expiresAt) setCanvasExpiresAt(canvasStatus.expiresAt);
    if (canvasStatus.icsUrl !== null) setCanvasIcsUrl(canvasStatus.icsUrl ?? '');
  }, [canvasStatus]);

  const tokenDaysLeft = getTokenDaysRemaining(canvasStatus?.expiresAt ?? null);

  const handleSaveCanvas = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCanvas(true);
    setCanvasTestResult(null);
    try {
      const updated = await saveCanvasCredentials({
        canvasToken: canvasTokenInput.trim() || undefined,
        expiresAt: canvasExpiresAt || undefined,
        icsUrl: canvasIcsUrl.trim(),
        baseUrl: 'https://canvas.ucam.edu',
      });
      onCanvasStatusUpdated(updated);
      setCanvasTokenInput('');
      showNotice(
        'success',
        'Credenciales de Canvas guardadas en Supabase (disponibles en PC e iPhone).'
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'No se pudieron guardar las credenciales de Canvas.'
      );
    } finally {
      setSavingCanvas(false);
    }
  };

  const handleTestCanvas = async () => {
    setTestingCanvas(true);
    setCanvasTestResult(null);
    try {
      const res = await testCanvasConnection(
        canvasTokenInput.trim() || undefined,
        'https://canvas.ucam.edu'
      );
      setCanvasTestResult({ ok: res.ok, message: res.message });
    } catch (err) {
      setCanvasTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Error al probar conexión con Canvas.',
      });
    } finally {
      setTestingCanvas(false);
    }
  };

  const handleClearCanvasToken = async () => {
    setSavingCanvas(true);
    try {
      await clearCanvasCredentials();
      onCanvasStatusUpdated({
        configured: false,
        tokenPreview: null,
        expiresAt: null,
        icsUrl: canvasStatus?.icsUrl ?? null,
        baseUrl: 'https://canvas.ucam.edu',
      });
      setCanvasTokenInput('');
      setCanvasTestResult(null);
      showNotice('success', 'Token de Canvas eliminado de Supabase.');
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'No se pudo eliminar el token.'
      );
    } finally {
      setSavingCanvas(false);
    }
  };

  const handlePreviewIcs = async () => {
    setLoadingIcs(true);
    try {
      const events = await fetchCanvasIcsEvents(canvasIcsUrl.trim() || undefined);
      setIcsEvents(events);
      if (events.length === 0) {
        showNotice('success', 'Feed .ics leído correctamente (sin eventos futuros pendientes).');
      }
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'No se pudo leer el feed .ics.'
      );
    } finally {
      setLoadingIcs(false);
    }
  };

  // --- Estado local formulario Gemini ---
  const [apiKey, setApiKey] = useState(userConfig.geminiApiKey);
  const [geminiModel, setGeminiModel] = useState(userConfig.geminiModel);
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [geminiTestResult, setGeminiTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [savingGemini, setSavingGemini] = useState(false);

  // --- Estado local formulario Pomodoro & Objetivo ---
  const [workMin, setWorkMin] = useState(userConfig.pomodoroWorkMin);
  const [breakMin, setBreakMin] = useState(userConfig.pomodoroBreakMin);
  const [dailyGoalMin, setDailyGoalMin] = useState(userConfig.dailyGoalMinutes);
  const [savingTimerCfg, setSavingTimerCfg] = useState(false);

  // --- Estado Backup JSON ---
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importPreview, setImportPreview] = useState<BackupPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // --- Mensajes de feedback ---
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Mantener sincronizados los campos si llegan actualizaciones remotas
  useEffect(() => {
    setApiKey(userConfig.geminiApiKey);
  }, [userConfig.geminiApiKey]);

  useEffect(() => {
    setGeminiModel(userConfig.geminiModel);
  }, [userConfig.geminiModel]);

  useEffect(() => {
    setWorkMin(userConfig.pomodoroWorkMin);
    setBreakMin(userConfig.pomodoroBreakMin);
    setDailyGoalMin(userConfig.dailyGoalMinutes);
  }, [userConfig.pomodoroWorkMin, userConfig.pomodoroBreakMin, userConfig.dailyGoalMinutes]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  const handleSaveGemini = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGemini(true);
    setGeminiTestResult(null);
    try {
      await saveUserConfig({
        geminiApiKey: apiKey.trim(),
        geminiModel: geminiModel.trim() || 'gemini-2.5-flash',
      });
      showNotice(
        'success',
        'Configuración de Gemini guardada (la API Key permanece solo en este dispositivo).'
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Error al guardar la configuración de Gemini.'
      );
    } finally {
      setSavingGemini(false);
    }
  };

  const handleTestGemini = async () => {
    setTestingGemini(true);
    setGeminiTestResult(null);
    try {
      const result = await testGeminiConnection(
        apiKey.trim(),
        geminiModel.trim() || 'gemini-2.5-flash'
      );
      setGeminiTestResult(result);
    } finally {
      setTestingGemini(false);
    }
  };

  const handleSaveTimerConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeWork = Math.min(180, Math.max(5, Math.round(Number(workMin) || 50)));
    const safeBreak = Math.min(60, Math.max(1, Math.round(Number(breakMin) || 10)));
    const safeGoal = Math.min(960, Math.max(15, Math.round(Number(dailyGoalMin) || 180)));

    setSavingTimerCfg(true);
    try {
      await saveUserConfig({
        pomodoroWorkMin: safeWork,
        pomodoroBreakMin: safeBreak,
        dailyGoalMinutes: safeGoal,
      });
      setWorkMin(safeWork);
      setBreakMin(safeBreak);
      setDailyGoalMin(safeGoal);
      showNotice('success', 'Tiempos Pomodoro y objetivo diario actualizados y sincronizados.');
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'No se pudieron guardar los tiempos.'
      );
    } finally {
      setSavingTimerCfg(false);
    }
  };

  const handleExportBackup = async () => {
    setExporting(true);
    try {
      const { fileName, totalRecords } = await exportBackupJson();
      showNotice(
        'success',
        `Backup exportado: ${fileName} (${totalRecords} registros, sin API Key).`
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Error al exportar los datos.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSelectImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const preview = await parseAndValidateBackupFile(file);
      setImportPreview(preview);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'El archivo de copia no es válido.'
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview) return;
    setImporting(true);
    try {
      await applyBackupPayload(importPreview.payload);
      setImportPreview(null);
      showNotice(
        'success',
        'Copia restaurada en local y encolada para sincronizar con Supabase.'
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Error al restaurar la copia de seguridad.'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await teardownSyncAndSignOut();
    } finally {
      setSigningOut(false);
    }
  };

  const syncStatusBadge =
    syncState.status === 'syncing'
      ? {
          icon: RefreshCw,
          label: 'Sincronizando...',
          className:
            'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
          spin: true,
        }
      : syncState.status === 'offline'
      ? {
          icon: CloudOff,
          label: 'Offline',
          className:
            'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
          spin: false,
        }
      : syncState.status === 'error'
      ? {
          icon: AlertTriangle,
          label: 'Error sync',
          className:
            'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20',
          spin: false,
        }
      : {
          icon: Cloud,
          label: 'Sincronizado',
          className:
            'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
          spin: false,
        };

  const SyncIcon = syncStatusBadge.icon;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Ajustes</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Sincronización Supabase, clave local de Google Gemini, tiempos de foco, apariencia y copias JSON.
        </p>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs ${
            notice.type === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              : 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Cerrar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. Cuenta y Sincronización Supabase */}
      <section className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Cuenta y Sincronización (Supabase)</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {userEmail ?? 'Sesión local en caché offline'}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${syncStatusBadge.className}`}
          >
            <SyncIcon className={`w-3.5 h-3.5 ${syncStatusBadge.spin ? 'animate-spin' : ''}`} />
            <span>{syncStatusBadge.label}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] p-3.5">
          <div>
            <span className="text-zinc-400 block">Última sincronización</span>
            <span className="font-medium text-zinc-800 dark:text-zinc-200 mt-0.5 block">
              {syncState.lastSyncAt
                ? new Date(syncState.lastSyncAt).toLocaleString('es-ES')
                : 'Pendiente'}
            </span>
          </div>
          <div>
            <span className="text-zinc-400 block">Cola offline pendiente</span>
            <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200 mt-0.5 block">
              {syncState.pendingCount}{' '}
              {syncState.pendingCount === 1 ? 'operación' : 'operaciones'}
            </span>
          </div>
        </div>

        {syncState.errorMessage && (
          <p className="text-xs text-red-600 dark:text-red-400">
            Último error: {syncState.errorMessage}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={syncState.status === 'syncing'}
            onClick={() => void syncNow()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${syncState.status === 'syncing' ? 'animate-spin' : ''}`}
            />
            <span>Sincronizar ahora</span>
          </button>

          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{signingOut ? 'Cerrando sesión...' : 'Cerrar sesión'}</span>
          </button>
        </div>
      </section>

      {/* 1.5 UCAM & Canvas LMS (Sincronizado en Supabase) */}
      <form
        onSubmit={(e) => void handleSaveCanvas(e)}
        className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold">UCAM · Canvas LMS y Plan en Extinción</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Importa tus asignaturas matriculadas, guías docentes de Laurea y PDFs de módulos directamente en PC e iPhone.
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
              !canvasStatus?.configured
                ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-[#E4E4E7] dark:border-[#27272A]'
                : tokenDaysLeft !== null && tokenDaysLeft <= 0
                ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/25'
                : tokenDaysLeft !== null && tokenDaysLeft <= 5
                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/25'
                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
            }`}
          >
            {!canvasStatus?.configured
              ? 'Sin token'
              : tokenDaysLeft === null
              ? 'Conectado'
              : tokenDaysLeft <= 0
              ? 'Token caducado'
              : `Caduca en ${tokenDaysLeft}d`}
          </span>
        </div>

        <div className="rounded-lg border border-blue-500/25 bg-blue-500/5 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-blue-700 dark:text-blue-300">
          <span>
            El token se guarda en Supabase protegido por RLS (solo tu usuario) para renovarlo una vez cada 30 días y usarlo en PC e iPhone.
          </span>
          <a
            href="https://canvas.ucam.edu/profile/settings"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium underline shrink-0"
          >
            <span>Generar token en Canvas</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="canvas-token-input"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
            >
              Token de acceso personal de Canvas (`canvas.ucam.edu`)
              {canvasStatus?.tokenPreview && (
                <span className="ml-2 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  Actual: {canvasStatus.tokenPreview}
                </span>
              )}
            </label>
            <div className="relative">
              <input
                id="canvas-token-input"
                type={showCanvasToken ? 'text' : 'password'}
                autoComplete="off"
                value={canvasTokenInput}
                onChange={(e) => setCanvasTokenInput(e.target.value)}
                placeholder={
                  canvasStatus?.configured
                    ? 'Pega un token nuevo solo para renovarlo...'
                    : '21584~...'
                }
                className="w-full pl-3 pr-10 py-2 text-sm font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
              <button
                type="button"
                onClick={() => setShowCanvasToken((v) => !v)}
                aria-label={showCanvasToken ? 'Ocultar token' : 'Mostrar token'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                {showCanvasToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="canvas-expires-at"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
            >
              Fecha caducidad (30d)
            </label>
            <input
              id="canvas-expires-at"
              type="date"
              value={canvasExpiresAt}
              onChange={(e) => setCanvasExpiresAt(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
        </div>

        {/* Feed .ics opcional (no caduca) */}
        <div>
          <label
            htmlFor="canvas-ics-url"
            className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
          >
            URL Feed de Calendario `.ics` de Canvas (opcional — no caduca cada 30 días)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="canvas-ics-url"
              type="url"
              value={canvasIcsUrl}
              onChange={(e) => setCanvasIcsUrl(e.target.value)}
              placeholder="https://canvas.ucam.edu/feeds/calendars/user_....ics"
              className="flex-1 px-3 py-2 text-xs font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <button
              type="button"
              disabled={loadingIcs || !canvasIcsUrl.trim()}
              onClick={() => void handlePreviewIcs()}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 shrink-0"
            >
              {loadingIcs ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Calendar className="w-3.5 h-3.5" />
              )}
              <span>Ver eventos .ics</span>
            </button>
          </div>
        </div>

        {icsEvents && icsEvents.length > 0 && (
          <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] p-3 space-y-1.5 max-h-48 overflow-y-auto">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Próximos eventos del calendario Canvas ({icsEvents.length})
            </p>
            {icsEvents.slice(0, 10).map((ev) => (
              <div key={ev.uid} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate">{ev.summary}</span>
                <span className="font-mono text-[11px] text-zinc-500 shrink-0">
                  {ev.startDate}
                </span>
              </div>
            ))}
          </div>
        )}

        {canvasTestResult && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
              canvasTestResult.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
            }`}
          >
            {canvasTestResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{canvasTestResult.message}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={savingCanvas}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
          >
            {savingCanvas && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Guardar en Supabase</span>
          </button>

          <button
            type="button"
            disabled={testingCanvas || (!canvasTokenInput.trim() && !canvasStatus?.configured)}
            onClick={() => void handleTestCanvas()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors"
          >
            {testingCanvas && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Probar conexión Canvas</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenUcamImporter(canvasStatus?.configured ? 'canvas' : 'catalog')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/15 transition-colors"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Abrir Importador UCAM / Canvas</span>
          </button>

          {canvasStatus?.configured && (
            <button
              type="button"
              disabled={savingCanvas}
              onClick={() => void handleClearCanvasToken()}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Borrar token</span>
            </button>
          )}
        </div>
      </form>

      {/* 2. Google Gemini IA (API Key estrictamente local) */}
      <form
        onSubmit={(e) => void handleSaveGemini(e)}
        className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Google Gemini IA (Opcional)</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Convierte tus PDFs en resúmenes Markdown/LaTeX, fórmulas clave y flashcards SM-2.
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-3 py-2 flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Solo se guarda en este dispositivo (IndexedDB local). Nunca se envía ni sincroniza con Supabase ni se incluye en los backups JSON.
          </span>
        </div>

        <div className="space-y-3">
          <div>
            <label
              htmlFor="gemini-api-key"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
            >
              API Key de Google Gemini
            </label>
            <div className="relative">
              <input
                id="gemini-api-key"
                type={showApiKey ? 'text' : 'password'}
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full pl-3 pr-10 py-2 text-sm font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
              <button
                type="button"
                onClick={() => setShowApiKey((v) => !v)}
                aria-label={showApiKey ? 'Ocultar API Key' : 'Mostrar API Key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="gemini-model"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
            >
              Modelo de Gemini (sincronizado entre dispositivos)
            </label>
            <input
              id="gemini-model"
              type="text"
              list="gemini-models-list"
              value={geminiModel}
              onChange={(e) => setGeminiModel(e.target.value)}
              placeholder="gemini-2.5-flash"
              className="w-full sm:max-w-xs px-3 py-2 text-sm font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <datalist id="gemini-models-list">
              {GEMINI_MODEL_SUGGESTIONS.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>
        </div>

        {geminiTestResult && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
              geminiTestResult.ok
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400'
            }`}
          >
            {geminiTestResult.ok ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>{geminiTestResult.message}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="submit"
            disabled={savingGemini}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
          >
            {savingGemini && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Guardar configuración IA</span>
          </button>

          <button
            type="button"
            disabled={testingGemini || !apiKey.trim()}
            onClick={() => void handleTestGemini()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors"
          >
            {testingGemini && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Probar conexión</span>
          </button>
        </div>
      </form>

      {/* 3. Temporizador Pomodoro y Objetivo Diario */}
      <form
        onSubmit={(e) => void handleSaveTimerConfig(e)}
        className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
            <Timer className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold">Pomodoro y Objetivo Diario</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Define la duración del bloque Deep Work y tu meta diaria en minutos.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label
              htmlFor="cfg-work-min"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
            >
              Bloque Deep Work (min)
            </label>
            <input
              id="cfg-work-min"
              type="number"
              min={5}
              max={180}
              required
              value={workMin}
              onChange={(e) => setWorkMin(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-break-min"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
            >
              Descanso (min)
            </label>
            <input
              id="cfg-break-min"
              type="number"
              min={1}
              max={60}
              required
              value={breakMin}
              onChange={(e) => setBreakMin(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>

          <div>
            <label
              htmlFor="cfg-daily-goal"
              className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5"
            >
              Objetivo diario (min)
            </label>
            <input
              id="cfg-daily-goal"
              type="number"
              min={15}
              max={960}
              required
              value={dailyGoalMin}
              onChange={(e) => setDailyGoalMin(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-[#E4E4E7] dark:border-[#27272A] bg-[#FAFAFA] dark:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={savingTimerCfg}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
        >
          {savingTimerCfg && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>Guardar tiempos</span>
        </button>
      </form>

      {/* 4. Apariencia */}
      <section className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 sm:p-6 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Apariencia</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Elige entre el tema oscuro (default) y el modo claro tipo papel.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 max-w-sm">
          <button
            type="button"
            onClick={() => void saveUserConfig({ theme: 'dark' })}
            className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-xs font-medium transition-colors ${
              userConfig.theme === 'dark'
                ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Moon className="w-4 h-4" />
            <span>Oscuro</span>
          </button>

          <button
            type="button"
            onClick={() => void saveUserConfig({ theme: 'light' })}
            className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border text-xs font-medium transition-colors ${
              userConfig.theme === 'light'
                ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                : 'border-[#E4E4E7] dark:border-[#27272A] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Sun className="w-4 h-4" />
            <span>Claro (papel)</span>
          </button>
        </div>
      </section>

      {/* 5. Copia de seguridad local (JSON) */}
      <section className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-sm font-semibold">Copia de seguridad local (.json)</h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Exporta tus asignaturas, temas, fórmulas, flashcards y sesiones en JSON (sin incluir tu API Key). Al importar, los datos se restauran atómicamente y se sincronizan con Supabase.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={(e) => void handleSelectImportFile(e)}
          className="hidden"
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportBackup()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200 disabled:opacity-50 transition-colors"
          >
            {exporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>Exportar datos (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Importar datos (.json)</span>
          </button>
        </div>

        {/* Vista previa y confirmación de importación */}
        {importPreview && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-4 space-y-3">
            <div className="flex items-start gap-2 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-semibold">
                  Confirmar restauración de copia de seguridad
                </p>
                <p className="mt-0.5 opacity-90">
                  Fecha del backup:{' '}
                  {new Date(importPreview.exportedAt).toLocaleString('es-ES')}. Al confirmar, se reemplazará el estado actual en este dispositivo y se propagará a Supabase. Tu API Key local no se modificará.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
              <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] p-2">
                <span className="font-mono font-semibold text-sm block">
                  {importPreview.subjectsCount}
                </span>
                <span className="text-zinc-500">Asignaturas</span>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] p-2">
                <span className="font-mono font-semibold text-sm block">
                  {importPreview.topicsCount}
                </span>
                <span className="text-zinc-500">Temas</span>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] p-2">
                <span className="font-mono font-semibold text-sm block">
                  {importPreview.flashcardsCount}
                </span>
                <span className="text-zinc-500">Flashcards</span>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] p-2">
                <span className="font-mono font-semibold text-sm block">
                  {importPreview.sessionsCount}
                </span>
                <span className="text-zinc-500">Sesiones</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={importing}
                onClick={() => setImportPreview(null)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-[#E4E4E7] dark:border-[#27272A] hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-amber-600 text-white hover:bg-amber-700 disabled:opacity-50"
              >
                {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmar y restaurar</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 6. Versión e información */}
      <footer className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] px-5 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <div className="flex items-baseline gap-1">
          <span className="font-bold text-zinc-900 dark:text-zinc-100">nexum</span>
          <span className="font-bold text-blue-500">.</span>
          <span className="ml-2 font-mono">v{APP_VERSION}</span>
        </div>
        <span>Publicado: {APP_PUBLISHED_AT}</span>
      </footer>
    </div>
  );
};
