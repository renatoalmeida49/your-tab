// ARQUIVO DE MÚSICA (.json): LEVA MÚSICAS DE UM LUGAR PARA OUTRO (EX: DO
// ACERVO LOCAL PARA O DE PRODUÇÃO). MESMO FORMATO QUE A API GUARDA

import type { CipherFields } from "@/types/library";
import type { Instrument, Part, SongVersion } from "@/types/song";
import { pdfFileName } from "./pdf";
import { FIRST_VERSION, MAX_VERSION_NAME, MAX_VERSIONS } from "./versions";

const APP = "tab-builder";
// 1: UMA VERSÃO POR MÚSICA, COM OS CAMPOS DIRETO NELA. 2: versions
const VERSION = 2;

// OS MESMOS LIMITES DA API (backend/src/ciphers/schema.ts): O QUE O ARQUIVO
// ACEITA, O "SALVAR" TAMBÉM ACEITA
const MAX_TEXT = 200;
const MAX_TONE = 10;
const MAX_LABEL = 4;
const MAX_STRINGS = 12;
const MAX_PARTS = 1000;
const MAX_ID = 64;
const INSTRUMENTS: Instrument[] = ["guitar", "electric", "bass", "ukulele"];

export interface SongFile {
  app: typeof APP;
  version: number;
  exportedAt: string;
  songs: CipherFields[];
  // VEIO DE UMA PLAYLIST: AO IMPORTAR, ELA É RECRIADA COM ESTE NOME
  playlist?: string;
  // A VERSÃO QUE A PLAYLIST TOCA DE CADA MÚSICA DE songs, PELA POSIÇÃO
  playlistVersions?: number[];
}

export interface FilePlaylist {
  name: string;
  versions: number[];
}

// O QUE SE LÊ DE UM ARQUIVO
export interface SongFileContent {
  songs: CipherFields[];
  playlist?: string;
  playlistVersions?: number[];
}

// reason É O FIM DA CHAVE DO i18n: components.songFile.errors.<reason>
export type SongFileErrorReason = "invalid" | "newer" | "empty";

export class SongFileError extends Error {
  constructor(public reason: SongFileErrorReason) {
    super(`Arquivo de música: ${reason}`);
  }
}

export function songFile(
  songs: CipherFields[],
  now = new Date(),
  playlist?: FilePlaylist
): string {
  const file: SongFile = {
    app: APP,
    version: VERSION,
    exportedAt: now.toISOString(),
    songs,
    ...(playlist && {
      playlist: playlist.name,
      playlistVersions: playlist.versions,
    }),
  };

  return JSON.stringify(file, null, 2);
}

// PLAYLIST: "Luau.json". UMA MÚSICA: "Título - Artista.json". VÁRIAS:
// "tab-builder-2026-10-22.json"
export function songFileName(
  songs: CipherFields[],
  now = new Date(),
  playlist?: string
): string {
  if (playlist) return `${pdfFileName(playlist, "")}.json`;

  if (songs.length == 1) {
    return `${pdfFileName(songs[0].title, songs[0].artist)}.json`;
  }

  return `${APP}-${now.toISOString().slice(0, 10)}.json`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value == "object" && value != null && !Array.isArray(value);
}

function text(value: unknown, max: number): string {
  if (value == null) return "";
  if (typeof value != "string") throw new SongFileError("invalid");

  const trimmed = value.trim();

  if (trimmed.length > max) throw new SongFileError("invalid");

  return trimmed;
}

function part(value: unknown): Part {
  if (!isObject(value) || !isObject(value.info)) {
    throw new SongFileError("invalid");
  }

  const { id, type, info } = value;

  if (typeof id != "string" || !id) throw new SongFileError("invalid");

  if (type == "verse" && typeof info.chords == "string") {
    return { id, type: "verse", info: { chords: info.chords } };
  }

  if (type == "tab" && typeof info.text == "string") {
    return { id, type: "tab", info: { text: info.text } };
  }

  if (type == "textField" && typeof info.text == "string") {
    return { id, type: "textField", info: { text: info.text } };
  }

  throw new SongFileError("invalid");
}

