/* Abanô Care: painel da clínica (etapa 1: entrar, cadastrar a clínica, equipe, unidades e dados).
   Os dados passam por window.CareDados (dados.js), que tem a versão real e a de demonstração. */
(function () {
  "use strict";

  var D = window.CareDados;
  var $ = function (id) { return document.getElementById(id); };
  var estado = { eu: null, empresas: [], empresa: null, unidades: [], unidade: null, equipe: [], convites: [] };

  var TIPOS = { clinica: "Clínica veterinária", hospital: "Hospital veterinário", petshop: "Pet shop", banho_tosa: "Banho e tosa", adestramento: "Adestramento", hospedagem: "Hotel e hospedagem", outro: "Outro" };
  var PAPEIS = { dono: "Dono", admin: "Administração", veterinario: "Veterinário(a)", auxiliar: "Auxiliar", recepcao: "Recepção", groomer: "Banho e tosa", adestrador: "Adestramento", financeiro: "Financeiro" };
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
    if (c === "42501" || m.indexOf("row-level security") > -1 || m.indexOf("permission denied") > -1) return "Seu papel na equipe não permite isso.";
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
  function meuPapel() {
    var m = estado.equipe.filter(function (q) { return q.usuario === estado.eu.id; })[0];
    return m ? m.papel : null;
  }
  function gestor() { return ["dono", "admin"].indexOf(meuPapel()) > -1; }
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
          ? "<p>O painel de <b>" + esc(TIPOS[e.tipo]) + "</b> está pronto: agenda, clientes e pacientes, prontuário com receita, vacinas e exames.</p><p>Próximo passo: chamar a equipe e cadastrar os serviços. O painel mostra o caminho.</p>"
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
  var MENU_BASE = [["inicio", "casa", "Início"], ["agenda", "agenda", "Agenda"], ["clientes", "pessoas", "Clientes"]];
  var BREVE = {
    clinica: [["Financeiro", "financeiro"], ["Estoque", "estoque"]],
    hospedagem: [["Reservas", "agenda"], ["Check-in / Check-out", "entrar"], ["Rotina dos pets", "pata"], ["Financeiro", "financeiro"]],
    banho_tosa: [["Pacotes", "estoque"], ["Financeiro", "financeiro"]],
    petshop: [["Vendas", "loja"], ["Estoque", "estoque"], ["Financeiro", "financeiro"]],
    adestramento: [["Planos e turmas", "capelo"], ["Financeiro", "financeiro"]],
    outro: [["Financeiro", "financeiro"]]
  };
  function montarMenu() {
    var seg = segmentoDe(estado.empresa.tipo), clin = seg === "clinica";
    var link = function (tela, ic, rot) { return '<a href="#' + tela + '" data-tela="' + tela + '"><svg class="cc-icone" aria-hidden="true"><use href="#i-' + ic + '"/></svg>' + rot + "</a>"; };
    var html = MENU_BASE.map(function (m) { return link(m[0], m[1], m[2]); }).join("") +
      link("pacientes", "pata", clin ? "Pacientes" : "Pets") +
      (clin ? link("atendimentos", "prontuario", "Atendimentos") : "") +
      link("conexao", "conexao", "Conexão Abanô") +
      BREVE[seg].map(function (b) { return '<a class="breve" aria-disabled="true" tabindex="-1"><svg class="cc-icone" aria-hidden="true"><use href="#i-' + b[1] + '"/></svg>' + b[0] + '<span class="tag">Em breve</span></a>'; }).join("") +
      '<span class="cc-menu-grupo">Gestão</span>' +
      link("servicos", "relatorio", "Serviços") + link("equipe", "equipe", "Equipe") + link("unidades", "predio", "Unidades") +
      link("clinica", "hospital", clin ? "Dados da clínica" : "Dados da empresa");
    $("menu-itens").innerHTML = html;
    document.querySelectorAll("#menu a").forEach(function (l) { l.title = l.textContent.replace("Em breve", " (em breve)").trim(); });
  }

  // ---------- Painel ----------
  function abrirEmpresa() {
    localStorage.setItem("care-empresa", estado.empresa.id);
    return Promise.all([D.unidades(estado.empresa.id), D.equipe(estado.empresa.id)]).then(function (r) {
      estado.unidades = r[0]; estado.equipe = r[1];
      var guardada = localStorage.getItem("care-unidade-" + estado.empresa.id);
      var ativas = estado.unidades.filter(function (u) { return u.ativa; });
      estado.unidade = ativas.filter(function (u) { return u.id === guardada; })[0] || ativas[0] || null;
      montarBarra();
      montarMenu();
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
    var iniciais = String(estado.eu.nome || "?").trim().split(/\s+/).map(function (x) { return x.charAt(0); }).slice(0, 2).join("").toUpperCase();
    $("quem").innerHTML = '<span class="quem-texto"><b>' + esc(estado.eu.nome) + "</b>" + esc(PAPEIS[meuPapel()] || "") + " · " + esc(estado.empresa.nome) + '</span><span class="avatar" aria-hidden="true">' + esc(iniciais) + "</span>";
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

  var TELAS = { inicio: telaInicio, equipe: telaEquipe, unidades: telaUnidades, clinica: telaClinica,
    clientes: telaClientes, cliente: telaCliente, agenda: telaAgenda, servicos: telaServicos, atendimentos: telaAtendimentos, atendimento: telaAtendimento, pacientes: telaPacientes, paciente: telaPaciente, conexao: telaConexao };
  var MENU_DE = { cliente: "clientes", paciente: "pacientes", atendimento: "atendimentos" };
  function rota() {
    var partes = location.hash.slice(1).split("/"), nome = partes[0], param = partes[1] ? decodeURIComponent(partes[1]) : null;
    if (!TELAS[nome] || ((nome === "cliente" || nome === "paciente" || nome === "atendimento") && !param)) nome = "inicio";
    if (!ehClinica() && (nome === "atendimentos" || nome === "atendimento")) nome = "inicio";
    var doMenu = MENU_DE[nome] || nome;
    document.querySelectorAll("#menu a[data-tela]").forEach(function (a) {
      if (a.dataset.tela === doMenu) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    fecharMenu();
    window.scrollTo(0, 0);
    TELAS[nome]($("tela"), param);
  }
  window.addEventListener("hashchange", function () { if (!$("painel").hidden) { rota(); $("tela").focus(); } });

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

  // Tela: Início
  function telaInicio(t) {
    var clin = ehClinica(), primeiro = String(estado.eu.nome || "").split(" ")[0];
    var hoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    var pendentes = estado.equipe.filter(function (q) { return q.pendente; }).length;
    var convidou = estado.equipe.length > 1;
    var cartao = function (ic, rot, valor, sub, href) {
      return '<a class="kpi" href="' + href + '"><span class="kpi-icone">' + icone(ic) + "</span><span><small>" + rot + "</small><strong>" + valor + "</strong>" + (sub ? "<em>" + sub + "</em>" : "") + "</span></a>";
    };
    t.innerHTML = '<div class="cabeca boas"><div><p class="sobre">' + esc(hoje.charAt(0).toUpperCase() + hoje.slice(1)) + '</p><h1>Olá, ' + esc(primeiro) + '! <span aria-hidden="true">👋</span></h1>' +
      "<p class=\"resumo\">Aqui está o resumo " + (clin ? "da sua clínica" : "da sua empresa") + " hoje.</p></div></div>" +
      (estado.convites.length ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Convites para outras equipes</h2></div><div class="lista-convites">' + listaConvites() + "</div></div>" : "") +
      (clin ? "" : '<div class="cc-alerta cc-alerta-info">' + icone(SEGMENTOS[segmentoDe(estado.empresa.tipo)].icone) + "<span><b>O painel de " + esc(SEGMENTOS[segmentoDe(estado.empresa.tipo)].nome) + " está em construção.</b> Agenda, clientes e pets, Conexão Abanô, serviços e equipe já funcionam. O que é próprio do seu ramo aparece no menu como Em breve.</span></div>") +
      '<div class="kpis" id="kpis"><div class="carregando">Carregando o resumo…</div></div>' +
      '<div class="inicio-grade"><section class="cc-cartao"><div class="cc-cartao-topo"><h2>' + (clin ? "Próximos atendimentos" : "Próximos horários") + '</h2><a class="cc-link" href="#agenda">Ver agenda</a></div><div id="proximos"></div></section>' +
      '<section class="cc-cartao"><div class="cc-cartao-topo"><h2>Avisos e lembretes</h2></div><div id="avisos"></div></section></div>' +
      '<div id="passos"></div>';

    var de = new Date(); de.setHours(0, 0, 0, 0); var ate = new Date(de.getTime() + 864e5);
    var vazio = function () { return Promise.resolve(null); };
    Promise.all([
      estado.unidade ? D.agenda(estado.empresa.id, estado.unidade.id, de.toISOString(), ate.toISOString()) : Promise.resolve([]),
      D.pacientes(estado.empresa.id).catch(function () { return []; }),
      D.clientes(estado.empresa.id).catch(function () { return []; }),
      D.servicos(estado.empresa.id).catch(function () { return []; }),
      clinico() ? D.lembretes(estado.empresa.id).catch(vazio) : vazio()
    ]).then(function (r) {
      if (!$("kpis")) return;
      var ag = r[0].filter(function (a) { return ["cancelado", "faltou"].indexOf(a.status) < 0; });
      var abertos = ag.filter(function (a) { return a.status !== "concluido"; });
      var pac = r[1].filter(function (p) { return !p.obito_em; }), cli = r[2], serv = r[3].filter(function (x) { return x.ativo !== false; }), lem = r[4];
      var em7 = new Date(de.getTime() + 7 * 864e5).toISOString().slice(0, 10);
      var vac7 = lem ? lem.vacinas.filter(function (v) { return v.proxima_dose <= em7; }) : [];
      $("kpis").innerHTML = cartao("agenda", "Agenda de hoje", ag.length, ag.length === 1 ? "horário" : "horários", "#agenda") +
        (clin
          ? cartao("pata", "Pacientes", pac.length, "cadastrados", "#pacientes") +
            (lem ? cartao("vacina", "Vacinas a vencer", lem.vacinas.length, "nos próximos 30 dias", "#pacientes") + cartao("prontuario", "Exames aguardando", lem.exames.length, "sem resultado", "#atendimentos")
                 : cartao("pessoas", "Clientes", cli.length, "tutores", "#clientes") + cartao("relatorio", "Serviços", serv.length, "ativos", "#servicos"))
          : cartao("pessoas", "Clientes", cli.length, "tutores", "#clientes") + cartao("pata", "Pets", pac.length, "cadastrados", "#pacientes") + cartao("relatorio", "Serviços", serv.length, "ativos", "#servicos"));

      $("proximos").innerHTML = abertos.length ? '<ul class="proximos">' + abertos.slice(0, 6).map(function (a) {
        var p = a.pacientes || {}, nome = p.nome || "Paciente";
        return '<li><a href="' + (p.id ? "#paciente/" + esc(p.id) : "#agenda") + '"><span class="hora">' + esc(hora(a.inicio)) + '</span><span class="foto" aria-hidden="true">' + esc(nome.charAt(0).toUpperCase()) + "</span>" +
          '<span class="quem-pet"><b>' + esc(nome) + "</b><small>" + esc((a.servicos && a.servicos.nome) || "Horário") + (p.clientes ? " · " + esc(p.clientes.nome) : "") + "</small></span>" +
          '<span class="cc-selo cc-selo-' + (SELO_STATUS[a.status] || "info") + '">' + esc(STATUS[a.status] || a.status) + "</span>" + icone("seta-dir") + "</a></li>";
      }).join("") + "</ul>"
        : '<p class="vazio-txt">' + (ag.length ? "Todos os horários de hoje já foram concluídos. 🐾" : "Nenhum horário marcado para hoje.") + ' <a href="#agenda">Abrir a agenda</a></p>';

      var avisos = [];
      if (vac7.length) avisos.push(["erro", "vacina", vac7.length + (vac7.length > 1 ? " vacinas vencendo" : " vacina vencendo") + " em 7 dias", vac7.slice(0, 3).map(function (v) { return (v.pacientes ? v.pacientes.nome : "") + " · " + v.vacina + " em " + data(v.proxima_dose); }).join("<br>")]);
      if (lem && lem.exames.length) avisos.push(["info", "prontuario", lem.exames.length + (lem.exames.length > 1 ? " exames aguardando resultado" : " exame aguardando resultado"), lem.exames.slice(0, 3).map(function (e) { return (e.pacientes ? e.pacientes.nome : "") + " · " + e.nome; }).join("<br>")]);
      if (gestor() && pendentes) avisos.push(["atencao", "equipe", pendentes + (pendentes > 1 ? " convites da equipe pendentes" : " convite da equipe pendente"), "A pessoa aceita ao entrar no Abanô Care."]);
      if (gestor() && !serv.length) avisos.push(["atencao", "relatorio", "Cadastre os serviços", "Eles definem o tamanho dos horários na agenda."]);
      if (estado.empresa.plano === "teste") avisos.push(["info", "sino", "Plano Teste", "Desde " + data(estado.empresa.plano_desde) + "."]);
      $("avisos").innerHTML = avisos.length ? '<ul class="avisos">' + avisos.map(function (v) {
        return '<li class="aviso-' + v[0] + '"><span class="av-icone">' + icone(v[1]) + "</span><span><b>" + esc(v[2]) + "</b><small>" + v[3].split("<br>").map(esc).join("<br>") + "</small></span></li>";
      }).join("") + "</ul>" : '<p class="vazio-txt">Nada pendente por aqui. 🐾</p>';

      var feitos = [true, convidou, cli.length > 0, serv.length > 0];
      if (gestor() && feitos.indexOf(false) > -1) {
        var passo = function (feito, n, titulo, texto, link) {
          return '<li class="' + (feito ? "feito" : "") + '"><span class="num">' + (feito ? "✓" : n) + "</span><div><b>" + titulo + "</b><small>" + texto + (link ? " " + link : "") + "</small></div></li>";
        };
        $("passos").innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Primeiros passos</h2><span class="cc-selo cc-selo-info">' + feitos.filter(Boolean).length + " de 4</span></div><ol class=\"passos\">" +
          passo(true, 1, clin ? "Cadastrar a clínica" : "Cadastrar a empresa", "Feito. Confira os dados quando quiser.", '<a href="#clinica">' + (clin ? "Dados da clínica" : "Dados da empresa") + "</a>") +
          passo(convidou, 2, "Convidar a equipe", "Cada pessoa entra com a própria Conta Abanô e aceita o convite.", '<a href="#equipe">Equipe</a>') +
          passo(cli.length > 0, 3, clin ? "Cadastrar clientes e pacientes" : "Cadastrar clientes e pets", "Cadastre à mão ou traga tutor e pets que já estão no Abanô, com autorização do tutor.", '<a href="#clientes">Clientes</a> · <a href="#conexao">Conexão Abanô</a>') +
          passo(serv.length > 0, 4, "Cadastrar os serviços", clin ? "Na agenda, o botão Atender abre o prontuário do paciente." : "Os serviços definem o tamanho de cada horário na agenda.", '<a href="#servicos">Serviços</a> · <a href="#agenda">Agenda</a>') +
          "</ol></div>";
      }
    }).catch(function (e) { if ($("kpis")) $("kpis").innerHTML = '<div class="cc-alerta cc-alerta-erro">' + esc(traduzir(e)) + "</div>"; });
  }


  // Tela: Equipe
  function telaEquipe(t) {
    var pode = gestor();
    var papeisConvite = Object.assign({}, PAPEIS);
    if (meuPapel() !== "dono") delete papeisConvite.dono;
    var linhas = estado.equipe.map(function (q) {
      var eu = q.usuario === estado.eu.id;
      var mexe = pode && !eu && (q.papel !== "dono" || meuPapel() === "dono");
      var status = q.pendente ? '<span class="cc-selo cc-selo-atencao">Convite pendente</span>' : q.ativo ? '<span class="cc-selo cc-selo-sucesso">Ativo</span>' : '<span class="cc-selo cc-selo-neutro">Inativo</span>';
      var papel = mexe ? '<label class="so-leitor" for="p-' + esc(q.usuario) + '">Papel de ' + esc(q.nome) + '</label><select id="p-' + esc(q.usuario) + '" data-papel="' + esc(q.usuario) + '">' + opcoes(meuPapel() === "dono" ? PAPEIS : papeisConvite, q.papel) + "</select>" : esc(PAPEIS[q.papel] || q.papel);
      var acoes = "";
      if (mexe) {
        acoes = q.pendente
          ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-remover="' + esc(q.usuario) + '" aria-label="Cancelar o convite de ' + esc(q.nome) + '">Cancelar</button>'
          : '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-ativo="' + esc(q.usuario) + '">' + (q.ativo ? "Desativar" : "Reativar") + "</button>";
      }
      var clinico = ["dono", "admin", "veterinario"].indexOf(q.papel) > -1;
      var crmv = !clinico ? '<span class="sem">—</span>'
        : pode && (q.papel !== "dono" || meuPapel() === "dono")
          ? '<label class="so-leitor" for="cr-' + esc(q.usuario) + '">CRMV de ' + esc(q.nome) + '</label><input class="crmv" id="cr-' + esc(q.usuario) + '" data-crmv="' + esc(q.usuario) + '" maxlength="20" placeholder="Ex.: SP-12345" value="' + esc(q.crmv || "") + '">'
          : esc(q.crmv || "—");
      return "<tr><td><b>" + esc(q.nome) + (eu ? " (você)" : "") + "</b><small>" + (q.arroba ? "@" + esc(q.arroba) : "") + "</small></td><td>" + papel + "</td><td>" + crmv + "</td><td>" + status + "</td><td class=\"data\">" + data(q.desde) + '</td><td class="acoes">' + acoes + "</td></tr>";
    }).join("");
    t.innerHTML = cabeca(estado.empresa.nome, "Equipe") +
      (pode ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Convidar alguém</h2></div>' +
        '<form id="form-convite" class="cc-campos" novalidate><div class="form-linha">' +
        '<div class="cc-campo"><label for="c-contato">E-mail ou @usuario da Conta Abanô</label><input id="c-contato" autocomplete="off" placeholder="nome@exemplo.com ou @usuario"></div>' +
        '<div class="cc-campo curto"><label for="c-papel">Papel</label><select id="c-papel">' + opcoes(papeisConvite, "veterinario") + "</select></div>" +
        '<button class="cc-botao cc-botao-principal" type="submit">' + icone("mais") + "Convidar</button></div>" +
        '<div class="mensagem" id="c-msg" role="status"></div>' +
        '<p class="ajuda" style="margin:0;font-size:14px;color:var(--texto-apoio)">A pessoa precisa ter Conta Abanô. Ela vê o convite quando entrar no Abanô Care e só passa a ter acesso depois de aceitar.</p></form></div>'
        : '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>Só o dono e a administração convidam, mudam papéis e cadastram o CRMV.</span></div>") +
      (pode ? '<p class="ajuda-crmv">O CRMV sai na receita impressa e na assinatura do atendimento. Digite e saia do campo para salvar.</p>' : "") +
      '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Pessoa</th><th>Papel</th><th>CRMV</th><th>Status</th><th>Desde</th><th><span class="so-leitor">Ações</span></th></tr></thead><tbody>' + linhas + "</tbody></table></div>" +
      '<div class="mensagem" id="eq-msg" role="alert"></div>';

    var form = $("form-convite");
    if (form) form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var contato = $("c-contato").value.trim(), botao = form.querySelector("button[type=submit]");
      var valido = /^@[a-z0-9_.]{2,30}$/i.test(contato) || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contato);
      $("c-contato").parentNode.classList.toggle("com-erro", !valido);
      if (!valido) { aviso($("c-msg"), "erro", "Digite um e-mail ou um @usuario, por exemplo @dra.paula."); $("c-contato").focus(); return; }
      ocupado(botao, true, "Convidando…");
      D.convidar(estado.empresa.id, contato, $("c-papel").value).then(function (m) {
        return D.equipe(estado.empresa.id).then(function (q) {
          estado.equipe = q; telaEquipe(t); aviso($("c-msg"), "sucesso", esc(m));
        });
      }).catch(function (e) { ocupado(botao, false); aviso($("c-msg"), "erro", esc(traduzir(e))); });
    });

    function depois(p, ok) {
      p.then(function () { return D.equipe(estado.empresa.id); })
        .then(function (q) { estado.equipe = q; telaEquipe(t); if (ok) aviso($("eq-msg"), "sucesso", ok); })
        .catch(function (e) { aviso($("eq-msg"), "erro", esc(traduzir(e))); });
    }
    t.querySelectorAll("[data-papel]").forEach(function (s) {
      s.addEventListener("change", function () { depois(D.mudarMembro(estado.empresa.id, s.dataset.papel, { papel: s.value })); });
    });
    t.querySelectorAll("[data-crmv]").forEach(function (inp) {
      inp.addEventListener("change", function () {
        var v = inp.value.trim().toUpperCase().replace(/\s+/g, " ");
        if (v && !/^[A-Z]{2}[- ]?\d{1,7}$/.test(v)) {
          aviso($("eq-msg"), "erro", "Confira o CRMV: a sigla do estado e o número, por exemplo SP-12345."); inp.focus(); return;
        }
        depois(D.mudarMembro(estado.empresa.id, inp.dataset.crmv, { crmv: v || null }), "CRMV salvo.");
      });
    });
    t.querySelectorAll("[data-ativo]").forEach(function (b) {
      b.addEventListener("click", function () {
        var q = estado.equipe.filter(function (x) { return x.usuario === b.dataset.ativo; })[0];
        if (q.ativo && !confirm("Desativar " + q.nome + "? A pessoa perde o acesso ao painel até ser reativada.")) return;
        depois(D.mudarMembro(estado.empresa.id, q.usuario, { ativo: !q.ativo }));
      });
    });
    t.querySelectorAll("[data-remover]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (!confirm("Cancelar este convite?")) return;
        depois(D.removerMembro(estado.empresa.id, b.dataset.remover));
      });
    });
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
        (business ? "" : '<div class="cc-alerta cc-alerta-info" style="margin-bottom:16px">' + icone("predio") + "<span><b>Mais de uma unidade é do plano Business.</b> A agenda, o estoque e o financeiro passam a ser separados por unidade. Para mudar de plano, fale com a gente em <a href=\"mailto:contato@abano.com.br\">contato@abano.com.br</a>.</span></div>") +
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

  // Tela: Dados da clínica
  function telaClinica(t) {
    var e = estado.empresa, pode = gestor();
    var zap = String(e.whatsapp || "").replace(/^55/, "");
    var plano = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Plano</h2><span class="cc-selo cc-selo-info">' + esc(PLANOS[e.plano] || e.plano) + "</span></div>" +
      "<p style=\"font-size:14px;color:var(--texto-apoio)\">Start para quem está começando, Pro para a gestão completa e Business para várias unidades. Para mudar de plano, fale com a gente em <a href=\"mailto:contato@abano.com.br\">contato@abano.com.br</a>.</p></div>";
    if (!pode) {
      t.innerHTML = cabeca("Empresa", ehClinica() ? "Dados da clínica" : "Dados da empresa") +
        '<div class="cc-cartao"><dl class="dl"><dt>Nome</dt><dd>' + esc(e.nome) + "</dd><dt>Tipo</dt><dd>" + esc(TIPOS[e.tipo] || e.tipo) + "</dd><dt>WhatsApp</dt><dd>" + esc(telefone(zap)) + "</dd><dt>Cidade</dt><dd>" + esc(e.cidade || "") + (e.estado ? "/" + esc(e.estado) : "") + "</dd></dl></div>" + plano;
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
      '<div><button class="cc-botao cc-botao-principal" type="submit">Salvar</button></div></form></div>' + plano +
      '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Exportar os dados da clínica</h2></div>' +
      '<p class="exportar-texto">Os dados são da clínica. Baixe quando quiser: para guardar uma cópia, usar em outro programa ou levar para outro sistema.</p>' +
      '<div class="exportar-botoes">' +
      '<button class="cc-botao cc-botao-secundario" type="button" data-exportar="clientes">Clientes e pacientes <span>planilha</span></button>' +
      '<button class="cc-botao cc-botao-secundario" type="button" data-exportar="agenda">Agenda <span>planilha</span></button>' +
      '<button class="cc-botao cc-botao-secundario" type="button" data-exportar="vacinas">Vacinas e exames <span>planilha</span></button>' +
      '<button class="cc-botao cc-botao-secundario" type="button" data-exportar="prontuarios">Prontuários <span>PDF</span></button></div>' +
      '<div class="mensagem" id="x-msg" role="status"></div>' +
      '<p class="exportar-texto">As planilhas abrem no Excel e no Google Planilhas. Os prontuários abrem numa página pronta para imprimir: escolha <b>Salvar como PDF</b> na janela de impressão.</p></div>';

    t.querySelectorAll("[data-exportar]").forEach(function (b) {
      b.addEventListener("click", function () { exportar(b.dataset.exportar, b); });
    });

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

  // ---------- Exportação dos dados da clínica ----------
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
    D.exportar(estado.empresa.id).then(function (x) {
      var clientes = {}, pacientes = {}, pessoas = {};
      x.clientes.forEach(function (c) { clientes[c.id] = c; });
      x.pacientes.forEach(function (p) { pacientes[p.id] = p; });
      estado.equipe.forEach(function (q) { pessoas[q.usuario] = q; });
      var nomeProf = function (id) { return id && pessoas[id] ? pessoas[id].nome : ""; };
      var tutorDe = function (pid) { var p = pacientes[pid]; return p && clientes[p.cliente] ? clientes[p.cliente].nome : ""; };
      var pacNome = function (pid) { return pacientes[pid] ? pacientes[pid].nome : ""; };
      var simNao = function (v) { return v === true ? "Sim" : v === false ? "Não" : ""; };
      var total = 0;
      if (tipo === "clientes") {
        var linhas = [];
        x.clientes.forEach(function (c) {
          var pets = x.pacientes.filter(function (p) { return p.cliente === c.id; });
          var dc = [c.nome, telefone(String(c.whatsapp || "").replace(/^55/, "")), c.email, c.cpf, c.endereco, c.cidade, c.estado, c.observacoes, c.tutor ? "Sim" : "Não", data(c.criado_em)];
          if (!pets.length) linhas.push(dc.concat(["", "", "", "", "", "", "", "", "", "", ""]));
          pets.forEach(function (p) {
            linhas.push(dc.concat([p.nome, ESPECIES[p.especie] || p.especie, p.raca, SEXOS[p.sexo] || "", diaTexto(p.nascimento) || p.idade_tutor || "", simNao(p.castrado), p.microchip, p.pelagem, p.tipo_sanguineo, diaTexto(p.obito_em), p.observacoes]));
          });
        });
        total = linhas.length;
        planilha(nomeArquivo("clientes-e-pacientes", "csv"), ["Tutor", "WhatsApp", "E-mail", "CPF", "Endereço", "Cidade", "Estado", "Observações do tutor", "Veio do Abanô", "Cliente desde",
          "Animal", "Espécie", "Raça", "Sexo", "Nascimento ou idade", "Castrado", "Microchip", "Pelagem", "Tipo sanguíneo", "Óbito", "Observações do animal"], linhas);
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
        x.exames.forEach(function (e) {
          lv.push(["Exame", data(e.solicitado_em), pacNome(e.paciente), tutorDe(e.paciente), e.nome, [CATEG_EXAME[e.categoria] || e.categoria, e.laboratorio].filter(Boolean).join(" · "),
            (STATUS_EXAME[e.status] || [e.status])[0] + (e.resultado_em ? " em " + data(e.resultado_em) : ""), e.resultado, nomeProf(e.solicitado_por)]);
        });
        total = lv.length;
        planilha(nomeArquivo("vacinas-e-exames", "csv"), ["Tipo", "Data", "Animal", "Tutor", "Vacina ou exame", "Detalhes", "Próxima dose ou situação", "Resultado", "Profissional"], lv);
      } else {
        total = x.atendimentos.length;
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
    var prof = function (id) { var q = pessoas[id]; return q ? esc(q.nome) + (q.crmv ? " · CRMV " + esc(q.crmv) : "") : ""; };
    var bloco = function (rot, v) { return v ? "<h4>" + rot + "</h4><p>" + esc(v) + "</p>" : ""; };
    var corpo = x.pacientes.filter(function (p) { return porPaciente[p.id] || exPorPaciente[p.id]; }).map(function (p) {
      var c = clientes[p.cliente] || {};
      var ats = (porPaciente[p.id] || []).map(function (a) {
        var ef = a.exame_fisico || {};
        var fis = EXAME_FISICO.concat([["obs", "Outras observações"]]).filter(function (f) { return ef[f[0]]; }).map(function (f) { return f[1] + ": " + esc(ef[f[0]]); }).join(" · ");
        var situacao = a.cancelado_em ? "Cancelado em " + esc(dataHora(a.cancelado_em)) : a.assinado_em ? "Assinado por " + prof(a.profissional) + " em " + esc(dataHora(a.assinado_em)) : "Rascunho, não assinado";
        return '<article><h3>' + esc(a.tipo === "adendo" ? "Adendo" : TIPOS_ATEND[a.tipo] || a.tipo) + " · " + esc(dataHora(a.realizado_em)) + "</h3><p class=\"sit\">" + situacao + "</p>" +
          ((a.peso_kg || a.temperatura_c) ? "<p>" + [a.peso_kg ? "Peso: " + esc(String(a.peso_kg).replace(".", ",")) + " kg" : "", a.temperatura_c ? "Temperatura: " + esc(String(a.temperatura_c).replace(".", ",")) + " °C" : ""].filter(Boolean).join(" · ") + "</p>" : "") +
          bloco("Anamnese", a.anamnese) + (fis ? "<h4>Exame físico</h4><p>" + fis + "</p>" : "") + bloco("Diagnóstico", a.diagnostico) + bloco("Conduta e orientações", a.conduta) +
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
        "<br>Tutor: " + esc(c.nome || "") + (c.whatsapp ? " · " + esc(telefone(String(c.whatsapp).replace(/^55/, ""))) : "") + "</p>" + ats + (exs ? "<h3>Exames</h3><ul>" + exs + "</ul>" : "") + "</section>";
    }).join("");
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Prontuários · ' + esc(e.nome) + "</title><style>" +
      "body{font:11pt/1.5 Inter,Arial,sans-serif;color:#111;max-width:780px;margin:24px auto;padding:0 20px}" +
      "header{border-bottom:2px solid #203b59;padding-bottom:8pt;margin-bottom:12pt}h1{font:700 18pt/1.2 Manrope,Arial,sans-serif;color:#203b59;margin:0}header p{margin:4pt 0 0;color:#444;font-size:10pt}" +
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
  function falhou(t, titulo, e) { t.innerHTML = cabeca(estado.empresa.nome, titulo) + '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; }
  function busca(id, rotulo, ph) {
    return '<div class="cc-campo busca"><label class="so-leitor" for="' + id + '">' + esc(rotulo) + '</label><input id="' + id + '" type="search" placeholder="' + esc(ph) + '" autocomplete="off"></div>';
  }
  function filtrar(input, linhas) {
    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      linhas.forEach(function (tr) { tr.hidden = q && tr.dataset.busca.indexOf(q) < 0; });
    });
  }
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
      '<div class="cc-campo"><label for="a-obs">Observações <span class="opcional">(opcional)</span></label><textarea id="a-obs" rows="2" maxlength="2000" placeholder="Alergias, comportamento…">' + esc(p.observacoes || "") + "</textarea></div>";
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
    return d;
  }
  function alternar(botao, caixa, foco) {
    botao.addEventListener("click", function () {
      caixa.hidden = !caixa.hidden; botao.setAttribute("aria-expanded", String(!caixa.hidden));
      if (!caixa.hidden && foco) $(foco).focus();
    });
  }

  // Tela: Clientes (tutores)
  function telaClientes(t) {
    carregando(t, "Clientes");
    D.clientes(estado.empresa.id).then(function (lista) {
      var linhas = lista.map(function (c) {
        var pets = c.pacientes.filter(function (p) { return !p.obito_em; }).map(function (p) { return esc(p.nome); }).join(", ");
        var zap = String(c.whatsapp || "").replace(/^55/, "");
        return '<tr data-busca="' + esc((c.nome + " " + (c.email || "") + " " + zap + " " + c.pacientes.map(function (p) { return p.nome; }).join(" ")).toLowerCase()) + '">' +
          '<td><a class="cc-link" href="#cliente/' + esc(c.id) + '"><b>' + esc(c.nome) + "</b></a><small>" + esc([c.cidade, c.estado].filter(Boolean).join("/")) + "</small></td>" +
          "<td>" + (pets || '<span class="apoio">Nenhum animal</span>') + "</td><td>" + esc(telefone(zap)) + "</td><td>" + (c.tutor ? '<span class="cc-selo cc-selo-conexao">Conectado à Abanô</span>' : "") + "</td></tr>";
      }).join("");
      t.innerHTML = cabeca(estado.empresa.nome, "Clientes",
        '<button class="cc-botao cc-botao-principal" type="button" id="novo-cliente" aria-expanded="false" aria-controls="caixa-cliente">' + icone("mais") + "Novo cliente</button>") +
        '<div class="cc-cartao" id="caixa-cliente" hidden><div class="cc-cartao-topo"><h2>Novo cliente</h2><a class="cc-link" href="#conexao">Ou traga da Conexão Abanô</a></div>' +
        '<form id="form-cliente" class="cc-campos" novalidate>' + camposCliente() + '<div class="mensagem" id="k-msg" role="alert"></div><div><button class="cc-botao cc-botao-principal" type="submit">Cadastrar cliente</button></div></form></div>' +
        (lista.length ? busca("b-clientes", "Buscar clientes", "Buscar por nome, telefone ou animal") +
          '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Tutor</th><th>Animais</th><th>WhatsApp</th><th><span class="so-leitor">Conexão</span></th></tr></thead><tbody>' + linhas + "</tbody></table></div>"
          : '<div class="cc-cartao vazio"><p>Nenhum cliente ainda.</p><p>Cadastre o primeiro em <b>Novo cliente</b> ou traga um tutor que já usa o Abanô pela <a href="#conexao">Conexão Abanô</a>.</p></div>');
      alternar($("novo-cliente"), $("caixa-cliente"), "k-nome");
      if (lista.length) filtrar($("b-clientes"), t.querySelectorAll("tbody tr"));
      $("form-cliente").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = $("k-msg"), d = lerCliente(msg), botao = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        ocupado(botao, true, "Cadastrando…");
        D.criarCliente(estado.empresa.id, d).then(function (c) { location.hash = "cliente/" + c.id; })
          .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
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
        '<div class="mensagem" id="k-msg" role="status"></div><div><button class="cc-botao cc-botao-principal" type="submit">Salvar</button></div></form></div></div>';
      alternar($("novo-animal"), $("caixa-animal"), "a-nome");
      $("form-animal").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = $("a-msg"), d = lerPaciente(msg, false), botao = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        d.cliente = c.id;
        ocupado(botao, true, "Cadastrando…");
        D.criarPaciente(estado.empresa.id, d).then(function () { telaCliente(t, cid); })
          .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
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
      var lista = r[0], clientes = r[1];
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
          : '<div class="cc-cartao vazio"><p>Nenhum paciente ainda.</p><p>' + (clientes.length ? "Cadastre em <b>Novo paciente</b>." : 'Primeiro cadastre o tutor em <a href="#clientes">Clientes</a>, ou traga tutor e pets pela <a href="#conexao">Conexão Abanô</a>.') + "</p></div>");
      if (clientes.length) {
        alternar($("novo-paciente"), $("caixa-paciente"), "a-cliente");
        $("form-paciente").addEventListener("submit", function (ev) {
          ev.preventDefault();
          var msg = $("a-msg"), d = lerPaciente(msg, true), botao = ev.target.querySelector("button[type=submit]");
          if (!d) return;
          ocupado(botao, true, "Cadastrando…");
          D.criarPaciente(estado.empresa.id, d).then(function (p) { location.hash = "paciente/" + p.id; })
            .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
      }
      if (lista.length) filtrar($("b-pacientes"), t.querySelectorAll("tbody tr"));
    }).catch(function (e) { falhou(t, "Pacientes", e); });
  }

  // Tela: um paciente
  function telaPaciente(t, pid) {
    carregando(t, "Paciente");
    D.paciente(pid).then(function (p) {
      var tutor = p.clientes || {};
      t.innerHTML = '<a class="voltar cc-link" href="#pacientes">← Pacientes</a>' +
        cabeca("Tutor: " + (tutor.nome || ""), p.nome) +
        '<div class="cc-indicadores">' +
        '<div class="cc-indicador"><small>Espécie</small><strong class="menor">' + esc(ESPECIES[p.especie] || p.especie) + "</strong><span>" + esc(p.raca || "Raça não informada") + "</span></div>" +
        '<div class="cc-indicador"><small>Idade</small><strong class="menor">' + esc(idade(p) || "—") + "</strong><span>" + (p.nascimento ? "nasceu em " + data(p.nascimento + "T12:00:00") : p.idade_tutor ? "informada pelo tutor" : "sem data de nascimento") + "</span></div>" +
        '<div class="cc-indicador"><small>Tipo sanguíneo</small><strong class="menor">' + esc(p.tipo_sanguineo || "—") + "</strong><span>" + (p.tipo_sanguineo && p.pet ? "informado no Abanô" : "não informado") + "</span></div>" +
        "</div>" +
        (p.pet ? '<div class="cc-alerta cc-alerta-conexao">' + icone("conexao") + "<span>Este pet veio do Abanô. Quando o prontuário chegar, as vacinas aplicadas aqui vão para a carteirinha dele no app do tutor, se o tutor liberar.</span></div>" : "") +
        '<div id="prontuario" class="pilha"></div>' +
        '<details class="cc-cartao cadastro-paciente"><summary><h2>Cadastro do paciente</h2></summary><p><a class="cc-link" href="#cliente/' + esc(tutor.id) + '">Ver o tutor</a></p><form id="form-paciente" class="cc-campos" novalidate>' + camposPaciente(p) +
        '<div class="mensagem" id="a-msg" role="status"></div><div><button class="cc-botao cc-botao-principal" type="submit">Salvar</button></div></form></details>';
      montarProntuario($("prontuario"), p);
      $("form-paciente").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = $("a-msg"), d = lerPaciente(msg, false), botao = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        ocupado(botao, true);
        D.editarPaciente(p.id, d).then(function () { telaPaciente(t, pid); })
          .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
      });
    }).catch(function (e) { falhou(t, "Paciente", e); });
  }

  // Tela: Conexão Abanô
  function telaConexao(t, aviso1) {
    carregando(t, "Conexão Abanô");
    var pode = ["dono", "admin", "veterinario", "recepcao"].indexOf(meuPapel()) > -1;
    D.vinculos(estado.empresa.id).then(function (lista) {
      var linhas = lista.map(function (v) {
        var escopos = (v.escopos || []).map(function (e) { return esc(ESCOPOS[e] || e); }).join(", ");
        var status = v.status === "autorizado" ? '<span class="cc-selo cc-selo-conexao">Autorizado</span>' : '<span class="cc-selo cc-selo-neutro">Revogado pelo tutor</span>';
        var quem = v.cliente ? '<a class="cc-link" href="#cliente/' + esc(v.cliente.id) + '"><b>' + esc(v.cliente.nome) + "</b></a>" : "<b>Tutor ainda não importado</b>";
        var acao = v.status === "autorizado" ? '<button class="cc-botao ' + (v.cliente ? "cc-botao-texto" : "cc-botao-principal") + ' cc-botao-pequeno" type="button" data-importar="' + esc(v.id) + '">' + (v.cliente ? "Atualizar dados" : "Importar tutor e pets") + "</button>" : "";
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
          telaConexao(t, m);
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
  var STATUS = { agendado: "Agendado", confirmado: "Confirmado", chegou: "Chegou", em_atendimento: "Em atendimento", concluido: "Concluído", faltou: "Faltou", cancelado: "Cancelado" };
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
    var n = soDigitos(c.whatsapp || "");
    if (n.length < 10) return "";
    if (n.length <= 11) n = "55" + n;
    var quando = new Date(a.inicio).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }) + " às " + hora(a.inicio);
    var txt = "Olá" + (c.nome ? ", " + c.nome.split(" ")[0] : "") + "! Aqui é da " + estado.empresa.nome + ". Passando para lembrar do horário de " +
      (a.pacientes.nome || "seu pet") + (a.servicos ? " (" + a.servicos.nome + ")" : "") + " na " + quando + ". Podemos confirmar?";
    return "https://wa.me/" + n + "?text=" + encodeURIComponent(txt);
  }

  // Tela: Serviços
  function telaServicos(t) {
    carregando(t, "Serviços");
    D.servicos(estado.empresa.id).then(function (lista) {
      var pode = gestor(), varias = estado.unidades.filter(function (u) { return u.ativa; }).length > 1;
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
          '<div class="mensagem" id="s-msg" role="status"></div><p class="apoio">A duração define o tamanho do horário na agenda. O preço aparece no financeiro quando ele chegar.</p></form></div>' : "") +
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
        var nome = $("s-nome").value.trim(), precoTxt = $("s-preco").value.trim().replace(/\./g, "").replace(",", ".");
        var preco = precoTxt ? Number(precoTxt) : null, botao = f.querySelector("button[type=submit]");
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

  // Tela: Agenda
  var vistaAgenda = { dia: dia(new Date()), modo: "dia", profissional: "" };
  function telaAgenda(t) {
    if (!estado.unidade) { falhou(t, "Agenda", { message: "Nenhuma unidade ativa." }); return; }
    var v = vistaAgenda;
    var de = v.modo === "dia" ? v.dia : inicioSemana(v.dia), ate = somaDias(de, v.modo === "dia" ? 1 : 7);
    t.innerHTML = cabeca(estado.empresa.nome + (estado.unidades.filter(function (u) { return u.ativa; }).length > 1 ? " · " + estado.unidade.nome : ""), "Agenda") + '<p class="carregando" role="status">Carregando…</p>';
    Promise.all([D.agenda(estado.empresa.id, estado.unidade.id, de.toISOString(), ate.toISOString()), D.servicos(estado.empresa.id), D.pacientes(estado.empresa.id)]).then(function (r) {
      var todos = r[0], servicos = r[1].filter(function (s) { return s.ativo && (!s.unidade || s.unidade === estado.unidade.id); }), pacientes = r[2].filter(function (p) { return !p.obito_em; });
      var lista = v.profissional ? todos.filter(function (a) { return a.profissional === v.profissional; }) : todos;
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
      var semDados = !pacientes.length ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + '<span>Para marcar horários, primeiro cadastre um paciente em <a href="#pacientes" style="color:inherit">Pacientes</a>' + (servicos.length ? "" : ' e os serviços em <a href="#servicos" style="color:inherit">Serviços</a>') + ".</span></div>"
        : !servicos.length ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + '<span>Dica: cadastre os serviços em <a href="#servicos" style="color:inherit">Serviços</a> para a duração do horário vir pronta.</span></div>' : "";
      t.innerHTML = cabeca(estado.empresa.nome + (estado.unidades.filter(function (u) { return u.ativa; }).length > 1 ? " · " + estado.unidade.nome : ""), "Agenda",
        pacientes.length ? '<button class="cc-botao cc-botao-principal" type="button" id="novo-horario" aria-expanded="false" aria-controls="caixa-horario">' + icone("mais") + "Novo horário</button>" : "") +
        semDados + '<div class="cc-cartao" id="caixa-horario" hidden></div>' + barra + '<div class="mensagem" id="ag-msg" role="alert"></div>' + corpo;

      // Navegação
      t.querySelectorAll("[data-nav]").forEach(function (b) {
        b.addEventListener("click", function () {
          var n = Number(b.dataset.nav);
          v.dia = n === 0 ? dia(new Date()) : somaDias(v.dia, n * (v.modo === "dia" ? 1 : 7));
          telaAgenda(t);
        });
      });
      $("ag-data").addEventListener("change", function () { if ($("ag-data").value) { v.dia = deIsoDia($("ag-data").value); telaAgenda(t); } });
      t.querySelectorAll("[data-modo]").forEach(function (b) { b.addEventListener("click", function () { v.modo = b.dataset.modo; telaAgenda(t); }); });
      if ($("ag-prof")) $("ag-prof").addEventListener("change", function () { v.profissional = $("ag-prof").value; telaAgenda(t); });
      t.querySelectorAll("[data-dia]").forEach(function (b) { b.addEventListener("click", function () { v.dia = deIsoDia(b.dataset.dia); v.modo = "dia"; telaAgenda(t); }); });

      // Mudar status
      t.querySelectorAll("select[data-status]").forEach(function (s) {
        s.addEventListener("change", function () {
          var antes = s.dataset.antes; s.disabled = true;
          D.editarAgendamento(s.dataset.status, { status: s.value }).then(function () { telaAgenda(t); })
            .catch(function (e) { s.value = antes; s.disabled = false; aviso($("ag-msg"), "erro", esc(traduzir(e))); });
        });
      });

      // Novo horário e remarcar
      var caixa = $("caixa-horario");
      function abrirForm(a) {
        caixa.hidden = false; if ($("novo-horario")) $("novo-horario").setAttribute("aria-expanded", "true");
        var base = a ? new Date(a.inicio) : (function () { var x = new Date(v.dia); var h = new Date(); x.setHours(ehHoje ? Math.min(h.getHours() + 1, 20) : 9, 0, 0, 0); return x; })();
        var dur = a ? Math.round((new Date(a.fim) - new Date(a.inicio)) / 60000) : (servicos[0] ? servicos[0].duracao_min : 30);
        var opDur = DURACOES.indexOf(dur) < 0 ? DURACOES.concat([dur]).sort(function (x, y) { return x - y; }) : DURACOES;
        caixa.innerHTML = '<div class="cc-cartao-topo"><h2>' + (a ? "Remarcar horário" : "Novo horário") + '</h2></div><form id="form-horario" class="cc-campos" novalidate>' +
          (a ? '<p class="apoio"><b>' + esc(a.pacientes.nome) + "</b> · " + esc((a.pacientes.clientes || {}).nome || "") + "</p>" :
            '<div class="cc-campo"><label for="h-busca">Paciente</label><input id="h-busca" type="search" autocomplete="off" placeholder="Digite o nome do animal ou do tutor">' +
            '<select id="h-paciente" size="5" aria-label="Escolha o paciente">' + pacientes.map(function (p) {
              return '<option value="' + esc(p.id) + '">' + esc(p.nome + " · " + ((p.clientes || {}).nome || "")) + "</option>"; }).join("") + "</select></div>") +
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
          var sel = $("h-paciente");
          $("h-busca").addEventListener("input", function () {
            var q = $("h-busca").value.trim().toLowerCase(), primeiro = null;
            Array.prototype.forEach.call(sel.options, function (o) { var ok = !q || o.text.toLowerCase().indexOf(q) > -1; o.hidden = !ok; if (ok && !primeiro) primeiro = o; });
            if (primeiro && (sel.selectedIndex < 0 || sel.options[sel.selectedIndex].hidden)) sel.value = primeiro.value;
          });
          $("h-busca").focus();
        }
        $("h-servico").addEventListener("change", function () {
          var o = $("h-servico").selectedOptions[0], m = o && o.dataset.duracao;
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
          if (!a && !$("h-paciente").value) return erroCampo("h-busca", "Escolha o paciente na lista.");
          if (!$("h-data").value) return erroCampo("h-data", "Escolha a data.");
          if (!/^\d{2}:\d{2}$/.test($("h-hora").value)) return erroCampo("h-hora", "Escolha o horário.");
          var p = $("h-data").value.split("-"), h = $("h-hora").value.split(":");
          var ini = new Date(+p[0], +p[1] - 1, +p[2], +h[0], +h[1]), fim = new Date(ini.getTime() + Number($("h-duracao").value) * 60000);
          var d = { inicio: ini.toISOString(), fim: fim.toISOString(), servico: $("h-servico").value || null, profissional: $("h-prof").value || null, observacoes: $("h-obs").value.trim() || null };
          ocupado(botao, true, "Salvando…");
          var pedido = a ? D.editarAgendamento(a.id, d) : D.criarAgendamento(estado.empresa.id, Object.assign(d, { unidade: estado.unidade.id, paciente: $("h-paciente").value }));
          pedido.then(function () { v.dia = dia(ini); telaAgenda(t); })
            .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
        });
        caixa.scrollIntoView({ block: "nearest" });
      }
      if ($("novo-horario")) $("novo-horario").addEventListener("click", function () { if (caixa.hidden) abrirForm(null); else $("h-fechar").click(); });
      t.querySelectorAll("[data-atender]").forEach(function (b) {
        b.addEventListener("click", function () {
          var a = todos.filter(function (x) { return x.id === b.dataset.atender; })[0];
          var tipo = a.servicos && /retorno/i.test(a.servicos.nome) ? "retorno" : a.servicos && /vacin/i.test(a.servicos.nome) ? "vacina" : a.servicos && /exame|coleta/i.test(a.servicos.nome) ? "exame" : "consulta";
          ocupado(b, true, "Abrindo…");
          D.editarAgendamento(a.id, { status: "em_atendimento" }).catch(function () {})
            .then(function () { return abrirAtendimento(a.pacientes.id, { agendamento: a.id, tipo: tipo }); })
            .catch(function (e) { ocupado(b, false); aviso($("ag-msg"), "erro", esc(traduzir(e))); });
        });
      });
      t.querySelectorAll("[data-remarcar]").forEach(function (b) {
        b.addEventListener("click", function () { abrirForm(todos.filter(function (a) { return a.id === b.dataset.remarcar; })[0]); });
      });
    }).catch(function (e) { falhou(t, "Agenda", e); });
  }
  function corpoDia(lista) {
    if (!lista.length) return '<div class="cc-cartao vazio"><p>Nenhum horário neste dia.</p><p>Use <b>Novo horário</b> para marcar.</p></div>';
    return '<ol class="agenda-lista">' + lista.map(function (a) {
      var tutor = (a.pacientes && a.pacientes.clientes) || {}, zap = linkWhats(a), fechado = ["cancelado", "faltou", "concluido"].indexOf(a.status) > -1;
      return '<li class="agenda-item s-' + esc(a.status) + '"><div class="agenda-hora"><b>' + hora(a.inicio) + "</b><small>até " + hora(a.fim) + "</small></div>" +
        '<div class="agenda-info"><a class="cc-link" href="#paciente/' + esc(a.pacientes.id) + '"><b>' + esc(a.pacientes.nome) + "</b></a>" +
        (a.origem === "abano" ? ' <span class="cc-selo cc-selo-conexao">Pelo Abanô</span>' : "") +
        "<small>" + esc([a.servicos ? a.servicos.nome : "", tutor.nome ? "Tutor: " + tutor.nome : "", a.profissional ? nomeProfissional(a.profissional) : ""].filter(Boolean).join(" · ")) + "</small>" +
        (a.observacoes ? '<small class="agenda-obs">' + esc(a.observacoes) + "</small>" : "") + "</div>" +
        '<div class="agenda-acoes"><label class="so-leitor" for="st-' + esc(a.id) + '">Situação de ' + esc(a.pacientes.nome) + "</label>" +
        '<select id="st-' + esc(a.id) + '" class="selo-select t-' + SELO_STATUS[a.status] + '" data-status="' + esc(a.id) + '" data-antes="' + esc(a.status) + '">' + opcoes(STATUS, a.status) + "</select>" +
        (zap && !fechado ? '<a class="cc-botao cc-botao-texto cc-botao-pequeno" href="' + esc(zap) + '" target="_blank" rel="noopener">Lembrar no WhatsApp</a>' : "") +
        (!fechado && clinico() ? '<button class="cc-botao cc-botao-secundario cc-botao-pequeno" type="button" data-atender="' + esc(a.id) + '">' + icone("prontuario") + "Atender</button>" : "") +
        (!fechado ? '<button class="cc-botao cc-botao-texto cc-botao-pequeno" type="button" data-remarcar="' + esc(a.id) + '">Remarcar</button>' : "") +
        "</div></li>";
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

  // ---------- Etapa 4: prontuário ----------
  var TIPOS_ATEND = { consulta: "Consulta", retorno: "Retorno", vacina: "Vacinação", exame: "Exame", cirurgia: "Cirurgia", internacao: "Internação", emergencia: "Emergência",
    banho_tosa: "Banho e tosa", adestramento: "Adestramento", hospedagem: "Hospedagem", outro: "Outro" };
  var CATEG_EXAME = { laboratorial: "Laboratorial", imagem: "Imagem", cardiologico: "Cardiológico", outro: "Outro" };
  var STATUS_EXAME = { solicitado: ["Pedido", "info"], coletado: ["Coletado", "atencao"], em_analise: ["Em análise", "atencao"], resultado: ["Resultado", "sucesso"], cancelado: ["Cancelado", "neutro"] };
  var EXAME_FISICO = [["fc", "Freq. cardíaca (bpm)"], ["fr", "Freq. respiratória (mpm)"], ["mucosas", "Mucosas"], ["hidratacao", "Hidratação"], ["tpc", "TPC (s)"], ["linfonodos", "Linfonodos"], ["ecc", "Escore corporal (1–9)"], ["dor", "Dor"]];

  function clinico() { return ehClinica() && ["dono", "admin", "veterinario", "auxiliar"].indexOf(meuPapel()) > -1; }
  function assina() { return ["dono", "admin", "veterinario"].indexOf(meuPapel()) > -1; }
  function dataHora(iso) { return iso ? new Date(iso).toLocaleDateString("pt-BR") + " " + hora(iso) : ""; }
  function hojeIso() { return isoDia(new Date()); }
  function situacaoAtend(a) {
    return a.cancelado_em ? '<span class="cc-selo cc-selo-neutro">Cancelado</span>' : a.assinado_em ? '<span class="cc-selo cc-selo-sucesso">Assinado</span>' : '<span class="cc-selo cc-selo-atencao">Rascunho</span>';
  }
  function seloExame(x) { var s = STATUS_EXAME[x.status] || [x.status, "neutro"]; return '<span class="cc-selo cc-selo-' + s[1] + '">' + esc(s[0]) + "</span>"; }
  function semAcessoClinico(t, titulo) {
    t.innerHTML = cabeca(estado.empresa.nome, titulo) + '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>O prontuário só aparece para a equipe clínica: veterinário(a), auxiliar, dono e administração.</span></div>";
  }
  function abrirAtendimento(pacienteId, extra) {
    var d = Object.assign({ unidade: estado.unidade.id, paciente: pacienteId, tipo: "consulta" }, extra || {});
    return D.criarAtendimento(estado.empresa.id, d).then(function (a) { location.hash = "atendimento/" + a.id; return a; });
  }

  // Bloco do prontuário na página do paciente
  function montarProntuario(caixa, p) {
    if (!clinico()) { caixa.innerHTML = '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Prontuário</h2></div><p class="apoio">O prontuário só aparece para a equipe clínica.</p></div>'; return; }
    caixa.innerHTML = '<p class="carregando">Carregando o prontuário…</p>';
    D.prontuario(p.id).then(function (pr) {
      var atend = pr.atendimentos.map(function (a) {
        return '<li><a class="cc-link" href="#atendimento/' + esc(a.id) + '"><b>' + esc(TIPOS_ATEND[a.tipo] || (a.tipo === "adendo" ? "Adendo" : a.tipo)) + "</b></a> " + situacaoAtend(a) +
          "<small>" + esc([dataHora(a.realizado_em), nomeProfissional(a.profissional), a.diagnostico ? "Diagnóstico: " + a.diagnostico : "", a.peso_kg ? a.peso_kg.toString().replace(".", ",") + " kg" : ""].filter(Boolean).join(" · ")) + "</small></li>";
      }).join("");
      var hoje = hojeIso();
      var vac = pr.vacinas.map(function (v) {
        var vencida = v.proxima_dose && v.proxima_dose < hoje;
        return "<tr><td><b>" + esc(v.vacina) + "</b><small>" + esc([v.fabricante, v.lote ? "lote " + v.lote : ""].filter(Boolean).join(" · ")) + "</small></td><td class=\"data\">" + esc(data(v.aplicada_em + "T12:00:00")) + "</td>" +
          '<td class="data">' + (v.proxima_dose ? (vencida ? '<span class="cc-selo cc-selo-erro">' + esc(data(v.proxima_dose + "T12:00:00")) + "</span>" : esc(data(v.proxima_dose + "T12:00:00"))) : "—") + "</td>" +
          "<td>" + (v.rotina_registro ? '<span class="cc-selo cc-selo-conexao">Na carteirinha</span>' : "") + "</td></tr>";
      }).join("");
      var exa = pr.exames.map(function (x) { return linhaExame(x); }).join("");
      caixa.innerHTML =
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Atendimentos</h2><button class="cc-botao cc-botao-principal cc-botao-pequeno" type="button" id="novo-atend">' + icone("mais") + "Novo atendimento</button></div>" +
          '<div class="mensagem" id="pr-msg" role="alert"></div>' +
          (atend ? '<ul class="lista-atend">' + atend + "</ul>" : '<p class="apoio">Nenhum atendimento ainda.</p>') + "</div>" +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Vacinas</h2></div>' +
          (vac ? '<div class="cc-tabela-caixa plana"><table class="cc-tabela"><thead><tr><th>Vacina</th><th>Aplicada</th><th>Próxima dose</th><th><span class="so-leitor">Abanô</span></th></tr></thead><tbody>' + vac + "</tbody></table></div>"
            : '<p class="apoio">Nenhuma vacina registrada aqui. As vacinas entram pelo atendimento.</p>') + "</div>" +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Exames</h2></div><div id="exames-paciente">' +
          (exa ? '<ul class="lista-exames">' + exa + "</ul>" : '<p class="apoio">Nenhum exame pedido. Os exames são pedidos no atendimento.</p>') + "</div></div>";
      $("novo-atend").addEventListener("click", function () {
        var b = $("novo-atend"); ocupado(b, true, "Abrindo…");
        abrirAtendimento(p.id).catch(function (e) { ocupado(b, false); aviso($("pr-msg"), "erro", esc(traduzir(e))); });
      });
      ligarExames(caixa, function () { montarProntuario(caixa, p); });
    }).catch(function (e) { caixa.innerHTML = '<div class="cc-alerta cc-alerta-erro">' + icone("alerta") + "<span>" + esc(traduzir(e)) + "</span></div>"; });
  }

  // Exames: linha com ações de andamento (vale na página do paciente e no atendimento)
  function linhaExame(x) {
    var aberto = ["solicitado", "coletado", "em_analise"].indexOf(x.status) > -1;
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
  function telaAtendimentos(t) {
    if (!clinico()) { semAcessoClinico(t, "Atendimentos"); return; }
    carregando(t, "Atendimentos");
    D.atendimentos(estado.empresa.id, estado.unidade.id).then(function (lista) {
      var abertos = lista.filter(function (a) { return !a.assinado_em && !a.cancelado_em; });
      var linha = function (a) {
        return '<tr><td><a class="cc-link" href="#atendimento/' + esc(a.id) + '"><b>' + esc(a.pacientes.nome) + "</b></a><small>" + esc((a.pacientes.clientes || {}).nome || "") + "</small></td>" +
          "<td>" + esc(TIPOS_ATEND[a.tipo] || (a.tipo === "adendo" ? "Adendo" : a.tipo)) + '</td><td class="data">' + esc(dataHora(a.realizado_em)) + "</td><td>" + esc(nomeProfissional(a.profissional)) + "</td><td>" + situacaoAtend(a) + "</td></tr>";
      };
      var tabela = function (l) { return '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Paciente</th><th>Tipo</th><th>Data</th><th>Profissional</th><th>Situação</th></tr></thead><tbody>' + l.map(linha).join("") + "</tbody></table></div>"; };
      t.innerHTML = cabeca(estado.empresa.nome, "Atendimentos") +
        '<p class="apoio">Para abrir um atendimento, use <b>Atender</b> na <a class="cc-link" href="#agenda">Agenda</a> ou <b>Novo atendimento</b> na página do <a class="cc-link" href="#pacientes">paciente</a>.</p>' +
        (abertos.length ? '<h2 class="subtitulo">Em aberto (' + abertos.length + ")</h2>" + tabela(abertos) : "") +
        '<h2 class="subtitulo">Últimos atendimentos</h2>' +
        (lista.length ? tabela(lista) : '<div class="cc-cartao vazio"><p>Nenhum atendimento nesta unidade ainda.</p></div>');
    }).catch(function (e) { falhou(t, "Atendimentos", e); });
  }

  // Tela: um atendimento
  function telaAtendimento(t, aid) {
    if (!clinico()) { semAcessoClinico(t, "Atendimento"); return; }
    carregando(t, "Atendimento");
    D.atendimento(aid).then(function (a) {
      var p = a.pacientes || {}, tutor = p.clientes || {}, aberto = !a.assinado_em && !a.cancelado_em;
      var ef = a.exame_fisico || {};
      var titulo = (a.tipo === "adendo" ? "Adendo" : TIPOS_ATEND[a.tipo] || a.tipo) + " · " + p.nome;
      var prof = estado.equipe.filter(function (q) { return q.usuario === a.profissional; })[0] || {};
      var cab = '<a class="voltar cc-link" href="#paciente/' + esc(p.id) + '">← ' + esc(p.nome) + "</a>" +
        cabeca("Tutor: " + (tutor.nome || "") + " · " + dataHora(a.realizado_em), titulo,
          a.assinado_em && a.prescricoes.length ? '<button class="cc-botao cc-botao-secundario" type="button" id="imprimir">Imprimir receita</button>' : "");
      var aviso1 = a.cancelado_em ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>Atendimento cancelado em " + esc(dataHora(a.cancelado_em)) + ".</span></div>"
        : a.assinado_em ? '<div class="cc-alerta cc-alerta-sucesso">' + icone("check") + "<span>Assinado por <b>" + esc(prof.nome || "") + "</b>" + (prof.crmv ? " (CRMV " + esc(prof.crmv) + ")" : "") + " em " + esc(dataHora(a.assinado_em)) + ". Não muda mais: para acrescentar algo, crie um adendo.</span></div>"
        : '<div class="cc-alerta cc-alerta-atencao">' + icone("alerta") + "<span><b>Rascunho.</b> Salve à vontade. Quando terminar, " + (assina() ? "assine" : "peça para um(a) veterinário(a) assinar") + ". Depois de assinado, o atendimento não muda mais.</span></div>";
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
          campoTexto("at-conduta", "Conduta e orientações", a.conduta, "Tratamento, orientações ao tutor, retorno") +
          '<div class="mensagem" id="at-msg" role="status"></div><div class="form-linha"><button class="cc-botao cc-botao-secundario" type="submit">Salvar rascunho</button>' +
          (assina() ? '<button class="cc-botao cc-botao-principal" type="button" id="assinar">' + icone("check") + "Assinar atendimento</button>" : "") +
          '<button class="cc-botao cc-botao-texto" type="button" id="cancelar-at">Cancelar atendimento</button></div></form>'
        : '<div class="leitura-grade">' + (a.peso_kg ? "<div><dt>Peso</dt><dd>" + esc(String(a.peso_kg).replace(".", ",")) + " kg</dd></div>" : "") +
          (a.temperatura_c ? "<div><dt>Temperatura</dt><dd>" + esc(String(a.temperatura_c).replace(".", ",")) + " °C</dd></div>" : "") + fisico + "</div>" +
          (ef.obs ? '<div class="leitura"><h3>Exame físico</h3><p>' + esc(ef.obs) + "</p></div>" : "") +
          campoTexto("", "Anamnese", a.anamnese) + campoTexto("", "Diagnóstico", a.diagnostico) + campoTexto("", "Conduta e orientações", a.conduta) +
          (a.assinado_em && assina() ? '<div class="form-linha"><button class="cc-botao cc-botao-secundario" type="button" id="adendo">' + icone("mais") + "Criar adendo</button></div>" : "") +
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
        '<div class="cc-campo"><label for="va-nome">Vacina</label><input id="va-nome" maxlength="80" list="vacinas-lista" autocomplete="off" placeholder="Ex.: V10"><datalist id="vacinas-lista"><option value="V8"><option value="V10"><option value="Antirrábica"><option value="Gripe canina (tosse dos canis)"><option value="Giárdia"><option value="Leishmaniose"><option value="V3 felina"><option value="V4 felina"><option value="V5 felina"></datalist></div>' +
        '<div class="cc-campo"><label for="va-fab">Fabricante <span class="opcional">(opcional)</span></label><input id="va-fab" maxlength="60"></div>' +
        '<div class="cc-campo"><label for="va-lote">Lote <span class="opcional">(opcional)</span></label><input id="va-lote" maxlength="40"></div>' +
        '<div class="cc-campo"><label for="va-data">Aplicada em</label><input id="va-data" type="date" value="' + hojeIso() + '"></div>' +
        '<div class="cc-campo"><label for="va-prox">Próxima dose <span class="opcional">(opcional)</span></label><input id="va-prox" type="date"></div></div>' +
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
      t.innerHTML = cab + aviso1 +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Atendimento</h2>' + situacaoAtend(a) + "</div>" + clinica + "</div>" +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Receita</h2></div>' + (presc ? '<ul class="lista-itens">' + presc + "</ul>" : (aberto ? "" : '<p class="apoio">Sem prescrição.</p>')) + formPresc + "</div>" +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Vacinas</h2></div>' + (vacs ? '<ul class="lista-itens">' + vacs + "</ul>" : (aberto ? "" : '<p class="apoio">Nenhuma vacina neste atendimento.</p>')) + formVac + "</div>" +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Exames</h2></div>' + (exs ? '<ul class="lista-exames">' + exs + "</ul>" : (aberto ? "" : '<p class="apoio">Nenhum exame pedido neste atendimento.</p>')) + formEx + "</div>" +
        receita;

      var recarregar = function () { telaAtendimento(t, aid); };
      ligarExames(t, recarregar);
      if ($("imprimir")) $("imprimir").addEventListener("click", function () { window.print(); });
      if ($("adendo")) $("adendo").addEventListener("click", function () {
        var b = $("adendo"); ocupado(b, true, "Abrindo…");
        abrirAtendimento(p.id, { tipo: "adendo", original: a.id }).catch(function (e) { ocupado(b, false); aviso($("at-msg"), "erro", esc(traduzir(e))); });
      });
      if (!aberto) return;

      function lerAtend() {
        var num = function (id) { var v = $(id).value.trim().replace(",", "."); return v ? Number(v) : null; };
        var peso = num("at-peso"), temp = num("at-temp");
        if (peso != null && !(peso > 0 && peso < 1000)) { aviso($("at-msg"), "erro", "Confira o peso, em kg. Exemplo: 12,5"); $("at-peso").focus(); return null; }
        if (temp != null && !(temp > 25 && temp < 46)) { aviso($("at-msg"), "erro", "Confira a temperatura, em °C. Exemplo: 38,5"); $("at-temp").focus(); return null; }
        var fis = {};
        EXAME_FISICO.forEach(function (c) { var v = $("ef-" + c[0]).value.trim(); if (v) fis[c[0]] = v; });
        if ($("ef-obs").value.trim()) fis.obs = $("ef-obs").value.trim();
        return { tipo: $("at-tipo").value, peso_kg: peso, temperatura_c: temp, anamnese: $("at-anamnese").value.trim() || null,
          exame_fisico: Object.keys(fis).length ? fis : null, diagnostico: $("at-diag").value.trim() || null, conduta: $("at-conduta").value.trim() || null };
      }
      $("form-atend").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var d = lerAtend(), b = ev.target.querySelector("button[type=submit]");
        if (!d) return;
        ocupado(b, true);
        D.editarAtendimento(a.id, d).then(function () { ocupado(b, false); aviso($("at-msg"), "sucesso", "<b>Rascunho salvo</b> às " + hora(new Date().toISOString()) + "."); })
          .catch(function (e) { ocupado(b, false); aviso($("at-msg"), "erro", esc(traduzir(e))); });
      });
      if ($("assinar")) $("assinar").addEventListener("click", function () {
        var d = lerAtend(), b = $("assinar");
        if (!d) return;
        if (!d.anamnese && !d.diagnostico && !d.conduta && !a.prescricoes.length && !a.vacinas_aplicadas.length) { aviso($("at-msg"), "erro", "O atendimento está vazio. Escreva pelo menos a anamnese, o diagnóstico ou a conduta."); return; }
        if (!window.confirm("Assinar o atendimento? Depois de assinado, ele não muda mais. Para acrescentar algo, será preciso criar um adendo.")) return;
        ocupado(b, true, "Assinando…");
        D.editarAtendimento(a.id, d).then(function () { return D.assinarAtendimento(a.id); })
          .then(function () { return a.agendamento ? D.editarAgendamento(a.agendamento, { status: "concluido" }).catch(function () {}) : null; })
          .then(recarregar).catch(function (e) { ocupado(b, false); aviso($("at-msg"), "erro", esc(traduzir(e))); });
      });
      $("cancelar-at").addEventListener("click", function () {
        if (!window.confirm("Cancelar este atendimento? Ele continua no histórico como cancelado.")) return;
        var b = $("cancelar-at"); ocupado(b, true, "Cancelando…");
        D.cancelarAtendimento(a.id)
          .then(function () {
            if (!a.agendamento) return null;
            return D.agendamento(a.agendamento).then(function (ag) {
              return ag && ag.status === "em_atendimento" ? D.editarAgendamento(a.agendamento, { status: "chegou" }) : null;
            }).catch(function () {});
          })
          .then(recarregar).catch(function (e) { ocupado(b, false); aviso($("at-msg"), "erro", esc(traduzir(e))); });
      });
      // Itens
      function enviarItem(form, msgId, pedido) {
        var b = form.querySelector("button[type=submit]"); ocupado(b, true);
        pedido.then(recarregar).catch(function (e) { ocupado(b, false); aviso($(msgId), "erro", esc(traduzir(e))); });
      }
      $("form-presc").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var med = $("pr-med").value.trim();
        if (!med) { aviso($("pr-msg2"), "erro", "Preencha o medicamento."); $("pr-med").focus(); return; }
        enviarItem(ev.target, "pr-msg2", D.criarPrescricao(estado.empresa.id, { atendimento: a.id, medicamento: med, dose: $("pr-dose").value.trim() || null, via: $("pr-via").value.trim() || null,
          frequencia: $("pr-freq").value.trim() || null, duracao: $("pr-dur").value.trim() || null, uso_controlado: $("pr-ctrl").checked }));
      });
      t.querySelectorAll("[data-tirar]").forEach(function (b) {
        b.addEventListener("click", function () { ocupado(b, true, "…"); D.removerPrescricao(b.dataset.tirar).then(recarregar).catch(function (e) { ocupado(b, false); aviso($("pr-msg2"), "erro", esc(traduzir(e))); }); });
      });
      $("form-vac").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var nome = $("va-nome").value.trim(), ap = $("va-data").value, prox = $("va-prox").value;
        if (!nome) { aviso($("va-msg"), "erro", "Preencha a vacina."); $("va-nome").focus(); return; }
        if (!ap || ap > hojeIso()) { aviso($("va-msg"), "erro", "A data de aplicação não pode ser no futuro."); $("va-data").focus(); return; }
        if (prox && prox <= ap) { aviso($("va-msg"), "erro", "A próxima dose precisa ser depois da aplicação."); $("va-prox").focus(); return; }
        if (!window.confirm("Registrar a vacina " + nome + "? O registro de vacina não pode ser apagado depois.")) return;
        enviarItem(ev.target, "va-msg", D.criarVacina(estado.empresa.id, { atendimento: a.id, paciente: p.id, vacina: nome, fabricante: $("va-fab").value.trim() || null,
          lote: $("va-lote").value.trim() || null, aplicada_em: ap, proxima_dose: prox || null }));
      });
      $("form-ex").addEventListener("submit", function (ev) {
        ev.preventDefault();
        var nome = $("ex-nome").value.trim();
        if (nome.length < 2) { aviso($("ex-msg"), "erro", "Preencha o nome do exame."); $("ex-nome").focus(); return; }
        enviarItem(ev.target, "ex-msg", D.pedirExame(estado.empresa.id, { atendimento: a.id, paciente: p.id, unidade: a.unidade, nome: nome, categoria: $("ex-cat").value, laboratorio: $("ex-lab").value.trim() || null }));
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
      (a.conduta ? "<p><b>Orientações:</b> " + esc(a.conduta) + "</p>" : "") +
      '<div class="assinatura"><span></span><p>' + esc(prof.nome || "") + (prof.crmv ? " · CRMV " + esc(prof.crmv) : "") + "</p><small>Assinado eletronicamente no Abanô Care em " + esc(dataHora(a.assinado_em)) + "</small></div></section>";
  }

  // ---------- Sair ----------
  function sair(ev) {
    if (ev) ev.preventDefault();
    if (D.demo && !confirm("Sair da demonstração? Os dados de teste deste navegador serão apagados.")) return;
    localStorage.removeItem("care-empresa");
    D.sair().then(function () { location.replace(D.demo ? "/care/" : "/care/painel/"); });
  }
  document.querySelectorAll("[data-sair]").forEach(function (a) { a.addEventListener("click", sair); });
  $("sair-demo").addEventListener("click", sair);
  $("bv-lista").addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-convite]"); if (b) responderConvite(b);
  });

  iniciar();
})();
