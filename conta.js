/* Abanô — contas de tutor (Supabase Auth).
   Uma única sessão para o site todo: entrar, criar conta, Google,
   recuperar senha, perfil, pets e fotos. Depende de supabase-js e lista.js.
   Cada parte só roda se a página tiver o formulário correspondente. */
(function () {
  "use strict";
  if (!window.supabase || typeof SUPABASE_URL === "undefined") return;

  // Guardado antes de criar o cliente, que limpa o endereço depois de ler
  var busca = new URLSearchParams(location.search);
  var hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  var veioComCodigo = busca.has("code");
  var erroNoLink = busca.get("error_description") || hash.get("error_description") || "";

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE, {
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  window.abanoSb = sb; // usado por conta-care.js (Clínicas e serviços)
  var PASTA_FOTOS = SUPABASE_URL + "/storage/v1/object/public/fotos/";
  var $ = function (id) { return document.getElementById(id); };

  // ---------- Utilidades ----------
  // Para onde voltar depois de entrar: só caminhos deste site
  function destino() {
    var v = busca.get("volta") || "";
    return /^\/(?!\/)[^\s\\]*$/.test(v) ? v : "/conta.html";
  }
  function ir(caminho) { location.replace(caminho); }

  function traduzir(e) {
    var c = (e && e.code) || "", m = String((e && e.message) || "").toLowerCase();
    if (c === "invalid_credentials" || m.indexOf("invalid login") > -1) return "E-mail ou senha incorretos.";
    if (c === "email_not_confirmed" || m.indexOf("not confirmed") > -1) return "Você ainda não confirmou seu e-mail. Abra o link que enviamos (confira também o spam).";
    if (c === "weak_password" || m.indexOf("password should") > -1) return "Escolha uma senha mais forte: pelo menos 8 caracteres, com letras e números.";
    if (c === "user_already_exists" || m.indexOf("already registered") > -1) return "Este e-mail já tem conta. Entre ou recupere a senha.";
    if (c === "same_password") return "A nova senha precisa ser diferente da anterior.";
    if (c.indexOf("over_") === 0 || m.indexOf("rate limit") > -1) return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
    if (c === "23505") return "Esse nome de usuário já está em uso. Escolha outro.";
    if (c === "P0001" && e.message) return e.message;
    if (m.indexOf("failed to fetch") > -1 || m.indexOf("network") > -1) return "Sem conexão com o servidor. Verifique sua internet e tente de novo.";
    if (m.indexOf("jwt") > -1 || c === "PGRST301" || c === "PGRST303") return "Sua sessão expirou. Saia e entre de novo na sua conta.";
    if (c === "42501" || m.indexOf("row-level security") > -1) return "Sua conta não tem permissão para isso agora. Confira em Minha conta se o cadastro está completo. (código " + (c || "42501") + ")";
    // Erro desconhecido: mostra o código técnico para facilitar o suporte
    return "Não deu certo agora. Tente de novo em instantes." + (c || m ? " (código: " + (c || "?") + (e && e.message ? " · " + String(e.message).slice(0, 120) : "") + ")" : "");
  }
  var UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
  // Conta sem estado: usa o estado informado no cadastro (se houver) e grava no perfil
  function completarEstado(conta) {
    if (!conta || conta.estado || !conta.aceitou) return Promise.resolve(conta);
    return sb.auth.getSession().then(function (r) {
      var uf = String(((r.data.session || {}).user || {}).user_metadata && r.data.session.user.user_metadata.estado || "").toUpperCase();
      if (UFS.indexOf(uf) < 0) return conta;
      return sb.from("perfis").update({ estado: uf }).eq("id", conta.id).then(function (u) {
        if (!u.error) conta.estado = uf;
        return conta;
      });
    });
  }
  function emailValido(v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); }
  function senhaBoa(v) { return v.length >= 8 && /[a-zA-Z]/.test(v) && /\d/.test(v); }

  function aviso(el, msg, ok) {
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("ok", !!ok);
    el.hidden = !msg;
  }
  function marcar(campo, invalido) { campo.setAttribute("aria-invalid", invalido ? "true" : "false"); }
  function ocupado(botao, sim, texto) {
    if (!botao.dataset.texto) botao.dataset.texto = botao.textContent;
    botao.disabled = sim;
    botao.textContent = sim ? (texto || "Aguarde…") : botao.dataset.texto;
  }

  // ---------- Verificação contra robôs (Cloudflare Turnstile) ----------
  // Só funciona quando TURNSTILE_CHAVE_SITE estiver preenchida em lista.js
  var CAPTCHA = typeof TURNSTILE_CHAVE_SITE !== "undefined" && TURNSTILE_CHAVE_SITE ? TURNSTILE_CHAVE_SITE : "";
  var widgets = {}, carregandoTS = null;
  function carregarTurnstile() {
    if (!carregandoTS) carregandoTS = new Promise(function (ok, falha) {
      var s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true; s.onload = ok; s.onerror = falha;
      document.head.appendChild(s);
    });
    return carregandoTS;
  }
  function prepararCaptcha(id) {
    var el = $(id);
    if (!CAPTCHA || !el) return;
    el.hidden = false;
    carregarTurnstile().then(function () {
      widgets[id] = window.turnstile.render(el, { sitekey: CAPTCHA, language: "pt-br", theme: "auto", size: "flexible" });
    }, function () { el.textContent = "Não deu para carregar a verificação contra robôs. Recarregue a página. Se estiver abrindo pelo Instagram ou outro app, abra o site no Chrome ou no Safari, ou use o botão do Google."; });
  }
  function tokenCaptcha(id) {
    if (!CAPTCHA) return undefined;
    return window.turnstile && widgets[id] != null ? window.turnstile.getResponse(widgets[id]) || "" : "";
  }
  function renovarCaptcha(id) { if (CAPTCHA && window.turnstile && widgets[id] != null) window.turnstile.reset(widgets[id]); }
  var MSG_CAPTCHA = "Conclua a verificação \u201cNão sou um robô\u201d logo acima do botão e tente de novo.";
  function erroCaptcha(e) { return /captcha/i.test(String((e && e.message) || "")) ? MSG_CAPTCHA : traduzir(e); }

  // Mostrar/ocultar senha
  document.querySelectorAll(".campo-senha button").forEach(function (b) {
    b.addEventListener("click", function () {
      var input = b.parentNode.querySelector("input");
      var ver = input.type === "password";
      input.type = ver ? "text" : "password";
      b.textContent = ver ? "Ocultar" : "Mostrar";
      b.setAttribute("aria-pressed", ver ? "true" : "false");
    });
  });

  function entrarComGoogle(botao, avisoEl) {
    botao.disabled = true;
    sb.auth.signInWithOAuth({
      provider: "google",
      // "select_account": o Google sempre mostra a lista de contas, para a pessoa escolher qual usar
      options: { redirectTo: location.origin + "/entrar.html?volta=" + encodeURIComponent(destino()), queryParams: { prompt: "select_account" } }
    }).then(function (r) {
      if (r.error) { botao.disabled = false; aviso(avisoEl, traduzir(r.error)); }
    });
  }

  // ---------- Entrar (entrar.html) ----------
  var formEntrar = $("form-entrar");
  if (formEntrar) {
    var avisoEntrar = $("aviso-entrar");
    var formRecuperar = $("form-recuperar");
    var avisoRec = $("aviso-recuperar");

    // Mantém o "volta" no link de criar conta
    var criar = $("link-criar");
    if (criar && busca.get("volta")) criar.href = "cadastro.html?volta=" + encodeURIComponent(destino());

    if (erroNoLink) aviso(avisoEntrar, /expired|invalid/i.test(erroNoLink) ? "Esse link expirou ou já foi usado. Entre com seu e-mail e senha ou peça um novo link." : "Não deu para concluir pelo link. Tente entrar de novo.");

    sb.auth.getSession().then(function (r) {
      if (r.data.session) { ir(destino()); return; }
      // Link de confirmação aberto em outro navegador: o e-mail já foi confirmado
      if (veioComCodigo && !erroNoLink) aviso(avisoEntrar, "E-mail confirmado! Agora é só entrar com seu e-mail e senha.", true);
    });
    sb.auth.onAuthStateChange(function (ev, s) { if (ev === "SIGNED_IN" && s) ir(destino()); });

    $("btn-google").addEventListener("click", function () { entrarComGoogle(this, avisoEntrar); });
    prepararCaptcha("captcha-entrar");
    ligarReenvio("btn-reenviar-entrar", "captcha-entrar", "aviso-reenviar-entrar", function () { return formEntrar.email.value.trim().toLowerCase(); });

    formEntrar.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = formEntrar.email.value.trim().toLowerCase(), senha = formEntrar.senha.value;
      marcar(formEntrar.email, !emailValido(email)); marcar(formEntrar.senha, !senha);
      if (!emailValido(email)) { aviso(avisoEntrar, "Confira o e-mail: parece que falta alguma parte."); formEntrar.email.focus(); return; }
      if (!senha) { aviso(avisoEntrar, "Digite sua senha."); formEntrar.senha.focus(); return; }
      var tkE = tokenCaptcha("captcha-entrar");
      if (tkE === "") { aviso(avisoEntrar, MSG_CAPTCHA); return; }
      aviso(avisoEntrar, "");
      var botao = formEntrar.querySelector("button[type=submit]");
      ocupado(botao, true, "Entrando…");
      sb.auth.signInWithPassword({ email: email, password: senha, options: { captchaToken: tkE } }).then(function (r) {
        if (r.error) {
          renovarCaptcha("captcha-entrar"); ocupado(botao, false);
          var naoConf = r.error.code === "email_not_confirmed" || /not confirmed/i.test(r.error.message || "");
          $("entrar-nao-confirmado").hidden = !naoConf;
          aviso(avisoEntrar, naoConf ? "" : erroCaptcha(r.error));
          return;
        }
        ir(destino());
      });
    });

    $("btn-esqueci").addEventListener("click", function () {
      formEntrar.hidden = true; formRecuperar.hidden = false;
      if (widgets["captcha-recuperar"] == null) prepararCaptcha("captcha-recuperar");
      if (formEntrar.email.value) formRecuperar.email.value = formEntrar.email.value;
      formRecuperar.email.focus();
    });
    $("btn-voltar-entrar").addEventListener("click", function () {
      formRecuperar.hidden = true; formEntrar.hidden = false; formEntrar.email.focus();
    });
    // Link "Esqueci minha senha" de outras páginas (ex.: Abanô Care) abre direto a recuperação
    if (busca.get("esqueci") === "1") $("btn-esqueci").click();
    formRecuperar.addEventListener("submit", function (e) {
      e.preventDefault();
      var email = formRecuperar.email.value.trim().toLowerCase();
      marcar(formRecuperar.email, !emailValido(email));
      if (!emailValido(email)) { aviso(avisoRec, "Confira o e-mail: parece que falta alguma parte."); return; }
      var tkR = tokenCaptcha("captcha-recuperar");
      if (tkR === "") { aviso(avisoRec, MSG_CAPTCHA); return; }
      var botao = formRecuperar.querySelector("button[type=submit]");
      ocupado(botao, true, "Enviando…");
      sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/nova-senha.html", captchaToken: tkR }).then(function (r) {
        ocupado(botao, false);
        renovarCaptcha("captcha-recuperar");
        if (r.error) { aviso(avisoRec, erroCaptcha(r.error)); return; }
        // Mesma resposta exista ou não a conta, para não revelar quem tem cadastro
        aviso(avisoRec, "Se houver uma conta com " + email + ", você vai receber um link para criar uma nova senha. Confira também o spam.", true);
      });
    });
  }

  // ---------- Reenviar o e-mail de confirmação do cadastro ----------
  function ligarReenvio(botaoId, captchaId, avisoId, pegarEmail) {
    var b = $(botaoId), av = $(avisoId);
    if (!b) return;
    b.addEventListener("click", function () {
      var email = pegarEmail();
      if (!emailValido(email)) { aviso(av, "Digite o seu e-mail no campo acima."); return; }
      var tk = tokenCaptcha(captchaId);
      if (tk === "") { aviso(av, MSG_CAPTCHA); return; }
      ocupado(b, true, "Enviando…");
      sb.auth.resend({ type: "signup", email: email, options: { emailRedirectTo: location.origin + "/entrar.html?volta=" + encodeURIComponent(destino()), captchaToken: tk } }).then(function (r) {
        renovarCaptcha(captchaId);
        if (r.error) { ocupado(b, false); aviso(av, erroCaptcha(r.error)); return; }
        aviso(av, "Pronto! Enviamos de novo para " + email + ". Pode levar alguns minutos: confira também o Spam e a aba Promoções.", true);
        // Espera um minuto antes de liberar outro reenvio
        var falta = 60;
        b.textContent = "Reenviar de novo em " + falta + "s";
        var t = setInterval(function () {
          falta--;
          if (falta <= 0) { clearInterval(t); ocupado(b, false); return; }
          b.textContent = "Reenviar de novo em " + falta + "s";
        }, 1000);
      });
    });
  }

  // ---------- Criar conta (cadastro.html) ----------
  var formCriar = $("form-criar");
  if (formCriar) {
    var avisoCriar = $("aviso-criar");
    var linkEntrar = $("link-entrar");
    if (linkEntrar && busca.get("volta")) linkEntrar.href = "entrar.html?volta=" + encodeURIComponent(destino());

    sb.auth.getSession().then(function (r) { if (r.data.session) $("ja-conectado").hidden = false; });

    $("btn-google").addEventListener("click", function () {
      try {
        sessionStorage.setItem("abano-novidades", formCriar.novidades.checked ? "1" : "0");
        if (formCriar.estado.value) sessionStorage.setItem("abano-estado", formCriar.estado.value);
      } catch (err) {}
      entrarComGoogle(this, avisoCriar);
    });
    prepararCaptcha("captcha-criar");

    formCriar.addEventListener("submit", function (e) {
      e.preventDefault();
      if (formCriar["campo-robo"].value) return;
      var nome = formCriar.nome.value.trim().replace(/\s+/g, " ");
      var email = formCriar.email.value.trim().toLowerCase();
      var senha = formCriar.senha.value;
      var estado = formCriar.estado.value;
      var erros = [];
      marcar(formCriar.nome, nome.length < 2); if (nome.length < 2) erros.push([formCriar.nome, "Digite seu nome (pelo menos 2 letras)."]);
      marcar(formCriar.email, !emailValido(email)); if (!emailValido(email)) erros.push([formCriar.email, "Confira o e-mail: parece que falta alguma parte."]);
      marcar(formCriar.senha, !senhaBoa(senha)); if (!senhaBoa(senha)) erros.push([formCriar.senha, "A senha precisa ter pelo menos 8 caracteres, com letras e números."]);
      marcar(formCriar.estado, UFS.indexOf(estado) < 0); if (UFS.indexOf(estado) < 0) erros.push([formCriar.estado, "Escolha o estado onde você mora."]);
      if (!formCriar.aceite.checked) erros.push([formCriar.aceite, "Para criar a conta, marque que leu a Política de privacidade e tem 18 anos ou mais."]);
      if (erros.length) { aviso(avisoCriar, erros[0][1]); erros[0][0].focus(); return; }
      var tkC = tokenCaptcha("captcha-criar");
      if (tkC === "") { aviso(avisoCriar, MSG_CAPTCHA); return; }
      aviso(avisoCriar, "");

      var botao = formCriar.querySelector("button[type=submit]");
      ocupado(botao, true, "Criando sua conta…");
      sb.auth.signUp({
        email: email,
        password: senha,
        options: {
          emailRedirectTo: location.origin + "/entrar.html?volta=" + encodeURIComponent(destino()),
          captchaToken: tkC,
          data: { nome: nome, estado: estado, versao_politica: VERSAO_POLITICA, maior_de_idade: true, novidades: formCriar.novidades.checked }
        }
      }).then(function (r) {
        if (r.error) { renovarCaptcha("captcha-criar"); ocupado(botao, false); aviso(avisoCriar, erroCaptcha(r.error)); return; }
        if (window.abanoMeta) window.abanoMeta("track", "CompleteRegistration");
        if (r.data.session) { ir(destino()); return; }
        // Precisa confirmar o e-mail (a mesma tela aparece se o e-mail já tinha conta)
        formCriar.hidden = true;
        $("criar-confirme-email").textContent = email;
        var ok = $("criar-ok");
        ok.hidden = false;
        ok.focus();
        prepararCaptcha("captcha-reenviar");
        ligarReenvio("btn-reenviar", "captcha-reenviar", "aviso-reenviar", function () { return email; });
      });
    });
  }

  // ---------- Nova senha (nova-senha.html) ----------
  var formSenha = $("form-nova-senha");
  if (formSenha) {
    var avisoSenha = $("aviso-senha");
    var pronto = false;
    function liberar() { pronto = true; formSenha.hidden = false; $("senha-carregando").hidden = true; formSenha.senha.focus(); }
    sb.auth.onAuthStateChange(function (ev, s) { if ((ev === "PASSWORD_RECOVERY" || ev === "SIGNED_IN") && s && !pronto) liberar(); });
    sb.auth.getSession().then(function (r) {
      if (r.data.session) { liberar(); return; }
      $("senha-carregando").hidden = true;
      aviso(avisoSenha, erroNoLink
        ? "Esse link expirou ou já foi usado. Peça um novo na página Entrar."
        : "Abra o link do e-mail no mesmo navegador em que você pediu a nova senha, ou peça um novo link na página Entrar.");
      $("senha-pedir-novo").hidden = false;
    });
    formSenha.addEventListener("submit", function (e) {
      e.preventDefault();
      var s1 = formSenha.senha.value, s2 = formSenha.senha2.value;
      marcar(formSenha.senha, !senhaBoa(s1)); marcar(formSenha.senha2, s1 !== s2);
      if (!senhaBoa(s1)) { aviso(avisoSenha, "A senha precisa ter pelo menos 8 caracteres, com letras e números."); formSenha.senha.focus(); return; }
      if (s1 !== s2) { aviso(avisoSenha, "As duas senhas não são iguais."); formSenha.senha2.focus(); return; }
      var botao = formSenha.querySelector("button[type=submit]");
      ocupado(botao, true, "Salvando…");
      sb.auth.updateUser({ password: s1 }).then(function (r) {
        if (r.error) { ocupado(botao, false); aviso(avisoSenha, traduzir(r.error)); return; }
        formSenha.hidden = true;
        aviso(avisoSenha, "Senha alterada! Você já está conectado.", true);
        $("senha-ir-conta").hidden = false;
      });
    });
  }

  // ---------- Fotos: reduz, tira dados de localização e envia ----------
  // Foto em branco = nenhum ponto pintado (tudo transparente)
  function fotoVazia(c) {
    var m = document.createElement("canvas"); m.width = m.height = 24;
    var x = m.getContext("2d"); x.drawImage(c, 0, 0, 24, 24);
    var p = x.getImageData(0, 0, 24, 24).data;
    for (var i = 3; i < p.length; i += 4) if (p[i]) return false;
    return true;
  }
  function prepararFoto(arquivo) {
    return new Promise(function (ok, falha) {
      if (!arquivo || !/^image\/(jpeg|png|webp|heic|heif)$/i.test(arquivo.type)) { falha(new Error("Escolha uma foto em JPG, PNG ou WebP.")); return; }
      if (arquivo.size > 20 * 1024 * 1024) { falha(new Error("Essa foto é muito grande. Escolha uma de até 20 MB.")); return; }
      var img = new Image();
      var url = URL.createObjectURL(arquivo);
      img.onload = function () {
        var max = 1280, w = img.naturalWidth, h = img.naturalHeight;
        var escala = Math.min(1, max / Math.max(w, h));
        var semFoto = "Seu aparelho não conseguiu preparar essa foto. Feche outros aplicativos e tente de novo, ou escolha outra foto.";
        function desenhar(fonte) {
          var c = document.createElement("canvas");
          c.width = Math.round(w * escala); c.height = Math.round(h * escala);
          var x = c.getContext("2d");
          if (!x) return null;
          x.drawImage(fonte, 0, 0, c.width, c.height);   // redesenhar descarta EXIF/GPS
          return fotoVazia(c) ? null : c;
        }
        // Com pouca memória, alguns celulares devolvem a foto em branco sem dar erro: confere e tenta de outro jeito
        function tentar(preparo) { return function (c) { return c || preparo().then(desenhar).catch(function () { return null; }); }; }
        Promise.resolve().then(function () { return desenhar(img); }).catch(function () { return null; })
          .then(tentar(function () { return img.decode().then(function () { return img; }); }))
          .then(tentar(function () { return createImageBitmap(arquivo); }))
          .then(function (c) {
            URL.revokeObjectURL(url);
            if (!c) { falha(new Error(semFoto)); return; }
            c.toBlob(function (b) {
              if (b && b.type === "image/webp") { ok(b); return; }
              c.toBlob(function (j) { j ? ok(j) : falha(new Error(semFoto)); }, "image/jpeg", 0.85);
            }, "image/webp", 0.85);
          }).catch(function () { falha(new Error(semFoto)); });
      };
      img.onerror = function () { URL.revokeObjectURL(url); falha(new Error("Não deu para ler essa foto. Tente outra em JPG ou PNG.")); };
      img.src = url;
    });
  }
  // ---------- Enquadrar a foto antes de enviar (arrastar, zoom e girar) ----------
  // Devolve um arquivo quadrado já recortado, ou null se a pessoa cancelar.
  function enquadrar(arquivo, opcoes) {
    opcoes = opcoes || {};
    return new Promise(function (resolver, falhar) {
      if (!arquivo || !/^image\//i.test(arquivo.type)) { falhar(new Error("Escolha uma foto em JPG, PNG ou WebP.")); return; }
      var url = URL.createObjectURL(arquivo), img = new Image();
      img.onerror = function () { URL.revokeObjectURL(url); falhar(new Error("Não deu para abrir essa foto. Tente outra em JPG ou PNG.")); };
      img.onload = function () {
        URL.revokeObjectURL(url);
        // A foto vira um canvas (assim dá para girar sem perder qualidade)
        var fonte = document.createElement("canvas");
        var lado = Math.min(2400, Math.max(img.naturalWidth, img.naturalHeight)), esc0 = lado / Math.max(img.naturalWidth, img.naturalHeight);
        fonte.width = Math.round(img.naturalWidth * esc0); fonte.height = Math.round(img.naturalHeight * esc0);
        fonte.getContext("2d").drawImage(img, 0, 0, fonte.width, fonte.height);

        var d = document.createElement("dialog");
        d.className = "enq" + (opcoes.redondo ? " redondo" : "");
        d.setAttribute("aria-label", "Ajustar a foto");
        d.innerHTML = '<div class="enq-caixa"><h2>Ajustar a foto</h2><p class="enq-dica">Arraste para posicionar e use o zoom para enquadrar.</p>' +
          '<div class="enq-palco" tabindex="0" aria-label="Área da foto: arraste ou use as setas do teclado"><canvas class="enq-img"></canvas><span class="enq-mascara" aria-hidden="true"></span></div>' +
          '<div class="enq-controles"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.3-4.3M8.5 11h5"/></svg>' +
          '<input type="range" class="enq-zoom" min="1" max="4" step="0.01" value="1" aria-label="Zoom">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6"/><path d="m20 20-4.3-4.3M8.5 11h5M11 8.5v5"/></svg>' +
          '<button type="button" class="enq-girar" aria-label="Girar a foto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg></button></div>' +
          '<div class="enq-botoes"><button type="button" class="btn btn-sec enq-cancelar">Cancelar</button><button type="button" class="btn enq-usar">Usar foto</button></div></div>';
        document.body.appendChild(d);
        var palco = d.querySelector(".enq-palco"), tela = d.querySelector(".enq-img"), zoomEl = d.querySelector(".enq-zoom");
        var ctx = tela.getContext("2d");
        var S = 0, base = 1, z = 1, x = 0, y = 0;

        function medir() {
          var antes = S;
          S = palco.clientWidth || 300;
          if (antes && antes !== S) { x *= S / antes; y *= S / antes; }
          var dpr = Math.min(2, window.devicePixelRatio || 1);
          tela.width = Math.round(S * dpr); tela.height = Math.round(S * dpr);
          base = Math.max(S / fonte.width, S / fonte.height);
        }
        function prender() {
          var W = fonte.width * base * z, H = fonte.height * base * z;
          x = Math.min(0, Math.max(S - W, x));
          y = Math.min(0, Math.max(S - H, y));
        }
        function desenhar() {
          prender();
          var k = tela.width / S;
          ctx.clearRect(0, 0, tela.width, tela.height);
          ctx.drawImage(fonte, x * k, y * k, fonte.width * base * z * k, fonte.height * base * z * k);
        }
        function centralizar() {
          z = 1; zoomEl.value = 1;
          x = (S - fonte.width * base) / 2; y = (S - fonte.height * base) / 2;
          desenhar();
        }
        // Zoom mantendo fixo o ponto que está sob o dedo ou no centro
        function zoomPara(nz, cx, cy) {
          nz = Math.min(4, Math.max(1, nz));
          if (cx == null) { cx = S / 2; cy = S / 2; }
          x = cx - (cx - x) * (nz / z); y = cy - (cy - y) * (nz / z);
          z = nz; zoomEl.value = z;
          desenhar();
        }
        var dedos = new Map(), ultimo = null, distInicial = 0, zInicial = 1;
        palco.addEventListener("pointerdown", function (e) {
          palco.setPointerCapture(e.pointerId);
          dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (dedos.size === 2) { var p = Array.from(dedos.values()); distInicial = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); zInicial = z; }
          ultimo = { x: e.clientX, y: e.clientY };
        });
        palco.addEventListener("pointermove", function (e) {
          if (!dedos.has(e.pointerId)) return;
          dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
          if (dedos.size === 2) {
            var p = Array.from(dedos.values()), r = palco.getBoundingClientRect();
            var dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
            if (distInicial) zoomPara(zInicial * dist / distInicial, (p[0].x + p[1].x) / 2 - r.left, (p[0].y + p[1].y) / 2 - r.top);
            return;
          }
          if (ultimo) { x += e.clientX - ultimo.x; y += e.clientY - ultimo.y; desenhar(); }
          ultimo = { x: e.clientX, y: e.clientY };
        });
        function soltar(e) { dedos.delete(e.pointerId); ultimo = dedos.size === 1 ? Array.from(dedos.values())[0] : null; if (dedos.size < 2) distInicial = 0; }
        palco.addEventListener("pointerup", soltar);
        palco.addEventListener("pointercancel", soltar);
        palco.addEventListener("wheel", function (e) {
          e.preventDefault();
          var r = palco.getBoundingClientRect();
          zoomPara(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left, e.clientY - r.top);
        }, { passive: false });
        palco.addEventListener("keydown", function (e) {
          var passo = { ArrowLeft: [10, 0], ArrowRight: [-10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] }[e.key];
          if (passo) { e.preventDefault(); x += passo[0]; y += passo[1]; desenhar(); }
          if (e.key === "+" || e.key === "=") zoomPara(z * 1.1);
          if (e.key === "-") zoomPara(z / 1.1);
        });
        zoomEl.addEventListener("input", function () { zoomPara(Number(zoomEl.value)); });
        d.querySelector(".enq-girar").addEventListener("click", function () {
          var g = document.createElement("canvas");
          g.width = fonte.height; g.height = fonte.width;
          var gc = g.getContext("2d");
          gc.translate(g.width, 0); gc.rotate(Math.PI / 2); gc.drawImage(fonte, 0, 0);
          fonte = g; base = Math.max(S / fonte.width, S / fonte.height); centralizar();
        });
        function fechar(resultado) {
          d.close(); d.remove();
          document.documentElement.classList.remove("sem-rolar");
          resolver(resultado);
        }
        d.querySelector(".enq-cancelar").addEventListener("click", function () { fechar(null); });
        d.addEventListener("cancel", function (e) { e.preventDefault(); fechar(null); });
        d.querySelector(".enq-usar").addEventListener("click", function () {
          var botao = this; botao.disabled = true; botao.textContent = "Preparando…";
          var saida = document.createElement("canvas"), T = 1000;
          saida.width = T; saida.height = T;
          var esc = base * z, sx = -x / esc, sy = -y / esc, sl = S / esc;
          var sc = saida.getContext("2d");
          sc.fillStyle = "#fff"; sc.fillRect(0, 0, T, T);
          sc.drawImage(fonte, sx, sy, sl, sl, 0, 0, T, T);
          saida.toBlob(function (b) {
            if (!b) { botao.disabled = false; botao.textContent = "Usar foto"; return; }
            fechar(new File([b], "foto.jpg", { type: "image/jpeg" }));
          }, "image/jpeg", 0.9);
        });
        d.showModal();
        document.documentElement.classList.add("sem-rolar");
        medir(); centralizar(); palco.focus();
        // Se a tela girar ou mudar de tamanho, a foto acompanha
        function aoRedimensionar() { if (d.open) { medir(); desenhar(); } }
        window.addEventListener("resize", aoRedimensionar);
        d.addEventListener("close", function () { window.removeEventListener("resize", aoRedimensionar); });
      };
      img.src = url;
    });
  }

  function enviarFoto(uid, prefixo, arquivo) {
    return prepararFoto(arquivo).then(function (blob) {
      var ext = blob.type === "image/webp" ? "webp" : "jpg";
      var caminho = uid + "/" + prefixo + "-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + "." + ext;
      return sb.storage.from("fotos").upload(caminho, blob, { contentType: blob.type, cacheControl: "31536000", upsert: false })
        .then(function (r) {
          if (r.error) throw new Error("Não deu para enviar a foto. Tente de novo.");
          return PASTA_FOTOS + caminho;
        });
    });
  }
  function apagarFoto(url) {
    if (!url || url.indexOf(PASTA_FOTOS) !== 0) return Promise.resolve();
    return sb.storage.from("fotos").remove([url.slice(PASTA_FOTOS.length)]).then(function () {}, function () {});
  }

  // ---------- Minha conta (conta.html) ----------
  var painel = $("conta-painel");
  if (painel) {
    var conta = null, pets = [];
    var avisoPerfil = $("aviso-perfil");

    sb.auth.getSession().then(function (r) {
      if (!r.data.session) { ir("/entrar.html?volta=" + encodeURIComponent("/conta.html")); return; }
      carregar();
    });
    sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT") ir("/entrar.html"); });

    function carregar() {
      sb.rpc("eh_admin").then(function (a) {
        var ehAdmin = !a.error && a.data === true;
        try { if (ehAdmin) localStorage.setItem("abano-admin", "1"); else localStorage.removeItem("abano-admin"); } catch (e) {}
        if ($("conta-admin")) $("conta-admin").hidden = !ehAdmin;
      });
      sb.rpc("minhas_advertencias").then(function (a) {
        var l = !a.error && Array.isArray(a.data) ? a.data : [];
        if (!l.length || !$("avisos-moderacao")) return;
        $("avisos-mod-lista").innerHTML = l.map(function (x) {
          var li = document.createElement("li"); li.textContent = x.mensagem;
          var sm = document.createElement("small"); sm.textContent = new Date(x.criado_em).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
          li.appendChild(sm); return li.outerHTML;
        }).join("");
        $("avisos-moderacao").hidden = false;
        if (location.hash === "#avisos-moderacao") setTimeout(function () { $("avisos-moderacao").scrollIntoView({ block: "start" }); }, 300);
      });
      sb.rpc("minha_conta").then(function (r) {
        $("conta-carregando").hidden = true;
        if (r.error) { aviso($("aviso-geral"), traduzir(r.error)); return; }
        return completarEstado(r.data).then(function (c) {
        conta = c;
        if (!conta.aceitou || !conta.estado) { mostrarAceite(); return; }
        $("conta-aceite").hidden = true;
        painel.hidden = false;
        preencherPerfil();
        carregarPets();
        carregarRotina();
        // ONG ou protetor aprovado: o botão vira atalho para os pedidos de adoção
        sb.rpc("minha_organizacao").then(function (o) {
          var l = $("link-ong");
          if (!l || o.error || !o.data) return;
          if (o.data.status === "aprovada") { l.textContent = "Painel da ONG e pedidos de adoção"; l.href = "ong.html#pedidos"; l.className = "btn"; }
          else l.textContent = "Painel da ONG ou protetor";
        });
        // Pet Influencer: mostra a situação do cadastro, se houver
        sb.from("influenciadores").select("vitrine,pausado,retirado,embaixador").eq("perfil", conta.id).maybeSingle().then(function (r) {
          var st = $("inf-status"), l = $("link-inf");
          if (!st || !l || r.error || !r.data) return;
          var d = r.data;
          st.textContent = d.retirado ? "Seu perfil de Pet Influencer foi retirado da vitrine pela equipe Abanô. Fale com a gente se tiver dúvidas."
            : d.pausado ? "Seu perfil de Pet Influencer está pausado e não aparece na vitrine."
            : d.vitrine ? (d.embaixador ? "Você é Embaixador Abanô! Seu perfil aparece na vitrine." : "Seu perfil aparece na vitrine de Pet Influencers.")
            : "Seu cadastro de Pet Influencer está salvo, mas você escolheu não aparecer na vitrine.";
          l.textContent = "Editar meu perfil de influencer"; l.className = "btn";
        });
        if (busca.get("bemvindo") || veioComCodigo) $("conta-boasvindas").hidden = false;
        });
      });
    }

    // Primeira vez (principalmente quem entrou pelo Google): aceite da política
    function mostrarAceite() {
      var f = $("form-aceite");
      var precisaAceite = !conta.aceitou;
      $("conta-aceite").hidden = false;
      $("aceite-nome").textContent = (conta.nome || "").split(" ")[0];
      $("aceite-termos").hidden = !precisaAceite;
      if (!precisaAceite) {
        $("aceite-titulo").textContent = "Em qual estado você mora?";
        $("aceite-sub").textContent = "Agora pedimos o estado de todos os tutores, para mostrar quem está perto de você e planejar encontros na sua região.";
      }
      try {
        if (sessionStorage.getItem("abano-novidades") === "1") f.novidades.checked = true;
        var ufGuardada = sessionStorage.getItem("abano-estado");
        if (ufGuardada && UFS.indexOf(ufGuardada) > -1) f.estado.value = ufGuardada;
      } catch (err) {}
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var uf = f.estado.value;
        marcar(f.estado, UFS.indexOf(uf) < 0);
        if (UFS.indexOf(uf) < 0) { aviso($("aviso-aceite"), "Escolha o estado onde você mora."); f.estado.focus(); return; }
        if (precisaAceite && !f.aceite.checked) { aviso($("aviso-aceite"), "Para usar a conta, marque que leu a Política de privacidade e tem 18 anos ou mais."); f.aceite.focus(); return; }
        var botao = f.querySelector("button[type=submit]");
        ocupado(botao, true, "Salvando…");
        var passo = precisaAceite ? sb.rpc("aceitar_politica", { p_versao: VERSAO_POLITICA, p_novidades: f.novidades.checked }) : Promise.resolve({});
        passo.then(function (r) {
          if (r.error) return r;
          return sb.from("perfis").update({ estado: uf }).eq("id", conta.id);
        }).then(function (r) {
          ocupado(botao, false);
          if (r.error) { aviso($("aviso-aceite"), traduzir(r.error)); return; }
          try { sessionStorage.removeItem("abano-estado"); } catch (err) {}
          try { sessionStorage.removeItem("abano-novidades"); } catch (err) {}
          if (busca.get("volta")) { ir(destino()); return; }
          busca.set("bemvindo", "1");
          carregar();
        });
      });
    }

    // Perfil
    var fp = $("form-perfil");
    function avatar(el, url, nome) {
      el.textContent = "";
      if (url) { var i = new Image(); i.src = url; i.alt = ""; el.appendChild(i); }
      else el.textContent = (nome || "?").trim().charAt(0).toUpperCase();
      if (el.id === "conta-avatar") {
        $("tirar-foto-perfil").hidden = !url;
        // A foto grande do cartão "Foto do perfil" acompanha a do topo
        if ($("perfil-foto")) avatar($("perfil-foto"), url, nome);
      }
    }
    function preencherPerfil() {
      $("conta-nome").textContent = conta.nome;
      $("conta-usuario").textContent = "@" + conta.usuario;
      $("conta-email").textContent = conta.email;
      avatar($("conta-avatar"), conta.foto_url, conta.nome);
      fp.nome.value = conta.nome || "";
      fp.usuario.value = conta.usuario || "";
      fp.bio.value = conta.bio || "";
      fp.cidade.value = conta.cidade || "";
      fp.estado.value = conta.estado || "";
      if (fp.instagram) fp.instagram.value = conta.instagram ? "@" + conta.instagram : "";
      contar(fp.bio, $("bio-conta"), 300);
      $("pref-novidades").checked = !!conta.novidades;
      $("bloco-senha").hidden = conta.provedor !== "email";
    }
    function contar(campo, el, max) { el.textContent = campo.value.length + " de " + max; }
    fp.bio.addEventListener("input", function () { contar(fp.bio, $("bio-conta"), 300); });
    if ($("form-pet")) $("form-pet").personalidade.addEventListener("input", function () { contar(this, $("perso-conta"), 60); });
    // @ único, como no Instagram: confere enquanto a pessoa digita
    var ajudaUsuario = $("p-usuario-ajuda"), textoAjudaUsuario = ajudaUsuario.textContent, timerUsuario = 0, situacaoUsuario = "ok";
    function mostrarSituacaoUsuario(u, sit) {
      situacaoUsuario = sit;
      var msg = sit === "em_uso" ? "@" + u + " já está em uso. Escolha outro."
        : sit === "reservado" ? "@" + u + " é reservado. Escolha outro."
        : sit === "ok" && u !== conta.usuario ? "@" + u + " está disponível." : textoAjudaUsuario;
      ajudaUsuario.textContent = msg;
      ajudaUsuario.className = "ajuda" + (sit === "em_uso" || sit === "reservado" ? " ajuda-erro" : sit === "ok" && u !== conta.usuario ? " ajuda-ok" : "");
      marcar(fp.usuario, sit === "em_uso" || sit === "reservado");
    }
    fp.usuario.addEventListener("input", function () {
      var limpo = fp.usuario.value.toLowerCase().replace(/[^a-z0-9_]/g, "");
      if (limpo !== fp.usuario.value) fp.usuario.value = limpo;
      clearTimeout(timerUsuario);
      if (limpo === conta.usuario || !/^[a-z0-9][a-z0-9_]{2,29}$/.test(limpo)) { mostrarSituacaoUsuario(limpo, "ok"); return; }
      timerUsuario = setTimeout(function () {
        sb.rpc("usuario_disponivel", { p_usuario: limpo }).then(function (r) {
          if (fp.usuario.value !== limpo) return;
          if (!r.error) { mostrarSituacaoUsuario(limpo, r.data); return; }
          // Antes de rodar o SQL novo: confere direto na lista de perfis
          sb.from("perfis").select("id").eq("usuario", limpo).neq("id", conta.id).limit(1).then(function (q) {
            if (fp.usuario.value === limpo) mostrarSituacaoUsuario(limpo, q.data && q.data.length ? "em_uso" : "ok");
          });
        });
      }, 350);
    });

    $("foto-perfil").addEventListener("change", function () {
      var arq = this.files[0], input = this;
      if (!arq) return;
      var antiga = conta.foto_url;
      enquadrar(arq, { redondo: true }).then(function (cortada) {
        if (!cortada) { input.value = ""; return null; }
        aviso(avisoPerfil, "Enviando foto…", true);
        return enviarFoto(conta.id, "perfil", cortada);
      }).then(function (url) {
        if (!url) return;
        return sb.from("perfis").update({ foto_url: url }).eq("id", conta.id).then(function (r) {
          if (r.error) throw r.error;
          conta.foto_url = url;
          avatar($("conta-avatar"), url, conta.nome);
          aviso(avisoPerfil, "Foto atualizada.", true);
          return apagarFoto(antiga);
        });
      }).catch(function (err) { aviso(avisoPerfil, err.code ? traduzir(err) : err.message); })
        .then(function () { input.value = ""; });
    });
    $("tirar-foto-perfil").addEventListener("click", function () {
      if (!conta.foto_url) return;
      var antiga = conta.foto_url;
      sb.from("perfis").update({ foto_url: null }).eq("id", conta.id).then(function (r) {
        if (r.error) { aviso(avisoPerfil, traduzir(r.error)); return; }
        conta.foto_url = null; avatar($("conta-avatar"), null, conta.nome); apagarFoto(antiga);
        aviso(avisoPerfil, "Foto removida.", true);
      });
    });

    fp.addEventListener("submit", function (e) {
      e.preventDefault();
      var dados = {
        nome: fp.nome.value.trim().replace(/\s+/g, " "),
        usuario: fp.usuario.value.trim().toLowerCase(),
        bio: fp.bio.value.trim() || null,
        cidade: fp.cidade.value.trim() || null,
        estado: fp.estado.value || null
      };
      if (fp.instagram) {
        var ig = fp.instagram.value.trim().replace(/^@+/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "");
        if (ig && !/^[A-Za-z0-9._]{1,30}$/.test(ig)) { marcar(fp.instagram, true); aviso(avisoPerfil, "Confira o Instagram: só letras, números, ponto e _ (até 30)."); fp.instagram.focus(); return; }
        marcar(fp.instagram, false);
        if (ig || conta.instagram) dados.instagram = ig || null;
      }
      marcar(fp.nome, dados.nome.length < 2); marcar(fp.usuario, !/^[a-z0-9][a-z0-9_]{2,29}$/.test(dados.usuario));
      if (dados.nome.length < 2) { aviso(avisoPerfil, "O nome precisa ter pelo menos 2 letras."); fp.nome.focus(); return; }
      marcar(fp.estado, !dados.estado);
      if (!dados.estado) { aviso(avisoPerfil, "Escolha o estado onde você mora."); fp.estado.focus(); return; }
      if (!/^[a-z0-9][a-z0-9_]{2,29}$/.test(dados.usuario)) { aviso(avisoPerfil, "O nome de usuário precisa ter de 3 a 30 caracteres: letras minúsculas, números ou _."); fp.usuario.focus(); return; }
      if (dados.usuario !== conta.usuario && (situacaoUsuario === "em_uso" || situacaoUsuario === "reservado")) { marcar(fp.usuario, true); aviso(avisoPerfil, situacaoUsuario === "em_uso" ? "Esse nome de usuário já está em uso. Escolha outro." : "Esse nome de usuário é reservado. Escolha outro."); fp.usuario.focus(); return; }
      var botao = fp.querySelector("button[type=submit]");
      ocupado(botao, true, "Salvando…");
      sb.from("perfis").update(dados).eq("id", conta.id).then(function (r) {
        ocupado(botao, false);
        if (r.error) { aviso(avisoPerfil, traduzir(r.error)); return; }
        Object.keys(dados).forEach(function (k) { conta[k] = dados[k]; });
        $("conta-nome").textContent = conta.nome;
        $("conta-usuario").textContent = "@" + conta.usuario;
        mostrarSituacaoUsuario(conta.usuario, "ok");
        aviso(avisoPerfil, "Perfil salvo.", true);
      });
    });

    // Pets
    var ESPECIES = { cachorro: "Cachorro", gato: "Gato", ave: "Ave", pequeno_mamifero: "Pequeno mamífero", reptil: "Réptil", peixe: "Peixe", outro: "Outro" };
    var SEXOS = { macho: "Macho", femea: "Fêmea" };
    var dialogo = $("dialogo-pet"), fpet = $("form-pet"), avisoPet = $("aviso-pet");
    var editando = null, fotoNova = null;

    // Doação de sangue: só para cães e gatos
    var GOTA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8s6.6 7 6.6 11.7a6.6 6.6 0 0 1-13.2 0C5.4 9.8 12 2.8 12 2.8z" fill="currentColor"/><path d="M12 10.6v6.2M8.9 13.7h6.2" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>';
    var TIPOS = {
      cachorro: [["", "Não sei"], ["dea1_positivo", "DEA 1 positivo"], ["dea1_negativo", "DEA 1 negativo"]],
      gato: [["", "Não sei"], ["a", "Tipo A"], ["b", "Tipo B"], ["ab", "Tipo AB"]]
    };
    var REQUISITOS = {
      cachorro: "Em geral, cães doadores têm de 1 a 8 anos, pesam mais de 25 kg, são saudáveis e estão com vacinas e vermífugo em dia. Quem confirma se o seu cão pode doar é o veterinário.",
      gato: "Em geral, gatos doadores têm de 1 a 8 anos, pesam mais de 4 kg, são saudáveis, vacinados e vivem dentro de casa. Quem confirma se o seu gato pode doar é o veterinário."
    };
    function doadorEscolhido() { var r = fpet.querySelector('input[name="doador"]:checked'); return r ? r.value : ""; }
    function atualizarDoacao(tipoAtual) {
      var esp = fpet.especie.value, pode = !!TIPOS[esp];
      $("pet-doacao").hidden = !pode;
      if (!pode) return;
      var sel = fpet.tipo_sanguineo, antes = tipoAtual !== undefined ? tipoAtual : sel.value;
      sel.innerHTML = TIPOS[esp].map(function (t) { return '<option value="' + t[0] + '">' + t[1] + "</option>"; }).join("");
      sel.value = TIPOS[esp].some(function (t) { return t[0] === antes; }) ? antes : "";
      $("pet-doacao-req").textContent = REQUISITOS[esp];
      $("pet-doacao-extra").hidden = !doadorEscolhido();
    }
    function atualizarEspecieNome() {
      var outro = fpet.especie.value === "outro";
      $("bloco-especie-nome").hidden = !outro; fpet.especie_nome.required = outro;
    }
    fpet.especie.addEventListener("change", function () { atualizarDoacao(); atualizarEspecieNome(); if (fpet.especie.value === "outro") fpet.especie_nome.focus(); });
    fpet.querySelectorAll('input[name="doador"]').forEach(function (r) { r.addEventListener("change", function () { atualizarDoacao(); }); });
    function seloDoador(p) {
      if (!p.doador_sangue) return null;
      var s = document.createElement("span");
      s.className = "selo-doador" + (p.doador_sangue === "quer_ser" ? " quer" : "");
      s.innerHTML = GOTA + (p.doador_sangue === "doador" ? "Doador de sangue" : "Quer ser doador");
      return s;
    }

    function carregarPets() {
      sb.from("pets").select("*").eq("dono", conta.id).order("criado_em").then(function (r) {
        if (r.error) { aviso($("aviso-pets"), traduzir(r.error)); return; }
        pets = r.data || [];
        desenharPets();
        desenharRotina();
        // Aniversário (vem da caderneta de cada pet)
        if (pets.length) sb.from("pet_ficha").select("pet,nascimento").in("pet", pets.map(function (p) { return p.id; })).then(function (f) {
          if (f.error) return;
          niverPets = {}; (f.data || []).forEach(function (x) { if (x.nascimento) niverPets[x.pet] = x.nascimento; });
          desenharPets();
        });
      });
    }
    var niverPets = {};
    var MESES_N = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
    function dataNiver(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ""); return m ? Number(m[3]) + " de " + MESES_N[Number(m[2]) - 1] : ""; }
    function svg(d, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : "") + ' viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>"; }
    var ICO = {
      lapis: '<path d="M15.5 4.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/><path d="m13.5 6.5 3 3"/>',
      cad: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M12 12.5v5M9.5 15h5"/>',
      lixo: '<path d="M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13.5h9l1-13.5M10 10.5v6M14 10.5v6"/>',
      bolo: '<path d="M4 20.5h16M5 20.5v-6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v6M5 16c1.2 1 2.3 1 3.5 0s2.3-1 3.5 0 2.3 1 3.5 0 2.3-1 3.5 0M8 12.5v-3M12 12.5v-3M16 12.5v-3"/><path d="M8 7.2c-.6-.5-.6-1.4 0-2.2.6.8.6 1.7 0 2.2zM12 7.2c-.6-.5-.6-1.4 0-2.2.6.8.6 1.7 0 2.2zM16 7.2c-.6-.5-.6-1.4 0-2.2.6.8.6 1.7 0 2.2z"/>',
      cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17h.01M12 17h.01"/>',
      calOk: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="m9 15 2 2 4-4"/>',
      carrinho: '<path d="M3 4h2l2.2 11h10.6L20 7.5H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
      etiqueta: '<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.5"/>',
      coracao: '<path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/>',
      estrela: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z"/>'
    };
    // "3 anos", "1 ano e 4 meses", "5 meses"
    function idadeDe(iso) {
      var n = new Date(iso + "T12:00:00"), h = new Date();
      var meses = (h.getFullYear() - n.getFullYear()) * 12 + (h.getMonth() - n.getMonth()) - (h.getDate() < n.getDate() ? 1 : 0);
      if (meses < 1) return "Recém-nascido";
      var a = Math.floor(meses / 12), m = meses % 12;
      if (!a) return m + (m === 1 ? " mês" : " meses");
      return a + (a === 1 ? " ano" : " anos") + (a < 3 && m ? " e " + m + (m === 1 ? " mês" : " meses") : "");
    }
    // Símbolos de sexo em desenho (o ♀ em texto aparece cortado no iPhone)
    var SX_SVG = {
      macho: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="14" r="5.5"/><path d="M14 10l6-6M15 4h5v5"/></svg>',
      femea: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="5.5"/><path d="M12 14.5V21M9 18h6"/></svg>'
    };
    function sexoDe(p) { return p.sexo === "macho" ? '<span class="sx macho" title="Macho" role="img" aria-label="Macho">' + SX_SVG.macho + "</span>" : p.sexo === "femea" ? '<span class="sx femea" title="Fêmea" role="img" aria-label="Fêmea">' + SX_SVG.femea + "</span>" : ""; }
    function escH(t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
    function desenharPets() {
      var lista = $("lista-pets");
      lista.textContent = "";
      $("pets-vazio").hidden = pets.length > 0;
      pets.forEach(function (p) {
        var li = document.createElement("li");
        li.className = "pet-card2";
        var raca = p.raca || (p.especie === "outro" && p.especie_nome) || ESPECIES[p.especie] || "";
        var nv = dataNiver(niverPets[p.id]);
        li.innerHTML = '<div class="pc-foto"><span class="pet-foto"></span><button type="button" class="pc-lapis" aria-label="Editar ' + escH(p.nome) + '">' + svg(ICO.lapis) + "</button></div>" +
          '<div class="pc-info"><h3><span>' + escH(p.nome) + "</span>" + sexoDe(p) + "</h3>" +
          (raca ? '<p class="pc-raca">' + escH(raca) + (niverPets[p.id] ? " · " + escH(idadeDe(niverPets[p.id])) : p.idade ? " · " + escH(p.idade) : "") + "</p>" : "") +
          (nv ? '<p class="pc-niver">' + svg(ICO.bolo) + "<span>" + escH(nv) + "</span></p>" : "") +
          (p.personalidade ? '<p class="pc-perso">' + escH(p.personalidade) + "</p>" : "") + '<span class="pc-selo"></span></div>' +
          '<div class="pc-acoes"><a class="btn" href="caderneta.html?pet=' + encodeURIComponent(p.id) + '" aria-label="Abrir a caderneta de ' + escH(p.nome) + ': história, saúde, peso e documentos">' + svg(ICO.cad) + "<span>Caderneta</span></a>" +
          '<button type="button" class="btn btn-sec pc-editar" aria-label="Editar ' + escH(p.nome) + '">' + svg(ICO.lapis) + "<span>Editar</span></button>" +
          '<button type="button" class="btn btn-sec pc-remover" aria-label="Remover ' + escH(p.nome) + '">' + svg(ICO.lixo) + "<span>Remover</span></button></div>";
        avatar(li.querySelector(".pet-foto"), p.foto_url, p.nome);
        var seloD = seloDoador(p); if (seloD) li.querySelector(".pc-selo").appendChild(seloD); else li.querySelector(".pc-selo").remove();
        li.querySelector(".pc-lapis").addEventListener("click", function () { abrirPet(p); });
        li.querySelector(".pc-editar").addEventListener("click", function () { abrirPet(p); });
        li.querySelector(".pc-remover").addEventListener("click", function () { removerPet(p); });
        lista.appendChild(li);
      });
    }
    function abrirPet(p) {
      editando = p || null; fotoNova = null;
      fpet.reset();
      aviso(avisoPet, "");
      $("titulo-pet").textContent = p ? "Editar " + p.nome : "Adicionar pet";
      var hojeN = new Date(); fpet.nascimento.max = hojeN.getFullYear() + "-" + String(hojeN.getMonth() + 1).padStart(2, "0") + "-" + String(hojeN.getDate()).padStart(2, "0");
      if (p) {
        fpet.nome.value = p.nome; fpet.especie.value = p.especie; fpet.especie_nome.value = p.especie_nome || ""; fpet.raca.value = p.raca || "";
        fpet.sexo.value = p.sexo || ""; fpet.personalidade.value = p.personalidade || ""; contar(fpet.personalidade, $("perso-conta"), 60);
        fpet.descricao.value = p.descricao || "";
        fpet.nascimento.value = niverPets[p.id] || "";
      }
      var marcado = fpet.querySelector('input[name="doador"][value="' + ((p && p.doador_sangue) || "") + '"]');
      if (marcado) marcado.checked = true;
      atualizarDoacao((p && p.tipo_sanguineo) || "");
      atualizarEspecieNome();
      avatar($("pet-previa"), p && p.foto_url, p ? p.nome : "+");
      $("sub-pet").textContent = p ? "Atualize as informações do pet." : "Cadastre um pet que vive com você.";
      fpet.querySelector("button[type=submit]").textContent = p ? "Salvar alterações" : "Salvar pet";
      previaPet();
      dialogo.showModal();
      fpet.nome.focus();
    }
    // Nome e sexo aparecem ao lado da foto enquanto a pessoa preenche
    function previaPet() {
      $("pf-nome").textContent = fpet.nome.value.trim() || "Seu pet";
      var sx = fpet.sexo.value, el = $("pf-sexo");
      el.innerHTML = sx ? SX_SVG[sx] : "";
      el.className = "pf-sexo" + (sx ? " " + sx : "");
      el.setAttribute("aria-label", sx === "macho" ? "Macho" : sx === "femea" ? "Fêmea" : "");
    }
    fpet.nome.addEventListener("input", previaPet);
    fpet.sexo.addEventListener("change", previaPet);
    $("btn-add-pet").addEventListener("click", function () { abrirPet(null); });
    $("fechar-pet").addEventListener("click", function () { dialogo.close(); });
    $("foto-pet").addEventListener("change", function () {
      var input = this, arq = this.files[0] || null;
      if (!arq) return;
      enquadrar(arq).then(function (cortada) {
        input.value = "";
        if (!cortada) return;
        fotoNova = cortada;
        var el = $("pet-previa"); el.textContent = "";
        var i = new Image(); i.alt = ""; i.src = URL.createObjectURL(fotoNova); el.appendChild(i);
      }).catch(function (err) { aviso(avisoPet, err.message); });
    });
    fpet.addEventListener("submit", function (e) {
      e.preventDefault();
      var dados = {
        nome: fpet.nome.value.trim(),
        especie: fpet.especie.value,
        especie_nome: fpet.especie.value === "outro" ? fpet.especie_nome.value.trim() || null : null,
        raca: fpet.raca.value.trim() || null,

        sexo: fpet.sexo.value || null,
        personalidade: fpet.personalidade.value.trim() || null,
        descricao: fpet.descricao.value.trim() || null
      };
      if (TIPOS[dados.especie]) {
        dados.doador_sangue = doadorEscolhido() || null;
        dados.tipo_sanguineo = dados.doador_sangue ? fpet.tipo_sanguineo.value || null : null;
      } else if (editando && editando.doador_sangue) {
        dados.doador_sangue = null; dados.tipo_sanguineo = null;
      }
      marcar(fpet.nome, !dados.nome); marcar(fpet.especie, !dados.especie);
      if (!dados.nome) { aviso(avisoPet, "Digite o nome do pet."); fpet.nome.focus(); return; }
      if (!dados.especie) { aviso(avisoPet, "Escolha a espécie."); fpet.especie.focus(); return; }
      marcar(fpet.especie_nome, dados.especie === "outro" && !dados.especie_nome);
      if (dados.especie === "outro" && (!dados.especie_nome || dados.especie_nome.length < 2)) { aviso(avisoPet, "Escreva qual é o animal (ex.: cabrito, porco, cavalo)."); fpet.especie_nome.focus(); return; }
      // Data de nascimento: fica na caderneta do pet (a mesma do aniversário e da certidão);
      // a idade escrita é calculada a partir dela, para os lugares que mostram "3 anos"
      var nasc = fpet.nascimento.value || "", nascAntes = editando ? niverPets[editando.id] || "" : "";
      if (nasc && (nasc > fpet.nascimento.max || nasc < "1990-01-01")) { marcar(fpet.nascimento, true); aviso(avisoPet, "Confira a data de nascimento."); fpet.nascimento.focus(); return; }
      marcar(fpet.nascimento, false);
      if (nasc) dados.idade = idadeDe(nasc);
      else if (nascAntes) dados.idade = null;
      var botao = fpet.querySelector("button[type=submit]");
      ocupado(botao, true, "Salvando…");
      var antiga = editando && editando.foto_url;
      var foto = fotoNova ? enviarFoto(conta.id, "pet", fotoNova) : Promise.resolve(undefined);
      foto.then(function (url) {
        if (url) dados.foto_url = url;
        function salvar(d) {
          return editando ? sb.from("pets").update(d).eq("id", editando.id) : sb.from("pets").insert(Object.assign({ dono: conta.id }, d)).select("id").single();
        }
        // Se o banco ainda não tem os campos de doação, salva o resto do pet mesmo assim
        return salvar(dados).then(function (r) {
          // falta rodar o pets_especie_escrita.sql (coluna ou permissão dela): tenta de novo sem a espécie escrita
          if (r.error && "especie_nome" in dados && (/especie_nome/.test(r.error.message || "") || (r.error.code === "42501" && !dados.especie_nome))) {
            delete dados.especie_nome;
            return salvar(dados).then(function (r2) {
              if (r2.error && /doador_sangue|tipo_sanguineo/.test(r2.error.message || "")) { delete dados.doador_sangue; delete dados.tipo_sanguineo; return salvar(dados); }
              return r2;
            });
          }
          if (r.error && /doador_sangue|tipo_sanguineo/.test(r.error.message || "")) {
            delete dados.doador_sangue; delete dados.tipo_sanguineo;
            return salvar(dados);
          }
          return r;
        }).then(function (r) {
          if (r.error) { if (url) apagarFoto(url); throw r.error; }
          if (url && antiga) apagarFoto(antiga);
          var idPet = editando ? editando.id : r.data && r.data.id;
          var gravarNasc = idPet && nasc !== nascAntes
            ? sb.from("pet_ficha").upsert({ pet: idPet, dono: conta.id, nascimento: nasc || null }, { onConflict: "pet" }).then(function (f) {
                if (f.error) aviso($("aviso-pets"), "O pet foi salvo, mas a data de nascimento não. Tente de novo pela Caderneta.");
                else if (nasc) { niverPets[idPet] = nasc; try { var x = JSON.parse(localStorage.getItem("abano-doc-" + idPet) || "{}"); x.nascimento = nasc; localStorage.setItem("abano-doc-" + idPet, JSON.stringify(x)); } catch (e) {} }
                else delete niverPets[idPet];
              })
            : Promise.resolve();
          return gravarNasc.then(function () { dialogo.close(); carregarPets(); });
        });
      }).catch(function (err) { aviso(avisoPet, err.code ? traduzir(err) : err.message); })
        .then(function () { ocupado(botao, false); });
    });
    function removerPet(p) {
      if (!confirm("Remover " + p.nome + " do seu perfil? Isso não pode ser desfeito.")) return;
      sb.from("pets").delete().eq("id", p.id).then(function (r) {
        if (r.error) { aviso($("aviso-pets"), traduzir(r.error)); return; }
        apagarFoto(p.foto_url);
        carregarPets();
      });
    }

    // ---------- Rotina do pet: lembretes de ração, vacina, vermífugo e remédio ----------
    var ROTINA = {
      racao: { nome: "Ração", cat: "racao", rotulo: "Qual ração vocês usam", ex: "Fórmula Natural", icone: '<path d="M6 3h12l1 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V7z"/><path d="M5 7h14M9.5 12.5h5"/>' },
      vacina: { nome: "Vacina", repetir: 365, antes: 7, icone: '<path d="m18 2 4 4M16 4l4 4M14.5 5.5l4 4L9 19H5v-4z"/><path d="m9 11 2 2M12 8l2 2"/>' },
      vermifugo: { nome: "Vermífugo", cat: "saude", busca: "vermífugo", rotulo: "Qual vermífugo vocês usam", ex: "Drontal", repetir: 90, antes: 3, icone: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="m9.6 8.6 4.8 6.8"/>' },
      antipulgas: { nome: "Antipulgas e carrapatos", cat: "saude", busca: "antipulgas", rotulo: "Qual antipulgas vocês usam", ex: "Bravecto", repetir: 30, antes: 3, icone: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>' },
      remedio: { nome: "Remédio", cat: "saude", rotulo: "Qual remédio", ex: "nome do remédio", repetir: 1, antes: 0, icone: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="m9.6 8.6 4.8 6.8"/>' },
      banho: { nome: "Banho e tosa", repetir: 15, antes: 1, icone: '<path d="M4 12h16v2a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6z"/><path d="M6 12V5.5A2.5 2.5 0 0 1 10.5 4M6 20l-1 1.5M18 20l1 1.5"/>' },
      outro: { nome: "Lembrete", rotulo: "Qual marca vocês usam", ex: "a marca", repetir: null, antes: 0, icone: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>' }
    };
    var MARCAS = {
      racao: ["Fórmula Natural", "Quatree", "PremieR", "Royal Canin", "Golden", "Pro Plan", "Biofresh", "Guabi Natural", "Farmina N&D", "Hill's", "BioNatural", "Three Dogs", "Three Cats", "Vitta Natural", "Optimum", "Special Dog", "Magnus", "Equilíbrio", "Origens", "GranPlus", "Pet Life", "Special Cat", "Pedigree", "Dog Chow", "Cat Chow", "Whiskas", "Friskies", "Max", "Naturalis", "Primocão", "Fresh Meat"],
      antipulgas: ["Bravecto", "NexGard", "NexGard Spectra", "Simparic", "Credeli", "Revolution", "Frontline", "Advocate", "Seresto", "Scalibor", "Comfortis", "Capstar", "Advantage"],
      vermifugo: ["Drontal", "Milbemax", "Endogard", "Vermivet", "Canex", "Basken", "Vetmax", "Panacur", "Profender", "Petzi"],
      remedio: []
    };
    // Sugestões para "Outro": o que costuma acabar em casa, com a busca certa nos Achadinhos
    var ITENS = {
      areia: { nome: "Areia higiênica", esp: "gato", cat: "higiene", busca: "areia", quer: /silica|granul|aglomer|biodegrad|areia (para|higien|sanit|de gato)/, nao: /caixa|peneira|\bpa\b|aquario|quartzo|cascalho|coletor/, repetir: 30, antes: 7, marcas: ["Pipicat", "Kets", "Chalesco", "Viva Verde", "Biokats", "Cat's Best", "Granplus", "Max Cat"] },
      sache: { nome: "Sachê", esp: "gato", cat: "racao", busca: "sachê", repetir: 30, antes: 7, marcas: ["Whiskas", "Felix", "Friskies", "GranPlus", "Special Cat", "Golden", "PremieR", "Optimum", "Origens"] },
      tapete: { nome: "Tapete higiênico", esp: "cao", cat: "higiene", busca: "tapete", quer: /higien|sanit|xixi|absorv/, nao: /limpa|estofad|carpete/, repetir: 30, antes: 7, marcas: ["Super Secão", "Chalesco", "Petix", "Expet", "Pet Society", "Turbo Dog"] },
      saquinho: { nome: "Saquinho para cocô", esp: "cao", cat: "passeio", busca: "saquinho", quer: /saquinh|cata/, repetir: 60, antes: 7, marcas: [] },
      petisco: { nome: "Petiscos", cat: "petiscos", busca: "", repetir: 30, antes: 5, marcas: ["Dreamies", "Keldog", "Dentastix", "Doguitos", "Biscrok", "Churu"] },
      shampoo: { nome: "Shampoo", cat: "higiene", busca: "shampoo", repetir: 60, antes: 5, marcas: ["Sanol", "Pet Society", "Ibasa", "Collie", "Vetnil", "Pet Clean"] }
    };
    var LINHA = { super_premium: "Super premium", premium: "Premium", natural: "Natural", standard: "Standard" };
    var FASE = { filhote: "Filhote", adulto: "Adulto", senior: "Sênior" };
    var PORTE = { pequeno: "Raças pequenas", medio: "Raças médias", grande: "Raças grandes" };
    var COM_MARCA = { racao: 1, antipulgas: 1, vermifugo: 1, remedio: 1, outro: 1 };
    var ANTES_RACAO = 10;
    var lembretes = null, registros = {}, editandoLb = null, marcasLb = [], ofertasCache = {}, itemLb = null;
    var dlgLb = $("dialogo-lembrete"), flb = $("form-lembrete"), avisoLb = $("aviso-lembrete");
    function doisDig(n) { return (n < 10 ? "0" : "") + n; }
    function isoDe(d) { return d.getFullYear() + "-" + doisDig(d.getMonth() + 1) + "-" + doisDig(d.getDate()); }
    function hojeIso() { return isoDe(new Date()); }
    function somarDias(iso, n) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return isoDe(d); }
    function diasAte(iso) { return Math.round((new Date(iso + "T12:00:00") - new Date(hojeIso() + "T12:00:00")) / 864e5); }
    function dataCurta(iso) { var p = iso.split("-"); return p[2] + "/" + p[1] + (p[0] !== String(new Date().getFullYear()) ? "/" + p[0] : ""); }
    function nomePet(id) { var p = pets.filter(function (x) { return x.id === id; })[0]; return p ? p.nome : null; }
    function juntarNomes(n) { return n.length > 1 ? n.slice(0, -1).join(", ") + " e " + n[n.length - 1] : n[0] || ""; }
    // Pets do lembrete: um (coluna pet), alguns (preferencias.pets) ou todos (nenhum)
    function petsDoLembrete(l) {
      var ids = l.pet ? [l.pet] : ((l.preferencias || {}).pets || []);
      var lista = pets.filter(function (p) { return ids.indexOf(p.id) >= 0; });
      return lista.length ? lista : null;
    }
    function nomesPets(l) { var lista = petsDoLembrete(l); return lista ? juntarNomes(lista.map(function (p) { return p.nome; })) : null; }
    function semAcento(t) { return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }
    function prefs(l) { return l.preferencias || {}; }
    function marcasDe(l) {
      var m = prefs(l).marcas;
      if (m && m.length) return m;
      return l.produto ? l.produto.split(/\s*(?:\+|,|\/|\be\b)\s*/i).filter(Boolean) : [];
    }

    function carregarRotina() {
      Promise.all([
        sb.from("rotina_lembretes").select("*").eq("dono", conta.id).order("proxima"),
        sb.from("rotina_registros").select("lembrete,feito_em").eq("dono", conta.id).order("feito_em", { ascending: false }).limit(300)
      ]).then(function (r) {
        if (r[0].error) {
          lembretes = [];
          aviso($("aviso-rotina"), /rotina_lembretes/.test(r[0].error.message || "") ? "A Rotina do pet está sendo ativada. Volte daqui a pouco." : traduzir(r[0].error));
          $("btn-add-lembrete").disabled = true;
          return;
        }
        lembretes = r[0].data || [];
        registros = {};
        (r[1].data || []).forEach(function (x) { (registros[x.lembrete] = registros[x.lembrete] || []).push(x.feito_em); });
        desenharRotina();
      });
      carregarEmailRotina();
    }
    // Lembretes também por e-mail (tabela rotina_email; sem a tabela, a opção fica escondida)
    var emailRotina = null;
    function carregarEmailRotina() {
      if (!conta.email) return;
      sb.from("rotina_email").select("ativo").eq("perfil", conta.id).maybeSingle().then(function (r) {
        if (r.error) return;
        emailRotina = r.data;
        $("lb-email").checked = !!(r.data && r.data.ativo);
        $("rotina-email-para").textContent = " (" + conta.email + ")";
        $("rotina-email").hidden = false;
        $("rotina-email-dlg").hidden = false;
      }, function () {});
    }
    function salvarEmailRotina(caixa, avisoEl) {
      var quer = caixa.checked;
      caixa.disabled = true;
      var q = emailRotina ? sb.from("rotina_email").update({ ativo: quer }).eq("perfil", conta.id)
                          : sb.from("rotina_email").insert({ perfil: conta.id, ativo: quer });
      q.then(function (r) {
        caixa.disabled = false;
        if (r.error) { caixa.checked = !quer; aviso(avisoEl, traduzir(r.error)); return; }
        emailRotina = { ativo: quer };
        $("lb-email").checked = $("lb-email-dlg").checked = quer;
        aviso(avisoEl, quer ? "Pronto! Os próximos lembretes também chegam no seu e-mail." : "Combinado: os lembretes chegam só no site e no celular.", true);
      });
    }
    $("lb-email").addEventListener("change", function () { salvarEmailRotina(this, $("aviso-rotina")); });
    $("lb-email-dlg").addEventListener("change", function () { salvarEmailRotina(this, avisoLb); });
    function quandoTexto(l) {
      var d = diasAte(l.proxima), data = dataCurta(l.proxima);
      if (l.tipo === "racao") {
        if (d < 0) return "Já deve ter acabado (" + data + ")";
        if (d === 0) return "Acaba hoje";
        if (d === 1) return "Acaba amanhã";
        return "Acaba em " + d + " dias · " + data;
      }
      if (!l.ativo) return "Feito";
      if (d < 0) return "Atrasado desde " + data;
      if (d === 0) return "É hoje";
      if (d === 1) return "É amanhã";
      return "Em " + d + " dias · " + data;
    }

    // Ofertas dos Achadinhos que combinam com o que a pessoa usa
    function especieDe(l) {
      var lista = petsDoLembrete(l) || pets;
      var esp = {}; lista.forEach(function (p) { esp[p.especie] = 1; });
      var k = Object.keys(esp);
      return k.length === 1 ? (k[0] === "cachorro" ? "cao" : k[0] === "gato" ? "gato" : null) : null;
    }
    // Letras com acento viram "_" (qualquer letra), para achar "Fórmula" e "FORMULA", "Sachê" e "Sache"
    function padraoMarca(m) {
      return "*" + String(m || "").toLowerCase().replace(/[^\x00-\x7f]/g, "_").replace(/[^a-z0-9_]+/g, "*").replace(/^\*+|\*+$/g, "") + "*";
    }
    // Onde procurar nos Achadinhos para cada lembrete
    function buscaDe(l) {
      var info = ROTINA[l.tipo], p = prefs(l);
      if (l.tipo === "outro") { var it = ITENS[p.item]; return it ? { cat: it.cat, busca: it.busca, esp: it.esp } : null; }
      return info && info.cat ? { cat: info.cat, busca: info.busca } : null;
    }
    function kgDe(t) { var m = /(\d+(?:[.,]\d+)?)\s*kg/i.exec(t); return m ? parseFloat(m[1].replace(",", ".")) : null; }
    var RX = {
      filhote: /filhot|puppy|junior|kitten/, adulto: /adult/, senior: /senior|7\s*\+|idos|mature/,
      pequeno: /pequen|mini|small|toy/, medio: /medi/, grande: /grand|gigant|large|maxi/,
      umida: /umid|sache|lata|pate|wet/
    };
    function pontuar(o, l) {
      var t = semAcento(o.titulo), p = prefs(l), s = 0;
      if (l.tipo === "racao") {
        if (RX.umida.test(t)) s -= 4;
        if (p.fase) { if (RX[p.fase].test(t)) s += 3; else if (["filhote", "adulto", "senior"].some(function (f) { return f !== p.fase && RX[f].test(t); })) s -= 3; }
        if (p.porte) { if (RX[p.porte].test(t)) s += 2; else if (["pequeno", "medio", "grande"].some(function (f) { return f !== p.porte && RX[f].test(t) && !RX[p.porte].test(t); })) s -= 2; }
        var kgQuero = kgDe(l.quantidade || ""), kg = kgDe(o.titulo);
        if (kgQuero && kg) s += kg >= kgQuero * 0.6 ? 1 : -1;
      }
      return s;
    }
    function buscarOfertas(l) {
      var b = buscaDe(l), p = prefs(l), marcas = p.qualquer ? [] : marcasDe(l);
      if (!b || (l.tipo === "remedio" && !marcas.length)) return Promise.resolve([]);
      var chave = l.id + JSON.stringify([marcas, p.fase, p.porte, p.item, p.pets, l.pet, l.quantidade]);
      if (ofertasCache[chave]) return ofertasCache[chave];
      var q = sb.from("ofertas").select("id,titulo,link,imagem_url,preco,pet,valido_ate").eq("ativo", true).eq("categoria", b.cat).limit(80);
      var esp = b.esp || especieDe(l); if (esp) q = q.in("pet", [esp, "todos"]);
      if (l.tipo === "outro" && b.busca) q = q.ilike("titulo", padraoMarca(b.busca));
      if (marcas.length) q = q.or(marcas.map(function (m) { return "titulo.ilike." + padraoMarca(m); }).join(","));
      else if (l.tipo !== "outro" && b.busca) q = q.ilike("titulo", padraoMarca(b.busca));
      ofertasCache[chave] = q.then(function (r) {
        var agora = Date.now();
        var it = l.tipo === "outro" ? ITENS[p.item] || {} : {};
        var lista = (r.data || []).filter(function (o) {
          var t = semAcento(o.titulo);
          if (it.nao && it.nao.test(t)) return false;
          if (it.quer && !it.quer.test(t)) return false;
          return /^https:\/\//.test(o.link || "") && (!o.valido_ate || new Date(o.valido_ate).getTime() > agora);
        });
        lista.forEach(function (o) { o._s = pontuar(o, l); var kg = kgDe(o.titulo); o._kg = l.tipo === "racao" && kg ? o.preco / kg : null; });
        lista.sort(function (a, b) { return b._s - a._s || ((a._kg || a.preco || 9e9) - (b._kg || b.preco || 9e9)); });
        // Com mais de uma marca, a melhor oferta de cada marca vem primeiro
        if (marcas.length > 1) {
          var primeiras = [];
          marcas.forEach(function (m) {
            var rx = new RegExp(semAcento(m).replace(/[^a-z0-9]+/g, ".*"));
            var o = lista.filter(function (x) { return primeiras.indexOf(x) < 0 && rx.test(semAcento(x.titulo)); })[0];
            if (o) primeiras.push(o);
          });
          lista = primeiras.concat(lista.filter(function (x) { return primeiras.indexOf(x) < 0; }));
        }
        return lista.slice(0, 3);
      }, function () { return []; });
      return ofertasCache[chave];
    }
    // Favoritos dos Achadinhos: a mesma lista do coração na página dos Achadinhos (fica neste aparelho)
    var CHAVE_FAV = "abano-achadinhos-favoritos";
    function lerFavs() { try { var f = JSON.parse(localStorage.getItem(CHAVE_FAV) || "[]"); return Array.isArray(f) ? f.map(String) : []; } catch (e) { return []; } }
    function trocarFav(id) {
      var f = lerFavs(), i = f.indexOf(String(id));
      if (i >= 0) f.splice(i, 1); else f.unshift(String(id));
      try { localStorage.setItem(CHAVE_FAV, JSON.stringify(f.slice(0, 500))); } catch (e) {}
      return i < 0;
    }
    function dinheiro(v) { return "R$ " + Number(v).toFixed(2).replace(".", ","); }
    function mostrarOfertas(l, caixa) {
      buscarOfertas(l).then(function (lista) {
        var b = buscaDe(l) || {}, p = prefs(l), marcas = marcasDe(l);
        if (!lista.length) {
          var termo = p.qualquer || !marcas.length ? (b.busca || (ITENS[p.item] || {}).nome || "ração") : marcas[0];
          caixa.innerHTML = '<a class="btn btn-sec" href="loja.html?q=' + encodeURIComponent(termo) + '">Procurar nos Achadinhos</a>';
          return;
        }
        var favs = lerFavs();
        caixa.innerHTML = '<div class="ro-cab">' + svg(ICO.etiqueta) + "<div><h4>" + (p.qualquer ? "Mais em conta nos Achadinhos" : "Achadinhos para repor") + "</h4><p>" +
          (l.tipo === "racao" ? "Opções de rações compatíveis com a rotina " + (petsDoLembrete(l) && petsDoLembrete(l).length > 1 ? "dos seus pets." : "do seu pet.") : "Opções que combinam com o que você usa.") + "</p></div></div><ul>" + lista.map(function (o, i) {
          var tit = String(o.titulo).replace(/[<>&"]/g, "");
          var fav = favs.indexOf(String(o.id)) >= 0;
          return '<li class="' + (i === 0 ? "ro-top" : "") + '">' + (i === 0 ? '<span class="ro-selo">' + svg(ICO.estrela) + "Mais indicado</span>" : "") +
            '<a href="' + o.link.replace(/"/g, "%22") + '" target="_blank" rel="sponsored noopener" data-oferta="' + o.id + '">' +
            (o.imagem_url ? '<img src="' + String(o.imagem_url).replace(/"/g, "%22") + '" alt="" loading="lazy">' : "<span></span>") +
            "<span><b>" + tit + "</b><small>" + (o.preco ? dinheiro(o.preco) : "Ver preço") + (o._kg ? " <i>(" + dinheiro(o._kg) + "/kg)</i>" : "") + "</small></span>" +
            '<span class="ro-ver">' + svg(ICO.carrinho) + "Ver oferta</span></a>" +
            '<button type="button" class="ro-fav' + (fav ? " ativo" : "") + '" data-fav="' + o.id + '" aria-pressed="' + fav + '" aria-label="' + (fav ? "Tirar dos favoritos" : "Guardar nos favoritos dos Achadinhos") + '">' + svg(ICO.coracao) + "</button></li>";
        }).join("") + "</ul>";
        caixa.querySelectorAll("[data-fav]").forEach(function (b) {
          b.addEventListener("click", function () {
            var on = trocarFav(b.dataset.fav);
            b.classList.toggle("ativo", on); b.setAttribute("aria-pressed", String(on));
            b.setAttribute("aria-label", on ? "Tirar dos favoritos" : "Guardar nos favoritos dos Achadinhos");
          });
        });
        caixa.querySelectorAll("[data-oferta]").forEach(function (a) {
          a.addEventListener("click", function () { try { if (localStorage.getItem("abano-equipe") === "1") return; sb.rpc("achadinhos_registrar", { p_tipo: "clique", p_oferta: a.dataset.oferta }).then(function () {}, function () {}); } catch (e) {} });
        });
      });
    }

    // Abas por tipo: Ração, Vacina, Vermífugo e Remédio sempre aparecem; os outros tipos só quando existem
    var ABAS_FIXAS = ["racao", "vacina", "vermifugo", "remedio"], abaRotina = null;
    var ICO_ABA = {
      racao: '<path d="M4 10h16l-1.5 8.5a2 2 0 0 1-2 1.5h-9a2 2 0 0 1-2-1.5z"/><path d="M7 10a5 5 0 0 1 10 0"/><path d="M10.2 15c.4-.8 1.8-.8 1.8 0 0-.8 1.4-.8 1.8 0 .3.7-.6 1.5-1.8 2.2-1.2-.7-2.1-1.5-1.8-2.2z"/>',
      vacina: ROTINA.vacina.icone, vermifugo: '<path d="M5 16c0-3 2.5-3.5 4.5-3.5S14 12 14 9s-2-4-4-3.5"/><path d="M14 9c0 2 1.5 3 3.5 3S21 11 21 8.5"/><circle cx="5" cy="18" r="1.5"/>', remedio: '<rect x="5" y="7" width="14" height="13" rx="2.5"/><path d="M8 7V4.5h8V7M12 10.5v6M9 13.5h6"/>'
    };
    function iconeAba(t) { return ICO_ABA[t] || (ROTINA[t] || ROTINA.outro).icone; }
    function desenharAbas() {
      var caixa = $("rotina-abas"); if (!caixa) return;
      var tipos = ABAS_FIXAS.slice();
      lembretes.forEach(function (l) { var t = ROTINA[l.tipo] ? l.tipo : "outro"; if (tipos.indexOf(t) < 0) tipos.push(t); });
      if (!abaRotina || tipos.indexOf(abaRotina) < 0) {
        var comAlgo = tipos.filter(function (t) { return lembretes.some(function (l) { return (ROTINA[l.tipo] ? l.tipo : "outro") === t; }); });
        abaRotina = comAlgo[0] || "racao";
      }
      caixa.innerHTML = tipos.map(function (t) {
        var n = lembretes.filter(function (l) { return (ROTINA[l.tipo] ? l.tipo : "outro") === t; }).length;
        return '<button type="button" role="tab" data-aba="' + t + '" aria-selected="' + (t === abaRotina) + '">' + svg(iconeAba(t)) + "<span>" + escH((ROTINA[t] || ROTINA.outro).nome.replace(" e carrapatos", "")) + "</span>" + (n > 1 ? "<small>" + n + "</small>" : "") + "</button>";
      }).join("");
      caixa.querySelectorAll("[data-aba]").forEach(function (b) { b.addEventListener("click", function () { abaRotina = b.dataset.aba; desenharRotina(); }); });
    }
    function fotosPets(l) {
      var lista = petsDoLembrete(l) || (pets.length === 1 ? pets : null);
      if (!lista) return "";
      return '<div class="rc-pets' + (lista.length > 2 ? " muitos" : "") + '">' + lista.slice(0, 4).map(function (p) {
        return '<span class="rc-pet"><span class="pet-foto" data-pet="' + escH(p.id) + '"></span><small>' + escH(p.nome) + sexoDe(p) + "</small></span>";
      }).join("") + "</div>";
    }
    function reporTexto(l) {
      var dia = new Date(l.proxima + "T12:00:00"); dia.setDate(dia.getDate() - Math.max(l.antecedencia_dias || 0, 0));
      var iso = dia.getFullYear() + "-" + String(dia.getMonth() + 1).padStart(2, "0") + "-" + String(dia.getDate()).padStart(2, "0");
      var d = diasAte(iso);
      return d <= 0 ? "hoje" : d === 1 ? "amanhã" : dataCurta(iso);
    }
    function desenharRotina() {
      if (!lembretes) return;
      var lista = $("lista-rotina");
      lista.textContent = "";
      $("rotina-vazio").hidden = lembretes.length > 0;
      desenharAbas();
      var daAba = lembretes.filter(function (l) { return (ROTINA[l.tipo] ? l.tipo : "outro") === abaRotina; });
      if (lembretes.length && !daAba.length) {
        var vz = document.createElement("li"); vz.className = "rotina-aba-vazia";
        var nomeT = (ROTINA[abaRotina] || ROTINA.outro).nome.toLowerCase();
        vz.innerHTML = "<p>Nenhum lembrete de " + escH(nomeT) + " ainda.</p>";
        var bt = document.createElement("button"); bt.type = "button"; bt.className = "btn btn-sec"; bt.textContent = "Criar lembrete de " + nomeT;
        bt.addEventListener("click", function () { abrirLembrete(null, abaRotina); });
        vz.appendChild(bt); lista.appendChild(vz);
      }
      daAba.forEach(function (l) {
        var info = ROTINA[l.tipo] || ROTINA.outro, d = diasAte(l.proxima), p = prefs(l), marcas = marcasDe(l);
        var li = document.createElement("li");
        li.className = "rotina-card" + (!l.ativo ? "" : d < 0 ? " atrasado" : d <= Math.max(l.antecedencia_dias, 0) ? " perto" : "");
        var linha1 = [p.qualquer ? "Qualquer marca, a mais em conta" : marcas.join(" + ") || null, LINHA[p.linha]].filter(Boolean).join(" · ");
        var linha2 = [FASE[p.fase], PORTE[p.porte], l.quantidade, l.tipo === "racao" && l.repetir_dias ? "Dura " + l.repetir_dias + " dias" : null].filter(Boolean).join(" · ");
        var fotos = fotosPets(l);
        var rotStatus = l.tipo === "racao" ? "Status da ração" : !l.ativo ? "Situação" : "Próxima vez";
        li.innerHTML = '<div class="rc-topo">' + fotos + '<div class="rc-info"><h3>' + svg(iconeAba(ROTINA[l.tipo] ? l.tipo : "outro"), "rc-ico") + "<span>" + escH(l.titulo) + "</span></h3>" +
          (linha1 ? "<p>" + escH(linha1) + "</p>" : "") + (linha2 ? "<p>" + escH(linha2) + "</p>" : "") +
          (!fotos && nomesPets(l) ? "<p>" + escH(nomesPets(l)) + "</p>" : "") + "</div></div>" +
          '<div class="rc-status"><div>' + svg(ICO.cal) + "<span><small>" + rotStatus + '</small><b class="rc-quando">' + escH(quandoTexto(l)) + "</b></span></div>" +
          (l.ativo ? "<div>" + svg(ICO.calOk) + "<span><small>" + (l.tipo === "racao" ? "Repor em" : "Aviso em") + '</small><b class="rc-pill">' + escH(reporTexto(l)) + "</b></span></div>" : "") + "</div>" +
          '<div class="rc-acoes"></div>';
        li.querySelectorAll(".rc-pet .pet-foto").forEach(function (el) { var pt = pets.filter(function (x) { return x.id === el.dataset.pet; })[0]; if (pt) avatar(el, pt.foto_url, pt.nome); });
        var acoesN = li.querySelector(".rc-acoes");
        if (l.ativo) {
          var feitoN = document.createElement("button"); feitoN.type = "button"; feitoN.className = "btn";
          feitoN.innerHTML = (l.tipo === "racao" ? svg(ICO.carrinho) : svg(ICO.calOk)) + "<span>" + (l.tipo === "racao" ? "Comprei / abri outro saco" : "Feito") + "</span>";
          feitoN.addEventListener("click", function () { marcarFeito(l, feitoN); });
          acoesN.appendChild(feitoN);
        }
        var edN = document.createElement("button"); edN.type = "button"; edN.className = "btn btn-sec"; edN.innerHTML = svg(ICO.lapis) + "<span>Editar lembrete</span>";
        edN.setAttribute("aria-label", "Editar " + l.titulo);
        edN.addEventListener("click", function () { abrirLembrete(l); });
        var rmN = document.createElement("button"); rmN.type = "button"; rmN.className = "link-botao rc-apagar"; rmN.innerHTML = svg(ICO.lixo) + "<span>Apagar</span>";
        rmN.setAttribute("aria-label", "Apagar " + l.titulo);
        rmN.addEventListener("click", function () { apagarLembrete(l); });
        acoesN.appendChild(edN); acoesN.appendChild(rmN);
        var histN = registros[l.id];
        if (histN && histN.length) {
          var hpN = document.createElement("p"); hpN.className = "rotina-hist";
          hpN.textContent = (l.tipo === "racao" ? "Compras: " : "Feito em: ") + histN.slice(0, 6).map(dataCurta).join(", ") + (histN.length > 6 ? "…" : "");
          li.appendChild(hpN);
        }
        lista.appendChild(li);
        if (buscaDe(l) && l.ativo && !(l.tipo === "remedio" && !marcasDe(l).length)) {
          var ofN = document.createElement("li"); ofN.className = "rotina-ofertas rc-ofertas";
          lista.appendChild(ofN); mostrarOfertas(l, ofN);
        }
      });
    }
    function marcarFeito(l, botao) {
      ocupado(botao, true, "Salvando…");
      sb.rpc("rotina_feito", { p_lembrete: l.id }).then(function (r) {
        if (r.error) { ocupado(botao, false); aviso($("aviso-rotina"), r.error.message || traduzir(r.error)); return; }
        aviso($("aviso-rotina"), l.tipo === "racao" ? "Pronto! A contagem do saco novo começou hoje." : "Pronto! Anotado no histórico.", true);
        carregarRotina();
      });
    }
    function apagarLembrete(l) {
      if (!confirm("Apagar o lembrete “" + l.titulo + "” e o histórico dele?")) return;
      sb.from("rotina_lembretes").delete().eq("id", l.id).then(function (r) {
        if (r.error) { aviso($("aviso-rotina"), traduzir(r.error)); return; }
        carregarRotina();
      });
    }

    // Marcas como seleção (chips)
    var campoMarca = $("lb-marca"), caixaChips = $("lb-chips"), caixaSug = $("lb-sugestoes");
    function listaMarcas() { return flb.tipo.value === "outro" ? ((ITENS[itemLb] || {}).marcas || []) : (MARCAS[flb.tipo.value] || []); }
    function desenharChips() {
      caixaChips.querySelectorAll(".chip-marca").forEach(function (c) { c.remove(); });
      marcasLb.forEach(function (m, i) {
        var b = document.createElement("button"); b.type = "button"; b.className = "chip-marca";
        b.setAttribute("aria-label", "Tirar " + m);
        b.appendChild(document.createTextNode(m));
        var x = document.createElement("span"); x.setAttribute("aria-hidden", "true"); x.textContent = "×"; b.appendChild(x);
        b.addEventListener("click", function () { marcasLb.splice(i, 1); desenharChips(); campoMarca.focus(); });
        caixaChips.insertBefore(b, campoMarca);
      });
      desenharSugestoes();
    }
    function desenharSugestoes() {
      var lista = listaMarcas(), t = semAcento(campoMarca.value.trim());
      var ja = marcasLb.map(semAcento);
      var opc = lista.filter(function (m) { return ja.indexOf(semAcento(m)) < 0 && (!t || semAcento(m).indexOf(t) >= 0); }).slice(0, t ? 8 : 6);
      caixaSug.textContent = "";
      if (flb.qualquer.checked) return;
      opc.forEach(function (m) {
        var b = document.createElement("button"); b.type = "button"; b.textContent = "+ " + m;
        b.addEventListener("click", function () { adicionarMarca(m); campoMarca.focus(); });
        caixaSug.appendChild(b);
      });
    }
    function adicionarMarca(m) {
      m = String(m || "").replace(/\s+/g, " ").trim().slice(0, 40);
      if (!m || marcasLb.length >= 6) return;
      var oficial = listaMarcas().filter(function (x) { return semAcento(x) === semAcento(m); })[0];
      m = oficial || m;
      if (marcasLb.map(semAcento).indexOf(semAcento(m)) < 0) marcasLb.push(m);
      campoMarca.value = "";
      flb.qualquer.checked = false;
      desenharChips();
    }
    campoMarca.addEventListener("input", desenharSugestoes);
    campoMarca.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === ",") { e.preventDefault(); adicionarMarca(campoMarca.value); }
      else if (e.key === "Backspace" && !campoMarca.value && marcasLb.length) { marcasLb.pop(); desenharChips(); }
    });
    flb.qualquer.addEventListener("change", function () {
      if (flb.qualquer.checked) { marcasLb = []; campoMarca.value = ""; desenharChips(); }
      campoMarca.disabled = flb.qualquer.checked;
      desenharSugestoes();
    });
    // Toque de novo numa pílula já marcada desmarca
    flb.querySelectorAll('.pilulas input[type="radio"]').forEach(function (r) {
      r.addEventListener("click", function () { if (r.dataset.marcada === "1") { r.checked = false; r.dataset.marcada = ""; } else { flb.querySelectorAll('input[name="' + r.name + '"]').forEach(function (o) { o.dataset.marcada = ""; }); r.dataset.marcada = "1"; } });
    });
    function marcarPilula(nome, valor) {
      flb.querySelectorAll('input[name="' + nome + '"]').forEach(function (o) { o.checked = o.value === valor; o.dataset.marcada = o.checked ? "1" : ""; });
    }
    function pilula(nome) { var o = flb.querySelector('input[name="' + nome + '"]:checked'); return o ? o.value : null; }

    function petsMarcados() { return Array.prototype.map.call($("lb-pets").querySelectorAll('input:checked'), function (i) { return i.value; }); }
    function desenharPetsLb(marcados) {
      var caixa = $("lb-pets"); caixa.textContent = "";
      $("lb-pets-rot").hidden = $("lb-pets-ajuda").hidden = pets.length < 2;
      if (pets.length < 2) return;
      pets.forEach(function (p) {
        var lab = document.createElement("label"), inp = document.createElement("input"), sp = document.createElement("span");
        inp.type = "checkbox"; inp.name = "pets"; inp.value = p.id; inp.checked = marcados.indexOf(p.id) >= 0;
        inp.addEventListener("change", function () { desenharItensLb(); });
        sp.textContent = p.nome; lab.appendChild(inp); lab.appendChild(sp); caixa.appendChild(lab);
      });
    }
    // Sugestões de "Outro" conforme os pets escolhidos (gato: areia; cachorro: tapete…)
    function desenharItensLb() {
      var caixa = $("lb-itens-lista"); caixa.textContent = "";
      $("lb-itens").hidden = flb.tipo.value !== "outro";
      if (flb.tipo.value !== "outro") return;
      var ids = petsMarcados(), lista = ids.length ? pets.filter(function (p) { return ids.indexOf(p.id) >= 0; }) : pets, esp = {};
      lista.forEach(function (p) { esp[p.especie === "cachorro" ? "cao" : p.especie] = 1; });
      Object.keys(ITENS).forEach(function (k) {
        var it = ITENS[k];
        if (it.esp && lista.length && !esp[it.esp] && k !== itemLb) return;
        var b = document.createElement("button"); b.type = "button"; b.textContent = it.nome;
        b.setAttribute("aria-pressed", k === itemLb ? "true" : "false");
        b.addEventListener("click", function () { escolherItem(itemLb === k ? null : k); });
        caixa.appendChild(b);
      });
    }
    function escolherItem(k) {
      var antes = ITENS[itemLb], it = ITENS[k];
      if (!flb.titulo.value.trim() || (antes && flb.titulo.value.trim() === antes.nome)) flb.titulo.value = it ? it.nome : "";
      if (it && !editandoLb) { flb.repetir.value = String(it.repetir); flb.antes.value = String(it.antes); }
      itemLb = k; marcasLb = []; flb.qualquer.checked = false;
      desenharItensLb(); desenharChips(); mostrarCamposLb();
    }
    function mostrarCamposLb() {
      var tipo = flb.tipo.value, info = ROTINA[tipo];
      $("lb-racao").hidden = tipo !== "racao"; $("lb-saude").hidden = tipo === "racao";
      $("lb-marcas-bloco").hidden = !COM_MARCA[tipo];
      if (COM_MARCA[tipo]) {
        $("lb-marca-rot").textContent = info.rotulo;
        campoMarca.placeholder = "Digite a marca, ex.: " + info.ex;
        var semMaisEmConta = tipo === "remedio" || (tipo === "outro" && !ITENS[itemLb]);
        flb.qualquer.parentNode.hidden = semMaisEmConta;
        if (semMaisEmConta) flb.qualquer.checked = false;
        if (tipo === "outro") campoMarca.placeholder = "Digite a marca" + (((ITENS[itemLb] || {}).marcas || [])[0] ? ", ex.: " + ITENS[itemLb].marcas[0] : "");
        if (tipo === "outro") $("lb-marca-rot").innerHTML = 'Qual marca vocês usam <span class="opcional">(opcional)</span>';
        campoMarca.disabled = flb.qualquer.checked;
      }
      desenharSugestoes();
      calcularRacao();
    }
    function calcularRacao() {
      var dura = parseInt(flb.dura.value, 10), compra = flb.compra.value;
      var el = $("lb-calculo");
      if (!(dura > 0) || !compra) { el.textContent = "A gente avisa " + ANTES_RACAO + " dias antes de acabar, tempo para a entrega chegar."; return; }
      var fim = somarDias(compra, dura), antes = Math.min(ANTES_RACAO, dura), avisa = somarDias(fim, -antes);
      el.textContent = "O saco acaba por volta de " + dataCurta(fim) + ". A gente avisa em " + dataCurta(avisa) + ", " + antes + (antes === 1 ? " dia" : " dias") + " antes, com as ofertas da sua ração.";
    }
    function abrirLembrete(l, tipo) {
      editandoLb = l || null;
      flb.reset(); aviso(avisoLb, "");
      $("lb-email-dlg").checked = !!(emailRotina && emailRotina.ativo);
      var pp = l ? prefs(l) : {};
      desenharPetsLb(l ? (l.pet ? [l.pet] : (pp.pets || [])) : []);
      itemLb = l && l.tipo === "outro" && ITENS[pp.item] ? pp.item : null;
      $("titulo-lembrete").textContent = l ? "Editar lembrete" : "Novo lembrete";
      flb.tipo.value = l ? l.tipo : tipo || "racao";
      flb.tipo.disabled = !!l;
      var p = l ? prefs(l) : {};
      marcasLb = l ? marcasDe(l).slice(0, 6) : [];
      flb.qualquer.checked = !!p.qualquer;
      marcarPilula("linha", p.linha || ""); marcarPilula("fase", p.fase || ""); marcarPilula("porte", p.porte || "");
      if (l) {
        if (l.tipo === "racao") {
          flb.kg.value = l.quantidade || "";
          flb.dura.value = l.repetir_dias || ""; flb.compra.value = l.repetir_dias ? somarDias(l.proxima, -l.repetir_dias) : "";
        } else {
          flb.titulo.value = l.titulo; flb.data.value = l.proxima;
          flb.repetir.value = l.repetir_dias ? String(l.repetir_dias) : "";
          if (l.repetir_dias && flb.repetir.value !== String(l.repetir_dias)) {
            var o = document.createElement("option"); o.value = l.repetir_dias; o.textContent = "A cada " + l.repetir_dias + " dias"; flb.repetir.appendChild(o); flb.repetir.value = String(l.repetir_dias);
          }
          flb.antes.value = String(l.antecedencia_dias);
        }
      } else {
        flb.compra.value = hojeIso();
        preencherPadraoLb();
      }
      desenharChips();
      desenharItensLb();
      mostrarCamposLb();
      dlgLb.showModal();
    }
    function preencherPadraoLb() {
      var info = ROTINA[flb.tipo.value];
      if (flb.tipo.value === "racao") return;
      flb.titulo.value = flb.tipo.value === "outro" ? "" : info.nome;
      flb.repetir.value = info.repetir ? String(info.repetir) : "";
      flb.antes.value = String(info.antes || 0);
      if (!flb.data.value) flb.data.value = hojeIso();
    }
    flb.tipo.addEventListener("change", function () { marcasLb = []; itemLb = null; flb.qualquer.checked = false; desenharChips(); preencherPadraoLb(); desenharItensLb(); mostrarCamposLb(); });
    ["dura", "compra"].forEach(function (n) { flb[n].addEventListener("input", calcularRacao); });
    $("btn-add-lembrete").addEventListener("click", function () { abrirLembrete(null); });
    $("btn-lembrete-racao").addEventListener("click", function () { abrirLembrete(null, "racao"); });
    $("fechar-lembrete").addEventListener("click", function () { dlgLb.close(); });
    flb.addEventListener("submit", function (e) {
      e.preventDefault();
      if (campoMarca.value.trim()) adicionarMarca(campoMarca.value);
      var tipo = flb.tipo.value, d = {}, pref = {};
      // Um pet vai na coluna pet; dois ou mais ficam em preferencias.pets; nenhum ou todos = todos os pets
      var ids = pets.length === 1 ? [pets[0].id] : petsMarcados();
      if (ids.length === 1) d.pet = ids[0];
      else { d.pet = null; if (ids.length > 1 && ids.length < pets.length) pref.pets = ids; }
      var nomesSel = juntarNomes(pets.filter(function (p) { return ids.indexOf(p.id) >= 0 && ids.length < pets.length; }).map(function (p) { return p.nome; }));
      if (COM_MARCA[tipo]) {
        pref.marcas = flb.qualquer.checked ? [] : marcasLb.slice(0, 6); pref.qualquer = flb.qualquer.checked;
        d.produto = pref.marcas.length ? pref.marcas.join(" + ").slice(0, 120) : null;
      }
      if (tipo === "outro" && itemLb) pref.item = itemLb;
      if (tipo === "racao") {
        var dura = parseInt(flb.dura.value, 10);
        marcar(flb.dura, !(dura >= 1 && dura <= 365)); marcar(flb.compra, !flb.compra.value);
        if (!(dura >= 1 && dura <= 365)) { aviso(avisoLb, "Diga quantos dias dura um saco de ração (de 1 a 365)."); flb.dura.focus(); return; }
        if (!flb.compra.value) { aviso(avisoLb, "Diga quando você abriu o saco atual."); flb.compra.focus(); return; }
        pref.linha = pilula("linha"); pref.fase = pilula("fase"); pref.porte = pilula("porte");
        d.titulo = ("Ração" + (nomesSel ? " de " + nomesSel : "")).slice(0, 80);
        d.quantidade = flb.kg.value.trim() || null;
        d.repetir_dias = dura; d.antecedencia_dias = Math.min(ANTES_RACAO, dura);
        d.proxima = somarDias(flb.compra.value, dura);
      } else {
        d.titulo = flb.titulo.value.trim();
        marcar(flb.titulo, !d.titulo); marcar(flb.data, !flb.data.value);
        if (!d.titulo) { aviso(avisoLb, "Dê um nome ao lembrete, por exemplo: Vacina V10."); flb.titulo.focus(); return; }
        if (!flb.data.value) { aviso(avisoLb, "Escolha a data da próxima vez."); flb.data.focus(); return; }
        if (!COM_MARCA[tipo]) d.produto = null;
        d.proxima = flb.data.value;
        d.repetir_dias = parseInt(flb.repetir.value, 10) || null;
        d.antecedencia_dias = parseInt(flb.antes.value, 10) || 0;
        d.ativo = true;
      }
      d.preferencias = Object.keys(pref).length ? pref : null;
      if (!editandoLb || editandoLb.proxima !== d.proxima || editandoLb.antecedencia_dias !== d.antecedencia_dias) d.avisado_para = null;
      var botao = flb.querySelector("button[type=submit]");
      ocupado(botao, true, "Salvando…");
      function salvar(dados) {
        return editandoLb ? sb.from("rotina_lembretes").update(dados).eq("id", editandoLb.id)
          : sb.from("rotina_lembretes").insert(Object.assign({ dono: conta.id, tipo: tipo }, dados));
      }
      salvar(d).then(function (r) {
        // Se o banco ainda não tem a coluna das marcas, salva o resto mesmo assim
        if (r.error && /preferencias/.test(r.error.message || "")) { delete d.preferencias; return salvar(d); }
        return r;
      }).then(function (r) {
        ocupado(botao, false);
        if (r.error) { aviso(avisoLb, r.error.message && /limite/.test(r.error.message) ? r.error.message : traduzir(r.error)); return; }
        dlgLb.close();
        aviso($("aviso-rotina"), "Lembrete salvo! A gente avisa no sininho às 8h.", true);
        carregarRotina();
      });
    });

    // Preferências e conta
    $("pref-novidades").addEventListener("change", function () {
      var caixa = this, quer = caixa.checked;
      caixa.disabled = true;
      sb.rpc("definir_novidades", { p_quer: quer }).then(function (r) {
        caixa.disabled = false;
        if (r.error) { caixa.checked = !quer; aviso($("aviso-pref"), r.error.message || traduzir(r.error)); return; }
        aviso($("aviso-pref"), quer ? "Pronto! Você vai receber as novidades por e-mail." : "Você não vai mais receber as novidades por e-mail.", true);
      });
    });

    var fs = $("form-trocar-senha");
    fs.addEventListener("submit", function (e) {
      e.preventDefault();
      var s = fs.senha.value;
      marcar(fs.senha, !senhaBoa(s));
      if (!senhaBoa(s)) { aviso($("aviso-trocar"), "A senha precisa ter pelo menos 8 caracteres, com letras e números."); fs.senha.focus(); return; }
      var botao = fs.querySelector("button[type=submit]");
      ocupado(botao, true, "Salvando…");
      sb.auth.updateUser({ password: s }).then(function (r) {
        ocupado(botao, false);
        if (r.error) { aviso($("aviso-trocar"), traduzir(r.error)); return; }
        fs.reset();
        aviso($("aviso-trocar"), "Senha alterada.", true);
      });
    });

    // ---------- Telas da Minha conta: um início enxuto e uma tela por assunto (#perfil, #pets, #rotina…) ----------
    var TITULOS = { perfil: "Editar perfil", pets: "Meus pets", favoritos: "Favoritos", rotina: "Rotina do pet", adocao: "Adoção", influencer: "Pet Influencer", clinicas: "Clínicas e serviços", config: "Configurações" };
    var telaAtual = null, veioDoInicio = false;
    function contarFavoritos() {
      function n(chave) { try { var a = JSON.parse(localStorage.getItem(chave) || "[]"); return Array.isArray(a) ? a.length : 0; } catch (e) { return 0; } }
      $("fav-n-achadinhos").textContent = n("abano-achadinhos-favoritos");
      $("fav-n-adocao").textContent = n("abano-ado-favs");
      var el = $("fav-n-influencers");
      if (!conta) return;
      sb.from("influenciador_favoritos").select("perfil", { count: "exact", head: true }).eq("usuario", conta.id).then(function (c) {
        el.hidden = !!c.error; if (!c.error) el.textContent = c.count || 0;
      });
    }
    function mostrarTela() {
      var h = location.hash.replace(/^#/, "").replace(/[^a-z-]/g, "");
      var alvo = (h && painel.querySelector('[data-tela="' + h + '"]')) || painel.querySelector('[data-tela="inicio"]');
      var nome = alvo.getAttribute("data-tela");
      if (nome === telaAtual) return;
      var primeira = telaAtual === null;
      veioDoInicio = telaAtual === "inicio" && nome !== "inicio";
      telaAtual = nome;
      painel.querySelectorAll("[data-tela]").forEach(function (t) { t.hidden = t !== alvo; });
      document.title = (TITULOS[nome] || "Minha conta") + " | Abanô";
      if (nome === "favoritos") contarFavoritos();
      if (primeira && nome === "inicio") return;
      window.scrollTo(0, 0);
      if (!primeira) { var t = alvo.querySelector("h1, h2"); if (t) { t.setAttribute("tabindex", "-1"); t.focus({ preventScroll: true }); } }
    }
    painel.addEventListener("click", function (e) {
      var v = e.target.closest(".ct-voltar"); if (!v) return;
      if (v.id === "ct-voltar-perfil") {
        // Do início da conta, volta para onde a pessoa estava no site (ou para o perfil dela)
        var daqui = false; try { daqui = new URL(document.referrer).origin === location.origin && !/\/conta\.html/.test(document.referrer); } catch (er) {}
        if (daqui && history.length > 1) { e.preventDefault(); history.back(); }
        return;
      }
      e.preventDefault();
      if (veioDoInicio) history.back();
      else { history.pushState(null, "", location.pathname + location.search); mostrarTela(); }
    });
    window.addEventListener("hashchange", mostrarTela);
    mostrarTela();

    $("btn-sair").addEventListener("click", function () { try { localStorage.removeItem("abano-admin"); } catch (e) {} (window.abanoApp ? window.abanoApp.desligar() : Promise.resolve()).then(function () { return sb.auth.signOut(); }).then(function () { ir("/index.html"); }); });

    // Excluir conta: antes, a pessoa prova que é ela.
    // Com senha: digita a senha. Só Google: entra de novo pelo Google (vale por 10 minutos).
    var dExcluir = $("dialogo-excluir"), fx = $("form-excluir");
    var JANELA_LOGIN = 10 * 60 * 1000, xUser = null;
    function temSenha(u) { return !!(u && ((u.identities || []).some(function (i) { return i.provider === "email"; }) || ((u.app_metadata || {}).providers || []).indexOf("email") > -1)); }
    function temGoogle(u) { return !!(u && ((u.identities || []).some(function (i) { return i.provider === "google"; }) || ((u.app_metadata || {}).providers || []).indexOf("google") > -1)); }
    function loginRecente(u) { var t = u && u.last_sign_in_at ? Date.parse(u.last_sign_in_at) : 0; return t && Date.now() - t < JANELA_LOGIN; }
    function abrirExcluir() {
      fx.reset(); aviso($("aviso-excluir"), "");
      sb.auth.getUser().then(function (r) {
        xUser = r.data && r.data.user;
        var senha = temSenha(xUser), voltou = false;
        try { voltou = sessionStorage.getItem("abano-excluir") === (xUser && xUser.id); } catch (e) {}
        var googleOk = !senha && loginRecente(xUser) && voltou;
        $("x-bloco-senha").hidden = !senha;
        $("x-bloco-google").hidden = senha;
        $("x-google").hidden = googleOk;
        $("x-google-txt").textContent = googleOk ? "Pronto, você confirmou com o Google. Agora é só digitar EXCLUIR." : "Por segurança, entre de novo com o Google para confirmar que é você.";
        if (senha && widgets["captcha-excluir"] == null) prepararCaptcha("captcha-excluir"); else if (senha) renovarCaptcha("captcha-excluir");
        dExcluir.showModal();
        (senha ? fx.senha : googleOk ? fx.confirmar : $("x-google")).focus();
      });
    }
    $("btn-excluir").addEventListener("click", abrirExcluir);
    $("fechar-excluir").addEventListener("click", function () { dExcluir.close(); });
    $("x-google").addEventListener("click", function () {
      if (!xUser) return;
      try { sessionStorage.setItem("abano-excluir", xUser.id); } catch (e) {}
      this.disabled = true;
      var b = this;
      sb.auth.signInWithOAuth({
        provider: "google",
        // "login": o Google pede a senha de novo, mesmo já estando conectado
        options: { redirectTo: location.origin + "/entrar.html?volta=" + encodeURIComponent("/conta.html?excluir=1"), queryParams: { prompt: "login" } }
      }).then(function (r) { if (r.error) { b.disabled = false; aviso($("aviso-excluir"), traduzir(r.error)); } });
    });
    // Voltou do Google para excluir: confere se é a mesma conta e reabre a janela
    if (busca.get("excluir") === "1") {
      history.replaceState(null, "", location.pathname + location.hash);
      sb.auth.getUser().then(function (r) {
        var u = r.data && r.data.user, antes = null;
        try { antes = sessionStorage.getItem("abano-excluir"); } catch (e) {}
        if (!u || !antes) return;
        if (antes !== u.id) { try { sessionStorage.removeItem("abano-excluir"); } catch (e) {} alert("Você entrou com outra conta do Google. Para excluir, entre com a mesma conta que usa no Abanô."); return; }
        abrirExcluir();
      });
    }
    function confirmarIdentidade() {
      if (!xUser) return Promise.reject({ nosso: true, message: "Entre na sua conta de novo." });
      if (temSenha(xUser)) {
        if (!fx.senha.value) return Promise.reject({ nosso: true, message: "Digite sua senha.", campo: fx.senha });
        var tk = tokenCaptcha("captcha-excluir");
        if (tk === "") return Promise.reject({ nosso: true, message: MSG_CAPTCHA });
        return sb.auth.signInWithPassword({ email: xUser.email, password: fx.senha.value, options: { captchaToken: tk } }).then(function (r) {
          if (r.error) { renovarCaptcha("captcha-excluir"); var c = r.error.code === "invalid_credentials" || /invalid login/i.test(r.error.message || ""); throw c ? { nosso: true, message: "Senha incorreta.", campo: fx.senha } : { nosso: true, message: erroCaptcha(r.error) }; }
          if (!r.data.user || r.data.user.id !== xUser.id) throw { nosso: true, message: "Não deu para confirmar. Tente de novo." };
        });
      }
      var voltou = false;
      try { voltou = sessionStorage.getItem("abano-excluir") === xUser.id; } catch (e) {}
      if (!(voltou && loginRecente(xUser))) return Promise.reject({ nosso: true, message: temGoogle(xUser) ? "Toque em Confirmar com o Google antes." : "Entre de novo na sua conta para excluir." });
      return Promise.resolve();
    }
    fx.addEventListener("submit", function (e) {
      e.preventDefault();
      if (temSenha(xUser) && !fx.senha.value) { aviso($("aviso-excluir"), "Digite sua senha."); fx.senha.focus(); return; }
      if (fx.confirmar.value.trim().toUpperCase() !== "EXCLUIR") { aviso($("aviso-excluir"), "Digite EXCLUIR para confirmar."); fx.confirmar.focus(); return; }
      var botao = fx.querySelector("button[type=submit]");
      ocupado(botao, true, "Excluindo…");
      // 0) confirma que é a pessoa; 1) apaga as fotos da pasta da conta; 2) apaga conta, perfil, pets e inscrição
      confirmarIdentidade().then(function () {
        return sb.storage.from("fotos").list(conta.id, { limit: 1000 });
      }).then(function (r) {
        var nomes = (r.data || []).map(function (o) { return conta.id + "/" + o.name; });
        return nomes.length ? sb.storage.from("fotos").remove(nomes) : null;
      }).then(function () {
        return sb.rpc("excluir_minha_conta");
      }).then(function (r) {
        if (r && r.error) throw r.error;
        try { sessionStorage.removeItem("abano-excluir"); } catch (e) {}
        if (window.abanoApp) window.abanoApp.desligar();
        return sb.auth.signOut({ scope: "local" });
      }).then(function () {
        ir("/index.html");
      }).catch(function (err) {
        ocupado(botao, false);
        aviso($("aviso-excluir"), err && err.nosso ? err.message : traduzir(err));
        if (err && err.campo) err.campo.focus();
      });
    });
  }

  // ---------- Confirmar o e-mail só na hora de adotar ou anunciar ----------
  // O cadastro entra direto. Para adotar ou colocar um animal para adoção, a pessoa
  // recebe um código no e-mail e digita aqui. Quem abrir o link do e-mail neste
  // navegador também fica confirmado (a sessão nova vem marcada como "otp").
  function veioPorEmail(sessao) {
    try {
      var p = JSON.parse(atob(sessao.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      return (p.amr || []).some(function (a) { return /^(otp|magiclink|recovery|invite|email_change)$/.test(a.method); });
    } catch (e) { return false; }
  }
  sb.auth.getSession().then(function (r) {
    var s = r.data.session;
    if (s && veioPorEmail(s)) sb.rpc("marcar_email_verificado").then(function () {}, function () {});
  });

  var dEmail = null;
  function montarDialogoEmail() {
    if (dEmail) return dEmail;
    dEmail = document.createElement("dialog");
    dEmail.className = "dialogo-ado";
    dEmail.id = "dialogo-email";
    dEmail.setAttribute("aria-labelledby", "email-cod-titulo");
    dEmail.innerHTML =
      '<form class="form-ado" id="form-email-cod" novalidate>' +
        '<div class="cab"><h2 id="email-cod-titulo">Confirme seu e-mail</h2><button type="button" class="fechar" id="fechar-email-cod" aria-label="Fechar">&times;</button></div>' +
        '<p class="sub" id="email-cod-sub"></p>' +
        '<div id="email-cod-passo1">' +
          '<div class="captcha" id="captcha-email-cod" hidden></div>' +
          '<button type="button" class="btn" id="email-cod-enviar">Enviar o código</button>' +
        "</div>" +
        '<div id="email-cod-passo2" hidden>' +
          '<label class="rot" for="email-cod">Código que chegou no e-mail</label>' +
          '<input id="email-cod" name="codigo" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="Só os números">' +
          '<button type="submit" class="btn" id="email-cod-confirmar" style="margin-top:var(--e-3)">Confirmar</button>' +
          '<button type="button" class="link-botao" id="email-cod-de-novo" style="margin-top:var(--e-2);min-height:44px">Não chegou? Enviar de novo</button>' +
        "</div>" +
        '<p class="aviso-conta" id="email-cod-aviso" role="alert" hidden></p>' +
      "</form>";
    document.body.appendChild(dEmail);
    $("fechar-email-cod").addEventListener("click", function () { dEmail.close(); });
    return dEmail;
  }

  // Devolve uma promessa: true quando o e-mail está confirmado, false se a pessoa desistiu
  function garantirEmail(conta) {
    if (!conta || conta.email_verificado !== false) return Promise.resolve(true);   // sem o campo (SQL antigo) não bloqueia
    return sb.rpc("marcar_email_verificado").then(function (r) {
      if (!r.error && r.data) { conta.email_verificado = true; return true; }
      return pedirCodigo(conta);
    });
  }
  function pedirCodigo(conta) {
    var d = montarDialogoEmail(), form = $("form-email-cod"), av = $("email-cod-aviso");
    var enviar = $("email-cod-enviar"), deNovo = $("email-cod-de-novo"), campo = $("email-cod");
    $("email-cod-sub").innerHTML = "Para adotar ou colocar um animal para adoção, precisamos confirmar que o e-mail <b></b> é seu. É só uma vez.";
    $("email-cod-sub").querySelector("b").textContent = conta.email;
    $("email-cod-passo1").hidden = false; $("email-cod-passo2").hidden = true;
    aviso(av, ""); campo.value = "";
    if (widgets["captcha-email-cod"] == null) prepararCaptcha("captcha-email-cod"); else renovarCaptcha("captcha-email-cod");

    return new Promise(function (resolver) {
      var feito = false;
      function mandar(botao) {
        var tk = tokenCaptcha("captcha-email-cod");
        if (tk === "") { $("email-cod-passo1").hidden = false; aviso(av, "Conclua a verificação “Não sou um robô” e toque em Enviar o código."); return; }
        ocupado(botao, true, "Enviando…");
        sb.auth.signInWithOtp({ email: conta.email, options: { shouldCreateUser: false, captchaToken: tk, emailRedirectTo: location.href } }).then(function (r) {
          ocupado(botao, false); renovarCaptcha("captcha-email-cod");
          if (r.error) { aviso(av, erroCaptcha(r.error)); return; }
          $("email-cod-passo1").hidden = true; $("email-cod-passo2").hidden = false;
          aviso(av, "Enviamos um código para " + conta.email + ". Pode levar alguns minutos: confira também o Spam e a aba Promoções.", true);
          campo.focus();
        });
      }
      enviar.onclick = function () { mandar(enviar); };
      deNovo.onclick = function () { $("email-cod-passo1").hidden = false; $("email-cod-passo2").hidden = true; aviso(av, "Conclua a verificação e toque em Enviar o código."); };
      form.onsubmit = function (e) {
        e.preventDefault();
        var cod = campo.value.replace(/\D/g, "");
        if (cod.length < 6) { aviso(av, "Digite o código com todos os números que chegaram no e-mail."); campo.focus(); return; }
        var b = $("email-cod-confirmar");
        ocupado(b, true, "Confirmando…");
        sb.auth.verifyOtp({ email: conta.email, token: cod, type: "email" }).then(function (r) {
          if (r.error) {
            ocupado(b, false);
            aviso(av, /expired|invalid/i.test(r.error.message || "") ? "Código errado ou vencido. Confira os números ou peça um novo." : traduzir(r.error));
            return;
          }
          return sb.rpc("marcar_email_verificado").then(function (m) {
            ocupado(b, false);
            if (m.error || !m.data) { aviso(av, "O código foi aceito, mas não deu para salvar agora. Tente de novo em instantes."); return; }
            conta.email_verificado = true; feito = true;
            d.close();
          });
        });
      };
      d.addEventListener("close", function fim() { d.removeEventListener("close", fim); resolver(feito); });
      d.showModal();
      enviar.focus();
    });
  }

  window.abanoConta = { sb: sb, completarEstado: completarEstado, destino: destino, enviarFoto: enviarFoto, apagarFoto: apagarFoto, traduzir: traduzir, enquadrar: enquadrar, garantirEmail: garantirEmail };
})();
