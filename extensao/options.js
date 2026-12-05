const $ = (s) => document.querySelector(s);
const esc = vpEsc;

function flash(el, text) {
  el.textContent = text;
  setTimeout(() => { el.textContent = ""; }, 2500);
}

// ---------- Abas ----------
document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => {
  document.querySelectorAll(".tab, .panel").forEach((e) => e.classList.remove("active"));
  t.classList.add("active");
  $("#" + t.dataset.tab).classList.add("active");
}));

// ---------- Áreas ----------
let currentArea = null;

async function renderAreas() {
  const st = await vpMigrate();
  const allowed = vpAreasAllowed(st);
  if (!currentArea || !st.areas.some((a) => a.id === currentArea)) currentArea = (vpActiveArea(st) || st.areas[0]).id;
  const tabs = st.areas.map((a, i) => `<button class="areatab ${a.id === currentArea ? "on" : ""} ${i >= allowed ? "locked" : ""}" data-id="${a.id}">${esc(a.name)}${i >= allowed ? " 🔒" : ""}</button>`);
  tabs.push(`<button class="areatab ${st.areas.length >= allowed ? "locked" : ""}" id="addArea">+ Nova área${st.areas.length >= allowed ? " 🔒" : ""}</button>`);
  $("#areaTabs").innerHTML = tabs.join("");
  $("#areaTabs").querySelectorAll("[data-id]").forEach((b) => b.addEventListener("click", () => { currentArea = b.dataset.id; renderAreas(); }));
  $("#addArea").addEventListener("click", async () => {
    const s = await vpMigrate();
    if (s.areas.length >= vpAreasAllowed(s)) {
      const u = await vpUsage();
      $("#areaLock").style.display = "block";
      $("#areaLock").innerHTML = u.tier === "max"
        ? `Você já está no ${esc(VP_PLANS.max.name)}, que permite até ${VP_PLANS.max.areas} áreas.`
        : `Seu plano permite ${vpAreasAllowed(s)} área(s). Para se candidatar em mais de uma área (ex.: Enfermagem e Estágio em TI), use o <b>${esc(VP_PLANS.turbo.name)}</b> (${VP_PLANS.turbo.areas} áreas) ou o <b>${esc(VP_PLANS.max.name)}</b> (${VP_PLANS.max.areas} áreas).` + upgradeButtons(u.tier);
      return;
    }
    const a = vpNewArea("Nova área");
    await vpSet({ areas: [...s.areas, a] });
    currentArea = a.id;
    renderAreas();
  });
  const idx = st.areas.findIndex((a) => a.id === currentArea);
  const locked = idx >= allowed;
  $("#areaLock").style.display = locked ? "block" : "none";
  if (locked) {
    const u = await vpUsage();
    $("#areaLock").innerHTML = `Esta área está bloqueada no seu plano atual. Seus dados continuam guardados e voltam a funcionar com o ${esc(VP_PLANS.turbo.name)} ou o ${esc(VP_PLANS.max.name)}.` + upgradeButtons(u.tier);
  }
  $("#delArea").style.display = st.areas.length > 1 ? "inline-block" : "none";
  await vpEditorArea($("#areaBox"), currentArea, { onChange: renderAreaTabsOnly });
}

// Botões de contratar que aparecem junto dos avisos de limite. Levam à aba Planos
// (quando o pagamento estiver ligado, cada botão abre direto o pagamento do plano).
function upgradeButtons(tier) {
  const plans = tier === "turbo" ? ["max"] : ["turbo", "max"];
  return `<div class="upbtns">${plans.map((k) => `<button class="primary" data-upgrade="${k}">Quero o ${esc(VP_PLANS[k].name)} · ${esc(VP_PLANS[k].price)}</button>`).join("")}</div>`;
}

$("#goPlans").addEventListener("click", () => {
  const tab = document.querySelector('.tab[data-tab="planos"]');
  if (tab) tab.click();
  $("#planos").scrollIntoView({ behavior: "smooth", block: "start" });
});

document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-upgrade]");
  if (!b) return;
  const tab = document.querySelector('.tab[data-tab="planos"]');
  if (tab) tab.click();
  const card = document.querySelector(`[data-plan="${b.dataset.upgrade}"]`);
  if (card) { card.scrollIntoView({ behavior: "smooth", block: "center" }); card.classList.add("flash"); setTimeout(() => card.classList.remove("flash"), 1600); }
});

