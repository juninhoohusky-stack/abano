// Abanô Care — care-pagamento: conversa com o Asaas (Pix Automático e cartão).
// Publicar no Supabase com o nome care-pagamento e "Verify JWT" DESLIGADO: ela confere sozinha quem chama.
// Segredos: ASAAS_CHAVE_TESTE (conta de testes) e, quando for cobrar de verdade, ASAAS_CHAVE.
// Quem decide o modo (teste ou real), as regras e os prazos é o banco: sql/015_pagamento.sql do Abanô Care.
// O cartão é digitado só na página do Asaas. Ele nunca passa por aqui.

const BASE = Deno.env.get("SUPABASE_URL")!;
const SERVICO = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANONIMA = Deno.env.get("SUPABASE_ANON_KEY") || "";
const PAINEL = "https://abano.com.br/care/painel/";
const ORIGENS = ["https://abano.com.br", "https://www.abano.com.br", "http://localhost:8790"];
const AVISAR = "contato@abano.com.br";
const AMBIENTE: Record<string, { api: string; chave: string; prefixo: string }> = {
  teste: { api: "https://api-sandbox.asaas.com/v3", chave: "ASAAS_CHAVE_TESTE", prefixo: "$aact_hmlg_" },
  real: { api: "https://api.asaas.com/v3", chave: "ASAAS_CHAVE", prefixo: "$aact_prod_" },
};
const PIX_MINUTOS = 60, CARTAO_MINUTOS = 60;
const EVENTOS = [
  "PAYMENT_CREATED", "PAYMENT_UPDATED", "PAYMENT_CONFIRMED", "PAYMENT_RECEIVED", "PAYMENT_OVERDUE", "PAYMENT_DELETED", "PAYMENT_RESTORED",
  "PAYMENT_REFUNDED", "PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_CHARGEBACK_DISPUTE", "PAYMENT_AWAITING_CHARGEBACK_REVERSAL",
  "CHECKOUT_PAID", "CHECKOUT_CANCELED", "CHECKOUT_EXPIRED",
  "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_ACTIVATED", "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_CANCELLED",
  "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_EXPIRED", "PIX_AUTOMATIC_RECURRING_AUTHORIZATION_REFUSED",
];

// deno-lint-ignore no-explicit-any
type Dados = Record<string, any>;
class Aviso extends Error {}                         // mensagem que pode aparecer na tela
class ErroAsaas extends Error {
  status: number;
  constructor(status: number, msg: string) { super(msg); this.status = status; }
}

async function banco(funcao: string, args: Dados, usuario?: string): Promise<any> {
  const r = await fetch(`${BASE}/rest/v1/rpc/${funcao}`, {
    method: "POST",
    headers: {
      apikey: usuario ? ANONIMA : SERVICO, Authorization: usuario || `Bearer ${SERVICO}`,
      "Content-Type": "application/json", "Content-Profile": "care", "Accept-Profile": "care",
    },
    body: JSON.stringify(args),
  });
  const texto = await r.text();
  if (r.ok) return texto ? JSON.parse(texto) : null;
  let e: Dados = {};
  try { e = JSON.parse(texto); } catch { /* resposta sem JSON */ }
  if (e.code === "P0001") throw new Aviso(e.message);
  if (usuario && (r.status === 401 || r.status === 403)) throw new Aviso("Sua sessão expirou. Saia e entre de novo.");
  throw new Error(`banco ${funcao}: ${r.status} ${texto.slice(0, 300)}`);
}

async function asaas(modo: string, metodo: string, caminho: string, corpo?: Dados): Promise<any> {
  const amb = AMBIENTE[modo];
  const chave = (Deno.env.get(amb.chave) || "").trim();
  if (!chave) throw new Aviso(`Falta guardar a chave ${amb.chave} nos segredos do Supabase.`);
  if (!chave.startsWith(amb.prefixo)) throw new Aviso(`A chave guardada em ${amb.chave} não é do ambiente de ${modo === "teste" ? "testes" : "cobrança real"} do Asaas.`);
  const r = await fetch(amb.api + caminho, {
    method: metodo, headers: { access_token: chave, "Content-Type": "application/json", "User-Agent": "AbanoCare" },
    body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(50000),
  });
  const texto = await r.text();
  let j: Dados = {};
  try { j = texto ? JSON.parse(texto) : {}; } catch { /* resposta sem JSON */ }
  if (!r.ok) throw new ErroAsaas(r.status, (j.errors || []).map((x: Dados) => x.description).join(" ") || `erro ${r.status}`);
  return j;
}
// Cancelar o que já não existe não é erro. Se o Asaas recusar e aquilo ainda estiver valendo, é: tenta de novo depois
async function cancelar(modo: string, metodo: string, caminho: string) {
  try { await asaas(modo, metodo, caminho); } catch (e) {
    if (!(e instanceof ErroAsaas) || (e.status !== 404 && e.status !== 400)) throw e;
    if (e.status === 404 || caminho.endsWith("/cancel")) return;
    const x = await asaas(modo, "GET", caminho).catch((y) => { if (y instanceof ErroAsaas && y.status === 404) return null; throw y; });
    if (x && !x.deleted && ["ACTIVE", "CREATED"].includes(x.status)) throw e;
  }
}

