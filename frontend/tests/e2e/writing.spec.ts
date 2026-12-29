import type { Page } from "@playwright/test";
import {
  test,
  expect,
  addFromMenu,
  partSelect,
  paste,
  songParts,
  textFields,
} from "./helpers";

const UNDO = "ControlOrMeta+z";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

const verses = (page: Page) => page.locator(".verse__input");
const selected = (page: Page) => page.locator("#song .song-content--selected");

async function press(page: Page, key: string, times = 1) {
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
}

async function texts(page: Page, ...lines: string[]) {
  await addFromMenu(page, "textField");

  for (const [index, line] of lines.entries()) {
    if (index) await page.keyboard.press("Enter");
    await page.keyboard.type(line);
  }
}

// ACORDES E A LETRA EMBAIXO, COM O CURSOR NO COMEÇO DA LETRA
async function pair(page: Page, chords: string, lyric: string) {
  await addFromMenu(page, "verse");
  await page.keyboard.type(chords);
  await page.keyboard.press("Enter");
  await page.keyboard.type(lyric);
  await page.keyboard.press("Home");
}

test.describe("Enter", () => {
  test("no meio da palavra divide o texto, e o cursor segue o resto", async ({
    page,
  }) => {
    await texts(page, "quebrar");
    await press(page, "ArrowLeft", 3);
    await page.keyboard.press("Enter");
    expect(await songParts(page)).toEqual(["text:queb", "text:rar"]);

    await page.keyboard.type("-");
    expect(await songParts(page)).toEqual(["text:queb", "text:-rar"]);

    // DESFAZER JUNTA DE NOVO, COM O CURSOR NA EMENDA
    await press(page, UNDO, 2);
    expect(await songParts(page)).toEqual(["text:quebrar"]);
    await page.keyboard.type("+");
    expect(await songParts(page)).toEqual(["text:queb+rar"]);
  });

  test("com texto selecionado, substitui a seleção", async ({ page }) => {
    await texts(page, "abcdef");
    await press(page, "ArrowLeft", 1);
    await press(page, "Shift+ArrowLeft", 3);
    await page.keyboard.press("Enter");

    expect(await songParts(page)).toEqual(["text:ab", "text:f"]);
  });

  test("no começo abre uma linha acima", async ({ page }) => {
    await texts(page, "abc");
    await page.keyboard.press("Home");
    await page.keyboard.press("Enter");
    await page.keyboard.type("x");

    expect(await songParts(page)).toEqual(["text:", "text:xabc"]);
  });

  test("divide os acordes junto com a letra, e Backspace junta", async ({
    page,
  }) => {
    await pair(page, "C     G", "Olha que coisa");
    await press(page, "ArrowRight", 5);
    await page.keyboard.press("Enter");

    expect(await songParts(page)).toEqual([
      "verse",
      "text:Olha ",
      "verse",
      "text:que coisa",
    ]);
    expect(await verses(page).allInnerTexts()).toEqual(["C", " G"]);

    await page.keyboard.press("Backspace");
    expect(await songParts(page)).toEqual(["verse", "text:Olha que coisa"]);
    expect(await verses(page).allInnerTexts()).toEqual(["C     G"]);
  });

  test("Shift+Enter quebra a linha no mesmo bloco", async ({ page }) => {
    await texts(page, "um");
    await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("dois");
    expect(await songParts(page)).toEqual(["text:um\ndois"]);

    // ↑ ANDA DENTRO DO BLOCO ANTES DE SAIR DELE
    await page.keyboard.press("ArrowUp");
    await page.keyboard.type("!");
    expect(await songParts(page)).toEqual(["text:um!\ndois"]);

    await page.reload();
    expect(await songParts(page)).toEqual(["text:um!\ndois"]);
  });

  test("do título para o artista e dele para a música", async ({ page }) => {
    await page.locator(".tab-header__title").click();
    await page.keyboard.type("Garota");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Tom");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Olha");

    await expect(page.locator(".tab-header__artist")).toHaveText("Tom");
    expect(await songParts(page)).toEqual(["text:Olha"]);

    await press(page, "ArrowUp", 2);
    await expect(page.locator(".tab-header__title")).toBeFocused();
  });
});

test.describe("cursor", () => {
  test("← no começo e → no fim passam para a linha vizinha", async ({
    page,
  }) => {
    await texts(page, "abc", "def");
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.type("1");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.type("2");

    expect(await songParts(page)).toEqual(["text:abc1", "text:2def"]);
  });

  test("numa letra que a tela quebra, ↓ anda pelas linhas dela", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 700 });
    await texts(page, "palavra ".repeat(12).trim(), "fim");
    await textFields(page)
      .first()
      .click({ position: { x: 5, y: 8 } });

    await page.keyboard.press("ArrowDown");
    await expect(textFields(page).first()).toBeFocused();

    await press(page, "ArrowDown", 6);
    await expect(textFields(page).nth(1)).toBeFocused();

    // DE BAIXO, ENTRA PELA ÚLTIMA LINHA NA TELA, NÃO PELA PRIMEIRA
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.type("#");
    const text = await textFields(page).first().innerText();
    expect(text.indexOf("#")).toBeGreaterThan(50);
  });

  test("Shift+↓ no fim do bloco seleciona os blocos", async ({ page }) => {
    await texts(page, "a", "b", "c");
    await textFields(page).first().click();
    await page.keyboard.press("Shift+ArrowDown");
    await expect(selected(page)).toHaveCount(2);

    await page.keyboard.press("Shift+ArrowDown");
    await expect(selected(page)).toHaveCount(3);
  });

  test("clicar abaixo da música usa a última linha em branco", async ({
    page,
  }) => {
    await texts(page, "a", "");
    await page.locator(".tab-header__title").click();
    await page.locator(".home__tail").click();
    await page.keyboard.type("b");

    expect(await songParts(page)).toEqual(["text:a", "text:b"]);
  });
});