function version(value: unknown): SongVersion {
  if (!isObject(value)) throw new SongFileError("invalid");

  const { id, instrument, tuning, parts } = value;

  if (typeof id != "string" || !id || id.length > MAX_ID) {
    throw new SongFileError("invalid");
  }

  if (!INSTRUMENTS.includes(instrument as Instrument)) {
    throw new SongFileError("invalid");
  }

  const validTuning =
    Array.isArray(tuning) &&
    tuning.length >= 1 &&
    tuning.length <= MAX_STRINGS &&
    tuning.every((note) => typeof note == "string" && note.length <= MAX_LABEL);

  if (!validTuning || !Array.isArray(parts) || parts.length > MAX_PARTS) {
    throw new SongFileError("invalid");
  }

  return {
    id,
    name: text(value.name, MAX_VERSION_NAME),
    instrument: instrument as Instrument,
    tuning: tuning as string[],
    tone: text(value.tone, MAX_TONE),
    parts: parts.map(part),
  };
}

function song(value: unknown): CipherFields {
  if (!isObject(value)) throw new SongFileError("invalid");

  // FORMATO 1: A PRÓPRIA MÚSICA É A ÚNICA VERSÃO
  const list = value.versions ?? [{ ...value, id: FIRST_VERSION, name: "" }];

  if (!Array.isArray(list) || !list.length || list.length > MAX_VERSIONS) {
    throw new SongFileError("invalid");
  }

  const versions = list.map(version);

  if (new Set(versions.map(({ id }) => id)).size != versions.length) {
    throw new SongFileError("invalid");
  }

  return {
    title: text(value.title, MAX_TEXT),
    artist: text(value.artist, MAX_TEXT),
    versions,
  };
}

// UMA POSIÇÃO VÁLIDA POR MÚSICA. AUSENTE: A PRIMEIRA VERSÃO DE TODAS
function choices(value: unknown, songs: CipherFields[]): number[] {
  if (value === undefined) return songs.map(() => 0);

  const valid =
    Array.isArray(value) &&
    value.length == songs.length &&
    value.every(
      (item, index) => Number.isInteger(item) && songs[index].versions[item]
    );

  if (!valid) throw new SongFileError("invalid");

  return value;
}

// CONFERE TUDO ANTES DE USAR: O ARQUIVO PODE TER SIDO EDITADO À MÃO
export function parseSongFileContent(content: string): SongFileContent {
  let file: unknown;

  try {
    file = JSON.parse(content);
  } catch {
    throw new SongFileError("invalid");
  }

  if (!isObject(file) || file.app != APP || typeof file.version != "number") {
    throw new SongFileError("invalid");
  }

  if (file.version > VERSION) throw new SongFileError("newer");
  if (!Array.isArray(file.songs)) throw new SongFileError("invalid");
  if (!file.songs.length) throw new SongFileError("empty");

  const songs = file.songs.map(song);
  const playlist = text(file.playlist, MAX_TEXT);

  return playlist
    ? {
        songs,
        playlist,
        playlistVersions: choices(file.playlistVersions, songs),
      }
    : { songs };
}

export function parseSongFile(content: string): CipherFields[] {
  return parseSongFileContent(content).songs;
}

// O CONTEÚDO DE UMA PARTE, SEM O id (QUE NÃO MUDA O QUE APARECE NA TELA)
function partContent(part: Part): string {
  return JSON.stringify([
    part.type,
    part.type == "verse" ? part.info.chords : part.info.text,
  ]);
}

function sameVersion(a: SongVersion, b: SongVersion): boolean {
  return (
    a.name.trim() == b.name.trim() &&
    a.instrument == b.instrument &&
    a.tone.trim() == b.tone.trim() &&
    a.tuning.length == b.tuning.length &&
    a.tuning.every((note, index) => note == b.tuning[index]) &&
    a.parts.length == b.parts.length &&
    a.parts.every(
      (part, index) => partContent(part) == partContent(b.parts[index])
    )
  );
}

// MESMA MÚSICA, CARACTERE POR CARACTERE: IMPORTAR UM ARQUIVO COM ELA REUSA A
// CIFRA QUE JÁ ESTÁ NO ACERVO EM VEZ DE CRIAR UMA CÓPIA. QUALQUER DIFERENÇA
// (EX: EDITADA DEPOIS DE EXPORTAR, OU COM MAIS UMA VERSÃO) CONTA COMO OUTRA MÚSICA: NADA SE PERDE
export function sameSong(a: CipherFields, b: CipherFields): boolean {
  return (
    a.title.trim() == b.title.trim() &&
    a.artist.trim() == b.artist.trim() &&
    a.versions.length == b.versions.length &&
    a.versions.every((version, index) =>
      sameVersion(version, b.versions[index])
    )
  );
}

// CHAVE DO i18n DO AVISO DE ERRO AO LER UM ARQUIVO
export function songFileMessage(error: unknown): string {
  return error instanceof SongFileError
    ? `components.songFile.errors.${error.reason}`
    : "components.songFile.errors.invalid";
}
