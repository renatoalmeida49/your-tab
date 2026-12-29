import { describe, expect, it } from "vitest";
import type { CipherFields } from "@/types/library";
import type { SongVersion } from "@/types/song";
import {
  parseSongFile,
  parseSongFileContent,
  sameSong,
  songFile,
  songFileName,
  SongFileError,
  type SongFileErrorReason,
} from "./song-file";

const NOW = new Date("2026-10-22T15:00:00Z");

const version: SongVersion = {
  id: "v1",
  name: "",
  instrument: "guitar",
  tuning: ["e", "B", "G", "D", "A", "E"],
  tone: "G",
  parts: [
    { id: "1", type: "verse", info: { chords: "G      D" } },
    { id: "2", type: "textField", info: { text: "Eu procuro um amor" } },
    { id: "3", type: "tab", info: { text: "e|--3--|\nB|--0--|" } },
  ],
};

const bass: SongVersion = {
  ...version,
  id: "v2",
  name: "Show",
  instrument: "bass",
  tuning: ["G", "D", "A", "E"],
};

const song: CipherFields = {
  title: "Segredos",
  artist: "Frejat",
  versions: [version],
};

const both: CipherFields = { ...song, versions: [version, bass] };

function file(overrides: object): string {
  return JSON.stringify({ ...JSON.parse(songFile([song], NOW)), ...overrides });
}

function reason(content: string): SongFileErrorReason | null {
  try {
    parseSongFile(content);
    return null;
  } catch (error) {
    if (error instanceof SongFileError) return error.reason;
    throw error;
  }
}

describe("songFile + parseSongFile", () => {
  it("ida e volta sem perder nada", () => {
    const other = { ...song, title: "Proud Mary", artist: "Creedence" };

    expect(parseSongFile(songFile([both, other], NOW))).toEqual([both, other]);
  });

  it("marca o app, a versão e a data", () => {
    expect(JSON.parse(songFile([song], NOW))).toMatchObject({
      app: "tab-builder",
      version: 2,
      exportedAt: "2026-10-22T15:00:00.000Z",
    });
  });

  it("título, artista e tom ausentes viram vazios; ignora campos extras", () => {
    const { id, instrument, tuning, parts } = version;
    const content = file({
      songs: [
        { versions: [{ id, instrument, tuning, parts, x: 1 }], userId: "y" },
      ],
    });

    expect(parseSongFile(content)).toEqual([
      { title: "", artist: "", versions: [{ ...version, tone: "" }] },
    ]);
  });

  it("lê o formato 1, em que a música tinha uma versão só", () => {
    const { instrument, tuning, tone, parts } = version;
    const content = file({
      version: 1,
      songs: [
        {
          title: "Segredos",
          artist: "Frejat",
          instrument,
          tuning,
          tone,
          parts,
        },
      ],
    });

    expect(parseSongFile(content)).toEqual([song]);
  });
});

describe("parseSongFile: arquivos recusados", () => {
  it("não é JSON, ou é JSON de outra coisa", () => {
    expect(reason("Am G C")).toBe("invalid");
    expect(reason("[]")).toBe("invalid");
    expect(reason(file({ app: "outro-app" }))).toBe("invalid");
  });

  it("feito por uma versão mais nova do app", () => {
    expect(reason(file({ version: 3 }))).toBe("newer");
  });

  it("sem músicas", () => {
    expect(reason(file({ songs: [] }))).toBe("empty");
  });

  it("música com dados fora do formato", () => {
    const broken = [
      { ...song, title: "x".repeat(201) },
      { ...song, versions: [] },
      { ...song, versions: [version, version] },
      ...[
        { id: "" },
        { name: "x".repeat(61) },
        { instrument: "piano" },
        { tuning: [] },
        { tuning: ["E", 5] },
        { parts: [{ id: "1", type: "verse", info: { text: "Am" } }] },
        { parts: [{ id: "", type: "tab", info: { text: "" } }] },
        { parts: [{ id: "1", type: "imagem", info: { text: "" } }] },
      ].map((change) => ({ ...song, versions: [{ ...version, ...change }] })),
    ];

    for (const item of broken) {
      expect(reason(file({ songs: [item] }))).toBe("invalid");
    }
  });
});

