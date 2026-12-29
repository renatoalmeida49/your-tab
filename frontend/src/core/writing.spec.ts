import { describe, expect, it } from "vitest";
import type { Part } from "@/types/song";
import { partText } from "./blocks";
import {
  changedAt,
  convertPart,
  duplicateParts,
  joinWithPrevious,
  nextLine,
  pasteLines,
  shiftParts,
  splitChords,
  splitPart,
} from "./writing";

// "~" MARCA UMA LINHA DE ACORDES, "|" UMA TAB E O RESTO É LETRA
function song(...lines: string[]): Part[] {
  return lines.map((line, index): Part => {
    const id = `p${index}`;

    if (line[0] == "~") {
      return { id, type: "verse", info: { chords: line.slice(1) } };
    }

    if (line[0] == "|") {
      return { id, type: "tab", info: { text: line.slice(1) } };
    }

    return { id, type: "textField", info: { text: line } };
  });
}

function show(parts: Part[] | undefined): string[] {
  return (parts ?? []).map(
    (part) =>
      ({ verse: "~", tab: "|", textField: "" })[part.type] + partText(part)
  );
}

function split(lines: string[], index: number, start: number, end = start) {
  const { parts, caret } = splitPart(song(...lines), { index, start, end });

  return {
    lines: show(parts),
    caret: [parts.findIndex((part) => part.id == caret.id), caret.offset],
  };
}

describe("splitPart (Enter)", () => {
  it("divide a letra no cursor", () => {
    expect(split(["quebrar"], 0, 4)).toEqual({
      lines: ["queb", "rar"],
      caret: [1, 0],
    });
  });

  it("com texto selecionado, apaga o trecho", () => {
    expect(split(["quebrar"], 0, 2, 5).lines).toEqual(["qu", "ar"]);
  });

  it("no fim ou em linha vazia, cria uma abaixo", () => {
    expect(split(["a", "b"], 0, 1)).toEqual({
      lines: ["a", "", "b"],
      caret: [1, 0],
    });
    expect(split([""], 0, 0)).toEqual({ lines: ["", ""], caret: [1, 0] });
  });

  it("no começo, abre uma acima, sem separar os acordes da letra", () => {
    expect(split(["a"], 0, 0)).toEqual({ lines: ["", "a"], caret: [1, 0] });
    expect(split(["~C", "a"], 1, 0)).toEqual({
      lines: ["", "~C", "a"],
      caret: [2, 0],
    });
  });

  it("os acordes em cima da letra se dividem na mesma coluna", () => {
    expect(split(["~C     G  Am", "Olha que coisa"], 1, 5)).toEqual({
      lines: ["~C", "Olha ", "~ G  Am", "que coisa"],
      caret: [3, 0],
    });
  });

  it("lado sem acordes fica só com a letra", () => {
    expect(split(["~C", "Olha que"], 1, 5).lines).toEqual([
      "~C",
      "Olha ",
      "que",
    ]);
    expect(split(["~       G", "Olha que"], 1, 5).lines).toEqual([
      "Olha ",
      "~  G",
      "que",
    ]);
  });

  it("nos acordes, divide junto com a letra de baixo", () => {
    expect(split(["~C    G", "Olha que"], 0, 5)).toEqual({
      lines: ["~C", "Olha ", "~G", "que"],
      caret: [2, 0],
    });
  });

  it("no fim dos acordes, cria a linha da letra", () => {
    expect(split(["~C  G"], 0, 4)).toEqual({
      lines: ["~C  G", ""],
      caret: [1, 0],
    });
  });

  it("depois de um Shift+Enter, os acordes ficam na primeira linha", () => {
    expect(split(["~C  G", "um\ndois"], 1, 5).lines).toEqual([
      "~C  G",
      "um\ndo",
      "is",
    ]);
  });
});

describe("splitChords", () => {
  it("não corta um acorde no meio", () => {
    expect(splitChords("Am7  G", 1)).toEqual(["Am7", "    G"]);
  });
});

