<template>
  <div class="tab-header">
    <span
      class="tab-header__title"
      ref="title"
      role="textbox"
      @keydown="moveFromTitle"
      @beforeinput="keepPlain"
      @paste.prevent="pastePlain"
      @input="saveField('title', $event)"
      contenteditable
      :placeholder="$t('components.tabHeader.songName')"
    ></span>
    <span
      class="tab-header__artist"
      ref="artist"
      role="textbox"
      @keydown="moveFromArtist"
      @beforeinput="keepPlain"
      @paste.prevent="pastePlain"
      @input="saveField('artist', $event)"
      contenteditable
      :placeholder="$t('components.tabHeader.artistName')"
    ></span>

    <VersionTabs @added="showModalTuning = true" />

    <div class="tab-header__meta">
      <div class="chip tab-header__key">
        <span class="chip__label">{{ $t("components.tabHeader.tone") }}</span>
        <span
          class="chip__value tab-header__tone"
          ref="tone"
          role="textbox"
          :aria-label="$t('components.tabHeader.tone')"
          @keydown="validate"
          @beforeinput="keepPlain"
          @paste.prevent="pastePlain"
          @input="saveTone"
          contenteditable
        ></span>
        <span class="chip__steps" data-pdf-hide>
          <button
            class="chip__step tab-header__transpose-down"
            :title="$t('components.tabHeader.transposeDown')"
            :aria-label="$t('components.tabHeader.transposeDown')"
            @click="transpose(-1)"
          >
            <Minus :size="12" />
          </button>
          <button
            class="chip__step tab-header__transpose-up"
            :title="$t('components.tabHeader.transposeUp')"
            :aria-label="$t('components.tabHeader.transposeUp')"
            @click="transpose(1)"
          >
            <Plus :size="12" />
          </button>
        </span>
      </div>

      <button
        id="changeTuningBtn"
        class="chip chip--button"
        :title="$t('components.tabHeader.tuningButton')"
        @click="toggleModal('showModalTuning')"
      >
        <span class="chip__label">{{ $t("components.tabHeader.tuning") }}</span>
        <span class="chip__value tab-header__tuning">{{ getTuning }}</span>
        <span class="chip__hint tab-header__instrument">
          {{ $t(`components.tuning.${instrument}`) }}
        </span>
        <Pencil :size="14" class="chip__icon" data-pdf-hide />
      </button>
    </div>

    <Modal
      v-if="showModalTuning"
      :title="$t('components.tabHeader.tuningButton')"
      @close="toggleModal('showModalTuning')"
    >
      <Tuning @close="toggleModal('showModalTuning')" />
    </Modal>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { mapActions, mapState } from "pinia";
import { focusAt, getSelectionOffsets, writeText } from "@/core/caret";
import { cleanPaste } from "@/core/paste";
import { LINE_END } from "@/types/editor";
import { useInstrumentStore } from "@/stores/instrument";
import { useSongStore, type SongField } from "@/stores/song";
import VersionTabs from "@/components/version-tabs/index.vue";
import Tuning from "@/components/tuning/index.vue";
import { Minus, Pencil, Plus } from "lucide-vue-next";

type HeaderField = SongField | "tone";

