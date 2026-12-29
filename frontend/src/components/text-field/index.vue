<template>
  <!-- capture: COM O SELETOR ABERTO, AS TECLAS SÃO DELE ANTES DE SEREM DA LINHA -->
  <div
    class="text-field"
    @keydown.capture="navigate"
    @beforeinput.capture="choose"
    @focusout="slash = null"
  >
    <LineInput
      ref="line"
      :id="`input-${partId}`"
      class="text-field__input"
      type="textField"
      v-bind="$attrs"
      :partId="partId"
      :songIndex="songIndex"
      :text="info.text"
      placeholder="components.textField.placeholder"
      @update="update"
    />

    <!-- mousedown.prevent: CLICAR NA OPÇÃO NÃO TIRA O FOCO DO CAMPO (O blur
         FECHARIA O SELETOR ANTES DO CLIQUE) -->
    <div
      class="text-field__select"
      :class="{ show: slash != null }"
      role="listbox"
      data-pdf-hide
    >
      <p class="text-field__select-title">
        {{ $t("components.textField.insert") }}
      </p>
      <div
        v-for="(option, index) in matches"
        :key="option.type"
        class="text-field__option"
        :class="{ show: index === selectedOption }"
        role="option"
        :aria-selected="index === selectedOption"
        @mouseenter="selectedOption = index"
        @mousedown.prevent="insertOption(option.type)"
      >
        <span class="text-field__option-icon">
          <component :is="option.icon" :size="16" />
        </span>
        <span>
          <strong>{{ $t(option.label) }}</strong>
          <small>{{ $t(option.hint) }}</small>
        </span>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import { mapActions } from "pinia";
import LineInput from "@/components/line-input/index.vue";
import { partOptions, type PartOption } from "@/core/config/parts";
import { useSongStore } from "@/stores/song";
import type { FocusablePart, FocusTarget } from "@/types/editor";
import type { PartType, TextInfo } from "@/types/song";

// PARTES QUE O "/" OFERECE PARA INSERIR
const options = ["tab", "verse"].map((type) =>
  partOptions.find((option) => option.type == type)!
);

export default defineComponent({
  name: "TextField",

  components: {
    LineInput,
  },

  // OS EVENTOS DO Home VÃO DIRETO PARA O LineInput
  inheritAttrs: false,

  props: {
    partId: { type: String, required: true },
    // Readonly: A MÚSICA SÓ MUDA PELAS ACTIONS DO STORE
    info: { type: Object as PropType<Readonly<TextInfo>>, required: true },
    songIndex: { type: Number, required: true },
  },

  data() {
    return {
      // POSIÇÃO DA "/" QUE ABRIU O SELETOR (null: FECHADO). O QUE VEM DEPOIS
      // DELA, ATÉ O CURSOR, É A BUSCA
      slash: null as number | null,
      query: "",
      selectedOption: 0,
    };
  },

  computed: {
    matches(): PartOption[] {
      return this.optionsFor(this.query);
    },
  },

  methods: {
    ...mapActions(useSongStore, [
      "addContentBetweenParts",
      "replacePart",
      "updatePart",
    ]),

    line(): FocusablePart {
      return this.$refs.line as FocusablePart;
    },

    focusAt(target: FocusTarget) {
      this.line().focusAt(target);
    },

    caretOffset(): number | null {
      return this.line().caretOffset();
    },

    optionsFor(query: string): PartOption[] {
      return options.filter((option) =>
        option.keywords.some((word) => word.startsWith(query.toLowerCase()))
      );
    },

    update(text: string) {
      const grew = text.length == this.info.text.length + 1;

      this.updatePart({ id: this.partId, info: { text } });
      this.search(text, this.caretOffset() ?? text.length, grew);
    },

    // A "/" ABRE O SELETOR NO COMEÇO OU DEPOIS DE UM ESPAÇO: "C/G" E "e/ou" SÃO
    // TEXTO. ELE FECHA QUANDO A BUSCA NÃO ACHA NADA OU A "/" É APAGADA
    search(text: string, caret: number, typed: boolean) {
      if (this.slash == null) {
        const opens = typed && /(^|\s)\/$/.test(text.slice(0, caret));

        if (!opens) return;

        this.slash = caret - 1;
      }

      const query = text.slice(this.slash + 1, caret);

      if (
        text[this.slash] != "/" ||
        caret <= this.slash ||
        !this.optionsFor(query).length
      ) {
        this.slash = null;
        return;
      }

      this.query = query;
      this.selectedOption = 0;
    },

    navigate(event: KeyboardEvent) {
      if (this.slash == null || event.isComposing) return;

      if (event.key == "Escape") this.slash = null;
      else if (event.key == "ArrowUp") this.moveSelection(-1);
      else if (event.key == "ArrowDown") this.moveSelection(1);
      else {
        // SAIU DA BUSCA PELO TECLADO
        if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
          this.slash = null;
        }

        return;
      }

      event.preventDefault();
      // O Esc PRECISA CHEGAR AO Home JÁ TRATADO: SÓ A LINHA NÃO O VÊ
      if (event.key != "Escape") event.stopPropagation();
    },

    choose(event: InputEvent) {
      if (this.slash == null || event.inputType != "insertParagraph") return;

      event.preventDefault();
      event.stopPropagation();
      this.insertOption(this.matches[this.selectedOption].type);
    },

    // A "/busca" SAI DO TEXTO. CAMPO VAZIO DÁ LUGAR À PARTE ESCOLHIDA. COM
    // TEXTO, O VERSO (ACORDES) ENTRA ACIMA DA LETRA; A TAB, ABAIXO
    insertOption(component: PartType) {
      const start = this.slash ?? 0;
      const before = this.info.text.slice(0, start);
      const after = this.info.text.slice(start + 1 + this.query.length);
      const text = after ? before + after : before.trimEnd();

      this.slash = null;

      if (!text.trim()) {
        this.replacePart({ id: this.partId, component });
        return;
      }

      this.updatePart({ id: this.partId, info: { text } });
      this.addContentBetweenParts({
        component,
        index: component == "verse" ? this.songIndex : this.songIndex + 1,
      });
    },

    moveSelection(step: number) {
      const total = this.matches.length;

      this.selectedOption = (this.selectedOption + step + total) % total;
    },
  },
});
</script>

<style lang="scss">
.text-field {
  width: 100%;

  &__input {
    min-height: 30px;
  }

  &__select {
    display: flex;
    flex-direction: column;
    position: absolute;
    z-index: 30;
    min-width: 260px;
    margin-top: var(--space-1);
    padding: var(--space-1);
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-lg);
    font-family: var(--font-ui);
    visibility: hidden;

    &.show {
      visibility: inherit;
      animation: dropdown-in var(--duration-fast) ease-out;
    }
  }

  &__select-title {
    padding: var(--space-1) var(--space-2);
    color: var(--color-text-subtle);
    font-size: var(--text-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  &__option {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2);
    border-radius: var(--radius-sm);
    cursor: pointer;

    strong,
    small {
      display: block;
      line-height: 1.3;
    }

    strong {
      font-size: var(--text-sm);
    }

    small {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }

    &.show {
      background: var(--color-surface-hover);
    }
  }

  &__option-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    background: var(--color-surface);
    color: var(--color-accent);
  }
}
</style>
