// VagaPronta — lógica compartilhada (página de configurações e sites de vagas).

const VP_STATUSES = ["Iniciada", "Enviada", "Em análise", "Entrevista", "Recusada", "Aprovada"];

// Campos do perfil. kw = palavras que identificam o campo no formulário;
// ex = palavras que, se aparecerem, indicam que NÃO é este campo.
const PROFILE_FIELDS = [
  { key: "nomeCompleto", label: "Nome completo", kw: ["nome completo", "full name", "seu nome", "nome"], ex: ["empresa", "mae", "pai", "social", "usuario", "referencia", "contato", "curso", "instituicao", "cargo", "escola"] },
  { key: "primeiroNome", label: "Primeiro nome", kw: ["primeiro nome", "first name", "given name"], derived: true },
  { key: "sobrenome", label: "Sobrenome", kw: ["sobrenome", "ultimo nome", "last name", "surname", "family name"], derived: true },
  { key: "email", label: "E-mail", kw: ["e mail", "email", "endereco de e mail"], ex: ["confirme", "confirmar", "confirmacao"] },
  { key: "telefone", label: "Celular / WhatsApp", kw: ["celular", "telefone", "whatsapp", "phone", "mobile", "telefone celular"], ex: ["recado", "fixo", "residencial", "comercial", "2", "secundario", "alternativo", "outro", "referencia", "deseja", "receber", "mensagens", "aceita"] },
  { key: "cpf", label: "CPF (opcional)", kw: ["cpf"] },
  { key: "nacionalidade", label: "Nacionalidade", kw: ["nacionalidade", "nationality"], ex: ["naturalidade"] },
  { key: "estadoCivil", label: "Estado civil", options: ["Solteiro(a)", "Casado(a)", "União estável", "Divorciado(a)", "Separado(a)", "Viúvo(a)"], kw: ["estado civil", "marital status"] },
  { key: "sexo", label: "Sexo / gênero (opcional)", options: ["Feminino", "Masculino", "Prefiro não informar"], kw: ["sexo", "genero", "gender"], ex: ["identidade de genero", "orientacao"] },
  { key: "rg", label: "RG / identidade (opcional)", kw: ["rg", "numero do rg", "identidade", "numero da identidade", "carteira de identidade", "documento de identidade", "registro geral"], ex: ["genero", "orgao", "emissor", "expedidor", "expedicao", "emissao", "uf", "estado"] },
  { key: "nomeMae", label: "Nome da mãe (opcional)", kw: ["nome da mae", "nome de sua mae", "nome materno", "mae"], ex: ["data", "nascimento", "cpf", "telefone"] },
  { key: "dataNascimento", label: "Data de nascimento", kw: ["data de nascimento", "data de nasc", "dt nascimento", "dt nasc", "nascimento", "date of birth", "birth date"], type: "date" },
  { key: "cep", label: "CEP", kw: ["cep", "zip code", "postal code", "zip"] },
  { key: "endereco", label: "Endereço (rua e número)", kw: ["endereco", "logradouro", "rua", "street address", "address"], ex: ["e mail", "email", "cep"] },
  { key: "numero", label: "Número da casa", kw: ["numero", "numero da casa", "numero da residencia", "numero do endereco", "house number"], ex: ["telefone", "celular", "whatsapp", "cpf", "rg", "identidade", "conselho", "registro", "coren", "cartao", "documento", "pis", "ctps", "carteira", "filhos", "dependentes", "calcado", "sapato", "vaga", "candidatura", "funcionarios", "anos", "meses", "cnh", "titulo", "reservista", "pedido", "protocolo"] },
  { key: "complemento", label: "Complemento (apto, bloco…)", kw: ["complemento", "apartamento", "apto", "address line 2"] },
  { key: "bairro", label: "Bairro", kw: ["bairro", "neighborhood", "district"] },
  { key: "cidade", label: "Cidade", kw: ["cidade", "municipio", "city"], ex: ["natal", "nascimento"] },
  { key: "estado", label: "Estado (UF)", kw: ["estado", "uf", "state", "province"], ex: ["civil"] },
  { key: "linkedin", label: "Link do LinkedIn", kw: ["linkedin", "perfil do linkedin", "linkedin profile"] },
  { key: "portfolio", label: "Portfólio / site / GitHub", kw: ["portfolio", "site pessoal", "website", "github", "personal site"] },
  { key: "registro", scope: "area", label: "Registro profissional (COREN, OAB, CREA…)", kw: ["coren", "oab", "crea", "cau", "crm", "crp", "crn", "crefito", "registro profissional", "numero do conselho", "registro no conselho"] },
  { key: "cargoDesejado", scope: "area", derived: true, label: "Cargo desejado", kw: ["cargo", "cargo desejado", "cargo pretendido", "cargo de interesse", "funcao desejada", "vaga desejada", "desired position", "desired job"], ex: ["atual", "ultimo", "anterior", "empresa"] },
  { key: "cargoAtual", scope: "area", label: "Cargo atual ou último cargo", kw: ["cargo atual", "ultimo cargo", "current title", "job title", "current position"] },
  { key: "empresaAtual", scope: "area", label: "Empresa atual ou última empresa", kw: ["empresa atual", "ultima empresa", "current company", "current employer"] },
  { key: "escolaridade", scope: "area", label: "Escolaridade", options: ["Ensino médio completo", "Técnico completo", "Superior cursando", "Superior completo", "Pós-graduação"], kw: ["escolaridade", "grau de instrucao", "nivel de escolaridade", "nivel de formacao", "education level", "highest degree"] },
  { key: "pretensao", scope: "area", label: "Pretensão salarial", kw: ["pretensao salarial", "pretensao", "salario pretendido", "expectativa salarial", "salary expectation", "desired salary", "expected salary"] },
  { key: "disponibilidade", scope: "area", label: "Disponibilidade para início", kw: ["disponibilidade para inicio", "inicio imediato", "quando pode comecar", "availability", "start date", "data de inicio"] },
  { key: "apresentacao", scope: "area", label: "Texto de apresentação (sobre você)", kw: ["apresente se", "fale sobre voce", "sobre voce", "resumo profissional", "carta de apresentacao", "cover letter", "resumo", "descreva brevemente suas habilidades", "fale um pouco sobre voce", "conte um pouco sobre sua experiencia", "fale sobre sua experiencia", "descreva sua experiencia", "resumo da sua experiencia", "about you", "tell us about yourself"], type: "textarea" }
];

