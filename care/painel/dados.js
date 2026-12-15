/* Abanô Care: acesso aos dados do painel.
   Duas versões com as mesmas funções:
   - real: Supabase (schema "care"), com a mesma Conta Abanô do site;
   - demonstração (?demo=1): tudo no próprio navegador (localStorage), para testar
     antes de o banco existir. As regras principais do banco são imitadas aqui.
   Depende de lista.js (SUPABASE_URL, SUPABASE_CHAVE) e, na versão real, de supabase-js. */
(function () {
  "use strict";

  var busca = new URLSearchParams(location.search);
  if (busca.get("demo") === "1") sessionStorage.setItem("care-demo", "1");
  if (busca.get("demo") === "0") sessionStorage.removeItem("care-demo");
  var DEMO = sessionStorage.getItem("care-demo") === "1";

  function erro(msg, code) { var e = new Error(msg); e.code = code || "P0001"; return e; }

  // ---------- Versão real ----------
  function real() {
    var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CHAVE, {
      auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    var care = sb.schema("care");
    function r(p) { return p.then(function (x) { if (x.error) throw x.error; return x.data; }); }

    return {
      demo: false,
      sessao: function () {
        return sb.auth.getSession().then(function (x) {
          var s = x.data.session;
          if (!s) return null;
          return sb.from("perfis").select("nome, usuario").eq("id", s.user.id).maybeSingle().then(function (p) {
            var d = p.data || {};
            return { id: s.user.id, email: s.user.email, nome: d.nome || s.user.email, arroba: d.usuario || "" };
          });
        });
      },
      aoSair: function (fn) { sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT") fn(); }); },
      sair: function () { return sb.auth.signOut(); },
      empresas: function () { return r(care.from("empresas").select("*").order("nome")); },
      criarEmpresa: function (d) { return r(care.from("empresas").insert(d).select().single()); },
      editarEmpresa: function (id, d) { return r(care.from("empresas").update(d).eq("id", id).select().single()); },
      unidades: function (empresa) { return r(care.from("unidades").select("*").eq("empresa", empresa).order("principal", { ascending: false }).order("nome")); },
      criarUnidade: function (empresa, d) { d.empresa = empresa; return r(care.from("unidades").insert(d).select().single()); },
      editarUnidade: function (id, d) { return r(care.from("unidades").update(d).eq("id", id).select().single()); },
      equipe: function (empresa) { return r(care.rpc("equipe_da_empresa", { p_empresa: empresa })); },
      convidar: function (empresa, contato, papel) { return r(care.rpc("convidar_membro", { p_empresa: empresa, p_contato: contato, p_papel: papel })); },
      mudarMembro: function (empresa, usuario, d) { return r(care.from("equipe").update(d).eq("empresa", empresa).eq("usuario", usuario)); },
      removerMembro: function (empresa, usuario) { return r(care.from("equipe").delete().eq("empresa", empresa).eq("usuario", usuario)); },
      meusConvites: function () { return r(care.rpc("meus_convites")); },
      responderConvite: function (empresa, aceitar) { return r(care.rpc("responder_convite", { p_empresa: empresa, p_aceitar: aceitar })); }
    };
  }

  // ---------- Versão de demonstração ----------
  function demo() {
    var CHAVE = "care-demo-dados";
    var EU = { id: "demo-eu", email: "camila@exemplo.com", nome: "Camila Rocha", arroba: "camila" };
    function ler() {
      try { return JSON.parse(localStorage.getItem(CHAVE)) || novo(); } catch (e) { return novo(); }
    }
    function novo() {
      return {
        empresas: [], unidades: [], equipe: [],
        // Um convite de exemplo, para ver como a pessoa convidada aceita
        convites: [{ empresa: { id: "demo-convite", nome: "Hospital Veterinário Exemplo", tipo: "hospital", cidade: "Santos", estado: "SP" }, papel: "veterinario", convidado_em: new Date().toISOString() }]
      };
    }
    function gravar(b) { localStorage.setItem(CHAVE, JSON.stringify(b)); }
    function id() { return "demo-" + Math.random().toString(36).slice(2, 10); }
    function agora() { return new Date().toISOString(); }
    function espera(v) { return new Promise(function (ok) { setTimeout(function () { ok(v); }, 120); }); }
    function falha(e) { return new Promise(function (ok, no) { setTimeout(function () { no(e); }, 120); }); }
    function copia(v) { return JSON.parse(JSON.stringify(v)); }
    function papelDe(b, empresa) {
      var m = b.equipe.filter(function (q) { return q.empresa === empresa && q.usuario === EU.id && q.aceito_em && q.ativo; })[0];
      return m ? m.papel : null;
    }
    function exigir(b, empresa, papeis) {
      var p = papelDe(b, empresa);
      if (!p || (papeis && papeis.indexOf(p) < 0)) throw erro("Sem permissão.");
    }
    function novaEmpresa(b, d, papel) {
      var e = {
        id: d.id || id(), nome: d.nome, tipo: d.tipo, cnpj: d.cnpj || null, cpf: null, whatsapp: d.whatsapp || null,
        email: d.email || null, cidade: d.cidade || null, estado: d.estado || null,
        plano: "teste", plano_desde: agora(), criado_por: EU.id, criado_em: agora()
      };
      b.empresas.push(e);
      b.equipe.push({ empresa: e.id, usuario: EU.id, nome: EU.nome, arroba: EU.arroba, papel: papel, unidade: null, crmv: null, ativo: true, aceito_em: agora(), criado_em: agora() });
      b.unidades.push({ id: id(), empresa: e.id, nome: "Principal", principal: true, whatsapp: e.whatsapp, endereco: null, cidade: e.cidade, estado: e.estado, ativa: true, criado_em: agora() });
      return e;
    }
    function validarEmpresa(d) {
      if (!d.nome || d.nome.trim().length < 2) throw erro("O nome precisa ter pelo menos 2 letras.", "23514");
    }

    return {
      demo: true,
      sessao: function () { return espera(copia(EU)); },
      aoSair: function () {},
      sair: function () { localStorage.removeItem(CHAVE); sessionStorage.removeItem("care-demo"); return espera(); },
      empresas: function () {
        var b = ler();
        return espera(copia(b.empresas.filter(function (e) { return papelDe(b, e.id); }).sort(function (x, y) { return x.nome.localeCompare(y.nome); })));
      },
      criarEmpresa: function (d) {
        try { validarEmpresa(d); var b = ler(); var e = novaEmpresa(b, d, "dono"); gravar(b); return espera(copia(e)); } catch (x) { return falha(x); }
      },
      editarEmpresa: function (eid, d) {
        try {
          var b = ler(); exigir(b, eid, ["dono", "admin"]); validarEmpresa(d);
          var e = b.empresas.filter(function (x) { return x.id === eid; })[0];
          ["nome", "tipo", "cnpj", "whatsapp", "email", "cidade", "estado"].forEach(function (k) { if (k in d) e[k] = d[k]; });
          gravar(b); return espera(copia(e));
        } catch (x) { return falha(x); }
      },
      unidades: function (empresa) {
        var b = ler();
        return espera(copia(b.unidades.filter(function (u) { return u.empresa === empresa; })
          .sort(function (x, y) { return (y.principal - x.principal) || x.nome.localeCompare(y.nome); })));
      },
      criarUnidade: function (empresa, d) {
        try {
          var b = ler(); exigir(b, empresa, ["dono", "admin"]);
          var e = b.empresas.filter(function (x) { return x.id === empresa; })[0];
          var ativas = b.unidades.filter(function (u) { return u.empresa === empresa && u.ativa; }).length;
          if (ativas >= 1 && e.plano !== "business") throw erro("Mais de uma unidade é do plano Business.");
          var u = { id: id(), empresa: empresa, nome: d.nome, principal: false, whatsapp: d.whatsapp || null, endereco: d.endereco || null, cidade: d.cidade || null, estado: d.estado || null, ativa: true, criado_em: agora() };
          b.unidades.push(u); gravar(b); return espera(copia(u));
        } catch (x) { return falha(x); }
      },
      editarUnidade: function (uid, d) {
        try {
          var b = ler(); var u = b.unidades.filter(function (x) { return x.id === uid; })[0];
          exigir(b, u.empresa, ["dono", "admin"]);
          if (u.principal && d.ativa === false) throw erro("A unidade principal não pode ser desativada.");
          Object.keys(d).forEach(function (k) { u[k] = d[k]; }); gravar(b); return espera(copia(u));
        } catch (x) { return falha(x); }
      },
      equipe: function (empresa) {
        try {
          var b = ler(); exigir(b, empresa);
          var gestor = ["dono", "admin"].indexOf(papelDe(b, empresa)) > -1;
          return espera(copia(b.equipe.filter(function (q) { return q.empresa === empresa && (q.aceito_em || gestor); })
            .map(function (q) { return { usuario: q.usuario, nome: q.nome, arroba: q.arroba, papel: q.papel, unidade: q.unidade, crmv: q.crmv, ativo: q.ativo, pendente: !q.aceito_em, desde: q.aceito_em || q.criado_em }; })));
        } catch (x) { return falha(x); }
      },
      convidar: function (empresa, contato, papel) {
        try {
          var b = ler(); exigir(b, empresa, ["dono", "admin"]);
          var c = contato.trim().toLowerCase();
          // Na demonstração, todo contato "existe": vira um convite pendente
          var arroba = c.charAt(0) === "@" ? c.slice(1) : c.split("@")[0];
          var uid = "demo-" + arroba;
          if (!b.equipe.some(function (q) { return q.empresa === empresa && q.usuario === uid; })) {
            b.equipe.push({ empresa: empresa, usuario: uid, nome: arroba.charAt(0).toUpperCase() + arroba.slice(1), arroba: arroba, papel: papel, unidade: null, crmv: null, ativo: true, aceito_em: null, criado_em: agora() });
            gravar(b);
          }
          return espera("Se existir uma Conta Abanô com esse contato, a pessoa vai ver o convite ao entrar no Abanô Care.");
        } catch (x) { return falha(x); }
      },
      mudarMembro: function (empresa, usuario, d) {
        try {
          var b = ler(); exigir(b, empresa, ["dono", "admin"]);
          var q = b.equipe.filter(function (x) { return x.empresa === empresa && x.usuario === usuario; })[0];
          if ((q.papel === "dono" || d.papel === "dono") && papelDe(b, empresa) !== "dono") throw erro("Só o dono pode mexer no papel de dono.");
          Object.keys(d).forEach(function (k) { q[k] = d[k]; }); gravar(b); return espera();
        } catch (x) { return falha(x); }
      },
      removerMembro: function (empresa, usuario) {
        try {
          var b = ler(); exigir(b, empresa, ["dono", "admin"]);
          var q = b.equipe.filter(function (x) { return x.empresa === empresa && x.usuario === usuario; })[0];
          if (q.papel === "dono" && papelDe(b, empresa) !== "dono") throw erro("Só o dono pode mexer no papel de dono.");
          b.equipe = b.equipe.filter(function (x) { return x !== q; }); gravar(b); return espera();
        } catch (x) { return falha(x); }
      },
      meusConvites: function () {
        var b = ler();
        return espera(copia(b.convites.map(function (c) { return { empresa: c.empresa.id, nome: c.empresa.nome, tipo: c.empresa.tipo, cidade: c.empresa.cidade, estado: c.empresa.estado, papel: c.papel, convidado_em: c.convidado_em }; })));
      },
      responderConvite: function (empresa, aceitar) {
        var b = ler();
        var c = b.convites.filter(function (x) { return x.empresa.id === empresa; })[0];
        if (!c) return falha(erro("Convite não encontrado."));
        b.convites = b.convites.filter(function (x) { return x !== c; });
        if (aceitar) {
          var e = novaEmpresa(b, c.empresa, c.papel);
          // A empresa do convite já tinha um dono
          b.equipe.push({ empresa: e.id, usuario: "demo-dono", nome: "Dra. Paula Lima", arroba: "paula", papel: "dono", unidade: null, crmv: "SP-12345", ativo: true, aceito_em: agora(), criado_em: agora() });
          e.criado_por = "demo-dono";
        }
        gravar(b); return espera();
      }
    };
  }

  window.CareDados = DEMO ? demo() : real();
})();
