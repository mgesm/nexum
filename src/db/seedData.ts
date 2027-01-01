import type { Flashcard, StudySession, Subject, Topic } from '../types/study';

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const result = new Date(base);
  result.setDate(result.getDate() + days);
  return result;
}

export interface SeedDataset {
  subjects: Subject[];
  topics: Topic[];
  flashcards: Flashcard[];
  studySessions: StudySession[];
}

export function createInitialSeedData(now: Date = new Date()): SeedDataset {
  const nowIso = now.toISOString();
  const todayStr = formatLocalDate(now);

  // IDs de Asignaturas
  const subjEconometriaId = crypto.randomUUID();
  const subjEstadisticaId = crypto.randomUUID();
  const subjDerechoId = crypto.randomUUID();

  // IDs de Temas
  const ecoT1Id = crypto.randomUUID();
  const ecoT2Id = crypto.randomUUID();
  const ecoT3Id = crypto.randomUUID();

  const estT1Id = crypto.randomUUID();
  const estT2Id = crypto.randomUUID();

  const derT1Id = crypto.randomUUID();
  const derT2Id = crypto.randomUUID();

  const subjects: Subject[] = [
    {
      id: subjEconometriaId,
      name: 'Econometría',
      code: 'ADE-304',
      type: 'quantitative',
      color: '#3B82F6',
      examDate: formatLocalDate(addDays(now, 16)),
      examWeightPercent: 70,
      createdAt: addDays(now, -20).toISOString(),
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: subjEstadisticaId,
      name: 'Estadística Empresarial II',
      code: 'ADE-202',
      type: 'quantitative',
      color: '#8B5CF6',
      examDate: formatLocalDate(addDays(now, 24)),
      examWeightPercent: 60,
      createdAt: addDays(now, -18).toISOString(),
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: subjDerechoId,
      name: 'Derecho del Trabajo',
      code: 'ADE-208',
      type: 'theoretical',
      color: '#F59E0B',
      examDate: formatLocalDate(addDays(now, 11)),
      examWeightPercent: 65,
      createdAt: addDays(now, -15).toISOString(),
      updatedAt: nowIso,
      deletedAt: null,
    },
  ];

  const topics: Topic[] = [
    // --- ECONOMETRÍA (3 temas) ---
    {
      id: ecoT1Id,
      subjectId: subjEconometriaId,
      order: 1,
      title: 'Tema 1: Modelo de Regresión Lineal Múltiple y Estimador MCO',
      status: 'reviewing',
      // Hace 9 días -> activa alerta naranja de Curva del Olvido (>= 7 días)
      lastReviewedAt: addDays(now, -9).toISOString(),
      summaryMarkdown: `## 1. Especificación Matricial del MRLM

Para una muestra de $n$ observaciones y $k$ parámetros (incluyendo el término constante), el modelo poblacional se expresa como:

$$y = X\\beta + u$$

donde $y$ es el vector $(n \\times 1)$ de la variable endógena, $X$ la matriz $(n \\times k)$ de regresores de rango completo $\\text{rg}(X) = k$, $\\beta$ el vector $(k \\times 1)$ de parámetros desconocidos y $u$ la perturbación aleatoria.

## 2. Obtención del Estimador MCO

Minimizando la suma de cuadrados de los residuos $S(\\hat{\\beta}) = \\hat{u}'\\hat{u} = (y - X\\hat{\\beta})'(y - X\\hat{\\beta})$, las ecuaciones normales son $X'X\\hat{\\beta} = X'y$. Si $(X'X)$ es invertible:

$$\\hat{\\beta} = (X'X)^{-1}X'y$$

## 3. Propiedades Estadísticas y Teorema de Gauss-Markov

Bajo los supuestos clásicos de linealidad, exogeneidad estricta $E[u \\mid X] = 0$, homocedasticidad y ausencia de autocorrelación $\\text{Var}(u \\mid X) = \\sigma^2 I_n$:

- **Insesgadez:** $E[\\hat{\\beta} \\mid X] = \\beta$.
- **Matriz de varianzas-covarianzas condicional:**

$$\\text{Var}(\\hat{\\beta} \\mid X) = \\sigma^2 (X'X)^{-1}$$

- **Teorema de Gauss-Markov:** $\\hat{\\beta}_{MCO}$ es **ELIO** (*Estimador Lineal Insesgado Óptimo*, de mínima varianza dentro de los lineales insesgados).
- **Estimador insesgado de la varianza del error:** $\\hat{\\sigma}^2 = \\frac{\\hat{u}'\\hat{u}}{n - k}$.`,
      keyFormulas: [
        {
          id: crypto.randomUUID(),
          name: 'Estimador MCO Matricial',
          latex: '\\hat{\\beta} = (X\'X)^{-1}X\'y',
          notes: 'Requiere ausencia de multicolinealidad perfecta: rg(X) = k.',
        },
        {
          id: crypto.randomUUID(),
          name: 'Matriz de Varianzas-Covarianzas MCO',
          latex: '\\text{Var}(\\hat{\\beta} \\mid X) = \\sigma^2 (X\'X)^{-1}',
          notes: 'Válida únicamente bajo homocedasticidad y no autocorrelación.',
        },
      ],
      subTasks: [
        {
          id: crypto.randomUUID(),
          title: 'Demostrar insesgadez del estimador MCO paso a paso',
          completed: true,
        },
        {
          id: crypto.randomUUID(),
          title: 'Resolver relación de ejercicios 1 en Gretl/R',
          completed: false,
        },
      ],
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: ecoT2Id,
      subjectId: subjEconometriaId,
      order: 2,
      title: 'Tema 2: Inferencia, Contrastes t y F, y Bondad de Ajuste',
      status: 'reading',
      lastReviewedAt: addDays(now, -2).toISOString(),
      summaryMarkdown: `## Bondad de Ajuste y Significación Conjunta

El coeficiente de determinación mide la proporción de variabilidad explicada por el modelo (con constante):

$$R^2 = 1 - \\frac{SCR}{SCT} = \\frac{SCE}{SCT} \\in [0, 1]$$

Para penalizar la inclusión de regresores irrelevantes empleamos el **$R^2$ corregido**:

$$\\bar{R}^2 = 1 - \\frac{SCR / (n - k)}{SCT / (n - 1)}$$

### Contraste Lineal General ($F$ de Snedecor)
Para contrastar $q$ restricciones lineales $H_0: R\\beta = r$:

$$F = \\frac{(SCR_R - SCR_{NR}) / q}{SCR_{NR} / (n - k)} \\sim F_{q,\\, n-k}$$`,
      keyFormulas: [
        {
          id: crypto.randomUUID(),
          name: 'Estadístico F con modelos anidados',
          latex: 'F = \\frac{(SCR_R - SCR_{NR}) / q}{SCR_{NR} / (n - k)}',
          notes: 'q = número de restricciones impuestas bajo H0.',
        },
      ],
      subTasks: [
        {
          id: crypto.randomUUID(),
          title: 'Practicar contraste de cambio estructural de Chow',
          completed: false,
        },
      ],
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: ecoT3Id,
      subjectId: subjEconometriaId,
      order: 3,
      title: 'Tema 3: Heterocedasticidad, Autocorrelación y Errores Robustos',
      status: 'not_started',
      lastReviewedAt: null,
      summaryMarkdown: `## Incumplimiento de Esfericidad de la Perturbación

Cuando $\\text{Var}(u_i \\mid X) = \\sigma_i^2$ (**heterocedasticidad**), el estimador MCO sigue siendo insesgado y consistente, pero **pierde eficiencia** y la inferencia habitual ($t$, $F$) queda invalidada.

- **Detección:** Contraste de Breusch-Pagan y contraste general de White ($n \\cdot R^2_{aux} \\sim \\chi^2_p$).
- **Corrección:** Mínimos Cuadrados Ponderados (MCP) o errores estándar robustos de White (HC).`,
      keyFormulas: [],
      subTasks: [
        {
          id: crypto.randomUUID(),
          title: 'Resumir pasos del contraste de White y Breusch-Pagan',
          completed: false,
        },
      ],
      updatedAt: nowIso,
      deletedAt: null,
    },

    // --- ESTADÍSTICA EMPRESARIAL II (2 temas) ---
    {
      id: estT1Id,
      subjectId: subjEstadisticaId,
      order: 1,
      title: 'Tema 1: Distribuciones Muestrales y Teorema Central del Límite',
      status: 'mastered',
      lastReviewedAt: addDays(now, -3).toISOString(),
      summaryMarkdown: `## Distribución de la Media Muestral

Sea $X_1, \\dots, X_n$ una muestra aleatoria simple de una población con media $\\mu$ y varianza $\\sigma^2 < \\infty$. Por el **Teorema Central del Límite (TCL)**, para $n$ suficientemente grande ($n \\ge 30$):

$$Z = \\frac{\\bar{X} - \\mu}{\\sigma / \\sqrt{n}} \\xrightarrow{d} N(0, 1)$$

Si la población es normal y $\\sigma^2$ es desconocida, reemplazamos por la cuasivarianza muestral $S^2$:

$$T = \\frac{\\bar{X} - \\mu}{S / \\sqrt{n}} \\sim t_{n-1}$$`,
      keyFormulas: [
        {
          id: crypto.randomUUID(),
          name: 'Estadístico tipificado de la media muestral (TCL)',
          latex: 'Z = \\frac{\\bar{X} - \\mu}{\\sigma / \\sqrt{n}} \\sim N(0,1)',
          notes: 'Si la varianza poblacional es desconocida en muestras pequeñas normales, usar t de Student con n-1 g.l.',
        },
      ],
      subTasks: [
        {
          id: crypto.randomUUID(),
          title: 'Repasar relación entre Chi-cuadrado, t de Student y F',
          completed: true,
        },
      ],
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: estT2Id,
      subjectId: subjEstadisticaId,
      order: 2,
      title: 'Tema 2: Intervalos de Confianza y Contraste de Hipótesis Paramétrico',
      status: 'reading',
      // Hace 8 días -> segunda alerta de Curva del Olvido
      lastReviewedAt: addDays(now, -8).toISOString(),
      summaryMarkdown: `## Intervalos de Confianza Clásicos

- **Para la media $\\mu$ (con $\\sigma$ desconocida, población normal):**

$$IC_{1-\\alpha}(\\mu) = \\left[ \\bar{X} \\pm t_{n-1,\\, \\alpha/2} \\cdot \\frac{S}{\\sqrt{n}} \\right]$$

- **Para una proporción poblacional $p$ ($n$ grande):**

$$IC_{1-\\alpha}(p) = \\left[ \\hat{p} \\pm z_{\\alpha/2} \\sqrt{\\frac{\\hat{p}(1-\\hat{p})}{n}} \\right]$$`,
      keyFormulas: [
        {
          id: crypto.randomUUID(),
          name: 'Intervalo de Confianza para la Media (σ desconocida)',
          latex: '\\bar{X} \\pm t_{n-1,\\,\\alpha/2} \\cdot \\frac{S}{\\sqrt{n}}',
          notes: 'Error máximo admisible: e = t · S / √n.',
        },
      ],
      subTasks: [
        {
          id: crypto.randomUUID(),
          title: 'Hacer 5 problemas de potencia de contraste y Error Tipo I / II',
          completed: false,
        },
      ],
      updatedAt: nowIso,
      deletedAt: null,
    },

    // --- DERECHO DEL TRABAJO (2 temas) ---
    {
      id: derT1Id,
      subjectId: subjDerechoId,
      order: 1,
      title: 'Tema 1: El Contrato de Trabajo — Notas de Laboralidad y Modalidades',
      status: 'reviewing',
      lastReviewedAt: addDays(now, -1).toISOString(),
      summaryMarkdown: `## 1. Concepto y Notas Definitorias (Art. 1.1 ET)

El Estatuto de los Trabajadores aplica a quienes presten servicios reuniendo **simultáneamente** cuatro notas esenciales:

1. **Voluntariedad:** prestación libremente consentida.
2. **Carácter personalísimo:** persona física insustituible.
3. **Retribución:** contraprestación económica (salario, art. 26 ET).
4. **Ajenidad:** en los frutos, en los riesgos y en el mercado.
5. **Dependencia o subordinación:** inserción en el ámbito rector, organizativo y disciplinario del empleador.

> **Presunción de laboralidad (Art. 8.1 ET):** Se presume existente el contrato de trabajo entre todo el que presta un servicio por cuenta y dentro del ámbito de organización y dirección de otro y el que lo recibe a cambio de una retribución.

## 2. Periodo de Prueba (Art. 14 ET)
- Requiere **forma escrita obligatoria** *ab initio* (nulo si el trabajador ya desempeñó las mismas funciones antes en la empresa).
- Límites en defecto de convenio: **6 meses** para técnicos titulados y **2 meses** para los demás trabajadores (3 meses en empresas de $< 25$ trabajadores).`,
      keyFormulas: [],
      subTasks: [
        {
          id: crypto.randomUUID(),
          title: 'Memorizar exclusiones constitutivas y declarativas del Art. 1.3 ET',
          completed: true,
        },
        {
          id: crypto.randomUUID(),
          title: 'Esquematizar reforma de contratos temporales (Art. 15 ET) y fijo-discontinuo (Art. 16 ET)',
          completed: false,
        },
      ],
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: derT2Id,
      subjectId: subjDerechoId,
      order: 2,
      title: 'Tema 2: Extinción del Contrato y Régimen Jurídico del Despido',
      status: 'reading',
      lastReviewedAt: addDays(now, -4).toISOString(),
      summaryMarkdown: `## Cuadro Comparativo de Modalidades de Despido (ET)

| Modalidad | Base Legal | Causa Principal | Preaviso | Indemnización Legal | Efecto si Improcedente |
|---|---|---|---|---|---|
| **Disciplinario** | Art. 54–55 ET | Incumplimiento grave y culpable del trabajador | No exige preaviso (carta escrita con hechos y fecha) | **0 días** (si procedente) | Readmisión (con salarios tramitación) o **33 días/año** (máx. 24 mens.) |
| **Objetivo** | Art. 52–53 ET | Ineptitud sobrevenida, falta de adaptación o causas ETOP individuales | **15 días** (o abono equivalente) + licencia 6h/sem | **20 días/año** (máx. 12 mensualidades) puesta a disposición | Readmisión o **33 días/año** (descontando los 20 días ya percibidos) |
| **Colectivo (ERE)** | Art. 51 ET | Causas ETOP que superen umbrales en 90 días (10/10%/30 trabajadores) | Periodo de consultas (15 o 30 días) + comunicación ITSS | Mínimo legal **20 días/año** (máx. 12 mens., mejorable en acuerdo) | Impugnación colectiva/individual; nulidad si se omite periodo de consultas |

### Plazo de Caducidad Procesal (Art. 59.3 ET)
La acción contra el despido caduca a los **20 días hábiles** siguientes a aquel en que se hubiera producido (el trámite de papeleta de conciliación SMAC suspende el cómputo).`,
      keyFormulas: [],
      subTasks: [
        {
          id: crypto.randomUUID(),
          title: 'Practicar cálculo de indemnización con tramo transitorio 45/33 días',
          completed: false,
        },
      ],
      updatedAt: nowIso,
      deletedAt: null,
    },
  ];

  const flashcards: Flashcard[] = [
    // Econometría (3)
    {
      id: crypto.randomUUID(),
      subjectId: subjEconometriaId,
      topicId: ecoT1Id,
      front: '¿Cuál es la expresión matricial del estimador **MCO** y qué supuesto de rango exige?',
      back: '$$\\hat{\\beta} = (X\'X)^{-1}X\'y$$\n\nExige ausencia de multicolinealidad exacta, es decir, rango completo por columnas: $\\text{rg}(X) = k$ para que $(X\'X)$ sea invertible.',
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: todayStr,
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: crypto.randomUUID(),
      subjectId: subjEconometriaId,
      topicId: ecoT1Id,
      front: '¿Qué consecuencia tiene la **heterocedasticidad** sobre el estimador MCO $\\hat{\\beta}$?',
      back: 'Sigue siendo **insesgado** y **consistente**, pero deja de ser eficiente (no es ELIO) y la matriz $\\sigma^2(X\'X)^{-1}$ es inválida, falseando los contrastes $t$ y $F$ habituales.',
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: todayStr,
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: crypto.randomUUID(),
      subjectId: subjEconometriaId,
      topicId: ecoT2Id,
      front: '¿Cómo se define el estadístico $F$ al comparar un modelo restringido ($SCR_R$) frente al no restringido ($SCR_{NR}$) con $q$ restricciones?',
      back: '$$F = \\frac{(SCR_R - SCR_{NR}) / q}{SCR_{NR} / (n - k)} \\sim F_{q,\\, n-k}$$',
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: todayStr,
      updatedAt: nowIso,
      deletedAt: null,
    },
    // Estadística (2)
    {
      id: crypto.randomUUID(),
      subjectId: subjEstadisticaId,
      topicId: estT1Id,
      front: '¿Qué distribución sigue el estadístico pivotal de la media en una población normal con varianza $\\sigma^2$ desconocida?',
      back: '$$T = \\frac{\\bar{X} - \\mu}{S / \\sqrt{n}} \\sim t_{n-1}$$\n\nSigue una distribución **$t$ de Student** con $n - 1$ grados de libertad.',
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: todayStr,
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: crypto.randomUUID(),
      subjectId: subjEstadisticaId,
      topicId: estT2Id,
      front: '¿Qué diferencia existe entre el **Error de Tipo I ($\\alpha$)** y el **Error de Tipo II ($\\beta$)** en un contraste?',
      back: '- **Error Tipo I ($\\alpha$):** Rechazar $H_0$ siendo $H_0$ cierta (nivel de significación).\n- **Error Tipo II ($\\beta$):** No rechazar $H_0$ siendo $H_0$ falsa. La **potencia** del contraste es $1 - \\beta$.',
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: todayStr,
      updatedAt: nowIso,
      deletedAt: null,
    },
    // Derecho del Trabajo (2)
    {
      id: crypto.randomUUID(),
      subjectId: subjDerechoId,
      topicId: derT1Id,
      front: '¿Cuáles son las notas esenciales de laboralidad del **Art. 1.1 del Estatuto de los Trabajadores**?',
      back: 'Prestación **voluntaria**, **personalísima**, **retribuida**, por **cuenta ajena** (ajenidad en frutos y riesgos) y **dependiente** (dentro del ámbito de organización y dirección del empresario).',
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: todayStr,
      updatedAt: nowIso,
      deletedAt: null,
    },
    {
      id: crypto.randomUUID(),
      subjectId: subjDerechoId,
      topicId: derT2Id,
      front: '¿Qué indemnización, preaviso y plazo de impugnación rigen en el **despido por causas objetivas** (Arts. 52–53 y 59.3 ET)?',
      back: '- **Indemnización procedente:** **20 días** de salario por año de servicio (máx. 12 mensualidades), puesta a disposición junto a la carta.\n- **Preaviso:** **15 días**.\n- **Caducidad de la acción:** **20 días hábiles**.',
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      nextReviewDate: todayStr,
      updatedAt: nowIso,
      deletedAt: null,
    },
  ];

  // 4 sesiones recientes para poblar racha, objetivo diario y gráficas Recharts desde el minuto 1
  const makeSession = (
    daysAgo: number,
    subjectId: string,
    topicId: string,
    durationMinutes: number,
    mode: StudySession['mode']
  ): StudySession => {
    const completed = addDays(now, -daysAgo);
    const started = new Date(completed.getTime() - durationMinutes * 60_000);
    return {
      id: crypto.randomUUID(),
      subjectId,
      topicId,
      durationMinutes,
      mode,
      startedAt: started.toISOString(),
      completedAt: completed.toISOString(),
      updatedAt: nowIso,
      deletedAt: null,
    };
  };

  const studySessions: StudySession[] = [
    makeSession(3, subjEconometriaId, ecoT1Id, 50, 'block_50'),
    makeSession(2, subjEstadisticaId, estT1Id, 50, 'block_50'),
    makeSession(1, subjDerechoId, derT1Id, 75, 'stopwatch'),
    makeSession(0, subjEconometriaId, ecoT2Id, 50, 'block_50'),
  ];

  return {
    subjects,
    topics,
    flashcards,
    studySessions,
  };
}
