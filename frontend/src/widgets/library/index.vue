<template>
  <Modal
    v-if="libraryOpen"
    :title="$t('components.library.title')"
    :showFooter="false"
    wide
    @close="setLibraryOpen(false)"
  >
    <TabsRoot v-model="tab" class="library">
      <TabsList class="library__tabs">
        <TabsTrigger value="ciphers" class="library__tab library__tab-ciphers">
          <Music :size="16" />
          {{ $t("components.library.ciphers") }}
        </TabsTrigger>
        <TabsTrigger
          value="playlists"
          class="library__tab library__tab-playlists"
        >
          <ListMusic :size="16" />
          {{ $t("components.library.playlists") }}
        </TabsTrigger>
      </TabsList>

      <p v-if="loading" class="library__status">
        {{ $t("components.library.loading") }}
      </p>
      <p v-else-if="loadFailed" class="library__status">
        {{ $t("components.library.loadFailed") }}
        <TheButton size="sm" variant="secondary" @click="fetchAll">
          {{ $t("components.library.retry") }}
        </TheButton>
      </p>

      <template v-else>
        <TabsContent value="ciphers" class="library__panel">
          <div class="library__toolbar">
            <label v-if="ciphers.length" class="library__search">
              <SearchIcon :size="16" />
              <input
                v-model="query"
                type="search"
                :placeholder="$t('components.library.search')"
                :aria-label="$t('components.library.search')"
              />
            </label>

            <!-- MODO SELEÇÃO: MARCA AS CIFRAS E EXPORTA OU EXCLUI SÓ ELAS -->
            <template v-if="selecting">
              <label class="library__select-all">
                <input
                  type="checkbox"
                  :checked="allVisibleSelected"
                  :indeterminate="!allVisibleSelected && someVisibleSelected"
                  :disabled="!filtered.length"
                  @change="toggleAllVisible"
                />
                {{ $t("components.library.selectAll") }}
              </label>
              <TheButton
                size="sm"
                class="library__export-selected"
                :disabled="!selectedIds.length || transferring"
                :title="$t('components.songFile.exportSelectedHint')"
                @click="exportSelected"
              >
                <Download :size="16" />
                {{
                  $t("components.songFile.exportSelected", {
                    n: selectedIds.length,
                  })
                }}
              </TheButton>
              <TheButton
                size="sm"
                variant="danger"
                class="library__delete-selected"
                :disabled="!selectedIds.length || transferring"
                :title="$t('components.library.deleteSelectedHint')"
                @click="deleteSelected"
              >
                <Trash2 :size="16" />
                {{
                  $t("components.library.deleteSelected", {
                    n: selectedIds.length,
                  })
                }}
              </TheButton>
              <TheButton
                size="sm"
                variant="secondary"
                class="library__select-cancel"
                @click="stopSelecting"
              >
                {{ $t("components.library.cancelSelect") }}
              </TheButton>
            </template>

            <template v-else>
              <TheButton
                size="sm"
                variant="secondary"
                class="library__import"
                :disabled="transferring"
                :title="$t('components.songFile.importHint')"
                @click="importFiles"
              >
                <Upload :size="16" />
                {{ $t("components.songFile.import") }}
              </TheButton>
              <TheButton
                v-if="ciphers.length"
                size="sm"
                variant="secondary"
                class="library__select"
                :title="$t('components.library.selectHint')"
                @click="selecting = true"
              >
                <ListChecks :size="16" />
                {{ $t("components.library.select") }}
              </TheButton>
              <TheButton
                v-if="ciphers.length"
                size="sm"
                variant="secondary"
                class="library__export"
                :disabled="transferring"
                :title="$t('components.songFile.exportAllHint')"
                @click="exportAll"
              >
                <Download :size="16" />
                {{ $t("components.songFile.exportAll") }}
              </TheButton>
            </template>
          </div>

          <p v-if="!ciphers.length" class="library__status">
            {{ $t("components.library.empty") }}
          </p>
          <p v-else-if="!filtered.length" class="library__status">
            {{ $t("components.library.noResults") }}
          </p>

          <!-- ARRASTA PELA ALÇA; COM O FOCO NELA, ↑/↓ TAMBÉM MOVEM. BUSCANDO,
               A LISTA É SÓ UM PEDAÇO DO ACERVO: SEM REORDENAR. SELECIONANDO,
               A ALÇA DÁ LUGAR À CAIXA DE MARCAR -->
          <VueDraggable
            tag="ol"
            class="library__list library__ciphers"
            handle=".library__drag"
            :animation="150"
            :disabled="searching || selecting"
            :model-value="filtered"
            @update:model-value="reorderCiphers($event)"
          >
            <li
              v-for="(cipher, index) in filtered"
              :key="cipher.id"
              class="library__item library__cipher"
              :class="{
                'library__item--current': cipher.id == cipherId,
                'library__item--selected':
                  selecting && selected.includes(cipher.id),
              }"
            >
              <input
                v-if="selecting"
                :id="`library-select-${cipher.id}`"
                v-model="selected"
                type="checkbox"
                class="library__check"
                :value="cipher.id"
                :aria-label="titleOf(cipher)"
              />
              <button
                v-else-if="!searching"
                class="library__drag"
                :title="$t('components.library.dragToReorder')"
                :aria-label="$t('components.library.dragToReorder')"
                @keydown.up.prevent="moveCipherWithKeyboard($event, index, -1)"
                @keydown.down.prevent="moveCipherWithKeyboard($event, index, 1)"
              >
                <GripVertical :size="16" />
              </button>
              <!-- SELECIONANDO, CLICAR NO NOME TAMBÉM MARCA -->
              <component
                :is="selecting ? 'label' : 'div'"
                :for="selecting ? `library-select-${cipher.id}` : undefined"
                class="library__info"
                :class="{ 'library__info--selectable': selecting }"
              >
                <strong>{{ titleOf(cipher) }}</strong>
                <span>{{ details(cipher) }}</span>
              </component>

              <span v-if="cipher.id == cipherId" class="library__badge">
                {{ $t("components.library.current") }}
              </span>

              <div class="library__actions">
                <TheButton
                  size="sm"
                  variant="secondary"
                  class="library__open"
                  @click="openCipher(cipher.id)"
                >
                  {{ $t("components.library.open") }}
                </TheButton>

                <DropdownMenuRoot
                  @update:open="$event && resetAddVersion(cipher)"
                >
                  <DropdownMenuTrigger
                    class="the-button the-button--ghost the-button--sm the-button--icon library__add"
                    :aria-label="$t('components.library.addToPlaylist')"
                    :title="$t('components.library.addToPlaylist')"
                  >
                    <ListPlus :size="16" />
                  </DropdownMenuTrigger>

                  <DropdownMenuPortal>
                    <DropdownMenuContent
                      class="dropdown library__menu"
                      align="end"
                      :sideOffset="4"
                    >
                      <!-- MAIS DE UMA VERSÃO: ESCOLHE ANTES QUAL VAI -->
                      <template v-if="cipher.versions.length > 1">
                        <DropdownMenuLabel class="library__menu-label">
                          {{ $t("components.versions.choose") }}
                        </DropdownMenuLabel>
                        <DropdownMenuRadioGroup v-model="addVersionId">
                          <DropdownMenuRadioItem
                            v-for="option in versionOptions(cipher)"
                            :key="option.id"
                            class="dropdown__item library__add-version"
                            :value="option.id"
                            @select.prevent
                          >
                            <CircleIcon
                              v-if="option.id != addVersionId"
                              :size="16"
                            />
                            <CircleCheck v-else :size="16" />
                            {{ option.label }}
                          </DropdownMenuRadioItem>
                        </DropdownMenuRadioGroup>
                        <DropdownMenuSeparator class="dropdown__separator" />
                      </template>

                      <DropdownMenuLabel class="library__menu-label">
                        {{ $t("components.library.addToPlaylist") }}
                      </DropdownMenuLabel>
                      <DropdownMenuItem
                        v-for="playlist in playlists"
                        :key="playlist.id"
                        class="dropdown__item library__add-item"
                        :disabled="playlist.cipherIds.includes(cipher.id)"
                        :title="
                          playlist.cipherIds.includes(cipher.id)
                            ? $t('components.library.alreadyInPlaylist')
                            : undefined
                        "
                        @select="
                          addToPlaylist(
                            playlist,
                            cipher.id,
                            cipher.versions.length > 1
                              ? addVersionId
                              : undefined
                          )
                        "
                      >
                        <Check
                          v-if="playlist.cipherIds.includes(cipher.id)"
                          :size="16"
                        />
                        <ListMusic v-else :size="16" />
                        {{ playlist.name }}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        v-if="!playlists.length"
                        class="dropdown__item"
                        disabled
                      >
                        {{ $t("components.library.noPlaylists") }}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenuPortal>
                </DropdownMenuRoot>

                <TheButton
                  size="sm"
                  variant="ghost"
                  icon
                  class="library__share-cipher"
                  :class="{
                    'library__share--active': findShare('cipher', cipher.id),
                  }"
                  :title="$t('components.share.title.cipher')"
                  :aria-label="$t('components.share.title.cipher')"
                  @click="
                    share({ type: 'cipher', id: cipher.id, name: cipher.title })
                  "
                >
                  <Share2 :size="16" />
                </TheButton>

                <TheButton
                  size="sm"
                  variant="ghost"
                  icon
                  class="library__delete"
                  :title="$t('components.library.delete')"
                  :aria-label="$t('components.library.delete')"
                  @click="remove(cipher.id)"
                >
                  <Trash2 :size="16" />
                </TheButton>
              </div>
            </li>
          </VueDraggable>
        </TabsContent>

        <TabsContent value="playlists" class="library__panel">
          <form class="library__create" @submit.prevent="create">
            <input
              v-model="newName"
              type="text"
              maxlength="200"
              :placeholder="$t('components.library.newPlaylist')"
              :aria-label="$t('components.library.newPlaylist')"
            />
            <TheButton type="submit" size="sm" :disabled="!newName.trim()">
              <Plus :size="16" />
              {{ $t("components.library.createPlaylist") }}
            </TheButton>
            <!-- O MESMO IMPORTADOR DA ABA CIFRAS: AQUI É ONDE SE PROCURA -->
            <TheButton
              size="sm"
              variant="secondary"
              class="library__import-playlist"
              :disabled="transferring"
              :title="$t('components.songFile.importPlaylistHint')"
              @click="importFiles"
            >
              <Upload :size="16" />
              <span class="library__import-label">
                {{ $t("components.songFile.importPlaylist") }}
              </span>
            </TheButton>
          </form>

          <p v-if="!playlists.length" class="library__status">
            {{ $t("components.library.playlistsEmpty") }}
          </p>

          <section
            v-for="playlist in playlists"
            :key="playlist.id"
            class="library__playlist"
          >
            <header class="library__playlist-header">
              <form
                v-if="editingId == playlist.id"
                class="library__rename"
                @submit.prevent="rename(playlist)"
              >
                <input
                  ref="renameInput"
                  v-model="editingName"
                  type="text"
                  maxlength="200"
                  :aria-label="$t('components.library.rename')"
                  @blur="rename(playlist)"
                  @keydown.esc.stop="editingId = null"
                />
              </form>
              <button
                v-else
                class="library__toggle"
                :aria-expanded="playlist.id == expandedId"
                @click="togglePlaylist($event, playlist.id)"
              >
                <ChevronRight :size="18" />
                <span class="library__info">
                  <strong>{{ playlist.name }}</strong>
                  <span>
                    {{
                      $t("components.library.songs", playlist.cipherIds.length)
                    }}
                  </span>
                </span>
              </button>

              <div class="library__actions">
                <TheButton
                  size="sm"
                  class="library__play-playlist"
                  :disabled="!playlist.cipherIds.length"
                  :title="$t('components.library.play')"
                  @click="play(playlist)"
                >
                  <Play :size="16" />
                  <span class="library__play-label">
                    {{ $t("components.library.play") }}
                  </span>
                </TheButton>
                <TheButton
                  size="sm"
                  variant="ghost"
                  icon
                  class="library__share-playlist"
                  :class="{
                    'library__share--active': findShare(
                      'playlist',
                      playlist.id
                    ),
                  }"
                  :title="$t('components.share.title.playlist')"
                  :aria-label="$t('components.share.title.playlist')"
                  :disabled="!playlist.cipherIds.length"
                  @click="
                    share({
                      type: 'playlist',
                      id: playlist.id,
                      name: playlist.name,
                    })
                  "
                >
                  <Share2 :size="16" />
                </TheButton>
                <TheButton
                  size="sm"
                  variant="ghost"
                  icon
                  class="library__export-playlist"
                  :title="$t('components.songFile.exportPlaylist')"
                  :aria-label="$t('components.songFile.exportPlaylist')"
                  :disabled="!playlist.cipherIds.length || transferring"
                  @click="exportPlaylist(playlist)"
                >
                  <Download :size="16" />
                </TheButton>
                <TheButton
                  size="sm"
                  variant="ghost"
                  icon
                  class="library__rename-button"
                  :title="$t('components.library.rename')"
                  :aria-label="$t('components.library.rename')"
                  @click="startRename(playlist)"
                >
                  <Pencil :size="16" />
                </TheButton>
                <TheButton
                  size="sm"
                  variant="ghost"
                  icon
                  class="library__delete-playlist"
                  :title="$t('components.library.deletePlaylist')"
                  :aria-label="$t('components.library.deletePlaylist')"
                  @click="deletePlaylist(playlist.id)"
                >
                  <Trash2 :size="16" />
                </TheButton>
              </div>
            </header>

            <p
              v-if="playlist.id == expandedId && !playlist.cipherIds.length"
              class="library__hint"
            >
              {{ $t("components.library.playlistEmpty") }}
            </p>

            <!-- ARRASTA PELA ALÇA; COM O FOCO NELA, ↑/↓ TAMBÉM MOVEM -->
            <VueDraggable
              v-else-if="playlist.id == expandedId"
              tag="ol"
              class="library__list library__songs"
              handle=".library__drag"
              :animation="150"
              :model-value="playlist.cipherIds"
              @update:model-value="reorderPlaylist(playlist, $event)"
            >
              <li
                v-for="(id, index) in playlist.cipherIds"
                :key="songKeys(playlist)[index]"
                class="library__item library__song"
                :class="{
                  'library__song--versions':
                    (cipherById(id)?.versions.length ?? 0) > 1,
                }"
              >
                <button
                  class="library__drag"
                  :title="$t('components.library.dragToReorder')"
                  :aria-label="$t('components.library.dragToReorder')"
                  @keydown.up.prevent="
                    moveWithKeyboard($event, playlist, index, -1)
                  "
                  @keydown.down.prevent="
                    moveWithKeyboard($event, playlist, index, 1)
                  "
                >
                  <GripVertical :size="16" />
                </button>
                <span class="library__position">{{ index + 1 }}</span>
                <button
                  class="library__song-title"
                  @click="openCipher(id, versionOf(playlist, id))"
                >
                  {{ titleOf(cipherById(id)) }}
                </button>

                <!-- QUAL VERSÃO DA MÚSICA ESTA PLAYLIST TOCA -->
                <select
                  v-if="(cipherById(id)?.versions.length ?? 0) > 1"
                  class="library__version"
                  :value="versionOf(playlist, id)"
                  :aria-label="$t('components.versions.choose')"
                  :title="$t('components.versions.choose')"
                  @change="
                    setPlaylistVersion(
                      playlist,
                      id,
                      ($event.target as HTMLSelectElement).value
                    )
                  "
                >
                  <option
                    v-for="option in versionOptions(cipherById(id))"
                    :key="option.id"
                    :value="option.id"
                  >
                    {{ option.label }}
                  </option>
                </select>

                <div class="library__actions">
                  <TheButton
                    size="sm"
                    variant="ghost"
                    icon
                    class="library__play-from"
                    :title="$t('components.library.playFrom')"
                    :aria-label="$t('components.library.playFrom')"
                    @click="play(playlist, index)"
                  >
                    <Play :size="16" />
                  </TheButton>
                  <TheButton
                    size="sm"
                    variant="ghost"
                    icon
                    class="library__remove-song"
                    :title="$t('components.library.removeFromPlaylist')"
                    :aria-label="$t('components.library.removeFromPlaylist')"
                    @click="removeFromPlaylist(playlist, index)"
                  >
                    <X :size="16" />
                  </TheButton>
                </div>
              </li>
            </VueDraggable>
          </section>
        </TabsContent>
      </template>
    </TabsRoot>
  </Modal>
