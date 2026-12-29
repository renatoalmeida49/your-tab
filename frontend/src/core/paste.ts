// TEXTO COLADO DE OUTROS SITES (CIFRAS, TABS) VIRA PARTES DA MÚSICA: LINHAS
// DE TAB VIRAM UMA TAB, LINHAS SÓ DE ACORDES VIRAM UM VERSO E O RESTO, TEXTO

import type { Instrument, PartType } from "@/types/song";
import { isChord, notePitch } from "./chords";

export interface PastedPart {
  type: PartType;
  // TEXTO DA PARTE. NA TAB, "<RÓTULO>|<CORPO>" POR CORDA (VER core/tab.ts)
  content: string;
}

export interface PastedSong {
  parts: PastedPart[];
  // AFINAÇÃO DA PRIMEIRA TAB COLADA (RÓTULOS DAS CORDAS), SE HOUVER
  tuning: string[] | null;
}

// "G|--5--3--|", "e |-0-", "Bb|--7h9--". O CORPO SÓ TEM TRAÇOS, CASAS,
// BARRAS E TÉCNICAS (h p b r s x t v ~ / \ ^ ...)
const TAB_LINE = /^\s*([A-Ga-g][#b]?)\s*\|(.*)$/;
const TAB_BODY = /^[-\d|hpbrsxtv~/\\^().*=<>\s]*$/;

// BLOCO MENOR QUE ISSO NÃO É TAB ("E|" SOZINHO PODE SER TEXTO)
const MIN_STRINGS = 2;

// TRAVESSÕES E OUTROS TRAÇOS UNICODE (‐ ‑ ‒ – — ― −). O CORRETOR DE TEXTO
// TROCA "-" POR "—" NO MEIO DA TAB; CADA UM OCUPA O LUGAR DE UM HÍFEN
const DASHES = /[\u2010-\u2015\u2212]/g;

function tabLine(line: string): { label: string; body: string } | null {
  const match = line.replace(DASHES, "-").match(TAB_LINE);

  if (!match || !TAB_BODY.test(match[2]) || !match[2].includes("-")) {
    return null;
  }

  return { label: match[1], body: match[2].trimEnd() };
}

// "Am   G   C/E" É ACORDE; "A vida" E "E" SOZINHO (PODE SER LETRA) NÃO
export function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/).filter(Boolean);

  if (!tokens.length || !tokens.every(isChord)) return false;

  return tokens.length > 1 || tokens[0].length > 1;
}

function tabContent(rows: { label: string; body: string }[]): string {
  const width = Math.max(...rows.map((row) => row.body.length));

  return rows
    .map((row) => `${row.label}|${row.body.padEnd(width, "-")}`)
    .join("\n");
}

// TABS COLADAS UMA LOGO ABAIXO DA OUTRA, SEM LINHA ENTRE ELAS (COMO SAEM AO
// COPIAR BLOCOS DO EDITOR), CHEGAM COMO UMA SEQUÊNCIA SÓ DE CORDAS. QUANDO OS
// RÓTULOS SE REPETEM ("G D A E G D A E"), CADA REPETIÇÃO É UMA TAB. O MENOR
// PERÍODO QUE DIVIDE A SEQUÊNCIA GANHA: "E B G D A E" (MI GRAVE REPETIDO)
// CONTINUA SENDO UMA TAB SÓ
function splitTabRows<T extends { label: string }>(rows: T[]): T[][] {
  for (let size = MIN_STRINGS; size < rows.length; size++) {
    if (rows.length % size) continue;

    const repeats = rows.every(
      (row, index) => index < size || row.label == rows[index - size].label
    );

    if (repeats) {
      return Array.from({ length: rows.length / size }, (_, block) =>
        rows.slice(block * size, (block + 1) * size)
      );
    }
  }

  return [rows];
}

