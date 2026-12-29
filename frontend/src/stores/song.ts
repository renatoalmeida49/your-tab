import { defineStore } from "pinia";

import { transposeChord, transposeText } from "@/core/chords";
import { createId } from "@/core/ids";
import { createTab, notesLostByRetune, retune, transposeTab } from "@/core/tab";
import {
  convertPart,
  duplicateParts,
  joinWithPrevious,
  pasteLines,
  shiftParts,
  splitPart,
  type CaretTarget,
  type Edited,
  type TextRange,
} from "@/core/writing";
import type {
  Part,
  PartType,
  SongVersion,
  TabInfo,
  TextInfo,
  VerseInfo,
} from "@/types/song";
import {
  FIRST_VERSION,
  firstVersion,
  MAX_VERSIONS,
  pickVersion,
} from "@/core/versions";
import { useHistoryStore } from "./history";
import { useInstrumentStore } from "./instrument";

export type SongField = "title" | "artist";
export type PartInfoUpdate = Partial<TabInfo & VerseInfo & TextInfo>;

function cleanTab(text: string): string {
  return text.replace(/^\n+|\n+$/g, "");
}

function createPart(type: PartType, content = ""): Part {
  const id = createId();

  switch (type) {
    case "tab":
      return {
        id,
        type,
        info: { text: content || createTab(useInstrumentStore().tuning) },
      };
    case "verse":
      return { id, type, info: { chords: content } };
    case "textField":
      return { id, type, info: { text: content } };
  }
}

function transposeParts(parts: Part[], semitones: number): void {
  for (const part of parts) {
    if (part.type == "verse") {
      part.info.chords = transposeText(part.info.chords, semitones);
    }

    if (part.type == "tab") {
      part.info.text = transposeTab(part.info.text, semitones);
    }
  }
}

// FORA DAS AÇÕES: DENTRO DE OUTRA AÇÃO, O HISTÓRICO CONTARIA COMO UMA TROCA DE
// ABA À PARTE
function openVersion(versions: SongVersion[], target: SongVersion): void {
  const { instrument, tuning, tone } = target;

  useSongStore().$patch({
    versions,
    versionId: target.id,
    parts: target.parts,
    focusId: null,
  });
  useInstrumentStore().$patch({ instrument, tuning, tone });
}

