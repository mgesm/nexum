import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const ALLOWED_ORIGINS = new Set([
  "https://mgesm.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
]);

const ALLOWED_CANVAS_HOSTS = [
  "canvas.ucam.edu",
  "cv.ucam.edu",
];

const LAUREA_SCHEDULE_URLS: Record<string, string> = {
  "1": "https://laurea.ucam.edu/pds/consultaPublica/look%5Bconpub%5DInicioPubHora?entradaPublica=true&lock=true&@f7e536bed26c009727edf24c0a583d66=@1f34ec6027fea012&@dee7125d9d9a52ef82586f940dcf3109=@b3395709d1970737",
  "2": "https://laurea.ucam.edu/pds/consultaPublica/look%5Bconpub%5DInicioPubHora?entradaPublica=true&lock=true&@f7e536bed26c009727edf24c0a583d66=@1f34ec6027fea012&@dee7125d9d9a52ef82586f940dcf3109=@53aaaf91c0d7ca19",
  "3": "https://laurea.ucam.edu/pds/consultaPublica/look%5Bconpub%5DInicioPubHora?entradaPublica=true&lock=true&@f7e536bed26c009727edf24c0a583d66=@1f34ec6027fea012&@dee7125d9d9a52ef82586f940dcf3109=@35970bf2ddb55df8",
  "4": "https://laurea.ucam.edu/pds/consultaPublica/look%5Bconpub%5DInicioPubHora?entradaPublica=true&lock=true&@f7e536bed26c009727edf24c0a583d66=@1f34ec6027fea012&@dee7125d9d9a52ef82586f940dcf3109=@140f06fc72ab328c",
};

interface LaureaScheduleSession {
  id: string;
  course: number;
  laureaCode: string;
  title: string;
  dayOfWeek: string;
  start: string;
  end: string;
  room: string;
  type: string;
}

async function fetchCourseScheduleWeek(
  courseKey: string,
  startEpochSec: number,
  endEpochSec: number
): Promise<LaureaScheduleSession[]> {
  const initUrl = LAUREA_SCHEDULE_URLS[courseKey];
  if (!initUrl) return [];

  const initResp = await fetch(initUrl, {
    headers: { "User-Agent": "Nexum-ADE/1.0" },
  });
  const rawCookie = initResp.headers.get("set-cookie") ?? "";
  const jsessionMatch = rawCookie.match(/JSESSIONID=[^;]+/i);
  const cookieHeader = jsessionMatch ? jsessionMatch[0] : "";

  const ajaxUrl = `https://laurea.ucam.edu/pds/consultaPublica/%5BAjax%5DselecionarRangoHorarios?start=${startEpochSec}&end=${endEpochSec}`;
  const dataResp = await fetch(ajaxUrl, {
    headers: {
      "User-Agent": "Nexum-ADE/1.0",
      "Accept": "application/json",
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
  });
  if (!dataResp.ok) return [];

  const raw = (await dataResp.json()) as Array<{
    reseId?: number;
    codAsignatura?: number | string;
    title?: string;
    diaSemana?: string;
    start?: string;
    end?: string;
    aula?: string;
    tipologia?: string;
    festivoNoLectivo?: boolean;
  }>;

  if (!Array.isArray(raw)) return [];

  return raw
    .filter((item) => Boolean(item && item.title && item.start && !item.festivoNoLectivo))
    .map((item, idx) => ({
      id: `${courseKey}-${item.reseId ?? idx}-${item.start}`,
      course: Number(courseKey),
      laureaCode: item.codAsignatura ? String(item.codAsignatura) : "",
      title: decodeHtmlEntities(item.title ?? "").trim(),
      dayOfWeek: decodeHtmlEntities(item.diaSemana ?? "").trim(),
      start: item.start ?? "",
      end: item.end ?? "",
      room: decodeHtmlEntities(item.aula ?? "").trim(),
      type: decodeHtmlEntities(item.tipologia ?? "").trim(),
    }));
}

const MAX_PDF_BYTES = 20 * 1024 * 1024; // 20 MB

function getCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin =
    origin && ALLOWED_ORIGINS.has(origin) ? origin : "https://mgesm.github.io";
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function isAllowedCanvasUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      ALLOWED_CANVAS_HOSTS.includes(host) ||
      host.endsWith(".instructure.com") ||
      host.endsWith(".canvaslms.com")
    );
  } catch {
    return false;
  }
}

function sanitizeCanvasBaseUrl(raw?: string | null): string {
  const candidate = (raw || "https://canvas.ucam.edu").trim().replace(/\/+$/, "");
  if (!isAllowedCanvasUrl(candidate)) {
    return "https://canvas.ucam.edu";
  }
  return candidate;
}