// O endereço por onde o Asaas avisa os pagamentos é criado sozinho, uma vez por modo
async function garantirAviso(modo: string) {
  let c = await banco("pagamento_aviso_config", { p_modo: modo });
  if (c?.asaas) return;
  if (!c) {
    const b = crypto.getRandomValues(new Uint8Array(32));
    c = await banco("pagamento_aviso_config", { p_modo: modo, p_token: [...b].map((x) => x.toString(16).padStart(2, "0")).join("") });
  }
  const url = `${BASE}/functions/v1/care-pagamento`;
  const dados = { name: "Abanô Care", url, email: AVISAR, enabled: true, interrupted: false, apiVersion: 3, authToken: c.token, sendType: "NON_SEQUENTIALLY", events: EVENTOS };
  const ja = (await asaas(modo, "GET", "/webhooks?limit=100")).data?.find((w: Dados) => w.url === url);
  const w = ja ? await asaas(modo, "PUT", `/webhooks/${ja.id}`, dados) : await asaas(modo, "POST", "/webhooks", dados);
  await banco("pagamento_aviso_config", { p_modo: modo, p_asaas: w.id });
}

async function cliente(p: Dados, empresa: string): Promise<string> {
  if (p.cliente) return p.cliente;
  if (!p.documento) throw new Aviso("Falta o CNPJ ou CPF de quem paga. Preencha e tente de novo.");
  const achado = (await asaas(p.modo, "GET", `/customers?externalReference=${empresa}&limit=1`)).data?.[0];
  const c = achado || await asaas(p.modo, "POST", "/customers", {
    name: p.nome, cpfCnpj: p.documento, email: p.email || undefined, externalReference: empresa, notificationDisabled: true,
  });
  await banco("pagamento_cliente", { p_contrato: p.contrato, p_asaas: c.id });
  return c.id;
}

async function garantirChavePixTeste() {     // a conta de testes nasce sem chave Pix, e sem ela não há QR Code
  const l = await asaas("teste", "GET", "/pix/addressKeys?status=ACTIVE&limit=1");
  if (!l.data?.length) await asaas("teste", "POST", "/pix/addressKeys", { type: "EVP" });
}

