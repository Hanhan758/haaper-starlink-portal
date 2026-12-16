/* Direct-page renderer. The homepage keeps its independent compact app.js. */
(() => {
  const $ = (id) => document.getElementById(id);
  const node = (tag, cls, text) => {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    if (text !== undefined) element.textContent = text;
    return element;
  };
  const link = (text, href) => {
    const element = node("a", "talos-focusable", text);
    const url = new URL(href, location.href);
    if (!["http:", "https:"].includes(url.protocol)) return node("span", "meta", text);
    element.href = url.href;
    if (url.origin !== location.origin) {
      element.target = "_blank";
      element.rel = "noopener";
    }
    return element;
  };
  const card = (title, description) => {
    const element = node("article", "card");
    element.append(node("h3", "", title));
    if (description) element.append(node("p", "meta", description));
    return element;
  };
  function theme() {
    const apply = (mode) => {
      if (!["light", "dark", "system"].includes(mode)) mode = "light";
      if (mode === "system") delete document.documentElement.dataset.talosTheme;
      else document.documentElement.dataset.talosTheme = mode;
      document.querySelectorAll(".theme-btn").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.themeMode === mode));
      });
    };
    let mode = "light";
    try { mode = localStorage.getItem("haaper-theme") || mode; } catch (_) {}
    apply(mode);
    document.querySelectorAll(".theme-btn").forEach((button) => button.addEventListener("click", () => {
      apply(button.dataset.themeMode);
      try { localStorage.setItem("haaper-theme", button.dataset.themeMode); } catch (_) {}
    }));
  }
  async function data(name) {
    const response = await fetch(`data/${name}.json`);
    if (!response.ok) throw new Error(`Cannot load ${name}`);
    return response.json();
  }
  function satellites(payload) {
    for (const satellite of payload.satellites) {
      const item = card(satellite.name, satellite.summary);
      item.append(node("p", "meta", `${satellite.status_label} · ${satellite.layer}`));
      item.append(node("p", "", satellite.open_boundary));
      item.append(node("p", "meta", satellite.audience));
      item.append(link(satellite.repo_url.startsWith("http") ? "查看项目 →" : "查看准备中的微任务 →",
        satellite.repo_url.startsWith("http") ? satellite.repo_url : "docs/GOOD_FIRST_MISSIONS.md"));
      $("sat-cards").append(item);
    }
  }
  function wall(payload, satData) {
    const levels = Object.fromEntries(payload.levels.map((level) => [level.id, level.name]));
    for (const level of payload.levels) {
      const item = card(`${level.name} · ${level.stage}`, level.rule);
      $("growth-ladder").append(item);
    }
    const modal = $("member-modal");
    let opener;
    const close = () => { modal.dataset.open = "false"; opener?.focus(); };
    $("modal-close").addEventListener("click", close);
    modal.addEventListener("click", (event) => { if (event.target === modal) close(); });
    modal.addEventListener("keydown", (event) => {
      if (event.key === "Escape") { event.preventDefault(); close(); }
      if (event.key !== "Tab") return;
      const controls = [...modal.querySelectorAll("button, a[href]")];
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    const showMember = (member, button) => {
      opener = button;
      $("modal-name").textContent = member.display_name;
      $("modal-meta").textContent = `${levels[member.level]} · ${member.tagline}`;
      $("modal-contribs").replaceChildren();
      for (const contribution of member.contributions) {
        const item = node("li");
        const date = contribution.recorded_at ?? contribution.merged_at;
        item.append(link(`${contribution.title}${date ? ` (${date})` : ""}`, contribution.evidence_url));
        $("modal-contribs").append(item);
      }
      modal.dataset.open = "true";
      $("modal-close").focus();
    };
    let track = "all", satellite = "all";
    const render = () => {
      const members = payload.contributors.filter((member) =>
        (track === "all" || member.tracks.includes(track)) &&
        (satellite === "all" || member.satellites.includes(satellite)));
      $("wall-cards").replaceChildren();
      for (const member of members) {
        const item = card(member.display_name, member.tagline);
        item.append(node("p", "meta", `${member.is_placeholder ? "虚位 · " : ""}${levels[member.level]}`));
        const button = node("button", "btn talos-focusable", "查看贡献");
        button.type = "button";
        button.addEventListener("click", () => showMember(member, button));
        item.append(button);
        $("wall-cards").append(item);
      }
      if (!members.length) $("wall-cards").append(node("p", "meta", "当前筛选下暂无成员。"));
    };
    const filters = (id, choices, change) => {
      const buttons = choices.map(([value, text]) => {
        const button = node("button", "btn talos-focusable", text);
        button.type = "button";
        button.dataset.filter = value;
        button.setAttribute("aria-pressed", String(value === "all"));
        button.addEventListener("click", () => {
          buttons.forEach((other) => other.setAttribute("aria-pressed", String(other === button)));
          change(value);
          render();
        });
        $(id).append(button);
        return button;
      });
    };
    filters("track-filters", [["all", "全部轨道"], ...Object.entries(payload.tracks).map(([id, entry]) => [id, entry.label])], value => { track = value; });
    filters("sat-filters", [["all", "全部卫星"], ...satData.satellites.map(entry => [entry.id, entry.name.split(" · ")[0]])], value => { satellite = value; });
    render();
  }
  function stage(payload) {
    for (const entry of payload.stages) {
      const item = card(`${entry.duration} · ${entry.title}`, entry.format);
      item.append(node("p", "meta", entry.level), node("p", "", entry.support));
      $("stage-cards").append(item);
    }
    for (const entry of payload.sessions) {
      const item = node("div", "clean-row");
      item.append(node("span", "meta", `${entry.week} · ${entry.date}`), node("span", "", entry.title), node("span", "meta", entry.state_label));
      $("session-list").append(item);
    }
  }
  function roadmap(payload) {
    for (const entry of payload.gates) {
      const item = card(entry.label, `${entry.current} / ${entry.target} ${entry.unit}`);
      $("gate-cards").append(item);
    }
    for (const entry of payload.weeks) {
      const item = node("div", "clean-row");
      item.append(node("strong", "", `${entry.week} (${entry.dates})`), node("span", "meta", `${entry.focus}：${entry.deliverables.join(" · ")}`), node("span", "meta", `${entry.progress}%`));
      $("gantt-list").append(item);
    }
    for (const entry of payload.evolution) {
      const item = card(`${entry.code} · ${entry.title}`, entry.tags.join(" · "));
      item.append(node("p", "meta", entry.horizon));
      $("evo-ladder").append(item);
    }
  }
  async function boot() {
    theme();
    switch (document.body.dataset.page) {
      case "satellites": satellites(await data("satellites")); break;
      case "wall": {
        const [members, satData] = await Promise.all([data("contributors"), data("satellites")]);
        wall(members, satData);
        break;
      }
      case "stage": stage(await data("schedule")); break;
      case "roadmap": roadmap(await data("schedule")); break;
      default: throw new Error("Unknown direct page");
    }
    document.body.dataset.loaded = "true";
  }
  boot().catch(() => {
    const notice = node("p", "page-load-error", "页面数据加载失败，请刷新重试。也可先返回总览或查看页尾文档。");
    notice.setAttribute("role", "alert");
    document.querySelector("main").prepend(notice);
  });
})();