async function renderAreaTabsOnly() {
  const st = await vpGet();
  st.areas.forEach((a) => { const b = $(`#areaTabs [data-id="${a.id}"]`); if (b) b.firstChild.textContent = a.name; });
}

$("#delArea").addEventListener("click", async () => {
  const st = await vpMigrate();
  const a = st.areas.find((x) => x.id === currentArea);
  if (!a || st.areas.length < 2) return;
  if (!confirm(`Apagar a área “${a.name}” com o currículo e as respostas dela? Isso não pode ser desfeito.`)) return;
  const areas = st.areas.filter((x) => x.id !== currentArea);
  await vpSet({ areas, activeArea: areas[0].id });
  currentArea = areas[0].id;
  renderAreas();
});

// ---------- Modelo de e-mail ----------
async function renderTpl() {
  const st = await vpMigrate();
  const sel = $("#tplArea");
  const keep = sel.value;
  sel.innerHTML = st.areas.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("");
  sel.value = st.areas.some((a) => a.id === keep) ? keep : (vpActiveArea(st) || st.areas[0]).id;
  const area = st.areas.find((a) => a.id === sel.value);
  const t = { ...VP_EMAIL_DEFAULT, ...((area && area.emailTemplate) || {}) };
  $("#tplSubject").value = t.subject;
  $("#tplBody").value = t.body;
  previewTpl();
}

async function previewTpl() {
  const st = await vpMigrate();
  const area = st.areas.find((a) => a.id === $("#tplArea").value) || vpActiveArea(st);
  const e = vpBuildEmail({ subject: $("#tplSubject").value, body: $("#tplBody").value }, vpProfileValues(st.profile, area),
    { title: (area && area.name !== "Minha área" && area.name) || "Técnico de Enfermagem", company: "Empresa Exemplo" });
  $("#tplPreview").textContent = `Assunto: ${e.subject}\n\n${e.body}`;
}

$("#tplSubject").addEventListener("input", previewTpl);
$("#tplBody").addEventListener("input", previewTpl);
$("#tplArea").addEventListener("change", renderTpl);
$("#saveTpl").addEventListener("click", async () => {
  const id = $("#tplArea").value;
  const tpl = { subject: $("#tplSubject").value, body: $("#tplBody").value };
  await vpUpdateArea(id, (a) => { a.emailTemplate = tpl; return a; });
  flash($("#tplMsg"), "Modelo salvo para esta área!");
});
$("#resetTpl").addEventListener("click", async () => {
  await vpUpdateArea($("#tplArea").value, (a) => { delete a.emailTemplate; return a; });
  renderTpl();
});

// ---------- Respostas salvas (por área) ----------
async function renderAnswers() {
  const st = await vpMigrate();
  const sel = $("#ansArea");
  const keep = sel.value;
  sel.innerHTML = st.areas.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("");
  sel.value = st.areas.some((a) => a.id === keep) ? keep : (vpActiveArea(st) || st.areas[0]).id;
  const area = st.areas.find((a) => a.id === sel.value);
  const answers = (area && area.answers) || [];
  $("#answersList").innerHTML = answers.length ? answers.map((a, i) => `
    <div class="answer">
      <div class="q">${esc(a.label || a.q)}</div>
      <input data-i="${i}" class="ans" value="${esc(a.a)}">
      <button class="danger" data-del="${i}" title="Apagar">Apagar</button>
    </div>`).join("") : `<p class="hint">Nenhuma resposta salva nesta área ainda.</p>`;
}

$("#ansArea").addEventListener("change", renderAnswers);

$("#answersList").addEventListener("change", async (e) => {
  if (!e.target.classList.contains("ans")) return;
  await vpUpdateArea($("#ansArea").value, (a) => { a.answers[+e.target.dataset.i].a = e.target.value; return a; });
});

$("#answersList").addEventListener("click", async (e) => {
  if (!e.target.dataset.del) return;
  await vpUpdateArea($("#ansArea").value, (a) => { a.answers.splice(+e.target.dataset.del, 1); return a; });
  renderAnswers();
});

