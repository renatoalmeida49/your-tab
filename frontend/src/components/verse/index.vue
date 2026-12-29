<template>
  <div class="verse">
    <LineInput
      ref="line"
      class="verse__input"
      type="verse"
      v-bind="$attrs"
      :partId="partId"
      :songIndex="songIndex"
      :text="info.chords"
      placeholder="components.verse.placeholder"
      @update="(chords) => updatePart({ id: partId, info: { chords } })"
    />
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from "vue";
import { mapActions } from "pinia";
import LineInput from "@/components/line-input/index.vue";
import { useSongStore } from "@/stores/song";
import type { FocusablePart, FocusTarget } from "@/types/editor";
import type { VerseInfo } from "@/types/song";

export default defineComponent({
  name: "Verse",

  components: {
    LineInput,
  },

  // OS EVENTOS DO Home VÃO DIRETO PARA O LineInput
  inheritAttrs: false,

  props: {
    partId: { type: String, required: true },
    // Readonly: A MÚSICA SÓ MUDA PELAS ACTIONS DO STORE
    info: { type: Object as PropType<Readonly<VerseInfo>>, required: true },
    songIndex: { type: Number, required: true },
  },

  methods: {
    ...mapActions(useSongStore, ["updatePart"]),

    focusAt(target: FocusTarget) {
      (this.$refs.line as FocusablePart).focusAt(target);
    },

    caretOffset(): number | null {
      return (this.$refs.line as FocusablePart).caretOffset();
    },
  },
});
</script>

<style lang="scss">
.verse {
  width: 100%;

  // MESMA FONTE E ESPAÇAMENTO DO TEXTO (LineInput): CADA COLUNA DO ACORDE CAI
  // EXATAMENTE SOBRE A MESMA COLUNA DA LETRA
  &__input {
    color: var(--color-accent);
    font-weight: 700;
  }
}
</style>
