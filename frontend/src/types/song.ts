// O FORMATO DA MÚSICA: O QUE O EDITOR MOSTRA, O QUE É SALVO E O QUE É DESFEITO

export type PartType = "tab" | "verse" | "textField";

export interface TabInfo {
  // UMA LINHA POR CORDA: "<RÓTULO>|<TRAÇOS E NOTAS>" (VER core/tab.ts)
  text: string;
}

export interface VerseInfo {
  chords: string;
}

export interface TextInfo {
  text: string;
}

interface PartOf<Type extends PartType, Info> {
  id: string;
  type: Type;
  info: Info;
}

export type TabPart = PartOf<"tab", TabInfo>;
export type VersePart = PartOf<"verse", VerseInfo>;
export type TextPart = PartOf<"textField", TextInfo>;
export type Part = TabPart | VersePart | TextPart;

// guitar É O VIOLÃO: ANTES VALIA PARA OS DOIS, E AS MÚSICAS JÁ SALVAS FICARAM
// NELE. electric É A GUITARRA
export type Instrument = "guitar" | "electric" | "bass" | "ukulele";

export interface InstrumentState {
  tuning: string[];
  instrument: Instrument;
  tone: string;
}

// UMA ABA DO EDITOR
export interface SongVersion extends InstrumentState {
  id: string;
  // VAZIO: A ABA MOSTRA O INSTRUMENTO
  name: string;
  parts: Part[];
}

// SEM O CONTEÚDO: O QUE AS LISTAS PRECISAM
export type VersionSummary = Pick<
  SongVersion,
  "id" | "name" | "instrument" | "tone"
>;

// FORMATO DO localStorage (MANTIDO DESDE A VERSÃO EM VUEX PARA NÃO PERDER
// MÚSICAS JÁ SALVAS). songStructure E instrument SÃO A VERSÃO ABERTA; O QUE
// ESTÁ EM versions COM O id DELA NÃO VALE (VER songToCipher)
export interface SavedSong {
  songStructure: {
    title: string;
    artist: string;
    songStructure: Part[];
  };
  instrument: InstrumentState;
  versionId?: string;
  versions?: SongVersion[];
}
