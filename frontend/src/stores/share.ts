import { defineStore } from "pinia";

import { api, ApiError } from "@/core/api";
import type { Share, ShareTarget } from "@/types/library";
import { useConfirmStore } from "./confirm";
import { reportApiError } from "./library";
import { useUiStore } from "./ui";

// LINKS PÚBLICOS (SÓ LEITURA) DAS PLAYLISTS E CIFRAS DO USUÁRIO
export const useShareStore = defineStore("share", {
  state: () => ({
    shares: [] as Share[],
    // O QUE O MODAL DE COMPARTILHAR ESTÁ MOSTRANDO
    target: null as ShareTarget | null,
  }),

  getters: {
    find: (state) => (type: Share["type"], targetId: string) =>
      state.shares.find(
        (share) => share.type == type && share.targetId == targetId
      ),

    current(state): Share | undefined {
      return state.target
        ? this.find(state.target.type, state.target.id)
        : undefined;
    },
  },

  actions: {
    // SEM AVISO DE ERRO: SÓ MARCA NO ACERVO O QUE JÁ TEM LINK
    async load() {
      try {
        this.shares = await api.listShares();
      } catch {
        // O "COMPARTILHAR" FUNCIONA SEM ISSO: A API DEVOLVE O LINK EXISTENTE
      }
    },

    // ABRE O MODAL COM O LINK; NA PRIMEIRA VEZ, CRIA. PEDE À API MESMO QUANDO
    // JÁ TEM UM: ELE PODE TER SIDO DESATIVADO EM OUTRO APARELHO
    async open(target: ShareTarget) {
      this.target = target;
      this.forget(target);

      try {
        const share = await api.createShare(target.type, target.id);

        this.forget(target);
        this.shares.push(share);
      } catch (error) {
        reportApiError(error);
        if (this.target?.id == target.id) this.close();
      }
    },

    close() {
      this.target = null;
    },

    forget(target: ShareTarget) {
      this.shares = this.shares.filter(
        (share) => share.type != target.type || share.targetId != target.id
      );
    },

    async disable() {
      const { target, current } = this;

      if (!target || !current) return;

      const confirmed = await useConfirmStore().ask({
        message: "components.share.disableConfirm",
        confirmLabel: "components.share.disable",
        danger: true,
      });

      if (!confirmed) return;

      try {
        await api.deleteShare(current.token).catch((error) => {
          // JÁ DESATIVADO EM OUTRO LUGAR: O RESULTADO É O MESMO
          if (!(error instanceof ApiError && error.status == 404)) throw error;
        });
      } catch (error) {
        return reportApiError(error);
      }

      this.forget(target);
      this.close();
      useUiStore().showFlash("components.share.disabled");
    },
  },
});
