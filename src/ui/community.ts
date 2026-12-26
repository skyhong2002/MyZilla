import { siteHeader, siteFooter } from "./shell";
import { minuteFormat } from "./format";
import "./app.css";
import "./account.css";
import {
  installUX,
  pendingUI,
  errorMessage,
  announce,
  confirmAction,
  clearDirty,
  copyControl,
  focusHeading,
  reauthenticate,
  discardChanges,
} from "./ux";
const root = document.getElementById("community")!;
const esc = (s: unknown) =>
  String(s).replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ]!,
  );
const getToken = () => sessionStorage.getItem("myzilla-token") ?? "";
const saveToken = (token: string) =>
  sessionStorage.setItem("myzilla-token", token);
let data: any;
let googleEnabled = false;
let siteLimit = 50;
let siteQuery = "";
let onlyUnclassified = false;
let output = "";
let pending = false;
let renderedURL = location.href,
  restoring = false;
installUX(root);
const views = {
  account: "帳號",
  interests: "興趣分析",
  friends: "朋友與配對",
  shares: "分享",
};
function view() {
  const hash = location.hash.slice(1);
  return Object.hasOwn(views, hash) ? hash : "account";
}
async function api(path: string, method = "GET", body?: unknown) {
  const response = await fetch(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
    redirect: "error",
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && path.startsWith("/api/")) {
      sessionStorage.removeItem("myzilla-token");
      if (data?.me?.id) {
        const ok = await reauthenticate(data.me.id);
        throw Error(
          ok
            ? "登入已恢復，請重新送出剛才的操作。"
            : "尚未登入，輸入仍保留。再次送出即可重新登入。",
        );
      }
      if (!root.querySelector("[data-form=login],[data-form=register]")) render();
    }
    throw new Error(result.error ?? `HTTP ${response.status}`);
  }
  return result;
}
const identity = `<label>帳號（3–32 字元，以小寫英數開頭，可含底線或連字號）<input name="handle" required minlength="3" maxlength="32" pattern="[a-z0-9][a-z0-9_\\-]{2,31}" autocomplete="username"></label><label>顯示名稱<input name="name" required maxlength="80" autocomplete="nickname"></label><label>密碼（至少 12 字元）<input name="password" type="password" required minlength="12" maxlength="128" autocomplete="new-password"></label>`;
function categories(profile: any) {
  // Categories with no visits are counted, not drawn as empty bars.
  const empty = profile.categories.filter((row: any) => !row.visits).length;
  const rows = profile.categories
    .filter((row: any) => row.visits)
    .sort(
      (a: any, b: any) =>
        Number(a.id === "other") - Number(b.id === "other") ||
        b.visits - a.visits,
    );
  return `<div class="category-bars">${rows.map((row: any) => `<div class="${row.id === "other" ? "unclassified" : ""}"><div class="section-heading"><span>${esc(row.label)}</span><span>${row.percent}% · ${row.visits.toLocaleString()} 次</span></div><progress value="${row.percent}" max="100" aria-label="${esc(row.label)}"></progress></div>`).join("")}${empty ? `<p class="note">另有 ${empty} 個分類目前沒有造訪。</p>` : ""}</div>`;
}
function render() {
  const signedIn =
    !!data ||
    !!getToken() ||
    new URL(location.href).searchParams.has("google_complete");
  renderedURL = location.href;
  document.title = `${signedIn ? views[view() as keyof typeof views] : registering() ? "建立帳號" : "登入"} · MyZilla`;
  root.innerHTML = `<a class="skip-link" href="#community-main">跳到主要內容</a>
    ${siteHeader({
      page: "community", active: "community", login: false, signedOut: !signedIn,
      account: signedIn ? `${data ? `<span class="account-name">${esc(data.me.name)}</span>` : ""}<button data-action="logout">登出</button>` : "",
    })}
    <main id="community-main" tabindex="-1" class="site-main community-main${signedIn ? "" : " login-main"}">
      <header class="page-head"><div><h1>${signedIn ? "帳號與朋友" : registering() ? "建立帳號" : "登入 MyZilla"}</h1>
        <p>${signedIn ? "管理登入方式、同步金鑰、朋友與分享。原始瀏覽歷史只有自己看得到。" : registering() ? "用站主給你的一次性邀請碼，建立自己的空間。" : "登入後回到自己的入口與瀏覽紀錄。"}</p>
      </div></header>
      <div class="account-output">${copyControl(output) ? "<h2>請現在保存，完整內容只顯示這一次</h2>" : ""}<p id="community-message" role="status" aria-live="polite">${esc(output)}</p>${copyControl(output)}${copyControl(output) ? '<button data-action="saved">我已保存</button>' : ""}</div>
      <div id="account-error" role="alert"></div>
      ${signedIn ? loggedIn() : login()}
      ${siteFooter()}
    </main>`;
  renderSites();
  if (copyControl(output))
    root.querySelector(".account-output")?.scrollIntoView({ block: "nearest" });
  if (!signedIn)
    root.querySelector(".login-options details[open]")?.scrollIntoView({ block: "start" });
}
const registering = () =>
  new URL(location.href).searchParams.get("view") === "register";
