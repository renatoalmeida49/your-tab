import type { Page } from "@playwright/test";
import type { FakeApi } from "./fake-api";
import { test, expect, addFromMenu, answerConfirm, songParts } from "./helpers";

const BASS = {
  id: "v1",
  name: "",
  instrument: "bass",
  tuning: ["G", "D", "A", "E"],
  tone: "C",
  parts: [{ id: "p1", type: "textField", info: { text: "no baixo" } }],
};
const GUITAR = {
  id: "v2",
  name: "",
  instrument: "guitar",
  tuning: ["e", "B", "G", "D", "A", "E"],
  tone: "D",
  parts: [{ id: "p2", type: "textField", info: { text: "no violão" } }],
};

function song(versions: object[], title = "Tempo Perdido") {
  return { title, artist: "Legião Urbana", versions };
}

async function openLibrary(page: Page): Promise<void> {
  await page.locator(".account-menu__trigger").click();
  await page.locator(".account-menu__library").click();
}

async function openSong(page: Page): Promise<void> {
  await openLibrary(page);
  await page.locator(".library__open").click();
  await expect(page.locator(".library")).toHaveCount(0);
}

function playlist(page: Page, name: string) {
  return page.locator(".library__playlist").filter({ hasText: name });
}

const tabs = (page: Page) => page.locator(".version-tabs__name");
const save = (page: Page) => page.locator(".app-bar__save");

function signedIn(api: FakeApi, versions: object[]) {
  api.signIn();
  return api.addCipher(song(versions));
}

test("baixo num casamento e violão no outro, com a mesma cifra", async ({
  page,
  api,
}) => {
  const cipher = signedIn(api, [BASS]);
  api.addPlaylist("Roberto e Mariza", []);
  api.addPlaylist("Tiago e Débora", [cipher.id]);

  await page.goto("/");
  await openSong(page);
  await expect(tabs(page)).toHaveCount(0);

  // A VERSÃO NOVA VEM EM BRANCO E ABRE A TROCA DE INSTRUMENTO
  await page.locator(".version-tabs__add").click();
  await expect(tabs(page)).toHaveText(["Baixo", "Baixo 2"]);
  await page
    .getByRole("dialog")
    .getByText("Violão/Guitarra", { exact: true })
    .click();
  await page.getByRole("dialog").locator(".tuning__submit").click();
  await expect(tabs(page)).toHaveText(["Baixo", "Violão/Guitarra"]);
  expect(await songParts(page)).toEqual([]);

  await addFromMenu(page, "verse");
  await page.locator(".tab-header__transpose-up").click();
  await save(page).click();
  await expect(save(page)).toHaveText("Salvo");
  expect(cipher.id).toBe(api.ciphers[0].id);
  expect(api.ciphers[0].versions).toMatchObject([
    { ...BASS, tone: "C#" },
    { instrument: "guitar", tone: "C#", parts: [{ type: "verse" }] },
  ]);

  // ADICIONA À OUTRA PLAYLIST; JÁ VEM MARCADA A VERSÃO ABERTA NO EDITOR
  await openLibrary(page);
  await expect(page.locator(".library__cipher")).toContainText(
    "Baixo, Violão/Guitarra"
  );
  await page.locator(".library__add").click();
  await expect(
    page.locator(".library__add-version[data-state=checked]")
  ).toHaveText("Violão/Guitarra");
  await page
    .locator(".library__add-item")
    .filter({ hasText: "Roberto" })
    .click();

  await page.locator(".library__tab-playlists").click();
  const selected = (name: string) =>
    playlist(page, name).locator(".library__version option:checked");
  await playlist(page, "Tiago").locator(".library__toggle").click();
  await expect(selected("Tiago")).toHaveText("Baixo");
  await playlist(page, "Roberto").locator(".library__toggle").click();
  await expect(selected("Roberto")).toHaveText("Violão/Guitarra");

  const stage = page.locator(".stage");

  await playlist(page, "Tiago").locator(".library__play-playlist").click();
  await expect(stage.locator(".stage__song")).toContainText("no baixo");
  await page.keyboard.press("Escape");

  await openLibrary(page);
  await page.locator(".library__tab-playlists").click();
  await playlist(page, "Roberto").locator(".library__play-playlist").click();
  await expect(stage.locator(".stage__song")).not.toContainText("no baixo");
  await expect(stage.locator(".stage__tone")).toHaveText("C#");
});

