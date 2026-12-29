// ESCREVER COMO NO NOTION: DIVIDIR, JUNTAR E COLAR LINHAS. UMA LETRA COM
// ACORDES EM CIMA ANDA COM ELES: OS DOIS SE DIVIDEM E SE JUNTAM NA MESMA COLUNA

import type { Part, TextPart, VersePart } from "@/types/song";
import { partText } from "./blocks";
import { createId } from "./ids";

// ONDE O CURSOR FICA DEPOIS DA MUDANÇA (offset: POSIÇÃO NO TEXTO DA PARTE)
export interface CaretTarget {
  id: string;
  offset: number;
}

export interface Edited {
  parts: Part[];
  caret: CaretTarget;
}

// O TRECHO DO TEXTO SELECIONADO NA PARTE index (start == end: SÓ O CURSOR)
export interface TextRange {
  index: number;
  start: number;
  end: number;
}

export function textPart(text = ""): TextPart {
  return { id: createId(), type: "textField", info: { text } };
}

function versePart(chords: string): VersePart {
  return { id: createId(), type: "verse", info: { chords } };
}

function withText(part: TextPart, text: string): TextPart {
  return { ...part, info: { text } };
}

function withChords(part: VersePart, chords: string): VersePart {
  return { ...part, info: { chords } };
}

function splice(parts: Part[], index: number, count: number, ...added: Part[]) {
  return [...parts.slice(0, index), ...added, ...parts.slice(index + count)];
}

// O ACORDE EM CIMA DO CORTE FICA INTEIRO À ESQUERDA; NO LUGAR DELE VÃO
// ESPAÇOS, PARA OS DA DIREITA CONTINUAREM SOBRE A MESMA SÍLABA
export function splitChords(chords: string, column: number): [string, string] {
  let cut = column;

  if (column > 0 && /\S/.test(chords[column - 1] ?? "")) {
    while (/\S/.test(chords[cut] ?? "")) cut++;
  }

  return [
    chords.slice(0, cut).trimEnd(),
    (" ".repeat(cut - column) + chords.slice(cut)).trimEnd(),
  ];
}

// OS ACORDES E A LETRA DE BAIXO CORTADOS NA MESMA COLUNA. LADO SEM ACORDE FICA
// SÓ COM A LETRA
function splitPair(
  parts: Part[],
  verse: VersePart,
  lyric: TextPart,
  start: number,
  end: number
): { parts: Part[]; verse?: VersePart; lyric: TextPart } {
  const [left, right] = splitChords(verse.info.chords, end);
  const newVerse = right ? versePart(right) : undefined;
  const newLyric = textPart(lyric.info.text.slice(end));

  return {
    parts: splice(
      parts,
      parts.indexOf(verse),
      2,
      ...(left || !right ? [withChords(verse, left)] : []),
      withText(lyric, lyric.info.text.slice(0, start)),
      ...(newVerse ? [newVerse] : []),
      newLyric
    ),
    verse: newVerse,
    lyric: newLyric,
  };
}

// Enter. NO COMEÇO, ABRE UMA LINHA ACIMA; NO FIM, ABAIXO; NO MEIO, DIVIDE
export function splitPart(
  parts: Part[],
  { index, start, end }: TextRange
): Edited {
  const part = parts[index];
  const text = partText(part);
  const before = text.slice(0, start);
  const after = text.slice(end);

  if (part.type == "textField") {
    const above = parts[index - 1];

    if (!before && after) {
      const kept = withText(part, after);

      // A LINHA EM BRANCO NÃO SEPARA OS ACORDES DA LETRA DELES
      return {
        parts:
          above?.type == "verse"
            ? splice(parts, index - 1, 2, textPart(), above, kept)
            : splice(parts, index, 1, textPart(), kept),
        caret: { id: part.id, offset: 0 },
      };
    }

    // OS ACORDES SÃO DA PRIMEIRA LINHA: DEPOIS DE UM Shift+Enter, FICAM NELA
    const firstLine = !text.slice(0, end).includes("\n");

    if (after && firstLine && above?.type == "verse") {
      const split = splitPair(parts, above, part, start, end);

      return { parts: split.parts, caret: { id: split.lyric.id, offset: 0 } };
    }

    const created = textPart(after);

    return {
      parts: splice(parts, index, 1, withText(part, before), created),
      caret: { id: created.id, offset: 0 },
    };
  }

  if (part.type == "verse") {
    if (!before.trim() && after.trim()) {
      return {
        parts: splice(
          parts,
          index,
          1,
          textPart(),
          withChords(part, before + after)
        ),
        caret: { id: part.id, offset: start },
      };
    }

    if (after.trim()) {
      const below = parts[index + 1];
      const kept = withChords(part, before + after);
      const updated = splice(parts, index, 1, kept);

      if (below?.type == "textField" && below.info.text.length > start) {
        const split = splitPair(updated, kept, below, start, start);

        return {
          parts: split.parts,
          caret: { id: (split.verse ?? split.lyric).id, offset: 0 },
        };
      }

      const [left, right] = splitChords(kept.info.chords, start);
      const created = right ? versePart(right) : textPart();

      return {
        parts: splice(parts, index, 1, withChords(part, left), created),
        caret: { id: created.id, offset: 0 },
      };
    }

    const created = textPart();

    return {
      parts: splice(
        parts,
        index,
        1,
        withChords(part, before.trimEnd()),
        created
      ),
      caret: { id: created.id, offset: 0 },
    };
  }

  const created = textPart();

  return {
    parts: splice(parts, index + 1, 0, created),
    caret: { id: created.id, offset: 0 },
  };
}

