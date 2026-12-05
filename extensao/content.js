// VagaPronta — preenche formulários de candidatura, aprende respostas e registra candidaturas.
// Nunca clica em "Enviar": quem envia é a pessoa.
// O script é carregado em todos os sites, mas só "acorda" em páginas que parecem candidatura de emprego.
// Em qualquer outro site ele não mostra nada, não lê formulários e não guarda nada.

(async () => {
  if (window.__vagaPronta) return;
  window.__vagaPronta = true;

  const DOMAIN = vpBaseDomain(location.hostname);
  try {
    const { disabledSites = [] } = await chrome.storage.local.get({ disabledSites: [] });
    if (disabledSites.includes(DOMAIN)) return; // a pessoa desativou a VagaPronta neste site
  } catch (e) { return; }
  if (vpIsNeverSite(location.hostname)) return; // redes sociais, e-mail, lojas etc.: nunca é candidatura

  // Página de candidatura? Palavras de vaga/currículo + um formulário (ou campo de anexo).
  function looksLikeJobPage() {
    if (vpIsNeverSite(location.hostname)) return false;
    // No LinkedIn, só nas páginas de vagas (não no feed, perfil ou mensagens).
    if (/(^|\.)linkedin\.com$/.test(location.hostname)) return /^\/jobs/.test(location.pathname) ||
      !!document.querySelector(".jobs-easy-apply-modal, [data-test-modal-id='easy-apply-modal']");
    if (vpIsKnownJobSite(location.hostname)) return true;
    const text = vpNorm((document.title || "") + " " + ((document.body && document.body.innerText) || "").slice(0, 8000));
    const strong = /(vaga|candidat|curriculo|processo seletivo|banco de talentos)/.test(text);
    const weak = /(recrutamento|trabalhe conosco|carreiras|job|apply|application|resume)/.test(text);
    if (!strong && !weak) return false;
    if (/(carrinho|finalizar compra|checkout|cartao de credito|internet banking)/.test(text)) return false;
    const fields = [...document.querySelectorAll("input, textarea, select")].filter((el) =>
      !["hidden", "submit", "button", "reset", "image", "password", "search", "checkbox"].includes((el.type || "").toLowerCase()) &&
      el.getClientRects().length > 0);
    // Campo de anexo só conta se a página fala de vaga/currículo (evita telas de upload de vídeo e foto).
    if (document.querySelector("input[type=file]") && (strong || /(resume|curriculum|\bcv\b)/.test(text))) return true;
    // Vaga sem formulário que pede o currículo por e-mail ("envie seu currículo para rh@...").
    if (strong && /(curriculo|cv)/.test(text) && /(envi|mand|encaminh)/.test(text) &&
        vpFindEmails(((document.body && document.body.innerText) || "").slice(0, 20000)).length) return true;
    if (strong) return fields.length >= 1;
    // Só palavras fracas ("apply", "job"…): exige cara de formulário de contato (e-mail ou telefone).
    return fields.length >= 3 && !!document.querySelector("input[type=email], input[type=tel], input[name*=mail i], input[name*=phone i], input[name*=telefone i], input[name*=celular i]");
  }

  // Candidatura em andamento neste site (a pessoa usou o Preencher): acorda também nas telas finais,
  // de revisão ou de sucesso, que quase não têm campos, para reconhecer o envio.
  async function hasPendingHere() {
    try {
      const { pendingApps = {} } = await chrome.storage.local.get({ pendingApps: {} });
      const p = pendingApps[DOMAIN];
      return !!p && Date.now() - p.ts < 12 * 60 * 60 * 1000;
    } catch (e) { return false; }
  }

  // Sites que mudam de página sem recarregar: confere de novo por um tempo.
  const pendingHere = await hasPendingHere();
  const isJobPage = pendingHere || await new Promise((resolve) => {
    if (looksLikeJobPage()) return resolve(true);
    let tries = 0;
    const t = setInterval(() => {
      if (looksLikeJobPage()) { clearInterval(t); resolve(true); }
      else if (++tries > 300) { clearInterval(t); resolve(false); } // ~10 minutos
    }, 2000);
  });
  if (!isJobPage) return;

  const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "password", "search", "checkbox"]);

  // ---------- Leitura dos campos ----------
  function isVisible(el) {
    if (el.type === "radio" || el.type === "checkbox" || el.type === "file") return el.getClientRects().length > 0 || !!el.closest("label");
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  }

  function collectFields() {
    return [...document.querySelectorAll("input, textarea, select")].filter((el) =>
      (!SKIP_TYPES.has((el.type || "").toLowerCase()) || isChoiceBox(el)) && !el.disabled && !el.readOnly &&
      !el.closest("#vagapronta-host") && isVisible(el));
  }

  function cleanText(t) {
    return (t || "").replace(/\s+/g, " ").replace(/\*/g, "").trim();
  }

  function textOf(node) {
    return cleanText(node && (node.innerText || node.textContent));
  }

  // Procura um texto de pergunta nos elementos acima do campo.
  function ancestorLabel(start, exclude) {
    let node = start;
    for (let i = 0; i < 5 && node && node !== document.body; i++) {
      const candidates = node.querySelectorAll("label, legend, [class*='label' i], [class*='question' i], [class*='title' i], h3, h4, p");
      for (const c of candidates) {
        if (exclude && (c.contains(exclude) || exclude.contains(c))) continue;
        if (c.querySelector("input, textarea, select")) continue;
        const t = textOf(c);
        if (t && t.length <= 300) return t;
      }
      node = node.parentElement;
    }
    return "";
  }

  // Texto mais próximo ANTES do campo (irmãos anteriores, subindo alguns níveis).
  // Para se encontrar outro campo no caminho, desiste para não pegar o rótulo errado.
  function nearestText(el) {
    let node = el;
    for (let level = 0; level < 4 && node && node !== document.body; level++) {
      let sib = node.previousElementSibling;
      while (sib) {
        if (sib.matches("input, textarea, select") || sib.querySelector("input, textarea, select")) return "";
        const t = textOf(sib);
        if (t && t.length <= 300) return t;
        sib = sib.previousElementSibling;
      }
      node = node.parentElement;
    }
    return "";
  }

  function getLabel(el) {
    const aria = el.getAttribute("aria-label");
    if (aria && aria.trim().length > 1) return cleanText(aria);
    const by = el.getAttribute("aria-labelledby");
    if (by) {
      const t = cleanText(by.split(/\s+/).map((id) => textOf(document.getElementById(id))).join(" "));
      if (t) return t;
    }
    if (el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (textOf(l)) return textOf(l);
    }
    const wrap = el.closest("label");
    if (wrap) {
      const clone = wrap.cloneNode(true);
      clone.querySelectorAll("select, option").forEach((n) => n.remove());
      if (textOf(clone)) return textOf(clone);
    }
    // <select> sem rótulo cuja 1ª opção é o nome do campo ("*Estado Civil")
    if (el.tagName === "SELECT" && el.options.length && !el.options[0].value) {
      const t = cleanText(el.options[0].text);
      if (t && !/^(selecione|escolha|select|-+)/i.test(t)) {
        const near0 = nearestText(el);
        if (!near0 || vpMatchProfile(t) || vpMatchCommon(t)) return t;
      }
    }
    // Rótulo "flutuante": <div><input><label>Email</label></div>, sem for=
    const p = el.parentElement;
    if (p) {
      const own = [...p.children].filter((c) => c.tagName === "LABEL" && !c.htmlFor && !c.querySelector("input, select, textarea"));
      const fieldsHere = p.querySelectorAll("input:not([type=hidden]), select, textarea").length;
      if (own.length === 1 && textOf(own[0])) {
        const visibleInputs = [...p.querySelectorAll("input:not([type=hidden]), select, textarea")].filter((x) => x.getClientRects().length);
        if (fieldsHere === 1 || visibleInputs.length === 1) return textOf(own[0]);
      }
    }
    const near = nearestText(el);
    if (near) return near;
    return cleanText(el.placeholder || el.title || el.name || el.id || "");
  }

  function radioGroup(el) {
    const form = el.form || document;
    if (el.type === "checkbox") return checkboxGroup(el);
    return el.name ? [...form.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)] : [el];
  }

  // Caixinhas de marcar usadas como escolha única (ex.: Gupy "Possui Coren ativo?" □ Sim □ Não).
  // Grupo = caixinhas com o mesmo nome, ou as caixinhas do menor bloco que reúne 2 ou mais.
  function checkboxGroup(el) {
    const form = el.form || document;
    if (el.name) {
      const same = [...form.querySelectorAll(`input[type=checkbox][name="${CSS.escape(el.name)}"]`)];
      if (same.length >= 2) return same;
    }
    let node = el.parentElement;
    for (let i = 0; node && i < 6; i++, node = node.parentElement) {
      const boxes = [...node.querySelectorAll("input[type=checkbox]")];
      if (boxes.length >= 2) {
        // não junta perguntas diferentes: o bloco não pode ter outros tipos de campo
        if (node.querySelector("input:not([type=checkbox]):not([type=hidden]), textarea, select")) return [el];
        return boxes;
      }
    }
    return [el];
  }

  function isChoiceBox(el) {
    if (el.type !== "checkbox") return false;
    const group = checkboxGroup(el);
    return group.length >= 2 && group.length <= 8 && group.every((b) => { const t = radioOptionLabel(b); return t && t.length <= 60; });
  }

  function isChoice(el) { return el.type === "radio" || isChoiceBox(el); }
  function groupKey(el) { return el.type === "radio" && el.name ? "r:" + el.name : radioGroup(el)[0]; }

  function radioQuestion(el) {
    const fs = el.closest("fieldset");
    if (fs) { const lg = fs.querySelector("legend"); if (textOf(lg)) return textOf(lg); }
    const rg = el.closest("[role=radiogroup]");
    if (rg && rg.getAttribute("aria-label")) return cleanText(rg.getAttribute("aria-label"));
    const group = radioGroup(el);
    // sobe até o elemento que contém todas as opções e pega o texto logo antes delas
    let container = el.parentElement;
    while (container && !group.every((r) => container.contains(r))) container = container.parentElement;
    const first = group[0].closest("label") || group[0];
    let node = first;
    while (node && node.parentElement && node.parentElement !== container) node = node.parentElement;
    let sib = node && node.previousElementSibling;
    while (sib) {
      const t = textOf(sib);
      if (t && t.length <= 300 && !sib.querySelector("input[type=radio], input[type=checkbox]")) return t;
      sib = sib.previousElementSibling;
    }
    return container ? nearestText(container) : "";
  }

  function radioOptionLabel(r) {
    if (r.id) {
      const l = document.querySelector(`label[for="${CSS.escape(r.id)}"]`);
      if (textOf(l)) return textOf(l);
    }
    return textOf(r.closest("label")) || r.value || "";
  }

  function isEmpty(el) {
    if (el.tagName === "SELECT") {
      const opt = el.options[el.selectedIndex];
      return !el.value || !opt || /selecione|escolha|select/i.test(opt.text);
    }
    return !el.value || !el.value.trim();
  }

  // ---------- Escrita ----------
  function setNative(el, value) {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype
      : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  // Escolhe a opção de uma lista (select ou rádio) que corresponde à resposta.
  function pickOption(texts, value) {
    const variants = vpAnswerVariants(value);
    let i = texts.findIndex((t) => variants.includes(vpNorm(t)));
    if (i < 0) i = texts.findIndex((t) => { const n = vpNorm(t); return n && variants.some((v) => vpHasPhrase(n, v) || (v.length > 3 && vpHasPhrase(v, n))); });
    if (i < 0 && /^\d+([.,]\d+)?$/.test(String(value).trim())) i = vpPickRangeOption(texts, String(value).replace(",", "."));
    return i;
  }

  function fillSelect(el, value) {
    const opts = [...el.options].filter((o) => o.value !== "" || o.text.trim());
    const i = pickOption(opts.map((o) => o.text), value);
    if (i < 0) {
      const byValue = opts.find((o) => vpNorm(o.value) === vpNorm(value));
      if (!byValue) return false;
      setNative(el, byValue.value);
      return true;
    }
    setNative(el, opts[i].value);
    return true;
  }

  function fillValue(el, value, field) {
    if (el.tagName === "SELECT") return fillSelect(el, value);
    let v = String(value);
    if (field && field.type === "date") v = el.type === "date" ? vpDateISO(v) : vpDateBR(vpDateISO(v) || v);
    else if (el.type === "date") v = vpDateISO(v);
    if (el.type === "date" && !v) return false;
    if (el.type === "number" && isNaN(parseFloat(v))) return false;
    // "*(somente números)": tira pontos, traços e parênteses (CPF, telefone, CEP)
    const near = vpNorm((el.placeholder || "") + " " + ((el.parentElement && el.parentElement.innerText) || "").slice(0, 200));
    if (/(somente|apenas|so) (os )?numeros/.test(near) && /^[\d\s().\-\/+]+$/.test(v)) v = v.replace(/\D/g, "");
    // Campo com tamanho máximo menor que o valor formatado (ex.: telefone sem máscara): usa só os números.
    if (el.maxLength > 0 && v.length > el.maxLength) {
      const digits = v.replace(/\D/g, "");
      if (digits && digits.length <= el.maxLength) v = digits;
    }
    setNative(el, v);
    // Máscara do site apagou o valor? Tenta só com números; se ainda vazio, deixa laranja.
    if (el.tagName !== "SELECT" && v && !el.value) { setNative(el, v.replace(/\D/g, "")); if (!el.value) return false; }
    return true;
  }

  // Campo com sugestões (ex.: cidade ou cargo que abre uma lista): escolhe a sugestão certa.
  function isAutocomplete(el) {
    return el.tagName === "INPUT" && (el.classList.contains("ui-autocomplete-input") || el.getAttribute("role") === "combobox" ||
      !!el.getAttribute("aria-autocomplete") || el.hasAttribute("list"));
  }

  async function pickSuggestion(el, value) {
    try {
      el.focus();
      el.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "a", keyCode: 65 }));
      el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "a", keyCode: 65 }));
      const want = vpNorm(value);
      for (let i = 0; i < 12; i++) {
        await new Promise((r) => setTimeout(r, 250));
        const items = [...document.querySelectorAll(".ui-menu-item, [role=option], .autocomplete-suggestion, .tt-suggestion, .pac-item")]
          .filter((x) => x.getClientRects().length && !x.closest("#vagapronta-host"));
        if (!items.length) continue;
        const best = items.find((x) => vpNorm(x.textContent) === want) || items.find((x) => vpNorm(x.textContent).startsWith(want));
        if (!best) return false;
        const target = best.querySelector("a, div") || best;
        target.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
        target.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
        target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
        target.click();
        return true;
      }
    } catch (e) { /* sem lista: fica o texto digitado */ }
    return false;
  }

  // ---------- Campos divididos em várias caixas ----------
  // Muitos sites brasileiros separam: telefone em DDD + número, data em dia/mês/ano, CEP em 5 + 3.
  const SPLIT_KINDS = { telefone: "phone", dataNascimento: "date", cep: "cep" };
  const SHORT_PH = /^(dd|mm|aa|aaaa|yyyy|yy|dia|mes|ano|ddd)$/;

  function isShortBox(x) {
    const w = x.getBoundingClientRect().width;
    return (x.maxLength > 0 && x.maxLength <= 5) || SHORT_PH.test(vpNorm(x.placeholder)) || (w > 0 && w < 75);
  }

  function splitGroup(el) {
    let node = el.parentElement;
    for (let i = 0; i < 3 && node && node !== document.body; i++) {
      const inputs = [...node.querySelectorAll("input")].filter((x) =>
        !SKIP_TYPES.has((x.type || "").toLowerCase()) && x.type !== "file" && x.type !== "radio" && !x.disabled && isVisible(x));
      if (inputs.length > 4) return null;
      if (inputs.length >= 2 && inputs.includes(el)) {
        const short = inputs.filter(isShortBox);
        return short.length >= 1 && short.length >= inputs.length - 1 ? inputs : null;
      }
      node = node.parentElement;
    }
    return null;
  }

  function fillSplit(kind, inputs, value) {
    const digits = String(value).replace(/\D/g, "");
    if (kind === "date") {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
      if (!m) return false;
      const part = { d: m[3], m: m[2], y: m[1] };
      const order = ["d", "m", "y"];
      let k = 0;
      for (const x of inputs) {
        const ph = vpNorm(x.placeholder);
        let which = /^(dd|dia)/.test(ph) ? "d" : /^(mm|mes)/.test(ph) ? "m" : /^(aa|yy|ano)/.test(ph) || x.maxLength === 4 ? "y" : order[k];
        k++;
        setNative(x, part[which]);
      }
      return true;
    }
    if (kind === "phone") {
      const d = digits.replace(/^55(?=\d{10,11}$)/, "");
      if (d.length < 10) return false;
      const pair = inputs.slice(-2); // se houver código do país antes, ele fica como está
      const dddBox = pair.find((x) => /ddd/.test(vpNorm(x.placeholder + " " + x.name + " " + x.id)) || x.maxLength === 2 || x.maxLength === 3) || pair[0];
      const numBox = pair.find((x) => x !== dddBox);
      setNative(dddBox, d.slice(0, 2));
      setNative(numBox, d.slice(2));
      return true;
    }
    if (kind === "cep") {
      if (digits.length !== 8 || inputs.length !== 2) return false;
      setNative(inputs[0], digits.slice(0, 5));
      setNative(inputs[1], digits.slice(5));
      return true;
    }
    return false;
  }

  function fillRadio(group, value) {
    const i = pickOption(group.map(radioOptionLabel), value);
    if (i < 0) return false;
    if (!group[i].checked) group[i].click();
    return true;
  }

  async function attachFile(input, stored) {
    const blob = await (await fetch(stored.dataUrl)).blob();
    const file = new File([blob], stored.name, { type: stored.type || blob.type });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function mark(el, kind) {
    const color = kind === "ok" ? "#30a46c" : "#f5a524";
    el.style.setProperty("outline", `2px solid ${color}`, "important");
    el.style.setProperty("outline-offset", "1px", "important");
    el.dataset.vpMark = kind;
  }

  function clearMarks() {
    document.querySelectorAll("[data-vp-mark]").forEach((el) => {
      el.style.removeProperty("outline");
      el.style.removeProperty("outline-offset");
      delete el.dataset.vpMark;
    });
  }

  // Descobre a resposta para uma pergunta, na ordem:
  // 1) resposta salva igual  2) pergunta frequente  3) anos de experiência
  // 4) dado do perfil/área  5) resposta salva parecida
  function answerFor(label, ctx) {
    const { area, values, state } = ctx;
    const bank = (area && area.answers) || [];
    const saved = vpFindAnswer(bank, label);
    if (saved && saved.exact) return { value: saved.a };
    const common = vpMatchCommon(label);
    if (common && common.computed) {
      // "Mora perto / fácil acesso ao local?": calculado pela distância até a cidade da vaga.
      return ctx.region && ctx.region.answer ? { value: ctx.region.answer } : null;
    }
    if (common) {
      const a = common.area ? area && area.common && area.common[common.id] : state.common && state.common[common.id];
      if (a) return { value: a };
    }
    const years = vpYearsAnswer(label, area);
    if (years != null) return { value: years };
    const field = vpMatchProfile(label);
    if (field && values[field.key]) return { value: values[field.key], field };
    if (saved) return { value: saved.a };
    return null;
  }

  // ---------- Preencher ----------
  async function fillPage() {
    const state = await vpMigrate();
    const area = vpActiveArea(state);
    const regionRes = await ask({ type: "regionCheck", text: pageTopText(), jobId: jobIdKey() });
    const ctx = { state, area, values: vpProfileValues(state.profile, area), region: regionRes && regionRes.region };
    const resume = area && area.resume;
    clearMarks();
    filling = true;
    try {
    let filled = 0, pending = 0, resumeUsed = false;
    const usedCerts = new Set();
    const doneRadios = new Set();
    const splitDone = new Set();
    const fields = collectFields();
    const fileInputs = fields.filter((el) => el.type === "file");

    for (const el of fields) {
      try {
      if (el.type === "file") {
        if (el.files && el.files.length) continue;
        const lbl = vpNorm(getLabel(el));
        const isCert = VP_CERT_RE.test(lbl) && !/curriculo|\bcv\b|resume/.test(lbl);
        try {
          if (isCert) {
            const cert = vpPickCertificate(lbl, vpAreaCerts(state, vpActiveArea(state)).filter((c) => !usedCerts.has(c.id)));
            if (cert) { await attachFile(el, cert.file); usedCerts.add(cert.id); filled++; mark(el, "ok"); }
            else { pending++; mark(el, "todo"); }
          } else if (resume && !resumeUsed && (/curriculo|\bcv\b|resume|anexo|pdf/.test(lbl) || fileInputs.length === 1)) {
            await attachFile(el, resume); resumeUsed = true; filled++; mark(el, "ok");
          }
        } catch (e) { pending++; mark(el, "todo"); }
        continue;
      }

      if (isChoice(el)) {
        const gk = groupKey(el);
        if (doneRadios.has(gk)) continue;
        doneRadios.add(gk);
        const group = radioGroup(el);
        if (group.some((r) => r.checked)) continue;
        let ans = answerFor(radioQuestion(el), ctx);
        // Grupo sem pergunta, só "Masculino / Feminino": usa o sexo do perfil.
        const optsN = group.map((r) => vpNorm(radioOptionLabel(r)));
        if (!ans && ctx.values.sexo && optsN.some((o) => /^(masculino|homem|male)$/.test(o)) && optsN.some((o) => /^(feminino|mulher|female)$/.test(o)))
          ans = { value: ctx.values.sexo };
        const targets = group.map((r) => r.closest("label") || r);
        if (ans && fillRadio(group, ans.value)) { filled++; targets.forEach((t) => mark(t, "ok")); }
        else { pending++; targets.forEach((t) => mark(t, "todo")); }
        continue;
      }

      if (splitDone.has(el) || !isEmpty(el)) continue;
      const ans = answerFor(getLabel(el), ctx);
      const kind = ans && ans.field && SPLIT_KINDS[ans.field.key];
      const group = kind && splitGroup(el);
      if (group && fillSplit(kind, group, ans.value)) {
        group.forEach((x) => { splitDone.add(x); mark(x, "ok"); });
        filled++;
        continue;
      }
      if (ans && String(ans.value).trim() !== "" && fillValue(el, ans.value, ans.field)) {
        if (isAutocomplete(el)) await pickSuggestion(el, ans.value);
        filled++; mark(el, "ok");
      }
      else { pending++; mark(el, "todo"); }
      } catch (err) {
        // um campo estranho não pode travar o resto da página
        if (!chrome.runtime || !chrome.runtime.id) throw err;
        console.warn("[VagaPronta] campo ignorado", err);
        pending++; try { mark(el, "todo"); } catch (_) {}
      }
    }
    return { filled, pending, area: area && area.name };
    } finally { setTimeout(() => { filling = false; }, 50); }
  }

  // ---------- Aprender sozinho ----------
  // O que a pessoa digita nos sites é guardado para as próximas vagas:
  // 1) dados do perfil que ainda estavam vazios  2) perguntas frequentes sem resposta
  // 3) outras perguntas curtas (banco de respostas da área).
  // Não guarda: o que a própria extensão preencheu, senhas, telas de login, textos longos
  // e perguntas que dependem da empresa (ex.: "já trabalhou aqui?").
  let filling = false;

  function fieldQA(el) {
    if (isChoice(el)) {
      const checked = radioGroup(el).filter((r) => r.checked);
      return checked.length === 1 ? { label: radioQuestion(el), value: radioOptionLabel(checked[0]) } : null;
    }
    if (isEmpty(el)) return null;
    const value = el.tagName === "SELECT" ? el.options[el.selectedIndex].text : el.value;
    return { label: getLabel(el), value };
  }

  async function learnElements(elements) {
    const state = await vpMigrate();
    if (!state.consent || state.autoLearn === false) return 0; // só aprende com consentimento
    // Só aprende em sites de vagas conhecidos ou onde a pessoa já usou o "Preencher".
    if (!vpIsKnownJobSite(location.hostname)) {
      const { usedSites = [] } = await chrome.storage.local.get({ usedSites: [] });
      if (!usedSites.includes(DOMAIN)) return 0;
    }
    const area = vpActiveArea(state);
    if (!area) return 0;
    const profile = { ...state.profile };
    const common = { ...state.common };
    const a = structuredClone(area);
    let learned = 0;
    const seen = new Set();

    for (const el of elements) {
      if (!el.isConnected || el.type === "file" || el.type === "password") continue;
      if (el.type === "checkbox" && !isChoiceBox(el)) continue; // "li e aceito" etc.
      // Caixa de texto grande com texto longo: só é guardado quando é o texto de apresentação
      // ("fale sobre você", "conte sobre sua experiência"…), que serve para qualquer vaga.
      // Respostas longas específicas de uma vaga (ex.: "por que esta empresa?") não são guardadas.
      const longText = el.tagName === "TEXTAREA" && (/\n/.test(el.value.trim()) || el.value.trim().length > 150);
      if (el.form && el.form.querySelector("input[type=password]")) continue; // tela de login
      const key = isChoice(el) ? groupKey(el) : el;
      if (seen.has(key)) continue;
      seen.add(key);
      const qa = fieldQA(el);
      if (!qa || !qa.label) continue;
      if (longText) {
        const pf = vpMatchProfile(qa.label);
        if (pf && pf.key === "apresentacao" && !a.fields.apresentacao) { a.fields.apresentacao = el.value.trim().slice(0, 3000); learned++; }
        continue;
      }
      const value = cleanText(qa.value);
      const q = vpNorm(qa.label);
      if (!value || value.length > 300 || q.length < 3) continue;

      const c = vpMatchCommon(qa.label);
      if (c) {
        if (c.noLearn) continue;
        const v = vpNormalizeCommonAnswer(c, value);
        const target = c.area ? a.common : common;
        if (v && !target[c.id]) { target[c.id] = v; learned++; }
        continue;
      }
      const field = vpMatchProfile(qa.label);
      if (field && q.length <= 70) {
        if (field.derived) continue;
        if (SPLIT_KINDS[field.key] && splitGroup(el)) continue; // caixa dividida (ex.: só o DDD): não guarda pedaço
        const val = field.type === "date" ? (vpDateISO(value) || value) : value;
        if (field.scope === "area") { if (!a.fields[field.key]) { a.fields[field.key] = val; learned++; } }
        else if (!profile[field.key]) { profile[field.key] = val; learned++; }
        continue;
      }
      if (vpYearsAnswer(qa.label, a) != null) continue;
      const i = a.answers.findIndex((x) => x.q === q);
      const item = { q, label: cleanText(qa.label).slice(0, 200), a: value, updated: Date.now() };
      if (i < 0) { a.answers.push(item); learned++; }
      else if (a.answers[i].a !== value) { a.answers[i] = item; learned++; }
    }
    if (learned) {
      const areas = state.areas.map((x) => (x.id === a.id ? a : x));
      await vpSet({ profile, common, areas });
    }
    return learned;
  }

  // Usado nos testes e como reserva: aprende tudo o que está preenchido na página.
  async function learnPage() {
    return learnElements(collectFields());
  }

  const learnQueue = new Set();
  let learnTimer = null, lastLearnToast = 0;
  document.addEventListener("change", (e) => {
    const el = e.target;
    if (filling || !el || !el.matches || !el.matches("input, select, textarea") || el.closest("#vagapronta-host")) return;
    if ((SKIP_TYPES.has((el.type || "").toLowerCase()) && !isChoiceBox(el)) || el.type === "file") return;
    learnQueue.add(el);
    clearTimeout(learnTimer);
    learnTimer = setTimeout(async () => {
      const items = [...learnQueue];
      learnQueue.clear();
      try {
        const n = await learnElements(items);
        if (n && Date.now() - lastLearnToast > 60000 && typeof showToast === "function") {
          lastLearnToast = Date.now();
          showToast("💾 Guardei suas respostas para preencher nas próximas vagas.");
        }
      } catch (err) { console.error("[VagaPronta]", err); }
    }, 900);
  }, true);

  // ---------- Local da vaga ----------
  function jobIdKey() {
    const m = /jobs?\/(\d+)/i.exec(location.href) || /\/v(\d{5,})/i.exec(location.href) || /currentJobId=(\d+)/i.exec(location.href) || /\/view\/(\d+)/i.exec(location.href);
    return m ? "job:" + m[1] : location.hostname + location.pathname;
  }

  function pageTopText() {
    return (document.title || "") + "\n" + ((document.body && document.body.innerText) || "").slice(0, 5000);
  }

  function ask(msg) {
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(null), 2500);
      try { chrome.runtime.sendMessage(msg, (r) => { clearTimeout(t); resolve(r || null); }); }
      catch (e) { clearTimeout(t); resolve(null); }
    });
  }

  // Ao abrir a página da vaga (e quando o endereço muda), guarda a cidade da vaga.
  let lastHref = "";
  function watchLocation() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    setTimeout(() => ask({ type: "detectLocation", text: pageTopText(), jobId: jobIdKey() }), 1500);
  }
  watchLocation();
  setInterval(watchLocation, 2000);

  // ---------- Histórico ----------
  function jobKey() {
    const u = location.href;
    const m = /jobs?\/(\d+)/i.exec(u) || /\/v(\d{5,})/i.exec(u) || /currentJobId=(\d+)/i.exec(u) || /\/view\/(\d+)/i.exec(u);
    return location.hostname.replace(/^www\./, "") + ":" + (m ? m[1] : location.pathname);
  }

  function jobInfo() {
    const h1 = textOf(document.querySelector("h1"));
    const host = location.hostname.replace(/^www\./, "");
    let company = "";
    const sub = host.split(".")[0];
    if (host.endsWith("gupy.io") && !["portal", "login", "candidates", "app"].includes(sub)) {
      company = sub.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    }
    const ogSite = document.querySelector("meta[property='og:site_name']");
    if (!company && ogSite) company = ogSite.content;
    return { title: (h1 || document.title || "Vaga").slice(0, 150), company: company.slice(0, 100) };
  }

  // ---------- Candidatura em andamento ----------
  // Preencher NÃO gasta candidatura. Ao preencher (ou ao clicar em "Candidatar-se" na vaga), abre-se uma
  // candidatura "em andamento" para o site. Ela só conta quando a pessoa clica no botão final de envio.
  const PENDING_MAX = 12 * 60 * 60 * 1000;

  function jobNum() {
    const m = /jobs?\/(\d+)/i.exec(location.href) || /\/v(\d{5,})/i.exec(location.href) || /currentJobId=(\d+)/i.exec(location.href) || /\/view\/(\d+)/i.exec(location.href) || /vaga[^\d]{0,20}(\d{5,})/i.exec(location.href);
    return m ? m[1] : null;
  }

  async function getPending() {
    const { pendingApps = {} } = await chrome.storage.local.get({ pendingApps: {} });
    const p = pendingApps[vpBaseDomain(location.hostname)];
    return p && Date.now() - p.ts < PENDING_MAX ? p : null;
  }

  async function savePending(p) {
    const { pendingApps = {} } = await chrome.storage.local.get({ pendingApps: {} });
    const d = vpBaseDomain(location.hostname);
    if (p) pendingApps[d] = p; else delete pendingApps[d];
    for (const k of Object.keys(pendingApps)) if (Date.now() - pendingApps[k].ts > 2 * PENDING_MAX) delete pendingApps[k];
    await chrome.storage.local.set({ pendingApps });
  }

  // Abre (ou continua) a candidatura deste site e registra "Iniciada" no histórico.
  async function openPending() {
    const num = jobNum();
    let p = await getPending();
    if (p && num && p.num && p.num !== num) p = null; // outra vaga: começa uma nova
    const info = jobInfo();
    if (!p) {
      const d = vpBaseDomain(location.hostname);
      p = { id: "app:" + d + ":" + (num || Date.now()), num, title: info.title, company: info.company, url: location.href, ts: Date.now() };
    } else {
      p.ts = Date.now();
      if (!p.num && num) p.num = num;
    }
    await savePending(p);
    const st = await vpMigrate();
    const area = vpActiveArea(st);
    const exists = (st.history || []).some((h) => h.key === p.id);
    if (!exists) {
      await vpUpsertHistory({ key: p.id, title: p.title, company: p.company, areaName: area ? area.name : "",
        site: location.hostname.replace(/^www\./, ""), url: p.url, status: "Iniciada" });
    }
    return p;
  }

  // Botão final clicado: agora sim conta 1 candidatura.
  async function submitPending() {
    const p = await getPending();
    if (!p) return false;
    const c = await vpConsume(p.id, "apply");
    await vpUpsertHistory({ key: p.id, status: "Enviada" });
    await savePending(null);
    renderUsage();
    if (c.counted) showToast(c.usage.unlimited ? "✔ Candidatura registrada no seu histórico." : `✔ Candidatura registrada no seu histórico. Restam ${c.usage.remaining} este mês.`);
    return true;
  }

  // "Registrar esta vaga" à mão (ex.: candidatura feita sem a extensão perceber o envio).
  async function recordApplication() {
    const p = (await getPending()) || (await openPending());
    await savePending(p);
    return submitPending();
  }

  const START_RE = /^(candidatar se|candidatar|candidate se|quero me candidatar|aplicar|apply|easy apply|candidatura simplificada|inscrever se|quero participar)$/;
  // Envio final: vale mesmo junto com outras palavras (ex.: "Salvar e Finalizar").
  const FINISH_RE = /(finaliz|conclu|enviar candidatura|confirmar candidatura|enviar curriculo|submit application|send application|^enviar$|^confirmar$|^submit$)/;
  const MIDDLE_RE = /(salvar|continuar|proximo|proxima|avancar|voltar|cancelar|editar|adicionar|next|continue|save|back)/;

  document.addEventListener("click", async (e) => {
    const b = e.target.closest && e.target.closest("button, a, input[type=submit], [role=button]");
    if (!b || b.closest("#vagapronta-host")) return;
    const t = vpNorm(b.innerText || b.value || b.getAttribute("aria-label"));
    if (!t || t.length > 50) return;
    try {
      if (FINISH_RE.test(t)) { await submitPending(); return; }
      if (MIDDLE_RE.test(t)) return;
      if (START_RE.test(t)) {
        const p = await getPending();
        const num = jobNum();
        // Já preencheu e agora clicou em "Candidatar-se" nesta mesma vaga: é o envio (ex.: InfoJobs).
        if (p && !(num && p.num && p.num !== num) && p.filled) await submitPending();
        else await openPending();
      }
    } catch (err) { console.error("[VagaPronta]", err); }
  }, true);

  // ---------- Mensagem de sucesso na tela ----------
  // Quase todo site confirma o envio com uma mensagem. Ao vê-la, a candidatura em andamento conta.
  const SUCCESS_RE = /(candidatura (foi )?(efetuada|realizada|enviada|concluida|registrada|finalizada|confirmada)|inscricao (foi )?(realizada|efetuada|enviada|concluida|confirmada)|curriculo (foi )?enviado com sucesso|voce se candidatou com sucesso|obrigad[oa] por (se candidatar|sua candidatura)|recebemos (a )?sua candidatura|application (was )?(submitted|sent|received)|your application (has been|was) (submitted|sent|received)|thanks? (you )?for applying)/;
  const ALREADY_RE = /(ja se candidatou|ja esta inscrit|voce ja enviou|already applied)/;

  function jobFromMessage(text) {
    const m = /na vaga\s+(.{3,100}?)\s+(?:na|da) empresa\s+(.{2,80}?)\s+(?:foi|com|esta)/i.exec(text);
    return m ? { title: m[1].trim(), company: m[2].trim() } : null;
  }

  let successBusy = false;
  async function checkSuccess(text) {
    const n = vpNorm(text);
    if (successBusy || !SUCCESS_RE.test(n) || ALREADY_RE.test(n)) return;
    successBusy = true;
    try {
      const p = await getPending();
      if (!p) return;
      const job = jobFromMessage(text);
      if (job) {
        // A mensagem de sucesso traz o nome certo da vaga e da empresa: usa no histórico.
        const { history = [] } = await chrome.storage.local.get({ history: [] });
        const h = history.find((x) => x.key === p.id);
        if (h) { h.title = job.title.slice(0, 150); h.company = job.company.slice(0, 100); await chrome.storage.local.set({ history }); }
      }
      await submitPending();
    } finally { successBusy = false; }
  }

  let successTimer = null;
  const successObserver = new MutationObserver((mutations) => {
    let text = "";
    for (const m of mutations) for (const node of m.addedNodes) {
      if (node.nodeType === 1 && !node.closest?.("#vagapronta-host")) text += " " + (node.innerText || node.textContent || "").slice(0, 600);
      else if (node.nodeType === 3) text += " " + node.textContent.slice(0, 300);
    }
    if (!text.trim()) return;
    clearTimeout(successTimer);
    successTimer = setTimeout(() => checkSuccess(text), 300);
  });
  successObserver.observe(document.documentElement, { childList: true, subtree: true });
  // Páginas de "candidatura concluída" que já abrem com a mensagem.
  setTimeout(() => checkSuccess(((document.body && document.body.innerText) || "").slice(0, 3000)), 1500);

  // ---------- Painel flutuante ----------
  const host = document.createElement("div");
  host.id = "vagapronta-host";
  host.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:2147483647;";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: system-ui, sans-serif; }
      .pill { display: flex; align-items: center; gap: 8px; background: #1d3b8f; color: #fff; border: 0; border-radius: 999px; padding: 5px 14px 5px 5px;
        font: 600 13px system-ui; cursor: pointer; box-shadow: 0 4px 14px rgba(0,0,0,.25); }
      .card { display: none; width: 250px; background: #fff; color: #1f1f1f; border-radius: 12px;
        box-shadow: 0 8px 28px rgba(0,0,0,.25); padding: 12px; margin-bottom: 8px; font-size: 13px; }
      .open .card { display: block; }
      h2 { font-size: 14px; margin: 0 0 8px; display: flex; justify-content: space-between; align-items: center; }
      button.act { display: block; width: 100%; margin: 6px 0; padding: 8px; border-radius: 8px; border: 0;
        font: 600 13px system-ui; cursor: pointer; background: #1d3b8f; color: #fff; }
      button.sec { background: #eef1f8; color: #1d3b8f; }
      .duo { display: flex; gap: 6px; } .duo button.act { margin: 6px 0; } .duo .sec { flex: 1 1 auto; } .duo .plans { flex: 0 0 auto; width: auto; padding: 8px 12px; }
      button.plans { background: #e8590c; color: #fff; }
      .x { background: none; border: 0; font-size: 16px; cursor: pointer; color: #666; }
      .status { margin-top: 8px; color: #444; min-height: 18px; line-height: 1.35; }
      .legend { font-size: 11px; color: #777; margin-top: 6px; }
      .report { display: block; margin: 8px auto 0; background: none; border: 0; padding: 2px 4px; color: #1d3b8f; font-size: 11px; text-decoration: underline; cursor: pointer; }
      .emails .lbl { font-size: 12px; color: #555; margin: 8px 0 2px; }
      .emails button { display: block; width: 100%; margin: 4px 0; padding: 7px; border-radius: 8px; border: 1px solid #30a46c;
        background: #eefaf3; color: #1b6b45; font: 600 12px system-ui; cursor: pointer; text-align: left; overflow: hidden; text-overflow: ellipsis; }
      .ring-sm { background: #fff; border-radius: 50%; display: flex; }
      .usage { display: flex; align-items: center; gap: 10px; background: #f5f7fc; border-radius: 10px; padding: 8px; margin-bottom: 6px; }
      .u1 { font-weight: 700; } .u2 { font-size: 12px; color: #666; }
      .upsell { display: none; background: #fff4e5; border: 1px solid #f5a524; border-radius: 10px; padding: 9px; margin: 6px 0; font-size: 12.5px; line-height: 1.4; }
      .upsell.show { display: block; }
      .upsell button { margin-top: 6px; width: 100%; padding: 7px; border: 0; border-radius: 8px; background: #e5484d; color: #fff; font: 700 13px system-ui; cursor: pointer; }
      .toast { display: none; width: 250px; background: #1f1f1f; color: #fff; border-radius: 10px; padding: 9px 11px; margin-bottom: 8px; font-size: 12.5px; line-height: 1.4; box-shadow: 0 6px 20px rgba(0,0,0,.25); }
      .toast.show { display: block; }
      .open .toast { display: none; }
      .areasel { display: block; font-size: 12px; color: #555; margin: 6px 0 2px; }
      .areasel select { display: block; width: 100%; margin-top: 3px; padding: 6px; border-radius: 8px; border: 1px solid #cfd4e0; font: 600 13px system-ui; color: #1d3b8f; background: #fff; }
      .complete { font-size: 12px; color: #555; margin: 2px 0 4px; }
      .complete .bar { height: 5px; background: #e3e7f0; border-radius: 999px; margin-top: 4px; overflow: hidden; }
      .complete .bar i { display: block; height: 100%; background: #1d3b8f; border-radius: 999px; }
      .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 3px; }
      .dup { display: none; background: #fff4e0; border: 1px solid #f5b84a; color: #6b4a00; border-radius: 10px; padding: 8px 10px; font-size: 12.5px; line-height: 1.4; margin-bottom: 8px; }
      .dup.show { display: block; }
    </style>
    <div class="wrap">
      <div class="card">
        <h2>VagaPronta <button class="x" title="Fechar">×</button></h2>
        <div class="usage"><div class="ring-lg"></div><div><div class="u1"></div><div class="u2"></div></div></div>
        <div class="complete"></div>
        <div class="dup"></div>
        <div class="upsell"></div>
        <label class="areasel">Candidatando-se como
          <select class="area"></select></label>
        <button class="act" data-a="fill">Preencher esta página</button>
        <button class="act sec" data-a="record">Registrar esta vaga</button>
        <div class="emails"></div>
        <div class="duo">
          <button class="act sec" data-a="options">Meu perfil e histórico</button>
          <button class="act plans" data-a="plans">⭐ Planos</button>
        </div>
        <div class="status"></div>
        <div class="legend"><span class="dot" style="background:#30a46c"></span>preenchido
          &nbsp;<span class="dot" style="background:#f5a524"></span>você responde<br>
          O que você responde nos sites é salvo sozinho para as próximas vagas.</div>
        <button class="report" data-a="report">Algo deu errado? Relatar problema</button>
      </div>
      <div class="toast"></div>
      <button class="pill"><span class="ring-sm"></span><span>VagaPronta</span></button>
    </div>`;
  const wrap = root.querySelector(".wrap");
  const status = root.querySelector(".status");
  // ---------- Contador de candidaturas ----------
  async function renderUsage() {
    const u = await vpUsage();
    root.querySelector(".ring-sm").innerHTML = vpRingSvg(u.used, u.limit, 30);
    root.querySelector(".ring-lg").innerHTML = vpRingSvg(u.used, u.limit, 54);
    root.querySelector(".u1").textContent = vpUsageText(u);
    root.querySelector(".u2").textContent = u.tier === "free"
      ? `Plano Grátis · renova em ${vpDateShort(u.resetAt)}`
      : `${u.name} · válido até ${vpDateShort(u.resetAt)}`;
    if (u.remaining > 0) root.querySelector(".upsell").classList.remove("show");
    return u;
  }

  function showToast(text) {
    const toast = root.querySelector(".toast");
    toast.textContent = text;
    toast.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toast.classList.remove("show"), 9000);
  }

  async function renderComplete() {
    const pct = vpCompleteness(await vpMigrate());
    const box = root.querySelector(".complete");
    box.style.display = pct >= 100 ? "none" : "block";
    box.innerHTML = `Perfil ${pct}% completo · vai se completando enquanto você se candidata<div class="bar"><i style="width:${pct}%"></i></div>`;
  }

  async function renderAreas() {
    const st = await vpMigrate();
    const sel = root.querySelector("select.area");
    const allowed = vpAreasAllowed(st);
    const active = vpActiveArea(st);
    const areas = (st.areas || []).filter((a) => a && a.id);
    const opts = areas.map((a, i) => {
      const o = document.createElement("option");
      o.value = a.id;
      o.textContent = (a.name || `Área ${i + 1}`) + (i >= allowed ? " 🔒 (Plus/Turbo)" : "");
      o.disabled = i >= allowed;
      o.selected = !!active && a.id === active.id;
      return o;
    });
    sel.replaceChildren(...opts);
    root.querySelector(".areasel").style.display = opts.length > 1 ? "block" : "none";
  }

  function showUpsell(u) {
    const box = root.querySelector(".upsell");
    const t = VP_PLANS.turbo, m = VP_PLANS.max;
    box.innerHTML = "";
    const p = document.createElement("div");
    p.textContent = u.tier === "free"
      ? `Você usou suas ${u.limit} candidaturas grátis deste mês. Com o ${t.name} você faz até ${t.limit} (${t.price}) ou candidaturas ilimitadas com o ${m.name} (${m.price}). Assinatura mensal: cancele quando quiser, em 1 clique.`
      : `Você usou as ${u.limit} candidaturas do seu ${u.name}, que vale até ${vpDateShort(u.resetAt)}. Com o ${m.name} (${m.price}) as candidaturas são ilimitadas.`;
    const b = document.createElement("button");
    b.textContent = "Ver planos";
    b.addEventListener("click", () => chrome.runtime.sendMessage({ type: "openOptions", tab: "planos" }));
    box.append(p, b);
    box.classList.add("show");
    wrap.classList.add("open");
  }

  // Mostra botões de envio por e-mail quando a vaga tem um e-mail de recrutador.
  async function renderEmails() {
    const box = root.querySelector(".emails");
    const { profile } = await vpGet();
    const mailtos = [...document.querySelectorAll("a[href^='mailto:']")].map((a) => decodeURIComponent(a.href.slice(7).split("?")[0])).join(" ");
    const emails = vpFindEmails(mailtos + " " + (document.body.innerText || ""), profile && profile.email);
    box.innerHTML = "";
    if (!emails.length) return;
    const lbl = document.createElement("div");
    lbl.className = "lbl";
    lbl.textContent = "E-mail de contato encontrado na vaga:";
    box.appendChild(lbl);
    for (const to of emails) {
      const b = document.createElement("button");
      b.textContent = "✉ Enviar currículo para " + to;
      b.title = "Abre o Gmail com o e-mail pronto e o currículo anexado. Você revisa e envia.";
      b.addEventListener("click", () => {
        chrome.runtime.sendMessage({ type: "composeEmail", to, job: { ...jobInfo(), url: location.href } }, (res) => {
          if (res && res.ok === false) { status.textContent = ""; showUpsell(res.usage); }
          else status.textContent = "Abrindo o Gmail… confira o e-mail e clique em Enviar.";
        });
      });
      box.appendChild(b);
    }
  }

  root.querySelector("select.area").addEventListener("change", async (e) => {
    await vpSet({ activeArea: e.target.value });
    clearMarks();
    status.textContent = "Área trocada. Clique em “Preencher esta página”.";
  });

  root.querySelector(".pill").addEventListener("click", () => {
    wrap.classList.toggle("open");
    if (!chrome.runtime || !chrome.runtime.id) {
      // A extensão foi atualizada e esta aba ainda tem a versão antiga carregada.
      status.textContent = "A VagaPronta foi atualizada. Aperte F5 nesta página para continuar.";
      return;
    }
    if (wrap.classList.contains("open")) { renderEmails(); renderUsage(); renderAreas(); renderComplete(); chrome.runtime.sendMessage({ type: "syncPlanMaybe" }).catch(() => {}); }
  });
  root.querySelector(".x").addEventListener("click", () => wrap.classList.remove("open"));

  root.querySelectorAll("button.act").forEach((btn) => btn.addEventListener("click", async () => {
    const a = btn.dataset.a;
    try {
      if (a === "fill") {
        const st = await vpMigrate();
        if (!st.profile || !st.profile.nomeCompleto) {
          status.textContent = "Preencha seu perfil primeiro (botão “Meu perfil e histórico”).";
          return;
        }
        const u = await vpUsage();
        if (u.remaining <= 0) { status.textContent = ""; showUpsell(u); return; }
        const used = (await chrome.storage.local.get({ usedSites: [] })).usedSites;
        if (!used.includes(DOMAIN)) await chrome.storage.local.set({ usedSites: [...used, DOMAIN].slice(-200) });
        const pend = await openPending();
        const r = await fillPage();
        await savePending({ ...pend, filled: true, ts: Date.now() });
        await renderUsage();
        status.textContent = `${r.filled} campo(s) preenchido(s). ${r.pending} para você responder. Confira tudo antes de enviar. Preencher não gasta nada: a candidatura só conta quando você enviar.`;
        // Fecha o painel para não cobrir o formulário e mostra o resumo num balão.
        wrap.classList.remove("open");
        // Nas primeiras 5 candidaturas, explica que é normal sobrar campo em laranja no começo.
        const novato = r.pending > 0 && (st.history || []).length < 5;
        if (novato) showToast((r.area ? `[${r.area}] ` : "") + `✔ ${r.filled} preenchido(s). Ainda estou aprendendo sobre você 🐜 Responda os ${r.pending} campo(s) em laranja que da próxima vez eu preencho. Confira e clique em Enviar.`);
        else showToast((r.area ? `[${r.area}] ` : "") + `✔ ${r.filled} preenchido(s)` + (r.pending ? ` · ${r.pending} em laranja para você responder (fica salvo para a próxima)` : "") + ". Confira e clique em Enviar. Só conta quando você enviar.");
      } else if (a === "record") {
        const u = await vpUsage();
        if (u.remaining <= 0) { status.textContent = ""; showUpsell(u); return; }
        await recordApplication();
        status.textContent = "Vaga registrada no seu histórico.";
      } else if (a === "plans") {
        chrome.runtime.sendMessage({ type: "openOptions", tab: "planos" });
      } else if (a === "options") {
        chrome.runtime.sendMessage({ type: "openOptions" });
      } else if (a === "report") {
        chrome.runtime.sendMessage({ type: "reportProblem", site: location.href });
      }
    } catch (e) {
      console.error("[VagaPronta]", e);
      const invalid = !chrome.runtime || !chrome.runtime.id || /context invalidated/i.test(String(e && e.message));
      status.textContent = invalid
        ? "A VagaPronta foi atualizada. Aperte F5 nesta página e tente de novo."
        : "Algo deu errado nesta página. Tente recarregar.";
      console.error("[VagaPronta]", e);
    }
  }));

  // ---------- Candidatura repetida ----------
  function normUrl(u) {
    try { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname).replace(/\/+$/, "").toLowerCase(); } catch (e) { return ""; }
  }
  // Procura no histórico uma candidatura já enviada para esta mesma vaga.
  async function previousApplication() {
    const { history = [] } = await chrome.storage.local.get({ history: [] });
    const d = vpBaseDomain(location.hostname), num = jobNum(), url = normUrl(location.href);
    const info = jobInfo(), t = vpNorm(info.title), co = vpNorm(info.company);
    return history.find((h) => h.status && h.status !== "Iniciada" && (
      (num && h.key === "app:" + d + ":" + num) ||
      (url && h.url && normUrl(h.url) === url && url.split("/").length > 2) ||
      // Mesmo título e mesma empresa no mesmo site (empresa precisa ser conhecida dos dois lados).
      (t.length > 8 && co && h.company && vpNorm(h.title) === t && vpNorm(h.company) === co &&
        (h.site || "") === location.hostname.replace(/^www\./, ""))
    )) || null;
  }
  let dupShownFor = "";
  async function checkDuplicate() {
    const box = root.querySelector(".dup");
    const h = await previousApplication();
    if (!h) { box.classList.remove("show"); return null; }
    const when = new Date(h.date || Date.now()).toLocaleDateString("pt-BR");
    box.textContent = `⚠️ Você já se candidatou a esta vaga em ${when} (${h.status}). Não precisa enviar de novo.`;
    box.classList.add("show");
    if (dupShownFor !== location.href) { dupShownFor = location.href; showToast(`⚠️ Você já se candidatou a esta vaga em ${when}.`); }
    return h;
  }

  document.documentElement.appendChild(host);
  renderUsage();
  checkDuplicate();
  // Sites que trocam de vaga sem recarregar a página (LinkedIn, Gupy…): confere de novo ao mudar o endereço.
  let dupHref = location.href;
  setInterval(() => { if (location.href !== dupHref) { dupHref = location.href; checkDuplicate(); } }, 1500);
  chrome.storage.onChanged.addListener((c) => { if (c.history) checkDuplicate(); });
  chrome.storage.onChanged.addListener((c) => { if (c.usage || c.plan) renderUsage(); if (c.areas || c.plan || c.activeArea) renderAreas(); });

  // Exposto só para testes automatizados.
  window.__vpTest = { checkDuplicate, previousApplication, checkSuccess, fillPage, learnPage, learnElements, recordApplication, getPending, submitPending, openPending, getLabel, renderEmails, renderUsage, renderAreas, root };
})();
