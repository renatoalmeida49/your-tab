// VERSÕES DE UMA MÚSICA (EX: BAIXO E VIOLÃO): TÍTULO E ARTISTA SÃO COMUNS, O
// RESTO É DE CADA UMA

import type { SongVersion, VersionSummary } from "@/types/song";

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