// JUNTA A LETRA DE index COM A LINHA DE CIMA, PULANDO OS ACORDES DELA, QUE VÃO
// PARA A LINHA DE ACORDES DE CIMA. null: ACIMA NÃO HÁ TEXTO PARA RECEBER
export function joinWithPrevious(parts: Part[], index: number): Edited | null {
  const lower = parts[index];
  const between = parts[index - 1];
  const verse = between?.type == "verse" ? between : null;
  const upperIndex = verse ? index - 2 : index - 1;
  const upper = parts[upperIndex];

  if (lower?.type != "textField" || upper?.type != "textField") return null;

  const top = upper.info.text;

  // COM Shift+Enter EM CIMA NÃO HÁ COLUNA PARA OS ACORDES
  if (verse && top.includes("\n")) return null;

  if (!verse) {
    return {
      parts: splice(
        parts,
        upperIndex,
        2,
        withText(upper, top + lower.info.text)
      ),
      caret: { id: upper.id, offset: top.length },
    };
  }

  const above = parts[upperIndex - 1];
  const target = above?.type == "verse" ? above : null;
  const left = target?.info.chords.trimEnd() ?? "";
  const right = verse.info.chords;
  const indent = right.length - right.trimStart().length;
  // ACORDES DE CIMA MAIS COMPRIDOS QUE A LETRA: ELA GANHA ESPAÇOS, PARA OS DE
  // BAIXO NÃO CAÍREM EM CIMA DELES
  const missing =
    left && right.trim() ? left.length + 1 - (top.length + indent) : 0;
  const padded = top + " ".repeat(Math.max(missing, 0));
  const merged = right.trim()
    ? left + (" ".repeat(padded.length) + right).slice(left.length)
    : left;
  const start = target ? upperIndex - 1 : upperIndex;

  return {
    parts: splice(
      parts,
      start,
      index - start + 1,
      withChords(target ?? verse, merged),
      withText(upper, padded + lower.info.text)
    ),
    caret: { id: upper.id, offset: padded.length },
  };
}

// A LINHA DE TEXTO QUE O Delete, NO FIM DE index, TRAZ PARA CIMA
export function nextLine(parts: Part[], index: number): number {
  return parts[index + 1]?.type == "verse" ? index + 2 : index + 1;
}

// VÁRIAS LINHAS COLADAS NO CURSOR: A PRIMEIRA CONTINUA O TEXTO DE ANTES, E O
// DE DEPOIS CONTINUA A ÚLTIMA
export function pasteLines(
  parts: Part[],
  { index, start, end }: TextRange,
  lines: string[]
): Edited | null {
  const part = parts[index];

  if (part?.type != "textField" || lines.length < 2) return null;

  const { text } = part.info;
  const last = lines[lines.length - 1];
  const created = lines.slice(1).map((line) => textPart(line));

  created[created.length - 1].info.text = last + text.slice(end);

  return {
    parts: splice(
      parts,
      index,
      1,
      withText(part, text.slice(0, start) + lines[0]),
      ...created
    ),
    caret: { id: created[created.length - 1].id, offset: last.length },
  };
}

// TEXTO ↔ ACORDES, NO MESMO LUGAR
export function convertPart(part: Part): Part {
  if (part.type == "verse") {
    return {
      id: part.id,
      type: "textField",
      info: { text: part.info.chords },
    };
  }

  if (part.type == "textField") {
    return {
      id: part.id,
      type: "verse",
      info: { chords: part.info.text.replace(/\n/g, " ") },
    };
  }

  return part;
}

export function duplicateParts(
  parts: Part[],
  ids: string[]
): { parts: Part[]; ids: string[] } {
  const copies = parts
    .filter((part) => ids.includes(part.id))
    .map(
      (part) => ({ ...part, id: createId(), info: { ...part.info } }) as Part
    );
  const last = Math.max(
    ...ids.map((id) => parts.findIndex((part) => part.id == id))
  );

  return {
    parts: splice(parts, last + 1, 0, ...copies),
    ids: copies.map((part) => part.id),
  };
}

// AS PARTES (SEGUIDAS) DE ids UM LUGAR ACIMA (-1) OU ABAIXO (1). null: PONTA
export function shiftParts(
  parts: Part[],
  ids: string[],
  step: -1 | 1
): Part[] | null {
  const group = parts.filter((part) => ids.includes(part.id));
  const rest = parts.filter((part) => !ids.includes(part.id));
  const target = parts.findIndex((part) => ids.includes(part.id)) + step;

  if (!group.length || target < 0 || target > rest.length) return null;

  return splice(rest, target, 0, ...group);
}

// ONDE O CURSOR VAI DEPOIS DE DESFAZER OU REFAZER: NO QUE MUDOU
export function changedAt(before: Part[], after: Part[]): CaretTarget | null {
  const length = Math.max(before.length, after.length);

  for (let index = 0; index < length; index++) {
    const old = before[index];
    const now = after[index];

    if (old && now && old.id == now.id) {
      const [from, to] = [partText(old), partText(now)];

      if (from == to && old.type == now.type) continue;

      const limit = Math.min(from.length, to.length);
      let prefix = 0;
      let suffix = 0;

      while (prefix < limit && from[prefix] == to[prefix]) prefix++;
      while (
        suffix < limit - prefix &&
        from.at(-1 - suffix) == to.at(-1 - suffix)
      )
        suffix++;

      // LINHAS QUE VOLTARAM A SER UMA: O CURSOR FICA NA EMENDA
      return {
        id: now.id,
        offset: before.length > after.length ? prefix : to.length - suffix,
      };
    }

    if (now && !before.some((part) => part.id == now.id)) {
      return { id: now.id, offset: partText(now).length };
    }

    const neighbor = after[index - 1] ?? after[0];

    return neighbor
      ? { id: neighbor.id, offset: index ? partText(neighbor).length : 0 }
      : null;
  }

  return null;
}
