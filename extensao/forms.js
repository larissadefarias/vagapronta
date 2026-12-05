// VagaPronta — editores reaproveitados no assistente de boas-vindas e nas configurações.
// Tudo salva sozinho ao digitar/escolher.

function vpEsc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

let vpSavedTimer = null;
function vpShowSaved() {
  let el = document.getElementById("vpSaved");
  if (!el) {
    el = document.createElement("div");
    el.id = "vpSaved";
    el.className = "saved";
    document.body.appendChild(el);
  }
  el.textContent = "Salvo ✓";
  el.classList.add("show");
  clearTimeout(vpSavedTimer);
  vpSavedTimer = setTimeout(() => el.classList.remove("show"), 1200);
}

function vpReadFile(file, maxMb = 5) {
  return new Promise((resolve, reject) => {
    if (file.size > maxMb * 1024 * 1024) return reject(new Error(`O arquivo passa de ${maxMb} MB.`));
    const r = new FileReader();
    r.onload = () => resolve({ name: file.name, type: file.type, dataUrl: r.result });
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

// Salva uma alteração por vez, para duas edições rápidas não apagarem uma à outra.
let vpAreaQueue = Promise.resolve();
function vpUpdateArea(areaId, fn) {
  vpAreaQueue = vpAreaQueue.then(async () => {
    const st = await vpMigrate();
    const areas = st.areas.map((a) => (a.id === areaId ? fn(structuredClone(a)) : a));
    await vpSet({ areas });
    vpShowSaved();
  }).catch((e) => console.error("[VagaPronta]", e));
  return vpAreaQueue;
}

// Campo de pergunta frequente: botões de escolha ou texto.
function vpQuestionHtml(c, value) {
  if (c.type === "text") {
    return `<div class="q"><div class="qt">${vpEsc(c.q)}</div>
      <input data-q="${c.id}" value="${vpEsc(value || "")}" placeholder="${vpEsc(c.placeholder || "")}"></div>`;
  }
  return `<div class="q"><div class="qt">${vpEsc(c.q)}</div><div class="chips">${c.options.map((o) =>
    `<button type="button" class="chip ${o === value ? "on" : ""}" data-q="${c.id}" data-v="${vpEsc(o)}">${vpEsc(o)}</button>`).join("")}</div></div>`;
}

function vpBindQuestions(container, save) {
  container.querySelectorAll("button.chip").forEach((b) => b.addEventListener("click", async () => {
    const on = b.classList.contains("on");
    container.querySelectorAll(`button.chip[data-q="${b.dataset.q}"]`).forEach((x) => x.classList.remove("on"));
    if (!on) b.classList.add("on");
    await save(b.dataset.q, on ? "" : b.dataset.v);
  }));
  container.querySelectorAll("input[data-q]").forEach((i) => i.addEventListener("change", () => save(i.dataset.q, i.value.trim())));
}

function vpFieldHtml(f, value) {
  const v = vpEsc(value || "");
  let input;
  if (f.type === "textarea") input = `<textarea data-f="${f.key}" rows="5">${v}</textarea>`;
  else if (f.options) input = `<select data-f="${f.key}"><option value="">Selecione</option>${f.options.map((o) => `<option ${o === value ? "selected" : ""}>${vpEsc(o)}</option>`).join("")}</select>`;
  else input = `<input data-f="${f.key}" type="${f.type === "date" ? "date" : "text"}" value="${v}">`;
  return `<label class="${f.type === "textarea" ? "full" : ""}">${vpEsc(f.label)}${input}</label>`;
}

// ---------- Dados pessoais ----------
const VP_ESSENTIAL = ["nomeCompleto", "email", "telefone", "cidade", "estado"];

async function vpEditorPersonal(container, opts = {}) {
  const st = await vpMigrate();
  const fields = PROFILE_FIELDS.filter((f) => f.scope !== "area" && !f.derived);
  const main = opts.light ? fields.filter((f) => VP_ESSENTIAL.includes(f.key)) : fields;
  const rest = opts.light ? fields.filter((f) => !VP_ESSENTIAL.includes(f.key)) : [];
  container.innerHTML = `<div class="grid">${main.map((f) => vpFieldHtml(f, st.profile[f.key])).join("")}</div>
    ${rest.length ? `<details class="more"><summary>Mais dados (opcional)</summary>
      <p class="hint small">Se não preencher agora, eles são guardados quando você digitar num site de vagas.</p>
      <div class="grid">${rest.map((f) => vpFieldHtml(f, st.profile[f.key])).join("")}</div></details>` : ""}
    <p class="hint small">CPF, RG e nome da mãe são opcionais e ficam guardados só no seu navegador.</p>`;
  container.querySelectorAll("[data-f]").forEach((el) => el.addEventListener("change", async () => {
    const s = await vpGet();
    const profile = { ...s.profile, [el.dataset.f]: el.value.trim() };
    if (!profile[el.dataset.f]) delete profile[el.dataset.f];
    await vpSet({ profile });
    vpShowSaved();
  }));
}

// ---------- Uma área de vaga ----------
async function vpEditorArea(container, areaId, opts = {}) {
  const st = await vpMigrate();
  const area = st.areas.find((a) => a.id === areaId);
  if (!area) { container.innerHTML = ""; return; }
  const fields = PROFILE_FIELDS.filter((f) => f.scope === "area" && !f.derived);
  const areaQs = VP_COMMON.filter((c) => c.area);
  const nameValue = area.name === "Minha área" && opts.light ? "" : area.name;
  const nameHtml = `<label class="full">Nome da área ou cargo que você procura
      <input data-a="name" value="${vpEsc(nameValue)}" placeholder="Ex.: Técnico de Enfermagem, Estágio em TI"></label>`;
  const detailHtml = `${fields.map((f) => vpFieldHtml(f, area.fields[f.key])).join("")}
      <label>Anos de experiência na área<input data-a="anosExp" type="number" min="0" step="0.5" value="${vpEsc(area.anosExp)}" placeholder="Ex.: 5"></label>
      <label>Habilidades e anos de experiência em cada uma
        <input data-a="skills" value="${vpEsc(area.skills)}" placeholder="Ex.: Curativos: 5; Excel: 2"></label>`;
  const resumeHtml = `<div class="resumebox">
      <b>Currículo${opts.light ? "" : " desta área"}</b>
      <p class="hint small">${area.resume ? "✅ Arquivo atual: " + vpEsc(area.resume.name) : "PDF ou Word. É ele que será anexado nas vagas."}</p>
      <input type="file" class="resume" accept=".pdf,.doc,.docx">
      ${area.resume ? '<button type="button" class="secondary rmresume">Remover</button>' : ""}
      ${area.resume && /\.pdf$/i.test(area.resume.name || "") ? '<button type="button" class="secondary readresume">Buscar dados no currículo</button>' : ""}
      <span class="err"></span>
    </div>`;
  container.innerHTML = opts.light
    ? `<div class="grid">${nameHtml}</div>${resumeHtml}
       <details class="more"><summary>Mais detalhes (opcional): cargo, pretensão, experiência…</summary>
         <p class="hint small">Pode pular: quando você responder isso num site, fica guardado.</p>
         <div class="grid">${detailHtml}</div></details>`
    : `<div class="grid">${nameHtml}${detailHtml}</div>${resumeHtml}
       ${opts.noQuestions ? "" : `<h3>Perguntas desta área</h3><div class="qs">${areaQs.map((c) => vpQuestionHtml(c, area.common[c.id])).join("")}</div>`}`;

  container.querySelectorAll("[data-a]").forEach((el) => el.addEventListener("change", () =>
    vpUpdateArea(areaId, (a) => { a[el.dataset.a] = el.value.trim(); if (el.dataset.a === "name" && !a.name) a.name = "Minha área"; return a; })
      .then(() => opts.onChange && opts.onChange())));
  container.querySelectorAll("[data-f]").forEach((el) => el.addEventListener("change", () =>
    vpUpdateArea(areaId, (a) => { if (el.value.trim()) a.fields[el.dataset.f] = el.value.trim(); else delete a.fields[el.dataset.f]; return a; })));
  container.querySelector("input.resume").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const file = await vpReadFile(f);
      await vpUpdateArea(areaId, (a) => { a.resume = file; return a; });
      const open = container.querySelector("details.more") && container.querySelector("details.more").open;
      await vpEditorArea(container, areaId, opts);
      if (open) container.querySelector("details.more").open = true;
      if (/pdf/i.test(file.type) || /\.pdf$/i.test(file.name)) vpOfferResumeData(container, areaId, file, opts);
    } catch (err) { container.querySelector(".err").textContent = err.message; }
  });
  const rd = container.querySelector(".readresume");
  if (rd) rd.addEventListener("click", () => {
    container.querySelector(".resumefound")?.remove();
    vpOfferResumeData(container, areaId, area.resume, opts);
  });
  const rm = container.querySelector(".rmresume");
  if (rm) rm.addEventListener("click", async () => {
    await vpUpdateArea(areaId, (a) => { a.resume = null; return a; });
    vpEditorArea(container, areaId, opts);
  });
  if (!opts.light && !opts.noQuestions) vpBindQuestions(container.querySelector(".qs"), (id, v) =>
    vpUpdateArea(areaId, (a) => { if (v) a.common[id] = v; else delete a.common[id]; return a; }));
}

