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

  var TELAS = { inicio: telaInicio, equipe: telaEquipe, unidades: telaUnidades, clinica: telaClinica,
    clientes: telaClientes, cliente: telaCliente, agenda: telaAgenda, servicos: telaServicos, pacientes: telaPacientes, paciente: telaPaciente, conexao: telaConexao };
  var MENU_DE = { cliente: "clientes", paciente: "pacientes" };
  function rota() {
    var partes = location.hash.slice(1).split("/"), nome = partes[0], param = partes[1] ? decodeURIComponent(partes[1]) : null;
    if (!TELAS[nome] || ((nome === "cliente" || nome === "paciente") && !param)) nome = "inicio";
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
      (!gestor() ? '<div class="cc-alerta cc-alerta-info">' + icone("sino") + "<span><b>O prontuário chega na próxima etapa do Care.</b> Já dá para usar a agenda, cadastrar clientes e pacientes e usar a Conexão Abanô.</span></div>" :
      '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Primeiros passos</h2></div><ol class="passos">' +
      passo(true, 1, "Cadastrar a clínica", "Feito. Confira os dados quando quiser.", '<a href="#clinica">Dados da clínica</a>') +
      passo(convidou, 2, "Convidar a equipe", "Cada pessoa entra com a própria Conta Abanô e aceita o convite.", '<a href="#equipe">Equipe</a>') +
      passo(false, 3, "Cadastrar clientes e pacientes", "Cadastre à mão ou traga tutor e pets que já estão no Abanô, com autorização do tutor.", '<a href="#clientes">Clientes</a> · <a href="#conexao">Conexão Abanô</a>') +
      passo(false, 4, "Cadastrar os serviços e abrir a agenda", "Com os serviços cadastrados, a duração de cada horário vem pronta.", '<a href="#servicos">Serviços</a> · <a href="#agenda">Agenda</a>') +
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
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Cadastro</h2><a class="cc-link" href="#cliente/' + esc(tutor.id) + '">Ver o tutor</a></div><form id="form-paciente" class="cc-campos" novalidate>' + camposPaciente(p) +
        '<div class="mensagem" id="a-msg" role="status"></div><div><button class="cc-botao cc-botao-principal" type="submit">Salvar</button></div></form></div>' +
        '<div class="cc-cartao"><div class="cc-cartao-topo"><h2>Prontuário</h2><span class="cc-selo cc-selo-neutro">Em breve</span></div><p class="apoio">Atendimentos, vacinas, exames e prescrições deste paciente vão aparecer aqui na etapa do prontuário.</p></div>';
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
