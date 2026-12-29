import type { CipherDoc } from "../db.js";
import type { VersionFields } from "./schema.js";

// CIFRA DE ANTES DAS VERSÕES: OS CAMPOS DELA VIRAM A ÚNICA VERSÃO. O id É O
// MESMO QUE O FRONTEND USA PARA A PRIMEIRA VERSÃO DE UMA MÚSICA
const FIRST_VERSION = "v1";

// NOMES DOS CAMPOS ANTIGOS, PARA TIRAR DO DOCUMENTO QUANDO ELE FOR SALVO
export const LEGACY_FIELDS = {
  instrument: "",
  tuning: "",
  tone: "",
  parts: "",
} as const;

// ÚNICO LUGAR QUE CONHECE OS DOIS FORMATOS
export function versionsOf(cipher: CipherDoc): VersionFields[] {
  if (cipher.versions) return cipher.versions;

  return [
    {
      id: FIRST_VERSION,
      name: "",
      instrument: cipher.instrument ?? "guitar",
      tuning: cipher.tuning ?? [],
      tone: cipher.tone ?? "",
      parts: cipher.parts ?? [],
    },
  ];
}

// CAMPO A CAMPO: TAMBÉM É O QUE O LINK PÚBLICO MOSTRA, ENTÃO NADA DO DONO
// (EX: userId) PODE PASSAR
export function toCipher(cipher: CipherDoc) {
  return {
    id: cipher._id.toHexString(),
    title: cipher.title,
    artist: cipher.artist,
    versions: versionsOf(cipher),
    createdAt: cipher.createdAt,
    updatedAt: cipher.updatedAt,
  };
}

// ITEM DA LISTA DO ACERVO: SEM O CONTEÚDO DAS VERSÕES
export function toCipherSummary(cipher: CipherDoc) {
  return {
    id: cipher._id.toHexString(),
    title: cipher.title,
    artist: cipher.artist,
    versions: versionsOf(cipher).map(({ id, name, instrument, tone }) => ({
      id,
      name,
      instrument,
      tone,
    })),
    updatedAt: cipher.updatedAt,
  };
}