test.describe("abas no editor", () => {
  test("editar uma aba não muda a outra, nem depois de recarregar", async ({
    page,
    api,
  }) => {
    signedIn(api, [BASS, GUITAR]);
    await page.goto("/");
    await openSong(page);

    await tabs(page).nth(1).click();
    expect(await songParts(page)).toEqual(["text:no violão"]);
    await expect(page.locator(".tab-header__tone")).toHaveText("D");
    await addFromMenu(page, "verse");

    await tabs(page).nth(0).click();
    expect(await songParts(page)).toEqual(["text:no baixo"]);

    await page.reload();
    expect(await songParts(page)).toEqual(["text:no baixo"]);
    await tabs(page).nth(1).click();
    expect(await songParts(page)).toEqual(["text:no violão", "verse"]);
  });

  test("trocar de aba não é alteração; desfazer volta à aba editada", async ({
    page,
    api,
  }) => {
    signedIn(api, [BASS, GUITAR]);
    await page.goto("/");
    await openSong(page);

    await tabs(page).nth(1).click();
    await expect(save(page)).toHaveText("Salvo");
    await expect(page.locator(".app-bar__undo")).toBeDisabled();

    await addFromMenu(page, "verse");
    await tabs(page).nth(0).click();
    await expect(save(page)).toHaveText("Salvar");

    await page.locator(".app-bar__undo").click();
    expect(await songParts(page)).toEqual(["text:no violão"]);
    await expect(tabs(page).nth(1)).toHaveAttribute("aria-pressed", "true");
    await expect(save(page)).toHaveText("Salvo");

    await page.locator(".app-bar__redo").click();
    await tabs(page).nth(1).click();
    expect(await songParts(page)).toEqual(["text:no violão", "verse"]);
  });

  test("mudar o tom vale para todas as versões; desfazer também", async ({
    page,
    api,
  }) => {
    const verse = (chords: string) => [
      { id: "p1", type: "verse", info: { chords } },
    ];
    signedIn(api, [
      { ...BASS, parts: verse("C G") },
      { ...GUITAR, tone: "C", parts: verse("C Am") },
    ]);
    await page.goto("/");
    await openSong(page);

    const saved = async () => {
      await save(page).click();
      await expect(save(page)).toHaveText("Salvo");
      return (api.ciphers[0].versions as (typeof BASS)[]).map(
        ({ tone, parts }) => [
          tone,
          (parts[0].info as object as { chords: string }).chords,
        ]
      );
    };

    await page.locator(".tab-header__transpose-up").click();
    expect(await saved()).toEqual([
      ["C#", "C# G#"],
      ["C#", "C# A#m"],
    ]);

    await page.locator(".app-bar__undo").click();
    expect(await saved()).toEqual([
      ["C", "C G"],
      ["C", "C Am"],
    ]);

    // ESCRITO À MÃO: SÓ O NOME DO TOM, EM TODAS
    await page.locator(".tab-header__tone").fill("G");
    expect(await saved()).toEqual([
      ["G", "C G"],
      ["G", "C Am"],
    ]);
    await tabs(page).nth(1).click();
    await expect(page.locator(".tab-header__tone")).toHaveText("G");
  });

  test("renomeia, e vazio volta a mostrar o instrumento", async ({
    page,
    api,
  }) => {
    signedIn(api, [BASS, GUITAR]);
    await page.goto("/");
    await openSong(page);

    const rename = async (name: string) => {
      await page.locator(".version-tabs__menu").click();
      await page.locator(".version-tabs__rename-item").click();
      const input = page.locator(".version-tabs__rename input");
      await expect(input).toBeFocused();
      await input.fill(name);
      await input.press("Enter");
    };

    await rename("Casamento");
    await expect(tabs(page)).toHaveText(["Casamento", "Violão/Guitarra"]);
    await rename("");
    await expect(tabs(page)).toHaveText(["Baixo", "Violão/Guitarra"]);
  });

  test("excluir versão em uso avisa; a playlist toca a primeira", async ({
    page,
    api,
  }) => {
    const cipher = signedIn(api, [BASS, GUITAR]);
    api.addPlaylist("Roberto e Mariza", [cipher.id], { [cipher.id]: "v2" });
    api.addPlaylist("Tiago e Débora", [cipher.id]);
    await page.goto("/");
    await openSong(page);
    await tabs(page).nth(1).click();

    await page.locator(".version-tabs__menu").click();
    await page.locator(".version-tabs__remove-item").click();
    await expect(page.locator(".confirm__message")).toContainText("Roberto");
    await expect(page.locator(".confirm__message")).not.toContainText("Tiago");
    await answerConfirm(page, true);

    expect(await songParts(page)).toEqual(["text:no baixo"]);
    await expect(tabs(page)).toHaveCount(0);
    await save(page).click();
    await expect(save(page)).toHaveText("Salvo");

    await openLibrary(page);
    await page.locator(".library__tab-playlists").click();
    await playlist(page, "Roberto").locator(".library__play-playlist").click();
    await expect(page.locator(".stage__song")).toContainText("no baixo");
  });

  test("música salva antes das versões abre sem perda nem alteração", async ({
    page,
    api,
  }) => {
    const { tuning, instrument, tone, parts } = BASS;
    const saved = JSON.stringify({
      songStructure: {
        title: "Tempo Perdido",
        artist: "Legião Urbana",
        songStructure: parts,
      },
      instrument: { tuning, instrument, tone },
    });
    const cipher = signedIn(api, [BASS]);

    await page.addInitScript(
      ([song, cipherId]) => {
        localStorage.setItem("tab-builder:song", song);
        localStorage.setItem(
          "tab-builder:cipher",
          JSON.stringify({ cipherId, savedSnapshot: song })
        );
      },
      [saved, cipher.id]
    );
    await page.goto("/");

    expect(await songParts(page)).toEqual(["text:no baixo"]);
    await expect(page.locator(".tab-header__tone")).toHaveText("C");
    await expect(save(page)).toHaveText("Salvo");
  });
});

