<template>
  <div
    class="version-tabs"
    role="group"
    :aria-label="$t('components.versions.title')"
    data-pdf-hide
  >
    <template v-if="versions.length > 1">
      <div
        v-for="(version, index) in versions"
        :key="version.id"
        class="version-tabs__tab"
        :class="{ 'version-tabs__tab--current': version.id == versionId }"
      >
        <form
          v-if="editingId == version.id"
          class="version-tabs__rename"
          @submit.prevent="rename"
        >
          <input
            ref="nameInput"
            v-model="editingName"
            type="text"
            :maxlength="MAX_VERSION_NAME"
            :placeholder="$t(`components.tuning.${version.instrument}`)"
            :aria-label="$t('components.versions.rename')"
            @blur="rename"
            @keydown.esc.stop="editingId = null"
          />
        </form>
        <button
          v-else
          class="version-tabs__name"
          :aria-pressed="version.id == versionId"
          @click="select(version.id)"
        >
          {{ labels[index] }}
        </button>

        <DropdownMenuRoot
          v-if="version.id == versionId && editingId != version.id"
        >
          <DropdownMenuTrigger
            class="version-tabs__menu"
            :aria-label="$t('components.versions.options')"
            :title="$t('components.versions.options')"
          >
            <EllipsisVertical :size="14" />
          </DropdownMenuTrigger>

          <DropdownMenuPortal>
            <!-- O FOCO NÃO VOLTA PARA O BOTÃO: RENOMEAR O LEVA PARA O CAMPO -->
            <DropdownMenuContent
              class="dropdown"
              align="start"
              :sideOffset="6"
              @close-auto-focus="keepRenameFocus"
            >
              <DropdownMenuItem
                class="dropdown__item version-tabs__rename-item"
                @select="startRename(version)"
              >
                <Pencil :size="16" />
                {{ $t("components.versions.rename") }}
              </DropdownMenuItem>
              <DropdownMenuItem
                class="dropdown__item dropdown__item--danger version-tabs__remove-item"
                @select="remove(version.id)"
              >
                <Trash2 :size="16" />
                {{ $t("components.versions.remove") }}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenuRoot>
      </div>
    </template>

    <button
      v-if="versions.length < MAX_VERSIONS"
      class="version-tabs__add"
      :title="$t('components.versions.addHint')"
      @click="add"
    >
      <Plus :size="14" />
      {{ $t("components.versions.add") }}
    </button>
  </div>
</template>

<script lang="ts">
import { defineComponent, nextTick } from "vue";
import { mapActions, mapState } from "pinia";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { EllipsisVertical, Pencil, Plus, Trash2 } from "lucide-vue-next";
import { MAX_VERSION_NAME, MAX_VERSIONS, versionLabels } from "@/core/versions";
import { confirmRemoveVersion } from "@/stores/commands";
import { useSongStore } from "@/stores/song";
import { useUiStore } from "@/stores/ui";
import type { SongVersion } from "@/types/song";

// AS VERSÕES DA MÚSICA (EX: BAIXO E VIOLÃO). COM UMA SÓ, NÃO HÁ ABA: FICA
// APENAS O BOTÃO DE CRIAR OUTRA
export default defineComponent({
  name: "VersionTabs",

  components: {
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuPortal,
    DropdownMenuRoot,
    DropdownMenuTrigger,
    EllipsisVertical,
    Pencil,
    Plus,
    Trash2,
  },

  // added: O PAI ABRE A TROCA DE INSTRUMENTO, QUE É O PRÓXIMO PASSO NATURAL
  emits: ["added"],

  data() {
    return {
      MAX_VERSION_NAME,
      MAX_VERSIONS,
      editingId: null as string | null,
      editingName: "",
    };
  },

  computed: {
    ...mapState(useSongStore, {
      versionId: "versionId",
      versions: "currentVersions",
    }),

    labels(): string[] {
      return versionLabels(this.versions, (key) => this.$t(key));
    },
  },

  methods: {
    ...mapActions(useSongStore, [
      "addVersion",
      "renameVersion",
      "switchVersion",
    ]),
    ...mapActions(useUiStore, ["clearSelection"]),

    select(id: string) {
      this.clearSelection();
      this.switchVersion(id);
    },

    add() {
      this.clearSelection();
      this.addVersion();
      this.$emit("added");
    },

    async remove(id: string) {
      this.clearSelection();
      await confirmRemoveVersion(id);
    },

    async startRename(version: SongVersion) {
      this.editingId = version.id;
      this.editingName = version.name;
      await nextTick();
      this.focusName();
    },

    focusName() {
      const [input] = (this.$refs.nameInput as HTMLInputElement[]) ?? [];

      input?.select();
    },

    keepRenameFocus(event: Event) {
      if (!this.editingId) return;

      event.preventDefault();
      this.focusName();
    },

    // ENTER E SAIR DO CAMPO SALVAM. VAZIO VOLTA A MOSTRAR O INSTRUMENTO
    rename() {
      const id = this.editingId;

      if (!id) return;

      this.editingId = null;
      this.renameVersion({ id, name: this.editingName });
    },
  },
});
</script>

<style lang="scss">
.version-tabs {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  margin-top: var(--space-4);

  &__tab {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    height: 32px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
    color: var(--color-text-muted);

    &--current {
      border-color: var(--color-accent);
      background: var(--color-accent-soft);
      color: var(--color-text);
    }
  }

  &__name,
  &__menu,
  &__add {
    height: 100%;
    border: none;
    background: none;
    color: inherit;
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;
  }

  &__name {
    min-width: 0;
    padding: 0 var(--space-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__menu {
    display: inline-flex;
    align-items: center;
    padding: 0 var(--space-2) 0 0;
  }

  &__rename input {
    width: 160px;
    height: 28px;
    padding: 0 var(--space-3);
    border: none;
    background: none;
    color: var(--color-text);
    font-size: var(--text-sm);
    outline: none;
  }

  &__add {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    height: 32px;
    padding: 0 var(--space-2);
    border-radius: var(--radius-md);
    color: var(--color-text-muted);

    &:hover {
      background: var(--color-surface-hover);
      color: var(--color-text);
    }
  }
}
</style>
