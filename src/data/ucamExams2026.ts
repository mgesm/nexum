import { matchCanvasCourseToCatalog } from './ucamCatalog';
import { toLocalDateString } from '../utils/planner';
import type { ExamOverride, Subject } from '../types/study';

export type ExamCallKind = 'parcial' | 'final' | 'recuperacion';

export interface OfficialExamSlot {
  date: string; // YYYY-MM-DD
  time: string; // Ej: "11:00 - 14:00"
  room?: string; // Ej: "P8_0_A01"
  note?: string; // Incidencia o aclaración editada por el usuario
}

export function getExamOverrideKey(laureaCode: string, kind: ExamCallKind): string {
  return `${laureaCode}:${kind}`;
}

export function getCustomExamOverrideKey(subjectId: string): string {
  return `custom:${subjectId}`;
}

export interface OfficialSubjectExamSchedule {
  laureaCode: string;
  semester: 1 | 2;
  parcial?: OfficialExamSlot;
  final?: OfficialExamSlot;
  recuperacion?: OfficialExamSlot;
}

export const UCAM_OFFICIAL_EXAM_PDFS = [
  {
    id: 'parciales_1c',
    label: 'Parciales 1er Cuatrimestre (Nov 2026)',
    url: 'https://www.ucam.edu/sites/default/files/public/online/grado-ade/horarios-examenes/examenes-parciales-1er-cuatrimestre.pdf',
  },
  {
    id: 'finales_1c',
    label: 'Finales 1er Cuatrimestre (Ene 2027)',
    url: 'https://www.ucam.edu/sites/default/files/public/online/grado-ade/horarios-examenes/examenes-finales-1er-cuatrimestre.pdf',
  },
  {
    id: 'parciales_2c',
    label: 'Parciales 2º Cuatrimestre (Mar–Abr 2027)',
    url: 'https://www.ucam.edu/sites/default/files/public/online/grado-ade/horarios-examenes/examenes-parciales-2do-cuatrimestre.pdf',
  },
  {
    id: 'finales_2c',
    label: 'Finales 2º Cuatrimestre (May–Jun 2027)',
    url: 'https://www.ucam.edu/sites/default/files/public/online/grado-ade/horarios-examenes/examenes-finales-2do-cuatrimestre.pdf',
  },
  {
    id: 'recuperacion',
    label: 'Recuperación (Jul 2027)',
    url: 'https://www.ucam.edu/sites/default/files/public/online/grado-ade/horarios-examenes/examenes-recuperacion-julio.pdf',
  },
];

export const UCAM_OFFICIAL_SCHEDULE_LINKS: { course: 1 | 2 | 3 | 4; label: string; url: string }[] = [
  {
    course: 1,
    label: '1º Curso (Laurea)',
    url: 'https://laurea.ucam.edu/pds/consultaPublica/look%5Bconpub%5DInicioPubHora?entradaPublica=true&lock=true&@f7e536bed26c009727edf24c0a583d66=@1f34ec6027fea012&@dee7125d9d9a52ef82586f940dcf3109=@b3395709d1970737',
  },
  {
    course: 2,
    label: '2º Curso (Laurea)',
    url: 'https://laurea.ucam.edu/pds/consultaPublica/look%5Bconpub%5DInicioPubHora?entradaPublica=true&lock=true&@f7e536bed26c009727edf24c0a583d66=@1f34ec6027fea012&@dee7125d9d9a52ef82586f940dcf3109=@53aaaf91c0d7ca19',
  },
  {
    course: 3,
    label: '3º Curso (Laurea)',
    url: 'https://laurea.ucam.edu/pds/consultaPublica/look%5Bconpub%5DInicioPubHora?entradaPublica=true&lock=true&@f7e536bed26c009727edf24c0a583d66=@1f34ec6027fea012&@dee7125d9d9a52ef82586f940dcf3109=@35970bf2ddb55df8',
  },
  {
    course: 4,
    label: '4º Curso (Laurea)',
    url: 'https://laurea.ucam.edu/pds/consultaPublica/look%5Bconpub%5DInicioPubHora?entradaPublica=true&lock=true&@f7e536bed26c009727edf24c0a583d66=@1f34ec6027fea012&@dee7125d9d9a52ef82586f940dcf3109=@140f06fc72ab328c',
  },
];

