// CURSOR EM ELEMENTOS CONTENTEDITABLE, COMO POSIÇÃO NO TEXTO DO ELEMENTO

export interface SelectionOffsets {
  start: number;
  end: number;
}

function offsetOf(element: Node, node: Node, offset: number): number {
  const range = document.createRange();

  range.selectNodeContents(element);
  range.setEnd(node, offset);

  return range.toString().length;
}

export function getSelectionOffsets(
  element: HTMLElement
): SelectionOffsets | null {
  const selection = window.getSelection();

  if (!selection || !selection.rangeCount) return null;

  const range = selection.getRangeAt(0);

  if (!element.contains(range.startContainer)) return null;

  return {
    start: offsetOf(element, range.startContainer, range.startOffset),
    end: offsetOf(element, range.endContainer, range.endOffset),
  };
}

// A SELEÇÃO COBRE TODO O TEXTO DO ELEMENTO? (VAZIO CONTA COMO TUDO)
export function selectsAll(element: HTMLElement): boolean {
  const offsets = getSelectionOffsets(element);

  if (!offsets) return false;

  const range = document.createRange();
  range.selectNodeContents(element);

  return offsets.start == 0 && offsets.end == range.toString().length;
}

export function setCaret(element: HTMLElement, offset: number): void {
  const range = document.createRange();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let remaining = offset;
  let node: Text | null;

  range.selectNodeContents(element);
  range.collapse(false);

  while ((node = walker.nextNode() as Text | null)) {
    if (remaining <= node.length) {
      range.setStart(node, remaining);
      range.collapse(true);
      break;
    }

    remaining -= node.length;
  }

  const selection = window.getSelection();

  if (!selection) return;

  selection.removeAllRanges();
  selection.addRange(range);
}

export function focusAt(element: HTMLElement, offset: number): void {
  element.focus();
  setCaret(element, offset);
}

// --- LINHAS DE TEXTO (LETRA E ACORDES) ---

// UM "\n" NO FIM SÓ APARECE NA TELA SE HOUVER OUTRO DEPOIS DELE: O ÚLTIMO É
// SÓ DO DOM, NÃO DO TEXTO
export function readText(element: HTMLElement): string {
  return element.innerText.replace(/\n$/, "");
}

export function writeText(
  element: HTMLElement,
  text: string,
  caret?: number
): void {
  element.textContent = text.endsWith("\n") ? `${text}\n` : text;

  if (caret != null) setCaret(element, Math.min(caret, text.length));
}

// A PONTA DA SELEÇÃO QUE ANDA COM Shift+SETAS
export function getFocusOffset(element: HTMLElement): number | null {
  const selection = window.getSelection();

  if (!selection?.focusNode || !element.contains(selection.focusNode)) {
    return null;
  }

  return offsetOf(element, selection.focusNode, selection.focusOffset);
}

// ONDE COMEÇA CADA LINHA COMO APARECE NA TELA: UMA LETRA COMPRIDA QUEBRA EM
// VÁRIAS NO CELULAR, E O Shift+Enter TAMBÉM QUEBRA
export function lineStarts(element: HTMLElement): number[] {
  const text = readText(element);
  const node = element.firstChild;
  const starts = [0];

  // TEXTO EM VÁRIOS NÓS (COMPOSIÇÃO DO TECLADO): SÓ AS QUEBRAS ESCRITAS
  const simple =
    element.childNodes.length == 1 && node?.nodeType == Node.TEXT_NODE;
  const range = document.createRange();
  let top: number | null = null;

  for (let index = 0; index < text.length; index++) {
    if (text[index - 1] == "\n") {
      starts.push(index);
      top = null;
    }

    if (!simple || text[index] == "\n") continue;

    range.setStart(node!, index);
    range.setEnd(node!, index + 1);

    const rect = range.getClientRects()[0];

    if (!rect) continue;
    if (top != null && rect.top > top + rect.height / 2) starts.push(index);
    top = rect.top;
  }

  if (text.endsWith("\n")) starts.push(text.length);

  return starts;
}