export const useSongStore = defineStore("song", {
  state: () => ({
    title: "",
    artist: "",
    parts: [] as Part[],
    // AS ABAS DA MÚSICA, EM ORDEM. A ABERTA (versionId) FICA EM parts E NO
    // STORE DO INSTRUMENTO; A CÓPIA DELA AQUI ESTÁ DESATUALIZADA
    versionId: FIRST_VERSION as string,
    versions: [firstVersion()] as SongVersion[],
    // CAMPO DE TEXTO QUE ACABOU DE SER CRIADO E DEVE RECEBER O FOCO
    focusId: null as string | null,
  }),

  getters: {
    // ALGUMA TAB PERDERIA NOTAS SE A AFINAÇÃO PASSASSE A SER `tuning`?
    tabsLoseNotes: (state) => (tuning: string[]) =>
      state.parts.some(
        (part) =>
          part.type == "tab" &&
          notesLostByRetune(cleanTab(part.info.text), tuning)
      ),

    // AS ABAS COM O CONTEÚDO ATUAL DE CADA UMA
    currentVersions(state): SongVersion[] {
      const { instrument, tuning, tone } = useInstrumentStore();

      return state.versions.map((version) =>
        version.id == state.versionId
          ? { ...version, instrument, tuning, tone, parts: state.parts }
          : version
      );
    },
  },

  actions: {
    newPart(type: PartType, content?: string): Part {
      const part = createPart(type, content);

      this.setFocusId(part.id);

      return part;
    },

    addContent(type: PartType) {
      this.parts.push(this.newPart(type));
    },

    addContentBetweenParts(payload: {
      component: PartType;
      index: number;
      content?: string;
    }) {
      this.parts.splice(
        payload.index,
        0,
        this.newPart(payload.component, payload.content)
      );
    },

    // A PARTE DE `id` DÁ LUGAR A UMA NOVA, NA MESMA POSIÇÃO
    replacePart(payload: { id: string; component: PartType }) {
      const index = this.parts.findIndex((part) => part.id == payload.id);

      if (index >= 0)
        this.parts.splice(index, 1, this.newPart(payload.component));
    },

    // PARTES COLADAS, EM ORDEM, A PARTIR DE `index`. replaceId: CAMPO VAZIO
    // ONDE SE COLOU, QUE DÁ LUGAR A ELAS
    insertParts(payload: {
      index: number;
      parts: { type: PartType; content: string }[];
      replaceId?: string;
    }) {
      const created = payload.parts.map((part) =>
        createPart(part.type, part.content)
      );
      const replaced = this.parts.findIndex(
        (part) => part.id == payload.replaceId
      );

      // O CURSOR FICA NO FIM DO QUE FOI COLADO
      this.setFocusId(created[created.length - 1]?.id ?? null);

      if (replaced >= 0) this.parts.splice(replaced, 1, ...created);
      else this.parts.splice(payload.index, 0, ...created);
    },

    removeContent(index: number) {
      this.parts.splice(index, 1);
    },

    // REMOÇÃO PELO "X": AVISA E OFERECE DESFAZER
    removePart(index: number) {
      this.removeContent(index);
      useHistoryStore().notify("components.toast.partRemoved");
    },

    // REMOÇÃO DOS BLOCOS SELECIONADOS: UM PASSO SÓ NO HISTÓRICO. O AVISO VEM
    // DEPOIS DO setSong, QUE É QUEM REGISTRA O PASSO (E LIMPA O AVISO ANTERIOR)
    removeParts(ids: string[]) {
      this.setSong(this.parts.filter((part) => !ids.includes(part.id)));
      useHistoryStore().notify("components.toast.partsRemoved");
    },

    // --- ESCRITA (core/writing.ts): DEVOLVEM ONDE O CURSOR FICA ---

    applyEdit(edited: Edited | null): CaretTarget | null {
      if (edited) this.parts = edited.parts;

      return edited?.caret ?? null;
    },

    splitPart(range: TextRange) {
      return this.applyEdit(splitPart(this.parts, range));
    },

    joinLine(index: number) {
      return this.applyEdit(joinWithPrevious(this.parts, index));
    },

    pasteLines(range: TextRange, lines: string[]) {
      return this.applyEdit(pasteLines(this.parts, range, lines));
    },

    // TEXTO ↔ ACORDES
    convertPart(index: number) {
      const part = this.parts[index];

      if (part) this.parts.splice(index, 1, convertPart(part));
    },

    // CÓPIAS LOGO ABAIXO DAS ORIGINAIS, COM IDS NOVOS (DEVOLVIDOS)
    duplicateParts(ids: string[]): string[] {
      const copied = duplicateParts(this.parts, ids);

      this.parts = copied.parts;

      return copied.ids;
    },

    // false: JÁ ESTÁ NA PONTA
    shiftParts(ids: string[], step: -1 | 1): boolean {
      const parts = shiftParts(this.parts, ids, step);

      if (parts) this.parts = parts;

      return !!parts;
    },

    // step -1 SOBE, 1 DESCE. NAS PONTAS NÃO FAZ NADA
    movePart(payload: { index: number; step: -1 | 1 }) {
      const target = payload.index + payload.step;

      if (target < 0 || target >= this.parts.length) return;

      const [part] = this.parts.splice(payload.index, 1);
      this.parts.splice(target, 0, part);
    },

    setSong(parts: Part[]) {
      this.parts = parts;
    },

    updatePart(payload: { id: string; info: PartInfoUpdate }) {
      const part = this.parts.find((item) => item.id == payload.id);

      // MESMO OBJETO: A PROP `info` DOS COMPONENTES JÁ ENXERGA O VALOR NOVO
      if (part) Object.assign(part.info, payload.info);
    },

    setSongInfo(payload: { field: SongField; value: string }) {
      this[payload.field] = payload.value;
    },

    setFocusId(id: string | null) {
      this.focusId = id;
    },

    retuneTabs(tuning: string[]) {
      for (const part of this.parts) {
        if (part.type == "tab") {
          part.info.text = retune(cleanTab(part.info.text), tuning);
        }
      }
    },

    // ACORDES DOS VERSOS, TRASTES DAS TABS E TOM
    // DE TODAS AS VERSÕES: A BANDA TOCA NO MESMO TOM. CADA UMA PARTE DO SEU:
    // MÚSICAS SALVAS ANTES DISSO PODEM TER VERSÕES EM TONS DIFERENTES
    transpose(semitones: number) {
      const instrument = useInstrumentStore();

      transposeParts(this.parts, semitones);
      instrument.tone = transposeChord(instrument.tone.trim(), semitones);

      for (const version of this.versions) {
        if (version.id == this.versionId) continue;

        transposeParts(version.parts, semitones);
        version.tone = transposeChord(version.tone.trim(), semitones);
      }
    },

    // GUARDA A ABA ABERTA E TRAZ OUTRA PARA O EDITOR
    switchVersion(id: string) {
      const target = this.versions.find((version) => version.id == id);

      if (target && id != this.versionId) {
        openVersion(this.currentVersions, target);
      }
    },

    // ABA EM BRANCO, NO FIM. SÓ O INSTRUMENTO, A AFINAÇÃO E O TOM DA ABERTA
    // CONTINUAM, COMO PONTO DE PARTIDA
    addVersion() {
      if (this.versions.length >= MAX_VERSIONS) return;

      const versions = this.currentVersions;
      const current = pickVersion(versions, this.versionId);
      const blank: SongVersion = {
        ...current,
        id: createId(),
        name: "",
        tuning: [...current.tuning],
        parts: [],
      };

      openVersion([...versions, blank], blank);
    },

    renameVersion(payload: { id: string; name: string }) {
      const version = this.versions.find((item) => item.id == payload.id);

      if (version) version.name = payload.name.trim();
    },

    // A ÚLTIMA NÃO SAI: UMA MÚSICA SEMPRE TEM UMA VERSÃO
    removeVersion(id: string) {
      const index = this.versions.findIndex((version) => version.id == id);
      const versions = this.currentVersions.filter((item) => item.id != id);

      if (index < 0 || !versions.length) return;

      if (id == this.versionId) {
        openVersion(versions, versions[Math.max(0, index - 1)]);
      } else {
        this.versions = versions;
      }
    },

    newSong() {
      this.parts = [];
      this.title = "";
      this.artist = "";
      this.focusId = null;
      this.versionId = FIRST_VERSION;
      this.versions = [firstVersion()];
      useInstrumentStore().newTone("C");
    },
  },
});
