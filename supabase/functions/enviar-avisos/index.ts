// Abanô — enviar-avisos: envia os avisos para os celulares (Web Push).
// Quem chama é só o banco (avisos_celular.sql), com a senha guardada no Vault.
// Não usa bibliotecas de fora: criptografia padrão (RFC 8291 e RFC 8292).
// Ao publicar no Supabase, deixe "Verify JWT" DESLIGADO: a senha acima faz esse papel.

type Bytes = Uint8Array<ArrayBuffer>;
const enc = new TextEncoder();
const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64 = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const juntar = (...p: Uint8Array[]): Bytes => {
  const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of p) { r.set(x, i); i += x.length; }
  return r;
};
const CURVA = { name: "ECDH", namedCurve: "P-256" };
const ASSINAR = { name: "ECDSA", namedCurve: "P-256" };

async function hkdf(sal: Bytes, segredo: Bytes, info: Bytes, n: number): Promise<Bytes> {
  const k = await crypto.subtle.importKey("raw", segredo, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sal, info }, k, n * 8));
}

/** Criptografa o aviso: só o aparelho da pessoa consegue ler (aes128gcm). */
export async function cifrar(texto: string, p256dh: string, auth: string): Promise<Bytes> {
  const pubAparelho = deB64(p256dh);
  const chaveAparelho = await crypto.subtle.importKey("raw", pubAparelho, CURVA, false, []);
  const par = await crypto.subtle.generateKey(CURVA, true, ["deriveBits"]) as CryptoKeyPair;
  const pubNossa = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const comum = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: chaveAparelho }, par.privateKey, 256));
  const ikm = await hkdf(deB64(auth), comum, juntar(enc.encode("WebPush: info\0"), pubAparelho, pubNossa), 32);
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sal, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const k = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const corpo = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, k, juntar(enc.encode(texto), new Uint8Array([2]))));
  return juntar(sal, new Uint8Array([0, 0, 16, 0, pubNossa.length]), pubNossa, corpo);
}

/** Assinatura que prova ao servidor de avisos que quem envia é o Abanô. */
export async function vapid(endpoint: string, publica: string, privada: JsonWebKey): Promise<string> {
  const k = await crypto.subtle.importKey("jwk", privada, ASSINAR, false, ["sign"]);
  const parte = (o: unknown) => b64(enc.encode(JSON.stringify(o)));
  const base = parte({ typ: "JWT", alg: "ES256" }) + "." +
    parte({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:contato@abano.com.br" });
  const ass = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, enc.encode(base)));
  return `vapid t=${base}.${b64(ass)}, k=${publica}`;
}

export async function gerarChaves(): Promise<{ publica: string; privada: string }> {
  const par = await crypto.subtle.generateKey(ASSINAR, true, ["sign", "verify"]) as CryptoKeyPair;
  return {
    publica: b64(new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey))),
    privada: JSON.stringify(await crypto.subtle.exportKey("jwk", par.privateKey)),
  };
}

const HOSTS = /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

type Aparelho = { id: number; endpoint: string; p256dh: string; auth: string };
type Item = { fila: number; aviso: { tag: string }; aparelhos: Aparelho[] };

/** "ok", "morto" (a pessoa desinstalou ou desligou) ou "falha" (tenta de novo depois). */
export async function enviar(a: Aparelho, aviso: unknown, publica: string, privada: JsonWebKey): Promise<string> {
  try {
    const u = new URL(a.endpoint);
    if (u.protocol !== "https:" || u.port || !HOSTS.test(u.hostname)) return "morto";
    const r = await fetch(a.endpoint, {
      method: "POST",
      headers: {
        Authorization: await vapid(a.endpoint, publica, privada),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400",
        Urgency: "high",
      },
      body: await cifrar(JSON.stringify(aviso), a.p256dh, a.auth),
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    await r.body?.cancel();
    if (r.ok) return "ok";
    if (r.status === 404 || r.status === 410) return "morto";
    console.error("Aviso recusado", u.hostname, r.status);
    return "falha";
  } catch (e) {
    console.error("Aviso não enviado", e instanceof Error ? e.name : "erro");
    return "falha";
  }
}

function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// deno-lint-ignore no-explicit-any
const ambiente = (globalThis as any).Deno?.env;
async function banco(funcao: string, dados: unknown = {}) {
  const novas = ambiente.get("SUPABASE_SECRET_KEYS");
  const chave = ambiente.get("SUPABASE_SERVICE_ROLE_KEY") || (novas ? Object.values(JSON.parse(novas))[0] as string : "");
  const cab: Record<string, string> = { apikey: chave, "Content-Type": "application/json" };
  if (!chave.startsWith("sb_")) cab.Authorization = "Bearer " + chave;
  const r = await fetch(`${ambiente.get("SUPABASE_URL")}/rest/v1/rpc/${funcao}`, { method: "POST", headers: cab, body: JSON.stringify(dados) });
  if (!r.ok) throw new Error(`${funcao}: ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

export async function atender(req: Request): Promise<Response> {
  if (req.method !== "POST") return new Response("Não permitido", { status: 405 });
  const senha = req.headers.get("x-abano-segredo") || "";
  if (senha.length < 32) return new Response("Não autorizado", { status: 401 });
  try {
    let ch = await banco("push_chaves");
    if (!ch.segredo || !iguais(senha, ch.segredo)) return new Response("Não autorizado", { status: 401 });
    if (!ch.privada) {
      const n = await gerarChaves();
      await banco("push_guardar_chaves", { p_publica: n.publica, p_privada: n.privada });
      ch = await banco("push_chaves");
    }
    const privada = JSON.parse(ch.privada) as JsonWebKey;
    const itens = await banco("push_pegar", { p_limite: 100 }) as Item[];
    const ok: number[] = [], falha: number[] = [], mortos: number[] = [];
    for (let i = 0; i < itens.length; i += 20) {
      await Promise.all(itens.slice(i, i + 20).map(async (it) => {
        const r = await Promise.all(it.aparelhos.map((a) => enviar(a, it.aviso, ch.publica, privada)));
        r.forEach((x, n) => { if (x === "morto") mortos.push(it.aparelhos[n].id); });
        // Chegou em pelo menos um aparelho (ou não sobrou nenhum): não repete
        (r.includes("ok") || !r.includes("falha") ? ok : falha).push(it.fila);
      }));
    }
    if (itens.length) await banco("push_concluir", { p_ok: ok, p_falha: falha, p_mortos: mortos });
    return Response.json({ enviados: ok.length, falhas: falha.length });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "erro");
    return new Response("Erro", { status: 500 });
  }
}

// deno-lint-ignore no-explicit-any
(globalThis as any).Deno?.serve?.(atender);