// Perguntas rápidas das boas-vindas: as 6 mais comuns primeiro, o resto recolhido.
async function vpEditorQuick(container, areaId) {
  const st = await vpMigrate();
  const area = st.areas.find((a) => a.id === areaId);
  if (!area) return;
  const val = (c) => (c.area ? area.common[c.id] : st.common[c.id]);
  const top = VP_TOP_QUESTIONS.map((id) => VP_COMMON.find((c) => c.id === id)).filter(Boolean);
  const rest = VP_COMMON.filter((c) => !c.hidden && !VP_TOP_QUESTIONS.includes(c.id));
  const groups = [...new Set(rest.map((c) => c.group))];
  container.innerHTML = top.map((c) => vpQuestionHtml(c, val(c))).join("") +
    `<details class="more"><summary>Ver mais ${rest.length} perguntas (opcional)</summary>
      <p class="hint small">Não precisa responder agora: quando aparecerem num site, sua resposta fica guardada.</p>
      ${groups.map((g) => `<h3>${vpEsc(g)}</h3>` + rest.filter((c) => c.group === g).map((c) => vpQuestionHtml(c, val(c))).join("")).join("")}
    </details>`;
  vpBindQuestions(container, async (id, v) => {
    const c = VP_COMMON.find((x) => x.id === id);
    if (c.area) return vpUpdateArea(areaId, (a) => { if (v) a.common[id] = v; else delete a.common[id]; return a; });
    const s = await vpGet();
    const common = { ...s.common };
    if (v) common[id] = v; else delete common[id];
    await vpSet({ common });
    vpShowSaved();
  });
}