</template>

<script lang="ts">
import { defineComponent, nextTick } from "vue";
import { mapActions, mapState } from "pinia";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  TabsContent,
  TabsList,
  TabsRoot,
  TabsTrigger,
} from "reka-ui";
import {
  Check,
  ChevronRight,
  Circle,
  CircleCheck,
  Download,
  GripVertical,
  ListChecks,
  ListMusic,
  ListPlus,
  Music,
  Pencil,
  Play,
  Plus,
  Search,
  Share2,
  Trash2,
  Upload,
  X,
} from "lucide-vue-next";
import { VueDraggable } from "vue-draggable-plus";
import { pickFiles } from "@/core/files";
import { pickVersion, versionLabels } from "@/core/versions";
import { readSongFiles, SONG_FILE_ACCEPT } from "@/stores/commands";
import { useLibraryStore } from "@/stores/library";
import { useShareStore } from "@/stores/share";
import { useSongStore } from "@/stores/song";
import { useStageStore } from "@/stores/stage";
import { useUiStore } from "@/stores/ui";
import type { CipherSummary, Playlist } from "@/types/library";

// SEM ACENTO E SEM CAIXA: "joao" ACHA "João"
function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export default defineComponent({
  name: "TheLibrary",

  components: {
    Check,
    ChevronRight,
    CircleCheck,
    CircleIcon: Circle,
    Download,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuPortal,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuRoot,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
    GripVertical,
    ListChecks,
    ListMusic,
    ListPlus,
    Music,
    Pencil,
    Play,
    Plus,
    SearchIcon: Search,
    Share2,
    TabsContent,
    TabsList,
    TabsRoot,
    TabsTrigger,
    Trash2,
    Upload,
    VueDraggable,
    X,
  },

  data() {
    return {
      tab: "ciphers",
      query: "",
      newName: "",
      // A PLAYLIST ABERTA (UMA POR VEZ). undefined: AINDA NÃO MEXEU
      openId: undefined as string | null | undefined,
      editingId: null as string | null,
      editingName: "",
      // A VERSÃO MARCADA NO MENU "ADICIONAR À PLAYLIST" ABERTO
      addVersionId: "",
      selecting: false,
      // NA ORDEM EM QUE FORAM MARCADAS; A EXPORTAÇÃO SEGUE A ORDEM DO ACERVO
      selected: [] as string[],
    };
  },

  computed: {
    ...mapState(useUiStore, ["libraryOpen"]),
    ...mapState(useLibraryStore, [
      "ciphers",
      "playlists",
      "cipherId",
      "loading",
      "loadFailed",
      "transferring",
    ]),
    ...mapState(useShareStore, { findShare: "find" }),

    // COMEÇAM FECHADAS, PARA TODAS CABEREM NA TELA. SE SÓ HÁ UMA, ELA JÁ ABRE
    expandedId(): string | null {
      if (this.openId !== undefined) return this.openId;

      return this.playlists.length == 1 ? this.playlists[0].id : null;
    },

    // SÓ AS QUE AINDA ESTÃO NO ACERVO (UMA MARCADA PODE TER SIDO EXCLUÍDA),
    // NA ORDEM DO ACERVO
    selectedIds(): string[] {
      return this.ciphers
        .filter((cipher) => this.selected.includes(cipher.id))
        .map((cipher) => cipher.id);
    },

    allVisibleSelected(): boolean {
      return (
        !!this.filtered.length &&
        this.filtered.every((cipher) => this.selected.includes(cipher.id))
      );
    },

    someVisibleSelected(): boolean {
      return this.filtered.some((cipher) => this.selected.includes(cipher.id));
    },

    searching(): boolean {
      return !!this.query.trim();
    },

    filtered(): CipherSummary[] {
      const words = normalize(this.query).split(/\s+/).filter(Boolean);

      return this.ciphers.filter((cipher) => {
        const text = normalize(`${cipher.title} ${cipher.artist}`);

        return words.every((word) => text.includes(word));
      });
    },
  },

  watch: {
    libraryOpen(open: boolean) {
      if (!open) return;

      this.query = "";
      this.editingId = null;
      this.stopSelecting();
      this.fetchAll();
      this.loadShares();
    },
  },

  methods: {
    ...mapActions(useUiStore, ["setLibraryOpen"]),
    ...mapActions(useShareStore, { share: "open", loadShares: "load" }),
    ...mapActions(useLibraryStore, [
      "fetchAll",
      "open",
      "remove",
      "removeMany",
      "createPlaylist",
      "updatePlaylist",
      "addToPlaylist",
      "removeFromPlaylist",
      "setPlaylistVersion",
      "moveInPlaylist",
      "reorderPlaylist",
      "deletePlaylist",
      "reorderCiphers",
      "moveCipher",
      "exportAll",
      "exportCiphers",
      "exportPlaylist",
      "importSongs",
    ]),

    // UM OU MAIS ARQUIVOS .json; TODAS AS MÚSICAS DELES ENTRAM NO ACERVO
    async importFiles() {
      const files = await pickFiles({
        accept: SONG_FILE_ACCEPT,
        multiple: true,
      });
      const contents = files.length ? await readSongFiles(files) : null;

      if (contents) await this.importSongs(contents);
    },

    stopSelecting() {
      this.selecting = false;
      this.selected = [];
    },

    // "TODAS" VALE PARA O QUE A BUSCA MOSTRA; AS MARCADAS FORA DELA FICAM
    toggleAllVisible() {
      const visible = this.filtered.map((cipher) => cipher.id);

      this.selected = this.allVisibleSelected
        ? this.selected.filter((id) => !visible.includes(id))
        : [...new Set([...this.selected, ...visible])];
    },

    // BAIXOU: SAI DO MODO SELEÇÃO. FALHOU: CONTINUA, PARA TENTAR DE NOVO
    async exportSelected() {
      if (await this.exportCiphers(this.selectedIds)) this.stopSelecting();
    },

    // EXCLUIU TODAS: SAI DO MODO SELEÇÃO. CANCELOU OU FALHOU: CONTINUA (AS
    // QUE JÁ SAÍRAM SOMEM DA LISTA E DEIXAM DE CONTAR)
    async deleteSelected() {
      if (await this.removeMany(this.selectedIds)) this.stopSelecting();
    },

    cipherById(id: string): CipherSummary | undefined {
      return this.ciphers.find((cipher) => cipher.id == id);
    },

    titleOf(cipher?: CipherSummary): string {
      return cipher?.title || this.$t("components.library.untitled");
    },

    versionOptions(cipher?: CipherSummary): { id: string; label: string }[] {
      const versions = cipher?.versions ?? [];
      const labels = versionLabels(versions, (key) => this.$t(key));

      return versions.map(({ id }, index) => ({ id, label: labels[index] }));
    },

    versionOf(playlist: Playlist, cipherId: string): string | undefined {
      const cipher = this.cipherById(cipherId);

      return (
        cipher && pickVersion(cipher.versions, playlist.versions[cipherId]).id
      );
    },

    // COMEÇA NA ABA ABERTA NO EDITOR, SE FOR DESTA MÚSICA
    resetAddVersion(cipher: CipherSummary) {
      const open =
        cipher.id == this.cipherId ? useSongStore().versionId : undefined;

      this.addVersionId = pickVersion(cipher.versions, open).id;
    },

    // "Tom Jobim · Violão/Guitarra · F · Atualizada em 21/10/2026 11:30"
    details(cipher: CipherSummary): string {
      const date = new Date(cipher.updatedAt).toLocaleString(
        this.$i18n.locale == "enUS" ? "en-US" : "pt-BR",
        { dateStyle: "short", timeStyle: "short" }
      );

      return [
        cipher.artist,
        this.versionOptions(cipher)
          .map(({ label }) => label)
          .join(", "),
        // O TOM É UM SÓ. VERSÕES SALVAS ANTES DISSO PODEM DIVERGIR: NÃO MOSTRA
        cipher.versions.every(({ tone }) => tone == cipher.versions[0].tone) &&
          cipher.versions[0].tone,
        this.$t("components.library.updated", { date }),
      ]
        .filter(Boolean)
        .join(" · ");
    },

    // CHAVE QUE NÃO MUDA QUANDO A MÚSICA TROCA DE LUGAR. CIFRA REPETIDA (DE
    // PLAYLIST ANTIGA) GANHA "#2", "#3"...
    songKeys(playlist: Playlist): string[] {
      const seen: Record<string, number> = {};

      return playlist.cipherIds.map((id) => {
        seen[id] = (seen[id] ?? 0) + 1;

        return `${id}#${seen[id]}`;
      });
    },

    // O FOCO ACOMPANHA A MÚSICA: DÁ PARA CONTINUAR APERTANDO ↑/↓
    async moveWithKeyboard(
      event: KeyboardEvent,
      playlist: Playlist,
      index: number,
      step: -1 | 1
    ) {
      await this.keepFocus(event, index + step, playlist.cipherIds.length, () =>
        this.moveInPlaylist(playlist, index, step)
      );
    },

    async moveCipherWithKeyboard(
      event: KeyboardEvent,
      index: number,
      step: -1 | 1
    ) {
      await this.keepFocus(event, index + step, this.ciphers.length, () =>
        this.moveCipher(index, step)
      );
    },

    // MOVE E LEVA O FOCO PARA A ALÇA DA MÚSICA NA POSIÇÃO NOVA
    async keepFocus(
      event: KeyboardEvent,
      target: number,
      length: number,
      move: () => Promise<unknown> | undefined
    ) {
      const list = (event.currentTarget as HTMLElement).closest("ol");

      if (target < 0 || target >= length) return;

      const moving = move();

      await nextTick();
      list?.children[target]
        ?.querySelector<HTMLElement>(".library__drag")
        ?.focus();
      await moving;
    },

    // A PLAYLIST VAI PARA O PALCO, A PARTIR DA MÚSICA start. O EDITOR FICA
    // COMO ESTÁ
    play(playlist: Playlist, start = 0) {
      this.setLibraryOpen(false);
      useStageStore().playPlaylist(playlist, start);
    },

    async openCipher(id: string, versionId?: string) {
      if (await this.open(id, versionId)) this.setLibraryOpen(false);
    },

    async create() {
      const name = this.newName.trim();

      if (!name) return;

      const id = await this.createPlaylist(name);

      if (id) this.openId = id;
      this.newName = "";
    },

    // ABRIR UMA FECHA A OUTRA. SE A OUTRA ESTAVA ACIMA, O CONTEÚDO SOBE: ROLA
    // JUNTO, PARA O NOME TOCADO CONTINUAR NO MESMO LUGAR DA TELA
    async togglePlaylist(event: MouseEvent, id: string) {
      const header = event.currentTarget as HTMLElement;
      const scroller = header.closest(".modal__body");
      const before = header.getBoundingClientRect().top;

      this.openId = this.expandedId == id ? null : id;
      await nextTick();

      if (scroller) {
        scroller.scrollTop += header.getBoundingClientRect().top - before;
      }
    },

    startRename(playlist: Playlist) {
      this.editingId = playlist.id;
      this.editingName = playlist.name;
      this.$nextTick(() => {
        const [input] = (this.$refs.renameInput as HTMLInputElement[]) ?? [];

        input?.select();
      });
    },

    // ENTER E SAIR DO CAMPO SALVAM; NOME VAZIO OU IGUAL NÃO CHAMA A API
    async rename(playlist: Playlist) {
      if (this.editingId != playlist.id) return;

      const name = this.editingName.trim();

      this.editingId = null;

      if (!name || name == playlist.name) return;

      await this.updatePlaylist(playlist.id, {
        name,
        cipherIds: playlist.cipherIds,
      });
    },
  },
});
</script>