function buildTokenPreview(token: string | null | undefined): string | null {
  if (!token) return null;
  const trimmed = token.trim();
  if (trimmed.length <= 10) return "••••••••";
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

// --- Decodificación y parseo limpio de HTML Laurea ---

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  aacute: "á",
  eacute: "é",
  iacute: "í",
  oacute: "ó",
  uacute: "ú",
  Aacute: "Á",
  Eacute: "É",
  Iacute: "Í",
  Oacute: "Ó",
  Uacute: "Ú",
  ntilde: "ñ",
  Ntilde: "Ñ",
  uuml: "ü",
  Uuml: "Ü",
  iquest: "¿",
  iexcl: "¡",
  ordm: "º",
  ordf: "ª",
  ldquo: '"',
  rdquo: '"',
  lsquo: "'",
  rsquo: "'",
  ndash: "–",
  mdash: "—",
  euro: "€",
};

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-zA-Z]+);/g, (match, name) => NAMED_ENTITIES[name] ?? match);
}

function htmlToSimpleMarkdown(html: string): string {
  if (!html) return "";
  let md = html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    // Links <a href="...">text</a>
    .replace(
      /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
      (_m, href, text) => {
        const cleanText = decodeHtmlEntities(text.replace(/<[^>]+>/g, " "))
          .replace(/\s+/g, " ")
          .trim();
        return cleanText ? `[${cleanText}](${href})` : href;
      }
    )
    // Headings
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "\n\n# $1\n\n")
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, "\n\n## $1\n\n")
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, "\n\n### $1\n\n")
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, "\n\n#### $1\n\n")
    // Bold / Italic
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    // Lists
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<\/(ul|ol)>/gi, "\n\n")
    // Paragraphs & line breaks
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|blockquote)>/gi, "\n\n")
    .replace(/<hr[^>]*\/?>/gi, "\n\n---\n\n")
    // Strip remaining HTML tags
    .replace(/<[^>]+>/g, "");

  md = decodeHtmlEntities(md)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return md;
}

function getFileExtension(title: string): string {
  const clean = title.trim().split("?")[0];
  const dot = clean.lastIndexOf(".");
  if (dot < 0 || dot === clean.length - 1) return "";
  const ext = clean.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{1,8}$/.test(ext) ? ext : "";
}

function htmlFragmentToLines(fragment: string): string[] {
  const withBreaks = fragment
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  return decodeHtmlEntities(withBreaks)
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

interface ParsedLaureaTopic {
  order: number;
  title: string;
  subItems: string[];
}

interface ParsedLaureaGuide {
  laureaCode: string;
  academicYear: number;
  title: string;
  examWeightPercent: number;
  evaluationSummary: string;
  topics: ParsedLaureaTopic[];
  bibliography: string[];
  sourceUrl: string;
}

function extractSpanishSection(html: string, headingText: string): string {
  // Buscamos la última ocurrencia (en Laurea primero aparece la versión inglesa y después la española)
  const escaped = headingText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(
    `<h3[^>]*>\\s*(?:<strong[^>]*>)?\\s*${escaped}\\s*(?:<\\/strong>)?\\s*<\\/h3>([\\s\\S]*?)(?=<h3[^>]*>|<\\/section>|$)`,
    "gi"
  );
  let lastMatch = "";
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    lastMatch = m[1] ?? "";
  }
  return lastMatch;
}

function detectExamWeightPercent(evalText: string): number {
  const text = evalText.replace(/\s+/g, " ");

  // Caso habitual UCAM: "dos pruebas de evaluación, cada una con una ponderación del 40%"
  const twoExams = text.match(
    /dos\s+pruebas[\s\S]{0,60}?cada\s+una[\s\S]{0,40}?(\d{1,3})\s*%/i
  );
  if (twoExams) {
    const val = Number(twoExams[1]) * 2;
    if (val >= 20 && val <= 100) return val;
  }

  // Caso explícito: "Parte teórica: [60%]" o "Examen final (70%)"
  const theoryMatch = text.match(
    /(?:parte\s+te[oó]rica|prueba\s+te[oó]rica|examen\s+final|pruebas?\s+escritas?)[^\d%]{0,45}(\d{1,3})\s*%/i
  );
  if (theoryMatch) {
    const val = Number(theoryMatch[1]);
    if (val >= 20 && val <= 100) return val;
  }

  // Si aparece una parte práctica explícita (ej. "Parte práctica: 20%"), el resto suele ser el examen
  const pracMatch = text.match(
    /(?:parte\s+pr[aá]ctica|evaluaci[oó]n\s+continua)[^\d%]{0,45}(\d{1,2})\s*%/i
  );
  if (pracMatch) {
    const prac = Number(pracMatch[1]);
    if (prac >= 5 && prac <= 60) {
      return Math.min(100, Math.max(40, 100 - prac));
    }
  }

  return 60;
}