const VP_STOP = new Set(["de", "da", "do", "das", "dos", "que", "voce", "sua", "seu", "suas", "seus", "com", "para", "por", "uma", "um", "the", "you", "your", "and", "qual", "quais", "tem", "possui", "nos", "nas", "are", "for", "this", "esta", "este", "como", "mais"]);

function vpNorm(s) {
  return (s || "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9@]+/g, " ").replace(/\s+/g, " ").trim();
}

function vpHasPhrase(text, phrase) {
  return (" " + text + " ").includes(" " + phrase + " ");
}

// Descobre a qual campo do perfil um rótulo de formulário se refere.
function vpMatchProfile(label) {
  const n = vpNorm(label);
  if (!n) return null;
  const long = n.length > 70; // perguntas longas: só aceita expressões de 2+ palavras
  let best = null, bestLen = 0;
  for (const f of PROFILE_FIELDS) {
    if (f.ex && f.ex.some((e) => vpHasPhrase(n, vpNorm(e)))) continue;
    for (const k of f.kw) {
      const kn = vpNorm(k);
      if (long && !kn.includes(" ")) continue;
      if (vpHasPhrase(n, kn) && kn.length > bestLen) { best = f; bestLen = kn.length; }
    }
  }
  return best;
}

function vpTokens(s) {
  return new Set(vpNorm(s).split(" ").filter((w) => w.length > 2 && !VP_STOP.has(w)));
}

// ---------- Perguntas parecidas ----------
// Expressões que querem dizer a mesma coisa viram uma palavra só antes de comparar.
const VP_SYN_PHRASES = [
  [/\b(carteira (nacional )?de (habilitacao|motorista)|habilitacao)\b/g, "cnh"],
  [/\b(pretensao salarial|expectativa salarial|faixa salarial|remuneracao|salario pretendido|salario)\b/g, "salario"],
  [/\b(ja trabalhou|trabalhou anteriormente|experiencia previa|experiencias anteriores|vivencia|atuacao|atuou)\b/g, "experiencia"],
  [/\b(por que|porque|por qual motivo|qual o motivo|o que te motivou|o que te levou|o que te atraiu|o que chamou sua atencao)\b/g, "motivo"],
  [/\b(nossa empresa|esta empresa|essa empresa|a empresa|companhia|organizacao|instituicao)\b/g, "empresa"],
  [/\b(esta vaga|essa vaga|a vaga|esta oportunidade|essa oportunidade|a oportunidade|este cargo|esse cargo|a posicao)\b/g, "vaga"],
  [/\b(familiaridade|dominio|nocao|nocoes|conhece|conhecimentos?)\b/g, "conhecimento"],
  [/\b(disponivel|disponibilidade)\b/g, "disponibilidade"],
  [/\b(faculdade|graduacao|ensino superior|curso superior)\b/g, "graduacao"],
  [/\b(pcd|pessoa com deficiencia|portador de deficiencia|necessidades especiais)\b/g, "deficiencia"],
  [/\b(como|onde) (voce )?(soube|ficou sabendo|conheceu|encontrou|viu)\b/g, "origemvaga"],
  [/\b(indicacao|indicado|indicada|referencia interna)\b/g, "indicacao"],
  [/\b(trabalhar|atuar|se candidatar|candidatar se|fazer parte)\b/g, "trabalho"],
];
// Palavras que não mudam o sentido da pergunta.
const VP_STOP_EXTRA = new Set(["ja", "sobre", "algum", "alguma", "alguns", "algumas", "nos", "pelo", "pela", "seja", "pode", "poderia", "favor", "informe", "indique", "conte", "voces", "aqui", "sim", "nao", "caso", "atualmente", "hoje", "ser", "foi", "seria", "teria", "tera", "possuir", "esse", "essa", "isso", "aos", "pelas", "pelos", "quanto", "quanta", "quer", "deseja", "gostaria", "nossa", "nosso", "desta", "deste", "dessa", "desse", "nesta", "neste", "nessa", "nesse"]);
// Palavras-chave fortes: sozinhas já bastam para reconhecer a pergunta.
const VP_STRONG_KEYS = new Set(["cnh", "salari", "defici", "origem", "indica"]);

// Reduz a palavra ao "radical" (trabalho/trabalhar → trabal; experiências → experi).
function vpStem(w) {
  w = w.replace(/(mente|coes|cao|oes|ais|eis|s)$/, "");
  return w.length > 6 ? w.slice(0, 6) : w;
}

function vpQuestionKey(s) {
  let n = " " + vpNorm(s) + " ";
  for (const [re, to] of VP_SYN_PHRASES) n = n.replace(re, " " + to + " ");
  return new Set(n.split(" ").filter((w) => w.length > 2 && !VP_STOP.has(w) && !VP_STOP_EXTRA.has(w)).map(vpStem));
}

// Procura no banco de respostas uma pergunta igual ou muito parecida.
function vpFindAnswer(answers, label) {
  const n = vpNorm(label);
  if (!n || !answers || !answers.length) return null;
  const exact = answers.find((a) => a.q === n);
  if (exact) return { ...exact, exact: true };
  const t = vpQuestionKey(n);
  if (t.size === 1) {
    const [only] = t;
    if (!VP_STRONG_KEYS.has(only)) return null;
    const hit = answers.find((a) => { const u = vpQuestionKey(a.q); return u.size === 1 && u.has(only); });
    return hit ? { ...hit, exact: false, score: 1 } : null;
  }
  if (t.size < 2) return null;
  let best = null, score = 0;
  for (const a of answers) {
    const u = vpQuestionKey(a.q);
    if (u.size < 2) continue;
    const inter = [...t].filter((x) => u.has(x)).length;
    const j = inter / (t.size + u.size - inter);
    if (j > score) { score = j; best = a; }
  }
  return score >= 0.6 ? { ...best, exact: false, score } : null;
}

// Valores do perfil + da área escolhida, incluindo os derivados (primeiro nome e sobrenome).
function vpProfileValues(profile, area) {
  const v = { ...(profile || {}), ...((area && area.fields) || {}) };
  const parts = (v.nomeCompleto || "").trim().split(/\s+/).filter(Boolean);
  if (!v.primeiroNome && parts.length) v.primeiroNome = parts[0];
  if (!v.sobrenome && parts.length > 1) v.sobrenome = parts.slice(1).join(" ");
  if (!v.cargoDesejado && area && area.name && area.name !== "Minha área") v.cargoDesejado = area.name;
  // "Rua Zurique, 123" → número 123, quando o número não foi salvo separado
  if (!v.numero && v.endereco) { const m = /,\s*(?:n[º°o.]?\s*)?(\d+[a-z]?)\b/i.exec(v.endereco); if (m) v.numero = m[1]; }
  return v;
}

// "05/04/1994", "5-4-94" ou "1994-04-05" → "1994-04-05" (formato dos campos de data do navegador)
function vpDateISO(s) {
  s = String(s || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{1,2})\D(\d{1,2})\D(\d{2}|\d{4})$/.exec(s);
  if (!m) return "";
  let y = +m[3]; if (y < 100) y += y > (new Date().getFullYear() % 100) ? 1900 : 2000;
  const p = (n) => String(n).padStart(2, "0");
  return `${y}-${p(m[2])}-${p(m[1])}`;
}

function vpDateBR(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

const VP_DEFAULTS = { profile: {}, areas: [], activeArea: null, certificates: [], answers: [], resume: null, history: [], emailTemplate: null, pendingEmail: null, plan: { tier: "free" }, usage: [], onboarded: false, common: {}, consent: false, autoLearn: true };

async function vpGet() {
  const data = await chrome.storage.local.get(VP_DEFAULTS);
  return { ...VP_DEFAULTS, ...data };
}

async function vpSet(patch) {
  await chrome.storage.local.set(patch);
}

// ---------- E-mail para recrutadores ----------
const VP_EMAIL_DEFAULT = {
  subject: "Candidatura – {vaga} – {nome}",
  body: "Olá, tudo bem?\n\nMeu nome é {nome} e gostaria de me candidatar à {vaga}. Envio meu currículo em anexo.\n\nFico à disposição para uma entrevista.\n\nAtenciosamente,\n{nome}\n{telefone}\n{email}"
};

const VP_EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const VP_EMAIL_IGNORE = /(no-?reply|nao-?responda|naoresponda|donotreply|@gupy|@linkedin|@vagas\.com|@catho|@infojobs|@sentry|@example|wixpress|privacidade|privacy|lgpd|\bdpo@|ouvidoria|encarregado|\.png$|\.jpg$|\.webp$|\.svg$)/i;

function vpIsEmail(s) {
  return /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test((s || "").trim());
}

// Encontra e-mails de contato num texto (ignora e-mails de sistema e o da própria pessoa).
function vpFindEmails(text, ownEmail) {
  const own = (ownEmail || "").toLowerCase();
  const found = [];
  for (const m of (text || "").match(VP_EMAIL_RE) || []) {
    const e = m.toLowerCase().replace(/\.$/, "");
    if (e === own || VP_EMAIL_IGNORE.test(e) || found.includes(e)) continue;
    found.push(e);
    if (found.length >= 3) break;
  }
  return found;
}

function vpCleanTitle(t) {
  return (t || "").split(" | ")[0].trim().slice(0, 120);
}

// Monta assunto e corpo a partir do modelo. {vaga} vira "vaga de X" ou "vaga anunciada".
function vpBuildEmail(template, profile, job) {
  const p = profile || {};
  const title = vpCleanTitle(job && job.title);
  const map = {
    nome: p.nomeCompleto || "", telefone: p.telefone || "", email: p.email || "",
    registro: p.registro || "", vaga: title ? `vaga de ${title}` : "vaga anunciada",
    empresa: (job && job.company) || ""
  };
  const fill = (s) => s.replace(/\{(\w+)\}/g, (all, k) => (k in map ? map[k] : all))
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  const t = { ...VP_EMAIL_DEFAULT, ...(template || {}) };
  return { subject: fill(t.subject), body: fill(t.body) };
}

function vpGmailUrl(to, subject, body) {
  const enc = encodeURIComponent;
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(to)}&su=${enc(subject)}&body=${enc(body)}`;
}

// "Relatar problema": abre o Gmail com um e-mail pronto para o suporte.
// Só manda versão, navegador e o endereço do site (sem dados do perfil).
const VP_SUPPORT_EMAIL = "contato.vagapronta@gmail.com";
function vpReportUrl(site) {
  let version = "";
  try { version = chrome.runtime.getManifest().version; } catch (e) {}
  const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
  const nav = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : "outro";
  let where = "";
  try { if (site) { const u = new URL(site); where = u.hostname + u.pathname; } } catch (e) {}
  const body = [
    "Olá! Encontrei um problema na VagaPronta.",
    "",
    "O que aconteceu:",
    "",
    "",
    "O que eu esperava que acontecesse:",
    "",
    "",
    "(Se puder, anexe um print da tela. Não precisa mandar seus dados pessoais.)",
    "",
    "---",
    "Versão da extensão: " + (version || "?"),
    "Navegador: " + nav,
    where ? "Site: " + where : "Site: (onde aconteceu)",
  ].join("\n");
  return vpGmailUrl(VP_SUPPORT_EMAIL, "Problema na VagaPronta" + (version ? " (v" + version + ")" : ""), body);
}

// Histórico compartilhado
async function vpUpsertHistory(entry) {
  const { history } = await vpGet();
  const list = [...history];
  const i = list.findIndex((h) => h.key === entry.key);
  if (i >= 0) list[i] = { ...list[i], ...entry, title: list[i].title || entry.title };
  else list.unshift({ id: Date.now() + "-" + Math.random().toString(36).slice(2, 6), date: Date.now(), ...entry });
  await vpSet({ history: list });
}

// ---------- Lembretes de retorno ----------
// Candidaturas enviadas há 7 dias ou mais, ainda sem resposta (status "Enviada" ou "Em análise").
const VP_FOLLOW_DAYS = 7;
function vpFollowUps(history, now = Date.now()) {
  return (history || []).filter((h) => ["Enviada", "Em análise"].includes(h.status) && !h.followDone &&
    now - (h.date || now) >= VP_FOLLOW_DAYS * 864e5 && (!h.followSnooze || now >= h.followSnooze))
    .sort((a, b) => a.date - b.date);
}
function vpFollowUpEmail(h, profile) {
  const nome = (profile && profile.nomeCompleto) || "";
  const vaga = h.title && h.title !== "Envio por e-mail" ? `à vaga de ${h.title}` : "à vaga anunciada";
  const quando = new Date(h.date).toLocaleDateString("pt-BR");
  return {
    to: String(h.site || "").startsWith("E-mail: ") ? h.site.slice(8).trim() : "",
    subject: `Acompanhamento da candidatura – ${h.title && h.title !== "Envio por e-mail" ? h.title : "vaga"}${nome ? " – " + nome : ""}`,
    body: `Olá, tudo bem?\n\nNo dia ${quando} me candidatei ${vaga}${h.company ? " (" + h.company + ")" : ""} e gostaria de saber se há novidades sobre o processo seletivo.\n\nContinuo com interesse na oportunidade e fico à disposição para uma conversa.\n\nAtenciosamente,\n${nome}${profile && profile.telefone ? "\n" + profile.telefone : ""}`
  };
}

// ---------- Planos e contagem de uso ----------
// Nomes e preços provisórios: troque aqui quando decidir.
const VP_PLANS = {
  free:  { name: "Grátis", limit: 10, areas: 1, price: null, days: null, desc: "10 candidaturas por mês" },
  turbo: { name: "VagaPronta Plus", limit: 30, areas: 2, price: "R$ 9,90", launch: true, days: 30, desc: "Até 30 candidaturas em 30 dias" },
  max:   { name: "VagaPronta Turbo", limit: Infinity, unlimited: true, areas: 5, price: "R$ 16,90", launch: true, days: 30, desc: "Candidaturas ilimitadas em 30 dias" }
};
const DAY = 24 * 60 * 60 * 1000;

// Período atual: passe pago ativo (30 dias desde a compra) ou mês do calendário no grátis.
function vpPeriod(plan, now = Date.now()) {
  if (plan && plan.tier && plan.tier !== "free" && VP_PLANS[plan.tier] && plan.until > now) {
    return { tier: plan.tier, start: plan.start, resetAt: plan.until };
  }
  const d = new Date(now);
  return { tier: "free", start: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
    resetAt: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime() };
}

function vpComputeUsage(state, now = Date.now()) {
  const p = vpPeriod(state.plan, now);
  const info = VP_PLANS[p.tier];
  const used = (state.usage || []).filter((u) => u.ts >= p.start).length;
  if (info.unlimited) {
    return { tier: p.tier, name: info.name, used, limit: Infinity, unlimited: true, remaining: Infinity, ratio: 0, resetAt: p.resetAt };
  }
  return { tier: p.tier, name: info.name, used: Math.min(used, info.limit), limit: info.limit,
    remaining: Math.max(info.limit - used, 0), ratio: Math.min(used / info.limit, 1), resetAt: p.resetAt };
}

// ---------- Contador protegido ----------
// O uso fica no navegador E numa cópia compacta na conta Google da pessoa (chrome.storage.sync),
// quando a sincronização do Chrome está ligada. O contador vale sempre a SOMA das duas cópias,
// então limpar só os dados locais, importar um backup ou apagar os dados não devolve candidaturas.
// (Proteção completa contra reinstalação virá com o login do ExtensionPay.)
function vpHashKey(key) {
  let h = 5381;
  for (let i = 0; i < key.length; i++) h = ((h << 5) + h + key.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

async function vpSyncUsage() {
  try {
    if (!chrome.storage.sync) return [];
    const { u } = await chrome.storage.sync.get({ u: [] });
    return (u || []).map(([t, k]) => ({ key: "#" + k, ts: t * 1000, kind: "sync" }));
  } catch (e) { return []; }
}

async function vpSaveSyncUsage(list) {
  try {
    if (!chrome.storage.sync) return;
    const now = Date.now();
    const compact = list.filter((x) => now - x.ts < 70 * DAY).slice(-150)
      .map((x) => [Math.floor(x.ts / 1000), x.key.startsWith("#") ? x.key.slice(1) : vpHashKey(x.key)]);
    await chrome.storage.sync.set({ u: compact });
  } catch (e) { /* sem sincronização: segue só com o local */ }
}

// Junta o uso local com a cópia da conta, sem contar a mesma candidatura duas vezes.
function vpMergeUsage(local, synced) {
  const seen = new Set();
  const out = [];
  for (const x of [...(local || []), ...(synced || [])]) {
    const id = (x.key.startsWith("#") ? x.key.slice(1) : vpHashKey(x.key)) + "@" + Math.floor(x.ts / 1000);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(x);
  }
  return out.sort((a, b) => a.ts - b.ts);
}

async function vpUsage() {
  const state = await vpGet();
  return vpComputeUsage({ ...state, usage: vpMergeUsage(state.usage, await vpSyncUsage()) });
}

// Conta uma candidatura. A mesma vaga (ou o mesmo e-mail) só conta uma vez por período.
async function vpConsume(key, kind) {
  const raw = await vpGet();
  const now = Date.now();
  const usage = vpMergeUsage(raw.usage, await vpSyncUsage()).filter((u) => now - u.ts < 70 * DAY);
  const state = { ...raw, usage };
  const p = vpPeriod(state.plan, now);
  const h = vpHashKey(key);
  if (usage.some((u) => (u.key === key || u.key === "#" + h) && u.ts >= p.start)) return { ok: true, counted: false, usage: vpComputeUsage(state, now) };
  const u = vpComputeUsage(state, now);
  if (u.remaining <= 0) return { ok: false, usage: u };
  usage.push({ key, kind, ts: now });
  await vpSet({ usage });
  await vpSaveSyncUsage(usage);
  return { ok: true, counted: true, usage: vpComputeUsage({ ...state, usage }, now) };
}

function vpRingColor(ratio) {
  if (ratio >= 1) return "#e5484d";     // vermelho: acabou
  if (ratio >= 0.7) return "#f5a524";   // laranja: perto do fim
  return "#30a46c";                     // verde: tranquilo
}

// Círculo de progresso em SVG com "usados/limite" no meio.
// Texto do contador: "4 de 10 candidaturas" ou "4 candidaturas · ilimitado".
function vpUsageText(u) {
  return u.unlimited ? `${u.used} candidatura${u.used === 1 ? "" : "s"} · ilimitado` : `${u.used} de ${u.limit} candidaturas`;
}

function vpRingSvg(used, limit, size = 44) {
  const stroke = Math.max(3, Math.round(size / 9));
  if (!isFinite(limit)) {
    const r0 = (size - stroke) / 2;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Candidaturas ilimitadas, ${used} usadas">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r0}" fill="none" stroke="#1d3b8f" stroke-width="${stroke}"/>
      <text x="50%" y="52%" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif"
        font-weight="700" font-size="${Math.round(size * 0.5)}" fill="#1d3b8f">∞</text></svg>`;
  }
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = Math.min(used / limit, 1);
  const color = vpRingColor(ratio);
  const font = Math.round(size * (String(limit).length > 1 ? 0.27 : 0.32));
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${used} de ${limit} candidaturas usadas">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="#e3e7f0" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}"
      stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - ratio)}"
      transform="rotate(-90 ${size / 2} ${size / 2})" style="transition: stroke-dashoffset .5s, stroke .5s"/>
    <text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif"
      font-weight="700" font-size="${font}" fill="#1f1f1f">${used}/${limit}</text></svg>`;
}

function vpDateShort(ts) {
  return new Date(ts).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

// Domínio principal do site (empresa.gupy.io e login.gupy.io viram "gupy.io"; www.vagas.com.br vira "vagas.com.br").
function vpBaseDomain(hostname) {
  const parts = String(hostname || "").replace(/^www\./, "").split(".");
  if (parts.length >= 3 && /^(com|net|org|gov|edu|co)$/.test(parts[parts.length - 2]) && parts[parts.length - 1].length === 2) return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

// Sites de vagas conhecidos: o botão aparece sempre. Nos demais, só em páginas que parecem candidatura.
const VP_KNOWN_JOB_SITES = ["gupy.io", "vagas.com.br", "linkedin.com", "catho.com.br", "infojobs.com.br", "indeed.com", "solides.com.br", "jobbol.com.br"];

// Sites que nunca são candidatura (redes sociais, vídeo, e-mail, lojas, bancos, ferramentas):
// o botão não aparece, mesmo que a página tenha formulário e fale de "vaga".
const VP_NEVER_SITES = [
  "instagram.com", "facebook.com", "tiktok.com", "twitter.com", "x.com", "threads.net", "threads.com", "youtube.com",
  "whatsapp.com", "telegram.org", "discord.com", "reddit.com", "pinterest.com", "kwai.com", "twitch.tv", "tabnews.com.br",
  "outlook.live.com", "outlook.office.com", "mail.yahoo.com", "github.com", "gitlab.com", "stackoverflow.com",
  "chatgpt.com", "openai.com", "claude.ai", "gemini.google.com", "notion.so", "figma.com", "canva.com", "vidiq.com",
  "amazon.com.br", "amazon.com", "mercadolivre.com.br", "shopee.com.br", "magazineluiza.com.br", "americanas.com.br",
  "netflix.com", "spotify.com", "nubank.com.br", "itau.com.br", "bb.com.br", "caixa.gov.br", "bradesco.com.br", "santander.com.br",
  "accounts.google.com", "drive.google.com", "calendar.google.com", "meet.google.com", "web.whatsapp.com"
];
function vpIsNeverSite(hostname) {
  const h = String(hostname || "").replace(/^www\./, "");
  return VP_NEVER_SITES.some((b) => h === b || h.endsWith("." + b));
}

function vpIsKnownJobSite(hostname) {
  const h = String(hostname || "");
  return VP_KNOWN_JOB_SITES.some((b) => h === b || h.endsWith("." + b));
}
