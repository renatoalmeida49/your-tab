// O ACERVO NA NUVEM: O QUE A API (backend/) RECEBE E DEVOLVE

import type { SongVersion, VersionSummary } from "./song";

export interface User {
  id: string;
  email: string;
  name: string;
  picture: string | null;
}

// A MÚSICA COMO A API GUARDA. SEMPRE TEM PELO MENOS UMA VERSÃO
export interface CipherFields {
  title: string;
  artist: string;
  versions: SongVersion[];
}

export interface Cipher extends CipherFields {
  id: string;
  createdAt: string;
  updatedAt: string;
}

// ITEM DA LISTA DO ACERVO (SEM O CONTEÚDO DAS VERSÕES)
export interface CipherSummary extends Pick<
  Cipher,
  "id" | "title" | "artist" | "updatedAt"
> {
  versions: VersionSummary[];
}

// id DA CIFRA -> id DA VERSÃO. SEM ENTRADA: A PRIMEIRA (VER pickVersion)
export type VersionChoices = Record<string, string>;

export type ShareType = "playlist" | "cipher";

// LINK PÚBLICO DE LEITURA
export interface Share {
  token: string;
  type: ShareType;
  targetId: string;
}

// O QUE SE QUER COMPARTILHAR
export interface ShareTarget {
  type: ShareType;
  id: string;
  name: string;
}

// O QUE O LINK MOSTRA. CIFRA AVULSA: UM ITEM SÓ, COM name = TÍTULO
export interface SharedContent {
  type: ShareType;
  name: string;
  cipherIds: string[];
  versions: VersionChoices;
  ciphers: Cipher[];
}

export interface Playlist {
  id: string;
  name: string;
  // EM ORDEM; A MESMA CIFRA PODE REPETIR
  cipherIds: string[];
  versions: VersionChoices;
  createdAt: string;
  updatedAt: string;
}