$("#addAnswer").addEventListener("click", async () => {
  const label = $("#newQ").value.trim(), ans = $("#newA").value.trim();
  if (!label || !ans) return;
  await vpUpdateArea($("#ansArea").value, (a) => {
    const q = vpNorm(label);
    const i = a.answers.findIndex((x) => x.q === q);
    const item = { q, label, a: ans, updated: Date.now() };
    if (i >= 0) a.answers[i] = item; else a.answers.push(item);
    return a;
  });
  $("#newQ").value = ""; $("#newA").value = "";
  renderAnswers();
});

// ---------- Histórico ----------
async function renderHistory() {
  const { history } = await vpGet();
  // Totais no topo: só conta o que foi enviado (status depois de "Iniciada").
  const sent = history.filter((h) => h.status && h.status !== "Iniciada");
  const isEmail = (h) => String(h.key || "").startsWith("email:") || String(h.site || "").startsWith("E-mail:");
  const emails = sent.filter(isEmail).length;
  const sites = sent.length - emails;
  const open = history.length - sent.length;
  $("#histStats").innerHTML = `
    <div class="hstat total"><b>${sent.length}</b><span>candidaturas no total</span></div>
    <div class="hstat"><b>${sites}</b><span>vagas aplicadas nos sites</span></div>
    <div class="hstat"><b>${emails}</b><span>currículos enviados por e-mail</span></div>
    ${open ? `<p class="hint small hopen">${open} ${open === 1 ? "vaga iniciada e ainda não enviada" : "vagas iniciadas e ainda não enviadas"}</p>` : ""}`;
  $("#historyEmpty").style.display = history.length ? "none" : "block";
  $("#historyBody").innerHTML = history.map((h) => `
    <tr data-id="${esc(h.id)}">
      <td>${new Date(h.date).toLocaleDateString("pt-BR")}</td>
      <td><input data-f="title" value="${esc(h.title)}"></td>
      <td><input data-f="company" value="${esc(h.company)}" placeholder="Empresa"></td>
      <td>${esc(h.areaName || "")}</td>
      <td>${h.url ? `<a href="${esc(h.url)}" target="_blank" rel="noopener">${esc(h.site)}</a>` : esc(h.site)}</td>
      <td><select data-f="status">${VP_STATUSES.map((s) => `<option ${s === h.status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
      <td><button class="danger" data-del="1" title="Apagar">Apagar</button></td>
    </tr>`).join("");
}

$("#historyBody").addEventListener("change", async (e) => {
  const f = e.target.dataset.f;
  if (!f) return;
  const id = e.target.closest("tr").dataset.id;
  const { history } = await vpGet();
  const item = history.find((h) => h.id === id);
  if (item) { item[f] = e.target.value; await vpSet({ history }); }
});

$("#historyBody").addEventListener("click", async (e) => {
  if (!e.target.dataset.del) return;
  const id = e.target.closest("tr").dataset.id;
  const { history } = await vpGet();
  await vpSet({ history: history.filter((h) => h.id !== id) });
  renderHistory();
});

$("#exportCsv").addEventListener("click", async () => {
  const { history } = await vpGet();
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [["Data", "Vaga", "Empresa", "Área", "Site", "Status", "Link"]]
    .concat(history.map((h) => [new Date(h.date).toLocaleDateString("pt-BR"), h.title, h.company, h.areaName, h.site, h.status, h.url]));
  const csv = "﻿" + rows.map((r) => r.map(cell).join(";")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = "minhas-candidaturas.csv";
  a.click();
});

// ---------- Uso e planos ----------
async function renderUsage() {
  const u = await vpUsage();
  $("#ringBig").innerHTML = vpRingSvg(u.used, u.limit, 58);
  $("#usageLine1").textContent = vpUsageText(u);
  $("#goPlans").textContent = u.tier === "max" ? "Meu plano" : "⭐ Planos";
  const { plan } = await vpGet();
  const renew = !!(plan && plan.renew) && u.tier !== "free";
  $("#usageLine2").textContent = u.tier === "free" ? `Plano Grátis · renova em ${vpDateShort(u.resetAt)}`
    : renew ? `${u.name} · renova em ${vpDateShort(u.resetAt)}` : `${u.name} · válido até ${vpDateShort(u.resetAt)}`;
  const perks = {
    free: ["10 candidaturas por mês", "1 área de vaga", "Perfil, certificados e histórico"],
    turbo: ["Até 30 candidaturas por mês", "2 áreas de vaga, cada uma com seu currículo", "Cancele quando quiser, em 1 clique"],
    max: ["Candidaturas ilimitadas", "Até 5 áreas de vaga, cada uma com seu currículo", "Cancele quando quiser, em 1 clique"]
  };
  const current = (k) => renew
    ? `<button class="secondary" disabled>Seu plano atual</button>
       <p class="hint small planinfo">Renova sozinho em ${vpDateShort(u.resetAt)}.</p>
       <button class="linkbtn" data-cancel="1">Cancelar renovação automática</button>`
    : `<button class="secondary" disabled>Seu plano atual</button>
       <p class="hint small planinfo">Renovação cancelada: o plano vale até ${vpDateShort(u.resetAt)}.</p>
       <button class="linkbtn" data-buy="${k}" data-mode="sub" data-manage="1">Voltar a renovar</button>`;
  $("#planCards").innerHTML = Object.entries(VP_PLANS).map(([k, p]) => `
    <div class="plan ${k === u.tier ? "current" : ""} ${k === "max" ? "hot" : ""}" data-plan="${k}">
      ${k === "max" ? '<span class="tag">Ilimitado</span>' : ""}
      <h4>${esc(p.name)}</h4>
      ${p.launch ? '<span class="launch">🚀 Preço de lançamento</span>' : ""}
      <div class="price">${p.price ? esc(p.price) + " <small>/ mês</small>" : "R$ 0"}</div>
      <ul>${perks[k].map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      ${k === "free" ? (k === u.tier ? '<button class="secondary" disabled>Seu plano atual</button>' : "")
        : k === u.tier ? current(k)
        : `<button class="primary" data-buy="${k}" data-mode="sub">Assinar · ${esc(p.price)}/mês</button>
           <p class="hint small planinfo">Renova todo mês. <b>Quer só 30 dias?</b> Assine e cancele quando quiser, em 1 clique: você continua usando até o fim do mês pago e não é cobrado de novo.</p>`}
    </div>`).join("") + `<p class="hint small loginline">Já assinou em outro computador ou navegador?
      <button class="linkbtn inline" id="extLogin">Entrar com o e-mail da assinatura</button></p>`;
  $("#extLogin").addEventListener("click", async () => {
    const r = await chrome.runtime.sendMessage({ type: "openLogin" }).catch(() => null);
    if (!r || !r.ok) flash($("#planMsg"), "Não foi possível abrir a página de login. Confira sua internet e tente de novo.");
  });
}
// Ao abrir as configurações, confere a assinatura no ExtensionPay.
chrome.runtime.sendMessage({ type: "syncPlan" }).catch(() => {});

// Compra: o pagamento é feito no ExtensionPay (Stripe).
// Assinar abre o pagamento do plano; cancelar ou voltar a renovar abre a página de gerenciar assinatura.
document.addEventListener("click", async (e) => {
  const buy = e.target.closest && e.target.closest("[data-buy]");
  const cancel = e.target.closest && e.target.closest("[data-cancel]");
  if (!buy && !cancel) return;
  const r = await chrome.runtime.sendMessage(cancel || (buy && buy.dataset.manage)
    ? { type: "manageSubscription" } : { type: "openPayment", tier: buy.dataset.buy }).catch(() => null);
  if (!r || !r.ok) flash($("#planMsg"), "Não foi possível abrir a página de pagamento. Confira sua internet e tente de novo.");
});

// ---------- Backup ----------
async function renderBackupInfo() {
  const st = await vpGet();
  $("#autoLearn").checked = !!st.consent && st.autoLearn !== false;
  $("#lastBackup").textContent = st.lastBackup
    ? `Último backup: ${new Date(st.lastBackup).toLocaleDateString("pt-BR")}`
    : "Você ainda não fez nenhum backup.";
  // Lembrete: sem backup, ou o último tem mais de 30 dias, e já existe algo para guardar.
  const hasData = (st.areas || []).some((a) => a.resume || (a.answers || []).length) || (st.profile && st.profile.nomeCompleto);
  const old = !st.lastBackup || Date.now() - st.lastBackup > 30 * DAY;
  const snoozed = st.backupNudgeSnooze && Date.now() < st.backupNudgeSnooze;
  $("#backupNudge").style.display = hasData && old && !snoozed ? "flex" : "none";
  $("#backupNudgeText").textContent = st.lastBackup ? "Seu último backup tem mais de 30 dias." : "Você ainda não fez um backup.";
}

async function doExport() {
  const obj = await vpExportData();
  vpDownloadJson(obj, vpBackupFilename());
  renderBackupInfo();
}

$("#exportBtn").addEventListener("click", doExport);
$("#autoLearn").addEventListener("change", async (e) => {
  await vpSet(e.target.checked ? { autoLearn: true, consent: true, consentAt: Date.now() } : { autoLearn: false });
  vpShowSaved();
});
$("#nudgeExport").addEventListener("click", doExport);
$("#nudgeClose").addEventListener("click", async () => {
  await vpSet({ backupNudgeSnooze: Date.now() + 7 * DAY });
  renderBackupInfo();
});

$("#importFile").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  const box = $("#importPreview");
  if (!f) return;
  try {
    const { obj, summary: s } = vpReadBackup(await f.text());
    box.innerHTML = `<div class="preview"><b>Backup de ${esc(new Date(s.data).toLocaleDateString("pt-BR"))}${s.nome ? " · " + esc(s.nome) : ""}</b>
      <ul><li>Áreas: ${esc(s.areas.join(", ") || "nenhuma")}</li><li>${s.curriculos} currículo(s), ${s.certificados} certificado(s)</li>
      <li>${s.respostas} resposta(s) salva(s)</li><li>${s.candidaturas} candidatura(s) no histórico</li></ul>
      <button class="primary" id="confirmImport">Substituir meus dados por este backup</button></div>`;
    $("#confirmImport").addEventListener("click", async () => {
      await vpImportData(obj);
      box.innerHTML = '<p class="msg">Backup restaurado! ✔</p>';
      e.target.value = "";
      location.reload();
    });
  } catch (err) {
    box.innerHTML = `<p class="err">${esc(err.message)}</p>`;
  }
});

$("#wipeBtn").addEventListener("click", async () => {
  if (!confirm("Apagar todos os seus dados da VagaPronta neste navegador? Isso não pode ser desfeito. Se quiser guardar, faça um backup antes.")) return;
  await vpWipeData();
  location.reload();
});

// ---------- Sites desativados ----------
async function renderSites() {
  const { disabledSites = [] } = await chrome.storage.local.get({ disabledSites: [] });
  $("#extraSites").innerHTML = disabledSites.length
    ? disabledSites.map((d) => `<div class="site"><span>${esc(d)}</span><button class="secondary small-btn" data-site="${esc(d)}">Reativar</button></div>`).join("")
    : '<p class="hint small">Nenhum. A VagaPronta está ligada em todos os sites de vagas.</p>';
  $("#extraSites").querySelectorAll("[data-site]").forEach((b) => b.addEventListener("click", async () => {
    const { disabledSites = [] } = await chrome.storage.local.get({ disabledSites: [] });
    await chrome.storage.local.set({ disabledSites: disabledSites.filter((x) => x !== b.dataset.site) });
    renderSites();
  }));
}

// ---------- Lembretes de retorno ----------
async function renderFollowUps() {
  const st = await vpGet();
  const list = vpFollowUps(st.history);
  const nudge = $("#followNudge");
  nudge.classList.toggle("show", list.length > 0);
  nudge.innerHTML = list.length ? `📬 ${list.length === 1 ? "1 candidatura está" : list.length + " candidaturas estão"} sem resposta há mais de ${VP_FOLLOW_DAYS} dias. <a data-go="historico">Ver e acompanhar</a>` : "";
  const a = nudge.querySelector("a"); if (a) a.onclick = () => document.querySelector('.tab[data-tab="historico"]').click();
  const box = $("#followBox");
  if (!list.length) { box.innerHTML = ""; return; }
  box.innerHTML = `<h3>📬 Hora de dar um retorno</h3>` + list.slice(0, 6).map((h) => {
    const dias = Math.floor((Date.now() - h.date) / 864e5);
    const mail = vpFollowUpEmail(h, st.profile);
    return `<div class="followitem" data-id="${esc(h.id)}">
      <span class="ftxt">Faz <b>${dias} dias</b> que você se candidatou a <b>${esc(h.title || "uma vaga")}</b>${h.company ? " (" + esc(h.company) + ")" : ""}. Quer mandar uma mensagem de acompanhamento?</span>
      ${mail.to ? `<button class="primary" data-act="mail">Escrever e-mail</button>` : `<button class="primary" data-act="copy">Copiar mensagem</button>`}
      ${h.url ? `<a class="secondary" href="${esc(h.url)}" target="_blank" rel="noopener">Abrir vaga</a>` : ""}
      <button class="secondary" data-act="snooze">Lembrar em 7 dias</button>
      <button class="link" data-act="done">Já tive resposta</button>
    </div>`;
  }).join("") + (list.length > 6 ? `<p class="hint small">E mais ${list.length - 6}.</p>` : "");
}

$("#followBox").addEventListener("click", async (e) => {
  const act = e.target.dataset.act;
  if (!act) return;
  const id = e.target.closest(".followitem").dataset.id;
  const st = await vpGet();
  const history = st.history;
  const h = history.find((x) => x.id === id);
  if (!h) return;
  if (act === "mail") {
    const m = vpFollowUpEmail(h, st.profile);
    window.open(vpGmailUrl(m.to, m.subject, m.body), "_blank");
    h.followSnooze = Date.now() + VP_FOLLOW_DAYS * 864e5;
  } else if (act === "copy") {
    const m = vpFollowUpEmail(h, st.profile);
    try { await navigator.clipboard.writeText(m.body); e.target.textContent = "Copiado ✓"; } catch (_) {}
    h.followSnooze = Date.now() + VP_FOLLOW_DAYS * 864e5;
    await vpSet({ history });
    return setTimeout(renderFollowUps, 1200);
  } else if (act === "snooze") h.followSnooze = Date.now() + VP_FOLLOW_DAYS * 864e5;
  else if (act === "done") h.followDone = true;
  await vpSet({ history });
  renderFollowUps();
});

// ---------- Perfil: quanto está completo ----------
async function renderComplete() {
  const st = await vpMigrate();
  const pct = vpCompleteness(st);
  const miss = vpMissingItems(st);
  const box = $("#completeBox");
  box.classList.toggle("full", pct >= 100);
  const links = miss.slice(0, 4).map((m) => `<a data-go="${m.tab}">${m.label}</a>`).join(", ");
  box.innerHTML = `<div class="top"><b>Seu perfil está ${pct}% completo</b>${pct >= 100 ? "<span>🎉 Tudo pronto</span>" : ""}</div>
    <div class="bar"><i style="width:${pct}%"></i></div>
    ${miss.length ? `<div class="miss">Para eu preencher mais campos, complete: ${links}${miss.length > 4 ? ` e mais ${miss.length - 4}` : ""}.</div>` : ""}
    <div class="learn">Quanto mais você se candidata, mais o VagaPronta aprende sobre você! O que não estiver aqui, eu aprendo nas próximas vagas.</div>`;
  box.querySelectorAll("a[data-go]").forEach((a) => a.addEventListener("click", () => {
    const t = document.querySelector(`.tab[data-tab="${a.dataset.go}"]`); if (t) t.click();
  }));
}

// ---------- Início ----------
chrome.storage.onChanged.addListener((changes) => {
  if (changes.profile || changes.areas || changes.common || changes.activeArea) renderComplete();
  if (changes.usage || changes.plan) { renderUsage(); renderAreas(); }
  if (changes.history) { renderHistory(); renderFollowUps(); }
  if (changes.disabledSites) renderSites();
  if (changes.areas && !document.activeElement.classList.contains("ans") && !$("#areas").contains(document.activeElement)) renderAnswers();
});

(async () => {
  await vpMigrate();
  vpEditorPersonal($("#personalBox"));
  document.addEventListener("vp-profile-updated", () => { vpEditorPersonal($("#personalBox")); renderComplete(); });
  renderAreas();
  vpEditorCommon($("#commonBox"));
  vpEditorCerts($("#certBox"));
  renderTpl(); renderAnswers(); renderHistory(); renderUsage(); renderBackupInfo(); renderSites(); renderComplete(); renderFollowUps();
  if (location.hash) { const t = document.querySelector(`.tab[data-tab="${location.hash.slice(1)}"]`); if (t) t.click(); }
})();

// Relatar problema (abre o Gmail com e-mail pronto para o suporte)
for (const id of ["reportProblem", "reportLink"]) {
  const el = document.getElementById(id);
  if (el) el.addEventListener("click", (e) => { e.preventDefault(); chrome.tabs.create({ url: vpReportUrl("") }); });
}
