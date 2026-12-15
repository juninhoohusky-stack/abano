/* Abanô — "Clínicas e serviços" na Minha conta.
   O tutor vê os pedidos de clínicas e serviços que usam o Abanô Care,
   escolhe o que liberar, muda ou revoga. Usa o cliente criado em conta.js.
   A seção fica escondida até o Abanô Care estar ativo no banco. */
(function () {
  "use strict";
  var secao = document.getElementById("clinicas");
  var caixa = document.getElementById("clinicas-lista");
  if (!secao || !caixa) return;

  var ESCOPOS = [
    ["perfil", "Seu nome, e-mail e cidade", "Para a empresa criar seu cadastro sem você precisar repetir."],
    ["pets", "Dados dos pets", "Nome, espécie, raça, sexo, idade e tipo sanguíneo."],
    ["vacinas", "Vacinas na carteirinha", "As vacinas aplicadas lá aparecem na carteirinha do pet aqui no Abanô."]
  ];
  var NOMES = { perfil: "nome, e-mail e cidade", pets: "dados dos pets", vacinas: "vacinas na carteirinha", agenda: "agenda", exames: "exames" };
  var TIPOS = { clinica: "Clínica veterinária", hospital: "Hospital veterinário", petshop: "Petshop", banho_tosa: "Banho e tosa", adestrador: "Adestramento", hotel: "Hotel e creche", outro: "Serviço pet" };

  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }
  function data(v) { try { return new Date(v).toLocaleDateString("pt-BR"); } catch (e) { return ""; } }
  function erroTexto(e) {
    var m = String((e && e.message) || "");
    if (/não encontrado|expirado/i.test(m)) return "Esse pedido expirou ou já foi respondido. Atualize a página.";
    if (/fetch|network/i.test(m)) return "Sem conexão. Tente de novo.";
    return "Não deu certo agora. Tente de novo em instantes.";
  }
  function rpc(nome, args) {
    return window.abanoSb.rpc(nome, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; });
  }

  function marcas(v, editavel) {
    var atuais = v.status === "pendente" ? ["perfil", "pets"] : (v.escopos || []);
    return '<fieldset class="care-escopos"><legend>O que ' + esc(v.empresa) + " pode ver</legend>" + ESCOPOS.map(function (e) {
      return '<label class="care-opcao"><input type="checkbox" name="escopo" value="' + e[0] + '"' + (atuais.indexOf(e[0]) > -1 ? " checked" : "") + (editavel ? "" : " disabled") +
        "><span><b>" + esc(e[1]) + "</b><small>" + esc(e[2]) + "</small></span></label>";
    }).join("") + "</fieldset>";
  }
  function escolhidos(cartao) {
    return Array.prototype.map.call(cartao.querySelectorAll('input[name="escopo"]:checked'), function (i) { return i.value; });
  }

  function cartao(v) {
    var onde = [TIPOS[v.tipo] || "Serviço pet", [v.cidade, v.estado].filter(Boolean).join("/")].filter(Boolean).join(" · ");
    var topo = '<div class="care-topo"><div><b class="care-nome">' + esc(v.empresa) + "</b><small>" + esc(onde) + "</small></div>";
    if (v.status === "pendente") {
      return '<article class="care-cartao pendente" data-id="' + esc(v.id) + '">' + topo + '<span class="care-selo novo">Pedido novo</span></div>' +
        "<p>" + esc(v.empresa) + " usa o Abanô Care e quer conectar seus pets ao cadastro de lá. Pedido de " + data(v.solicitado_em) + ".</p>" +
        marcas(v, true) +
        '<p class="care-msg" role="alert"></p><div class="ado-links"><button class="btn" type="button" data-acao="aceitar">Autorizar</button>' +
        '<button class="btn btn-sec" type="button" data-acao="recusar">Recusar</button></div></article>';
    }
    if (v.status === "autorizado") {
      return '<article class="care-cartao" data-id="' + esc(v.id) + '">' + topo + '<span class="care-selo ok">Conectado</span></div>' +
        "<p>Liberado: " + esc((v.escopos || []).map(function (e) { return NOMES[e] || e; }).join(", ")) + ".</p>" +
        '<details class="care-mudar"><summary>Mudar o que liberei</summary>' + marcas(v, true) +
        '<p class="care-msg" role="alert"></p><div class="ado-links"><button class="btn" type="button" data-acao="salvar">Salvar</button>' +
        '<button class="btn btn-sec" type="button" data-acao="revogar">Revogar tudo</button></div></details></article>';
    }
    var texto = { recusado: "Você recusou o pedido.", revogado: "Você revogou o acesso. A empresa não recebe mais nada novo do Abanô.", expirado: "O pedido venceu sem resposta." }[v.status] || "";
    return '<article class="care-cartao passado">' + topo + "</div><p>" + esc(texto) + "</p></article>";
  }

  function desenhar(lista) {
    secao.hidden = false;
    caixa.innerHTML = lista.length ? lista.map(cartao).join("")
      : '<p class="care-vazio">Nenhum pedido por enquanto. Quando uma clínica ou serviço pedir para conectar seus pets, o pedido aparece aqui e no sininho.</p>';
    if (location.hash === "#clinicas") secao.scrollIntoView({ block: "start" });
  }

  function carregar() {
    return rpc("care_meus_vinculos").then(desenhar, function () { secao.hidden = true; });
  }

  caixa.addEventListener("click", function (ev) {
    var b = ev.target.closest("button[data-acao]");
    if (!b) return;
    var c = b.closest(".care-cartao"), id = c.dataset.id, msg = c.querySelector(".care-msg"), acao = b.dataset.acao, pedido;
    var esc1 = escolhidos(c);
    msg.textContent = "";
    if (acao === "aceitar") {
      if (!esc1.length) { msg.textContent = "Marque pelo menos uma opção para autorizar, ou recuse o pedido."; return; }
      pedido = rpc("care_responder_vinculo", { p_vinculo: id, p_aceitar: true, p_escopos: esc1 });
    } else if (acao === "recusar") {
      pedido = rpc("care_responder_vinculo", { p_vinculo: id, p_aceitar: false, p_escopos: [] });
    } else if (acao === "salvar") {
      if (!esc1.length) { msg.textContent = "Para não liberar nada, use Revogar tudo."; return; }
      pedido = rpc("care_alterar_vinculo", { p_vinculo: id, p_escopos: esc1 });
    } else if (acao === "revogar") {
      if (!window.confirm("Revogar o acesso? A empresa não recebe mais nada novo do Abanô. O que ela já tinha cadastrado continua com ela.")) return;
      pedido = rpc("care_alterar_vinculo", { p_vinculo: id, p_escopos: [] });
    } else return;
    c.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
    pedido.then(carregar).catch(function (e) {
      c.querySelectorAll("button").forEach(function (x) { x.disabled = false; });
      msg.textContent = erroTexto(e);
    });
  });

  // Espera o conta.js criar o cliente e a pessoa estar logada
  var tentativas = 0;
  (function esperar() {
    if (window.abanoSb) {
      window.abanoSb.auth.getSession().then(function (r) { if (r.data && r.data.session) carregar(); });
      window.abanoSb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT") secao.hidden = true; });
      return;
    }
    if (++tentativas < 40) setTimeout(esperar, 150);
  })();
})();
