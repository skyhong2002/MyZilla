import { icon, installIcons } from "./icons";
import {
  escapeText as esc,
  announce,
  errorMessage,
  confirmAction,
  clearDirty,
  discardChanges,
} from "./ux";
export type Api = (
  path: string,
  method?: string,
  body?: unknown,
) => Promise<any>;
export type Pick = { url: string; title: string; note?: string };
// `text` is the short visible form; the full label stays as the accessible name.
export const captureButton = (
  p: Pick,
  label = "整理這個連結",
  text = label,
) =>
  `<button type="button" class="curate-button" ${text === label ? "" : `aria-label="${esc(label)}" title="${esc(label)}"`} data-curate-url="${esc(p.url)}" data-curate-title="${esc(p.title.slice(0, 500))}" data-curate-note="${esc(p.note ?? "")}">${icon("layers")}${text ? `<span>${text}</span>` : ""}</button>`;
// Cutting a long title can split an emoji, and half of one cannot go into a link.
const shortTitle = (title: string) => title.slice(0, 500).replace(/\p{Cs}/gu, "");
// The two things to do with any visited page. Wide rows show them in words;
// phones fold them into one menu so a row stays short.
export function rowActions(p: Pick) {
  const title = esc(p.title);
  const save = `href="/?captureUrl=${encodeURIComponent(p.url)}&amp;captureTitle=${encodeURIComponent(shortTitle(p.title))}#bookmark"`;
  return `<div class="row-actions">${captureButton(p, "整理這個連結", "整理")}<a class="button save-shortcut" title="加入我的網址" aria-label="加入我的網址" ${save}>${icon("bookmark")}<span>收藏</span></a></div><details class="more-menu row-menu"><summary aria-label="更多動作：${title}" title="更多動作">${icon("more")}</summary><div class="menu">${captureButton(p)}<a class="button" ${save}>${icon("bookmark")}<span>加入我的網址</span></a></div></details>`;
}
export function topicLink(id: string, label: string, range = "") {
  return `<a class="button" href="/?topic=${encodeURIComponent(id)}&topicName=${encodeURIComponent(label)}${range ? "&" + range : ""}#inbox"><span>挑選<span class="wide">相關頁面</span> →</span></a>`;
}
// Every form dialog ends the same way: 取消 on the left, the action on the right.
export const dialogActions = (primary: string) =>
  `<div class="actions dialog-actions"><button type="button" data-dismiss>取消</button>${primary}</div>`;