<style lang="scss">
.library {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-height: 320px;

  &__tabs {
    display: flex;
    gap: var(--space-1);
    padding: 3px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
    align-self: flex-start;
  }

  &__tab {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    height: 30px;
    padding: 0 var(--space-3);
    border: none;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;

    &[data-state="active"] {
      background: var(--color-surface);
      color: var(--color-text);
      box-shadow: var(--shadow-sm);
    }
  }

  &__panel {
    // A ROLAGEM É CORRIGIDA EM togglePlaylist: O NAVEGADOR CORRIGIRIA DE NOVO
    overflow-anchor: none;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);

    &:focus-visible {
      outline: none;
    }
  }

  &__status,
  &__hint {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--space-3);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }

  &__status {
    justify-content: center;
    padding: var(--space-6) 0;
    text-align: center;
  }

  &__search,
  &__create input,
  &__rename input {
    height: 36px;
    padding: 0 var(--space-3);
    background: var(--color-surface);
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    font-size: var(--text-sm);

    &:focus-within,
    &:focus {
      border-color: var(--color-accent);
      box-shadow: 0 0 0 3px var(--color-accent-soft);
      outline: none;
    }
  }

  &__toolbar {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);

    @include tablet {
      flex-wrap: wrap;
    }
  }

  &__search {
    flex: 1;
    min-width: 200px;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--color-text-muted);

    input {
      flex: 1;
      min-width: 0;
      border: none;
      background: none;
      color: var(--color-text);
      outline: none;
    }
  }

  &__create {
    display: flex;
    gap: var(--space-2);

    input {
      flex: 1;
      min-width: 0;
    }

    .the-button {
      height: 36px;
    }
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    list-style: none;
  }

  &__item {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);

    &--current {
      border-color: var(--color-accent);
      background: var(--color-accent-soft);
    }
  }

  &__info {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.3;

    strong,
    span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    span {
      color: var(--color-text-muted);
      font-size: var(--text-xs);
    }
  }

  &__item--selected {
    border-color: var(--color-accent);
  }

  &__check,
  &__select-all input {
    flex: none;
    width: 16px;
    height: 16px;
    margin: 0 4px;
    accent-color: var(--color-accent);
    cursor: pointer;
  }

  &__select-all {
    display: inline-flex;
    align-items: center;
    gap: var(--space-1);
    font-size: var(--text-sm);
    white-space: nowrap;
    cursor: pointer;
  }

  &__info--selectable {
    cursor: pointer;
  }

  &__badge {
    flex: none;
    padding: 2px var(--space-2);
    border-radius: var(--radius-full);
    background: var(--color-accent);
    color: var(--color-accent-contrast);
    font-size: var(--text-xs);
    font-weight: 600;

    @include tablet {
      display: none;
    }
  }

  &__actions {
    flex: none;
    display: flex;
    align-items: center;
    gap: var(--space-1);
  }

  // CELULAR: AS AÇÕES VÃO PARA A LINHA DE BAIXO E O NOME FICA LEGÍVEL
  &__cipher,
  &__playlist-header {
    @media (max-width: 480px) {
      flex-wrap: wrap;

      .library__info {
        flex-basis: calc(100% - 60px);
      }

      .library__actions {
        margin-left: auto;
      }
    }
  }

  // JÁ TEM LINK ATIVO
  &__share--active.the-button {
    color: var(--color-accent);
  }

  // CELULAR: "TOCAR" E "IMPORTAR PLAYLIST" SÓ COM O ÍCONE (TÊM title)
  &__play-label,
  &__import-label {
    @media (max-width: 480px) {
      display: none;
    }
  }

  // DENTRO DO MODAL: O MENU PRECISA FICAR ACIMA DELE (.dropdown VEM DEPOIS
  // NO CSS, DAÍ A CLASSE DUPLA)
  &__menu.dropdown {
    z-index: 10000;
  }

  &__menu-label {
    padding: var(--space-1) var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  &__playlist {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
  }

  // GRUDA NO TOPO DO MODAL ENQUANTO A LISTA ROLA: DÁ PARA FECHAR OU TOCAR DE
  // QUALQUER PONTO. AS MARGENS COBREM O padding DO CARTÃO
  &__playlist-header {
    position: sticky;
    top: calc(-1 * var(--space-5));
    z-index: 1;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    margin: calc(-1 * var(--space-3));
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--color-surface-muted);
  }

  &__toggle {
    flex: 1;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-width: 0;
    min-height: 36px;
    padding: 0;
    border: none;
    background: none;
    color: var(--color-text);
    font-size: inherit;
    text-align: left;
    cursor: pointer;

    > svg {
      flex: none;
      color: var(--color-text-muted);
      transition: transform var(--duration-normal);
    }

    &[aria-expanded="true"] > svg {
      transform: rotate(90deg);
    }

    @media (max-width: 480px) {
      flex-basis: 100%;
    }
  }

  &__rename {
    flex: 1;

    input {
      width: 100%;
    }
  }

  &__song {
    padding: var(--space-1) var(--space-2);
    background: var(--color-surface);

    // CELULAR: A VERSÃO E AS AÇÕES VÃO PARA BAIXO DO NOME
    &--versions {
      @media (max-width: 480px) {
        flex-wrap: wrap;

        .library__song-title {
          flex-basis: calc(100% - 80px);
        }

        .library__version {
          max-width: 60%;
          margin-left: auto;
        }
      }
    }
  }

  &__drag {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 28px;
    padding: 0;
    border: none;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--color-text-subtle);
    cursor: grab;
    touch-action: none;

    &:hover,
    &:focus-visible {
      background: var(--color-surface-hover);
      color: var(--color-text);
    }
  }

  // ONDE A MÚSICA ARRASTADA VAI CAIR
  .sortable-ghost {
    opacity: 0.4;
  }

  &__position {
    width: 20px;
    color: var(--color-text-subtle);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    text-align: right;
  }

  &__version {
    flex: none;
    max-width: 40%;
    height: 28px;
    padding: 0 var(--space-1);
    background: var(--color-surface-muted);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm);
    color: var(--color-text);
    font-size: var(--text-xs);
  }

  &__song-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    border: none;
    background: none;
    font-size: var(--text-sm);
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;

    &:hover {
      color: var(--color-accent);
      text-decoration: underline;
    }
  }
}
</style>
