// VagaPronta no Gmail: anexa o currículo no e-mail aberto pela extensão e
// registra no histórico quando você clica em Enviar. Nunca envia sozinho.

(() => {
  if (window.__vagaProntaGmail) return;
  window.__vagaProntaGmail = true;

  const MAX_AGE = 5 * 60 * 1000; // só age em e-mails abertos pela extensão nos últimos 5 min
  let observer = null, timer = null, busy = false, startedAt = 0;

  function toast(text, ok = true) {
    const el = document.createElement("div");
    el.textContent = text;
    el.style.cssText = `position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:2147483647;
      background:${ok ? "#1d3b8f" : "#b54708"};color:#fff;padding:10px 16px;border-radius:10px;
      font:600 14px system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25);max-width:90vw;`;
    document.documentElement.appendChild(el);
    setTimeout(() => el.remove(), 7000);
  }

  async function fileFromResume(resume) {
    const blob = await (await fetch(resume.dataUrl)).blob();
    return new File([blob], resume.name, { type: resume.type || blob.type });
  }

  function composeBody() {
    const list = document.querySelectorAll("div[contenteditable='true'][role='textbox'], div[contenteditable='true'][g_editable='true']");
    return list[list.length - 1] || null;
  }

  async function tryAttach() {
    if (busy) return;
    busy = true;
    try {
      const st = await vpMigrate();
      const { pendingEmail } = st;
      const area = (st.areas || []).find((a) => pendingEmail && a.id === pendingEmail.areaId) || vpActiveArea(st);
      const resume = area && area.resume;
      if (!pendingEmail || pendingEmail.attached || Date.now() - pendingEmail.ts > MAX_AGE) { stop(); return; }
      const body = composeBody();
      if (!body) return; // a janela de escrever ainda não abriu

      if (!resume) {
        await vpSet({ pendingEmail: { ...pendingEmail, attached: true } });
        toast("Nenhum currículo salvo na VagaPronta. Anexe o arquivo manualmente.", false);
        return;
      }

      const file = await fileFromResume(resume);
      const inputs = [...document.querySelectorAll("input[type=file]")];
      const input = inputs[inputs.length - 1];
      const dt = new DataTransfer();
      dt.items.add(file);

      if (input) {
        input.files = dt.files;
        input.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        // Alternativa: "arrasta" o arquivo para dentro do e-mail.
        for (const type of ["dragenter", "dragover", "drop"]) {
          body.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
        }
      }
      await vpSet({ pendingEmail: { ...pendingEmail, attached: true } });
      toast(`VagaPronta: anexei "${resume.name}". Confira o e-mail e clique em Enviar.`);
    } catch (e) {
      console.error("[VagaPronta]", e);
      toast("Não consegui anexar o currículo. Anexe manualmente, por favor.", false);
    } finally {
      busy = false;
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(tryAttach, 400);
    if (Date.now() - startedAt > MAX_AGE) stop();
  }

  function start() {
    if (observer) return;
    startedAt = Date.now();
    observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();
  }

  function stop() {
    if (observer) observer.disconnect();
    observer = null;
  }

  // Quando você clica em Enviar, marca a candidatura como enviada.
  async function onSend() {
    const { pendingEmail } = await vpGet();
    if (!pendingEmail || !pendingEmail.attached || Date.now() - pendingEmail.ts > 60 * 60 * 1000) return;
    await vpConsume("email:" + pendingEmail.to + ":" + pendingEmail.ts, "email"); // agora sim conta 1 candidatura
    await vpUpsertHistory({ key: pendingEmail.key, status: "Enviada" });
    await vpSet({ pendingEmail: null });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[role=button], button");
    if (!b) return;
    const t = (b.getAttribute("data-tooltip") || b.getAttribute("aria-label") || b.innerText || "").trim();
    if (/^(enviar|send)\b/i.test(t) && !/(arquivar|archive|feedback|comentário|comentario)/i.test(t)) onSend();
  }, true);

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") onSend();
  }, true);

  vpGet().then(({ pendingEmail }) => { if (pendingEmail && !pendingEmail.attached) start(); });
  chrome.storage.onChanged.addListener((c) => {
    if (c.pendingEmail && c.pendingEmail.newValue && !c.pendingEmail.newValue.attached) start();
  });
})();
