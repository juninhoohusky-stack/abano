/* Abanô Care: acesso aos dados do painel.
   Duas versões com as mesmas funções:
   - real: Supabase (schema "care"), com a mesma Conta Abanô do site;
   - demonstração (?demo=1): tudo no próprio navegador (localStorage), para testar
     antes de o banco existir. As regras principais do banco são imitadas aqui.
   Depende de lista.js (SUPABASE_URL, SUPABASE_CHAVE) e, na versão real, de supabase-js. */
(function () {
  "use strict";

  var busca = new URLSearchParams(location.search);
  // ?demo=1 abre a clínica de exemplo; ?demo=vazio começa do zero, para ver o cadastro
  if (busca.get("demo") === "1" || busca.get("demo") === "vazio") sessionStorage.setItem("care-demo", "1");
  if (busca.get("demo")) sessionStorage[busca.get("demo") === "vazio" ? "setItem" : "removeItem"]("care-demo-vazio", "1");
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
      if (a === "receber") return x == null ? ["gerente", "recepcao", "financeiro"].some(function (k) { return f.indexOf(k) > -1; }) : x;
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
    // O servidor entrega no máximo 1.000 linhas por vez: busca página por página até acabar
    function todos(montar, de) {
      de = de || 0;
      return r(montar().range(de, de + 999)).then(function (l) { return l.length < 1000 ? l : todos(montar, de + 1000).then(function (m) { return l.concat(m); }); });
    }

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
      // Registro de quem abriu o painel (sql/010). Nunca atrapalha o uso: se falhar, segue em silêncio
      registrarAcesso: function (empresa) { return r(care.rpc("registrar_acesso", { p_empresa: empresa || null })).catch(function () {}); },
      aoSair: function (fn) { sb.auth.onAuthStateChange(function (ev) { if (ev === "SIGNED_OUT") fn(); }); },
      sair: function () { return sb.auth.signOut(); },
      // Plano e prazo (sql/011). Banco ainda sem o arquivo, ou sem internet: segue sem mostrar nada
      assinatura: function (empresa) { return r(care.rpc("minha_assinatura", { p_empresa: empresa })).catch(function () { return null; }); },
      escolherPlano: function (empresa, plano) { return r(care.rpc("escolher_plano", { p_empresa: empresa, p_plano: plano })); },
      // Mensalidade (sql/015): quem fala com o Asaas é a função care-pagamento, no servidor
      pagamento: function (empresa, acao, extra) {
        return sb.auth.getSession().then(function (x) {
          var s = x.data.session; if (!s) throw erro("Sua sessão expirou. Saia e entre de novo.");
          return fetch(SUPABASE_URL + "/functions/v1/care-pagamento", { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_CHAVE, Authorization: "Bearer " + s.access_token },
            body: JSON.stringify(Object.assign({ empresa: empresa, acao: acao }, extra)) });
        }).then(function (p) {
          return p.json().catch(function () { return {}; }).then(function (j) {
            if (p.ok && j.assinatura) return j.assinatura;
            throw erro(j.erro || "O pagamento ainda não está disponível. Tente de novo em instantes.");
          });
        });
      },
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
      clientes: function (empresa) { return todos(function () { return care.from("clientes").select("*, pacientes(id, nome, especie, obito_em)").eq("empresa", empresa).order("nome").order("id"); }); },
      cliente: function (id) { return r(care.from("clientes").select("*, pacientes(*)").eq("id", id).single()); },
      criarCliente: function (empresa, d) { d.empresa = empresa; return r(care.from("clientes").insert(d).select().single()); },
      editarCliente: function (id, d) { return r(care.from("clientes").update(d).eq("id", id).select().single()); },
      pacientes: function (empresa) { return todos(function () { return care.from("pacientes").select("*, clientes(id, nome, tutor, whatsapp)").eq("empresa", empresa).order("nome").order("id"); }); },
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
        return r(care.from("agendamentos").select("*, pacientes(id, nome, especie, clientes(id, nome, whatsapp), paciente_saude(tipo, descricao, encerrado_em)), servicos(id, nome), cobrancas(id, status, total, pago)")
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
      // Conta do atendimento e financeiro: toda mudança passa pelas funções do banco (sql/006_conta_financeiro.sql)
      contas: function (empresa, unidade, aba) {
        var q = care.from("cobrancas").select("*, clientes(id, nome, whatsapp), pacientes(id, nome)").eq("empresa", empresa).eq("unidade", unidade);
        return r(aba === "abertas" ? q.eq("status", "aberta").order("criado_em") : aba === "receber" ? q.in("status", ["a_receber", "parcial"]).order("vencimento")
          : aba === "pagas" ? q.eq("status", "paga").order("fechada_em", { ascending: false }).limit(100) : q.eq("status", "cancelada").order("cancelada_em", { ascending: false }).limit(100));
      },
      conta: function (id) { return r(care.from("cobrancas").select("*, clientes(id, nome, whatsapp), pacientes(id, nome), conta_itens(*), conta_pagamentos(*)").eq("id", id).order("criado_em", { referencedTable: "conta_itens" }).single()); },
      contaDe: function (campo, id) {
        return r(care.from("cobrancas").select("*, clientes(id, nome, whatsapp), pacientes(id, nome), conta_itens(*), conta_pagamentos(*)").eq(campo, id).neq("status", "cancelada").order("criado_em", { referencedTable: "conta_itens" }).limit(1)).then(function (l) { return l[0] || null; });
      },
      contasDoCliente: function (cliente) { return r(care.from("cobrancas").select("*, clientes(id, nome, whatsapp), pacientes(id, nome)").eq("cliente", cliente).order("criado_em", { ascending: false })); },
      abrirConta: function (empresa, unidade, cliente) { return r(care.rpc("abrir_conta", { p_empresa: empresa, p_unidade: unidade, p_cliente: cliente })); },
      // Relatórios (sql/014_relatorios.sql)
      relatorio: function (empresa, unidade, de, ate, antesDe, antesAte) { return r(care.rpc("relatorio", { p_empresa: empresa, p_unidade: unidade || null, p_de: de, p_ate: ate, p_antes_de: antesDe, p_antes_ate: antesAte })); },
      relatorioLista: function (empresa, unidade, de, ate, qual) { return r(care.rpc("relatorio_lista", { p_empresa: empresa, p_unidade: unidade || null, p_de: de, p_ate: ate, p_qual: qual })); },
      registrarRelatorio: function (empresa) { return r(care.rpc("registrar_exportacao", { p_empresa: empresa, p_tipo: "relatorio" })); },
      // Estoque (sql/013_estoque.sql): o banco calcula o saldo e confere o acesso
      estoque: function (empresa, unidade) { return r(care.rpc("estoque", { p_empresa: empresa, p_unidade: unidade })); },
      produto: function (id, unidade) { return r(care.rpc("produto", { p_produto: id, p_unidade: unidade })); },
      salvarProduto: function (empresa, id, d) { return r(care.rpc("salvar_produto", { p_empresa: empresa, p_id: id || null, p_dados: d })); },
      movimentarEstoque: function (produto, unidade, d) { return r(care.rpc("movimentar_estoque", { p_produto: produto, p_unidade: unidade, p_motivo: d.motivo, p_quantidade: d.quantidade, p_lote: d.lote || null, p_validade: d.validade || null, p_custo: d.custo == null ? null : d.custo, p_observacao: d.observacao || null })); },
      contarEstoque: function (produto, unidade, quantidade, obs) { return r(care.rpc("contar_estoque", { p_produto: produto, p_unidade: unidade, p_contado: quantidade, p_observacao: obs || null })); },
      desfazerMovimento: function (id) { return r(care.rpc("desfazer_movimento", { p_movimento: id })); },
      lancarProduto: function (conta, d) { return r(care.rpc("lancar_produto", { p_conta: conta, p_produto: d.produto, p_quantidade: d.quantidade, p_preco: d.preco })); },
      usarProduto: function (atendimento, d) { return r(care.rpc("usar_produto", { p_atendimento: atendimento, p_produto: d.produto, p_quantidade: d.quantidade, p_cobrar: !!d.cobrar })); },
      usadosNoAtendimento: function (atendimento) { return r(care.rpc("usados_no_atendimento", { p_atendimento: atendimento })); },
      lancarItem: function (conta, d) { return r(care.rpc("lancar_item", { p_conta: conta, p_servico: d.servico, p_descricao: d.descricao, p_quantidade: d.quantidade, p_preco: d.preco })); },
      mudarPrecoItem: function (item, v) { return r(care.rpc("mudar_preco_item", { p_item: item, p_preco: v })); },
      retirarItem: function (item, motivo) { return r(care.rpc("retirar_item", { p_item: item, p_motivo: motivo })); },
      fecharConta: function (conta, desconto, motivo, vencimento) { return r(care.rpc("fechar_conta", { p_conta: conta, p_desconto: desconto, p_motivo: motivo, p_vencimento: vencimento })); },
      reabrirConta: function (conta) { return r(care.rpc("reabrir_conta", { p_conta: conta })); },
      cancelarConta: function (conta, motivo) { return r(care.rpc("cancelar_conta", { p_conta: conta, p_motivo: motivo })); },
      receber: function (conta, pagamentos) { return r(care.rpc("receber", { p_conta: conta, p_pagamentos: pagamentos })); },
      estornar: function (pagamento, motivo) { return r(care.rpc("estornar", { p_pagamento: pagamento, p_motivo: motivo })); },
      caixa: function (empresa, unidade, de, ate) { return r(care.rpc("caixa", { p_empresa: empresa, p_unidade: unidade, p_de: de, p_ate: ate })); },
      lancamentos: function (empresa, unidade, de, ate) {
        return r(care.from("lancamentos").select("*").eq("empresa", empresa).eq("unidade", unidade).is("cancelado_em", null).or("pago_em.is.null,and(pago_em.gte." + de + ",pago_em.lte." + ate + ")").order("vencimento"));
      },
      criarLancamentos: function (empresa, l) { return r(care.from("lancamentos").insert(l.map(function (x) { x.empresa = empresa; return x; }))); },
      editarLancamento: function (id, d) { return r(care.from("lancamentos").update(d).eq("id", id).select("id").single()); },
      // Busca única e Início (sql/008_busca_inicio.sql)
      buscar: function (empresa, texto) { return r(care.rpc("buscar", { p_empresa: empresa, p_texto: texto })); },
      resumo: function (empresa) { return r(care.rpc("resumo", { p_empresa: empresa })); },
      examesLista: function (empresa, quais) {
        var q = care.from("exames").select("*, pacientes(id, nome, clientes(nome))").eq("empresa", empresa);
        return r(quais === "abertos" ? q.in("status", ["solicitado", "coletado", "em_analise"]).order("solicitado_em") : q.eq("status", "resultado").gte("resultado_em", new Date(Date.now() - 30 * 864e5).toISOString()).order("resultado_em", { ascending: false }));
      },
      atendimentosAbertos: function (empresa, unidade) {
        return r(care.from("atendimentos").select("id, tipo, realizado_em, assinado_em, cancelado_em, profissional, diagnostico, original, pacientes(id, nome, especie, clientes(nome))")
          .eq("empresa", empresa).eq("unidade", unidade).is("assinado_em", null).is("cancelado_em", null).order("realizado_em"));
      },
      // Paciente completo (sql/007_paciente_completo.sql)
      saude: function (paciente) { return r(care.from("paciente_saude").select("*").eq("paciente", paciente).order("criado_em")); },
      criarSaude: function (empresa, d) { d.empresa = empresa; return r(care.from("paciente_saude").insert(d).select("id").single()); },
      encerrarSaude: function (id, motivo) { return r(care.from("paciente_saude").update({ encerrado_em: new Date().toISOString(), motivo_encerramento: motivo }).eq("id", id).select("id").single()); },
      responsaveis: function (paciente) { return r(care.from("paciente_responsaveis").select("*").eq("paciente", paciente).order("criado_em")); },
      criarResponsavel: function (empresa, d) { d.empresa = empresa; return r(care.from("paciente_responsaveis").insert(d).select("id").single()); },
      editarResponsavel: function (id, d) { return r(care.from("paciente_responsaveis").update(d).eq("id", id).select("id").single()); },
      horariosDoPaciente: function (paciente) { return r(care.from("agendamentos").select("id, inicio, status, profissional, motivo_cancelamento, servicos(id, nome)").eq("paciente", paciente).order("inicio", { ascending: false }).limit(100)); },
      paraChamar: function (empresa, paciente) { return r(care.rpc("para_chamar", { p_empresa: empresa, p_paciente: paciente || null })); },
      avisarTutor: function (empresa, d) { d.empresa = empresa; return r(care.from("avisos_tutor").insert(d)); },
      clientesParecidos: function (empresa, d) { return r(care.rpc("clientes_parecidos", { p_empresa: empresa, p_nome: d.nome || "", p_whatsapp: d.whatsapp || null, p_email: d.email || null, p_cpf: d.cpf || null })); },
      // Trazer de outro sistema (sql/016_importacao.sql)
      importacaoBase: function (empresa, vacinas, consultas) {
        var tudo = function (tabela, campos) { return todos(function () { return care.from(tabela).select(campos).eq("empresa", empresa).order("id"); }); };
        return Promise.all([tudo("clientes", "id, nome, whatsapp, email, cpf, codigo_anterior"), tudo("pacientes", "id, cliente, nome, obito_em, codigo_anterior"), vacinas ? tudo("vacinas_aplicadas", "id, paciente, vacina, aplicada_em") : [], consultas ? tudo("historico_anterior", "id, paciente, chave") : []])
          .then(function (x) { return { clientes: x[0], pacientes: x[1], vacinas: x[2], consultas: x[3] }; });
      },
      importacoes: function (empresa) { return r(care.from("importacoes").select("*").eq("empresa", empresa).order("criado_em", { ascending: false }).limit(20)); },
      importacaoIniciar: function (empresa, arquivo, fora) { return r(care.rpc("importacao_iniciar", { p_empresa: empresa, p_arquivo: arquivo, p_fora: fora })); },
      importacaoLote: function (id, tipo, linhas) { return tipo === "consultas" ? r(care.rpc("importacao_consultas", { p_importacao: id, p_linhas: linhas })) : r(care.rpc("importacao_lote", { p_importacao: id, p_tipo: tipo, p_linhas: linhas })); },
      importacaoConcluir: function (id) { return r(care.rpc("importacao_concluir", { p_importacao: id })); },
      importacaoDesfazer: function (id) { return r(care.rpc("importacao_desfazer", { p_importacao: id })); },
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
          tudo(function () { return care.from("exames").select("*").eq("empresa", empresa).order("solicitado_em").order("id"); }),
          tudo(function () { return care.from("paciente_saude").select("*").eq("empresa", empresa).order("criado_em").order("id"); }),
          tudo(function () { return care.from("paciente_responsaveis").select("*").eq("empresa", empresa).order("criado_em").order("id"); }),
          tudo(function () { return care.from("vacinas_aplicadas").select("*").eq("empresa", empresa).is("atendimento", null).order("aplicada_em").order("id"); }),
          tipo === "prontuarios" ? tudo(function () { return care.from("historico_anterior").select("*").eq("empresa", empresa).order("data").order("id"); }) : []
        ]); }).then(function (x) { return { clientes: x[0], pacientes: x[1], agendamentos: x[2], atendimentos: x[3], exames: x[4], saude: x[5], responsaveis: x[6], vacinasTrazidas: x[7], anteriores: x[8] }; });
      },
      atendimentos: function (empresa, unidade) {
        return r(care.from("atendimentos").select("id, tipo, realizado_em, assinado_em, cancelado_em, profissional, diagnostico, original, pacientes(id, nome, especie, clientes(nome))")
          .eq("empresa", empresa).eq("unidade", unidade).order("realizado_em", { ascending: false }).limit(60));
      },
      prontuario: function (paciente) {
        return Promise.all([
          r(care.rpc("abrir_prontuario", { p_paciente: paciente }).select("id, tipo, realizado_em, assinado_em, cancelado_em, profissional, diagnostico, peso_kg, original, agendamento, retorno_em, prescricoes(medicamento)").order("realizado_em", { ascending: false })),   // registra a leitura
          r(care.from("vacinas_aplicadas").select("*").eq("paciente", paciente).order("aplicada_em", { ascending: false })),
          r(care.from("exames").select("*").eq("paciente", paciente).order("solicitado_em", { ascending: false })),
          todos(function () { return care.from("historico_anterior").select("*").eq("paciente", paciente).order("data", { ascending: false }).order("id"); })
        ]).then(function (x) { return { atendimentos: x[0], vacinas: x[1], exames: x[2], anteriores: x[3] }; });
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
      var txt = null, b = null;
      try { txt = localStorage.getItem(CHAVE); b = JSON.parse(txt); } catch (e) {}
      if (b && !(b.empresas || []).length && !sessionStorage.getItem("care-demo-vazio")) b = null;   // visita antiga que não cadastrou nada
      if (b && b.exemplo && !b.produtos) { semearEstoque(b); try { localStorage.setItem(CHAVE, JSON.stringify(b)); } catch (e) {} }   // demonstração aberta antes de existir o estoque
      if (b && b.exemplo && b.exemplo.dia < hojeDia()) b = outroDia(b, txt);
      else if (b) return b;
      b = b || novo();
      try { localStorage.setItem(CHAVE, JSON.stringify(b)); } catch (e) {}
      return b;
    }
    // Voltou em outro dia: sem mudanças, monta de novo; com mudanças, anda com todas as datas para a agenda não ficar no passado
    function outroDia(b, txt) {
      if (!b.auditoria.some(function (a) { return a.id > b.exemplo.ultima && a.acao !== "LEITURA"; })) return null;
      var hoje = hojeDia(), n = Math.round((Date.parse(hoje) - Date.parse(b.exemplo.dia)) / 864e5);
      return JSON.parse(txt.replace(/"(\d{4}-\d\d-\d\d)(T[\d:.]+Z)?"/g, function (_, d, h) { return '"' + new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10) + (h || "") + '"'; }));
    }
    function novo() { return sessionStorage.getItem("care-demo-vazio") ? vazio() : exemplo(); }
    function vazio() {
      return {
        empresas: [], unidades: [], equipe: [], clientes: [], pacientes: [], vinculos: [], servicos: [], agendamentos: [], atendimentos: [], prescricoes: [], vacinas: [], exames: [],
        // Um convite de exemplo, para ver como a pessoa convidada aceita
        convites: [{ empresa: { id: "demo-convite", nome: "Hospital Veterinário Exemplo", tipo: "hospital", cidade: "Santos", estado: "SP" }, papel: "veterinario", convidado_em: new Date().toISOString() }]
      };
    }
    // Histórico: compara com o que estava guardado, como o gatilho care._auditar faz no banco
    var AUDITA = { empresas: "empresas", unidades: "unidades", equipe: "equipe", funcionarios: "funcionarios", clientes: "clientes", pacientes: "pacientes", servicos: "servicos", produtos: "produtos",
      agendamentos: "agendamentos", atendimentos: "atendimentos", prescricoes: "prescricoes", vacinas: "vacinas_aplicadas", exames: "exames",
      cobrancas: "cobrancas", conta_itens: "conta_itens", conta_pagamentos: "conta_pagamentos", lancamentos: "lancamentos", saude: "paciente_saude", responsaveis: "paciente_responsaveis", avisos: "avisos_tutor" };
    var COM_VALOR = ["nome", "cargo", "status", "inicio", "fim", "profissional", "preco", "preco_venda", "duracao_min", "ativo", "ativa", "papel", "funcoes", "permissoes", "crmv", "plano", "obito_em", "encaixe", "prioridade", "motivo_cancelamento",
      "valor", "forma", "vencimento", "pago_em", "descricao", "categoria", "quantidade", "desconto", "motivo_desconto", "motivo_retirada", "motivo_estorno", "motivo_encerramento", "relacao", "autoriza"];
    function anotar(b, empresa, tabela, registro, acao, resumo, campos) {
      b.auditoria = b.auditoria || [];
      var ult = b.auditoria[b.auditoria.length - 1];
      b.auditoria.push({ id: (ult ? ult.id : 0) + 1, em: agora(), empresa: empresa, usuario: EU.id, quem: EU.nome, tabela: tabela, registro: registro, acao: acao, resumo: resumo || null, campos: campos || null });
      if (b.auditoria.length > 400) b.auditoria = b.auditoria.slice(-400);
    }
    function gravar(b) {
      var antes = ler(), quieto = b._quieto; delete b._quieto;   // importação entra no histórico numa linha só
      var chave = function (x) { return x.id || x.empresa + "/" + x.usuario; };
      Object.keys(AUDITA).forEach(function (k) {
        var tab = AUDITA[k], clin = ["atendimentos", "prescricoes", "vacinas_aplicadas", "exames"].indexOf(tab) > -1, velhos = {}, novos = {};
        (antes[k] || []).forEach(function (x) { velhos[chave(x)] = x; });
        (b[k] || []).forEach(function (x) { novos[chave(x)] = x; });
        var anota = function (x, acao, campos) {
          if (quieto || (tab === "avisos_tutor" && x.acao !== "dispensa")) return;   // contato não vira linha
          var pid = x.paciente || (tab === "prescricoes" && (b.atendimentos.filter(function (a) { return a.id === x.atendimento; })[0] || {}).paciente);
          var ct = tab === "cobrancas" ? x : x.conta && b.cobrancas.filter(function (c) { return c.id === x.conta; })[0];
          if (ct) pid = ct.paciente;
          var pac = pid && (b.pacientes.filter(function (p) { return p.id === pid; })[0] || {}).nome;
          anotar(b, x.empresa || x.id, tab, x.id || x.usuario, acao, [pac || (ct && (b.clientes.filter(function (k) { return k.id === ct.cliente; })[0] || {}).nome), tab === "conta_pagamentos" ? "R$ " + x.valor.toFixed(2).replace(".", ",") : tab === "conta_itens" ? x.descricao : tab === "avisos_tutor" ? (x.vacina ? um(b.vacinas, x.vacina).vacina : "retorno") + " (" + x.motivo + ")" : x.nome || x.vacina || x.medicamento || x.descricao].filter(Boolean).join(" · "), campos);
        };
        Object.keys(novos).forEach(function (c) {
          if (!velhos[c]) return anota(novos[c], "INSERT");
          var campos = {}, v = velhos[c], n = novos[c];
          Object.keys(n).forEach(function (f) {
            if (JSON.stringify(n[f]) !== JSON.stringify(v[f])) campos[f] = !clin && COM_VALOR.indexOf(f) > -1 ? [v[f] == null ? null : v[f], n[f]] : null;
          });
          if (tab === "cobrancas" && !campos.status && !campos.desconto && !campos.vencimento) return;   // só a soma mudou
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
    var relogio = null;   // só a clínica de exemplo acerta o relógio, para criar o passado
    function agora() { return (relogio || new Date()).toISOString(); }
    function espera(v) { return new Promise(function (ok) { setTimeout(function () { ok(v); }, 120); }); }
    function falha(e) { return new Promise(function (ok, no) { setTimeout(function () { no(e); }, 120); }); }
    function copia(v) { return JSON.parse(JSON.stringify(v)); }
    function membro(b, empresa) {
      return b.equipe.filter(function (q) { return q.empresa === empresa && q.usuario === EU.id && q.aceito_em && q.ativo; })[0] || null;
    }
    // Como care._situacao (sql/011): na demonstração o teste está sempre no terceiro dia
    function situacao(b, empresa) {
      var ate = new Date(); ate.setDate(ate.getDate() + 12);
      return Object.assign({ situacao: "teste", dias: 12, ate: ate.getFullYear() + "-" + ("0" + (ate.getMonth() + 1)).slice(-2) + "-" + ("0" + ate.getDate()).slice(-2), motivo: null, escolhido: (b.planos || {})[empresa] || null,
        cobranca: false, trava_em: null, bloqueada: false, pessoas: b.equipe.filter(function (q) { return q.empresa === empresa && q.ativo && q.aceito_em; }).length,
        planos: [{ id: "start", nome: "Start", preco: 149.9, pessoas: 2 }, { id: "pro", nome: "Pro", preco: 249.9, pessoas: 5 }, { id: "business", nome: "Business", preco: 399.9, pessoas: 10 }] }, b.situacaoTeste, b.pagamentoTeste ? { pagamento: pagamentoDemo(b, empresa) } : null,
        (b.pagos || {})[empresa] ? { situacao: "ativa", ate: b.pagos[empresa].ate, plano: b.pagos[empresa].plano } : null);
    }
    // Pagamento só aparece na demonstração com b.pagamentoTeste ligado (usado nos testes do painel)
    function pagamentoDemo(b, empresa) {
      var p = (b.pagamentos || {})[empresa] || {}, e = b.empresas.filter(function (x) { return x.id === empresa; })[0] || {};
      return { modo: "teste", desde: null, documento: e.cnpj || e.cpf || null, contrato: p.contrato || null, aguardando: p.aguardando || null, mensalidades: p.mensalidades || [] };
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
      b.funcionarios = b.funcionarios || []; b.auditoria = b.auditoria || []; b.atendimentos = b.atendimentos || []; b.prescricoes = b.prescricoes || []; b.vacinas = b.vacinas || []; b.exames = b.exames || []; b.importacoes = b.importacoes || []; b.consultas = b.consultas || [];
      ["cobrancas", "conta_itens", "conta_pagamentos", "lancamentos", "saude", "responsaveis", "retornos", "avisos", "produtos", "movimentos"].forEach(function (k) { b[k] = b[k] || []; }); }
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
    function mudarHorario(b, a, d) { var n = Object.assign({}, a, d), v = copia(a); regrasAgendamento(b, n, a); retornoDaAgenda(b, n, v); Object.assign(a, n); contaDaAgenda(b, a, v); }
    // Como o gatilho care._atendimento_move_fila: o prontuário muda a situação do horário
    function moverFila(b, at, para, de) {
      var g = at.agendamento && b.agendamentos.filter(function (x) { return x.id === at.agendamento; })[0];
      if (!g || de.indexOf(g.status) < 0) return;
      if (para === "chegou" && b.atendimentos.some(function (x) { return x.agendamento === g.id && x !== at && !x.cancelado_em; })) return;
      mudarHorario(b, g, { status: para });
      if (para === "em_atendimento" && !g.profissional) { try { mudarHorario(b, g, { profissional: at.profissional }); } catch (x) {} }
    }
    // ----- Conta e caixa: mesmas regras de sql/006_conta_financeiro.sql -----
    var NEGA = "O seu acesso não permite isso. Fale com o dono ou a administração.";
    function acaoDe(b, e, a) { return PERM.acao(membro(b, e), a); }
    function veContas(b, e) { return acaoDe(b, e, "receber") || PERM.nivel(membro(b, e), "financeiro") > 0; }
    function lancaConta(b, e) { return acaoDe(b, e, "receber") || ["financeiro", "clinico", "agenda"].some(function (m) { return PERM.nivel(membro(b, e), m) === 2; }); }
    function cent(v) { return Math.round((v + 1e-9) * 100) / 100; }
    function hojeDia() { var x = new Date(); return diaDe(x); }
    function diaDe(x) { x = new Date(x); return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); }
    function ativosDa(b, c) { return b.conta_itens.filter(function (i) { return i.conta === c.id && !i.retirado_em; }); }
    function recalcular(b, c) {
      var it = ativosDa(b, c);
      c.subtotal = cent(it.reduce(function (s, i) { return s + cent(i.quantidade * (i.preco || 0)); }, 0)); c.sem_preco = it.filter(function (i) { return i.preco == null; }).length;
      c.pago = cent(b.conta_pagamentos.reduce(function (s, p) { return s + (p.conta === c.id && !p.estornado_em ? p.valor : 0); }, 0)); c.total = cent(Math.max(c.subtotal - c.desconto, 0));
      if (c.status !== "cancelada") c.status = !c.fechada_em ? "aberta" : c.pago >= c.total ? "paga" : c.pago > 0 ? "parcial" : "a_receber";
    }
    function lancar(b, c, origem, desc, sv, preco, q, extra) {
      var i = Object.assign({ id: id(), empresa: c.empresa, conta: c.id, servico: sv, vacina: null, exame: null, origem: origem, descricao: desc, quantidade: q || 1, preco: preco == null ? null : preco, retirado_em: null, criado_por: EU.id, criado_em: agora() }, extra || {});
      b.conta_itens.push(i); c.fechada_em = null; c.fechada_por = null; recalcular(b, c);
      if (i.produto) baixarEstoque(b, um(b.produtos, i.produto), c.unidade, i.quantidade, "venda", { item: i.id });
      return i.id;
    }
    function novaConta(b, d) {
      var c = Object.assign({ id: id(), cliente: null, paciente: null, agendamento: null, atendimento: null, status: "aberta", subtotal: 0, desconto: 0, motivo_desconto: null, total: 0, pago: 0, sem_preco: 0, vencimento: null, fechada_em: null, fechada_por: null, cancelada_em: null, motivo_cancelamento: null, criado_por: EU.id, criado_em: agora() }, d);
      b.cobrancas.push(c); return c;
    }
    function contaViva(b, campo, v) { return b.cobrancas.filter(function (c) { return c[campo] === v && c.status !== "cancelada"; })[0] || null; }
    function contaDoHorario(b, a) {
      var c = contaViva(b, "agendamento", a.id); if (c) return c;
      c = novaConta(b, { empresa: a.empresa, unidade: a.unidade, paciente: a.paciente, cliente: um(b.pacientes, a.paciente).cliente, agendamento: a.id });
      if (a.servico) { var s = um(b.servicos, a.servico); lancar(b, c, "horario", s.nome, s.id, s.preco); }
      return c;
    }
    function contaDoAtendimento(b, at) {
      var c = contaViva(b, "atendimento", at.id); if (c) return c;
      if (at.agendamento) { c = contaDoHorario(b, um(b.agendamentos, at.agendamento)); if (!c.atendimento) c.atendimento = at.id; return c; }
      return novaConta(b, { empresa: at.empresa, unidade: at.unidade, paciente: at.paciente, cliente: um(b.pacientes, at.paciente).cliente, atendimento: at.id });
    }
    function contaDaAgenda(b, a, v) {
      if (["chegou", "em_atendimento", "concluido"].indexOf(a.status) > -1 && (!v || v.status !== a.status)) contaDoHorario(b, a);
      var c = v && contaViva(b, "agendamento", a.id); if (!c || c.status !== "aberta") return;
      if (["agendado", "confirmado", "faltou", "cancelado"].indexOf(a.status) > -1 && v.status !== a.status) {
        if (!c.pago && !ativosDa(b, c).some(function (i) { return i.origem !== "horario"; })) { c.status = "cancelada"; c.cancelada_em = agora(); c.motivo_cancelamento = a.status === "cancelado" ? "Horário cancelado: " + a.motivo_cancelamento : a.status === "faltou" ? "Não veio" : "Chegada desfeita"; }
      } else if (v.servico !== a.servico) {
        ativosDa(b, c).forEach(function (i) { if (i.origem === "horario") { i.retirado_em = agora(); i.retirado_por = EU.id; i.motivo_retirada = "Serviço trocado no horário"; } });
        if (a.servico) { var s = um(b.servicos, a.servico); lancar(b, c, "horario", s.nome, s.id, s.preco); } else recalcular(b, c);
      }
    }
    function itemClinico(b, x, at, vacina) {
      var c = contaDoAtendimento(b, at), nome = String(vacina ? x.vacina : x.nome).trim(), n = nome.toLowerCase();
      var s = b.servicos.filter(function (y) { return y.empresa === x.empresa && y.ativo && (!y.unidade || y.unidade === c.unidade) && [n, (vacina ? "vacina " : "exame ") + n].indexOf(y.nome.trim().toLowerCase()) > -1; })[0];
      var ja = ativosDa(b, c).filter(function (i) { var y = b.servicos.filter(function (z) { return z.id === i.servico; })[0]; return i.origem === "horario" && !i.vacina && !i.exame && ((s && i.servico === s.id) || (!s && vacina && y && /^vacin/i.test(y.nome))); })[0];
      if (ja) { ja[vacina ? "vacina" : "exame"] = x.id; if (!s) ja.descricao += " · " + nome; }
      else lancar(b, c, vacina ? "vacina" : "exame", s ? s.nome : (vacina && !/^vacina/i.test(nome) ? "Vacina " : "") + nome, s ? s.id : null, s && s.preco != null ? s.preco : x.produto ? um(b.produtos, x.produto).preco_venda : null, 1, vacina ? { vacina: x.id } : { exame: x.id });
    }
    // ----- Estoque: mesmas regras de sql/013_estoque.sql -----
    function saldoDe(b, pid, un) { return cent(b.movimentos.reduce(function (s, m) { return s + (m.produto === pid && m.unidade === un ? m.quantidade : 0); }, 0)); }
    function lotesDe(b, pid, un) {
      var g = {}, falta = 0, h = hojeDia();
      b.movimentos.forEach(function (m) { if (m.produto !== pid || m.unidade !== un) return; var k = (m.lote || "") + "|" + (m.validade || ""); g[k] = g[k] || { lote: m.lote || null, validade: m.validade || null, saldo: 0 }; g[k].saldo = cent(g[k].saldo + m.quantidade); });
      var ordem = function (x) { return (x.validade && x.validade < h ? "1" : "0") + (x.validade || "9999") + (x.lote || "~"); };
      var l = Object.keys(g).map(function (k) { return g[k]; }); l.forEach(function (x) { if (x.saldo < 0) falta -= x.saldo; });
      return l.filter(function (x) { return x.saldo > 0; }).sort(function (x, y) { return ordem(x).localeCompare(ordem(y)); }).filter(function (x) { var tira = Math.min(falta, x.saldo); falta = cent(falta - tira); x.saldo = cent(x.saldo - tira); return x.saldo > 0; });
    }
    function novoMov(b, p, un, q, motivo, d) {
      var m = Object.assign({ id: id(), empresa: p.empresa, unidade: un, produto: p.id, quantidade: cent(Math.abs(q)) * (q < 0 ? -1 : 1), motivo: motivo, lote: null, validade: null, observacao: null, custo: p.custo, atendimento: null, item: null, vacina: null, estorna: null, criado_por: EU.id, criado_em: agora() }, d || {});
      b.movimentos.push(m); return m;
    }
    function baixarEstoque(b, p, un, q, motivo, d, lote, validade) {
      var l = lotesDe(b, p.id, un), falta = q, feito = null; d = d || {};
      var pedido = function (x) { return (lote || validade) && x.lote === (lote || null) && (!validade || x.validade === validade) ? 0 : 1; };
      l.map(function (x, i) { return [pedido(x), motivo === "vencido" ? x.validade || "9999" : "", i, x]; }).sort(function (x, y) { return x[0] - y[0] || x[1].localeCompare(y[1]) || x[2] - y[2]; }).forEach(function (x) {
        if (falta <= 0) return; var v = Math.min(falta, x[3].saldo); falta = cent(falta - v); feito = novoMov(b, p, un, -v, motivo, Object.assign({}, d, { lote: x[3].lote, validade: x[3].validade }));
      });
      if (falta > 0) feito = novoMov(b, p, un, -falta, motivo, d);
      return feito;
    }
    function desfeito(b, m) { return b.movimentos.some(function (x) { return x.estorna === m.id; }); }
    function devolverEstoque(b, qual, obs) {
      b.movimentos.filter(function (m) { return qual(m) && !m.estorna && !desfeito(b, m); }).forEach(function (m) {
        novoMov(b, um(b.produtos, m.produto), m.unidade, -m.quantidade, "estorno", { lote: m.lote, validade: m.validade, observacao: obs || null, atendimento: m.atendimento, item: m.item, vacina: m.vacina, estorna: m.id, custo: m.custo });
      });
    }
    function anotarEstoque(b, p, m, texto) { anotar(b, p.empresa, "estoque_movimentos", m.id, "INSERT", p.nome + " · " + texto); }
    function num(v) { return String(v).replace(".", ","); }
    function prodJson(b, p, un) {
      var l = lotesDe(b, p.id, un), h = hojeDia(), q = membro(b, p.empresa), r = copia(p); delete r.empresa;
      if (PERM.nivel(q, "estoque") < 2 && PERM.nivel(q, "financeiro") < 1) delete r.custo;
      r.saldo = saldoDe(b, p.id, un); r.vencido = cent(l.reduce(function (s, x) { return s + (x.validade && x.validade < h ? x.saldo : 0); }, 0));
      r.vence_em = l.filter(function (x) { return x.validade && x.validade >= h; }).map(function (x) { return x.validade; }).sort()[0] || null;
      r.lote = l[0] ? l[0].lote : null; r.lote_validade = l[0] ? l[0].validade : null; return r;
    }
    function exigeEstoque(b, pid) { var p = um(b.produtos, pid); if (PERM.nivel(membro(b, p.empresa), "estoque") < 2) throw erro(NEGA); return p; }
    function prodAtivo(b, pid, e) { var p = b.produtos.filter(function (x) { return x.id === pid && x.empresa === e && x.ativo; })[0]; if (!p) throw erro("Produto não encontrado nesta empresa."); return p; }
    function semearEstoque(b) {
      b.produtos = []; b.movimentos = [];
      var e = "demo-exemplo", u = b.unidades.filter(function (x) { return x.empresa === e; })[0]; if (!u) return;
      var n = 0, d = function (x) { return diaDe(new Date(Date.now() + x * 864e5)); };
      var po = function (nome, cat, un, venda, custo, min, marca, entradas, saidas, mais) {
        n++; var p = Object.assign({ id: "demo-prod-" + n, empresa: e, nome: nome, categoria: cat, codigo: null, marca: marca, fornecedor: "Distribuidora Pet Sul", local: null, unidade: un, preco_venda: venda, custo: custo, estoque_min: min, ativo: true }, mais || {}); b.produtos.push(p);
        entradas.forEach(function (x, i) { b.movimentos.push({ id: p.id + "-e" + i, empresa: e, unidade: u.id, produto: p.id, quantidade: x[0], motivo: i ? "compra" : "inicial", lote: x[1] || null, validade: x[2] ? d(x[2]) : null, observacao: null, custo: custo, atendimento: null, item: null, vacina: null, estorna: null, criado_por: EU.id, criado_em: new Date(Date.now() - (60 - i * 50) * 864e5).toISOString() }); });
        saidas.forEach(function (x, i) { var l = x[2] == null ? {} : entradas[x[2]]; b.movimentos.push({ id: p.id + "-s" + i, empresa: e, unidade: u.id, produto: p.id, quantidade: -x[0], motivo: x[1], lote: l[1] || null, validade: l[2] ? d(l[2]) : null, observacao: null, custo: custo, atendimento: null, item: null, vacina: null, estorna: null, criado_por: EU.id, criado_em: new Date(Date.now() - (8 - i * 6) * 864e5).toISOString() }); });
      };
      po("Vacina V10", "vacina", "dose", 95, 38, 5, "Vanguard", [[10, "VG2210", 18], [10, "VG2304", 240]], [[7, "uso_interno", 0]], { local: "Geladeira 1" });
      po("Vacina antirrábica", "vacina", "dose", 80, 22, 8, "Defensor", [[12, "DF118", 150]], [[9, "uso_interno", 0]], { local: "Geladeira 1" });
      po("Vacina V4", "vacina", "dose", 110, 45, 3, "Felocell", [[6, "FC77", 90]], [[2, "uso_interno", 0]], { local: "Geladeira 1" });
      po("Cefalexina 500 mg", "medicamento", "comprimido", 4.5, 1.6, 30, "Celesporin", [[120, "CX90", 300]], [[46, "venda", 0]], { codigo: "7890000000017" });
      po("Dipirona injetável", "medicamento", "ml", 3, 0.9, 50, null, [[100, "DP31", 120]], [[38, "uso_interno", 0]]);
      po("Colírio lubrificante", "medicamento", "frasco", 39.9, 18, 2, null, [[4, "CL05", -6]], [[2, "venda", 0]]);
      po("Seringa 3 ml", "material", "un", null, 0.45, 100, null, [[300]], [[230, "uso_interno"]]);
      po("Gaze estéril", "material", "pacote", null, 1.2, 20, null, [[60]], [[18, "uso_interno"]]);
      po("Shampoo hipoalergênico", "higiene", "frasco", 54.9, 27, 3, null, [[8, null, 500]], [[2, "venda", 0], [1, "perda", 0]], { codigo: "7890000000024" });
      po("Colar elizabetano M", "acessorio", "un", 35, 14, 2, null, [[3]], [[3, "venda"]]);
    }
    function contaPara(b, cid, acao) {
      var c = um(b.cobrancas, cid);
      if (!(acao === "lancar" ? lancaConta(b, c.empresa) : acaoDe(b, c.empresa, acao))) throw erro(NEGA);
      if (c.status === "cancelada") throw erro("Esta conta foi cancelada.");
      return c;
    }
    function comNomes(b, c) {
      var r = copia(c), k = b.clientes.filter(function (x) { return x.id === c.cliente; })[0] || {}, p = b.pacientes.filter(function (x) { return x.id === c.paciente; })[0];
      r.clientes = { id: k.id, nome: k.nome, whatsapp: k.whatsapp || null }; r.pacientes = p ? { id: p.id, nome: p.nome } : null; return r;
    }
    function comTudo(b, c) { var r = comNomes(b, c); r.conta_itens = copia(b.conta_itens.filter(function (i) { return i.conta === c.id; })); r.conta_pagamentos = veContas(b, c.empresa) ? copia(b.conta_pagamentos.filter(function (p) { return p.conta === c.id; })) : []; return r; }
    function fazer(fn) { try { var b = ler(); base(b); var v = fn(b); gravar(b); return espera(v === undefined ? null : copia(v)); } catch (x) { return falha(x); } }
    function ver(fn) { try { var b = ler(); base(b); return espera(copia(fn(b))); } catch (x) { return falha(x); } }
    function validarLancamento(l) {
      if (!l.descricao || !l.descricao.trim()) throw erro("Preencha a descrição.", "23514");
      if (!(l.valor > 0)) throw erro("Confira o valor.");
      if (l.pago_em && l.pago_em > hojeDia()) throw erro("A data do pagamento não pode ser no futuro.");
      if (!l.pago_em && !l.vencimento) throw erro("Informe o vencimento.");
    }
    // ----- Relatórios: mesmas definições de sql/014_relatorios.sql -----
    function relVisitas(b, e, un, de, ate) {
      var dentro = function (x, em) { return x.empresa === e && (!un || x.unidade === un) && diaDe(em) >= de && diaDe(em) <= ate; }, min = function (x, y) { return x && y ? (new Date(y) - new Date(x)) / 60000 : null; };
      return b.agendamentos.filter(function (a) { return ["concluido", "faltou", "cancelado"].indexOf(a.status) > -1 && dentro(a, a.inicio); }).map(function (a) {
        var s = b.servicos.filter(function (x) { return x.id === a.servico; })[0], f = a.status === "concluido";
        return { dia: diaDe(a.inicio), em: a.inicio, unidade: a.unidade, paciente: a.paciente, profissional: a.profissional || null, servico: s ? s.nome : null, tipo: null, situacao: a.status, espera: f ? min(a.chegada_em, a.atendimento_em) : null, duracao: f ? min(a.atendimento_em, a.concluido_em) : null };
      }).concat(b.atendimentos.filter(function (t) { return !t.agendamento && t.tipo !== "adendo" && t.assinado_em && !t.cancelado_em && dentro(t, t.realizado_em); }).map(function (t) {
        return { dia: diaDe(t.realizado_em), em: t.realizado_em, unidade: t.unidade, paciente: t.paciente, profissional: t.profissional || null, servico: null, tipo: t.tipo, situacao: "concluido", espera: null, duracao: null };
      }));
    }
    function relContas(b, e, un, de, ate) {
      return b.cobrancas.filter(function (c) { return c.empresa === e && (!un || c.unidade === un) && ["a_receber", "parcial", "paga"].indexOf(c.status) > -1 && c.fechada_em && diaDe(c.fechada_em) >= de && diaDe(c.fechada_em) <= ate; }).map(function (c) {
        var t = b.atendimentos.filter(function (x) { return x.id === c.atendimento; })[0], a = b.agendamentos.filter(function (x) { return x.id === c.agendamento; })[0];
        return Object.assign({}, c, { profissional: (t && t.profissional) || (a && a.profissional) || null });
      });
    }
    function relAcesso(b, e) {
      var q = membro(b, e), n = function (m) { return PERM.nivel(q, m); };
      return { dinheiro: n("financeiro") > 0, movimento: n("agenda") > 0 && (n("financeiro") > 0 || PERM.funcoes(q).some(function (f) { return ["dono", "admin", "gerente"].indexOf(f) > -1; })), estoque: n("estoque") > 1 || (n("estoque") > 0 && n("financeiro") > 0) };
    }
    function relFeitas(v) { return v.filter(function (x) { return x.situacao === "concluido"; }); }
    function relClientes(b, v) { var o = {}; relFeitas(v).forEach(function (x) { var c = um(b.pacientes, x.paciente).cliente; if (!o[c] || o[c] < x.em) o[c] = x.em; }); return o; }
    function relVespera(d) { var x = new Date(d + "T12:00:00"); x.setDate(x.getDate() - 1); return diaDe(x); }
    function relVoltaram(b, e, un, de, ate) { var agora1 = relClientes(b, relVisitas(b, e, un, de, ate)), antes = relClientes(b, relVisitas(b, e, null, "2000-01-01", relVespera(de))); Object.keys(agora1).forEach(function (k) { if (!antes[k]) delete agora1[k]; }); return agora1; }
    function relSumidos(b, e) {
      var ult = relClientes(b, relVisitas(b, e, null, "2000-01-01", hojeDia())), x = new Date(); x.setDate(x.getDate() - 180); var corte = diaDe(x), ontem = new Date(Date.now() - 864e5).toISOString();
      Object.keys(ult).forEach(function (k) {
        var pets = b.pacientes.filter(function (p) { return p.cliente === k; });
        if (diaDe(ult[k]) > corte || !pets.some(function (p) { return !p.obito_em; }) || b.agendamentos.some(function (a) { return pets.some(function (p) { return p.id === a.paciente; }) && ["agendado", "confirmado", "chegou", "em_atendimento"].indexOf(a.status) > -1 && a.inicio >= ontem; })) delete ult[k];
      });
      return ult;
    }
    function relNovos(b, e, de, ate) { return b.clientes.filter(function (c) { return !c.importacao && c.empresa === e && diaDe(c.criado_em) >= de && diaDe(c.criado_em) <= ate; }); }
    function relMeio(l) { l = l.filter(function (x) { return x != null; }).sort(function (x, y) { return x - y; }); var n = l.length; return n ? Math.round(n % 2 ? l[(n - 1) / 2] : (l[n / 2 - 1] + l[n / 2]) / 2) : null; }
    function relGrupo(l, chave, soma) { var o = {}, r = []; l.forEach(function (x) { var k = JSON.stringify(chave(x)); if (!o[k]) { o[k] = Object.assign({}, chave(x)); r.push(o[k]); } soma(o[k], x); }); return r; }
    function relConta(o) { o.n = (o.n || 0) + 1; }
    function relSoma(l, k) { return cent(l.reduce(function (s, x) { return s + (x[k] || 0); }, 0)); }
    // O caixa é o mesmo da tela Financeiro; aqui aceita todas as unidades
    function relCaixa(b, e, un, de, ate) {
      var h = hojeDia(), da = function (x) { return x.empresa === e && (!un || x.unidade === un); }, no = function (d) { return d >= de && d <= ate; }, entrou = 0, saiu = 0, cat = {};
      b.conta_pagamentos.forEach(function (p) { if (!da(um(b.cobrancas, p.conta))) return; if (no(diaDe(p.recebido_em))) entrou += p.valor; if (p.estornado_em && no(diaDe(p.estornado_em))) entrou -= p.valor; });
      b.lancamentos.forEach(function (l) { if (!da(l) || !l.pago_em || l.cancelado_em || !no(l.pago_em)) return; if (l.tipo === "receita") entrou += l.valor; else { saiu += l.valor; var k = l.categoria || "outras"; cat[k] = cent((cat[k] || 0) + l.valor); } });
      var ab = b.cobrancas.filter(function (c) { return da(c) && (c.status === "a_receber" || c.status === "parcial"); }).map(function (c) { return { falta: c.total - c.pago, v: c.vencimento }; });
      return { entrou: cent(entrou), saiu: cent(saiu), categorias: cat, a_receber: relSoma(ab, "falta"), a_receber_vencido: relSoma(ab.filter(function (x) { return x.v && x.v < h; }), "falta") };
    }
    function relNumeros(b, e, un, de, ate, ac) {
      var r = {};
      if (ac.dinheiro) { var c = relContas(b, e, un, de, ate), x = relCaixa(b, e, un, de, ate); Object.assign(r, { faturado: relSoma(c, "total"), contas: c.length, descontos: relSoma(c, "desconto"), entrou: x.entrou, saiu: x.saiu }); }
      if (ac.movimento) {
        var v = relVisitas(b, e, un, de, ate), q = function (s) { return v.filter(function (y) { return y.situacao === s; }).length; };
        Object.assign(r, { realizados: q("concluido"), faltas: q("faltou"), cancelados: q("cancelado"), espera: relMeio(v.map(function (y) { return y.espera; })), duracao: relMeio(v.map(function (y) { return y.duracao; })), atendidos: Object.keys(relClientes(b, v)).length, voltaram: Object.keys(relVoltaram(b, e, un, de, ate)).length, novos: relNovos(b, e, de, ate).length });
      }
      return r;
    }
    function relMeses(ate, l, dia, valor) {
      var r = [], a = +ate.slice(0, 4), m = +ate.slice(5, 7); for (var i = 11; i >= 0; i--) { var x = new Date(a, m - 1 - i, 1, 12), k = diaDe(x).slice(0, 7); r.push({ mes: k, valor: cent(l.reduce(function (s, y) { return s + (dia(y).slice(0, 7) === k ? valor(y) : 0); }, 0)) }); }
      return r;
    }
    var CONTA = {
      relatorio: function (e, un, de, ate, antesDe, antesAte) {
        return ver(function (b) {
          var ac = relAcesso(b, e), h12 = new Date(+ate.slice(0, 4), +ate.slice(5, 7) - 12, 1, 12); h12 = diaDe(h12); if (!ac.dinheiro && !ac.movimento && !ac.estoque) throw erro(NEGA);
          var r = { numeros: relNumeros(b, e, un, de, ate, ac) }, porN = function (x, y) { return y.n - x.n; }; if (antesDe) r.antes = relNumeros(b, e, un, antesDe, antesAte, ac);
          if (ac.dinheiro) {
            var c = relContas(b, e, un, de, ate), cx = relCaixa(b, e, un, de, ate), itens = []; c.forEach(function (x) { b.conta_itens.forEach(function (i) { if (i.conta === x.id && !i.retirado_em) itens.push(i); }); });
            r.dinheiro = { a_receber: cx.a_receber, a_receber_vencido: cx.a_receber_vencido, categorias: cx.categorias, meses: relMeses(ate, relContas(b, e, un, h12, ate), function (x) { return diaDe(x.fechada_em); }, function (x) { return x.total; }),
              itens: relGrupo(itens, function (i) { var s = b.servicos.filter(function (x) { return x.id === i.servico; })[0], p = b.produtos.filter(function (x) { return x.id === i.produto; })[0]; return { nome: s ? s.nome : p ? p.nome : i.descricao, tipo: s ? "servico" : p ? "produto" : "outro" }; }, function (o, i) { o.quantidade = cent((o.quantidade || 0) + i.quantidade); o.valor = cent((o.valor || 0) + i.quantidade * (i.preco || 0)); }).sort(function (x, y) { return y.valor - x.valor; }),
              profissionais: relGrupo(c, function (x) { return { id: x.profissional }; }, function (o, x) { o.contas = (o.contas || 0) + 1; o.valor = cent((o.valor || 0) + x.total); }), unidades: relGrupo(c, function (x) { return { id: x.unidade }; }, function (o, x) { o.valor = cent((o.valor || 0) + x.total); }) };
          }
          if (ac.movimento) {
            var v = relVisitas(b, e, un, de, ate), f = relFeitas(v);
            r.movimento = { meses: relMeses(ate, relFeitas(relVisitas(b, e, un, h12, ate)), function (x) { return x.dia; }, function () { return 1; }), servicos: relGrupo(f, function (x) { return { nome: x.servico, tipo: x.tipo }; }, relConta).sort(porN),
              especies: relGrupo(f, function (x) { return { especie: um(b.pacientes, x.paciente).especie }; }, relConta).sort(porN), semana: relGrupo(f, function (x) { return { d: new Date(x.dia + "T12:00:00").getDay() || 7 }; }, relConta),
              profissionais: relGrupo(v.filter(function (x) { return x.situacao !== "cancelado"; }), function (x) { return { id: x.profissional }; }, function (o, x) { o.n = (o.n || 0) + (x.situacao === "concluido" ? 1 : 0); o.faltas = (o.faltas || 0) + (x.situacao === "faltou" ? 1 : 0); }), unidades: relGrupo(f, function (x) { return { id: x.unidade }; }, relConta),
              sumidos: Object.keys(relSumidos(b, e)).length, animais: relGrupo(b.pacientes.filter(function (p) { return p.empresa === e && !p.obito_em; }), function (p) { return { especie: p.especie }; }, relConta).sort(porN) };
          }
          if (ac.estoque) {
            var q = membro(b, e), custo = PERM.nivel(q, "estoque") > 1 || PERM.nivel(q, "financeiro") > 0;
            var mv = b.movimentos.filter(function (m) { return m.empresa === e && (!un || m.unidade === un) && diaDe(m.criado_em) >= de && diaDe(m.criado_em) <= ate && !desfeito(b, m); });
            var saidas = function (motivos) { return relGrupo(mv.filter(function (m) { return m.quantidade < 0 && motivos.indexOf(m.motivo) > -1; }), function (m) { var p = um(b.produtos, m.produto); return { id: p.id, nome: p.nome, unidade: p.unidade }; }, function (o, m) { o.quantidade = cent((o.quantidade || 0) - m.quantidade); var cu = m.custo == null ? um(b.produtos, m.produto).custo : m.custo; if (custo) o.custo = cu == null ? o.custo || null : cent((o.custo || 0) - m.quantidade * cu); }).sort(porNome); };
            r.estoque = { usados: saidas(["venda", "uso_clinico", "uso_interno"]), perdas: saidas(["perda", "vencido"]) };
            if (custo) r.estoque.compras = relGrupo(mv.filter(function (m) { return m.motivo === "compra"; }), function (m) { return { nome: um(b.produtos, m.produto).fornecedor }; }, function (o, m) { o.valor = cent((o.valor || 0) + m.quantidade * (m.custo || 0)); o.sem_custo = (o.sem_custo || 0) + (m.custo == null ? 1 : 0); }).sort(function (x, y) { return y.valor - x.valor; });
          }
          return r;
        });
      },
      relatorioLista: function (e, un, de, ate, qual) {
        return ver(function (b) {
          var ac = relAcesso(b, e), l; if (!ac[qual === "faturado" ? "dinheiro" : "movimento"]) throw erro(NEGA);
          var visita = { realizados: "concluido", faltas: "faltou", cancelados: "cancelado" }[qual];
          if (qual === "faturado") l = relContas(b, e, un, de, ate).map(function (c) { return { tela: "conta", id: c.id, animal: c.paciente ? um(b.pacientes, c.paciente).nome : null, tutor: um(b.clientes, c.cliente).nome, em: c.fechada_em, valor: c.total, status: c.status }; });
          else if (visita) l = relVisitas(b, e, un, de, ate).filter(function (v) { return v.situacao === visita; }).map(function (v) { var p = um(b.pacientes, v.paciente); return { tela: "paciente", id: p.id, animal: p.nome, tutor: um(b.clientes, p.cliente).nome, em: v.em, servico: v.servico, tipo: v.tipo, profissional: v.profissional }; });
          else {
            var o = {}; if (qual === "novos") relNovos(b, e, de, ate).forEach(function (c) { o[c.id] = c.criado_em; }); else o = qual === "sumidos" ? relSumidos(b, e) : qual === "voltaram" ? relVoltaram(b, e, un, de, ate) : relClientes(b, relVisitas(b, e, un, de, ate));
            l = Object.keys(o).map(function (k) { return { tela: "cliente", id: k, tutor: um(b.clientes, k).nome, em: o[k], animal: b.pacientes.filter(function (p) { return p.cliente === k && !p.obito_em; }).map(function (p) { return p.nome; }).sort().join(", ") }; });
          }
          return { quantos: l.length, linhas: l.sort(function (x, y) { return y.em.localeCompare(x.em); }).slice(0, 300) };
        });
      },
      registrarRelatorio: function (e) { return fazer(function (b) { if (!PERM.acao(membro(b, e), "exportar")) throw erro("Você não tem permissão para exportar os dados."); anotar(b, e, "empresas", e, "EXPORTACAO", "relatorio"); }); },
      estoque: function (empresa, un) { return ver(function (b) { if (!PERM.nivel(membro(b, empresa), "estoque")) throw erro(NEGA); return b.produtos.filter(function (p) { return p.empresa === empresa; }).sort(porNome).map(function (p) { return prodJson(b, p, un); }); }); },
      produto: function (pid, un) {
        return ver(function (b) {
          var p = um(b.produtos, pid); if (!PERM.nivel(membro(b, p.empresa), "estoque")) throw erro(NEGA);
          var r = prodJson(b, p, un), l = b.movimentos.filter(function (m) { return m.produto === pid && m.unidade === un; }); r.lotes = lotesDe(b, pid, un); r.quantos = l.length;
          r.movimentos = l.map(function (m, i) { return [m, i]; }).sort(function (x, y) { return y[0].criado_em.localeCompare(x[0].criado_em) || y[1] - x[1]; }).map(function (x) {
            var m = copia(x[0]), it = m.item && um(b.conta_itens, m.item), c = it && um(b.cobrancas, it.conta), a = m.atendimento && um(b.atendimentos, m.atendimento), pac = (a || c || {}).paciente;
            if (!("custo" in r)) delete m.custo;
            m.conta = c ? c.id : null; m.paciente = pac ? um(b.pacientes, pac).nome : null; m.desfeito = desfeito(b, m); m.manual = !m.item && !m.vacina && !m.estorna; return m;
          });
          return r;
        });
      },
      salvarProduto: function (empresa, pid, d) {
        return fazer(function (b) {
          if (PERM.nivel(membro(b, empresa), "estoque") < 2) throw erro(NEGA);
          var p = pid ? um(b.produtos, pid) : { id: id(), empresa: empresa, nome: "", categoria: "outro", codigo: null, marca: null, fornecedor: null, local: null, unidade: "un", preco_venda: null, custo: null, estoque_min: 0, ativo: true }, n = Object.assign({}, p, d);
          if (!n.nome || n.nome.trim().length < 2) throw erro("Preencha o nome do produto.");
          var outros = b.produtos.filter(function (x) { return x.empresa === empresa && x.id !== p.id; });
          if (outros.some(function (x) { return x.nome.trim().toLowerCase() === n.nome.trim().toLowerCase(); })) throw erro("Já existe um produto com este nome.");
          if (n.codigo && outros.some(function (x) { return x.codigo === n.codigo; })) throw erro("Outro produto já usa este código.");
          n.estoque_min = n.estoque_min || 0; Object.assign(p, n); if (!pid) b.produtos.push(p); return p.id;
        });
      },
      movimentarEstoque: function (pid, un, d) {
        return fazer(function (b) {
          var p = exigeEstoque(b, pid), entra = ["inicial", "compra", "devolucao"].indexOf(d.motivo) > -1, s = saldoDe(b, pid, un), m;
          if (!(d.quantidade > 0)) throw erro("Confira a quantidade.");
          if (!entra && d.quantidade > s) throw erro("Só há " + num(Math.max(s, 0)) + " " + p.unidade + " no estoque. Se a contagem está errada, use Contar.");
          if (entra) { m = novoMov(b, p, un, d.quantidade, d.motivo, { lote: d.lote || null, validade: d.validade || null, observacao: d.observacao || null, custo: d.custo == null ? p.custo : d.custo }); if (d.custo != null && d.motivo !== "devolucao") p.custo = d.custo; }
          else m = baixarEstoque(b, p, un, d.quantidade, d.motivo, { observacao: d.observacao || null }, d.lote, d.validade);
          anotarEstoque(b, p, m, (entra ? "entrada de " : "saída de ") + num(d.quantidade) + " " + p.unidade); return saldoDe(b, pid, un);
        });
      },
      contarEstoque: function (pid, un, q, obs) {
        return fazer(function (b) {
          var p = exigeEstoque(b, pid); if (!(q >= 0)) throw erro("Confira a quantidade contada.");
          var d = cent(Math.abs(q - saldoDe(b, pid, un))) * (q < saldoDe(b, pid, un) ? -1 : 1); if (!d) return 0;
          var m = d < 0 ? baixarEstoque(b, p, un, -d, "ajuste", { observacao: obs || null }) : novoMov(b, p, un, d, "ajuste", { observacao: obs || null });
          anotarEstoque(b, p, m, "contagem deu " + num(q) + " " + p.unidade + " (" + (d > 0 ? "+" : "−") + num(Math.abs(d)) + ")"); return d;
        });
      },
      desfazerMovimento: function (mid) {
        return fazer(function (b) {
          var m = um(b.movimentos, mid), q = membro(b, m.empresa); if (PERM.nivel(q, "estoque") < 2 && !(m.atendimento && PERM.nivel(q, "clinico") === 2)) throw erro(NEGA);
          if (m.item) throw erro("Isto foi cobrado. Retire o item na conta e o estoque volta sozinho."); if (m.vacina) throw erro("Vacina registrada no prontuário não se desfaz por aqui. Use Contar para acertar o saldo.");
          if (m.estorna || desfeito(b, m)) throw erro("Este movimento já foi desfeito."); if (m.quantidade > saldoDe(b, m.produto, m.unidade)) throw erro("Parte desta entrada já saiu. Use Contar para acertar o saldo.");
          devolverEstoque(b, function (x) { return x.produto === m.produto && x.unidade === m.unidade && x.criado_em === m.criado_em && x.motivo === m.motivo && !x.item && !x.vacina && x.atendimento === m.atendimento; });
          anotarEstoque(b, um(b.produtos, m.produto), b.movimentos[b.movimentos.length - 1], "movimento desfeito");
        });
      },
      lancarProduto: function (cid, d) {
        return fazer(function (b) {
          var c = contaPara(b, cid, "lancar"); if (c.status !== "aberta") throw erro("A conta já foi fechada. Reabra para lançar mais itens.");
          if (!(d.quantidade > 0)) throw erro("Confira a quantidade."); var p = prodAtivo(b, d.produto, c.empresa);
          if (d.preco != null && p.preco_venda != null && d.preco < p.preco_venda && !acaoDe(b, c.empresa, "desconto")) throw erro("Você não tem permissão para cobrar menos que a tabela.");
          return lancar(b, c, "manual", p.nome, null, d.preco == null ? p.preco_venda : d.preco, d.quantidade, { produto: p.id });
        });
      },
      usarProduto: function (aid, d) {
        return fazer(function (b) {
          var a = um(b.atendimentos, aid); if (PERM.nivel(membro(b, a.empresa), "clinico") < 2) throw erro(NEGA); if (a.cancelado_em) throw erro("Este atendimento foi cancelado.");
          if (!(d.quantidade > 0)) throw erro("Confira a quantidade."); var p = prodAtivo(b, d.produto, a.empresa);
          if (!d.cobrar) { baixarEstoque(b, p, a.unidade, d.quantidade, "uso_clinico", { atendimento: a.id }); return; }
          var i = lancar(b, contaDoAtendimento(b, a.tipo === "adendo" && a.original ? um(b.atendimentos, a.original) : a), "manual", p.nome, null, p.preco_venda, d.quantidade, { produto: p.id });
          b.movimentos.forEach(function (m) { if (m.item === i) { m.motivo = "uso_clinico"; m.atendimento = a.id; } });
        });
      },
      usadosNoAtendimento: function (aid) {
        return ver(function (b) {
          var g = {}, ordem = []; b.movimentos.forEach(function (m) {
            if (m.atendimento !== aid || m.vacina || m.estorna || desfeito(b, m)) return; var k = [m.produto, m.item, m.criado_em].join("|"), p = um(b.produtos, m.produto);
            if (!g[k]) { g[k] = { id: m.id, nome: p.nome, unidade: p.unidade, quantidade: 0, lotes: [], cobrado: !!m.item, criado_por: m.criado_por, criado_em: m.criado_em }; ordem.push(k); }
            g[k].quantidade = cent(g[k].quantidade - m.quantidade); if (m.lote) g[k].lotes.push(m.lote);
          });
          return ordem.map(function (k) { var x = g[k]; x.lote = x.lotes.join(", ") || null; delete x.lotes; return x; });
        });
      },
      contas: function (empresa, unidade, aba) {
        return ver(function (b) {
          if (!veContas(b, empresa)) throw erro(NEGA);
          var st = { abertas: ["aberta"], receber: ["a_receber", "parcial"], pagas: ["paga"], canceladas: ["cancelada"] }[aba];
          var k = { abertas: "criado_em", receber: "vencimento", pagas: "fechada_em", canceladas: "cancelada_em" }[aba], sinal = aba === "pagas" || aba === "canceladas" ? -1 : 1;
          return b.cobrancas.filter(function (c) { return c.empresa === empresa && c.unidade === unidade && st.indexOf(c.status) > -1; }).sort(function (x, y) { return sinal * String(x[k]).localeCompare(String(y[k])); }).map(function (c) { return comNomes(b, c); });
        });
      },
      conta: function (cid) { return ver(function (b) { var c = um(b.cobrancas, cid); if (!veContas(b, c.empresa)) throw erro(NEGA); return comTudo(b, c); }); },
      contaDe: function (campo, v) { return ver(function (b) { var c = contaViva(b, campo, v); return c && (veContas(b, c.empresa) || (c.status === "aberta" && lancaConta(b, c.empresa))) ? comTudo(b, c) : null; }); },
      contasDoCliente: function (cliente) { return ver(function (b) { var k = um(b.clientes, cliente); if (!veContas(b, k.empresa)) return []; return b.cobrancas.filter(function (c) { return c.cliente === cliente; }).reverse().map(function (c) { return comNomes(b, c); }); }); },
      abrirConta: function (empresa, unidade, cliente) { return fazer(function (b) { if (!acaoDe(b, empresa, "receber")) throw erro(NEGA); um(b.clientes, cliente); return novaConta(b, { empresa: empresa, unidade: unidade, cliente: cliente }).id; }); },
      lancarItem: function (cid, d) {
        return fazer(function (b) {
          var c = contaPara(b, cid, "lancar"); if (c.status !== "aberta") throw erro("A conta já foi fechada. Reabra para lançar mais itens.");
          if (!(d.quantidade > 0)) throw erro("Confira a quantidade.");
          if (d.servico) {
            var s = um(b.servicos, d.servico); if (d.preco != null && s.preco != null && d.preco < s.preco && !acaoDe(b, c.empresa, "desconto")) throw erro("Você não tem permissão para cobrar menos que a tabela.");
            return lancar(b, c, "manual", s.nome, s.id, d.preco == null ? s.preco : d.preco, d.quantidade);
          }
          if (!d.descricao) throw erro("Escreva o que está sendo cobrado.");
          return lancar(b, c, "manual", d.descricao, null, d.preco, d.quantidade);
        });
      },
      mudarPrecoItem: function (iid, v) {
        return fazer(function (b) {
          var i = um(b.conta_itens, iid), c = contaPara(b, i.conta, "lancar"); if (c.status !== "aberta") throw erro("A conta já foi fechada. Reabra para mudar o valor.");
          if (!(v >= 0)) throw erro("Confira o valor.");
          if (i.preco != null && v < i.preco && !acaoDe(b, c.empresa, "desconto")) throw erro("Você não tem permissão para baixar o valor.");
          i.preco = cent(v); recalcular(b, c);
        });
      },
      retirarItem: function (iid, m) {
        return fazer(function (b) {
          var i = um(b.conta_itens, iid), c = contaPara(b, i.conta, "lancar"); if (c.status !== "aberta") throw erro("A conta já foi fechada. Reabra para retirar itens.");
          if (!acaoDe(b, c.empresa, "receber") && (i.origem !== "manual" || i.criado_por !== EU.id)) throw erro("Só quem recebe pagamentos retira este item.");
          if (!m) throw erro("Informe o motivo da retirada.");
          i.retirado_em = agora(); i.retirado_por = EU.id; i.motivo_retirada = m; recalcular(b, c);
          if (i.produto) devolverEstoque(b, function (x) { return x.item === i.id; }, "Retirado da conta: " + m);
        });
      },
      fecharConta: function (cid, desc, m, venc) {
        return fazer(function (b) {
          var c = contaPara(b, cid, "receber"); desc = cent(desc || 0);
          if (c.status !== "aberta") throw erro("Esta conta já foi fechada.");
          if (c.sem_preco) throw erro("Há item sem preço. Defina o valor antes de fechar.");
          if (desc < 0 || desc > c.subtotal) throw erro("O desconto não pode passar do valor da conta.");
          if (desc && !m) throw erro("Informe o motivo do desconto.");
          if (desc > c.desconto && !acaoDe(b, c.empresa, "desconto")) throw erro("Você não tem permissão para dar desconto.");
          if (c.pago > cent(c.subtotal - desc)) throw erro("O valor já pago é maior que o total. Estorne a diferença antes de fechar.");
          c.desconto = desc; c.motivo_desconto = desc ? m : null; c.vencimento = venc || hojeDia(); c.fechada_em = agora(); c.fechada_por = EU.id; recalcular(b, c);
        });
      },
      reabrirConta: function (cid) { return fazer(function (b) { var c = contaPara(b, cid, "receber"); c.fechada_em = null; c.fechada_por = null; recalcular(b, c); }); },
      cancelarConta: function (cid, m) {
        return fazer(function (b) {
          var c = contaPara(b, cid, "receber"); if (c.pago) throw erro("Esta conta tem pagamento. Estorne antes de cancelar."); if (!m) throw erro("Informe o motivo do cancelamento.");
          c.status = "cancelada"; c.cancelada_em = agora(); c.motivo_cancelamento = m;
          ativosDa(b, c).forEach(function (i) { if (i.produto) devolverEstoque(b, function (x) { return x.item === i.id; }, "Conta cancelada"); });
        });
      },
      receber: function (cid, l) {
        return fazer(function (b) {
          var c = contaPara(b, cid, "receber"), soma = cent(l.reduce(function (s, p) { return s + p.valor; }, 0));
          if (!l.length || l.some(function (p) { return !(p.valor > 0); })) throw erro("Confira o valor do pagamento.");
          if (c.status !== "aberta" && soma > cent(c.total - c.pago)) throw erro("O valor passa do que falta receber.");
          l.forEach(function (p) { b.conta_pagamentos.push({ id: id(), empresa: c.empresa, conta: c.id, valor: cent(p.valor), forma: p.forma, parcelas: p.forma === "cartao_credito" ? p.parcelas || 1 : 1, recebido_em: agora(), estornado_em: null, estornado_por: null, motivo_estorno: null, criado_por: EU.id }); });
          recalcular(b, c);
        });
      },
      estornar: function (pid, m) {
        return fazer(function (b) {
          var p = um(b.conta_pagamentos, pid), c = contaPara(b, p.conta, "estornar"); if (!m) throw erro("Informe o motivo do estorno."); if (p.estornado_em) throw erro("Este pagamento já foi estornado.");
          p.estornado_em = agora(); p.estornado_por = EU.id; p.motivo_estorno = m; recalcular(b, c);
        });
      },
      caixa: function (empresa, unidade, de, ate) {
        return ver(function (b) {
          if (!PERM.nivel(membro(b, empresa), "financeiro")) throw erro(NEGA);
          var movs = [], dela = function (x) { return x.empresa === empresa && x.unidade === unidade; }, h = hojeDia();
          b.conta_pagamentos.forEach(function (p) {
            var c = um(b.cobrancas, p.conta); if (!dela(c)) return; var n = comNomes(b, c), quem = (n.pacientes ? n.pacientes.nome + " · " : "") + n.clientes.nome;
            movs.push({ dia: diaDe(p.recebido_em), em: p.recebido_em, tipo: "recebimento", valor: p.valor, forma: p.forma, conta: c.id, descricao: quem });
            if (p.estornado_em) movs.push({ dia: diaDe(p.estornado_em), em: p.estornado_em, tipo: "estorno", valor: -p.valor, forma: p.forma, conta: c.id, descricao: quem });
          });
          b.lancamentos.forEach(function (l) { if (dela(l) && l.pago_em && !l.cancelado_em) movs.push({ dia: l.pago_em, em: l.criado_em, tipo: l.tipo, valor: l.tipo === "receita" ? l.valor : -l.valor, forma: l.forma, conta: null, lancamento: l.id, descricao: l.descricao, categoria: l.categoria || "outras" }); });
          movs = movs.filter(function (m) { return m.dia >= de && m.dia <= ate; }).sort(function (x, y) { return y.dia.localeCompare(x.dia) || y.em.localeCompare(x.em); });
          var soma = function (l) { return cent(l.reduce(function (s, m) { return s + m.valor; }, 0)); }, tipo = function (k) { return movs.filter(function (m) { return m.tipo === k; }); }, formas = {}, categorias = {}, dias = {};
          movs.forEach(function (m) {
            var d = dias[m.dia] = dias[m.dia] || { dia: m.dia, entradas: 0, saidas: 0 };
            if (m.tipo === "despesa") { categorias[m.categoria] = cent((categorias[m.categoria] || 0) - m.valor); d.saidas = cent(d.saidas - m.valor); } else { formas[m.forma || "outro"] = cent((formas[m.forma || "outro"] || 0) + m.valor); d.entradas = cent(d.entradas + m.valor); }
          });
          var ab = b.cobrancas.filter(function (c) { return dela(c) && (c.status === "a_receber" || c.status === "parcial"); }).map(function (c) { return { valor: c.total - c.pago, vencimento: c.vencimento }; });
          var ap = b.lancamentos.filter(function (l) { return dela(l) && l.tipo === "despesa" && !l.pago_em && !l.cancelado_em; }), venc = function (x) { return x.vencimento < h; };
          return { recebido: soma(tipo("recebimento")), estornado: cent(-soma(tipo("estorno"))), outras: soma(tipo("receita")), saidas: cent(-soma(tipo("despesa"))), formas: formas, categorias: categorias, dias: Object.keys(dias).sort().map(function (k) { return dias[k]; }),
            movimentos: movs.slice(0, 300), quantos: movs.length, a_receber: soma(ab), a_receber_vencido: soma(ab.filter(venc)), a_pagar: soma(ap.filter(function (l) { return l.vencimento <= ate; })), a_pagar_vencido: soma(ap.filter(venc)) };
        });
      },
      lancamentos: function (empresa, unidade, de, ate) { return ver(function (b) { exigirNivel(b, empresa, "financeiro", 1); return b.lancamentos.filter(function (l) { return l.empresa === empresa && l.unidade === unidade && !l.cancelado_em && (!l.pago_em || (l.pago_em >= de && l.pago_em <= ate)); }); }); },
      criarLancamentos: function (empresa, l) {
        return fazer(function (b) { exigirNivel(b, empresa, "financeiro", 2); l.forEach(function (d) { validarLancamento(d); b.lancamentos.push(Object.assign({ id: id(), empresa: empresa, cancelado_em: null, motivo_cancelamento: null, criado_por: EU.id, criado_em: agora() }, d)); }); });
      },
      editarLancamento: function (lid, d) {
        return fazer(function (b) {
          var l = um(b.lancamentos, lid); exigirNivel(b, l.empresa, "financeiro", 2); if (l.cancelado_em) throw erro("Este lançamento foi cancelado e não muda mais.");
          if (d.cancelado_em && !d.motivo_cancelamento) throw erro("Informe o motivo do cancelamento.");
          validarLancamento(Object.assign({}, l, d)); Object.assign(l, d);
        });
      }
    };
    // ----- Paciente completo: mesmas regras de sql/007_paciente_completo.sql -----
    function nivelDe(b, e, m) { return PERM.nivel(membro(b, e), m); }
    function saudePode(b, e, tipo, n) { return nivelDe(b, e, "clinico") >= n || ((tipo === "alergia" || tipo === "cuidado") && nivelDe(b, e, "cadastros") >= n); }
    function simples(s) { return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " "); }
    function conferirRetorno(a, d) {
      if (!d.retorno_em) { if ("retorno_em" in d) d.retorno_motivo = null; return; }
      if (d.retorno_em !== a.retorno_em && d.retorno_em <= diaDe(a.realizado_em)) throw erro("O retorno precisa ser depois do atendimento.");
    }
    function retornoDaAgenda(b, a, v) {
      if (v && v.retorno && v.retorno !== a.retorno) b.retornos.forEach(function (r) { if (r.id === v.retorno && r.agendamento === a.id) r.agendamento = null; });
      if (!a.retorno) return;
      var r = b.retornos.filter(function (x) { return x.id === a.retorno; })[0];
      if (!r || r.empresa !== a.empresa || r.paciente !== a.paciente) throw erro("Este retorno não é deste paciente.");
      if (a.status === "cancelado" || a.status === "faltou") { if (r.agendamento === a.id) r.agendamento = null; }
      else if (!r.agendamento) r.agendamento = a.id;
      else if (r.agendamento !== a.id && (!v || v.retorno !== a.retorno)) throw erro("Este retorno já foi marcado.");
    }
    Object.assign(CONTA, {
      saude: function (pid) { return ver(function (b) { var p = um(b.pacientes, pid); return b.saude.filter(function (x) { return x.paciente === pid && saudePode(b, p.empresa, x.tipo, 1); }); }); },
      criarSaude: function (empresa, d) {
        return fazer(function (b) {
          if (!saudePode(b, empresa, d.tipo, 2)) throw erro(NEGA);
          if (b.saude.some(function (x) { return x.paciente === d.paciente && x.tipo === d.tipo && !x.encerrado_em && x.descricao.toLowerCase() === d.descricao.trim().toLowerCase(); })) throw erro("Isso já está registrado para este paciente.");
          var x = { id: id(), empresa: empresa, paciente: d.paciente, tipo: d.tipo, descricao: d.descricao.trim(), encerrado_em: null, encerrado_por: null, motivo_encerramento: null, criado_por: EU.id, criado_em: agora() };
          b.saude.push(x); return x;
        });
      },
      encerrarSaude: function (sid, m) {
        return fazer(function (b) {
          var x = um(b.saude, sid); if (!saudePode(b, x.empresa, x.tipo, 2)) throw erro(NEGA);
          if (x.encerrado_em) throw erro("Este registro já foi encerrado. Se voltou a valer, registre de novo."); if (!m) throw erro("Informe o motivo.");
          x.encerrado_em = agora(); x.encerrado_por = EU.id; x.motivo_encerramento = m;
        });
      },
      responsaveis: function (pid) { return ver(function (b) { exigirNivel(b, um(b.pacientes, pid).empresa, "cadastros", 1); return b.responsaveis.filter(function (x) { return x.paciente === pid; }); }); },
      criarResponsavel: function (empresa, d) { return fazer(function (b) { exigirNivel(b, empresa, "cadastros", 2); var x = Object.assign({ id: id(), empresa: empresa, removido_em: null, criado_por: EU.id, criado_em: agora() }, d); b.responsaveis.push(x); return x; }); },
      editarResponsavel: function (rid, d) { return fazer(function (b) { var x = um(b.responsaveis, rid); exigirNivel(b, x.empresa, "cadastros", 2); if (x.removido_em) throw erro("Este responsável já foi retirado."); Object.assign(x, d); }); },
      horariosDoPaciente: function (pid) {
        return ver(function (b) {
          exigirNivel(b, um(b.pacientes, pid).empresa, "agenda", 1);
          return b.agendamentos.filter(function (a) { return a.paciente === pid; }).map(function (a) { return comJuncao(b, a); }).sort(function (x, y) { return y.inicio.localeCompare(x.inicio); }).slice(0, 100);
        });
      },
      paraChamar: function (empresa, pid, dias) {
        return ver(function (b) {
          if (!nivelDe(b, empresa, "clinico") && !nivelDe(b, empresa, "agenda")) throw erro("Sem permissão.");
          var h = hojeDia(), lim = diaDe(new Date(Date.now() + (dias || 30) * 864e5)), ja = {};
          var vivo = function (x) { var p = b.pacientes.filter(function (q) { return q.id === x.paciente; })[0]; return p && p.empresa === empresa && !p.obito_em && (!pid || p.id === pid); };
          var completa = function (x, campo) {
            var p = um(b.pacientes, x.paciente), c = um(b.clientes, p.cliente), ct = b.avisos.filter(function (a) { return a[campo] === x.id && a.acao === "contato"; }).pop();
            var g = b.agendamentos.filter(function (a) { return a.paciente === p.id && ["agendado", "confirmado"].indexOf(a.status) > -1 && diaDe(a.inicio) >= h; }).map(function (a) { return a.inicio; }).sort()[0];
            return Object.assign(copia(x), { nome: p.nome, especie: p.especie, cliente: c.id, tutor: c.nome, whatsapp: c.whatsapp || null, contato_em: ct ? ct.criado_em : null, contato_quem: ct ? EU.nome : null, proximo: g || null });
          };
          var dispensado = function (x, campo) { return b.avisos.some(function (a) { return a[campo] === x.id && a.acao === "dispensa"; }); };
          var v = b.vacinas.filter(vivo).sort(function (x, y) { return y.aplicada_em.localeCompare(x.aplicada_em) || y.criado_em.localeCompare(x.criado_em); }).filter(function (x) {
            var k = x.paciente + "|" + x.vacina.trim().toLowerCase().replace(/^vacina /, ""), nova = !ja[k]; ja[k] = true; return nova && x.proxima_dose && x.proxima_dose <= lim && (!x.importacao || pid || x.proxima_dose >= diaDe(new Date(Date.now() - 365 * 864e5))) && !dispensado(x, "vacina");
          }).map(function (x) { return completa(x, "vacina"); }).sort(function (x, y) { return x.proxima_dose.localeCompare(y.proxima_dose); });
          var r = b.retornos.filter(function (x) { return vivo(x) && !x.agendamento && !dispensado(x, "retorno"); }).map(function (x) { return completa(x, "retorno"); }).sort(function (x, y) { return x.previsto_em.localeCompare(y.previsto_em); });
          return { vacinas: v, retornos: r, total_vacinas: v.length, total_retornos: r.length };
        });
      },
      avisarTutor: function (empresa, d) {
        return fazer(function (b) {
          if (nivelDe(b, empresa, "clinico") < 2 && nivelDe(b, empresa, "agenda") < 2) throw erro(NEGA);
          if (d.acao === "dispensa" && !d.motivo) throw erro("Informe o motivo.");
          b.avisos.push(Object.assign({ id: id(), empresa: empresa, vacina: null, retorno: null, motivo: null, criado_por: EU.id, criado_em: agora() }, d));
        });
      },
      importacaoBase: function (empresa) {
        return ver(function (b) { var q = function (x) { return x.empresa === empresa; }; return { clientes: b.clientes.filter(q), pacientes: b.pacientes.filter(q), vacinas: b.vacinas.filter(q), consultas: b.consultas.filter(q) }; });
      },
      importacoes: function (empresa) { return ver(function (b) { return b.importacoes.filter(function (x) { return x.empresa === empresa; }).reverse(); }); },
      importacaoIniciar: function (empresa, arquivo, fora) {
        return fazer(function (b) {
          exigir(b, empresa, ["dono", "admin"]); b.importacoes.forEach(function (x) { if (x.empresa === empresa && x.situacao === "andamento") x.situacao = "interrompida"; });
          var x = { id: id(), empresa: empresa, arquivo: arquivo, fora: fora, situacao: "andamento", clientes: 0, pacientes: 0, vacinas: 0, consultas: 0, criado_em: agora() }; b.importacoes.push(x); return x.id;
        });
      },
      importacaoLote: function (i, tipo, linhas) {
        return fazer(function (b) {
          var m = um(b.importacoes, i), lista = b[tipo], ja = {}, n = 0; lista.forEach(function (x) { ja[x.id] = true; });
          linhas.forEach(function (l) {
            if (ja[l.id]) return; n++;
            var x = Object.assign({ empresa: m.empresa, importacao: i, codigo_anterior: l.codigo || null, criado_em: l.desde ? l.desde + "T12:00:00.000Z" : agora() }, copia(l));
            if (tipo === "clientes") { x.tutor = null; x.vinculo = null; } else if (tipo === "pacientes") { x.pet = null; x.idade_tutor = l.idade; x.tipo_sanguineo = l.sangue; } else if (tipo === "vacinas") { x.atendimento = null; x.rotina_registro = null; }
            delete x.codigo; delete x.desde; delete x.idade; delete x.sangue; lista.push(x);
          });
          m[tipo] += n; b._quieto = true; return n;
        });
      },
      importacaoConcluir: function (i) { return fazer(function (b) { var m = um(b.importacoes, i); m.situacao = "concluida"; anotar(b, m.empresa, "importacoes", i, "IMPORTACAO", m.clientes + " tutores, " + m.pacientes + " animais e " + m.vacinas + " vacinas" + (m.consultas ? " e " + m.consultas + " consultas" : "")); return m; }); },
      importacaoDesfazer: function (i) {
        return fazer(function (b) {
          var m = um(b.importacoes, i), veio = function (x) { return x.importacao === i; }, mexeu = function (x) { return b.auditoria.some(function (a) { return a.registro === x.id && a.acao === "UPDATE"; }); };
          var usado = {}; ["agendamentos", "atendimentos", "exames", "cobrancas", "saude", "responsaveis", "retornos", "avisos"].forEach(function (k) { (b[k] || []).forEach(function (x) { usado[x.paciente] = usado[x.cliente] = true; }); });
          b.vacinas.concat(b.consultas).forEach(function (v) { if (!veio(v)) usado[v.paciente] = true; });
          b.pacientes = b.pacientes.filter(function (p) { var fica = !veio(p) || usado[p.id] || mexeu(p); if (fica) usado[p.cliente] = true; if (fica && veio(p)) usado["f" + p.id] = true; return fica; });
          b.vacinas = b.vacinas.filter(function (v) { return !veio(v) || usado["f" + v.paciente]; });
          b.consultas = b.consultas.filter(function (v) { return !veio(v) || usado["f" + v.paciente]; });
          b.clientes = b.clientes.filter(function (c) { return !veio(c) || usado[c.id] || mexeu(c); });
          m.situacao = "desfeita"; m.ficaram = { clientes: b.clientes.filter(veio).length, pacientes: b.pacientes.filter(veio).length, vacinas: b.vacinas.filter(veio).length, consultas: b.consultas.filter(veio).length };
          anotar(b, m.empresa, "importacoes", i, "IMPORTACAO_DESFEITA", m.clientes + " tutores, " + m.pacientes + " animais e " + m.vacinas + " vacinas" + (m.consultas ? " e " + m.consultas + " consultas" : "")); b._quieto = true;
          return { falta: false, ficaram: m.ficaram };
        });
      },
      clientesParecidos: function (empresa, d) {
        return ver(function (b) {
          exigirNivel(b, empresa, "cadastros", 1); var peso = { cpf: 0, whatsapp: 1, email: 2, nome: 3 };
          return b.clientes.filter(function (c) { return c.empresa === empresa; }).map(function (c) {
            var igual = d.cpf && c.cpf === d.cpf ? "cpf" : d.whatsapp && c.whatsapp === d.whatsapp ? "whatsapp" : d.email && simples(c.email) === simples(d.email) ? "email" : simples(c.nome) === simples(d.nome) ? "nome" : null;
            return igual && { id: c.id, nome: c.nome, whatsapp: c.whatsapp, igual: igual, animais: b.pacientes.filter(function (p) { return p.cliente === c.id; }).map(function (p) { return p.nome; }).sort().join(", ") };
          }).filter(Boolean).sort(function (x, y) { return peso[x.igual] - peso[y.igual]; }).slice(0, 5);
        });
      }
    });
    function comJuncao(b, a) {
      var p = b.pacientes.filter(function (x) { return x.id === a.paciente; })[0] || {};
      var c = b.clientes.filter(function (x) { return x.id === p.cliente; })[0] || {};
      var sv = b.servicos.filter(function (x) { return x.id === a.servico; })[0];
      var r = copia(a);
      r.pacientes = { id: p.id, nome: p.nome, especie: p.especie, clientes: { id: c.id, nome: c.nome, whatsapp: c.whatsapp || null }, paciente_saude: copia(b.saude.filter(function (x) { return x.paciente === p.id && saudePode(b, a.empresa, x.tipo, 1); })) };
      r.servicos = sv ? { id: sv.id, nome: sv.nome } : null;
      r.cobrancas = b.cobrancas.filter(function (k) { return k.agendamento === a.id && (veContas(b, a.empresa) || (k.status === "aberta" && lancaConta(b, a.empresa))); }).map(function (k) { return { id: k.id, status: k.status, total: k.total, pago: k.pago }; });
      return r;
    }
    function um(lista, x) { var v = lista.filter(function (i) { return i.id === x; })[0]; if (!v) throw erro("Registro não encontrado."); return v; }
    function porNome(x, y) { return String(x.nome).localeCompare(String(y.nome), "pt-BR"); }
    function comTutor(b, p) { var c = b.clientes.filter(function (k) { return k.id === p.cliente; })[0] || {}; var r = copia(p); r.clientes = { id: c.id, nome: c.nome, tutor: c.tutor || null, whatsapp: c.whatsapp || null }; return r; }
    function validarCliente(d) { if ("nome" in d && (!d.nome || !d.nome.trim())) throw erro("Preencha o nome do tutor.", "23514"); }
    function validarPaciente(d) {
      if (!d.nome || !d.nome.trim()) throw erro("Preencha o nome do animal.", "23514");
      if (!d.especie) throw erro("Escolha a espécie.", "23514");
      if (!d.cliente) throw erro("Escolha o tutor.", "23514");
    }
    function validarEmpresa(d) {
      if (!d.nome || d.nome.trim().length < 2) throw erro("O nome precisa ter pelo menos 2 letras.", "23514");
    }

    // ----- Clínica de exemplo: passa pelas mesmas regras das telas, com o relógio acertado -----
    // Pessoas, telefones (DDD 00 não existe) e e-mails são inventados
    function exemplo() {
      var b = vazio(); b.convites = []; base(b);
      var MIN = 60000, ja = new Date(), hoje0 = new Date(ja); hoje0.setHours(0, 0, 0, 0);
      var dias = function (n, h, m) { var x = new Date(hoje0); x.setDate(x.getDate() + n); x.setHours(h == null ? 9 : h, m || 0, 0, 0); return x; };
      var dd = function (n) { return diaDe(dias(n, 12)); };
      relogio = dias(-95);
      var e = novaEmpresa(b, { id: "demo-exemplo", nome: "Clínica Vida Animal", tipo: "clinica", whatsapp: "5500999990000", email: "contato@exemplo.com", cidade: "Santos", estado: "SP" }, "dono").id, un = b.unidades[0].id;
      b.equipe[0].crmv = "SP-00001";
      var gente = function (uid, nome, papel, crmv) { b.equipe.push({ empresa: e, usuario: uid, nome: nome, arroba: uid.slice(5), papel: papel, funcoes: [], permissoes: {}, funcionario: null, unidade: null, crmv: crmv || null, ativo: true, aceito_em: agora(), criado_em: agora() }); return uid; };
      var CA = EU.id, RA = gente("demo-rafael", "Rafael Nunes", "veterinario", "SP-00002"), BE = gente("demo-beatriz", "Beatriz Lima", "recepcao"); gente("demo-juliana", "Juliana Reis", "auxiliar");
      b.funcionarios.push({ id: id(), empresa: e, nome: "Antônio Vieira", cargo: "Limpeza", whatsapp: null, email: null, ativo: true, criado_em: agora() });
      var serv = function (nome, tipo, min, preco) { var x = { id: id(), empresa: e, nome: nome, tipo: tipo, duracao_min: min, preco: preco, unidade: null, ativo: true }; b.servicos.push(x); return x.id; };
      var S = { con: serv("Consulta", "consulta", 30, 150), ret: serv("Retorno", "consulta", 20, 60), v10: serv("Vacina V10", "vacina", 20, 95), rai: serv("Vacina antirrábica", "vacina", 20, 80), v4: serv("Vacina V4", "vacina", 20, 110), cur: serv("Curativo", "consulta", 20, 70) };
      serv("Hemograma completo", "exame", 15, 90); serv("Ultrassom abdominal", "exame", 40, 220); serv("Glicemia", "exame", 10, 45);
      var zap = 0, T = {}, A = {};
      var tutor = function (k, nome, ha, mais) { relogio = dias(-ha, 10); zap++; T[k] = Object.assign({ id: id(), empresa: e, tutor: null, vinculo: null, nome: nome, whatsapp: "55009999900" + ("0" + zap).slice(-2), email: null, cpf: null, cidade: "Santos", estado: "SP", endereco: null, observacoes: null, criado_em: agora() }, mais); b.clientes.push(T[k]); };
      var pet = function (k, t, nome, especie, raca, sexo, anos, meses, mais) { relogio = new Date(T[t].criado_em); var n = new Date(hoje0); n.setMonth(n.getMonth() - anos * 12 - meses); A[k] = Object.assign({ id: id(), empresa: e, cliente: T[t].id, pet: null, nome: nome, especie: especie, raca: raca, sexo: sexo, nascimento: diaDe(n), idade_tutor: null, castrado: anos > 1, microchip: null, tipo_sanguineo: null, pelagem: null, obito_em: null, observacoes: null, criado_em: agora() }, mais); b.pacientes.push(A[k]); };
      tutor("marina", "Marina Alves", 90, { email: "marina@exemplo.com" }); tutor("carlos", "Carlos Moreira", 88); tutor("fernanda", "Fernanda Duarte", 80, { email: "fernanda@exemplo.com" }); tutor("joao", "João Pedro Martins", 70); tutor("patricia", "Patrícia Gomes", 66);
      tutor("rodrigo", "Rodrigo Teles", 50); tutor("aline", "Aline Costa", 45); tutor("bruno", "Bruno Farias", 30); tutor("helena", "Helena Prado", 21); tutor("gustavo", "Gustavo Ramos", 12, { whatsapp: null }); tutor("sonia", "Sônia Batista", 60); tutor("tati", "Tatiane Rocha", 1);
      pet("thor", "marina", "Thor", "cachorro", "Golden retriever", "macho", 6, 2, { pet: "pet-marina-1" }); pet("mia", "marina", "Mia", "gato", "SRD", "femea", 2, 5, { pet: "pet-marina-2" }); pet("bob", "carlos", "Bob", "cachorro", "SRD", "macho", 4, 0); pet("luna", "fernanda", "Luna", "cachorro", "Shih tzu", "femea", 3, 7);
      pet("zeca", "joao", "Zeca", "cachorro", "Buldogue francês", "macho", 0, 4); pet("nina", "patricia", "Nina", "gato", "Siamês", "femea", 5, 1); pet("tom", "patricia", "Tom", "gato", "SRD", "macho", 7, 3); pet("rex", "rodrigo", "Rex", "cachorro", "Pastor alemão", "macho", 8, 0);
      pet("mel", "aline", "Mel", "cachorro", "Poodle", "femea", 10, 2); pet("kiwi", "bruno", "Kiwi", "ave", "Calopsita", "macho", 1, 6, { castrado: null }); pet("amora", "helena", "Amora", "gato", "Persa", "femea", 1, 3); pet("pipoca", "gustavo", "Pipoca", "pequeno_mamifero", "Coelho", "femea", 2, 0);
      pet("fred", "sonia", "Fred", "cachorro", "Beagle", "macho", 12, 4); pet("bela", "tati", "Bela", "cachorro", "Spitz alemão", "femea", 1, 1);
      // Tutora que já usa o Abanô: cadastro ligado pela Conexão
      relogio = dias(-90); T.marina.tutor = "tutor-marina"; T.marina.vinculo = id();
      b.vinculos.push({ id: T.marina.vinculo, empresa: e, tutor: "tutor-marina", status: "autorizado", escopos: ["perfil", "pets", "vacinas"], respondido_em: agora(), revogado_em: null, demoTutor: { nome: "Marina Alves", email: "marina@exemplo.com", cidade: "Santos", estado: "SP", pets: [{ id: "pet-marina-1", nome: "Thor", especie: "cachorro", raca: "Golden retriever", sexo: "macho", idade: "6 anos", tipo_sanguineo: null }, { id: "pet-marina-2", nome: "Mia", especie: "gato", raca: "SRD", sexo: "femea", idade: "2 anos", tipo_sanguineo: null }] } });
      var saude = function (p, tipo, txt) { relogio = new Date(A[p].criado_em); b.saude.push({ id: id(), empresa: e, paciente: A[p].id, tipo: tipo, descricao: txt, encerrado_em: null, encerrado_por: null, motivo_encerramento: null, criado_por: CA, criado_em: agora() }); };
      saude("luna", "alergia", "Dipirona"); saude("mel", "doenca", "Diabetes"); saude("mel", "remedio", "Insulina, duas vezes ao dia"); saude("rex", "cuidado", "Não gosta de outros cães na espera"); saude("fred", "doenca", "Artrose no quadril");
      b.responsaveis.push({ id: id(), empresa: e, paciente: A.luna.id, nome: "Paulo Duarte", whatsapp: null, relacao: "Pai", autoriza: true, removido_em: null, criado_por: BE, criado_em: agora() });

      var marcar = function (quando, p, sv, quem, status, mais) {
        relogio = new Date(Math.min(quando.getTime() - 2 * 864e5, ja.getTime())); var s = b.servicos.filter(function (x) { return x.id === sv; })[0];
        var a = Object.assign({ id: id(), empresa: e, unidade: un, paciente: A[p].id, servico: sv, profissional: quem, inicio: quando.toISOString(), fim: new Date(quando.getTime() + s.duracao_min * MIN).toISOString(), status: "agendado", origem: "care", observacoes: null, encaixe: false, retorno: null, criado_em: agora() }, mais);
        regrasAgendamento(b, a, null); b.agendamentos.push(a); if (status) mudarHorario(b, a, { status: status }); return a;
      };
      var mais = function (d, min) { return new Date(d.getTime() + min * MIN); };
      var abrir = function (a, em, d) {
        relogio = em; var at = Object.assign({ id: id(), empresa: e, unidade: un, paciente: a.paciente, agendamento: a.id, profissional: a.profissional, original: null, tipo: "consulta", realizado_em: agora(), peso_kg: null, temperatura_c: null, anamnese: null, exame_fisico: null, diagnostico: null, conduta: null, retorno_em: null, retorno_motivo: null, assinado_em: null, cancelado_em: null, criado_em: agora() }, d);
        b.atendimentos.push(at); moverFila(b, at, "em_atendimento", ["chegou"]); contaDoAtendimento(b, at); return at;
      };
      // d: campos do prontuário · x: { rx: [receita], vac: [nome, dias até a próxima], ex: [nome, categoria, resultado ou null], paga: [forma, valor], aberta: true }
      var atender = function (quando, p, sv, quem, d, x) {
        x = x || {}; var a = marcar(quando, p, sv, quem, "confirmado"); relogio = mais(quando, -8); mudarHorario(b, a, { status: "chegou" });
        var at = abrir(a, mais(quando, 2), d);
        (x.rx || []).forEach(function (r) { b.prescricoes.push({ id: id(), empresa: e, atendimento: at.id, medicamento: r[0], dose: r[1], via: r[2], frequencia: r[3], duracao: r[4], uso_controlado: false, criado_em: agora() }); });
        if (x.vac) { var v = { id: id(), empresa: e, atendimento: at.id, paciente: at.paciente, vacina: x.vac[0], fabricante: null, lote: "EX-" + (100 + b.vacinas.length), validade_lote: null, aplicada_em: diaDe(quando), proxima_dose: x.vac[1] == null ? null : dd(x.vac[1]), rotina_lembrete: null, rotina_registro: null, criado_em: agora() }; b.vacinas.push(v); itemClinico(b, v, at, true); }
        if (x.ex) { var k = { id: id(), empresa: e, unidade: un, paciente: at.paciente, atendimento: at.id, servico: null, nome: x.ex[0], categoria: x.ex[1], laboratorio: null, status: "solicitado", solicitado_por: quem, solicitado_em: agora(), coletado_em: null, resultado_em: null, resultado: null, valores: null, observacoes: null, criado_em: agora() }; b.exames.push(k); itemClinico(b, k, at, false); if (x.ex[2]) { k.status = "resultado"; k.coletado_em = agora(); k.resultado_em = mais(quando, 1440).toISOString(); k.resultado = x.ex[2]; } }
        relogio = mais(quando, 25); at.assinado_em = agora(); moverFila(b, at, "concluido", ["em_atendimento"]);
        if (at.retorno_em) b.retornos.push({ id: id(), empresa: e, unidade: un, paciente: at.paciente, atendimento: at.id, previsto_em: at.retorno_em, motivo: at.retorno_motivo, agendamento: null, criado_em: agora() });
        var c = contaViva(b, "atendimento", at.id); if (!c || x.aberta) return;
        relogio = mais(quando, 32); c.vencimento = diaDe(quando); c.fechada_em = agora(); c.fechada_por = BE;
        var pg = x.paga || ["pix"], valor = pg[1] || c.subtotal; b.conta_pagamentos.push({ id: id(), empresa: e, conta: c.id, valor: valor, forma: pg[0], parcelas: pg[2] || 1, recebido_em: agora(), estornado_em: null, estornado_por: null, motivo_estorno: null, criado_por: BE }); recalcular(b, c);
      };
      // Meses anteriores
      atender(dias(-88, 10), "bob", S.v10, RA, { tipo: "vacina", peso_kg: 14.2, conduta: "Vacinação de rotina. Sem reação." }, { vac: ["V10", -4], paga: ["dinheiro"] });
      atender(dias(-80, 15), "luna", S.con, CA, { peso_kg: 6.1, temperatura_c: 38.4, anamnese: "Coceira há uma semana, pior à noite.", exame_fisico: "Pele avermelhada na barriga e nas patas.", diagnostico: "Dermatite alérgica", conduta: "Troca do xampu e controle de pulgas." }, { rx: [["Xampu dermatológico", "Uso no banho", "Tópica", "1 vez por semana", "4 semanas"]], paga: ["cartao_credito", null, 2] });
      atender(dias(-60, 11), "fred", S.con, RA, { peso_kg: 13.8, temperatura_c: 38.6, anamnese: "Dificuldade para subir no sofá.", exame_fisico: "Dor ao mexer o quadril direito.", diagnostico: "Artrose no quadril", conduta: "Controle de peso e fisioterapia." }, { paga: ["cartao_debito"] });
      atender(dias(-44, 9, 30), "mel", S.con, CA, { peso_kg: 7.4, temperatura_c: 38.2, anamnese: "Bebendo muita água e emagrecendo.", exame_fisico: "Mucosas normais, leve perda de massa.", diagnostico: "Diabetes", conduta: "Início do tratamento e da dieta. Orientação para aplicar em casa." }, { ex: ["Glicemia", "laboratorial", "Glicemia acima do valor de referência."], paga: ["pix"] });
      // Este mês
      atender(dias(-20, 10), "amora", S.v4, CA, { tipo: "vacina", peso_kg: 3.1, conduta: "Primeira dose. Sem reação." }, { vac: ["V4", 2], paga: ["pix"] });
      atender(dias(-17, 14), "zeca", S.v10, RA, { tipo: "vacina", peso_kg: 5.2, conduta: "Segunda dose. Sem reação." }, { vac: ["V10", 4], paga: ["cartao_debito"] });
      atender(dias(-14, 16), "thor", S.con, RA, { peso_kg: 33.5, temperatura_c: 38.7, anamnese: "Balançando a cabeça e coçando a orelha direita.", exame_fisico: "Orelha direita avermelhada, com secreção.", diagnostico: "Otite externa", conduta: "Limpeza diária. Voltar para reavaliar.", retorno_em: dd(1), retorno_motivo: "Reavaliar a orelha" }, { rx: [["Solução otológica", "4 gotas na orelha direita", "Otológica", "A cada 12 horas", "10 dias"]], paga: ["cartao_credito"] });
      atender(dias(-9, 11), "mel", S.ret, CA, { tipo: "retorno", peso_kg: 7.6, temperatura_c: 38.3, anamnese: "Mais disposta. Aplicações em dia.", exame_fisico: "Sem alterações.", diagnostico: "Diabetes em controle", conduta: "Manter o tratamento.", retorno_em: dd(5), retorno_motivo: "Controle da diabetes" }, { ex: ["Glicemia", "laboratorial", "Glicemia dentro do esperado para o tratamento."], paga: ["pix"] });
      atender(dias(-5, 9), "tom", S.con, RA, { peso_kg: 4.9, temperatura_c: 38.5, anamnese: "Vomitou duas vezes ontem.", exame_fisico: "Barriga sem dor. Hidratado.", diagnostico: "Gastrite leve", conduta: "Dieta leve por três dias." }, { ex: ["Ultrassom abdominal", "imagem", "Sem alterações."], paga: ["cartao_credito", null, 3] });
      atender(dias(-2, 15), "pipoca", S.con, CA, { peso_kg: 1.9, anamnese: "Comendo menos feno.", exame_fisico: "Dentes da frente compridos.", diagnostico: "Dentes crescidos", conduta: "Ajuste feito. Mais feno e menos ração.", retorno_em: dd(12), retorno_motivo: "Conferir os dentes" }, { paga: ["dinheiro"] });
      atender(dias(-1, 10), "nina", S.rai, CA, { tipo: "vacina", peso_kg: 4, conduta: "Vacinação de rotina. Sem reação." }, { vac: ["Antirrábica", 364], paga: ["pix"] });
      // Hoje, em volta da hora em que a pessoa abriu
      var t0 = new Date(ja); t0.setMinutes(t0.getMinutes() < 30 ? 0 : 30, 0, 0); t0 = new Date(Math.max(dias(0, 4).getTime(), Math.min(t0.getTime(), dias(0, 20).getTime())));
      atender(mais(t0, -180), "bob", S.rai, CA, { tipo: "vacina", peso_kg: 14.6, conduta: "Vacinação de rotina. Sem reação." }, { vac: ["Antirrábica", 365], paga: ["pix"] });
      atender(mais(t0, -150), "rex", S.con, CA, { peso_kg: 36.4, temperatura_c: 38.8, anamnese: "Mancando da pata de trás desde domingo.", exame_fisico: "Pequeno corte entre os dedos.", diagnostico: "Corte na pata", conduta: "Limpeza e curativo. Evitar passeio por cinco dias." }, { ex: ["Hemograma completo", "laboratorial", null], paga: ["cartao_debito", 100] });
      atender(mais(t0, -90), "fred", S.con, CA, { peso_kg: 13.5, temperatura_c: 38.5, anamnese: "Caminhando melhor depois da fisioterapia.", exame_fisico: "Menos dor no quadril.", diagnostico: "Artrose em acompanhamento", conduta: "Manter a fisioterapia.", retorno_em: dd(60), retorno_motivo: "Acompanhar a artrose" }, { aberta: true });
      marcar(mais(t0, -60), "tom", S.ret, RA, "faltou");
      var at = marcar(mais(t0, -30), "thor", S.ret, RA, "confirmado", { retorno: b.retornos[0].id }); retornoDaAgenda(b, at, null); relogio = mais(ja, -38); mudarHorario(b, at, { status: "chegou" });
      abrir(at, mais(ja, -15), { tipo: "retorno", peso_kg: 33.8, temperatura_c: 38.5, anamnese: "Parou de coçar. Terminou as gotas ontem." });
      at = marcar(t0, "luna", S.con, CA, "confirmado"); relogio = mais(ja, -22); mudarHorario(b, at, { status: "chegou" });
      at = marcar(new Date(Math.max(hoje0, mais(ja, -9))), "kiwi", S.con, null, null, { encaixe: true, observacoes: "Parou de cantar e está quieto" }); relogio = mais(ja, -9); mudarHorario(b, at, { status: "chegou", prioridade: 1 });
      marcar(mais(t0, 60), "zeca", S.cur, RA, "confirmado"); marcar(mais(t0, 90), "amora", S.con, CA, "confirmado"); marcar(mais(t0, 120), "bela", S.con, RA); marcar(mais(t0, 180), "mia", S.v4, CA);
      // Próximos dias, sem domingo
      var prox = [[9, 0, "nina", S.con, CA, "confirmado"], [10, 0, "bob", S.con, RA], [14, 30, "mia", S.con, CA], [9, 30, "rex", S.cur, CA, "confirmado"], [11, 0, "tom", S.ret, RA], [15, 0, "luna", S.ret, CA], [9, 0, "bela", S.v10, RA], [10, 30, "kiwi", S.ret, CA], [16, 0, "fred", S.cur, RA]], n = 0;
      for (var i = 1; i < 6 && n < prox.length; i++) if (dias(i).getDay()) for (var j = 0; j < 3 && n < prox.length; j++, n++) marcar(dias(i, prox[n][0], prox[n][1]), prox[n][2], prox[n][3], prox[n][4], prox[n][5]);
      // Financeiro
      relogio = dias(-6); var lanc = function (desc, valor, cat, pago, venc) { b.lancamentos.push({ id: id(), empresa: e, unidade: un, tipo: "despesa", descricao: desc, valor: valor, categoria: cat, vencimento: venc == null ? null : dd(venc), pago_em: pago == null ? null : dd(pago), forma: pago == null ? null : "pix", cancelado_em: null, motivo_cancelamento: null, criado_por: CA, criado_em: agora() }); };
      lanc("Compra de vacinas", 380, "fornecedores", -6); lanc("Material de limpeza", 64.9, "materiais", 0); lanc("Internet", 119.9, "consumo", null, -1); lanc("Conta de luz", 286.4, "consumo", null, 4); lanc("Aluguel", 2400, "aluguel", null, 9);
      // Histórico de atividades
      [[-1, BE, "clientes", T.tati.id, "INSERT", "Tatiane Rocha"], [-1, BE, "pacientes", A.bela.id, "INSERT", "Bela"], [0, BE, "agendamentos", at.id, "INSERT", "Kiwi"]].forEach(function (h) {
        relogio = h[0] ? dias(h[0], 16) : mais(ja, -9); anotar(b, e, h[2], h[3], h[4], h[5]); var u = b.auditoria[b.auditoria.length - 1]; u.usuario = h[1]; u.quem = um(b.equipe.map(function (q) { return { id: q.usuario, nome: q.nome }; }), h[1]).nome;
      });
      relogio = null; semearEstoque(b); b.exemplo = { dia: hojeDia(), ultima: b.auditoria.length }; return b;
    }

    return Object.assign(CONTA, {
      demo: true,
      sessao: function () { var e = copia(EU); e.meta = {}; return espera(e); },
      // Na demonstração, ?aceite=1 mostra a tela de aceite (como quem entrou pelo Google)
      // Na demonstração: b.semEmail mostra a tela de confirmar e-mail; o código é 123456
      registrarAcesso: function () { return Promise.resolve(); },
      minhaConta: function () { var b = ler(); return espera({ ativa: !b.semAceite, comunidade: !b.semAceite && !b.soCare, verificado: !b.semEmail }); },
      enviarCodigo: function () { return espera(); },
      confirmarCodigo: function (email, codigo) {
        if (codigo !== "123456") return falha(Object.assign(new Error("Token has expired or is invalid"), { code: "otp_expired" }));
        var b = ler(); b.semEmail = false; gravar(b); return espera(true);
      },
      marcarSeVeioPorEmail: function () { return espera(false); },
      aceitarTermos: function (versao, comunidade) { var b = ler(); b.semAceite = false; b.soCare = !comunidade; gravar(b); return espera({ ativa: true, comunidade: !!comunidade }); },
      aoSair: function () {},
      sair: function () { localStorage.removeItem(CHAVE); sessionStorage.removeItem("care-demo"); sessionStorage.removeItem("care-demo-vazio"); return espera(); },
      assinatura: function (empresa) { return espera(situacao(ler(), empresa)); },
      escolherPlano: function (empresa, plano) {
        try {
          var b = ler(); exigir(b, empresa, ["dono"]);
          b.planos = b.planos || {}; b.planos[empresa] = plano;
          anotar(b, empresa, "assinaturas", empresa, "UPDATE", "Plano escolhido: " + { start: "Start", pro: "Pro", business: "Business" }[plano]);
          gravar(b); return espera(situacao(b, empresa));
        } catch (x) { return falha(x); }
      },
      pagamento: function (empresa, acao, extra) {
        try {
          var b = ler(), h = new Date(), dia = function (n) { var d = new Date(h.getFullYear(), h.getMonth(), h.getDate() + n); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
          exigir(b, empresa, ["dono"]);
          b.pagamentos = b.pagamentos || {}; b.pagos = b.pagos || {};
          var p = b.pagamentos[empresa] = b.pagamentos[empresa] || { mensalidades: [] }, s = situacao(b, empresa);
          if (acao === "assinar") {
            var pl = s.planos.filter(function (x) { return x.id === extra.plano; })[0];
            b.planos = b.planos || {}; b.planos[empresa] = pl.id;
            p.aguardando = { forma: extra.forma, plano: pl.id, valor: pl.preco, inicio: dia(13), expira_em: new Date(+h + 36e5).toISOString(), link: extra.forma === "cartao" ? "#plano" : null,
              copia_cola: extra.forma === "pix" ? "00020126580014br.gov.bcb.pix-demonstracao-nao-pague" : null, imagem: null };
          } else if (acao === "simular" && p.aguardando) {
            var a = p.aguardando; p.aguardando = null;
            p.contrato = { forma: a.forma, plano: a.plano, valor: a.valor, debito: "ativo", situacao: "ativo", inicio: a.inicio };
            p.mensalidades.unshift({ valor: a.valor, vencimento: dia(0), situacao: "paga", pago_em: dia(0), cobre_de: dia(13), cobre_ate: dia(43), link: null });
            b.pagos[empresa] = { ate: dia(43), plano: a.plano };
          } else if (acao === "desistir") p.aguardando = null;
          else if (acao === "cancelar") { p.contrato = null; p.aguardando = null; }
          gravar(b); return espera(situacao(b, empresa));
        } catch (x) { return falha(x); }
      },
      empresas: function () {
        var b = ler();
        return espera(copia(b.empresas.filter(function (e) { return papelDe(b, e.id); }).sort(function (x, y) { return x.nome.localeCompare(y.nome); })));
      },
      criarEmpresa: function (d) {
        try { validarEmpresa(d); var b = ler(); var e = novaEmpresa(b, d, "dono"); gravar(b); return espera(copia(e)); } catch (x) { return falha(x); }
      },
      editarEmpresa: function (eid, d) {
        try {
          var b = ler(); exigir(b, eid, ["dono", "admin"]); 
          var e = b.empresas.filter(function (x) { return x.id === eid; })[0]; validarEmpresa(Object.assign({}, e, d));
          ["nome", "tipo", "cnpj", "cpf", "whatsapp", "email", "cidade", "estado"].forEach(function (k) { if (k in d) e[k] = d[k]; });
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
          var p = { id: id(), empresa: empresa, cliente: d.cliente, pet: null, nome: d.nome, especie: d.especie, raca: d.raca || null, sexo: d.sexo || null, nascimento: d.nascimento || null, idade_tutor: null, castrado: d.castrado == null ? null : d.castrado, microchip: d.microchip || null, tipo_sanguineo: d.tipo_sanguineo || null, pelagem: d.pelagem || null, obito_em: null, observacoes: d.observacoes || null, criado_em: agora() };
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
            inicio: d.inicio, fim: d.fim, status: "agendado", origem: "care", observacoes: d.observacoes || null, encaixe: false, retorno: d.retorno || null, criado_em: agora() };
          regrasAgendamento(b, a, null); retornoDaAgenda(b, a, null); b.agendamentos.push(a); gravar(b); return espera(comJuncao(b, a));
        } catch (x) { return falha(x); }
      },
      exportar: function (empresa, tipo) {
        try {
          var b = ler(); base(b);
          if (!PERM.acao(membro(b, empresa), "exportar")) throw erro("Você não tem permissão para exportar os dados.");
          anotar(b, empresa, "empresas", empresa, "EXPORTACAO", tipo); gravar(b);
          if (!PERM.nivel(membro(b, empresa), "clinico")) { b.atendimentos = []; b.exames = []; b.saude = b.saude.filter(function (x) { return x.tipo === "alergia" || x.tipo === "cuidado"; }); }   // o banco também não entrega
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
            exames: copia(da(b.exames).sort(porData("solicitado_em"))), saude: copia(da(b.saude)), responsaveis: copia(da(b.responsaveis)),
            vacinasTrazidas: PERM.nivel(membro(b, empresa), "clinico") ? copia(da(b.vacinas).filter(function (x) { return !x.atendimento; })) : [],
            anteriores: PERM.nivel(membro(b, empresa), "clinico") ? copia(da(b.consultas).sort(porData("data"))) : [] });
        } catch (x) { return falha(x); }
      },
      examesLista: function (empresa, quais) {
        return ver(function (b) {
          exigirNivel(b, empresa, "clinico", 1);
          return b.exames.filter(function (e) { return e.empresa === empresa && (quais === "abertos" ? ["solicitado", "coletado", "em_analise"].indexOf(e.status) > -1 : e.status === "resultado" && new Date(e.resultado_em) > new Date(Date.now() - 30 * 864e5)); })
            .map(function (e) { var c = copia(e), p = comTutor(b, um(b.pacientes, e.paciente)); c.pacientes = { id: p.id, nome: p.nome, clientes: { nome: p.clientes.nome } }; return c; });
        });
      },
      atendimentosAbertos: function (empresa, unidade) {
        return ver(function (b) {
          exigirNivel(b, empresa, "clinico", 1);
          return b.atendimentos.filter(function (a) { return a.empresa === empresa && a.unidade === unidade && !a.assinado_em && !a.cancelado_em; })
            .map(function (a) { var c = copia(a), p = pacienteDe(b, a); c.pacientes = { id: p.id, nome: p.nome, especie: p.especie, clientes: { nome: p.clientes.nome } }; return c; });
        });
      },
      resumo: function (empresa) {
        return ver(function (b) {
          if (!membro(b, empresa)) throw erro("Sem permissão.");
          var r = { servicos: b.servicos.filter(function (s) { return s.empresa === empresa && s.ativo; }).length }, mes = hojeDia().slice(0, 7);
          if (!nivelDe(b, empresa, "cadastros")) return r;
          var c = b.clientes.filter(function (x) { return x.empresa === empresa; });
          r.clientes = c.length; r.novos = c.filter(function (x) { return !x.importacao && diaDe(x.criado_em).slice(0, 7) === mes; }).length; r.sem_whatsapp = c.filter(function (x) { return !x.whatsapp; }).length;
          r.pacientes = b.pacientes.filter(function (p) { return p.empresa === empresa && !p.obito_em; }).length;
          return r;
        });
      },
      // Mesmas regras de care.buscar (sql/008_busca_inicio.sql)
      buscar: function (empresa, texto) {
        return ver(function (b) {
          exigirNivel(b, empresa, "cadastros", 1);
          var q = simples(texto), w = q.split(" "), r = { pacientes: [], clientes: [], horarios: [], atendimentos: [], contas: [] }, n = texto.replace(/\D/g, ""), h = hojeDia();
          if (q.length < 2) return r;
          var m = texto.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/), dd = m && [m[3] || h.slice(0, 4), ("0" + m[2]).slice(-2), ("0" + m[1]).slice(-2)].join("-");
          if (m || /[a-z]/.test(q) || n.length < 4) n = null;
          var tem = function (l) { var s = simples(l.filter(Boolean).join(" ")); return w.every(function (x) { return s.indexOf(x) > -1; }); }, num = function (v) { return !!n && String(v || "").indexOf(n) > -1; };
          var dela = function (x) { return x.empresa === empresa; }, pac = function (x) { return x && b.pacientes.filter(function (p) { return p.id === x; })[0] || {}; }, cli = function (x) { return b.clientes.filter(function (c) { return c.id === x; })[0] || {}; };
          var ordem = function (x, y) { return (simples(x.nome).indexOf(q) !== 0) - (simples(y.nome).indexOf(q) !== 0) || x.nome.localeCompare(y.nome); };
          r.pacientes = b.pacientes.filter(function (p) { return dela(p) && (tem([p.nome, p.raca, cli(p.cliente).nome].concat(b.responsaveis.filter(function (s) { return s.paciente === p.id && !s.removido_em; }).map(function (s) { return s.nome; }))) || num(p.microchip)); })
            .sort(function (x, y) { return !!x.obito_em - !!y.obito_em || ordem(x, y); }).slice(0, 8).map(function (p) { return { id: p.id, nome: p.nome, especie: p.especie, raca: p.raca, obito_em: p.obito_em, tutor: cli(p.cliente).nome }; });
          r.clientes = b.clientes.filter(function (c) { return dela(c) && (tem([c.nome, c.email]) || num(c.whatsapp) || num(c.cpf)); }).sort(ordem).slice(0, 8)
            .map(function (c) { return { id: c.id, nome: c.nome, whatsapp: c.whatsapp, animais: b.pacientes.filter(function (p) { return p.cliente === c.id && !p.obito_em; }).map(function (p) { return p.nome; }).sort().join(", ") }; });
          if (nivelDe(b, empresa, "agenda")) r.horarios = b.agendamentos.filter(function (a) { var p = pac(a.paciente); return dela(a) && (dd ? diaDe(a.inicio) === dd : (a.status === "agendado" || a.status === "confirmado") && diaDe(a.inicio) >= h && tem([p.nome, cli(p.cliente).nome, (b.servicos.filter(function (s) { return s.id === a.servico; })[0] || {}).nome])); })
            .sort(function (x, y) { return x.inicio.localeCompare(y.inicio); }).slice(0, 6).map(function (a) { var p = pac(a.paciente); return { id: a.id, inicio: a.inicio, status: a.status, unidade: a.unidade, paciente: p.nome, tutor: cli(p.cliente).nome, servico: (b.servicos.filter(function (s) { return s.id === a.servico; })[0] || {}).nome }; });
          if (nivelDe(b, empresa, "clinico")) r.atendimentos = b.atendimentos.filter(function (a) { var p = pac(a.paciente), do_ = function (l, k) { return l.filter(function (x) { return x.atendimento === a.id && x.status !== "cancelado"; }).map(function (x) { return x[k]; }); };
            return dela(a) && (dd ? diaDe(a.realizado_em) === dd : tem([p.nome, cli(p.cliente).nome, a.diagnostico].concat(do_(b.prescricoes, "medicamento"), do_(b.exames, "nome")))); })
            .sort(function (x, y) { return y.realizado_em.localeCompare(x.realizado_em); }).slice(0, 6).map(function (a) { var p = pac(a.paciente); return { id: a.id, realizado_em: a.realizado_em, tipo: a.tipo, diagnostico: a.diagnostico, assinado_em: a.assinado_em, cancelado_em: a.cancelado_em, paciente: p.nome, tutor: cli(p.cliente).nome }; });
          if (veContas(b, empresa)) r.contas = b.cobrancas.filter(function (c) { return dela(c) && c.status !== "cancelada" && (dd ? diaDe(c.criado_em) === dd : tem([pac(c.paciente).nome, cli(c.cliente).nome])); })
            .sort(function (x, y) { return (x.status === "paga") - (y.status === "paga") || y.criado_em.localeCompare(x.criado_em); }).slice(0, 5).map(function (c) { return { id: c.id, status: c.status, total: c.total, pago: c.pago, criado_em: c.criado_em, paciente: pac(c.paciente).nome, tutor: cli(c.cliente).nome }; });
          return r;
        });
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
          regrasAgendamento(b, novo, null); b.agendamentos.push(novo); contaDaAgenda(b, novo, null); gravar(b); return espera(novo.id);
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
            atendimentos: b.atendimentos.filter(function (a) { return a.paciente === pid; }).sort(desc("realizado_em")).map(function (a) { var c = copia(a); c.prescricoes = b.prescricoes.filter(function (x) { return x.atendimento === a.id; }); return c; }),
            vacinas: b.vacinas.filter(function (v) { return v.paciente === pid; }).sort(desc("aplicada_em")),
            exames: b.exames.filter(function (x) { return x.paciente === pid; }).sort(desc("solicitado_em")),
            anteriores: b.consultas.filter(function (x) { return x.paciente === pid; }).sort(desc("data"))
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
            tipo: d.tipo || "consulta", realizado_em: agora(), peso_kg: null, temperatura_c: null, anamnese: d.anamnese || null, exame_fisico: null, diagnostico: null, conduta: null, retorno_em: null, retorno_motivo: null,
            assinado_em: null, cancelado_em: null, criado_em: agora() };
          b.atendimentos.push(a); moverFila(b, a, "em_atendimento", ["agendado", "confirmado", "chegou"]); if (a.tipo !== "adendo") contaDoAtendimento(b, a); gravar(b); return espera(copia(a));
        } catch (x) { return falha(x); }
      },
      editarAtendimento: function (aid, d) {
        try {
          var b = ler(); base(b); var a = um(b.atendimentos, aid); exigirNivel(b, a.empresa, "clinico", 2); atendimentoAberto(b, aid, a.empresa);
          ["paciente", "empresa", "original", "assinado_em", "profissional"].forEach(function (k) { delete d[k]; }); conferirRetorno(a, d);
          Object.keys(d).forEach(function (k) { a[k] = d[k]; }); gravar(b); return espera(copia(a));
        } catch (x) { return falha(x); }
      },
      assinarAtendimento: function (aid) {
        try {
          var b = ler(); base(b); var a = um(b.atendimentos, aid); exigirNivel(b, a.empresa, "clinico", 2); atendimentoAberto(b, aid, a.empresa);
          if (!PERM.acao(membro(b, a.empresa), "assinar")) throw erro("Você não tem permissão para assinar atendimentos.");
          a.assinado_em = agora(); a.profissional = EU.id;
          if (a.retorno_em) b.retornos.push({ id: id(), empresa: a.empresa, unidade: a.unidade, paciente: a.paciente, atendimento: a.id, previsto_em: a.retorno_em, motivo: a.retorno_motivo || null, agendamento: null, criado_em: agora() });
          moverFila(b, a, "concluido", ["agendado", "confirmado", "chegou", "em_atendimento"]); gravar(b); return espera(copia(a));
        } catch (x) { return falha(x); }
      },
      cancelarAtendimento: function (aid) {
        try {
          var b = ler(); base(b); var a = um(b.atendimentos, aid); exigirNivel(b, a.empresa, "clinico", 2); atendimentoAberto(b, aid, a.empresa);
          a.cancelado_em = agora(); moverFila(b, a, "chegou", ["em_atendimento"]);
          devolverEstoque(b, function (m) { return m.atendimento === a.id && !m.item; }, "Atendimento cancelado");
          var ct = contaViva(b, "atendimento", a.id);
          if (ct && a.agendamento) ct.atendimento = null;
          else if (ct && ct.status === "aberta" && !ct.pago && !ativosDa(b, ct).length) { ct.status = "cancelada"; ct.cancelada_em = agora(); ct.motivo_cancelamento = "Atendimento cancelado"; }
          gravar(b); return espera(copia(a));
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
          if (d.produto) {
            var p = prodAtivo(b, d.produto, empresa), l = lotesDe(b, p.id, a.unidade).filter(function (y) { return !x.lote || y.lote === x.lote; })[0];
            x.produto = p.id; if (l) { x.lote = x.lote || l.lote; x.validade_lote = l.validade; }
            baixarEstoque(b, p, a.unidade, 1, "uso_clinico", { atendimento: a.id, vacina: x.id }, x.lote, x.validade_lote);
          }
          b.vacinas.push(x); itemClinico(b, x, a, true); gravar(b); return espera(copia(x));
        } catch (x2) { return falha(x2); }
      },
      pedirExame: function (empresa, d) {
        try {
          var b = ler(); base(b); exigirNivel(b, empresa, "clinico", 2);
          if (d.atendimento) { var a = atendimentoAberto(b, d.atendimento, empresa); if (a.paciente !== d.paciente) throw erro("O paciente não confere com o atendimento."); }
          if (!d.nome || d.nome.trim().length < 2) throw erro("Preencha o nome do exame.", "23514");
          var x = { id: id(), empresa: empresa, unidade: d.unidade, paciente: d.paciente, atendimento: d.atendimento || null, servico: null, nome: d.nome, categoria: d.categoria || "laboratorial",
            laboratorio: d.laboratorio || null, status: "solicitado", solicitado_por: EU.id, solicitado_em: agora(), coletado_em: null, resultado_em: null, resultado: null, valores: null, observacoes: d.observacoes || null, criado_em: agora() };
          b.exames.push(x); if (a) itemClinico(b, x, a, false); gravar(b); return espera(copia(x));
        } catch (x2) { return falha(x2); }
      },
      editarExame: function (eid, d) {
        try {
          var b = ler(); base(b); var x = um(b.exames, eid); exigirNivel(b, x.empresa, "clinico", 2);
          if (x.status === "resultado" || x.status === "cancelado") throw erro("Exame com resultado ou cancelado não pode ser alterado. Peça um novo exame.");
          if (d.status === "resultado" && !d.resultado_em) throw erro("Informe a data do resultado.", "23514");
          Object.keys(d).forEach(function (k) { x[k] = d[k]; });
          if (d.status === "cancelado") b.conta_itens.forEach(function (i) {
            var c = i.exame === eid && !i.retirado_em && um(b.cobrancas, i.conta); if (!c || c.status !== "aberta") return;
            i.retirado_em = agora(); i.retirado_por = EU.id; i.motivo_retirada = "Exame cancelado"; recalcular(b, c);
          });
          gravar(b); return espera(copia(x));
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
    });
  }

  window.CareDados = DEMO ? demo() : real();
})();