export function modal(title: string, body: string) {
  const previous = document.getElementById("curation-dialog");
  if (previous) return previous as HTMLDialogElement;
  const dialog = document.createElement("dialog");
  dialog.id = "curation-dialog";
  dialog.className = "curation-dialog";
  dialog.setAttribute("aria-labelledby", "curation-dialog-title");
  dialog.innerHTML = `<div class="heading"><h2 id="curation-dialog-title">${esc(title)}</h2><button type="button" class="dialog-close" data-dismiss aria-label="關閉對話框" title="關閉">${icon("close")}</button></div><p role="alert" class="curation-error"></p>${body}`;
  const opener = document.activeElement as HTMLElement;
  const close = async () => {
    if (dialog.dataset.busy) return;
    if (await discardChanges(dialog)) {
      clearDirty(dialog);
      dialog.close();
    }
  };
  dialog
    .querySelectorAll("[data-dismiss]")
    .forEach((b) => b.addEventListener("click", () => void close()));
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    void close();
  });
  dialog.addEventListener(
    "close",
    () => {
      dialog.remove();
      opener?.isConnected && opener.focus();
    },
    { once: true },
  );
  dialog.addEventListener("input", (e) => {
    const form = (e.target as HTMLElement).closest("form");
    if (form) form.dataset.dirty = "true";
  });
  const beforeUnload = (e: BeforeUnloadEvent) => {
    if (dialog.querySelector("form[data-dirty]")) {
      e.preventDefault();
      e.returnValue = "";
    }
  };
  window.addEventListener("beforeunload", beforeUnload);
  dialog.addEventListener(
    "close",
    () => window.removeEventListener("beforeunload", beforeUnload),
    { once: true },
  );
  const stopIcons = installIcons(dialog);
  dialog.addEventListener("close", stopIcons, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  dialog.querySelector<HTMLElement>("[autofocus]")?.focus();
  return dialog;
}
export async function dialogJob(
  dialog: HTMLDialogElement,
  job: () => Promise<void>,
) {
  if (dialog.dataset.busy) return;
  dialog.dataset.busy = "true";
  const buttons = [...dialog.querySelectorAll<HTMLButtonElement>("button")];
  const disabled = buttons.map((b) => b.disabled);
  buttons.forEach((b) => (b.disabled = true));
  dialog.querySelector("[role=alert]")!.textContent = "";
  try {
    await job();
  } catch (e) {
    if (dialog.isConnected)
      dialog.querySelector("[role=alert]")!.textContent = errorMessage(e);
    else announce(errorMessage(e), true);
  } finally {
    delete dialog.dataset.busy;
    buttons.forEach((b, i) => (b.disabled = disabled[i]));
  }
}
export async function chooseDestination(
  api: Api,
  picks: Pick[],
  done: () => Promise<void> = async () => {},
  defaultTitle = "",
) {
  if (!picks.length) {
    announce("先勾選想留下的頁面。", true);
    return;
  }
  const dialog = modal(
    `整理 ${picks.length} 個連結`,
    `<ul class="picked">${picks
      .slice(0, 3)
      .map((p) => `<li>${esc(p.title)}</li>`)
      .join(
        "",
      )}</ul>${picks.length > 3 ? `<details><summary>查看其餘 ${picks.length - 3} 個</summary><ul class="picked">${picks.slice(3).map((p) => `<li>${esc(p.title)}</li>`).join("")}</ul></details>` : ""}<section><button type="button" data-inbox class="primary">${icon("inbox")}加入待整理</button><p class="note">還沒決定放哪裡，先留在自己的清單。</p></section><section><h3>放進現有選集</h3><form data-destination-search><label><span class="sr-only">搜尋選集</span><input name="q" type="search" maxlength="2000" placeholder="選集名稱"></label><button>搜尋選集</button></form><div data-destinations>正在讀取選集…</div></section><section><h3>建立新的主題選集</h3><form data-new-collection><label>選集名稱<input name="title" required maxlength="200" value="${esc(defaultTitle)}"></label><button>建立私人選集並加入</button></form></section><p class="note">放進選集後，連結與你寫的推薦理由會隨選集分享。</p>`,
  );
  const finish = async (result: any) => {
    clearDirty(dialog);
    dialog.close();
    announce(
      `已加入 ${result.inserted} 筆，${result.duplicates} 筆已存在${result.rejected ? `，${result.rejected} 筆未接受` : ""}。`,
    );
    await done();
    document.dispatchEvent(new CustomEvent("curation-changed"));
  };
  dialog.querySelector("[data-inbox]")!.addEventListener(
    "click",
    () =>
      void dialogJob(dialog, async () => {
        const result = await api("/api/curation/capture", "POST", {
          items: picks,
        });
        if (result.rejected)
          throw Error(
            `有 ${result.rejected} 筆未接受；已接受 ${result.accepted} 筆。請檢查網址後重試。`,
          );
        await finish(result);
      }),
  );
  let offset = 0,
    q = "";
  const list = async () => {
    const data = await api(
      `/api/curation/collections?audience=editable&offset=${offset}&q=${encodeURIComponent(q)}`,
    );
    const target = dialog.querySelector("[data-destinations]")!;
    target.innerHTML =
      data.items
        .map(
          (v: any) =>
            `<button type="button" data-destination="${v.id}">${esc(v.title)} <small>${v.role === "editor" ? "共同編輯" : v.visibility === "friends" ? "朋友可見" : "私人"}</small></button>`,
        )
        .join("") || "<p>沒有符合的選集，可在下方建立。</p>";
    target.innerHTML += `<div class="actions" ${data.total > 20 ? "" : "hidden"}><button type="button" data-dest-prev ${!offset ? "disabled" : ""}>上一頁</button><span>${data.total} 份選集</span><button type="button" data-dest-next ${offset + 20 >= data.total ? "disabled" : ""}>下一頁</button></div>`;
    target.querySelectorAll<HTMLButtonElement>("[data-destination]").forEach(
      (b) =>
        (b.onclick = () =>
          void dialogJob(dialog, async () => {
            const row = data.items.find(
              (v: any) => v.id === b.dataset.destination,
            );
            if (
              (row.visibility === "friends" || row.role === "editor") &&
              !(await confirmAction(
                "加入共用選集？",
                `所選的 ${picks.length} 個連結與推薦理由將讓這份選集的讀者及共同編輯者看到。`,
                "加入選集",
                false,
              ))
            )
              return;
            await finish(
              await api(
                `/api/curation/collections/${b.dataset.destination}/items`,
                "POST",
                { items: picks },
              ),
            );
          })),
    );
    target.querySelector<HTMLButtonElement>("[data-dest-prev]")!.onclick = () =>
      void dialogJob(dialog, async () => {
        offset -= 20;
        await list();
      });
    target.querySelector<HTMLButtonElement>("[data-dest-next]")!.onclick = () =>
      void dialogJob(dialog, async () => {
        offset += 20;
        await list();
      });
  };
  dialog
    .querySelector("[data-destination-search]")!
    .addEventListener("submit", (e) => {
      e.preventDefault();
      q = String(new FormData(e.target as HTMLFormElement).get("q"));
      offset = 0;
      void dialogJob(dialog, list);
    });
  const id = crypto.randomUUID();
  let created = false;
  dialog
    .querySelector("[data-new-collection]")!
    .addEventListener("submit", (e) => {
      e.preventDefault();
      void dialogJob(dialog, async () => {
        const title = String(
          new FormData(e.target as HTMLFormElement).get("title"),
        );
        if (!created) {
          await api(`/api/curation/collections/${id}`, "PUT", { title });
          created = true;
        }
        await finish(
          await api(`/api/curation/collections/${id}/items`, "POST", {
            items: picks,
          }),
        );
      });
    });
  await dialogJob(dialog, list);
}
export function installCapture(
  api: Api,
  done: () => Promise<void> = async () => {},
) {
  document.addEventListener("click", (event) => {
    const b = (event.target as HTMLElement).closest<HTMLElement>(
      "[data-curate-url]",
    );
    if (!b) return;
    event.preventDefault();
    void chooseDestination(
      api,
      [
        {
          url: b.dataset.curateUrl!,
          title: b.dataset.curateTitle!,
          note: b.dataset.curateNote ?? "",
        },
      ],
      done,
    );
  });
}