function login() {
  // An invited friend came to create an account, so that is the whole page.
  if (registering())
    return `<div class="login-options list"><section>
      <form data-form="register"><label>邀請碼<input name="invitation" required minlength="32" autocomplete="off"></label>${identity}<button class="primary">建立私人帳號</button></form>
      <p class="note">新帳號從空白的私人空間開始，看不到邀請人的瀏覽歷史。</p>
    </section><p class="login-switch">已經有帳號？<a href="/community.html">登入</a></p></div>`;
  return `<div class="login-options list">
    <section><h2 class="sr-only">登入帳號</h2>
      <form data-form="login">
        <label>帳號<input name="handle" required autocomplete="username"></label>
        <label>密碼<input name="password" type="password" required minlength="12" maxlength="128" autocomplete="current-password"></label>
        <button class="primary">登入</button>
      </form>
      <a class="google-login button" href="/auth/google/start" ${googleEnabled ? "" : "hidden"}>使用 Google 帳號登入</a>
    </section>
    <details><summary>使用既有存取金鑰</summary>
      <p class="note">用架設時取得的金鑰開啟原有空間。之後可建立帳號或連結 Google，所有紀錄都會保留。<a href="/help.html#login">第一次登入說明</a></p>
      <form data-form="legacy"><label>存取金鑰<input name="token" type="password" required minlength="32" autocomplete="off"></label><button>使用金鑰開啟</button></form>
    </details>
    <p class="login-switch">收到加入邀請？<a href="/community.html?view=register">建立帳號</a></p>
  </div>`;
}
function loggedIn() {
  const current = view() as keyof typeof views;
  const panels = { account, interests, friends, shares };
  return `<nav class="page-nav" aria-label="帳號與社交導覽">${Object.entries(views)
    .map(([id, label]) =>
      `<a href="#${id}" ${current === id ? 'aria-current="page"' : ""}>${label}</a>`,
    ).join("")}</nav>
    ${!data ? `<section class="community-section account-${current}" role="status"><h2 class="sr-only">正在讀取${views[current]}</h2><div class="account-loading"></div><div class="account-loading"></div></section>`
      : `<div class="community-section account-${current}">${panels[current]()}</div>`}`;
}
function account() {
  const me = data.me;
  const claim = !me.claimed && me.id === "owner" && me.credential === "legacy";
  return `${claim ? `<section class="setting-row">
      <div><h2>建立擁有者帳號</h2><p>現有 ${data.interests.total.toLocaleString()} 筆造訪會留在此帳號，不需重新匯入。</p></div>
      <form data-form="claim">${identity}<button class="primary">建立帳號並登入</button></form>
    </section>` : ""}
    <section class="setting-row">
      <div><h2>個人設定</h2>${claim ? "" : `<p><strong>@${esc(me.handle)}</strong></p>`}
        <p id="matching-note">雙方都開啟才顯示配對。朋友可見名稱、分類比例與造訪總數，看不到網址、標題、裝置或個別時間。關閉後立即停止比較。</p>
      </div>
      <form data-form="profile">
        <label>顯示名稱<input name="name" value="${esc(me.name)}" required maxlength="80"></label>
        <label class="check-label"><input type="checkbox" name="matching" aria-describedby="matching-note" ${me.matching ? "checked" : ""}>讓已接受的朋友比較我的興趣分類摘要</label>
        <button class="primary">儲存設定</button>
      </form>
    </section>
    ${googleEnabled ? `<section class="setting-row"><div><h2>Google 登入</h2>
      <p>連結後可用 Google 登入，現有收藏與瀏覽紀錄都會保留。<a href="/help.html#login">登入說明</a></p></div>
      ${me.googleEmail ? `<p>已連結：${esc(me.googleEmail)}</p>` : '<button data-action="google-link">連結 Google 帳號</button>'}</section>` : ""}
    <section class="setting-row"><div><h2>瀏覽器同步金鑰</h2>
      <p>擴充功能與歷史匯入工具用這把金鑰同步及讀取歷史，有效一年，無法管理朋友或分享。${me.deviceKey ? "目前有一把使用中，更換後舊金鑰立即失效。" : "目前沒有使用中的金鑰。"}</p>
      <p>金鑰相當於密碼，請勿轉交。朋友要用自己的帳號建立自己的金鑰。${me.id === "owner" ? "架設時取得的存取金鑰仍可使用。" : ""}</p></div>
      <div class="actions"><button data-action="device-token">${me.deviceKey ? "更換同步金鑰" : "建立同步金鑰"}</button>${me.deviceKey ? '<button data-action="revoke-device">撤銷同步金鑰</button>' : ""}</div>
    </section>
    ${me.id === "owner" ? '<section class="setting-row"><div><h2>邀請加入本站</h2><p>一次性邀請碼有效七天。新帳號從空白私人空間開始。</p></div><button data-action="invite">產生邀請碼</button></section>' : ""}
    ${me.claimed ? `<details><summary>變更密碼</summary>
      <form data-form="password"><label>目前密碼<input name="current" type="password" required minlength="12" maxlength="128" autocomplete="current-password"></label>
      <label>新密碼（至少 12 字元）<input name="password" type="password" required minlength="12" maxlength="128" autocomplete="new-password"></label><button>變更密碼並登出其他工作階段</button></form>
    </details>` : ""}`;
}
function interests() {
  const profile = data.interests;
  return `<section><h2>供朋友比較的興趣摘要</h2>
    <p>共 ${profile.total.toLocaleString()} 次造訪，其中 ${profile.classified.toLocaleString()} 次已分類。</p>
    ${profile.total ? categories(profile) : '<p>尚無紀錄，請先到<a href="/dashboard.html#settings">匯入與設定</a>同步。</p>'}
    <p class="note">依網站規則及你的修正彙整，不使用外部 AI，也不推論人格。綜合型網站可能包含多種內容。</p>
    <p class="note">想看具體主題與探索路徑？前往<a href="/dashboard.html#insights">私人洞察</a>。</p></section>
    <section><h2>校正網站分類</h2><p class="note">以下網站僅你可見。找不到合適分類可以保留「未分類」，配對不計未分類。</p>
    <label>搜尋網站<input id="site-search" type="search" value="${esc(siteQuery)}" placeholder="輸入網域"></label>
    <label class="check-label"><input id="site-unclassified" type="checkbox" ${onlyUnclassified ? "checked" : ""}>只看未分類，造訪多的排前面</label>
    <div id="category-sites"></div><button data-action="more-sites">顯示更多網站</button></section>`;
}
function renderSites() {
  const container = document.getElementById("category-sites");
  if (!container || !data) return;
  const sites = data.interests.sites.filter((row: any) =>
    row.domain.toLowerCase().includes(siteQuery.toLowerCase()) &&
    (!onlyUnclassified || row.category === "other"),
  );
  container.innerHTML = `<p class="note" role="status">${sites.length ? `${sites.length.toLocaleString()} 個網站，${sites.length > siteLimit ? `顯示前 ${siteLimit} 個` : "依造訪次數排列"}` : siteQuery ? "找不到網站，請清除搜尋或改用其他網域。" : "同步瀏覽紀錄後，就能在這裡校正網站。"}</p><div class="site-rows">${sites
    .slice(0, siteLimit)
    .map(
      (row: any) =>
        `<div class="source-row"><div><strong title="${esc(row.domain)}">${esc(row.domain.replace(/^www\./, ""))}</strong><span>${row.visits.toLocaleString()} 次${row.customized ? " · 自訂分類" : ""}</span></div><div class="actions"><select data-domain="${esc(row.domain)}" aria-label="${esc(row.domain)} 的分類">${data.interests.categories.map((category: any) => `<option value="${category.id}" ${category.id === row.category ? "selected" : ""}>${esc(category.label)}</option>`).join("")}</select>${row.customized ? `<button data-action="reset-category" data-domain="${esc(row.domain)}">恢復規則</button>` : ""}</div></div>`,
    )
    .join("")}</div>`;
  const button = root.querySelector<HTMLButtonElement>(
    '[data-action="more-sites"]',
  );
  if (button) button.hidden = sites.length <= siteLimit;
}
const known = (profile: any) =>
  `${profile.total ? Math.round((profile.classified / profile.total) * 100) : 0}% 已分類`;
