(() => {
  const GLYPH = { "in-progress": "▶", active: "▶", pending: "⏸", preparing: "⏸", verified: "✓", unverified: "○", preview: "○" };
  const ST_CLS = { "in-progress": "st-active", active: "st-active", pending: "st-pending", preparing: "st-pending", preview: "st-preview", unverified: "st-preview" };

  function el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function initTheme() {
    const root = document.documentElement;
    const apply = (mode) => {
      if (mode === "system") delete root.dataset.talosTheme;
      else root.dataset.talosTheme = mode;
      document.querySelectorAll(".theme-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeMode === mode)));
    };
    apply(localStorage.getItem("haaper-theme") || "light");
    document.querySelectorAll(".theme-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        localStorage.setItem("haaper-theme", btn.dataset.themeMode);
        apply(btn.dataset.themeMode);
      });
    });
  }

  function initTabs() {
    const tabs = document.querySelectorAll(".tab-btn");
    tabs.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        tabs.forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
        document.querySelectorAll(".tab-panel").forEach((p) => {
          p.hidden = p.id !== `panel-${target}`;
        });
      });
    });
  }

  function initQuest(unlock) {
    const selRole = document.getElementById("sel-role");
    const selOs = document.getElementById("sel-os");
    const selAi = document.getElementById("sel-ai");
    let done = new Set(JSON.parse(localStorage.getItem("haaper-quest-done") || "[]"));

    const getCmd = () => {
      const os = selOs.value === "mac" ? "macOS" : "Windows";
      const ai = selAi.value === "claude" ? "Claude Code" : selAi.value === "codex" ? "Codex" : "豆包/通用 AI";
      return `在 ${os} 下载 TalosBrain v1 基础包 → Obsidian 打开 → 用 ${ai} 按 START-HERE.md 初始化并写第 1 条笔记`;
    };

    const render = () => {
      const os = selOs.value === "mac" ? "macOS" : "Windows";
      const ai = selAi.value === "claude" ? "Claude Code" : selAi.value === "codex" ? "Codex" : "通用 AI";
      const steps = [
        { id: "s1", text: `下载 TalosBrain v1 开源基础包，在 ${os} 用 Obsidian 打开` },
        { id: "s2", text: `用 ${ai} 跑通一次「建库 → 写笔记 → 检索」最小闭环` },
        { id: "s3", text: "截图你的第二大脑目录，记下 1 个真实体验或卡点" },
        { id: "s4", text: "点击「复制上墙打卡」发到群或 GitHub（starlink:unlock）推进解锁条 +1" },
      ];

      const list = document.getElementById("quest-list");
      list.innerHTML = "";
      for (const s of steps) {
        const isDone = done.has(s.id);
        const li = el("li", "quest-item");
        li.dataset.done = String(isDone);
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = isDone;
        cb.addEventListener("change", () => {
          if (cb.checked) done.add(s.id);
          else done.delete(s.id);
          localStorage.setItem("haaper-quest-done", JSON.stringify([...done]));
          render();
        });
        li.appendChild(cb);
        li.appendChild(el("span", "", s.text));
        li.addEventListener("click", (e) => {
          if (e.target !== cb) {
            cb.checked = !cb.checked;
            cb.dispatchEvent(new Event("change"));
          }
        });
        list.appendChild(li);
      }

      const bonus = done.size === 4 ? 1 : 0;
      const cur = (unlock?.current || 1) + bonus;
      const target = unlock?.target || 20;
      document.getElementById("unlock-label").textContent = `TalosBrain 分步解锁开源：${cur} / ${target} 份实测${bonus ? " (+1)" : ""}`;
      document.getElementById("unlock-bar").style.width = `${Math.min(100, Math.round((cur / target) * 100))}%`;
      document.getElementById("quest-stars").textContent = `${"★ ".repeat(done.size)}${"☆ ".repeat(4 - done.size)} (${done.size}/4)`;
      document.getElementById("quest-tip").textContent = bonus ? "✓ 已通关，快去打卡上墙！" : "勾选全部 4 步可预览解锁进度 +1";
    };

    [selRole, selOs, selAi].forEach((s) => s.addEventListener("change", render));

    const bindCopy = (id, fn) => {
      const btn = document.getElementById(id);
      const orig = btn.textContent;
      btn.addEventListener("click", async () => {
        try { if (navigator.clipboard) await navigator.clipboard.writeText(fn()); } catch (_) {}
        btn.textContent = "已复制 ✓";
        setTimeout(() => { btn.textContent = orig; }, 1400);
      });
    };

    bindCopy("btn-copy-cmd", getCmd);
    bindCopy("btn-copy-checkin", () => `【星链打卡 · starlink:unlock】${selRole.options[selRole.selectedIndex].text} · ${selOs.value} · ${selAi.value} · 已跑通 TalosBrain v1 建库，申请上墙！`);
    render();
  }

  async function boot() {
    initTheme();
    initTabs();
    const [satRes, contribRes, schedRes] = await Promise.all([
      fetch("data/satellites.json"),
      fetch("data/contributors.json"),
      fetch("data/schedule.json"),
    ]);
    const satData = await satRes.json();
    const contribData = await contribRes.json();
    const schedData = await schedRes.json();

    initQuest(satData.unlock_campaign);

    /* 三核卫星极简 3 行 */
    const satList = document.getElementById("sat-list");
    const ratios = { talosbrain: "70%", "mcp-lab": "20%", "talos-geb": "10%" };
    for (const s of satData.satellites) {
      const li = el("li", "clean-row");
      li.appendChild(el("strong", "", s.name.split(" · ")[0]));
      li.appendChild(el("span", "muted", `${s.layer} · ${s.promo_channels} · 精力 ${ratios[s.id]}`));
      const right = el("span", "");
      right.appendChild(el("span", `state-dot ${ST_CLS[s.status] || "st-preview"}`, `${GLYPH[s.status] || "○"} ${s.status_label} `));
      const a = el("a", "talos-focusable", "↗");
      a.href = s.repo_url.startsWith("http") ? s.repo_url : "docs/GOOD_FIRST_MISSIONS.md";
      a.target = "_blank";
      a.rel = "noopener";
      right.appendChild(a);
      li.appendChild(right);
      satList.appendChild(li);
    }

    /* 贡献墙极简徽章 */
    const levelMap = Object.fromEntries(contribData.levels.map((l) => [l.id, l.name]));
    const pills = document.getElementById("member-pills");
    const modal = document.getElementById("member-modal");
    document.getElementById("modal-close").addEventListener("click", () => { modal.dataset.open = "false"; });

    for (const m of contribData.contributors) {
      const btn = el("button", `member-pill talos-focusable ${m.is_placeholder ? "placeholder" : ""}`, `${m.display_name} · ${levelMap[m.level] || m.level}`);
      btn.type = "button";
      btn.addEventListener("click", () => {
        document.getElementById("modal-name").textContent = m.display_name;
        document.getElementById("modal-meta").textContent = `${levelMap[m.level] || m.level} · ${m.tagline}`;
        const ul = document.getElementById("modal-contribs");
        ul.innerHTML = "";
        for (const c of m.contributions) {
          const li = el("li", "");
          const a = el("a", "talos-focusable", `${c.title} (${c.merged_at})`);
          a.href = c.evidence_url;
          a.target = "_blank";
          a.rel = "noopener";
          li.appendChild(a);
          ul.appendChild(li);
        }
        modal.dataset.open = "true";
      });
      pills.appendChild(btn);
    }

    /* 公开技术会排期 */
    const sessList = document.getElementById("session-list");
    for (const s of schedData.sessions) {
      const li = el("li", "clean-row");
      li.appendChild(el("span", "muted", `${s.week} · ${s.date}`));
      li.appendChild(el("span", "", s.title));
      li.appendChild(el("span", `state-dot ${ST_CLS[s.state] || "st-preview"}`, `${GLYPH[s.state] || "○"} ${s.state_label}`));
      sessList.appendChild(li);
    }

    /* 6周排期 */
    const gantt = document.getElementById("gantt-list");
    for (const w of schedData.weeks) {
      const li = el("li", "clean-row");
      li.appendChild(el("strong", "", `${w.week} (${w.dates})`));
      li.appendChild(el("span", "muted", `${w.focus}：${w.deliverables.join(" · ")}`));
      li.appendChild(el("span", `state-dot ${ST_CLS[w.state] || "st-preview"}`, `${GLYPH[w.state] || "○"} ${w.progress}%`));
      gantt.appendChild(li);
    }
  }

  boot();
})();
