import { siteHeader, siteFooter } from "./shell";
import "./app.css";
import "./account.css";
import { installUX, focusHeading } from "./ux";

const root = document.getElementById("help")!;
const topics = [
  ["login", "登入"], ["import", "匯入與同步"], ["history", "找回頁面"],
  ["insights", "洞察"], ["time", "停留時間"], ["collections", "收藏"],
  ["sharing", "朋友與分享"], ["curation", "主題選集"], ["trouble", "遇到問題"],
];
root.innerHTML = `<a class="skip-link" href="#help-main">跳到主要內容</a>
${siteHeader({ page: "help", active: "help", signedOut: !sessionStorage.getItem("myzilla-token") })}
<main id="help-main" tabindex="-1" class="site-main community-main">
  <header class="page-head">
    <div><h1>使用說明</h1><p>從登入、找回頁面，到整理與分享你的收藏。</p></div>
    <label class="help-search"><span class="sr-only">搜尋說明</span><input id="help-search" type="search" placeholder="搜尋說明，例如時間、分享"></label>
  </header>
  <p id="help-status" role="status"></p>
  <div class="help-layout">
    <div class="help-topics">
      <button type="button" id="topics-toggle" aria-controls="help-topics" aria-expanded="false">主題</button>
      <nav id="help-topics" class="page-nav" aria-label="說明主題">${topics.map(([id, label]) =>
      `<a href="#${id}">${label}</a>`,
    ).join("")}</nav></div>
    <div class="help-sections">
      <section id="login"><h2>登入自己的空間</h2>
        <p>到<a href="/community.html">帳號與朋友</a>，選擇適合你的登入方式。</p>
        <ul>
          <li><strong>已有帳號</strong>，輸入帳號與密碼。</li>
          <li><strong>只有原始存取金鑰</strong>，用架設時取得的金鑰登入，再建立擁有者帳號。原有歷史會保留。金鑰相當於密碼，請勿分享。</li>
          <li><strong>收到邀請</strong>，用站主提供的一次性邀請碼<a href="/community.html?view=register">建立帳號</a>。新帳號有自己的私人空間，看不到邀請人的歷史。</li>
          <li><strong>想用 Google 登入</strong>，先登入原帳號，按「連結 Google 帳號」。只需連結一次。</li>
        </ul>
        <p>登入只保留在目前分頁。登入過期時，編輯中的表單會保留。在彈出視窗用原帳號密碼或原始金鑰重新登入，再送出操作。</p>
      </section>
      <section id="import"><h2>匯入舊歷史，持續記錄新活動</h2>
        <p><strong>Firefox／Zen 目前只能暫時安裝。</strong>關閉前請確認待同步筆數為 0，重啟瀏覽器後需重新載入擴充功能。Chromium 版載入後會保留。</p>
        <ol>
          <li>依<a href="/downloads/install.md">安裝步驟</a>下載擴充功能。Chrome、Brave、Arc、Dia 選 <a href="/downloads/myzilla-chromium.zip">Chromium 版</a>，Firefox、Zen 選 <a href="/downloads/myzilla-firefox.zip">Firefox 版</a>。</li>
          <li>在每個瀏覽器設定檔分別安裝。到<a href="/community.html#account">帳號</a>取得同步金鑰。在擴充功能填入伺服器網址、瀏覽器、設定檔、裝置與金鑰，按「儲存並連線」。更換金鑰後，每個設定檔都要更新。</li>
          <li>按「開始記錄」累積新活動。既有歷史沒有前景時間，從開始記錄後才會累積。也可以先記錄，連線後再同步。</li>
          <li>要找回舊紀錄，可按「匯入本設定檔全部歷史」。擴充功能只能讀取自己的設定檔。要匯入多個瀏覽器的全部設定檔，請改用<a href="/downloads/import_history.py">歷史匯入工具</a>，依<a href="/downloads/import-contract.md">匯入步驟</a>操作。工具沒有日期或筆數上限，支援重送與續傳。</li>
          <li>到<a href="/dashboard.html#settings">匯入與設定</a>的來源清單核對瀏覽器、設定檔與筆數。已用原生工具匯入的設定檔，請勿再用擴充功能匯入。</li>
        </ol>
      </section>
      <section id="history"><h2>找回看過的文章</h2>
        <ol>
          <li>到<a href="/dashboard.html#history">瀏覽歷史</a>選擇期間。要找很久以前的文章，請選「全部」。</li>
          <li>輸入標題片段或網址，用「上一頁」和「下一頁」查看全部結果。</li>
          <li>按「清除搜尋」顯示所有紀錄。這不會刪除歷史。</li>
        </ol>
        <p>按 <kbd>/</kbd> 可跳到目前頁面的搜尋欄，編輯文字時不會觸發。長頁可用右下方的「回到頂部」。</p>
      </section>
      <section id="insights"><h2>讀懂洞察</h2>
        <p>到<a href="/dashboard.html#insights">洞察</a>切換主題、探索路徑、長期線索和網站統計。每一頁會記住自己的頁碼。</p>
        <ul>
          <li><strong>主題</strong>整理跨日期重複出現的內容。點主題可核對是哪些頁面，用「調整這個主題」改名、標記工作需要或排除不準的分類。在「我的主題調整」可恢復自動判斷。</li>
          <li><strong>探索路徑</strong>依時間整理相鄰的相關活動。你可能開了多個分頁，未必從前一頁點到下一頁。</li>
          <li><strong>和前一期比</strong>在主題頁下方，比較兩段期間的內容占比。同一頁同一天只計一次，例如 2 頁在 3 天都出現，共 6 個「頁面 × 天數」。選「全部」時以最後一筆資料為基準，未必是今天。</li>
          <li><strong>一起出現的主題</strong>也在主題頁下方，列出同一頁面共同出現的主題。</li>
          <li><strong>長期線索</strong>幫你找回跨月反覆查閱的頁面。</li>
        </ul>
        <p>這些結果在私人伺服器依標題與網址分析，可能分類不準，不推論人格。</p>
        <h3>AI 週回顧如何產生？</h3>
        <p>可以在<a href="/dashboard.html#settings">匯入與設定</a>隨時關閉，關閉前的最後一份會保留。開啟時，每天 08:00 若有新紀錄，會將擁有者的下列資料送至外部 AI 服務，推測本週重點與線索。</p><ul><li>最近 7 天的頁面標題與網址。7 天從最後一次造訪往前算，未必到今天。</li><li>同一期間的瀏覽時段，包含日期、起訖時間和頁數。</li><li>同一期間的主題統計，包含頁數、造訪次數、活躍天數和每日前五主題。主題名稱會沿用先前的分類。</li><li>這 7 天也看過的頁面，如果更早至少兩個月份看過，會附上那些月份，用來找出反覆回來的內容。</li></ul><p>不送出頁面內文，也不處理其他帳號的歷史。展開「查看依據」可核對原始頁面。</p>
      </section>
      <section id="time"><h2>前景時間與歷史推估有什麼不同？</h2>
        <p><strong>前景時間</strong>由擴充功能記錄。瀏覽器有焦點、分頁啟用且電腦未閒置時，才會累積。</p>
        <p><strong>歷史推估</strong>把同一裝置、瀏覽器和設定檔的相鄰造訪間隔歸給前一個網址。兩種時間分開呈現，不相加。</p>
        <p>假設 10:00 開啟 A，10:02 開啟 B。</p>
        <ul><li>選「小於 3 分鐘」，A 計入 2 分鐘。</li><li>選「小於 1 分鐘」，A 不計入。剛好等於門檻、間隔更長或沒有下一筆，都不補時間。</li></ul>
        <p>多分頁、閒置或不同設定檔重疊都會造成誤差，推估值不等於實際閱讀時長。到<a href="/dashboard.html#recap">停留時間</a>可切換門檻、搜尋連結和查看未納入的紀錄。</p>
      </section>
      <section id="collections"><h2>整理、備份與復原收藏</h2>
        <ol>
          <li>到<a href="/#bookmark">我的網址</a>或其他收藏頁新增網址、網摘、電影或心情。用生活分類、標籤和筆記整理，預設只有自己可見。</li>
          <li>編輯後按「儲存」。取消或離開未儲存的表單時會詢問是否放棄。按 <kbd>Esc</kbd> 可關閉對話框。</li>
          <li>刪除前會先確認。刪除後 10 分鐘內可按通知上的「復原收藏」。若已關閉通知，到「備份與還原」找「最近刪除的收藏」。原分享連結不會恢復。</li>
        </ol>
        <h3>備份與還原</h3>
        <ol>
          <li>到<a href="/#tools">備份與還原</a>下載 JSON 備份或私人 RSS。備份不含瀏覽歷史、密碼及分享連結。</li>
          <li>還原 JSON 前，先核對總筆數、將更新的項目與朋友可見筆數。相同 ID 會更新內容，保留點閱統計，不會新增重複項目。</li>
          <li>若停止匯入，已完成的部分會保留，之後可以重送。</li>
        </ol>
      </section>
      <section id="sharing"><h2>朋友可以看見什麼？</h2>
        <ul>
          <li><strong>朋友可見的收藏</strong>只讓已接受的朋友看到標題、網址、標籤與筆記。改回「只有自己」即停止分享。</li>
          <li><strong>收藏分享連結</strong>讓任何持有連結的人開啟目標網址，不含私人筆記。到<a href="/#links">短網址管理</a>撤銷。</li>
          <li><strong>興趣摘要分享</strong>讓任何持有連結的人閱讀固定快照，包含顯示名稱、造訪總數、分類次數與比例，不含原始網址或標題。到<a href="/community.html#shares">帳號與朋友的分享頁</a>撤銷。</li>
          <li><strong>朋友配對</strong>要先成為朋友，雙方都開啟比較後才會顯示興趣分類相似度。分布相似不代表性格相同。原始歷史仍只有本人可見。</li>
        </ul>
        <a href="/community.html#friends">管理朋友與配對</a>
      </section>
      <section id="curation"><h2>從看過的內容，整理成主題選集</h2>
        <ol>
          <li>在首頁的關注線索按「挑選相關頁面」，也能從瀏覽歷史、洞察依據、時間推估或原有收藏整理連結。</li>
          <li>先放進<a href="/#inbox">待整理</a>，或直接加入<a href="/#collections">選集</a>。保留、略過或復原都不會刪除原始瀏覽紀錄。</li>
          <li>編排順序、補上介紹與每篇的推薦理由。指定朋友可以共同加入與編輯，只有建立者能修改分享設定或發布快照。</li>
          <li>按「預覽與分享」核對實際公開的標題、網址與筆記。快照連結可選 1、7 或 30 天有效。後續編輯不會更新已發布的快照。</li>
          <li>封存會撤銷連結和共同編輯權限。可從已封存清單復原為私人選集。</li>
        </ol>
        <p>在擴充功能按「挑選開啟的分頁」，將選取的分頁送到待整理。Chromium 可依群組挑選，Firefox／Zen 可逐頁挑選。不會自動上傳全部分頁或關閉原分頁。</p>
      </section>
      <section id="trouble"><h2>遇到問題時</h2>
        <ul>
          <li><strong>連線失敗</strong>時，檢查網路後重試。編輯輸入會保留。若送出後斷線，先確認是否已完成，避免重複建立分享或邀請。</li>
          <li><strong>洞察或推估無法載入</strong>時，按區塊內的「重試」。若仍顯示上次結果，畫面會註明。</li>
          <li><strong>登入無效</strong>時，確認使用原帳號。Google 尚未連結時，先用密碼或原始金鑰登入並完成連結。</li>
          <li><strong>沒有資料</strong>時，切換「全部」、清除搜尋、核對帳號，再到設定頁檢查來源與同步狀態。</li>
          <li><strong>匯入被拒收</strong>時，下載錯誤報告，修正後重新匯入。收藏匯入請使用 MyZilla 匯出的 JSON 備份，瀏覽器 SQLite 歷史檔需另用原生工具。</li>
          <li><strong>無法複製</strong>時，在複製視窗手動選取內容。只出現一次的金鑰與邀請碼請保存後再離開。</li>
        </ul>
      </section>
    </div>
  </div>${siteFooter()}
</main>`;
installUX(root);
const search = document.getElementById("help-search") as HTMLInputElement;
const sections = [...root.querySelectorAll<HTMLElement>(".help-sections > section")];
const tocLinks = [...root.querySelectorAll<HTMLAnchorElement>(".help-layout nav a")];
const toggle = document.getElementById("topics-toggle")!;
const topbar = root.querySelector<HTMLElement>(".app-topbar")!;
const topEdge = () => topbar.getBoundingClientRect().height;
function alignTopic(section: HTMLElement) {
  scrollTo({ top: scrollY + section.getBoundingClientRect().top - topEdge(), behavior: "instant" });
}
let layoutWidth = innerWidth;
let pinned: HTMLElement | undefined;
function highlightTopic() {
  // After rotation, keep a shared heading in place only if the reader was still there.
  if (layoutWidth !== innerWidth) {
    layoutWidth = innerWidth;
    if (pinned && !pinned.hidden && location.hash === "#" + pinned.id) alignTopic(pinned);
  }
  const visible = [
    ...root.querySelectorAll<HTMLElement>(".help-sections > section:not([hidden])"),
  ];
  const edge = topEdge();
  const atEnd = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
  let current = visible[0];
  pinned = undefined;
  for (const section of visible) {
    const offset = section.getBoundingClientRect().top - edge;
    if (!atEnd && offset > 1) break;
    current = section;
    // Near the end, the linked topic may not have room to reach the top bar.
    if (offset >= -1 && location.hash === "#" + section.id) {
      pinned = section;
      break;
    }
  }
  for (const link of tocLinks) {
    if (!current || link.hash !== "#" + current.id) {
      link.removeAttribute("aria-current");
      continue;
    }
    if (link.hasAttribute("aria-current")) continue;
    link.setAttribute("aria-current", "location");
    const list = toggle.parentElement!;
    if (list.scrollHeight > list.clientHeight) {
      const row = link.getBoundingClientRect(), box = list.getBoundingClientRect();
      if (row.top < box.top) list.scrollTop += row.top - box.top;
      else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom;
    }
  }
}
toggle.addEventListener("click", () => {
  toggle.setAttribute("aria-expanded", String(toggle.getAttribute("aria-expanded") !== "true"));
});
toggle.parentElement!.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && toggle.checkVisibility()) {
    toggle.setAttribute("aria-expanded", "false");
    toggle.focus();
  }
});
function filter() {
  const q = search.value.trim();
  const pattern = q ? new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu") : null;
  for (const [index, section] of sections.entries()) {
    for (const mark of section.querySelectorAll("mark"))
      mark.replaceWith(mark.textContent ?? "");
    section.normalize();
    section.hidden = !!pattern &&
      tocLinks[index].textContent!.search(pattern) < 0 &&
      section.textContent!.search(pattern) < 0;
    tocLinks[index].hidden = section.hidden;
    if (!pattern || section.hidden) continue;
    const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);
    for (const node of nodes) {
      const value = node.data;
      const parts = document.createDocumentFragment();
      let start = 0;
      for (const match of value.matchAll(pattern)) {
        const mark = document.createElement("mark");
        mark.textContent = match[0];
        parts.append(value.slice(start, match.index), mark);
        start = match.index + match[0].length;
      }
      if (start) {
        parts.append(value.slice(start));
        node.replaceWith(parts);
      }
    }
  }
  // Best match first: the topic's own name, then how often the word appears.
  const score = (index: number) =>
    !pattern || sections[index].hidden
      ? 0
      : (tocLinks[index].textContent! + sections[index].querySelector("h2")!.textContent).search(pattern) >= 0
        ? 1000
        : sections[index].querySelectorAll("mark").length;
  const order = sections.map((_, i) => i).sort((a, b) => score(b) - score(a) || a - b);
  for (const i of order) {
    sections[i].parentElement!.append(sections[i]);
    tocLinks[i].parentElement!.append(tocLinks[i]);
  }
  const count = sections.filter((s) => !s.hidden).length;
  toggle.parentElement!.hidden = !count;
  document.getElementById("help-status")!.textContent = q
    ? count ? `找到 ${count} 個說明主題。清除搜尋可查看全部。` : "找不到符合的主題，請換個關鍵字再試。"
    : "";
  highlightTopic();
}
search.addEventListener("input", filter);
function jump(hash: string) {
  const section = sections.find((s) => "#" + s.id === hash);
  if (!section) return;
  if (section.hidden) {
    search.value = "";
    filter();
  }
  toggle.setAttribute("aria-expanded", "false");
  alignTopic(section);
  focusHeading(section);
  highlightTopic();
}
for (const link of tocLinks) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null, "", link.hash);
    jump(link.hash);
  });
}
addEventListener("hashchange", () => jump(location.hash));
if (location.hash) jump(location.hash);

if (["chrome-extension:", "moz-extension:"].includes(location.protocol)) {
  root.querySelectorAll<HTMLAnchorElement>('a[href^="/"]').forEach((a) => {
    a.href = "https://myzilla.observe.tw" + a.getAttribute("href");
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  });
}

addEventListener("scroll", highlightTopic, { passive: true });
addEventListener("resize", highlightTopic);
new ResizeObserver(highlightTopic).observe(root);
highlightTopic();
