import type { Page, Route } from "@playwright/test";

// A API (backend/) EM MEMÓRIA, PARA OS E2E NÃO DEPENDEREM DO SERVIDOR NEM DO
// GOOGLE. COMEÇA SEM SESSÃO (VISITANTE); signIn() SIMULA UM LOGIN JÁ FEITO

interface Doc {
  id: string;
  createdAt: string;
  updatedAt: string;
  [field: string]: unknown;
}

const USER = {
  id: "u1",
  email: "ana@exemplo.com",
  name: "Ana",
  picture: null,
};

export class FakeApi {
  user: typeof USER | null = null;
  googleClientId = "";
  ciphers: Doc[] = [];
  playlists: Doc[] = [];
  shares: { token: string; type: string; targetId: string }[] = [];
  // CORPO DE CADA ESCRITA, PARA OS TESTES CONFERIREM O QUE O APP ENVIOU
  writes: { method: string; path: string; body: unknown }[] = [];
  // RESPOSTAS DE ERRO QUE O TESTE ESPERA: O NAVEGADOR AS LOGA NO CONSOLE
  // ("Failed to load resource"), E O FIXTURE NÃO DEVE CONTAR COMO FALHA
  expectedStatuses: number[] = [];
  private lastId = 0;

  signIn(): this {
    this.user = USER;
    return this;
  }

  // COMO A API: CIFRA SEM versions (FORMATO ANTIGO) É LIDA COMO UMA VERSÃO SÓ
  addCipher(fields: Record<string, unknown>): Doc {
    const { title, artist, versions, ...version } = fields;
    const doc = this.create({
      title,
      artist,
      versions: versions ?? [{ id: "v1", name: "", ...version }],
    });

    this.ciphers.unshift(doc);
    return doc;
  }

  addPlaylist(
    name: string,
    cipherIds: string[],
    versions: Record<string, string> = {}
  ): Doc {
    const doc = this.create({ name, cipherIds, versions });

    this.playlists.unshift(doc);
    return doc;
  }

  addShare(type: "playlist" | "cipher", targetId: string): string {
    const found = this.shares.find(
      (share) => share.type == type && share.targetId == targetId
    );

    if (found) return found.token;

    const token = `token${++this.lastId}`;

    this.shares.push({ token, type, targetId });
    return token;
  }

  // O QUE O LINK MOSTRA (null: NÃO EXISTE OU FOI DESATIVADO)
  private shared(token: string) {
    const share = this.shares.find((item) => item.token == token);

    if (!share) return null;

    const playlist = this.playlists.find((doc) => doc.id == share.targetId);
    const cipherIds = (playlist?.cipherIds as string[]) ?? [share.targetId];
    const ciphers = this.ciphers.filter((doc) => cipherIds.includes(doc.id));

    return {
      type: share.type,
      name: playlist?.name ?? ciphers[0].title,
      cipherIds,
      versions: playlist?.versions ?? {},
      ciphers,
    };
  }

  async install(page: Page): Promise<void> {
    await page.route("**/api/**", (route) => this.handle(route));
  }

  private create(fields: Record<string, unknown>): Doc {
    const now = new Date(
      Date.UTC(2026, 9, 21, 12, ++this.lastId)
    ).toISOString();

    return {
      ...fields,
      id: `id${this.lastId}`,
      createdAt: now,
      updatedAt: now,
    };
  }

  private async handle(route: Route): Promise<void> {
    const request = route.request();
    const method = request.method();
    const path = new URL(request.url()).pathname.replace(/^\/api/, "");
    const body = request.postDataJSON?.() ?? null;
    const json = (status: number, data?: unknown) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: data === undefined ? "" : JSON.stringify(data),
      });

    if (method != "GET") this.writes.push({ method, path, body });

    if (path == "/auth/config") {
      return json(200, { googleClientId: this.googleClientId });
    }
    if (path == "/auth/me") return json(200, { user: this.user });
    if (path == "/auth/logout") {
      this.user = null;
      return json(204);
    }

    if (path.startsWith("/shared/")) {
      const content = this.shared(path.split("/")[2]);

      return content
        ? json(200, content)
        : json(404, { error: "Link não encontrado" });
    }

    if (!this.user) return json(401, { error: "Não autenticado" });

    const [, collection, id] = path.split("/");

    if (collection == "shares") {
      if (method == "GET") return json(200, this.shares);
      if (method == "POST") {
        const token = this.addShare(body.type, body.targetId);

        return json(
          200,
          this.shares.find((share) => share.token == token)
        );
      }

      this.shares = this.shares.filter((share) => share.token != id);
      return json(204);
    }

    const list =
      collection == "ciphers"
        ? this.ciphers
        : collection == "playlists"
          ? this.playlists
          : null;

    if (!list) return json(404, { error: "Rota não encontrada" });

    if (collection == "ciphers" && id == "order" && method == "PUT") {
      const ids = (body as { ids: string[] }).ids;
      const sorted = ids
        .map((item) => this.ciphers.find((doc) => doc.id == item))
        .filter((doc) => doc !== undefined);

      if (sorted.length != this.ciphers.length || ids.length != sorted.length) {
        return json(409, { error: "O acervo mudou; recarregue" });
      }

      this.ciphers = sorted;
      return json(204);
    }

    const index = list.findIndex((doc) => doc.id == id);

    if (!id && method == "GET") {
      return json(
        200,
        collection == "ciphers"
          ? list.map((doc) => ({
              ...doc,
              versions: (doc.versions as Record<string, unknown>[]).map(
                ({ id, name, instrument, tone }) => ({
                  id,
                  name,
                  instrument,
                  tone,
                })
              ),
            }))
          : list
      );
    }
    if (!id && method == "POST") {
      if (collection == "ciphers" && !body.versions) {
        return json(400, { error: "Dados inválidos" });
      }

      const doc = this.create(
        collection == "playlists" ? { versions: {}, ...body } : body
      );

      list.unshift(doc);
      return json(201, doc);
    }
    if (index < 0) return json(404, { error: "Não encontrado" });

    if (method == "GET") return json(200, list[index]);
    if (method == "PUT") {
      list[index] = {
        ...list[index],
        ...body,
        updatedAt: new Date().toISOString(),
      };
      return json(200, list[index]);
    }
    if (method == "DELETE") {
      list.splice(index, 1);
      for (const playlist of this.playlists) {
        playlist.cipherIds = (playlist.cipherIds as string[]).filter(
          (item) => item != id
        );
      }
      return json(204);
    }

    return json(405, { error: "Método não suportado" });
  }
}