function parseLaureaTopics(temarioHtml: string): ParsedLaureaTopic[] {
  const lines = htmlFragmentToLines(temarioHtml);
  const topics: ParsedLaureaTopic[] = [];

  const topicHeaderRegex =
    /^(?:Tema|Unidad(?:\s+Did[aá]ctica)?|Bloque|M[oó]dulo|UD)\s*[0-9IVX]+[\.\-:\s]*/i;
  const numberedSubRegex = /^\d+\.\d+[\.\s]/;
  const topNumberedRegex = /^(\d{1,2})\.\s+([A-ZÁÉÍÓÚÑ].{3,})/;

  const hasExplicitTopicHeaders = lines.some((l) => topicHeaderRegex.test(l));

  for (const line of lines) {
    if (line.length < 3) continue;

    if (hasExplicitTopicHeaders) {
      if (topicHeaderRegex.test(line)) {
        topics.push({
          order: topics.length + 1,
          title: line,
          subItems: [],
        });
      } else if (topics.length > 0) {
        topics[topics.length - 1].subItems.push(line.replace(/^[\-•·]\s*/, ""));
      }
    } else if (topNumberedRegex.test(line) && !numberedSubRegex.test(line)) {
      topics.push({
        order: topics.length + 1,
        title: `Tema ${topics.length + 1}. ${line.replace(/^\d{1,2}\.\s+/, "")}`,
        subItems: [],
      });
    } else if (topics.length > 0) {
      topics[topics.length - 1].subItems.push(line.replace(/^[\-•·]\s*/, ""));
    }
  }

  // Fallback si la guía tiene párrafos libres sin numerar
  if (topics.length === 0 && lines.length > 0) {
    lines.slice(0, 12).forEach((line, idx) => {
      topics.push({
        order: idx + 1,
        title: `Tema ${idx + 1}. ${line.slice(0, 140)}`,
        subItems: [],
      });
    });
  }

  return topics.slice(0, 25);
}

function parseLaureaGuideHtml(
  html: string,
  laureaCode: string,
  academicYear: number,
  sourceUrl: string
): ParsedLaureaGuide {
  // Título en español: "11918 - Econometría"
  const titleMatches = [
    ...html.matchAll(
      new RegExp(`${laureaCode}\\s*-\\s*([^<]{3,140})`, "gi")
    ),
  ];
  const rawTitle =
    titleMatches.length > 0
      ? decodeHtmlEntities(titleMatches[titleMatches.length - 1][1]).trim()
      : `Asignatura ${laureaCode}`;

  const temarioHtml = extractSpanishSection(html, "Temario");
  const evalHtml = extractSpanishSection(html, "Sistema de evaluación");
  const biblioHtml = extractSpanishSection(
    html,
    "Bibliografía y fuentes de referencia"
  );

  const topics = parseLaureaTopics(temarioHtml);
  const evalLines = htmlFragmentToLines(evalHtml);
  const evaluationSummary = evalLines.join("\n").slice(0, 1400);
  const examWeightPercent = detectExamWeightPercent(evaluationSummary);

  const biblioLines = htmlFragmentToLines(biblioHtml)
    .filter(
      (l) =>
        l.length > 15 &&
        !/^Bibliograf[ií]a\s+(b[aá]sica|complementaria)/i.test(l)
    )
    .slice(0, 8);

  return {
    laureaCode,
    academicYear,
    title: rawTitle,
    examWeightPercent,
    evaluationSummary,
    topics,
    bibliography: biblioLines,
    sourceUrl,
  };
}

// --- Parser ligero de calendario iCalendar (.ics) ---

interface ParsedIcsEvent {
  uid: string;
  summary: string;
  startDate: string; // YYYY-MM-DD
  startIso: string;
  description?: string;
}

function parseIcsDate(raw: string): { dateStr: string; iso: string } | null {
  const clean = raw.trim();
  const m = clean.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/);
  if (!m) return null;
  const [, y, mo, d, hh = "09", mm = "00", ss = "00", z = ""] = m;
  const dateStr = `${y}-${mo}-${d}`;
  const iso = `${y}-${mo}-${d}T${hh}:${mm}:${ss}${z || "Z"}`;
  return { dateStr, iso };
}