function friends() {
  const incoming = (friend: any) =>
    friend.status === "pending" && friend.direction === "incoming";
  const people = data.friends.friends;
  const row = (friend: any) => {
    const accepted = friend.status === "accepted";
    return `<div class="source-row">
      <div><strong>${esc(friend.name)} · @${esc(friend.handle)}</strong>
        <span>${accepted ? "已是朋友" : incoming(friend) ? "邀請你成為朋友" : "等待對方接受"}</span></div>
      <div class="actions">
        ${accepted ? `<a href="/?audience=friends&amp;owner=${encodeURIComponent(friend.id)}#collections">查看選集</a>` : ""}
        ${incoming(friend) ? `<button class="primary" data-action="accept" data-id="${esc(friend.id)}">接受</button>` : ""}
        <button data-action="remove" data-id="${esc(friend.id)}" ${accepted ? "" : "data-pending"}>${accepted ? "移除朋友" : incoming(friend) ? "婉拒" : "取消邀請"}</button>
      </div></div>`;
  };
  const requests = people.filter(incoming);
  return `<div class="friend-list">${requests.length ? `<section><h2>收到的朋友邀請</h2>${requests.map(row).join("")}</section>` : ""}
    <section><h2>朋友</h2>
      <form data-form="friend"><label>對方帳號<input name="handle" required placeholder="例如 sky" maxlength="32"></label><button class="primary">送出朋友邀請</button></form>
      ${people.length ? people.filter((f: any) => !incoming(f)).map(row).join("") : '<p class="note">還沒有朋友邀請。可請朋友提供帳號，或由擁有者邀請加入本站。</p>'}
      <p><a href="/?audience=friends#collections">探索朋友分享的選集</a></p>
    </section></div>
    <section><h2>興趣配對</h2>
      <p>只比較已分類網站的類別比例。分數越高，分布越相近。100% 代表比例完全相同，兩人看過的網頁仍可能不同。</p>
      ${!data.matches.enabled ? '<p>尚未開啟比較。到<a href="#account">帳號設定</a>選擇是否開放。</p>' : data.matches.matches.length ? data.matches.matches.map((match: any) => `<article class="match">
        <h3>${esc(match.name)} · ${match.score === null ? "尚無足夠分類資料" : `${match.score}% 分布相似度`}</h3>
        ${match.score === null ? "" : `<p class="note">只依已分類的造訪計算：你有 ${known(data.interests)}，對方有 ${known(match.profile)}。</p>`}
        <p>共同分類有${esc(match.shared.join("、") || " 0 項")}</p>
        <details><summary>查看對方已開放的興趣摘要</summary>${categories(match.profile)}</details></article>`).join("") : "<p>接受朋友邀請，且雙方都開啟比較後，才會出現在這裡。</p>"}
    </section>`;
}
function shares() {
  return `<section><h2>分享我的興趣摘要</h2><p>建立連結前，先在<a href="#interests">興趣分析</a>確認內容。分享包含顯示名稱、全部造訪總數、分類次數與比例，沒有網站清單、原始網址或標題。</p><p>持有連結的人都能閱讀這份固定快照。連結不列入公開目錄，可隨時撤銷。<a href="/help.html#sharing">分享範圍說明</a></p><form data-form="share"><label>有效期間<select name="days"><option value="1">1 天</option><option value="7" selected>7 天</option><option value="30">30 天</option></select></label><button class="primary">建立分享連結</button></form></section><section><h2>有效分享</h2><p class="note">完整連結只在建立時顯示一次，伺服器不保留。遺失時撤銷後重新建立即可。</p>${data.shares.shares.length ? data.shares.shares.map((share: any) => `<div class="source-row"><span>興趣摘要快照 · 到期：${esc(new Date(share.expires).toLocaleString("zh-TW", minuteFormat))}</span><button data-action="revoke-share" data-id="${share.id}">撤銷分享</button></div>`).join("") : "<p>目前沒有有效的分享連結。</p>"}</section>`;
}
async function load() {
  const credential = getToken();
  if (!credential) {
    data = undefined;
    render();
    return;
  }
  const me = await api("/api/community/me");
  const [interests, friends, matches, shares] = await Promise.all(
    ["interests", "friends", "matches", "shares"].map((path) =>
      api(`/api/community/${path}`),
    ),
  );
  if (getToken() !== credential) return;
  data = { me, interests, friends, matches, shares };
  render();
}
async function run(
  job: () => Promise<void>,
  blocking = true,
  form?: HTMLFormElement,
) {
  if (pending && blocking) return;
  if (blocking) pending = true;
  const finish = pendingUI(root, blocking);
  const errorBox = document.getElementById("account-error")!;
  errorBox.closest("form")?.removeAttribute("aria-describedby");
  errorBox.replaceChildren();
  root.querySelector(".account-output")?.after(errorBox);
  try {
    await job();
  } catch (error) {
    if (!data && !getToken() && !root.querySelector("[data-form=login],[data-form=register]")) render();
    const message = errorMessage(error);
    const firstLoad = !data && !!getToken();
    // Sign-in and first-load errors are shown in place.
    if (data) announce(message, true);
    const el = document.getElementById("account-error")!;
    el.classList.toggle("error-state", firstLoad);
    el.textContent = message;
    if (!data && !getToken()) {
      if (form?.isConnected) {
        form.append(el);
        form.setAttribute("aria-describedby", el.id);
      } else root.querySelector(".google-login")?.after(el);
      el.scrollIntoView({ block: "nearest" });
    }
    if (firstLoad) {
      // Tabs without a page behind them would only lead back here.
      root.querySelectorAll(".community-section, .community-main .page-nav").forEach((el) => el.remove());
      el.innerHTML = `<h2>暫時讀不到帳號</h2><p>${esc(message)}</p><p class="note">帳號與朋友設定都沒有變動。</p><button class="primary">重新載入帳號</button>`;
      el.querySelector("button")!.onclick = () => {
        el.classList.remove("error-state");
        render();
        void run(load);
      };
    }
    // A successful write may have returned a secret before a refresh failed.
    if (copyControl(output) && getToken()) {
      const box = root.querySelector(".account-output")!;
      box.innerHTML = `<p id="community-message" role="status">${esc(output)}</p>${copyControl(output)}`;
      box.scrollIntoView({ block: "nearest" });
    }
  } finally {
    if (blocking) pending = false;
    finish();
  }
}
root.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target as HTMLFormElement;
  const input = Object.fromEntries(new FormData(form)) as Record<
    string,
    string
  >;
  void run(async () => {
    output = "";
    const type = form.dataset.form;
    if (type === "legacy") saveToken(input.token.trim());
    else if (type === "login" || type === "register") {
      saveToken((await api(`/auth/${type}`, "POST", input)).token);
      if (registering())
        history.replaceState(null, "", "/community.html" + location.hash);
    }
    else if (type === "claim" || type === "password")
      saveToken((await api(`/api/community/${type}`, "POST", input)).token);
    else if (type === "profile") {
      await api("/api/community/profile", "PUT", {
        name: input.name,
        matching: input.matching === "on",
      });
      output = "個人設定已儲存";
    } else if (type === "friend") {
      await api("/api/community/friends", "POST", input);
      output = "朋友邀請已送出";
    } else if (type === "share") {
      const result = await api("/api/community/shares", "POST", {
        days: Number(input.days),
      });
      output = `分享連結（請複製保存）：${location.origin}${result.path}`;
    }
    clearDirty(root);
    await load();
    focusHeading(root);
    if (output && !/：https?:|金鑰|邀請碼/.test(output)) announce(output);
  }, true, form);
});
root.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
    "button[data-action]",
  );
  if (!button) return;
  void run(async () => {
    if (!(await discardChanges(root))) return;
    clearDirty(root);
    output = "";
    const action = button.dataset.action,
      id = encodeURIComponent(button.dataset.id ?? "");
    if (action === "saved") {
      output = "";
      render();
      focusHeading(root);
      return;
    }
    if (action === "google-link") {
      const { url } = await api("/api/community/google/link", "POST");
      location.assign(url);
      return;
    } else if (action === "logout") {
      await api("/api/community/logout", "POST");
      sessionStorage.removeItem("myzilla-token");
      data = undefined;
    } else if (action === "invite") {
      output = `一次性邀請碼（七天內有效）：${(await api("/api/community/invitations", "POST")).invitation}`;
    } else if (action === "device-token") {
      if (
        data.me.deviceKey &&
        !(await confirmAction(
          "更換同步金鑰？",
          "原有同步金鑰會立即失效。更換後，請在每個瀏覽器設定檔更新金鑰，才會繼續同步。",
          "更換金鑰",
          true,
        ))
      )
        return;
      output = `同步金鑰（只顯示這一次，請保存）：${(await api("/api/community/device-token", "POST")).token}`;
    } else if (action === "revoke-device") {
      if (
        !(await confirmAction(
          "撤銷同步金鑰？",
          "使用這把金鑰的擴充功能與匯入工具將停止同步，既有歷史不會刪除。",
          "撤銷金鑰",
        ))
      )
        return;
      await api("/api/community/device-token", "DELETE");
      output = "同步金鑰已撤銷";
    } else if (action === "accept")
      await api(`/api/community/friends/${id}/accept`, "POST");
    else if (action === "remove") {
      const friend = data.friends.friends.find(
        (f: any) => f.id === button.dataset.id,
      );
      if (
        !(await confirmAction(
          `${button.textContent}？`,
          friend?.status === "accepted"
            ? `${friend.name} 將無法再透過朋友關係查看你分享的收藏或興趣。重新加入需要再次接受邀請。`
            : "這份邀請會失效，之後仍可重新邀請。",
          button.textContent ?? "移除",
          friend?.status === "accepted",
        ))
      )
        return;
      await api(`/api/community/friends/${id}`, "DELETE");
      output = "朋友關係已更新";
    } else if (action === "revoke-share") {
      if (
        !(await confirmAction(
          "撤銷摘要分享？",
          "原連結會立即失效，無法恢復。你仍可建立新的分享連結。",
          "撤銷分享",
        ))
      )
        return;
      await api(`/api/community/shares/${id}`, "DELETE");
      output = "分享已撤銷";
    } else if (action === "reset-category")
      await api("/api/community/categories", "PUT", {
        domain: button.dataset.domain,
        category: null,
      });
    else if (action === "more-sites") {
      siteLimit += 50;
      renderSites();
      return;
    }
    await load();
  });
});
root.addEventListener("change", (event) => {
  const select = event.target as HTMLSelectElement;
  if (select.id === "site-unclassified") {
    onlyUnclassified = (event.target as HTMLInputElement).checked;
    siteLimit = 50;
    renderSites();
    return;
  }
  if (!select.dataset.domain) return;
  void run(async () => {
    await api("/api/community/categories", "PUT", {
      domain: select.dataset.domain,
      category: select.value,
    });
    output = "分類已更新";
    await load();
  });
});
root.addEventListener("input", (event) => {
  if ((event.target as HTMLElement).id === "site-search") {
    siteQuery = (event.target as HTMLInputElement).value;
    siteLimit = 50;
    renderSites();
  }
});
addEventListener("hashchange", async () => {
  if (restoring || location.href === renderedURL) return;
  restoring = true;
  if (!(await discardChanges(root))) {
    history.replaceState(null, "", renderedURL);
    restoring = false;
    return;
  }
  clearDirty(root);
  output = "";
  render();
  focusHeading(root);
  scrollTo({ top: 0, behavior: "instant" });
  restoring = false;
});
render();
void run(async () => {
  const params = new URL(location.href).searchParams;
  const complete = params.has("google_complete");
  const error = params.get("google_error");
  if (complete || error)
    history.replaceState(null, "", "/community.html" + location.hash);
  googleEnabled = (
    await api("/auth/google/config").catch(() => ({ enabled: false }))
  ).enabled;
  if (!complete && !error && !getToken()) {
    const google = root.querySelector<HTMLElement>(".google-login");
    if (google) google.hidden = !googleEnabled;
    return;
  }
  if (complete) {
    const result = await api("/auth/google/session", "POST");
    saveToken(result.token);
    output = "已使用 Google 登入";
  } else if (error) {
    const messages: Record<string, string> = {
      unlinked:
        "此 Google 帳號尚未連結。請先使用原有帳號或存取金鑰登入，再於帳號設定連結 Google。新使用者請先使用邀請碼建立帳號。",
      linked: "此 Google 帳號或私人空間已經連結其他帳號，未變更連結。",
      cancelled: "已取消 Google 登入。",
      expired: "原登入已過期，請重新登入後連結 Google。",
      state: "登入驗證已失效，請在同一個瀏覽器重新開始。",
    };
    const reason = messages[error] ?? "Google 登入未完成，請重新嘗試。";
    if (!getToken()) {
      render();
      const alert = document.getElementById("account-error")!;
      root.querySelector(".google-login")!.after(alert);
      alert.textContent = reason;
      return;
    }
    output = reason;
  }
  await load();
}, false);
