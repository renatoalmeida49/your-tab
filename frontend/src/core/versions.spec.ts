import { describe, expect, it } from "vitest";
import { pickVersion, versionLabels } from "./versions";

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