describe("joinWithPrevious (Backspace no começo)", () => {
  function join(lines: string[], index: number) {
    const joined = joinWithPrevious(song(...lines), index);

    return joined && { lines: show(joined.parts), offset: joined.caret.offset };
  }

  it("junta dois textos", () => {
    expect(join(["abc", "def"], 1)).toEqual({ lines: ["abcdef"], offset: 3 });
  });

  it("desfaz a divisão de uma letra com acordes", () => {
    expect(join(["~C", "Olha ", "~ G  Am", "que coisa"], 3)).toEqual({
      lines: ["~C     G  Am", "Olha que coisa"],
      offset: 5,
    });
  });

  it("só a de baixo tem acordes: eles continuam na sílaba", () => {
    expect(join(["Olha ", "~  G", "que"], 2)?.lines).toEqual([
      "~       G",
      "Olha que",
    ]);
  });

  it("acordes de cima mais compridos que a letra não se misturam", () => {
    expect(join(["~C    G", "Oi", "~Am", "tchau"], 3)?.lines).toEqual([
      "~C    G Am",
      "Oi     tchau",
    ]);
  });

  it("acordes de cima só um pouco maiores aproveitam o espaço de baixo", () => {
    expect(join(["~C G", "Oi", "~   Am", "tchau"], 3)?.lines).toEqual([
      "~C G  Am",
      "Oitchau",
    ]);
  });

  it("sem texto acima para receber, não junta", () => {
    expect(join(["|e|--", "a"], 1)).toBeNull();
    expect(join(["~C", "a"], 1)).toBeNull();
    expect(join(["a"], 0)).toBeNull();
  });

  it("nextLine pula os acordes da linha de baixo", () => {
    expect(nextLine(song("a", "~C", "b"), 0)).toBe(2);
    expect(nextLine(song("a", "b"), 0)).toBe(1);
  });
});

describe("pasteLines", () => {
  it("entra no cursor e o resto do texto vai para a última linha", () => {
    const edited = pasteLines(
      song("começo fim"),
      { index: 0, start: 7, end: 7 },
      ["um", "dois", "três "]
    );

    expect(show(edited?.parts)).toEqual(["começo um", "dois", "três fim"]);
    expect(edited?.caret).toEqual({ id: edited?.parts[2].id, offset: 5 });
  });
});

describe("blocos", () => {
  it("texto vira acordes e volta, com o mesmo id", () => {
    const [text] = song("Am  G");

    expect(convertPart(text)).toMatchObject({ id: "p0", type: "verse" });
    expect(convertPart(convertPart(text))).toEqual(text);
  });

  it("duplica abaixo do último, com ids novos", () => {
    const { parts, ids } = duplicateParts(song("a", "b", "c"), ["p0", "p1"]);

    expect(show(parts)).toEqual(["a", "b", "a", "b", "c"]);
    expect(parts.slice(2, 4).map((part) => part.id)).toEqual(ids);
  });

  it("move o grupo e para nas pontas", () => {
    const parts = song("a", "b", "c");

    expect(show(shiftParts(parts, ["p0", "p1"], 1)!)).toEqual(["c", "a", "b"]);
    expect(show(shiftParts(parts, ["p2"], -1)!)).toEqual(["a", "c", "b"]);
    expect(shiftParts(parts, ["p1", "p2"], 1)).toBeNull();
    expect(shiftParts(parts, ["p0"], -1)).toBeNull();
  });
});

describe("changedAt (cursor depois de desfazer)", () => {
  it("fim do que voltou", () => {
    const [before] = song("abc");
    const after = { ...before, info: { text: "abXYc" } } as Part;

    expect(changedAt([before], [after])).toEqual({ id: "p0", offset: 4 });
  });

  it("linha dividida que voltou a ser uma: na emenda", () => {
    const after = song("quebrar");
    const { parts } = splitPart(after, { index: 0, start: 4, end: 4 });

    expect(changedAt(parts, after)).toEqual({ id: "p0", offset: 4 });
  });

  it("linha que voltou, que saiu e nada mudou", () => {
    const [a, b] = song("a", "bb");

    expect(changedAt([a], [a, b])).toEqual({ id: "p1", offset: 2 });
    expect(changedAt([a, b], [a])).toEqual({ id: "p0", offset: 1 });
    expect(changedAt([a, b], [a, b])).toBeNull();
    expect(changedAt([a], [])).toBeNull();
  });
});