function parseIcsFeed(icsText: string): ParsedIcsEvent[] {
  // Desdoblar líneas plegadas según RFC 5545
  const unfolded = icsText.replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  const today = new Date().toISOString().slice(0, 10);
  const events: ParsedIcsEvent[] = [];

  for (const block of blocks) {
    const endIdx = block.indexOf("END:VEVENT");
    const content = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const lines = content.split(/\r?\n/);

    let uid = "";
    let summary = "";
    let dtStartRaw = "";
    let description = "";

    for (const line of lines) {
      if (line.startsWith("UID:")) uid = line.slice(4).trim();
      else if (line.startsWith("SUMMARY")) {
        const idx = line.indexOf(":");
        if (idx >= 0) summary = line.slice(idx + 1).replace(/\\,/g, ",").replace(/\\n/g, " ").trim();
      } else if (line.startsWith("DTSTART")) {
        const idx = line.indexOf(":");
        if (idx >= 0) dtStartRaw = line.slice(idx + 1).trim();
      } else if (line.startsWith("DESCRIPTION")) {
        const idx = line.indexOf(":");
        if (idx >= 0) description = line.slice(idx + 1).replace(/\\n/g, "\n").trim();
      }
    }

    const parsedDate = parseIcsDate(dtStartRaw);
    if (!summary || !parsedDate) continue;
    if (parsedDate.dateStr < today) continue;

    events.push({
      uid: uid || `${parsedDate.dateStr}-${summary.slice(0, 24)}`,
      summary,
      startDate: parsedDate.dateStr,
      startIso: parsedDate.iso,
      description: description ? description.slice(0, 400) : undefined,
    });
  }

  return events
    .sort((a, b) => a.startIso.localeCompare(b.startIso))
    .slice(0, 60);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

// --- Handler Principal ---

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método no permitido" }, 405, corsHeaders);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) {
    return jsonResponse({ error: "Falta cabecera Authorization" }, 401, corsHeaders);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return jsonResponse({ error: "Sesión no válida o caducada" }, 401, corsHeaders);
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Cuerpo JSON inválido" }, 400, corsHeaders);
  }

  const action = typeof body.action === "string" ? body.action : "";

  try {
    // 1. Guía docente pública de Laurea (no requiere token de Canvas)
    if (action === "laurea-guide") {
      const code = String(body.laureaCode ?? "").trim();
      const yearNum = Number(body.academicYear ?? 2026);
      const year =
        Number.isInteger(yearNum) && yearNum >= 2020 && yearNum <= 2035
          ? yearNum
          : 2026;

      if (!/^\d{4,6}$/.test(code)) {
        return jsonResponse(
          { error: "Código de asignatura Laurea inválido." },
          400,
          corsHeaders
        );
      }

      const sourceUrl = `https://laurea.ucam.edu/doa/consultaPublica/look[conpub]MostrarPubGuiaDocAs?entradaPublica=true&idiomaPais=es.ES&_anoAcademico=${year}&_codAsignatura=${code}`;
      const resp = await fetch(sourceUrl, {
        headers: { "User-Agent": "Nexum-ADE/1.0" },
      });

      if (!resp.ok) {
        return jsonResponse(
          { error: `Laurea devolvió HTTP ${resp.status} para el código ${code}.` },
          502,
          corsHeaders
        );
      }

      const html = await resp.text();
      const guide = parseLaureaGuideHtml(html, code, year, sourceUrl);
      return jsonResponse({ guide }, 200, corsHeaders);
    }

    // 1B. Horario semanal en vivo desde Laurea PDS (1º, 2º, 3º, 4º o todos)
    if (action === "laurea-schedule") {
      const courseParam = String(body.course ?? "all");
      const weekStartStr = String(body.weekStart ?? "").trim();
      const baseDate = /^\d{4}-\d{2}-\d{2}$/.test(weekStartStr)
        ? new Date(`${weekStartStr}T00:00:00Z`)
        : new Date();
      const startEpochSec = Math.floor(baseDate.getTime() / 1000);
      const endEpochSec = startEpochSec + 7 * 86400;

      const courseKeys =
        courseParam === "all"
          ? ["1", "2", "3", "4"]
          : LAUREA_SCHEDULE_URLS[courseParam]
          ? [courseParam]
          : ["2"];

      const results = await Promise.all(
        courseKeys.map((k) =>
          fetchCourseScheduleWeek(k, startEpochSec, endEpochSec).catch(() => [])
        )
      );

      const sessions = results
        .flat()
        .sort((a, b) => a.start.localeCompare(b.start));

      return jsonResponse({ sessions }, 200, corsHeaders);
    }

    // Helper para cargar credenciales Canvas del usuario autenticado (vía RLS)
    const getStoredCredentials = async () => {
      const { data, error } = await supabase
        .from("nexum_canvas_credentials")
        .select(
          "canvas_base_url, canvas_token, canvas_token_expires_at, calendar_ics_url, updated_at"
        )
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    };

    // 2. Estado de credenciales Canvas (nunca devuelve el token completo)
    if (action === "canvas-status") {
      const row = await getStoredCredentials();
      return jsonResponse(
        {
          configured: Boolean(row?.canvas_token),
          tokenPreview: buildTokenPreview(row?.canvas_token),
          expiresAt: row?.canvas_token_expires_at ?? null,
          icsUrl: row?.calendar_ics_url ?? null,
          baseUrl: sanitizeCanvasBaseUrl(row?.canvas_base_url),
          updatedAt: row?.updated_at ?? null,
        },
        200,
        corsHeaders
      );
    }

    // 3. Guardar credenciales Canvas en Supabase (RLS)
    if (action === "canvas-save-credentials") {
      const existing = await getStoredCredentials();
      const incomingToken =
        typeof body.canvasToken === "string" ? body.canvasToken.trim() : undefined;
      const incomingIcs =
        typeof body.icsUrl === "string" ? body.icsUrl.trim() : undefined;
      const incomingExpires =
        typeof body.expiresAt === "string" ? body.expiresAt.trim() : undefined;
      const baseUrl = sanitizeCanvasBaseUrl(
        typeof body.baseUrl === "string"
          ? body.baseUrl
          : existing?.canvas_base_url
      );

      if (incomingIcs && !isAllowedCanvasUrl(incomingIcs)) {
        return jsonResponse(
          {
            error:
              "La URL del calendario .ics debe pertenecer a canvas.ucam.edu o instructure.com.",
          },
          400,
          corsHeaders
        );
      }

      const defaultExpires = new Date(Date.now() + 30 * 86_400_000)
        .toISOString()
        .slice(0, 10);

      const finalToken =
        incomingToken !== undefined && incomingToken.length > 0
          ? incomingToken
          : existing?.canvas_token ?? null;

      const finalExpires =
        incomingExpires && /^\d{4}-\d{2}-\d{2}$/.test(incomingExpires)
          ? incomingExpires
          : incomingToken && incomingToken.length > 0
          ? defaultExpires
          : existing?.canvas_token_expires_at ?? null;

      const finalIcs =
        incomingIcs !== undefined
          ? incomingIcs || null
          : existing?.calendar_ics_url ?? null;

      const { error: upsertErr } = await supabase
        .from("nexum_canvas_credentials")
        .upsert(
          {
            user_id: user.id,
            canvas_base_url: baseUrl,
            canvas_token: finalToken,
            canvas_token_expires_at: finalExpires,
            calendar_ics_url: finalIcs,
          },
          { onConflict: "user_id" }
        );

      if (upsertErr) throw upsertErr;

      return jsonResponse(
        {
          configured: Boolean(finalToken),
          tokenPreview: buildTokenPreview(finalToken),
          expiresAt: finalExpires,
          icsUrl: finalIcs,
          baseUrl,
        },
        200,
        corsHeaders
      );
    }

    // 4. Revocar / borrar token guardado en Nexum
    if (action === "canvas-clear-credentials") {
      const { error: delErr } = await supabase
        .from("nexum_canvas_credentials")
        .update({ canvas_token: null, canvas_token_expires_at: null })
        .eq("user_id", user.id);
      if (delErr) throw delErr;
      return jsonResponse({ ok: true }, 200, corsHeaders);
    }

    // 5. Probar conexión con Canvas
    if (action === "canvas-test") {
      const row = await getStoredCredentials();
      const testToken =
        typeof body.canvasToken === "string" && body.canvasToken.trim()
          ? body.canvasToken.trim()
          : row?.canvas_token ?? "";
      const baseUrl = sanitizeCanvasBaseUrl(
        typeof body.baseUrl === "string" ? body.baseUrl : row?.canvas_base_url
      );

      if (!testToken) {
        return jsonResponse(
          {
            ok: false,
            expired: false,
            message: "No hay ningún token de Canvas guardado.",
          },
          200,
          corsHeaders
        );
      }

      const resp = await fetch(`${baseUrl}/api/v1/users/self`, {
        headers: {
          Authorization: `Bearer ${testToken}`,
          Accept: "application/json",
        },
      });

      if (resp.status === 401) {
        return jsonResponse(
          {
            ok: false,
            expired: true,
            message:
              "El token de Canvas ha caducado o no es válido (401). Genera uno nuevo en canvas.ucam.edu/profile/settings.",
          },
          200,
          corsHeaders
        );
      }

      if (!resp.ok) {
        return jsonResponse(
          {
            ok: false,
            expired: false,
            message: `Canvas respondió HTTP ${resp.status}.`,
          },
          200,
          corsHeaders
        );
      }

      const profile = (await resp.json()) as { name?: string; short_name?: string };
      return jsonResponse(
        {
          ok: true,
          expired: false,
          userName: profile.short_name || profile.name || "Alumno UCAM",
          message: `Conectado como ${profile.short_name || profile.name || "Alumno UCAM"} en ${baseUrl}.`,
        },
        200,
        corsHeaders
      );
    }

    // 6. Feed de calendario .ics (funciona aunque el token de 30 días haya caducado)
    if (action === "canvas-calendar-ics") {
      const row = await getStoredCredentials();
      const icsUrl =
        typeof body.icsUrl === "string" && body.icsUrl.trim()
          ? body.icsUrl.trim()
          : row?.calendar_ics_url ?? "";

      if (!icsUrl || !isAllowedCanvasUrl(icsUrl)) {
        return jsonResponse(
          { error: "Configura una URL válida del calendario .ics de Canvas." },
          400,
          corsHeaders
        );
      }

      const resp = await fetch(icsUrl);
      if (!resp.ok) {
        return jsonResponse(
          { error: `No se pudo leer el feed .ics (HTTP ${resp.status}).` },
          502,
          corsHeaders
        );
      }

      const text = await resp.text();
      const events = parseIcsFeed(text);
      return jsonResponse({ events }, 200, corsHeaders);
    }

    // A partir de aquí las acciones requieren token guardado en Supabase
    const creds = await getStoredCredentials();
    const token = creds?.canvas_token ?? "";
    const baseUrl = sanitizeCanvasBaseUrl(creds?.canvas_base_url);

    if (!token) {
      return jsonResponse(
        {
          error:
            "No tienes token de Canvas configurado. Añádelo en Ajustes → UCAM & Canvas LMS.",
          code: "CANVAS_NOT_CONFIGURED",
        },
        400,
        corsHeaders
      );
    }

    const canvasHeaders = {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    };

    // 7. Listar cursos activos matriculados
    if (action === "canvas-courses") {
      const resp = await fetch(
        `${baseUrl}/api/v1/courses?enrollment_state=active&include[]=term&include[]=syllabus_body&per_page=100`,
        { headers: canvasHeaders }
      );

      if (resp.status === 401) {
        return jsonResponse(
          {
            error: "Tu token de Canvas ha caducado (401). Renuévalo en Ajustes.",
            code: "CANVAS_TOKEN_EXPIRED",
          },
          401,
          corsHeaders
        );
      }

      if (!resp.ok) {
        return jsonResponse(
          { error: `Error al consultar cursos de Canvas (HTTP ${resp.status}).` },
          502,
          corsHeaders
        );
      }

      const rawCourses = (await resp.json()) as Array<{
        id: number;
        name?: string;
        course_code?: string;
        term?: { name?: string };
        calendar?: { ics?: string };
      }>;

      const courses = rawCourses
        .filter((c) => Boolean(c.name))
        .map((c) => {
          const name = c.name ?? "";
          const code = c.course_code ?? "";
          const isInstitutional =
            /secretar[ií]a|tutor\s+online|coordinaci[oó]n/i.test(name) ||
            /secretar[ií]a|tutor\s+online/i.test(code);
          return {
            id: String(c.id),
            name,
            courseCode: code,
            termName: c.term?.name ?? "",
            calendarIcs: c.calendar?.ics ?? null,
            isInstitutional,
          };
        });

      return jsonResponse({ courses }, 200, corsHeaders);
    }

    // 8. Módulos, Archivos (PDF, DOCX, PPTX...), Páginas y Tareas de una asignatura
    if (action === "canvas-course-details") {
      const courseId = String(body.courseId ?? "").trim();
      if (!/^\d+$/.test(courseId)) {
        return jsonResponse({ error: "courseId inválido." }, 400, corsHeaders);
      }

      const [modResp, asgnResp] = await Promise.all([
        fetch(
          `${baseUrl}/api/v1/courses/${courseId}/modules?include[]=items&per_page=100`,
          { headers: canvasHeaders }
        ),
        fetch(
          `${baseUrl}/api/v1/courses/${courseId}/assignments?per_page=100`,
          { headers: canvasHeaders }
        ),
      ]);

      if (modResp.status === 401 || asgnResp.status === 401) {
        return jsonResponse(
          {
            error: "Tu token de Canvas ha caducado (401). Renuévalo en Ajustes.",
            code: "CANVAS_TOKEN_EXPIRED",
          },
          401,
          corsHeaders
        );
      }

      interface RawCanvasModuleItem {
        id: number;
        title: string;
        type: string;
        content_id?: number;
        page_url?: string;
        html_url?: string;
        external_url?: string;
      }

      interface RawCanvasModule {
        id: number;
        name: string;
        position: number;
        items_count?: number;
        items?: RawCanvasModuleItem[];
      }

      const rawModules: RawCanvasModule[] = modResp.ok
        ? ((await modResp.json()) as RawCanvasModule[])
        : [];

      // Si Canvas truncó los ítems de algún módulo (>10 ítems o items vacíos con items_count > 0), los descargamos explícitamente
      const hydratedModules = await Promise.all(
        rawModules.map(async (m) => {
          const inlineItems = Array.isArray(m.items) ? m.items : [];
          if ((m.items_count ?? 0) > inlineItems.length) {
            try {
              const itemsResp = await fetch(
                `${baseUrl}/api/v1/courses/${courseId}/modules/${m.id}/items?per_page=100`,
                { headers: canvasHeaders }
              );
              if (itemsResp.ok) {
                const fullItems = (await itemsResp.json()) as RawCanvasModuleItem[];
                if (Array.isArray(fullItems) && fullItems.length > 0) {
                  return { ...m, items: fullItems };
                }
              }
            } catch {
              // mantener los inlineItems si falla la expansión
            }
          }
          return { ...m, items: inlineItems };
        })
      );

      const rawAssignments = asgnResp.ok
        ? ((await asgnResp.json()) as Array<{
            id: number;
            name: string;
            due_at?: string | null;
            points_possible?: number | null;
            html_url?: string;
            description?: string | null;
          }>)
        : [];

      const modules = hydratedModules.map((m) => ({
        id: String(m.id),
        name: m.name,
        position: m.position,
        items: (m.items ?? [])
          .filter((it) =>
            ["File", "Page", "Assignment", "ExternalUrl", "Quiz", "Discussion"].includes(
              it.type
            )
          )
          .map((it) => {
            const ext = it.type === "File" ? getFileExtension(it.title) : "";
            const isPdf =
              it.type === "File" &&
              (ext === "pdf" ||
                (ext === "" &&
                  !/\.(docx?|xlsx?|pptx?|zip|rar|mp4|mov|mp3|png|jpe?g|csv)$/i.test(
                    it.title
                  )));
            return {
              id: String(it.id),
              title: it.title,
              type: it.type,
              fileId:
                it.type === "File" && it.content_id ? String(it.content_id) : undefined,
              fileExtension: ext || undefined,
              isPdf,
              isDownloadable: it.type === "File" && Boolean(it.content_id),
              pageUrl: it.type === "Page" && it.page_url ? it.page_url : undefined,
              htmlUrl: it.html_url ?? null,
              externalUrl: it.external_url ?? null,
            };
          }),
      }));

      const assignments = rawAssignments.map((a) => ({
        id: String(a.id),
        courseId,
        name: a.name,
        dueAt: a.due_at ?? null,
        pointsPossible: a.points_possible ?? null,
        htmlUrl: a.html_url ?? null,
        descriptionSnippet: a.description
          ? htmlFragmentToLines(a.description).join(" ").slice(0, 220)
          : undefined,
      }));

      return jsonResponse({ modules, assignments }, 200, corsHeaders);
    }

    // 8B. Leer una página de texto (Wiki Page) de Canvas y convertirla a Markdown limpio
    if (action === "canvas-page") {
      const courseId = String(body.courseId ?? "").trim();
      const pageUrl = String(body.pageUrl ?? "").trim();

      if (!/^\d+$/.test(courseId) || !pageUrl || pageUrl.length > 260) {
        return jsonResponse({ error: "Parámetros de página inválidos." }, 400, corsHeaders);
      }

      const resp = await fetch(
        `${baseUrl}/api/v1/courses/${courseId}/pages/${encodeURIComponent(pageUrl)}`,
        { headers: canvasHeaders }
      );

      if (resp.status === 401) {
        return jsonResponse(
          {
            error: "Tu token de Canvas ha caducado (401). Renuévalo en Ajustes.",
            code: "CANVAS_TOKEN_EXPIRED",
          },
          401,
          corsHeaders
        );
      }

      if (!resp.ok) {
        return jsonResponse(
          { error: `No se pudo leer la página de Canvas (HTTP ${resp.status}).` },
          502,
          corsHeaders
        );
      }

      const raw = (await resp.json()) as {
        title?: string;
        body?: string | null;
        html_url?: string;
        updated_at?: string;
      };

      return jsonResponse(
        {
          page: {
            title: raw.title || pageUrl,
            markdown: htmlToSimpleMarkdown(raw.body ?? ""),
            htmlUrl: raw.html_url ?? null,
            updatedAt: raw.updated_at ?? null,
          },
        },
        200,
        corsHeaders
      );
    }

    // 8C. Obtener tareas de múltiples asignaturas de Canvas en un solo lote
    if (action === "canvas-all-assignments") {
      const rawIds = Array.isArray(body.courseIds) ? body.courseIds : [];
      const courseIds = [
        ...new Set(
          rawIds
            .map((id) => String(id).trim())
            .filter((id) => /^\d+$/.test(id))
        ),
      ].slice(0, 30);

      if (courseIds.length === 0) {
        return jsonResponse({ assignments: [] }, 200, corsHeaders);
      }

      let tokenExpired = false;
      const perCourse = await Promise.all(
        courseIds.map(async (courseId) => {
          try {
            const resp = await fetch(
              `${baseUrl}/api/v1/courses/${courseId}/assignments?per_page=100`,
              { headers: canvasHeaders }
            );
            if (resp.status === 401) {
              tokenExpired = true;
              return [];
            }
            if (!resp.ok) return [];
            const list = (await resp.json()) as Array<{
              id: number;
              name: string;
              due_at?: string | null;
              points_possible?: number | null;
              html_url?: string;
              description?: string | null;
            }>;
            return list.map((a) => ({
              id: String(a.id),
              courseId,
              name: a.name,
              dueAt: a.due_at ?? null,
              pointsPossible: a.points_possible ?? null,
              htmlUrl: a.html_url ?? null,
              descriptionSnippet: a.description
                ? htmlFragmentToLines(a.description).join(" ").slice(0, 220)
                : undefined,
            }));
          } catch {
            return [];
          }
        })
      );

      if (tokenExpired) {
        return jsonResponse(
          {
            error: "Tu token de Canvas ha caducado (401). Renuévalo en Ajustes.",
            code: "CANVAS_TOKEN_EXPIRED",
          },
          401,
          corsHeaders
        );
      }

      const assignments = perCourse.flat().sort((a, b) => {
        if (!a.dueAt && !b.dueAt) return a.name.localeCompare(b.name);
        if (!a.dueAt) return 1;
        if (!b.dueAt) return -1;
        return a.dueAt.localeCompare(b.dueAt);
      });

      return jsonResponse({ assignments }, 200, corsHeaders);
    }

    // 9. Descargar archivo PDF desde Canvas (anti-SSRF: solo por fileId numérico)
    if (action === "canvas-download-file") {
      const fileId = String(body.fileId ?? "").trim();
      const courseId = String(body.courseId ?? "").trim();

      if (!/^\d+$/.test(fileId)) {
        return jsonResponse({ error: "fileId inválido." }, 400, corsHeaders);
      }

      const metaUrl = /^\d+$/.test(courseId)
        ? `${baseUrl}/api/v1/courses/${courseId}/files/${fileId}`
        : `${baseUrl}/api/v1/files/${fileId}`;

      const metaResp = await fetch(metaUrl, { headers: canvasHeaders });
      if (metaResp.status === 401) {
        return jsonResponse(
          {
            error: "Tu token de Canvas ha caducado (401). Renuévalo en Ajustes.",
            code: "CANVAS_TOKEN_EXPIRED",
          },
          401,
          corsHeaders
        );
      }
      if (!metaResp.ok) {
        return jsonResponse(
          { error: `No se pudo obtener el archivo en Canvas (HTTP ${metaResp.status}).` },
          502,
          corsHeaders
        );
      }

      const meta = (await metaResp.json()) as {
        display_name?: string;
        filename?: string;
        "content-type"?: string;
        size?: number;
        url?: string;
      };

      if (!meta.url) {
        return jsonResponse(
          { error: "Canvas no devolvió una URL de descarga para este archivo." },
          502,
          corsHeaders
        );
      }

      if (meta.size && meta.size > MAX_PDF_BYTES) {
        return jsonResponse(
          { error: "El archivo supera el límite de 20 MB para descarga directa." },
          413,
          corsHeaders
        );
      }

      const fileResp = await fetch(meta.url);
      if (!fileResp.ok) {
        return jsonResponse(
          { error: `Error al descargar el binario desde Canvas (HTTP ${fileResp.status}).` },
          502,
          corsHeaders
        );
      }

      const buf = new Uint8Array(await fileResp.arrayBuffer());
      if (buf.byteLength > MAX_PDF_BYTES) {
        return jsonResponse(
          { error: "El archivo supera el límite de 20 MB." },
          413,
          corsHeaders
        );
      }

      return jsonResponse(
        {
          fileName: meta.display_name || meta.filename || `canvas-${fileId}.pdf`,
          contentType: meta["content-type"] || "application/pdf",
          size: buf.byteLength,
          base64: uint8ToBase64(buf),
        },
        200,
        corsHeaders
      );
    }

    return jsonResponse({ error: `Acción desconocida: ${action}` }, 400, corsHeaders);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Error interno en nexum-ucam-proxy";
    return jsonResponse({ error: message }, 500, corsHeaders);
  }
});
