/* Abanô — aplicativo instalável e avisos no celular.
   - registra o sw.js (recebe os avisos com o site fechado);
   - convite para instalar, com o caminho certo para cada aparelho;
   - painel "Avisos no celular": <div data-app-painel></div>;
   - botão de instalar: <div data-app-instalar></div>.
   O banco fica em supabase/avisos_celular.sql. Usa window.abanoConta quando a página tem login. */
(function () {
  "use strict";
  var CHAVE_DONO = "abano-avisos-conta", CHAVE_DIA = "abano-avisos-dia", CHAVE_ADIAR = "abano-app-adiar", DIA = 864e5;
  var ua = navigator.userAgent;
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var dentroDeApp = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Line\//i.test(ua);
  var modoApp = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  var registro = null, pedido = null;   // pedido = janela de instalação do navegador (Android/computador)

  function ler(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function guardar(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function banco() { return window.abanoConta && window.abanoConta.sb; }
  function aceitaAvisos() { return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; }

  var pronto = !("serviceWorker" in navigator) || !window.isSecureContext ? Promise.resolve(null)
    : navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then(function () { return navigator.serviceWorker.ready; })
      .then(function (r) { registro = r; return r; }).catch(function () { return null; });

  addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); pedido = e; desenharInstalar(); desenharConvite(); });
  addEventListener("appinstalled", function () { pedido = null; modoApp = true; desenharInstalar(); fecharConvite(); });

  // ---------- Avisos ----------
  function usuario() {
    var sb = banco();
    return sb ? sb.auth.getSession().then(function (r) { return r.data.session ? r.data.session.user.id : null; }) : Promise.resolve(null);
  }
  function inscricao() { return pronto.then(function (r) { return r && r.pushManager ? r.pushManager.getSubscription() : null; }); }
  function bytes(s) {
    var b = atob(s.replace(/-/g, "+").replace(/_/g, "/")), a = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }
  function chamar(f, d) { return banco().rpc(f, d || {}).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function gravar(s, uid) {
    var j = s.toJSON();
    return chamar("push_inscrever", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth }).then(function () {
      guardar(CHAVE_DONO, uid); guardar(CHAVE_DIA, String(Date.now()));
    });
  }
  function estado() { return inscricao().then(function (s) { return chamar("push_estado", { p_endpoint: s ? s.endpoint : null }).then(function (e) { e.endpoint = s ? s.endpoint : null; return e; }); }); }
  // Precisa ser chamado direto do toque: o iPhone só mostra a pergunta assim
  function ligar(publica) {
    return Promise.resolve(Notification.requestPermission()).then(function (p) {
      if (p !== "granted") throw new Error(p === "denied" ? "negado" : "fechou");
      return pronto;
    }).then(function (r) {
      if (!r) throw new Error("sem-sw");
      return r.pushManager.getSubscription().then(function (s) {
        var criar = function () { return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publica) }); };
        return s ? s.unsubscribe().then(criar) : criar();
      });
    }).then(function (s) { return usuario().then(function (u) { return gravar(s, u); }); });
  }
  function desligar() {
    var feito = inscricao().then(function (s) {
      guardar(CHAVE_DONO, null); guardar(CHAVE_DIA, null);
      if (!s) return;
      var fim = function () { return s.unsubscribe(); };
      return banco() ? Promise.resolve(banco().rpc("push_sair", { p_endpoint: s.endpoint })).then(fim, fim) : fim();
    }).catch(function () {});
    // Sem internet, não segura quem está saindo da conta
    return Promise.race([feito, new Promise(function (ok) { setTimeout(ok, 4000); })]);
  }
  // Ao abrir o site: mantém o aparelho em dia. Se outra pessoa entrou neste
  // aparelho, os avisos são desligados até ela mesma escolher ligar.
  function sincronizar() {
    if (!banco() || !aceitaAvisos()) return;
    Promise.all([usuario(), inscricao()]).then(function (x) {
      var u = x[0], s = x[1];
      if (!u || !s) return;
      if (ler(CHAVE_DONO) !== u) return s.unsubscribe();
      if (Date.now() - Number(ler(CHAVE_DIA) || 0) > DIA) return gravar(s, u);
    }).catch(function () {});
  }

  // ---------- Desenho ----------
  var SINO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.6 2.4H4.4z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg>';
  function el(html) { var d = document.createElement("div"); d.innerHTML = html; return d.firstElementChild; }
  function erro(e) {
    var m = e && e.message;
    return m === "negado" ? "Os avisos estão bloqueados. Libere as notificações do Abanô nos ajustes do aparelho ou do navegador e tente de novo."
      : m === "fechou" ? "Você fechou a pergunta. Toque de novo quando quiser ligar."
      : "Não deu para ligar os avisos agora. Confira a internet e tente de novo.";
  }

  var OPCOES = [
    ["interacoes", "Comentários, respostas e marcações", "Também convites de clube e adoção"],
    ["mensagens", "Mensagens", "O texto da mensagem não aparece no aviso"],
    ["curtidas", "Curtidas e novos seguidores", "Agrupados, e nunca entre 22h e 8h"],
    ["clubes", "Novidades dos meus clubes", "No máximo um resumo por dia, às 18h"]
  ];
  function painel(caixa) {
    if (!aceitaAvisos()) {
      caixa.innerHTML = '<p>' + (ios && !modoApp
        ? 'No iPhone, os avisos funcionam depois de instalar o Abanô na Tela de Início. <a href="/aplicativo.html">Ver como instalar</a>.'
        : 'Este navegador não recebe avisos. <a href="/aplicativo.html">Veja como instalar o Abanô</a>.') + "</p>";
      return;
    }
    caixa.innerHTML = '<p>Carregando…</p>';
    usuario().then(function (u) {
      if (!u) { caixa.innerHTML = '<p><a href="/entrar.html">Entre na sua conta</a> para ligar os avisos neste aparelho.</p>'; return; }
      return estado().then(function (e) { desenharPainel(caixa, e); });
    }).catch(function () { caixa.innerHTML = "<p>Os avisos no celular ficam disponíveis em breve.</p>"; });
  }
  function desenharPainel(caixa, e) {
    if (!e.publica) { caixa.innerHTML = "<p>Os avisos no celular ficam disponíveis em breve.</p>"; return; }
    var ligado = e.ligado && Notification.permission === "granted";
    caixa.innerHTML = "<p>" + (ligado ? "Os avisos estão <b>ligados</b> neste aparelho." : "Saiba na hora quando alguém comentar, responder ou mandar mensagem.") + "</p>" +
      (ligado ? '<fieldset class="app-opcoes"><legend>O que você quer receber</legend>' + OPCOES.map(function (o) {
        return '<label><input type="checkbox" name="' + o[0] + '"' + (e[o[0]] ? " checked" : "") + "><span>" + o[1] + "<small>" + o[2] + "</small></span></label>";
      }).join("") + "</fieldset>" : "") +
      '<div class="app-botoes">' + (ligado
        ? '<button type="button" class="btn btn-sec" data-testar>Enviar aviso de teste</button><button type="button" class="link-botao" data-desligar>Desligar neste aparelho</button>'
        : '<button type="button" class="btn" data-ligar>' + SINO + "Ligar avisos</button>") +
      '</div><p class="app-msg" role="status"></p>';
    var msg = caixa.querySelector(".app-msg");
    function acao(sel, f) { var b = caixa.querySelector(sel); if (b) b.addEventListener("click", function () { b.disabled = true; msg.textContent = ""; f(b); }); }
    acao("[data-ligar]", function (b) {
      ligar(e.publica).then(function () { painel(caixa); }).catch(function (x) { b.disabled = false; msg.textContent = erro(x); });
    });
    acao("[data-desligar]", function () { desligar().then(function () { painel(caixa); }); });
    acao("[data-testar]", function (b) {
      chamar("push_testar", { p_endpoint: e.endpoint }).then(function () { msg.textContent = "Pronto! O aviso de teste chega em até 1 minuto. Pode fechar o Abanô e esperar."; })
        .catch(function () { b.disabled = false; msg.textContent = "Não deu para enviar o teste agora. Tente de novo."; });
    });
    caixa.querySelectorAll(".app-opcoes input").forEach(function (i) {
      i.addEventListener("change", function () {
        var v = {}; OPCOES.forEach(function (o) { v["p_" + o[0]] = caixa.querySelector('[name="' + o[0] + '"]').checked; });
        msg.textContent = "Salvando…";
        chamar("push_preferencias", v).then(function () { msg.textContent = "Preferência salva."; })
          .catch(function () { i.checked = !i.checked; msg.textContent = "Não deu para salvar. Tente de novo."; });
      });
    });
  }

  function instalar() {
    if (!pedido) return;
    var p = pedido; pedido = null;
    p.prompt();
    p.userChoice.then(function (r) { if (r.outcome !== "accepted") adiar("instalar"); fecharConvite(); desenharInstalar(); });
  }
  function desenharInstalar() {
    document.querySelectorAll("[data-app-instalar]").forEach(function (c) {
      c.innerHTML = modoApp ? "<p><b>O Abanô já está instalado neste aparelho.</b></p>"
        : pedido ? '<button type="button" class="btn">Instalar o Abanô</button>' : "";
      var b = c.querySelector("button"); if (b) b.addEventListener("click", instalar);
    });
  }

  // ---------- Convites (um de cada vez; "Agora não" some por 14 dias) ----------
  var convite = null;
  function adiar(qual) { guardar(CHAVE_ADIAR + "-" + qual, String(Date.now() + 14 * DIA)); }
  function adiado(qual) { return Number(ler(CHAVE_ADIAR + "-" + qual) || 0) > Date.now(); }
  function fecharConvite() { if (convite) { convite.remove(); convite = null; } }
  function mostrarConvite(qual, titulo, texto, botao, aoTocar) {
    fecharConvite();
    convite = el('<section class="app-convite" aria-label="' + titulo + '"><img src="/icone-192.png" alt="" width="48" height="48"><div class="app-convite-txt"><b>' + titulo + "</b><span>" + texto + '</span></div><div class="app-convite-acoes"><button type="button" class="btn">' + botao + '</button><button type="button" class="link-botao" data-nao>Agora não</button></div></section>');
    var c = convite;
    c.querySelector("[data-nao]").addEventListener("click", function () { adiar(qual); fecharConvite(); });
    c.querySelector(".btn").addEventListener("click", function () { aoTocar(c); });
    document.body.appendChild(c);
  }
  function desenharConvite() {
    if (modoApp || convite || adiado("instalar") || !document.querySelector("main.com")) return;
    if (!/Android|iPhone|iPad|iPod/.test(ua) && !ios) return;   // no computador, só pela página do aplicativo
    if (pedido) mostrarConvite("instalar", "Instale o Abanô no seu celular", "Grátis, leve e sem loja de aplicativos.", "Instalar", instalar);
    else if (ios || dentroDeApp) mostrarConvite("instalar", "Tenha o Abanô no seu celular", "Grátis e sem loja de aplicativos.", "Ver como", function () { location.href = "/aplicativo.html"; });
  }
  // Depois de publicar ou comentar: o melhor momento para oferecer os avisos
  function convidarAvisos(aoAbrir) {
    if (!banco()) return;
    if (!aceitaAvisos()) { desenharConvite(); return; }
    if (adiado("avisos")) return;
    if (Notification.permission === "denied") return;
    estado().then(function (e) {
      if (!e.publica || (e.ligado && Notification.permission === "granted")) return;
      if (aoAbrir && convite) return;
      mostrarConvite("avisos", aoAbrir ? "Ligue os avisos no celular" : "Quer saber quando responderem?", aoAbrir ? "Toque em Ligar avisos e depois em Permitir." : "O Abanô avisa no seu celular.", "Ligar avisos", function (c) {
        var b = c.querySelector(".btn"), t = c.querySelector("span");
        b.disabled = true;
        ligar(e.publica).then(function () {
          c.querySelector("b").textContent = "Avisos ligados! 🐾"; t.textContent = "Você escolhe o que recebe em Minha conta.";
          c.querySelector(".app-convite-acoes").remove();
          setTimeout(function () { if (convite === c) fecharConvite(); }, 4000);
        }).catch(function (x) { b.disabled = false; t.textContent = erro(x); });
      });
    }).catch(function () {});
  }

  // Ao abrir o aplicativo instalado: primeiro entrar na conta, depois ligar os avisos
  function convidarAoAbrir() {
    if (!modoApp || convite || !banco() || !document.querySelector("main.com") || document.querySelector("dialog[open]")) return;
    usuario().then(function (u) {
      if (convite) return;
      if (u) {
        // Na tela de notificações o painel já tem o botão de ligar
        if (aceitaAvisos() && !/[?&]v=notificacoes/.test(location.search)) convidarAvisos(true);
        return;
      }
      if (adiado("entrar")) return;
      mostrarConvite("entrar", "Entre na sua conta", "Assim você vê o sininho e pode receber avisos no celular.", "Entrar", function () {
        location.href = "/entrar.html?volta=" + encodeURIComponent("/comunidade/");
      });
    }).catch(function () {});
  }

  function iniciar() {
    document.querySelectorAll("[data-app-painel]").forEach(painel);
    desenharInstalar();
    sincronizar();
    if (document.querySelector("main.com")) setTimeout(modoApp ? convidarAoAbrir : desenharConvite, modoApp ? 1800 : 6000);
  }

  // ---------- Arrastar para baixo para atualizar (só no aplicativo instalado, que não tem o botão do navegador) ----------
  function iniciarPuxar() {
    if (!modoApp || !("ontouchstart" in window)) return;
    var LIMITE = 72, y0 = null, x0 = 0, dist = 0, ind = null, girando = false;
    var est = document.createElement("style");
    est.textContent = ".puxar-atualizar{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:3000;width:42px;height:42px;margin-left:-21px;display:grid;place-items:center;border-radius:50%;background:#fff;color:#D10F5E;box-shadow:0 4px 16px rgba(80,0,40,.22);pointer-events:none;opacity:0;transform:translateY(-60px)}"
      + ".puxar-atualizar svg{width:22px;height:22px}.puxar-atualizar.pronto{background:#D10F5E;color:#fff}"
      + ".puxar-atualizar.solto{transition:transform .2s ease-out,opacity .2s ease-out}.puxar-atualizar.girando svg{animation:puxar-gira .8s linear infinite}"
      + "@keyframes puxar-gira{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.puxar-atualizar.girando svg{animation:none}}"
      + "html{overscroll-behavior-y:contain}";
    document.head.appendChild(est);
    function rolando(el) {
      for (; el && el !== document.body; el = el.parentElement) if (el.scrollTop > 0) return true;
      return false;
    }
    function mostrar(px, rot) {
      if (!ind) {
        ind = document.createElement("div"); ind.className = "puxar-atualizar"; ind.setAttribute("aria-hidden", "true");
        ind.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>';
        document.body.appendChild(ind);
      }
      ind.classList.remove("solto");
      ind.style.opacity = Math.min(px / LIMITE, 1);
      ind.style.transform = "translateY(" + (px - 50) + "px) rotate(" + rot + "deg)";
      ind.classList.toggle("pronto", px >= LIMITE);
    }
    addEventListener("touchstart", function (e) {
      y0 = null; dist = 0;
      if (girando || e.touches.length !== 1 || scrollY > 0 || document.querySelector("dialog[open]") || rolando(e.target)) return;
      y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
    }, { passive: true });
    addEventListener("touchmove", function (e) {
      if (y0 == null) return;
      var dy = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0);
      if (dy <= 0 || dx > dy) { if (dist === 0) y0 = null; return; }
      dist = Math.min(dy * 0.5, LIMITE + 30);
      mostrar(dist, dist * 4);
    }, { passive: true });
    addEventListener("touchend", function () {
      if (y0 == null || !ind) { y0 = null; return; }
      y0 = null;
      ind.classList.add("solto");
      if (dist >= LIMITE) {
        girando = true; ind.classList.add("girando");
        ind.style.transform = "translateY(" + (LIMITE - 50) + "px)";
        setTimeout(function () { location.reload(); }, 250);
      } else { ind.style.opacity = 0; ind.style.transform = "translateY(-60px)"; }
      dist = 0;
    }, { passive: true });
  }

  window.abanoApp = { painel: painel, convidarAvisos: convidarAvisos, desligar: desligar, ios: ios, dentroDeApp: dentroDeApp };
  if (document.readyState === "complete") { iniciar(); iniciarPuxar(); } else addEventListener("DOMContentLoaded", function () { iniciar(); iniciarPuxar(); });
})();
