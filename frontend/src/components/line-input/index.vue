<template>
  <div
    class="line-input"
    role="textbox"
    contenteditable
    spellcheck="false"
    :placeholder="focused && placeholder ? $t(placeholder) : ''"
    @keydown="change"
    @beforeinput="edit"
    @input="sync"
    @paste.prevent="paste"
    @focus="focused = true"
    @blur="focused = false"
  ></div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import { mapActions, mapState } from "pinia";
import {
  focusAt,
  getFocusOffset,
  getSelectionOffsets,
  lineStarts,
  readText,
  writeText,
} from "@/core/caret";
import { cleanPaste, parsePaste } from "@/core/paste";
import { pasteSong } from "@/stores/commands";
import { useSongStore } from "@/stores/song";
import { LINE_END, lineEmits, type FocusTarget } from "@/types/editor";

// UMA LINHA DE LETRA OU DE ACORDES: O QUE É ESCREVER NELA. QUEM MEXE NAS
// LINHAS VIZINHAS (DIVIDIR, JUNTAR, ANDAR) É O Home
export default defineComponent({
  name: "LineInput",

  emits: {
    ...lineEmits,
    update: (text: string) => typeof text == "string",
  },

  props: {
    partId: { type: String, required: true },
    songIndex: { type: Number, required: true },
    text: { type: String, required: true },
    type: { type: String as PropType<"textField" | "verse">, required: true },
    placeholder: { type: String, default: "" },
  },

  data() {
    return {
      focused: false,
    };
  },

  mounted() {
    writeText(this.el(), this.text);

    if (this.focusId == this.partId) focusAt(this.el(), this.text.length);
  },

  // CONTENTEDITABLE NÃO É REATIVO: ATUALIZA QUANDO O STORE MUDA POR FORA
  watch: {
    text(text: string) {
      if (text == readText(this.el())) return;

      writeText(this.el(), text, this.caretOffset() ?? undefined);
    },
  },

  computed: {
    ...mapState(useSongStore, ["focusId"]),
  },

  methods: {
    ...mapActions(useSongStore, ["setFocusId"]),

    el(): HTMLElement {
      return this.$el as HTMLElement;
    },

    range() {
      const { length } = readText(this.el());
      const { start, end } = getSelectionOffsets(this.el()) ?? {
        start: length,
        end: length,
      };

      return {
        index: this.songIndex,
        start: Math.min(start, length),
        end: Math.min(end, length),
      };
    },

    caretOffset(): number | null {
      return document.activeElement == this.el()
        ? getFocusOffset(this.el())
        : null;
    },

    sync(event: Event) {
      const text = readText(this.el());

      // O NAVEGADOR DEIXA UM <br> AO APAGAR TUDO, E O PLACEHOLDER NÃO VOLTA
      if (!text && !(event as InputEvent).isComposing)
        writeText(this.el(), "", 0);

      this.$emit("update", text);
    },

    // NO LUGAR DA SELEÇÃO, OU NO CURSOR
    insertText(content: string) {
      const text = readText(this.el());
      const { start, end } = this.range();
      const updated = text.slice(0, start) + content + text.slice(end);

      writeText(this.el(), updated, start + content.length);
      this.$emit("update", updated);
    },

    // beforeinput, E NÃO keydown: OS TECLADOS DE CELULAR NEM SEMPRE DIZEM A TECLA
    edit(event: InputEvent) {
      const { inputType } = event;

      // Ctrl+B/I/U: A MÚSICA NÃO GUARDA FORMATAÇÃO
      if (inputType.startsWith("format")) return event.preventDefault();

      if (inputType == "insertLineBreak" && this.type == "textField") {
        event.preventDefault();
        this.insertText("\n");
        return;
      }

      if (inputType == "insertParagraph" || inputType == "insertLineBreak") {
        event.preventDefault();
        this.$emit("split", this.range());
        return;
      }

      if (inputType == "deleteContentBackward") this.join(event, "backward");
      if (inputType == "deleteContentForward") this.join(event, "forward");
    },

    // NO COMEÇO (Backspace) OU NO FIM (Delete) DA LINHA, MEXE COM A VIZINHA
    join(event: Event, direction: "backward" | "forward") {
      const text = readText(this.el());
      const { start, end } = this.range();
      const edge = direction == "backward" ? 0 : text.length;
      // LINHA DE ACORDES SÓ COM ESPAÇOS JÁ CONTA COMO VAZIA
      const blank = this.type == "verse" && !text.trim();

      if (!blank && (start != end || start != edge)) return;

      event.preventDefault();
      this.$emit("join", { direction, index: this.songIndex });
    },

    change(event: KeyboardEvent) {
      if (event.isComposing) return;

      if (event.key == "Backspace") return this.join(event, "backward");
      if (event.key == "Delete") return this.join(event, "forward");

      if (event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key == "ArrowUp" || event.key == "ArrowDown") {
        this.moveVertically(event);
      }

      if (event.key == "ArrowLeft" || event.key == "ArrowRight") {
        this.moveSideways(event);
      }
    },

    // ENTRE AS LINHAS DE UM TEXTO QUEBRADO, O NAVEGADOR ANDA SOZINHO. SÓ NA
    // PRIMEIRA E NA ÚLTIMA O CURSOR SAI PARA A PARTE VIZINHA
    moveVertically(event: KeyboardEvent) {
      const up = event.key == "ArrowUp";
      const starts = lineStarts(this.el());
      const offset = getFocusOffset(this.el()) ?? 0;
      const line = starts.filter((start) => start <= offset).length - 1;

      if (line != (up ? 0 : starts.length - 1)) return;

      const direction = up ? "up" : "down";

      event.preventDefault();

      if (event.shiftKey) {
        this.$emit("selectLines", { direction, index: this.songIndex });
        return;
      }

      this.$emit("moveCursor", {
        direction,
        index: this.songIndex,
        column: offset - starts[line],
      });
    },

    // ← NO COMEÇO VAI PARA O FIM DA LINHA DE CIMA; → NO FIM, PARA A DE BAIXO
    moveSideways(event: KeyboardEvent) {
      const left = event.key == "ArrowLeft";
      const { start, end } = this.range();
      const edge = left ? 0 : readText(this.el()).length;

      if (event.shiftKey || start != end || start != edge) return;

      event.preventDefault();
      this.$emit("moveCursor", {
        direction: left ? "up" : "down",
        index: this.songIndex,
        column: left ? LINE_END : 0,
      });
    },

    // UMA LINHA ENTRA NO CURSOR. TAB OU ACORDES VIRAM PARTES: NO LUGAR DO CAMPO
    // VAZIO OU, COM TEXTO, LOGO ABAIXO
    paste(event: ClipboardEvent) {
      const content = cleanPaste(event.clipboardData?.getData("text") ?? "");
      const lines = content.split("\n");
      const blank = !this.text.trim();

      if (!content) return;

      if (lines.length == 1 && (!blank || this.type == "verse")) {
        return this.insertText(content);
      }

      const pasted = parsePaste(content);

      if (
        this.type == "verse" ||
        pasted.parts.some((part) => part.type != "textField")
      ) {
        pasteSong({
          pasted,
          index: this.songIndex + 1,
          replaceId: blank ? this.partId : undefined,
        });
        return;
      }

      if (lines.length == 1) return this.insertText(content);

      this.$emit("pasteLines", { ...this.range(), lines });
    },

    focusAt({ direction, column, offset }: FocusTarget) {
      const { length } = readText(this.el());
      const starts = lineStarts(this.el());
      const line = direction == "down" ? 0 : starts.length - 1;
      // O FIM DE UMA LINHA QUEBRADA PELA TELA É O COMEÇO DA SEGUINTE
      const end = starts[line + 1] != null ? starts[line + 1] - 1 : length;

      focusAt(
        this.el(),
        Math.min(
          offset ?? starts[line] + Math.min(column, length),
          offset != null ? length : end
        )
      );
    },
  },
});
</script>

<style lang="scss">
.line-input {
  width: 100%;
  padding: 3px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: var(--text-mono);
  // SEM LIGADURAS: "|-" E "--" PRECISAM APARECER COMO DIGITADOS
  font-variant-ligatures: none;
  white-space: pre-wrap;
  overflow-wrap: anywhere;

  // SÓ A COR MUDA NO FOCO: UMA BORDA NOVA EMPURRARIA O TEXTO 1px
  &:focus {
    outline: none;
    border-color: var(--color-border);
  }

  &[placeholder]:empty:before {
    content: attr(placeholder);
    color: var(--color-text-subtle);
    font-weight: 400;
  }
}
</style>
