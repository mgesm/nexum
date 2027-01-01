import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Clock, History, TrendingUp } from 'lucide-react';
import { FocusTimer } from '../components/timer/FocusTimer';
import type { StudySession, Subject, Topic } from '../types/study';
import { calculateSubjectProgress, toLocalDateString } from '../utils/planner';

interface AnalyticsPageProps {
  subjects: Subject[];
  topics: Topic[];
  studySessions: StudySession[];
  theme: 'dark' | 'light';
}

function formatShortDayLabel(date: Date, isToday: boolean): string {
  if (isToday) return 'Hoy';
  return date.toLocaleDateString('es-ES', {
    weekday: 'short',
    day: 'numeric',
  });
}

function formatModeLabel(mode: StudySession['mode']): string {
  if (mode === 'block_50') return 'Deep 50/10';
  if (mode === 'pomodoro_25') return 'Pomodoro 25/5';
  return 'Libre';
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  subjects,
  topics,
  studySessions,
  theme,
}) => {
  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#27272A' : '#E4E4E7';
  const axisTickColor = isDark ? '#A1A1AA' : '#71717A';
  const tooltipStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#18181B' : '#FFFFFF',
    border: `1px solid ${isDark ? '#27272A' : '#E4E4E7'}`,
    borderRadius: '12px',
    fontSize: '12px',
    color: isDark ? '#FAFAFA' : '#09090B',
  };

  const subjectsById = useMemo(() => {
    const map = new Map<string, Subject>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  // 1. Datos de los últimos 7 días apilados por asignatura (en horas)
  const last7DaysData = useMemo(() => {
    const today = new Date();
    const days: { dateKey: string; label: string }[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      days.push({
        dateKey: toLocalDateString(d),
        label: formatShortDayLabel(d, offset === 0),
      });
    }

    const rowMap = new Map<string, Record<string, string | number>>();
    for (const day of days) {
      const row: Record<string, string | number> = {
        dateKey: day.dateKey,
        label: day.label,
      };
      for (const s of subjects) {
        row[s.id] = 0;
      }
      rowMap.set(day.dateKey, row);
    }

    for (const sess of studySessions) {
      const key = toLocalDateString(new Date(sess.completedAt));
      const row = rowMap.get(key);
      if (!row) continue;
      if (typeof row[sess.subjectId] === 'number') {
        row[sess.subjectId] = Number(
          ((row[sess.subjectId] as number) + sess.durationMinutes / 60).toFixed(2)
        );
      }
    }

    return days.map((d) => rowMap.get(d.dateKey)!);
  }, [subjects, studySessions]);

  // 2. Comparativa Horas invertidas vs % de dominio por asignatura
  const effortVsMasteryData = useMemo(() => {
    const minutesBySubject = new Map<string, number>();
    for (const sess of studySessions) {
      minutesBySubject.set(
        sess.subjectId,
        (minutesBySubject.get(sess.subjectId) ?? 0) + sess.durationMinutes
      );
    }

    return subjects.map((subject) => {
      const subjTopics = topics.filter((t) => t.subjectId === subject.id);
      const mastery = calculateSubjectProgress(subjTopics);
      const totalMins = minutesBySubject.get(subject.id) ?? 0;
      const hours = Number((totalMins / 60).toFixed(2));
      const shortName =
        subject.name.length > 16 ? `${subject.name.slice(0, 15)}…` : subject.name;

      return {
        id: subject.id,
        name: shortName,
        fullName: subject.name,
        color: subject.color,
        hours,
        mastery,
      };
    });
  }, [subjects, topics, studySessions]);

  // KPIs rápidos
  const kpis = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 6);
    const cutoffKey = toLocalDateString(cutoff);

    let last7Mins = 0;
    let totalMins = 0;
    for (const sess of studySessions) {
      totalMins += sess.durationMinutes;
      if (toLocalDateString(new Date(sess.completedAt)) >= cutoffKey) {
        last7Mins += sess.durationMinutes;
      }
    }

    const avgMastery =
      effortVsMasteryData.length > 0
        ? Math.round(
            effortVsMasteryData.reduce((acc, item) => acc + item.mastery, 0) /
              effortVsMasteryData.length
          )
        : 0;

    return {
      last7Hours: (last7Mins / 60).toFixed(1),
      avgDailyMins: Math.round(last7Mins / 7),
      totalHours: (totalMins / 60).toFixed(1),
      sessionsCount: studySessions.length,
      avgMastery,
    };
  }, [studySessions, effortVsMasteryData]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Analítica & Deep Work</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
          Temporizador persistente con Modo Zen y contraste real entre horas invertidas y dominio del temario.
        </p>
      </div>

      {/* 1. Temporizador Completo */}
      <FocusTimer subjects={subjects} topics={topics} />

      {/* 2. KPIs de rendimiento */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Últimos 7 días</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1">
            {kpis.last7Hours}h
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Media diaria (7d)</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1">
            {kpis.avgDailyMins} min
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Sesiones registradas</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1">
            {kpis.sessionsCount}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Dominio medio ADE</p>
          <p className="text-2xl font-semibold font-mono tabular-nums mt-1">
            {kpis.avgMastery}%
          </p>
        </div>
      </div>

      {/* 3. Gráficas Recharts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Gráfica 1: Barras apiladas por asignatura (últimos 7 días) */}
        <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-blue-500" />
            <div>
              <h3 className="text-sm font-semibold">Horas estudiadas por día (7 días)</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Distribución diaria apilada por asignatura
              </p>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={last7DaysData}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: axisTickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  unit="h"
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: number | string, name: string) => [
                    `${Number(value).toFixed(2)} h`,
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                {subjects.map((subject, idx) => (
                  <Bar
                    key={subject.id}
                    dataKey={subject.id}
                    name={subject.name}
                    stackId="hours"
                    fill={subject.color}
                    radius={
                      idx === subjects.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
                    }
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gráfica 2: Comparativa Horas invertidas vs % de dominio */}
        <div className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-500" />
            <div>
              <h3 className="text-sm font-semibold">Horas invertidas vs % de dominio</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Detecta desequilibrios entre tiempo dedicado y avance real
              </p>
            </div>
          </div>

          <div className="h-72 w-full">
            {effortVsMasteryData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                Crea asignaturas para visualizar la comparativa.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={effortVsMasteryData}
                  margin={{ top: 8, right: 0, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={{ stroke: gridStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="h"
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="%"
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value: number | string, name: string) =>
                      name === '% Dominio'
                        ? [`${value}%`, name]
                        : [`${Number(value).toFixed(2)} h`, name]
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                  <Bar
                    yAxisId="left"
                    dataKey="hours"
                    name="Horas invertidas"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={44}
                  >
                    {effortVsMasteryData.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} fillOpacity={0.85} />
                    ))}
                  </Bar>
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="mastery"
                    name="% Dominio"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#10B981', strokeWidth: 0 }}
                    activeDot={{ r: 6 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* 4. Historial reciente de sesiones */}
      <section className="rounded-2xl border border-[#E4E4E7] dark:border-[#27272A] bg-white dark:bg-[#18181B] p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-zinc-400" />
          <h3 className="text-sm font-semibold">Sesiones recientes</h3>
        </div>

        {studySessions.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4">
            Aún no hay sesiones registradas. Completa un bloque con el temporizador para empezar.
          </p>
        ) : (
          <div className="divide-y divide-[#E4E4E7] dark:divide-[#27272A]">
            {studySessions.slice(0, 8).map((sess) => {
              const subj = subjectsById.get(sess.subjectId);
              return (
                <div
                  key={sess.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: subj?.color ?? '#3B82F6' }}
                    />
                    <span className="font-medium truncate">
                      {subj?.name ?? 'Asignatura eliminada'}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
                      {formatModeLabel(sess.mode)}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-zinc-500 dark:text-zinc-400 shrink-0">
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                      <Clock className="w-3 h-3 text-blue-500" />
                      {sess.durationMinutes} min
                    </span>
                    <span className="text-[11px]">
                      {new Date(sess.completedAt).toLocaleDateString('es-ES', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
