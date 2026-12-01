(() => {
  "use strict";
  const byId = (id) => document.getElementById(id);
  const concurrency = [32, 64, 96];
  const policies = ["off", "5s", "30s"];
  const modes = {keep_running: "常驻", pause_resume: "暂停／恢复"};
  const labels = {passed: "通过", diagnostic: "仅诊断"};
  let matrix;
  let selection;
  let selectionObserver;
  let selectionTimeout;
  const benchmark = byId("cache-matrix-benchmark");
  const table = byId("cache-matrix-body");
  const progress = byId("cache-matrix-progress");

  function node(tag, text, className) {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function renderCell(row, cell, title) {
    const td = document.createElement("td");
    const status = node("span", labels[cell.status] ?? "无记录", "cache-matrix-badge");
    status.dataset.status = cell.status;
    td.append(status);
    if (cell.scenario) {
      const rate = cell.throughput?.[benchmark.value];
      if (Number.isFinite(rate)) td.append(node("strong", (60 * rate).toFixed(2), "cache-matrix-rate"));
      if (Number.isInteger(cell.failed_calls) && Number.isInteger(cell.cache_success)) {
        td.append(node("small", `失败调用 ${cell.failed_calls} · 清理成功 ${cell.cache_success} / 漏过 ${cell.cache_missed ?? "—"}`));
      }
      const details = node("button", "场景详情", "cache-matrix-details");
      details.type = "button";
      details.dataset.scenario = cell.scenario;
      details.setAttribute("aria-label", `${title} 场景详情`);
      td.append(details);
    }
    row.append(td);
  }

  function render() {
    const selected = document.activeElement?.dataset.scenario;
    const rows = [];
    const cells = [];
    for (const n of concurrency) {
      for (const [mode, name] of Object.entries(modes)) {
        const row = document.createElement("tr");
        const label = node("th", `${n} · ${name}`);
        label.scope = "row";
        row.append(label);
        for (const policy of policies) {
          const cell = matrix.pairs[`${n}/${policy}`].modes[mode];
          cells.push(cell);
          renderCell(row, cell, `${n} 并发 ${name} ${policy === "off" ? "禁用定时清理" : policy}`);
        }
        rows.push(row);
      }
    }
    table.replaceChildren(...rows);
    if (selected) Array.from(table.querySelectorAll("button")).find((button) => button.dataset.scenario === selected)?.focus({preventScroll: true});
    const archived = cells.length;
    const passed = cells.filter((cell) => cell.status === "passed").length;
    progress.textContent = `已归档 ${archived} 个场景 · ${passed} 个通过 · ${archived - passed} 个仅诊断`;
  }

  function openScenario(id) {
    const select = byId("scenario-select");
    const feedback = byId("cache-matrix-selection");
    selection = id;
    selectionObserver?.disconnect();
    clearTimeout(selectionTimeout);
    const apply = () => {
      if (select.disabled || !Array.from(select.options).some((option) => option.value === selection)) return false;
      select.value = selection;
      select.dispatchEvent(new Event("change", {bubbles: true}));
      select.focus();
      feedback.textContent = "";
      selectionObserver?.disconnect();
      clearTimeout(selectionTimeout);
      return true;
    };
    if (apply()) return;
    feedback.textContent = "正在载入场景…";
    selectionObserver = new MutationObserver(apply);
    selectionObserver.observe(select, {childList: true, attributes: true, attributeFilter: ["disabled"]});
    const refresh = byId("refresh-button");
    if (!refresh.disabled) refresh.click();
    selectionTimeout = setTimeout(() => {
      selectionObserver.disconnect();
      feedback.textContent = "未能载入场景，请刷新结果后重试。";
    }, 15000);
  }

  async function refreshMatrix() {
    try {
      const manifest = new URL(document.documentElement.dataset.profilerManifest, document.baseURI);
      const response = await fetch(new URL("matrix.json", manifest));
      if (!response.ok) throw new Error(String(response.status));
      matrix = await response.json();
      render();
    } catch {
      progress.textContent = "无法读取对照矩阵。";
    }
  }

  benchmark.addEventListener("change", () => { if (matrix) render(); });
  table.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-scenario]");
    if (button) openScenario(button.dataset.scenario);
  });
  refreshMatrix();
})();