// Só as perguntas da área (usado no assistente).
async function vpEditorAreaQuestions(container, areaId) {
  const st = await vpMigrate();
  const area = st.areas.find((a) => a.id === areaId);
  if (!area) return;
  container.innerHTML = VP_COMMON.filter((c) => c.area).map((c) => vpQuestionHtml(c, area.common[c.id])).join("");
  vpBindQuestions(container, (id, v) => vpUpdateArea(areaId, (a) => { if (v) a.common[id] = v; else delete a.common[id]; return a; }));
}

// ---------- Perguntas frequentes gerais ----------
async function vpEditorCommon(container) {
  const st = await vpMigrate();
  const visible = VP_COMMON.filter((c) => !c.hidden);
  const groups = [...new Set(visible.filter((c) => !c.area).map((c) => c.group))];
  container.innerHTML = groups.map((g) => `<h3>${vpEsc(g)}</h3>` +
    visible.filter((c) => !c.area && c.group === g).map((c) => vpQuestionHtml(c, st.common[c.id])).join("")).join("");
  vpBindQuestions(container, async (id, v) => {
    const s = await vpGet();
    const common = { ...s.common };
    if (v) common[id] = v; else delete common[id];
    await vpSet({ common });
    vpShowSaved();
  });
}

// ---------- Certificados ----------
async function vpEditorCerts(container) {
  const st = await vpMigrate();
  const areas = st.areas || [];
  const active = vpActiveArea(st) || areas[0];
  // Filtro: mostra os certificados de uma área (ou todos).
  const view = container.dataset.view && (container.dataset.view === "all" || areas.some((a) => a.id === container.dataset.view))
    ? container.dataset.view : (active ? active.id : "all");
  const all = st.certificates || [];
  const certs = view === "all" ? all : all.filter((c) => !Array.isArray(c.areas) || c.areas.includes(view));
  const multi = areas.length > 1;
  const chips = (c) => multi ? `<div class="certareas">Usar em: ${areas.map((a) => `
      <label class="chip"><input type="checkbox" data-carea="${c.id}" value="${a.id}" ${!Array.isArray(c.areas) || c.areas.includes(a.id) ? "checked" : ""}> ${vpEsc(a.name)}</label>`).join("")}</div>` : "";
  container.innerHTML = `
    <p class="hint">Diplomas, certificados de cursos, carteira do conselho (COREN, OAB…), comprovantes. Quando o site pedir um desses arquivos, a VagaPronta anexa o certificado com o nome mais parecido${multi ? ", <b>só entre os certificados da área com que você está se candidatando</b>" : ""}.</p>
    ${multi ? `<label class="stack certview" style="max-width:320px">Mostrar certificados de<select class="certview-sel">
      ${areas.map((a) => `<option value="${a.id}" ${a.id === view ? "selected" : ""}>${vpEsc(a.name)}</option>`).join("")}
      <option value="all" ${view === "all" ? "selected" : ""}>Todas as áreas</option></select></label>` : ""}
    <div class="certs">${certs.length ? certs.map((c) => `
      <div class="certwrap"><div class="cert"><span class="ic">📄</span>
        <input data-cert="${c.id}" value="${vpEsc(c.name)}" title="Nome do certificado">
        <span class="fname">${vpEsc(c.file.name)}</span>
        <button type="button" class="danger" data-del="${c.id}">Apagar</button></div>${chips(c)}</div>`).join("")
      : '<p class="hint small">Nenhum certificado nesta área.</p>'}</div>
    <div class="addcert">
      <input class="certname" placeholder="Nome (ex.: Curso de Feridas Complexas, Diploma Técnico)">
      <input type="file" class="certfile" accept=".pdf,.jpg,.jpeg,.png">
      ${multi ? `<select class="certfor" title="Área do certificado">${areas.map((a) => `<option value="${a.id}" ${a.id === (view === "all" ? active && active.id : view) ? "selected" : ""}>Para: ${vpEsc(a.name)}</option>`).join("")}</select>` : ""}
      <button type="button" class="primary addc">Adicionar certificado</button>
    </div>
    <span class="err"></span>`;
  const sel = container.querySelector(".certview-sel");
  if (sel) sel.addEventListener("change", () => { container.dataset.view = sel.value; vpEditorCerts(container); });
  container.querySelectorAll("[data-carea]").forEach((cb) => cb.addEventListener("change", async () => {
    const id = cb.dataset.carea;
    const boxes = [...container.querySelectorAll(`[data-carea="${id}"]`)];
    const chosen = boxes.filter((b) => b.checked).map((b) => b.value);
    if (!chosen.length) { cb.checked = true; return; } // precisa ficar em pelo menos uma área
    const s = await vpGet();
    await vpSet({ certificates: s.certificates.map((c) => (c.id === id ? { ...c, areas: chosen } : c)) });
    vpShowSaved();
  }));
  container.querySelectorAll("[data-cert]").forEach((i) => i.addEventListener("change", async () => {
    const s = await vpGet();
    await vpSet({ certificates: s.certificates.map((c) => (c.id === i.dataset.cert ? { ...c, name: i.value.trim() || c.name } : c)) });
    vpShowSaved();
  }));
  container.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
    const s = await vpGet();
    await vpSet({ certificates: s.certificates.filter((c) => c.id !== b.dataset.del) });
    vpEditorCerts(container);
  }));
  container.querySelector(".addc").addEventListener("click", async () => {
    const f = container.querySelector(".certfile").files[0];
    const name = container.querySelector(".certname").value.trim();
    const err = container.querySelector(".err");
    if (!f) { err.textContent = "Escolha o arquivo do certificado."; return; }
    try {
      const file = await vpReadFile(f);
      const s = await vpGet();
      if ((s.certificates || []).length >= 15) { err.textContent = "Limite de 15 certificados."; return; }
      const forSel = container.querySelector(".certfor");
      const areaId = forSel ? forSel.value : (active && active.id);
      const cert = { id: "c" + Date.now().toString(36), name: name || f.name.replace(/\.[^.]+$/, ""), file, areas: areaId ? [areaId] : undefined };
      await vpSet({ certificates: [...(s.certificates || []), cert] });
      vpShowSaved();
      vpEditorCerts(container);
    } catch (e) { err.textContent = e.message; }
  });
}


