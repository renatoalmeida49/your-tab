<template>
  <div class="shared">
    <header class="shared__brand">
      <TheLogo />
      <strong>Tab Builder</strong>
      <router-link class="shared__editor" to="/">
        {{ $t("components.shared.editor") }}
      </router-link>
    </header>

    <p v-if="status == 'loading'" class="shared__status">
      {{ $t("components.shared.loading") }}
    </p>
    <p v-else-if="status == 'missing'" class="shared__status shared__missing">
      {{ $t("components.shared.missing") }}
    </p>
    <div v-else-if="status == 'failed'" class="shared__status shared__failed">
      <p>{{ $t("components.shared.failed") }}</p>
      <TheButton variant="secondary" class="shared__retry" @click="load">
        {{ $t("components.library.retry") }}
      </TheButton>
    </div>

    <template v-else>
      <h1 class="shared__name">{{ name }}</h1>
      <p v-if="content?.type == 'playlist'" class="shared__count">
        {{ $t("components.library.songs", songs.length) }}
      </p>

      <!-- UM LINK PARA A BANDA TODA: CADA UM DIZ O QUE TOCA -->
      <section v-if="choices.length" class="shared__instruments">
        <h2 id="shared-instruments">
          {{ $t("components.shared.instrument") }}
        </h2>
        <div role="group" aria-labelledby="shared-instruments">
          <button
            v-for="option in choices"
            :key="option"
            class="shared__instrument"
            :aria-pressed="option == instrument"
            @click="choose(option)"
          >
            {{ $t(`components.tuning.${option}`) }}
          </button>
        </div>
      </section>

      <div class="shared__actions">
        <TheButton
          class="shared__play"
          :disabled="!songs.length || mustChoose"
          @click="play(0)"
        >
          <Play :size="16" />
          {{ $t("components.library.play") }}
        </TheButton>
        <TheButton
          variant="secondary"
          class="shared__copy"
          :disabled="!songs.length || !ready || saving || copied"
          @click="requestCopy"
        >
          <component :is="copied ? 'Check' : 'LibraryBig'" :size="16" />
          {{ $t(`components.shared.${copied ? "copied" : "copy"}`) }}
        </TheButton>
      </div>

      <ol class="shared__songs">
        <li v-for="({ song, tone, detail }, index) in rows" :key="index">
          <button
            class="shared__song"
            :disabled="mustChoose"
            :title="$t('components.library.playFrom')"
            @click="play(index)"
          >
            <span class="shared__position">{{ index + 1 }}</span>
            <span class="shared__info">
              <strong>
                {{ song.title || $t("components.library.untitled") }}
              </strong>
              <span v-if="detail">{{ detail }}</span>
            </span>
            <span class="shared__tone">{{ tone }}</span>
          </button>
        </li>
      </ol>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { mapActions, mapState } from "pinia";
import { Check, LibraryBig, Play } from "lucide-vue-next";
import { api, ApiError } from "@/core/api";
import {
  instrumentChoices,
  instrumentVersionIndex,
  versionLabels,
} from "@/core/versions";
import { useAuthStore } from "@/stores/auth";
import { fieldsOf, useLibraryStore } from "@/stores/library";
import { useStageStore } from "@/stores/stage";
import { useUiStore } from "@/stores/ui";
import type { Cipher, SharedContent } from "@/types/library";
import type { Instrument } from "@/types/song";
import TheLogo from "@/widgets/app-bar/logo.vue";

type Status = "loading" | "ready" | "missing" | "failed";

// O INSTRUMENTO É DO MÚSICO, NÃO DO LINK: O PRÓXIMO JÁ ABRE NELE
const STORAGE_KEY = "tab-builder:shared-instrument";