export default defineComponent({
  name: "TabHeader",

  components: {
    Minus,
    Pencil,
    Plus,
    Tuning,
    VersionTabs,
  },

  emits: {
    // Enter NO ARTISTA: COMEÇA A ESCREVER A MÚSICA
    write: () => true,
    // ↓ NO ARTISTA
    leave: (column: number) => column >= 0,
  },

  data() {
    return {
      showModalTuning: false,
    };
  },

  mounted() {
    this.syncField("title", this.title);
    this.syncField("artist", this.artist);
    this.syncField("tone", this.tone);
  },

  // CONTENTEDITABLE NÃO É REATIVO: ATUALIZA QUANDO O STORE MUDA POR FORA
  // (EX: NOVA MÚSICA). SE O TEXTO JÁ É O MESMO, NÃO MEXE PARA NÃO MOVER O CURSOR
  watch: {
    title(value: string) {
      this.syncField("title", value);
    },

    artist(value: string) {
      this.syncField("artist", value);
    },

    tone(value: string) {
      this.syncField("tone", value);
    },
  },

  computed: {
    ...mapState(useInstrumentStore, ["tuning", "tone", "instrument"]),
    ...mapState(useSongStore, ["title", "artist"]),

    getTuning() {
      return this.tuning.join(" - ");
    },
  },

  methods: {
    ...mapActions(useInstrumentStore, ["newTone"]),
    ...mapActions(useSongStore, ["setSongInfo", "transpose"]),

    syncField(ref: HeaderField, value: string) {
      const element = this.$refs[ref] as HTMLElement;

      if (element.innerText == value) return;

      // COM O CURSOR NELE (EX: Ctrl+Z), ELE NÃO VOLTA PARA O COMEÇO
      const focused = document.activeElement == element;

      writeText(element, value, focused ? value.length : undefined);
    },

    saveField(field: SongField, event: Event) {
      this.setSongInfo({
        field,
        value: (event.target as HTMLElement).innerText,
      });
    },

    saveTone(event: Event) {
      this.newTone((event.target as HTMLElement).innerText);
    },

    toggleModal(modal: "showModalTuning") {
      this[modal] = !this[modal];
    },

    validate(event: KeyboardEvent) {
      if (event.key == "Enter") event.preventDefault();
    },

    // UMA LINHA SÓ E SEM FORMATAÇÃO
    keepPlain(event: InputEvent) {
      const blocked = /^format|^insert(Paragraph|LineBreak)$/;

      if (blocked.test(event.inputType)) event.preventDefault();
    },

    pastePlain(event: ClipboardEvent) {
      const element = event.currentTarget as HTMLElement;
      const text = element.innerText;
      const { start, end } = getSelectionOffsets(element) ?? {
        start: text.length,
        end: text.length,
      };
      const content = cleanPaste(event.clipboardData?.getData("text") ?? "")
        .replace(/\s*\n\s*/g, " ")
        .trim();

      writeText(
        element,
        text.slice(0, start) + content + text.slice(end),
        start + content.length
      );
      element.dispatchEvent(new InputEvent("input", { bubbles: true }));
    },

    // DO TÍTULO PARA O ARTISTA E DELE PARA A MÚSICA, SEM TIRAR A MÃO DO TECLADO
    moveFromTitle(event: KeyboardEvent) {
      if (event.isComposing || event.shiftKey) return;
      if (event.key != "Enter" && event.key != "ArrowDown") return;

      event.preventDefault();
      this.focusArtist(event.key == "Enter" ? LINE_END : this.column(event));
    },

    moveFromArtist(event: KeyboardEvent) {
      if (event.isComposing || event.shiftKey) return;

      const column = this.column(event);

      if (event.key == "Enter") this.$emit("write");
      else if (event.key == "ArrowDown") this.$emit("leave", column);
      else if (event.key == "ArrowUp") this.focusField("title", column);
      else return;

      event.preventDefault();
    },

    column(event: KeyboardEvent): number {
      return (
        getSelectionOffsets(event.currentTarget as HTMLElement)?.start ?? 0
      );
    },

    focusField(field: SongField, column: number) {
      const element = this.$refs[field] as HTMLElement;

      focusAt(element, Math.min(column, element.innerText.length));
    },

    focusArtist(column: number) {
      this.focusField("artist", column);
    },
  },
});
</script>

<style lang="scss">
.tab-header {
  width: 100%;
  padding-bottom: var(--space-5);
  margin-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);

  [contenteditable]:focus {
    outline: none;
  }

  &__title {
    display: block;
    color: var(--color-text);
    font-size: var(--text-2xl);
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.2;
    cursor: text;

    &[placeholder]:empty:before {
      content: attr(placeholder);
      color: var(--color-text-subtle);
    }
  }

  &__artist {
    display: block;
    margin-top: var(--space-1);
    color: var(--color-text-muted);
    font-size: var(--text-lg);
    cursor: text;

    &[placeholder]:empty:before {
      content: attr(placeholder);
      color: var(--color-text-subtle);
    }
  }

  &__meta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    margin-top: var(--space-4);
  }
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  height: 32px;
  padding: 0 var(--space-3);
  background: var(--color-surface-muted);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  font-size: var(--text-sm);
  white-space: nowrap;
  cursor: text;

  &:focus-within {
    border-color: var(--color-accent);
  }

  &--button {
    cursor: pointer;

    &:hover {
      background: var(--color-surface-hover);
    }
  }

  &__label {
    color: var(--color-text-muted);
  }

  &__value {
    min-width: 1ch;
    color: var(--color-accent);
    font-weight: 700;
  }

  &__hint {
    color: var(--color-text-subtle);
    font-size: var(--text-xs);

    // NO CELULAR NÃO CABE: O CHIP QUEBRARIA A AFINAÇÃO NO MEIO
    @include tablet {
      display: none;
    }
  }

  &__icon {
    color: var(--color-text-muted);
  }

  &__steps {
    display: inline-flex;
    gap: 2px;
    margin-right: calc(-1 * var(--space-2));
  }

  &__step {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border: none;
    border-radius: var(--radius-full);
    background: none;
    color: var(--color-text-muted);
    cursor: pointer;

    &:hover {
      background: var(--color-surface-hover);
      color: var(--color-text);
    }
  }
}
</style>
