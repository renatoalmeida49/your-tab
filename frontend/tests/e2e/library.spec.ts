import { test, expect, addFromMenu, answerConfirm, songParts } from "./helpers";
import type { Page } from "@playwright/test";

const SONG = {
  title: "Garota de Ipanema",
  artist: "Tom Jobim",
  instrument: "guitar",
  tuning: ["e", "B", "G", "D", "A", "E"],
  tone: "F",
  parts: [{ id: "p1", type: "textField", info: { text: "Olha que coisa" } }],
};

async function typeTitle(page: Page, title: string): Promise<void> {
  await page.locator(".tab-header__title").click();
  await page.keyboard.type(title);
}

async function openLibrary(page: Page): Promise<void> {
  await page.locator(".account-menu__trigger").click();
  await page.locator(".account-menu__library").click();
}

test.describe("visitante", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("mostra 'Entrar' e o salvar pede login", async ({ page }) => {
    await expect(page.locator(".account-menu__login")).toBeVisible();

    await page.locator(".app-bar__save").click();

    await expect(page.locator(".login")).toBeVisible();
  });

  test("login sem GOOGLE_CLIENT_ID avisa que não está configurado", async ({
    page,
  }) => {
    await page.locator(".account-menu__login").click();

    await expect(page.locator(".google-button__status")).toContainText(
      "GOOGLE_CLIENT_ID"
    );
  });
});

