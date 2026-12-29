import { readFile } from "node:fs/promises";
import type { Download, Page } from "@playwright/test";
import {
  test,
  expect,
  addFromMenu,
  answerConfirm,
  songParts,
  textFields,
} from "./helpers";

const SONG = {
  title: "Segredos",
  artist: "Frejat",
  instrument: "guitar",
  tuning: ["e", "B", "G", "D", "A", "E"],
  tone: "G",
  parts: [
    { id: "p1", type: "verse", info: { chords: "G      D" } },
    { id: "p2", type: "textField", info: { text: "Eu procuro um amor" } },
  ],
};

const OTHER = { ...SONG, title: "Proud Mary", artist: "Creedence", tone: "D" };

// A MÚSICA NO FORMATO 2 DO ARQUIVO
function exported({ title, artist, ...version }: typeof SONG) {
  return { title, artist, versions: [{ id: "v1", name: "", ...version }] };
}

function fileOf(...songs: object[]): string {
  return JSON.stringify({
    app: "tab-builder",
    version: 1,
    exportedAt: "2026-10-22T15:00:00.000Z",
    songs,
  });
}

async function contentOf(download: Download) {
  return JSON.parse(await readFile(await download.path(), "utf8"));
}

// ESCOLHE O ARQUIVO NO SELETOR QUE A AÇÃO ABRE
async function chooseFile(
  page: Page,
  action: () => Promise<void>,
  ...contents: string[]
) {
  const chooser = page.waitForEvent("filechooser");

  await action();
  await (
    await chooser
  ).setFiles(
    contents.map((content, index) => ({
      name: `musica-${index}.json`,
      mimeType: "application/json",
      buffer: Buffer.from(content),
    }))
  );
}

async function runCommand(page: Page, label: string) {
  await page.keyboard.press("ControlOrMeta+k");
  await page.locator(".palette__input").fill(label);
  await page.keyboard.press("Enter");
}

function openFromPalette(page: Page) {
  return () => runCommand(page, "Abrir arquivo de música");
}

test.describe("arquivo de música no editor", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("baixa a música atual como .json pela janela de download", async ({
    page,
  }) => {
    await page.locator(".tab-header__title").click();
    await page.keyboard.type("Minha Música");
    await addFromMenu(page, "textField");
    await page.keyboard.type("primeira linha");

    await page.locator(".app-bar__export").click();
    const downloading = page.waitForEvent("download");
    await page.locator(".export__download-file").click();
    const download = await downloading;

    expect(download.suggestedFilename()).toBe("Minha Música.json");

    const file = await contentOf(download);
    expect(file).toMatchObject({ app: "tab-builder", version: 2 });
    expect(file.songs).toHaveLength(1);
    expect(file.songs[0]).toMatchObject({
      title: "Minha Música",
      versions: [
        {
          instrument: "guitar",
          parts: [{ type: "textField", info: { text: "primeira linha" } }],
        },
      ],
    });
  });

  test("abre um arquivo pela paleta, com título, tom e partes", async ({
    page,
  }) => {
    await chooseFile(page, openFromPalette(page), fileOf(SONG));

    await expect(page.locator(".tab-header__title")).toHaveText("Segredos");
    await expect(page.locator(".tab-header__artist")).toHaveText("Frejat");
    await expect(page.locator(".tab-header__tone")).toHaveText("G");
    expect(await songParts(page)).toEqual(["verse", "text:Eu procuro um amor"]);
    await expect(page.locator(".toast")).toContainText(
      "Música aberta do arquivo"
    );

    // ABERTA COMO MÚSICA NOVA: O DESFAZER NÃO VOLTA PARA A ANTERIOR
    await expect(page.locator(".app-bar__undo")).toBeDisabled();
  });

  test("baixar e abrir de volta devolve a mesma música", async ({ page }) => {
    await chooseFile(page, openFromPalette(page), fileOf(SONG));

    const downloading = page.waitForEvent("download");
    await runCommand(page, "Baixar arquivo da música");
    const file = await contentOf(await downloading);

    // LIDO NO FORMATO 1, BAIXADO NO 2
    expect(file.songs).toEqual([exported(SONG)]);
  });

  test("com música não salva no editor, pergunta antes de abrir", async ({
    page,
  }) => {
    await addFromMenu(page, "textField");
    await page.keyboard.type("rascunho");

    await chooseFile(page, openFromPalette(page), fileOf(SONG));
    await answerConfirm(page, false);
    expect(await songParts(page)).toEqual(["text:rascunho"]);

    await chooseFile(page, openFromPalette(page), fileOf(SONG));
    await answerConfirm(page, true);
    await expect(page.locator(".tab-header__title")).toHaveText("Segredos");
  });

  test("arquivo com várias músicas abre a primeira e avisa", async ({
    page,
  }) => {
    await chooseFile(page, openFromPalette(page), fileOf(SONG, OTHER));

    await expect(page.locator(".tab-header__title")).toHaveText("Segredos");
    await expect(page.locator(".toast")).toContainText("2 músicas");
  });

  test("arquivo inválido avisa e não muda a música", async ({ page }) => {
    await addFromMenu(page, "textField");
    await page.keyboard.type("fica");

    await chooseFile(page, openFromPalette(page), "Am G C F");

    await expect(page.locator(".toast--error")).toContainText(
      "Arquivo inválido"
    );
    expect(await songParts(page)).toEqual(["text:fica"]);
    await expect(textFields(page)).toHaveCount(1);
  });
});