// CARACTERES INVISÍVEIS (ZERO-WIDTH SPACE, BOM...). O CIFRA CLUB PÕE UM NO
// COMEÇO DE CADA LINHA: "\u200BG|---" NÃO PARECERIA TAB
const INVISIBLE = /[\u200B-\u200D\u2060\uFEFF]/g;

// SEM OS INVISÍVEIS E SEM A QUEBRA QUE SOBRA NO FIM AO COPIAR UMA LINHA
export function cleanPaste(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(INVISIBLE, "").replace(/\n$/, "");
}

export function parsePaste(text: string): PastedSong {
  const lines = cleanPaste(text).split("\n");
  const parts: PastedPart[] = [];
  let tuning: string[] | null = null;
  let index = 0;

  while (index < lines.length) {
    const rows = [];

    while (index + rows.length < lines.length) {
      const row = tabLine(lines[index + rows.length]);

      if (!row) break;
      rows.push(row);
    }

    if (rows.length >= MIN_STRINGS) {
      const blocks = splitTabRows(rows);

      for (const block of blocks) {
        parts.push({ type: "tab", content: tabContent(block) });
      }

      tuning ??= blocks[0].map((row) => row.label);
      index += rows.length;
      continue;
    }

    const line = lines[index].trimEnd();

    parts.push(
      isChordLine(line)
        ? { type: "verse", content: line }
        : { type: "textField", content: line }
    );
    index++;
  }

  return { parts: tidyBlankLines(parts), tuning };
}

function isBlank(part: PastedPart | undefined): boolean {
  return part?.type == "textField" && part.content.trim() == "";
}

// LINHAS EM BRANCO: UMA SÓ ENTRE TEXTOS (ESPAÇO ENTRE SEÇÕES), NENHUMA NAS
// PONTAS NEM ENCOSTADA NUMA TAB (A TAB JÁ TEM MARGEM)
function tidyBlankLines(parts: PastedPart[]): PastedPart[] {
  const result: PastedPart[] = [];

  for (const part of parts) {
    const last = result[result.length - 1];

    if (isBlank(part)) {
      if (last && !isBlank(last) && last.type != "tab") result.push(part);
      continue;
    }

    if (part.type == "tab" && isBlank(last)) result.pop();
    result.push(part);
  }

  if (isBlank(result[result.length - 1])) result.pop();

  return result;
}

// MESMA AFINAÇÃO, IGNORANDO CAIXA: "E B G D A E" == "e B G D A E"
export function sameTuning(a: string[], b: string[]): boolean {
  return (
    a.length == b.length &&
    a.every((note, index) => note.toLowerCase() == b[index].toLowerCase())
  );
}

const UKULELE = ["a e c g", "g c e a"];

// BAIXO É AFINADO EM QUARTAS (5 SEMITONS ENTRE CORDAS VIZINHAS). O VIOLÃO
// TEM A TERÇA ENTRE G E B
function allFourths(tuning: string[]): boolean {
  const pitches = tuning.map(notePitch);

  return pitches.every(
    (pitch, index) =>
      index == 0 ||
      (pitch !== null &&
        pitches[index - 1] !== null &&
        (((pitches[index - 1]! - pitch) % 12) + 12) % 12 == 5)
  );
}

// INSTRUMENTO PELAS CORDAS: 4 OU 5 É BAIXO (OU UKULELE, PELAS NOTAS); 6+ É
// VIOLÃO, A MENOS QUE SEJA TUDO EM QUARTAS (BAIXO DE 6: C G D A E B). AS CORDAS
// NÃO DISTINGUEM VIOLÃO DE GUITARRA: QUEM JÁ ESTÁ NA GUITARRA CONTINUA NELA
export function guessInstrument(
  tuning: string[],
  current?: Instrument
): Instrument {
  if (UKULELE.includes(tuning.join(" ").toLowerCase())) return "ukulele";
  if (tuning.length <= 5) return "bass";

  if (allFourths(tuning)) return "bass";

  return current == "electric" ? "electric" : "guitar";
}
