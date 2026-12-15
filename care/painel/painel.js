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
  function data(iso) { return iso ? new Date(iso).toLocaleDateString("pt-BR") : ""; }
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
    ["tela-carregando", "tela-entrar", "tela-boas-vindas", "painel"].forEach(function (t) { $(t).hidden = t !== id; });
  }

  // ---------- Início ----------
  function iniciar() {
    $("faixa-demo").hidden = !D.demo;
    $("e-tipo").innerHTML = opcoes(TIPOS, "clinica");
    $("e-estado").innerHTML = opcoesUF("");
    D.sessao().then(function (eu) {
      if (!eu) { mostrar("tela-entrar"); return; }
      estado.eu = eu;
      D.aoSair(function () { location.reload(); });
      return carregarEmpresas();
    }).catch(function (e) {
      mostrar("tela-entrar");
      var c = document.querySelector("#tela-entrar .cc-cartao");
      var div = document.createElement("div"); c.insertBefore(div, c.children[2]);
      aviso(div, "erro", esc(traduzir(e)));
    });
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
    $("bv-titulo").textContent = tem ? "Ou cadastre a sua clínica" : "Cadastre a sua clínica";
    $("bv-lista").innerHTML = listaConvites();
    $("e-nome").focus();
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

  // Cadastro da clínica
  $("form-empresa").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var f = ev.target, msg = $("e-msg"), botao = f.querySelector("button[type=submit]");
    var nome = $("e-nome").value.trim(), zap = soDigitos($("e-whatsapp").value);
    aviso(msg, "", "");
    $("e-nome").parentNode.classList.toggle("com-erro", nome.length < 2);
    if (nome.length < 2) { aviso(msg, "erro", "Preencha o nome da clínica ou empresa."); $("e-nome").focus(); return; }
    if (zap && (zap.length < 10 || zap.length > 11)) { aviso(msg, "erro", "Confira o WhatsApp: DDD e número, por exemplo (13) 99999-0000."); $("e-whatsapp").focus(); return; }
    ocupado(botao, true, "Cadastrando…");
    D.criarEmpresa({ nome: nome, tipo: $("e-tipo").value, whatsapp: zap ? "55" + zap : null, cidade: $("e-cidade").value.trim() || null, estado: $("e-estado").value || null, criado_por: estado.eu.id })
      .then(function (e) { f.reset(); ocupado(botao, false); return carregarEmpresas(e.id); })
      .catch(function (e) { ocupado(botao, false); aviso(msg, "erro", esc(traduzir(e))); });
  });

  // ---------- Painel ----------
  function abrirEmpresa() {
    localStorage.setItem("care-empresa", estado.empresa.id);
    return Promise.all([D.unidades(estado.empresa.id), D.equipe(estado.empresa.id)]).then(function (r) {
      estado.unidades = r[0]; estado.equipe = r[1];
      var guardada = localStorage.getItem("care-unidade-" + estado.empresa.id);
      var ativas = estado.unidades.filter(function (u) { return u.ativa; });
      estado.unidade = ativas.filter(function (u) { return u.id === guardada; })[0] || ativas[0] || null;
      montarBarra();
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
    $("quem").innerHTML = "<b>" + esc(estado.eu.nome) + "</b>" + esc(PAPEIS[meuPapel()] || "") + " · " + esc(estado.empresa.nome);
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

  var TELAS = { inicio: telaInicio, equipe: telaEquipe, unidades: telaUnidades, clinica: telaClinica };
  function rota() {
    var nome = location.hash.slice(1);
    if (!TELAS[nome]) nome = "inicio";
    document.querySelectorAll("#menu a[data-tela]").forEach(function (a) {
      if (a.dataset.tela === nome) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    fecharMenu();
    window.scrollTo(0, 0);
    TELAS[nome]($("tela"));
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

  function cabeca(sobre, titulo, acao) {
    return '<div class="cabeca"><div><div class="sobre">' + esc(sobre) + "</div><h1>" + esc(titulo) + "</h1></div>" + (acao || "") + "</div>";
  }

  // Tela: Início
  function telaInicio(t) {
    var hoje = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    var ativos = estado.equipe.filter(function (q) { return !q.pendente && q.ativo; }).length;
    var pendentes = estado.equipe.filter(function (q) { return q.pendente; }).length;
    var unidades = estado.unidades.filter(function (u) { return u.ativa; }).length;
    var primeiro = String(estado.eu.nome || "").split(" ")[0];
    var convidou = estado.equipe.length > 1;
    var passo = function (feito, n, titulo, texto, link) {
      return '<li class="' + (feito ? "feito" : "") + '"><span class="num">' + (feito ? "✓" : n) + "</span><div><b>" + titulo + "</b><small>" + texto + (link ? " " + link : "") + "</small></div></li>";
    };
    t.innerHTML = cabeca(hoje.charAt(0).toUpperCase() + hoje.slice(1), "Olá, " + primeiro) +
      (estado.convites.length ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Convites para outras equipes</h2></div><div class="lista-convites">' + listaConvites() + "</div></div>" : "") +
      '<div class="cc-indicadores">' +
      '<div class="cc-indicador"><small>Plano</small><strong>' + esc(PLANOS[estado.empresa.plano] || estado.empresa.plano) + "</strong><span>desde " + data(estado.empresa.plano_desde) + "</span></div>" +
      '<div class="cc-indicador"><small>Pessoas na equipe</small><strong>' + ativos + "</strong><span>" + (pendentes ? pendentes + (pendentes > 1 ? " convites pendentes" : " convite pendente") : "nenhum convite pendente") + "</span></div>" +
      '<div class="cc-indicador"><small>Unidades</small><strong>' + unidades + "</strong><span>" + (unidades > 1 ? "unidades ativas" : "unidade ativa") + "</span></div>" +
      "</div>" +
      (!gestor() ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span><b>Agenda, pacientes e prontuário chegam nas próximas etapas do Care.</b> Por enquanto, o painel tem a equipe, as unidades e os dados da clínica.</span></div>" :
      '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Primeiros passos</h2></div><ol class="passos">' +
      passo(true, 1, "Cadastrar a clínica", "Feito. Confira os dados quando quiser.", '<a href="#clinica">Dados da clínica</a>') +
      passo(convidou, 2, "Convidar a equipe", "Cada pessoa entra com a própria Conta Abanô e aceita o convite.", '<a href="#equipe">Equipe</a>') +
      passo(false, 3, "Clientes, pacientes e Conexão Abanô", "Próxima etapa do Care: cadastrar tutores e animais e trazer os pets que já estão no Abanô, com autorização do tutor.") +
      passo(false, 4, "Agenda e prontuário", "Depois vêm a agenda por unidade e o prontuário com vacinas e exames.") +
      "</ol></div>");
    t.querySelectorAll("[data-convite]").forEach(function (b) { b.addEventListener("click", function () { responderConvite(b); }); });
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
      return "<tr><td><b>" + esc(q.nome) + (eu ? " (você)" : "") + "</b><small>" + (q.arroba ? "@" + esc(q.arroba) : "") + "</small></td><td>" + papel + "</td><td>" + status + "</td><td class=\"data\">" + data(q.desde) + '</td><td class="acoes">' + acoes + "</td></tr>";
    }).join("");
    t.innerHTML = cabeca(estado.empresa.nome, "Equipe") +
      (pode ? '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Convidar alguém</h2></div>' +
        '<form id="form-convite" class="cc-campos" novalidate><div class="form-linha">' +
        '<div class="cc-campo"><label for="c-contato">E-mail ou @usuario da Conta Abanô</label><input id="c-contato" autocomplete="off" placeholder="nome@exemplo.com ou @usuario"></div>' +
        '<div class="cc-campo curto"><label for="c-papel">Papel</label><select id="c-papel">' + opcoes(papeisConvite, "veterinario") + "</select></div>" +
        '<button class="cc-botao cc-botao-principal" type="submit">' + icone("mais") + "Convidar</button></div>" +
        '<div class="mensagem" id="c-msg" role="status"></div>' +
        '<p class="ajuda" style="margin:0;font-size:14px;color:var(--texto-apoio)">A pessoa precisa ter Conta Abanô. Ela vê o convite quando entrar no Abanô Care e só passa a ter acesso depois de aceitar.</p></form></div>'
        : '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span>Só o dono e a administração convidam e mudam papéis.</span></div>") +
      '<div class="cc-tabela-caixa"><table class="cc-tabela"><thead><tr><th>Pessoa</th><th>Papel</th><th>Status</th><th>Desde</th><th><span class="so-leitor">Ações</span></th></tr></thead><tbody>' + linhas + "</tbody></table></div>" +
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

    function depois(p) {
      p.then(function () { return D.equipe(estado.empresa.id); })
        .then(function (q) { estado.equipe = q; telaEquipe(t); })
        .catch(function (e) { aviso($("eq-msg"), "erro", esc(traduzir(e))); });
    }
    t.querySelectorAll("[data-papel]").forEach(function (s) {
      s.addEventListener("change", function () { depois(D.mudarMembro(estado.empresa.id, s.dataset.papel, { papel: s.value })); });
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
      t.innerHTML = cabeca("Empresa", "Dados da clínica") +
        '<div class="cc-cartao"><dl class="dl"><dt>Nome</dt><dd>' + esc(e.nome) + "</dd><dt>Tipo</dt><dd>" + esc(TIPOS[e.tipo] || e.tipo) + "</dd><dt>WhatsApp</dt><dd>" + esc(telefone(zap)) + "</dd><dt>Cidade</dt><dd>" + esc(e.cidade || "") + (e.estado ? "/" + esc(e.estado) : "") + "</dd></dl></div>" + plano;
      return;
    }
    t.innerHTML = cabeca("Empresa", "Dados da clínica") +
      '<div class="cc-cartao"><form id="form-dados" class="cc-campos" novalidate>' +
      '<div class="cc-campo"><label for="d-nome">Nome</label><input id="d-nome" maxlength="80" value="' + esc(e.nome) + '"></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="d-tipo">Tipo</label><select id="d-tipo">' + opcoes(TIPOS, e.tipo) + "</select></div>" +
      '<div class="cc-campo"><label for="d-cnpj">CNPJ <span class="opcional">(opcional)</span></label><input id="d-cnpj" inputmode="numeric" value="' + esc(e.cnpj || "") + '"></div></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="d-whatsapp">WhatsApp <span class="opcional">(opcional)</span></label><input id="d-whatsapp" inputmode="tel" value="' + esc(telefone(zap)) + '"></div>' +
      '<div class="cc-campo"><label for="d-email">E-mail de contato <span class="opcional">(opcional)</span></label><input id="d-email" type="email" value="' + esc(e.email || "") + '"></div></div>' +
      '<div class="cc-campos-2"><div class="cc-campo"><label for="d-cidade">Cidade <span class="opcional">(opcional)</span></label><input id="d-cidade" maxlength="80" value="' + esc(e.cidade || "") + '"></div>' +
      '<div class="cc-campo"><label for="d-estado">Estado <span class="opcional">(opcional)</span></label><select id="d-estado">' + opcoesUF(e.estado || "") + "</select></div></div>" +
      '<div class="mensagem" id="d-msg" role="status"></div>' +
      '<div><button class="cc-botao cc-botao-principal" type="submit">Salvar</button></div></form></div>' + plano;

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
