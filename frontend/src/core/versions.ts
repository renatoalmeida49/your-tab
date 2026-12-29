// VERSÕES DE UMA MÚSICA (EX: BAIXO E VIOLÃO): TÍTULO E ARTISTA SÃO COMUNS, O
// RESTO É DE CADA UMA

import { sameFamily } from "@/core/config/tunings";
import type { Instrument, SongVersion, VersionSummary } from "@/types/song";

// O id DA PRIMEIRA VERSÃO DE TODA MÚSICA. A API USA O MESMO PARA AS CIFRAS DE
// ANTES DAS VERSÕES (backend/src/ciphers/doc.ts)
export const FIRST_VERSION = "v1";

// OS MESMOS LIMITES DA API (backend/src/ciphers/schema.ts)
export const MAX_VERSIONS = 10;
export const MAX_VERSION_NAME = 60;

export function firstVersion(): SongVersion {
  return {
    id: FIRST_VERSION,
    name: "",
    instrument: "guitar",
    tuning: [],
    tone: "",
    parts: [],
  };
}

// A VERSÃO ESCOLHIDA. SEM ESCOLHA, OU SE ELA NÃO EXISTE MAIS: A PRIMEIRA
export function versionIndex(versions: { id: string }[], id?: string): number {
  return Math.max(
    0,
    versions.findIndex((version) => version.id == id)
  );
}

export function pickVersion<T extends { id: string }>(
  versions: T[],
  id?: string
): T {
  return versions[versionIndex(versions, id)];
}

// A VERSÃO PARA QUEM TOCA `instrument`. A ESCOLHIDA (id) VALE SE JÁ FOR DELE;
// SENÃO, A PRIMEIRA DELE. SEM VERSÃO PARA ELE: O GUITARRISTA USA A DE VIOLÃO (E
// VICE-VERSA) OU, SE NEM ISSO HOUVER, FICA A ESCOLHIDA
export function instrumentVersionIndex(
  versions: Pick<VersionSummary, "id" | "instrument">[],
  instrument: Instrument | null,
  id?: string
): number {
  const chosen = versionIndex(versions, id);

  if (!instrument) return chosen;

  const matches = [
    (item: Instrument) => item == instrument,
    (item: Instrument) => sameFamily(item, instrument),
  ];

  for (const match of matches) {
    if (match(versions[chosen].instrument)) return chosen;

    const own = versions.findIndex((item) => match(item.instrument));

    if (own >= 0) return own;
  }

  return chosen;
}

// OS INSTRUMENTOS ENTRE OS QUAIS QUEM ABRE O LINK ESCOLHE. VAZIO QUANDO A
// ESCOLHA NÃO MUDARIA NADA: NENHUMA MÚSICA TEM VERSÃO PARA MAIS DE UM
export function instrumentChoices(
  songs: { versions: Pick<VersionSummary, "instrument">[] }[]
): Instrument[] {
  const lists = songs.map(({ versions }) => [
    ...new Set(versions.map(({ instrument }) => instrument)),
  ]);

  return lists.some((list) => list.length > 1)
    ? [...new Set(lists.flat())]
    : [];
}

// O NOME DE CADA ABA: O QUE O USUÁRIO DEU OU O INSTRUMENTO. INSTRUMENTO
// REPETIDO GANHA NÚMERO ("Baixo", "Baixo 2"). translate RECEBE A CHAVE DO i18n
export function versionLabels(
  versions: Pick<VersionSummary, "name" | "instrument">[],
  translate: (key: string) => string
): string[] {
  const seen: Record<string, number> = {};

  return versions.map(({ name, instrument }) => {
    if (name.trim()) return name.trim();

    const label = translate(`components.tuning.${instrument}`);

    seen[instrument] = (seen[instrument] ?? 0) + 1;

    return seen[instrument] > 1 ? `${label} ${seen[instrument]}` : label;
  });
}
