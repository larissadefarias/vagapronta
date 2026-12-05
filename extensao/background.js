importScripts("common.js", "data.js", "cidades.js", "geo.js", "ExtPay.js");

// ---------- Pagamento (ExtensionPay + Stripe) ----------
// O ExtensionPay guarda quem pagou; aqui a extensão só lê o status e libera o plano.
const VP_EXTPAY_ID = "vagapronta";
const VP_EXTPAY_TIERS = { "plus-mensal": "turbo", "turbo-mensal": "max" };   // apelido do plano → plano da extensão
const VP_TIER_NICK = { turbo: "plus-mensal", max: "turbo-mensal" };
const extpay = ExtPay(VP_EXTPAY_ID);
extpay.startBackground();

function vpAddMonths(date, n) { const d = new Date(date); d.setMonth(d.getMonth() + n); return d; }

// Lê a assinatura no ExtensionPay e atualiza o plano guardado na extensão.
async function syncPlan() {
  let user;
  try { user = await ExtPay(VP_EXTPAY_ID).getUser(); } catch (e) { return null; } // sem internet: mantém o que já tinha
  const { plan } = await vpGet();
  const tier = user.paid && user.plan && VP_EXTPAY_TIERS[user.plan.nickname];
  if (tier) {
    // Ciclo mensal contado a partir do primeiro pagamento: o contador zera a cada mês pago.
    const now = Date.now(), first = new Date(user.paidAt || now);
    let k = 0; while (vpAddMonths(first, k + 1).getTime() <= now && k < 600) k++;
    const start = vpAddMonths(first, k).getTime();
    let until = vpAddMonths(first, k + 1).getTime();
    const cancelAt = user.subscriptionCancelAt ? new Date(user.subscriptionCancelAt).getTime() : null;
    if (cancelAt && cancelAt > now) until = cancelAt;
    const next = { tier, start, until, renew: !cancelAt, source: "extpay" };
    if (!plan || plan.tier !== next.tier || plan.start !== next.start || plan.until !== next.until || plan.renew !== next.renew || plan.source !== "extpay") {
      await vpSet({ plan: next });
    }
  } else if (plan && plan.tier && plan.tier !== "free") {
    // Sem assinatura ativa no ExtensionPay: volta ao Grátis (assinatura terminou, ou plano antigo de teste).
    await vpSet({ plan: { tier: "free" } });
  }
  await chrome.storage.local.set({ lastPlanSync: Date.now() });
  return user;
}

extpay.onPaid.addListener(() => syncPlan());
chrome.runtime.onStartup.addListener(() => syncPlan());

// Abre a página de perfil ao clicar no ícone ou no painel dentro dos sites.
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

chrome.runtime.onInstalled.addListener((details) => {
  syncPlan();
  chrome.contextMenus.create({
    id: "vp-email",
    title: "Enviar meu currículo para este e-mail (VagaPronta)",
    contexts: ["selection", "link"]
  });
  chrome.contextMenus.create({
    id: "vp-toggle",
    title: "Desativar / reativar a VagaPronta neste site",
    contexts: ["page", "action"]
  });
  if (details.reason === "install") chrome.tabs.create({ url: chrome.runtime.getURL("onboarding.html") });
  updateBadge();
});

// ---------- Desativar a VagaPronta num site ----------
// A extensão funciona sozinha em qualquer site de vagas. Quem quiser pode desligá-la num site específico.
async function toggleSite(tab) {
  if (!tab || !tab.url || !/^https?:/.test(tab.url)) return;
  const domain = vpBaseDomain(new URL(tab.url).hostname);
  const { disabledSites = [] } = await chrome.storage.local.get({ disabledSites: [] });
  const off = disabledSites.includes(domain);
  await chrome.storage.local.set({ disabledSites: off ? disabledSites.filter((d) => d !== domain) : [...disabledSites, domain] });
  chrome.tabs.reload(tab.id);
}