async function assinar(usuario: string, d: Dados) {
  const p = await banco("pagamento_preparar", { p_empresa: d.empresa, p_plano: d.plano, p_forma: d.forma }, usuario);
  const valor = Number(p.valor), descricao = `Abanô Care, plano ${p.plano}`;
  try {
    await garantirAviso(p.modo);
    if (p.trocar) {
      await asaas(p.modo, "PUT", `/subscriptions/${p.trocar}`, { value: valor, description: descricao, updatePendingPayments: true });
      await banco("pagamento_salvar", { p_contrato: p.contrato, p_dados: { trocado: p.trocar } });
      return;
    }
    if (d.forma === "pix") {
      const cli = await cliente(p, d.empresa);
      if (p.modo === "teste") await garantirChavePixTeste();
      const a = await asaas(p.modo, "POST", "/pix/automatic/authorizations", {
        frequency: "MONTHLY", contractId: p.contrato.replaceAll("-", ""), startDate: p.proximo, customerId: cli, value: valor, description: descricao,
        paymentCreationMode: "SUBSCRIPTION", retryPolicy: "ALLOW_THREE_IN_SEVEN_DAYS",
        immediateQrCode: { expirationSeconds: PIX_MINUTOS * 60, originalValue: valor, description: descricao },
      });
      await banco("pagamento_salvar", { p_contrato: p.contrato, p_dados: { autorizacao: a.id, assinatura: a.subscriptionId || null, copia_cola: a.payload, imagem: a.encodedImage, minutos: PIX_MINUTOS } });
    } else {
      const volta = (x: string) => `${PAINEL}?pagamento=${x}#plano`;
      const pedido = {
        billingTypes: ["CREDIT_CARD"], chargeTypes: ["RECURRENT"], minutesToExpire: CARTAO_MINUTOS, externalReference: p.contrato,
        callback: { successUrl: volta("ok"), cancelUrl: volta("voltou"), expiredUrl: volta("voltou") },
        items: [{ name: `Plano ${p.plano}`, description: "Abanô Care, mensalidade", quantity: 1, value: valor }],
        subscription: { cycle: "MONTHLY", nextDueDate: p.inicio },
      };
      // Leva nome, documento e e-mail já preenchidos. Se o Asaas exigir o endereço junto, abre a página em branco: a pessoa completa lá
      const conhecidos = { name: p.nome, cpfCnpj: p.documento || undefined, email: p.email || undefined, phone: p.whatsapp || undefined };
      const k = await asaas(p.modo, "POST", "/checkouts", { ...pedido, customerData: conhecidos }).catch((e) => {
        if (!(e instanceof ErroAsaas) || e.status !== 400) throw e;
        console.warn("cartão sem dados preenchidos:", e.message);
        return asaas(p.modo, "POST", "/checkouts", pedido);
      });
      const pagina = p.modo === "teste" ? "https://sandbox.asaas.com" : "https://asaas.com";
      await banco("pagamento_salvar", { p_contrato: p.contrato, p_dados: { checkout: k.id, link: k.link || `${pagina}/checkoutSession/show?id=${k.id}`, minutos: CARTAO_MINUTOS } });
    }
  } catch (e) {
    await banco("pagamento_encerrado", { p_contrato: p.contrato }).catch((x) => console.error(x));
    if (e instanceof ErroAsaas) {
      console.error("assinar", e.status, e.message);
      throw new Aviso(p.modo === "teste" || e.status === 400 ? `O Asaas não aceitou: ${e.message}` : "O pagamento está fora do ar agora. Nada foi cobrado. Tente de novo em instantes.");
    }
    throw e;
  } finally {
    await cancelarPendentes(d.empresa, p.modo).catch((x) => console.error("pendentes", x));
  }
}

async function cancelarPendentes(empresa: string, modo: string, tudo = false, quem: string | null = null) {
  const lista: Dados[] = await banco("pagamento_encerrar", { p_empresa: empresa, p_modo: modo, p_tudo: tudo, p_quem: quem });
  if (!lista.length) return;
  for (const c of lista) {
    let ass = c.assinatura;
    if (!ass && c.checkout) ass = (await cobrancas(modo, "checkoutSession", c.checkout)).find((p) => p.subscription)?.subscription;   // cartão: a assinatura nasce depois, no Asaas
    if (c.autorizacao) await cancelar(modo, "DELETE", `/pix/automatic/authorizations/${c.autorizacao}`);
    if (ass && !ass.startsWith("simulada_")) await cancelar(modo, "DELETE", `/subscriptions/${ass}`);
    else if (c.checkout) await cancelar(modo, "POST", `/checkouts/${c.checkout}/cancel`);
    await banco("pagamento_encerrado", { p_contrato: c.id });
  }
}

async function cobrancas(modo: string, filtro: string, valor: string): Promise<Dados[]> {
  return ((await asaas(modo, "GET", `/payments?${filtro}=${encodeURIComponent(valor)}&limit=20`)).data || []).reverse();
}

async function aplicarCobranca(modo: string, p: Dados): Promise<string | null> {
  // Cobrança nascida da página do cartão: prova que o cartão foi aceito, mesmo que o outro aviso se perca
  if (p.checkoutSession && p.subscription && !p.deleted) await banco("pagamento_checkout", { p_modo: modo, p_id: p.checkoutSession, p_status: "PAID" });
  // Cliente criado pela página do cartão: desliga os avisos pagos do Asaas
  if (p.checkoutSession && p.status === "PENDING" && p.customer) await asaas(modo, "PUT", `/customers/${p.customer}`, { notificationDisabled: true }).catch((e) => console.warn("avisos", e));
  return await banco("pagamento_registrar", { p_modo: modo, p });
}
async function aplicarAutorizacao(modo: string, id: string): Promise<string | null> {
  const a = await asaas(modo, "GET", `/pix/automatic/authorizations/${id}`);
  return await banco("pagamento_autorizacao", { p_modo: modo, p_id: id, p_status: a.status, p_assinatura: a.subscriptionId || null });
}