test.describe("arquivo de músicas no acervo", () => {
  test.beforeEach(async ({ page, api }) => {
    api.signIn();
    await page.goto("/");
  });

  async function openLibrary(page: Page) {
    await page.locator(".account-menu__trigger").click();
    await page.locator(".account-menu__library").click();
  }

  test("exportar tudo baixa todas as cifras num arquivo", async ({
    page,
    api,
  }) => {
    api.addCipher(SONG);
    api.addCipher(OTHER);
    await openLibrary(page);
    await expect(page.locator(".library__cipher")).toHaveCount(2);

    const downloading = page.waitForEvent("download");
    await page.locator(".library__export").click();
    const download = await downloading;

    expect(download.suggestedFilename()).toMatch(
      /^tab-builder-\d{4}-\d{2}-\d{2}\.json$/
    );
    const file = await contentOf(download);
    expect(file.songs).toEqual(
      expect.arrayContaining([SONG, OTHER].map(exported))
    );
    expect(file.songs).toHaveLength(2);
  });

  test("exportar selecionadas baixa só as marcadas, na ordem do acervo", async ({
    page,
    api,
  }) => {
    const THIRD = { ...SONG, title: "Terceira" };
    api.addCipher(SONG);
    api.addCipher(OTHER);
    api.addCipher(THIRD);
    await openLibrary(page);

    const exportSelected = page.locator(".library__export-selected");
    const checks = page.locator(".library__check");

    await page.locator(".library__select").click();
    await expect(exportSelected).toBeDisabled();
    await expect(page.locator(".library__drag")).toHaveCount(0);

    // MARCA PELA CAIXA E PELO NOME, FORA DA ORDEM DO ACERVO
    await checks.nth(2).check();
    await page
      .locator(".library__cipher strong", { hasText: "Terceira" })
      .click();
    await expect(exportSelected).toHaveText("Exportar (2)");

    const downloading = page.waitForEvent("download");
    await exportSelected.click();
    const download = await downloading;

    expect(download.suggestedFilename()).toMatch(
      /^tab-builder-\d{4}-\d{2}-\d{2}\.json$/
    );
    expect((await contentOf(download)).songs).toEqual(
      [THIRD, SONG].map(exported)
    );
    // BAIXOU: SAI DA SELEÇÃO
    await expect(page.locator(".library__select")).toBeVisible();
    await expect(checks).toHaveCount(0);
  });

  test("selecionar: 'Todas' vale para o que a busca mostra", async ({
    page,
    api,
  }) => {
    api.addCipher(SONG);
    api.addCipher(OTHER);
    await openLibrary(page);

    const all = page.locator(".library__select-all input");
    const exportSelected = page.locator(".library__export-selected");

    await page.locator(".library__select").click();
    await page.getByPlaceholder("Buscar").fill("Proud");
    await all.check();
    await expect(exportSelected).toHaveText("Exportar (1)");

    await page.getByPlaceholder("Buscar").fill("");
    await expect(page.locator(".library__check:checked")).toHaveCount(1);
    await all.check();
    await expect(exportSelected).toHaveText("Exportar (2)");
    await all.uncheck();
    await expect(exportSelected).toHaveText("Exportar (0)");

    // UMA SÓ: O ARQUIVO LEVA O NOME DA MÚSICA
    await page.locator(".library__check").first().check();
    const downloading = page.waitForEvent("download");
    await exportSelected.click();
    expect((await downloading).suggestedFilename()).toBe(
      "Proud Mary - Creedence.json"
    );
  });

  test("selecionar: exclui as marcadas, também das playlists", async ({
    page,
    api,
  }) => {
    const first = api.addCipher(SONG);
    const second = api.addCipher(OTHER);
    const third = api.addCipher({ ...SONG, title: "Terceira" });
    api.addPlaylist("Show", [first.id, second.id, third.id]);
    await openLibrary(page);

    const deleteSelected = page.locator(".library__delete-selected");

    await page.locator(".library__select").click();
    await expect(deleteSelected).toBeDisabled();

    await page.locator(".library__check").nth(0).check();
    await page.locator(".library__check").nth(1).check();
    await expect(deleteSelected).toHaveText("Excluir (2)");

    // CANCELAR A PERGUNTA NÃO EXCLUI NEM SAI DA SELEÇÃO
    await deleteSelected.click();
    await expect(page.locator(".confirm__message")).toContainText(
      "Excluir 2 cifras do acervo?"
    );
    await answerConfirm(page, false);
    await expect(page.locator(".library__cipher")).toHaveCount(3);
    await expect(deleteSelected).toHaveText("Excluir (2)");

    await deleteSelected.click();
    await answerConfirm(page, true);

    await expect(page.locator(".toast")).toContainText("Cifras excluídas: 2");
    await expect(page.locator(".library__cipher")).toHaveCount(1);
    await expect(page.locator(".library__cipher strong")).toHaveText(
      SONG.title
    );
    // EXCLUIU: SAI DA SELEÇÃO
    await expect(page.locator(".library__check")).toHaveCount(0);
    expect(api.ciphers.map((cipher) => cipher.id)).toEqual([first.id]);
    expect(api.playlists[0].cipherIds).toEqual([first.id]);

    await page.locator(".library__tab-playlists").click();
    await expect(page.locator(".library__song")).toHaveCount(1);
  });

  test("cancelar a seleção desmarca tudo", async ({ page, api }) => {
    api.addCipher(SONG);
    await openLibrary(page);

    await page.locator(".library__select").click();
    await page.locator(".library__check").check();
    await page.locator(".library__select-cancel").click();
    await expect(page.locator(".library__check")).toHaveCount(0);

    await page.locator(".library__select").click();
    await expect(page.locator(".library__check")).not.toBeChecked();
  });

  test("importar traz as músicas de vários arquivos para o acervo", async ({
    page,
    api,
  }) => {
    await openLibrary(page);
    await expect(page.locator(".library__export")).toHaveCount(0);

    await chooseFile(
      page,
      () => page.locator(".library__import").click(),
      fileOf(SONG, OTHER),
      fileOf({ ...SONG, title: "Terceira" })
    );

    await expect(page.locator(".library__cipher")).toHaveCount(3);
    await expect(page.locator(".toast")).toContainText(
      "Músicas importadas para o acervo: 3"
    );
    expect(api.ciphers.map((cipher) => cipher.title).sort()).toEqual([
      "Proud Mary",
      "Segredos",
      "Terceira",
    ]);
  });

  test("baixar a playlist leva as cifras na ordem dela e o nome", async ({
    page,
    api,
  }) => {
    const first = api.addCipher(SONG);
    const second = api.addCipher(OTHER);
    api.addPlaylist("Luau", [second.id, first.id, second.id]);
    await openLibrary(page);
    await page.locator(".library__tab-playlists").click();

    const downloading = page.waitForEvent("download");
    await page.locator(".library__export-playlist").click();
    const download = await downloading;

    expect(download.suggestedFilename()).toBe("Luau.json");
    const file = await contentOf(download);
    expect(file.playlist).toBe("Luau");
    // A REPETIDA SAI UMA VEZ SÓ
    expect(file.songs).toEqual([OTHER, SONG].map(exported));
  });

  test("playlist vazia não tem o que baixar", async ({ page, api }) => {
    api.addPlaylist("Vazia", []);
    await openLibrary(page);
    await page.locator(".library__tab-playlists").click();

    await expect(page.locator(".library__export-playlist")).toBeDisabled();
  });

  test("importar arquivo de playlist recria a playlist", async ({
    page,
    api,
  }) => {
    await openLibrary(page);

    await chooseFile(
      page,
      () => page.locator(".library__import").click(),
      JSON.stringify({ ...JSON.parse(fileOf(SONG, OTHER)), playlist: "Luau" })
    );

    await expect(page.locator(".toast")).toContainText(
      "Playlist Luau importada com 2 músicas"
    );
    expect(api.playlists).toHaveLength(1);
    expect(api.playlists[0].name).toBe("Luau");
    const titles = (api.playlists[0].cipherIds as string[]).map(
      (id) => api.ciphers.find((cipher) => cipher.id == id)?.title
    );
    expect(titles).toEqual(["Segredos", "Proud Mary"]);

    await page.locator(".library__tab-playlists").click();
    await expect(page.locator(".library__song-title")).toHaveText([
      "Segredos",
      "Proud Mary",
    ]);
  });

  test("a aba Playlists também importa o arquivo da playlist", async ({
    page,
    api,
  }) => {
    await openLibrary(page);
    await page.locator(".library__tab-playlists").click();

    await chooseFile(
      page,
      () => page.locator(".library__import-playlist").click(),
      JSON.stringify({ ...JSON.parse(fileOf(SONG, OTHER)), playlist: "Luau" })
    );

    await expect(page.locator(".library__playlist")).toContainText("Luau");
    await expect(page.locator(".library__song-title")).toHaveText([
      "Segredos",
      "Proud Mary",
    ]);
    // O BOTÃO FICA NO FORMULÁRIO DE CRIAR PLAYLIST: NÃO PODE ENVIÁ-LO
    expect(api.playlists).toHaveLength(1);
  });

  test("música idêntica a uma do acervo não é duplicada", async ({
    page,
    api,
  }) => {
    const existing = api.addCipher(SONG);
    await openLibrary(page);
    await expect(page.locator(".library__cipher")).toHaveCount(1);

    // OS ids DAS PARTES NÃO CONTAM: SÓ O CONTEÚDO
    const sameContent = {
      ...SONG,
      parts: SONG.parts.map((part, index) => ({ ...part, id: `n${index}` })),
    };

    await chooseFile(
      page,
      () => page.locator(".library__import").click(),
      JSON.stringify({
        ...JSON.parse(fileOf(sameContent, OTHER)),
        playlist: "Luau",
      })
    );

    await expect(page.locator(".toast")).toContainText(
      "Playlist Luau importada com 2 músicas (1 já estavam no acervo)"
    );
    expect(api.ciphers.map((cipher) => cipher.title).sort()).toEqual([
      "Proud Mary",
      "Segredos",
    ]);
    expect(api.playlists[0].cipherIds).toContain(existing.id);
    await expect(page.locator(".library__cipher")).toHaveCount(2);
  });

  test("a mesma música com conteúdo diferente entra como cifra nova", async ({
    page,
    api,
  }) => {
    api.addCipher(SONG);
    await openLibrary(page);

    const edited = {
      ...SONG,
      parts: [
        SONG.parts[0],
        { ...SONG.parts[1], info: { text: "Outra letra" } },
      ],
    };

    await chooseFile(
      page,
      () => page.locator(".library__import").click(),
      fileOf(edited)
    );

    await expect(page.locator(".toast")).toContainText(
      "Músicas importadas para o acervo: 1"
    );
    expect(api.ciphers).toHaveLength(2);
  });

  test("importar de novo o mesmo arquivo não duplica nada", async ({
    page,
    api,
  }) => {
    await openLibrary(page);

    for (let round = 0; round < 2; round++) {
      await chooseFile(
        page,
        () => page.locator(".library__import").click(),
        fileOf(SONG, OTHER)
      );
      // O AVISO DA PRIMEIRA AINDA PODE ESTAR SUMINDO QUANDO O SEGUNDO APARECE
      await expect(
        page.locator(".toast", {
          hasText: round
            ? "Já estavam lá: 2"
            : "Músicas importadas para o acervo: 2",
        })
      ).toBeVisible();
    }

    expect(api.ciphers).toHaveLength(2);
  });

  test("importar arquivo inválido não cria nada", async ({ page, api }) => {
    await openLibrary(page);

    await chooseFile(
      page,
      () => page.locator(".library__import").click(),
      fileOf(SONG),
      JSON.stringify({ app: "tab-builder", version: 9, songs: [SONG] })
    );

    await expect(page.locator(".toast--error")).toContainText(
      "versão mais nova"
    );
    expect(api.ciphers).toEqual([]);
  });
});

test.describe("arquivo de música na tela inicial", () => {
  test("a música vazia oferece abrir um arquivo", async ({ page }) => {
    await page.goto("/");

    await chooseFile(
      page,
      () => page.locator(".empty-state__open-file").click(),
      fileOf(SONG)
    );

    await expect(page.locator(".tab-header__title")).toHaveText("Segredos");
    expect(await songParts(page)).toEqual(["verse", "text:Eu procuro um amor"]);
    await expect(page.locator(".empty-state")).toHaveCount(0);
  });
});
