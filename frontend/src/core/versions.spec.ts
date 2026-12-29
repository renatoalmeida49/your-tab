import { describe, expect, it } from "vitest";
import {
  instrumentChoices,
  instrumentVersionIndex,
  pickVersion,
  versionLabels,
} from "./versions";

const NAMES: Record<string, string> = {
  "components.tuning.guitar": "Violão",
  "components.tuning.bass": "Baixo",
};
const translate = (key: string) => NAMES[key];

describe("versionLabels", () => {
  it("usa o instrumento, com número quando repete", () => {
    expect(
      versionLabels(
        [
          { name: "", instrument: "bass" },
          { name: "", instrument: "guitar" },
          { name: " ", instrument: "bass" },
        ],
        translate
      )
    ).toEqual(["Baixo", "Violão", "Baixo 2"]);
  });

  it("o nome dado pelo usuário vale mais e não conta na numeração", () => {
    expect(
      versionLabels(
        [
          { name: "Acústico", instrument: "guitar" },
          { name: "", instrument: "guitar" },
        ],
        translate
      )
    ).toEqual(["Acústico", "Violão"]);
  });
});

describe("pickVersion", () => {
  const versions = [{ id: "a" }, { id: "b" }];

  it("devolve a escolhida", () => {
    expect(pickVersion(versions, "b").id).toBe("b");
  });

  it("sem escolha, ou com versão que não existe mais, é a primeira", () => {
    expect(pickVersion(versions).id).toBe("a");
    expect(pickVersion(versions, "x").id).toBe("a");
  });
});

describe("instrumentVersionIndex", () => {
  const versions = [
    { id: "a", instrument: "bass" as const },
    { id: "b", instrument: "guitar" as const },
    { id: "c", instrument: "guitar" as const },
  ];

  it("vai para a primeira versão do instrumento", () => {
    expect(instrumentVersionIndex(versions, "guitar", "a")).toBe(1);
  });

  it("mantém a escolhida se ela já é do instrumento", () => {
    expect(instrumentVersionIndex(versions, "guitar", "c")).toBe(2);
  });

  it("guitarra usa a de violão quando não há a dela", () => {
    expect(instrumentVersionIndex(versions, "electric", "a")).toBe(1);
    expect(instrumentVersionIndex(versions, "electric", "c")).toBe(2);
    expect(
      instrumentVersionIndex(
        [...versions, { id: "d", instrument: "electric" }],
        "electric",
        "b"
      )
    ).toBe(3);
  });

  it("sem instrumento, ou sem versão para ele, é a escolhida", () => {
    expect(instrumentVersionIndex(versions, null, "b")).toBe(1);
    expect(instrumentVersionIndex(versions, "ukulele", "b")).toBe(1);
  });
});

describe("instrumentChoices", () => {
  const bass = { instrument: "bass" as const };
  const guitar = { instrument: "guitar" as const };

  it("lista cada instrumento uma vez", () => {
    expect(
      instrumentChoices([
        { versions: [bass, guitar, guitar] },
        { versions: [bass] },
      ])
    ).toEqual(["bass", "guitar"]);
  });

  it("vazio se nenhuma música tem versão para mais de um", () => {
    expect(
      instrumentChoices([{ versions: [bass] }, { versions: [guitar, guitar] }])
    ).toEqual([]);
  });
});