// Pergunta ao Asaas como estão os pagamentos desta empresa, caso algum aviso não tenha chegado
async function conferir(empresa: string, modo: string) {
  const { cliente: cli, contratos } = await banco("pagamento_conferir", { p_empresa: empresa, p_modo: modo });
  const aplicar = async (filtro: string, valor: string) => { for (const p of await cobrancas(modo, filtro, valor)) await aplicarCobranca(modo, p); };
  if (cli) await aplicar("customer", cli);
  for (const c of contratos) {
    if (c.autorizacao) await aplicarAutorizacao(modo, c.autorizacao);
    if (c.checkout) await aplicar("checkoutSession", c.checkout);       // o cliente do cartão é outro no Asaas
    else if (c.assinatura && !c.autorizacao && !c.assinatura.startsWith("simulada_")) await aplicar("subscription", c.assinatura);
  }
  await cancelarPendentes(empresa, modo);
}

// Aviso do Asaas: não acredita no conteúdo, busca de novo pela chave
async function receberAviso(modo: string, corpo: Dados) {
  const ev = String(corpo.event || "");
  let empresa: string | null = null;
  try {
    if (ev.startsWith("PAYMENT_") && corpo.payment?.id) empresa = await aplicarCobranca(modo, await asaas(modo, "GET", `/payments/${encodeURIComponent(corpo.payment.id)}`));
    else if (ev.includes("_AUTHORIZATION_") && corpo.authorization?.id) empresa = await aplicarAutorizacao(modo, encodeURIComponent(corpo.authorization.id));
    else if (ev.startsWith("CHECKOUT_") && corpo.checkout?.id) empresa = await banco("pagamento_checkout", { p_modo: modo, p_id: corpo.checkout.id, p_status: ev.slice(9) });
  } catch (e) {
    if (e instanceof ErroAsaas && e.status === 404) return;     // não existe mais: não adianta o Asaas insistir
    throw e;
  }
  if (empresa) await cancelarPendentes(empresa, modo).catch((e) => console.error("pendentes", e));
}

Deno.serve(async (req: Request) => {
  const origem = req.headers.get("origin") || "";
  const cab: Record<string, string> = {
    "Content-Type": "application/json", Vary: "Origin", "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": ORIGENS.includes(origem) ? origem : ORIGENS[0],
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  const responder = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: cab });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cab });
  if (req.method !== "POST") return responder({ erro: "Use POST." }, 405);

  const token = req.headers.get("asaas-access-token");
  try {
    if (token) {
      const modo = await banco("pagamento_aviso_modo", { p_token: token });
      if (!modo) return responder({ erro: "não autorizado" }, 401);
      await receberAviso(modo, await req.json());
      return responder({ ok: true });
    }
    const usuario = req.headers.get("authorization") || "";
    const d: Dados = await req.json().catch(() => ({}));
    if (!/^Bearer .+/.test(usuario)) throw new Aviso("Entre na sua conta para continuar.");
    if (!/^[0-9a-f-]{36}$/i.test(String(d.empresa))) throw new Aviso("Empresa não encontrada.");
    if (d.acao === "assinar") await assinar(usuario, d);
    else {
      const modo = await banco("pagamento_modo_meu", { p_empresa: d.empresa }, usuario);      // só o dono passa daqui
      if (d.acao === "conferir") await conferir(d.empresa, modo);
      else if (d.acao === "desistir") { await banco("pagamento_desistir", { p_empresa: d.empresa, p_modo: modo }); await cancelarPendentes(d.empresa, modo); }
      else if (d.acao === "cancelar") await cancelarPendentes(d.empresa, modo, true, quemE(usuario));
      else if (d.acao === "simular" && modo === "teste") {
        const aut = await banco("pagamento_simular", { p_empresa: d.empresa });
        if (aut) await cancelar("teste", "DELETE", `/pix/automatic/authorizations/${aut}`).catch((e) => console.error(e));
        await cancelarPendentes(d.empresa, modo).catch((e) => console.error(e));
      } else throw new Aviso("Pedido desconhecido.");
    }
    return responder({ assinatura: await banco("minha_assinatura", { p_empresa: d.empresa }, usuario) });
  } catch (e) {
    if (e instanceof Aviso) return responder({ erro: e.message }, token ? 500 : 400);
    console.error(e);
    return responder({ erro: "Não deu certo agora. Tente de novo em instantes." }, 500);
  }
});

// Só para o histórico; o banco já conferiu a assinatura do token nesta mesma chamada
function quemE(usuario: string): string | null {
  try { return JSON.parse(atob(usuario.slice(7).split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || null; } catch { return null; }
}
