import { defineStore } from "pinia";

import type { Instrument, InstrumentState } from "@/types/song";
import { useSongStore } from "./song";

export const useInstrumentStore = defineStore("instrument", {
  state: (): InstrumentState => ({
    tuning: ["e", "B", "G", "D", "A", "E"],
    instrument: "guitar",
    tone: "C",
  }),

  actions: {
    // O TOM É DA MÚSICA: ESCRITO NUMA VERSÃO, VALE PARA TODAS
    newTone(tone: string) {
      this.tone = tone;
      for (const version of useSongStore().versions) version.tone = tone;
    },

    // TROCA INSTRUMENTO E AFINAÇÃO E ATUALIZA AS TABS JÁ ESCRITAS
    applyTuning(payload: { instrument: Instrument; tuning: string[] }) {
      this.instrument = payload.instrument;
      this.tuning = [...payload.tuning];
      useSongStore().retuneTabs(payload.tuning);
    },
  },
});