/**
 * Calendario oficial de exámenes ADE Online UCAM — Curso Académico 2026/27
 * Extraído directamente de los 5 PDFs oficiales de ucam.edu (Sede Murcia / A Distancia).
 */
export const UCAM_EXAMS_2026_27: Record<string, OfficialSubjectExamSchedule> = {
  // === 1º CURSO — 1er Cuatrimestre ===
  '16750': {
    laureaCode: '16750',
    semester: 1,
    parcial: { date: '2026-11-07', time: '11:00 - 14:00', room: 'P8_0_A01' },
    final: { date: '2027-01-16', time: '11:00 - 14:00', room: 'P8_0_A01' },
    recuperacion: { date: '2027-07-10', time: '16:00 - 19:00' },
  },
  '16745': {
    laureaCode: '16745',
    semester: 1,
    parcial: { date: '2026-11-07', time: '16:00 - 19:00', room: 'P8_0_A08' },
    final: { date: '2027-01-16', time: '16:00 - 19:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '11:00 - 14:00' },
  },
  '17007': {
    laureaCode: '17007',
    semester: 1,
    parcial: { date: '2026-11-08', time: '11:00 - 14:00', room: 'P8_0_A08' },
    final: { date: '2027-01-17', time: '11:00 - 14:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '16:00 - 19:00' },
  },
  '17012': {
    laureaCode: '17012',
    semester: 1,
    parcial: { date: '2026-11-21', time: '09:00 - 11:00', room: 'P8_0_A08' },
    final: { date: '2027-01-30', time: '09:00 - 11:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '09:00 - 11:00' },
  },
  '17006': {
    laureaCode: '17006',
    semester: 1,
    parcial: { date: '2026-11-21', time: '16:00 - 19:00', room: 'P8_0_A08' },
    final: { date: '2027-01-30', time: '16:00 - 19:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '11:00 - 14:00' },
  },
  '16766': {
    laureaCode: '16766',
    semester: 1,
    parcial: { date: '2026-11-22', time: '16:00 - 19:00', room: 'P8_0_A07' },
    final: { date: '2027-01-31', time: '09:00 - 11:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '16754': {
    // Plan en Extinción: 1er cuatrimestre (Plan Nuevo: 2º cuatrimestre 13/03 y 05/06)
    laureaCode: '16754',
    semester: 1,
    parcial: { date: '2026-11-22', time: '11:00 - 14:00', room: 'P8_0_A07' },
    final: { date: '2027-01-31', time: '11:00 - 14:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '11:00 - 14:00' },
  },

  // === 1º CURSO — 2º Cuatrimestre ===
  '17011': {
    laureaCode: '17011',
    semester: 2,
    parcial: { date: '2027-03-13', time: '09:00 - 11:00' },
    final: { date: '2027-05-22', time: '09:00 - 11:00' },
    recuperacion: { date: '2027-07-11', time: '09:00 - 11:00' },
  },
  '17008': {
    laureaCode: '17008',
    semester: 2,
    parcial: { date: '2027-03-13', time: '16:00 - 19:00' },
    final: { date: '2027-05-22', time: '16:00 - 19:00' },
    recuperacion: { date: '2027-07-10', time: '16:00 - 19:00' },
  },
  '17010': {
    laureaCode: '17010',
    semester: 2,
    parcial: { date: '2027-03-14', time: '16:00 - 19:00' },
    final: { date: '2027-05-23', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-11', time: '16:00 - 19:00' },
  },
  '16774': {
    laureaCode: '16774',
    semester: 2,
    parcial: { date: '2027-04-10', time: '16:00 - 19:00' },
    final: { date: '2027-06-05', time: '16:00 - 19:00' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '17009': {
    laureaCode: '17009',
    semester: 2,
    parcial: { date: '2027-04-11', time: '11:00 - 14:00' },
    final: { date: '2027-06-06', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-11', time: '16:00 - 19:00' },
  },

  // === 2º CURSO — 1er Cuatrimestre ===
  '11904': {
    laureaCode: '11904',
    semester: 1,
    parcial: { date: '2026-11-07', time: '11:00 - 14:00', room: 'P8_0_A01' },
    final: { date: '2027-01-16', time: '11:00 - 14:00', room: 'P8_0_A01' },
    recuperacion: { date: '2027-07-11', time: '11:00 - 14:00' },
  },
  '11905': {
    laureaCode: '11905',
    semester: 1,
    parcial: { date: '2026-11-07', time: '16:00 - 19:00', room: 'P8_0_A08' },
    final: { date: '2027-01-16', time: '16:00 - 19:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '11:00 - 14:00' },
  },
  '11903': {
    laureaCode: '11903',
    semester: 1,
    parcial: { date: '2026-11-08', time: '16:00 - 19:00', room: 'P8_0_A08' },
    final: { date: '2027-01-17', time: '16:00 - 19:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '11:00 - 14:00' },
  },
  '11908': {
    laureaCode: '11908',
    semester: 1,
    parcial: { date: '2026-11-21', time: '11:00 - 14:00', room: 'P8_0_A08' },
    final: { date: '2027-01-30', time: '11:00 - 14:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11906': {
    laureaCode: '11906',
    semester: 1,
    parcial: { date: '2026-11-22', time: '11:00 - 14:00', room: 'P8_0_A07' },
    final: { date: '2027-01-31', time: '11:00 - 14:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '16:00 - 19:00' },
  },
  '11907': {
    laureaCode: '11907',
    semester: 1,
    parcial: { date: '2026-11-22', time: '16:00 - 19:00', room: 'P8_0_A07' },
    final: { date: '2027-01-31', time: '16:00 - 19:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '11:00 - 14:00' },
  },

  // === 2º CURSO — 2º Cuatrimestre ===
  '11914': {
    laureaCode: '11914',
    semester: 2,
    parcial: { date: '2027-03-13', time: '11:00 - 14:00' },
    final: { date: '2027-05-22', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-10', time: '16:00 - 19:00' },
  },
  '11928': {
    laureaCode: '11928',
    semester: 2,
    parcial: { date: '2027-03-13', time: '16:00 - 19:00' },
    final: { date: '2027-05-22', time: '16:00 - 19:00' },
    recuperacion: { date: '2027-07-11', time: '09:00 - 11:00' },
  },
  '11912': {
    laureaCode: '11912',
    semester: 2,
    parcial: { date: '2027-03-14', time: '11:00 - 14:00' },
    final: { date: '2027-05-23', time: '16:00 - 19:00' },
    recuperacion: { date: '2027-07-11', time: '16:00 - 19:00' },
  },
  '11909': {
    laureaCode: '11909',
    semester: 2,
    parcial: { date: '2027-04-10', time: '09:00 - 11:00' },
    final: { date: '2027-06-05', time: '09:00 - 11:00' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11911': {
    laureaCode: '11911',
    semester: 2,
    parcial: { date: '2027-04-10', time: '16:00 - 19:00' },
    final: { date: '2027-06-05', time: '16:00 - 19:00' },
    recuperacion: { date: '2027-07-11', time: '16:00 - 19:00' },
  },
  '11913': {
    laureaCode: '11913',
    semester: 2,
    parcial: { date: '2027-04-11', time: '11:00 - 14:00' },
    final: { date: '2027-06-06', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-10', time: '11:00 - 14:00' },
  },

  // === 3º CURSO — 1er Cuatrimestre ===
  '11918': {
    laureaCode: '11918',
    semester: 1,
    parcial: { date: '2026-11-07', time: '11:00 - 14:00', room: 'P8_0_A01' },
    final: { date: '2027-01-16', time: '11:00 - 14:00', room: 'P8_0_A01' },
    recuperacion: { date: '2027-07-10', time: '11:00 - 14:00' },
  },
  '11923': {
    laureaCode: '11923',
    semester: 1,
    parcial: { date: '2026-11-07', time: '16:00 - 19:00', room: 'P8_0_A08' },
    final: { date: '2027-01-16', time: '16:00 - 19:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11917': {
    laureaCode: '11917',
    semester: 1,
    parcial: { date: '2026-11-08', time: '11:00 - 14:00', room: 'P8_0_A08' },
    final: { date: '2027-01-17', time: '11:00 - 14:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '11:00 - 14:00' },
  },
  '11922': {
    laureaCode: '11922',
    semester: 1,
    parcial: { date: '2026-11-21', time: '11:00 - 14:00', room: 'P8_0_A08' },
    final: { date: '2027-01-30', time: '11:00 - 14:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '11:00 - 14:00' },
  },
  '11919': {
    laureaCode: '11919',
    semester: 1,
    parcial: { date: '2026-11-21', time: '16:00 - 19:00', room: 'P8_0_A08' },
    final: { date: '2027-01-30', time: '09:00 - 11:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11920': {
    laureaCode: '11920',
    semester: 1,
    parcial: { date: '2026-11-22', time: '11:00 - 14:00', room: 'P8_0_A07' },
    final: { date: '2027-01-31', time: '11:00 - 14:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '11:00 - 14:00' },
  },

  // === 3º CURSO & OPTATIVAS — 2º Cuatrimestre ===
  '11942': {
    laureaCode: '11942',
    semester: 2,
    parcial: { date: '2027-03-13', time: '09:00 - 11:00' },
    final: { date: '2027-05-22', time: '09:00 - 11:00' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11929': {
    laureaCode: '11929',
    semester: 2,
    parcial: { date: '2027-03-13', time: '11:00 - 14:00' },
    final: { date: '2027-05-22', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11924': {
    laureaCode: '11924',
    semester: 2,
    parcial: { date: '2027-03-13', time: '16:00 - 19:00' },
    final: { date: '2027-05-22', time: '16:00 - 19:00' },
    recuperacion: { date: '2027-07-11', time: '16:00 - 19:00' },
  },
  '11944': {
    laureaCode: '11944',
    semester: 2,
    parcial: { date: '2027-03-14', time: '11:00 - 14:00' },
    final: { date: '2027-05-23', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-11', time: '09:00 - 11:00' },
  },
  '11952': {
    laureaCode: '11952',
    semester: 2,
    parcial: { date: '2027-03-14', time: '16:00 - 19:00' },
  },
  '11925': {
    laureaCode: '11925',
    semester: 2,
    parcial: { date: '2027-04-10', time: '11:00 - 14:00' },
    final: { date: '2027-06-05', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11926': {
    laureaCode: '11926',
    semester: 2,
    parcial: { date: '2027-04-10', time: '16:00 - 19:00' },
    final: { date: '2027-06-05', time: '16:00 - 19:00' },
    recuperacion: { date: '2027-07-10', time: '16:00 - 19:00' },
  },
  '11915': {
    laureaCode: '11915',
    semester: 2,
    parcial: { date: '2027-04-11', time: '11:00 - 14:00' },
    final: { date: '2027-06-06', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-10', time: '16:00 - 19:00' },
  },

  // === 4º CURSO & OPTATIVAS — 1er Cuatrimestre ===
  '11931': {
    laureaCode: '11931',
    semester: 1,
    parcial: { date: '2026-11-07', time: '16:00 - 19:00', room: 'P8_0_A08' },
    final: { date: '2027-01-16', time: '16:00 - 19:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '11:00 - 14:00' },
  },
  '11935': {
    laureaCode: '11935',
    semester: 1,
    parcial: { date: '2026-11-08', time: '11:00 - 14:00', room: 'P8_0_A08' },
    final: { date: '2027-01-17', time: '11:00 - 14:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '09:00 - 11:00' },
  },
  '11934': {
    laureaCode: '11934',
    semester: 1,
    parcial: { date: '2026-11-08', time: '16:00 - 19:00', room: 'P8_0_A08' },
    final: { date: '2027-01-17', time: '16:00 - 19:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '09:00 - 11:00' },
  },
  '11946': {
    laureaCode: '11946',
    semester: 1,
    parcial: { date: '2026-11-21', time: '09:00 - 11:00', room: 'P8_0_A08' },
    final: { date: '2027-01-31', time: '09:00 - 11:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11933': {
    laureaCode: '11933',
    semester: 1,
    parcial: { date: '2026-11-21', time: '11:00 - 14:00', room: 'P8_0_A08' },
    final: { date: '2027-01-30', time: '11:00 - 14:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '16:00 - 19:00' },
  },
  '11936': {
    laureaCode: '11936',
    semester: 1,
    parcial: { date: '2026-11-22', time: '11:00 - 14:00', room: 'P8_0_A07' },
    final: { date: '2027-01-30', time: '16:00 - 19:00', room: 'P8_1_A02' },
    recuperacion: { date: '2027-07-11', time: '11:00 - 14:00' },
  },

  // === 4º CURSO & OPTATIVAS — 2º Cuatrimestre ===
  '11938': {
    laureaCode: '11938',
    semester: 2,
    parcial: { date: '2027-03-13', time: '11:00 - 14:00' },
    final: { date: '2027-05-22', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-10', time: '11:00 - 14:00' },
  },
  '11916': {
    laureaCode: '11916',
    semester: 2,
    parcial: { date: '2027-03-13', time: '16:00 - 19:00' },
    final: { date: '2027-06-05', time: '16:00 - 19:00' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11947': {
    laureaCode: '11947',
    semester: 2,
    parcial: { date: '2027-03-14', time: '16:00 - 19:00' },
    final: { date: '2027-05-23', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-10', time: '09:00 - 11:00' },
  },
  '11927': {
    laureaCode: '11927',
    semester: 2,
    parcial: { date: '2027-04-10', time: '11:00 - 14:00' },
    final: { date: '2027-06-05', time: '09:00 - 11:00' },
    recuperacion: { date: '2027-07-11', time: '11:00 - 14:00' },
  },
  '11937': {
    laureaCode: '11937',
    semester: 2,
    parcial: { date: '2027-04-10', time: '16:00 - 19:00' },
    final: { date: '2027-06-05', time: '16:00 - 19:00' },
    recuperacion: { date: '2027-07-10', time: '16:00 - 19:00' },
  },
  '11939': {
    laureaCode: '11939',
    semester: 2,
    parcial: { date: '2027-04-11', time: '11:00 - 14:00' },
    final: { date: '2027-06-06', time: '11:00 - 14:00' },
    recuperacion: { date: '2027-07-11', time: '16:00 - 19:00' },
  },
};

export function resolveSubjectLaureaCode(subject: Pick<Subject, 'laureaCode' | 'name' | 'code'>): string | null {
  if (subject.laureaCode && UCAM_EXAMS_2026_27[subject.laureaCode]) {
    return subject.laureaCode;
  }
  const matched = matchCanvasCourseToCatalog(subject.name, subject.code ?? '');
  return matched?.laureaCode ?? null;
}

function mergeSlotWithOverride(
  laureaCode: string,
  kind: ExamCallKind,
  slot: OfficialExamSlot | undefined,
  examOverrides?: Record<string, ExamOverride>
): OfficialExamSlot | undefined {
  if (!slot) return undefined;
  const ov = examOverrides?.[getExamOverrideKey(laureaCode, kind)];
  if (!ov) return slot;
  return {
    date: ov.date || slot.date,
    time: ov.time || slot.time,
    room: ov.room !== undefined ? ov.room || undefined : slot.room,
    note: ov.note || undefined,
  };
}

export function getOfficialExamSchedule(
  laureaCode?: string | null,
  examOverrides?: Record<string, ExamOverride>
): OfficialSubjectExamSchedule | null {
  if (!laureaCode) return null;
  const base = UCAM_EXAMS_2026_27[laureaCode];
  if (!base) return null;
  if (!examOverrides || Object.keys(examOverrides).length === 0) return base;

  return {
    ...base,
    parcial: mergeSlotWithOverride(laureaCode, 'parcial', base.parcial, examOverrides),
    final: mergeSlotWithOverride(laureaCode, 'final', base.final, examOverrides),
    recuperacion: mergeSlotWithOverride(
      laureaCode,
      'recuperacion',
      base.recuperacion,
      examOverrides
    ),
  };
}

/**
 * Devuelve la próxima convocatoria oficial futura (Parcial → Final → Recuperación).
 * Respeta las correcciones manuales en `examOverrides` si existen.
 * Si todas son pasadas, devuelve la última disponible (Final o Recuperación).
 */
export function getNextOfficialExamSlot(
  laureaCode?: string | null,
  now: Date = new Date(),
  examOverrides?: Record<string, ExamOverride>
): { kind: ExamCallKind; slot: OfficialExamSlot } | null {
  const sched = getOfficialExamSchedule(laureaCode, examOverrides);
  if (!sched) return null;

  const today = toLocalDateString(now);
  const ordered: { kind: ExamCallKind; slot: OfficialExamSlot }[] = [];
  if (sched.parcial) ordered.push({ kind: 'parcial', slot: sched.parcial });
  if (sched.final) ordered.push({ kind: 'final', slot: sched.final });
  if (sched.recuperacion) ordered.push({ kind: 'recuperacion', slot: sched.recuperacion });

  ordered.sort((a, b) => a.slot.date.localeCompare(b.slot.date));

  const nextFuture = ordered.find((item) => item.slot.date >= today);
  return nextFuture ?? ordered[ordered.length - 1] ?? null;
}

/**
 * Busca el slot oficial (o personalizado editado) que coincide con el `examDate` actual de una asignatura (para mostrar hora y aula).
 */
export function findMatchingOfficialSlot(
  subject: Pick<Subject, 'id' | 'laureaCode' | 'name' | 'code' | 'examDate'>,
  examOverrides?: Record<string, ExamOverride>
): { kind: ExamCallKind | 'custom'; slot: OfficialExamSlot } | null {
  const code = resolveSubjectLaureaCode(subject);
  const sched = getOfficialExamSchedule(code, examOverrides);
  if (sched) {
    if (sched.parcial?.date === subject.examDate) {
      return { kind: 'parcial', slot: sched.parcial };
    }
    if (sched.final?.date === subject.examDate) {
      return { kind: 'final', slot: sched.final };
    }
    if (sched.recuperacion?.date === subject.examDate) {
      return { kind: 'recuperacion', slot: sched.recuperacion };
    }
  }

  const customOv = examOverrides?.[getCustomExamOverrideKey(subject.id)];
  if (customOv && (!customOv.date || customOv.date === subject.examDate)) {
    return {
      kind: 'custom',
      slot: {
        date: customOv.date || subject.examDate,
        time: customOv.time || 'Hora manual',
        room: customOv.room || undefined,
        note: customOv.note || undefined,
      },
    };
  }
  return null;
}