describe("arquivo de playlist", () => {
  it("leva o nome e as versões da playlist e os devolve ao ler", () => {
    const content = songFile([both, song], NOW, {
      name: "Luau",
      versions: [1, 0],
    });

    expect(JSON.parse(content).playlist).toBe("Luau");
    expect(parseSongFileContent(content)).toEqual({
      songs: [both, song],
      playlist: "Luau",
      playlistVersions: [1, 0],
    });
  });

  it("sem as versões (formato 1), toca a primeira de cada música", () => {
    expect(
      parseSongFileContent(file({ playlist: "Luau" })).playlistVersions
    ).toEqual([0]);
  });

  it("versão que não existe na música torna o arquivo inválido", () => {
    for (const playlistVersions of [[1], [], ["x"], "0"]) {
      expect(reason(file({ playlist: "Luau", playlistVersions }))).toBe(
        "invalid"
      );
    }
  });

  it("arquivo sem playlist (ou com nome em branco) traz só as músicas", () => {
    expect(parseSongFileContent(songFile([song], NOW))).toEqual({
      songs: [song],
    });
    expect(parseSongFileContent(file({ playlist: "  " }))).toEqual({
      songs: [song],
    });
  });

  it("nome de playlist que não é texto torna o arquivo inválido", () => {
    expect(reason(file({ playlist: 3 }))).toBe("invalid");
    expect(reason(file({ playlist: "x".repeat(201) }))).toBe("invalid");
  });
});

describe("songFileName", () => {
  it("playlist leva o nome dela, sem caracteres inválidos", () => {
    expect(songFileName([song, song], NOW, "Luau")).toBe("Luau.json");
    expect(songFileName([song], NOW, "Luau 2026/11")).toBe("Luau 202611.json");
  });

  it("uma música leva título e artista; várias, a data", () => {
    expect(songFileName([song], NOW)).toBe("Segredos - Frejat.json");
    expect(songFileName([{ ...song, title: "", artist: "" }], NOW)).toBe(
      "tab.json"
    );
    expect(songFileName([song, song], NOW)).toBe("tab-builder-2026-10-22.json");
  });
});

describe("sameSong", () => {
  it("mesmo conteúdo é a mesma música, mesmo com ids de parte diferentes", () => {
    const copy: CipherFields = {
      ...song,
      versions: [
        {
          ...version,
          id: "outro",
          tone: " G ",
          parts: version.parts.map((part, index) => ({
            ...part,
            id: `x${index}`,
          })),
        },
      ],
    };

    expect(sameSong(song, copy)).toBe(true);
  });

  it("qualquer diferença no conteúdo é outra música", () => {
    expect(sameSong(song, { ...song, title: "Segredos 2" })).toBe(false);
    expect(sameSong(song, { ...song, artist: "Barão Vermelho" })).toBe(false);
    expect(sameSong(song, both)).toBe(false);

    const changes: Partial<SongVersion>[] = [
      { name: "Acústico" },
      { instrument: "bass" },
      { tone: "A" },
      { tuning: ["e", "B", "G", "D", "A", "D"] },
      { tuning: ["G", "D", "A", "E"] },
      { parts: version.parts.slice(0, 2) },
      {
        parts: [
          { id: "1", type: "verse", info: { chords: "G      C" } },
          ...version.parts.slice(1),
        ],
      },
      // MESMO TEXTO, OUTRO TIPO DE PARTE
      {
        parts: [
          version.parts[0],
          { id: "2", type: "tab", info: { text: "Eu procuro um amor" } },
          version.parts[2],
        ],
      },
    ];

    for (const change of changes) {
      expect(
        sameSong(song, { ...song, versions: [{ ...version, ...change }] })
      ).toBe(false);
    }
  });
});
