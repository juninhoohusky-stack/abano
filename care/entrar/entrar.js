/* Abanô Care: entrar e criar conta.
   A conta é a mesma Conta Abanô (Supabase Auth), mas quem cria pelo Care escolhe
   se quer ou não um perfil na Comunidade Abanô. Sem a comunidade, o perfil fica
   invisível e o aceite da política é gravado só no Care (care.aceitar_termos,
   chamado pelo painel no primeiro acesso).
   Depende de lista.js (SUPABASE_URL, SUPABASE_CHAVE, VERSAO_POLITICA, TURNSTILE_CHAVE_SITE). */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var PAINEL = "/care/painel/";
  // Volta pela página de entrar do site: é o endereço já liberado no Supabase para Google e e-mail
  var RETORNO = location.origin + "/entrar.html?volta=" + encodeURIComponent(PAINEL);
  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE, {
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  sb.auth.getSession().then(function (r) { if (r.data.session) location.replace(PAINEL); });

  // ---------- Abas ----------
  var abas = { entrar: $("aba-entrar"), criar: $("aba-criar") };
  function abrir(qual, foco) {
    Object.keys(abas).forEach(function (k) {
      var on = k === qual;
      abas[k].setAttribute("aria-selected", on ? "true" : "false");
      abas[k].tabIndex = on ? 0 : -1;
      $("painel-" + k).hidden = !on;
    });
    $("painel-confirme").hidden = true;
    document.querySelector(".acesso-abas").hidden = false;
    history.replaceState(null, "", qual === "criar" ? "?modo=criar" : location.pathname);
    prepararCaptcha("captcha-" + qual);
    if (foco) abas[qual].focus();
  }
  abas.entrar.addEventListener("click", function () { abrir("entrar"); });
  abas.criar.addEventListener("click", function () { abrir("criar"); });
  document.querySelector(".acesso-abas").addEventListener("keydown", function (e) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") abrir(abas.entrar.getAttribute("aria-selected") === "true" ? "criar" : "entrar", true);
  });

  // ---------- Mensagens ----------
  function aviso(id, tipo, texto) {
    var el = $(id);
    el.innerHTML = texto ? '<div class="cc-alerta cc-alerta-' + tipo + '"><span></span></div>' : "";
    if (texto) el.querySelector("span").textContent = texto;
  }
  function ocupado(b, on, txt) {
    if (on) { b.dataset.txt = b.textContent; b.textContent = txt; b.disabled = true; }
    else { b.textContent = b.dataset.txt || b.textContent; b.disabled = false; }
  }
  function traduzir(e) {
    var c = (e && e.code) || "", m = String((e && e.message) || "").toLowerCase();
    if (/captcha/.test(m)) return "Conclua a verificação “Não sou um robô” logo acima do botão e tente de novo.";
    if (c === "invalid_credentials" || m.indexOf("invalid login") > -1) return "E-mail ou senha incorretos.";
    if (c === "email_not_confirmed" || m.indexOf("not confirmed") > -1) return "Você ainda não confirmou o seu e-mail. Abra o link que enviamos (confira também o spam).";
    if (c === "weak_password" || m.indexOf("password should") > -1) return "Escolha uma senha mais forte: pelo menos 8 caracteres, com letras e números.";
    if (c === "user_already_exists" || m.indexOf("already registered") > -1) return "Este e-mail já tem conta. Use a aba Entrar.";
    if (c.indexOf("over_") === 0 || m.indexOf("rate limit") > -1) return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
    if (m.indexOf("failed to fetch") > -1 || m.indexOf("network") > -1) return "Sem conexão com o servidor. Verifique a internet e tente de novo.";
    return "Não deu certo agora. Tente de novo em instantes." + (c ? " (código: " + c + ")" : "");
  }
  function emailValido(v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); }
  function senhaBoa(v) { return v.length >= 8 && /[a-zA-Z]/.test(v) && /\d/.test(v); }

  // ---------- Verificação contra robôs (Cloudflare Turnstile) ----------
  var CAPTCHA = typeof TURNSTILE_CHAVE_SITE !== "undefined" && TURNSTILE_CHAVE_SITE ? TURNSTILE_CHAVE_SITE : "";
  var widgets = {}, carregando = null;
  function prepararCaptcha(id) {
    var el = $(id);
    if (!CAPTCHA || !el || widgets[id] != null) return;
    el.hidden = false;
    if (!carregando) carregando = new Promise(function (ok, falha) {
      var s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true; s.onload = ok; s.onerror = falha;
      document.head.appendChild(s);
    });
    carregando.then(function () {
      widgets[id] = window.turnstile.render(el, { sitekey: CAPTCHA, language: "pt-br", theme: "light", size: "flexible" });
    }, function () { el.textContent = "Não deu para carregar a verificação contra robôs. Recarregue a página ou use o botão do Google."; });
  }
  function token(id) { return !CAPTCHA ? undefined : (window.turnstile && widgets[id] != null ? window.turnstile.getResponse(widgets[id]) || "" : ""); }
  function renovar(id) { if (CAPTCHA && window.turnstile && widgets[id] != null) window.turnstile.reset(widgets[id]); }

  // ---------- Mostrar senha ----------
  document.querySelectorAll(".campo-senha button").forEach(function (b) {
    b.addEventListener("click", function () {
      var i = $(b.getAttribute("aria-controls")), ver = i.type === "password";
      i.type = ver ? "text" : "password";
      b.textContent = ver ? "Ocultar" : "Mostrar";
      b.setAttribute("aria-pressed", ver ? "true" : "false");
    });
  });

  // ---------- Google (entrar ou criar: o painel pede o aceite no primeiro acesso) ----------
  document.querySelectorAll("[data-google]").forEach(function (b) {
    b.addEventListener("click", function () {
      var criando = !$("painel-criar").hidden;
      try {
        sessionStorage.setItem("care-origem", "1");
        if (criando && $("form-criar").comunidade.checked) sessionStorage.setItem("care-comunidade", "1");
        else sessionStorage.removeItem("care-comunidade");
      } catch (x) {}
      b.disabled = true;
      sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: RETORNO, queryParams: { prompt: "select_account" } } })
        .then(function (r) { if (r.error) { b.disabled = false; aviso(criando ? "msg-criar" : "msg-entrar", "erro", traduzir(r.error)); } });
    });
  });

  // ---------- Entrar ----------
  $("form-entrar").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, email = f.email.value.trim().toLowerCase(), senha = f.senha.value;
    if (!emailValido(email)) { aviso("msg-entrar", "erro", "Confira o e-mail: parece que falta alguma parte."); f.email.focus(); return; }
    if (!senha) { aviso("msg-entrar", "erro", "Digite a sua senha."); f.senha.focus(); return; }
    var tk = token("captcha-entrar");
    if (tk === "") { aviso("msg-entrar", "erro", traduzir({ message: "captcha" })); return; }
    aviso("msg-entrar");
    var b = f.querySelector("[type=submit]");
    ocupado(b, true, "Entrando…");
    sb.auth.signInWithPassword({ email: email, password: senha, options: { captchaToken: tk } }).then(function (r) {
      if (r.error) { renovar("captcha-entrar"); ocupado(b, false); aviso("msg-entrar", "erro", traduzir(r.error)); return; }
      location.replace(PAINEL);
    });
  });

  // ---------- Criar conta com e-mail ----------
  $("form-criar").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target;
    if (f.robo.value) return;
    var nome = f.nome.value.trim().replace(/\s+/g, " "), email = f.email.value.trim().toLowerCase(), senha = f.senha.value;
    var comunidade = f.comunidade.checked;
    var erro = nome.length < 2 ? [f.nome, "Digite o seu nome (pelo menos 2 letras)."]
      : !emailValido(email) ? [f.email, "Confira o e-mail: parece que falta alguma parte."]
      : !senhaBoa(senha) ? [f.senha, "A senha precisa ter pelo menos 8 caracteres, com letras e números."]
      : !f.aceite.checked ? [f.aceite, "Para criar a conta, marque que leu a Política de privacidade e tem 18 anos ou mais."] : null;
    if (erro) { aviso("msg-criar", "erro", erro[1]); erro[0].focus(); return; }
    var tk = token("captcha-criar");
    if (tk === "") { aviso("msg-criar", "erro", traduzir({ message: "captcha" })); return; }
    aviso("msg-criar");
    // care_versao: aceite gravado no Care no primeiro acesso. versao_politica só com a comunidade:
    // é ela que deixa o perfil visível na Comunidade Abanô.
    var dados = { nome: nome, origem: "care", care_versao: VERSAO_POLITICA, care_comunidade: comunidade, novidades: false };
    if (comunidade) { dados.versao_politica = VERSAO_POLITICA; dados.maior_de_idade = true; }
    var b = f.querySelector("[type=submit]");
    ocupado(b, true, "Criando a sua conta…");
    sb.auth.signUp({ email: email, password: senha, options: { emailRedirectTo: RETORNO, captchaToken: tk, data: dados } }).then(function (r) {
      if (r.error) { renovar("captcha-criar"); ocupado(b, false); aviso("msg-criar", "erro", traduzir(r.error)); return; }
      if (r.data.session) { location.replace(PAINEL); return; }
      $("painel-criar").hidden = true;
      document.querySelector(".acesso-abas").hidden = true;
      $("confirme-email").textContent = email;
      $("painel-confirme").hidden = false;
      $("painel-confirme").focus();
    });
  });
  $("voltar-entrar").addEventListener("click", function () { abrir("entrar", true); });

  abrir(new URLSearchParams(location.search).get("modo") === "criar" ? "criar" : "entrar");
})();
