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

  // ---------- Funções e permissões ----------
  // Mesma tabela de care._nivel_padrao e care.nivel (sql/004_equipe_permissoes.sql): mudar nos dois.
  // Nível: 0 não vê, 1 vê, 2 vê e edita. Quem decide de verdade é o banco; aqui só define o que aparece.
  var PERM = {
    FUNCOES: { dono: "Dono", admin: "Administração", gerente: "Gerente", veterinario: "Veterinário(a)", auxiliar: "Auxiliar", recepcao: "Recepção", groomer: "Banho e tosa", adestrador: "Adestramento", financeiro: "Financeiro", estoquista: "Estoque" },
    TODOS: ["cadastros", "agenda", "clinico", "servicos", "financeiro", "estoque"],
    funcoes: function (q) { return q ? [q.papel].concat((q.funcoes || []).filter(function (f) { return f !== q.papel; })) : []; },
    total: function (q) { var f = PERM.funcoes(q); return f.indexOf("dono") > -1 || f.indexOf("admin") > -1; },
    padrao: function (f, m) {
      var tem = function (l) { return l.split(" ").indexOf(f) > -1; };
      if (tem("dono admin")) return 2;
      if (m === "cadastros" || m === "agenda") return tem("gerente veterinario auxiliar recepcao groomer adestrador") ? 2 : f === "financeiro" ? 1 : 0;
      if (m === "clinico") return tem("veterinario auxiliar") ? 2 : 0;
      if (m === "servicos") return f === "gerente" ? 2 : 1;
      if (m === "financeiro") return tem("gerente financeiro") ? 2 : 0;
      if (m === "estoque") return tem("gerente estoquista") ? 2 : tem("veterinario auxiliar recepcao") ? 1 : 0;
      return 0;
    },
    // O que as funções já trazem, sem os ajustes da pessoa
    base: function (q, m) { return Math.max.apply(null, PERM.funcoes(q).map(function (f) { return PERM.padrao(f, m); })); },
    nivel: function (q, m) {
      if (!q || q.ativo === false || q.pendente) return 0;
      if (PERM.total(q)) return 2;
      var a = (q.permissoes || {})[m], v = a == null ? PERM.base(q, m) : a;
      if (m === "cadastros" && v === 0 && ["agenda", "clinico", "financeiro"].some(function (x) { return PERM.nivel(q, x) > 0; })) v = 1;
      return v;
    },
    acao: function (q, a) {
      if (!q || q.ativo === false || q.pendente) return false;
      if (PERM.total(q)) return true;
      var f = PERM.funcoes(q), x = (q.permissoes || {})[a];
      if (a === "assinar") return f.indexOf("veterinario") > -1 && x !== false && PERM.nivel(q, "clinico") === 2;
      return x == null ? a !== "exportar" && f.indexOf("gerente") > -1 : x;
    }
  };
  window.CarePermissoes = PERM;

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
            return { id: s.user.id, email: s.user.email, nome: d.nome || (s.user.user_metadata || {}).nome || s.user.email, arroba: d.usuario || "", meta: s.user.user_metadata || {} };
          });
        });
      },
      // Conta liberada para o Care (comunidade ou aceite feito no Care)
      minhaConta: function () {
        return r(care.rpc("minha_conta")).catch(function (e) {
          // Banco ainda sem o 002_conta_so_care.sql: segue como antes
          if (e && (e.code === "PGRST202" || e.code === "42883")) return { ativa: true, comunidade: true };
          throw e;
        });
      },
      // Confirmação do e-mail (mesma da adoção no site): código por e-mail e marca no perfil
      enviarCodigo: function (email, captcha) {
        return sb.auth.signInWithOtp({ email: email, options: { shouldCreateUser: false, captchaToken: captcha,
          emailRedirectTo: location.origin + "/entrar.html?volta=" + encodeURIComponent("/care/painel/") } }).then(function (x) { if (x.error) throw x.error; });
      },
      confirmarCodigo: function (email, codigo) {
        return sb.auth.verifyOtp({ email: email, token: codigo, type: "email" }).then(function (x) {
          if (x.error) throw x.error;
          return r(sb.rpc("marcar_email_verificado"));
        });
      },
      // Abriu o link do e-mail: a sessão nova vem marcada como "otp"/"magiclink"
      marcarSeVeioPorEmail: function () {
        return sb.auth.getSession().then(function (x) {
          var s = x.data.session; if (!s) return false;
          try {
            var p = JSON.parse(atob(s.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
            if (!(p.amr || []).some(function (a) { return /^(otp|magiclink|recovery|invite|email_change)$/.test(a.method); })) return false;
          } catch (e) { return false; }
          return r(sb.rpc("marcar_email_verificado")).catch(function () { return false; });
        });
      },
      aceitarTermos: function (versao, comunidade) { return r(care.rpc("aceitar_termos", { p_versao: versao, p_comunidade: !!comunidade })); },
      aoSair: function (fn) { sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT") fn(); }); },
      sair: function () { return sb.auth.signOut(); },
      empresas: function () { return r(care.from("empresas").select("*").order("nome")); },
      criarEmpresa: function (d) { return r(care.from("empresas").insert(d).select().single()); },
      editarEmpresa: function (id, d) { return r(care.from("empresas").update(d).eq("id", id).select().single()); },
      unidades: function (empresa) { return r(care.from("unidades").select("*").eq("empresa", empresa).order("principal", { ascending: false }).order("nome")); },
      criarUnidade: function (empresa, d) { d.empresa = empresa; return r(care.from("unidades").insert(d).select().single()); },
      editarUnidade: function (id, d) { return r(care.from("unidades").update(d).eq("id", id).select().single()); },
      equipe: function (empresa) { return r(care.rpc("equipe_da_empresa", { p_empresa: empresa })); },
      convidar: function (empresa, contato, papel, funcionario) {
        var d = { p_empresa: empresa, p_contato: contato, p_papel: papel };
        if (funcionario) d.p_funcionario = funcionario;
        return r(care.rpc("convidar_membro", d));
      },
      mudarMembro: function (empresa, usuario, d) { return r(care.from("equipe").update(d).eq("empresa", empresa).eq("usuario", usuario).select("usuario").single()); },
      funcionarios: function (empresa) { return r(care.from("funcionarios").select("*").eq("empresa", empresa).order("nome")); },
      criarFuncionario: function (empresa, d) { d.empresa = empresa; return r(care.from("funcionarios").insert(d).select().single()); },
      editarFuncionario: function (id, d) { return r(care.from("funcionarios").update(d).eq("id", id).select().single()); },
      historico: function (empresa, usuario, tabelas, antes) { return r(care.rpc("historico", { p_empresa: empresa, p_usuario: usuario || null, p_tabelas: tabelas || null, p_antes: antes || null })); },
      removerMembro: function (empresa, usuario) { return r(care.from("equipe").delete().eq("empresa", empresa).eq("usuario", usuario)); },
      meusConvites: function () { return r(care.rpc("meus_convites")); },
      responderConvite: function (empresa, aceitar) { return r(care.rpc("responder_convite", { p_empresa: empresa, p_aceitar: aceitar })); },
      clientes: function (empresa) { return r(care.from("clientes").select("*, pacientes(id, nome, especie, obito_em)").eq("empresa", empresa).order("nome")); },
      cliente: function (id) { return r(care.from("clientes").select("*, pacientes(*)").eq("id", id).single()); },
      criarCliente: function (empresa, d) { d.empresa = empresa; return r(care.from("clientes").insert(d).select().single()); },
      editarCliente: function (id, d) { return r(care.from("clientes").update(d).eq("id", id).select().single()); },
      pacientes: function (empresa) { return r(care.from("pacientes").select("*, clientes(id, nome, tutor)").eq("empresa", empresa).order("nome")); },
      paciente: function (id) { return r(care.from("pacientes").select("*, clientes(id, nome, tutor)").eq("id", id).single()); },
      criarPaciente: function (empresa, d) { d.empresa = empresa; return r(care.from("pacientes").insert(d).select().single()); },
      editarPaciente: function (id, d) { return r(care.from("pacientes").update(d).eq("id", id).select().single()); },
      // A empresa só vê vínculos autorizados ou revogados (o banco esconde pedidos pendentes e recusados)
      vinculos: function (empresa) {
        return Promise.all([
          r(care.from("vinculos").select("id, status, escopos, respondido_em, revogado_em").eq("empresa", empresa).order("respondido_em", { ascending: false })),
          r(care.from("clientes").select("id, nome, vinculo").eq("empresa", empresa).not("vinculo", "is", null))
        ]).then(function (x) {
          return x[0].map(function (v) { var c = x[1].filter(function (k) { return k.vinculo === v.id; })[0]; v.cliente = c || null; return v; });
        });
      },
      solicitarVinculo: function (empresa, contato) { return r(care.rpc("solicitar_vinculo", { p_empresa: empresa, p_contato: contato })); },
      importarTutor: function (vinculo) { return r(care.rpc("importar_tutor", { p_vinculo: vinculo })); },
      servicos: function (empresa) { return r(care.from("servicos").select("*").eq("empresa", empresa).order("nome")); },
      criarServico: function (empresa, d) { d.empresa = empresa; return r(care.from("servicos").insert(d).select().single()); },
      editarServico: function (id, d) { return r(care.from("servicos").update(d).eq("id", id).select().single()); },
      agenda: function (empresa, unidade, de, ate) {
        return r(care.from("agendamentos").select("*, pacientes(id, nome, especie, clientes(id, nome, whatsapp)), servicos(id, nome)")
          .eq("empresa", empresa).eq("unidade", unidade).gte("inicio", de).lt("inicio", ate).order("inicio"));
      },
      criarAgendamento: function (empresa, d) { d.empresa = empresa; return r(care.from("agendamentos").insert(d).select().single()); },
      editarAgendamento: function (id, d) { return r(care.from("agendamentos").update(d).eq("id", id).select().single()); },
      aguardando: function (empresa, unidade, de) { return r(care.from("agendamentos").select("id").eq("empresa", empresa).eq("unidade", unidade).eq("status", "chegou").gte("inicio", de)); },
      priorizar: function (id, n) { return r(care.rpc("priorizar", { p_agendamento: id, p_prioridade: n })); },
      registrarEncaixe: function (empresa, unidade, d) {
        return r(care.rpc("registrar_encaixe", { p_empresa: empresa, p_unidade: unidade, p_paciente: d.paciente, p_novo: d.novo, p_servico: d.servico, p_profissional: d.profissional, p_observacoes: d.observacoes }));
      },
      atendimentoDoHorario: function (agendamento) {
        return r(care.from("atendimentos").select("id").eq("agendamento", agendamento).is("cancelado_em", null).order("criado_em", { ascending: false }).limit(1)).then(function (l) { return l[0] || null; });
      },
      // Início: vacinas com próxima dose nos próximos 30 dias e exames sem resultado (só equipe clínica enxerga)
      lembretes: function (empresa) {
        var hoje = new Date(), d = function (x) { return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
        var fim = new Date(hoje.getTime() + 30 * 864e5);
        return Promise.all([
          r(care.from("vacinas_aplicadas").select("id, paciente, vacina, proxima_dose, pacientes(nome)").eq("empresa", empresa).gte("proxima_dose", d(hoje)).lte("proxima_dose", d(fim)).order("proxima_dose")),
          r(care.from("exames").select("id, paciente, nome, status, pacientes(nome)").eq("empresa", empresa).in("status", ["solicitado", "coletado", "em_analise"]).order("solicitado_em"))
        ]).then(function (x) { return { vacinas: x[0], exames: x[1] }; });
      },
      // Exportação: tudo da empresa, de 1.000 em 1.000 (limite de cada resposta do servidor)
      exportar: function (empresa, tipo) {
        function tudo(consulta) {
          var lista = [];
          function pagina(i) {
            return r(consulta().range(i, i + 999)).then(function (d) { lista = lista.concat(d); return d.length === 1000 ? pagina(i + 1000) : lista; });
          }
          return pagina(0);
        }
        // O banco confere a permissão de exportar e registra no histórico antes de liberar
        return r(care.rpc("registrar_exportacao", { p_empresa: empresa, p_tipo: tipo })).then(function () { return Promise.all([
          tudo(function () { return care.from("clientes").select("*").eq("empresa", empresa).order("nome").order("id"); }),
          tudo(function () { return care.from("pacientes").select("*").eq("empresa", empresa).order("nome").order("id"); }),
          tudo(function () { return care.from("agendamentos").select("*, servicos(nome)").eq("empresa", empresa).order("inicio").order("id"); }),
          tudo(function () { return care.from("atendimentos").select("*, prescricoes(*), vacinas_aplicadas(*)").eq("empresa", empresa).order("realizado_em").order("id"); }),
          tudo(function () { return care.from("exames").select("*").eq("empresa", empresa).order("solicitado_em").order("id"); })
        ]); }).then(function (x) { return { clientes: x[0], pacientes: x[1], agendamentos: x[2], atendimentos: x[3], exames: x[4] }; });
      },
      atendimentos: function (empresa, unidade) {
        return r(care.from("atendimentos").select("id, tipo, realizado_em, assinado_em, cancelado_em, profissional, diagnostico, original, pacientes(id, nome, especie, clientes(nome))")
          .eq("empresa", empresa).eq("unidade", unidade).order("realizado_em", { ascending: false }).limit(60));
      },
      prontuario: function (paciente) {
        return Promise.all([
          r(care.rpc("abrir_prontuario", { p_paciente: paciente }).select("id, tipo, realizado_em, assinado_em, cancelado_em, profissional, diagnostico, peso_kg, original").order("realizado_em", { ascending: false })),   // registra a leitura
          r(care.from("vacinas_aplicadas").select("*").eq("paciente", paciente).order("aplicada_em", { ascending: false })),
          r(care.from("exames").select("*").eq("paciente", paciente).order("solicitado_em", { ascending: false }))
        ]).then(function (x) { return { atendimentos: x[0], vacinas: x[1], exames: x[2] }; });
      },
      atendimento: function (id) {
        care.rpc("registrar_leitura", { p_atendimento: id }).then(function () {}, function () {});
        return r(care.from("atendimentos").select("*, prescricoes(*), vacinas_aplicadas(*), exames(*), pacientes(*, clientes(id, nome, tutor, whatsapp))").eq("id", id).single());
      },
      criarAtendimento: function (empresa, d) { d.empresa = empresa; return r(care.from("atendimentos").insert(d).select().single()); },
      editarAtendimento: function (id, d) { return r(care.from("atendimentos").update(d).eq("id", id).select().single()); },
      assinarAtendimento: function (id) { return r(care.from("atendimentos").update({ assinado_em: new Date().toISOString() }).eq("id", id).select().single()); },
      cancelarAtendimento: function (id) { return r(care.from("atendimentos").update({ cancelado_em: new Date().toISOString() }).eq("id", id).select().single()); },
      criarPrescricao: function (empresa, d) { d.empresa = empresa; return r(care.from("prescricoes").insert(d).select().single()); },
      removerPrescricao: function (id) { return r(care.from("prescricoes").delete().eq("id", id)); },
      criarVacina: function (empresa, d) { d.empresa = empresa; return r(care.from("vacinas_aplicadas").insert(d).select().single()); },
      pedirExame: function (empresa, d) { d.empresa = empresa; return r(care.from("exames").insert(d).select().single()); },
      editarExame: function (id, d) { return r(care.from("exames").update(d).eq("id", id).select().single()); }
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
        empresas: [], unidades: [], equipe: [], clientes: [], pacientes: [], vinculos: [], servicos: [], agendamentos: [], atendimentos: [], prescricoes: [], vacinas: [], exames: [],
        // Um convite de exemplo, para ver como a pessoa convidada aceita
        convites: [{ empresa: { id: "demo-convite", nome: "Hospital Veterinário Exemplo", tipo: "hospital", cidade: "Santos", estado: "SP" }, papel: "veterinario", convidado_em: new Date().toISOString() }]
      };
    }
    // Histórico: compara com o que estava guardado, como o gatilho care._auditar faz no banco
    var AUDITA = { empresas: "empresas", unidades: "unidades", equipe: "equipe", funcionarios: "funcionarios", clientes: "clientes", pacientes: "pacientes", servicos: "servicos",
      agendamentos: "agendamentos", atendimentos: "atendimentos", prescricoes: "prescricoes", vacinas: "vacinas_aplicadas", exames: "exames" };
    var COM_VALOR = ["nome", "cargo", "status", "inicio", "fim", "profissional", "preco", "duracao_min", "ativo", "ativa", "papel", "funcoes", "permissoes", "crmv", "plano", "obito_em", "encaixe", "prioridade", "motivo_cancelamento"];
    function anotar(b, empresa, tabela, registro, acao, resumo, campos) {
      b.auditoria = b.auditoria || [];
      var ult = b.auditoria[b.auditoria.length - 1];
      b.auditoria.push({ id: (ult ? ult.id : 0) + 1, em: agora(), empresa: empresa, usuario: EU.id, quem: EU.nome, tabela: tabela, registro: registro, acao: acao, resumo: resumo || null, campos: campos || null });
      if (b.auditoria.length > 400) b.auditoria = b.auditoria.slice(-400);
    }
    function gravar(b) {
      var antes = ler();
      var chave = function (x) { return x.id || x.empresa + "/" + x.usuario; };
      Object.keys(AUDITA).forEach(function (k) {
        var tab = AUDITA[k], clin = ["atendimentos", "prescricoes", "vacinas_aplicadas", "exames"].indexOf(tab) > -1, velhos = {}, novos = {};
        (antes[k] || []).forEach(function (x) { velhos[chave(x)] = x; });
        (b[k] || []).forEach(function (x) { novos[chave(x)] = x; });
        var anota = function (x, acao, campos) {
          var pid = x.paciente || (tab === "prescricoes" && (b.atendimentos.filter(function (a) { return a.id === x.atendimento; })[0] || {}).paciente);
          var pac = pid && (b.pacientes.filter(function (p) { return p.id === pid; })[0] || {}).nome;
          anotar(b, x.empresa || x.id, tab, x.id || x.usuario, acao, [pac, x.nome || x.vacina || x.medicamento].filter(Boolean).join(" · "), campos);
        };
        Object.keys(novos).forEach(function (c) {
          if (!velhos[c]) return anota(novos[c], "INSERT");
          var campos = {}, v = velhos[c], n = novos[c];
          Object.keys(n).forEach(function (f) {
            if (JSON.stringify(n[f]) !== JSON.stringify(v[f])) campos[f] = !clin && COM_VALOR.indexOf(f) > -1 ? [v[f] == null ? null : v[f], n[f]] : null;
          });
          if (Object.keys(campos).length) anota(n, "UPDATE", campos);
        });
        Object.keys(velhos).forEach(function (c) { if (!novos[c]) anota(velhos[c], "DELETE"); });
      });
      localStorage.setItem(CHAVE, JSON.stringify(b));
    }
    function registrarLeitura(b, p) {
      var limite = Date.now() - 30 * 60000;
      if ((b.auditoria || []).some(function (a) { return a.acao === "LEITURA" && a.registro === p.id && new Date(a.em) > limite; })) return;
      anotar(b, p.empresa, "pacientes", p.id, "LEITURA", p.nome); localStorage.setItem(CHAVE, JSON.stringify(b));
    }
    function id() { return "demo-" + Math.random().toString(36).slice(2, 10); }
    function agora() { return new Date().toISOString(); }
    function espera(v) { return new Promise(function (ok) { setTimeout(function () { ok(v); }, 120); }); }
    function falha(e) { return new Promise(function (ok, no) { setTimeout(function () { no(e); }, 120); }); }
    function copia(v) { return JSON.parse(JSON.stringify(v)); }
    function membro(b, empresa) {
      return b.equipe.filter(function (q) { return q.empresa === empresa && q.usuario === EU.id && q.aceito_em && q.ativo; })[0] || null;
    }
    function papelDe(b, empresa) { var m = membro(b, empresa); return m ? m.papel : null; }
    function exigir(b, empresa, papeis) {
      var f = PERM.funcoes(membro(b, empresa));
      if (!f.length || (papeis && !f.some(function (x) { return papeis.indexOf(x) > -1; }))) throw erro("Sem permissão.");
    }
    function exigirNivel(b, empresa, modulo, nivel) { if (PERM.nivel(membro(b, empresa), modulo) < nivel) throw erro("Sem permissão."); }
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
    function base(b) { b.clientes = b.clientes || []; b.pacientes = b.pacientes || []; b.vinculos = b.vinculos || []; b.servicos = b.servicos || []; b.agendamentos = b.agendamentos || [];
      b.funcionarios = b.funcionarios || []; b.auditoria = b.auditoria || []; b.atendimentos = b.atendimentos || []; b.prescricoes = b.prescricoes || []; b.vacinas = b.vacinas || []; b.exames = b.exames || []; }
    // Mesmas regras dos gatilhos care._bloquear_assinado e care._filho_do_atendimento
    function atendimentoAberto(b, aid, empresa) {
      var a = um(b.atendimentos, aid);
      if (a.empresa !== empresa) throw erro("Atendimento não encontrado nesta empresa.");
      if (a.assinado_em || a.cancelado_em) throw erro("Atendimento assinado ou cancelado não pode ser alterado. Crie um adendo.");
      return a;
    }
    function pacienteDe(b, a) {
      var p = b.pacientes.filter(function (x) { return x.id === a.paciente; })[0] || {};
      var c = b.clientes.filter(function (x) { return x.id === p.cliente; })[0] || {};
      var r = copia(p); r.clientes = { id: c.id, nome: c.nome, tutor: c.tutor || null, whatsapp: c.whatsapp || null }; return r;
    }
    function validarServico(d) {
      if ("nome" in d && (!d.nome || d.nome.trim().length < 2)) throw erro("Preencha o nome do serviço.", "23514");
      if ("duracao_min" in d && !(d.duracao_min >= 5 && d.duracao_min <= 1440)) throw erro("A duração vai de 5 minutos a 24 horas.", "23514");
      if (d.preco != null && d.preco < 0) throw erro("O preço não pode ser negativo.", "23514");
    }
    // Mesmas regras do gatilho care._regras_agendamento
    // Mesmas regras do gatilho care._regras_agendamento (sql/005_recepcao_fila.sql)
    function regrasAgendamento(b, a, v) {
      if (!b.pacientes.some(function (p) { return p.id === a.paciente && p.empresa === a.empresa; })) throw erro("Paciente não encontrado nesta empresa.");
      if (a.servico && !b.servicos.some(function (x) { return x.id === a.servico && x.empresa === a.empresa; })) throw erro("Serviço não encontrado nesta empresa.");
      if (!(new Date(a.fim) > new Date(a.inicio))) throw erro("O fim precisa ser depois do início.", "23514");
      var fora = function (st) { return ["cancelado", "faltou"].indexOf(st) > -1; }, antes = v ? v.status : null;
      if (a.profissional && (!v || v.profissional !== a.profissional) && !b.equipe.some(function (q) { return q.empresa === a.empresa && q.usuario === a.profissional && q.ativo && q.aceito_em; })) throw erro("Esse profissional não está ativo na equipe.");
      if (a.profissional && !a.encaixe && !fora(a.status) && (!v || fora(antes) || v.profissional !== a.profissional || v.inicio !== a.inicio || v.fim !== a.fim) && b.agendamentos.some(function (x) {
        return x.empresa === a.empresa && x.profissional === a.profissional && x.id !== a.id && !x.encaixe && !fora(x.status) && new Date(x.inicio) < new Date(a.fim) && new Date(x.fim) > new Date(a.inicio);
      })) throw erro("Esse profissional já tem um horário nesse período.");
      a.prioridade = a.prioridade || 0;
      if (a.prioridade !== ((v && v.prioridade) || 0) && PERM.nivel(membro(b, a.empresa), "clinico") < 2) throw erro("Só a equipe clínica define a prioridade.");
      ["chegada_em", "atendimento_em", "concluido_em"].forEach(function (k) { a[k] = (v && v[k]) || null; });
      if (a.status !== antes) {
        if (a.status === "chegou") {
          if (["agendado", "confirmado"].indexOf(antes || "agendado") > -1 && new Date(a.inicio).setHours(0, 0, 0, 0) > new Date().setHours(0, 0, 0, 0)) throw erro("Este horário é de outro dia. Remarque para hoje antes de registrar a chegada.");
          a.chegada_em = a.chegada_em || agora(); a.atendimento_em = null; a.concluido_em = null;
        } else if (a.status === "em_atendimento") { a.chegada_em = a.chegada_em || agora(); a.atendimento_em = a.atendimento_em || agora(); a.concluido_em = null; }
        else if (a.status === "concluido") a.concluido_em = agora();
        else if (a.status === "cancelado") { if (!String(a.motivo_cancelamento || "").trim()) throw erro("Informe o motivo do cancelamento."); }
        else { a.chegada_em = null; a.atendimento_em = null; a.concluido_em = null; }
      }
      if (a.status !== "cancelado") a.motivo_cancelamento = null;
    }
    function mudarHorario(b, a, d) { var n = Object.assign({}, a, d); regrasAgendamento(b, n, a); Object.assign(a, n); }
    // Como o gatilho care._atendimento_move_fila: o prontuário muda a situação do horário
    function moverFila(b, at, para, de) {
      var g = at.agendamento && b.agendamentos.filter(function (x) { return x.id === at.agendamento; })[0];
      if (!g || de.indexOf(g.status) < 0) return;
      if (para === "chegou" && b.atendimentos.some(function (x) { return x.agendamento === g.id && x !== at && !x.cancelado_em; })) return;
      mudarHorario(b, g, { status: para });
      if (para === "em_atendimento" && !g.profissional) { try { mudarHorario(b, g, { profissional: at.profissional }); } catch (x) {} }
    }
    function comJuncao(b, a) {
      var p = b.pacientes.filter(function (x) { return x.id === a.paciente; })[0] || {};
      var c = b.clientes.filter(function (x) { return x.id === p.cliente; })[0] || {};
      var sv = b.servicos.filter(function (x) { return x.id === a.servico; })[0];
      var r = copia(a);
      r.pacientes = { id: p.id, nome: p.nome, especie: p.especie, clientes: { id: c.id, nome: c.nome, whatsapp: c.whatsapp || null } };
      r.servicos = sv ? { id: sv.id, nome: sv.nome } : null;
      return r;
    }
    function um(lista, x) { var v = lista.filter(function (i) { return i.id === x; })[0]; if (!v) throw erro("Registro não encontrado."); return v; }
    function porNome(x, y) { return String(x.nome).localeCompare(String(y.nome), "pt-BR"); }
    function comTutor(b, p) { var c = b.clientes.filter(function (k) { return k.id === p.cliente; })[0] || {}; var r = copia(p); r.clientes = { id: c.id, nome: c.nome, tutor: c.tutor || null }; return r; }
    function validarCliente(d) { if ("nome" in d && (!d.nome || !d.nome.trim())) throw erro("Preencha o nome do tutor.", "23514"); }
    function validarPaciente(d) {
      if (!d.nome || !d.nome.trim()) throw erro("Preencha o nome do animal.", "23514");
      if (!d.especie) throw erro("Escolha a espécie.", "23514");
      if (!d.cliente) throw erro("Escolha o tutor.", "23514");
    }
    function validarEmpresa(d) {
      if (!d.nome || d.nome.trim().length < 2) throw erro("O nome precisa ter pelo menos 2 letras.", "23514");
    }

    return {
      demo: true,
      sessao: function () { var e = copia(EU); e.meta = {}; return espera(e); },
      // Na demonstração, ?aceite=1 mostra a tela de aceite (como quem entrou pelo Google)
      // Na demonstração: b.semEmail mostra a tela de confirmar e-mail; o código é 123456
      minhaConta: function () { var b = ler(); return espera({ ativa: !b.semAceite, comunidade: !b.semAceite && !b.soCare, verificado: !b.semEmail }); },
      enviarCodigo: function () { return espera(); },
      confirmarCodigo: function (email, codigo) {
        if (codigo !== "123456") return falha(Object.assign(new Error("Token has expired or is invalid"), { code: "otp_expired" }));
        var b = ler(); b.semEmail = false; gravar(b); return espera(true);
      },
      marcarSeVeioPorEmail: function () { return espera(false); },
      aceitarTermos: function (versao, comunidade) { var b = ler(); b.semAceite = false; b.soCare = !comunidade; gravar(b); return espera({ ativa: true, comunidade: !!comunidade }); },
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
          var gestor = PERM.total(membro(b, empresa));
          return espera(copia(b.equipe.filter(function (q) { return q.empresa === empresa && (q.aceito_em || gestor); })
            .map(function (q) { return { usuario: q.usuario, nome: q.nome, arroba: q.arroba, papel: q.papel, unidade: q.unidade, crmv: q.crmv, ativo: q.ativo, pendente: !q.aceito_em, desde: q.aceito_em || q.criado_em,
              funcoes: q.funcoes || [], permissoes: q.permissoes || {}, funcionario: q.funcionario || null }; })));
        } catch (x) { return falha(x); }
      },
      funcionarios: function (empresa) {
        try { var b = ler(); base(b); exigir(b, empresa, ["dono", "admin"]); return espera(copia(b.funcionarios.filter(function (f) { return f.empresa === empresa; }).sort(porNome))); } catch (x) { return falha(x); }
      },
      criarFuncionario: function (empresa, d) {
        try {
          var b = ler(); base(b); exigir(b, empresa, ["dono", "admin"]);
          if (!d.nome || d.nome.trim().length < 2) throw erro("Preencha o nome.", "23514");
          var f = { id: id(), empresa: empresa, nome: d.nome, cargo: d.cargo || null, whatsapp: d.whatsapp || null, email: d.email || null, ativo: true, criado_em: agora() };
          b.funcionarios.push(f); gravar(b); return espera(copia(f));
        } catch (x) { return falha(x); }
      },
      editarFuncionario: function (fid, d) {
        try {
          var b = ler(); base(b); var f = um(b.funcionarios, fid); exigir(b, f.empresa, ["dono", "admin"]);
          Object.keys(d).forEach(function (k) { f[k] = d[k]; }); gravar(b); return espera(copia(f));
        } catch (x) { return falha(x); }
      },
      historico: function (empresa, usuario, tabelas, antes) {
        try {
          var b = ler(); base(b); exigir(b, empresa, ["dono", "admin"]);
          return espera(copia(b.auditoria.filter(function (a) {
            return a.empresa === empresa && (!usuario || a.usuario === usuario) && (!tabelas || tabelas.indexOf(a.tabela) > -1) && (!antes || a.id < antes);
          }).reverse().slice(0, 60)));
        } catch (x) { return falha(x); }
      },
      convidar: function (empresa, contato, papel, funcionario) {
        try {
          var b = ler(); exigir(b, empresa, ["dono", "admin"]);
          if (papel === "dono" && papelDe(b, empresa) !== "dono") throw erro("Só o dono pode mexer no papel de dono.");
          var c = contato.trim().toLowerCase();
          // Na demonstração, todo contato "existe": vira um convite pendente
          var arroba = c.charAt(0) === "@" ? c.slice(1) : c.split("@")[0];
          var uid = "demo-" + arroba;
          if (!b.equipe.some(function (q) { return q.empresa === empresa && q.usuario === uid; })) {
            b.equipe.push({ empresa: empresa, usuario: uid, nome: arroba.charAt(0).toUpperCase() + arroba.slice(1), arroba: arroba, papel: papel, funcoes: [], permissoes: {}, funcionario: funcionario || null, unidade: null, crmv: null, ativo: true, aceito_em: null, criado_em: agora() });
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
          if (q.papel === "dono" && ((d.papel && d.papel !== "dono") || d.ativo === false) && !b.equipe.some(function (x) { return x !== q && x.empresa === empresa && x.papel === "dono" && x.ativo && x.aceito_em; }))
            throw erro("A empresa precisa ter pelo menos um dono ativo.");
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
      clientes: function (empresa) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "cadastros", 1);
          return espera(copia(b.clientes.filter(function (c) { return c.empresa === empresa; }).sort(porNome).map(function (c) {
            c = copia(c);
            c.pacientes = b.pacientes.filter(function (p) { return p.cliente === c.id; }).map(function (p) { return { id: p.id, nome: p.nome, especie: p.especie, obito_em: p.obito_em }; });
            return c;
          })));
        } catch (x) { return falha(x); }
      },
      cliente: function (cid) {
        try {
          var b = ler(); base(b); var c = um(b.clientes, cid); exigirNivel(b, c.empresa, "cadastros", 1);
          c = copia(c); c.pacientes = copia(b.pacientes.filter(function (p) { return p.cliente === cid; }).sort(porNome));
          return espera(c);
        } catch (x) { return falha(x); }
      },
      criarCliente: function (empresa, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "cadastros", 2); validarCliente(d);
          var c = { id: id(), empresa: empresa, tutor: null, vinculo: null, nome: d.nome, whatsapp: d.whatsapp || null, email: d.email || null, cpf: d.cpf || null, cidade: d.cidade || null, estado: d.estado || null, endereco: d.endereco || null, observacoes: d.observacoes || null, criado_em: agora() };
          b.clientes.push(c); gravar(b); return espera(copia(c));
        } catch (x) { return falha(x); }
      },
      editarCliente: function (cid, d) {
        try {
          var b = ler(); base(b); var c = um(b.clientes, cid); exigirNivel(b, c.empresa, "cadastros", 2); validarCliente(d);
          Object.keys(d).forEach(function (k) { c[k] = d[k]; }); gravar(b); return espera(copia(c));
        } catch (x) { return falha(x); }
      },
      pacientes: function (empresa) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "cadastros", 1);
          return espera(copia(b.pacientes.filter(function (p) { return p.empresa === empresa; }).sort(porNome).map(function (p) { return comTutor(b, p); })));
        } catch (x) { return falha(x); }
      },
      paciente: function (pid) {
        try { var b = ler(); base(b); var p = um(b.pacientes, pid); exigirNivel(b, p.empresa, "cadastros", 1); return espera(copia(comTutor(b, p))); } catch (x) { return falha(x); }
      },
      criarPaciente: function (empresa, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "cadastros", 2); validarPaciente(d);
          var p = { id: id(), empresa: empresa, cliente: d.cliente, pet: null, nome: d.nome, especie: d.especie, raca: d.raca || null, sexo: d.sexo || null, nascimento: d.nascimento || null, idade_tutor: null, castrado: d.castrado == null ? null : d.castrado, microchip: d.microchip || null, tipo_sanguineo: null, pelagem: d.pelagem || null, obito_em: null, observacoes: d.observacoes || null, criado_em: agora() };
          b.pacientes.push(p); gravar(b); return espera(copia(p));
        } catch (x) { return falha(x); }
      },
      editarPaciente: function (pid, d) {
        try {
          var b = ler(); base(b); var p = um(b.pacientes, pid); exigirNivel(b, p.empresa, "cadastros", 2); validarPaciente(Object.assign({}, p, d));
          Object.keys(d).forEach(function (k) { p[k] = d[k]; }); gravar(b); return espera(copia(p));
        } catch (x) { return falha(x); }
      },
      vinculos: function (empresa) {
        try {
          var b = ler(); base(b); exigir(b, empresa);
          return espera(copia(b.vinculos.filter(function (v) { return v.empresa === empresa; }).map(function (v) {
            var c = b.clientes.filter(function (k) { return k.vinculo === v.id; })[0];
            return { id: v.id, status: v.status, escopos: v.escopos, respondido_em: v.respondido_em, revogado_em: v.revogado_em, cliente: c ? { id: c.id, nome: c.nome } : null };
          })));
        } catch (x) { return falha(x); }
      },
      // Na demonstração, o tutor "aceita" na hora e libera perfil, pets e vacinas
      solicitarVinculo: function (empresa, contato) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "cadastros", 2);
          var c = contato.trim().toLowerCase(), apelido = c.charAt(0) === "@" ? c.slice(1) : c.split("@")[0];
          var tutor = "tutor-" + apelido;
          if (!b.vinculos.some(function (v) { return v.empresa === empresa && v.tutor === tutor; })) {
            var nome = apelido.replace(/[._\d]+/g, " ").trim();
            nome = nome ? nome.split(" ").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" ") : "Tutor";
            b.vinculos.push({ id: id(), empresa: empresa, tutor: tutor, status: "autorizado", escopos: ["perfil", "pets", "vacinas"], respondido_em: agora(), revogado_em: null,
              demoTutor: { nome: nome + " Souza", email: c.indexOf("@") > 0 ? c : apelido + "@exemplo.com", cidade: "Santos", estado: "SP",
                pets: [{ id: "pet-" + apelido + "-1", nome: "Thor", especie: "cachorro", raca: "Golden retriever", sexo: "macho", idade: "6 anos", tipo_sanguineo: "DEA 1.1 negativo" },
                       { id: "pet-" + apelido + "-2", nome: "Mia", especie: "gato", raca: "SRD", sexo: "femea", idade: "2 anos", tipo_sanguineo: null }] } });
            gravar(b);
          }
          return espera("Se existir uma Conta Abanô com esse contato, o tutor vai receber o pedido. Na demonstração, o tutor já aceitou: veja abaixo.");
        } catch (x) { return falha(x); }
      },
      importarTutor: function (vid) {
        try {
          var b = ler(); base(b); var v = um(b.vinculos, vid); exigirNivel(b, v.empresa, "cadastros", 2);
          if (v.status !== "autorizado") throw erro("Vínculo não autorizado.");
          var t = v.demoTutor, perfil = v.escopos.indexOf("perfil") > -1;
          var c = b.clientes.filter(function (k) { return k.empresa === v.empresa && k.tutor === v.tutor; })[0];
          if (!c) { c = { id: id(), empresa: v.empresa, tutor: v.tutor, nome: perfil ? t.nome : "Tutor Abanô", whatsapp: null, email: perfil ? t.email : null, cpf: null, cidade: perfil ? t.cidade : null, estado: perfil ? t.estado : null, endereco: null, observacoes: null, criado_em: agora() }; b.clientes.push(c); }
          c.vinculo = v.id;
          if (v.escopos.indexOf("pets") > -1) t.pets.forEach(function (pt) {
            var p = b.pacientes.filter(function (x) { return x.empresa === v.empresa && x.pet === pt.id; })[0];
            if (!p) { p = { id: id(), empresa: v.empresa, cliente: c.id, pet: pt.id, nascimento: null, castrado: null, microchip: null, pelagem: null, obito_em: null, observacoes: null, criado_em: agora() }; b.pacientes.push(p); }
            p.nome = pt.nome; p.especie = pt.especie; p.raca = pt.raca; p.sexo = pt.sexo; p.idade_tutor = pt.idade; p.tipo_sanguineo = pt.tipo_sanguineo || p.tipo_sanguineo || null;
          });
          gravar(b); return espera(c.id);
        } catch (x) { return falha(x); }
      },
      servicos: function (empresa) {
        try { var b = ler(); base(b); exigir(b, empresa); return espera(copia(b.servicos.filter(function (x) { return x.empresa === empresa; }).sort(porNome))); } catch (x) { return falha(x); }
      },
      criarServico: function (empresa, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "servicos", 2); validarServico(d);
          var sv = { id: id(), empresa: empresa, nome: d.nome, tipo: d.tipo || "consulta", duracao_min: d.duracao_min || 30, preco: d.preco == null ? null : d.preco, unidade: d.unidade || null, ativo: true };
          b.servicos.push(sv); gravar(b); return espera(copia(sv));
        } catch (x) { return falha(x); }
      },
      editarServico: function (sid, d) {
        try {
          var b = ler(); base(b); var sv = um(b.servicos, sid); exigirNivel(b, sv.empresa, "servicos", 2); validarServico(d);
          Object.keys(d).forEach(function (k) { sv[k] = d[k]; }); gravar(b); return espera(copia(sv));
        } catch (x) { return falha(x); }
      },
      agenda: function (empresa, unidade, de, ate) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "agenda", 1);
          var d0 = new Date(de), d1 = new Date(ate);
          return espera(b.agendamentos.filter(function (a) { var i = new Date(a.inicio); return a.empresa === empresa && a.unidade === unidade && i >= d0 && i < d1; })
            .sort(function (x, y) { return new Date(x.inicio) - new Date(y.inicio); }).map(function (a) { return comJuncao(b, a); }));
        } catch (x) { return falha(x); }
      },
      criarAgendamento: function (empresa, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "agenda", 2);
          var a = { id: id(), empresa: empresa, unidade: d.unidade, paciente: d.paciente, servico: d.servico || null, profissional: d.profissional || null,
            inicio: d.inicio, fim: d.fim, status: "agendado", origem: "care", observacoes: d.observacoes || null, encaixe: false, criado_em: agora() };
          regrasAgendamento(b, a, null); b.agendamentos.push(a); gravar(b); return espera(comJuncao(b, a));
        } catch (x) { return falha(x); }
      },
      exportar: function (empresa, tipo) {
        try {
          var b = ler(); base(b);
          if (!PERM.acao(membro(b, empresa), "exportar")) throw erro("Você não tem permissão para exportar os dados.");
          anotar(b, empresa, "empresas", empresa, "EXPORTACAO", tipo); gravar(b);
          if (!PERM.nivel(membro(b, empresa), "clinico")) { b.atendimentos = []; b.exames = []; }   // o banco também não entrega
          var da = function (l) { return l.filter(function (x) { return x.empresa === empresa; }); };
          var porData = function (k) { return function (x, y) { return String(x[k]).localeCompare(String(y[k])); }; };
          var ags = da(b.agendamentos).sort(porData("inicio")).map(function (a) {
            var c = copia(a), sv = b.servicos.filter(function (x) { return x.id === a.servico; })[0];
            c.servicos = sv ? { nome: sv.nome } : null; return c;
          });
          var ats = da(b.atendimentos).sort(porData("realizado_em")).map(function (a) {
            var c = copia(a);
            c.prescricoes = copia(b.prescricoes.filter(function (x) { return x.atendimento === a.id; }));
            c.vacinas_aplicadas = copia(b.vacinas.filter(function (x) { return x.atendimento === a.id; }));
            return c;
          });
          return espera({ clientes: copia(da(b.clientes).sort(porNome)), pacientes: copia(da(b.pacientes).sort(porNome)), agendamentos: ags, atendimentos: ats,
            exames: copia(da(b.exames).sort(porData("solicitado_em"))) });
        } catch (x) { return falha(x); }
      },
      lembretes: function (empresa) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "clinico", 1);
          var hoje = new Date(), d = function (x) { return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
          var h = d(hoje), f = d(new Date(hoje.getTime() + 30 * 864e5));
          var nome = function (pid) { var p = b.pacientes.filter(function (x) { return x.id === pid; })[0]; return p ? { nome: p.nome } : null; };
          return espera({
            vacinas: b.vacinas.filter(function (v) { return v.empresa === empresa && v.proxima_dose && v.proxima_dose >= h && v.proxima_dose <= f; })
              .sort(function (x, y) { return x.proxima_dose.localeCompare(y.proxima_dose); }).map(function (v) { var c = copia(v); c.pacientes = nome(v.paciente); return c; }),
            exames: b.exames.filter(function (e) { return e.empresa === empresa && ["solicitado", "coletado", "em_analise"].indexOf(e.status) > -1; })
              .map(function (e) { var c = copia(e); c.pacientes = nome(e.paciente); return c; })
          });
        } catch (x) { return falha(x); }
      },
      aguardando: function (empresa, unidade, de) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "agenda", 1);
          return espera(b.agendamentos.filter(function (a) { return a.empresa === empresa && a.unidade === unidade && a.status === "chegou" && new Date(a.inicio) >= new Date(de); }).map(function (a) { return { id: a.id }; }));
        } catch (x) { return falha(x); }
      },
      priorizar: function (aid, n) {
        try {
          var b = ler(); base(b); var a = um(b.agendamentos, aid); exigirNivel(b, a.empresa, "agenda", 1);
          mudarHorario(b, a, { prioridade: n }); gravar(b); return espera();
        } catch (x) { return falha(x); }
      },
      registrarEncaixe: function (empresa, unidade, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "agenda", 2);
          var pid = d.paciente, n = d.novo, igual = function (x, y) { return String(x).trim().toLowerCase() === String(y).trim().toLowerCase(); };
          if (!pid) {
            if (PERM.nivel(membro(b, empresa), "cadastros") < 2) throw erro("Você não tem permissão para cadastrar clientes.");
            if (!n || !n.tutor || !n.pet) throw erro("Preencha o nome do tutor e do animal.");
            var c = n.whatsapp && b.clientes.filter(function (x) { return x.empresa === empresa && x.whatsapp === n.whatsapp && igual(x.nome, n.tutor); })[0];
            if (!c) { c = { id: id(), empresa: empresa, tutor: null, vinculo: null, nome: n.tutor, whatsapp: n.whatsapp || null, email: null, cpf: null, cidade: null, estado: null, endereco: null, observacoes: null, criado_em: agora() }; b.clientes.push(c); }
            var p = b.pacientes.filter(function (x) { return x.cliente === c.id && igual(x.nome, n.pet) && !x.obito_em; })[0];
            if (!p) { p = { id: id(), empresa: empresa, cliente: c.id, pet: null, nome: n.pet, especie: n.especie, raca: null, sexo: null, nascimento: null, castrado: null, criado_em: agora() }; b.pacientes.push(p); }
            pid = p.id;
          }
          if (b.agendamentos.some(function (a) { return a.empresa === empresa && a.paciente === pid && ["chegou", "em_atendimento"].indexOf(a.status) > -1 && Date.now() - new Date(a.chegada_em) < 864e5; })) throw erro("Este paciente já está na fila.");
          var sv = b.servicos.filter(function (x) { return x.id === d.servico; })[0], i = new Date();
          var novo = { id: id(), empresa: empresa, unidade: unidade, paciente: pid, servico: d.servico || null, profissional: d.profissional || null, inicio: i.toISOString(), fim: new Date(i.getTime() + ((sv && sv.duracao_min) || 30) * 60000).toISOString(),
            status: "chegou", origem: "care", encaixe: true, observacoes: d.observacoes || null, criado_em: agora() };
          regrasAgendamento(b, novo, null); b.agendamentos.push(novo); gravar(b); return espera(novo.id);
        } catch (x) { return falha(x); }
      },
      atendimentoDoHorario: function (aid) {
        try {
          var b = ler(); base(b); exigirNivel(b, um(b.agendamentos, aid).empresa, "clinico", 1);
          var l = b.atendimentos.filter(function (x) { return x.agendamento === aid && !x.cancelado_em; });
          return espera(l.length ? { id: l[l.length - 1].id } : null);
        } catch (x) { return falha(x); }
      },
      editarAgendamento: function (aid, d) {
        try {
          var b = ler(); base(b); var a = um(b.agendamentos, aid); exigirNivel(b, a.empresa, "agenda", 2);
          mudarHorario(b, a, d); gravar(b); return espera(comJuncao(b, a));
        } catch (x) { return falha(x); }
      },
      atendimentos: function (empresa, unidade) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "clinico", 1);
          return espera(b.atendimentos.filter(function (a) { return a.empresa === empresa && a.unidade === unidade; })
            .sort(function (x, y) { return new Date(y.realizado_em) - new Date(x.realizado_em); }).slice(0, 60)
            .map(function (a) { var r = copia(a); var p = pacienteDe(b, a); r.pacientes = { id: p.id, nome: p.nome, especie: p.especie, clientes: { nome: p.clientes.nome } }; return r; }));
        } catch (x) { return falha(x); }
      },
      prontuario: function (pid) {
        try {
          var b = ler(); base(b); var p = um(b.pacientes, pid); exigirNivel(b, p.empresa, "clinico", 1); registrarLeitura(b, p);
          var desc = function (k) { return function (x, y) { return String(y[k]).localeCompare(String(x[k])); }; };
          return espera(copia({
            atendimentos: b.atendimentos.filter(function (a) { return a.paciente === pid; }).sort(desc("realizado_em")),
            vacinas: b.vacinas.filter(function (v) { return v.paciente === pid; }).sort(desc("aplicada_em")),
            exames: b.exames.filter(function (x) { return x.paciente === pid; }).sort(desc("solicitado_em"))
          }));
        } catch (x) { return falha(x); }
      },
      atendimento: function (aid) {
        try {
          var b = ler(); base(b); var a = um(b.atendimentos, aid); exigirNivel(b, a.empresa, "clinico", 1);
          var r = copia(a);
          r.prescricoes = copia(b.prescricoes.filter(function (x) { return x.atendimento === aid; }));
          r.vacinas_aplicadas = copia(b.vacinas.filter(function (x) { return x.atendimento === aid; }));
          r.exames = copia(b.exames.filter(function (x) { return x.atendimento === aid; }));
          r.pacientes = pacienteDe(b, a);
          return espera(r);
        } catch (x) { return falha(x); }
      },
      criarAtendimento: function (empresa, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "clinico", 2);
          if (!b.pacientes.some(function (p) { return p.id === d.paciente && p.empresa === empresa; })) throw erro("Paciente não encontrado nesta empresa.");
          if (d.original && !b.atendimentos.some(function (x) { return x.id === d.original && x.paciente === d.paciente && x.assinado_em; })) throw erro("O adendo precisa apontar para um atendimento assinado do mesmo paciente.");
          var a = { id: id(), empresa: empresa, unidade: d.unidade, paciente: d.paciente, agendamento: d.agendamento || null, profissional: EU.id, original: d.original || null,
            tipo: d.tipo || "consulta", realizado_em: agora(), peso_kg: null, temperatura_c: null, anamnese: d.anamnese || null, exame_fisico: null, diagnostico: null, conduta: null,
            assinado_em: null, cancelado_em: null, criado_em: agora() };
          b.atendimentos.push(a); moverFila(b, a, "em_atendimento", ["agendado", "confirmado", "chegou"]); gravar(b); return espera(copia(a));
        } catch (x) { return falha(x); }
      },
      editarAtendimento: function (aid, d) {
        try {
          var b = ler(); base(b); var a = um(b.atendimentos, aid); exigirNivel(b, a.empresa, "clinico", 2); atendimentoAberto(b, aid, a.empresa);
          ["paciente", "empresa", "original", "assinado_em", "profissional"].forEach(function (k) { delete d[k]; });
          Object.keys(d).forEach(function (k) { a[k] = d[k]; }); gravar(b); return espera(copia(a));
        } catch (x) { return falha(x); }
      },
      assinarAtendimento: function (aid) {
        try {
          var b = ler(); base(b); var a = um(b.atendimentos, aid); exigirNivel(b, a.empresa, "clinico", 2); atendimentoAberto(b, aid, a.empresa);
          if (!PERM.acao(membro(b, a.empresa), "assinar")) throw erro("Você não tem permissão para assinar atendimentos.");
          a.assinado_em = agora(); a.profissional = EU.id; moverFila(b, a, "concluido", ["agendado", "confirmado", "chegou", "em_atendimento"]); gravar(b); return espera(copia(a));
        } catch (x) { return falha(x); }
      },
      cancelarAtendimento: function (aid) {
        try {
          var b = ler(); base(b); var a = um(b.atendimentos, aid); exigirNivel(b, a.empresa, "clinico", 2); atendimentoAberto(b, aid, a.empresa);
          a.cancelado_em = agora(); moverFila(b, a, "chegou", ["em_atendimento"]); gravar(b); return espera(copia(a));
        } catch (x) { return falha(x); }
      },
      criarPrescricao: function (empresa, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "clinico", 2); atendimentoAberto(b, d.atendimento, empresa);
          if (!d.medicamento || !d.medicamento.trim()) throw erro("Preencha o medicamento.", "23514");
          var x = { id: id(), empresa: empresa, atendimento: d.atendimento, medicamento: d.medicamento, dose: d.dose || null, via: d.via || null, frequencia: d.frequencia || null, duracao: d.duracao || null, uso_controlado: !!d.uso_controlado, criado_em: agora() };
          b.prescricoes.push(x); gravar(b); return espera(copia(x));
        } catch (x2) { return falha(x2); }
      },
      removerPrescricao: function (pid) {
        try {
          var b = ler(); base(b); var x = um(b.prescricoes, pid); exigirNivel(b, x.empresa, "clinico", 2); atendimentoAberto(b, x.atendimento, x.empresa);
          b.prescricoes = b.prescricoes.filter(function (y) { return y.id !== pid; }); gravar(b); return espera(null);
        } catch (x2) { return falha(x2); }
      },
      criarVacina: function (empresa, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "clinico", 2); var a = atendimentoAberto(b, d.atendimento, empresa);
          if (d.paciente !== a.paciente) throw erro("O paciente não confere com o atendimento.");
          if (!d.vacina || !d.vacina.trim()) throw erro("Preencha a vacina.", "23514");
          var x = { id: id(), empresa: empresa, atendimento: d.atendimento, paciente: d.paciente, vacina: d.vacina, fabricante: d.fabricante || null, lote: d.lote || null, validade_lote: null,
            aplicada_em: d.aplicada_em || agora().slice(0, 10), proxima_dose: d.proxima_dose || null, rotina_lembrete: null, rotina_registro: null, criado_em: agora() };
          b.vacinas.push(x); gravar(b); return espera(copia(x));
        } catch (x2) { return falha(x2); }
      },
      pedirExame: function (empresa, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "clinico", 2);
          if (d.atendimento) { var a = atendimentoAberto(b, d.atendimento, empresa); if (a.paciente !== d.paciente) throw erro("O paciente não confere com o atendimento."); }
          if (!d.nome || d.nome.trim().length < 2) throw erro("Preencha o nome do exame.", "23514");
          var x = { id: id(), empresa: empresa, unidade: d.unidade, paciente: d.paciente, atendimento: d.atendimento || null, servico: null, nome: d.nome, categoria: d.categoria || "laboratorial",
            laboratorio: d.laboratorio || null, status: "solicitado", solicitado_por: EU.id, solicitado_em: agora(), coletado_em: null, resultado_em: null, resultado: null, valores: null, observacoes: d.observacoes || null, criado_em: agora() };
          b.exames.push(x); gravar(b); return espera(copia(x));
        } catch (x2) { return falha(x2); }
      },
      editarExame: function (eid, d) {
        try {
          var b = ler(); base(b); var x = um(b.exames, eid); exigirNivel(b, x.empresa, "clinico", 2);
          if (x.status === "resultado" || x.status === "cancelado") throw erro("Exame com resultado ou cancelado não pode ser alterado. Peça um novo exame.");
          if (d.status === "resultado" && !d.resultado_em) throw erro("Informe a data do resultado.", "23514");
          Object.keys(d).forEach(function (k) { x[k] = d[k]; }); gravar(b); return espera(copia(x));
        } catch (x2) { return falha(x2); }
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