function savedInstrument(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

// O LINK QUE A BANDA RECEBE: SÓ LEITURA, SEM PRECISAR DE CONTA. AS CIFRAS VÊM
// TODAS DE UMA VEZ: O PALCO CONTINUA FUNCIONANDO SE A REDE CAIR NO SHOW
export default defineComponent({
  name: "SharedView",

  components: {
    Check,
    LibraryBig,
    Play,
    TheLogo,
  },

  data() {
    return {
      status: "loading" as Status,
      content: null as SharedContent | null,
      preferred: savedInstrument(),
      // O "SALVAR" ABRIU O LOGIN: SALVA ASSIM QUE ENTRAR
      pendingCopy: false,
      saving: false,
      copied: false,
    };
  },

  computed: {
    ...mapState(useAuthStore, ["user", "ready"]),
    ...mapState(useUiStore, ["loginOpen"]),

    // NA ORDEM DA PLAYLIST
    songs(): Cipher[] {
      const { cipherIds = [], ciphers = [] } = this.content ?? {};

      return cipherIds
        .map((id) => ciphers.find((cipher) => cipher.id == id))
        .filter((cipher) => cipher !== undefined);
    },

    choices(): Instrument[] {
      return instrumentChoices(this.songs);
    },

    // null: AINDA NÃO ESCOLHEU, OU NÃO HÁ O QUE ESCOLHER
    instrument(): Instrument | null {
      return this.choices.find((option) => option == this.preferred) ?? null;
    },

    // SEM ESCOLHER, O GUITARRISTA TOCARIA A VERSÃO DO BAIXO SEM PERCEBER
    mustChoose(): boolean {
      return this.choices.length > 0 && !this.instrument;
    },

    // CADA MÚSICA NA VERSÃO QUE VAI TOCAR: "Tom Jobim · Baixo". SEM VERSÃO
    // PARA O INSTRUMENTO: "Tom Jobim · Só tem Baixo"
    rows(): { song: Cipher; tone: string; detail: string }[] {
      return this.songs.map((song) => {
        const index = this.choiceOf(song);
        const labels = versionLabels(song.versions, (key) => this.$t(key));
        const missing =
          this.instrument && song.versions[index].instrument != this.instrument;
        const version = missing
          ? this.$t("components.shared.onlyVersion", { name: labels[index] })
          : labels.length > 1 && labels[index];

        return {
          song,
          tone: song.versions[index].tone,
          detail: [song.artist, version].filter(Boolean).join(" · "),
        };
      });
    },

    name(): string {
      return this.content?.name || this.$t("components.library.untitled");
    },
  },

  watch: {
    user(user) {
      if (user && this.pendingCopy) this.copy();
    },

    // FECHOU O LOGIN SEM ENTRAR: DESISTIU DE SALVAR
    loginOpen(open: boolean) {
      if (!open && !this.user) this.pendingCopy = false;
    },
  },

  created() {
    this.load();
  },

  // "VOLTAR" DO NAVEGADOR COM O PALCO ABERTO: ELE NÃO FICA POR CIMA DO EDITOR
  beforeUnmount() {
    this.setStageOpen(false);
  },

  methods: {
    ...mapActions(useUiStore, ["setLoginOpen", "setStageOpen"]),

    async load() {
      this.status = "loading";

      try {
        this.content = await api.getShared(String(this.$route.params.token));
        this.status = "ready";
      } catch (error) {
        this.status =
          error instanceof ApiError && error.status == 404
            ? "missing"
            : "failed";
      }
    },

    choose(instrument: Instrument) {
      this.preferred = instrument;

      try {
        localStorage.setItem(STORAGE_KEY, instrument);
      } catch {
        // SEM ARMAZENAMENTO: VALE SÓ ATÉ RECARREGAR
      }
    },

    // POSIÇÃO DA VERSÃO PARA O INSTRUMENTO DE QUEM ABRIU. SEM ELA, A QUE QUEM
    // COMPARTILHOU ESCOLHEU
    choiceOf(song: Cipher): number {
      return instrumentVersionIndex(
        song.versions,
        this.instrument,
        this.content?.versions[song.id]
      );
    },

    play(start: number) {
      useStageStore().playSongs(
        {
          id: String(this.$route.params.token),
          name: this.name,
          versions: Object.fromEntries(
            this.songs.map((song) => [
              song.id,
              song.versions[this.choiceOf(song)].id,
            ])
          ),
        },
        this.songs,
        start
      );
    },

    requestCopy() {
      if (this.user) return this.copy();

      this.pendingCopy = true;
      this.setLoginOpen(true);
    },

    // CÓPIA INDEPENDENTE: EDITAR NÃO MUDA A DE QUEM COMPARTILHOU
    async copy() {
      const library = useLibraryStore();

      this.pendingCopy = false;

      if (this.saving || !this.content) return;

      const songs = [...new Set(this.songs)];

      this.saving = true;

      try {
        // O IMPORTADOR COMPARA COM O ACERVO PARA NÃO DUPLICAR CIFRA IGUAL
        await library.fetchAll();
        if (library.loadFailed) return;

        this.copied = await library.importSongs([
          {
            songs: songs.map(fieldsOf),
            ...(this.content.type == "playlist" && {
              playlist: this.content.name,
              playlistVersions: songs.map(this.choiceOf),
            }),
          },
        ]);
      } finally {
        this.saving = false;
      }
    },
  },
});
</script>

<style lang="scss">
.shared {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  max-width: 640px;
  margin: 0 auto;

  &__brand {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-bottom: var(--space-3);
  }

  &__editor {
    margin-left: auto;
    color: var(--color-accent);
    font-size: var(--text-sm);
  }

  &__status {
    padding: var(--space-6) 0;
    color: var(--color-text-muted);
    text-align: center;

    .the-button {
      margin-top: var(--space-3);
    }
  }

  &__name {
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  &__count {
    margin-top: calc(-1 * var(--space-3));
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  &__instruments {
    h2 {
      margin-bottom: var(--space-2);
      font-size: var(--text-md);
    }

    div {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
    }
  }

  &__instrument {
    flex: 1 1 auto;
    min-height: 44px;
    padding: var(--space-2) var(--space-4);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    color: var(--color-text);
    font-weight: 600;
    cursor: pointer;

    &:hover {
      background: var(--color-surface-hover);
    }

    &[aria-pressed="true"] {
      border-color: var(--color-accent);
      background: var(--color-accent-soft);
    }
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);

    @media (max-width: 480px) {
      .the-button {
        flex: 1 1 100%;
        height: 44px;
      }
    }
  }

  &__songs {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    list-style: none;
  }

  &__song {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    width: 100%;
    min-height: 52px;
    padding: var(--space-2) var(--space-3);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    color: var(--color-text);
    text-align: left;
    cursor: pointer;

    &:hover:not(:disabled) {
      background: var(--color-surface-hover);
    }

    &:disabled {
      cursor: default;
    }
  }

  &__position {
    flex: none;
    min-width: 2ch;
    color: var(--color-text-muted);
    font-family: var(--font-mono);
    font-size: var(--text-sm);
    text-align: right;
  }

  &__info {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.3;
    overflow-wrap: anywhere;

    span {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
  }

  &__tone {
    flex: none;
    color: var(--color-accent);
    font-weight: 700;
  }
}
</style>
