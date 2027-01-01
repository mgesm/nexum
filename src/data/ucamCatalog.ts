import type { SubjectType } from '../types/study';

export type UcamCourseGroup =
  | '2º (Extinción)'
  | '3º (Extinción)'
  | '4º (Extinción)'
  | 'Optativas (Extinción)'
  | '1º (Nuevo Plan)';

export interface UcamCatalogEntry {
  laureaCode: string;
  name: string;
  course: UcamCourseGroup;
  suggestedType: SubjectType;
  suggestedColor: string;
  canvasAliases?: string[];
}

export const UCAM_COURSE_GROUPS: UcamCourseGroup[] = [
  '2º (Extinción)',
  '3º (Extinción)',
  '4º (Extinción)',
  'Optativas (Extinción)',
  '1º (Nuevo Plan)',
];

/**
 * Catálogo oficial de asignaturas del Grado en ADE Online (UCAM) — curso 2026/27
 * Verificado desde https://www.ucam.edu/online/grados/ade-a-distancia/plan-de-estudios
 */
export const UCAM_ADE_CATALOG: UcamCatalogEntry[] = [
  // === 2º CURSO — PLAN EN EXTINCIÓN (2026/27) ===
  {
    laureaCode: '11903',
    name: 'Fundamentos de Estadística',
    course: '2º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#8B5CF6',
    canvasAliases: ['Fund. Estadística', 'Fundamentos Estadística'],
  },
  {
    laureaCode: '11904',
    name: 'Economía de la Empresa',
    course: '2º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#10B981',
    canvasAliases: ['Econ. Empresa', 'Economía Empresa'],
  },
  {
    laureaCode: '11905',
    name: 'Macroeconomía I',
    course: '2º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#3B82F6',
    canvasAliases: ['Macroecon. I'],
  },
  {
    laureaCode: '11906',
    name: 'Economía Mundial',
    course: '2º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#06B6D4',
    canvasAliases: ['Econ. Mundial'],
  },
  {
    laureaCode: '11907',
    name: 'Contabilidad de Sociedades',
    course: '2º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#06B6D4',
    canvasAliases: ['Contab. Sociedades'],
  },
  {
    laureaCode: '11908',
    name: 'Derecho del Trabajo I',
    course: '2º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#F59E0B',
    canvasAliases: ['Der. Trbjo. I', 'Derecho del Trabajo'],
  },
  {
    laureaCode: '11909',
    name: 'Teología II',
    course: '2º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#6366F1',
  },
  {
    laureaCode: '11911',
    name: 'Estadística Aplicada a la Empresa',
    course: '2º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#8B5CF6',
    canvasAliases: ['Estad. Aplicada', 'Estadística Empresarial II'],
  },
  {
    laureaCode: '11912',
    name: 'Macroeconomía II',
    course: '2º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#3B82F6',
    canvasAliases: ['Macroecon. II'],
  },
  {
    laureaCode: '11913',
    name: 'Derecho Financiero y Tributario I',
    course: '2º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#EF4444',
    canvasAliases: ['Der. Financ. Trib. I', 'Derecho Financiero'],
  },
  {
    laureaCode: '11914',
    name: 'Contabilidad de Costes y Análisis de los Estados Contables',
    course: '2º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#06B6D4',
    canvasAliases: ['Contab. y Análisis', 'Contabilidad y Análisis'],
  },
  {
    laureaCode: '11928',
    name: 'Humanidades',
    course: '2º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#6366F1',
  },

  // === 3º CURSO — PLAN EN EXTINCIÓN (2026/27) ===
  {
    laureaCode: '11917',
    name: 'Dirección Financiera I',
    course: '3º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#10B981',
    canvasAliases: ['Dir. Financiera I', 'Direc. Financiera I'],
  },
  {
    laureaCode: '11922',
    name: 'Dirección de Recursos Humanos',
    course: '3º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#EC4899',
    canvasAliases: ['Direc. RR.HH.', 'Dir. RR.HH.', 'Recursos Humanos'],
  },
  {
    laureaCode: '11918',
    name: 'Econometría',
    course: '3º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#3B82F6',
    canvasAliases: ['Econometria'],
  },
  {
    laureaCode: '11919',
    name: 'Marketing',
    course: '3º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#EC4899',
  },
  {
    laureaCode: '11920',
    name: 'Contabilidad de Costes',
    course: '3º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#06B6D4',
    canvasAliases: ['Contab. Costes'],
  },
  {
    laureaCode: '11923',
    name: 'Doctrina Social de la Iglesia',
    course: '3º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#6366F1',
    canvasAliases: ['Doctr Soc Iglesia', 'Doctr. Soc. Iglesia'],
  },
  {
    laureaCode: '11924',
    name: 'Dirección Financiera II',
    course: '3º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#10B981',
    canvasAliases: ['Dir. Financiera II', 'Direc. Financiera II'],
  },
  {
    laureaCode: '11925',
    name: 'Dirección Comercial',
    course: '3º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#EC4899',
    canvasAliases: ['Dir. Comercial', 'Direc. Comercial'],
  },
  {
    laureaCode: '11926',
    name: 'Dirección de Operaciones',
    course: '3º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#8B5CF6',
    canvasAliases: ['Dir. Operaciones', 'Direc. Operaciones'],
  },
  {
    laureaCode: '11915',
    name: 'Economía Española',
    course: '3º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#F59E0B',
    canvasAliases: ['Econ. Española'],
  },

  // === 4º CURSO — PLAN EN EXTINCIÓN (2026/27) ===
  {
    laureaCode: '11940',
    name: 'Practicum',
    course: '4º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#10B981',
  },
  {
    laureaCode: '11941',
    name: 'Trabajo Fin de Grado',
    course: '4º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#6366F1',
    canvasAliases: ['TFG'],
  },
  {
    laureaCode: '11931',
    name: 'Dirección Estratégica y Política de Empresa I',
    course: '4º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#6366F1',
    canvasAliases: ['Dir. Estratégica I', 'Dirección Estratégica I'],
  },
  {
    laureaCode: '11934',
    name: 'Investigación de Mercados',
    course: '4º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#EC4899',
    canvasAliases: ['Inv. Mercados'],
  },
  {
    laureaCode: '11933',
    name: 'Sistema Financiero',
    course: '4º (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#10B981',
    canvasAliases: ['Sist. Financiero'],
  },
  {
    laureaCode: '11916',
    name: 'Ética Aplicada y Bioética',
    course: '4º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#6366F1',
  },
  {
    laureaCode: '11927',
    name: 'Dirección en Comunicación y Habilidades Directivas',
    course: '4º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#EC4899',
  },
  {
    laureaCode: '11937',
    name: 'Dirección Estratégica y Política de Empresa II',
    course: '4º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#6366F1',
    canvasAliases: ['Dir. Estratégica II', 'Dirección Estratégica II'],
  },
  {
    laureaCode: '11938',
    name: 'Business English',
    course: '4º (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#06B6D4',
  },

  // === OPTATIVAS — PLAN EN EXTINCIÓN (2026/27) ===
  {
    laureaCode: '11929',
    name: 'Comportamiento del Consumidor',
    course: 'Optativas (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#EC4899',
    canvasAliases: ['Comport. Consumidor'],
  },
  {
    laureaCode: '11942',
    name: 'Economía y Gestión Medioambiental',
    course: 'Optativas (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#10B981',
  },
  {
    laureaCode: '11952',
    name: 'Business Information Systems',
    course: 'Optativas (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#3B82F6',
  },
  {
    laureaCode: '11944',
    name: 'Auditoría',
    course: 'Optativas (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#06B6D4',
    canvasAliases: ['Auditoria'],
  },
  {
    laureaCode: '11935',
    name: 'Análisis Financiero',
    course: 'Optativas (Extinción)',
    suggestedType: 'quantitative',
    suggestedColor: '#10B981',
  },
  {
    laureaCode: '11936',
    name: 'Gestión de Calidad e Innovación',
    course: 'Optativas (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#8B5CF6',
  },
  {
    laureaCode: '11945',
    name: 'Derecho Mercantil II',
    course: 'Optativas (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#F59E0B',
    canvasAliases: ['Der. Mercantil II'],
  },
  {
    laureaCode: '11946',
    name: 'Derecho del Trabajo II',
    course: 'Optativas (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#F59E0B',
    canvasAliases: ['Der. Trbjo. II'],
  },
  {
    laureaCode: '11947',
    name: 'Comercio Internacional',
    course: 'Optativas (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#3B82F6',
  },
  {
    laureaCode: '11939',
    name: 'Creación de Empresas',
    course: 'Optativas (Extinción)',
    suggestedType: 'theoretical',
    suggestedColor: '#10B981',
  },

  // === 1º CURSO — NUEVO PLAN DE ESTUDIOS (2026/27) ===
  {
    laureaCode: '17006',
    name: 'Fundamentos de Economía de la Empresa',
    course: '1º (Nuevo Plan)',
    suggestedType: 'theoretical',
    suggestedColor: '#10B981',
  },
  {
    laureaCode: '17007',
    name: 'Matemáticas para la Empresa I',
    course: '1º (Nuevo Plan)',
    suggestedType: 'quantitative',
    suggestedColor: '#3B82F6',
    canvasAliases: ['Mat. Empresa I', 'Matemáticas I'],
  },
  {
    laureaCode: '16745',
    name: 'Fundamentos de Contabilidad Financiera',
    course: '1º (Nuevo Plan)',
    suggestedType: 'quantitative',
    suggestedColor: '#06B6D4',
  },
  {
    laureaCode: '16750',
    name: 'Microeconomía I',
    course: '1º (Nuevo Plan)',
    suggestedType: 'quantitative',
    suggestedColor: '#8B5CF6',
    canvasAliases: ['Microecon. I'],
  },
  {
    laureaCode: '16766',
    name: 'Técnicas de comunicación empresarial I',
    course: '1º (Nuevo Plan)',
    suggestedType: 'theoretical',
    suggestedColor: '#EC4899',
  },
  {
    laureaCode: '17012',
    name: 'Teología I',
    course: '1º (Nuevo Plan)',
    suggestedType: 'theoretical',
    suggestedColor: '#6366F1',
  },
  {
    laureaCode: '17008',
    name: 'Contabilidad Financiera',
    course: '1º (Nuevo Plan)',
    suggestedType: 'quantitative',
    suggestedColor: '#06B6D4',
    canvasAliases: ['Contab. Financiera'],
  },
  {
    laureaCode: '17009',
    name: 'Microeconomía II',
    course: '1º (Nuevo Plan)',
    suggestedType: 'quantitative',
    suggestedColor: '#8B5CF6',
    canvasAliases: ['Microecon. II'],
  },
  {
    laureaCode: '17010',
    name: 'Matemáticas para la Empresa II',
    course: '1º (Nuevo Plan)',
    suggestedType: 'quantitative',
    suggestedColor: '#3B82F6',
    canvasAliases: ['Mat. Empresa II', 'Matemáticas II'],
  },
  {
    laureaCode: '16754',
    name: 'Matemáticas Financieras',
    course: '1º (Nuevo Plan)',
    suggestedType: 'quantitative',
    suggestedColor: '#10B981',
    canvasAliases: ['Mat. Financieras'],
  },
  {
    laureaCode: '16774',
    name: 'Derecho Mercantil I',
    course: '1º (Nuevo Plan)',
    suggestedType: 'theoretical',
    suggestedColor: '#F59E0B',
    canvasAliases: ['Der. Mercantil I'],
  },
  {
    laureaCode: '17011',
    name: 'Ética Fundamental',
    course: '1º (Nuevo Plan)',
    suggestedType: 'theoretical',
    suggestedColor: '#6366F1',
  },
];