test("na playlist, o seletor troca a versão e o título abre nela", async ({
  page,
  api,
}) => {
  const cipher = signedIn(api, [BASS, GUITAR]);
  api.addPlaylist("Show", [cipher.id]);
  await page.goto("/");
  await openLibrary(page);
  await page.locator(".library__tab-playlists").click();

  await page.locator(".library__version").selectOption("v2");
  await expect
    .poll(() => api.playlists[0].versions)
    .toEqual({ [cipher.id]: "v2" });

  await page.locator(".library__song-title").click();
  await expect(tabs(page).nth(1)).toHaveAttribute("aria-pressed", "true");
  expect(await songParts(page)).toEqual(["text:no violão"]);
});

test("no palco sem playlist, trocar de versão troca a aba", async ({
  page,
  api,
}) => {
  signedIn(api, [BASS, GUITAR]);
  await page.goto("/");
  await openSong(page);
  await page.locator(".app-bar__stage").click();
  await page.locator(".stage__version").nth(1).click();

  await expect(page.locator(".stage__song")).toContainText("no violão");
  await page.keyboard.press("Escape");
  await expect(tabs(page).nth(1)).toHaveAttribute("aria-pressed", "true");
});

test.describe("link compartilhado", () => {
  test("um link só: cada um escolhe o instrumento antes de tocar", async ({
    page,
    api,
  }) => {
    const both = api.addCipher(song([BASS, GUITAR]));
    const bassOnly = api.addCipher(song([BASS], "Só no baixo"));
    // O DONO TOCA BAIXO: A PLAYLIST ESTÁ TODA NELE
    const list = api.addPlaylist("Show", [both.id, bassOnly.id]);
    const instrument = (name: string) =>
      page.locator(".shared__instrument").filter({ hasText: name });
    const details = page.locator(".shared__info span");
    const stageSong = page.locator(".stage__song");

    await page.goto(`/s/${api.addShare("playlist", list.id)}`);
    await expect(page.locator(".shared__play")).toBeDisabled();
    await expect(page.locator(".shared__song").first()).toBeDisabled();

    await instrument("Violão").click();
    await expect(details).toHaveText([
      "Legião Urbana · Violão/Guitarra",
      "Legião Urbana · Só tem Baixo",
    ]);
    await page.locator(".shared__play").click();
    await expect(stageSong).toContainText("no violão");
    await page.keyboard.press("Escape");

    // RECARREGOU NO DIA DO SHOW: A ESCOLHA CONTINUA
    await page.reload();
    await expect(instrument("Violão")).toHaveAttribute("aria-pressed", "true");

    await instrument("Baixo").click();
    await page.locator(".shared__song").first().click();
    await expect(stageSong).toContainText("no baixo");
    expect(api.writes).toEqual([]);
  });

  test("músicas de um instrumento só: não pergunta nada", async ({
    page,
    api,
  }) => {
    const cipher = api.addCipher(song([BASS]));
    const list = api.addPlaylist("Show", [cipher.id]);

    await page.goto(`/s/${api.addShare("playlist", list.id)}`);
    await expect(page.locator(".shared__play")).toBeEnabled();
    await expect(page.locator(".shared__instrument")).toHaveCount(0);
  });

  test("abre na versão da playlist e deixa trocar, no tom do palco", async ({
    page,
    api,
  }) => {
    const cipher = api.addCipher(song([BASS, GUITAR]));
    const list = api.addPlaylist("Show", [cipher.id], { [cipher.id]: "v2" });

    await page.goto(`/s/${api.addShare("playlist", list.id)}`);
    await expect(page.locator(".shared__info span")).toHaveText(
      "Legião Urbana · Violão/Guitarra"
    );
    await expect(page.locator(".shared__tone")).toHaveText("D");

    await page
      .locator(".shared__instrument")
      .filter({ hasText: "Violão" })
      .click();
    await page.locator(".shared__play").click();
    const stage = page.locator(".stage");
    const tone = stage.locator(".stage__tone");

    await expect(stage.locator(".stage__song")).toContainText("no violão");
    await stage.getByRole("button", { name: "acima" }).click();
    await expect(tone).toHaveText("D#");

    await stage.locator(".stage__version").nth(0).click();
    await expect(stage.locator(".stage__song")).toContainText("no baixo");
    await expect(tone).toHaveText("C#");

    await stage.locator(".stage__version").nth(1).click();
    await expect(tone).toHaveText("D#");
    expect(api.writes).toEqual([]);
  });

  test("salvar cópia mantém a versão, mesmo com outros ids", async ({
    page,
    api,
  }) => {
    api.signIn();
    // A MESMA MÚSICA JÁ NO ACERVO DE QUEM RECEBE, COM OUTROS ids DE VERSÃO
    const mine = api.addCipher(
      song([
        { ...BASS, id: "x1" },
        { ...GUITAR, id: "x2" },
      ])
    );
    const other = song([BASS, GUITAR]);

    await page.route("**/api/shared/*", (route) =>
      route.fulfill({
        json: {
          type: "playlist",
          name: "Show",
          cipherIds: ["a", "b"],
          versions: { a: "v2", b: "v2" },
          ciphers: [
            { ...other, id: "a" },
            { ...other, id: "b", title: "Nova" },
          ],
        },
      })
    );
    await page.goto("/s/token");
    await page.locator(".shared__copy").click();
    await expect(page.locator(".shared__copy")).toContainText("Salvo");

    const created = api.ciphers.find((doc) => doc.title == "Nova")!;

    expect(api.ciphers).toHaveLength(2);
    expect(api.playlists[0]).toMatchObject({
      cipherIds: [mine.id, created.id],
      versions: { [mine.id]: "x2", [created.id]: "v2" },
    });
  });
});
