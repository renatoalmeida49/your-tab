<template>
  <Modal
    v-if="target"
    :title="$t(`components.share.title.${target.type}`)"
    :showFooter="false"
    above
    @close="close"
  >
    <div class="share">
      <strong class="share__name">
        {{ target.name || $t("components.library.untitled") }}
      </strong>
      <p class="share__hint">{{ $t("components.share.hint") }}</p>

      <p v-if="!current" class="share__hint">
        {{ $t("components.share.creating") }}
      </p>

      <template v-else>
        <input
          ref="url"
          class="share__url"
          type="text"
          readonly
          :value="url"
          :aria-label="$t('components.share.link')"
          @focus="selectUrl"
        />

        <div class="share__actions">
          <TheButton class="share__copy" @click="copy">
            <component :is="copied ? 'Check' : 'Copy'" :size="16" />
            {{ $t(`components.share.${copied ? "copied" : "copy"}`) }}
          </TheButton>
          <TheButton
            v-if="canSend"
            variant="secondary"
            class="share__send"
            @click="send"
          >
            <Share2 :size="16" />
            {{ $t("components.share.send") }}
          </TheButton>
          <TheButton variant="ghost" class="share__disable" @click="disable">
            <Link2Off :size="16" />
            {{ $t("components.share.disable") }}
          </TheButton>
        </div>
      </template>
    </div>
  </Modal>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { mapActions, mapState } from "pinia";
import { Check, Copy, Link2Off, Share2 } from "lucide-vue-next";
import { useShareStore } from "@/stores/share";

// O LINK DE UMA PLAYLIST OU CIFRA, PARA MANDAR PARA A BANDA
export default defineComponent({
  name: "TheShare",

  components: {
    Check,
    Copy,
    Link2Off,
    Share2,
  },

  data() {
    return {
      copied: false,
      // MENU DE COMPARTILHAR DO CELULAR (WHATSAPP...). NEM TODO NAVEGADOR TEM
      canSend: typeof navigator.share == "function",
    };
  },

  computed: {
    ...mapState(useShareStore, ["target", "current"]),

    url(): string {
      if (!this.current) return "";

      const { href } = this.$router.resolve({
        name: "Shared",
        params: { token: this.current.token },
      });

      return new URL(href, window.location.origin).href;
    },
  },

  watch: {
    url() {
      this.copied = false;
    },
  },

  methods: {
    ...mapActions(useShareStore, ["close", "disable"]),

    selectUrl() {
      (this.$refs.url as HTMLInputElement | undefined)?.select();
    },

    // SEM PERMISSÃO PARA COPIAR: DEIXA O LINK SELECIONADO PARA COPIAR À MÃO
    async copy() {
      try {
        await navigator.clipboard.writeText(this.url);
        this.copied = true;
      } catch {
        this.selectUrl();
      }
    },

    async send() {
      try {
        await navigator.share({ title: this.target?.name, url: this.url });
      } catch {
        // FECHOU O MENU SEM ENVIAR: O LINK CONTINUA NA TELA
      }
    },
  },
});
</script>

<style lang="scss">
.share {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);

  &__name {
    overflow-wrap: anywhere;
  }

  &__hint {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  &__url {
    width: 100%;
    height: 40px;
    padding: 0 var(--space-3);
    background: var(--color-surface-muted);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    color: var(--color-text);
    font-size: var(--text-sm);
    text-overflow: ellipsis;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
}
</style>