export function normalizeAcademicText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Empareja automáticamente un curso abreviado de Canvas UCAM
 * (ej. "Der. Trbjo. I-G ADE - Mu - ADis - Cast-Edición-0") con su entrada del catálogo Laurea.
 */
export function matchCanvasCourseToCatalog(
  canvasName: string,
  canvasCode = ''
): UcamCatalogEntry | null {
  const cleanName = canvasName.split('-G ADE')[0].trim();
  const candidates = [canvasCode, cleanName, canvasName]
    .map(normalizeAcademicText)
    .filter(Boolean);

  // 1. Coincidencia exacta por nombre o alias
  for (const entry of UCAM_ADE_CATALOG) {
    const entryKeys = [entry.name, ...(entry.canvasAliases ?? [])].map(
      normalizeAcademicText
    );
    for (const c of candidates) {
      if (entryKeys.includes(c)) return entry;
    }
  }

  // 2. Coincidencia parcial por inclusión
  for (const entry of UCAM_ADE_CATALOG) {
    const entryKeys = [entry.name, ...(entry.canvasAliases ?? [])].map(
      normalizeAcademicText
    );
    for (const c of candidates) {
      if (c.length < 4) continue;
      if (entryKeys.some((k) => k.includes(c) || c.includes(k))) {
        return entry;
      }
    }
  }

  return null;
}
