import { FIRST_VERSION, firstVersion } from "@/core/versions";
import type { CipherFields } from "@/types/library";
import type { SavedSong, SongVersion } from "@/types/song";
import { useInstrumentStore } from "./instrument";
import { useSongStore } from "./song";

// A PARTE DO ESTADO QUE É "A MÚSICA": O QUE É SALVO E O QUE É DESFEITO
export function pickSong(): SavedSong {
  const song = useSongStore();
  const instrument = useInstrumentStore();

  return {
    songStructure: {
      title: song.title,
      artist: song.artist,
      songStructure: song.parts,
    },
    instrument: {
      tuning: instrument.tuning,
      instrument: instrument.instrument,
      tone: instrument.tone,
    },
    versionId: song.versionId,
    versions: song.versions,
  };
}

export function serializeSong(): string {
  return JSON.stringify(pickSong());
}

// ACEITA DADOS SALVOS PARCIAIS: CAMPOS AUSENTES MANTÊM O VALOR ATUAL. SEM
// VERSÕES (SALVO ANTES DELAS EXISTIREM): A MÚSICA TEM UMA SÓ
export function applySong(saved: Partial<SavedSong>): void {
  const song = useSongStore();
  const instrument = useInstrumentStore();
  const structure = saved.songStructure;
  const known = saved.versions?.some(({ id }) => id == saved.versionId);

  song.$patch({
    ...(structure?.title != null && { title: structure.title }),
    ...(structure?.artist != null && { artist: structure.artist }),
    ...(structure?.songStructure && { parts: structure.songStructure }),
    versionId: known ? saved.versionId : FIRST_VERSION,
    versions: known ? saved.versions : [firstVersion()],
  });

  if (saved.instrument) instrument.$patch(saved.instrument);
}

// A MÚSICA COMO A API GUARDA, COM A VERSÃO ABERTA NO LUGAR DELA. SEMPRE COM AS
// CHAVES NA MESMA ORDEM: O JSON DISTO É COMPARADO PARA SABER SE HÁ ALTERAÇÕES
export function songToCipher(saved: SavedSong): CipherFields {
  const { title, artist, songStructure } = saved.songStructure;
  const { instrument, tuning, tone } = saved.instrument;
  const versions = saved.versions ?? [firstVersion()];
  const active = saved.versionId ?? FIRST_VERSION;

  return {
    title,
    artist,
    versions: versions.map((version): SongVersion => {
      const { id, name } = version;

      return id == active
        ? { id, name, instrument, tuning, tone, parts: songStructure }
        : {
            id,
            name,
            instrument: version.instrument,
            tuning: version.tuning,
            tone: version.tone,
            parts: version.parts,
          };
    }),
  };
}

// O CONTEÚDO, SEM QUAL ABA ESTÁ ABERTA: TROCAR DE ABA NÃO É ALTERAR A MÚSICA
export function serializeContent(saved: SavedSong = pickSong()): string {
  return JSON.stringify(songToCipher(saved));
}