test.describe("Backspace", () => {
  test("no começo dos acordes, viram texto", async ({ page }) => {
    await pair(page, "Am  G", "letra");
    await verses(page).click();
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    await page.keyboard.type("-");

    expect(await songParts(page)).toEqual(["text:-Am  G", "text:letra"]);
  });

  test("depois de uma tab, seleciona a tab; de novo, apaga", async ({
    page,
  }) => {
    await addFromMenu(page, "tab");
    await texts(page, "abc");
    await page.keyboard.press("Home");

    await page.keyboard.press("Backspace");
    await expect(selected(page)).toHaveCount(1);
    expect(await songParts(page)).toEqual(["tab", "text:abc"]);

    await page.keyboard.press("Backspace");
    expect(await songParts(page)).toEqual(["text:abc"]);
  });
});

test.describe("colar", () => {
  test("entra no cursor, sem apagar o resto da linha", async ({ page }) => {
    await texts(page, "abcd");
    await press(page, "ArrowLeft", 2);
    await paste(textFields(page).first(), "XY");
    await page.keyboard.type("!");
    expect(await songParts(page)).toEqual(["text:abXY!cd"]);

    await paste(textFields(page).first(), "1\n2\n3");
    await page.keyboard.type("?");
    expect(await songParts(page)).toEqual([
      "text:abXY!1",
      "text:2",
      "text:3?cd",
    ]);
  });

  test("nos acordes e no título, uma linha e sem formatação", async ({
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.evaluate(() =>
      navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob(["<b>Am</b>"], { type: "text/html" }),
          "text/plain": new Blob(["Am"], { type: "text/plain" }),
        }),
      ])
    );

    await addFromMenu(page, "verse");
    await page.keyboard.type("C  ");
    await page.keyboard.press("ControlOrMeta+v");
    await expect(verses(page)).toHaveText("C  Am");
    await expect(verses(page).locator("b")).toHaveCount(0);

    await page.locator(".tab-header__title").click();
    await paste(page.locator(".tab-header__title"), "Garota de\nIpanema\n");
    await expect(page.locator(".tab-header__title")).toHaveText(
      "Garota de Ipanema"
    );
    await page.reload();
    await expect(page.locator(".tab-header__title")).toHaveText(
      "Garota de Ipanema"
    );
  });

  test("com blocos selecionados, entra abaixo deles", async ({ page }) => {
    await texts(page, "a", "b");
    await textFields(page).first().click();
    await page.keyboard.press("Escape");
    await paste(page.locator("body"), "x\ny");

    expect(await songParts(page)).toEqual([
      "text:a",
      "text:x",
      "text:y",
      "text:b",
    ]);
  });
});

test.describe("'/'", () => {
  test("dentro de uma palavra é só texto", async ({ page }) => {
    await texts(page, "C/G e/ou");

    await expect(partSelect(page)).toHaveCount(0);
    expect(await songParts(page)).toEqual(["text:C/G e/ou"]);
  });

  test("escrever filtra, e a busca sai do texto ao escolher", async ({
    page,
  }) => {
    await texts(page, "letra /aco");
    await expect(partSelect(page).locator(".text-field__option")).toHaveCount(
      1
    );
    await page.keyboard.press("Enter");

    expect(await songParts(page)).toEqual(["verse", "text:letra"]);
    await expect(verses(page)).toBeFocused();
  });

  test("sem resultado fecha, e Enter volta a ser Enter", async ({ page }) => {
    await texts(page, "/xyz");
    await expect(partSelect(page)).toHaveCount(0);
    await page.keyboard.press("Enter");

    expect(await songParts(page)).toEqual(["text:/xyz", "text:"]);
  });
});

test.describe("atalhos de linha", () => {
  test("Ctrl+Shift+↓ move a linha e o cursor vai junto", async ({ page }) => {
    await texts(page, "a", "b", "c");
    await textFields(page).first().click();
    await page.keyboard.press("End");
    await page.keyboard.press("ControlOrMeta+Shift+ArrowDown");
    await page.keyboard.type("!");
    expect(await songParts(page)).toEqual(["text:b", "text:a!", "text:c"]);

    // COM BLOCOS SELECIONADOS, MOVE TODOS
    await page.keyboard.press("Escape");
    await page.keyboard.press("Shift+ArrowUp");
    await page.keyboard.press("ControlOrMeta+Shift+ArrowDown");
    expect(await songParts(page)).toEqual(["text:c", "text:b", "text:a!"]);
    await expect(selected(page)).toHaveCount(2);
  });

  test("Ctrl+D duplica a linha", async ({ page }) => {
    await texts(page, "abc");
    await page.keyboard.press("ControlOrMeta+d");
    await page.keyboard.type("!");

    expect(await songParts(page)).toEqual(["text:abc", "text:abc!"]);
  });

  test("a alça transforma texto em acordes", async ({ page }) => {
    await texts(page, "Am  G");
    await page.locator(".song-content").hover();
    await page.locator(".song-content__move").click();
    await page.locator(".song-content__convert").click();

    await expect(verses(page)).toHaveText("Am  G");
  });
});
