/* Abanô Care: painel da clínica (etapa 1: entrar, cadastrar a clínica, equipe, unidades e dados).
   Os dados passam por window.CareDados (dados.js), que tem a versão real e a de demonstração. */
(function () {
  "use strict";

  var D = window.CareDados;
  var $ = function (id) { return document.getElementById(id); };
  var estado = { eu: null, empresas: [], empresa: null, unidades: [], unidade: null, equipe: [], convites: [] };

  var TIPOS = { clinica: "Clínica veterinária", hospital: "Hospital veterinário", petshop: "Pet shop", banho_tosa: "Banho e tosa", adestramento: "Adestramento", hospedagem: "Hotel e hospedagem", outro: "Outro" };
  var PERM = window.CarePermissoes, PAPEIS = PERM.FUNCOES;
  var PLANOS = { teste: "Teste", start: "Start", pro: "Pro", business: "Business", suspenso: "Suspenso" };
  var UFS = "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");

  // ---------- Utilidades ----------
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function icone(n) { return '<svg class="cc-icone" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function opcoes(mapa, atual, vazio) {
    var h = vazio != null ? '<option value="">' + esc(vazio) + "</option>" : "";
    Object.keys(mapa).forEach(function (k) { h += '<option value="' + esc(k) + '"' + (k === atual ? " selected" : "") + ">" + esc(mapa[k]) + "</option>"; });
    return h;
  }
  function opcoesUF(atual) {
    var m = {}; UFS.forEach(function (u) { m[u] = u; });
    return opcoes(m, atual, "Escolha");
  }
  function soDigitos(v) { return String(v || "").replace(/\D/g, ""); }
  function telefone(v) {
    var d = soDigitos(v);
    if (d.length === 11) return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
    if (d.length === 10) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    return d;
  }
  function data(iso) {
    if (!iso) return "";
    var m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/); // data sem hora (ex.: vacina): sem fuso, para não voltar um dia
    return m ? m[3] + "/" + m[2] + "/" + m[1] : new Date(iso).toLocaleDateString("pt-BR");
  }
  function traduzir(e) {
    var c = (e && e.code) || "", m = String((e && e.message) || "").toLowerCase();
    if (c === "P0001" && e.message) return e.message;
    if (m.indexOf("failed to fetch") > -1 || m.indexOf("network") > -1) return "Sem conexão com o servidor. Confira a internet e tente de novo.";
    if (m.indexOf("jwt") > -1 || c === "PGRST301" || c === "PGRST303") return "Sua sessão expirou. Saia e entre de novo.";
    if (c === "42501" || m.indexOf("row-level security") > -1 || m.indexOf("permission denied") > -1) return "O seu acesso não permite isso. Fale com o dono ou a administração.";
    if (c === "PGRST116") return "O seu acesso não permite isso, ou o registro não existe mais.";
    if (c === "23514") return e.message && c === "23514" && e.message.indexOf("letras") > -1 ? e.message : "Algum campo está fora do formato. Confira e tente de novo.";
    if (c === "PGRST106" || m.indexOf("schema must be one of") > -1) return "O Abanô Care ainda não foi ativado no servidor. Use a demonstração enquanto isso.";
    return "Não deu certo agora. Tente de novo em instantes." + (c ? " (código " + c + ")" : "");
  }
  function aviso(alvo, tipo, texto) {
    var ic = { sucesso: "check", erro: "alerta", atencao: "alerta", info: "sino" }[tipo];
    alvo.innerHTML = texto ? '<div class="cc-alerta cc-alerta-' + tipo + '">' + icone(ic) + "<span>" + texto + "</span></div>" : "";
  }
  function ocupado(botao, sim, texto) {
    if (sim) { botao.dataset.texto = botao.innerHTML; botao.disabled = true; botao.textContent = texto || "Salvando…"; }
    else { botao.disabled = false; if (botao.dataset.texto) botao.innerHTML = botao.dataset.texto; }
  }
  function meuAcesso() { return estado.equipe.filter(function (q) { return q.usuario === estado.eu.id; })[0] || null; }
  function nomesFuncoes(q) { return PERM.funcoes(q).map(function (f) { return PAPEIS[f] || f; }).join(" · "); }
  function ehDono() { var m = meuAcesso(); return !!m && m.papel === "dono"; }
  function gestor() { return PERM.total(meuAcesso()); }
  // O que eu vejo e edito. O banco confere tudo de novo: aqui só evita mostrar botão que não funciona.
  function ve(modulo) { return PERM.nivel(meuAcesso(), modulo) > 0; }
  function edita(modulo) { return !travada() && PERM.nivel(meuAcesso(), modulo) > 1; }
  function travada() { return !!(estado.assinatura && estado.assinatura.bloqueada); }   // prazo terminou: só consulta
  function semAcesso(t, titulo) {
    t.innerHTML = cabeca(estado.empresa.nome, titulo) + '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>O seu acesso não inclui esta área. Se precisar dela, fale com o dono ou a administração.</span></div>";
  }
  function soLeitura(form) {   // quem só vê: mostra os dados, sem botão de salvar
    form.querySelectorAll("input, select, textarea").forEach(function (c) { c.disabled = true; });
    form.querySelectorAll("button").forEach(function (b) { b.remove(); });
  }
  function mostrar(id) {
    ["tela-carregando", "tela-entrar", "tela-aceite", "tela-email", "tela-boas-vindas", "painel"].forEach(function (t) { $(t).hidden = t !== id; });
  }

  // ---------- Início ----------
  function iniciar() {
    $("faixa-demo").hidden = !D.demo;
    $("e-estado").innerHTML = opcoesUF("");
    D.sessao().then(function (eu) {
      if (!eu) { mostrar("tela-entrar"); return; }
      estado.eu = eu;
      D.aoSair(function () { location.reload(); });
      estado.acesso = D.registrarAcesso();
      return D.marcarSeVeioPorEmail().then(function () { return conferirConta(); });
    }).catch(function (e) {
      mostrar("tela-entrar");
      var c = document.querySelector("#tela-entrar .cc-cartao");
      var div = document.createElement("div"); c.insertBefore(div, c.children[2]);
      aviso(div, "erro", esc(traduzir(e)));
    });
  }

  // Antes do painel: aceite da política e e-mail confirmado (Google já vem confirmado)
  function conferirConta() {
    var eu = estado.eu;
    return D.minhaConta().then(function (c) {
      if (!c.ativa) {
        // Criou a conta pelo Care com e-mail: o aceite já foi dado no formulário
        if (eu.meta && eu.meta.care_versao) return D.aceitarTermos(eu.meta.care_versao, false).then(conferirConta);
        return pedirAceite();
      }
      if (c.verificado === false) return pedirEmail();   // undefined = banco sem o 003: não bloqueia
      return carregarEmpresas();
    });
  }

  // ---------- Confirmar o e-mail com um código ----------
  var CAPTCHA = typeof TURNSTILE_CHAVE_SITE !== "undefined" && TURNSTILE_CHAVE_SITE ? TURNSTILE_CHAVE_SITE : "";
  var captchaId = null, captchaCarregando = null;
  function prepararCaptcha() {
    var el = $("captcha-email");
    if (!CAPTCHA || D.demo || captchaId != null) return;
    el.hidden = false;
    if (!captchaCarregando) captchaCarregando = new Promise(function (ok, falha) {
      var s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true; s.onload = ok; s.onerror = falha;
      document.head.appendChild(s);
    });
    captchaCarregando.then(function () {
      captchaId = window.turnstile.render(el, { sitekey: CAPTCHA, language: "pt-br", theme: "light", size: "flexible" });
    }, function () { el.textContent = "Não deu para carregar a verificação contra robôs. Recarregue a página."; });
  }
  function pedirEmail() {
    var email = estado.eu.email, f = $("form-email"), msg = $("email-msg");
    $("email-endereco").textContent = email;
    mostrar("tela-email");
    prepararCaptcha();
    function passo(n) { $("email-passo1").hidden = n !== 1; f.hidden = n !== 2; }
    $("email-enviar").onclick = function () {
      var b = this, tk;
      if (CAPTCHA && !D.demo) {
        tk = window.turnstile && captchaId != null ? window.turnstile.getResponse(captchaId) || "" : "";
        if (!tk) { aviso(msg, "erro", "Conclua a verificação “Não sou um robô” e toque em Enviar o código."); return; }
      }
      ocupado(b, true, "Enviando…");
      D.enviarCodigo(email, tk).then(function () {
        ocupado(b, false); passo(2);
        aviso(msg, "sucesso", "Enviamos um código para " + esc(email) + ".");
        f.codigo.focus();
      }).catch(function (x) {
        ocupado(b, false);
        if (window.turnstile && captchaId != null) window.turnstile.reset(captchaId);
        aviso(msg, "erro", /captcha/i.test(x.message || "") ? "Conclua a verificação “Não sou um robô” e tente de novo." : esc(traduzir(x)));
      });
    };
    $("email-de-novo").onclick = function () {
      if (window.turnstile && captchaId != null) window.turnstile.reset(captchaId);
      passo(1); aviso(msg, "info", "Conclua a verificação e toque em Enviar o código.");
    };
    f.onsubmit = function (e) {
      e.preventDefault();
      var cod = f.codigo.value.replace(/\D/g, "");
      if (cod.length < 6) { aviso(msg, "erro", "Digite o código com todos os números que chegaram no e-mail."); f.codigo.focus(); return; }
      var b = f.querySelector("[type=submit]");
      ocupado(b, true, "Confirmando…");
      D.confirmarCodigo(email, cod).then(function (ok) {
        ocupado(b, false);
        if (!ok) { aviso(msg, "erro", "O código foi aceito, mas não deu para salvar agora. Tente de novo em instantes."); return; }
        aviso(msg, "", "");
        mostrar("tela-carregando");
        return carregarEmpresas();
      }).catch(function (x) {
        ocupado(b, false);
        aviso(msg, "erro", /expired|invalid/i.test(x.message || "") ? "Código errado ou vencido. Confira os números ou peça um novo." : esc(traduzir(x)));
      });
    };
    passo(1);
  }

  // Conta nova pelo Google (ou conta antiga sem aceite): aceite da política e, se quiser, a comunidade
  function pedirAceite() {
    var f = $("form-aceite");
    $("aceite-nome").textContent = estado.eu.nome && estado.eu.nome.indexOf("@") < 0 ? ", " + estado.eu.nome.split(" ")[0] : "";
    try { f.comunidade.checked = sessionStorage.getItem("care-comunidade") === "1"; } catch (x) {}
    mostrar("tela-aceite");
    f.onsubmit = function (e) {
      e.preventDefault();
      if (!f.aceite.checked) { aviso($("aceite-msg"), "erro", "Para continuar, marque que leu a Política de privacidade e tem 18 anos ou mais."); f.aceite.focus(); return; }
      var b = f.querySelector("[type=submit]");
      ocupado(b, true, "Salvando…");
      D.aceitarTermos(VERSAO_POLITICA, f.comunidade.checked).then(function () {
        try { sessionStorage.removeItem("care-comunidade"); } catch (x) {}
        mostrar("tela-carregando");
        return conferirConta();
      }).catch(function (x) { ocupado(b, false); aviso($("aceite-msg"), "erro", esc(traduzir(x))); });
    };
  }

  function carregarEmpresas(escolher) {
    return Promise.all([D.empresas(), D.meusConvites().catch(function () { return []; })]).then(function (r) {
      estado.empresas = r[0]; estado.convites = r[1];
      if (!estado.empresas.length) { boasVindas(); return; }
      var guardada = escolher || localStorage.getItem("care-empresa");
      estado.empresa = estado.empresas.filter(function (e) { return e.id === guardada; })[0] || estado.empresas[0];
      return abrirEmpresa();
    }).catch(function (e) {
      boasVindas();
      aviso($("e-msg"), "erro", esc(traduzir(e)));
    });
  }

  function boasVindas() {
    mostrar("tela-boas-vindas");
    var tem = estado.convites.length > 0;
    $("bv-convites").hidden = !tem;
    $("bv-titulo").textContent = tem ? "Ou cadastre a sua empresa: como ela se chama?" : "Como se chama a sua empresa?";
    $("bv-lista").innerHTML = listaConvites();
    irEtapa(1);
  }

  function listaConvites() {
    return estado.convites.map(function (c) {
      return '<div class="convite"><div><b>' + esc(c.nome) + "</b>" + esc(TIPOS[c.tipo] || "") +
        (c.cidade ? " · " + esc(c.cidade) + (c.estado ? "/" + esc(c.estado) : "") : "") + " · como " + esc(PAPEIS[c.papel] || c.papel) + "</div>" +
        '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" data-convite="' + esc(c.empresa) + '" data-aceitar="1">Aceitar</button>' +
        '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-convite="' + esc(c.empresa) + '" data-aceitar="0">Recusar</button></div>';
    }).join("");
  }

  function responderConvite(botao) {
    var aceitar = botao.dataset.aceitar === "1";
    if (!aceitar && !confirm("Recusar este convite? A empresa vai precisar convidar você de novo.")) return;
    ocupado(botao, true, aceitar ? "Entrando…" : "Recusando…");
    D.responderConvite(botao.dataset.convite, aceitar).then(function () {
      if (aceitar) location.hash = "inicio";
      return carregarEmpresas(aceitar ? botao.dataset.convite : null);
    }).catch(function (e) { ocupado(botao, false); alert(traduzir(e)); });
  }

  // ---------- Cadastro em etapas: Empresa → Segmento → Dados → Conclusão ----------
  // Cada segmento terá o próprio painel. Por enquanto só o de clínica/hospital está completo;
  // os outros já entram com o básico (agenda, clientes, equipe…) e o resto aparece como "Em breve".
  var SEGMENTOS = {
    clinica: { nome: "Clínica veterinária / Hospital", icone: "estetoscopio", pronto: true },
    petshop: { nome: "Pet shop", icone: "loja" },
    banho_tosa: { nome: "Banho e tosa", icone: "tesoura" },
    hospedagem: { nome: "Hotel / Creche pet", icone: "hotel" },
    adestramento: { nome: "Adestramento / Treinamento", icone: "capelo" },
    outro: { nome: "Outros serviços pet", icone: "grade" }
  };
  function segmentoDe(tipo) { return tipo === "hospital" ? "clinica" : (SEGMENTOS[tipo] ? tipo : "outro"); }
  function ehClinica() { return !!estado.empresa && segmentoDe(estado.empresa.tipo) === "clinica"; }

  var cadastro = { etapa: 1, segmento: null, criada: null };
  $("segmentos").innerHTML = Object.keys(SEGMENTOS).map(function (k) {
    var g = SEGMENTOS[k];
    return '<label class="seg-card"><input type="radio" name="segmento" value="' + k + '">' +
      '<span class="seg-icone">' + icone(g.icone) + "</span><span class=\"seg-nome\">" + esc(g.nome) + "</span>" +
      (g.pronto ? "" : '<span class="seg-breve">Painel em breve</span>') + '<span class="seg-check" aria-hidden="true">' + icone("check") + "</span></label>";
  }).join("");
  $("segmentos").addEventListener("change", function (ev) {
    cadastro.segmento = ev.target.value;
    aviso($("e-msg"), "", "");
  });

  function irEtapa(n) {
    cadastro.etapa = n;
    document.querySelectorAll("#form-empresa .etapa").forEach(function (sec) { sec.hidden = Number(sec.dataset.etapa) !== n; });
    document.querySelectorAll("#etapas li").forEach(function (li) {
      var k = Number(li.dataset.n);
      li.className = k < n ? "feita" : k === n ? "atual" : "";
      li.querySelector(".bolinha").innerHTML = k < n ? icone("check") : String(k);
      if (k === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    $("e-voltar").hidden = n === 1 || n === 4;
    var seguir = $("e-seguir");
    seguir.innerHTML = n === 3 ? "Cadastrar" : n === 4 ? "Abrir o painel" : 'Continuar <svg class="cc-icone" aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    if (n === 3) $("subtipo").hidden = cadastro.segmento !== "clinica";
    aviso($("e-msg"), "", "");
    var foco = n === 1 ? $("e-nome") : n === 2 ? (document.querySelector("#segmentos input:checked") || document.querySelector("#segmentos input")) : n === 3 ? $("e-whatsapp") : $("pronto-titulo");
    if (foco) { if (n === 4) foco.setAttribute("tabindex", "-1"); foco.focus(); }
  }
  $("e-voltar").addEventListener("click", function () { irEtapa(cadastro.etapa - 1); });

  $("form-empresa").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var msg = $("e-msg"), botao = $("e-seguir");
    if (cadastro.etapa === 1) {
      var nome = $("e-nome").value.trim();
      $("e-nome").parentNode.classList.toggle("com-erro", nome.length < 2);
      if (nome.length < 2) { aviso(msg, "erro", "Preencha o nome da empresa."); $("e-nome").focus(); return; }
      return irEtapa(2);
    }
    if (cadastro.etapa === 2) {
      if (!cadastro.segmento) { aviso(msg, "erro", "Escolha o ramo da empresa."); document.querySelector("#segmentos input").focus(); return; }
      return irEtapa(3);
    }
    if (cadastro.etapa === 4) { ocupado(botao, true, "Abrindo…"); return carregarEmpresas(cadastro.criada.id); }
    var zap = soDigitos($("e-whatsapp").value);
    if (zap && (zap.length < 10 || zap.length > 11)) { aviso(msg, "erro", "Confira o WhatsApp: DDD e número, por exemplo (13) 99999-0000."); $("e-whatsapp").focus(); return; }
    var tipo = cadastro.segmento === "clinica" ? (document.querySelector("input[name=subtipo]:checked") || {}).value || "clinica" : cadastro.segmento;
    ocupado(botao, true, "Cadastrando…");
    D.criarEmpresa({ nome: $("e-nome").value.trim(), tipo: tipo, whatsapp: zap ? "55" + zap : null, cidade: $("e-cidade").value.trim() || null, estado: $("e-estado").value || null, criado_por: estado.eu.id })
      .then(function (e) {
        cadastro.criada = e; ocupado(botao, false);
        var g = SEGMENTOS[segmentoDe(e.tipo)];
        $("pronto-titulo").textContent = e.nome + " está no Abanô Care";
        $("pronto-texto").innerHTML = g.pronto
          ? "<p>O painel de <b>" + esc(TIPOS[e.tipo]) + "</b> está pronto: agenda, clientes e pacientes, prontuário com receita, vacinas e exames.</p><p>Próximo passo: chamar a equipe e cadastrar os serviços. O painel mostra o caminho. Se já usam outro programa, dá para trazer tutores, pacientes, vacinas e consultas.</p>"
          : "<p>O painel de <b>" + esc(g.nome) + "</b> está sendo construído. Enquanto isso, vocês já podem usar a agenda, os clientes e os pets, a Conexão Abanô, os serviços e a equipe.</p><p>As partes próprias do seu ramo aparecem no menu como <b>Em breve</b>, e avisamos quando chegarem.</p>";
        irEtapa(4);
      })
      .catch(function (e) {
        ocupado(botao, false);
        // Recusado pelo banco: confere se falta o aceite ou o e-mail confirmado antes de culpar o papel
        var c = (e && e.code) || "", m = String((e && e.message) || "").toLowerCase();
        if (c === "42501" || m.indexOf("row-level security") > -1) {
          return D.minhaConta().then(function (k) {
            if (!k.ativa || k.verificado === false) { mostrar("tela-carregando"); return conferirConta(); }
            aviso(msg, "erro", "A sua conta ainda não pode cadastrar empresas. Saia, entre de novo e tente outra vez. Se continuar, fale com o suporte do Abanô.");
          }).catch(function () { aviso(msg, "erro", esc(traduzir(e))); });
        }
        aviso(msg, "erro", esc(traduzir(e)));
      });
  });

  // Menu de cada segmento: telas que já existem e o que vem depois ("Em breve")
  var BREVE = {
    clinica: [],
    hospedagem: [["Reservas", "agenda"], ["Check-in / Check-out", "entrar"], ["Rotina dos pets", "pata"]],
    banho_tosa: [["Pacotes", "estoque"]],
    petshop: [["Vendas", "loja"]],
    adestramento: [["Planos e turmas", "capelo"]],
    outro: []
  };
  function montarMenu() {
    var seg = segmentoDe(estado.empresa.tipo), clin = seg === "clinica";
    var link = function (tela, ic, rot) { return '<a href="#' + tela + '" data-tela="' + tela + '"><svg class="cc-icone" aria-hidden="true"><use href="#i-' + ic + '"/></svg>' + rot + "</a>"; };
    var grupo = function (nome, dentro) { return dentro ? '<span class="cc-menu-grupo">' + nome + "</span>" + dentro : ""; };
    var html = grupo("Dia a dia", link("inicio", "casa", "Início") + (ve("agenda") ? link("agenda", "agenda", "Agenda") + link("fila", "fila", "Fila") : "") + (clinico() ? link("atendimentos", "prontuario", "Atendimentos") : "") + (podeLembrar() ? link("lembretes", "sino", "Lembretes") : "") +
        BREVE[seg].map(function (b) { return '<a class="breve" aria-disabled="true" tabindex="-1"><svg class="cc-icone" aria-hidden="true"><use href="#i-' + b[1] + '"/></svg>' + b[0] + '<span class="tag">Em breve</span></a>'; }).join("")) +
      grupo("Cadastros", ve("cadastros") ? link("clientes", "pessoas", "Clientes") + link("pacientes", "pata", clin ? "Pacientes" : "Pets") + link("conexao", "conexao", "Conexão Abanô") : "") +
      grupo("Gestão", (veContas() ? link("contas", "recibo", "Contas") : "") + (ve("financeiro") ? link("financeiro", "financeiro", "Financeiro") : "") + (ve("estoque") ? link("estoque", "estoque", "Estoque") : "") + (veRelatorio() ? link("relatorios", "relatorio", "Relatórios") : "") + link("servicos", "grade", "Serviços")) +
      grupo("Administração", link("equipe", "equipe", "Equipe") + link("unidades", "predio", "Unidades") + link("clinica", "hospital", clin ? "Dados da clínica" : "Dados da empresa") + (gestor() ? (estado.assinatura ? link("plano", "recibo", "Plano") : "") + link("historico", "relogio", "Histórico") : ""));
    $("menu-itens").innerHTML = html;
    marcarMenu(); contarFila(); montarNovo();
    document.querySelectorAll("#menu a").forEach(function (l) { l.title = l.textContent.replace("Em breve", " (em breve)").trim(); });
  }

  // ---------- Painel ----------
  function abrirEmpresa() {
    var aberta = estado.empresa.id;
    (estado.acesso || Promise.resolve()).then(function () { estado.acesso = D.registrarAcesso(aberta); });
    localStorage.setItem("care-empresa", estado.empresa.id);
    return Promise.all([D.unidades(estado.empresa.id), D.equipe(estado.empresa.id), D.assinatura(estado.empresa.id)]).then(function (r) {
      estado.unidades = r[0]; estado.equipe = r[1]; estado.assinatura = r[2];
      var guardada = localStorage.getItem("care-unidade-" + estado.empresa.id);
      var ativas = estado.unidades.filter(function (u) { return u.ativa; });
      estado.unidade = ativas.filter(function (u) { return u.id === guardada; })[0] || ativas[0] || null;
      montarBarra();
      montarMenu(); faixaPlano();
      mostrar("painel");
      rota();
    });
  }

  function montarBarra() {
    $("sel-empresa").innerHTML = estado.empresas.map(function (e) {
      return '<option value="' + esc(e.id) + '"' + (e.id === estado.empresa.id ? " selected" : "") + ">" + esc(e.nome) + "</option>";
    }).join("");
    $("sel-empresa").hidden = estado.empresas.length < 2;
    var ativas = estado.unidades.filter(function (u) { return u.ativa; });
    $("sel-unidade").innerHTML = ativas.map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (estado.unidade && u.id === estado.unidade.id ? " selected" : "") + ">" + esc(u.nome) + "</option>";
    }).join("");
    $("sel-unidade").hidden = ativas.length < 2;
    document.querySelector(".seletores").hidden = $("sel-empresa").hidden && $("sel-unidade").hidden;
    var iniciais = String(estado.eu.nome || "?").trim().split(/\s+/).map(function (x) { return x.charAt(0); }).slice(0, 2).join("").toUpperCase();
    $("quem").innerHTML = '<span class="quem-texto"><b>' + esc(estado.eu.nome) + "</b>" + esc(nomesFuncoes(meuAcesso())) + " · " + esc(estado.empresa.nome) + '</span><span class="avatar" aria-hidden="true">' + esc(iniciais) + "</span>";
    var seg = SEGMENTOS[segmentoDe(estado.empresa.tipo)];
    $("menu-empresa").innerHTML = '<span class="me-icone">' + icone(seg.icone) + '</span><span class="me-texto"><b>' + esc(estado.empresa.nome) + "</b><small>" +
      esc(estado.unidade ? estado.unidade.nome : TIPOS[estado.empresa.tipo] || "") + "</small></span>";
    $("menu-empresa").title = estado.empresa.nome;
  }

  $("sel-empresa").addEventListener("change", function () {
    estado.empresa = estado.empresas.filter(function (e) { return e.id === $("sel-empresa").value; })[0];
    abrirEmpresa();
  });
  $("sel-unidade").addEventListener("change", function () {
    estado.unidade = estado.unidades.filter(function (u) { return u.id === $("sel-unidade").value; })[0];
    localStorage.setItem("care-unidade-" + estado.empresa.id, estado.unidade.id);
    rota();
  });

  var TELAS = { inicio: telaInicio, equipe: telaEquipe, membro: telaMembro, funcionario: telaFuncionario, historico: telaHistorico, plano: telaPlano, unidades: telaUnidades, clinica: telaClinica,
    clientes: telaClientes, cliente: telaCliente, agenda: telaAgenda, fila: telaFila, lembretes: telaLembretes, contas: telaContas, conta: telaConta, financeiro: telaFinanceiro, servicos: telaServicos, estoque: telaEstoque, produto: telaProduto, relatorios: telaRelatorios, atendimentos: telaAtendimentos, atendimento: telaAtendimento, pacientes: telaPacientes, paciente: telaPaciente, conexao: telaConexao, importar: telaImportar };
  var MENU_DE = { produto: "estoque", conta: "contas", cliente: "clientes", paciente: "pacientes", atendimento: "atendimentos", membro: "equipe", funcionario: "equipe" };
  // Área de cada tela (o prontuário tem aviso próprio)
  var AREA = { estoque: ["estoque", "Estoque"], produto: ["estoque", "Produto"], financeiro: ["financeiro", "Financeiro"], agenda: ["agenda", "Agenda"], fila: ["agenda", "Fila"], clientes: ["cadastros", "Clientes"], cliente: ["cadastros", "Cliente"], pacientes: ["cadastros", "Pacientes"], paciente: ["cadastros", "Paciente"], conexao: ["cadastros", "Conexão Abanô"] };
  var telaAtual = "inicio";
  function marcarMenu() {
    var doMenu = MENU_DE[telaAtual] || (telaAtual === "importar" ? "clinica" : telaAtual);
    document.querySelectorAll("#menu a[data-tela]").forEach(function (a) {
      if (a.dataset.tela === doMenu) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
  }
  var guardar = null;   // atendimento aberto com texto: salva antes de trocar de tela
  function rota() {
    if (guardar) { var g = guardar; guardar = null; g(true); }
    var partes = location.hash.slice(1).split("/"), nome = partes[0], param = partes[1] ? decodeURIComponent(partes[1]) : null;
    if (!TELAS[nome] || (MENU_DE[nome] && !param)) nome = "inicio";
    if (!ehClinica() && (nome === "atendimentos" || nome === "atendimento" || nome === "lembretes")) nome = "inicio";
    telaAtual = nome;
    if (nome !== "agenda") prepara = null;
    if (pedido && pedido.tela !== nome) pedido = null;
    marcarMenu(); contarFila();
    fecharMenu();
    if (!(nome === "paciente" && $("tela").querySelector('[data-ficha="' + param + '"]'))) window.scrollTo(0, 0);   // trocar de aba na ficha não pula a tela
    conferirAcesso();
    var caixa = $("tela").firstElementChild;
    if (!(nome === "paciente" && caixa && caixa.querySelector('[data-ficha="' + param + '"]'))) caixa = caixaNova();
    if (AREA[nome] && !ve(AREA[nome][0])) { semAcesso(caixa, AREA[nome][1]); return; }
    TELAS[nome](caixa, param, partes[2]);
  }
  // Cada troca de tela ganha uma caixa própria. Com internet lenta, a resposta de uma tela que a pessoa já deixou
  // encontra a caixa fora da página e para ali, sem aparecer por cima da tela atual.
  function caixaNova() {
    var c = document.createElement("div"), html = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML");
    c.className = "tela-caixa";
    $("tela").textContent = ""; $("tela").appendChild(c);
    Object.defineProperty(c, "innerHTML", { get: function () { return html.get.call(c); }, set: function (v) { if (!c.isConnected) throw new Error("tela trocada"); html.set.call(c, v); } });
    return c;
  }
  // Função ou acesso mudou enquanto o painel estava aberto: confere de tempos em tempos, ao trocar de tela
  var acessoVisto = Date.now();
  function conferirAcesso() {
    if (Date.now() - acessoVisto < 30000) return;
    acessoVisto = Date.now();
    var emp = estado.empresa.id, eu = JSON.stringify(meuAcesso());
    D.equipe(emp).then(function (l) {
      if (emp !== estado.empresa.id) return;
      var novo = l.filter(function (q) { return q.usuario === estado.eu.id; })[0];
      if (!novo || !novo.ativo) { location.reload(); return; }
      estado.equipe = l;
      if (JSON.stringify(novo) !== eu) { montarMenu(); montarBarra(); }
    }).catch(function (e) { if (["P0001", "42501"].indexOf(e && e.code) > -1) location.reload(); });
    D.assinatura(emp).then(function (s) {   // o prazo pode acabar, ou ser estendido, com o painel aberto
      if (emp !== estado.empresa.id || !s) return;
      var antes = travada(); estado.assinatura = s; faixaPlano();
      if (antes !== travada()) { montarMenu(); if (!guardar) rota(); }
    });
  }
  window.addEventListener("hashchange", function () { if (!$("painel").hidden) { rota(); $("tela").focus(); } });

  // Fechar a aba ou trocar de aplicativo também salva o atendimento aberto
  document.addEventListener("visibilitychange", function () { if (document.hidden && guardar) guardar(); });
  window.addEventListener("beforeunload", function (ev) { if (guardar && guardar.mudou()) { guardar(); ev.preventDefault(); ev.returnValue = ""; } });

  // Menu no celular
  function fecharMenu() { $("painel").classList.remove("menu-aberto"); $("cobertura").hidden = true; $("abrir-menu").setAttribute("aria-expanded", "false"); }
  $("abrir-menu").addEventListener("click", function () {
    $("painel").classList.add("menu-aberto"); $("cobertura").hidden = false; $("abrir-menu").setAttribute("aria-expanded", "true");
    var a = document.querySelector("#menu a[aria-current]"); if (a) a.focus();
  });
  $("cobertura").addEventListener("click", fecharMenu);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") fecharMenu(); });

  // Recolher o menu no computador (fica só com os ícones; a escolha fica guardada)
  function recolherMenu(sim) {
    $("painel").classList.toggle("menu-recolhido", sim);
    $("recolher-menu").setAttribute("aria-expanded", sim ? "false" : "true");
    $("recolher-menu").title = sim ? "Abrir menu" : "Recolher menu";
    $("recolher-menu").querySelector("span").textContent = sim ? "Abrir menu" : "Recolher menu";
    try { localStorage.setItem("care-menu-recolhido", sim ? "1" : "0"); } catch (e) {}
  }
  recolherMenu(localStorage.getItem("care-menu-recolhido") === "1");
  $("recolher-menu").addEventListener("click", function () { recolherMenu(!$("painel").classList.contains("menu-recolhido")); });

  function cabeca(sobre, titulo, acao) {
    return '<div class="cabeca"><div><div class="sobre">' + esc(sobre) + "</div><h1>" + esc(titulo) + "</h1></div>" + (acao || "") + "</div>";
  }

  // ---------- Botão "Novo" e busca única ----------
  var pedido = null;   // formulário que a próxima tela deve abrir sozinha
  function novo(id, tela, nome) {
    pedido = { id: id, tela: tela, nome: nome || "" };
    if (location.hash === "#" + tela) rota(); else location.hash = tela;
  }
  function abrirPedido() {
    if (!pedido || !$(pedido.id)) return;
    var p = pedido, b = $(p.id); pedido = null;
    setTimeout(function () {   // depois que a tela nova recebe o foco
      if (!b.isConnected) return;
      if (b.getAttribute("aria-expanded") !== "true") b.click();   // a pessoa pode ter aberto antes
      if (p.nome && $("k-nome")) $("k-nome").value = p.nome;
    }, 0);
  }
  function fecharNovo(foco) { $("novo-lista").hidden = true; $("novo").setAttribute("aria-expanded", "false"); if (foco) $("novo").focus(); }
  function montarNovo() {
    var l = [];
    if (edita("agenda")) l.push(["novo-horario", "agenda", "Horário", "agenda"], ["novo-encaixe", "fila", "Encaixe na fila", "fila"]);
    if (clinicoEdita()) l.push(["atendimento", "prontuario", "Atendimento", ""]);
    if (edita("cadastros")) l.push(["novo-cliente", "pessoas", "Cliente", "clientes"], ["novo-paciente", "pata", ehClinica() ? "Paciente" : "Pet", "pacientes"]);
    if (recebe()) l.push(["nova-conta", "recibo", "Conta avulsa", "contas"]);
    if (edita("estoque")) l.push(["novo-produto", "estoque", "Produto", "estoque"]);
    if (edita("financeiro")) l.push(["novo-lanc", "financeiro", "Despesa ou entrada", "financeiro"]);
    $("caixa-novo").hidden = !l.length;
    $("novo-lista").innerHTML = l.map(function (x) { return '<li><button type="button" data-novo="' + x[0] + '" data-tela="' + x[3] + '">' + icone(x[1]) + x[2] + "</button></li>"; }).join("");
    $("abrir-busca").hidden = !ve("cadastros");
    fecharNovo();
  }
  $("novo").addEventListener("click", function () {
    var abre = $("novo-lista").hidden;
    $("novo-lista").hidden = !abre; $("novo").setAttribute("aria-expanded", String(abre));
    if (abre) $("novo-lista").querySelector("button").focus();
  });
  $("novo-lista").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-novo]"); if (!b) return;
    fecharNovo();
    if (b.dataset.novo === "atendimento") abrirBusca("atendimento"); else novo(b.dataset.novo, b.dataset.tela);
  });
  $("caixa-novo").addEventListener("keydown", function (ev) {
    if ($("novo-lista").hidden) return;
    if (ev.key === "Escape") { ev.stopPropagation(); fecharNovo(true); return; }
    andar(ev, $("novo-lista").querySelectorAll("button"));
  });
  document.addEventListener("click", function (ev) { if (!$("caixa-novo").contains(ev.target)) fecharNovo(); });
  function andar(ev, itens) {   // setas para cima e para baixo numa lista
    var passo = ev.key === "ArrowDown" ? 1 : ev.key === "ArrowUp" ? -1 : 0; if (!passo || !itens.length) return false;
    ev.preventDefault();
    var i = Array.prototype.indexOf.call(itens, document.activeElement) + passo;
    if (i < 0) return true;
    itens[Math.min(i, itens.length - 1)].focus();
  }

  var buscaModo = "", buscaVez = 0, buscaEspera = null;
  function abrirBusca(modo) {
    if (!estado.empresa || $("painel").hidden || !ve("cadastros") || $("busca").open) return;
    buscaModo = modo || "";
    $("busca-q").value = "";
    $("busca-q").placeholder = buscaModo ? "Nome do animal ou do tutor" : "Animal, tutor, telefone, CPF ou data";
    $("busca-titulo").textContent = buscaModo ? "Novo atendimento: para qual animal?" : "Buscar em tudo";
    dicaBusca();
    $("busca").showModal(); $("busca-q").focus();
  }
  function dicaBusca() {
    $("busca-res").innerHTML = '<p class="apoio">' + (buscaModo ? "Digite o nome do animal ou do tutor." : "Procura em " + (ehClinica() ? "pacientes" : "pets") + ", clientes" + (ve("agenda") ? ", horários" : "") + (clinico() ? ", consultas, receitas, exames" : "") + (veContas() ? ", contas" : "") + ". Para ver um dia, digite a data, como 18/12.") + "</p>";
  }
  $("abrir-busca").addEventListener("click", function () { abrirBusca(); });
  $("busca-fechar").addEventListener("click", function () { $("busca").close(); });
  $("busca").addEventListener("click", function (ev) { if (ev.target === $("busca")) $("busca").close(); });
  $("busca").addEventListener("close", function () { buscaVez++; clearTimeout(buscaEspera); });
  document.addEventListener("keydown", function (ev) {
    var digitando = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || "");
    if (((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === "k") || (ev.key === "/" && !digitando && !ev.ctrlKey && !ev.altKey)) {
      if ($("painel").hidden) return;
      ev.preventDefault(); abrirBusca();
    }
  });
  $("busca-q").addEventListener("input", function () {
    var q = $("busca-q").value.trim(), minha = ++buscaVez, emp = estado.empresa.id;
    clearTimeout(buscaEspera);
    if (q.length < 2) { dicaBusca(); return; }
    buscaEspera = setTimeout(function () {
      D.buscar(emp, q).then(function (r) { if (minha === buscaVez) mostrarBusca(r, q); })
        .catch(function (e) { if (minha === buscaVez) $("busca-res").innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; });
    }, 220);
  });
  function mostrarBusca(r, q) {
    var item = function (href, ic, titulo, sub, selo, extra) {
      return '<li><a href="' + esc(href) + '"' + (extra || "") + '><span class="av-icone">' + icone(ic) + '</span><span class="quem-pet"><b>' + esc(titulo) + "</b><small>" + esc(sub.filter(Boolean).join(" · ")) + "</small></span>" + (selo || "") + "</a></li>";
    };
    var grupo = function (nome, l) { return l.length ? "<h3>" + nome + "</h3><ul>" + l.join("") + "</ul>" : ""; };
    var pac = r.pacientes.filter(function (p) { return !buscaModo || !p.obito_em; }).map(function (p) {
      return item("#paciente/" + p.id, "pata", p.nome, [ESPECIES[p.especie] || p.especie, p.raca, "Tutor: " + p.tutor], p.obito_em ? '<span class="cc-selo cc-selo-neutro">Óbito</span>' : "", ' data-pac="' + esc(p.id) + '"');
    });
    var html = grupo(ehClinica() ? "Pacientes" : "Pets", pac);
    if (!buscaModo) html += grupo("Clientes", r.clientes.map(function (c) { return item("#cliente/" + c.id, "pessoas", c.nome, [telefone(String(c.whatsapp || "").replace(/^55/, "")), c.animais]); })) +
      grupo("Horários", r.horarios.map(function (a) { return item("#agenda/" + isoDia(a.inicio), "agenda", a.paciente + " · " + dataHora(a.inicio), [a.servico, "Tutor: " + a.tutor], '<span class="cc-selo cc-selo-' + SELO_STATUS[a.status] + '">' + STATUS[a.status] + "</span>", ' data-unidade="' + esc(a.unidade) + '"'); })) +
      grupo("Consultas", r.atendimentos.map(function (a) { return item("#atendimento/" + a.id, "prontuario", a.paciente + " · " + data(a.realizado_em), [a.tipo === "adendo" ? "Adendo" : TIPOS_ATEND[a.tipo] || a.tipo, a.diagnostico ? "Diagnóstico: " + a.diagnostico : "", "Tutor: " + a.tutor], situacaoAtend(a)); })) +
      grupo("Contas", r.contas.map(function (c) { return item("#conta/" + c.id, "recibo", (c.paciente ? c.paciente + " · " : "") + c.tutor, [dinheiro(c.total), data(c.criado_em)], seloConta(c)); }));
    var cria = !buscaModo && edita("cadastros") && !html && /^[^\d/@]{2,}$/.test(q);
    $("busca-res").innerHTML = (html || '<p class="apoio">Nada encontrado para “' + esc(q) + "”." + (buscaModo ? " Cadastre o animal primeiro." : "") + "</p>") +
      (cria ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="busca-criar">' + icone("mais") + "Cadastrar cliente “" + esc(q) + "”</button>" : "");
    if (cria) $("busca-criar").addEventListener("click", function () { $("busca").close(); novo("novo-cliente", "clientes", q); });
  }
  $("busca-res").addEventListener("click", function (ev) {
    var a = ev.target.closest("a"); if (!a) return;
    if (buscaModo && a.dataset.pac) {
      ev.preventDefault();
      if (a.dataset.indo) return; a.dataset.indo = "1";
      abrirAtendimento(a.dataset.pac).then(function () { $("busca").close(); }).catch(function (e) { $("busca-res").innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; });
      return;
    }
    var u = a.dataset.unidade && estado.unidades.filter(function (x) { return x.id === a.dataset.unidade && x.ativa; })[0];
    if (u && u.id !== estado.unidade.id) { estado.unidade = u; localStorage.setItem("care-unidade-" + estado.empresa.id, u.id); montarBarra(); }
    $("busca").close();
    if (a.getAttribute("href") === location.hash) { ev.preventDefault(); rota(); }
  });
  $("busca").addEventListener("keydown", function (ev) {
    var l = $("busca-res").querySelectorAll("a, button");
    if (ev.key === "Enter" && document.activeElement === $("busca-q")) { ev.preventDefault(); if (l[0] && l[0].tagName === "A") l[0].click(); return; }
    if (ev.key === "ArrowUp" && document.activeElement === l[0]) { ev.preventDefault(); $("busca-q").focus(); return; }
    andar(ev, l);
  });

  // ---------- Tela: Início, conforme a função de cada pessoa ----------
  function atendePessoa() { return PERM.funcoes(meuAcesso()).some(function (f) { return ["veterinario", "groomer", "adestrador"].indexOf(f) > -1; }); }
  function visaoInicio() {
    var f = PERM.funcoes(meuAcesso()), gere = gestor() || f.indexOf("gerente") > -1;
    if (gere) return atendePessoa() && localStorage.getItem("care-inicio") === "meu" ? "meu" : "gestao";
    if (atendePessoa() || clinicoEdita()) return ve("agenda") ? "meu" : "basico";
    return edita("agenda") ? "recepcao" : ve("financeiro") ? "financeiro" : "basico";
  }
  function plural(n, um, muitos) { return n + " " + (n === 1 ? um : muitos); }
  function telaInicio(t) {
    var clin = ehClinica(), primeiro = String(estado.eu.nome || "").split(" ")[0], visao = visaoInicio(), eu = estado.eu.id;
    var hojeTxt = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    var f = PERM.funcoes(meuAcesso()), troca = atendePessoa() && (gestor() || f.indexOf("gerente") > -1);
    var resumo = { gestao: "Aqui está o resumo " + (clin ? "da sua clínica" : "da sua empresa") + " hoje.", meu: "Aqui está o seu dia.", recepcao: "Aqui está o movimento de hoje.", financeiro: "Aqui está o dinheiro de hoje.", basico: "" }[visao];
    var kpi = function (rot, valor, sub, href, cl) {
      return '<a class="kpi sem-icone" href="' + href + '"><span><small>' + rot + '</small><strong class="' + (cl || "") + '">' + (valor == null ? "—" : valor) + "</strong><em>" + (valor == null ? "não carregou" : sub || "") + "</em></span></a>";
    };
    var linha = function (rot, valor, sub, href, cl) {
      return '<li><a class="linha-link" href="' + href + '"><span class="linha-info">' + rot + (sub ? "<small>" + sub + "</small>" : "") + '</span><b class="valor ' + (cl || "") + '">' + (valor == null ? "—" : valor) + "</b>" + icone("seta-dir") + "</a></li>";
    };
    t.innerHTML = '<div class="cabeca boas"><div><p class="sobre">' + esc(hojeTxt.charAt(0).toUpperCase() + hojeTxt.slice(1)) + "</p><h1>Olá, " + esc(primeiro) + '! <span aria-hidden="true">👋</span></h1>' + (resumo ? '<p class="resumo">' + resumo + "</p>" : "") + "</div>" +
      (troca ? '<div class="segmento" role="group" aria-label="O que mostrar"><button type="button" data-visao="gestao" aria-pressed="' + (visao === "gestao") + '">' + (clin ? "Clínica" : "Empresa") + '</button><button type="button" data-visao="meu" aria-pressed="' + (visao === "meu") + '">Meu dia</button></div>' : "") + "</div>" +
      (estado.convites.length ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Convites para outras equipes</h2></div><div class="lista-convites">' + listaConvites() + "</div></div>" : "") +
      (clin ? "" : '<div class="cc-alerta cc-alerta-info">' + icone(SEGMENTOS[segmentoDe(estado.empresa.tipo)].icone) + "<span><b>O painel de " + esc(SEGMENTOS[segmentoDe(estado.empresa.tipo)].nome) + " está em construção.</b> O que é próprio do seu ramo aparece no menu como Em breve.</span></div>") +
      '<div id="in-corpo" class="pilha"><p class="carregando" role="status">Carregando o resumo…</p></div>';
    t.querySelectorAll("[data-visao]").forEach(function (b) { b.addEventListener("click", function () { localStorage.setItem("care-inicio", b.dataset.visao); telaInicio(t); }); });

    var emp = estado.empresa.id, uni = estado.unidade && estado.unidade.id, hoje = dia(new Date()), nada = function () { return null; };
    var se = function (pode, pedir) { return pode ? pedir().catch(nada) : Promise.resolve(null); };
    var corpo = $("in-corpo"), dinheiroVe = ve("financeiro") && uni && (visao === "gestao" || visao === "financeiro"), mes1 = isoDia(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), mes2 = isoDia(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0));
    Promise.all([
      uni && ve("agenda") ? D.agenda(emp, uni, somaDias(hoje, -1).toISOString(), somaDias(hoje, 2).toISOString()) : [],
      se(true, function () { return D.resumo(emp); }),
      se(podeLembrar(), function () { return D.paraChamar(emp); }),
      se(clinico(), function () { return D.examesLista(emp, "abertos"); }),
      se(clinico() && uni, function () { return D.atendimentosAbertos(emp, uni); }),
      se(dinheiroVe, function () { return D.caixa(emp, uni, mes1, mes2); }),
      se(veContas() && uni && visao === "recepcao", function () { return D.contas(emp, uni, "abertas"); }),
      se(veContas() && uni && visao === "recepcao", function () { return D.contas(emp, uni, "receber"); }),
      se(clinico() && visao === "meu", function () { return D.examesLista(emp, "resultados"); }),
      se(ve("estoque") && uni, function () { return D.estoque(emp, uni); })
    ]).then(function (r) {
      if (!corpo.isConnected) return;
      var hojeI = hojeIso(), agora = new Date(), x = r[1] || {}, para = r[2], exa = r[3], rasc = r[4], cx = r[5], contas = r[6], receber = r[7], prontos = (r[8] || []).filter(function (e) { return new Date(e.resultado_em) > somaDias(hoje, -7); });
      var deHoje = r[0].filter(function (a) { return isoDia(a.inicio) === hojeI; }), vale = function (a) { return ["cancelado", "faltou"].indexOf(a.status) < 0; }, com = function (s, l) { return l.filter(function (a) { return a.status === s; }); };
      var ag = deHoje.filter(vale), meus = ag.filter(function (a) { return a.profissional === eu; });
      var naFila = r[0].filter(function (a) { return new Date(a.inicio) < somaDias(hoje, 1); }), espera = com("chegou", naFila), dentro = com("em_atendimento", naFila);
      var maior = espera.reduce(function (m, a) { return Math.max(m, minutosDesde(a.chegada_em) || 0); }, 0), seus = function (l) { return l.filter(function (a) { return a.profissional === eu; }).length; };
      var semResposta = r[0].filter(function (a) { return a.status === "agendado" && new Date(a.inicio) > agora; });
      var atrasadas = para ? para.vacinas.filter(function (v) { return v.proxima_dose < hojeI; }).length : 0, rascMeus = rasc ? seus(rasc) : 0;
      var pac = clin ? "Pacientes" : "Pets", concl = function (l) { var n = com("concluido", l).length; return n ? plural(n, "concluído", "concluídos") : l.length === 1 ? "horário" : "horários"; };
      var esperaSub = espera.length ? "há até " + (maior < 60 ? maior + " min" : Math.floor(maior / 60) + " h " + maior % 60 + " min") : "ninguém na fila";

      // Números principais
      var k = [];
      if (visao === "gestao") k = [kpi("Agenda de hoje", ag.length, concl(ag), "#agenda/hoje"), kpi("Aguardando", espera.length, esperaSub, "#fila", maior >= 30 ? "medio" : ""), kpi("Em atendimento", dentro.length, "agora", "#fila"), kpi("Faltas e cancelamentos", deHoje.length - ag.length, "hoje", "#agenda/faltas")];
      if (visao === "meu") k = [kpi("Meus horários", meus.length, concl(meus), "#agenda/minha"), kpi("Aguardando", espera.length, espera.length ? seus(espera) + " para você" : "ninguém na fila", "#fila"), kpi("Em atendimento", dentro.length, dentro.length ? seus(dentro) + " com você" : "agora", "#fila"),
        clinico() ? kpi("Para finalizar", rasc && rasc.length, rasc && rasc.length ? rascMeus + (rascMeus === 1 ? " é seu" : " são seus") : "nenhum prontuário aberto", "#atendimentos/abertos", rascMeus ? "medio" : "") : kpi("Agenda da equipe", ag.length, concl(ag), "#agenda/hoje")];
      if (visao === "recepcao") k = [kpi("Agenda de hoje", ag.length, concl(ag), "#agenda/hoje"), kpi("Aguardando", espera.length, esperaSub, "#fila", maior >= 30 ? "medio" : ""), kpi("Para confirmar", semResposta.length, "hoje e amanhã", "#agenda/confirmar")]
        .concat(veContas() ? kpi("Contas abertas", contas && contas.length, plural(deHoje.filter(function (a) { var c = a.status === "concluido" && contaDaVez(a); return c && c.status === "aberta"; }).length, "pronta para cobrar", "prontas para cobrar"), "#contas/abertas") : clin ? kpi("Vacinas para chamar", para && para.total_vacinas, plural(atrasadas, "atrasada", "atrasadas"), "#lembretes") : []);
      var entrouHoje = cx && (cx.dias.filter(function (d) { return d.dia === hojeI; })[0] || {}).entradas || 0, entrouMes = cx && cx.recebido - cx.estornado + cx.outras;
      var grana = cx && [["Entrou hoje", dinheiro(entrouHoje), "", "#financeiro/hoje", ""], ["Entrou no mês", dinheiro(entrouMes), "", "#financeiro/mes", ""], ["Falta receber", dinheiro(cx.a_receber), cx.a_receber_vencido ? dinheiro(cx.a_receber_vencido) + " vencido" : "", "#contas/receber", cx.a_receber_vencido ? "muito" : ""], ["A pagar no mês", dinheiro(cx.a_pagar), cx.a_pagar_vencido ? dinheiro(cx.a_pagar_vencido) + " vencido" : "", "#financeiro/pagar", cx.a_pagar_vencido ? "muito" : ""]];
      if (visao === "financeiro") k = grana ? grana.map(function (g) { return kpi(g[0], g[1], g[2], g[3], g[4]); }) : [kpi("Financeiro", null, "", "#financeiro")];
      if (visao === "basico") k = [kpi("Serviços", x.servicos, x.servicos === 1 ? "ativo" : "ativos", "#servicos")].concat(ve("cadastros") && x.pacientes != null ? kpi(pac, x.pacientes, "cadastrados", "#pacientes") : []);

      // Próximos horários
      var fila = visao === "meu" ? ag.filter(function (a) { return a.profissional === eu || !a.profissional; }) : ag, abertos = fila.filter(function (a) { return a.status !== "concluido"; });
      var prox = !ve("agenda") || visao === "financeiro" ? "" : '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>' + (visao === "meu" ? "Seus próximos" : clin ? "Próximos atendimentos" : "Próximos horários") + '</h2><a class="cc-link" href="#agenda/' + (visao === "meu" ? "minha" : "hoje") + '">Ver agenda</a></div>' +
        (abertos.length ? '<ul class="proximos">' + abertos.slice(0, 6).map(function (a) {
          var p = a.pacientes || {}, nome = p.nome || "Paciente";
          return '<li><a href="' + (p.id ? "#paciente/" + esc(p.id) : "#agenda") + '"><span class="hora">' + esc(hora(a.inicio)) + '</span><span class="foto" aria-hidden="true">' + esc(nome.charAt(0).toUpperCase()) + "</span>" +
            '<span class="quem-pet"><b>' + esc(nome) + "</b><small>" + esc([(a.servicos && a.servicos.nome) || "Horário", p.clientes && p.clientes.nome, visao === "meu" ? (a.profissional ? "" : "sem profissional") : a.profissional ? nomeProfissional(a.profissional) : ""].filter(Boolean).join(" · ")) + "</small></span>" +
            '<span class="cc-selo cc-selo-' + (SELO_STATUS[a.status] || "info") + '">' + esc(STATUS[a.status] || a.status) + "</span>" + icone("seta-dir") + "</a></li>";
        }).join("") + "</ul>" + (abertos.length > 6 ? '<p class="apoio">e mais ' + (abertos.length - 6) + " na agenda.</p>" : "")
          : '<p class="vazio-txt">' + (fila.length ? "Todos os horários de hoje já foram concluídos. 🐾" : "Nenhum horário marcado para hoje.") + "</p>") + "</section>";

      // Listas de números, cada linha abre a lista certa
      var cartao = function (titulo, l) { l = l.filter(Boolean); return l.length ? '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>' + titulo + '</h2></div><ul class="linhas">' + l.join("") + "</ul></section>" : ""; };
      var lVac = clin && podeLembrar() && linha("Vacinas para chamar", para && para.total_vacinas, atrasadas ? plural(atrasadas, "atrasada", "atrasadas") : "próximos 30 dias", "#lembretes", atrasadas ? "muito" : "");
      var lRet = clin && podeLembrar() && linha("Retornos para marcar", para && para.total_retornos, "", "#lembretes/retornos");
      var lExa = clinico() && linha("Exames sem resultado", exa && exa.length, "", "#atendimentos/exames");
      var lados = "";
      if (visao === "gestao") lados = (ve("financeiro") ? cartao("Dinheiro", grana ? grana.map(function (g) { return linha(g[0], g[1], g[2], g[3], g[4]); }) : [linha("Financeiro", null, "não carregou", "#financeiro")]) : "") +
        cartao(clin ? "Cuidado" : "Cadastros", [lVac, lRet, lExa, clinico() && linha("Prontuários para finalizar", rasc && rasc.length, "", "#atendimentos/abertos")].concat(clin ? [] : [linha("Clientes novos no mês", x.novos, "", "#clientes/novos"), linha(pac, x.pacientes, "cadastrados", "#pacientes")]));
      if (visao === "meu") lados = cartao("Para acompanhar", [lExa, clinico() && linha("Exames com resultado", r[8] && prontos.length, "últimos 7 dias", "#atendimentos/resultados"), lRet, lVac]);
      if (visao === "recepcao") lados = cartao("Para resolver", [veContas() && lVac, lRet, veContas() && linha("Falta receber", receber && dinheiro(receber.reduce(function (s, c) { return s + falta(c); }, 0)), receber ? plural(receber.length, "conta", "contas") : "", "#contas/receber"), x.sem_whatsapp ? linha("Clientes sem WhatsApp", x.sem_whatsapp, "completar o cadastro", "#clientes/sem-whatsapp") : ""]);
      if (visao === "gestao" && clin) lados += cartao("Cadastros", [linha("Clientes novos no mês", x.novos, "", "#clientes/novos"), linha(pac, x.pacientes, "cadastrados", "#pacientes")]);

      // Estoque: só aparece quando há algo para resolver, ou para quem cuida dele
      if (r[9] && r[9].length) {
        var baixos = r[9].filter(acabando).length, vencem = r[9].filter(vencendo).length;
        if (baixos || vencem || visao === "basico") lados += cartao("Estoque", [linha("Produtos acabando", baixos, "no mínimo ou abaixo", "#estoque/acabando", baixos ? "medio" : ""), linha("Vencidos ou vencendo", vencem, "próximos 30 dias", "#estoque/validade", vencem ? "medio" : "")]);
      }

      // Avisos de gestão e primeiros passos
      var pend = estado.equipe.filter(function (q) { return q.pendente; }).length, av = [];
      if (gestor() && visao === "gestao") {
        if (pend) av.push(linha(pend > 1 ? "Convites da equipe esperando resposta" : "Convite da equipe esperando resposta", pend, "a pessoa aceita ao entrar no Abanô Care", "#equipe"));
        if (estado.assinatura && estado.assinatura.situacao !== "ativa") av.push('<li><a class="linha-link" href="#plano"><span class="linha-info">' + esc(tituloPlano(estado.assinatura)) + "<small>" + esc(fimPlano(estado.assinatura)) + "</small></span>" + icone("seta-dir") + "</a></li>");
      }
      corpo.innerHTML = '<div class="kpis quantos-' + k.length + '">' + k.join("") + "</div>" + (prox && lados ? '<div class="inicio-grade">' + prox + '<div class="pilha">' + lados + "</div></div>" : prox || (lados ? '<div class="inicio-cartoes">' + lados + "</div>" : "")) + cartao("Avisos", av) + '<div id="passos"></div>';

      var feitos = [true, estado.equipe.length > 1, x.clientes > 0, x.servicos > 0];
      if (gestor() && visao === "gestao" && r[1] && feitos.indexOf(false) > -1) {
        var passo = function (feito, n, titulo, texto, link) { return '<li class="' + (feito ? "feito" : "") + '"><span class="num">' + (feito ? "✓" : n) + "</span><div><b>" + titulo + "</b><small>" + texto + (link ? " " + link : "") + "</small></div></li>"; };
        $("passos").innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Primeiros passos</h2><span class="cc-selo cc-selo-info">' + feitos.filter(Boolean).length + ' de 4</span></div><ol class="passos">' +
          passo(true, 1, clin ? "Cadastrar a clínica" : "Cadastrar a empresa", "Feito. Confira os dados quando quiser.", '<a href="#clinica">' + (clin ? "Dados da clínica" : "Dados da empresa") + "</a>") +
          passo(feitos[1], 2, "Convidar a equipe", "Cada pessoa entra com a própria Conta Abanô e aceita o convite.", '<a href="#equipe">Equipe</a>') +
          passo(feitos[2], 3, clin ? "Cadastrar clientes e pacientes" : "Cadastrar clientes e pets", "Cadastre à mão, traga de outro sistema ou da Conexão Abanô, com autorização do tutor.", '<a href="#clientes">Clientes</a> · <a href="#importar">Outro sistema</a> · <a href="#conexao">Conexão Abanô</a>') +
          passo(feitos[3], 4, "Cadastrar os serviços", "Os serviços definem o tamanho de cada horário na agenda.", '<a href="#servicos">Serviços</a>') + "</ol></div>";
      }
    }).catch(function (e) { if (corpo.isConnected) corpo.innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; });
  }
  // Faixa que explica um filtro vindo do Início e deixa voltar
  function faixaFiltro(texto, href, volta) { return '<p class="faixa-filtro"><span>Mostrando <b>' + texto + '</b></span><a class="cc-link" href="' + href + '">' + volta + "</a></p>"; }


  // Tela: Equipe (quem tem acesso e quem é só cadastro)
  function iniciais(nome) { return String(nome || "?").trim().split(/\s+/).map(function (x) { return x.charAt(0); }).slice(0, 2).join("").toUpperCase(); }
  function linhaPessoa(href, nome, sub, selo) {
    var miolo = '<span class="foto" aria-hidden="true">' + esc(iniciais(nome)) + '</span><span class="quem-pet"><b>' + esc(nome) + "</b><small>" + esc(sub) + "</small></span>" + (selo || "");
    return "<li>" + (href ? '<a href="' + esc(href) + '">' + miolo + icone("seta-dir") + "</a>" : "<div>" + miolo + "</div>") + "</li>";
  }
  function contatoValido(v) { return /^@[a-z0-9_.]{2,30}$/i.test(v) || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); }
  function funcoesQuePossoDar() {
    var m = Object.assign({}, PAPEIS);
    if (!ehDono()) delete m.dono;
    return m;
  }
  function camposConvite(pre, email) {
    return '<div class="form-linha"><div class="cc-campo"><label for="' + pre + '-contato">E-mail ou @usuario da conta da pessoa</label><input id="' + pre + '-contato" autocomplete="off" placeholder="nome@exemplo.com ou @usuario" value="' + esc(email || "") + '"></div>' +
      '<div class="cc-campo curto"><label for="' + pre + '-papel">Função</label><select id="' + pre + '-papel">' + opcoes(funcoesQuePossoDar(), ehClinica() ? "veterinario" : "recepcao") + "</select></div></div>" +
      '<p class="apoio">A pessoa precisa ter uma conta no Abanô ou no Care. Ela vê o convite ao entrar no Abanô Care e só passa a ter acesso depois de aceitar. Cada um usa o próprio login.</p>';
  }
  function camposFuncionario(f) {
    f = f || {};
    return '<div class="cc-campos-2"><div class="cc-campo"><label for="f-nome">Nome</label><input id="f-nome" maxlength="120" autocomplete="off" value="' + esc(f.nome || "") + '"></div>' +
      '<div class="cc-campo"><label for="f-cargo">Cargo <span class="opcional">(opcional)</span></label><input id="f-cargo" maxlength="60" autocomplete="off" placeholder="Ex.: Limpeza, motorista" value="' + esc(f.cargo || "") + '"></div></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="f-whatsapp">WhatsApp <span class="opcional">(opcional)</span></label><input id="f-whatsapp" inputmode="tel" value="' + esc(telefone(String(f.whatsapp || "").replace(/^55/, ""))) + '"></div>' +
      '<div class="cc-campo"><label for="f-email">E-mail <span class="opcional">(opcional)</span></label><input id="f-email" type="email" value="' + esc(f.email || "") + '"></div></div>';
  }
  function lerFuncionario(msg) {
    var nome = $("f-nome").value.trim(), z = soDigitos($("f-whatsapp").value), email = $("f-email").value.trim();
    var erroCampo = function (id, texto) { $(id).parentNode.classList.add("com-erro"); aviso(msg, "erro", texto); $(id).focus(); return null; };
    document.querySelectorAll("#tela .com-erro").forEach(function (c) { c.classList.remove("com-erro"); });
    if (nome.length < 2) return erroCampo("f-nome", "Preencha o nome.");
    if (z && (z.length < 10 || z.length > 11)) return erroCampo("f-whatsapp", "Confira o WhatsApp: DDD e número.");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erroCampo("f-email", "Confira o e-mail.");
    return { nome: nome, cargo: $("f-cargo").value.trim() || null, whatsapp: z ? "55" + z : null, email: email || null };
  }
  function recarregarEquipe() {
    return D.equipe(estado.empresa.id).then(function (q) { estado.equipe = q; montarMenu(); montarBarra(); });
  }
  function convidar(pre, botao, msg, funcionario) {
    var contato = $(pre + "-contato").value.trim(), ok = contatoValido(contato);
    $(pre + "-contato").parentNode.classList.toggle("com-erro", !ok);
    if (!ok) { aviso(msg, "erro", "Digite um e-mail ou um @usuario, por exemplo @dra.paula."); $(pre + "-contato").focus(); return Promise.resolve(null); }
    ocupado(botao, true, "Convidando…");
    return D.convidar(estado.empresa.id, contato, $(pre + "-papel").value, funcionario).then(function (m) { return recarregarEquipe().then(function () { return m; }); })
      .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); return null; });
  }

  function telaEquipe(t, param, recado) {
    var pode = gestor();
    carregando(t, "Equipe");
    (pode ? D.funcionarios(estado.empresa.id) : Promise.resolve([])).then(function (todos) {
      var ligados = estado.equipe.map(function (q) { return q.funcionario; });
      var soCadastro = todos.filter(function (f) { return ligados.indexOf(f.id) < 0; });
      var pessoas = estado.equipe.map(function (q) {
        var selo = q.pendente ? '<span class="cc-selo cc-selo-atencao">Convite pendente</span>' : q.ativo ? "" : '<span class="cc-selo cc-selo-neutro">Sem acesso agora</span>';
        return linhaPessoa(pode ? "#membro/" + q.usuario : "", q.nome + (q.usuario === estado.eu.id ? " (você)" : ""), nomesFuncoes(q), selo);
      }).join("");
      t.innerHTML = cabeca(estado.empresa.nome, "Equipe",
        pode ? '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" id="nova-pessoa" aria-expanded="false" aria-controls="caixa-pessoa">' + icone("mais") + "Adicionar pessoa</button>" : "") +
        (pode ? '<div class="cc-cartao" id="caixa-pessoa" hidden><div class="cc-cartao-topo"><h2>Adicionar pessoa</h2></div>' +
          '<div class="segmento" role="group" aria-label="Tipo de cadastro"><button type="button" data-tipo="acesso" aria-pressed="true">Vai usar o sistema</button><button type="button" data-tipo="cadastro" aria-pressed="false">Só cadastro</button></div>' +
          '<form id="form-convite" class="cc-campos" novalidate>' + camposConvite("c") + '<div class="mensagem" id="c-msg" role="status"></div><div><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Convidar</button></div></form>' +
          '<form id="form-func" class="cc-campos" novalidate hidden>' + camposFuncionario() + '<p class="apoio">Para quem trabalha aqui e não entra no sistema. Dá para liberar o acesso depois, sem cadastrar de novo.</p><div class="mensagem" id="f-msg" role="alert"></div><div><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Cadastrar</button></div></form></div>' : "") +
        '<div class="mensagem" id="eq-msg" role="status"></div>' +
        '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>Com acesso ao sistema</h2><span class="cc-selo cc-selo-info">' + estado.equipe.filter(function (q) { return q.ativo && !q.pendente; }).length + "</span></div>" +
        '<ul class="pessoas">' + pessoas + "</ul></section>" +
        (pode ? '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>Só cadastro, sem acesso</h2></div>' +
          (soCadastro.length ? '<ul class="pessoas">' + soCadastro.map(function (f) {
            return linhaPessoa("#funcionario/" + f.id, f.nome, [f.cargo, telefone(String(f.whatsapp || "").replace(/^55/, ""))].filter(Boolean).join(" · ") || "Sem cargo informado", f.ativo ? "" : '<span class="cc-selo cc-selo-neutro">Inativo</span>');
          }).join("") + "</ul>" : '<p class="apoio">Ninguém aqui. Use para quem trabalha na empresa e não precisa entrar no sistema.</p>') + "</section>" : "") +
        (pode ? "" : '<p class="apoio">Só o dono e a administração convidam pessoas e mudam permissões.</p>');
      if (recado) aviso($("eq-msg"), "sucesso", esc(recado));
      if (!pode) return;
      alternar($("nova-pessoa"), $("caixa-pessoa"), "c-contato");
      t.querySelectorAll("[data-tipo]").forEach(function (b) {
        b.addEventListener("click", function () {
          var acesso = b.dataset.tipo === "acesso";
          t.querySelectorAll("[data-tipo]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
          $("form-convite").hidden = !acesso; $("form-func").hidden = acesso;
          $(acesso ? "c-contato" : "f-nome").focus();
        });
      });
      $("form-convite").addEventListener("submit", function (ev) {
        ev.preventDefault();
        convidar("c", ev.target.querySelector("button[type=submit]"), $("c-msg")).then(function (m) { if (m) telaEquipe(t, null, m); });
      });
      $("form-func").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var d = lerFuncionario($("f-msg")), botao = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        ocupado(botao, true, "Cadastrando…");
        D.criarFuncionario(estado.empresa.id, d).then(function (f) { telaEquipe(t, null, f.nome + " entrou no cadastro."); })
          .catch(function (e) { ocupado(botao, false); aviso($("f-msg"), "erro", esc(traduzir(e))); });
      });
    }).catch(function (e) { falhou(t, "Equipe", e); });
  }

  // Tela: cadastro de quem não tem acesso
  function telaFuncionario(t, fid) {
    if (!gestor()) { semAcesso(t, "Equipe"); return; }
    carregando(t, "Funcionário");
    D.funcionarios(estado.empresa.id).then(function (lista) {
      var f = lista.filter(function (x) { return x.id === fid; })[0];
      if (!f) { location.hash = "equipe"; return; }
      var ligado = estado.equipe.filter(function (q) { return q.funcionario === fid; })[0];
      if (ligado) { location.hash = "membro/" + ligado.usuario; return; }
      t.innerHTML = '<a class="voltar cc-link" href="#equipe">← Equipe</a>' + cabeca(f.ativo ? "Só cadastro, sem acesso" : "Inativo", f.nome) +
        '<div class="cc-cartao"><form id="form-func" class="cc-campos" novalidate>' + camposFuncionario(f) + '<div class="mensagem" id="f-msg" role="status"></div>' +
        '<div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Salvar</button>' +
        '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="f-ativo">' + (f.ativo ? "Marcar como inativo" : "Reativar") + "</button></div></form></div>" +
        (f.ativo ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Dar acesso ao sistema</h2></div><form id="form-acesso" class="cc-campos" novalidate>' + camposConvite("ac", f.email) +
          '<div class="mensagem" id="ac-msg" role="status"></div><div><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="submit">Enviar convite</button></div></form></div>' : "");
      $("form-func").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var d = lerFuncionario($("f-msg")), botao = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        ocupado(botao, true);
        D.editarFuncionario(f.id, d).then(function (n) { ocupado(botao, false); t.querySelector(".cabeca h1").textContent = n.nome; aviso($("f-msg"), "sucesso", "<b>Cadastro salvo.</b>"); })
          .catch(function (e) { ocupado(botao, false); aviso($("f-msg"), "erro", esc(traduzir(e))); });
      });
      $("f-ativo").addEventListener("click", function () {
        var b = $("f-ativo"); ocupado(b, true, "…");
        D.editarFuncionario(f.id, { ativo: !f.ativo }).then(function () { telaFuncionario(t, fid); }).catch(function (e) { ocupado(b, false); aviso($("f-msg"), "erro", esc(traduzir(e))); });
      });
      if ($("form-acesso")) $("form-acesso").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var botao = ev.target.querySelector("button[type=submit]");
        convidar("ac", botao, $("ac-msg"), f.id).then(function (m) { if (m) { ocupado(botao, false); aviso($("ac-msg"), "sucesso", esc(m)); } });
      });
    }).catch(function (e) { falhou(t, "Funcionário", e); });
  }

  // Tela: uma pessoa com acesso (funções, registro e permissões)
  var MODULOS = {
    cadastros: ["Clientes e pacientes", "Cadastro e Conexão Abanô"], agenda: ["Agenda", "Ver, marcar e remarcar horários"],
    clinico: ["Prontuário", "Atendimentos, receitas, vacinas e exames"], servicos: ["Serviços e preços", "Todos da equipe veem a tabela"],
    financeiro: ["Financeiro", "Caixa, despesas e resultado"], estoque: ["Estoque", "Produtos, entradas, saídas e contagem"]
  };
  function telaMembro(t, uid, recado) {
    var q = estado.equipe.filter(function (x) { return x.usuario === uid; })[0];
    if (!gestor()) { semAcesso(t, "Equipe"); return; }
    if (!q) { location.hash = "equipe"; return; }
    var eu = uid === estado.eu.id, alvoDono = q.papel === "dono", mexe = !eu && (!alvoDono || ehDono()), novo = Array.isArray(q.funcoes);
    var ordem = Object.keys(PAPEIS).filter(function (f) { return f !== "dono" || ehDono() || alvoDono; });
    var ajustes = Object.assign({}, q.permissoes || {});
    var selo = q.pendente ? "Convite pendente" : q.ativo ? "Com acesso desde " + data(q.desde) : "Acesso desativado";
    t.innerHTML = '<a class="voltar cc-link" href="#equipe">← Equipe</a>' + cabeca((q.arroba ? "@" + q.arroba + " · " : "") + selo, q.nome + (eu ? " (você)" : "")) +
      (mexe ? "" : '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>" + (eu ? "Você não muda as próprias funções e permissões. Outro dono ou administrador faz isso." : "Só o dono muda o acesso de outro dono.") + "</span></div>") +
      '<form id="form-membro" class="pilha" novalidate><div class="cc-cartao"><div class="cc-cartao-topo"><h2>Funções</h2></div>' +
      '<div class="chips" role="group" aria-label="Funções">' + ordem.map(function (f) {
        return '<label class="chip"><input type="checkbox" value="' + f + '"' + (PERM.funcoes(q).indexOf(f) > -1 ? " checked" : "") + (mexe && novo ? "" : " disabled") + "><span>" + esc(PAPEIS[f]) + "</span></label>";
      }).join("") + '</div><p class="apoio">A mesma pessoa pode ter mais de uma função. Os acessos se somam.</p>' +
      '<div class="cc-campo curto" id="m-crmv-caixa"><label for="m-crmv">CRMV <span class="opcional">(sai na receita e na assinatura)</span></label><input id="m-crmv" maxlength="20" placeholder="Ex.: SP-12345" value="' + esc(q.crmv || "") + '"' + (mexe || eu ? "" : " disabled") + "></div></div>" +
      '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>O que pode fazer</h2><button class="cc-link botao-link" type="button" id="m-padrao" hidden>Voltar ao padrão da função</button></div><div id="m-perm"></div></div>' +
      '<div class="mensagem" id="m-msg" role="status"></div><div id="m-horarios"></div><div class="form-linha">' +
      (mexe || eu ? '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Salvar</button>' : "") +
      (mexe ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno perigo" type="button" id="m-acesso">' + (q.pendente ? "Cancelar convite" : q.ativo ? "Desativar o acesso" : "Reativar o acesso") + "</button>" : "") + "</div></form>";
    if (recado) aviso($("m-msg"), "sucesso", recado);
    if (!q.ativo && !q.pendente) horariosDe(q, $("m-horarios"));

    function marcadas() { return Array.prototype.map.call(t.querySelectorAll(".chip input:checked"), function (x) { return x.value; }); }
    function rascunho() { var f = marcadas(); return { papel: f[0], funcoes: f.slice(1), permissoes: ajustes, ativo: true }; }
    function desenhar() {
      var r = rascunho(), f = marcadas(), total = PERM.total(r);
      $("m-crmv-caixa").hidden = !ehClinica() || !f.some(function (x) { return ["dono", "admin", "veterinario"].indexOf(x) > -1; });
      $("m-padrao").hidden = !mexe || total || !Object.keys(ajustes).length;
      if (!f.length) { $("m-perm").innerHTML = '<p class="apoio">Escolha pelo menos uma função.</p>'; return; }
      if (total) { $("m-perm").innerHTML = '<p class="apoio">Dono e administração têm acesso total: veem e editam tudo, cuidam da equipe e enxergam o histórico. Para limitar o acesso, use <b>Gerente</b> ou outra função.</p>'; return; }
      var trava = ["agenda", "clinico", "financeiro"].some(function (m) { return PERM.nivel(r, m) > 0; });
      var linhas = Object.keys(MODULOS).filter(function (m) { return m !== "clinico" || ehClinica(); }).map(function (m) {
        var n = PERM.nivel(r, m), niveis = m === "servicos" ? [[1, "Vê"], [2, "Edita"]] : [[0, "Não vê"], [1, "Vê"], [2, "Edita"]];
        return '<div class="perm"><div><b id="pm-' + m + '">' + MODULOS[m][0] + "</b><small>" + (m === "cadastros" && trava ? "Quem vê a agenda, o prontuário ou o financeiro também vê os clientes" : MODULOS[m][1]) + '</small></div><div class="segmento" role="group" aria-labelledby="pm-' + m + '">' +
          niveis.map(function (x) { return '<button type="button" data-mod="' + m + '" data-nivel="' + x[0] + '" aria-pressed="' + (n === x[0]) + '"' + (!mexe || !novo || (m === "cadastros" && trava && !x[0]) ? " disabled" : "") + ">" + x[1] + "</button>"; }).join("") + "</div></div>";
      }).join("");
      var chave = function (a, rot, sub, pode) {
        return '<label class="perm"><div><b>' + rot + "</b><small>" + sub + '</small></div><input type="checkbox" class="interruptor" role="switch" data-acao="' + a + '"' + (PERM.acao(r, a) ? " checked" : "") + (mexe && novo && pode ? "" : " disabled") + "></label>";
      };
      $("m-perm").innerHTML = linhas +
        (ehClinica() && f.indexOf("veterinario") > -1 ? chave("assinar", "Assinar atendimentos", PERM.nivel(r, "clinico") === 2 ? "Depois de assinado, o prontuário não muda mais" : "Precisa poder editar o prontuário", PERM.nivel(r, "clinico") === 2) : "") +
        chave("receber", "Receber pagamentos", "Ver as contas dos clientes, fechar e receber", true) +
        chave("desconto", "Dar desconto", "Também permite cobrar menos que a tabela. Pede motivo", true) + chave("estornar", "Estornar pagamento", "O pagamento continua no histórico, com o motivo", true) +
        chave("exportar", "Exportar dados", "Baixar planilhas" + (ehClinica() ? " e prontuários" : "") + ". Fica registrado no histórico", true);
    }
    desenhar();
    t.querySelectorAll(".chip input").forEach(function (c) { c.addEventListener("change", desenhar); });
    $("m-perm").addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-mod]"); if (!b || b.disabled) return;
      var m = b.dataset.mod, n = Number(b.dataset.nivel);
      if (n === PERM.base(rascunho(), m)) delete ajustes[m]; else ajustes[m] = n;   // só guarda o que foge do padrão
      desenhar();
      var de = $("m-perm").querySelector('[data-mod="' + m + '"][data-nivel="' + n + '"]'); if (de) de.focus();
    });
    $("m-perm").addEventListener("change", function (ev) {
      var a = ev.target.dataset.acao; if (!a) return;
      delete ajustes[a];
      if (PERM.acao(rascunho(), a) !== ev.target.checked) ajustes[a] = ev.target.checked;
      desenhar();
      $("m-perm").querySelector('[data-acao="' + a + '"]').focus();
    });
    $("m-padrao").addEventListener("click", function () { ajustes = {}; desenhar(); t.querySelector(".chip input").focus(); });
    $("form-membro").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var f = marcadas(), msg = $("m-msg"), botao = ev.target.querySelector("button[type=submit]");
      if (!botao) return;
      if (!f.length) { aviso(msg, "erro", "Escolha pelo menos uma função."); return; }
      var d = {};
      if (!$("m-crmv-caixa").hidden) {
        var v = $("m-crmv").value.trim().toUpperCase().replace(/\s+/g, " ");
        if (v && !/^[A-Z]{2}[- ]?\d{1,7}$/.test(v)) { aviso(msg, "erro", "Confira o CRMV: a sigla do estado e o número, por exemplo SP-12345."); $("m-crmv").focus(); return; }
        d.crmv = v || null;
      }
      if (mexe && novo) {
        d.papel = f[0]; d.funcoes = f.slice(1); d.permissoes = PERM.total(rascunho()) ? {} : ajustes;
        if (f.indexOf("dono") > -1 && !alvoDono && !confirm("Tornar " + q.nome + " dono também? A pessoa passa a ter acesso total, inclusive para tirar o seu acesso.")) return;
      }
      if (!Object.keys(d).length) { aviso(msg, "sucesso", "Nada para salvar."); return; }
      ocupado(botao, true);
      D.mudarMembro(estado.empresa.id, uid, d).then(recarregarEquipe).then(function () { telaMembro(t, uid, "<b>Salvo.</b> " + (eu ? "" : "Vale na próxima tela que a pessoa abrir.")); })
        .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
    });
    if ($("m-acesso")) $("m-acesso").addEventListener("click", function () {
      var b = $("m-acesso"), pedido;
      if (q.pendente) {
        if (!confirm("Cancelar o convite de " + q.nome + "?")) return;
        pedido = D.removerMembro(estado.empresa.id, uid);
      } else {
        if (q.ativo && !confirm("Desativar o acesso de " + q.nome + "? A pessoa deixa de ver os dados na hora. O que ela fez continua no histórico.")) return;
        pedido = D.mudarMembro(estado.empresa.id, uid, { ativo: !q.ativo });
      }
      ocupado(b, true, "…");
      pedido.then(recarregarEquipe).then(function () { if (q.pendente) location.hash = "equipe"; else telaMembro(t, uid); })
        .catch(function (e) { ocupado(b, false); aviso($("m-msg"), "erro", esc(traduzir(e))); });
    });
  }

  // Pessoa sem acesso com horários pela frente: mostra e passa para outro profissional
  function horariosDe(q, alvo) {
    var agora = new Date(), ativas = estado.unidades.filter(function (u) { return u.ativa; });
    Promise.all(ativas.map(function (u) { return D.agenda(estado.empresa.id, u.id, agora.toISOString(), somaDias(dia(agora), 180).toISOString()); })).then(function (r) {
      var l = [].concat.apply([], r).filter(function (a) { return a.profissional === q.usuario && (a.status === "agendado" || a.status === "confirmado"); });
      if (!alvo.isConnected || !l.length) return;
      l.sort(function (x, y) { return new Date(x.inicio) - new Date(y.inicio); });
      var outros = profissionaisAtivos().filter(function (x) { return x.usuario !== q.usuario; });
      alvo.innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Horários ainda no nome desta pessoa</h2><span class="cc-selo cc-selo-atencao">' + l.length + '</span></div><ul class="linhas">' + l.slice(0, 5).map(function (a) {
        return '<li><div class="linha-info"><b>' + esc(a.pacientes.nome) + "</b><small>" + esc(dataHora(a.inicio) + (a.servicos ? " · " + a.servicos.nome : "")) + "</small></div></li>";
      }).join("") + "</ul>" + (l.length > 5 ? '<p class="apoio">e mais ' + (l.length - 5) + ".</p>" : "") +
        '<div class="form-linha"><div class="cc-campo curto"><label for="mh-quem">Passar para</label><select id="mh-quem"><option value="">Sem profissional</option>' + outros.map(function (x) { return '<option value="' + esc(x.usuario) + '">' + esc(x.nome) + "</option>"; }).join("") + '</select></div><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" id="mh-passar">' + (l.length === 1 ? "Passar o horário" : "Passar os " + l.length + " horários") + '</button></div><div class="mensagem" id="mh-msg" role="status"></div></div>';
      $("mh-passar").addEventListener("click", function () {
        var b = $("mh-passar"), quem = $("mh-quem").value || null, erros = [], fila = Promise.resolve();
        ocupado(b, true, "Passando…");
        l.forEach(function (a) { fila = fila.then(function () { return D.editarAgendamento(a.id, { profissional: quem }).catch(function (e) { erros.push(esc(a.pacientes.nome + ", " + dataHora(a.inicio)) + ": " + esc(traduzir(e))); }); }); });
        fila.then(function () {
          if (!alvo.isConnected) return;
          alvo.innerHTML = '<div class="mensagem" role="status"></div>';
          aviso(alvo.firstChild, erros.length ? "atencao" : "sucesso", erros.length ? "<b>" + erros.length + (erros.length === 1 ? " horário não passou." : " horários não passaram.") + "</b> " + erros.join("<br>") : "<b>Pronto.</b> Os horários foram passados" + (quem ? " para " + esc(nomeProfissional(quem)) : ", sem profissional definido") + ".");
        });
      });
    }).catch(function () {});
  }

  // Tela: Histórico de atividades (dono e administração)
  var GRUPOS_HIST = { agenda: ["Agenda", ["agendamentos"]], cadastros: ["Clientes e pacientes", ["clientes", "pacientes", "paciente_saude", "paciente_responsaveis", "avisos_tutor", "importacoes"]], clinico: ["Prontuário", ["atendimentos", "prescricoes", "vacinas_aplicadas", "exames"]],
    dinheiro: ["Contas e financeiro", ["cobrancas", "conta_itens", "conta_pagamentos", "lancamentos"]], estoque: ["Estoque", ["produtos", "estoque_movimentos"]], equipe: ["Equipe", ["equipe", "funcionarios"]], empresa: ["Empresa e serviços", ["empresas", "unidades", "servicos", "assinaturas"]] };
  var OQUE_HIST = { agendamentos: "um horário de", clientes: "o cliente", pacientes: "o paciente", atendimentos: "um atendimento de", prescricoes: "a receita de", vacinas_aplicadas: "a vacina de", exames: "o exame de",
    equipe: "o acesso de", funcionarios: "o cadastro de", empresas: "os dados de", unidades: "a unidade", servicos: "o serviço", produtos: "o produto", estoque_movimentos: "o estoque", lancamentos: "o lançamento", cobrancas: "a conta de", conta_itens: "o item", conta_pagamentos: "o pagamento de", paciente_saude: "a saúde de", paciente_responsaveis: "o responsável de", avisos_tutor: "o lembrete de" };
  var CAMPOS_HIST = { preco_venda: "preço de venda", custo: "custo", estoque_min: "quantidade mínima", codigo: "código", marca: "marca", fornecedor: "fornecedor", local: "onde fica", motivo_encerramento: "motivo", relacao: "relação", autoriza: "autoriza procedimentos", retorno: "retorno previsto", retorno_motivo: "retorno previsto", valor: "valor", forma: "forma", vencimento: "vencimento", pago_em: "pagamento", descricao: "descrição", categoria: "categoria", quantidade: "quantidade", desconto: "desconto", motivo_desconto: "motivo do desconto", motivo_retirada: "motivo", motivo_estorno: "motivo", prioridade: "prioridade", encaixe: "encaixe", motivo_cancelamento: "motivo", nome: "nome", cargo: "cargo", status: "situação", inicio: "início", fim: "fim", profissional: "profissional", preco: "preço", duracao_min: "duração", ativo: "ativo", ativa: "ativa", papel: "função principal", funcoes: "outras funções",
    permissoes: "permissões", crmv: "CRMV", plano: "plano", obito_em: "óbito", whatsapp: "WhatsApp", email: "e-mail", cpf: "CPF", cnpj: "CNPJ", cidade: "cidade", estado: "estado", endereco: "endereço", observacoes: "observações", servico: "serviço",
    especie: "espécie", raca: "raça", sexo: "sexo", nascimento: "nascimento", castrado: "castração", microchip: "microchip", pelagem: "pelagem", tipo_sanguineo: "tipo sanguíneo", cliente: "tutor", anamnese: "anamnese", exame_fisico: "exame físico",
    diagnostico: "diagnóstico", conduta: "conduta", peso_kg: "peso", temperatura_c: "temperatura", tipo: "tipo", resultado: "resultado", coletado_em: "coleta", unidade: "unidade", laboratorio: "laboratório" };
  function valorHist(campo, v) {
    if (v == null || v === "") return "vazio";
    if (campo === "status") return STATUS[v] || (STATUS_CONTA[v] || STATUS_EXAME[v] || [v])[0];
    if (campo === "papel") return PAPEIS[v] || v;
    if (campo === "prioridade") return PRIORIDADES[v] || v;
    if (campo === "funcoes") return v.map(function (f) { return PAPEIS[f] || f; }).join(", ") || "nenhuma";
    if (campo === "inicio" || campo === "fim") return dataHora(v);
    if (campo === "obito_em") return diaTexto(v);
    if (campo === "profissional") return nomeProfissional(v) || "outra pessoa";
    if (campo === "preco" || campo === "preco_venda" || campo === "valor" || campo === "desconto") return dinheiro(v);
    if (campo === "forma") return FORMAS[v] || v;
    if (campo === "categoria") return CATEG_DESPESA[v] || CATEG_PRODUTO[v] || v;
    if (campo === "vencimento" || campo === "pago_em") return data(v);
    if (campo === "duracao_min") return duracaoTexto(v);
    if (campo === "plano") return PLANOS[v] || v;
    if (typeof v === "boolean") return v ? "sim" : "não";
    return String(v);
  }
  function permHist(p) {
    var nomes = ["não vê", "vê", "edita"], l = Object.keys(p || {}).map(function (k) {
      return MODULOS[k] ? MODULOS[k][0] + ": " + nomes[p[k]] : { assinar: "Assinar", exportar: "Exportar", desconto: "Desconto", estornar: "Estornar", receber: "Receber" }[k] + ": " + (p[k] ? "sim" : "não");
    });
    return l.join(", ") || "padrão da função";
  }
  function fraseHist(h) {
    var c = h.campos || {}, de = h.resumo ? " <b>" + esc(h.resumo) + "</b>" : "", verbo = { INSERT: "criou", UPDATE: "alterou", DELETE: "apagou" }[h.acao] || h.acao;
    if (h.acao === "LEITURA") return "abriu o prontuário de" + de;
    if (h.acao === "IMPORTACAO") return "trouxe de outro sistema: <b>" + esc(h.resumo) + "</b>";
    if (h.acao === "IMPORTACAO_DESFEITA") return "desfez a importação de <b>" + esc(h.resumo) + "</b>";
    if (h.acao === "EXPORTACAO") return "exportou " + ({ clientes: "clientes e pacientes", agenda: "a agenda", vacinas: "vacinas e exames", prontuarios: "os prontuários", relatorio: "um relatório" }[h.resumo] || "dados");
    if (h.tabela === "atendimentos" && "assinado_em" in c) return "assinou o atendimento de" + de;
    if (h.tabela === "atendimentos" && "cancelado_em" in c) return "cancelou o atendimento de" + de;
    if (h.tabela === "agendamentos" && c.status) {
      var st = { chegou: c.status[0] === "em_atendimento" ? "devolveu para a fila" : "registrou a chegada de", em_atendimento: "iniciou o atendimento de", concluido: "concluiu o atendimento de", cancelado: "cancelou o horário de", faltou: "marcou falta de", confirmado: "confirmou o horário de" }[c.status[1]];
      if (st) return st + de;
    }
    if (h.tabela === "paciente_saude") return (h.acao === "INSERT" ? "registrou na ficha de" : "encerrou na ficha de") + de;
    if (h.tabela === "paciente_responsaveis") return (h.acao === "INSERT" ? "incluiu o responsável" : "removido_em" in c ? "retirou o responsável" : "alterou o responsável") + de;
    if (h.tabela === "assinaturas") return "atualizou a assinatura:" + de;
    if (h.tabela === "estoque_movimentos") return "mexeu no estoque:" + de;
    if (h.tabela === "produtos" && h.acao === "INSERT") return "cadastrou o produto" + de;
    if (h.tabela === "avisos_tutor") return "dispensou o lembrete" + de;
    if (h.tabela === "pacientes" && c.obito_em) return (c.obito_em[1] ? "registrou o óbito de" : "desfez o registro de óbito de") + de;
    if (h.tabela === "conta_pagamentos") return (h.acao === "INSERT" ? "recebeu de" : "estornou o pagamento de") + de;
    if (h.tabela === "conta_itens") return (h.acao === "INSERT" ? "lançou na conta:" : "retirado_em" in c ? "retirou da conta:" : "alterou na conta:") + de;
    if (h.tabela === "cobrancas") {
      if (h.acao === "INSERT") return "abriu a conta de" + de;
      if (c.status) return (c.status[1] === "cancelada" ? "cancelou a conta de" : c.status[1] === "aberta" ? "reabriu a conta de" : c.status[0] === "aberta" ? "fechou a conta de" : "atualizou a conta de") + de;
    }
    if (h.tabela === "lancamentos") {
      if (h.acao === "INSERT") return "lançou" + de;
      if ("cancelado_em" in c) return "cancelou o lançamento" + de;
      if (c.pago_em) return (c.pago_em[1] ? "marcou como pago" : "desfez o pagamento de") + de;
    }
    if (h.tabela === "equipe") {
      if ("aceito_em" in c) return "aceitou o convite da equipe";
      if (h.acao === "INSERT") return h.usuario === h.registro ? "entrou na equipe" : "convidou" + de;
      if (h.acao === "DELETE") return h.usuario === h.registro ? "recusou o convite" : "cancelou o convite de" + de;
      if (c.ativo) return (c.ativo[1] ? "reativou" : "desativou") + " o acesso de" + de;
    }
    if (h.acao === "INSERT") verbo = { agendamentos: "marcou", prescricoes: "incluiu na receita", vacinas_aplicadas: "registrou a vacina", exames: "pediu o exame", clientes: "cadastrou o cliente", pacientes: "cadastrou o paciente", funcionarios: "cadastrou", atendimentos: "abriu um atendimento de" }[h.tabela] || verbo;
    var curto = h.acao === "INSERT" && ["prescricoes", "vacinas_aplicadas", "exames", "clientes", "pacientes", "funcionarios", "atendimentos"].indexOf(h.tabela) > -1;
    return verbo + (curto ? "" : " " + (OQUE_HIST[h.tabela] || "um registro")) + de;
  }
  function detalheHist(h) {
    if (h.acao !== "UPDATE" || !h.campos) return "";
    var valores = [], nomes = [];
    Object.keys(h.campos).forEach(function (k) {
      if (/_em$/.test(k) && k !== "obito_em" && k !== "pago_em") return;
      var v = h.campos[k], rot = CAMPOS_HIST[k];
      if (!rot) return;
      if (k === "permissoes" && v) valores.push("Permissões: " + permHist(v[1]));
      else if ((k === "motivo_cancelamento" || k === "motivo_retirada" || k === "motivo_estorno" || k === "motivo_encerramento") && v) { if (v[1]) valores.push("Motivo: " + v[1]); }
      else if (v) valores.push(rot.charAt(0).toUpperCase() + rot.slice(1) + ": " + valorHist(k, v[0]) + " → " + valorHist(k, v[1]));
      else nomes.push(rot);
    });
    if (nomes.length) valores.push("Mudou: " + nomes.join(", "));
    return valores.join(" · ");
  }
  var filtroHist = { quem: "", grupo: "" };
  function telaHistorico(t) {
    if (!gestor()) { semAcesso(t, "Histórico"); return; }
    var lista = [], acabou = false, vez = 0;
    t.innerHTML = cabeca(estado.empresa.nome, "Histórico") + '<p class="apoio">Quem fez o quê, e quando. Ninguém altera nem apaga estes registros.</p>' +
      '<div class="hist-filtros"><label class="so-leitor" for="hi-quem">Pessoa</label><select id="hi-quem"><option value="">Todas as pessoas</option>' +
      estado.equipe.filter(function (q) { return !q.pendente; }).map(function (q) { return '<option value="' + esc(q.usuario) + '"' + (q.usuario === filtroHist.quem ? " selected" : "") + ">" + esc(q.nome) + "</option>"; }).join("") + "</select>" +
      '<label class="so-leitor" for="hi-grupo">Assunto</label><select id="hi-grupo"><option value="">Todos os assuntos</option>' +
      Object.keys(GRUPOS_HIST).filter(function (g) { return g !== "clinico" || ehClinica(); }).map(function (g) { return '<option value="' + g + '"' + (g === filtroHist.grupo ? " selected" : "") + ">" + GRUPOS_HIST[g][0] + "</option>"; }).join("") + "</select></div>" +
      '<div id="hi-lista" aria-live="polite"><p class="carregando">Carregando…</p></div><div><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" id="hi-mais" hidden>Ver mais antigos</button></div>';
    function desenhar() {
      if (!lista.length) { $("hi-lista").innerHTML = '<div class="cc-cartao vazio"><p>Nada por aqui ainda.</p><p>O histórico começa a contar a partir da ativação deste recurso.</p></div>'; $("hi-mais").hidden = true; return; }
      var juntos = [];
      lista.forEach(function (h) {   // a mesma pessoa salvando o mesmo registro várias vezes vira uma linha só
        var u = juntos[juntos.length - 1];
        if (u && u.h.acao === "UPDATE" && h.acao === "UPDATE" && u.h.tabela === h.tabela && u.h.registro === h.registro && u.h.usuario === h.usuario && fraseHist(u.h) === fraseHist(h) && detalheHist(u.h) === detalheHist(h)) u.n++;
        else juntos.push({ h: h, n: 1 });
      });
      var dias = "", atual = "";
      juntos.forEach(function (j) {
        var h = j.h, d = new Date(h.em).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }), det = detalheHist(h);
        if (d !== atual) { dias += (atual ? "</ul></section>" : "") + '<section class="cc-cartao"><h2 class="hist-dia">' + esc(d) + '</h2><ul class="hist">'; atual = d; }
        var link = h.acao === "DELETE" ? "" : { clientes: "cliente/", pacientes: "paciente/", atendimentos: "atendimento/", cobrancas: "conta/", equipe: "membro/", funcionarios: "funcionario/" }[h.tabela];
        dias += '<li><time>' + esc(hora(h.em)) + "</time><div><p><b>" + esc(h.quem || "Sistema") + "</b> " + fraseHist(h) + (j.n > 1 ? " <small>(" + j.n + " vezes)</small>" : "") + "</p>" + (det ? "<small>" + esc(det) + "</small>" : "") + "</div>" +
          (link && h.registro ? '<a class="cc-link" href="#' + link + esc(h.registro) + '">Abrir</a>' : "") + "</li>";
      });
      $("hi-lista").innerHTML = dias + "</ul></section>";
      $("hi-mais").hidden = acabou;
    }
    function buscar(mais) {
      var minha = ++vez, ultimo = mais && lista.length ? lista[lista.length - 1].id : null;
      D.historico(estado.empresa.id, filtroHist.quem, filtroHist.grupo ? GRUPOS_HIST[filtroHist.grupo][1] : null, ultimo).then(function (l) {
        if (minha !== vez || !$("hi-lista")) return;
        lista = mais ? lista.concat(l) : l; acabou = l.length < 60;
        ocupado($("hi-mais"), false); desenhar();
      }).catch(function (e) { if (minha === vez && $("hi-lista")) { ocupado($("hi-mais"), false); $("hi-lista").innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; } });
    }
    $("hi-quem").addEventListener("change", function () { filtroHist.quem = $("hi-quem").value; buscar(false); });
    $("hi-grupo").addEventListener("change", function () { filtroHist.grupo = $("hi-grupo").value; buscar(false); });
    $("hi-mais").addEventListener("click", function () { ocupado($("hi-mais"), true, "Carregando…"); buscar(true); });
    buscar(false);
  }

  // Tela: Unidades
  function telaUnidades(t) {
    var pode = gestor(), business = estado.empresa.plano === "business";
    var linhas = estado.unidades.map(function (u) {
      var acao = pode && !u.principal ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-unidade="' + esc(u.id) + '">' + (u.ativa ? "Desativar" : "Reativar") + "</button>" : "";
      return "<tr><td><b>" + esc(u.nome) + "</b>" + (u.principal ? "<small>Unidade principal</small>" : "") + "</td><td>" + esc(u.cidade || "") + (u.estado ? "/" + esc(u.estado) : "") + "</td><td>" + esc(telefone(String(u.whatsapp || "").replace(/^55/, ""))) + "</td><td>" +
        (u.ativa ? '<span class="cc-selo cc-selo-sucesso">Ativa</span>' : '<span class="cc-selo cc-selo-neutro">Inativa</span>') + '</td><td class="acoes">' + acao + "</td></tr>";
    }).join("");
    var form = '<form id="form-unidade" class="cc-campos" novalidate><div class="form-linha">' +
      '<div class="cc-campo"><label for="u-nome">Nome da unidade</label><input id="u-nome" maxlength="60" placeholder="Ex.: Unidade Centro"' + (business ? "" : " disabled") + "></div>" +
      '<div class="cc-campo curto"><label for="u-cidade">Cidade <span class="opcional">(opcional)</span></label><input id="u-cidade" maxlength="80"' + (business ? "" : " disabled") + "></div>" +
      '<div class="cc-campo curto"><label for="u-estado">Estado</label><select id="u-estado"' + (business ? "" : " disabled") + ">" + opcoesUF(estado.empresa.estado || "") + "</select></div>" +
      '<button class="cc-botao cc-botao-principal" type="submit"' + (business ? "" : " disabled") + ">" + icone("mais") + "Adicionar</button></div>" +
      '<div class="mensagem" id="u-msg" role="alert"></div></form>';
    t.innerHTML = cabeca(estado.empresa.nome, "Unidades") +
      (pode ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Nova unidade</h2></div>' +
        (business ? "" : '<div class="cc-alerta cc-alerta-info" style="margin-bottom:16px">' + icone("predio") + "<span><b>Mais de uma unidade é do plano Business.</b> A agenda, o estoque e o financeiro passam a ser separados por unidade. <a href=\"#plano\">Ver planos</a></span></div>") +
        form + "</div>" : "") +
      '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Unidade</th><th>Cidade</th><th>WhatsApp</th><th>Status</th><th><span class="so-leitor">Ações</span></th></tr></thead><tbody>' + linhas + "</tbody></table></div>" +
      '<div class="mensagem" id="un-msg" role="alert"></div>';

    function recarregar() {
      return D.unidades(estado.empresa.id).then(function (u) {
        estado.unidades = u;
        if (estado.unidade && !u.some(function (x) { return x.id === estado.unidade.id && x.ativa; })) estado.unidade = u.filter(function (x) { return x.principal; })[0];
        montarBarra(); telaUnidades(t);
      });
    }
    var f = $("form-unidade");
    if (f) f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var nome = $("u-nome").value.trim(), botao = f.querySelector("button[type=submit]");
      if (nome.length < 2) { aviso($("u-msg"), "erro", "Dê um nome à unidade, por exemplo Unidade Centro."); $("u-nome").focus(); return; }
      ocupado(botao, true, "Adicionando…");
      D.criarUnidade(estado.empresa.id, { nome: nome, cidade: $("u-cidade").value.trim() || null, estado: $("u-estado").value || null })
        .then(recarregar).catch(function (e) { ocupado(botao, false); aviso($("u-msg"), "erro", esc(traduzir(e))); });
    });
    t.querySelectorAll("[data-unidade]").forEach(function (b) {
      b.addEventListener("click", function () {
        var u = estado.unidades.filter(function (x) { return x.id === b.dataset.unidade; })[0];
        if (u.ativa && !confirm("Desativar " + u.nome + "? Ela some dos seletores, mas o histórico fica guardado.")) return;
        D.editarUnidade(u.id, { ativa: !u.ativa }).then(recarregar).catch(function (e) { aviso($("un-msg"), "erro", esc(traduzir(e))); });
      });
    });
  }

  // ---------- Plano e prazo ----------
  function tituloPlano(s) {
    var p = s.planos.filter(function (x) { return x.id === s.escolhido; })[0];
    if (s.situacao === "ativa") return "Plano " + (PLANOS[s.plano || estado.empresa.plano] || "ativo");
    if (s.situacao === "cortesia") return s.motivo === "fundadora" ? "Clínica fundadora: uso grátis" : "Uso grátis por parceria";
    if (s.situacao === "teste") return "Teste grátis" + (s.dias > 0 ? ": " + (s.dias === 1 ? "falta 1 dia" : "faltam " + s.dias + " dias") : ": último dia");
    return "Teste terminado" + (p ? ", plano " + p.nome + " escolhido" : "");
  }
  function fimPlano(s) { return (s.situacao === "vencida" ? "terminou em " : s.situacao === "ativa" ? "pago até " : "até ") + data(s.ate); }
  function vespera(iso) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() - 1); return data(isoDia(d)); }
  function faixaPlano() {
    var s = estado.assinatura, f = $("faixa-plano"), txt = "";
    if (s && s.bloqueada) txt = "<b>Só consulta.</b> O período de uso terminou e tudo continua guardado. " + (gestor() ? "" : "Fale com o dono da empresa.");
    else if (s && gestor() && s.situacao === "vencida" && s.cobranca) txt = "O teste terminou. Escolha um plano até <b>" + vespera(s.trava_em) + "</b> para continuar registrando. ";
    else if (s && gestor() && (s.situacao === "teste" || s.situacao === "cortesia") && s.dias <= 5) txt = (s.situacao === "teste" ? "O teste grátis" : "O uso grátis") + " termina <b>" + (s.dias > 1 ? "em " + s.dias + " dias" : s.dias === 1 ? "amanhã" : "hoje") + "</b>. ";
    f.hidden = !txt; f.classList.toggle("travada", !!(s && s.bloqueada));
    f.innerHTML = txt && "<span>" + txt + "</span>" + (gestor() ? '<a href="#plano">Ver planos</a>' : "");
  }
  var SIT_MENSAL = { paga: ["Paga", "sucesso"], pendente: ["A vencer", "neutro"], atrasada: ["Atrasada", "erro"], devolvida: ["Devolvida", "neutro"], contestada: ["Contestada", "atencao"] };
  function telaPlano(t, nada, aba, recado) {
    var s = estado.assinatura;
    if (!gestor() || !s) { semAcesso(t, "Plano"); return; }
    var emp = estado.empresa.id, unid = { start: "Uma unidade", pro: "Uma unidade", business: "Várias unidades" };
    // pagamento: só vem para o dono, e só quando está ligado para esta empresa (sql/015)
    var g = ehDono() && s.pagamento || null, c = g && g.contrato, w = g && g.aguardando, vale = c && c.situacao === "ativo";
    var nomeDe = function (id) { return (s.planos.filter(function (p) { return p.id === id; })[0] || {}).nome || ""; };
    t.innerHTML = cabeca(estado.empresa.nome, "Plano") +
      (g && g.modo === "teste" ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span><b>Pagamento em teste.</b> Só a administração do Abanô vê esta parte, e nenhum dinheiro é de verdade.</span></div>" : "") +
      '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>' + esc(tituloPlano(s)) + '</h2><span class="cc-selo cc-selo-' + (s.situacao === "vencida" ? "atencao" : "sucesso") + '">' + esc(fimPlano(s)) + "</span></div>" +
      (c ? cartaoContrato(c, g) : '<p class="exportar-texto">' + plural(s.pessoas, "pessoa usa", "pessoas usam") + " o sistema hoje. " +
      (s.bloqueada ? "O painel está só para consulta: dá para ver e exportar tudo, mas não registrar nada novo."
        : s.situacao === "ativa" ? "Não há renovação marcada. Para continuar depois desta data, assine um plano abaixo."
        : s.cobranca ? "Quando o prazo termina sem um plano pago, o painel fica só para consulta. Nada é apagado."
          : g ? "Você pode assinar agora sem perder nenhum dia grátis."
          : s.situacao === "vencida" ? "A cobrança ainda não começou, então você continua usando normalmente. Avisamos aqui antes de qualquer mudança."
          : "A cobrança ainda não começou: quando este prazo acabar, você continua usando normalmente. Avisamos aqui antes de qualquer mudança.") + "</p>") + '<div class="mensagem" id="pl-msg" role="status"></div></div>' +
      (w ? cartaoAguardando(w, g) : "") +
      '<div class="cc-cartao" id="pl-planos"><div class="cc-cartao-topo"><h2>' + (vale ? "Trocar de plano" : g ? "Assinar um plano" : s.situacao === "ativa" ? "Planos" : "Escolha o seu plano") + '</h2></div><ul class="linhas planos-lista">' +
      s.planos.map(function (p) {
        var meu = vale ? p.id === c.plano : p.id === s.escolhido, cabe = s.pessoas <= p.pessoas, paga = g && !g.desde;
        return '<li><span class="linha-info"><b>' + esc(p.nome) + "</b><small>Até " + esc(p.pessoas) + " pessoas com acesso · " + unid[p.id] + "</small>" + (cabe ? "" : "<small>Sua equipe tem mais pessoas do que este plano permite</small>") + "</span>" +
          '<span class="plano-preco"><b>' + dinheiro(p.preco) + "</b><small>por mês</small></span>" +
          (paga ? (meu && vale ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-assinar="' + esc(p.id) + '">Mudar forma</button>' : '<button class="cc-botao cc-botao-' + (meu ? "principal" : "secundario") + ' cc-botao-pequeno" type="button" data-assinar="' + esc(p.id) + '"' + (cabe ? "" : " disabled") + ' aria-label="' + (vale ? "Trocar para o" : "Assinar o") + " plano " + esc(p.nome) + '">' + (vale ? "Trocar" : "Assinar") + "</button>")
            : meu ? '<span class="cc-selo cc-selo-sucesso">Escolhido</span>' : ehDono() ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-plano="' + esc(p.id) + '"' + (cabe ? "" : " disabled") + ' aria-label="Escolher o plano ' + esc(p.nome) + '">Escolher</button>' : "") + "</li>";
      }).join("") + '</ul><p class="exportar-texto">' +
      (!ehDono() ? "Só o dono da empresa cuida do plano." : g && g.desde ? "O seu uso grátis ainda vai longe. Dá para assinar a partir de " + data(g.desde) + "." : g ? "Você paga todo mês, sem fidelidade, e cancela quando quiser." : "Escolher não cobra nada agora, e você pode trocar quando quiser.") + "</p></div>" +
      (g && g.mensalidades.length ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Mensalidades</h2></div><ul class="linhas">' + g.mensalidades.map(function (m) {
        var st = SIT_MENSAL[m.situacao] || ["", "neutro"];
        return '<li><span class="linha-info"><b>' + dinheiro(m.valor) + "</b><small>" + (m.pago_em && m.situacao === "paga" ? "Paga em " + data(m.pago_em) + " · vale de " + data(m.cobre_de) + " a " + data(m.cobre_ate) : "Vence em " + data(m.vencimento)) + "</small></span>" +
          '<span class="cc-selo cc-selo-' + st[1] + '">' + st[0] + "</span>" +
          (m.link && /^https:\/\//.test(m.link) ? '<a class="cc-botao cc-botao-texto cc-botao-pequeno" target="_blank" rel="noopener" href="' + esc(m.link) + '">' + (m.situacao === "atrasada" ? "Pagar agora" : "Ver") + "</a>" : "") + "</li>";
      }).join("") + "</ul></div>" : "");
    if (recado) aviso($("pl-msg"), recado.tipo || "sucesso", recado.texto || recado);

    function trocar(novo, msg) {
      if (emp !== estado.empresa.id) return;
      estado.assinatura = novo; faixaPlano();
      if (t.isConnected) telaPlano(t, null, null, msg);
    }
    function agir(b, acao, extra, espera, msg) {
      ocupado(b, true, espera);
      return D.pagamento(emp, acao, extra).then(function (novo) { trocar(novo, typeof msg === "function" ? msg(novo) : msg); })
        .catch(function (e) { if (t.isConnected && emp === estado.empresa.id) { ocupado(b, false); aviso(b.closest("#pl-forma") ? $("pf-msg") : b.closest("#pl-espera") ? $("pe-msg") : $("pl-msg"), "erro", esc(traduzir(e))); } });
    }
    t.querySelectorAll("[data-plano]").forEach(function (b) {
      b.addEventListener("click", function () {
        ocupado(b, true);
        D.escolherPlano(emp, b.dataset.plano).then(function (novo) { trocar(novo, "<b>Plano guardado.</b> Nada foi cobrado."); })
          .catch(function (e) { ocupado(b, false); aviso($("pl-msg"), "erro", esc(traduzir(e))); });
      });
    });
    t.querySelectorAll("[data-assinar]").forEach(function (b) { b.addEventListener("click", function () { formaDePagar(b.dataset.assinar); }); });
    if ($("pl-cancelar")) $("pl-cancelar").addEventListener("click", function () {
      if (!window.confirm("Cancelar a assinatura? Não haverá novas cobranças." + (s.situacao === "ativa" ? " Você continua usando até " + data(s.ate) + "." : "") + " Nada do que está registrado é apagado.")) return;
      agir(this, "cancelar", null, "Cancelando…", "<b>Assinatura cancelada.</b> Não haverá novas cobranças.");
    });

    // Passo 2: Pix automático ou cartão
    function formaDePagar(id) {
      var p = s.planos.filter(function (x) { return x.id === id; })[0], hj = isoDia(new Date()), livre = s.situacao !== "vencida" && s.ate >= hj, ini = new Date((livre ? s.ate : hj) + "T12:00:00");
      if (livre) ini.setDate(ini.getDate() + 1);
      ini = data(isoDia(ini));
      var caixa = $("pl-planos"), mesmoCartao = vale && c.forma === "cartao", atual = vale && c.plano === id ? c.forma : null;
      var op = function (v, tit, txt) { return atual === v && c.debito !== "recusado" ? "" : '<label class="forma-opcao"><input type="radio" name="pf" value="' + v + '"><span><b>' + tit + "</b><small>" + txt + "</small></span></label>"; };
      caixa.id = "pl-forma";
      caixa.innerHTML = '<div class="cc-cartao-topo"><h2>Plano ' + esc(p.nome) + ": " + dinheiro(p.preco) + ' por mês</h2></div><form id="pf" novalidate><fieldset class="formas"><legend>Como você quer pagar?</legend>' +
        op("pix", "Pix automático", "Você autoriza uma vez no aplicativo do banco e paga o primeiro mês. Depois, o valor sai sozinho todo mês." + (livre ? " O mês que você pagar agora começa em " + ini + ", depois dos dias que você já tem." : "")) +
        op("cartao", "Cartão de crédito", mesmoCartao && !atual ? "Usa o cartão que você já cadastrou. O valor novo entra na próxima cobrança." : "Você digita o cartão na página segura do Asaas. " + (livre ? "A primeira cobrança sai em " + ini + " e depois todo mês." : "A cobrança sai hoje e depois todo mês.")) + "</fieldset>" +
        (g.documento ? "" : '<div class="cc-campo curto forma-doc"><label for="pf-doc">CNPJ ou CPF de quem paga</label><input id="pf-doc" inputmode="numeric" autocomplete="off" maxlength="18"><span class="ajuda">Fica guardado nos dados da empresa.</span></div>') +
        '<div class="mensagem" id="pf-msg" role="status"></div><div class="forma-botoes"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Continuar</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="pf-voltar">Voltar</button></div></form>';
      var radios = caixa.querySelectorAll("[name=pf]"); radios[0].checked = true; radios[0].focus(); caixa.scrollIntoView({ block: "nearest" });
      $("pf-voltar").addEventListener("click", function () { telaPlano(t); });
      $("pf").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var b = ev.submitter || this.querySelector("[type=submit]"), forma = caixa.querySelector("[name=pf]:checked").value, guardado = Promise.resolve();
        if (!g.documento) {
          var doc = soDigitos($("pf-doc").value);
          if (!documentoValido(doc)) { aviso($("pf-msg"), "erro", "Confira o CNPJ ou CPF: algum número não bate."); $("pf-doc").focus(); return; }
          guardado = D.editarEmpresa(emp, doc.length === 14 ? { cnpj: doc } : { cpf: doc }).then(function () { g.documento = doc; estado.empresa[doc.length === 14 ? "cnpj" : "cpf"] = doc; });
        }
        ocupado(b, true, "Preparando…");
        guardado.then(function () {
          ocupado(b, false);
          return agir(b, "assinar", { plano: id, forma: forma }, "Preparando…", function (novo) { return novo.pagamento && novo.pagamento.aguardando ? null : "<b>Plano trocado.</b> O valor novo entra na próxima cobrança."; });
        }).catch(function (e) { ocupado(b, false); if ($("pf-msg")) aviso($("pf-msg"), "erro", esc(traduzir(e))); });
      });
    }

    // Esperando o pagamento: a tela se atualiza sozinha
    if (w) {
      var pronto = function (novo) { var x = novo.pagamento; return x && !x.aguardando && x.contrato ? "<b>Tudo certo!</b> " + (x.contrato.forma === "pix" ? "Pagamento recebido." : "Cartão confirmado.") + " O plano " + esc(nomeDe(x.contrato.plano)) + " está ativo." : null; };
      if ($("pe-copiar")) $("pe-copiar").addEventListener("click", function () {
        var b = this, campo = $("pe-codigo");
        (navigator.clipboard ? navigator.clipboard.writeText(campo.value) : Promise.reject()).catch(function () { campo.select(); document.execCommand("copy"); })
          .then(function () { b.textContent = "Copiado"; setTimeout(function () { if (b.isConnected) b.textContent = "Copiar código"; }, 2500); });
      });
      $("pe-conferir").addEventListener("click", function () {
        agir(this, "conferir", null, "Conferindo…", function (novo) { return pronto(novo) || { tipo: "info", texto: "O pagamento ainda não chegou. Costuma levar alguns segundos, e esta tela avisa sozinha." }; });
      });
      if ($("pe-simular")) $("pe-simular").addEventListener("click", function () { agir(this, "simular", null, "Simulando…", pronto); });
      $("pe-desistir").addEventListener("click", function () { agir(this, "desistir", null, "Cancelando…", { tipo: "info", texto: "Pedido cancelado. Nada foi cobrado." }); });
      var vezes = 0, secao = $("pl-espera"), espiar = function () {
        if (!secao.isConnected || emp !== estado.empresa.id || ++vezes > 720) return;
        (document.hidden ? Promise.resolve(null) : D.assinatura(emp)).then(function (novo) {
          if (!secao.isConnected) return;
          var x = novo && novo.pagamento;
          if (x && !x.aguardando) trocar(novo, pronto(novo) || { tipo: "info", texto: "Esse pedido venceu e nada foi cobrado. É só escolher o plano de novo." });
          else setTimeout(espiar, 5000);
        });
      };
      setTimeout(espiar, 5000);
    }
    // Voltou da página do cartão
    var volta = new URLSearchParams(location.search).get("pagamento");
    if (volta && g) {
      history.replaceState(null, "", location.pathname + location.hash);
      if (volta === "ok") { aviso($("pl-msg"), "info", "Confirmando com o Asaas…"); D.pagamento(emp, "conferir").then(function (novo) { var x = novo.pagamento; trocar(novo, x && x.contrato && !x.aguardando ? "<b>Tudo certo!</b> Cartão confirmado." : { tipo: "info", texto: "Recebemos o seu cartão. A confirmação chega em instantes nesta tela." }); }).catch(function () { aviso($("pl-msg"), "info", "A confirmação chega em instantes nesta tela."); }); }
      else aviso($("pl-msg"), "info", "Você saiu da página do cartão. Nada foi cobrado.");
    }
  }
  function cartaoContrato(c, g) {
    var prox = g.mensalidades.filter(function (m) { return m.situacao === "pendente"; }).pop(), atrasada = g.mensalidades.filter(function (m) { return m.situacao === "atrasada"; })[0];
    var ult = g.mensalidades.filter(function (m) { return m.situacao === "paga"; })[0], dia = prox ? prox.vencimento : ult && ult.cobre_ate ? depoisDe(ult.cobre_ate) : c.inicio;
    var l = function (a, b) { return '<div class="contrato-linha"><span>' + a + "</span><b>" + b + "</b></div>"; };
    if (c.situacao !== "ativo") return '<p class="exportar-texto">A assinatura está sendo cancelada. Não haverá novas cobranças.</p>';
    return (atrasada ? '<div class="cc-alerta cc-alerta-atencao">' + icone("alerta") + "<span>A mensalidade de " + data(atrasada.vencimento) + " não foi paga. " + (c.forma === "pix" ? "Confira o saldo da conta ou pague pelo botão em Mensalidades." : "Confira o cartão ou pague pelo botão em Mensalidades.") + "</span></div>" : "") +
      (c.debito === "recusado" ? '<div class="cc-alerta cc-alerta-atencao">' + icone("alerta") + "<span>Recebemos o seu pagamento, mas o banco não ligou o Pix automático. Para o próximo mês, toque em <b>Mudar forma</b> e autorize de novo.</span></div>" : "") +
      l("Plano", esc(PLANOS[c.plano] || c.plano) + ", " + dinheiro(c.valor) + " por mês") + l("Pagamento", c.forma === "pix" ? "Pix automático" : "Cartão de crédito") +
      (c.debito === "recusado" ? "" : l("Próxima cobrança", data(dia))) +
      (c.forma === "pix" && !c.debito ? '<p class="exportar-texto">O banco está confirmando o Pix automático. Isso pode levar alguns minutos.</p>' : "") +
      '<button class="cc-botao cc-botao-texto cc-botao-pequeno contrato-cancelar" type="button" id="pl-cancelar">Cancelar assinatura</button>';
  }
  function depoisDe(iso) { var d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + 1); return isoDia(d); }
  function cartaoAguardando(w, g) {
    var pix = w.forma === "pix", ate = new Date(w.expira_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    return '<div class="cc-cartao" id="pl-espera"><div class="cc-cartao-topo"><h2>' + (pix ? "Pague com Pix automático" : "Cadastre o cartão") + '</h2><span class="cc-selo cc-selo-atencao">vale até ' + ate + "</span></div>" +
      (pix ? '<div class="pix-caixa">' + (w.imagem && /^[A-Za-z0-9+/=\s]+$/.test(w.imagem) ? '<img alt="QR Code do Pix" width="180" height="180" src="data:image/png;base64,' + w.imagem + '">' : "") +
        "<div><p><b>" + dinheiro(w.valor) + "</b>, plano " + esc(PLANOS[w.plano]) + '</p><ol class="pix-passos"><li>Abra o aplicativo do seu banco e leia o QR Code, ou copie o código.</li><li>Confira e autorize o <b>Pix automático</b>.</li><li>Pronto: nos próximos meses o banco paga sozinho.</li></ol>' +
        '<div class="pix-copia"><input id="pe-codigo" readonly aria-label="Código Pix copia e cola" value="' + esc(w.copia_cola) + '"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" id="pe-copiar">Copiar código</button></div></div></div>'
        : '<p class="exportar-texto">Plano ' + esc(PLANOS[w.plano]) + ", " + dinheiro(w.valor) + " por mês. A primeira cobrança sai em " + data(w.inicio) + '. O cartão é digitado na página segura do Asaas e não passa pelo Abanô.</p><a class="cc-botao cc-botao-principal cc-botao-pequeno" href="' + esc(/^(https:\/\/|#)/.test(w.link || "") ? w.link : "#plano") + '">Ir para a página do cartão</a>') +
      '<div class="mensagem" id="pe-msg" role="status"></div><div class="forma-botoes"><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" id="pe-conferir">' + (pix ? "Já paguei" : "Já cadastrei") + "</button>" +
      (g.modo === "teste" && pix ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" id="pe-simular">Simular pagamento</button>' : "") +
      '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="pe-desistir">Desistir</button></div></div>';
  }
  function documentoValido(d) {
    if (/^(\d)\1*$/.test(d) || (d.length !== 11 && d.length !== 14)) return false;
    var dv = function (n) { var s = 0, p = d.length === 11 ? n + 1 : n - 7; for (var i = 0; i < n; i++) { s += d[i] * p; p = d.length === 14 && p === 2 ? 9 : p - 1; } s = s % 11; return s < 2 ? 0 : 11 - s; };
    return dv(d.length - 2) === +d[d.length - 2] && dv(d.length - 1) === +d[d.length - 1];
  }

  // Tela: Dados da clínica
  function telaClinica(t) {
    var e = estado.empresa, pode = gestor();
    var zap = String(e.whatsapp || "").replace(/^55/, "");
    var sit = estado.assinatura, plano = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Plano</h2>' + (pode && sit ? '<a class="cc-link" href="#plano">Ver planos</a>' : "") + "</div>" +
      '<p class="exportar-texto">' + (sit ? esc(tituloPlano(sit)) + "." : esc(PLANOS[e.plano] || e.plano)) + "</p></div>";
    var exporta = !PERM.acao(meuAcesso(), "exportar") ? "" :
      '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Exportar os dados</h2></div>' +
      '<p class="exportar-texto">Os dados são da empresa. Baixe quando quiser: para guardar uma cópia, usar em outro programa ou levar para outro sistema.</p>' +
      '<div class="exportar-botoes">' +
      '<button class="cc-botao cc-botao-secundario" type="button" data-exportar="clientes">Clientes e pacientes <span>planilha</span></button>' +
      '<button class="cc-botao cc-botao-secundario" type="button" data-exportar="agenda">Agenda <span>planilha</span></button>' +
      (clinico() ? '<button class="cc-botao cc-botao-secundario" type="button" data-exportar="vacinas">Vacinas e exames <span>planilha</span></button>' : "") +
      (clinico() ? '<button class="cc-botao cc-botao-secundario" type="button" data-exportar="prontuarios">Prontuários <span>PDF</span></button>' : "") + '</div>' +
      '<div class="mensagem" id="x-msg" role="status"></div>' +
      '<p class="exportar-texto">As planilhas abrem no Excel e no Google Planilhas. Os prontuários abrem numa página pronta para imprimir: escolha <b>Salvar como PDF</b> na janela de impressão.</p></div>';
    if (pode) exporta = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Trazer de outro sistema</h2><a class="cc-link" href="#importar">Trazer dados</a></div><p class="exportar-texto">Tutores, ' + (ehClinica() ? "pacientes, vacinas e consultas" : "pets e vacinas") + " que estão em outro programa, por planilha.</p></div>" + exporta;
    if (!pode) {
      t.innerHTML = cabeca("Empresa", ehClinica() ? "Dados da clínica" : "Dados da empresa") +
        '<div class="cc-cartao"><dl class="dl"><dt>Nome</dt><dd>' + esc(e.nome) + "</dd><dt>Tipo</dt><dd>" + esc(TIPOS[e.tipo] || e.tipo) + "</dd><dt>WhatsApp</dt><dd>" + esc(telefone(zap)) + "</dd><dt>Cidade</dt><dd>" + esc(e.cidade || "") + (e.estado ? "/" + esc(e.estado) : "") + "</dd></dl></div>" + plano + exporta;
      ligarExportar(t);
      return;
    }
    t.innerHTML = cabeca("Empresa", ehClinica() ? "Dados da clínica" : "Dados da empresa") +
      '<div class="cc-cartao"><form id="form-dados" class="cc-campos" novalidate>' +
      '<div class="cc-campo"><label for="d-nome">Nome</label><input id="d-nome" maxlength="80" value="' + esc(e.nome) + '"></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="d-tipo">Tipo</label><select id="d-tipo">' + opcoes(TIPOS, e.tipo) + "</select></div>" +
      '<div class="cc-campo"><label for="d-cnpj">CNPJ <span class="opcional">(opcional)</span></label><input id="d-cnpj" inputmode="numeric" value="' + esc(e.cnpj || "") + '"></div></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="d-whatsapp">WhatsApp <span class="opcional">(opcional)</span></label><input id="d-whatsapp" inputmode="tel" value="' + esc(telefone(zap)) + '"></div>' +
      '<div class="cc-campo"><label for="d-email">E-mail de contato <span class="opcional">(opcional)</span></label><input id="d-email" type="email" value="' + esc(e.email || "") + '"></div></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="d-cidade">Cidade <span class="opcional">(opcional)</span></label><input id="d-cidade" maxlength="80" value="' + esc(e.cidade || "") + '"></div>' +
      '<div class="cc-campo"><label for="d-estado">Estado <span class="opcional">(opcional)</span></label><select id="d-estado">' + opcoesUF(e.estado || "") + "</select></div></div>" +
      '<div class="mensagem" id="d-msg" role="status"></div>' +
      '<div><button class="cc-botao cc-botao-principal" type="submit">Salvar</button></div></form></div>' + plano + exporta;
    ligarExportar(t);

    $("form-dados").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var botao = ev.target.querySelector("button[type=submit]"), msg = $("d-msg");
      var nome = $("d-nome").value.trim(), cnpj = soDigitos($("d-cnpj").value), z = soDigitos($("d-whatsapp").value), email = $("d-email").value.trim();
      var erroCampo = function (id, texto) { $(id).parentNode.classList.add("com-erro"); aviso(msg, "erro", texto); $(id).focus(); };
      ev.target.querySelectorAll(".com-erro").forEach(function (c) { c.classList.remove("com-erro"); });
      if (nome.length < 2) return erroCampo("d-nome", "Preencha o nome.");
      if (cnpj && cnpj.length !== 14) return erroCampo("d-cnpj", "O CNPJ tem 14 números.");
      if (z && (z.length < 10 || z.length > 11)) return erroCampo("d-whatsapp", "Confira o WhatsApp: DDD e número.");
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erroCampo("d-email", "Confira o e-mail.");
      ocupado(botao, true);
      D.editarEmpresa(e.id, { nome: nome, tipo: $("d-tipo").value, cnpj: cnpj || null, whatsapp: z ? "55" + z : null, email: email || null, cidade: $("d-cidade").value.trim() || null, estado: $("d-estado").value || null })
        .then(function (nova) {
          estado.empresa = nova;
          estado.empresas = estado.empresas.map(function (x) { return x.id === nova.id ? nova : x; });
          montarBarra(); ocupado(botao, false); aviso(msg, "sucesso", "<b>Dados salvos.</b>");
        })
        .catch(function (x) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(x))); });
    });
  }

  // ---------- Trazer de outro sistema ----------
  // A leitura fica em importar.js. "imp" guarda o andamento: dá para trocar de tela sem perder nada.
  var imp = null, PEDIDO_DADOS = "Olá! Preciso de uma cópia dos dados da minha empresa que estão no sistema, em Excel ou CSV:\n\n1. Tutores: código, nome, celular, e-mail, CPF e endereço\n2. Animais: código, código ou nome do tutor, nome, espécie, raça, sexo e nascimento\n3. Vacinas: código ou nome do animal, tutor, vacina, data da aplicação, próxima dose e lote\n4. Consultas: código ou nome do animal, tutor, data, veterinário, anamnese, diagnóstico e receita, com o texto completo\n5. Exames e anexos: os arquivos, com o nome do animal e a data\n\nPodem me dizer como baixar ou enviar? Obrigado!";
  function novaImp() { var ddd = soDigitos(estado.empresa.whatsapp).replace(/^55/, "").slice(0, 2); return { empresa: estado.empresa.id, etapa: "inicio", tabelas: [], especies: {}, ddd: /^[1-9]{2}$/.test(ddd) ? ddd : "" }; }
  function milhar(n) { return Number(n).toLocaleString("pt-BR"); }
  function qtos(n, um, muitos) { return milhar(n) + " " + (n === 1 ? um : muitos); }
  window.addEventListener("beforeunload", function (ev) { if (imp && imp.etapa === "enviando") { ev.preventDefault(); ev.returnValue = ""; } });
  function telaImportar(t) {
    if (!gestor()) { semAcesso(t, "Trazer de outro sistema"); return; }
    if (!imp || (imp.empresa !== estado.empresa.id && imp.etapa !== "enviando")) imp = novaImp();
    t.innerHTML = '<a class="voltar cc-link" href="#clinica">← ' + (ehClinica() ? "Dados da clínica" : "Dados da empresa") + "</a>" + cabeca(estado.empresa.nome, "Trazer de outro sistema") + '<div id="im-corpo" tabindex="-1"></div>';
    desenharImp();
  }
  function desenharImp(foco) {
    var c = $("im-corpo"); if (!c) return;
    ({ inicio: impInicio, colunas: impColunas, conferir: impConferir, enviando: impEnviando, fim: impFim })[imp.etapa](c);
    if (foco) { window.scrollTo(0, 0); c.focus({ preventScroll: true }); }
  }
  function impInicio(c) {
    if (travada()) { c.innerHTML = '<div class="cc-alerta cc-alerta-info">' + icone("sino") + '<span>O período de uso terminou. Para trazer dados, escolha um <a href="#plano">plano</a>.</span></div>'; return; }
    c.innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Tutores, ' + (ehClinica() ? "pacientes" : "pets") + ', vacinas' + (ehClinica() ? " e consultas" : "") + '</h2></div><p class="exportar-texto">Baixe as planilhas no outro sistema e escolha aqui. Pode ser uma só ou várias, em Excel (.xlsx) ou CSV. Você confere tudo antes de entrar.</p>' +
      '<div class="im-solta" id="im-solta"><input type="file" id="im-arquivo" class="so-leitor" multiple accept=".xlsx,.xlsm,.csv,.txt,.tsv,.xls,.html,.htm"><label class="cc-botao cc-botao-principal cc-botao-pequeno" for="im-arquivo">Escolher planilhas</label><span class="apoio">ou arraste para cá</span></div>' +
      '<div class="mensagem" id="im-msg" role="status"></div>' +
      '<div class="im-links"><button class="cc-link" type="button" id="im-pedido">Copiar mensagem para pedir os dados</button><button class="cc-link" type="button" id="im-modelo">Baixar planilha modelo</button><button class="cc-link" type="button" id="im-modelo-c">Baixar modelo de consultas</button></div></div>' +
      '<p class="apoio im-nota">Exames e arquivos antigos ainda não entram. Só cancele o outro sistema depois de conferir tudo aqui e guardar uma cópia.</p><div id="im-lista"></div>';
    var msg = $("im-msg"), solta = $("im-solta"), campo = $("im-arquivo");
    var usar = function (arqs) {
      arqs = Array.prototype.slice.call(arqs); if (!arqs.length || solta.dataset.lendo) return;
      solta.dataset.lendo = "1"; aviso(msg, "info", "Lendo " + (arqs.length > 1 ? "as planilhas" : "a planilha") + "…");
      var erros = [];
      arqs.reduce(function (fila, a) {
        return fila.then(function () { return CareImportar.ler(a); }).then(function (l) { imp.tabelas = imp.tabelas.concat(l); }).catch(function (e) { erros.push("<b>" + esc(a.name) + ":</b> " + esc(e.code === "P0001" ? e.message : "não consegui abrir. Salve de novo como .xlsx ou .csv.")); });
      }, Promise.resolve()).then(function () {
        delete solta.dataset.lendo; campo.value = "";
        if (imp.tabelas.length) { imp.etapa = "colunas"; imp.erros = erros; desenharImp(true); } else aviso(msg, "erro", erros.join("<br>"));
      });
    };
    campo.addEventListener("change", function () { usar(campo.files); });
    ["dragover", "dragleave", "drop"].forEach(function (n) { solta.addEventListener(n, function (ev) { ev.preventDefault(); solta.classList.toggle("sobre", n === "dragover"); if (n === "drop") usar(ev.dataTransfer.files); }); });
    $("im-pedido").addEventListener("click", function () {
      (navigator.clipboard ? navigator.clipboard.writeText(PEDIDO_DADOS) : Promise.reject()).then(function () { aviso(msg, "sucesso", "<b>Mensagem copiada.</b> Cole no WhatsApp ou no e-mail do suporte do outro sistema."); }, function () { aviso(msg, "info", esc(PEDIDO_DADOS).replace(/\n/g, "<br>")); });
    });
    $("im-modelo-c").addEventListener("click", function () {
      planilha("modelo-consultas-abano-care.csv", ["Tutor", "WhatsApp", "Animal", "Espécie", "Data da consulta", "Hora", "Veterinário", "Tipo", "Motivo", "Anamnese", "Exame físico", "Diagnóstico", "Conduta", "Receita", "Peso"],
        [["Maria Exemplo", "(13) 99999-0000", "Thor", "Cachorro", "10/03/2025", "14:30", "Dra. Ana Exemplo", "Consulta", "Coceira", "Coçando há 3 dias", "Pele avermelhada", "Dermatite", "Banho semanal", "Nome do remédio, dose e dias", "12,5"]]);
    });
    $("im-modelo").addEventListener("click", function () {
      planilha("modelo-abano-care.csv", ["Tutor", "WhatsApp", "E-mail", "CPF", "Endereço", "Cidade", "Estado", "Animal", "Espécie", "Raça", "Sexo", "Nascimento", "Castrado", "Microchip", "Vacina", "Data da aplicação", "Próxima dose", "Lote"],
        [["Maria Exemplo", "(13) 99999-0000", "maria@exemplo.com", "", "Rua das Flores, 10", "Santos", "SP", "Thor", "Cachorro", "Labrador", "Macho", "10/05/2020", "Sim", "", "V10", "15/03/2026", "15/03/2027", "ABC123"]]);
      aviso(msg, "sucesso", "<b>Modelo baixado.</b> Uma linha por vacina; repita o tutor e o animal quando precisar. Apague a linha de exemplo.");
    });
    D.importacoes(imp.empresa).then(function (l) {
      var alvo = $("im-lista"); if (!alvo || !l.length) return;
      var ST = { andamento: ["Em andamento", "info"], interrompida: ["Incompleta", "atencao"], concluida: ["Concluída", "sucesso"], desfazendo: ["Desfazendo", "atencao"], desfeita: ["Desfeita", "neutro"] };
      alvo.innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>O que já foi trazido</h2></div><ul class="linhas">' + l.map(function (x) {
        var fic = x.situacao === "desfeita" && x.ficaram && (x.ficaram.clientes || x.ficaram.pacientes || x.ficaram.vacinas);
        return '<li><span class="linha-info">' + esc(totaisImp(x)) + "<small>" + esc([data(x.criado_em), x.arquivo].filter(Boolean).join(" · ")) + (fic ? "<br>" + esc("Ficou o que já estava em uso: " + totaisImp(x.ficaram)) : "") + '</small></span><span class="cc-selo cc-selo-' + ST[x.situacao][1] + '">' + ST[x.situacao][0] + "</span>" +
          (x.situacao === "desfeita" ? "" : '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-desfazer="' + esc(x.id) + '">Desfazer</button>') + "</li>";
      }).join("") + '</ul><div class="mensagem" id="im-msg2" role="status"></div></div>';
      alvo.querySelectorAll("[data-desfazer]").forEach(function (b) {
        b.addEventListener("click", function () {
          var x = l.filter(function (q) { return q.id === b.dataset.desfazer; })[0];
          if (!confirm("Desfazer esta importação? Saem do Care: " + totaisImp(x) + ". Fica o que a equipe já usou ou editou. Para ter de volta, será preciso trazer a planilha de novo.")) return;
          var n = 0; ocupado(b, true, "Desfazendo…");
          (function volta() {
            return D.importacaoDesfazer(x.id).then(function (r) { if (!r.falta) return r; n += r.apagados || 0; b.textContent = "Desfazendo… " + milhar(n); return volta(); });
          })().then(function () { if (b.isConnected) desenharImp(); }).catch(function (e) { ocupado(b, false); aviso($("im-msg2"), "erro", esc(traduzir(e))); });
        });
      });
    }).catch(function (e) { if (msg.isConnected) aviso(msg, "erro", esc(traduzir(e))); });
  }
  function totaisImp(x) { return qtos(x.clientes, "tutor", "tutores") + ", " + qtos(x.pacientes, "animal", "animais") + (x.consultas ? ", " : " e ") + qtos(x.vacinas, "vacina", "vacinas") + (x.consultas ? " e " + qtos(x.consultas, "consulta", "consultas") : ""); }

  // Conferir o que é cada coluna
  function faltaNaTabela(tb) {
    var m = tb.mapa, tem = function (k) { return m[k] != null; }, f = [];
    if (tb.tipo === "tutores" && !tem("t_nome")) f.push("o nome do tutor");
    if (tb.tipo !== "tutores" && !tem("p_nome") && !tem("p_codigo")) f.push("o nome do animal");
    if (tb.tipo === "pets" && !tem("t_nome") && !tem("t_codigo")) f.push("o tutor de cada animal");
    if (tb.tipo === "vacinas") { if (!tem("v_nome")) f.push("o nome da vacina"); if (!tem("v_data")) f.push("a data da aplicação"); }
    if (tb.tipo === "consultas") { if (!tem("c_data")) f.push("a data da consulta"); if (!Object.keys(m).some(function (k) { return k.indexOf("c_") === 0 && ["c_data", "c_hora", "c_codigo", "c_prof"].indexOf(k) < 0; })) f.push("o texto da consulta"); }
    return f;
  }
  function impColunas(c) {
    var nomes = {}; CareImportar.CAMPOS.forEach(function (g) { g[1].forEach(function (k) { nomes[k[0]] = k[1]; }); });
    c.innerHTML = (imp.erros && imp.erros.length ? '<div class="cc-alerta cc-alerta-atencao im-solto">' + icone("alerta") + "<span>" + imp.erros.join("<br>") + "</span></div>" : "") +
      imp.tabelas.map(function (tb, i) {
        var falta = faltaNaTabela(tb), usa = Object.keys(tb.mapa), porCol = {}; usa.forEach(function (k) { porCol[tb.mapa[k]] = k; });
        var fora = tb.colunas.filter(function (n, j) { return n && !porCol[j]; });
        return '<div class="cc-cartao" data-tabela="' + i + '"><div class="cc-cartao-topo"><h2 class="im-nome">' + esc(tb.arquivo + (tb.nome && imp.tabelas.filter(function (q) { return q.arquivo === tb.arquivo; }).length > 1 ? " · " + tb.nome : "")) + '</h2><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-tirar>Não usar</button></div>' +
          '<div class="im-tipo"><label for="im-t' + i + '">Esta planilha é de</label><select id="im-t' + i + '" data-tipo>' + opcoes(CareImportar.TIPOS, tb.tipo) + '</select><span class="apoio">' + qtos(tb.linhas.length, "linha", "linhas") + "</span></div>" +
          (falta.length ? '<div class="cc-alerta cc-alerta-atencao">' + icone("alerta") + "<span>Não encontrei " + esc(falta.join(" e ")) + ". Aponte a coluna certa abaixo, ou confira se a planilha é mesmo de " + esc(CareImportar.TIPOS[tb.tipo].toLowerCase()) + ".</span></div>" : "") +
          '<p class="exportar-texto"><b>Entra:</b> ' + esc(usa.map(function (k) { return nomes[k] || tb.colunas[tb.mapa[k]] || "coluna sem título"; }).join(", ") || "nada ainda") + "." + (fora.length ? "<br><b>Fica de fora:</b> " + esc(fora.slice(0, 12).join(", ") + (fora.length > 12 ? " e mais " + (fora.length - 12) : "")) + "." : "") + "</p>" +
          '<details class="im-det"' + (falta.length || tb.aberta ? " open" : "") + '><summary>Ajustar as colunas</summary><ul class="im-cols">' + tb.colunas.map(function (n, j) {
            var ex = ""; for (var k = 0; k < tb.linhas.length && k < 300 && !ex; k++) ex = tb.linhas[k].v[j] || "";
            if (!n && !ex) return "";
            return '<li><span class="linha-info">' + esc(n || "Coluna " + (j + 1)) + "<small>" + esc(ex ? "Ex.: " + ex.slice(0, 40) : "vazia") + '</small></span><select data-col="' + j + '" aria-label="O que é a coluna ' + esc(n || j + 1) + '"><option value="">Não trazer</option>' +
              CareImportar.CAMPOS.map(function (g) { return '<optgroup label="' + g[0] + '">' + g[1].map(function (q) { return '<option value="' + q[0] + '"' + (String(porCol[j]).split(":")[0] === q[0] ? " selected" : "") + ">" + q[1] + "</option>"; }).join("") + "</optgroup>"; }).join("") + "</select></li>";
          }).join("") + "</ul></details></div>";
      }).join("") + '<div class="mensagem" id="im-msg" role="alert"></div><div class="forma-botoes"><button class="cc-botao cc-botao-principal" type="button" id="im-segue">Conferir os dados</button><button class="cc-botao cc-botao-texto" type="button" id="im-volta">Recomeçar</button></div>';
    c.querySelectorAll("[data-tabela]").forEach(function (cx) {
      var i = +cx.dataset.tabela, tb = imp.tabelas[i];
      cx.querySelector("[data-tirar]").addEventListener("click", function () { imp.tabelas.splice(i, 1); if (!imp.tabelas.length) imp = novaImp(); desenharImp(); });
      cx.querySelector("[data-tipo]").addEventListener("change", function (ev) { var g = CareImportar.adivinhar(tb.colunas, ev.target.value); tb.tipo = g.tipo; tb.mapa = g.mapa; desenharImp(); $("im-t" + i).focus(); });
      cx.querySelector("details").addEventListener("toggle", function (ev) { tb.aberta = ev.target.open; });
      cx.querySelectorAll("[data-col]").forEach(function (s) {
        s.addEventListener("change", function () {
          var j = +s.dataset.col; Object.keys(tb.mapa).forEach(function (k) { if (tb.mapa[k] === j) delete tb.mapa[k]; });
          if (s.value) tb.mapa[s.value === "c_extra" ? "c_extra:" + j : s.value] = j; tb.aberta = true; desenharImp();
          var de = document.querySelector('[data-tabela="' + i + '"] [data-col="' + j + '"]'); if (de) de.focus();
        });
      });
    });
    $("im-volta").addEventListener("click", function () { imp = novaImp(); desenharImp(true); });
    $("im-segue").addEventListener("click", function (ev) {
      var ruim = imp.tabelas.filter(function (tb) { return faltaNaTabela(tb).length; })[0], b = ev.currentTarget;
      if (ruim) { aviso($("im-msg"), "erro", "Falta apontar uma coluna em <b>" + esc(ruim.arquivo) + "</b>. Se não quiser usar essa planilha, clique em <b>Não usar</b>."); return; }
      ocupado(b, true, "Conferindo…");
      D.importacaoBase(imp.empresa, imp.tabelas.some(function (tb) { return tb.mapa.v_nome != null; }), imp.tabelas.some(function (tb) { return tb.tipo === "consultas"; })).then(function (base) {
        imp.base = base; calcularImp(); imp.etapa = "conferir"; desenharImp(true);
      }).catch(function (e) { ocupado(b, false); if ($("im-msg")) aviso($("im-msg"), "erro", esc(traduzir(e))); });
    });
  }
  function calcularImp() { imp.plano = CareImportar.montar(imp.tabelas, imp.base, { ddd: /^[1-9]{2}$/.test(imp.ddd) ? imp.ddd : "", especies: imp.especies, hoje: hojeIso() }); }

  // Conferir antes de entrar
  function impConferir(c) {
    var p = imp.plano, a = p.avisos, nada = !p.clientes.length && !p.pacientes.length && !p.vacinas.length && !p.consultas.length, clin = ehClinica(), tut = {};
    var linha = function (rot, novos, ja) { return '<div class="contrato-linha"><span>' + rot + "</span><b>" + milhar(novos) + (novos === 1 ? " novo" : " novos") + (ja ? '<small class="im-ja">' + milhar(ja) + " já no Care</small>" : "") + "</b></div>"; };
    imp.base.clientes.concat(p.clientes).forEach(function (x) { tut[x.id] = x; });
    var pts = [a.foneRuim && qtos(a.foneRuim, "telefone não parece válido", "telefones não parecem válidos") + " e vai para as observações", a.cpfRuim && qtos(a.cpfRuim, "CPF não confere", "CPFs não conferem") + " e vai para as observações", a.emailRuim && qtos(a.emailRuim, "e-mail não parece válido", "e-mails não parecem válidos") + " e vai para as observações",
      a.semContato && qtos(a.semContato, "tutor está sem telefone, e-mail e CPF", "tutores estão sem telefone, e-mail e CPF"), a.falecidos && qtos(a.falecidos, "animal consta como falecido sem data", "animais constam como falecidos sem data") + ": entra sem lembrete de vacina, com a informação nas observações",
      p.repetidas && qtos(p.repetidas, "vacina repetida na planilha entra", "vacinas repetidas na planilha entram") + " uma vez só", p.consRepetidas && qtos(p.consRepetidas, "consulta repetida na planilha entra", "consultas repetidas na planilha entram") + " uma vez só",
      a.excel && qtos(a.excel, "texto chegou", "textos chegaram") + " no tamanho máximo do Excel e pode estar incompleto. Prefira o arquivo em CSV", a.dataRuim && qtos(a.dataRuim, "data não deu para ler", "datas não deram para ler") + " e fica em branco", a.cortados && qtos(a.cortados, "texto era longo demais", "textos eram longos demais") + " e foi encurtado"].filter(Boolean);
    var est = Object.keys(p.estranhas), estr = est.concat(Object.keys(imp.especies).filter(function (k) { return est.indexOf(k) < 0; }));
    var zapFora = a.semDdd || imp.mexeuDdd, am = p.pacientes.slice(0, 5);
    c.innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>O que vai entrar</h2></div>' + linha("Tutores", p.clientes.length, p.ja.clientes) + linha(clin ? "Pacientes" : "Pets", p.pacientes.length, p.ja.pacientes) + linha("Vacinas", p.vacinas.length, p.ja.vacinas).replace(" novos<", " novas<").replace(" novo<", " nova<") + (p.consultas.length || p.ja.consultas ? linha("Consultas", p.consultas.length, p.ja.consultas).replace(" novos<", " novas<").replace(" novo<", " nova<") : "") +
        '<p class="exportar-texto im-abaixo">Quem já está no Care não é alterado. ' + (p.consultas.length ? "Vacinas e consultas entram marcadas como do sistema anterior, e as consultas ficam só para leitura." : p.vacinas.length ? "As vacinas entram marcadas como trazidas do sistema anterior." : "") + "</p></div>" +
      (zapFora ? '<div class="cc-cartao"><div class="im-tipo"><label for="im-ddd">DDD para telefones sem DDD</label><input id="im-ddd" inputmode="numeric" maxlength="2" value="' + esc(imp.ddd) + '"></div>' + (a.semDdd ? '<p class="exportar-texto">' + qtos(a.semDdd, "telefone está", "telefones estão") + " sem DDD. Sem isso, vai para as observações.</p>" : "") + "</div>" : "") +
      (estr.length ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Espécies que não reconheci</h2></div><ul class="im-cols">' + estr.map(function (k, i) {
        var x = p.estranhas[k] || { texto: k, n: 0 };
        return '<li><span class="linha-info">' + esc(x.texto || "Sem espécie") + (x.n ? "<small>" + qtos(x.n, "animal", "animais") + "</small>" : "") + '</span><select data-especie="' + i + '" aria-label="Espécie de ' + esc(x.texto || "quem está sem espécie") + '">' + opcoes(ESPECIES, imp.especies[k] || "outro") + "</select></li>";
      }).join("") + "</ul></div>" : "") +
      (p.fora.length ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>' + qtos(p.fora.length, "linha não vai entrar", "linhas não vão entrar") + '</h2><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="im-fora">Baixar lista</button></div><ul class="linhas">' + motivosImp(p).slice(0, 6).map(function (m) { return "<li><span class=\"linha-info\">" + esc(m[0]) + "</span><b>" + milhar(m[1]) + "</b></li>"; }).join("") + '</ul><p class="exportar-texto im-abaixo">Dá para corrigir na planilha e trazer de novo depois: nada duplica.</p></div>' : "") +
      (pts.length ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Bom saber</h2></div><ul class="im-pontos">' + pts.map(function (x) { return "<li>" + esc(x) + ".</li>"; }).join("") + "</ul></div>" : "") +
      (am.length ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Confira alguns</h2></div><ul class="linhas">' + am.map(function (x) {
        var k = tut[x.cliente] || {}, v = p.vacinas.filter(function (q) { return q.paciente === x.id; }).slice(0, 3).map(function (q) { return q.vacina + " em " + diaTexto(q.aplicada_em); });
        return '<li><span class="linha-info"><b>' + esc(x.nome) + "</b><small>" + esc([ESPECIES[x.especie], x.raca, SEXOS[x.sexo], x.nascimento ? "nasceu em " + diaTexto(x.nascimento) : x.idade].filter(Boolean).join(" · ")) + "<br>" + esc(["Tutor: " + (k.nome || ""), k.whatsapp ? telefone(k.whatsapp.replace(/^55/, "")) : ""].filter(Boolean).join(" · ")) + (v.length ? "<br>" + esc(v.join(" · ")) : "") + "</small></span></li>";
      }).join("") + "</ul></div>" : "") +
      (p.consultas.length ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Confira como a consulta vai aparecer</h2></div>' + p.consultas.slice().sort(function (x, y) { return y.secoes.length - x.secoes.length; }).slice(0, 1).map(function (h) {
        var an = p.pacientes.concat(imp.base.pacientes).filter(function (q) { return q.id === h.paciente; })[0] || {};
        return "<p class=\"exportar-texto\"><b>" + esc(an.nome || "") + "</b> · " + esc([diaTexto(h.data), h.hora, h.tipo, h.profissional].filter(Boolean).join(" · ")) + "</p>" + textoAnterior(h);
      }).join("") + "</div>" : "") +
      (nada ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>Não há nada novo para trazer nestas planilhas.</span></div>" : '<label class="cc-check im-aceite"><input type="checkbox" id="im-ok"> <span>Conferi os dados, e a empresa pode usar as informações destes tutores.</span></label>') +
      '<div class="mensagem" id="im-msg" role="alert"></div><div class="forma-botoes">' + (nada ? "" : '<button class="cc-botao cc-botao-principal" type="button" id="im-vai">Trazer para o Care</button>') + '<button class="cc-botao cc-botao-texto" type="button" id="im-volta">Voltar</button></div>';
    var refaz = function (id) { calcularImp(); desenharImp(); if ($(id)) $(id).focus(); };
    if ($("im-ddd")) $("im-ddd").addEventListener("change", function () { imp.ddd = soDigitos($("im-ddd").value); imp.mexeuDdd = true; refaz("im-ddd"); });
    c.querySelectorAll("[data-especie]").forEach(function (s) { s.addEventListener("change", function () { imp.especies[estr[+s.dataset.especie]] = s.value; calcularImp(); desenharImp(); }); });
    if ($("im-fora")) $("im-fora").addEventListener("click", function () { baixarFora(p); });
    $("im-volta").addEventListener("click", function () { imp.etapa = "colunas"; desenharImp(true); });
    if ($("im-vai")) $("im-vai").addEventListener("click", function () {
      if (!$("im-ok").checked) { aviso($("im-msg"), "erro", "Marque que conferiu os dados."); $("im-ok").focus(); return; }
      var b = $("im-vai"), eu = imp, nomes = imp.tabelas.map(function (x) { return x.arquivo; }).filter(function (x, i, l) { return l.indexOf(x) === i; }).join(", ");
      ocupado(b, true, "Começando…");
      D.importacaoIniciar(imp.empresa, nomes, p.fora.length).then(function (id) {
        eu.id = id; eu.etapa = "enviando"; eu.feitos = 0; eu.total = p.clientes.length + p.pacientes.length + p.vacinas.length + p.consultas.length; desenharImp(true);
        return CareImportar.enviar(D, id, p, function (n) { eu.feitos = n; andarImp(); }).then(function () { return D.importacaoConcluir(id); });
      }).then(function (r) { eu.resultado = r; eu.etapa = "fim"; eu.erro = null; if (imp === eu) desenharImp(true); })
        .catch(function (e) {
          if (eu.etapa !== "enviando") { if (b.isConnected) { ocupado(b, false); aviso($("im-msg"), "erro", esc(traduzir(e))); } return; }
          eu.etapa = "fim"; eu.erro = traduzir(e); if (imp === eu) desenharImp(true);
        });
    });
  }
  function motivosImp(p) {
    var o = {}; p.fora.forEach(function (x) { var k = x.motivo.replace(/^(Data da consulta que não deu para ler).*$/, "$1").replace(/( chamado| de código| que não deu para ler).*$/, "$1").replace(/^Não achei o tutor de (?!código).*/, "Animal sem tutor").replace(/^Há mais de um (tutor|animal) chamado$/, "Mais de um $1 com o mesmo nome").replace(/^Não achei o (tutor|animal) de código$/, "$1 não encontrado pelo código").replace(/^Este tutor tem.*/, "Dois animais do tutor com o mesmo nome").replace(/^O animal de código$/, "Animal com dois tutores"); k = k.charAt(0).toUpperCase() + k.slice(1); o[k] = (o[k] || 0) + 1; });
    return Object.keys(o).map(function (k) { return [k, o[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
  }
  function baixarFora(p) {
    var larg = p.fora.reduce(function (n, x) { return Math.max(n, x.valores.length); }, 0), igual = p.fora.every(function (x) { return x.colunas === p.fora[0].colunas; }), cols = [];
    for (var i = 0; i < larg; i++) cols.push(igual ? p.fora[0].colunas[i] || "" : "Coluna " + (i + 1));
    planilha(nomeArquivo("linhas-que-nao-entraram", "csv"), ["Motivo", "Planilha", "Linha"].concat(cols), p.fora.map(function (x) { return [x.motivo, x.arquivo + (x.aba ? " · " + x.aba : ""), x.linha].concat(x.valores); }));
  }
  function impEnviando(c) {
    c.innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Trazendo os dados</h2></div><div class="im-barra" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Andamento"><i id="im-barra"></i></div><p class="exportar-texto" id="im-quanto"></p><p class="exportar-texto">Deixe esta aba aberta até terminar. Você pode usar as outras telas do painel.</p></div>';
    andarImp();
  }
  function andarImp() {
    var b = $("im-barra"); if (!b) return;
    var pc = imp.total ? Math.round(imp.feitos / imp.total * 100) : 100; b.style.width = pc + "%"; b.parentNode.setAttribute("aria-valuenow", pc);
    $("im-quanto").textContent = milhar(imp.feitos) + " de " + milhar(imp.total) + " registros";
  }
  function impFim(c) {
    var r = imp.resultado, p = imp.plano;
    c.innerHTML = '<div class="cc-cartao">' + (imp.erro
      ? '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span><b>Parou no meio: " + milhar(imp.feitos) + " de " + milhar(imp.total) + " registros.</b> " + esc(imp.erro) + "</span></div><p class=\"exportar-texto im-abaixo\">O que já entrou está guardado. Escolha as mesmas planilhas de novo: o Care continua de onde parou, sem duplicar.</p>"
      : '<div class="cc-alerta cc-alerta-sucesso">' + icone("check") + "<span><b>Pronto!</b> Entraram " + esc(totaisImp(r)) + ".</span></div>" + (p.fora.length ? '<p class="exportar-texto im-abaixo">' + qtos(p.fora.length, "linha ficou", "linhas ficaram") + ' de fora. <button class="cc-link" type="button" id="im-fora">Baixar lista</button></p>' : "")) +
      '<div class="forma-botoes">' + (imp.erro ? "" : '<a class="cc-botao cc-botao-principal" href="#pacientes">Ver ' + (ehClinica() ? "pacientes" : "pets") + "</a>") + '<button class="cc-botao cc-botao-' + (imp.erro ? "principal" : "secundario") + '" type="button" id="im-outra">' + (imp.erro ? "Tentar de novo" : "Trazer mais planilhas") + "</button></div></div>";
    if ($("im-fora")) $("im-fora").addEventListener("click", function () { baixarFora(p); });
    $("im-outra").addEventListener("click", function () { imp = novaImp(); desenharImp(true); });
  }

  // ---------- Exportação dos dados da clínica ----------
  function ligarExportar(t) {
    t.querySelectorAll("[data-exportar]").forEach(function (b) {
      b.addEventListener("click", function () { exportar(b.dataset.exportar, b); });
    });
  }
  function diaTexto(v) { if (!v) return ""; var m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? m[3] + "/" + m[2] + "/" + m[1] : data(v); }
  function nomeArquivo(tipo, ext) {
    var base = String(estado.empresa.nome).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "clinica";
    return base + "-" + tipo + "-" + new Date().toISOString().slice(0, 10) + "." + ext;
  }
  function baixar(nome, conteudo, tipo) {
    var blob = new Blob([conteudo], { type: tipo }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }
  // CSV com ponto e vírgula e BOM: abre certo no Excel em português
  function planilha(nome, cabecalho, linhas) {
    var cel = function (v) {
      v = v == null ? "" : String(v);
      if (/^[=+\-@]/.test(v)) v = "'" + v; // evita que o Excel trate texto como fórmula
      return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    };
    var corpo = [cabecalho].concat(linhas).map(function (l) { return l.map(cel).join(";"); }).join("\r\n");
    baixar(nome, "\ufeff" + corpo, "text/csv;charset=utf-8");
  }
  function exportar(tipo, botao) {
    var msg = $("x-msg"), janela = null;
    if (tipo === "prontuarios") {
      janela = window.open("", "_blank");
      if (!janela) { aviso(msg, "erro", "O navegador bloqueou a nova página. Permita pop-ups para abano.com.br e tente de novo."); return; }
      janela.document.write("<p style=\"font:16px sans-serif;padding:24px\">Preparando os prontuários…</p>");
    }
    ocupado(botao, true, "Preparando…");
    D.exportar(estado.empresa.id, tipo).then(function (x) {
      var clientes = {}, pacientes = {}, pessoas = {};
      x.clientes.forEach(function (c) { clientes[c.id] = c; });
      x.pacientes.forEach(function (p) { pacientes[p.id] = p; });
      estado.equipe.forEach(function (q) { pessoas[q.usuario] = q; });
      var nomeProf = function (id) { return id && pessoas[id] ? pessoas[id].nome : ""; };
      var tutorDe = function (pid) { var p = pacientes[pid]; return p && clientes[p.cliente] ? clientes[p.cliente].nome : ""; };
      var pacNome = function (pid) { return pacientes[pid] ? pacientes[pid].nome : ""; };
      var simNao = function (v) { return v === true ? "Sim" : v === false ? "Não" : ""; };
      var total = 0;
      var saudeDe = function (pid, k) { return x.saude.filter(function (s) { return s.paciente === pid && s.tipo === k && !s.encerrado_em; }).map(function (s) { return s.descricao; }).join(", "); };
      if (tipo === "clientes") {
        var linhas = [];
        x.clientes.forEach(function (c) {
          var pets = x.pacientes.filter(function (p) { return p.cliente === c.id; });
          var dc = [c.nome, telefone(String(c.whatsapp || "").replace(/^55/, "")), c.email, c.cpf, c.endereco, c.cidade, c.estado, c.observacoes, c.tutor ? "Sim" : "Não", data(c.criado_em)];
          if (!pets.length) linhas.push(dc.concat(new Array(16).fill("")));
          pets.forEach(function (p) {
            linhas.push(dc.concat([p.nome, ESPECIES[p.especie] || p.especie, p.raca, SEXOS[p.sexo] || "", diaTexto(p.nascimento) || p.idade_tutor || "", simNao(p.castrado), p.microchip, p.pelagem, p.tipo_sanguineo, diaTexto(p.obito_em), p.observacoes].concat(Object.keys(SAUDE).map(function (k) { return saudeDe(p.id, k); }),
              [x.responsaveis.filter(function (q) { return q.paciente === p.id && !q.removido_em; }).map(function (q) { return nomeResp(q) + (q.whatsapp ? " " + telefone(q.whatsapp.replace(/^55/, "")) : ""); }).join("; ")])));
          });
        });
        total = linhas.length;
        planilha(nomeArquivo("clientes-e-pacientes", "csv"), ["Tutor", "WhatsApp", "E-mail", "CPF", "Endereço", "Cidade", "Estado", "Observações do tutor", "Veio do Abanô", "Cliente desde",
          "Animal", "Espécie", "Raça", "Sexo", "Nascimento ou idade", "Castrado", "Microchip", "Pelagem", "Tipo sanguíneo", "Óbito", "Observações do animal", "Alergias", "Doenças", "Remédios contínuos", "Cuidados", "Outros responsáveis"], linhas);
      } else if (tipo === "agenda") {
        total = x.agendamentos.length;
        planilha(nomeArquivo("agenda", "csv"), ["Data", "Início", "Fim", "Animal", "Tutor", "Serviço", "Profissional", "Status", "Observações"],
          x.agendamentos.map(function (a) {
            return [data(a.inicio), hora(a.inicio), hora(a.fim), pacNome(a.paciente), tutorDe(a.paciente), a.servicos ? a.servicos.nome : "", nomeProf(a.profissional), STATUS[a.status] || a.status, a.observacoes];
          }));
      } else if (tipo === "vacinas") {
        var lv = [];
        x.atendimentos.forEach(function (a) {
          (a.vacinas_aplicadas || []).forEach(function (v) {
            lv.push(["Vacina", diaTexto(v.aplicada_em), pacNome(v.paciente), tutorDe(v.paciente), v.vacina, [v.fabricante, v.lote ? "lote " + v.lote : ""].filter(Boolean).join(" · "), diaTexto(v.proxima_dose), "", nomeProf(a.profissional)]);
          });
        });
        (x.vacinasTrazidas || []).forEach(function (v) {
          lv.push(["Vacina", diaTexto(v.aplicada_em), pacNome(v.paciente), tutorDe(v.paciente), v.vacina, [v.fabricante, v.lote ? "lote " + v.lote : "", "do sistema anterior"].filter(Boolean).join(" · "), diaTexto(v.proxima_dose), "", v.aplicada_por]);
        });
        x.exames.forEach(function (e) {
          lv.push(["Exame", data(e.solicitado_em), pacNome(e.paciente), tutorDe(e.paciente), e.nome, [CATEG_EXAME[e.categoria] || e.categoria, e.laboratorio].filter(Boolean).join(" · "),
            (STATUS_EXAME[e.status] || [e.status])[0] + (e.resultado_em ? " em " + data(e.resultado_em) : ""), e.resultado, nomeProf(e.solicitado_por)]);
        });
        total = lv.length;
        planilha(nomeArquivo("vacinas-e-exames", "csv"), ["Tipo", "Data", "Animal", "Tutor", "Vacina ou exame", "Detalhes", "Próxima dose ou situação", "Resultado", "Profissional"], lv);
      } else {
        total = x.atendimentos.length + (x.anteriores || []).length;
        janela.document.open(); janela.document.write(prontuariosHtml(x, clientes, pessoas)); janela.document.close();
        setTimeout(function () { try { janela.focus(); janela.print(); } catch (e) {} }, 400);
      }
      ocupado(botao, false);
      aviso(msg, "sucesso", total ? "<b>Pronto.</b> " + total + (tipo === "prontuarios" ? " atendimento(s) na página aberta." : " linha(s) na planilha baixada.") : "Ainda não há dados para exportar aqui.");
    }).catch(function (e) {
      if (janela) janela.close();
      ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e)));
    });
  }
  function prontuariosHtml(x, clientes, pessoas) {
    var e = estado.empresa;
    var porPaciente = {};
    x.atendimentos.forEach(function (a) { (porPaciente[a.paciente] = porPaciente[a.paciente] || []).push(a); });
    var exPorPaciente = {};
    x.exames.forEach(function (ex) { (exPorPaciente[ex.paciente] = exPorPaciente[ex.paciente] || []).push(ex); });
    var antPorPaciente = {}; (x.anteriores || []).forEach(function (h) { (antPorPaciente[h.paciente] = antPorPaciente[h.paciente] || []).push(h); });
    var prof = function (id) { var q = pessoas[id]; return q ? esc(q.nome) + (q.crmv ? " · CRMV " + esc(q.crmv) : "") : ""; };
    var bloco = function (rot, v) { return v ? "<h4>" + rot + "</h4><p>" + esc(v) + "</p>" : ""; };
    var corpo = x.pacientes.filter(function (p) { return porPaciente[p.id] || exPorPaciente[p.id] || antPorPaciente[p.id]; }).map(function (p) {
      var c = clientes[p.cliente] || {};
      var ants = (antPorPaciente[p.id] || []).map(function (h) {
        return "<article><h3>" + esc(h.tipo || "Consulta") + " · " + esc(diaTexto(h.data) + (h.hora ? " " + h.hora : "")) + '</h3><p class="sit">Trazido do sistema anterior' + (h.profissional ? " · " + esc(h.profissional) : "") + "</p>" + (h.peso_kg ? "<p>Peso: " + esc(String(h.peso_kg).replace(".", ",")) + " kg</p>" : "") +
          h.secoes.map(function (s) { return bloco(esc(s.t), s.v); }).join("") + "</article>";
      }).join("");
      var ats = ants + (porPaciente[p.id] || []).map(function (a) {
        var ef = a.exame_fisico || {};
        var fis = EXAME_FISICO.concat([["obs", "Outras observações"]]).filter(function (f) { return ef[f[0]]; }).map(function (f) { return f[1] + ": " + esc(ef[f[0]]); }).join(" · ");
        var situacao = a.cancelado_em ? "Cancelado em " + esc(dataHora(a.cancelado_em)) : a.assinado_em ? "Assinado por " + prof(a.profissional) + " em " + esc(dataHora(a.assinado_em)) : "Rascunho, não assinado";
        return '<article><h3>' + esc(a.tipo === "adendo" ? "Adendo" : TIPOS_ATEND[a.tipo] || a.tipo) + " · " + esc(dataHora(a.realizado_em)) + "</h3><p class=\"sit\">" + situacao + "</p>" +
          ((a.peso_kg || a.temperatura_c) ? "<p>" + [a.peso_kg ? "Peso: " + esc(String(a.peso_kg).replace(".", ",")) + " kg" : "", a.temperatura_c ? "Temperatura: " + esc(String(a.temperatura_c).replace(".", ",")) + " °C" : ""].filter(Boolean).join(" · ") + "</p>" : "") +
          bloco("Anamnese", a.anamnese) + (fis ? "<h4>Exame físico</h4><p>" + fis + "</p>" : "") + bloco("Diagnóstico", a.diagnostico) + bloco("Conduta e orientações", a.conduta) + bloco("Retorno previsto", a.retorno_em ? diaTexto(a.retorno_em) + (a.retorno_motivo ? " · " + a.retorno_motivo : "") : "") +
          ((a.prescricoes || []).length ? "<h4>Receita</h4><ol>" + a.prescricoes.map(function (r) {
            return "<li>" + esc(r.medicamento) + (r.uso_controlado ? " (uso controlado)" : "") + ": " + esc([r.dose, r.via, r.frequencia, r.duracao].filter(Boolean).join(", ")) + "</li>";
          }).join("") + "</ol>" : "") +
          ((a.vacinas_aplicadas || []).length ? "<h4>Vacinas</h4><ul>" + a.vacinas_aplicadas.map(function (v) {
            return "<li>" + esc(v.vacina) + " em " + esc(diaTexto(v.aplicada_em)) + (v.lote ? ", lote " + esc(v.lote) : "") + (v.proxima_dose ? ". Próxima dose: " + esc(diaTexto(v.proxima_dose)) : "") + "</li>";
          }).join("") + "</ul>" : "") + "</article>";
      }).join("");
      var exs = (exPorPaciente[p.id] || []).map(function (ex) {
        return "<li><b>" + esc(ex.nome) + "</b>, pedido em " + esc(data(ex.solicitado_em)) + ": " + esc((STATUS_EXAME[ex.status] || [ex.status])[0]) + (ex.resultado ? "<br>" + esc(ex.resultado) : "") + "</li>";
      }).join("");
      return '<section class="pac"><h2>' + esc(p.nome) + "</h2><p class=\"dados\">" + esc([ESPECIES[p.especie] || p.especie, p.raca, SEXOS[p.sexo], p.nascimento ? "nascimento " + diaTexto(p.nascimento) : p.idade_tutor].filter(Boolean).join(" · ")) +
        x.saude.filter(function (s) { return s.paciente === p.id; }).map(function (s) { return "<br>" + SAUDE[s.tipo][0] + ": " + esc(s.descricao) + " (desde " + esc(data(s.criado_em)) + (s.encerrado_em ? ", encerrado em " + esc(data(s.encerrado_em)) + ": " + esc(s.motivo_encerramento) : "") + ")"; }).join("") +
        "<br>Tutor: " + esc(c.nome || "") + (c.whatsapp ? " · " + esc(telefone(String(c.whatsapp).replace(/^55/, ""))) : "") + "</p>" + ats + (exs ? "<h3>Exames</h3><ul>" + exs + "</ul>" : "") + "</section>";
    }).join("");
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prontuários · ' + esc(e.nome) + "</title><style>" +
      "body{font:11pt/1.5 Inter,Arial,sans-serif;color:#111;max-width:780px;margin:24px auto;padding:0 20px}" +
      "h4+p{white-space:pre-wrap}header{border-bottom:2px solid #203b59;padding-bottom:8pt;margin-bottom:12pt}h1{font:700 18pt/1.2 Manrope,Arial,sans-serif;color:#203b59;margin:0}header p{margin:4pt 0 0;color:#444;font-size:10pt}" +
      ".pac{border-top:1px solid #ccc;padding-top:10pt;margin-top:16pt;break-before:page}.pac:first-of-type{break-before:auto}h2{font:700 15pt Manrope,Arial,sans-serif;color:#203b59;margin:0}" +
      ".dados{color:#333;font-size:10pt;margin:2pt 0 8pt}article{border-left:3px solid #74b9aa;padding:2pt 0 2pt 10pt;margin:10pt 0;break-inside:avoid}h3{font-size:12pt;margin:0}" +
      ".sit{font-size:9.5pt;color:#555;margin:0 0 4pt}h4{font-size:10pt;margin:6pt 0 0;text-transform:uppercase;letter-spacing:.04em;color:#203b59}p{margin:2pt 0}ol,ul{margin:2pt 0;padding-left:18pt}" +
      "@media print{body{margin:0;max-width:none}@page{margin:16mm}}</style></head><body><header><h1>Prontuários · " + esc(e.nome) + "</h1><p>Exportado do Abanô Care em " + esc(dataHora(new Date().toISOString())) +
      ". Inclui atendimentos assinados, rascunhos e cancelados.</p></header>" + (corpo || "<p>Ainda não há atendimentos.</p>") + "</body></html>";
  }

  // ---------- Etapa 2: clientes, pacientes e Conexão Abanô ----------
  var ESPECIES = { cachorro: "Cachorro", gato: "Gato", ave: "Ave", pequeno_mamifero: "Pequeno mamífero", reptil: "Réptil", peixe: "Peixe", outro: "Outro" };
  var SEXOS = { macho: "Macho", femea: "Fêmea" };
  var ESCOPOS = { perfil: "Nome, cidade e contato", pets: "Dados dos pets", vacinas: "Vacinas na carteirinha do tutor", agenda: "Marcar horário pelo Abanô", exames: "Exames" };
  var ICONE_ESPECIE = { cachorro: "pata", gato: "pata" };

  function seloConexao(c) { return c && c.tutor ? ' <span class="cc-selo cc-selo-conexao">Conectado à Abanô</span>' : ""; }
  function idade(p) {
    if (p.nascimento) {
      var n = new Date(p.nascimento + "T12:00:00"), h = new Date();
      var meses = (h.getFullYear() - n.getFullYear()) * 12 + h.getMonth() - n.getMonth() - (h.getDate() < n.getDate() ? 1 : 0);
      if (meses < 0) return "";
      return meses < 12 ? meses + (meses === 1 ? " mês" : " meses") : Math.floor(meses / 12) + (meses < 24 ? " ano" : " anos");
    }
    return p.idade_tutor || "";
  }
  function resumoPaciente(p) {
    return [ESPECIES[p.especie] || p.especie, p.raca, idade(p)].filter(Boolean).map(esc).join(" · ");
  }
  function carregando(t, titulo) { t.innerHTML = cabeca(estado.empresa.nome, titulo) + '<p class="carregando" role="status">Carregando…</p>'; }
  function falhou(t, titulo, e) { if (!t.isConnected) return; t.innerHTML = cabeca(estado.empresa.nome, titulo) + '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; }
  function busca(id, rotulo, ph) {
    return '<div class="cc-campo busca"><label class="so-leitor" for="' + id + '">' + esc(rotulo) + '</label><input id="' + id + '" type="search" placeholder="' + esc(ph) + '" autocomplete="off"></div>';
  }
  function filtrar(input, linhas) {
    input.addEventListener("input", function () {
      var q = input.value;
      linhas.forEach(function (tr) { tr.hidden = !casa(tr.chave || (tr.chave = semAcento(tr.dataset.busca)), q); });
    });
  }
  // "alvo" já vem de semAcento. Todas as palavras precisam aparecer; número vale com ou sem traço
  function casa(alvo, texto) {
    var q = semAcento(texto), n = soDigitos(q);
    if (!q || (n.length > 3 && !/[a-z]/.test(q) && alvo.replace(/\D/g, "").indexOf(n) > -1)) return true;
    return q.split(" ").every(function (w) { return alvo.indexOf(w) > -1; });
  }
  function chavePaciente(p) { var c = p.clientes || {}; return semAcento(p.nome + " " + (c.nome || "") + " " + (c.whatsapp || "")); }
  function camposCliente(c) {
    c = c || {};
    var zap = String(c.whatsapp || "").replace(/^55/, "");
    return '<div class="cc-campo"><label for="k-nome">Nome do tutor</label><input id="k-nome" maxlength="120" autocomplete="off" value="' + esc(c.nome || "") + '"></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="k-whatsapp">WhatsApp <span class="opcional">(opcional)</span></label><input id="k-whatsapp" inputmode="tel" value="' + esc(telefone(zap)) + '"></div>' +
      '<div class="cc-campo"><label for="k-email">E-mail <span class="opcional">(opcional)</span></label><input id="k-email" type="email" value="' + esc(c.email || "") + '"></div></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="k-cpf">CPF <span class="opcional">(opcional)</span></label><input id="k-cpf" inputmode="numeric" value="' + esc(c.cpf || "") + '"></div>' +
      '<div class="cc-campo"><label for="k-cidade">Cidade <span class="opcional">(opcional)</span></label><input id="k-cidade" maxlength="80" value="' + esc(c.cidade || "") + '"></div></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="k-estado">Estado <span class="opcional">(opcional)</span></label><select id="k-estado">' + opcoesUF(c.estado || estado.empresa.estado || "") + "</select></div>" +
      '<div class="cc-campo"><label for="k-endereco">Endereço <span class="opcional">(opcional)</span></label><input id="k-endereco" maxlength="200" value="' + esc(c.endereco || "") + '"></div></div>' +
      '<div class="cc-campo"><label for="k-obs">Observações <span class="opcional">(opcional)</span></label><textarea id="k-obs" rows="2" maxlength="2000">' + esc(c.observacoes || "") + "</textarea></div>";
  }
  function lerCliente(msg) {
    var nome = $("k-nome").value.trim(), z = soDigitos($("k-whatsapp").value), email = $("k-email").value.trim(), cpf = soDigitos($("k-cpf").value);
    var erroCampo = function (id, texto) { $(id).parentNode.classList.add("com-erro"); aviso(msg, "erro", texto); $(id).focus(); return null; };
    document.querySelectorAll("#tela .com-erro").forEach(function (c) { c.classList.remove("com-erro"); });
    if (!nome) return erroCampo("k-nome", "Preencha o nome do tutor.");
    if (z && (z.length < 10 || z.length > 11)) return erroCampo("k-whatsapp", "Confira o WhatsApp: DDD e número.");
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return erroCampo("k-email", "Confira o e-mail.");
    if (cpf && cpf.length !== 11) return erroCampo("k-cpf", "O CPF tem 11 números.");
    return { nome: nome, whatsapp: z ? "55" + z : null, email: email || null, cpf: cpf || null, cidade: $("k-cidade").value.trim() || null,
      estado: $("k-estado").value || null, endereco: $("k-endereco").value.trim() || null, observacoes: $("k-obs").value.trim() || null };
  }
  function camposPaciente(p, clientes) {
    p = p || {};
    var tutor = clientes ? '<div class="cc-campo"><label for="a-cliente">Tutor</label><select id="a-cliente"><option value="">Escolha</option>' +
      clientes.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === p.cliente ? " selected" : "") + ">" + esc(c.nome) + "</option>"; }).join("") + "</select></div>" : "";
    return tutor +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="a-nome">Nome do animal</label><input id="a-nome" maxlength="40" autocomplete="off" value="' + esc(p.nome || "") + '"></div>' +
      '<div class="cc-campo"><label for="a-especie">Espécie</label><select id="a-especie">' + opcoes(ESPECIES, p.especie || "", "Escolha") + "</select></div></div>" +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="a-raca">Raça <span class="opcional">(opcional)</span></label><input id="a-raca" maxlength="60" value="' + esc(p.raca || "") + '"></div>' +
      '<div class="cc-campo"><label for="a-sexo">Sexo <span class="opcional">(opcional)</span></label><select id="a-sexo">' + opcoes(SEXOS, p.sexo || "", "Não informado") + "</select></div></div>" +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="a-nascimento">Nascimento <span class="opcional">(opcional)</span></label><input id="a-nascimento" type="date" value="' + esc(p.nascimento || "") + '">' +
      (p.idade_tutor ? '<span class="ajuda">No Abanô, o tutor escreveu: ' + esc(p.idade_tutor) + "</span>" : "") + "</div>" +
      '<div class="cc-campo"><label for="a-castrado">Castrado <span class="opcional">(opcional)</span></label><select id="a-castrado">' + opcoes({ sim: "Sim", nao: "Não" }, p.castrado === true ? "sim" : p.castrado === false ? "nao" : "", "Não informado") + "</select></div></div>" +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="a-pelagem">Pelagem <span class="opcional">(opcional)</span></label><input id="a-pelagem" maxlength="60" value="' + esc(p.pelagem || "") + '"></div>' +
      '<div class="cc-campo"><label for="a-microchip">Microchip <span class="opcional">(opcional)</span></label><input id="a-microchip" maxlength="30" value="' + esc(p.microchip || "") + '"></div></div>' +
      (ehClinica() ? '<div class="cc-campos-2"><div class="cc-campo"><label for="a-sangue">Tipo sanguíneo <span class="opcional">(opcional)</span></label><input id="a-sangue" maxlength="40" value="' + esc(p.tipo_sanguineo || "") + '"></div></div>' : "") +
      '<div class="cc-campo"><label for="a-obs">Observações <span class="opcional">(opcional)</span></label><textarea id="a-obs" rows="2" maxlength="2000" placeholder="Comportamento, preferências…">' + esc(p.observacoes || "") + "</textarea>" + (p.id ? "" : '<span class="ajuda">Alergias e cuidados são registrados na ficha, logo depois de cadastrar.</span>') + "</div>";
  }
  function lerPaciente(msg, comTutor) {
    var nome = $("a-nome").value.trim(), especie = $("a-especie").value, nasc = $("a-nascimento").value;
    var erroCampo = function (id, texto) { $(id).parentNode.classList.add("com-erro"); aviso(msg, "erro", texto); $(id).focus(); return null; };
    document.querySelectorAll("#tela .com-erro").forEach(function (c) { c.classList.remove("com-erro"); });
    if (comTutor && !$("a-cliente").value) return erroCampo("a-cliente", "Escolha o tutor.");
    if (!nome) return erroCampo("a-nome", "Preencha o nome do animal.");
    if (!especie) return erroCampo("a-especie", "Escolha a espécie.");
    if (nasc && nasc > new Date().toISOString().slice(0, 10)) return erroCampo("a-nascimento", "A data de nascimento não pode ser no futuro.");
    var d = { nome: nome, especie: especie, raca: $("a-raca").value.trim() || null, sexo: $("a-sexo").value || null, nascimento: nasc || null,
      castrado: $("a-castrado").value === "sim" ? true : $("a-castrado").value === "nao" ? false : null,
      pelagem: $("a-pelagem").value.trim() || null, microchip: $("a-microchip").value.trim() || null, observacoes: $("a-obs").value.trim() || null };
    if (comTutor) d.cliente = $("a-cliente").value;
    if ($("a-sangue")) d.tipo_sanguineo = $("a-sangue").value.trim() || null;
    return d;
  }
  function alternar(botao, caixa, foco) {
    botao.addEventListener("click", function () {
      caixa.hidden = !caixa.hidden; botao.setAttribute("aria-expanded", String(!caixa.hidden));
      if (!caixa.hidden && foco) $(foco).focus();
    });
    abrirPedido();
  }

  // Tela: Clientes (tutores)
  function telaClientes(t, filtro) {
    carregando(t, "Clientes");
    D.clientes(estado.empresa.id).then(function (todos) {
      var mes = hojeIso().slice(0, 7), lista = todos.filter(function (c) { return filtro === "novos" ? !c.importacao && isoDia(c.criado_em).slice(0, 7) === mes : filtro === "sem-whatsapp" ? !c.whatsapp : true; });
      var linhas = lista.map(function (c) {
        var pets = c.pacientes.filter(function (p) { return !p.obito_em; }).map(function (p) { return esc(p.nome); }).join(", ");
        var zap = String(c.whatsapp || "").replace(/^55/, "");
        return '<tr data-busca="' + esc((c.nome + " " + (c.email || "") + " " + zap + " " + c.pacientes.map(function (p) { return p.nome; }).join(" ")).toLowerCase()) + '">' +
          '<td><a class="cc-link" href="#cliente/' + esc(c.id) + '"><b>' + esc(c.nome) + "</b></a><small>" + esc([c.cidade, c.estado].filter(Boolean).join("/")) + "</small></td>" +
          "<td>" + (pets || '<span class="apoio">Nenhum animal</span>') + "</td><td>" + esc(telefone(zap)) + "</td><td>" + (c.tutor ? '<span class="cc-selo cc-selo-conexao">Conectado à Abanô</span>' : "") + "</td></tr>";
      }).join("");
      t.innerHTML = cabeca(estado.empresa.nome, "Clientes",
        edita("cadastros") ? '<button class="cc-botao cc-botao-principal" type="button" id="novo-cliente" aria-expanded="false" aria-controls="caixa-cliente">' + icone("mais") + "Novo cliente</button>" : "") +
        '<div class="cc-cartao" id="caixa-cliente" hidden><div class="cc-cartao-topo"><h2>Novo cliente</h2><a class="cc-link" href="#conexao">Ou traga da Conexão Abanô</a></div>' +
        '<form id="form-cliente" class="cc-campos" novalidate>' + camposCliente() + '<div class="mensagem" id="k-msg" role="alert"></div><div><button class="cc-botao cc-botao-principal" type="submit">Cadastrar cliente</button></div></form></div>' +
        (filtro === "novos" || filtro === "sem-whatsapp" ? faixaFiltro(filtro === "novos" ? "clientes cadastrados neste mês" : "clientes sem WhatsApp", "#clientes", "Ver todos") : "") +
        (lista.length ? busca("b-clientes", "Buscar clientes", "Buscar por nome, telefone ou animal") +
          '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Tutor</th><th>Animais</th><th>WhatsApp</th><th><span class="so-leitor">Conexão</span></th></tr></thead><tbody>' + linhas + "</tbody></table></div>"
          : todos.length ? '<div class="cc-cartao vazio"><p>Nenhum cliente nesta lista.</p></div>' : '<div class="cc-cartao vazio"><p>Nenhum cliente ainda.</p><p>Cadastre o primeiro em <b>Novo cliente</b> ou traga um tutor que já usa o Abanô pela <a href="#conexao">Conexão Abanô</a>.</p>' + (gestor() ? '<p>Já usa outro programa? <a href="#importar">Traga os seus clientes</a>.</p>' : "") + "</div>");
      if (lista.length) filtrar($("b-clientes"), t.querySelectorAll("tbody tr"));
      if (!edita("cadastros")) return;
      alternar($("novo-cliente"), $("caixa-cliente"), "k-nome");
      $("form-cliente").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = $("k-msg"), d = lerCliente(msg), botao = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        conferirTutor(d, msg, botao, function () {
          if (!botao.disabled) ocupado(botao, true, "Cadastrando…");
          return D.criarCliente(estado.empresa.id, d).then(function (c) { pedido = { id: "novo-animal", tela: "cliente" }; location.hash = "cliente/" + c.id; })
            .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      });
    }).catch(function (e) { falhou(t, "Clientes", e); });
  }

  // Tela: um cliente, com os animais
  function telaCliente(t, cid) {
    carregando(t, "Cliente");
    D.cliente(cid).then(function (c) {
      var animais = c.pacientes.map(function (p) {
        return '<li><a class="cc-link" href="#paciente/' + esc(p.id) + '"><b>' + esc(p.nome) + "</b></a>" + (p.pet ? ' <span class="cc-selo cc-selo-conexao">Do Abanô</span>' : "") +
          (p.obito_em ? ' <span class="cc-selo cc-selo-neutro">Óbito</span>' : "") + "<small>" + resumoPaciente(p) + "</small></li>";
      }).join("");
      t.innerHTML = '<a class="voltar cc-link" href="#clientes">← Clientes</a>' +
        cabeca("Cliente" + (c.tutor ? " · Conta Abanô" : ""), c.nome) +
        (c.tutor ? '<div class="cc-alerta cc-alerta-conexao">' + icone("conexao") + "<span>Este tutor está conectado pela Conexão Abanô. Os dados vieram da conta dele, com autorização. Para atualizar, use <a href=\"#conexao\" style=\"color:inherit\">Conexão Abanô</a>.</span></div>" : "") +
        '<div class="duas-colunas"><div class="cc-cartao"><div class="cc-cartao-topo"><h2>Animais</h2><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" id="novo-animal" aria-expanded="false" aria-controls="caixa-animal">' + icone("mais") + "Animal</button></div>" +
        '<div id="caixa-animal" hidden><form id="form-animal" class="cc-campos" novalidate>' + camposPaciente() + '<div class="mensagem" id="a-msg" role="alert"></div><div><button class="cc-botao cc-botao-principal" type="submit">Cadastrar animal</button></div></form><hr class="divisor"></div>' +
        (c.pacientes.length ? '<ul class="lista-animais">' + animais + "</ul>" : '<p class="apoio">Nenhum animal cadastrado.</p>') + "</div>" +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Dados do tutor</h2></div><form id="form-tutor" class="cc-campos" novalidate>' + camposCliente(c) +
        '<div class="mensagem" id="k-msg" role="status"></div><div><button class="cc-botao cc-botao-principal" type="submit">Salvar</button></div></form></div></div>' +
        (veContas() ? '<div class="cc-cartao" id="k-contas"><p class="carregando">Carregando as contas…</p></div>' : "");
      contasNoCliente(c.id);
      if (!edita("cadastros")) { $("novo-animal").remove(); soLeitura($("form-tutor")); return; }
      alternar($("novo-animal"), $("caixa-animal"), "a-nome");
      $("form-animal").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = $("a-msg"), d = lerPaciente(msg, false), botao = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        d.cliente = c.id;
        conferirAnimal(c.pacientes, d, msg, botao, function () {
          ocupado(botao, true, "Cadastrando…");
          D.criarPaciente(estado.empresa.id, d).then(function (p) { location.hash = "paciente/" + p.id; })
            .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      });
      $("form-tutor").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = $("k-msg"), d = lerCliente(msg), botao = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        ocupado(botao, true);
        D.editarCliente(c.id, d).then(function (n) {
          ocupado(botao, false); t.querySelector(".cabeca h1").textContent = n.nome; aviso(msg, "sucesso", "<b>Dados salvos.</b>");
        }).catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
      });
    }).catch(function (e) { falhou(t, "Cliente", e); });
  }

  // Tela: Pacientes
  function telaPacientes(t) {
    carregando(t, "Pacientes");
    Promise.all([D.pacientes(estado.empresa.id), D.clientes(estado.empresa.id)]).then(function (r) {
      var lista = r[0], clientes = edita("cadastros") ? r[1] : [];
      var linhas = lista.map(function (p) {
        var tutor = p.clientes || {};
        return '<tr data-busca="' + esc((p.nome + " " + (p.raca || "") + " " + (tutor.nome || "") + " " + (p.microchip || "")).toLowerCase()) + '">' +
          '<td><a class="cc-link" href="#paciente/' + esc(p.id) + '"><b>' + esc(p.nome) + "</b></a><small>" + resumoPaciente(p) + "</small></td>" +
          '<td><a class="cc-link" href="#cliente/' + esc(tutor.id) + '">' + esc(tutor.nome || "") + "</a></td>" +
          "<td>" + esc(SEXOS[p.sexo] || "") + "</td><td>" + (p.obito_em ? '<span class="cc-selo cc-selo-neutro">Óbito</span>' : p.pet ? '<span class="cc-selo cc-selo-conexao">Do Abanô</span>' : "") + "</td></tr>";
      }).join("");
      t.innerHTML = cabeca(estado.empresa.nome, "Pacientes",
        clientes.length ? '<button class="cc-botao cc-botao-principal" type="button" id="novo-paciente" aria-expanded="false" aria-controls="caixa-paciente">' + icone("mais") + "Novo paciente</button>" : "") +
        (clientes.length ? '<div class="cc-cartao" id="caixa-paciente" hidden><div class="cc-cartao-topo"><h2>Novo paciente</h2></div><form id="form-paciente" class="cc-campos" novalidate>' + camposPaciente(null, clientes) +
          '<div class="mensagem" id="a-msg" role="alert"></div><div><button class="cc-botao cc-botao-principal" type="submit">Cadastrar paciente</button></div></form></div>' : "") +
        (lista.length ? busca("b-pacientes", "Buscar pacientes", "Buscar por nome, raça, tutor ou microchip") +
          '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Paciente</th><th>Tutor</th><th>Sexo</th><th><span class="so-leitor">Situação</span></th></tr></thead><tbody>' + linhas + "</tbody></table></div>"
          : '<div class="cc-cartao vazio"><p>Nenhum paciente ainda.</p><p>' + (!edita("cadastros") ? "Os pacientes cadastrados aparecem aqui." : clientes.length ? "Cadastre em <b>Novo paciente</b>." : 'Primeiro cadastre o tutor em <a href="#clientes">Clientes</a>, ou traga tutor e pets pela <a href="#conexao">Conexão Abanô</a>.') + "</p></div>");
      if (clientes.length) {
        alternar($("novo-paciente"), $("caixa-paciente"), "a-cliente");
        $("form-paciente").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var msg = $("a-msg"), d = lerPaciente(msg, true), botao = ev.target.querySelector("button[type=submit]");
          if (!d) return;
          conferirAnimal(lista, d, msg, botao, function () {
            ocupado(botao, true, "Cadastrando…");
            D.criarPaciente(estado.empresa.id, d).then(function (p) { location.hash = "paciente/" + p.id; })
              .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
          });
        });
      }
      if (lista.length) filtrar($("b-pacientes"), t.querySelectorAll("tbody tr"));
    }).catch(function (e) { falhou(t, "Pacientes", e); });
  }

  // ---------- Paciente completo: saúde, linha do tempo, responsáveis e lembretes ----------
  var SAUDE = { alergia: ["Alergia", "erro"], doenca: ["Doença", "atencao"], remedio: ["Remédio contínuo", "info"], cuidado: ["Cuidado", "neutro"] };
  var SAUDE_EX = { alergia: "Ex.: Dipirona, frango", doenca: "Ex.: Diabetes", remedio: "Ex.: Insulina 2 UI a cada 12 horas", cuidado: "Ex.: Não gosta de outros cães" };
  var SAUDE_FIM = { alergia: ["Não se confirmou", "Registro errado"], doenca: ["Curado", "Registro errado"], remedio: ["Fim do tratamento", "Trocou de remédio", "Registro errado"], cuidado: ["Não precisa mais", "Registro errado"] };
  var prepara = null;   // paciente e retorno que a Agenda deve abrir já preenchidos

  function semAcento(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " "); }
  function quandoDia(d) {
    var n = Math.round((deIsoDia(d) - dia(new Date())) / 864e5);
    return n === 0 ? "hoje" : n === 1 ? "amanhã" : n === -1 ? "ontem" : n > 0 ? "em " + n + " dias" : "há " + -n + " dias";
  }
  function podeLembrar() { return ehClinica() && (ve("clinico") || ve("agenda")); }
  function mexeLembrete() { return edita("agenda") || clinicoEdita(); }
  function linkZap(numero, texto) {
    var n = soDigitos(numero || "");
    if (n.length < 10) return "";
    return "https://wa.me/" + (n.length <= 11 ? "55" + n : n) + "?text=" + encodeURIComponent(texto);
  }
  function saudeAtiva(l) {
    var ordem = Object.keys(SAUDE);
    return (l || []).filter(function (x) { return !x.encerrado_em && (clinico() || x.tipo === "alergia" || x.tipo === "cuidado"); })
      .sort(function (x, y) { return ordem.indexOf(x.tipo) - ordem.indexOf(y.tipo); });
  }
  function avisoSaude(a) {   // alergia e cuidado na fila
    return saudeAtiva((a.pacientes || {}).paciente_saude).filter(function (x) { return x.tipo === "alergia" || x.tipo === "cuidado"; }).map(function (x) {
      return '<small class="saude-aviso ' + x.tipo + '">' + icone("alerta") + "<span><b>" + SAUDE[x.tipo][0] + ":</b> " + esc(x.descricao) + "</span></small>";
    }).join("");
  }

  // Cartão de saúde: aparece na ficha e no atendimento. Atualiza sozinho, sem recarregar a tela.
  function cartaoSaude(caixa, p, mudou) {
    var tipos = Object.keys(SAUDE).filter(function (k) { return clinicoEdita() || (edita("cadastros") && (k === "alergia" || k === "cuidado")); });
    function desenhar(todos) {
      var l = saudeAtiva(todos);
      if (mudou) mudou(todos);
      caixa.innerHTML = '<div class="cc-cartao-topo"><h2>' + (ehClinica() ? "Saúde" : "Alergias e cuidados") + "</h2>" + (tipos.length ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-nova aria-expanded="false">' + icone("mais") + "Registrar</button>" : "") + "</div>" +
        '<div class="fila-opcoes saude-form" hidden></div>' +
        (l.length ? '<ul class="linhas">' + l.map(function (x) {
          return '<li><span class="cc-selo cc-selo-' + SAUDE[x.tipo][1] + '">' + SAUDE[x.tipo][0] + '</span><div class="linha-info"><b>' + esc(x.descricao) + "</b><small>" + esc(["desde " + data(x.criado_em), nomeProfissional(x.criado_por)].filter(Boolean).join(" · ")) + "</small></div>" +
            (tipos.indexOf(x.tipo) > -1 ? '<div class="linha-acoes"><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-fim="' + esc(x.id) + '" aria-label="Encerrar ' + esc(x.descricao) + '">Encerrar</button></div>' : "") + '<div class="fila-opcoes" hidden></div></li>';
        }).join("") + "</ul>" : '<p class="apoio">' + (clinico() ? "Nenhuma alergia, doença ou remédio contínuo registrado." : "Nenhuma alergia ou cuidado registrado.") + "</p>") +
        (p.observacoes ? '<p class="apoio saude-obs"><b>Observações do cadastro:</b> ' + esc(p.observacoes) + "</p>" : "");
      var nova = caixa.querySelector("[data-nova]"), cx = caixa.querySelector(".saude-form");
      if (nova) nova.addEventListener("click", function () {
        cx.hidden = !cx.hidden; nova.setAttribute("aria-expanded", String(!cx.hidden));
        if (cx.hidden) { cx.innerHTML = ""; return; }
        cx.innerHTML = '<form novalidate><div class="cc-campos-2"><div class="cc-campo"><label for="sa-tipo">O que é</label><select id="sa-tipo">' + tipos.map(function (k) { return '<option value="' + k + '">' + SAUDE[k][0] + "</option>"; }).join("") + "</select></div>" +
          '<div class="cc-campo"><label for="sa-desc">Descrição</label><input id="sa-desc" maxlength="160" autocomplete="off"></div></div><div class="mensagem" role="alert"></div>' +
          '<div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Registrar</button></div></form>';
        var ex = function () { $("sa-desc").placeholder = SAUDE_EX[$("sa-tipo").value]; };
        ex(); $("sa-tipo").addEventListener("change", ex); $("sa-desc").focus();
        cx.querySelector("form").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var d = $("sa-desc").value.trim(), b = ev.target.querySelector("button"), msg = ev.target.querySelector(".mensagem");
          if (d.length < 2) { aviso(msg, "erro", "Escreva a descrição."); $("sa-desc").focus(); return; }
          ocupado(b, true);
          D.criarSaude(estado.empresa.id, { paciente: p.id, tipo: $("sa-tipo").value, descricao: d }).then(carregar).catch(function (e) { ocupado(b, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      });
      caixa.querySelectorAll("[data-fim]").forEach(function (b) {
        b.addEventListener("click", function () {
          var x = l.filter(function (i) { return i.id === b.dataset.fim; })[0];
          perguntar(b.closest("li").querySelector(".fila-opcoes"), "Encerrar “" + esc(x.descricao) + "”?", SAUDE_FIM[x.tipo], "Encerrar", function (m) { return D.encerrarSaude(x.id, m).then(carregar); }, function () { b.focus(); });
        });
      });
    }
    function carregar() { return D.saude(p.id).then(function (l) { if (caixa.isConnected) desenhar(l); }); }
    carregar().catch(function (e) { caixa.innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>Não consegui carregar alergias e cuidados. " + esc(traduzir(e)) + "</span></div>"; });
  }
  // Alergia registrada com o mesmo nome do remédio (compara palavras; não conhece as famílias de remédios)
  function alergiaAoRemedio(saude, remedio) {
    var r = semAcento(remedio);
    return (saude || []).filter(function (x) {
      return x.tipo === "alergia" && !x.encerrado_em && semAcento(x.descricao).split(/[^a-z0-9]+/).some(function (w) { return w.length > 3 && ["alergia", "alergico", "alergica", "para", "com", "reacao", "remedio", "grave"].indexOf(w) < 0 && r.indexOf(w) > -1; });
    })[0] || null;
  }

  // ----- Lembretes: vacinas e retornos para chamar -----
  function linhaLembrete(x, tipo, naFicha) {
    var quando = tipo === "vacina" ? x.proxima_dose : x.previsto_em, passou = quando < hojeIso(), e = estado.empresa.nome, oi = "Olá" + (x.tutor ? ", " + x.tutor.split(" ")[0] : "") + "! Aqui é da " + e + ". ";
    var txt = tipo === "vacina" ? oi + "A vacina " + x.vacina.replace(/^vacina /i, "") + " de " + x.nome + (passou ? " venceu em " : " vence em ") + diaTexto(quando) + ". Vamos marcar um horário?" : oi + "O retorno de " + x.nome + (passou ? " estava previsto para " : " está previsto para ") + diaTexto(quando) + ". Vamos marcar um horário?";
    var zap = mexeLembrete() ? linkZap(x.whatsapp, txt) : "", alvo = ' data-tipo="' + tipo + '" data-id="' + esc(x.id) + '"';
    return '<li data-lembrete="' + esc(x.id) + '"><div class="linha-info">' + (naFicha ? "<b>" + esc(tipo === "vacina" ? "Vacina " + x.vacina.replace(/^vacina /i, "") : "Retorno") + "</b>"
        : (ve("cadastros") ? '<a class="cc-link" href="#paciente/' + esc(x.paciente) + '"><b>' + esc(x.nome) + "</b></a>" : "<b>" + esc(x.nome) + "</b>") + (tipo === "vacina" ? " · " + esc(x.vacina) : "")) +
      '<small><span class="' + (passou ? "muito" : "") + '">' + (tipo === "vacina" ? passou ? "Venceu " : "Vence " : "Previsto para ") + (tipo === "vacina" ? quandoDia(quando) + " (" + diaTexto(quando) + ")" : diaTexto(quando) + " (" + quandoDia(quando) + ")") + "</span>" + (naFicha ? "" : " · " + esc(x.tutor)) + (x.motivo ? " · " + esc(x.motivo) : "") + "</small>" +
      (x.proximo ? "<small>Já tem horário em " + esc(dataHora(x.proximo)) + "</small>" : "") +
      '<small data-contato>' + (x.contato_em ? "WhatsApp aberto em " + esc(data(x.contato_em)) + (x.contato_quem ? " por " + esc(x.contato_quem) : "") : mexeLembrete() && !zap ? "Tutor sem WhatsApp no cadastro" : "") + "</small></div>" +
      '<div class="linha-acoes">' + (zap ? '<a class="cc-botao cc-botao-texto cc-botao-pequeno" href="' + esc(zap) + '" target="_blank" rel="noopener" data-chamar' + alvo + ">WhatsApp</a>" : "") +
      (edita("agenda") ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-marcar' + alvo + ">Marcar</button>" : "") +
      (mexeLembrete() ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-dispensar' + alvo + ">Dispensar</button>" : "") + '</div><div class="fila-opcoes" hidden></div></li>';
  }
  function ligarLembretes(raiz, para, depois) {
    var achar = function (b) { return para[b.dataset.tipo === "vacina" ? "vacinas" : "retornos"].filter(function (x) { return x.id === b.dataset.id; })[0]; };
    var ref = function (b, d) { d[b.dataset.tipo] = b.dataset.id; d.paciente = achar(b).paciente; return D.avisarTutor(estado.empresa.id, d); };
    raiz.querySelectorAll("[data-chamar]").forEach(function (b) {
      b.addEventListener("click", function () {
        var alvo = b.closest("li").querySelector("[data-contato]");
        ref(b, { acao: "contato" }).then(function () { alvo.textContent = "WhatsApp aberto hoje por " + estado.eu.nome; })
          .catch(function (e) { alvo.textContent = "Não consegui anotar o contato. " + traduzir(e); });
      });
    });
    raiz.querySelectorAll("[data-marcar]").forEach(function (b) {
      b.addEventListener("click", function () {
        var x = achar(b), vac = b.dataset.tipo === "vacina";
        prepara = { paciente: x.paciente, tipo: b.dataset.tipo, retorno: vac ? null : x.id, em: vac ? x.proxima_dose : x.previsto_em };
        location.hash = "agenda";
      });
    });
    raiz.querySelectorAll("[data-dispensar]").forEach(function (b) {
      b.addEventListener("click", function () {
        var x = achar(b), vac = b.dataset.tipo === "vacina";
        perguntar(b.closest("li").querySelector(".fila-opcoes"), "Tirar " + (vac ? "a vacina" : "o retorno") + " de " + esc(x.nome) + " dos lembretes?", vac ? ["Tomou em outro lugar", "Tutor não quer", "Não é mais necessária"] : ["Tutor não quer", "Já foi resolvido", "Não é mais necessário"], "Dispensar",
          function (m) { return ref(b, { acao: "dispensa", motivo: m }).then(depois); }, function () { b.focus(); });
      });
    });
  }
  function telaLembretes(t, aba) {
    if (!podeLembrar()) { semAcesso(t, "Lembretes"); return; }
    aba = aba === "retornos" ? aba : "vacinas";
    carregando(t, "Lembretes");
    D.paraChamar(estado.empresa.id).then(function (r) {
      var h = hojeIso(), link = function (k, rot, n) { return '<a href="#lembretes' + (k === "vacinas" ? "" : "/" + k) + '"' + (k === aba ? ' aria-current="page"' : "") + ">" + rot + " (" + n + ")</a>"; };
      var bloco = function (tit, l, tipo) { return l.length ? '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>' + tit + '</h2><span class="cc-selo cc-selo-info">' + l.length + '</span></div><ul class="linhas">' + l.map(function (x) { return linhaLembrete(x, tipo); }).join("") + "</ul></section>" : ""; };
      var k = aba === "vacinas" ? "proxima_dose" : "previsto_em", l = r[aba], tipo = aba === "vacinas" ? "vacina" : "retorno", antes = l.filter(function (x) { return x[k] < h; }), vem = l.filter(function (x) { return x[k] >= h; });
      t.innerHTML = cabeca(estado.empresa.nome, "Lembretes") + '<div class="segmento rolavel">' + link("vacinas", "Vacinas", r.total_vacinas) + link("retornos", "Retornos", r.total_retornos) + "</div>" +
        (l.length < r["total_" + aba] ? '<p class="apoio">Mostrando os ' + l.length + " mais antigos. Os próximos aparecem conforme estes forem resolvidos.</p>" : "") +
        (l.length ? bloco(aba === "vacinas" ? "Atrasadas" : "Passaram da data", antes, tipo) + bloco(aba === "vacinas" ? "Próximos 30 dias" : "Para marcar", vem, tipo)
          : '<div class="cc-cartao vazio"><p>' + (aba === "vacinas" ? "Nenhuma vacina atrasada ou vencendo nos próximos 30 dias." : "Nenhum retorno para marcar.") + "</p><p>" + (aba === "vacinas" ? "A data da próxima dose é preenchida ao registrar a vacina no atendimento." : "O retorno aparece aqui quando o atendimento com retorno previsto é assinado.") + "</p></div>");
      ligarLembretes(t, r, function () { telaLembretes(t, aba); });
    }).catch(function (e) { falhou(t, "Lembretes", e); });
  }

  // ----- Outros responsáveis -----
  function nomeResp(r) { return r.nome + (r.relacao ? " (" + r.relacao.toLowerCase() + ")" : "") + (r.autoriza ? ", pode autorizar procedimentos" : ""); }
  function cartaoResponsaveis(caixa, p, lista, recarregar) {
    var pode = edita("cadastros"), l = lista.filter(function (r) { return !r.removido_em; });
    caixa.innerHTML = '<div class="cc-cartao-topo"><h2>Outros responsáveis</h2>' + (pode ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-resp="">' + icone("mais") + "Responsável</button>" : "") + '</div><div class="fila-opcoes" id="resp-form" hidden></div>' +
      (l.length ? '<ul class="linhas">' + l.map(function (r) {
        return '<li><div class="linha-info"><b>' + esc(r.nome) + "</b><small>" + esc([r.relacao, telefone(String(r.whatsapp || "").replace(/^55/, "")), r.autoriza ? "Pode autorizar procedimentos" : "Não autoriza procedimentos"].filter(Boolean).join(" · ")) + "</small></div>" +
          (pode ? '<div class="linha-acoes"><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-resp="' + esc(r.id) + '" aria-label="Editar ' + esc(r.nome) + '">Editar</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-tirar-resp="' + esc(r.id) + '" aria-label="Retirar ' + esc(r.nome) + '">Retirar</button></div>' : "") + "</li>";
      }).join("") + "</ul>" : '<p class="apoio">Quem mais pode trazer ou responder pelo animal, além do tutor.</p>') + '<div class="mensagem" id="resp-msg" role="alert"></div>';
    caixa.querySelectorAll("[data-resp]").forEach(function (b) {
      b.addEventListener("click", function () {
        var r = l.filter(function (x) { return x.id === b.dataset.resp; })[0] || {}, cx = $("resp-form");
        cx.hidden = false;
        cx.innerHTML = '<form novalidate><div class="cc-campos-3"><div class="cc-campo"><label for="rs-nome">Nome</label><input id="rs-nome" maxlength="120" autocomplete="off" value="' + esc(r.nome || "") + '"></div>' +
          '<div class="cc-campo"><label for="rs-zap">WhatsApp <span class="opcional">(opcional)</span></label><input id="rs-zap" inputmode="tel" value="' + esc(telefone(String(r.whatsapp || "").replace(/^55/, ""))) + '"></div>' +
          '<div class="cc-campo"><label for="rs-rel">Relação <span class="opcional">(opcional)</span></label><input id="rs-rel" maxlength="60" placeholder="Ex.: Esposa, passeador" value="' + esc(r.relacao || "") + '"></div></div>' +
          '<label class="cc-check"><input type="checkbox" id="rs-aut"' + (r.autoriza ? " checked" : "") + '> Pode autorizar procedimentos</label><div class="mensagem" role="alert"></div>' +
          '<div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Salvar</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button">Fechar</button></div></form>';
        $("rs-nome").focus();
        cx.querySelector("button[type=button]").addEventListener("click", function () { cx.hidden = true; cx.innerHTML = ""; b.focus(); });
        cx.querySelector("form").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var nome = $("rs-nome").value.trim(), z = soDigitos($("rs-zap").value), msg = cx.querySelector(".mensagem"), bt = cx.querySelector("button[type=submit]");
          if (nome.length < 2) { aviso(msg, "erro", "Preencha o nome."); $("rs-nome").focus(); return; }
          if (z && (z.length < 10 || z.length > 11)) { aviso(msg, "erro", "Confira o WhatsApp: DDD e número."); $("rs-zap").focus(); return; }
          var d = { nome: nome, whatsapp: z ? "55" + z : null, relacao: $("rs-rel").value.trim() || null, autoriza: $("rs-aut").checked };
          ocupado(bt, true);
          (r.id ? D.editarResponsavel(r.id, d) : D.criarResponsavel(estado.empresa.id, Object.assign(d, { paciente: p.id }))).then(recarregar).catch(function (e) { ocupado(bt, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      });
    });
    caixa.querySelectorAll("[data-tirar-resp]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!window.confirm("Retirar este responsável? Ele deixa de aparecer na ficha, mas o registro fica no histórico.")) return;
        ocupado(b, true, "…");
        D.editarResponsavel(b.dataset.tirarResp, { removido_em: new Date().toISOString() }).then(recarregar).catch(function (e) { ocupado(b, false); aviso($("resp-msg"), "erro", esc(traduzir(e))); });
      });
    });
  }

  // ----- Linha do tempo -----
  var GRUPOS_TEMPO = { atend: "Consultas", vacina: "Vacinas", exame: "Exames", saude: "Saúde", agenda: "Agenda" };
  // Consulta trazida de outro sistema: só leitura, com o texto como veio
  function textoAnterior(h) { return '<dl class="anterior">' + h.secoes.map(function (s) { return "<dt>" + esc(s.t) + "</dt><dd>" + esc(s.v) + "</dd>"; }).join("") + "</dl>"; }
  function eventosDoPaciente(pr, saude, horarios) {
    var l = [], comProntuario = {}, agora = new Date().toISOString();
    var poe = function (grupo, em, ic, titulo, selo, sub, href, dentro) { l.push({ grupo: grupo, em: em, ic: ic, titulo: titulo, selo: selo || "", sub: sub.filter(Boolean).join(" · "), href: href, dentro: dentro }); };
    if (pr) {
      pr.atendimentos.forEach(function (a) {
        if (a.agendamento && !a.cancelado_em) comProntuario[a.agendamento] = true;
        poe("atend", a.realizado_em, "prontuario", a.tipo === "adendo" ? "Adendo" : TIPOS_ATEND[a.tipo] || a.tipo, situacaoAtend(a), [nomeProfissional(a.profissional), a.diagnostico ? "Diagnóstico: " + a.diagnostico : "", (a.prescricoes || []).length ? "Receita: " + a.prescricoes.map(function (x) { return x.medicamento; }).join(", ") : "",
          a.peso_kg ? String(a.peso_kg).replace(".", ",") + " kg" : "", a.retorno_em ? "Retorno previsto para " + diaTexto(a.retorno_em) : ""], "#atendimento/" + a.id);
      });
      (pr.anteriores || []).forEach(function (h) {
        poe("atend", h.data + "T" + (h.hora || "12:00") + ":00", "prontuario", h.tipo || "Consulta", '<span class="cc-selo cc-selo-neutro">Sistema anterior</span>', [h.hora, h.profissional, h.peso_kg ? String(h.peso_kg).replace(".", ",") + " kg" : ""], "", h.secoes.length ? textoAnterior(h) : "");
      });
      pr.vacinas.forEach(function (v) { poe("vacina", v.aplicada_em + "T12:00:00", "vacina", "Vacina " + v.vacina.replace(/^vacina /i, ""), "", [v.proxima_dose ? "Próxima dose em " + diaTexto(v.proxima_dose) : "", v.lote ? "lote " + v.lote : "", v.importacao ? "do sistema anterior" : ""], v.atendimento ? "#atendimento/" + v.atendimento : ""); });
      pr.exames.forEach(function (x) { poe("exame", x.solicitado_em, "relatorio", x.nome, seloExame(x), [x.resultado ? "Resultado: " + (x.resultado.length > 120 ? x.resultado.slice(0, 120) + "…" : x.resultado) : ""], x.atendimento ? "#atendimento/" + x.atendimento : ""); });
    }
    (saude || []).filter(function (x) { return clinico() || x.tipo === "alergia" || x.tipo === "cuidado"; }).forEach(function (x) {
      poe("saude", x.criado_em, "alerta", SAUDE[x.tipo][0] + ": " + x.descricao, "", ["Registro", nomeProfissional(x.criado_por)]);
      if (x.encerrado_em) poe("saude", x.encerrado_em, "check", SAUDE[x.tipo][0] + ": " + x.descricao, '<span class="cc-selo cc-selo-neutro">Encerrado</span>', [x.motivo_encerramento, nomeProfissional(x.encerrado_por)]);
    });
    (horarios || []).forEach(function (a) {
      if (comProntuario[a.id]) return;
      poe("agenda", a.inicio, "agenda", a.servicos ? a.servicos.nome : "Horário", '<span class="cc-selo cc-selo-' + SELO_STATUS[a.status] + '">' + STATUS[a.status] + "</span>", [a.inicio > agora && a.status !== "cancelado" ? "Marcado" : "", nomeProfissional(a.profissional), a.motivo_cancelamento ? "Motivo: " + a.motivo_cancelamento : ""]);
    });
    return l.sort(function (x, y) { return String(new Date(y.em).toISOString()).localeCompare(new Date(x.em).toISOString()); });
  }
  function linhaDoTempo(caixa, eventos) {
    var filtro = "", quantos = 12, grupos = Object.keys(GRUPOS_TEMPO).filter(function (g) { return eventos.some(function (e) { return e.grupo === g; }); });
    function desenhar() {
      var l = eventos.filter(function (e) { return !filtro || e.grupo === filtro; }), ano = "";
      caixa.innerHTML = '<div class="cc-cartao-topo"><h2>Linha do tempo</h2></div>' + (grupos.length > 1 ? '<div class="segmento rolavel" role="group" aria-label="Mostrar">' + [""].concat(grupos).map(function (g) { return '<button type="button" data-g="' + g + '" aria-pressed="' + (g === filtro) + '">' + (g ? GRUPOS_TEMPO[g] : "Tudo") + "</button>"; }).join("") + "</div>" : "") +
        (l.length ? '<ol class="tempo">' + l.slice(0, quantos).map(function (e) {
          var d = new Date(e.em), a = String(d.getFullYear()), novo = a !== ano; ano = a;
          return (novo ? '<li class="tempo-ano">' + a + "</li>" : "") + '<li><time datetime="' + esc(isoDia(d)) + '">' + String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + '</time><span class="tempo-icone">' + icone(e.ic) + '</span><div class="linha-info">' +
            (e.href ? '<a class="cc-link" href="' + esc(e.href) + '"><b>' + esc(e.titulo) + "</b></a> " : "<b>" + esc(e.titulo) + "</b> ") + e.selo + (e.sub ? "<small>" + esc(e.sub) + "</small>" : "") + (e.dentro ? '<details class="im-det"><summary>Ver a consulta</summary>' + e.dentro + "</details>" : "") + "</div></li>";
        }).join("") + "</ol>" + (l.length > quantos ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-mais>Ver mais ' + Math.min(20, l.length - quantos) + "</button>" : "") : '<p class="apoio">Ainda não há nada registrado.</p>');
      caixa.querySelectorAll("[data-g]").forEach(function (b) { b.addEventListener("click", function () { filtro = b.dataset.g; quantos = 12; desenhar(); caixa.querySelector('[data-g="' + filtro + '"]').focus(); }); });
      var m = caixa.querySelector("[data-mais]"); if (m) m.addEventListener("click", function () { quantos += 20; desenhar(); });
    }
    desenhar();
  }

  // ----- Aviso de cadastro duplicado: mostra quem já existe e deixa a pessoa decidir -----
  var IGUAL_POR = { cpf: "mesmo CPF", whatsapp: "mesmo WhatsApp", email: "mesmo e-mail", nome: "mesmo nome" };
  function conferirTutor(d, msg, botao, seguir, usar) {
    var chave = [semAcento(d.nome), d.whatsapp, d.email, d.cpf].join("|");
    if (msg.dataset.visto === chave) return seguir();
    ocupado(botao, true, "Conferindo…");
    return D.clientesParecidos(estado.empresa.id, d).catch(function () { return []; }).then(function (l) {
      if (!l.length) return seguir();
      ocupado(botao, false); msg.dataset.visto = chave;
      aviso(msg, "atencao", "<b>" + (l.length > 1 ? "Já existem cadastros parecidos." : "Já existe um cadastro parecido.") + '</b><ul class="parecidos">' + l.map(function (c) {
        var txt = "<b>" + esc(c.nome) + "</b> <small>" + esc([IGUAL_POR[c.igual], c.animais ? "Animais: " + c.animais : "", telefone(String(c.whatsapp || "").replace(/^55/, ""))].filter(Boolean).join(" · ")) + "</small>";
        return "<li>" + txt + (usar ? ' <button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-usar="' + esc(c.id) + '">É este</button>' : ' <a class="cc-link" href="#cliente/' + esc(c.id) + '">Abrir</a>') + "</li>";
      }).join("") + "</ul>Se for outra pessoa, toque em <b>" + esc(botao.textContent.trim()) + "</b> de novo.");
      msg.querySelectorAll("[data-usar]").forEach(function (b) { b.addEventListener("click", function () { aviso(msg, "", ""); usar(l.filter(function (c) { return c.id === b.dataset.usar; })[0]); }); });
      msg.scrollIntoView({ block: "nearest" });
    });
  }
  function conferirAnimal(lista, d, msg, botao, seguir) {
    var chip = semAcento(d.microchip), igual = lista.filter(function (p) { return (chip && semAcento(p.microchip) === chip) || (p.cliente === d.cliente && semAcento(p.nome) === semAcento(d.nome) && !p.obito_em); })[0];
    var chave = [d.cliente, semAcento(d.nome), chip].join("|");
    if (!igual || msg.dataset.visto === chave) return seguir();
    msg.dataset.visto = chave;
    aviso(msg, "atencao", "<b>" + esc(igual.nome) + "</b> já está cadastrado" + (chip && semAcento(igual.microchip) === chip ? " com este microchip" : " para este tutor") + '. <a class="cc-link" href="#paciente/' + esc(igual.id) + '">Abrir a ficha</a><br>Se for outro animal, toque em <b>' + esc(botao.textContent.trim()) + "</b> de novo.");
  }

  // Tela: um paciente
  function telaPaciente(t, pid, aba) {
    var clin = clinico(), abas = clin ? { resumo: "Resumo", vacinas: "Vacinas", exames: "Exames", cadastro: "Cadastro" } : { resumo: "Resumo", cadastro: "Cadastro" };
    if (!abas[aba]) aba = "resumo";
    if (!t.querySelector('[data-ficha="' + pid + '"]')) carregando(t, "Paciente");
    var atual = function () { return location.hash.split("/")[1] === encodeURIComponent(pid); };
    D.paciente(pid).then(function (p) {
      return Promise.all([clin ? D.prontuario(pid) : null, D.responsaveis(pid), ve("agenda") ? D.horariosDoPaciente(pid) : [], podeLembrar() ? D.paraChamar(estado.empresa.id, pid) : null, D.saude(pid)]).then(function (r) {
        if (!atual()) return;
        var pr = r[0], resp = r[1], horarios = r[2], para = r[3], saude = r[4], tutor = p.clientes || {}, recarregar = function () { telaPaciente(t, pid, aba); };
        var pesos = pr ? pr.atendimentos.filter(function (a) { return a.peso_kg && !a.cancelado_em; }).concat((pr.anteriores || []).filter(function (h) { return h.peso_kg; }).map(function (h) { return { peso_kg: h.peso_kg, realizado_em: h.data + "T12:00:00" }; })).sort(function (x, y) { return new Date(y.realizado_em) - new Date(x.realizado_em); }) : [], kg = function (v) { return String(Math.round(v * 100) / 100).replace(".", ","); };
        var dif = pesos.length > 1 ? Math.round((pesos[0].peso_kg - pesos[1].peso_kg) * 100) / 100 : 0;
        var cartao = function (rot, v, sub) { return '<div class="cc-indicador"><small>' + rot + '</small><strong class="menor">' + esc(v) + "</strong><span>" + esc(sub) + "</span></div>"; };
        var outros = resp.filter(function (x) { return !x.removido_em; });
        t.innerHTML = '<a class="voltar cc-link" href="#pacientes">← ' + (ehClinica() ? "Pacientes" : "Pets") + '</a><div class="pilha" data-ficha="' + esc(pid) + '">' +
          '<div class="cabeca"><div><div class="sobre">Tutor: <a class="cc-link" href="#cliente/' + esc(tutor.id) + '">' + esc(tutor.nome || "") + "</a></div><h1>" + esc(p.nome) + "</h1></div>" + (p.obito_em ? '<span class="cc-selo cc-selo-neutro">Óbito em ' + esc(diaTexto(p.obito_em)) + "</span>" : '<div class="cabeca-acoes">' +
            (edita("agenda") ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" id="pa-marcar">Marcar horário</button>' : "") + (clinicoEdita() ? '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" id="novo-atend">' + icone("mais") + "Novo atendimento</button>" : "") + "</div>") + "</div>" +
          '<div class="mensagem" id="pr-msg" role="alert"></div><nav class="segmento rolavel" aria-label="Partes da ficha">' + Object.keys(abas).map(function (k) { return '<a href="#paciente/' + esc(pid) + (k === "resumo" ? "" : "/" + k) + '"' + (k === aba ? ' aria-current="page"' : "") + ">" + abas[k] + "</a>"; }).join("") + '</nav><div id="pa-corpo" class="pilha"></div></div>';
        var corpo = $("pa-corpo");
        if ($("pa-marcar")) $("pa-marcar").addEventListener("click", function () { prepara = { paciente: pid }; location.hash = "agenda"; });
        if ($("novo-atend")) $("novo-atend").addEventListener("click", function () {
          var b = $("novo-atend"); ocupado(b, true, "Abrindo…");
          abrirAtendimento(pid).catch(function (e) { ocupado(b, false); aviso($("pr-msg"), "erro", esc(traduzir(e))); });
        });

        if (aba === "resumo") {
          var pend = para ? para.vacinas.map(function (x) { return linhaLembrete(x, "vacina", true); }).concat(para.retornos.map(function (x) { return linhaLembrete(x, "retorno", true); })).join("") : "";
          corpo.innerHTML = '<div class="cc-indicadores ficha-dados">' + cartao("Espécie", ESPECIES[p.especie] || p.especie, p.raca || "Raça não informada") +
            cartao("Idade", idade(p) || "—", p.nascimento ? "nasceu em " + diaTexto(p.nascimento) : p.idade_tutor ? "informada pelo tutor" : "sem data de nascimento") +
            (clin ? cartao("Peso", pesos[0] ? kg(pesos[0].peso_kg) + " kg" : "—", !pesos[0] ? "ainda não pesado" : "em " + data(pesos[0].realizado_em) + (dif ? " · " + (dif > 0 ? "+" : "−") + kg(Math.abs(dif)) + " kg" : "")) : "") + "</div>" +
            (outros.length ? '<p class="apoio"><b>Também responde por ' + esc(p.nome) + ":</b> " + outros.map(function (x) { return esc(nomeResp(x)); }).join("; ") + ".</p>" : "") +
            '<div class="cc-cartao" id="pa-saude"></div>' +
            (pend ? '<div class="cc-cartao" id="pa-pend"><div class="cc-cartao-topo"><h2>Para resolver</h2></div><ul class="linhas">' + pend + "</ul></div>" : "") +
            (clin || ve("agenda") || saude.length ? '<div class="cc-cartao" id="pa-tempo"></div>' : "") + (ehClinica() && !clin ? '<p class="apoio">Doenças, remédios, consultas e exames só aparecem para a equipe clínica.</p>' : "");
          var primeira = true;
          cartaoSaude($("pa-saude"), p, function (l) { if (primeira) { primeira = false; return; } linhaDoTempo($("pa-tempo"), eventosDoPaciente(pr, l, horarios)); });
          if (pend) ligarLembretes($("pa-pend"), para, recarregar);
          if ($("pa-tempo")) linhaDoTempo($("pa-tempo"), eventosDoPaciente(pr, saude, horarios));
        } else if (aba === "vacinas") {
          var hoje = hojeIso(), ja = {};
          var vac = pr.vacinas.map(function (v) {
            var n = semAcento(v.vacina).replace(/^vacina /, ""), nova = !ja[n]; ja[n] = true;   // só a dose mais nova de cada vacina vence
            var prox = v.proxima_dose ? esc(diaTexto(v.proxima_dose)) : "—";
            return "<tr><td><b>" + esc(v.vacina) + "</b><small>" + esc([v.fabricante, v.lote ? "lote " + v.lote : "", v.aplicada_por, v.importacao ? "do sistema anterior" : ""].filter(Boolean).join(" · ")) + "</small></td><td class=\"data\">" + esc(diaTexto(v.aplicada_em)) + "</td>" +
              '<td class="data">' + (v.proxima_dose && nova && v.proxima_dose < hoje ? '<span class="cc-selo cc-selo-erro">Venceu em ' + prox + "</span>" : v.proxima_dose && !nova ? '<span class="apoio">' + prox + "</span>" : prox) + "</td>" +
              "<td>" + (v.rotina_registro ? '<span class="cc-selo cc-selo-conexao">Na carteirinha</span>' : "") + "</td></tr>";
          }).join("");
          corpo.innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Vacinas</h2></div>' + (vac ? '<div class="cc-tabela-caixa plana"><table class="cc-tabela"><thead><tr><th>Vacina</th><th>Aplicada</th><th>Próxima dose</th><th><span class="so-leitor">Abanô</span></th></tr></thead><tbody>' + vac + "</tbody></table></div>"
            : '<p class="apoio">Nenhuma vacina registrada aqui. As vacinas entram pelo atendimento.</p>') + "</div>" + (p.pet ? '<p class="apoio">Este pet veio do Abanô. As vacinas aplicadas aqui vão para a carteirinha dele, se o tutor liberar.</p>' : "");
        } else if (aba === "exames") {
          corpo.innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Exames</h2></div>' + (pr.exames.length ? '<ul class="lista-exames">' + pr.exames.map(linhaExame).join("") + "</ul>" : '<p class="apoio">Nenhum exame pedido. Os exames são pedidos no atendimento.</p>') + "</div>";
          ligarExames(corpo, recarregar);
        } else {
          corpo.innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Dados do animal</h2></div><form id="form-paciente" class="cc-campos" novalidate>' + camposPaciente(p) +
            '<div class="mensagem" id="a-msg" role="status"></div><div><button class="cc-botao cc-botao-principal" type="submit">Salvar</button></div></form></div><div class="cc-cartao" id="pa-resp"></div>' +
            (edita("cadastros") ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Óbito</h2></div>' + (p.obito_em ? '<p class="apoio">Registrado em ' + esc(diaTexto(p.obito_em)) + '. O animal não aparece mais na agenda nem nos lembretes.</p><div class="form-linha ob-linha"><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="ob-desfazer">Foi engano, desfazer</button></div>'
              : '<p class="apoio">Ao registrar, o animal sai da agenda e dos lembretes, para ninguém chamar o tutor por engano. O histórico continua guardado.</p><form id="ob-form" class="form-linha ob-linha"><div class="cc-campo curto"><label for="ob-data">Data</label><input id="ob-data" type="date" max="' + hojeIso() + '" value="' + hojeIso() + '"></div><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="submit">Registrar óbito</button></form>') + '<div class="mensagem" id="ob-msg" role="alert"></div></div>' : "");
          cartaoResponsaveis($("pa-resp"), p, resp, recarregar);
          if (!edita("cadastros")) { soLeitura($("form-paciente")); return; }
          var gravarObito = function (b, v) { ocupado(b, true); D.editarPaciente(pid, { obito_em: v }).then(recarregar).catch(function (e) { ocupado(b, false); aviso($("ob-msg"), "erro", esc(traduzir(e))); }); };
          if ($("ob-desfazer")) $("ob-desfazer").addEventListener("click", function () { gravarObito($("ob-desfazer"), null); });
          if ($("ob-form")) $("ob-form").addEventListener("submit", function (ev) {
            ev.preventDefault();
            var d = $("ob-data").value, futuros = horarios.filter(function (a) { return ["agendado", "confirmado"].indexOf(a.status) > -1 && new Date(a.inicio) > new Date(); }).length;
            if (!d || d > hojeIso()) { aviso($("ob-msg"), "erro", "A data não pode ser no futuro."); return; }
            if (!window.confirm("Registrar o óbito de " + p.nome + " em " + diaTexto(d) + "?" + (futuros ? " Há " + futuros + (futuros > 1 ? " horários marcados" : " horário marcado") + " na agenda: cancele depois." : ""))) return;
            gravarObito(ev.target.querySelector("button"), d);
          });
          $("form-paciente").addEventListener("submit", function (ev) {
            ev.preventDefault();
            var msg = $("a-msg"), d = lerPaciente(msg, false), botao = ev.target.querySelector("button[type=submit]");
            if (!d) return;
            ocupado(botao, true);
            D.editarPaciente(p.id, d).then(function (n) { ocupado(botao, false); t.querySelector(".cabeca h1").textContent = n.nome; aviso(msg, "sucesso", "<b>Dados salvos.</b>"); })
              .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
          });
        }
      });
    }).catch(function (e) { if (atual()) falhou(t, "Paciente", e); });
  }

  // Tela: Conexão Abanô
  function telaConexao(t, nada, aba, aviso1) {
    carregando(t, "Conexão Abanô");
    var pode = edita("cadastros");
    D.vinculos(estado.empresa.id).then(function (lista) {
      var linhas = lista.map(function (v) {
        var escopos = (v.escopos || []).map(function (e) { return esc(ESCOPOS[e] || e); }).join(", ");
        var status = v.status === "autorizado" ? '<span class="cc-selo cc-selo-conexao">Autorizado</span>' : '<span class="cc-selo cc-selo-neutro">Revogado pelo tutor</span>';
        var quem = v.cliente ? '<a class="cc-link" href="#cliente/' + esc(v.cliente.id) + '"><b>' + esc(v.cliente.nome) + "</b></a>" : "<b>Tutor ainda não importado</b>";
        var acao = pode && v.status === "autorizado" ? '<button class="cc-botao ' + (v.cliente ? "cc-botao-texto" : "cc-botao-principal") + ' cc-botao-pequeno" type="button" data-importar="' + esc(v.id) + '">' + (v.cliente ? "Atualizar dados" : "Importar tutor e pets") + "</button>" : "";
        return "<tr><td>" + quem + "<small>" + (v.status === "autorizado" ? "autorizou em " + data(v.respondido_em) : "revogou em " + data(v.revogado_em)) + "</small></td><td>" + status + "</td><td>" + (escopos || "—") + '</td><td class="acoes">' + acao + "</td></tr>";
      }).join("");
      t.innerHTML = cabeca(estado.empresa.nome, "Conexão Abanô") +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Trazer um tutor do Abanô</h2></div>' +
        '<ol class="passos"><li><span class="num">1</span><div><b>Peça o vínculo</b><small>Digite o e-mail ou o @usuario da Conta Abanô do tutor.</small></div></li>' +
        '<li><span class="num">2</span><div><b>O tutor autoriza no Abanô</b><small>Ele escolhe o que libera: nome e contato, dados dos pets, vacinas na carteirinha. Pode revogar quando quiser.</small></div></li>' +
        '<li><span class="num">3</span><div><b>Importe tutor e pets</b><small>Depois da autorização, o vínculo aparece na lista abaixo. Um clique traz o cadastro, sem digitar de novo.</small></div></li></ol>' +
        (pode ? '<form id="form-vinculo" class="cc-campos" novalidate style="margin-top:24px"><div class="form-linha"><div class="cc-campo"><label for="v-contato">E-mail ou @usuario do tutor</label><input id="v-contato" autocomplete="off" placeholder="tutor@exemplo.com ou @usuario"></div>' +
          '<button class="cc-botao cc-botao-principal" type="submit">' + icone("conexao") + "Pedir vínculo</button></div>" +
          '<div class="mensagem" id="v-msg" role="status"></div><p class="apoio">Por privacidade, o Care não diz se o contato tem conta no Abanô. Pedidos que o tutor ainda não respondeu não aparecem aqui e vencem em 7 dias.</p></form>' : "") +
        "</div>" +
        (lista.length ? '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Tutor</th><th>Situação</th><th>O que liberou</th><th><span class="so-leitor">Ações</span></th></tr></thead><tbody>' + linhas + "</tbody></table></div>"
          : '<div class="cc-cartao vazio"><p>Nenhum tutor autorizou ainda.</p><p>Quando um tutor aceitar o pedido no Abanô, ele aparece aqui.</p></div>') +
        '<div class="mensagem" id="cx-msg" role="alert"></div>';
      if (aviso1 && $("v-msg")) aviso($("v-msg"), "sucesso", esc(aviso1));
      var f = $("form-vinculo");
      if (f) f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var contato = $("v-contato").value.trim(), botao = f.querySelector("button[type=submit]");
        var valido = /^@[a-z0-9_.]{2,30}$/i.test(contato) || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contato);
        $("v-contato").parentNode.classList.toggle("com-erro", !valido);
        if (!valido) { aviso($("v-msg"), "erro", "Digite um e-mail ou um @usuario, por exemplo @marina."); $("v-contato").focus(); return; }
        ocupado(botao, true, "Enviando…");
        D.solicitarVinculo(estado.empresa.id, contato).then(function (m) {
          telaConexao(t, null, null, m);
        }).catch(function (e) { ocupado(botao, false); aviso($("v-msg"), "erro", esc(traduzir(e))); });
      });
      t.querySelectorAll("[data-importar]").forEach(function (b) {
        b.addEventListener("click", function () {
          ocupado(b, true, "Importando…");
          D.importarTutor(b.dataset.importar).then(function (cid) { location.hash = "cliente/" + cid; })
            .catch(function (e) { ocupado(b, false); aviso($("cx-msg"), "erro", esc(traduzir(e))); });
        });
      });
    }).catch(function (e) { falhou(t, "Conexão Abanô", e); });
  }

  // ---------- Etapa 3: serviços e agenda ----------
  var STATUS = { agendado: "Agendado", confirmado: "Confirmado", chegou: "Aguardando", em_atendimento: "Em atendimento", concluido: "Concluído", faltou: "Faltou", cancelado: "Cancelado" };
  var SELO_STATUS = { agendado: "info", confirmado: "sucesso", chegou: "atencao", em_atendimento: "atencao", concluido: "neutro", faltou: "erro", cancelado: "neutro" };
  var DURACOES = [10, 15, 20, 30, 40, 45, 60, 90, 120, 180, 240];
  var SUGESTOES = {
    clinica: [["Consulta", 30], ["Retorno", 20], ["Vacinação", 15], ["Exame de sangue (coleta)", 15]],
    hospital: [["Consulta", 30], ["Retorno", 20], ["Vacinação", 15], ["Exame de sangue (coleta)", 15]],
    petshop: [["Banho", 60], ["Banho e tosa", 90], ["Tosa higiênica", 30]],
    banho_tosa: [["Banho", 60], ["Banho e tosa", 90], ["Tosa higiênica", 30]],
    adestrador: [["Aula de adestramento", 60], ["Avaliação de comportamento", 45]],
    hotel: [["Diária de hotel", 1440], ["Day care", 480]]
  };

  function duracaoTexto(min) {
    if (min >= 1440 && min % 1440 === 0) return min / 1440 + (min === 1440 ? " dia" : " dias");
    if (min < 60) return min + " min";
    return Math.floor(min / 60) + " h" + (min % 60 ? " " + (min % 60) + " min" : "");
  }
  function dinheiro(v) { return v == null ? "" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); }
  function hora(iso) { return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); }
  function dia(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function somaDias(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function isoDia(d) { var x = new Date(d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); }
  function deIsoDia(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function inicioSemana(d) { var x = dia(d); var dw = (x.getDay() + 6) % 7; return somaDias(x, -dw); } // semana começa na segunda
  function nomeProfissional(uid) {
    var q = estado.equipe.filter(function (m) { return m.usuario === uid; })[0];
    return q ? q.nome : "";
  }
  function profissionaisAtivos() { return estado.equipe.filter(function (q) { return q.ativo && !q.pendente; }); }
  function linkWhats(a) {
    var c = (a.pacientes && a.pacientes.clientes) || {};
    var quando = new Date(a.inicio).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }) + " às " + hora(a.inicio);
    return linkZap(c.whatsapp, "Olá" + (c.nome ? ", " + c.nome.split(" ")[0] : "") + "! Aqui é da " + estado.empresa.nome + ". Passando para lembrar do horário de " +
      (a.pacientes.nome || "seu pet") + (a.servicos ? " (" + a.servicos.nome + ")" : "") + " na " + quando + ". Podemos confirmar?");
  }

  // Tela: Serviços
  function telaServicos(t) {
    carregando(t, "Serviços");
    D.servicos(estado.empresa.id).then(function (lista) {
      var pode = edita("servicos"), varias = estado.unidades.filter(function (u) { return u.ativa; }).length > 1;
      var nomeUnidade = function (id) { var u = estado.unidades.filter(function (x) { return x.id === id; })[0]; return u ? u.nome : "Todas"; };
      var linhas = lista.map(function (s) {
        return "<tr" + (s.ativo ? "" : ' class="inativo"') + "><td><b>" + esc(s.nome) + "</b></td><td>" + esc(duracaoTexto(s.duracao_min)) + "</td><td>" + esc(dinheiro(s.preco) || "—") + "</td>" +
          (varias ? "<td>" + esc(nomeUnidade(s.unidade)) + "</td>" : "") +
          "<td>" + (s.ativo ? '<span class="cc-selo cc-selo-sucesso">Ativo</span>' : '<span class="cc-selo cc-selo-neutro">Desativado</span>') + "</td>" +
          '<td class="acoes">' + (pode ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-editar="' + esc(s.id) + '">Editar</button>' +
            '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-ativo="' + esc(s.id) + '">' + (s.ativo ? "Desativar" : "Reativar") + "</button>" : "") + "</td></tr>";
      }).join("");
      var opDur = DURACOES.concat([480, 1440]).map(function (m) { return '<option value="' + m + '"' + (m === 30 ? " selected" : "") + ">" + duracaoTexto(m) + "</option>"; }).join("");
      var opUni = '<option value="">Todas as unidades</option>' + estado.unidades.filter(function (u) { return u.ativa; }).map(function (u) { return '<option value="' + esc(u.id) + '">' + esc(u.nome) + "</option>"; }).join("");
      var sug = SUGESTOES[estado.empresa.tipo] || SUGESTOES.clinica;
      t.innerHTML = cabeca(estado.empresa.nome, "Serviços") +
        (pode ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2 id="s-titulo">Novo serviço</h2></div><form id="form-servico" class="cc-campos" novalidate>' +
          '<div class="form-linha"><div class="cc-campo"><label for="s-nome">Nome</label><input id="s-nome" maxlength="80" autocomplete="off" placeholder="Ex.: Consulta"></div>' +
          '<div class="cc-campo curto"><label for="s-duracao">Duração</label><select id="s-duracao">' + opDur + "</select></div>" +
          '<div class="cc-campo curto"><label for="s-preco">Preço <span class="opcional">(opcional)</span></label><input id="s-preco" inputmode="decimal" placeholder="0,00"></div>' +
          (varias ? '<div class="cc-campo curto"><label for="s-unidade">Unidade</label><select id="s-unidade">' + opUni + "</select></div>" : "") +
          '<button class="cc-botao cc-botao-principal" type="submit">' + icone("mais") + 'Adicionar</button><button class="cc-botao cc-botao-secundario" type="button" id="s-cancelar" hidden>Cancelar</button></div>' +
          '<div class="mensagem" id="s-msg" role="status"></div><p class="apoio">A duração define o tamanho do horário na agenda. O preço entra sozinho na conta do cliente quando ele chega.' + (ehClinica() ? ' Para vacina e exame já entrarem com valor, cadastre com o mesmo nome usado no prontuário, por exemplo Vacina V10 ou Hemograma completo.' : '') + '</p></form></div>' : "") +
        (lista.length ? '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Serviço</th><th>Duração</th><th>Preço</th>' + (varias ? "<th>Unidade</th>" : "") + '<th>Status</th><th><span class="so-leitor">Ações</span></th></tr></thead><tbody>' + linhas + "</tbody></table></div>"
          : '<div class="cc-cartao vazio"><p>Nenhum serviço ainda.</p><p>Os serviços aparecem na hora de marcar um horário na agenda.' + (pode ? "" : " Peça para o dono ou a administração cadastrar.") + "</p>" +
            (pode ? '<div style="margin-top:16px"><button class="cc-botao cc-botao-secundario" type="button" id="s-sugestoes">Usar sugestões: ' + esc(sug.map(function (x) { return x[0]; }).join(", ")) + "</button></div>" : "") + "</div>");
      if (!pode) return;
      var editando = null, f = $("form-servico"), msg = $("s-msg");
      function limpar() {
        editando = null; f.reset(); $("s-duracao").value = "30"; $("s-titulo").textContent = "Novo serviço";
        f.querySelector("button[type=submit]").innerHTML = icone("mais") + "Adicionar"; $("s-cancelar").hidden = true;
      }
      $("s-cancelar").addEventListener("click", function () { limpar(); aviso(msg, "", ""); });
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var nome = $("s-nome").value.trim(), precoTxt = $("s-preco").value.trim();
        var preco = lerValor(precoTxt), botao = f.querySelector("button[type=submit]");
        document.querySelectorAll("#tela .com-erro").forEach(function (c) { c.classList.remove("com-erro"); });
        if (nome.length < 2) { $("s-nome").parentNode.classList.add("com-erro"); aviso(msg, "erro", "Preencha o nome do serviço."); $("s-nome").focus(); return; }
        if (precoTxt && (isNaN(preco) || preco < 0)) { $("s-preco").parentNode.classList.add("com-erro"); aviso(msg, "erro", "Confira o preço. Exemplo: 120,00"); $("s-preco").focus(); return; }
        var d = { nome: nome, duracao_min: Number($("s-duracao").value), preco: preco };
        if (varias) d.unidade = $("s-unidade").value || null;
        ocupado(botao, true);
        (editando ? D.editarServico(editando, d) : D.criarServico(estado.empresa.id, d)).then(function () { telaServicos(t); })
          .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
      });
      t.querySelectorAll("[data-editar]").forEach(function (b) {
        b.addEventListener("click", function () {
          var s = lista.filter(function (x) { return x.id === b.dataset.editar; })[0];
          editando = s.id; $("s-nome").value = s.nome; $("s-preco").value = s.preco == null ? "" : String(s.preco).replace(".", ",");
          if (!$("s-duracao").querySelector('option[value="' + s.duracao_min + '"]')) $("s-duracao").insertAdjacentHTML("beforeend", '<option value="' + s.duracao_min + '">' + duracaoTexto(s.duracao_min) + "</option>");
          $("s-duracao").value = String(s.duracao_min);
          if (varias) $("s-unidade").value = s.unidade || "";
          $("s-titulo").textContent = "Editar serviço"; f.querySelector("button[type=submit]").textContent = "Salvar"; $("s-cancelar").hidden = false;
          window.scrollTo(0, 0); $("s-nome").focus();
        });
      });
      t.querySelectorAll("[data-ativo]").forEach(function (b) {
        b.addEventListener("click", function () {
          var s = lista.filter(function (x) { return x.id === b.dataset.ativo; })[0];
          ocupado(b, true, "…");
          D.editarServico(s.id, { ativo: !s.ativo }).then(function () { telaServicos(t); }).catch(function (e) { ocupado(b, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      });
      var bs = $("s-sugestoes");
      if (bs) bs.addEventListener("click", function () {
        ocupado(bs, true, "Criando…");
        sug.reduce(function (p, x) { return p.then(function () { return D.criarServico(estado.empresa.id, { nome: x[0], duracao_min: x[1] }); }); }, Promise.resolve())
          .then(function () { telaServicos(t); }).catch(function (e) { ocupado(bs, false); aviso(msg, "erro", esc(traduzir(e))); });
      });
    }).catch(function (e) { falhou(t, "Serviços", e); });
  }

  // ---------- Estoque ----------
  var CATEG_PRODUTO = { vacina: "Vacina", medicamento: "Medicamento", material: "Material", higiene: "Higiene", alimento: "Alimento", acessorio: "Acessório", outro: "Outro" };
  var MEDIDAS = { un: ["unidade", "unidades"], dose: ["dose", "doses"], comprimido: ["comprimido", "comprimidos"], frasco: ["frasco", "frascos"], caixa: ["caixa", "caixas"], pacote: ["pacote", "pacotes"], ml: ["ml", "ml"], g: ["g", "g"], kg: ["kg", "kg"] };
  var MOV = { inicial: "Estoque inicial", compra: "Compra", devolucao: "Devolução de cliente", venda: "Venda", uso_clinico: "Usado em atendimento", uso_interno: "Uso interno", perda: "Perda ou quebra", vencido: "Vencido, descartado", devolucao_fornecedor: "Devolvido ao fornecedor", ajuste: "Contagem", estorno: "Desfeito" };
  function numeroTxt(n) { return Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 }); }
  function qtdTxt(n, un) { var m = MEDIDAS[un] || [un, un]; return numeroTxt(n) + " " + m[Math.abs(Number(n)) === 1 ? 0 : 1]; }
  function temTxt(p) { return p.saldo > 0 ? "tem " + numeroTxt(p.saldo) : "sem estoque"; }
  function acabando(p) { return p.ativo && (p.saldo < 0 || (p.estoque_min > 0 && p.saldo <= p.estoque_min)); }
  function vencendo(p) { return p.ativo && (p.vencido > 0 || (!!p.vence_em && p.vence_em <= isoDia(somaDias(new Date(), 30)))); }
  function semEstoqueAinda(e) { return e && (e.code === "PGRST202" || e.code === "42883"); }   // sql/013 ainda não rodou
  // Para escolher um produto em outra tela. Sem acesso ou sem estoque, a tela segue como sempre
  function produtosAtivos(unidade) { return ve("estoque") ? D.estoque(estado.empresa.id, unidade).then(function (l) { return l.filter(function (p) { return p.ativo; }); }, function () { return []; }) : Promise.resolve([]); }
  function avisoSaldo(p, q) {
    if (!p || !q) return "";
    if (q > p.saldo) return "No estoque " + (p.saldo > 0 ? "só há " + esc(qtdTxt(p.saldo, p.unidade)) : "não há nenhum") + ". Dá para lançar mesmo assim; confira a contagem depois.";
    return p.vencido && q > p.saldo - p.vencido ? "Atenção: há produto <b>vencido</b> neste saldo. Confira a validade antes de usar." : "";
  }
  function seloProduto(p) {
    if (!p.ativo) return '<span class="cc-selo cc-selo-neutro">Desativado</span>';
    if (p.saldo < 0) return '<span class="cc-selo cc-selo-erro">Conferir</span>';
    if (p.vencido > 0) return '<span class="cc-selo cc-selo-erro">Vencido</span>';
    if (p.saldo === 0 && p.estoque_min > 0) return '<span class="cc-selo cc-selo-erro">Acabou</span>';
    if (acabando(p)) return '<span class="cc-selo cc-selo-atencao">Acabando</span>';
    if (vencendo(p)) return '<span class="cc-selo cc-selo-atencao">Vence ' + esc(quandoDia(p.vence_em)) + "</span>";
    return "";
  }
  function camposProduto(p, novo) {
    var campo = function (id, rot, v, mais, op) { return '<div class="cc-campo"><label for="' + id + '">' + rot + (op ? ' <span class="opcional">(opcional)</span>' : "") + '</label><input id="' + id + '" autocomplete="off" value="' + esc(v == null ? "" : v) + '" ' + (mais || "") + "></div>"; };
    var med = {}; Object.keys(MEDIDAS).forEach(function (k) { med[k] = MEDIDAS[k][0].charAt(0).toUpperCase() + MEDIDAS[k][0].slice(1); }); if (p.unidade && !med[p.unidade]) med[p.unidade] = p.unidade;
    var extra = campo("pd-codigo", "Código", p.codigo, 'maxlength="60" placeholder="De barras ou interno"', true) + campo("pd-marca", "Marca", p.marca, 'maxlength="80"', true) + campo("pd-fornecedor", "Fornecedor", p.fornecedor, 'maxlength="120"', true) + campo("pd-local", "Onde fica", p.local, 'maxlength="80" placeholder="Ex.: Geladeira 1"', true);
    return campo("pd-nome", "Nome", p.nome, 'maxlength="120" placeholder="Ex.: Vacina V10"') +
      '<div class="cc-campos-3"><div class="cc-campo"><label for="pd-cat">Tipo</label><select id="pd-cat">' + opcoes(CATEG_PRODUTO, p.categoria || (ehClinica() ? "medicamento" : "outro")) + '</select></div><div class="cc-campo"><label for="pd-un">Contado em</label><select id="pd-un">' + opcoes(med, p.unidade || "un") + "</select></div>" +
      campo("pd-preco", "Preço de venda", valorCampo(p.preco_venda), 'inputmode="decimal" placeholder="0,00"', true) + campo("pd-min", "Avisar quando chegar em", p.estoque_min ? numeroTxt(p.estoque_min).replace(/\./g, "") : "", 'inputmode="decimal" placeholder="Ex.: 5"', true) + "</div>" +
      (novo ? '<div class="cc-campos-3">' + campo("pd-qtd", "Quanto tem hoje", "", 'inputmode="decimal" placeholder="0"', true) + campo("pd-custo", "Custo de cada", "", 'inputmode="decimal" placeholder="0,00"', true) + campo("pd-lote", "Lote", "", 'maxlength="40"', true) + campo("pd-val", "Validade", "", 'type="date"', true) + "</div>" : "") +
      "<details" + (!novo && (p.codigo || p.fornecedor || p.local || p.marca) ? " open" : "") + '><summary>Mais dados</summary><div class="cc-campos-3">' + (novo ? "" : campo("pd-custo", "Custo de cada", valorCampo(p.custo), 'inputmode="decimal" placeholder="0,00"', true)) + extra + "</div></details>";
  }
  // Lê o formulário; devolve null e mostra o erro quando algo não confere
  function lerProduto(msg, novo) {
    var txt = function (id) { return $(id).value.trim() || null; }, ruim = function (id, m) { aviso(msg, "erro", m); $(id).focus(); return null; };
    var d = { nome: txt("pd-nome"), categoria: $("pd-cat").value, unidade: $("pd-un").value, preco_venda: lerValor($("pd-preco").value), estoque_min: lerValor($("pd-min").value) || 0, custo: lerValor($("pd-custo").value), codigo: txt("pd-codigo"), marca: txt("pd-marca"), fornecedor: txt("pd-fornecedor"), local: txt("pd-local") };
    if (!d.nome || d.nome.length < 2) return ruim("pd-nome", "Preencha o nome do produto.");
    if (d.preco_venda != null && isNaN(d.preco_venda)) return ruim("pd-preco", "Confira o preço. Exemplo: 39,90");
    if (isNaN(lerValor($("pd-min").value) || 0)) return ruim("pd-min", "Confira a quantidade mínima. Exemplo: 5");
    if (d.custo != null && isNaN(d.custo)) return ruim("pd-custo", "Confira o custo. Exemplo: 18,50");
    if (novo) {
      var q = lerValor($("pd-qtd").value); if (q != null && isNaN(q)) return ruim("pd-qtd", "Confira a quantidade. Exemplo: 10");
      if (!q && ($("pd-lote").value.trim() || $("pd-val").value)) return ruim("pd-qtd", "Informe quanto tem deste lote.");
      d = { produto: d, inicial: q ? { motivo: "inicial", quantidade: q, lote: txt("pd-lote"), validade: $("pd-val").value || null, custo: d.custo } : null };
    }
    return d;
  }
  var filtroEst = { texto: "", tipo: "" };
  function telaEstoque(t, aba) {
    if (!estado.unidade) { falhou(t, "Estoque", { message: "Nenhuma unidade ativa." }); return; }
    if (["acabando", "validade", "desativados"].indexOf(aba) < 0) aba = "";
    var pode = edita("estoque"), emp = estado.empresa.id, uni = estado.unidade.id, deles = estado.unidades.filter(function (u) { return u.ativa; }).length > 1 ? " · " + estado.unidade.nome : "";
    t.innerHTML = cabeca(estado.empresa.nome + deles, "Estoque", pode ? '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" id="novo-produto" aria-expanded="false" aria-controls="caixa-produto">' + icone("mais") + "Produto</button>" : "") +
      '<div class="cc-cartao" id="caixa-produto" hidden></div><div id="es-corpo" class="pilha"><p class="carregando" role="status">Carregando…</p></div>';
    if (pode) $("novo-produto").addEventListener("click", function () {
      var cx = $("caixa-produto"), b = $("novo-produto");
      if (!cx.hidden) { cx.hidden = true; cx.innerHTML = ""; b.setAttribute("aria-expanded", "false"); return; }
      cx.hidden = false; b.setAttribute("aria-expanded", "true");
      cx.innerHTML = '<div class="cc-cartao-topo"><h2>Novo produto</h2></div><form class="cc-campos" novalidate>' + camposProduto({}, true) + '<div class="mensagem" role="alert"></div><div><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Cadastrar</button></div></form>';
      $("pd-nome").focus();
      cx.querySelector("form").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = cx.querySelector(".mensagem"), s = cx.querySelector("button[type=submit]"), d = lerProduto(msg, true); if (!d) return;
        ocupado(s, true);
        D.salvarProduto(emp, null, d.produto).then(function (id) {
          if (!d.inicial) { location.hash = "produto/" + id; return; }
          return D.movimentarEstoque(id, uni, d.inicial).then(function () { location.hash = "produto/" + id; }, function (e) { recadoProduto = "O produto foi cadastrado, mas a quantidade não entrou: " + traduzir(e) + " Use Entrada."; location.hash = "produto/" + id; });
        }).catch(function (e) { ocupado(s, false); aviso(msg, "erro", esc(traduzir(e))); });
      });
    });
    abrirPedido();
    D.estoque(emp, uni).then(function (l) {
      var corpo = $("es-corpo"); if (!corpo) return;
      if (!l.length) {
        corpo.innerHTML = '<div class="cc-cartao vazio"><p>Nenhum produto ainda.</p><p>' + (pode ? "Comece pelo que mais faz falta quando acaba: " + (ehClinica() ? "vacinas e medicamentos" : "o que mais vende") + ". O saldo baixa sozinho quando o produto entra na conta" + (ehClinica() ? " ou é usado no atendimento." : ".") : "Quem cuida do estoque cadastra os produtos aqui.") + "</p></div>"; return;
      }
      var vivos = l.filter(function (p) { return p.ativo; }), listas = { "": vivos, acabando: vivos.filter(acabando), validade: vivos.filter(vencendo), desativados: l.filter(function (p) { return !p.ativo; }) };
      if (aba === "validade") listas.validade.sort(function (x, y) { return (y.vencido > 0) - (x.vencido > 0) || String(x.vence_em).localeCompare(String(y.vence_em)); });
      var rot = { "": "Todos", acabando: "Acabando", validade: "Validade", desativados: "Desativados" }, tipos = Object.keys(CATEG_PRODUTO).filter(function (k) { return listas[aba].some(function (p) { return p.categoria === k; }); });
      if (tipos.indexOf(filtroEst.tipo) < 0) filtroEst.tipo = "";
      var valor = vivos.reduce(function (s, p) { return s + (p.custo && p.saldo > 0 ? p.custo * p.saldo : 0); }, 0);
      corpo.innerHTML = '<nav class="segmento rolavel" aria-label="O que mostrar">' + Object.keys(rot).filter(function (k) { return k !== "desativados" || listas[k].length; }).map(function (k) { return '<a href="#estoque' + (k ? "/" + k : "") + '"' + (k === aba ? ' aria-current="true"' : "") + ">" + rot[k] + (k ? " (" + listas[k].length + ")" : "") + "</a>"; }).join("") + "</nav>" +
        '<section class="cc-cartao">' + (listas[aba].length > 6 ? '<div class="es-filtros"><label class="so-leitor" for="es-busca">Procurar</label><input id="es-busca" type="search" autocomplete="off" placeholder="Nome, marca ou código" value="' + esc(filtroEst.texto) + '">' + (tipos.length > 1 ? '<label class="so-leitor" for="es-tipo">Tipo</label><select id="es-tipo">' + opcoes(tipos.reduce(function (m, k) { m[k] = CATEG_PRODUTO[k]; return m; }, {}), filtroEst.tipo, "Todos os tipos") + "</select>" : "") + "</div>" : "") +
        '<ul class="linhas" id="es-lista"></ul></section>' + (valor && !aba ? '<p class="apoio">Pelo custo, há ' + dinheiro(valor) + " em produtos.</p>" : "");
      var desenhar = function () {
        var q = $("es-busca") ? filtroEst.texto : "", tipo = $("es-tipo") ? filtroEst.tipo : "", v = listas[aba].filter(function (p) { return (!tipo || p.categoria === tipo) && casa(semAcento([p.nome, p.marca, p.codigo, p.fornecedor].filter(Boolean).join(" ")), q); });
        $("es-lista").innerHTML = v.map(function (p) {
          var sub = [CATEG_PRODUTO[p.categoria], p.marca, aba === "validade" ? [p.vencido ? qtdTxt(p.vencido, p.unidade) + " vencido" + (p.vencido === 1 ? "" : "s") : "", p.vence_em ? "vence em " + diaTexto(p.vence_em) : ""].filter(Boolean).join(", ") : aba === "acabando" && p.estoque_min ? "mínimo " + numeroTxt(p.estoque_min) : ""].filter(Boolean).join(" · ");
          return '<li><a class="linha-link" href="#produto/' + esc(p.id) + '"><span class="linha-info"><b>' + esc(p.nome) + "</b><small>" + esc(sub) + "</small></span>" + seloProduto(p) + '<b class="valor">' + esc(qtdTxt(p.saldo, p.unidade)) + "</b>" + icone("seta-dir") + "</a></li>";
        }).join("") || '<li><p class="apoio">' + (listas[aba].length ? "Nenhum produto encontrado." : aba === "acabando" ? "Nada acabando. O aviso aparece quando o saldo chega na quantidade mínima de cada produto." : "Nada vencido nem vencendo nos próximos 30 dias.") + "</p></li>";
      };
      desenhar();
      if ($("es-busca")) $("es-busca").addEventListener("input", function () { filtroEst.texto = $("es-busca").value; desenhar(); });
      if ($("es-tipo")) $("es-tipo").addEventListener("change", function () { filtroEst.tipo = $("es-tipo").value; desenhar(); });
    }).catch(function (e) {
      if (!$("es-corpo")) return;
      $("es-corpo").innerHTML = '<div class="cc-alerta cc-alerta-' + (semEstoqueAinda(e) ? "info" : "erro") + '">' + icone(semEstoqueAinda(e) ? "sino" : "alerta") + "<span>" + (semEstoqueAinda(e) ? "O estoque está sendo ligado. Tente de novo daqui a pouco." : esc(traduzir(e))) + "</span></div>";
      if (semEstoqueAinda(e) && $("novo-produto")) $("novo-produto").hidden = true;
    });
  }

  // Tela: um produto (saldo, lotes e cada entrada e saída)
  var recadoProduto = "";
  function telaProduto(t, pid) {
    carregando(t, "Produto");
    if (!estado.unidade) { falhou(t, "Produto", { message: "Nenhuma unidade ativa." }); return; }
    var uni = estado.unidade.id, recarregar = function (m) { recadoProduto = m || ""; return telaProduto(t, pid); };
    return D.produto(pid, uni).then(function (p) {
      if (!t.isConnected) return;
      var pode = edita("estoque"), mexe = pode && p.ativo, hj = hojeIso(), usa = p.lotes.some(function (l) { return l.lote || l.validade; });
      var acao = function (k, ic, rot) { return '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-mexer="' + k + '" aria-expanded="false" aria-controls="pr-caixa">' + (ic ? icone(ic) : "") + rot + "</button>"; };
      var dados = [["Tipo", CATEG_PRODUTO[p.categoria]], ["Preço de venda", p.preco_venda == null ? "Não definido" : dinheiro(p.preco_venda)], ["Custo", "custo" in p && p.custo != null ? dinheiro(p.custo) : ""], ["Avisar em", p.estoque_min ? qtdTxt(p.estoque_min, p.unidade) : ""], ["Marca", p.marca], ["Fornecedor", p.fornecedor], ["Onde fica", p.local], ["Código", p.codigo]].filter(function (x) { return x[1]; });
      t.innerHTML = '<a class="voltar cc-link" href="#estoque">← Estoque</a>' + cabeca(estado.unidades.filter(function (u) { return u.ativa; }).length > 1 ? estado.unidade.nome : CATEG_PRODUTO[p.categoria], p.nome, seloProduto(p)) +
        '<div class="conta-grade"><div class="pilha"><section class="cc-cartao"><p class="es-saldo"><small>No estoque</small><b class="' + (p.saldo < 0 ? "muito" : "") + '">' + esc(qtdTxt(p.saldo, p.unidade)) + "</b></p>" +
        (p.saldo < 0 ? '<p class="apoio">Saiu mais do que havia registrado. Conte o que tem na prateleira e use <b>Contar</b>.</p>' : "") +
        (mexe ? '<div class="es-acoes">' + acao("entrada", "mais", "Entrada") + acao("saida", "", "Saída") + acao("contar", "", "Contar") + "</div>" : "") +
        '<div class="mensagem" id="pr-msg" role="status"></div><div id="pr-caixa" class="fila-opcoes" hidden></div>' +
        (usa ? '<h3 class="es-sub">Lotes</h3><ul class="linhas">' + p.lotes.map(function (l, i) {
          var v = l.validade && l.validade < hj;
          return '<li><div class="linha-info"><b>' + esc(l.lote ? "Lote " + l.lote : "Sem lote") + "</b><small" + (v ? ' class="muito"' : "") + ">" + esc(l.validade ? (v ? "Venceu " : "Vence ") + quandoDia(l.validade) + " (" + diaTexto(l.validade) + ")" : "Sem validade") + '</small></div><b class="valor">' + esc(qtdTxt(l.saldo, p.unidade)) + "</b>" +
            (v && mexe ? '<div class="linha-acoes"><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-descartar="' + i + '">Descartar</button></div>' : "") + "</li>";
        }).join("") + "</ul>" + (p.lotes.length > 1 ? '<p class="apoio">Sai primeiro o que vence antes.</p>' : "") : "") + "</section>" +
        '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>Entradas e saídas</h2></div>' + (p.movimentos.length ? '<ul class="linhas">' + p.movimentos.map(function (m) {
          var sub = [dataHora(m.criado_em), nomeProfissional(m.criado_por), m.paciente, m.lote ? "lote " + m.lote : "", m.observacao].filter(Boolean).join(" · "), val = (m.quantidade > 0 ? "+ " : "− ") + numeroTxt(Math.abs(m.quantidade));
          var nome = esc(MOV[m.motivo] || m.motivo); if (m.conta && veContas()) nome = '<a class="cc-link" href="#conta/' + esc(m.conta) + '">' + nome + "</a>"; else if (m.atendimento && clinico()) nome = '<a class="cc-link" href="#atendimento/' + esc(m.atendimento) + '">' + nome + "</a>";
          return '<li><div class="linha-info">' + (m.desfeito ? "<s>" + nome + "</s>" : "<b>" + nome + "</b>") + "<small>" + esc(sub) + "</small></div>" + (m.desfeito ? '<s class="valor">' + val + "</s>" : '<b class="valor ' + (m.quantidade > 0 ? "entrada" : "") + '">' + val + "</b>") +
            (m.manual && !m.desfeito && pode ? '<div class="linha-acoes"><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-desfazer="' + esc(m.id) + '" aria-label="Desfazer ' + esc(MOV[m.motivo] + " de " + numeroTxt(Math.abs(m.quantidade))) + '">Desfazer</button></div>' : "") + "</li>";
        }).join("") + "</ul>" + (p.quantos > p.movimentos.length ? '<p class="apoio">Mostrando os 200 mais recentes. O saldo conta todos.</p>' : "") : '<p class="apoio">Nada registrado ainda.' + (mexe ? " Comece por <b>Entrada</b>." : "") + "</p>") + "</section></div>" +
        '<section class="cc-cartao" id="pr-dados"><div class="cc-cartao-topo"><h2>Dados</h2>' + (pode ? '<button class="cc-link botao-link" type="button" id="pr-editar">Editar</button>' : "") + '</div><dl class="dl">' + dados.map(function (x) { return "<dt>" + x[0] + "</dt><dd>" + esc(x[1]) + "</dd>"; }).join("") + "</dl></section></div>";
      var msg = $("pr-msg"), cx = $("pr-caixa");
      if (recadoProduto) { aviso(msg, /não entrou/.test(recadoProduto) ? "atencao" : "sucesso", esc(recadoProduto)); recadoProduto = ""; }
      if (!pode) return;
      var fechar = function () { cx.hidden = true; cx.innerHTML = ""; cx.dataset.aberto = ""; t.querySelectorAll("[data-mexer]").forEach(function (b) { b.setAttribute("aria-expanded", "false"); }); };
      var correr = function (b, pedido, m, alvo) { ocupado(b, true, "…"); pedido.then(function () { return recarregar(m); }).catch(function (e) { ocupado(b, false); aviso(alvo || msg, "erro", esc(traduzir(e))); }); };
      t.querySelectorAll("[data-mexer]").forEach(function (b) {
        b.addEventListener("click", function () {
          var k = b.dataset.mexer, era = cx.dataset.aberto === k; fechar(); aviso(msg, "", ""); if (era) { return; }
          cx.hidden = false; cx.dataset.aberto = k; b.setAttribute("aria-expanded", "true");
          var campo = function (id, rot, mais, op) { return '<div class="cc-campo"><label for="' + id + '">' + rot + (op ? ' <span class="opcional">(opcional)</span>' : "") + '</label><input id="' + id + '" autocomplete="off" ' + (mais || "") + "></div>"; };
          var motivos = k === "entrada" ? { compra: "Compra", devolucao: "Devolução de cliente" } : { uso_interno: "Uso interno", venda: "Venda sem conta", perda: "Perda ou quebra", vencido: "Vencido", devolucao_fornecedor: "Devolução ao fornecedor" };
          cx.innerHTML = '<form novalidate><div class="cc-campos-3">' + (k === "contar" ? campo("mv-qtd", "Quanto tem de verdade", 'inputmode="decimal" placeholder="' + esc(numeroTxt(Math.max(p.saldo, 0))) + '"') :
              '<div class="cc-campo"><label for="mv-mot">Motivo</label><select id="mv-mot">' + opcoes(motivos) + "</select></div>" + campo("mv-qtd", "Quantidade", 'inputmode="decimal" placeholder="0"')) +
            (k === "entrada" ? campo("mv-lote", "Lote", 'maxlength="40"', true) + campo("mv-val", "Validade", 'type="date"', true) + campo("mv-custo", "Custo de cada", 'inputmode="decimal" placeholder="0,00" value="' + valorCampo(p.custo) + '"', true) : "") + campo("mv-obs", "Observação", 'maxlength="200"', true) + "</div>" +
            (k === "saida" ? '<p class="apoio">O que vai para a conta do cliente' + (ehClinica() ? " ou é usado no atendimento" : "") + " já sai sozinho. Use aqui só para o resto.</p>" : "") +
            '<div class="mensagem" role="alert"></div><div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">' + { entrada: "Dar entrada", saida: "Dar saída", contar: "Acertar o saldo" }[k] + '</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button">Fechar</button></div></form>';
          (k === "contar" ? $("mv-qtd") : $("mv-mot")).focus();
          cx.querySelector("button[type=button]").addEventListener("click", function () { fechar(); b.focus(); });
          cx.querySelector("form").addEventListener("submit", function (ev) {
            ev.preventDefault();
            var m2 = cx.querySelector(".mensagem"), s = cx.querySelector("button[type=submit]"), q = lerValor($("mv-qtd").value), obs = $("mv-obs").value.trim() || null, c = $("mv-custo") ? lerValor($("mv-custo").value) : null;
            if (q == null || isNaN(q) || (!q && k !== "contar")) { aviso(m2, "erro", "Confira a quantidade. Exemplo: 10"); $("mv-qtd").focus(); return; }
            if (c != null && isNaN(c)) { aviso(m2, "erro", "Confira o custo. Exemplo: 18,50"); $("mv-custo").focus(); return; }
            if (k === "contar") return correr(s, D.contarEstoque(pid, uni, q, obs), q === Number(p.saldo) ? "A contagem bateu com o sistema." : "Saldo acertado para " + qtdTxt(q, p.unidade) + ".", m2);
            if (k === "saida" && q > p.saldo) { aviso(m2, "erro", "Só há " + esc(qtdTxt(Math.max(p.saldo, 0), p.unidade)) + ". Se a contagem está errada, use <b>Contar</b>."); $("mv-qtd").focus(); return; }
            var val = $("mv-val") ? $("mv-val").value || null : null;
            if (val && val < hj && !window.confirm("Essa validade já passou (" + diaTexto(val) + "). Dar entrada mesmo assim?")) return;
            correr(s, D.movimentarEstoque(pid, uni, { motivo: $("mv-mot").value, quantidade: q, lote: $("mv-lote") ? $("mv-lote").value.trim() || null : null, validade: val, custo: c, observacao: obs }), (k === "entrada" ? "Entrada" : "Saída") + " de " + qtdTxt(q, p.unidade) + " registrada.", m2);
          });
        });
      });
      t.querySelectorAll("[data-descartar]").forEach(function (b) {
        b.addEventListener("click", function () {
          var l = p.lotes[Number(b.dataset.descartar)]; if (!window.confirm("Descartar " + qtdTxt(l.saldo, p.unidade) + (l.lote ? " do lote " + l.lote : "") + "? Sai do estoque como vencido.")) return;
          correr(b, D.movimentarEstoque(pid, uni, { motivo: "vencido", quantidade: l.saldo, lote: l.lote, validade: l.validade }), "Lote vencido descartado.");
        });
      });
      t.querySelectorAll("[data-desfazer]").forEach(function (b) {
        b.addEventListener("click", function () {
          var m = p.movimentos.filter(function (x) { return x.id === b.dataset.desfazer; })[0];
          if (!window.confirm("Desfazer " + MOV[m.motivo].toLowerCase() + " de " + dataHora(m.criado_em) + "? O registro continua no histórico.")) return;
          correr(b, D.desfazerMovimento(m.id), "Movimento desfeito.");
        });
      });
      $("pr-editar").addEventListener("click", function () {
        var a = $("pr-dados");
        a.innerHTML = '<div class="cc-cartao-topo"><h2>Editar produto</h2></div><form class="cc-campos" novalidate>' + camposProduto(p) + '<div class="mensagem" role="alert"></div><div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Salvar</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-sair>Cancelar</button>' +
          '<button class="cc-botao cc-botao-texto cc-botao-pequeno' + (p.ativo ? " perigo" : "") + '" type="button" data-ativar>' + (p.ativo ? "Desativar" : "Reativar") + "</button></div></form>";
        var m2 = a.querySelector(".mensagem"); $("pd-nome").focus();
        a.querySelector("[data-sair]").addEventListener("click", function () { recarregar(); });
        a.querySelector("[data-ativar]").addEventListener("click", function () {
          if (p.ativo && !window.confirm("Desativar " + p.nome + "? Ele some das listas, mas o histórico fica guardado.")) return;
          correr(this, D.salvarProduto(estado.empresa.id, pid, { ativo: !p.ativo }), p.ativo ? "Produto desativado." : "Produto reativado.", m2);
        });
        a.querySelector("form").addEventListener("submit", function (ev) {
          ev.preventDefault(); var d = lerProduto(m2); if (!d) return;
          correr(a.querySelector("button[type=submit]"), D.salvarProduto(estado.empresa.id, pid, d), "Produto salvo.", m2);
        });
      });
    }).catch(function (e) { falhou(t, "Produto", e); });
  }

  // Cartão do atendimento: o que foi usado do estoque, cobrado ou não
  function usadosNoAtendimento(a, pac, saude) {
    var alvo = $("at-usados"); if (!alvo || !clinico()) return;
    Promise.all([D.usadosNoAtendimento(a.id), clinicoEdita() ? produtosAtivos(a.unidade) : []]).then(function (r) {
      if (!alvo.isConnected || (!r[0].length && !r[1].length)) return;
      var usados = r[0], prods = r[1], de = function () { return usadosNoAtendimento(a, pac, saude); };
      alvo.hidden = false;
      alvo.innerHTML = '<div class="cc-cartao-topo"><h2>Usado do estoque</h2></div>' + (usados.length ? '<ul class="linhas">' + usados.map(function (u) {
        return '<li><div class="linha-info"><b>' + esc(u.nome) + "</b><small>" + esc([u.lote ? "lote " + u.lote : "", nomeProfissional(u.criado_por), u.cobrado ? "cobrado na conta" : "sem cobrar"].filter(Boolean).join(" · ")) + '</small></div><b class="valor">' + esc(qtdTxt(u.quantidade, u.unidade)) + "</b>" +
          (!u.cobrado && clinicoEdita() ? '<div class="linha-acoes"><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-devolver="' + esc(u.id) + '" aria-label="Retirar ' + esc(u.nome) + '">Retirar</button></div>' : "") + "</li>";
      }).join("") + "</ul>" : "") +
        (prods.length ? '<form class="cc-campos form-item" novalidate><div class="cc-campos-3"><div class="cc-campo"><label for="us-prod">Produto</label><select id="us-prod"><option value="">Escolha</option>' + prods.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.nome + " · " + temTxt(p)) + "</option>"; }).join("") + "</select></div>" +
          '<div class="cc-campo"><label for="us-qtd" id="us-qtd-rot">Quantidade</label><input id="us-qtd" inputmode="decimal" value="1"></div><label class="cc-check"><input type="checkbox" id="us-cobrar"> Cobrar na conta</label></div><p class="apoio" id="us-dica" role="status" hidden></p>' +
          '<div class="mensagem" id="us-msg" role="alert"></div><div><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="submit">' + icone("mais") + "Adicionar</button></div></form>" : "") + (prods.length ? "" : '<div class="mensagem" id="us-msg" role="alert"></div>');
      var msg = $("us-msg");
      alvo.querySelectorAll("[data-devolver]").forEach(function (b) { b.addEventListener("click", function () { ocupado(b, true, "…"); D.desfazerMovimento(b.dataset.devolver).then(de).catch(function (e) { ocupado(b, false); aviso(msg, "erro", esc(traduzir(e))); }); }); });
      if (!prods.length) return;
      var qual = function () { return prods.filter(function (p) { return p.id === $("us-prod").value; })[0]; };
      var dica = function () { var d = avisoSaldo(qual(), lerValor($("us-qtd").value)); $("us-dica").hidden = !d; $("us-dica").innerHTML = d; };
      $("us-prod").addEventListener("change", function () { var p = qual(); $("us-qtd-rot").textContent = p ? "Quantidade (" + (MEDIDAS[p.unidade] || [p.unidade, p.unidade])[1] + ")" : "Quantidade"; $("us-cobrar").checked = !!(p && p.preco_venda != null); dica(); });
      $("us-qtd").addEventListener("input", dica);
      alvo.querySelector("form").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var p = qual(), q = lerValor($("us-qtd").value), b = alvo.querySelector("button[type=submit]"), cobrar = $("us-cobrar").checked;
        if (!p) { aviso(msg, "erro", "Escolha o produto."); $("us-prod").focus(); return; }
        if (!q) { aviso(msg, "erro", "Confira a quantidade. Exemplo: 1"); $("us-qtd").focus(); return; }
        var al = alergiaAoRemedio(saude(), p.nome);
        if (al && !window.confirm("Atenção: " + pac.nome + " tem alergia registrada: " + al.descricao + ". Usar " + p.nome + " mesmo assim?")) return;
        ocupado(b, true); D.usarProduto(a.id, { produto: p.id, quantidade: q, cobrar: cobrar }).then(function () { if (cobrar) contaNoAtendimento(a); return de(); }).catch(function (e) { ocupado(b, false); aviso(msg, "erro", esc(traduzir(e))); });
      });
    }).catch(function () {});
  }

  // ---------- Relatórios ----------
  // Quem vê o quê: mesma regra de care._rel_acesso (sql/014_relatorios.sql)
  function acessoRel() {
    var gerencia = PERM.funcoes(meuAcesso()).some(function (f) { return ["dono", "admin", "gerente"].indexOf(f) > -1; }), mov = ve("agenda") && (ve("financeiro") || gerencia);
    return { dinheiro: ve("financeiro"), atendimentos: mov, clientes: mov, estoque: PERM.nivel(meuAcesso(), "estoque") > 1 || (ve("estoque") && ve("financeiro")) };
  }
  function veRelatorio() { var a = acessoRel(); return a.dinheiro || a.atendimentos || a.estoque; }
  var ABAS_REL = { dinheiro: "Dinheiro", atendimentos: "Atendimentos", clientes: "Clientes", estoque: "Estoque" }, vistaRel = { dia: dia(new Date()), modo: "mes", todas: false };
  var SEMANA = ["", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
  function nomeMes(d, jeito) { var s = d.toLocaleDateString("pt-BR", { month: jeito || "long" }).replace(".", ""); return s; }
  // O período da tela e o anterior, do mesmo tamanho: no mês em andamento compara só até o dia de hoje
  function periodoRel() {
    var v = vistaRel, h = dia(new Date()), ano = v.modo === "ano", A = v.dia.getFullYear(), M = v.dia.getMonth();
    var de = ano ? new Date(A, 0, 1) : new Date(A, M, 1), fim = ano ? new Date(A, 11, 31) : new Date(A, M + 1, 0), aberto = fim >= h, ate = aberto ? h : fim;
    var aDe = ano ? new Date(A - 1, 0, 1) : new Date(A, M - 1, 1), aFim = ano ? new Date(A - 1, 11, 31) : new Date(A, M, 0);
    var aAte = !aberto ? aFim : ano ? new Date(A - 1, ate.getMonth(), Math.min(ate.getDate(), new Date(A - 1, ate.getMonth() + 1, 0).getDate())) : new Date(aDe.getFullYear(), aDe.getMonth(), Math.min(ate.getDate(), aFim.getDate()));
    var curto = function (d) { return d.getDate() + " de " + nomeMes(d); }, nome = ano ? String(A) : nomeMes(de) + " de " + A;
    return { de: de, ate: ate, aDe: aDe, aAte: aAte, aberto: aberto, ano: ano, nome: nome.charAt(0).toUpperCase() + nome.slice(1),
      antes: ano ? (aberto ? "1 de janeiro a " + curto(aAte) + " de " + (A - 1) : String(A - 1)) : aberto && aAte < aFim ? "1 a " + curto(aAte) : nomeMes(aDe) + (aDe.getFullYear() !== A ? " de " + aDe.getFullYear() : "") };
  }
  function curtoDinheiro(v) { return v >= 1000 ? (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: v >= 10000 ? 0 : 1 }) + " mil" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 }); }
  function telaRelatorios(t, aba) {
    var ac = acessoRel(), abas = Object.keys(ABAS_REL).filter(function (k) { return ac[k]; });
    if (!abas.length) { semAcesso(t, "Relatórios"); return; }
    if (!estado.unidade) { falhou(t, "Relatórios", { message: "Nenhuma unidade ativa." }); return; }
    if (abas.indexOf(aba) < 0) aba = abas[0];
    var v = vistaRel, emp = estado.empresa.id, varias = estado.unidades.length > 1, baixa = PERM.acao(meuAcesso(), "exportar");
    if (!varias) v.todas = false;
    var botao = function (attr, val, rot, sim) { return '<button type="button" data-' + attr + '="' + val + '" aria-pressed="' + sim + '">' + rot + "</button>"; };
    t.innerHTML = cabeca(estado.empresa.nome, "Relatórios", baixa ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" id="re-baixar" disabled>Baixar planilha</button>' : "") +
      '<div class="fin-topo"><nav class="segmento rolavel" aria-label="Assunto">' + abas.map(function (k) { return '<a href="#relatorios/' + k + '"' + (k === aba ? ' aria-current="true"' : "") + ">" + ABAS_REL[k] + "</a>"; }).join("") + "</nav>" +
      '<div class="fin-data"><div class="segmento" role="group" aria-label="Período">' + botao("modo", "mes", "Mês", v.modo === "mes") + botao("modo", "ano", "Ano", v.modo === "ano") + '</div><button class="seta" type="button" data-passo="-1" aria-label="Anterior">' + icone("seta-dir") + '</button><b id="re-periodo" aria-live="polite"></b><button class="seta" type="button" data-passo="1" aria-label="Próximo">' + icone("seta-dir") + "</button></div></div>" +
      (varias ? '<div class="segmento rolavel re-unidade" role="group" aria-label="Unidade">' + botao("todas", "0", esc(estado.unidade.nome), !v.todas) + botao("todas", "1", "Todas as unidades", v.todas) + "</div>" : "") +
      '<div class="mensagem" id="re-msg" role="status"></div><div id="re-corpo" class="pilha"></div>';
    var corpo = $("re-corpo"), vez = 0, planilhaDe = null;
    var marcar = function (attr, b) { t.querySelectorAll("[data-" + attr + "]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); };
    t.querySelectorAll("[data-modo]").forEach(function (b) { b.addEventListener("click", function () { v.modo = b.dataset.modo; marcar("modo", b); carregar(); }); });
    t.querySelectorAll("[data-todas]").forEach(function (b) { b.addEventListener("click", function () { v.todas = b.dataset.todas === "1"; marcar("todas", b); carregar(); }); });
    t.querySelectorAll("[data-passo]").forEach(function (b) { b.addEventListener("click", function () { var n = Number(b.dataset.passo); v.dia = v.modo === "ano" ? new Date(v.dia.getFullYear() + n, Math.min(v.dia.getMonth(), 11), 1) : new Date(v.dia.getFullYear(), v.dia.getMonth() + n, 1); carregar(); }); });
    if (baixa) $("re-baixar").addEventListener("click", function () {
      var b = $("re-baixar"), p = planilhaDe; if (!p) return; ocupado(b, true, "Preparando…");
      D.registrarRelatorio(emp).then(function () { planilha(nomeArquivo("relatorio-" + aba + "-" + p.quando, "csv"), ["Parte", "Item", "Quantidade", "Valor (R$)"], p.linhas); aviso($("re-msg"), "sucesso", "Planilha baixada."); })
        .catch(function (e) { aviso($("re-msg"), "erro", esc(traduzir(e))); }).then(function () { if (b.isConnected) ocupado(b, false); });
    });
    carregar();

    function carregar() {
      if (dia(v.dia) > new Date()) v.dia = dia(new Date());
      var minha = ++vez, p = periodoRel(), un = v.todas ? null : estado.unidade.id; planilhaDe = null;
      $("re-periodo").textContent = p.nome; t.querySelector('[data-passo="1"]').disabled = p.aberto; if (baixa) $("re-baixar").disabled = true; aviso($("re-msg"), "", "");
      if (!corpo.firstChild) corpo.innerHTML = '<p class="carregando" role="status">Carregando…</p>'; else corpo.setAttribute("aria-busy", "true");
      D.relatorio(emp, un, isoDia(p.de), isoDia(p.ate), isoDia(p.aDe), isoDia(p.aAte)).then(function (x) {
        if (minha !== vez || !corpo.isConnected) return;
        corpo.removeAttribute("aria-busy"); desenhar(x, p, un); if (baixa) $("re-baixar").disabled = !planilhaDe.linhas.length;
      }).catch(function (e) {
        if (minha !== vez || !corpo.isConnected) return; corpo.removeAttribute("aria-busy");
        corpo.innerHTML = semEstoqueAinda(e) ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>Os relatórios estão sendo ligados. Tente de novo daqui a pouco.</span></div>" : '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>";
      });
    }

    function desenhar(x, p, un) {
      var n = x.numeros, a = x.antes || {}, saida = [], reais = function (y) { return (y < 0 ? "− " : "") + dinheiro(Math.abs(y)); }, cru = function (y) { return y == null ? "" : Number(y).toFixed(2).replace(".", ","); }, inteiro = function (y) { return numeroTxt(y); };
      var guardarLinha = function (parte, item, q, val) { saida.push([parte, item, q == null ? "" : String(q).replace(".", ","), val == null ? "" : cru(val)]); };
      // abre: lista por trás do número · #tela: leva para lá · vazio: só mostra
      var kpi = function (rot, valor, fmt, antes, abre, sub, cl) {
        var dentro = "<span><small>" + rot + '</small><strong class="' + (cl || "") + '">' + (valor == null ? "—" : fmt(valor)) + "</strong><em>" + (sub || (antes == null ? "" : "antes: " + fmt(antes))) + "</em></span>";
        guardarLinha("Resumo", rot, fmt === reais ? null : valor == null ? "" : valor, fmt === reais ? valor : null);
        return !abre || !valor ? '<div class="kpi sem-icone parado">' + dentro + "</div>" : abre === "caixa" ? '<button class="kpi sem-icone" type="button" data-caixa>' + dentro + "</button>" : '<button class="kpi sem-icone" type="button" data-ver="' + abre + '" aria-expanded="false" aria-controls="re-lista">' + dentro + "</button>";
      };
      var kpis = function (l) { return '<div><div class="kpis' + (l.length === 3 ? " quantos-3" : "") + '">' + l.join("") + '</div><p class="re-nota">“Antes” é ' + esc(p.antes) + '.</p></div><section class="cc-cartao" id="re-lista" hidden></section>'; };
      // Linhas com uma barra fina embaixo: uma cor só, o número sempre escrito
      var barras = function (titulo, l, fmt, vazio, o) {
        o = o || {}; var max = l.reduce(function (m, y) { return Math.max(m, y.valor || 0); }, 0), corta = l.length > 9 ? 8 : l.length;
        l.forEach(function (y) { guardarLinha(titulo, y.nome, y.quantidade != null ? y.quantidade : fmt === reais ? null : y.valor, fmt === reais ? y.valor : null); });
        if (o.desconto) guardarLinha(titulo, "Descontos", null, -o.desconto);
        return '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>' + titulo + "</h2></div>" + (o.nota ? '<p class="apoio re-sob">' + o.nota + "</p>" : "") + (l.length ? '<ul class="linhas re-barras">' + l.map(function (y, i) {
          var d = '<span class="linha-info">' + esc(y.nome) + (y.sub ? "<small>" + esc(y.sub) + "</small>" : "") + '</span><b class="valor">' + (y.txt || (y.valor == null ? "—" : fmt(y.valor))) + "</b>" + (y.valor != null ? '<i class="re-barra" aria-hidden="true"><i style="width:' + (max ? Math.max(1, Math.round(y.valor / max * 100)) : 0) + '%"></i></i>' : "");
          return "<li" + (i >= corta ? " hidden" : "") + ">" + (y.href ? '<a class="linha-link" href="' + y.href + '">' + d + "</a>" : d) + "</li>";
        }).join("") + (o.desconto ? '<li><span class="linha-info">Descontos</span><b class="valor">− ' + dinheiro(o.desconto) + "</b></li>" : "") + "</ul>" + (corta < l.length ? '<button class="cc-link botao-link re-mais" type="button">Ver todos (' + l.length + ")</button>" : "") : '<p class="apoio">' + vazio + "</p>") + "</section>";
      };
      // Colunas por mês. Tocar num mês abre o relatório dele
      var meses = function (titulo, l, fmt, curto) {
        var max = l.reduce(function (m, y) { return Math.max(m, y.valor); }, 0), todos = p.ano ? l.filter(function (y) { return y.mes.slice(0, 4) === String(p.de.getFullYear()); }) : l.slice(-6);
        max = todos.reduce(function (m, y) { return Math.max(m, y.valor); }, 0);
        todos.forEach(function (y) { guardarLinha(titulo, y.mes.slice(5) + "/" + y.mes.slice(0, 4), fmt === reais ? null : y.valor, fmt === reais ? y.valor : null); });
        return '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>' + titulo + "</h2></div>" + (max ? '<ol class="re-meses' + (todos.length > 7 ? " muitos" : "") + '">' + todos.map(function (y) {
          var d = deIsoDia(y.mes + "-01"), atual = !p.ano && y.mes === isoDia(p.de).slice(0, 7), rot = nomeMes(d) + " de " + d.getFullYear() + ": " + fmt(y.valor) + (y.mes === hojeIso().slice(0, 7) ? " até agora" : "");
          return '<li><button type="button" data-mes="' + y.mes + '" title="' + esc(rot) + '" aria-label="' + esc(rot) + '"' + (atual ? ' aria-current="true"' : "") + "><em>" + (y.valor ? curto(y.valor) : "") + '</em><i style="height:' + Math.round(y.valor / max * 100) + '%"></i><span>' + nomeMes(d, "short") + "</span></button></li>";
        }).join("") + "</ol>" : '<p class="apoio">Ainda não há nada para mostrar por mês.</p>') + "</section>";
      };
      var duas = function (esq, dir) { return '<div class="conta-grade"><div class="pilha">' + esq + '</div><div class="pilha">' + dir + "</div></div>"; };
      var pessoa = function (id) { return id ? nomeProfissional(id) || "Quem já saiu da equipe" : "Sem profissional"; }, unidade = function (id) { return (estado.unidades.filter(function (u) { return u.id === id; })[0] || {}).nome || "Outra unidade"; };
      // Ordem alfabética: quantidade não mede a qualidade de ninguém
      var alfa = function (l) { return l.sort(function (y, z) { return y.nome.localeCompare(z.nome, "pt-BR"); }); }, maior = function (y, z) { return z.valor - y.valor; };
      var notaGente = "Em ordem alfabética. Casos difíceis levam mais tempo, então compare com cuidado.", html;

      if (aba === "dinheiro") {
        var m = x.dinheiro, res = n.entrou - n.saiu, vai = !p.ano && !v.todas ? "caixa" : "";
        html = kpis([kpi("Faturado", n.faturado, reais, a.faturado, "faturado"), kpi("Valor médio por conta", n.contas ? n.faturado / n.contas : null, reais, a.contas ? a.faturado / a.contas : null, "faturado", n.contas ? null : "nenhuma conta fechada"), kpi("Entrou", n.entrou, reais, a.entrou, vai), kpi("Saiu", n.saiu, reais, a.saiu, vai)]) +
          '<p class="fin-res">Resultado: <b class="' + (res < 0 ? "muito" : "") + '">' + reais(res) + "</b> <small>entrou menos saiu. Faturado é o que foi fechado em conta, pago ou não.</small></p>" +
          duas(meses("Faturado por mês", m.meses, reais, curtoDinheiro) + barras("O que mais trouxe dinheiro", m.itens.map(function (i) { return { nome: i.nome, sub: inteiro(i.quantidade) + (i.tipo === "produto" ? " do estoque" : i.quantidade === 1 ? " vez" : " vezes"), quantidade: i.quantidade, valor: i.valor }; }), reais, "Nenhuma conta fechada neste período.", { desconto: n.descontos }),
            (m.a_receber ? '<section class="cc-cartao"><ul class="linhas"><li><a class="linha-link" href="#contas/receber"><span class="linha-info">Falta receber hoje<small>' + (m.a_receber_vencido ? dinheiro(m.a_receber_vencido) + " já venceu" : "nada vencido") + '</small></span><b class="valor ' + (m.a_receber_vencido ? "medio" : "") + '">' + dinheiro(m.a_receber) + "</b>" + icone("seta-dir") + "</a></li></ul></section>" : "") +
            (v.todas ? barras("Por unidade", m.unidades.map(function (u) { return { nome: unidade(u.id), valor: u.valor }; }).sort(maior), reais, "Nenhuma conta fechada neste período.") : "") +
            barras("Por profissional", alfa(m.profissionais.map(function (g) { return { nome: pessoa(g.id), sub: plural(g.contas, "conta", "contas"), quantidade: g.contas, valor: g.valor }; })), reais, "Nenhuma conta fechada neste período.", { nota: notaGente }) +
            barras("Com o que saiu", Object.keys(m.categorias).map(function (k) { return { nome: CATEG_DESPESA[k] || k, valor: m.categorias[k] }; }).sort(maior), reais, "Nenhuma despesa paga neste período."));
      } else if (aba === "atendimentos") {
        var mo = x.movimento, marcados = n.realizados + n.faltas, min = function (y) { return y < 60 ? inteiro(y) + " min" : Math.floor(y / 60) + " h " + (y % 60 ? y % 60 + " min" : ""); };
        html = kpis([kpi("Realizados", n.realizados, inteiro, a.realizados, "realizados"), kpi("Faltas", n.faltas, inteiro, a.faltas, "faltas", n.faltas ? Math.round(n.faltas / marcados * 100) + "% dos que eram esperados · antes: " + a.faltas : null, n.faltas / marcados >= 0.2 ? "medio" : ""), kpi("Cancelados", n.cancelados, inteiro, a.cancelados, "cancelados"), kpi("Tempo de espera", n.espera, min, a.espera, "")]) +
          (n.duracao != null ? '<p class="fin-res">Um atendimento leva perto de <b>' + min(n.duracao) + "</b> <small>Nos dois tempos, metade foi mais rápida e metade mais demorada.</small></p>" : "") +
          duas(meses("Atendimentos por mês", mo.meses, inteiro, inteiro) + barras("O que foi feito", mo.servicos.map(function (s) { return { nome: s.nome || TIPOS_ATEND[s.tipo] || "Sem serviço definido", sub: s.tipo ? "sem horário na agenda" : "", valor: s.n }; }), inteiro, "Nenhum atendimento neste período."),
            (v.todas ? barras("Por unidade", mo.unidades.map(function (u) { return { nome: unidade(u.id), valor: u.n }; }).sort(maior), inteiro, "Nenhum atendimento neste período.") : "") +
            barras("Por profissional", alfa(mo.profissionais.map(function (g) { return { nome: pessoa(g.id), sub: g.faltas ? plural(g.faltas, "falta", "faltas") + " de clientes" : "", valor: g.n }; })), inteiro, "Nenhum atendimento neste período.", { nota: notaGente }) +
            barras("Dias da semana", mo.semana.length ? [1, 2, 3, 4, 5, 6, 7].map(function (d) { return { nome: SEMANA[d], valor: (mo.semana.filter(function (y) { return y.d === d; })[0] || { n: 0 }).n }; }).filter(function (y, i) { return i < 5 || y.valor; }) : [], inteiro, "Nenhum atendimento neste período.") +
            barras("Espécies atendidas", mo.especies.map(function (s) { return { nome: ESPECIES[s.especie] || s.especie, valor: s.n }; }), inteiro, "Nenhum atendimento neste período."));
      } else if (aba === "clientes") {
        var mc = x.movimento, total = mc.animais.reduce(function (s, y) { return s + y.n; }, 0);
        html = kpis([kpi("Clientes novos", n.novos, inteiro, a.novos, "novos"), kpi("Clientes atendidos", n.atendidos, inteiro, a.atendidos, "atendidos"), kpi("Já tinham vindo antes", n.voltaram, inteiro, a.voltaram, "voltaram"), kpi("Sumidos", mc.sumidos, inteiro, null, "sumidos", "não vêm há 6 meses", mc.sumidos ? "medio" : "")]) +
          (v.todas || !varias ? "" : '<p class="apoio">Clientes novos, sumidos e animais contam a empresa toda, porque o cadastro é um só.</p>') +
          duas(barras("Animais cadastrados", mc.animais.map(function (s) { return { nome: ESPECIES[s.especie] || s.especie, valor: s.n }; }), inteiro, "Nenhum animal cadastrado.", { nota: total ? plural(total, "animal", "animais") + " no total" : "" }),
            '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>Trazer de volta</h2></div><ul class="linhas"><li>' + (mc.sumidos ? '<button class="linha-link re-abre" type="button" data-ver="sumidos"><span class="linha-info">Ver quem sumiu<small>sem visita há 6 meses e sem horário marcado</small></span><b class="valor">' + mc.sumidos + "</b>" + icone("seta-dir") + "</button>" : '<span class="linha-info">Ninguém sumiu<small>todos vieram nos últimos 6 meses ou têm horário marcado</small></span>') + "</li>" +
            (podeLembrar() ? '<li><a class="linha-link" href="#lembretes"><span class="linha-info">Vacinas e retornos<small>quem está na hora de chamar</small></span>' + icone("seta-dir") + "</a></li>" : "") + "</ul></section>");
      } else {
        var es = x.estoque, comCusto = !!es.compras, soma = function (l, k) { return l.reduce(function (s, y) { return s + (y[k] || 0); }, 0); };
        var prod = function (l) { return l.map(function (y) { return { nome: y.nome, sub: comCusto ? qtdTxt(y.quantidade, y.unidade) : "", quantidade: y.quantidade, valor: comCusto ? y.custo : null, txt: comCusto ? (y.custo == null ? "sem custo" : "") : esc(qtdTxt(y.quantidade, y.unidade)), href: "#produto/" + esc(y.id) }; }).sort(function (y, z) { return (z.valor || 0) - (y.valor || 0); }); };
        html = (comCusto ? '<div class="kpis quantos-3">' + [kpi("Comprado", soma(es.compras, "valor"), reais, null, "", "entradas por compra"), kpi("Usado e vendido", soma(es.usados, "custo"), reais, null, "", "pelo custo"), kpi("Perdido", soma(es.perdas, "custo"), reais, null, "", "quebra e vencidos, pelo custo", soma(es.perdas, "custo") ? "medio" : "")].join("") + "</div>" : "") +
          duas(barras("Usado e vendido", prod(es.usados), reais, "Nada saiu do estoque neste período."),
            barras("Perdas", prod(es.perdas), reais, "Nenhuma perda neste período.") + (comCusto ? barras("Compras por fornecedor", es.compras.map(function (y) { return { nome: y.nome || "Sem fornecedor", sub: y.sem_custo ? plural(y.sem_custo, "entrada sem custo", "entradas sem custo") : "", valor: y.valor }; }), reais, "Nenhuma compra neste período.") : "") +
            '<section class="cc-cartao"><ul class="linhas"><li><a class="linha-link" href="#estoque/acabando"><span class="linha-info">Produtos acabando hoje</span>' + icone("seta-dir") + '</a></li><li><a class="linha-link" href="#estoque/validade"><span class="linha-info">Vencidos ou vencendo</span>' + icone("seta-dir") + "</a></li></ul></section>");
      }
      corpo.innerHTML = html; planilhaDe = { linhas: saida, quando: isoDia(p.de).slice(0, p.ano ? 4 : 7) };
      corpo.querySelectorAll(".re-mais").forEach(function (b) { b.addEventListener("click", function () { b.parentNode.querySelectorAll("li[hidden]").forEach(function (l) { l.hidden = false; }); b.remove(); }); });
      corpo.querySelectorAll("[data-mes]").forEach(function (b) { b.addEventListener("click", function () { v.dia = deIsoDia(b.dataset.mes + "-01"); v.modo = "mes"; marcar("modo", t.querySelector('[data-modo="mes"]')); carregar(); }); });
      corpo.querySelectorAll("[data-caixa]").forEach(function (b) { b.addEventListener("click", function () { vistaCaixa.modo = "mes"; vistaCaixa.dia = p.de; location.hash = "financeiro"; }); });
      corpo.querySelectorAll("[data-ver]").forEach(function (b) { b.addEventListener("click", function () { abrirLista(b.dataset.ver, p, un); }); });
    }

    var TITULOS = { faturado: "Contas fechadas", realizados: "Atendimentos realizados", faltas: "Quem faltou", cancelados: "Cancelados", atendidos: "Clientes atendidos", voltaram: "Já tinham vindo antes", novos: "Clientes novos", sumidos: "Sem visita há 6 meses" };
    function abrirLista(qual, p, un) {
      var cx = $("re-lista"), era = !cx.hidden && cx.dataset.qual === qual;
      var marca = function (k) { corpo.querySelectorAll(".kpi[data-ver]").forEach(function (b) { b.setAttribute("aria-expanded", String(b.dataset.ver === k)); }); };
      if (era) { cx.hidden = true; cx.dataset.qual = ""; marca(""); return; }
      cx.hidden = false; cx.dataset.qual = qual; marca(qual); cx.innerHTML = '<p class="carregando" role="status">Carregando…</p>';
      D.relatorioLista(emp, un, isoDia(p.de), isoDia(p.ate), qual).then(function (r) {
        if (!cx.isConnected || cx.dataset.qual !== qual) return;
        cx.innerHTML = '<div class="cc-cartao-topo"><h2 tabindex="-1">' + TITULOS[qual] + " (" + r.quantos + ')</h2><button class="cc-link botao-link" type="button">Fechar</button></div><ul class="linhas">' + r.linhas.map(function (l) {
          var sub = l.tela === "conta" ? [data(l.em), (STATUS_CONTA[l.status] || [""])[0]] : l.tela === "paciente" ? [dataHora(l.em), l.servico || TIPOS_ATEND[l.tipo], l.profissional ? nomeProfissional(l.profissional) : ""] : [l.animal, (qual === "novos" ? "cadastro em " : "última visita em ") + data(l.em)];
          return '<li><a class="linha-link" href="#' + l.tela + "/" + esc(l.id) + '"><span class="linha-info"><b>' + esc(l.tela === "cliente" ? l.tutor : [l.animal, l.tutor].filter(Boolean).join(" · ")) + "</b><small>" + esc(sub.filter(Boolean).join(" · ")) + "</small></span>" + (l.valor != null ? '<b class="valor">' + dinheiro(l.valor) + "</b>" : "") + icone("seta-dir") + "</a></li>";
        }).join("") + "</ul>" + (r.quantos > r.linhas.length ? '<p class="apoio">Mostrando os 300 mais recentes.</p>' : "");
        cx.querySelector("button").addEventListener("click", function () { cx.hidden = true; cx.dataset.qual = ""; marca(""); });
        cx.querySelector("h2").focus({ preventScroll: true }); cx.scrollIntoView({ block: "nearest" });
      }).catch(function (e) { if (cx.isConnected) { cx.innerHTML = '<div class="mensagem"></div>'; aviso(cx.firstChild, "erro", esc(traduzir(e))); } });
    }
  }

  // Tela: Agenda
  var vistaAgenda = { dia: dia(new Date()), modo: "dia", profissional: "" };
  function telaAgenda(t, ir) {
    if (!estado.unidade) { falhou(t, "Agenda", { message: "Nenhuma unidade ativa." }); return; }
    var v = vistaAgenda, pre = prepara; prepara = null;
    if (ir !== undefined) {   // veio do menu, do Início ou da busca
      v.situacao = ir === "faltas" || ir === "confirmar" ? ir : "";
      if (ir) { v.modo = "dia"; v.dia = /^\d{4}-\d\d-\d\d$/.test(ir) ? deIsoDia(ir) : dia(new Date()); v.profissional = ir === "minha" ? estado.eu.id : ""; }
    }
    if (pre) { v.situacao = ""; v.modo = "dia"; v.dia = pre.em && pre.em > hojeIso() ? deIsoDia(pre.em) : dia(new Date()); }
    var de = v.modo === "dia" ? v.dia : inicioSemana(v.dia), conf = v.situacao === "confirmar", ate = somaDias(de, conf ? 2 : v.modo === "dia" ? 1 : 7);
    t.innerHTML = cabeca(estado.empresa.nome + (estado.unidades.filter(function (u) { return u.ativa; }).length > 1 ? " · " + estado.unidade.nome : ""), "Agenda") + '<p class="carregando" role="status">Carregando…</p>';
    Promise.all([D.agenda(estado.empresa.id, estado.unidade.id, de.toISOString(), ate.toISOString()), D.servicos(estado.empresa.id), D.pacientes(estado.empresa.id)]).then(function (r) {
      var todos = r[0], servicos = r[1].filter(function (s) { return s.ativo && (!s.unidade || s.unidade === estado.unidade.id); }), pacientes = r[2].filter(function (p) { return !p.obito_em; });
      var lista = v.profissional ? todos.filter(function (a) { return a.profissional === v.profissional; }) : todos;
      if (v.situacao) lista = lista.filter(function (a) { return conf ? a.status === "agendado" && new Date(a.inicio) > new Date() : a.status === "cancelado" || a.status === "faltou"; });
      var profs = profissionaisAtivos();
      var titulo = v.modo === "dia"
        ? v.dia.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })
        : "Semana de " + de.toLocaleDateString("pt-BR", { day: "numeric", month: "short" }) + " a " + somaDias(de, 6).toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
      var ehHoje = isoDia(v.dia) === isoDia(new Date());
      var barra = '<div class="agenda-barra"><div class="agenda-nav">' +
        '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-nav="-1" aria-label="' + (v.modo === "dia" ? "Dia anterior" : "Semana anterior") + '">‹</button>' +
        '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-nav="0"' + (ehHoje && v.modo === "dia" ? " disabled" : "") + ">Hoje</button>" +
        '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-nav="1" aria-label="' + (v.modo === "dia" ? "Próximo dia" : "Próxima semana") + '">›</button>' +
        '<label class="so-leitor" for="ag-data">Ir para a data</label><input id="ag-data" type="date" value="' + isoDia(v.dia) + '">' +
        '</div><h2 class="agenda-titulo" aria-live="polite">' + esc(titulo) + "</h2>" +
        '<div class="agenda-filtros"><div class="segmento" role="group" aria-label="Visualização"><button type="button" data-modo="dia" aria-pressed="' + (v.modo === "dia") + '">Dia</button><button type="button" data-modo="semana" aria-pressed="' + (v.modo === "semana") + '">Semana</button></div>' +
        (profs.length > 1 ? '<label class="so-leitor" for="ag-prof">Profissional</label><select id="ag-prof"><option value="">Todos os profissionais</option>' +
          profs.map(function (q) { return '<option value="' + esc(q.usuario) + '"' + (q.usuario === v.profissional ? " selected" : "") + ">" + esc(q.nome) + "</option>"; }).join("") + "</select>" : "") +
        "</div></div>";
      var corpo = v.modo === "dia" ? corpoDia(lista) : corpoSemana(lista, de);
      if (v.situacao) {
        corpo = !lista.length ? '<div class="cc-cartao vazio"><p>' + (conf ? "Todos os horários de hoje e amanhã já foram confirmados." : "Nenhuma falta ou cancelamento neste dia.") + "</p></div>" : !conf ? corpo
          : [0, 1].map(function (i) { var chave = isoDia(somaDias(de, i)), l = lista.filter(function (a) { return isoDia(a.inicio) === chave; }); return l.length ? '<h2 class="subtitulo">' + ["Hoje", "Amanhã"][i] + " (" + l.length + ")</h2>" + corpoDia(l) : ""; }).join("");
        corpo = faixaFiltro(conf ? "horários para confirmar, hoje e amanhã" : "faltas e cancelamentos", "#agenda/" + isoDia(v.dia), "Ver a agenda toda") + corpo;
        if (conf) barra = "";
      }
      var semDados = !edita("agenda") ? "" : !pacientes.length ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + '<span>Para marcar horários, primeiro cadastre um paciente em <a href="#pacientes" style="color:inherit">Pacientes</a>' + (servicos.length ? "" : ' e os serviços em <a href="#servicos" style="color:inherit">Serviços</a>') + ".</span></div>"
        : !servicos.length ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + '<span>Dica: cadastre os serviços em <a href="#servicos" style="color:inherit">Serviços</a> para a duração do horário vir pronta.</span></div>' : "";
      t.innerHTML = cabeca(estado.empresa.nome + (estado.unidades.filter(function (u) { return u.ativa; }).length > 1 ? " · " + estado.unidade.nome : ""), "Agenda",
        (pacientes.length || edita("cadastros")) && edita("agenda") ? '<button class="cc-botao cc-botao-principal" type="button" id="novo-horario" aria-expanded="false" aria-controls="caixa-horario">' + icone("mais") + "Novo horário</button>" : "") +
        semDados + '<div class="cc-cartao" id="caixa-horario" hidden></div>' + barra + '<div class="mensagem" id="ag-msg" role="alert"></div>' + corpo;

      // Navegação
      t.querySelectorAll("[data-nav]").forEach(function (b) {
        b.addEventListener("click", function () {
          var n = Number(b.dataset.nav);
          v.dia = n === 0 ? dia(new Date()) : somaDias(v.dia, n * (v.modo === "dia" ? 1 : 7));
          telaAgenda(t);
        });
      });
      if ($("ag-data")) $("ag-data").addEventListener("change", function () { if ($("ag-data").value) { v.dia = deIsoDia($("ag-data").value); telaAgenda(t); } });
      t.querySelectorAll("[data-modo]").forEach(function (b) { b.addEventListener("click", function () { v.modo = b.dataset.modo; telaAgenda(t); }); });
      if ($("ag-prof")) $("ag-prof").addEventListener("change", function () { v.profissional = $("ag-prof").value; telaAgenda(t); });
      t.querySelectorAll("[data-dia]").forEach(function (b) { b.addEventListener("click", function () { v.dia = deIsoDia(b.dataset.dia); v.modo = "dia"; telaAgenda(t); }); });

      // Mudar status
      t.querySelectorAll("select[data-status]").forEach(function (s) {
        s.addEventListener("change", function () {
          var antes = s.dataset.antes;
          if (s.value === "cancelado") {
            return pedirMotivo(s.closest("li").querySelector(".fila-opcoes"), todos.filter(function (x) { return x.id === s.dataset.status; })[0], function () { telaAgenda(t); }, function () { s.value = antes; s.focus(); });
          }
          s.disabled = true;
          D.editarAgendamento(s.dataset.status, { status: s.value }).then(function () { telaAgenda(t); })
            .catch(function (e) { s.value = antes; s.disabled = false; aviso($("ag-msg"), "erro", esc(traduzir(e))); });
        });
      });

      t.querySelectorAll("[data-confirmar]").forEach(function (b) {
        b.addEventListener("click", function () {
          ocupado(b, true, "…");
          D.editarAgendamento(b.dataset.confirmar, { status: "confirmado" }).then(function () { telaAgenda(t); }).catch(function (e) { ocupado(b, false); aviso($("ag-msg"), "erro", esc(traduzir(e))); });
        });
      });

      // Novo horário e remarcar
      var caixa = $("caixa-horario");
      function abrirForm(a, pre) {
        caixa.hidden = false; if ($("novo-horario")) $("novo-horario").setAttribute("aria-expanded", "true");
        var base = a ? new Date(a.inicio) : (function () { var x = new Date(v.dia); var h = new Date(); x.setHours(ehHoje ? Math.min(h.getHours() + 1, 20) : 9, 0, 0, 0); return x; })();
        var dur = a ? Math.round((new Date(a.fim) - new Date(a.inicio)) / 60000) : (servicos[0] ? servicos[0].duracao_min : 30);
        var rapido = !a && !pre && edita("cadastros"), novo = rapido && !pacientes.length;
        var opDur = DURACOES.indexOf(dur) < 0 ? DURACOES.concat([dur]).sort(function (x, y) { return x - y; }) : DURACOES;
        caixa.innerHTML = '<div class="cc-cartao-topo"><h2>' + (a ? "Remarcar horário" : "Novo horário") + '</h2></div><form id="form-horario" class="cc-campos" novalidate>' +
          (a ? '<p class="apoio"><b>' + esc(a.pacientes.nome) + "</b> · " + esc((a.pacientes.clientes || {}).nome || "") + "</p>" :
            (rapido ? '<div class="segmento" role="group" aria-label="Cadastro"><button type="button" data-hnovo="tem" aria-pressed="' + !novo + '">Já tem cadastro</button><button type="button" data-hnovo="novo" aria-pressed="' + novo + '">Cadastro rápido</button></div>' +
              '<div id="h-novo" class="cc-campos"' + (novo ? "" : " hidden") + '><div class="cc-campos-2"><div class="cc-campo"><label for="h-tutor">Nome do tutor</label><input id="h-tutor" maxlength="120" autocomplete="off"></div>' +
              '<div class="cc-campo"><label for="h-zap">WhatsApp <span class="opcional">(opcional)</span></label><input id="h-zap" inputmode="tel" autocomplete="off" placeholder="(13) 99999-0000"></div>' +
              '<div class="cc-campo"><label for="h-pet">Nome do animal</label><input id="h-pet" maxlength="40" autocomplete="off"></div><div class="cc-campo"><label for="h-especie">Espécie</label><select id="h-especie">' + opcoes(ESPECIES, "cachorro") + "</select></div></div></div>" : "") +
            '<div class="cc-campo" id="h-tem"' + (novo ? " hidden" : "") + '><label for="h-busca">Paciente</label><input id="h-busca" type="search" autocomplete="off" placeholder="Nome do animal, do tutor ou telefone">' +
            '<select id="h-paciente" size="5" aria-label="Escolha o paciente">' + pacientes.map(function (p) {
              return '<option value="' + esc(p.id) + '">' + esc(p.nome + " · " + ((p.clientes || {}).nome || "")) + "</option>"; }).join("") + '</select><div class="dicas" id="h-dicas" role="status"></div></div>') +
          '<div class="cc-campos-2"><div class="cc-campo"><label for="h-servico">Serviço <span class="opcional">(opcional)</span></label><select id="h-servico"><option value="">Sem serviço</option>' +
            servicos.map(function (s) { return '<option value="' + esc(s.id) + '" data-duracao="' + s.duracao_min + '"' + (a && a.servico === s.id ? " selected" : !a && s === servicos[0] ? " selected" : "") + ">" + esc(s.nome) + "</option>"; }).join("") + "</select></div>" +
          '<div class="cc-campo"><label for="h-prof">Profissional <span class="opcional">(opcional)</span></label><select id="h-prof"><option value="">Sem profissional</option>' +
            profs.map(function (q) { return '<option value="' + esc(q.usuario) + '"' + ((a ? a.profissional : v.profissional) === q.usuario ? " selected" : "") + ">" + esc(q.nome) + "</option>"; }).join("") + "</select></div></div>" +
          '<div class="cc-campos-3"><div class="cc-campo"><label for="h-data">Data</label><input id="h-data" type="date" value="' + isoDia(base) + '"></div>' +
          '<div class="cc-campo"><label for="h-hora">Horário</label><input id="h-hora" type="time" step="300" value="' + String(base.getHours()).padStart(2, "0") + ":" + String(base.getMinutes()).padStart(2, "0") + '"></div>' +
          '<div class="cc-campo"><label for="h-duracao">Duração</label><select id="h-duracao">' + opDur.concat(dur >= 480 && opDur.indexOf(dur) < 0 ? [dur] : []).map(function (m) { return '<option value="' + m + '"' + (m === dur ? " selected" : "") + ">" + duracaoTexto(m) + "</option>"; }).join("") + "</select></div></div>" +
          '<div class="cc-campo"><label for="h-obs">Observações <span class="opcional">(opcional)</span></label><input id="h-obs" maxlength="500" value="' + esc(a ? a.observacoes || "" : "") + '"></div>' +
          '<div class="mensagem" id="h-msg" role="alert"></div><div class="form-linha"><button class="cc-botao cc-botao-principal" type="submit">' + (a ? "Salvar" : "Marcar horário") + '</button><button class="cc-botao cc-botao-secundario" type="button" id="h-fechar">Fechar</button></div></form>';
        var msg = $("h-msg");
        if (!a) {
          var sel = $("h-paciente"), chaves = pacientes.map(chavePaciente);
          $("h-busca").addEventListener("input", function () {
            var q = $("h-busca").value, primeiro = null;
            Array.prototype.forEach.call(sel.options, function (o, i) { var ok = casa(chaves[i], q); o.hidden = !ok; if (ok && !primeiro) primeiro = o; });
            if (primeiro && (sel.selectedIndex < 0 || sel.options[sel.selectedIndex].hidden)) sel.value = primeiro.value;
            dicas();
          });
          var vezDic = 0, dicas = function () {
            var p = pacientes.filter(function (x) { return x.id === sel.value; })[0], minha = ++vezDic, nada = function () { return null; };
            $("h-dicas").innerHTML = "";
            if (p) setTimeout(function () {
              if (minha !== vezDic) return;
              Promise.all([veContas() && p.clientes ? D.contasDoCliente(p.clientes.id).catch(nada) : null, podeLembrar() ? D.paraChamar(estado.empresa.id, p.id).catch(nada) : null, D.horariosDoPaciente(p.id).catch(nada)]).then(function (r) {
                if (minha !== vezDic || !$("h-dicas")) return;
                var deve = (r[0] || []).reduce(function (t0, c) { return t0 + (c.status === "a_receber" || c.status === "parcial" ? falta(c) : 0); }, 0), ret = r[1] && r[1].retornos[0], ult = (r[2] || []).filter(function (x) { return x.status === "concluido"; })[0];
                var vem = (r[2] || []).filter(function (x) { return (x.status === "agendado" || x.status === "confirmado") && new Date(x.inicio) > new Date(); }).pop();
                var serv = $("h-servico").selectedOptions[0];
                $("h-dicas").innerHTML = (ret ? '<label class="cc-check"><input type="checkbox" id="h-retorno" value="' + esc(ret.id) + '"' + ((pre && pre.retorno === ret.id) || (serv && /retorno/i.test(serv.text)) ? " checked" : "") + "><span>É o <b>retorno previsto para " + diaTexto(ret.previsto_em) + "</b>" + (ret.motivo ? " (" + esc(ret.motivo) + ")" : "") + "</span></label>" : "") +
                  [vem ? "Já tem horário em <b>" + dataHora(vem.inicio) + "</b>." : "", ult ? "Última vinda: " + data(ult.inicio) + (ult.servicos ? " (" + esc(ult.servicos.nome) + ")" : "") + "." : "",
                    r[1] && r[1].vacinas.length ? "<b>Vacina:</b> " + r[1].vacinas.map(function (x) { return esc(x.vacina) + (x.proxima_dose < hojeIso() ? " venceu " : " vence ") + quandoDia(x.proxima_dose); }).join("; ") + "." : "",
                    deve ? "<b>" + esc(p.clientes.nome) + "</b> tem " + dinheiro(deve) + ' em aberto. <a class="cc-link" href="#cliente/' + esc(p.clientes.id) + '">Ver contas</a>' : ""].filter(Boolean).map(function (x) { return '<p class="apoio">' + x + "</p>"; }).join("");
              }).catch(function () {});
            }, 300);
          };
          sel.addEventListener("change", dicas);
          if (pre) {
            sel.value = pre.paciente;
            var pq = pacientes.filter(function (x) { return x.id === pre.paciente; })[0], so = { vacina: /vacin/i, retorno: /retorno/i }[pre.tipo], sv = so && servicos.filter(function (s) { return so.test(s.nome); })[0];
            if (pq) { $("h-busca").value = pq.nome; Array.prototype.forEach.call(sel.options, function (o) { o.hidden = o.value !== pre.paciente; }); }
            if (so) { $("h-servico").value = sv ? sv.id : ""; if (sv && $("h-duracao").querySelector('option[value="' + sv.duracao_min + '"]')) $("h-duracao").value = sv.duracao_min; }
            dicas();
          }
          var mostrar = function (n) {
            novo = n;
            caixa.querySelectorAll("[data-hnovo]").forEach(function (x) { x.setAttribute("aria-pressed", String((x.dataset.hnovo === "novo") === n)); });
            $("h-novo").hidden = !n; $("h-tem").hidden = n;
          };
          caixa.querySelectorAll("[data-hnovo]").forEach(function (b) { b.addEventListener("click", function () { mostrar(b.dataset.hnovo === "novo"); $(novo ? "h-tutor" : "h-busca").focus(); }); });
          $(pre ? "h-data" : novo ? "h-tutor" : "h-busca").focus();
        }
        $("h-servico").addEventListener("change", function () {
          var o = $("h-servico").selectedOptions[0], m = o && o.dataset.duracao;
          if ($("h-retorno") && o && /retorno/i.test(o.text)) $("h-retorno").checked = true;
          if (!m) return;
          if (!$("h-duracao").querySelector('option[value="' + m + '"]')) $("h-duracao").insertAdjacentHTML("beforeend", '<option value="' + m + '">' + duracaoTexto(+m) + "</option>");
          $("h-duracao").value = m;
        });
        $("h-fechar").addEventListener("click", function () { caixa.hidden = true; caixa.innerHTML = ""; if ($("novo-horario")) { $("novo-horario").setAttribute("aria-expanded", "false"); $("novo-horario").focus(); } });
        $("form-horario").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var botao = ev.target.querySelector("button[type=submit]");
          document.querySelectorAll("#caixa-horario .com-erro").forEach(function (c) { c.classList.remove("com-erro"); });
          var erroCampo = function (id, texto) { $(id).parentNode.classList.add("com-erro"); aviso(msg, "erro", texto); $(id).focus(); };
          var z = novo ? soDigitos($("h-zap").value) : "";
          if (novo && !$("h-tutor").value.trim()) return erroCampo("h-tutor", "Preencha o nome do tutor.");
          if (novo && z && (z.length < 10 || z.length > 11)) return erroCampo("h-zap", "Confira o WhatsApp: DDD e número.");
          if (novo && !$("h-pet").value.trim()) return erroCampo("h-pet", "Preencha o nome do animal.");
          if (!a && !novo && !$("h-paciente").value) return erroCampo("h-busca", "Escolha o paciente na lista.");
          if (!$("h-data").value) return erroCampo("h-data", "Escolha a data.");
          if (!/^\d{2}:\d{2}$/.test($("h-hora").value)) return erroCampo("h-hora", "Escolha o horário.");
          var p = $("h-data").value.split("-"), h = $("h-hora").value.split(":");
          var ini = new Date(+p[0], +p[1] - 1, +p[2], +h[0], +h[1]), fim = new Date(ini.getTime() + Number($("h-duracao").value) * 60000);
          var d = { inicio: ini.toISOString(), fim: fim.toISOString(), servico: $("h-servico").value || null, profissional: $("h-prof").value || null, observacoes: $("h-obs").value.trim() || null };
          if (novo) {
            var tutor = { nome: $("h-tutor").value.trim(), whatsapp: z ? "55" + z : null }, animal = { nome: $("h-pet").value.trim(), especie: $("h-especie").value };
            return conferirTutor(tutor, msg, botao, function () {
              if (!botao.disabled) ocupado(botao, true, "Cadastrando…");
              return D.criarCliente(estado.empresa.id, tutor).then(function (c) {
                return D.criarPaciente(estado.empresa.id, Object.assign(animal, { cliente: c.id })).then(function (x) { x.clientes = c; return x; }, function (e) { location.hash = "cliente/" + c.id; throw e; });
              }).then(function (x) {
                // Já cadastrado: se o horário não der certo, a pessoa só corrige o horário
                pacientes.push(x); $("h-paciente").insertAdjacentHTML("beforeend", '<option value="' + esc(x.id) + '">' + esc(x.nome + " · " + x.clientes.nome) + "</option>"); chaves.push(chavePaciente(x));
                mostrar(false); $("h-busca").value = x.nome + " " + x.clientes.nome; $("h-busca").dispatchEvent(new Event("input")); $("h-paciente").value = x.id;
                ocupado(botao, false); marcar();
              }).catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
            }, function (c) {
              mostrar(false); $("h-busca").value = c.nome; $("h-busca").dispatchEvent(new Event("input")); $("h-busca").focus();
              if (!pacientes.some(function (x) { return x.clientes && x.clientes.id === c.id; })) aviso(msg, "info", esc(c.nome) + ' ainda não tem animal cadastrado. <a class="cc-link" href="#cliente/' + esc(c.id) + '">Cadastrar o animal</a>');
            });
          }
          marcar();
          function marcar() {
          if (!a) d.retorno = $("h-retorno") ? ($("h-retorno").checked ? $("h-retorno").value : null) : pre && pre.paciente === $("h-paciente").value ? pre.retorno || null : null;
          ocupado(botao, true, "Salvando…");
          var pedido = a ? D.editarAgendamento(a.id, d) : D.criarAgendamento(estado.empresa.id, Object.assign(d, { unidade: estado.unidade.id, paciente: $("h-paciente").value }));
          pedido.then(function () { v.dia = dia(ini); telaAgenda(t); })
            .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
          }
        });
        caixa.scrollIntoView({ block: "nearest" });
      }
      if ($("novo-horario")) $("novo-horario").addEventListener("click", function () { if (caixa.hidden) abrirForm(null); else $("h-fechar").click(); });
      if (pre && $("novo-horario")) abrirForm(null, pre);
      abrirPedido();
      t.querySelectorAll("[data-atender]").forEach(function (b) {
        b.addEventListener("click", function () { atender(todos.filter(function (x) { return x.id === b.dataset.atender; })[0], b, $("ag-msg")); });
      });
      t.querySelectorAll("[data-chegada]").forEach(function (b) {
        b.addEventListener("click", function () {
          ocupado(b, true, "…");
          D.editarAgendamento(b.dataset.chegada, { status: "chegou" }).then(function () { contarFila(); telaAgenda(t); })
            .catch(function (e) { ocupado(b, false); aviso($("ag-msg"), "erro", esc(traduzir(e))); });
        });
      });
      t.querySelectorAll("[data-remarcar]").forEach(function (b) {
        b.addEventListener("click", function () { abrirForm(todos.filter(function (a) { return a.id === b.dataset.remarcar; })[0]); });
      });
    }).catch(function (e) { falhou(t, "Agenda", e); });
  }
  function corpoDia(lista) {
    if (!lista.length) return '<div class="cc-cartao vazio"><p>Nenhum horário neste dia.</p>' + (edita("agenda") ? "<p>Use <b>Novo horário</b> para marcar.</p>" : "") + "</div>";
    return '<ol class="agenda-lista">' + lista.map(function (a) {
      var tutor = (a.pacientes && a.pacientes.clientes) || {}, zap = linkWhats(a), fechado = ["cancelado", "faltou", "concluido"].indexOf(a.status) > -1, vem = a.status === "agendado" || a.status === "confirmado";
      return '<li class="agenda-item s-' + esc(a.status) + '"><div class="agenda-hora"><b>' + hora(a.inicio) + "</b><small>até " + hora(a.fim) + "</small></div>" +
        '<div class="agenda-info"><a class="cc-link" href="#paciente/' + esc(a.pacientes.id) + '"><b>' + esc(a.pacientes.nome) + "</b></a>" +
        (a.origem === "abano" ? ' <span class="cc-selo cc-selo-conexao">Pelo Abanô</span>' : "") + seloEncaixe(a) + (fechado ? "" : seloPrioridade(a)) +
        "<small>" + esc([a.servicos ? a.servicos.nome : "", tutor.nome ? "Tutor: " + tutor.nome : "", a.profissional ? nomeProfissional(a.profissional) : ""].filter(Boolean).join(" · ")) + "</small>" +
        (a.observacoes ? '<small class="agenda-obs">' + esc(a.observacoes) + "</small>" : "") + (a.motivo_cancelamento ? '<small class="agenda-obs">Motivo: ' + esc(a.motivo_cancelamento) + "</small>" : "") + "</div>" +
        '<div class="agenda-acoes">' + (edita("agenda") ? '<label class="so-leitor" for="st-' + esc(a.id) + '">Situação de ' + esc(a.pacientes.nome) + "</label>" +
        '<select id="st-' + esc(a.id) + '" class="selo-select t-' + SELO_STATUS[a.status] + '" data-status="' + esc(a.id) + '" data-antes="' + esc(a.status) + '">' + opcoes(STATUS, a.status) + "</select>"
          : '<span class="cc-selo cc-selo-' + SELO_STATUS[a.status] + '">' + esc(STATUS[a.status]) + "</span>") +
        (vistaAgenda.situacao === "confirmar" && edita("agenda") ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-confirmar="' + esc(a.id) + '">Confirmar</button>' : "") +
        (vem && edita("agenda") && isoDia(a.inicio) === isoDia(new Date()) ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-chegada="' + esc(a.id) + '">Registrar chegada</button>' : "") +
        (zap && vem && edita("agenda") ? '<a class="cc-botao cc-botao-texto cc-botao-pequeno" href="' + esc(zap) + '" target="_blank" rel="noopener">Lembrar no WhatsApp</a>' : "") +
        (!fechado && clinicoEdita() ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-atender="' + esc(a.id) + '">' + icone("prontuario") + (a.status === "em_atendimento" ? "Continuar" : "Atender") + "</button>" : "") +
        (!fechado && edita("agenda") ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-remarcar="' + esc(a.id) + '">Remarcar</button>' : "") +
        (veContas() && contaDaVez(a) ? '<a class="cc-botao cc-botao-texto cc-botao-pequeno" href="#conta/' + esc(contaDaVez(a).id) + '">Conta</a>' : "") +
        '</div><div class="fila-opcoes" hidden></div></li>';
    }).join("") + "</ol>";
  }
  function corpoSemana(lista, de) {
    var hoje = isoDia(new Date());
    return '<div class="agenda-semana">' + [0, 1, 2, 3, 4, 5, 6].map(function (i) {
      var d = somaDias(de, i), chave = isoDia(d);
      var doDia = lista.filter(function (a) { return isoDia(a.inicio) === chave; });
      var ativos = doDia.filter(function (a) { return a.status !== "cancelado"; }).length;
      return '<section class="agenda-col' + (chave === hoje ? " hoje" : "") + '"><button type="button" class="agenda-col-topo" data-dia="' + chave + '">' +
        "<span>" + esc(d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")) + "</span><b>" + d.getDate() + "</b><small>" + (ativos ? ativos + (ativos === 1 ? " horário" : " horários") : "livre") + "</small></button>" +
        (doDia.length ? "<ul>" + doDia.map(function (a) {
          return '<li class="s-' + esc(a.status) + '"><b>' + hora(a.inicio) + "</b> " + esc(a.pacientes.nome) + (a.servicos ? "<small>" + esc(a.servicos.nome) + "</small>" : "") + "</li>";
        }).join("") + "</ul>" : "") + "</section>";
    }).join("") + "</div>";
  }

  // ---------- Recepção e fila de atendimento ----------
  var PRIORIDADES = ["Normal", "Prioridade", "Urgente"], SELO_PRIORIDADE = ["neutro", "atencao", "erro"];
  var MOTIVOS = ["Tutor desmarcou", "Tutor foi embora antes de ser atendido", "Profissional indisponível", "Marcado por engano", "Outro"];
  function minutosDesde(iso) { return iso ? Math.max(0, Math.floor((Date.now() - new Date(iso)) / 60000)) : null; }
  function seloPrioridade(a) { return a.prioridade ? ' <span class="cc-selo cc-selo-' + SELO_PRIORIDADE[a.prioridade] + '">' + PRIORIDADES[a.prioridade] + "</span>" : ""; }
  function seloEncaixe(a) { return a.encaixe ? ' <span class="cc-selo cc-selo-info">Encaixe</span>' : ""; }

  // Cancelar sempre pede o motivo (o banco também exige)
  function pedirMotivo(caixa, a, feito, desistiu) {
    caixa.hidden = false;
    caixa.innerHTML = '<form class="motivo" novalidate><b>Cancelar o horário de ' + esc(a.pacientes.nome) + '?</b><div class="cc-campos-2">' +
      '<div class="cc-campo"><label for="mo-tipo">Motivo</label><select id="mo-tipo">' + MOTIVOS.map(function (m) { return '<option value="' + m + '"' + (a.status === "chegou" && m === MOTIVOS[1] ? " selected" : "") + ">" + m + "</option>"; }).join("") + "</select></div>" +
      '<div class="cc-campo"><label for="mo-det">Detalhe <span class="opcional">(opcional)</span></label><input id="mo-det" maxlength="140"></div></div>' +
      '<div class="mensagem" role="alert"></div><div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Cancelar horário</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button">Deixar como está</button></div></form>';
    var f = caixa.querySelector("form");
    $("mo-tipo").focus();
    f.querySelector("button[type=button]").addEventListener("click", function () { caixa.innerHTML = ""; caixa.hidden = true; desistiu(); });
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var tipo = $("mo-tipo").value, det = $("mo-det").value.trim(), msg = f.querySelector(".mensagem"), b = f.querySelector("button[type=submit]");
      if (tipo === "Outro" && !det) { aviso(msg, "erro", "Escreva o motivo no detalhe."); $("mo-det").focus(); return; }
      ocupado(b, true, "Cancelando…");
      D.editarAgendamento(a.id, { status: "cancelado", motivo_cancelamento: tipo === "Outro" ? det : tipo + (det ? ": " + det : "") }).then(feito)
        .catch(function (e) { ocupado(b, false); aviso(msg, "erro", esc(traduzir(e))); });
    });
  }

  // Atender: continua o prontuário já aberto deste horário ou abre um novo. O banco muda a situação na fila.
  function atender(a, botao, msg) {
    var nome = a.servicos ? a.servicos.nome : "";
    var tipo = /retorno/i.test(nome) ? "retorno" : /vacin/i.test(nome) ? "vacina" : /exame|coleta/i.test(nome) ? "exame" : "consulta";
    ocupado(botao, true, "Abrindo…");
    D.atendimentoDoHorario(a.id).then(function (x) {
      if (!x) return abrirAtendimento(a.pacientes.id, { agendamento: a.id, tipo: tipo });
      var volta = a.status === "chegou" && edita("agenda") ? D.editarAgendamento(a.id, { status: "em_atendimento" }).catch(function () {}) : Promise.resolve();
      return volta.then(function () { location.hash = "atendimento/" + x.id; });
    }).catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
  }

  // Número de quem espera, no menu. Atualiza sozinho: é assim que o veterinário sabe que alguém chegou.
  function contarFila() {
    if (document.hidden || $("painel").hidden || !estado.empresa || !estado.unidade || !ve("agenda")) return;
    var emp = estado.empresa.id, uni = estado.unidade.id;
    D.aguardando(emp, uni, somaDias(dia(new Date()), -1).toISOString()).then(function (l) {
      if (estado.empresa.id !== emp || !estado.unidade || estado.unidade.id !== uni) return;
      var s = document.querySelector('#menu a[data-tela="fila"]'); if (!s) return;
      var c = s.querySelector(".conta"); if (c) c.remove();
      if (l.length) s.insertAdjacentHTML("beforeend", '<span class="conta">' + l.length + '<span class="so-leitor"> aguardando</span></span>');
    }).catch(function () {});
  }
  setInterval(contarFila, 60000);

  var relogioFila = null;
  function telaFila(t) {
    var titulo = ehClinica() ? "Fila de atendimento" : "Fila";
    if (!estado.unidade) { falhou(t, titulo, { message: "Nenhuma unidade ativa." }); return; }
    clearInterval(relogioFila);
    var lista = [], vez = 0, pode = edita("agenda"), profs = profissionaisAtivos();
    var varias = estado.unidades.filter(function (u) { return u.ativa; }).length > 1;
    t.innerHTML = cabeca(estado.empresa.nome + (varias ? " · " + estado.unidade.nome : ""), titulo,
      pode ? '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" id="novo-encaixe" aria-expanded="false" aria-controls="caixa-encaixe">' + icone("mais") + "Encaixe</button>" : "") +
      '<div class="cc-cartao" id="caixa-encaixe" hidden></div><div class="mensagem" id="fi-msg" role="alert"></div><div id="fi-lista"><p class="carregando" role="status">Carregando…</p></div>';

    function naTela() { return !!$("fi-lista") && t.contains($("fi-lista")); }
    function por(id) { return lista.filter(function (a) { return a.id === id; })[0]; }
    function carregar(quieto) {
      var minha = ++vez, hoje = dia(new Date()), emp = estado.empresa.id;
      // Desde ontem, para não perder quem chegou antes da meia-noite
      return D.agenda(emp, estado.unidade.id, somaDias(hoje, -1).toISOString(), somaDias(hoje, 1).toISOString()).then(function (l) {
        if (minha !== vez || !naTela()) return;
        lista = l.filter(function (a) { var c = a.status === "concluido" && contaDaVez(a); return new Date(a.inicio) >= hoje || (c && c.status === "aberta") || ["chegou", "em_atendimento"].indexOf(a.status) > -1; });
        desenhar();
      }).catch(function (e) {
        if (minha !== vez || !naTela()) return;
        if (quieto) aviso($("fi-msg"), "atencao", "Não consegui atualizar a fila agora. Vou tentar de novo em instantes.");
        else $("fi-lista").innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>";
      });
    }
    function mudar(a, d, botao) {
      ocupado(botao, true, "…");
      return D.editarAgendamento(a.id, d).then(function () { aviso($("fi-msg"), "", ""); contarFila(); return carregar(); })
        .catch(function (e) { ocupado(botao, false); aviso($("fi-msg"), "erro", esc(traduzir(e))); $("fi-msg").scrollIntoView({ block: "nearest" }); });
    }

    function linha(a) {
      var tutor = a.pacientes.clientes || {}, st = a.status, min, tempo, acoes = "", alvo = esc(a.id);
      var botao = function (acao, texto, tipo) { return '<button class="cc-botao cc-botao-' + (tipo || "secundario") + ' cc-botao-pequeno" type="button" data-fila="' + acao + '" data-id="' + alvo + '">' + texto + "</button>"; };
      if (st === "chegou") {
        min = minutosDesde(a.chegada_em);
        tempo = "<b" + (min >= 60 ? ' class="muito"' : min >= 30 ? ' class="medio"' : "") + ">" + (min == null ? "—" : min ? duracaoTexto(min) : "Agora") + "</b><small>" + (a.chegada_em ? "desde " + hora(a.chegada_em) : "sem hora") + "</small>";
        acoes = (clinicoEdita() ? '<label class="so-leitor" for="pr-' + alvo + '">Prioridade de ' + esc(a.pacientes.nome) + '</label><select id="pr-' + alvo + '" class="selo-select t-' + SELO_PRIORIDADE[a.prioridade || 0] + '" data-prioridade="' + alvo + '">' +
          PRIORIDADES.map(function (p, i) { return '<option value="' + i + '"' + (i === (a.prioridade || 0) ? " selected" : "") + ">" + p + "</option>"; }).join("") + "</select>" + botao("atender", "Atender", "principal")
          : !ehClinica() && pode ? botao("em_atendimento", "Iniciar", "principal") : "");
      } else if (st === "em_atendimento") {
        min = minutosDesde(a.atendimento_em);
        tempo = "<b>" + (min == null ? "—" : min ? duracaoTexto(min) : "Agora") + "</b><small>" + (a.atendimento_em ? "desde " + hora(a.atendimento_em) : "sem hora") + "</small>";
        acoes = clinicoEdita() ? botao("atender", "Continuar") : !ehClinica() && pode ? botao("concluido", "Concluir", "principal") : "";
      } else if (st === "agendado" || st === "confirmado") {
        min = minutosDesde(a.inicio);
        tempo = "<b>" + hora(a.inicio) + "</b><small" + (min >= 10 ? ' class="medio">' + duracaoTexto(min) + " de atraso" : ">" + STATUS[st].toLowerCase()) + "</small>";
        acoes = pode ? botao("chegou", "Registrar chegada") : "";
      } else {
        tempo = "<b>" + hora(a.inicio) + "</b>";
        acoes = '<span class="cc-selo cc-selo-' + SELO_STATUS[st] + '">' + esc(STATUS[st]) + "</span>";
      }
      var conta = veContas() && contaDaVez(a);
      if (conta && st === "concluido") acoes = conta.status === "paga" ? '<a class="cc-link" href="#conta/' + esc(conta.id) + '">' + dinheiro(conta.total) + "</a>" + seloConta(conta)
        : '<a class="cc-botao cc-botao-principal cc-botao-pequeno" href="#conta/' + esc(conta.id) + '">' + (conta.status === "aberta" ? "Fechar conta" : "Receber " + dinheiro(falta(conta))) + "</a>";
      else if (conta) acoes += '<a class="cc-botao cc-botao-texto cc-botao-pequeno" href="#conta/' + esc(conta.id) + '">Conta</a>';
      if (pode && ["concluido", "cancelado", "faltou"].indexOf(st) < 0) acoes += '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-opcoes="' + alvo + '" aria-expanded="false" aria-label="Opções de ' + esc(a.pacientes.nome) + '">Opções</button>';
      var naFila = st === "chegou" || st === "em_atendimento";
      return '<li class="fila-item" data-li="' + alvo + '"><div class="fila-tempo">' + tempo + '</div><div class="agenda-info">' +
        (ve("cadastros") ? '<a class="cc-link" href="#paciente/' + esc(a.pacientes.id) + '"><b>' + esc(a.pacientes.nome) + "</b></a>" : "<b>" + esc(a.pacientes.nome) + "</b>") +
        (st === "chegou" && clinicoEdita() ? "" : naFila ? seloPrioridade(a) : "") + seloEncaixe(a) +
        "<small>" + esc([naFila && !a.encaixe ? "Horário " + hora(a.inicio) : "", a.servicos ? a.servicos.nome : "", tutor.nome ? "Tutor: " + tutor.nome : "", nomeProfissional(a.profissional) || (naFila ? "Sem profissional definido" : "")].filter(Boolean).join(" · ")) + "</small>" + (["concluido", "cancelado", "faltou"].indexOf(st) < 0 ? avisoSaude(a) : "") +
        (a.observacoes ? '<small class="agenda-obs">' + esc(a.observacoes) + "</small>" : "") + (a.motivo_cancelamento ? '<small class="agenda-obs">Motivo: ' + esc(a.motivo_cancelamento) + "</small>" : "") + "</div>" +
        '<div class="agenda-acoes">' + acoes + '</div><div class="fila-opcoes" hidden></div></li>';
    }
    function desenhar() {
      var de = function () { var s = [].slice.call(arguments); return lista.filter(function (a) { return s.indexOf(a.status) > -1; }); };
      var espera = de("chegou").sort(function (x, y) { return (y.prioridade || 0) - (x.prioridade || 0) || new Date(x.inicio) - new Date(y.inicio); });
      var dentro = de("em_atendimento"), vem = de("agendado", "confirmado"), fim = de("concluido", "cancelado", "faltou");
      var cobrar = fim.filter(function (a) { var c = veContas() && contaDaVez(a); return a.status === "concluido" && c && c.status !== "paga"; });
      fim = fim.filter(function (a) { return cobrar.indexOf(a) < 0; });
      var bloco = function (tit, l, vazio, sub) {
        return '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>' + tit + '</h2><span class="cc-selo cc-selo-' + (l.length ? "info" : "neutro") + '">' + l.length + "</span></div>" +
          (l.length ? (sub ? '<p class="apoio fila-sub">' + sub + "</p>" : "") + '<ul class="fila">' + l.map(linha).join("") + "</ul>" : '<p class="apoio">' + vazio + "</p>") + "</section>";
      };
      var aberto = t.querySelector("details.fila-fim") && t.querySelector("details.fila-fim").open;
      $("fi-lista").innerHTML = bloco("Aguardando", espera, "Ninguém esperando agora.", espera.length > 1 ? "Primeiro quem tem prioridade, depois pela hora marcada." : "") +
        bloco("Em atendimento", dentro, "Ninguém em atendimento agora.") +
        (cobrar.length ? bloco("Para receber", cobrar, "") : "") +
        bloco("Ainda vão chegar hoje", vem, "Nenhum horário pela frente hoje." + (pode ? ' <a class="cc-link" href="#agenda">Marcar na agenda</a>' : "")) +
        (fim.length ? '<details class="cc-cartao fila-fim"' + (aberto ? " open" : "") + "><summary>Encerrados hoje <span class=\"cc-selo cc-selo-neutro\">" + fim.length + '</span></summary><ul class="fila">' + fim.map(linha).join("") + "</ul></details>" : "");
    }

    function abrirOpcoes(b) {
      var a = por(b.dataset.opcoes), caixa = b.closest("li").querySelector(".fila-opcoes"), abrir = caixa.hidden;
      t.querySelectorAll(".fila-opcoes").forEach(function (c) { c.hidden = true; c.innerHTML = ""; });
      t.querySelectorAll("[data-opcoes]").forEach(function (x) { x.setAttribute("aria-expanded", "false"); });
      if (!abrir) return;
      b.setAttribute("aria-expanded", "true"); caixa.hidden = false;
      var op = function (acao, texto) { return '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-fila="' + acao + '" data-id="' + esc(a.id) + '">' + texto + "</button>"; };
      var st = a.status, mao = ehClinica() && !clinicoEdita();
      caixa.innerHTML = '<form novalidate><div class="cc-campos-2"><div class="cc-campo"><label for="op-prof">Profissional</label><select id="op-prof"><option value="">Sem profissional</option>' +
        profs.map(function (q) { return '<option value="' + esc(q.usuario) + '"' + (q.usuario === a.profissional ? " selected" : "") + ">" + esc(q.nome) + "</option>"; }).join("") + "</select></div>" +
        '<div class="cc-campo"><label for="op-obs">Recado para a equipe</label><input id="op-obs" maxlength="500" placeholder="Ex.: avisou que atrasa 15 min" value="' + esc(a.observacoes || "") + '"></div></div>' +
        '<div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Salvar</button>' +
        (st === "chegou" ? (mao ? op("em_atendimento", "Marcar em atendimento") : "") + (a.encaixe ? "" : op("agendado", "Desfazer a chegada")) + op("cancelar", "Foi embora")
          : st === "em_atendimento" ? op("chegou", "Voltar para a fila") + (ehClinica() ? op("concluido", "Concluir") : "")
          : op("faltou", "Não veio") + op("cancelar", "Cancelar horário")) + "</div></form>";
      caixa.querySelector("form").addEventListener("submit", function (ev) {
        ev.preventDefault();
        mudar(a, { profissional: $("op-prof").value || null, observacoes: $("op-obs").value.trim() || null }, ev.target.querySelector("button[type=submit]"));
      });
      $("op-prof").focus();
    }
    $("fi-lista").addEventListener("click", function (ev) {
      var o = ev.target.closest("[data-opcoes]"), b = ev.target.closest("[data-fila]");
      if (o) return abrirOpcoes(o);
      if (!b) return;
      var a = por(b.dataset.id), acao = b.dataset.fila;
      if (acao === "atender") return atender(a, b, $("fi-msg"));
      if (acao === "cancelar") return pedirMotivo(b.closest(".fila-opcoes"), a, function () { contarFila(); return carregar(); }, function () { var x = t.querySelector('[data-opcoes="' + a.id + '"]'); x.setAttribute("aria-expanded", "false"); x.focus(); });
      mudar(a, { status: acao }, b);
    });
    $("fi-lista").addEventListener("change", function (ev) {
      var s = ev.target.closest("[data-prioridade]"); if (!s) return;
      s.disabled = true;
      D.priorizar(s.dataset.prioridade, Number(s.value)).then(function () { return carregar(); })
        .catch(function (e) { aviso($("fi-msg"), "erro", esc(traduzir(e))); carregar(); });
    });

    // Encaixe: chegou sem horário
    function abrirEncaixe() {
      var caixa = $("caixa-encaixe"), fechar = function () { caixa.hidden = true; caixa.innerHTML = ""; $("novo-encaixe").setAttribute("aria-expanded", "false"); };
      if (!caixa.hidden) return fechar();
      caixa.hidden = false; $("novo-encaixe").setAttribute("aria-expanded", "true");
      caixa.innerHTML = '<p class="carregando" role="status">Carregando…</p>';
      Promise.all([D.pacientes(estado.empresa.id), D.servicos(estado.empresa.id)]).then(function (r) {
        if (caixa.hidden) return;
        var pac = r[0].filter(function (p) { return !p.obito_em; }), serv = r[1].filter(function (s) { return s.ativo && (!s.unidade || s.unidade === estado.unidade.id); });
        var rapido = edita("cadastros"), novo = !pac.length && rapido;
        caixa.innerHTML = '<div class="cc-cartao-topo"><h2>Encaixe: chegou sem horário</h2></div>' +
          (rapido ? '<div class="segmento" role="group" aria-label="Cadastro"><button type="button" data-enc="tem" aria-pressed="' + !novo + '">Já tem cadastro</button><button type="button" data-enc="novo" aria-pressed="' + novo + '">Cadastro rápido</button></div>' : "") +
          '<form id="form-encaixe" class="cc-campos" novalidate><div id="en-tem"' + (novo ? " hidden" : "") + '><div class="cc-campo"><label for="en-busca">Paciente</label><input id="en-busca" type="search" autocomplete="off" placeholder="Nome do animal, do tutor ou telefone">' +
          '<select id="en-paciente" size="4" aria-label="Escolha o paciente"></select></div><p class="apoio" id="en-dica" role="status"></p></div>' +
          '<div id="en-novo" class="cc-campos"' + (novo ? "" : " hidden") + '><div class="cc-campos-2"><div class="cc-campo"><label for="en-tutor">Nome do tutor</label><input id="en-tutor" maxlength="120" autocomplete="off"></div>' +
          '<div class="cc-campo"><label for="en-zap">WhatsApp <span class="opcional">(opcional)</span></label><input id="en-zap" inputmode="tel" autocomplete="off" placeholder="(13) 99999-0000"></div>' +
          '<div class="cc-campo"><label for="en-pet">Nome do animal</label><input id="en-pet" maxlength="40" autocomplete="off"></div><div class="cc-campo"><label for="en-especie">Espécie</label><select id="en-especie">' + opcoes(ESPECIES, "cachorro") + "</select></div></div>" +
          '<p class="apoio">O resto do cadastro pode ser completado depois.</p></div>' +
          '<div class="cc-campos-2"><div class="cc-campo"><label for="en-servico">Serviço <span class="opcional">(opcional)</span></label><select id="en-servico"><option value="">Sem serviço</option>' + serv.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.nome) + "</option>"; }).join("") + "</select></div>" +
          '<div class="cc-campo"><label for="en-prof">Profissional <span class="opcional">(opcional)</span></label><select id="en-prof"><option value="">Quem puder atender</option>' + profs.map(function (q) { return '<option value="' + esc(q.usuario) + '">' + esc(q.nome) + "</option>"; }).join("") + "</select></div></div>" +
          '<div class="cc-campo"><label for="en-obs">Motivo da vinda <span class="opcional">(opcional)</span></label><input id="en-obs" maxlength="500" placeholder="Ex.: vomitando desde ontem"></div>' +
          '<div class="mensagem" id="en-msg" role="alert"></div><div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Colocar na fila</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="en-fechar">Fechar</button></div></form>';
        var sel = $("en-paciente"), chaves = pac.map(chavePaciente);
        var filtrarPac = function () {
          var q = $("en-busca").value, antes = sel.value;
          sel.innerHTML = pac.filter(function (p, i) { return casa(chaves[i], q); }).map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.nome + " · " + ((p.clientes || {}).nome || "")) + "</option>"; }).join("");
          sel.value = antes;
          if (q && sel.selectedIndex < 0 && sel.options.length) sel.selectedIndex = 0;
          dica();
        };
        var dica = function () {
          var h = lista.filter(function (a) { return a.paciente === sel.value && ["agendado", "confirmado"].indexOf(a.status) > -1; })[0];
          $("en-dica").innerHTML = !sel.options.length ? "Ninguém encontrado." + (rapido ? " Use <b>Cadastro rápido</b>." : "") : h ? "<b>" + esc(h.pacientes.nome) + "</b> já tem horário hoje às " + hora(h.inicio) + ". Se veio para ele, use <b>Registrar chegada</b> na lista." : "";
        };
        filtrarPac();
        $("en-busca").addEventListener("input", filtrarPac); sel.addEventListener("change", dica);
        caixa.querySelectorAll("[data-enc]").forEach(function (b) {
          b.addEventListener("click", function () {
            novo = b.dataset.enc === "novo";
            caixa.querySelectorAll("[data-enc]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
            $("en-tem").hidden = novo; $("en-novo").hidden = !novo; $(novo ? "en-tutor" : "en-busca").focus();
          });
        });
        $("en-fechar").addEventListener("click", function () { fechar(); $("novo-encaixe").focus(); });
        $("form-encaixe").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var msg = $("en-msg"), b = ev.target.querySelector("button[type=submit]"), z = soDigitos($("en-zap").value);
          caixa.querySelectorAll(".com-erro").forEach(function (c) { c.classList.remove("com-erro"); });
          var erroCampo = function (id, texto) { $(id).parentNode.classList.add("com-erro"); aviso(msg, "erro", texto); $(id).focus(); };
          if (!novo && !sel.value) return erroCampo("en-busca", "Escolha o paciente na lista.");
          if (novo && !$("en-tutor").value.trim()) return erroCampo("en-tutor", "Preencha o nome do tutor.");
          if (novo && z && (z.length < 10 || z.length > 11)) return erroCampo("en-zap", "Confira o WhatsApp: DDD e número.");
          if (novo && !$("en-pet").value.trim()) return erroCampo("en-pet", "Preencha o nome do animal.");
          if (novo) conferirTutor({ nome: $("en-tutor").value.trim(), whatsapp: z ? "55" + z : null }, msg, b, enviar, function (c) {
            caixa.querySelector('[data-enc="tem"]').click(); $("en-busca").value = c.nome; filtrarPac();
            if (!sel.options.length) aviso(msg, "info", esc(c.nome) + ' ainda não tem animal cadastrado. <a class="cc-link" href="#cliente/' + esc(c.id) + '">Cadastrar o animal</a>');
          });
          else enviar();
          function enviar() { if (!b.disabled) ocupado(b, true, "Colocando na fila…");
          return D.registrarEncaixe(estado.empresa.id, estado.unidade.id, { paciente: novo ? null : sel.value,
            novo: novo ? { tutor: $("en-tutor").value.trim(), whatsapp: z ? "55" + z : null, pet: $("en-pet").value.trim(), especie: $("en-especie").value } : null,
            servico: $("en-servico").value || null, profissional: $("en-prof").value || null, observacoes: $("en-obs").value.trim() || null })
            .then(function () { fechar(); aviso($("fi-msg"), "", ""); contarFila(); return carregar(); })
            .catch(function (e) { ocupado(b, false); aviso(msg, "erro", esc(traduzir(e))); }); }
        });
        $(novo ? "en-tutor" : "en-busca").focus();
      }).catch(function (e) { caixa.innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; });
    }
    if (pode) $("novo-encaixe").addEventListener("click", abrirEncaixe);
    abrirPedido();

    carregar();
    // Atualiza sozinha, menos quando alguém está mexendo numa linha
    relogioFila = setInterval(function () {
      if (!naTela()) { clearInterval(relogioFila); return; }
      if (document.hidden || t.querySelector(".fila-opcoes:not([hidden])") || $("fi-lista").contains(document.activeElement) || $("fi-lista").querySelector("button:disabled")) return;
      carregar(true);
    }, 30000);
  }

  // ---------- Conta do atendimento e financeiro ----------
  var FORMAS = { pix: "Pix", dinheiro: "Dinheiro", cartao_debito: "Cartão de débito", cartao_credito: "Cartão de crédito", transferencia: "Transferência", boleto: "Boleto", convenio: "Convênio ou plano", outro: "Outra forma" };
  var CATEG_DESPESA = { aluguel: "Aluguel", salarios: "Salários e encargos", fornecedores: "Fornecedores", laboratorios: "Laboratórios", medicamentos: "Medicamentos", materiais: "Materiais", consumo: "Água, luz e internet", terceirizados: "Serviços terceirizados", impostos: "Impostos", outras: "Outras despesas" };
  var STATUS_CONTA = { aberta: ["Aberta", "info"], a_receber: ["A receber", "atencao"], parcial: ["Paga em parte", "atencao"], paga: ["Paga", "sucesso"], cancelada: ["Cancelada", "neutro"] };
  function recebe() { return !travada() && PERM.acao(meuAcesso(), "receber"); }
  function veContas() { return PERM.acao(meuAcesso(), "receber") || ve("financeiro"); }
  function lancaConta() { return recebe() || edita("financeiro") || clinicoEdita() || edita("agenda"); }
  function contaDaVez(a) { return (a.cobrancas || []).filter(function (c) { return c.status !== "cancelada"; })[0] || null; }
  function seloConta(c) { var s = STATUS_CONTA[c.status]; return '<span class="cc-selo cc-selo-' + s[1] + '">' + s[0] + "</span>"; }
  function falta(c) { return Math.max(0, Math.round((c.total - c.pago) * 100) / 100); }
  function nomeConta(c) { return (c.pacientes ? c.pacientes.nome + " · " : "") + (c.clientes ? c.clientes.nome : ""); }
  function vencida(d) { return !!d && d < hojeIso(); }
  // "1.234,56", "120,5" e "120.50" viram número; vazio vira null; texto errado vira NaN
  function lerValor(txt) {
    var s = String(txt || "").replace(/R\$|\s/g, "");
    if (!s) return null;
    if (s.indexOf(",") > -1) s = s.replace(/\./g, "").replace(",", "."); else if (!/^\d+\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "");
    return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
  }
  function valorCampo(v) { return v == null ? "" : Number(v).toFixed(2).replace(".", ","); }

  // Pergunta o motivo na própria linha, sem janela por cima
  function perguntar(caixa, titulo, motivos, textoBotao, fazer, desistiu) {
    caixa.hidden = false;
    caixa.innerHTML = '<form class="motivo" novalidate><b>' + titulo + '</b><div class="cc-campos-2"><div class="cc-campo"><label for="pm-tipo">Motivo</label><select id="pm-tipo">' +
      motivos.concat(["Outro"]).map(function (m) { return "<option>" + esc(m) + "</option>"; }).join("") + '</select></div><div class="cc-campo"><label for="pm-det">Detalhe <span class="opcional">(opcional)</span></label><input id="pm-det" maxlength="140"></div></div>' +
      '<div class="mensagem" role="alert"></div><div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">' + textoBotao + '</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button">Deixar como está</button></div></form>';
    var f = caixa.querySelector("form");
    $("pm-tipo").focus();
    f.querySelector("button[type=button]").addEventListener("click", function () { caixa.innerHTML = ""; caixa.hidden = true; if (desistiu) desistiu(); });
    f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var tipo = $("pm-tipo").value, det = $("pm-det").value.trim(), msg = f.querySelector(".mensagem"), b = f.querySelector("button[type=submit]");
      if (tipo === "Outro" && !det) { aviso(msg, "erro", "Escreva o motivo no detalhe."); $("pm-det").focus(); return; }
      ocupado(b, true, "…");
      fazer(tipo === "Outro" ? det : tipo + (det ? ": " + det : "")).catch(function (e) { ocupado(b, false); aviso(msg, "erro", esc(traduzir(e))); });
    });
  }

  // Itens da conta: usado na tela da conta e dentro do prontuário
  function desenharItens(alvo, c, recarregar) {
    var mexe = c.status === "aberta" && lancaConta(), ativos = c.conta_itens.filter(function (i) { return !i.retirado_em; }), fora = c.conta_itens.filter(function (i) { return i.retirado_em; });
    var origem = { horario: "Do horário", vacina: "Vacina aplicada", exame: "Exame pedido", manual: "" };
    var qtd = function (n) { return String(Number(n)).replace(".", ","); };
    alvo.innerHTML = (ativos.length ? '<ul class="linhas">' + ativos.map(function (i) {
      var semPreco = i.preco == null, tira = mexe && (recebe() || (i.origem === "manual" && i.criado_por === estado.eu.id));
      return '<li><div class="linha-info"><b>' + esc(i.descricao) + "</b><small>" + esc([Number(i.quantidade) !== 1 ? qtd(i.quantidade) + " × " + (semPreco ? "sem valor" : dinheiro(i.preco)) : "", i.produto ? "Do estoque" : origem[i.origem], nomeProfissional(i.criado_por)].filter(Boolean).join(" · ")) + "</small></div>" +
        (semPreco ? '<span class="cc-selo cc-selo-atencao">Sem preço</span>' : '<b class="valor">' + dinheiro(i.quantidade * i.preco) + "</b>") +
        (mexe ? '<div class="linha-acoes">' + (semPreco || PERM.acao(meuAcesso(), "desconto") || recebe() ? '<button class="cc-botao cc-botao-' + (semPreco ? "secundario" : "texto") + ' cc-botao-pequeno" type="button" data-preco="' + esc(i.id) + '" aria-label="' + (semPreco ? "Definir" : "Mudar") + " o valor de " + esc(i.descricao) + '">' + (semPreco ? "Definir valor" : "Mudar valor") + "</button>" : "") +
          (tira ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-retirar="' + esc(i.id) + '" aria-label="Retirar ' + esc(i.descricao) + '">Retirar</button>' : "") + "</div>" : "") +
        '<div class="fila-opcoes" hidden></div></li>';
    }).join("") + "</ul>" : '<p class="apoio">Nenhum item lançado ainda.</p>' + (mexe ? '<div class="rapidos" data-rapidos></div>' : "")) +
      (fora.length ? '<details class="retirados"><summary>' + (fora.length === 1 ? "1 item retirado" : fora.length + " itens retirados") + '</summary><ul class="linhas">' + fora.map(function (i) {
        return '<li><div class="linha-info"><s>' + esc(i.descricao) + "</s><small>" + esc(i.motivo_retirada + " · " + (nomeProfissional(i.retirado_por) || "Sistema") + ", " + dataHora(i.retirado_em)) + "</small></div>" + (i.preco == null ? "" : '<s class="valor">' + dinheiro(i.quantidade * i.preco) + "</s>") + "</li>";
      }).join("") + "</ul></details>" : "") +
      (mexe ? '<div class="novo-item"><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-novo-item aria-expanded="false">' + icone("mais") + 'Item</button><div class="fila-opcoes" data-caixa-item hidden></div></div>' : "");
    if (!mexe) return;
    var rap = alvo.querySelector("[data-rapidos]");
    if (rap) D.servicos(estado.empresa.id).then(function (l) {
      l = l.filter(function (s) { return s.ativo && (!s.unidade || s.unidade === c.unidade); }).slice(0, 6);
      rap.innerHTML = l.map(function (s) { return '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-rapido="' + esc(s.id) + '">' + icone("mais") + esc(s.nome) + (s.preco == null ? "" : " · " + dinheiro(s.preco)) + "</button>"; }).join("");
      rap.addEventListener("click", function (ev) {
        var b = ev.target.closest("[data-rapido]"), s = b && l.filter(function (x) { return x.id === b.dataset.rapido; })[0]; if (!s) return;
        rap.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
        D.lancarItem(c.id, { servico: s.id, descricao: null, quantidade: 1, preco: s.preco }).then(recarregar).catch(function (e) { rap.innerHTML = '<div class="mensagem" role="alert"></div>'; aviso(rap.firstChild, "erro", esc(traduzir(e))); });
      });
    }).catch(function () {});
    var item = function (id) { return c.conta_itens.filter(function (i) { return i.id === id; })[0]; };
    var abrir = function (b) { alvo.querySelectorAll(".fila-opcoes").forEach(function (x) { x.hidden = true; x.innerHTML = ""; }); return b.closest("li").querySelector(".fila-opcoes"); };
    alvo.querySelectorAll("[data-preco]").forEach(function (b) {
      b.addEventListener("click", function () {
        var i = item(b.dataset.preco), caixa = abrir(b); caixa.hidden = false;
        caixa.innerHTML = '<form novalidate><div class="form-linha"><div class="cc-campo curto"><label for="it-valor">Valor' + (Number(i.quantidade) !== 1 ? " de cada um" : "") + '</label><input id="it-valor" inputmode="decimal" placeholder="0,00" value="' + valorCampo(i.preco) + '"></div><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Salvar</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button">Fechar</button></div><p class="apoio">Para não cobrar, use 0.</p><div class="mensagem" role="alert"></div></form>';
        $("it-valor").focus(); $("it-valor").select();
        caixa.querySelector("button[type=button]").addEventListener("click", function () { caixa.hidden = true; caixa.innerHTML = ""; b.focus(); });
        caixa.querySelector("form").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var v = lerValor($("it-valor").value), msg = caixa.querySelector(".mensagem"), s = caixa.querySelector("button[type=submit]");
          if (v == null || isNaN(v)) { aviso(msg, "erro", "Confira o valor. Exemplo: 120,00"); $("it-valor").focus(); return; }
          ocupado(s, true); D.mudarPrecoItem(i.id, v).then(recarregar).catch(function (e) { ocupado(s, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      });
    });
    alvo.querySelectorAll("[data-retirar]").forEach(function (b) {
      b.addEventListener("click", function () {
        var i = item(b.dataset.retirar);
        perguntar(abrir(b), "Retirar " + esc(i.descricao) + " da conta?", ["Lançado por engano", "Não foi realizado", "Cortesia"], "Retirar", function (m) { return D.retirarItem(i.id, m).then(recarregar); }, function () { b.focus(); });
      });
    });
    var bn = alvo.querySelector("[data-novo-item]"), cx = alvo.querySelector("[data-caixa-item]");
    bn.addEventListener("click", function () {
      if (!cx.hidden) { cx.hidden = true; cx.innerHTML = ""; bn.setAttribute("aria-expanded", "false"); return; }
      cx.hidden = false; bn.setAttribute("aria-expanded", "true"); cx.innerHTML = '<p class="carregando" role="status">Carregando…</p>';
      Promise.all([D.servicos(estado.empresa.id), produtosAtivos(c.unidade)]).then(function (r) {
        var l = r[0].filter(function (s) { return s.ativo && (!s.unidade || s.unidade === c.unidade); }), prods = r[1];
        var grupo = function (nome, h) { return !h ? "" : prods.length ? '<optgroup label="' + nome + '">' + h + "</optgroup>" : h; };
        cx.innerHTML = '<form novalidate><div class="cc-campos-2"><div class="cc-campo"><label for="ni-serv">O que cobrar</label><select id="ni-serv">' + grupo("Serviços", l.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.nome + " · " + (s.preco == null ? "sem preço" : dinheiro(s.preco))) + "</option>"; }).join("")) +
          grupo("Produtos do estoque", prods.map(function (s) { return '<option value="p:' + esc(s.id) + '">' + esc(s.nome + " · " + (s.preco_venda == null ? "sem preço" : dinheiro(s.preco_venda)) + " · " + temTxt(s)) + "</option>"; }).join("")) + '<option value="">Outro item…</option></select></div>' +
          '<div class="cc-campo" id="ni-desc-caixa"><label for="ni-desc">Descrição</label><input id="ni-desc" maxlength="160" placeholder="Ex.: Colar elizabetano"></div></div>' +
          '<div class="form-linha"><div class="cc-campo curto"><label for="ni-qtd">Quantidade</label><input id="ni-qtd" inputmode="decimal" value="1"></div><div class="cc-campo curto"><label for="ni-valor">Valor de cada um</label><input id="ni-valor" inputmode="decimal" placeholder="0,00"></div>' +
          '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Lançar</button></div><p class="apoio" id="ni-dica" role="status" hidden></p><div class="mensagem" role="alert"></div></form>';
        var doEstoque = function () { return prods.filter(function (x) { return "p:" + x.id === $("ni-serv").value; })[0]; };
        var dica = function () { var d = avisoSaldo(doEstoque(), lerValor($("ni-qtd").value)); $("ni-dica").hidden = !d; $("ni-dica").innerHTML = d; };
        var muda = function () { var s = l.filter(function (x) { return x.id === $("ni-serv").value; })[0], pr = doEstoque(); $("ni-desc-caixa").hidden = !!(s || pr); $("ni-valor").value = valorCampo(s ? s.preco : pr ? pr.preco_venda : null); dica(); };
        muda(); $("ni-serv").addEventListener("change", muda); $("ni-qtd").addEventListener("input", dica); $("ni-serv").focus();
        cx.querySelector("form").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var v = lerValor($("ni-valor").value), q = lerValor($("ni-qtd").value), msg = cx.querySelector(".mensagem"), s = cx.querySelector("button[type=submit]"), serv = $("ni-serv").value || null, desc = $("ni-desc").value.trim();
          if (!serv && !desc) { aviso(msg, "erro", "Escreva o que está sendo cobrado."); $("ni-desc").focus(); return; }
          if (!q) { aviso(msg, "erro", "Confira a quantidade."); $("ni-qtd").focus(); return; }
          if (v != null && isNaN(v)) { aviso(msg, "erro", "Confira o valor. Exemplo: 120,00"); $("ni-valor").focus(); return; }
          ocupado(s, true, "Lançando…"); (doEstoque() ? D.lancarProduto(c.id, { produto: doEstoque().id, quantidade: q, preco: v }) : D.lancarItem(c.id, { servico: serv, descricao: serv ? null : desc, quantidade: q, preco: v })).then(recarregar).catch(function (e) { ocupado(s, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      }).catch(function (e) { cx.innerHTML = '<div class="mensagem"></div>'; aviso(cx.firstChild, "erro", esc(traduzir(e))); });
    });
  }
  function somaHtml(c) {
    var l = function (rot, v, cl) { return '<div class="' + (cl || "") + '"><dt>' + rot + "</dt><dd>" + v + "</dd></div>"; };
    var d = Number(c.desconto), p = Number(c.pago);
    return '<dl class="soma">' + (d ? l("Soma dos itens", dinheiro(c.subtotal)) + l("Desconto" + (c.motivo_desconto ? " <small>" + esc(c.motivo_desconto) + "</small>" : ""), "− " + dinheiro(d)) : "") + l("Total", dinheiro(c.total), "total") +
      (p ? l("Pago", dinheiro(p)) + (falta(c) ? l("Falta", dinheiro(falta(c)), "falta") : "") : "") + "</dl>";
  }

  // Cartão da conta dentro do atendimento: quem atende lança, a recepção cobra
  function contaNoAtendimento(a) {
    var alvo = $("at-conta"); if (!alvo) return;
    D.contaDe("atendimento", a.id).then(function (c) {
      if (!alvo.isConnected) return;
      if (!c) { alvo.innerHTML = a.tipo === "adendo" || a.cancelado_em ? "" : '<div class="cc-cartao-topo"><h2>Conta</h2></div><p class="apoio">A conta deste atendimento já foi fechada ou ainda não existe.</p>'; alvo.hidden = !alvo.innerHTML; return; }
      alvo.innerHTML = '<div class="cc-cartao-topo"><h2>Conta</h2>' + (veContas() ? '<a class="cc-link" href="#conta/' + esc(c.id) + '">Abrir a conta</a>' : seloConta(c)) + '</div><div></div>' + somaHtml(c);
      desenharItens(alvo.children[1], c, function () { contaNoAtendimento(a); });
    }).catch(function () { if (alvo.isConnected) alvo.hidden = true; });
  }

  // Tela: Contas
  var ABAS_CONTA = { abertas: "Abertas", receber: "A receber", pagas: "Pagas", canceladas: "Canceladas" };
  function linhaConta(c) {
    var f = falta(c), pend = c.status === "a_receber" || c.status === "parcial";
    return '<li data-busca="' + esc(nomeConta(c).toLowerCase()) + '"><a class="linha-link" href="#conta/' + esc(c.id) + '"><span class="linha-info"><b>' + esc(nomeConta(c)) + "</b><small>" +
      esc(c.status === "cancelada" ? (c.motivo_cancelamento || "") + " · " + data(c.cancelada_em) : pend && c.vencimento ? (vencida(c.vencimento) ? "Venceu em " : "Vence em ") + data(c.vencimento) : data(c.fechada_em || c.criado_em)) + "</small></span>" +
      (c.sem_preco ? '<span class="cc-selo cc-selo-atencao">Item sem preço</span>' : pend && vencida(c.vencimento) ? '<span class="cc-selo cc-selo-erro">Vencida</span>' : c.status === "parcial" ? seloConta(c) : "") +
      '<b class="valor">' + dinheiro(pend ? f : c.total) + "</b>" + icone("seta-dir") + "</a></li>";
  }
  function telaContas(t, aba) {
    if (!veContas()) { semAcesso(t, "Contas"); return; }
    if (!estado.unidade) { falhou(t, "Contas", { message: "Nenhuma unidade ativa." }); return; }
    if (!ABAS_CONTA[aba]) aba = "abertas";
    t.innerHTML = cabeca(estado.empresa.nome, "Contas", recebe() ? '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" id="nova-conta" aria-expanded="false" aria-controls="caixa-conta">' + icone("mais") + "Conta avulsa</button>" : "") +
      '<div class="cc-cartao" id="caixa-conta" hidden></div><nav class="segmento rolavel" aria-label="Situação das contas">' + Object.keys(ABAS_CONTA).map(function (k) { return '<a href="#contas/' + k + '"' + (k === aba ? ' aria-current="true"' : "") + ">" + ABAS_CONTA[k] + "</a>"; }).join("") + "</nav>" +
      '<div id="co-lista"><p class="carregando" role="status">Carregando…</p></div>';
    D.contas(estado.empresa.id, estado.unidade.id, aba).then(function (l) {
      if (!$("co-lista")) return;
      var soma = l.reduce(function (s, c) { return s + falta(c); }, 0);
      var vazio = { abertas: "Nenhuma conta aberta. A conta abre sozinha quando a chegada é registrada na Fila.", receber: "Ninguém devendo. 🎉", pagas: "Nenhuma conta paga ainda.", canceladas: "Nenhuma conta cancelada." }[aba];
      $("co-lista").innerHTML = !l.length ? '<div class="cc-cartao vazio"><p>' + vazio + "</p></div>" :
        '<section class="cc-cartao">' + (aba === "receber" ? '<p class="soma-topo">Falta receber <b>' + dinheiro(soma) + "</b></p>" : "") +
        (l.length > 8 ? '<div class="cc-campo"><label class="so-leitor" for="co-busca">Procurar</label><input id="co-busca" type="search" placeholder="Nome do animal ou do tutor"></div>' : "") +
        '<ul class="linhas">' + l.map(linhaConta).join("") + "</ul>" + (l.length >= 100 && (aba === "pagas" || aba === "canceladas") ? '<p class="apoio">Mostrando as 100 mais recentes. As antigas ficam na página de cada cliente.</p>' : "") + "</section>";
      if ($("co-busca")) filtrar($("co-busca"), t.querySelectorAll("#co-lista li"));
    }).catch(function (e) { if ($("co-lista")) $("co-lista").innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; });
    if ($("nova-conta")) $("nova-conta").addEventListener("click", function () {
      var cx = $("caixa-conta"), b = $("nova-conta");
      if (!cx.hidden) { cx.hidden = true; cx.innerHTML = ""; b.setAttribute("aria-expanded", "false"); return; }
      cx.hidden = false; b.setAttribute("aria-expanded", "true"); cx.innerHTML = '<p class="carregando" role="status">Carregando…</p>';
      D.clientes(estado.empresa.id).then(function (l) {
        cx.innerHTML = '<div class="cc-cartao-topo"><h2>Conta avulsa</h2></div>' + (l.length ? '<form class="cc-campos" novalidate><div class="cc-campo"><label for="nc-busca">Cliente</label><input id="nc-busca" type="search" autocomplete="off" placeholder="Nome do tutor ou do animal"><select id="nc-cliente" size="4" aria-label="Escolha o cliente"></select></div>' +
          '<p class="apoio">Para vendas e cobranças sem horário marcado.</p><div class="mensagem" role="alert"></div><div><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Abrir conta</button></div></form>' : '<p class="apoio">Cadastre o cliente primeiro, em <a class="cc-link" href="#clientes">Clientes</a>.</p>');
        if (!l.length) return;
        var lista = function () { var q = $("nc-busca").value.trim().toLowerCase(); $("nc-cliente").innerHTML = l.map(function (c) { return [c, c.nome + (c.pacientes.length ? " · " + c.pacientes.map(function (p) { return p.nome; }).join(", ") : "")]; }).filter(function (x) { return !q || x[1].toLowerCase().indexOf(q) > -1; }).map(function (x) { return '<option value="' + esc(x[0].id) + '">' + esc(x[1]) + "</option>"; }).join(""); if (q && $("nc-cliente").options.length) $("nc-cliente").selectedIndex = 0; };
        lista(); $("nc-busca").addEventListener("input", lista); $("nc-busca").focus();
        cx.querySelector("form").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var s = cx.querySelector("button[type=submit]"), msg = cx.querySelector(".mensagem");
          if (!$("nc-cliente").value) { aviso(msg, "erro", "Escolha o cliente na lista."); return; }
          ocupado(s, true, "Abrindo…"); D.abrirConta(estado.empresa.id, estado.unidade.id, $("nc-cliente").value).then(function (id) { location.hash = "conta/" + id; }).catch(function (e) { ocupado(s, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      }).catch(function (e) { cx.innerHTML = '<div class="mensagem"></div>'; aviso(cx.firstChild, "erro", esc(traduzir(e))); });
    });
    abrirPedido();
  }

  // Tela: uma conta
  function telaConta(t, cid) {
    if (!veContas()) { semAcesso(t, "Conta"); return; }
    carregando(t, "Conta");
    var recarregar = function () { return telaConta(t, cid); };
    return D.conta(cid).then(function (c) {
      return D.contasDoCliente(c.clientes.id).then(function (outras) { desenhar(c, outras.filter(function (o) { return o.id !== c.id && (o.status === "a_receber" || o.status === "parcial"); })); });
    }).catch(function (e) { falhou(t, "Conta", e); });

    function desenhar(c, devendo) {
      var acesso = meuAcesso(), dev = devendo.reduce(function (s, o) { return s + falta(o); }, 0), pode = recebe(), f = falta(c), aberta = c.status === "aberta", pend = c.status === "a_receber" || c.status === "parcial";
      var pagos = c.conta_pagamentos.slice().sort(function (x, y) { return new Date(x.recebido_em) - new Date(y.recebido_em); });
      var zap = c.clientes.whatsapp && c.status !== "cancelada" && c.conta_itens.length ? "https://wa.me/" + soDigitos(c.clientes.whatsapp) + "?text=" + encodeURIComponent(
        "Olá, " + c.clientes.nome.split(" ")[0] + "! Segue o resumo da conta" + (c.pacientes ? " de " + c.pacientes.nome : "") + " na " + estado.empresa.nome + ":\n" +
        c.conta_itens.filter(function (i) { return !i.retirado_em; }).map(function (i) { return "• " + i.descricao + ": " + (i.preco == null ? "a definir" : dinheiro(i.quantidade * i.preco)); }).join("\n") +
        (Number(c.desconto) ? "\nDesconto: " + dinheiro(c.desconto) : "") + "\nTotal: " + dinheiro(c.total) + (Number(c.pago) ? "\nPago: " + dinheiro(c.pago) : "") + (f && Number(c.pago) ? "\nFalta: " + dinheiro(f) : "")) : "";
      t.innerHTML = '<a class="voltar cc-link" href="#contas/' + ({ aberta: "abertas", paga: "pagas", cancelada: "canceladas" }[c.status] || "receber") + '">← Contas</a>' + cabeca("Conta de " + data(c.criado_em) + (c.vencimento && pend ? " · vence em " + data(c.vencimento) : ""), c.pacientes ? c.pacientes.nome : c.clientes.nome, seloConta(c)) +
        '<p class="conta-quem">Tutor: <a class="cc-link" href="#cliente/' + esc(c.clientes.id) + '">' + esc(c.clientes.nome) + "</a>" + (c.atendimento && clinico() ? ' · <a class="cc-link" href="#atendimento/' + esc(c.atendimento) + '">Ver o atendimento</a>' : "") + (zap ? ' · <a class="cc-link" target="_blank" rel="noopener" href="' + esc(zap) + '">Enviar resumo no WhatsApp</a>' : "") + "</p>" +
        (c.status === "cancelada" ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>Conta cancelada em " + esc(dataHora(c.cancelada_em)) + ". Motivo: " + esc(c.motivo_cancelamento || "") + "</span></div>" : "") +
        (dev && c.status !== "cancelada" ? '<div class="cc-alerta cc-alerta-atencao">' + icone("alerta") + "<span>Este tutor tem mais <b>" + dinheiro(dev) + "</b> em aberto" + (devendo.length === 1 ? ' de <a href="#conta/' + esc(devendo[0].id) + '" style="color:inherit">outra conta</a>.' : " em " + devendo.length + ' contas. <a href="#cliente/' + esc(c.clientes.id) + '" style="color:inherit">Ver</a>') + "</span></div>" : "") +
        '<div class="conta-grade"><section class="cc-cartao"><div class="cc-cartao-topo"><h2>O que foi feito</h2></div><div id="ct-itens"></div>' + somaHtml(c) + "</section>" +
        '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>Pagamento</h2></div>' +
        (pagos.length ? '<ul class="linhas">' + pagos.map(function (p) {
          var est = p.estornado_em, txt = FORMAS[p.forma] + (p.parcelas > 1 ? " em " + p.parcelas + "×" : "");
          return '<li><div class="linha-info">' + (est ? "<s>" + txt + "</s>" : "<b>" + txt + "</b>") + "<small>" + esc(dataHora(p.recebido_em) + " · " + (nomeProfissional(p.criado_por) || "")) + (est ? "<br>" + esc("Estornado em " + dataHora(est) + " por " + (nomeProfissional(p.estornado_por) || "") + ": " + p.motivo_estorno) : "") + "</small></div>" +
            (est ? '<s class="valor">' + dinheiro(p.valor) + "</s>" : '<b class="valor">' + dinheiro(p.valor) + "</b>") + (!est && PERM.acao(acesso, "estornar") ? '<div class="linha-acoes"><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-estornar="' + esc(p.id) + '">Estornar</button></div>' : "") + '<div class="fila-opcoes" hidden></div></li>';
        }).join("") + "</ul>" : "") + '<div id="ct-acao"></div><div class="mensagem" id="ct-msg" role="alert"></div><div id="ct-caixa" class="fila-opcoes" hidden></div></section></div>';

      desenharItens($("ct-itens"), c, recarregar);
      t.querySelectorAll("[data-estornar]").forEach(function (b) {
        b.addEventListener("click", function () {
          var p = pagos.filter(function (x) { return x.id === b.dataset.estornar; })[0];
          perguntar(b.closest("li").querySelector(".fila-opcoes"), "Estornar " + dinheiro(p.valor) + " (" + FORMAS[p.forma] + ")?", ["Lançado por engano", "Valor errado", "Dinheiro devolvido ao cliente"], "Estornar", function (m) { return D.estornar(p.id, m).then(recarregar); }, function () { b.focus(); });
        });
      });
      var alvo = $("ct-acao"), msg = $("ct-msg"), mais = "";
      var correr = function (b, p) { ocupado(b, true, "…"); p.then(recarregar).catch(function (e) { ocupado(b, false); aviso(msg, "erro", esc(traduzir(e))); }); };
      if (!pode) { if (!pagos.length) alvo.innerHTML = '<p class="apoio">' + (c.status === "cancelada" ? "Sem pagamentos." : "Nenhum pagamento ainda.") + "</p>"; return; }
      if (aberta) {
        var semItens = !c.conta_itens.some(function (i) { return !i.retirado_em; }), desc = PERM.acao(acesso, "desconto") || Number(c.desconto) > 0;
        alvo.innerHTML = '<form id="form-fechar" class="cc-campos" novalidate>' + (c.sem_preco ? '<div class="cc-alerta cc-alerta-atencao">' + icone("alerta") + "<span>" + (c.sem_preco === 1 ? "Há <b>1 item sem preço</b>" : "Há <b>" + c.sem_preco + " itens sem preço</b>") + ". Defina o valor para poder fechar.</span></div>" : '<p class="apoio">' + (semItens ? "Nada foi lançado. Feche assim só se não houver o que cobrar." : "Confira os itens e feche a conta para receber.") + "</p>") +
          '<details' + (Number(c.desconto) ? " open" : "") + "><summary>" + (desc ? "Desconto ou prazo" : "Prazo para pagar") + '</summary><div class="cc-campos-2">' +
          (desc ? '<div class="cc-campo"><label for="fc-desc">Desconto (R$)</label><input id="fc-desc" inputmode="decimal" placeholder="0,00" value="' + (Number(c.desconto) ? valorCampo(c.desconto) : "") + '"></div><div class="cc-campo"><label for="fc-mot">Motivo do desconto</label><input id="fc-mot" maxlength="200" value="' + esc(c.motivo_desconto || "") + '"></div>' : "") +
          '<div class="cc-campo"><label for="fc-venc">Pagar até</label><input id="fc-venc" type="date" value="' + (c.vencimento && c.vencimento > hojeIso() ? c.vencimento : hojeIso()) + '"></div></div></details>' +
          '<div class="form-linha"><button class="cc-botao cc-botao-principal" type="submit"' + (c.sem_preco ? " disabled" : "") + ">" + (semItens ? "Fechar sem cobrar" : "Fechar conta") + "</button></div></form>";
        mais = '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="ct-sinal">Receber sinal</button>';
        $("form-fechar").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var v = desc ? lerValor($("fc-desc").value) || 0 : 0, m = desc ? $("fc-mot").value.trim() : "", b = ev.target.querySelector("button[type=submit]");
          if (isNaN(v) || v > c.subtotal || isNaN(lerValor(desc ? $("fc-desc").value : "0"))) { aviso(msg, "erro", "Confira o desconto: ele não pode passar do valor da conta."); $("fc-desc").focus(); return; }
          if (v && !m) { aviso(msg, "erro", "Informe o motivo do desconto."); $("fc-mot").focus(); return; }
          if (!$("fc-venc").value) { aviso(msg, "erro", "Escolha a data para pagar."); $("fc-venc").focus(); return; }
          correr(b, D.fecharConta(c.id, v, m || null, $("fc-venc").value));
        });
      } else if (pend) formReceber(alvo, f);
      else if (c.status === "paga" && !pagos.length) alvo.innerHTML = '<p class="apoio">Fechada sem valor a receber.</p>';
      if (c.status === "cancelada") return;
      alvo.insertAdjacentHTML("afterend", '<div class="conta-mais">' + mais + (aberta ? "" : '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="ct-reabrir">Reabrir para corrigir</button>') + (Number(c.pago) ? "" : '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" id="ct-cancelar">Cancelar conta</button>') + "</div>");
      if ($("ct-sinal")) $("ct-sinal").addEventListener("click", function () { $("ct-sinal").hidden = true; alvo.insertAdjacentHTML("beforeend", '<div id="ct-adiant"></div>'); formReceber($("ct-adiant"), null); });
      if ($("ct-reabrir")) $("ct-reabrir").addEventListener("click", function () { correr($("ct-reabrir"), D.reabrirConta(c.id)); });
      if ($("ct-cancelar")) $("ct-cancelar").addEventListener("click", function () {
        perguntar($("ct-caixa"), "Cancelar esta conta?", ["Aberta por engano", "Não houve atendimento", "Cortesia"], "Cancelar conta", function (m) { return D.cancelarConta(c.id, m).then(recarregar); }, function () { $("ct-cancelar").focus(); });
      });

      // Um ou mais pagamentos de uma vez. total = null: sinal, sem limite
      function formReceber(onde, total) {
        onde.innerHTML = '<form class="cc-campos receber" novalidate><div class="pg-linhas"></div><p class="apoio pg-resto" role="status"></p><div class="form-linha"><button class="cc-botao cc-botao-principal" type="submit">Receber</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-dividir>' + icone("mais") + "Dividir em outra forma</button></div></form>";
        var fr = onde.querySelector("form"), linhas = fr.querySelector(".pg-linhas"), n = 0;
        var nova = function (v) {
          n++;
          linhas.insertAdjacentHTML("beforeend", '<div class="pg-linha"><div class="cc-campo"><label for="pg-f' + n + '">Forma</label><select id="pg-f' + n + '">' + opcoes(FORMAS, "pix") + '</select></div><div class="cc-campo"><label for="pg-v' + n + '">Valor (R$)</label><input id="pg-v' + n + '" inputmode="decimal" placeholder="0,00" value="' + (v ? valorCampo(v) : "") + '"></div>' +
            '<div class="cc-campo" hidden><label for="pg-p' + n + '">Parcelas</label><select id="pg-p' + n + '">' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (x) { return '<option value="' + x + '">' + x + "×</option>"; }).join("") + "</select></div>" + (n > 1 ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-menos>Tirar</button>' : "") + "</div>");
        };
        var ler = function () {
          return Array.prototype.map.call(linhas.children, function (l) { var s = l.querySelectorAll("select"); return { forma: s[0].value, valor: lerValor(l.querySelector("input").value), parcelas: s[0].value === "cartao_credito" ? Number(s[1].value) : 1 }; });
        };
        var somar = function () { return Math.round(ler().reduce(function (s, p) { return s + (p.valor || 0); }, 0) * 100) / 100; };
        var conferir = function () {
          var s = somar(), r = total == null ? 0 : Math.round((total - s) * 100) / 100;
          fr.querySelector(".pg-resto").textContent = total == null ? "O sinal é abatido quando a conta for fechada." : r > 0 ? "Vai faltar " + dinheiro(r) + ". A conta fica paga em parte." : r < 0 ? "Passou " + dinheiro(-r) + " do que falta receber." : "Quita a conta.";
          fr.querySelector("button[type=submit]").textContent = s > 0 ? "Receber " + dinheiro(s) : "Receber";
        };
        nova(total); conferir();
        linhas.addEventListener("input", conferir);
        linhas.addEventListener("change", function (ev) { if (/^pg-f/.test(ev.target.id)) ev.target.closest(".pg-linha").children[2].hidden = ev.target.value !== "cartao_credito"; conferir(); });
        linhas.addEventListener("click", function (ev) { if (ev.target.closest("[data-menos]")) { ev.target.closest(".pg-linha").remove(); conferir(); } });
        fr.querySelector("[data-dividir]").addEventListener("click", function () { if (linhas.children.length >= 6) return; var r = total == null ? 0 : total - somar(); nova(r > 0 ? r : 0); conferir(); var i = linhas.lastElementChild.querySelector("select"); i.focus(); });
        fr.addEventListener("submit", function (ev) {
          ev.preventDefault();
          var l = ler();
          if (l.some(function (p) { return !p.valor || isNaN(p.valor); })) { aviso(msg, "erro", "Confira os valores. Exemplo: 120,00"); return; }
          if (total != null && somar() > total) { aviso(msg, "erro", "O valor passa do que falta receber (" + dinheiro(total) + ")."); return; }
          correr(fr.querySelector("button[type=submit]"), D.receber(c.id, l));
        });
      }
    }
  }

  // Contas na página do cliente
  function contasNoCliente(cid) {
    var alvo = $("k-contas"); if (!alvo) return;
    D.contasDoCliente(cid).then(function (l) {
      if (!alvo.isConnected) return;
      l = l.filter(function (c) { return c.status !== "cancelada"; });
      var dev = l.reduce(function (s, c) { return s + (c.status === "a_receber" || c.status === "parcial" ? falta(c) : 0); }, 0);
      alvo.innerHTML = '<div class="cc-cartao-topo"><h2>Contas</h2>' + (dev ? '<span class="cc-selo cc-selo-atencao">Deve ' + dinheiro(dev) + "</span>" : l.length ? '<span class="cc-selo cc-selo-sucesso">Em dia</span>' : "") + "</div>" +
        (l.length ? '<ul class="linhas">' + l.map(function (c) {
          return '<li><a class="linha-link" href="#conta/' + esc(c.id) + '"><span class="linha-info"><b>' + esc(data(c.criado_em) + (c.pacientes ? " · " + c.pacientes.nome : "")) + "</b>" + (falta(c) && Number(c.pago) ? "<small>Falta " + dinheiro(falta(c)) + "</small>" : "") + "</span>" + seloConta(c) + '<b class="valor">' + dinheiro(c.total) + "</b>" + icone("seta-dir") + "</a></li>";
        }).join("") + "</ul>" : '<p class="apoio">Nenhuma conta ainda.</p>');
    }).catch(function (e) { if (alvo.isConnected) { alvo.innerHTML = '<div class="mensagem"></div>'; aviso(alvo.firstChild, "erro", esc(traduzir(e))); } });
  }

  // Tela: Financeiro (caixa do dia e do mês, contas a pagar)
  var vistaCaixa = { dia: dia(new Date()), modo: "dia" };
  function telaFinanceiro(t, aba) {
    if (!estado.unidade) { falhou(t, "Financeiro", { message: "Nenhuma unidade ativa." }); return; }
    var pagar = aba === "pagar", v = vistaCaixa, pode = edita("financeiro");
    if (aba === "hoje" || aba === "mes") { v.modo = aba === "hoje" ? "dia" : "mes"; v.dia = dia(new Date()); }
    t.innerHTML = cabeca(estado.empresa.nome, "Financeiro", pode ? '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" id="novo-lanc" aria-expanded="false" aria-controls="caixa-lanc">' + icone("mais") + "Lançamento</button>" : "") + '<div class="cc-cartao" id="caixa-lanc" hidden></div>' +
      '<div class="fin-topo"><nav class="segmento" aria-label="Financeiro"><a href="#financeiro"' + (pagar ? "" : ' aria-current="true"') + '>Caixa</a><a href="#financeiro/pagar"' + (pagar ? ' aria-current="true"' : "") + ">A pagar</a></nav>" +
      (pagar ? "" : '<div class="fin-data"><div class="segmento" role="group" aria-label="Período"><button type="button" data-modo="dia" aria-pressed="' + (v.modo === "dia") + '">Dia</button><button type="button" data-modo="mes" aria-pressed="' + (v.modo === "mes") + '">Mês</button></div>' +
        '<button class="seta" type="button" data-passo="-1" aria-label="Anterior">' + icone("seta-dir") + '</button><b id="fi-periodo" aria-live="polite"></b><button class="seta" type="button" data-passo="1" aria-label="Próximo">' + icone("seta-dir") + "</button></div>") + "</div>" +
      '<div id="fn-corpo"><p class="carregando" role="status">Carregando…</p></div>';
    if (pode) $("novo-lanc").addEventListener("click", function () { formLancamento(function () { telaFinanceiro(t, pagar ? aba : null); }); });
    abrirPedido();
    var corpo = $("fn-corpo"), erroTela = function (e) { if (corpo.isConnected) corpo.innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; };
    if (pagar) return telaPagar();

    var filtro = "", vez = 0;
    t.querySelectorAll("[data-modo]").forEach(function (b) { b.addEventListener("click", function () { v.modo = b.dataset.modo; t.querySelectorAll("[data-modo]").forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); }); caixa(); }); });
    t.querySelectorAll("[data-passo]").forEach(function (b) { b.addEventListener("click", function () { var n = Number(b.dataset.passo); v.dia = v.modo === "dia" ? somaDias(v.dia, n) : new Date(v.dia.getFullYear(), v.dia.getMonth() + n, 1); caixa(); }); });
    caixa();
    function caixa() {
      var minha = ++vez, mes = v.modo === "mes", de = mes ? new Date(v.dia.getFullYear(), v.dia.getMonth(), 1) : v.dia, ate = mes ? new Date(v.dia.getFullYear(), v.dia.getMonth() + 1, 0) : v.dia;
      var rot = mes ? de.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }) : (isoDia(de) === hojeIso() ? "Hoje, " : "") + de.toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
      $("fi-periodo").textContent = rot.charAt(0).toUpperCase() + rot.slice(1);
      D.caixa(estado.empresa.id, estado.unidade.id, isoDia(de), isoDia(ate)).then(function (x) {
        if (minha !== vez || !corpo.isConnected) return;
        var entrou = x.recebido - x.estornado + x.outras, res = entrou - x.saidas;
        var kpi = function (rotulo, valor, sub, acao, cl) { return (acao.charAt(0) === "#" ? '<a class="kpi sem-icone" href="' + acao + '">' : '<button class="kpi sem-icone" type="button" data-filtro="' + acao + '" aria-pressed="' + (filtro === acao) + '">') + "<span><small>" + rotulo + '</small><strong class="' + (cl || "") + '">' + dinheiro(valor) + "</strong><em>" + sub + "</em></span>" + (acao.charAt(0) === "#" ? "</a>" : "</button>"); };
        var lista = function (o, nomes) { return Object.keys(o).filter(function (k) { return o[k]; }).sort(function (a, b) { return o[b] - o[a]; }).map(function (k) { return '<li><span class="linha-info">' + esc(nomes[k] || k) + '</span><b class="valor">' + dinheiro(o[k]) + "</b></li>"; }).join(""); };
        corpo.innerHTML = '<div class="kpis">' + kpi("Entrou", entrou, x.estornado ? "já sem " + dinheiro(x.estornado) + " de estornos" : "recebido no período", "entradas") + kpi("Saiu", x.saidas, "despesas pagas", "saidas") +
          kpi("Falta receber", x.a_receber, x.a_receber_vencido ? dinheiro(x.a_receber_vencido) + " vencido" : "de contas fechadas", "#contas/receber", x.a_receber_vencido ? "medio" : "") + kpi("A pagar", x.a_pagar, x.a_pagar_vencido ? dinheiro(x.a_pagar_vencido) + " vencido" : (mes ? "até o fim do mês" : "até este dia"), "#financeiro/pagar", x.a_pagar_vencido ? "muito" : "") + "</div>" +
          '<p class="fin-res">Resultado do período: <b class="' + (res < 0 ? "muito" : "") + '">' + (res < 0 ? "− " : "") + dinheiro(Math.abs(res)) + "</b> <small>entrou menos saiu, só com o que foi registrado aqui</small></p>" +
          '<div class="conta-grade"><section class="cc-cartao"><div class="cc-cartao-topo"><h2>Movimentos</h2><button class="cc-link botao-link" type="button" id="fn-tudo" hidden>Ver todos</button></div><div id="fn-mov"></div></section>' +
          '<div class="pilha"><section class="cc-cartao"><div class="cc-cartao-topo"><h2>Como entrou</h2></div>' + (Object.keys(x.formas).length ? '<ul class="linhas">' + lista(x.formas, FORMAS) + "</ul>" : '<p class="apoio">Nada recebido.</p>') + "</section>" +
          (Object.keys(x.categorias).length ? '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>Com o que saiu</h2></div><ul class="linhas">' + lista(x.categorias, CATEG_DESPESA) + "</ul></section>" : "") + "</div></div>";
        var mostrarMov = function () {
          var l = x.movimentos.filter(function (m) { return !filtro || (filtro === "saidas") === (m.tipo === "despesa"); }), atual = "", h = "";
          l.forEach(function (m) {
            if (mes && m.dia !== atual) { var d = x.dias.filter(function (y) { return y.dia === m.dia; })[0] || {}; h += (atual ? "</ul>" : "") + '<h3 class="fin-dia">' + esc(deIsoDia(m.dia).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" })) + "<span>" + dinheiro(filtro === "saidas" ? d.saidas : filtro ? d.entradas : d.entradas - d.saidas) + '</span></h3><ul class="linhas">'; atual = m.dia; }
            else if (!mes && !atual) { h += '<ul class="linhas">'; atual = m.dia; }
            var sub = [{ recebimento: "Recebimento", estorno: "Estorno", receita: "Outra entrada", despesa: CATEG_DESPESA[m.categoria] || "Despesa" }[m.tipo], FORMAS[m.forma] || "", m.conta ? hora(m.em) : ""].filter(Boolean).join(" · ");
            var dentro = '<span class="linha-info"><b>' + esc(m.descricao) + "</b><small>" + esc(sub) + '</small></span><b class="valor ' + (m.valor < 0 ? "saida" : "entrada") + '">' + (m.valor < 0 ? "− " : "+ ") + dinheiro(Math.abs(m.valor)) + "</b>";
            h += "<li>" + (m.conta ? '<a class="linha-link" href="#conta/' + esc(m.conta) + '">' + dentro + icone("seta-dir") + "</a>" : dentro) + "</li>";
          });
          $("fn-mov").innerHTML = l.length ? h + "</ul>" + (x.quantos > x.movimentos.length ? '<p class="apoio">Mostrando os 300 mais recentes. Os totais contam todos.</p>' : "") : '<p class="apoio">Nenhum movimento ' + (mes ? "neste mês." : "neste dia.") + "</p>";
          $("fn-tudo").hidden = !filtro;
          corpo.querySelectorAll("[data-filtro]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.filtro === filtro)); });
        };
        mostrarMov();
        corpo.querySelectorAll("[data-filtro]").forEach(function (b) { b.addEventListener("click", function () { filtro = filtro === b.dataset.filtro ? "" : b.dataset.filtro; mostrarMov(); $("fn-mov").scrollIntoView({ block: "nearest" }); }); });
        $("fn-tudo").addEventListener("click", function () { filtro = ""; mostrarMov(); });
      }).catch(erroTela);
    }

    function telaPagar() {
      var h = dia(new Date()), de = isoDia(new Date(h.getFullYear(), h.getMonth(), 1));
      var recarregar = function () { return telaFinanceiro(t, "pagar"); };
      D.lancamentos(estado.empresa.id, estado.unidade.id, de, hojeIso()).then(function (l) {
        if (!corpo.isConnected) return;
        var desp = l.filter(function (x) { return !x.pago_em && x.tipo === "despesa"; }).sort(function (x, y) { return String(x.vencimento).localeCompare(String(y.vencimento)); });
        var venc = desp.filter(function (x) { return vencida(x.vencimento); }), prox = desp.filter(function (x) { return !vencida(x.vencimento); }), pagos = l.filter(function (x) { return x.pago_em; }).sort(function (x, y) { return y.pago_em.localeCompare(x.pago_em); });
        var linha = function (x) {
          var sub = [x.tipo === "receita" ? "Outra entrada" : CATEG_DESPESA[x.categoria] || "Outras despesas", x.pago_em ? (x.tipo === "receita" ? "recebido em " : "pago em ") + data(x.pago_em) : (x.vencimento === hojeIso() ? "vence hoje" : (vencida(x.vencimento) ? "venceu em " : "vence em ") + data(x.vencimento)), x.pago_em && x.forma ? FORMAS[x.forma] : ""].filter(Boolean).join(" · ");
          return '<li><div class="linha-info"><b>' + esc(x.descricao) + "</b><small>" + esc(sub) + '</small></div><b class="valor' + (x.tipo === "receita" ? " entrada" : "") + '">' + dinheiro(x.valor) + "</b>" +
            (pode ? '<div class="linha-acoes">' + (x.pago_em ? "" : '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-pagar="' + esc(x.id) + '">Marcar como paga</button>') + '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-lanc="' + esc(x.id) + '" aria-expanded="false" aria-label="Opções de ' + esc(x.descricao) + '">Opções</button></div>' : "") + '<div class="fila-opcoes" hidden></div></li>';
        };
        var bloco = function (tit, ls, vazio, cl) { return '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>' + tit + "</h2>" + (ls.length ? '<b class="valor ' + (cl || "") + '">' + dinheiro(ls.reduce(function (s, x) { return s + (x.tipo === "receita" ? 0 : Number(x.valor)); }, 0)) + "</b>" : "") + "</div>" + (ls.length ? '<ul class="linhas">' + ls.map(linha).join("") + "</ul>" : '<p class="apoio">' + vazio + "</p>") + "</section>"; };
        corpo.innerHTML = '<div class="pilha">' + (venc.length ? bloco("Vencidas", venc, "", "muito") : "") + bloco("A pagar", prox, "Nenhuma conta a pagar pela frente." + (pode ? " Use o botão Lançamento para registrar aluguel, salários e fornecedores." : "")) + (pagos.length ? bloco("Lançamentos pagos neste mês", pagos, "") : "") + "</div>";
        var por = function (id) { return l.filter(function (x) { return x.id === id; })[0]; };
        var abre = function (b) { var cx = b.closest("li").querySelector(".fila-opcoes"), mesmo = !cx.hidden && cx.dataset.de === b.textContent; corpo.querySelectorAll(".fila-opcoes").forEach(function (x) { x.hidden = true; x.innerHTML = ""; }); if (mesmo) return null; cx.hidden = false; cx.dataset.de = b.textContent; return cx; };
        var salvar = function (cx, id, d) { var b = cx.querySelector("button[type=submit]"); ocupado(b, true); D.editarLancamento(id, d).then(recarregar).catch(function (e) { ocupado(b, false); aviso(cx.querySelector(".mensagem"), "erro", esc(traduzir(e))); }); };
        corpo.querySelectorAll("[data-pagar]").forEach(function (b) {
          b.addEventListener("click", function () {
            var x = por(b.dataset.pagar), cx = abre(b); if (!cx) return;
            cx.innerHTML = '<form novalidate><div class="form-linha"><div class="cc-campo curto"><label for="lp-data">Paga em</label><input id="lp-data" type="date" max="' + hojeIso() + '" value="' + hojeIso() + '"></div><div class="cc-campo curto"><label for="lp-forma">Forma</label><select id="lp-forma">' + opcoes(FORMAS, "pix") + '</select></div><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Confirmar ' + dinheiro(x.valor) + '</button></div><div class="mensagem" role="alert"></div></form>';
            $("lp-data").focus();
            cx.querySelector("form").addEventListener("submit", function (ev) { ev.preventDefault(); if (!$("lp-data").value) { aviso(cx.querySelector(".mensagem"), "erro", "Escolha a data."); return; } salvar(cx, x.id, { pago_em: $("lp-data").value, forma: $("lp-forma").value }); });
          });
        });
        corpo.querySelectorAll("[data-lanc]").forEach(function (b) {
          b.addEventListener("click", function () {
            var x = por(b.dataset.lanc), cx = abre(b); b.setAttribute("aria-expanded", String(!!cx)); if (!cx) return;
            cx.innerHTML = '<form novalidate><div class="cc-campos-2"><div class="cc-campo"><label for="le-desc">Descrição</label><input id="le-desc" maxlength="160" value="' + esc(x.descricao) + '"></div><div class="cc-campo"><label for="le-valor">Valor (R$)</label><input id="le-valor" inputmode="decimal" value="' + valorCampo(x.valor) + '"></div>' +
              (x.pago_em ? "" : '<div class="cc-campo"><label for="le-venc">Vencimento</label><input id="le-venc" type="date" value="' + esc(x.vencimento || "") + '"></div>') + (x.tipo === "despesa" ? '<div class="cc-campo"><label for="le-cat">Categoria</label><select id="le-cat">' + opcoes(CATEG_DESPESA, x.categoria || "outras") + "</select></div>" : "") + '</div><div class="mensagem" role="alert"></div>' +
              '<div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Salvar</button>' + (x.pago_em && x.tipo === "despesa" ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-desfaz>Desfazer o pagamento</button>' : "") + '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-cancela>Cancelar lançamento</button></div></form>';
            $("le-desc").focus();
            cx.querySelector("form").addEventListener("submit", function (ev) {
              ev.preventDefault();
              var vl = lerValor($("le-valor").value), d = { descricao: $("le-desc").value.trim() }, msg = cx.querySelector(".mensagem");
              if (!d.descricao) { aviso(msg, "erro", "Preencha a descrição."); return; }
              if (!vl) { aviso(msg, "erro", "Confira o valor. Exemplo: 1.500,00"); return; }
              d.valor = vl; if ($("le-venc")) { if (!$("le-venc").value) { aviso(msg, "erro", "Informe o vencimento."); return; } d.vencimento = $("le-venc").value; } if ($("le-cat")) d.categoria = $("le-cat").value;
              salvar(cx, x.id, d);
            });
            var df = cx.querySelector("[data-desfaz]");
            if (df) df.addEventListener("click", function () { ocupado(df, true, "…"); D.editarLancamento(x.id, { pago_em: null, forma: null, vencimento: x.vencimento || x.pago_em }).then(recarregar).catch(function (e) { ocupado(df, false); aviso(cx.querySelector(".mensagem"), "erro", esc(traduzir(e))); }); });
            cx.querySelector("[data-cancela]").addEventListener("click", function () { perguntar(cx, "Cancelar " + esc(x.descricao) + "?", ["Lançado por engano", "Repetido", "Não será mais pago"], "Cancelar lançamento", function (m) { return D.editarLancamento(x.id, { cancelado_em: new Date().toISOString(), motivo_cancelamento: m }).then(recarregar); }, function () { b.setAttribute("aria-expanded", "false"); b.focus(); }); });
          });
        });
      }).catch(erroTela);
    }
  }

  function formLancamento(feito) {
    var cx = $("caixa-lanc"), b = $("novo-lanc"), fechar = function () { cx.hidden = true; cx.innerHTML = ""; b.setAttribute("aria-expanded", "false"); };
    if (!cx.hidden) return fechar();
    cx.hidden = false; b.setAttribute("aria-expanded", "true");
    cx.innerHTML = '<div class="cc-cartao-topo"><h2>Novo lançamento</h2></div><div class="segmento" role="group" aria-label="Tipo"><button type="button" data-tipo="despesa" aria-pressed="true">Despesa</button><button type="button" data-tipo="receita" aria-pressed="false">Outra entrada</button></div>' +
      '<form class="cc-campos" novalidate><div class="cc-campos-2"><div class="cc-campo"><label for="nl-desc">Descrição</label><input id="nl-desc" maxlength="150" placeholder="Ex.: Aluguel de dezembro"></div><div class="cc-campo"><label for="nl-valor">Valor (R$)</label><input id="nl-valor" inputmode="decimal" placeholder="0,00"></div>' +
      '<div class="cc-campo" data-so="despesa"><label for="nl-cat">Categoria</label><select id="nl-cat">' + opcoes(CATEG_DESPESA, "outras") + '</select></div><div class="cc-campo" data-so="despesa"><label for="nl-sit">Situação</label><select id="nl-sit"><option value="pagar">Vou pagar</option><option value="paga">Já paguei</option></select></div>' +
      '<div class="cc-campo"><label for="nl-data" id="nl-data-rot">Vencimento</label><input id="nl-data" type="date" value="' + hojeIso() + '"></div><div class="cc-campo" data-so="pagar"><label for="nl-rep">Repetir</label><select id="nl-rep"><option value="1">Só esta vez</option><option value="3">Por 3 meses</option><option value="6">Por 6 meses</option><option value="12">Por 12 meses</option></select></div>' +
      '<div class="cc-campo" data-so="paga"><label for="nl-forma">Forma</label><select id="nl-forma">' + opcoes(FORMAS, "pix") + '</select></div></div><p class="apoio" data-so="receita">Use para dinheiro que não veio de uma conta de cliente. O que os clientes pagam já entra sozinho no caixa.</p><div class="mensagem" role="alert"></div><div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Salvar</button><button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-fecha>Fechar</button></div></form>';
    var tipo = "despesa", paga = function () { return tipo === "receita" || $("nl-sit").value === "paga"; };
    var ajustar = function () { cx.querySelectorAll("[data-so]").forEach(function (e) { var s = e.dataset.so; e.hidden = !(s === tipo || (s === "paga" && paga()) || (s === "pagar" && !paga())); }); $("nl-data-rot").textContent = tipo === "receita" ? "Recebido em" : paga() ? "Pago em" : "Vencimento"; };
    ajustar(); $("nl-desc").focus(); $("nl-sit").addEventListener("change", ajustar);
    cx.querySelectorAll("[data-tipo]").forEach(function (x) { x.addEventListener("click", function () { tipo = x.dataset.tipo; cx.querySelectorAll("[data-tipo]").forEach(function (y) { y.setAttribute("aria-pressed", String(y === x)); }); ajustar(); }); });
    cx.querySelector("[data-fecha]").addEventListener("click", function () { fechar(); b.focus(); });
    cx.querySelector("form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var msg = cx.querySelector(".mensagem"), s = cx.querySelector("button[type=submit]"), v = lerValor($("nl-valor").value), desc = $("nl-desc").value.trim(), d = $("nl-data").value, l = [];
      if (!desc) { aviso(msg, "erro", "Preencha a descrição."); $("nl-desc").focus(); return; }
      if (!v) { aviso(msg, "erro", "Confira o valor. Exemplo: 1.500,00"); $("nl-valor").focus(); return; }
      if (!d) { aviso(msg, "erro", "Escolha a data."); $("nl-data").focus(); return; }
      if (paga() && d > hojeIso()) { aviso(msg, "erro", "A data do pagamento não pode ser no futuro."); $("nl-data").focus(); return; }
      var n = paga() ? 1 : Number($("nl-rep").value), p = d.split("-").map(Number);
      for (var i = 0; i < n; i++) {   // dia 31 vira o último dia nos meses curtos
        var ult = new Date(p[0], p[1] + i, 0).getDate();
        l.push({ unidade: estado.unidade.id, tipo: tipo, descricao: desc + (n > 1 ? " (" + (i + 1) + "/" + n + ")" : ""), valor: v, categoria: tipo === "despesa" ? $("nl-cat").value : null,
          vencimento: paga() ? null : isoDia(new Date(p[0], p[1] - 1 + i, Math.min(p[2], ult))), pago_em: paga() ? d : null, forma: paga() ? $("nl-forma").value : null });
      }
      ocupado(s, true); D.criarLancamentos(estado.empresa.id, l).then(feito).catch(function (e) { ocupado(s, false); aviso(msg, "erro", esc(traduzir(e))); });
    });
  }

  // ---------- Etapa 4: prontuário ----------
  var TIPOS_ATEND = { consulta: "Consulta", retorno: "Retorno", vacina: "Vacinação", exame: "Exame", cirurgia: "Cirurgia", internacao: "Internação", emergencia: "Emergência",
    banho_tosa: "Banho e tosa", adestramento: "Adestramento", hospedagem: "Hospedagem", outro: "Outro" };
  var CATEG_EXAME = { laboratorial: "Laboratorial", imagem: "Imagem", cardiologico: "Cardiológico", outro: "Outro" };
  var STATUS_EXAME = { solicitado: ["Pedido", "info"], coletado: ["Coletado", "atencao"], em_analise: ["Em análise", "atencao"], resultado: ["Resultado", "sucesso"], cancelado: ["Cancelado", "neutro"] };
  var EXAME_FISICO = [["fc", "Freq. cardíaca (bpm)"], ["fr", "Freq. respiratória (mpm)"], ["mucosas", "Mucosas"], ["hidratacao", "Hidratação"], ["tpc", "TPC (s)"], ["linfonodos", "Linfonodos"], ["ecc", "Escore corporal (1–9)"], ["dor", "Dor"]];

  function clinico() { return ehClinica() && ve("clinico"); }
  function clinicoEdita() { return ehClinica() && edita("clinico"); }
  function assina() { return !travada() && PERM.acao(meuAcesso(), "assinar"); }
  function dataHora(iso) { return iso ? new Date(iso).toLocaleDateString("pt-BR") + " " + hora(iso) : ""; }
  function hojeIso() { return isoDia(new Date()); }
  function situacaoAtend(a) {
    return a.cancelado_em ? '<span class="cc-selo cc-selo-neutro">Cancelado</span>' : a.assinado_em ? '<span class="cc-selo cc-selo-sucesso">Assinado</span>' : '<span class="cc-selo cc-selo-atencao">Rascunho</span>';
  }
  function seloExame(x) { var s = STATUS_EXAME[x.status] || [x.status, "neutro"]; return '<span class="cc-selo cc-selo-' + s[1] + '">' + esc(s[0]) + "</span>"; }
  function semAcessoClinico(t, titulo) {
    t.innerHTML = cabeca(estado.empresa.nome, titulo) + '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>O prontuário só aparece para a equipe clínica e para quem recebeu essa permissão. Se precisar, fale com o dono ou a administração.</span></div>";
  }
  function abrirAtendimento(pacienteId, extra) {
    var d = Object.assign({ unidade: estado.unidade.id, paciente: pacienteId, tipo: "consulta" }, extra || {});
    return D.criarAtendimento(estado.empresa.id, d).then(function (a) { location.hash = "atendimento/" + a.id; return a; });
  }

  // Exames: linha com ações de andamento (vale na página do paciente e no atendimento)
  function linhaExame(x) {
    var aberto = clinicoEdita() && ["solicitado", "coletado", "em_analise"].indexOf(x.status) > -1;
    return '<li data-exame-li="' + esc(x.id) + '"><div class="exame-topo"><div><b>' + esc(x.nome) + "</b> " + seloExame(x) +
      "<small>" + esc([CATEG_EXAME[x.categoria], x.laboratorio ? "Laboratório: " + x.laboratorio : "Na própria clínica", "pedido em " + data(x.solicitado_em)].filter(Boolean).join(" · ")) + "</small></div>" +
      (aberto ? '<div class="exame-acoes">' + (x.status === "solicitado" ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-exame-status="coletado" data-exame="' + esc(x.id) + '">Marcar coletado</button>' : "") +
        '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-exame-resultado="' + esc(x.id) + '">Registrar resultado</button>' +
        '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-exame-status="cancelado" data-exame="' + esc(x.id) + '">Cancelar</button></div>' : "") + "</div>" +
      (x.resultado ? '<p class="exame-resultado"><b>Resultado (' + esc(data(x.resultado_em)) + "):</b> " + esc(x.resultado) + "</p>" : "") +
      '<div class="mensagem" data-exame-msg="' + esc(x.id) + '" role="alert"></div></li>';
  }
  function ligarExames(raiz, depois) {
    raiz.querySelectorAll("[data-exame-status]").forEach(function (b) {
      b.addEventListener("click", function () {
        var st = b.dataset.exameStatus;
        if (st === "cancelado" && !window.confirm("Cancelar este exame? Depois não dá para mudar.")) return;
        var d = { status: st }; if (st === "coletado") d.coletado_em = new Date().toISOString();
        ocupado(b, true, "…");
        D.editarExame(b.dataset.exame, d).then(depois).catch(function (e) { ocupado(b, false); aviso(raiz.querySelector('[data-exame-msg="' + b.dataset.exame + '"]'), "erro", esc(traduzir(e))); });
      });
    });
    raiz.querySelectorAll("[data-exame-resultado]").forEach(function (b) {
      b.addEventListener("click", function () {
        var li = raiz.querySelector('[data-exame-li="' + b.dataset.exameResultado + '"]'), eid = b.dataset.exameResultado;
        if (li.querySelector("form")) return;
        li.insertAdjacentHTML("beforeend", '<form class="cc-campos form-resultado" novalidate><div class="cc-campo"><label for="r-' + esc(eid) + '">Resultado ou laudo</label>' +
          '<textarea id="r-' + esc(eid) + '" rows="4" maxlength="10000" placeholder="Ex.: Hemograma sem alterações. Plaquetas 320 mil/µL."></textarea></div>' +
          '<p class="apoio">Depois de registrado, o resultado não muda. Se precisar corrigir, peça um novo exame.</p>' +
          '<div class="form-linha"><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="submit">Salvar resultado</button><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-fechar>Fechar</button></div></form>');
        var f = li.querySelector("form"), msg = raiz.querySelector('[data-exame-msg="' + eid + '"]');
        $("r-" + eid).focus();
        f.querySelector("[data-fechar]").addEventListener("click", function () { f.remove(); });
        f.addEventListener("submit", function (ev) {
          ev.preventDefault();
          var txt = $("r-" + eid).value.trim(), bt = f.querySelector("button[type=submit]");
          if (!txt) { aviso(msg, "erro", "Escreva o resultado."); $("r-" + eid).focus(); return; }
          ocupado(bt, true);
          D.editarExame(eid, { status: "resultado", resultado: txt, resultado_em: new Date().toISOString() }).then(depois)
            .catch(function (e) { ocupado(bt, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      });
    });
  }

  // Tela: Atendimentos (lista da unidade)
  function telaAtendimentos(t, aba) {
    if (!clinico()) { semAcessoClinico(t, "Atendimentos"); return; }
    if (!estado.unidade) { falhou(t, "Atendimentos", { message: "Nenhuma unidade ativa." }); return; }
    var ABAS = { ultimos: "Últimos", abertos: "Para finalizar", exames: "Exames sem resultado", resultados: "Resultados" }, emp = estado.empresa.id, uni = estado.unidade.id;
    if (!ABAS[aba]) aba = "ultimos";
    var exame = aba === "exames" || aba === "resultados";
    t.innerHTML = cabeca(estado.empresa.nome, "Atendimentos", clinicoEdita() ? '<button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" id="at-novo">' + icone("mais") + "Novo atendimento</button>" : "") +
      '<nav class="segmento rolavel" aria-label="Atendimentos e exames">' + Object.keys(ABAS).map(function (k) { return '<a href="#atendimentos' + (k === "ultimos" ? "" : "/" + k) + '"' + (k === aba ? ' aria-current="page"' : "") + ">" + ABAS[k] + "</a>"; }).join("") + "</nav>" +
      '<div id="at-lista"><p class="carregando" role="status">Carregando…</p></div>';
    if ($("at-novo")) $("at-novo").addEventListener("click", function () { abrirBusca("atendimento"); });
    var cx = $("at-lista");
    (exame ? D.examesLista(emp, aba === "exames" ? "abertos" : "resultados") : aba === "abertos" ? D.atendimentosAbertos(emp, uni) : D.atendimentos(emp, uni)).then(function (lista) {
      if (!cx.isConnected) return;
      if (!lista.length) { cx.innerHTML = '<div class="cc-cartao vazio"><p>' + { ultimos: "Nenhum atendimento nesta unidade ainda.", abertos: "Nenhum prontuário em aberto. 🐾", exames: "Nenhum exame esperando resultado.", resultados: "Nenhum resultado nos últimos 30 dias." }[aba] + "</p></div>"; return; }
      if (exame) {
        cx.innerHTML = '<section class="cc-cartao"><ul class="lista-exames">' + lista.map(function (x) {
          return linhaExame(x).replace('<div class="exame-topo"><div>', '<div class="exame-topo"><div><a class="cc-link" href="' + (x.atendimento ? "#atendimento/" + esc(x.atendimento) : "#paciente/" + esc(x.pacientes.id) + "/exames") + '"><b>' + esc(x.pacientes.nome) + "</b></a> · ").replace("<small>", "<small>" + esc("Tutor: " + (x.pacientes.clientes || {}).nome) + " · ");
        }).join("") + "</ul></section>" + (aba === "resultados" ? '<p class="apoio">Resultados dos últimos 30 dias.</p>' : "");
        ligarExames(cx, function () { telaAtendimentos(t, aba); });
        return;
      }
      cx.innerHTML = '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Paciente</th><th>Tipo</th><th>Data</th><th>Profissional</th><th>Situação</th></tr></thead><tbody>' + lista.map(function (a) {
        return '<tr><td><a class="cc-link" href="#atendimento/' + esc(a.id) + '"><b>' + esc(a.pacientes.nome) + "</b></a><small>" + esc((a.pacientes.clientes || {}).nome || "") + "</small></td>" +
          "<td>" + esc(TIPOS_ATEND[a.tipo] || (a.tipo === "adendo" ? "Adendo" : a.tipo)) + '</td><td class="data">' + esc(dataHora(a.realizado_em)) + "</td><td>" + esc(nomeProfissional(a.profissional)) + "</td><td>" + situacaoAtend(a) + "</td></tr>";
      }).join("") + "</tbody></table></div>" + (lista.length >= 60 && aba === "ultimos" ? '<p class="apoio">Mostrando os 60 mais recentes. Para achar os antigos, use a busca.</p>' : "");
    }).catch(function (e) { if (cx.isConnected) cx.innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; });
  }

  // Tela: um atendimento
  function telaAtendimento(t, aid) {
    if (!clinico()) { semAcessoClinico(t, "Atendimento"); return; }
    carregando(t, "Atendimento");
    D.atendimento(aid).then(function (a) {
      var p = a.pacientes || {}, tutor = p.clientes || {}, aberto = clinicoEdita() && !a.assinado_em && !a.cancelado_em;
      var ef = a.exame_fisico || {};
      var titulo = (a.tipo === "adendo" ? "Adendo" : TIPOS_ATEND[a.tipo] || a.tipo) + " · " + p.nome;
      var prof = estado.equipe.filter(function (q) { return q.usuario === a.profissional; })[0] || {};
      var cab = '<a class="voltar cc-link" href="#paciente/' + esc(p.id) + '">← ' + esc(p.nome) + "</a>" +
        cabeca("Tutor: " + (tutor.nome || "") + " · " + dataHora(a.realizado_em), titulo,
          a.assinado_em && a.prescricoes.length ? '<button class="cc-botao cc-botao-secundario" type="button" id="imprimir">Imprimir receita</button>' : "");
      var aviso1 = a.cancelado_em ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>Atendimento cancelado em " + esc(dataHora(a.cancelado_em)) + ".</span></div>"
        : a.assinado_em ? '<div class="cc-alerta cc-alerta-sucesso">' + icone("check") + "<span>Assinado por <b>" + esc(prof.nome || "") + "</b>" + (prof.crmv ? " (CRMV " + esc(prof.crmv) + ")" : "") + " em " + esc(dataHora(a.assinado_em)) + ". Não muda mais: para acrescentar algo, crie um adendo.</span></div>"
        : '<div class="cc-alerta cc-alerta-atencao">' + icone("alerta") + "<span><b>Rascunho.</b> " + (!aberto ? "Ainda não foi assinado. O seu acesso é só para ver." : "Salve à vontade. Quando terminar, " + (assina() ? "assine" : "peça para um(a) veterinário(a) assinar") + ". Depois de assinado, o atendimento não muda mais.") + "</span></div>";
      var campoTexto = function (id, rot, val, ph) {
        return aberto ? '<div class="cc-campo"><label for="' + id + '">' + rot + '</label><textarea id="' + id + '" rows="3" maxlength="10000" placeholder="' + esc(ph || "") + '">' + esc(val || "") + "</textarea></div>"
          : (val ? '<div class="leitura"><h3>' + rot + "</h3><p>" + esc(val) + "</p></div>" : "");
      };
      var fisico = EXAME_FISICO.map(function (c) {
        if (aberto && c[0] === "ecc") {
          var ops = '<option value="">—</option>', atual = ef.ecc || "";
          for (var n = 1; n <= 9; n++) ops += '<option value="' + n + '"' + (String(n) === String(atual) ? " selected" : "") + ">" + n + (n === 1 ? " · muito magro" : n === 5 ? " · ideal" : n === 9 ? " · obeso" : "") + "</option>";
          if (atual && !/^[1-9]$/.test(String(atual))) ops += '<option value="' + esc(atual) + '" selected>' + esc(atual) + " (registro antigo)</option>";
          return '<div class="cc-campo"><label for="ef-ecc">' + c[1] + '</label><select id="ef-ecc">' + ops + "</select></div>";
        }
        return aberto ? '<div class="cc-campo"><label for="ef-' + c[0] + '">' + c[1] + '</label><input id="ef-' + c[0] + '" maxlength="40"' + (c[0] === "fc" || c[0] === "fr" ? ' inputmode="numeric"' : "") + ' value="' + esc(ef[c[0]] || "") + '"></div>'
          : (ef[c[0]] ? "<div><dt>" + c[1] + "</dt><dd>" + esc(ef[c[0]]) + "</dd></div>" : "");
      }).join("");
      var clinica = aberto
        ? '<form id="form-atend" class="cc-campos" novalidate><div class="cc-campos-3"><div class="cc-campo"><label for="at-tipo">Tipo</label><select id="at-tipo">' + opcoes(a.tipo === "adendo" ? { adendo: "Adendo" } : TIPOS_ATEND, a.tipo) + "</select></div>" +
          '<div class="cc-campo"><label for="at-peso">Peso (kg)</label><input id="at-peso" inputmode="decimal" value="' + esc(a.peso_kg == null ? "" : String(a.peso_kg).replace(".", ",")) + '"></div>' +
          '<div class="cc-campo"><label for="at-temp">Temperatura (°C)</label><input id="at-temp" inputmode="decimal" value="' + esc(a.temperatura_c == null ? "" : String(a.temperatura_c).replace(".", ",")) + '"></div></div>' +
          campoTexto("at-anamnese", "Anamnese", a.anamnese, "Queixa principal, histórico, o que o tutor contou") +
          '<details class="fisico"' + (Object.keys(ef).length ? " open" : "") + '><summary>Exame físico</summary><div class="cc-campos-3">' + fisico + "</div>" +
            '<div class="cc-campo"><label for="ef-obs">Outras observações do exame físico</label><textarea id="ef-obs" rows="2" maxlength="4000">' + esc(ef.obs || "") + "</textarea></div></details>" +
          campoTexto("at-diag", "Diagnóstico", a.diagnostico, "Diagnóstico ou suspeita") +
          campoTexto("at-conduta", "Conduta e orientações", a.conduta, "Tratamento e orientações ao tutor") +
          '<div class="cc-campos-2 retorno-campos"><div class="cc-campo"><label for="at-ret">Retorno previsto <span class="opcional">(opcional)</span></label><input id="at-ret" type="date" value="' + esc(a.retorno_em || "") + '"><div class="atalhos">' +
            [7, 15, 30].map(function (n) { return '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-ret="' + n + '">' + n + " dias</button>"; }).join("") + '</div></div><div class="cc-campo"><label for="at-ret-mot">Motivo do retorno <span class="opcional">(opcional)</span></label><input id="at-ret-mot" maxlength="200" placeholder="Ex.: Tirar os pontos" value="' + esc(a.retorno_motivo || "") + '"><span class="ajuda">Ao assinar, a recepção recebe o lembrete para marcar e vê este motivo.</span></div></div>' +
          '<div class="mensagem" id="at-msg" role="status"></div><div class="form-linha"><button class="cc-botao cc-botao-secundario" type="submit">Salvar rascunho</button>' +
          (assina() ? '<button class="cc-botao cc-botao-principal" type="button" id="assinar">' + icone("check") + "Assinar atendimento</button>" : "") +
          '<button class="cc-botao cc-botao-texto" type="button" id="cancelar-at">Cancelar atendimento</button></div><p class="apoio" id="at-auto">O rascunho se salva sozinho enquanto você escreve.</p></form>'
        : '<div class="leitura-grade">' + (a.peso_kg ? "<div><dt>Peso</dt><dd>" + esc(String(a.peso_kg).replace(".", ",")) + " kg</dd></div>" : "") +
          (a.temperatura_c ? "<div><dt>Temperatura</dt><dd>" + esc(String(a.temperatura_c).replace(".", ",")) + " °C</dd></div>" : "") + fisico + "</div>" +
          (ef.obs ? '<div class="leitura"><h3>Exame físico</h3><p>' + esc(ef.obs) + "</p></div>" : "") +
          campoTexto("", "Anamnese", a.anamnese) + campoTexto("", "Diagnóstico", a.diagnostico) + campoTexto("", "Conduta e orientações", a.conduta) + campoTexto("", "Retorno previsto", a.retorno_em ? diaTexto(a.retorno_em) + (a.retorno_motivo ? " · " + a.retorno_motivo : "") : "") +
          (a.assinado_em && clinicoEdita() && assina() ? '<div class="form-linha"><button class="cc-botao cc-botao-secundario" type="button" id="adendo">' + icone("mais") + "Criar adendo</button></div>" : "") +
          '<div class="mensagem" id="at-msg" role="status"></div>';
      // Prescrição
      var presc = a.prescricoes.map(function (x) {
        return "<li><div><b>" + esc(x.medicamento) + "</b>" + (x.uso_controlado ? ' <span class="cc-selo cc-selo-atencao">Controlado</span>' : "") +
          "<small>" + esc([x.dose, x.via, x.frequencia, x.duracao].filter(Boolean).join(" · ")) + "</small></div>" +
          (aberto ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-tirar="' + esc(x.id) + '" aria-label="Tirar ' + esc(x.medicamento) + '">Tirar</button>' : "") + "</li>";
      }).join("");
      var formPresc = aberto ? '<form id="form-presc" class="cc-campos form-item" novalidate><div class="cc-campos-3">' +
        '<div class="cc-campo"><label for="pr-med">Medicamento</label><input id="pr-med" maxlength="120" autocomplete="off" placeholder="Nome e concentração"></div>' +
        '<div class="cc-campo"><label for="pr-dose">Dose</label><input id="pr-dose" maxlength="60" placeholder="Ex.: 1 comprimido"></div>' +
        '<div class="cc-campo"><label for="pr-via">Via</label><input id="pr-via" maxlength="40" list="vias" placeholder="Oral"><datalist id="vias"><option value="Oral"><option value="Tópica"><option value="Otológica"><option value="Oftálmica"><option value="Subcutânea"><option value="Intramuscular"><option value="Intravenosa"></datalist></div>' +
        '<div class="cc-campo"><label for="pr-freq">Frequência</label><input id="pr-freq" maxlength="60" placeholder="Ex.: a cada 12 horas"></div>' +
        '<div class="cc-campo"><label for="pr-dur">Duração</label><input id="pr-dur" maxlength="60" placeholder="Ex.: 7 dias"></div>' +
        '<label class="cc-check"><input type="checkbox" id="pr-ctrl"> Uso controlado</label></div>' +
        '<div class="mensagem" id="pr-msg2" role="alert"></div><div><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="submit">' + icone("mais") + "Adicionar à receita</button></div></form>" : "";
      // Vacinas
      var vacs = a.vacinas_aplicadas.map(function (v) {
        return "<li><div><b>" + esc(v.vacina) + "</b>" + (v.rotina_registro ? ' <span class="cc-selo cc-selo-conexao">Na carteirinha</span>' : "") + "<small>" +
          esc(["aplicada em " + data(v.aplicada_em + "T12:00:00"), v.proxima_dose ? "próxima dose " + data(v.proxima_dose + "T12:00:00") : "", v.fabricante, v.lote ? "lote " + v.lote : ""].filter(Boolean).join(" · ")) + "</small></div></li>";
      }).join("");
      var formVac = aberto ? '<form id="form-vac" class="cc-campos form-item" novalidate><div class="cc-campos-3">' +
        '<div class="cc-campo" id="va-prod-caixa" hidden><label for="va-prod">Do estoque</label><select id="va-prod"></select></div>' +
        '<div class="cc-campo"><label for="va-nome">Vacina</label><input id="va-nome" maxlength="80" list="vacinas-lista" autocomplete="off" placeholder="Ex.: V10"><datalist id="vacinas-lista"><option value="V8"><option value="V10"><option value="Antirrábica"><option value="Gripe canina (tosse dos canis)"><option value="Giárdia"><option value="Leishmaniose"><option value="V3 felina"><option value="V4 felina"><option value="V5 felina"></datalist></div>' +
        '<div class="cc-campo"><label for="va-fab">Fabricante <span class="opcional">(opcional)</span></label><input id="va-fab" maxlength="60"></div>' +
        '<div class="cc-campo"><label for="va-lote">Lote <span class="opcional">(opcional)</span></label><input id="va-lote" maxlength="40"></div>' +
        '<div class="cc-campo"><label for="va-data">Aplicada em</label><input id="va-data" type="date" value="' + hojeIso() + '"></div>' +
        '<div class="cc-campo"><label for="va-prox">Próxima dose <span class="opcional">(opcional)</span></label><input id="va-prox" type="date"><div class="atalhos">' + [["21", "21 dias"], ["30", "30 dias"], ["ano", "1 ano"]].map(function (x) { return '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-prox="' + x[0] + '">' + x[1] + "</button>"; }).join("") + '</div></div></div>' +
        (p.pet ? '<p class="apoio">Este pet veio do Abanô. Se o tutor liberou as vacinas, ela vai para a carteirinha dele assim que for registrada' + (D.demo ? " (na conta real; a demonstração não envia nada)" : "") + ".</p>" : "") +
        '<div class="mensagem" id="va-msg" role="alert"></div><div><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="submit">' + icone("vacina") + "Registrar vacina</button></div></form>" : "";
      // Exames
      var exs = a.exames.map(linhaExame).join("");
      var formEx = aberto ? '<form id="form-ex" class="cc-campos form-item" novalidate><div class="cc-campos-3">' +
        '<div class="cc-campo"><label for="ex-nome">Exame</label><input id="ex-nome" maxlength="120" list="exames-lista" autocomplete="off" placeholder="Ex.: Hemograma completo"><datalist id="exames-lista"><option value="Hemograma completo"><option value="Bioquímico (função renal e hepática)"><option value="Urinálise"><option value="Parasitológico de fezes"><option value="Ultrassom abdominal"><option value="Raio-X de tórax"><option value="Eletrocardiograma"><option value="Citologia otológica"></datalist></div>' +
        '<div class="cc-campo"><label for="ex-cat">Tipo</label><select id="ex-cat">' + opcoes(CATEG_EXAME, "laboratorial") + "</select></div>" +
        '<div class="cc-campo"><label for="ex-lab">Laboratório <span class="opcional">(vazio = na clínica)</span></label><input id="ex-lab" maxlength="120"></div></div>' +
        '<div class="mensagem" id="ex-msg" role="alert"></div><div><button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="submit">' + icone("mais") + "Pedir exame</button></div></form>" : "";

      var receita = a.assinado_em && a.prescricoes.length ? receitaHtml(a, p, tutor, prof) : "";
      t.innerHTML = cab + aviso1 + '<div class="cc-cartao" id="at-saude"><p class="carregando">Carregando alergias e cuidados…</p></div>' + (aberto ? '<div id="at-antes"></div>' : "") +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Atendimento</h2>' + situacaoAtend(a) + "</div>" + clinica + "</div>" +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Receita</h2></div>' + (presc ? '<ul class="lista-itens">' + presc + "</ul>" : (aberto ? "" : '<p class="apoio">Sem prescrição.</p>')) + formPresc + "</div>" +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Vacinas</h2></div>' + (vacs ? '<ul class="lista-itens">' + vacs + "</ul>" : (aberto ? "" : '<p class="apoio">Nenhuma vacina neste atendimento.</p>')) + formVac + "</div>" +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Exames</h2></div>' + (exs ? '<ul class="lista-exames">' + exs + "</ul>" : (aberto ? "" : '<p class="apoio">Nenhum exame pedido neste atendimento.</p>')) + formEx + "</div>" +
        (a.cancelado_em ? "" : '<div class="cc-cartao" id="at-usados" hidden></div>') +
        (lancaConta() || veContas() ? '<div class="cc-cartao" id="at-conta"><p class="carregando">Carregando a conta…</p></div>' : "") +
        receita;

      var recarregar = function () { telaAtendimento(t, aid); };
      var saudeAgora = [];
      cartaoSaude($("at-saude"), p, function (l) { saudeAgora = l; });
      contaNoAtendimento(a); usadosNoAtendimento(a, p, function () { return saudeAgora; });
      ligarExames(t, function () { return aberto ? salvarAntes(function () { return Promise.resolve(); }, "ex-msg") : recarregar(); });
      if ($("imprimir")) $("imprimir").addEventListener("click", function () { window.print(); });
      if ($("adendo")) $("adendo").addEventListener("click", function () {
        var b = $("adendo"); ocupado(b, true, "Abrindo…");
        abrirAtendimento(p.id, { tipo: "adendo", original: a.id }).catch(function (e) { ocupado(b, false); aviso($("at-msg"), "erro", esc(traduzir(e))); });
      });
      if (!aberto) return;

      // Últimas consultas, para não precisar sair da tela
      D.prontuario(p.id).then(function (pr) {
        var l = pr.atendimentos.filter(function (x) { return x.id !== a.id && !x.cancelado_em; }).slice(0, 3), alvo = $("at-antes");
        if (!alvo || !l.length) return;
        alvo.innerHTML = '<details class="cc-cartao fila-fim"><summary>Últimas consultas <span class="cc-selo cc-selo-neutro">' + l.length + '</span></summary><ul class="linhas">' + l.map(function (x) {
          return '<li><div class="linha-info"><a class="cc-link" href="#atendimento/' + esc(x.id) + '"><b>' + esc(x.tipo === "adendo" ? "Adendo" : TIPOS_ATEND[x.tipo] || x.tipo) + "</b></a> · " + esc(data(x.realizado_em)) + "<small>" +
            esc([x.diagnostico ? "Diagnóstico: " + x.diagnostico : "", (x.prescricoes || []).length ? "Receita: " + x.prescricoes.map(function (y) { return y.medicamento; }).join(", ") : "", x.peso_kg ? String(x.peso_kg).replace(".", ",") + " kg" : ""].filter(Boolean).join(" · ") || "Sem diagnóstico registrado") + "</small></div></li>";
        }).join("") + "</ul></details>";
      }).catch(function () {});
      t.querySelectorAll("[data-ret]").forEach(function (b) { b.addEventListener("click", function () { $("at-ret").value = isoDia(somaDias(new Date(), Number(b.dataset.ret))); $("at-ret").dispatchEvent(new Event("input", { bubbles: true })); }); });

      function lerAtend(quieto) {
        var num = function (id) { var v = $(id).value.trim().replace(",", "."); return v ? Number(v) : null; };
        var peso = num("at-peso"), temp = num("at-temp");
        if (quieto) {   // salvando sozinho: campo que ainda está pela metade fica para depois
          if (peso != null && !(peso > 0 && peso < 1000)) peso = undefined;
          if (temp != null && !(temp > 25 && temp < 46)) temp = undefined;
        }
        if (peso != null && !(peso > 0 && peso < 1000)) { aviso($("at-msg"), "erro", "Confira o peso, em kg. Exemplo: 12,5"); $("at-peso").focus(); return null; }
        if (temp != null && !(temp > 25 && temp < 46)) { aviso($("at-msg"), "erro", "Confira a temperatura, em °C. Exemplo: 38,5"); $("at-temp").focus(); return null; }
        var ret = $("at-ret").value || null;
        if (quieto && ret && ret !== a.retorno_em && ret <= isoDia(a.realizado_em)) ret = undefined;
        if (ret && ret !== a.retorno_em && ret <= isoDia(a.realizado_em)) { aviso($("at-msg"), "erro", "O retorno precisa ser depois do atendimento."); $("at-ret").focus(); return null; }
        var fis = {};
        EXAME_FISICO.forEach(function (c) { var v = $("ef-" + c[0]).value.trim(); if (v) fis[c[0]] = v; });
        if ($("ef-obs").value.trim()) fis.obs = $("ef-obs").value.trim();
        return { tipo: $("at-tipo").value, peso_kg: peso, temperatura_c: temp, anamnese: $("at-anamnese").value.trim() || null,
          exame_fisico: Object.keys(fis).length ? fis : null, diagnostico: $("at-diag").value.trim() || null, conduta: $("at-conduta").value.trim() || null,
          retorno_em: ret, retorno_motivo: ret === undefined ? undefined : ret ? $("at-ret-mot").value.trim() || null : null };
      }
      // Salva sozinho: só o que mudou, alguns segundos depois de parar de escrever e ao sair da tela
      var salvo = {}, espera = null, emCurso = Promise.resolve();
      function anotar(d) { Object.keys(d).forEach(function (k) { if (d[k] !== undefined) salvo[k] = JSON.stringify(d[k]); }); }
      function mudou() {
        var d = lerAtend(true), m = {};
        Object.keys(d).forEach(function (k) { if (d[k] !== undefined && JSON.stringify(d[k]) !== salvo[k]) m[k] = d[k]; });
        if (("retorno_em" in m || "retorno_motivo" in m) && d.retorno_em !== undefined) { m.retorno_em = d.retorno_em; m.retorno_motivo = d.retorno_motivo; }
        return Object.keys(m).length ? m : null;
      }
      anotar(lerAtend(true));
      function salvarSozinho(saindo) {
        clearTimeout(espera);
        var m = mudou(); if (!m) return emCurso;
        var copia = Object.assign({}, m), antes = Object.assign({}, salvo); anotar(m);
        emCurso = emCurso.then(function () { return D.editarAtendimento(a.id, copia); }).then(function () {
          if ($("at-auto") && t.isConnected) $("at-auto").textContent = "Salvo sozinho às " + hora(new Date().toISOString()) + ".";
        }, function (e) {
          Object.keys(m).forEach(function (k) { salvo[k] = antes[k]; });
          if (saindo) window.alert("O que você escreveu por último no atendimento de " + p.nome + " não foi salvo. " + traduzir(e));
          else if ($("at-auto") && t.isConnected) { $("at-auto").textContent = "Não consegui salvar agora. Vou tentar de novo."; espera = setTimeout(salvarSozinho, 8000); }
        });
        return emCurso;
      }
      function pararDeSalvar() { clearTimeout(espera); guardar = null; return emCurso; }
      function vigiar() { guardar = salvarSozinho; guardar.mudou = mudou; }
      vigiar();
      $("form-atend").addEventListener("input", function () { clearTimeout(espera); espera = setTimeout(salvarSozinho, 3000); });
      // Remédio, vacina ou exame escrito e não adicionado sumiria ao assinar
      function esquecido() {
        var l = [["pr-med", "na receita", "Adicionar à receita"], ["va-nome", "em Vacinas", "Registrar vacina"], ["ex-nome", "em Exames", "Pedir exame"]].filter(function (x) { return $(x[0]).value.trim(); })[0];
        if (l) { aviso($("at-msg"), "atencao", "Você escreveu <b>" + esc($(l[0]).value.trim()) + "</b> " + l[1] + ", mas não tocou em <b>" + l[2] + "</b>. Adicione ou apague antes de assinar."); $(l[0]).focus(); }
        if (!l && $("us-prod") && $("us-prod").value) { l = true; aviso($("at-msg"), "atencao", "Você escolheu um produto em <b>Usado do estoque</b>, mas não tocou em <b>Adicionar</b>. Adicione ou volte para “Escolha” antes de assinar."); $("us-prod").focus(); }
        return !!l;
      }
      $("form-atend").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var d = lerAtend(), b = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        ocupado(b, true); clearTimeout(espera);
        emCurso.then(function () { return D.editarAtendimento(a.id, Object.assign({}, d)); }).then(function () { anotar(d); ocupado(b, false); aviso($("at-msg"), "sucesso", "<b>Rascunho salvo</b> às " + hora(new Date().toISOString()) + "."); })
          .catch(function (e) { ocupado(b, false); aviso($("at-msg"), "erro", esc(traduzir(e))); });
      });
      if ($("assinar")) $("assinar").addEventListener("click", function () {
        var d = lerAtend(), b = $("assinar");
        if (!d) return;
        if (!d.anamnese && !d.diagnostico && !d.conduta && !a.prescricoes.length && !a.vacinas_aplicadas.length) { aviso($("at-msg"), "erro", "O atendimento está vazio. Escreva pelo menos a anamnese, o diagnóstico ou a conduta."); return; }
        if (esquecido()) return;
        if (!window.confirm("Assinar o atendimento? Depois de assinado, ele não muda mais. Para acrescentar algo, será preciso criar um adendo.")) return;
        ocupado(b, true, "Assinando…");
        pararDeSalvar().then(function () { return D.editarAtendimento(a.id, d); }).then(function () { return D.assinarAtendimento(a.id); })
          .then(recarregar).catch(function (e) { if (!t.isConnected) return; vigiar(); ocupado(b, false); aviso($("at-msg"), "erro", esc(traduzir(e))); });
      });
      $("cancelar-at").addEventListener("click", function () {
        if (!window.confirm("Cancelar este atendimento? Ele continua no histórico como cancelado.")) return;
        var b = $("cancelar-at"); ocupado(b, true, "Cancelando…");
        pararDeSalvar().then(function () { return D.cancelarAtendimento(a.id); })
          .then(recarregar).catch(function (e) { if (!t.isConnected) return; vigiar(); ocupado(b, false); aviso($("at-msg"), "erro", esc(traduzir(e))); });
      });
      // Itens
      // A tela recarrega depois de cada item: antes, guarda o que já foi escrito no atendimento
      function salvarAntes(fn, msgId, b) {
        var d = lerAtend(); if (!d) { $("at-msg").scrollIntoView({ block: "center" }); return Promise.resolve(); }
        if (b) ocupado(b, true);
        return pararDeSalvar().then(function () { return D.editarAtendimento(a.id, d); }).then(fn).then(recarregar).catch(function (e) { if (!t.isConnected) return; vigiar(); if (b) ocupado(b, false); aviso($(msgId), "erro", esc(traduzir(e))); });
      }
      function enviarItem(form, msgId, pedido) { salvarAntes(pedido, msgId, form.querySelector("button[type=submit]")); }
      $("form-presc").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var med = $("pr-med").value.trim();
        if (!med) { aviso($("pr-msg2"), "erro", "Preencha o medicamento."); $("pr-med").focus(); return; }
        var al = alergiaAoRemedio(saudeAgora, med);
        if (al && !window.confirm("Atenção: " + p.nome + " tem alergia registrada: " + al.descricao + ". Incluir " + med + " na receita mesmo assim?")) { $("pr-med").focus(); return; }
        enviarItem(ev.target, "pr-msg2", function () { return D.criarPrescricao(estado.empresa.id, { atendimento: a.id, medicamento: med, dose: $("pr-dose").value.trim() || null, via: $("pr-via").value.trim() || null,
          frequencia: $("pr-freq").value.trim() || null, duracao: $("pr-dur").value.trim() || null, uso_controlado: $("pr-ctrl").checked }); });
      });
      t.querySelectorAll("[data-tirar]").forEach(function (b) {
        b.addEventListener("click", function () { salvarAntes(function () { return D.removerPrescricao(b.dataset.tirar); }, "pr-msg2", b); });
      });
      t.querySelectorAll("[data-prox]").forEach(function (b) {
        b.addEventListener("click", function () {
          var x = deIsoDia($("va-data").value || hojeIso());
          if (b.dataset.prox === "ano") x.setFullYear(x.getFullYear() + 1); else x = somaDias(x, Number(b.dataset.prox));
          $("va-prox").value = isoDia(x);
        });
      });
      // Vacina do estoque: preenche nome, fabricante e o lote que vence antes; ao registrar, dá baixa em 1
      var vacsEst = [];
      produtosAtivos(a.unidade).then(function (l) {
        vacsEst = l.filter(function (x) { return x.categoria === "vacina"; });
        if (!t.isConnected || !vacsEst.length) return;
        $("va-prod").innerHTML = '<option value="">Não dar baixa</option>' + vacsEst.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.nome + " · " + temTxt(x)) + "</option>"; }).join("");
        $("va-prod-caixa").hidden = false;
        $("va-prod").addEventListener("change", function () {
          var x = vacsEst.filter(function (y) { return y.id === $("va-prod").value; })[0]; if (!x) return;
          $("va-nome").value = x.nome.replace(/^vacina /i, "").slice(0, 80); $("va-fab").value = (x.marca || "").slice(0, 60); $("va-lote").value = x.lote || "";
        });
        $("va-nome").addEventListener("change", function () {   // escreveu o nome de uma que está no estoque
          var n = semAcento($("va-nome").value).replace(/^vacina /, ""), x = !$("va-prod").value && vacsEst.filter(function (y) { return y.saldo > 0 && semAcento(y.nome).replace(/^vacina /, "") === n; })[0];
          if (x) { $("va-prod").value = x.id; if (!$("va-fab").value) $("va-fab").value = x.marca || ""; if (!$("va-lote").value) $("va-lote").value = x.lote || ""; }
        });
      });
      $("form-vac").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var nome = $("va-nome").value.trim(), ap = $("va-data").value, prox = $("va-prox").value;
        if (!nome) { aviso($("va-msg"), "erro", "Preencha a vacina."); $("va-nome").focus(); return; }
        if (!ap || ap > hojeIso()) { aviso($("va-msg"), "erro", "A data de aplicação não pode ser no futuro."); $("va-data").focus(); return; }
        if (prox && prox <= ap) { aviso($("va-msg"), "erro", "A próxima dose precisa ser depois da aplicação."); $("va-prox").focus(); return; }
        var est = vacsEst.filter(function (x) { return x.id === $("va-prod").value; })[0], velho = est && est.lote_validade && est.lote_validade < ap && $("va-lote").value.trim() === (est.lote || "");
        if (!window.confirm((velho ? "ATENÇÃO: o lote " + (est.lote || "escolhido") + " venceu em " + diaTexto(est.lote_validade) + ".\n\n" : "") + "Registrar a vacina " + nome + "? O registro de vacina não pode ser apagado depois.")) return;
        enviarItem(ev.target, "va-msg", function () { return D.criarVacina(estado.empresa.id, Object.assign({ atendimento: a.id, paciente: p.id, vacina: nome, fabricante: $("va-fab").value.trim() || null,
          lote: $("va-lote").value.trim() || null, aplicada_em: ap, proxima_dose: prox || null }, est ? { produto: est.id } : {})); });
      });
      $("form-ex").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var nome = $("ex-nome").value.trim();
        if (nome.length < 2) { aviso($("ex-msg"), "erro", "Preencha o nome do exame."); $("ex-nome").focus(); return; }
        enviarItem(ev.target, "ex-msg", function () { return D.pedirExame(estado.empresa.id, { atendimento: a.id, paciente: p.id, unidade: a.unidade, nome: nome, categoria: $("ex-cat").value, laboratorio: $("ex-lab").value.trim() || null }); });
      });
    }).catch(function (e) { falhou(t, "Atendimento", e); });
  }

  // Receita para imprimir (só aparece na impressão)
  function receitaHtml(a, p, tutor, prof) {
    var e = estado.empresa, u = estado.unidades.filter(function (x) { return x.id === a.unidade; })[0] || {};
    var temControlado = a.prescricoes.some(function (x) { return x.uso_controlado; });
    return '<section id="receita" aria-hidden="true"><header><h1>' + esc(e.nome) + "</h1><p>" + esc([u.endereco, [u.cidade || e.cidade, u.estado || e.estado].filter(Boolean).join("/"), telefone(String(u.whatsapp || e.whatsapp || "").replace(/^55/, ""))].filter(Boolean).join(" · ")) + "</p></header>" +
      "<h2>Receituário" + (temControlado ? " (contém medicamento de uso controlado)" : "") + "</h2>" +
      '<dl class="receita-dados"><div><dt>Paciente</dt><dd>' + esc(p.nome) + " · " + esc([ESPECIES[p.especie], p.raca, SEXOS[p.sexo], idade(p)].filter(Boolean).join(" · ")) + "</dd></div>" +
      "<div><dt>Tutor</dt><dd>" + esc(tutor.nome || "") + "</dd></div><div><dt>Data</dt><dd>" + esc(data(a.assinado_em)) + "</dd></div></dl>" +
      "<ol>" + a.prescricoes.map(function (x) { return "<li><b>" + esc(x.medicamento) + "</b>" + (x.uso_controlado ? " (uso controlado)" : "") + "<br>" + esc([x.dose, x.via ? "via " + x.via.toLowerCase() : "", x.frequencia, x.duracao ? "por " + x.duracao : ""].filter(Boolean).join(", ")) + "</li>"; }).join("") + "</ol>" +
      (a.conduta ? "<p><b>Orientações:</b> " + esc(a.conduta) + "</p>" : "") + (a.retorno_em ? "<p><b>Retorno:</b> " + esc(diaTexto(a.retorno_em)) + "</p>" : "") +
      '<div class="assinatura"><span></span><p>' + esc(prof.nome || "") + (prof.crmv ? " · CRMV " + esc(prof.crmv) : "") + "</p><small>Assinado eletronicamente no Abanô Care em " + esc(dataHora(a.assinado_em)) + "</small></div></section>";
  }

  // ---------- Sair ----------
  function sair(ev) {
    if (ev) ev.preventDefault();
    if (D.demo && !confirm("Sair da demonstração? Os dados de teste deste navegador serão apagados.")) return;
    localStorage.removeItem("care-empresa");
    var antes = guardar ? guardar(true) : null; guardar = null;
    Promise.resolve(antes).then(function () { return D.sair(); }).then(function () { location.replace(D.demo ? "/care/" : "/care/painel/"); });
  }
  document.querySelectorAll("[data-sair]").forEach(function (a) { a.addEventListener("click", sair); });
  $("sair-demo").addEventListener("click", sair);
  $("bv-lista").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-convite]"); if (b) responderConvite(b);
  });

  iniciar();
})();