// Abre o Gmail com o e-mail pronto e deixa o anexo "pendente" para o Gmail colocar.
async function openCompose(to, job) {
  // Abrir o e-mail não gasta candidatura: só conta quando a pessoa clica em Enviar no Gmail.
  const u = await vpUsage();
  if (u.remaining <= 0) { openOptions("planos"); return { ok: false, usage: u }; }
  const c = { ok: true, usage: u };
  const state = await vpMigrate();
  const area = vpActiveArea(state);
  const { profile } = state;
  // Cada área tem o próprio modelo de e-mail (sem modelo: usa o padrão).
  const { subject, body } = vpBuildEmail(area && area.emailTemplate, vpProfileValues(profile, area), job);
  const ts = Date.now();
  const key = `email:${to}:${ts}`;
  await vpSet({ pendingEmail: { to, key, ts, attached: false, areaId: area && area.id } });
  await vpUpsertHistory({
    key, title: vpCleanTitle(job.title) || "Envio por e-mail", company: job.company || "", areaName: area ? area.name : "",
    site: "E-mail: " + to, url: job.url || "", status: "Iniciada"
  });
  await chrome.tabs.create({ url: vpGmailUrl(to, subject, body) });
  return c;
}

function openOptions(tab) {
  if (!tab) return chrome.runtime.openOptionsPage();
  chrome.tabs.create({ url: chrome.runtime.getURL("options.html#" + tab) });
}

// Número de candidaturas restantes no ícone da extensão.
async function updateBadge() {
  const u = await vpUsage();
  await chrome.action.setBadgeText({ text: u.unlimited ? "∞" : String(u.remaining) });
  await chrome.action.setBadgeBackgroundColor({ color: vpRingColor(u.ratio) });
}
chrome.storage.onChanged.addListener((c) => { if (c.usage || c.plan) updateBadge(); });
chrome.runtime.onStartup.addListener(updateBadge);

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "vp-toggle") { toggleSite(tab); return; }
  if (info.menuItemId !== "vp-email") return;
  let raw = info.selectionText || "";
  if (info.linkUrl && info.linkUrl.startsWith("mailto:")) raw = decodeURIComponent(info.linkUrl.slice(7).split("?")[0]);
  const to = (raw.match(VP_EMAIL_RE) || [])[0];
  if (!to || !vpIsEmail(to)) return;
  openCompose(to.toLowerCase(), { title: "", company: "", url: tab && tab.url });
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === "openOptions") openOptions(msg.tab);
  if (msg.type === "reportProblem") chrome.tabs.create({ url: vpReportUrl(msg.site || (_sender.tab && _sender.tab.url)) });
  if (msg.type === "syncPlan") { syncPlan().then(() => sendResponse({ ok: true })); return true; }
  if (msg.type === "syncPlanMaybe") {
    // no máximo a cada 6 horas (painel aberto nos sites)
    chrome.storage.local.get({ lastPlanSync: 0 }).then(({ lastPlanSync }) => { if (Date.now() - lastPlanSync > 6 * 3600e3) syncPlan(); });
  }
  if (msg.type === "openPayment" || msg.type === "manageSubscription" || msg.type === "openLogin") {
    const go = msg.type === "openPayment" ? extpay.openPaymentPage(VP_TIER_NICK[msg.tier] || undefined)
      : msg.type === "manageSubscription" ? extpay.openPaymentPage() : extpay.openLoginPage();
    Promise.resolve(go).then(() => sendResponse({ ok: true })).catch((e) => { console.warn("[VagaPronta] pagamento", e); sendResponse({ ok: false }); });
    return true;
  }
  // Local da vaga: detecta no texto da página e guarda por vaga (o formulário às vezes fica em outra página).
  if (msg.type === "detectLocation" || msg.type === "regionCheck") {
    (async () => {
      const st = await vpGet();
      const saved = st.jobLocations || {};
      let loc = vpDetectJobLocation(msg.text || "");
      if (loc && msg.jobId) {
        saved[msg.jobId] = { ...loc, ts: Date.now() };
        const keys = Object.keys(saved).sort((a, b) => saved[b].ts - saved[a].ts).slice(0, 60);
        await vpSet({ jobLocations: Object.fromEntries(keys.map((k) => [k, saved[k]])) });
      }
      if (!loc && msg.jobId) loc = saved[msg.jobId] || null;
      if (msg.type === "detectLocation") return sendResponse({ location: loc });
      const res = vpRegionAnswer(st.profile, st.common && st.common.raio, loc);
      sendResponse({ location: loc, region: res });
    })();
    return true;
  }
  if (msg.type === "composeEmail" && vpIsEmail(msg.to)) {
    openCompose(msg.to, msg.job || {}).then((c) => sendResponse({ ok: c.ok, usage: c.usage }));
    return true;
  }
});