test.describe("logado", () => {
  test.beforeEach(async ({ page, api }) => {
    api.signIn();
    await page.goto("/");
  });

  test("salvar cria a cifra; salvar de novo atualiza a mesma", async ({
    page,
    api,
  }) => {
    const save = page.locator(".app-bar__save");

    await typeTitle(page, "Minha Música");
    await addFromMenu(page, "verse");
    await save.click();

    await expect(save).toHaveText("Salvo");
    expect(api.writes[0]).toMatchObject({
      method: "POST",
      path: "/ciphers",
      body: {
        title: "Minha Música",
        versions: [
          { instrument: "guitar", tone: "C", parts: [{ type: "verse" }] },
        ],
      },
    });

    await typeTitle(page, " 2");
    await expect(save).toHaveText("Salvar");

    await page.keyboard.press("Control+s");

    await expect(save).toHaveText("Salvo");
    expect(api.writes[1]).toMatchObject({
      method: "PUT",
      path: `/ciphers/${api.ciphers[0].id}`,
      body: { title: "Minha Música 2" },
    });
    expect(api.ciphers).toHaveLength(1);
  });

  test("abrir do acervo carrega a música no editor", async ({ page, api }) => {
    api.addCipher(SONG);

    await openLibrary(page);
    await expect(page.locator(".library__cipher")).toContainText(
      "Tom Jobim · Violão/Guitarra · F"
    );
    await page.locator(".library__open").click();

    await expect(page.locator(".library")).toHaveCount(0);
    await expect(page.locator(".tab-header__title")).toHaveText(SONG.title);
    expect(await songParts(page)).toEqual(["text:Olha que coisa"]);
    await expect(page.locator(".app-bar__save")).toHaveText("Salvo");

    // A MÚSICA ABERTA NÃO DESFAZ PARA A ANTERIOR
    await expect(page.locator(".app-bar__undo")).toBeDisabled();
  });

  test("abrir com alterações não salvas pergunta antes", async ({
    page,
    api,
  }) => {
    api.addCipher(SONG);
    await typeTitle(page, "Rascunho");

    await openLibrary(page);
    await page.locator(".library__open").click();
    await answerConfirm(page, false);

    await expect(page.locator(".tab-header__title")).toHaveText("Rascunho");

    await page.locator(".library__open").click();
    await answerConfirm(page, true);

    await expect(page.locator(".tab-header__title")).toHaveText(SONG.title);
  });

  test("o vínculo com a cifra sobrevive ao reload", async ({ page, api }) => {
    api.addCipher(SONG);
    await openLibrary(page);
    await page.locator(".library__open").click();

    await page.reload();

    await expect(page.locator(".app-bar__save")).toHaveText("Salvo");
    await typeTitle(page, "!");
    await page.locator(".app-bar__save").click();

    await expect(page.locator(".app-bar__save")).toHaveText("Salvo");
    expect(api.writes.at(-1)).toMatchObject({
      method: "PUT",
      path: `/ciphers/${api.ciphers[0].id}`,
    });
  });

  test("excluir a cifra aberta deixa a música no editor como nova", async ({
    page,
    api,
  }) => {
    api.addCipher(SONG);
    await openLibrary(page);
    await page.locator(".library__open").click();

    await openLibrary(page);
    await page.locator(".library__delete").click();
    await answerConfirm(page, true);

    await expect(page.locator(".library__cipher")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(".tab-header__title")).toHaveText(SONG.title);
    await expect(page.locator(".app-bar__save")).toHaveText("Salvar");
  });

  test("nova música a partir de uma cifra salva não pergunta", async ({
    page,
    api,
  }) => {
    api.addCipher(SONG);
    await openLibrary(page);
    await page.locator(".library__open").click();

    await page.locator(".app-bar__new-song").click();

    await expect(page.locator(".confirm")).toHaveCount(0);
    expect(await songParts(page)).toEqual([]);
    await expect(page.locator(".app-bar__save")).toHaveText("Salvar");
  });

  test("playlist: criar, adicionar, reordenar e tirar cifras", async ({
    page,
    api,
  }) => {
    api.addCipher({ ...SONG, title: "Primeira" });
    api.addCipher({ ...SONG, title: "Segunda" });
    const songs = page.locator(".library__song-title");

    await openLibrary(page);
    await page.locator(".library__tab-playlists").click();
    await page.getByPlaceholder("Nome da nova playlist").fill("Luau");
    await page.keyboard.press("Enter");
    await expect(page.locator(".library__playlist")).toContainText("Luau");

    await page.locator(".library__tab-ciphers").click();
    for (const index of [0, 1]) {
      await page.locator(".library__add").nth(index).click();
      await page.locator(".library__add-item", { hasText: "Luau" }).click();
      await expect(page.locator(".library__menu")).toHaveCount(0);
      // O AVISO ANTERIOR AINDA PODE ESTAR SAINDO
      await expect(page.locator(".toast").last()).toContainText(
        "Adicionada à playlist Luau"
      );
    }

    // JÁ ESTÁ NA PLAYLIST: A OPÇÃO APARECE, MAS DESABILITADA
    await page.locator(".library__add").first().click();
    await expect(
      page.locator(".library__add-item", { hasText: "Luau" })
    ).toHaveAttribute("data-disabled");
    await page.keyboard.press("Escape");

    await page.locator(".library__tab-playlists").click();
    await expect(songs).toHaveText(["Segunda", "Primeira"]);

    // ARRASTA A PRIMEIRA PARA BAIXO DA SEGUNDA
    await page
      .locator(".library__drag")
      .first()
      .dragTo(page.locator(".library__song").nth(1), {
        targetPosition: { x: 40, y: 20 },
      });
    await expect(songs).toHaveText(["Primeira", "Segunda"]);
    await expect
      .poll(() => api.playlists[0].cipherIds)
      .toEqual([api.ciphers[1].id, api.ciphers[0].id]);

    await page.locator(".library__remove-song").first().click();
    await expect(songs).toHaveText(["Segunda"]);
    expect(api.playlists[0]).toMatchObject({
      name: "Luau",
      cipherIds: [api.ciphers[0].id],
    });
  });

  test("playlist: ↑/↓ na alça reordenam e o foco acompanha a música", async ({
    page,
    api,
  }) => {
    const first = api.addCipher({ ...SONG, title: "Primeira" });
    const second = api.addCipher({ ...SONG, title: "Segunda" });
    const third = api.addCipher({ ...SONG, title: "Terceira" });
    api.addPlaylist("Luau", [first.id, second.id, third.id]);
    const songs = page.locator(".library__song-title");

    await openLibrary(page);
    await page.locator(".library__tab-playlists").click();
    await page.locator(".library__drag").first().focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");

    await expect(songs).toHaveText(["Segunda", "Terceira", "Primeira"]);
    await expect(page.locator(".library__drag").nth(2)).toBeFocused();

    // NA PONTA NÃO FAZ NADA
    await page.keyboard.press("ArrowDown");
    await expect(songs).toHaveText(["Segunda", "Terceira", "Primeira"]);
    await expect
      .poll(() => api.playlists[0].cipherIds)
      .toEqual([second.id, third.id, first.id]);
  });

  test("playlists grandes: fechadas, abrem uma por vez e não rolam a tela", async ({
    page,
    api,
  }) => {
    const ids = Array.from(
      { length: 25 },
      (_, index) => api.addCipher({ ...SONG, title: `Música ${index}` }).id
    );
    // A MAIS NOVA VEM PRIMEIRO, COMO NA API
    api.addPlaylist("Luau", ids);
    api.addPlaylist("Show", ids);

    await openLibrary(page);
    await page.locator(".library__tab-playlists").click();

    const toggles = page.locator(".library__toggle");
    const songs = page.locator(".library__song");

    await expect(toggles).toHaveCount(2);
    await expect(songs).toHaveCount(0);
    await expect(toggles.nth(1)).toBeInViewport();

    // NO FIM DA PRIMEIRA, O CABEÇALHO DELA CONTINUA À VISTA
    await toggles.nth(0).click();
    await expect(songs).toHaveCount(25);
    await songs.nth(24).scrollIntoViewIfNeeded();
    await expect(toggles.nth(0)).toBeInViewport();

    // ABRIR A SEGUNDA FECHA A PRIMEIRA, E O NOME DELA NÃO SAI DA TELA
    await toggles.nth(1).click();
    await expect(toggles.nth(0)).toHaveAttribute("aria-expanded", "false");
    await expect(songs).toHaveCount(25);
    await expect(toggles.nth(1)).toBeInViewport();
    await expect(songs.nth(0)).toBeInViewport();

    // FECHAR DO FIM DA LISTA VOLTA A MOSTRAR AS DUAS
    await songs.nth(24).scrollIntoViewIfNeeded();
    await toggles.nth(1).click();
    await expect(songs).toHaveCount(0);
    await expect(toggles.nth(0)).toBeInViewport();
  });

  test("playlist: se a API recusar, a ordem volta", async ({ page, api }) => {
    const first = api.addCipher({ ...SONG, title: "Primeira" });
    const second = api.addCipher({ ...SONG, title: "Segunda" });
    api.addPlaylist("Luau", [first.id, second.id]);
    api.expectedStatuses.push(500);
    await page.route("**/api/playlists/*", (route) =>
      route.request().method() == "PUT"
        ? route.fulfill({ status: 500, body: "" })
        : route.fallback()
    );
    const songs = page.locator(".library__song-title");

    await openLibrary(page);
    await page.locator(".library__tab-playlists").click();
    await page.locator(".library__drag").first().focus();
    await page.keyboard.press("ArrowDown");

    await expect(page.locator(".toast--error")).toBeVisible();
    await expect(songs).toHaveText(["Primeira", "Segunda"]);
  });

  test("acervo: arrastar e ↑/↓ reordenam as cifras", async ({ page, api }) => {
    const first = api.addCipher({ ...SONG, title: "Primeira" });
    const second = api.addCipher({ ...SONG, title: "Segunda" });
    const third = api.addCipher({ ...SONG, title: "Terceira" });
    const titles = page.locator(".library__cipher strong");
    const handles = page.locator(".library__cipher .library__drag");

    await openLibrary(page);
    await expect(titles).toHaveText(["Terceira", "Segunda", "Primeira"]);

    // ARRASTA A PRIMEIRA PARA BAIXO DA SEGUNDA
    await handles.first().dragTo(page.locator(".library__cipher").nth(1), {
      targetPosition: { x: 40, y: 30 },
    });
    await expect(titles).toHaveText(["Segunda", "Terceira", "Primeira"]);
    await expect
      .poll(() => api.ciphers.map((cipher) => cipher.id))
      .toEqual([second.id, third.id, first.id]);

    await handles.nth(2).focus();
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");

    await expect(titles).toHaveText(["Primeira", "Segunda", "Terceira"]);
    await expect(handles.first()).toBeFocused();
    await expect
      .poll(() => api.ciphers.map((cipher) => cipher.id))
      .toEqual([first.id, second.id, third.id]);

    // BUSCANDO NÃO DÁ PARA REORDENAR
    await page.getByPlaceholder("Buscar").fill("Seg");
    await expect(titles).toHaveText(["Segunda"]);
    await expect(handles).toHaveCount(0);
  });

  test("acervo: salvar a cifra aberta não muda a ordem", async ({
    page,
    api,
  }) => {
    api.addCipher({ ...SONG, title: "Primeira" });
    api.addCipher({ ...SONG, title: "Segunda" });
    const titles = page.locator(".library__cipher strong");

    await openLibrary(page);
    await page.locator(".library__open").nth(1).click();
    await typeTitle(page, " editada");
    await page.keyboard.press("Control+s");
    await expect(page.locator(".app-bar__save")).toHaveText("Salvo");

    await openLibrary(page);
    await expect(titles).toHaveText(["Segunda", "Primeira editada"]);
  });

  test("acervo: se a API recusar, a ordem volta", async ({ page, api }) => {
    api.addCipher({ ...SONG, title: "Primeira" });
    api.addCipher({ ...SONG, title: "Segunda" });
    api.expectedStatuses.push(500);
    await page.route("**/api/ciphers/order", (route) =>
      route.fulfill({ status: 500, body: "" })
    );
    const titles = page.locator(".library__cipher strong");

    await openLibrary(page);
    await page.locator(".library__cipher .library__drag").first().focus();
    await page.keyboard.press("ArrowDown");

    await expect(page.locator(".toast--error")).toBeVisible();
    await expect(titles).toHaveText(["Segunda", "Primeira"]);
  });

  test("sair pede confirmação; cancelar mantém a sessão", async ({
    page,
    api,
  }) => {
    await page.locator(".account-menu__trigger").click();
    await page.locator(".account-menu__logout").click();
    await answerConfirm(page, false);

    await expect(page.locator(".account-menu__trigger")).toBeVisible();
    expect(api.user).not.toBeNull();
  });

  test("sair pela paleta também pede confirmação", async ({ page }) => {
    await page.keyboard.press("Control+k");
    await page.locator(".palette__input").fill("Sair da conta");
    await page.keyboard.press("Enter");
    await answerConfirm(page, true);

    await expect(page.locator(".account-menu__login")).toBeVisible();
  });

  test("sair volta para visitante e mantém a música", async ({ page }) => {
    await typeTitle(page, "Fica");

    await page.locator(".account-menu__trigger").click();
    await page.locator(".account-menu__logout").click();
    await answerConfirm(page, true);

    await expect(page.locator(".account-menu__login")).toBeVisible();
    await expect(page.locator(".tab-header__title")).toHaveText("Fica");
  });

  test("sessão expirada avisa ao salvar", async ({ page, api }) => {
    api.user = null;
    api.expectedStatuses.push(401);

    await page.locator(".app-bar__save").click();

    await expect(page.locator(".toast--error")).toContainText(
      "Sua sessão expirou"
    );
    await expect(page.locator(".account-menu__login")).toBeVisible();
  });
});
