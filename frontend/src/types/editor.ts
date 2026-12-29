// CONTRATO ENTRE O EDITOR (Home) E CADA PARTE DA MÚSICA (Tab, Verse, TextField)

import type { TextRange } from "@/core/writing";

export type Direction = "up" | "down";

// "FIM DA LINHA": OS focusAt LIMITAM A COLUNA AO TAMANHO DO TEXTO
export const LINE_END = Number.MAX_SAFE_INTEGER;

export interface MoveCursorPayload {
  direction: Direction;
  index: number;
  column: number;
}

export interface NewTextFieldPayload {
  index: number;
}

// Backspace NO COMEÇO DA LINHA ("backward") OU Delete NO FIM ("forward"):
// O Home JUNTA COM A VIZINHA OU, SE A LINHA ESTÁ VAZIA, REMOVE
export interface JoinPayload {
  direction: "backward" | "forward";
  index: number;
}

// Shift+↑/↓ SAINDO DA LINHA: A SELEÇÃO DE TEXTO VIRA SELEÇÃO DE BLOCOS
export interface SelectLinesPayload {
  direction: Direction;
  index: number;
}

export interface PasteLinesPayload extends TextRange {
  lines: string[];
}

export interface FocusTarget {
  direction: Direction;
  // COLUNA NA PRIMEIRA (down) OU NA ÚLTIMA (up) LINHA DA PARTE
  column: number;
  // POSIÇÃO EXATA NO TEXTO: VALE MAIS QUE A COLUNA
  offset?: number;
}

// TODA PARTE SABE RECEBER O CURSOR VINDO DA PARTE DE CIMA OU DE BAIXO
export interface FocusablePart {
  focusAt(target: FocusTarget): void;
  // null: O CURSOR NÃO ESTÁ NELA
  caretOffset(): number | null;
}

// emits TIPADOS: O PAYLOAD É CONFERIDO NO $emit E NO HANDLER DO Home
export const cursorEmits = {
  moveCursor: (payload: MoveCursorPayload) => payload.index >= 0,
  selectLines: (payload: SelectLinesPayload) => payload.index >= 0,
};

export const lineEmits = {
  ...cursorEmits,
  split: (payload: TextRange) => payload.index >= 0,
  join: (payload: JoinPayload) => payload.index >= 0,
  pasteLines: (payload: PasteLinesPayload) => payload.index >= 0,
};

export const tabEmits = {
  ...cursorEmits,
  newTextField: (payload: NewTextFieldPayload) => payload.index >= 0,
};