// Depois de subir o currículo em PDF: mostra o que foi encontrado nele e pergunta se pode usar.
async function vpOfferResumeData(container, areaId, file, opts = {}) {
  if (typeof vpPdfText !== "function") return;
  const box = container.querySelector(".resumebox");
  if (!box) return;
  const note = document.createElement("div");
  note.className = "resumefound";
  note.textContent = "Lendo seu currículo…";
  box.appendChild(note);
  try {
    const lines = await vpPdfText(file.dataUrl);
    const st = await vpMigrate();
    const area = (st.areas || []).find((a) => a.id === areaId);
    const list = vpResumeSuggestions(vpParseResume(lines), st, area);
    if (!list.length) {
      note.textContent = lines.length ? "Li seu currículo: os dados principais já estão no seu perfil. 👍" : "Não consegui ler o texto deste PDF (pode ser uma imagem escaneada). Tudo bem: ele continua sendo anexado nas vagas.";
      return;
    }
    // No primeiro acesso (onboarding), já preenche sozinho: a pessoa confere no passo seguinte.
    if (opts.autoApplyResume) {
      await vpApplyResumeSuggestions(areaId, list);
      await vpRerenderWithNote(container, areaId, opts, `✅ <b>Li seu currículo e já preenchi ${list.length} dado(s):</b> ${list.map((x) => vpEsc(x.label)).join(", ")}.<br><span class="hint small">Você confere tudo no próximo passo.</span>`);
      document.dispatchEvent(new CustomEvent("vp-profile-updated"));
      return;
    }
    const show = (v) => vpEsc(String(v).length > 90 ? String(v).slice(0, 90) + "…" : v);
    note.innerHTML = `<b>Encontrei estes dados no seu currículo:</b>
      <ul>${list.map((x, i) => `<li><label><input type="checkbox" data-i="${i}" checked> <span>${vpEsc(x.label)}:</span> ${show(x.key === "dataNascimento" ? vpDateBR(x.value) : x.value)}</label></li>`).join("")}</ul>
      <p class="hint small">Só preencho o que ainda está vazio no seu perfil. Desmarque o que estiver errado.</p>
      <button type="button" class="primary small-btn usefound">Usar esses dados</button>
      <button type="button" class="link skipfound">Agora não</button>`;
    note.querySelector(".skipfound").addEventListener("click", () => note.remove());
    note.querySelector(".usefound").addEventListener("click", async () => {
      const chosen = [...note.querySelectorAll("input[data-i]")].filter((c) => c.checked).map((c) => list[+c.dataset.i]);
      await vpApplyResumeSuggestions(areaId, chosen);
      await vpRerenderWithNote(container, areaId, opts, `✅ Pronto! Adicionei ${chosen.length} dado(s) ao seu perfil.`);
      document.dispatchEvent(new CustomEvent("vp-profile-updated"));
    });
  } catch (e) {
    console.error("[VagaPronta] leitura do currículo", e);
    note.textContent = "Não consegui ler este PDF, mas ele continua sendo anexado nas vagas normalmente.";
  }
}

// Redesenha a área (para os campos novos aparecerem preenchidos) e mantém o aviso.
async function vpRerenderWithNote(container, areaId, opts, html) {
  const open = !!container.querySelector("details.more[open]");
  await vpEditorArea(container, areaId, opts);
  if (open || true) { const d = container.querySelector("details.more"); if (d) d.open = true; }
  const box = container.querySelector(".resumebox");
  if (!box) return;
  const note = document.createElement("div");
  note.className = "resumefound";
  note.innerHTML = html;
  box.appendChild(note);
}
