/* Abanô — Pet Influencers: vitrine com filtros, Embaixadores Abanô, Sobre o Programa,
   perfil público do criador e cadastro "Sou Pet Influencer" em 4 etapas.
   Depende de supabase-js, lista.js e conta.js (window.abanoConta).
   Seguidores são informados pelo criador e mostrados por rede, nunca somados. */
(() => {
  "use strict";
  const app = document.getElementById("inf-app");
  const C = window.abanoConta;
  if (!app || !C) return;
  const sb = C.sb;
  const $ = (id) => document.getElementById(id);
  const tela = $("inf-tela");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PASTA = SUPABASE_URL + "/storage/v1/object/public/fotos/";
  const fotoOk = (u) => u && String(u).indexOf(PASTA) === 0 ? u : null;
  const semAcento = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const OFICIAL = "abano";   // o perfil da Abanô é neutro: nunca aparece na vitrine

  const UFS = ["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"];
  const ESPECIES = { cachorro: "Cachorro", gato: "Gato", cachorro_gato: "Cachorro e gato", outro: "Outros animais" };
  const CATEGORIAS = { rotina: "Rotina e cotidiano", dicas: "Dicas e cuidados", humor: "Humor e entretenimento", adestramento: "Adestramento e comportamento", viagens: "Viagens e passeios", alimentacao: "Alimentação", saude: "Saúde e bem-estar", moda: "Moda e acessórios", resenhas: "Resenhas de produtos", outros: "Outros" };
  const CAT_CURTA = { rotina: "Rotina", dicas: "Dicas", humor: "Humor", adestramento: "Adestramento", viagens: "Passeios", alimentacao: "Alimentação", saude: "Bem-estar", moda: "Moda", resenhas: "Resenhas", outros: "Outros" };
  const FREQUENCIAS = { diario: "Todos os dias", "3a5": "De 3 a 5 vezes por semana", "1a2": "De 1 a 2 vezes por semana", ocasional: "Ocasionalmente" };
  const PARCERIAS_FEITAS = { pagas: "Sim, parcerias pagas", permutas: "Sim, permutas", ambas: "Sim, ambas", nao: "Ainda não, mas tenho interesse" };
  const INTERESSE = { pagas: "Sim, parcerias pagas", permutas: "Sim, permutas", ambas: "Sim, ambas", nao: "No momento, não" };
  const SEG_EMPRESA = { alimentacao: "Alimentação e rações", acessorios: "Acessórios e brinquedos", higiene: "Higiene e cuidados", saude: "Saúde veterinária", moda: "Moda pet", hospedagem: "Hospedagem pet friendly", passeios: "Passeios e experiências", servicos: "Serviços pet", varejo: "Pet shop e varejo", outros: "Outros" };
  const ST_PARCERIA = { enviada: "Aguardando resposta", aceita: "Aceito", recusada: "Recusado", cancelada: "Cancelada", negociando: "Em negociação", fechada: "Parceria confirmada", nao_concretizada: "Não concretizada" };
  const ST_EMPRESA = { pendente: "Aguardando verificação", verificada: "Verificada", recusada: "Recusada", suspensa: "Suspensa" };
  const MSG_SUGERIDA = "Olá! Conhecemos seu perfil pela Abanô e temos interesse em conversar sobre uma possível parceria. Gostaríamos de conhecer melhor seu trabalho.";
  const SEGMENTOS = { alimentacao: "Alimentação e rações", acessorios: "Acessórios e brinquedos", higiene: "Higiene e cuidados", saude: "Saúde veterinária", moda: "Moda pet", hospedagem: "Hotéis e hospedagens pet friendly", passeios: "Passeios e experiências", outros: "Outros" };
  // Perguntas do cadastro de UGC Creator (salvas na coluna "ugc")
  const UGC = {
    aparece: { falando: "Apareço falando", sem_falar: "Apareço sem falar", so_pets: "Mostro apenas os pets e produtos", nao_aparece: "Prefiro não aparecer" },
    experiencia: { profissional: "Sim, profissionalmente", propria: "Sim, por conta própria", iniciante: "Ainda não, mas quero começar" },
    servicos: { gravacao: "Gravação de vídeos", edicao: "Edição de vídeos", fotografia: "Fotografia de produtos", unboxing: "Unboxing", demonstracao: "Demonstração de produtos", depoimentos: "Depoimentos e avaliações", narracao: "Narração e locução", roteiros: "Roteiros e storytelling", anuncios: "Conteúdo para anúncios" },
    equipamentos: { celular: "Celular com boa câmera", camera: "Câmera profissional", iluminacao: "Iluminação", microfone: "Microfone", tripe: "Tripé" },
    edita: { sim: "Sim", nao: "Não", parcial: "Parcialmente" },
    conteudos: { unboxing: "Unboxing", rotina: "Rotina com pets", teste: "Teste de produtos", avaliacoes: "Avaliações e demonstrações", antes_depois: "Antes e depois", criativos: "Vídeos criativos e divertidos", educativo: "Conteúdo educativo", lifestyle: "Lifestyle pet", cuidados: "Cuidados e higiene", alimentacao: "Alimentação pet", passeios: "Experiências e passeios" },
    animais: { cachorros: "Cachorros", gatos: "Gatos", aves: "Aves", roedores: "Roedores", repteis: "Répteis", outros: "Outros" },
    pets_gravacao: { sim: "Sim", nao: "Não", terceiros: "Posso produzir conteúdo com animais de terceiros" },
    abrangencia: { brasil: "Sim", regiao: "Apenas na minha região", depende: "Depende da proposta" },
    recebe_produtos: { sim: "Sim", nao: "Não", depende: "Depende do produto" },
    formatos: { remunerado: "UGC remunerado", permuta: "Permuta", anuncios: "Produção de vídeos para anúncios", fotografias: "Produção de fotografias", pacotes: "Pacotes de conteúdo" },
    port_cat: { unboxing: "Unboxing", demonstracao: "Demonstração de produto", avaliacao: "Avaliação ou depoimento", rotina: "Rotina com pet", anuncio: "Anúncio", foto: "Fotografia", outro: "Outro" }
  };
  // Conteúdos UGC → categorias da vitrine (para os filtros continuarem funcionando)
  const UGC_CAT = { unboxing: "resenhas", rotina: "rotina", teste: "resenhas", avaliacoes: "resenhas", antes_depois: "outros", criativos: "humor", educativo: "dicas", lifestyle: "rotina", cuidados: "dicas", alimentacao: "alimentacao", passeios: "viagens" };
  const REDES = {
    instagram: { nome: "Instagram", base: "https://instagram.com/", ico: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="3.8"/><circle cx="17.2" cy="6.8" r=".9" fill="currentColor" stroke="none"/>' },
    tiktok: { nome: "TikTok", base: "https://tiktok.com/@", ico: '<path d="M14 3.5v11.2a3.8 3.8 0 1 1-3.8-3.8"/><path d="M14 3.5c.4 2.6 2.2 4.4 5 4.6"/>' },
    youtube: { nome: "YouTube", base: "https://youtube.com/@", ico: '<rect x="2.8" y="5.5" width="18.4" height="13" rx="4"/><path d="m10.2 9.2 4.8 2.8-4.8 2.8z" fill="currentColor"/>' },
    facebook: { nome: "Facebook", base: "https://facebook.com/", ico: '<path d="M14.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H9v3h2.5V21"/>' },
    kwai: { nome: "Kwai", base: "https://kwai.com/@", ico: '<rect x="3.5" y="6.5" width="12" height="11" rx="3"/><path d="m15.5 10.5 5-3v9l-5-3"/>' },
    outra: { nome: "Outra rede", base: "https://", ico: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l2.8-2.8a4.5 4.5 0 0 0-6.4-6.4L11.5 6"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-2.8 2.8a4.5 4.5 0 0 0 6.4 6.4l1.3-1.3"/>' }
  };
  const svgRede = (r) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(REDES[r] || REDES.outra).ico}</svg>`;
  const ICO = {
    pata: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="7" cy="9" r="2"/><circle cx="11" cy="6.5" r="2"/><circle cx="15.5" cy="7" r="2"/><circle cx="18.5" cy="10.5" r="1.8"/><path d="M12 11.5c2.6 0 5 3 5 5 0 1.6-1.2 2.4-2.6 2.4-1 0-1.6-.5-2.4-.5s-1.5.5-2.4.5C8.2 18.9 7 18.1 7 16.5c0-2 2.4-5 5-5z"/></g></svg>',
    coroa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8.5 7.5 12 12 5l4.5 7 4-3.5-1.8 9.5H5.3z" fill="currentColor"/><path d="M5.5 20.5h13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    local: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.2a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.5"/></svg>',
    coracao: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/></svg>',
    pessoas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5c.5-3.3 2.7-5.5 5.5-5.5s5 2.2 5.5 5.5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.2c2.4.2 4.2 2.2 4.7 5.3"/></svg>',
    filtro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    lupa: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
    seta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>',
    voltar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'
  };
  const seloInfluencer = () => `<span class="inf-selo inf-selo-pi">${ICO.pata}Pet Influencer</span>`;
  const seloUGC = () => `<span class="inf-selo inf-selo-ugc"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6.5" width="13" height="11" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/></svg>UGC Creator</span>`;
  const TIPO_CRIADOR = { influencer: "Pet Influencer", ugc: "UGC Creator", ambos: "Pet Influencer e UGC Creator" };
  const ehUGC = (i) => i && (i.tipo_criador === "ugc" || i.tipo_criador === "ambos");
  const ehInfluencer = (i) => !i || i.tipo_criador !== "ugc";
  const selosCriador = (i) => (ehInfluencer(i) ? seloInfluencer() : "") + (ehUGC(i) ? seloUGC() : "") + (i && i.embaixador ? seloEmbaixador() : "");
  const seloEmbaixador = () => `<span class="inf-selo inf-selo-emb">${ICO.coroa}Embaixador Abanô</span>`;

  // 12.300 → "12,3 mil"; 1.250.000 → "1,25 mi"
  function seguidores(n) {
    n = Number(n) || 0;
    const f = (v, c) => v.toLocaleString("pt-BR", { maximumFractionDigits: c });
    if (n >= 1e6) return f(n / 1e6, n >= 1e7 ? 1 : 2) + " mi";
    if (n >= 1e4) return f(n / 1e3, 1) + " mil";
    return n.toLocaleString("pt-BR");
  }
  const toast = (msg) => {
    let t = $("inf-toast");
    if (!t) { t = document.createElement("div"); t.id = "inf-toast"; t.className = "inf-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("on");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 3200);
  };
  const erroMsg = (e) => {
    const m = (e && e.message) || "";
    if (/influenciador|empresa|parceria|oportunidade|embaixador/.test(m) && /does not exist|schema cache|Could not find/.test(m)) return "Esta área está sendo ativada. Tente de novo em instantes.";
    if (/P0001/.test((e && e.code) || "") || /^[A-ZÁÉÍÓÚ]/.test(m)) return m;
    return "Algo deu errado. Tente de novo.";
  };

  // ---------- Estado ----------
  const est = { sessao: null, eu: null, criador: null, pendentes: 0, lista: null, favs: new Set(), empresa: null, filtros: { uf: "", cidade: "", especies: [], cats: [], redes: [], tipos: [], busca: "" } };
  const SEL = "*, dono:perfis!influenciadores_perfil_fkey(id,usuario,nome,foto_url), pet_info:pets!influenciadores_pet_fkey(id,nome,foto_url,especie), redes:influenciador_redes(rede,nome_rede,usuario,link,seguidores,ordem)";
  const fotoCard = (i) => fotoOk(i.foto_destaque) || fotoOk(i.pet_info && i.pet_info.foto_url) || fotoOk(i.dono && i.dono.foto_url);
  // Só entra na vitrine quem tem o que uma empresa precisa ver: foto e rede social (UGC pode ter portfólio no lugar da rede)
  const temPortfolio = (i) => !!((i.ugc && i.ugc.portfolio && i.ugc.portfolio.length) || i.portfolio);
  const faltasVitrine = (temFoto, temRede, temPort, tipo) => [
    temFoto ? null : "foto",
    temRede || (tipo === "ugc" && temPort) ? null : "rede"
  ].filter(Boolean);
  const faltasDe = (i) => faltasVitrine(!!fotoCard(i), (i.redes || []).some((r) => r.usuario), temPortfolio(i), i.tipo_criador);
  const TEXTO_FALTA = { foto: "uma foto (sua, do pet ou de destaque)", rede: "pelo menos uma rede social, como o Instagram" };
  const listaFaltas = (f) => f.map((k) => TEXTO_FALTA[k]).join(" e ");
  const publico = (i) => i.vitrine && !i.pausado && !i.retirado && i.dono && i.dono.usuario !== OFICIAL && !faltasDe(i).length;
  const redesOrdem = (i) => (i.redes || []).slice().sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
  const nomeRede = (r) => r.rede === "outra" ? (r.nome_rede || "Outra rede") : REDES[r.rede].nome;

  async function carregarSessao() {
    const s = await sb.auth.getSession();
    est.sessao = s.data.session;
    if (!est.sessao) return;
    const p = await sb.from("perfis").select("id,usuario,nome,cidade,estado,foto_url").eq("id", est.sessao.user.id).maybeSingle();
    est.eu = p.data || null;
    const f = await sb.from("influenciador_favoritos").select("perfil").eq("usuario", est.sessao.user.id);
    if (!f.error) (f.data || []).forEach((x) => est.favs.add(x.perfil));
    await carregarPapel();
  }
  // Painel do menu: quem é a pessoa nesta área (influencer, empresa ou só conhecendo)
  async function carregarPapel() {
    if (!est.sessao) { est.criador = null; est.pendentes = 0; return; }
    const [ri] = await Promise.all([
      sb.from("influenciadores").select("perfil,vitrine,pausado,embaixador,nome_criador,tipo_criador").eq("perfil", est.sessao.user.id).maybeSingle(),
      carregarEmpresa()
    ]);
    est.criador = ri.error ? null : ri.data;
    est.pendentes = 0;
    if (est.criador || est.empresa) {
      const rp = await sb.rpc("minhas_parcerias");
      if (!rp.error) est.pendentes = (rp.data || []).filter((x) => x.status === "enviada" && x.papel === "criador").length;
    }
  }
  const papel = () => !est.sessao ? "visitante" : est.criador ? "influencer" : est.empresa ? "empresa" : "visitante";
  async function carregarEmpresa() {
    if (!est.sessao) return null;
    const e = await sb.from("empresas").select("*").eq("dono", est.sessao.user.id).maybeSingle();
    est.empresa = e.error ? null : e.data;
    return est.empresa;
  }
  async function carregarLista() {
    if (est.lista) return est.lista;
    const r = await sb.from("influenciadores").select(SEL).order("destaque", { ascending: false }).order("embaixador", { ascending: false }).order("atualizado_em", { ascending: false }).limit(1000);
    if (r.error) throw r.error;
    est.lista = (r.data || []).filter(publico);
    return est.lista;
  }

  // ---------- Navegação entre abas (sem recarregar) ----------
  function rota() {
    const q = new URLSearchParams(location.search);
    if (q.get("u")) return { v: "perfil", u: q.get("u").toLowerCase() };
    return { v: ["embaixadores", "candidatura", "sobre", "cadastro", "empresa", "parcerias", "favoritos", "conquistas", "oportunidades"].indexOf(q.get("v")) >= 0 ? q.get("v") : "vitrine" };
  }
  function ir(v, extra) {
    const url = v === "perfil" ? "influencers.html?u=" + encodeURIComponent(extra) : v === "vitrine" ? "influencers.html" : "influencers.html?v=" + v;
    history.pushState(null, "", url);
    desenhar(true);
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-ir]");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    ir(a.dataset.ir, a.dataset.u);
  });
  window.addEventListener("popstate", () => desenhar(true));

  // ---------- Menu lateral (perfil, conquistas, contatos) ----------
  const ICL = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICO_MENU = {
    perfil: ICL('<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c.8-4 3.8-6.5 7.5-6.5s6.7 2.5 7.5 6.5"/>'),
    conquistas: ICL('<path d="M7 4.5h10v4a5 5 0 0 1-10 0z"/><path d="M7 6H4.5v1.5A3 3 0 0 0 7 10.4M17 6h2.5v1.5a3 3 0 0 1-2.5 2.9M12 13.5v3.5M8.5 20.5h7M9.5 17h5"/>'),
    estrela: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 3.2 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.6l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/></svg>',
    contatos: ICL('<path d="M4 12.5 8 8.5l3 2 3-2.5 6 4.5-5.5 5a1.6 1.6 0 0 1-2.3 0z"/><path d="M2.5 11 6 7.5M21.5 11 18 7.5"/>'),
    mensagens: ICL('<path d="M4 5.5h16a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-4.5 3.5v-3.5H4A1.5 1.5 0 0 1 2.5 16V7A1.5 1.5 0 0 1 4 5.5z"/>'),
    comunidade: ICL('<circle cx="9" cy="8" r="3"/><path d="M3.5 19.5a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.2c2.4.2 4.2 2.2 4.7 5.3"/>'),
    pets: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="7" cy="9" r="1.9"/><circle cx="11" cy="6.3" r="1.9"/><circle cx="15.5" cy="6.8" r="1.9"/><circle cx="18.6" cy="10.4" r="1.7"/><path d="M12 11.5c2.6 0 5 3 5 5 0 1.6-1.2 2.4-2.6 2.4-1 0-1.6-.5-2.4-.5s-1.5.5-2.4.5C8.2 18.9 7 18.1 7 16.5c0-2 2.4-5 5-5z"/></g></svg>',
    favoritos: ICL('<path d="M12 20.5s-8-4.9-8-10.6A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.9c0 5.7-8 10.6-8 10.6z"/>'),
    empresa: ICL('<path d="M4 20.5V9l8-5 8 5v11.5"/><path d="M9.5 20.5v-6h5v6M2.5 20.5h19"/>'),
    config: ICL('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    inicio: ICL('<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5v10h13v-10"/><path d="M10 19.5v-5h4v5"/>'),
    eventos: ICL('<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    achadinhos: ICL('<path d="M3.5 12.6V5a1.5 1.5 0 0 1 1.5-1.5h7.6l8.4 8.4a1.5 1.5 0 0 1 0 2.1l-7 7a1.5 1.5 0 0 1-2.1 0z"/><circle cx="8" cy="8" r="1.4"/>'),
    pata: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="6.6" cy="9.4" r="2.1"/><circle cx="10.6" cy="6.2" r="2.1"/><circle cx="15.4" cy="6.4" r="2.1"/><circle cx="18.8" cy="10.2" r="1.9"/><path d="M12 11.6c2.8 0 5.4 3.1 5.4 5.3 0 1.7-1.3 2.6-2.8 2.6-1.1 0-1.7-.5-2.6-.5s-1.6.5-2.6.5c-1.5 0-2.8-.9-2.8-2.6 0-2.2 2.6-5.3 5.4-5.3z"/></g></svg>',
    ajuda: ICL('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7"/><circle cx="12" cy="17" r=".5" fill="currentColor"/>'),
    criar: ICL('<circle cx="10" cy="8" r="3.6"/><path d="M3.5 20c.6-3.6 3.2-6 6.5-6 1.4 0 2.6.4 3.6 1.1"/><path d="M18 14v6M15 17h6"/>'),
    oportunidades: ICL('<rect x="3" y="7.5" width="18" height="12.5" rx="2.5"/><path d="M8.5 7.5V6a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v1.5M3 12.5h18M10.5 12.5v1.5h3v-1.5"/>'),
    ugc: ICL('<rect x="3" y="6.5" width="13" height="11" rx="2.5"/><path d="m16 10.5 5-3v9l-5-3"/>'),
    cadeado: ICL('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>'),
    coroa: ICL('<path d="M3.5 8.5 7.5 12 12 5l4.5 7 4-3.5-1.8 9.5H5.3z"/><path d="M5.5 20.5h13"/>'),
    lapis: ICL('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
    vitrine: ICL('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>')
  };
  // Três painéis: quem está conhecendo a área, o Pet Influencer cadastrado e a empresa cadastrada.
  function desenharLateral(v) {
    const lat = $("inf-lateral"); if (!lat) return;
    const eu = est.sessao && est.eu, quem = papel();
    const item = (href, ico, txt, ativo, extra, ir) => `<li><a href="${href}"${ir ? ` data-ir="${ir}"` : ""}${ativo ? ' aria-current="page"' : ""} title="${txt}">${ICO_MENU[ico]}<span>${txt}</span>${extra || ""}</a></li>`;
    const conta = (n) => n ? `<small class="inf-lat-conta" aria-label="${n} pendente${n > 1 ? "s" : ""}">${n}</small>` : "";
    const avatar = (foto, nome) => `<span class="inf-lat-av">${foto ? `<img src="${esc(foto)}" alt="">` : esc((nome || "?").charAt(0).toUpperCase())}</span>`;
    const volta = encodeURIComponent(location.pathname + location.search);
    let grupos = [], titulo = "Pet Influencers", promo = false;

    if (quem === "influencer") {
      const c = est.criador;
      titulo = "Meu painel";
      grupos = [
        [`<li><a href="influencers.html?u=${esc(eu.usuario)}" data-ir="perfil" data-u="${esc(eu.usuario)}" title="Meu perfil" class="inf-lat-eu-link"${v === "perfil" && rota().u === eu.usuario ? ' aria-current="page"' : ""}>${avatar(fotoOk(eu.foto_url), eu.nome)}<span>Meu perfil<small>${c.pausado || !c.vitrine ? "Fora da vitrine" : "Na vitrine"}</small></span></a></li>`,
          item("influencers.html?v=conquistas", "conquistas", "Minhas conquistas", v === "conquistas", "", "conquistas"),
          item("influencers.html?v=oportunidades", "oportunidades", "Oportunidades", v === "oportunidades", "", "oportunidades"),
          item("influencers.html?v=parcerias", "contatos", "Contatos e parcerias", v === "parcerias", conta(est.pendentes), "parcerias"),
          item("comunidade/?v=mensagens", "mensagens", "Mensagens"),
          item("conta.html#pets", "pets", "Meus pets"),
          item("influencers.html?v=cadastro", "lapis", "Editar meu cadastro", v === "cadastro", "", "cadastro")],
        [item("influencers.html", "vitrine", "Vitrine de Influencers", v === "vitrine", "", "vitrine"),
          item("influencers.html?v=embaixadores", "estrela", "Embaixadores Abanô", v === "embaixadores", "", "embaixadores"),
          c.embaixador || c.tipo_criador === "ugc" ? "" : item("influencers.html?v=candidatura", "coroa", "Quero ser Embaixador", v === "candidatura", "", "candidatura")].filter(Boolean),
        est.empresa ? [item("influencers.html?v=empresa", "empresa", "Minha empresa", v === "empresa", "", "empresa")] : []
      ];
      promo = !c.embaixador;
    } else if (quem === "empresa") {
      const e = est.empresa;
      titulo = "Painel da empresa";
      grupos = [
        [`<li><a href="influencers.html?v=empresa" data-ir="empresa" title="Minha empresa" class="inf-lat-eu-link"${v === "empresa" ? ' aria-current="page"' : ""}>${avatar(fotoOk(e.logo), e.nome)}<span>${esc(e.nome)}<small>${esc(ST_EMPRESA[e.status] || "")}</small></span></a></li>`,
          item("influencers.html", "vitrine", "Buscar influenciadores", v === "vitrine", "", "vitrine"),
          item("influencers.html?v=oportunidades", "oportunidades", "Minhas oportunidades", v === "oportunidades", "", "oportunidades"),
          item("influencers.html?v=favoritos", "favoritos", "Favoritos", v === "favoritos", "", "favoritos"),
          item("influencers.html?v=parcerias", "contatos", "Contatos e parcerias", v === "parcerias", "", "parcerias"),
          item("comunidade/?v=mensagens", "mensagens", "Mensagens"),
          item("influencers.html?v=conquistas", "conquistas", "Parcerias fechadas", v === "conquistas", "", "conquistas")]
      ];
    } else {
      grupos = [
        [item("influencers.html", "vitrine", "Vitrine de Influencers", v === "vitrine" || v === "perfil", "", "vitrine"),
          item("influencers.html?v=embaixadores", "estrela", "Embaixadores Abanô", v === "embaixadores", "", "embaixadores"),
          item("influencers.html?v=oportunidades", "oportunidades", "Oportunidades", v === "oportunidades", "", "oportunidades"),
          item("influencers.html?v=sobre", "ajuda", "Como funciona", v === "sobre", "", "sobre")],
        [item("influencers.html?v=cadastro", "criar", "Sou Pet Influencer", v === "cadastro" && new URLSearchParams(location.search).get("tipo") !== "ugc", "", "cadastro"),
          item("influencers.html?v=cadastro&amp;tipo=ugc", "ugc", "Sou UGC Creator", v === "cadastro" && new URLSearchParams(location.search).get("tipo") === "ugc"),
          item("influencers.html?v=empresa", "empresa", "Sou marca ou empresa", v === "empresa", "", "empresa")],
        eu ? [item("influencers.html?v=favoritos", "favoritos", "Favoritos", v === "favoritos", "", "favoritos")] : []
      ];
      promo = true;
    }
    const fim = eu ? [
      item("conta.html", "config", "Configurações"),
      quem === "visitante" ? "" : item("influencers.html?v=sobre", "ajuda", "Ajuda", v === "sobre", "", "sobre")
    ] : [
      item("entrar.html?volta=" + volta, "perfil", "Entrar"),
      item("cadastro.html?volta=" + volta, "criar", "Criar conta grátis")
    ];
    const aberta = lat.classList.contains("aberta");
    lat.dataset.painel = quem;
    lat.innerHTML = `<div class="inf-lat-caixa">
        <div class="inf-lat-cab"><span class="inf-lat-titulo">${titulo}</span><button type="button" class="inf-lat-alternar" data-menu-alternar aria-expanded="${aberta}" aria-controls="inf-lateral" aria-label="${aberta ? "Recolher menu" : "Abrir menu"}">${ICL('<path d="m10 6 6 6-6 6"/>')}</button></div>
        <nav aria-label="${titulo}">${grupos.filter((g) => g.length).map((g, n) => `<ul class="inf-lat-menu${n ? " inf-lat-sep" : ""}">${g.join("")}</ul>`).join("")}
        <ul class="inf-lat-menu inf-lat-sep inf-lat-fim">${fim.join("")}</ul></nav>
      </div>
      ${promo ? `<a class="inf-lat-promo" href="influencers.html?v=${quem === "influencer" && est.criador.tipo_criador !== "ugc" ? "candidatura" : "embaixadores"}" data-ir="${quem === "influencer" && est.criador.tipo_criador !== "ugc" ? "candidatura" : "embaixadores"}">
        ${ICO.coroa}<b>Seja um Embaixador Abanô!</b><span>Represente nossa comunidade e ganhe ainda mais visibilidade.</span>
        <span class="btn btn-peq">Saiba mais${ICO.seta}</span>
        <img src="imagens/cartao-husky.webp" alt="" width="520" height="591" loading="lazy" decoding="async">
      </a>` : ""}`;
    const h = $("inf-hamburguer"); if (h) h.lastChild.textContent = quem === "visitante" ? "Menu" : titulo;
  }
  // Topo do painel para quem já tem cadastro (no lugar do banner de apresentação)
  function desenharPainelTopo(v) {
    const box = $("inf-painel"); if (!box) return false;
    const quem = papel();
    if (quem === "visitante" || ["vitrine", "embaixadores", "sobre"].indexOf(v) < 0) { box.hidden = true; return quem !== "visitante"; }
    const eu = est.eu, primeiro = esc(String((eu && eu.nome) || "").split(" ")[0]);
    if (quem === "influencer") {
      const c = est.criador, fora = c.pausado || !c.vitrine;
      box.innerHTML = `<div><h1>Olá${primeiro ? ", " + primeiro : ""}!</h1>
        <p>${fora ? "Seu perfil está fora da vitrine. As empresas não o encontram até você publicar de novo." : "Seu perfil está na vitrine. Empresas verificadas podem pedir contato para parcerias."}${est.pendentes ? ` Você tem <b>${est.pendentes} ${est.pendentes > 1 ? "solicitações novas" : "solicitação nova"}</b>.` : ""}</p></div>
        <div class="inf-banner-botoes">
          <a class="btn" href="influencers.html?v=parcerias" data-ir="parcerias">${ICO_MENU.contatos}Contatos e parcerias</a>
          <a class="btn btn-sec" href="influencers.html?u=${esc(eu.usuario)}" data-ir="perfil" data-u="${esc(eu.usuario)}">${ICO_MENU.perfil}Ver meu perfil</a>
        </div>`;
    } else {
      const e = est.empresa, ok = e.status === "verificada";
      box.innerHTML = `<div><h1>Olá, ${esc(e.nome)}!</h1>
        <p>${ok ? "Sua empresa está verificada. Encontre criadores pelos filtros e toque em “Tenho interesse em parceria”." : e.status === "pendente" ? "A equipe da Abanô está verificando o cadastro da sua empresa. Enquanto isso, você já pode conhecer os criadores e favoritar." : esc(ST_EMPRESA[e.status]) + (e.motivo ? ": " + esc(e.motivo) : "") + "."}</p></div>
        <div class="inf-banner-botoes">
          <a class="btn" href="influencers.html?v=parcerias" data-ir="parcerias">${ICO_MENU.contatos}Contatos e parcerias</a>
          <a class="btn btn-sec" href="influencers.html?v=favoritos" data-ir="favoritos">${ICO_MENU.favoritos}Favoritos</a>
        </div>`;
    }
    box.hidden = false;
    return true;
  }
  // Menu recolhido por padrão (só ícones). No computador lembra a escolha; no celular abre por cima da página.
  const ehCelular = () => matchMedia("(max-width:760px)").matches;
  function abrirMenu(abrir) {
    const lat = $("inf-lateral"), app = $("inf-app"); if (!lat) return;
    lat.classList.toggle("aberta", abrir);
    app.classList.toggle("menu-aberto", abrir);
    document.body.classList.toggle("inf-menu-cel", abrir && ehCelular());
    lat.querySelectorAll("[data-menu-alternar]").forEach((b) => { b.setAttribute("aria-expanded", String(abrir)); b.setAttribute("aria-label", abrir ? "Recolher menu" : "Abrir menu"); });
    const h = $("inf-hamburguer"); if (h) h.setAttribute("aria-expanded", String(abrir));
    if (!ehCelular()) { try { localStorage.setItem("abano-inf-menu", abrir ? "aberto" : "recolhido"); } catch (e) {} }
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-menu-alternar]")) { abrirMenu(!$("inf-lateral").classList.contains("aberta")); return; }
    if (ehCelular() && document.body.classList.contains("inf-menu-cel")) {
      if (e.target.closest(".inf-lateral a") || !e.target.closest(".inf-lateral")) abrirMenu(false);
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.classList.contains("inf-menu-cel")) { abrirMenu(false); $("inf-hamburguer").focus(); } });
  try { if (!ehCelular() && localStorage.getItem("abano-inf-menu") === "aberto") { $("inf-lateral").classList.add("aberta"); app.classList.add("menu-aberto"); } } catch (e) {}

  async function desenhar(rolar) {
    const r = rota();
    desenharLateral(r.v);
    const banner = $("inf-banner"), abas = $("inf-abas");
    const painel = desenharPainelTopo(r.v);
    const comBanner = !painel && ["vitrine", "embaixadores", "oportunidades", "sobre"].indexOf(r.v) >= 0;
    banner.hidden = !comBanner; abas.hidden = !comBanner;
    abas.querySelectorAll("a").forEach((a) => { if (a.dataset.ir === r.v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if (rolar) window.scrollTo({ top: comBanner && r.v !== "vitrine" ? abas.offsetTop - 80 : 0, behavior: "instant" in window ? "instant" : "auto" });
    tela.innerHTML = '<p class="inf-carregando">Carregando…</p>';
    try {
      if (r.v === "vitrine") await telaVitrine();
      else if (r.v === "embaixadores") await telaEmbaixadores();
      else if (r.v === "candidatura") await telaCandidatura();
      else if (r.v === "sobre") telaSobre();
      else if (r.v === "perfil") await telaPerfil(r.u);
      else if (r.v === "cadastro") await telaCadastro();
      else if (r.v === "empresa") await telaEmpresa();
      else if (r.v === "parcerias") await telaParcerias();
      else if (r.v === "favoritos") await telaFavoritos();
      else if (r.v === "conquistas") await telaConquistas();
      else if (r.v === "oportunidades") await telaOportunidades();
    } catch (e) {
      tela.innerHTML = `<div class="inf-vazio"><h2>Não deu para carregar</h2><p>${esc(erroMsg(e))}</p><button type="button" class="btn" onclick="location.reload()">Tentar de novo</button></div>`;
    }
  }

  // ---------- Card da vitrine ----------
  function cartao(i) {
    const foto = fotoCard(i), d = i.dono || {}, fav = est.favs.has(i.perfil);
    const av = fotoOk(d.foto_url) || fotoOk(i.pet_info && i.pet_info.foto_url);
    const redes = redesOrdem(i);
    return `<article class="inf-card${i.embaixador ? " emb" : ""}">
      <a class="inf-card-foto" href="influencers.html?u=${esc(d.usuario)}" data-ir="perfil" data-u="${esc(d.usuario)}" tabindex="-1" aria-hidden="true">
        ${foto ? `<img src="${esc(foto)}" alt="" loading="lazy" decoding="async">` : `<span class="inf-sem-foto">${ICO.pata}</span>`}
      </a>
      <div class="inf-card-selos">${selosCriador(i)}</div>
      ${est.sessao ? `<button type="button" class="inf-fav${fav ? " on" : ""}" data-fav="${esc(i.perfil)}" aria-pressed="${fav}" aria-label="${fav ? "Tirar dos favoritos" : "Favoritar"} ${esc(i.nome_criador)}">${ICO.coracao}</button>` : ""}
      <div class="inf-card-corpo">
        <div class="inf-card-quem">
          <span class="inf-av">${av ? `<img src="${esc(av)}" alt="" loading="lazy">` : esc(i.nome_criador.charAt(0).toUpperCase())}</span>
          <div>
            <h3><a href="influencers.html?u=${esc(d.usuario)}" data-ir="perfil" data-u="${esc(d.usuario)}">${esc(i.nome_criador)}</a></h3>
            ${i.nome_pet ? `<p class="inf-pet">${ICO.pata}${esc(i.nome_pet)}</p>` : ""}
            <p class="inf-local">${ICO.local}${esc(i.cidade)} - ${esc(i.estado)}</p>
          </div>
        </div>
        <p class="inf-desc">${esc(i.apresentacao)}</p>
        <ul class="inf-cats">${(i.categorias || []).slice(0, 3).map((c) => `<li>${esc(CAT_CURTA[c] || c)}</li>`).join("")}${(i.categorias || []).length > 3 ? `<li>+${i.categorias.length - 3}</li>` : ""}</ul>
        <ul class="inf-redes" aria-label="${ehInfluencer(i) ? "Seguidores por rede social" : "Redes sociais"}">
          ${redes.slice(0, 3).map((r) => ehInfluencer(i)
            ? `<li class="r-${esc(r.rede)}" title="${esc(nomeRede(r))}: ${Number(r.seguidores).toLocaleString("pt-BR")} seguidores">${svgRede(r.rede)}<b>${seguidores(r.seguidores)}</b><span class="sr"> seguidores no ${esc(nomeRede(r))}</span></li>`
            : `<li class="r-${esc(r.rede)}" title="${esc(nomeRede(r))}">${svgRede(r.rede)}<b>${esc(nomeRede(r))}</b></li>`).join("")}
        </ul>
        <a class="btn btn-peq inf-ver" href="influencers.html?u=${esc(d.usuario)}" data-ir="perfil" data-u="${esc(d.usuario)}">Ver perfil</a>
      </div>
    </article>`;
  }
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-fav]"); if (!b) return;
    if (!est.sessao) { location.href = "entrar.html?volta=" + encodeURIComponent(location.pathname + location.search); return; }
    const id = b.dataset.fav, on = est.favs.has(id);
    b.disabled = true;
    const r = on
      ? await sb.from("influenciador_favoritos").delete().eq("usuario", est.sessao.user.id).eq("perfil", id)
      : await sb.from("influenciador_favoritos").insert({ usuario: est.sessao.user.id, perfil: id });
    b.disabled = false;
    if (r.error) { toast(erroMsg(r.error)); return; }
    if (on) est.favs.delete(id); else est.favs.add(id);
    document.querySelectorAll(`[data-fav="${id}"]`).forEach((x) => { x.classList.toggle("on", !on); x.setAttribute("aria-pressed", String(!on)); });
    toast(on ? "Tirado dos seus favoritos." : "Adicionado aos seus favoritos.");
  });

  // ---------- Vitrine ----------
  function filtrar(lista) {
    const f = est.filtros, termos = semAcento(f.busca).replace(/@/g, " ").split(/\s+/).filter(Boolean);
    return lista.filter((i) => {
      if (f.uf && i.estado !== f.uf) return false;
      if (f.cidade && semAcento(i.cidade) !== semAcento(f.cidade)) return false;
      if (f.tipos.length && !f.tipos.some((t) => t === "ugc" ? ehUGC(i) : ehInfluencer(i))) return false;
      if (f.especies.length && f.especies.indexOf(i.especie) < 0) return false;
      if (f.cats.length && !f.cats.some((c) => (i.categorias || []).indexOf(c) >= 0)) return false;
      if (f.redes.length && !(i.redes || []).some((r) => f.redes.indexOf(r.rede) >= 0)) return false;
      if (termos.length) {
        const t = semAcento([i.nome_criador, i.nome_pet, i.dono && i.dono.usuario, i.dono && i.dono.nome, i.cidade, i.estado].concat(redesOrdem(i).map((r) => r.usuario)).join(" "));
        if (!termos.every((p) => t.indexOf(p) >= 0)) return false;
      }
      return true;
    });
  }
  const checks = (nome, mapa, marcados) => Object.keys(mapa).map((k) => `<label class="inf-check"><input type="checkbox" name="${nome}" value="${k}"${marcados.indexOf(k) >= 0 ? " checked" : ""}><span>${esc(mapa[k])}</span></label>`).join("");
  async function telaVitrine() {
    const lista = await carregarLista();
    const f = est.filtros;
    const ufs = [...new Set(lista.map((i) => i.estado))].sort();
    const cidadesDe = (uf) => [...new Set(lista.filter((i) => !uf || i.estado === uf).map((i) => i.cidade))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    tela.innerHTML = `<div class="inf-vitrine">
      <section class="inf-resultados">
        <header class="inf-res-topo">
          <div><h2>Encontre Pet Influencers e UGC Creators</h2><p>Descubra criadores por região, rede social, tipo de conteúdo e muito mais.</p></div>
          <div class="inf-res-acoes">
            <label class="inf-busca">${ICO.lupa}<span class="sr">Buscar por nome, pet, @ ou localização</span><input type="search" id="inf-busca" placeholder="Buscar por nome, pet, @ ou localização..." value="${esc(f.busca)}" autocomplete="off" enterkeyhint="search"></label>
            <button type="button" class="btn btn-sec inf-abrir-filtros" id="inf-abrir-filtros" aria-controls="inf-filtros" aria-expanded="false">${ICO.filtro}Filtros<span class="inf-n-filtros" id="inf-n-filtros"></span></button>
            <label class="inf-ordenar"><span class="inf-ordenar-rot">Ordenar por:</span><select id="inf-ordem"><option value="relevantes">Mais relevantes</option><option value="seguidores">Mais seguidores</option><option value="recentes">Mais recentes</option><option value="nome">Nome (A a Z)</option></select></label>
          </div>
        </header>
        <div class="inf-ativos" id="inf-ativos" hidden></div>
      <aside class="inf-filtros" id="inf-filtros" aria-label="Filtrar criadores">
          <div class="inf-filtros-topo"><h2>${ICO.filtro}Filtrar criadores</h2><button type="button" class="inf-fechar-filtros" id="inf-fechar-filtros" aria-label="Fechar filtros">×</button></div>
          <form id="inf-form-filtros"><div class="inf-filtros-campos">
            <fieldset><legend>${ICO.local}Localização</legend>
              <div class="inf-duas">
                <label class="sr" for="inf-f-uf">Estado</label>
                <select id="inf-f-uf" name="uf"><option value="">Selecione o estado</option>${ufs.map((u) => `<option${u === f.uf ? " selected" : ""}>${u}</option>`).join("")}</select>
                <label class="sr" for="inf-f-cidade">Cidade</label>
                <select id="inf-f-cidade" name="cidade"><option value="">Selecione a cidade</option>${cidadesDe(f.uf).map((c) => `<option${c === f.cidade ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
              </div>
            </fieldset>
            <fieldset><legend>${ICO.pessoas}Tipo de criador</legend>${checks("tipoc", { influencer: "Pet Influencer", ugc: "UGC Creator" }, f.tipos)}</fieldset>
            <fieldset><legend>${ICO.pata}Espécie do pet</legend>${checks("especie", ESPECIES, f.especies)}</fieldset>
            <fieldset><legend>${ICO.pessoas}Rede social</legend>${checks("redef", { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", facebook: "Facebook", kwai: "Kwai", outra: "Outras redes" }, f.redes)}</fieldset>
            <fieldset><legend>${ICO.filtro}Tipo de conteúdo</legend>${checks("cat", { rotina: "Rotina e cotidiano", dicas: "Dicas e cuidados", humor: "Humor e entretenimento", adestramento: "Adestramento", viagens: "Viagens e passeios", resenhas: "Resenhas de produtos", moda: "Moda e acessórios", alimentacao: "Alimentação", saude: "Saúde e bem-estar", outros: "Outros" }, f.cats)}</fieldset>
            </div>
            <div class="inf-filtros-botoes"><button type="submit" class="btn">Aplicar filtros</button><button type="button" class="btn btn-sec" id="inf-limpar">Limpar filtros</button></div>
          </form>
        </aside>
        <p class="inf-contagem" id="inf-contagem"></p>
        <div class="inf-grade" id="inf-grade"></div>
        <p class="inf-nota">Os números de seguidores são informados pelos próprios criadores e mostrados separadamente em cada rede.</p>
      </section>
    </div>`;
    const grade = $("inf-grade"), cont = $("inf-contagem"), form = $("inf-form-filtros");
    const pintar = () => {
      const maior = (i) => Math.max(0, ...(i.redes || []).map((r) => Number(r.seguidores) || 0));
      const ord = $("inf-ordem").value;
      const res = filtrar(lista).slice();
      if (ord === "seguidores") res.sort((a, b) => maior(b) - maior(a));
      else if (ord === "recentes") res.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
      else if (ord === "nome") res.sort((a, b) => a.nome_criador.localeCompare(b.nome_criador, "pt-BR"));
      const n = f.tipos.length + f.especies.length + f.cats.length + f.redes.length + (f.uf ? 1 : 0) + (f.cidade ? 1 : 0);
      $("inf-n-filtros").textContent = n || "";
      const chips = [];
      const chip = (grupo, val, txt) => chips.push(`<button type="button" class="inf-ativo" data-tirar="${grupo}" data-val="${esc(val)}" aria-label="Tirar o filtro ${esc(txt)}">${esc(txt)}<span aria-hidden="true">×</span></button>`);
      if (f.uf) chip("uf", f.uf, f.uf);
      if (f.cidade) chip("cidade", f.cidade, f.cidade);
      f.tipos.forEach((k) => chip("tipos", k, k === "ugc" ? "UGC Creator" : "Pet Influencer"));
      f.especies.forEach((k) => chip("especies", k, ESPECIES[k] || k));
      f.redes.forEach((k) => chip("redes", k, k === "outra" ? "Outras redes" : (REDES[k] || REDES.outra).nome));
      f.cats.forEach((k) => chip("cats", k, CATEGORIAS[k] || k));
      const at = $("inf-ativos");
      at.hidden = !chips.length;
      at.innerHTML = chips.join("") + (chips.length ? `<button type="button" class="inf-ativo-limpar" data-limpar-tudo><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/></svg>Limpar filtros</button>` : "");
      if (!lista.length) {
        cont.textContent = "";
        grade.innerHTML = `<div class="inf-vazio inf-vazio-grande">${ICO.pata}<h3>Seja o primeiro Pet Influencer da Abanô</h3><p>A vitrine está começando agora. Cadastre o seu perfil de criador e apareça aqui para toda a comunidade.</p><a class="btn" href="influencers.html?v=cadastro" data-ir="cadastro">Quero ser Pet Influencer</a></div>`;
        return;
      }
      cont.textContent = res.length === 1 ? "1 criador encontrado" : res.length.toLocaleString("pt-BR") + " criadores encontrados";
      grade.innerHTML = res.length ? res.map(cartao).join("") : `<div class="inf-vazio"><h3>Nenhum criador com esses filtros</h3><p>Tente outra cidade ou tire alguns filtros.</p><button type="button" class="btn btn-sec" data-limpar>Limpar filtros</button></div>`;
    };
    const lerForm = () => {
      f.uf = form.uf.value; f.cidade = form.cidade.value;
      f.tipos = [...form.querySelectorAll('input[name="tipoc"]:checked')].map((x) => x.value);
      f.especies = [...form.querySelectorAll('input[name="especie"]:checked')].map((x) => x.value);
      f.cats = [...form.querySelectorAll('input[name="cat"]:checked')].map((x) => x.value);
      f.redes = [...form.querySelectorAll('input[name="redef"]:checked')].map((x) => x.value);
    };
    const fecharGaveta = () => { $("inf-filtros").classList.remove("aberto"); $("inf-abrir-filtros").setAttribute("aria-expanded", "false"); document.body.classList.remove("inf-travado"); };
    $("inf-ativos").addEventListener("click", (e) => {
      if (e.target.closest("[data-limpar-tudo]")) { limpar(); return; }
      const b = e.target.closest("[data-tirar]"); if (!b) return;
      const g = b.dataset.tirar, val = b.dataset.val;
      if (g === "uf") { f.uf = ""; f.cidade = ""; } else if (g === "cidade") f.cidade = ""; else f[g] = f[g].filter((x) => x !== val);
      telaVitrine();
    });
    form.uf.addEventListener("change", () => {
      form.cidade.innerHTML = '<option value="">Selecione a cidade</option>' + cidadesDe(form.uf.value).map((c) => `<option>${esc(c)}</option>`).join("");
    });
    form.addEventListener("submit", (e) => { e.preventDefault(); lerForm(); pintar(); fecharGaveta(); });
    const limpar = () => { est.filtros = { uf: "", cidade: "", especies: [], cats: [], redes: [], tipos: [], busca: f.busca }; telaVitrine(); };
    $("inf-limpar").addEventListener("click", limpar);
    $("inf-ordem").value = f.ordem || "relevantes";
    $("inf-ordem").addEventListener("change", (e) => { f.ordem = e.target.value; pintar(); });
    // "Ver mais" nos tipos de conteúdo: mostra 5 e abre o resto
    const fsCat = form.querySelector('input[name="cat"]').closest("fieldset");
    const extras = [...fsCat.querySelectorAll(".inf-check")].slice(5);
    if (extras.length && !extras.some((x) => x.querySelector("input").checked)) {
      extras.forEach((x) => { x.hidden = true; });
      fsCat.insertAdjacentHTML("beforeend", `<button type="button" class="inf-ver-mais" aria-expanded="false">Ver mais <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>`);
      fsCat.querySelector(".inf-ver-mais").addEventListener("click", (e) => { extras.forEach((x) => { x.hidden = false; }); e.currentTarget.remove(); });
    }
    grade.addEventListener("click", (e) => { if (e.target.closest("[data-limpar]")) { est.filtros.busca = ""; limpar(); } });
    let pausa;
    $("inf-busca").addEventListener("input", (e) => { clearTimeout(pausa); pausa = setTimeout(() => { f.busca = e.target.value.trim(); pintar(); }, 200); });
    $("inf-abrir-filtros").addEventListener("click", () => {
      if ($("inf-filtros").classList.contains("aberto")) { fecharGaveta(); return; }
      $("inf-filtros").classList.add("aberto"); $("inf-abrir-filtros").setAttribute("aria-expanded", "true");
      if (matchMedia("(max-width:760px)").matches) document.body.classList.add("inf-travado");
    });
    $("inf-fechar-filtros").addEventListener("click", fecharGaveta);
    pintar();
  }

  // ---------- Favoritos ----------
  async function telaFavoritos() {
    document.title = "Favoritos | Pet Influencers Abanô";
    const voltar = `<a class="inf-voltar" href="influencers.html" data-ir="vitrine">${ICO.voltar}Vitrine de Influencers</a>`;
    if (!est.sessao) { tela.innerHTML = `${voltar}<div class="inf-vazio">${ICO.coracao}<h2>Entre para ver seus favoritos</h2><a class="btn" href="entrar.html?volta=${encodeURIComponent("/influencers.html?v=favoritos")}">Entrar</a></div>`; return; }
    const lista = (await carregarLista()).filter((i) => est.favs.has(i.perfil));
    tela.innerHTML = `${voltar}<section class="inf-favs"><header class="inf-res-topo"><div><h2>Meus favoritos</h2><p>Os criadores que você marcou com o coração.</p></div></header>
      ${lista.length ? `<div class="inf-grade">${lista.map(cartao).join("")}</div>` : `<div class="inf-vazio">${ICO.coracao}<h3>Nenhum favorito ainda</h3><p>Toque no coração dos cards da vitrine para guardar os criadores aqui.</p><a class="btn" href="influencers.html" data-ir="vitrine">Ver a vitrine</a></div>`}</section>`;
  }

  // ---------- Embaixadores ----------
  async function telaEmbaixadores() {
    const lista = (await carregarLista().catch(() => [])).filter((i) => i.embaixador);
    const BENEFICIOS = [
      ["Selo oficial de Embaixador Abanô", "Uma identificação exclusiva no perfil e na vitrine."],
      ["Destaque especial na plataforma", "Mais visibilidade para o seu perfil dentro da Abanô."],
      ["Divulgação nas redes da Abanô", "Seu conteúdo apresentado para a nossa comunidade."],
      ["Acesso antecipado a novidades", "Conheça e teste as novidades antes de todo mundo."],
      ["Campanhas institucionais", "Participe das campanhas e ações da Abanô."],
      ["Host em ações e eventos", "A possibilidade de apresentar ações e eventos futuros."],
      ["Convites para eventos", "Convites para os eventos promovidos pela Abanô."]
    ];
    tela.innerHTML = `<section class="inf-emb">
      <div class="inf-emb-intro">
        <span class="inf-emb-ico">${ICO.coroa}</span>
        <div><h2>Embaixadores Abanô</h2>
        <p>Os embaixadores ajudam a levar a Abanô para novas comunidades pet. Buscamos tutores de raças, espécies e regiões diferentes: o que conta é a sua ligação com a comunidade, não só o número de seguidores.</p>
        <p class="inf-emb-cta">${est.criador && est.criador.embaixador ? `<span class="inf-selo inf-selo-emb">${ICO.coroa}Você é Embaixador Abanô</span>` : `<a class="btn" href="influencers.html?v=candidatura" data-ir="candidatura">${ICO.coroa}Quero ser Embaixador</a><small>Para Pet Influencers cadastrados na Abanô.</small>`}</p></div>
      </div>
      <h3 class="inf-sub">Benefícios do programa</h3>
      <ul class="inf-beneficios">${BENEFICIOS.map(([t, d]) => `<li><span>${ICO.ok}</span><div><b>${esc(t)}</b><small>${esc(d)}</small></div></li>`).join("")}</ul>
      <h3 class="inf-sub">Nossos embaixadores</h3>
      ${lista.length ? `<div class="inf-grade">${lista.map(cartao).join("")}</div>` : `<div class="inf-vazio">${ICO.coroa}<h3>Os primeiros embaixadores serão anunciados em breve</h3><p>Pet Influencers cadastrados podem enviar a candidatura ao programa.</p><a class="btn" href="influencers.html?v=candidatura" data-ir="candidatura">Quero ser Embaixador</a></div>`}
    </section>`;
  }

  // ---------- Candidatura ao Programa de Embaixadores ----------
  const COMUNIDADES = { huskies: "Huskies", golden: "Golden Retrievers", spitz: "Spitz Alemão", srd: "Vira-lata (SRD)", border_collie: "Border Collies", bulldog_frances: "Bulldog Francês", outras_racas: "Outras raças de cães", gatos: "Gatos", outros_animais: "Outros animais" };
  const CANAIS = { instagram: "Instagram", tiktok: "TikTok", youtube: "YouTube", grupos: "Grupos e comunidades pet", eventos: "Eventos e encontros pet" };
  const ESP_PET = { cachorro: "Cachorro", gato: "Gato", ave: "Ave", pequeno_mamifero: "Pequeno mamífero", reptil: "Réptil", peixe: "Peixe", outro: "Outro" };
  const ST_CAND = { analise: ["Em análise", "A equipe da Abanô está avaliando a sua candidatura. Você recebe um aviso no sininho quando houver resposta."], aprovado: ["Aprovado", "Bem-vindo ao Programa de Embaixadores! O selo já aparece no seu perfil e a equipe vai entrar em contato sobre as próximas campanhas."], recusado: ["Não aprovado", "Desta vez a sua candidatura não foi aprovada. Continue criando e participando da comunidade: o programa vai abrir novas vagas."] };
  async function telaCandidatura() {
    document.title = "Quero ser Embaixador | Pet Influencers Abanô";
    const voltar = `<a class="inf-voltar" href="influencers.html?v=embaixadores" data-ir="embaixadores">${ICO.voltar}Embaixadores Abanô</a>`;
    const topo = `<header class="inf-cad-topo"><h1>Quero ser Embaixador Abanô</h1><p>Ajude a levar a Abanô para novas comunidades pet e faça parte do nosso programa de embaixadores.</p></header>`;
    const aviso = (titulo, texto, botao) => { tela.innerHTML = `${voltar}<section class="inf-cad inf-cand">${topo}<div class="inf-vazio">${ICO.coroa}<h2>${titulo}</h2><p>${texto}</p>${botao || ""}</div></section>`; };
    if (!est.sessao) return aviso("Entre para se candidatar", "A candidatura é feita com a sua conta da Abanô.", `<a class="btn" href="entrar.html?volta=${encodeURIComponent("/influencers.html?v=candidatura")}">Entrar</a>`);
    const c = est.criador;
    if (!c) return aviso("Primeiro faça o seu cadastro de Pet Influencer", "O programa é para Pet Influencers cadastrados na Abanô. Leva poucos minutos, e depois você volta aqui para se candidatar.", `<a class="btn" href="influencers.html?v=cadastro" data-ir="cadastro">Fazer meu cadastro</a>`);
    const uid = est.sessao.user.id;
    const cand = await sb.from("embaixador_candidaturas").select("*").eq("perfil", uid).maybeSingle();
    if (cand.error && !/does not exist|schema cache/i.test(cand.error.message || "")) throw cand.error;
    const ja = cand.data;
    if (ja) {
      const st = ST_CAND[ja.status] || ST_CAND.analise, dt = (d) => d ? new Date(d).toLocaleDateString("pt-BR") : "";
      const lista = (arr, mapa) => (arr || []).map((k) => `<li>${esc(mapa[k] || k)}</li>`).join("");
      tela.innerHTML = `${voltar}<section class="inf-cad inf-cand">${topo}
        <div class="inf-cand-status st-${esc(ja.status)}">
          <span class="inf-cand-selo">${ja.status === "aprovado" ? ICO.coroa : ja.status === "recusado" ? ICO.pata : ICO_MENU.estrela}${esc(st[0])}</span>
          <p>${esc(st[1])}</p>
          <small>Candidatura enviada em ${dt(ja.criado_em)}${ja.decidido_em && ja.status !== "analise" ? ` · respondida em ${dt(ja.decidido_em)}` : ""}</small>
        </div>
        <div class="inf-cand-resumo">
          <h2 class="inf-sub primeiro">Suas respostas</h2>
          <dl>
            <dt>Pet que representa você</dt><dd>${esc(ja.pet_nome || "-")}</dd>
            <dt>Comunidades</dt><dd><ul class="inf-cand-tags">${lista(ja.comunidades, COMUNIDADES)}${ja.outras_comunidades ? `<li>${esc(ja.outras_comunidades)}</li>` : ""}</ul></dd>
            <dt>Onde divulga</dt><dd><ul class="inf-cand-tags">${lista(ja.canais, CANAIS)}</ul></dd>
            <dt>Por que quer ser Embaixador</dt><dd>${esc(ja.motivo)}</dd>
            <dt>Como pretende divulgar</dt><dd>${esc(ja.como_ajudar)}</dd>
          </dl>
        </div>
      </section>`;
      return;
    }
    if (c.embaixador) return aviso("Você já é Embaixador Abanô", "O selo já aparece no seu perfil e na vitrine. Obrigado por representar a nossa comunidade!", `<a class="btn" href="influencers.html?v=embaixadores" data-ir="embaixadores">Ver os embaixadores</a>`);
    if (c.tipo_criador === "ugc") return aviso("O programa é para Pet Influencers", "Seu cadastro hoje é só de UGC Creator. Para se candidatar, atualize o cadastro para Pet Influencer ou \"Os dois\".", `<a class="btn" href="influencers.html?v=cadastro" data-ir="cadastro">Atualizar meu cadastro</a>`);
    const pets = await sb.from("pets").select("id,nome,especie,raca,foto_url").eq("dono", uid).order("criado_em");
    if (pets.error) throw pets.error;
    const meus = pets.data || [];
    if (!meus.length) return aviso("Cadastre o seu pet primeiro", "Na candidatura você escolhe qual pet representa você na Abanô. Cadastre pelo menos um pet em Minha conta e volte aqui.", `<a class="btn" href="conta.html#pets">Cadastrar meu pet</a>`);
    const opcao = (nome, mapa) => Object.keys(mapa).map((k) => `<label class="inf-op"><input type="checkbox" name="${nome}" value="${k}"><span>${esc(mapa[k])}</span></label>`).join("");
    tela.innerHTML = `${voltar}<section class="inf-cad inf-cand">${topo}
      <form id="inf-cand-form" class="inf-passo" novalidate>
        <fieldset><legend>Qual pet representa você na Abanô?</legend>
          <div class="inf-cand-pets">${meus.map((x, n) => `<label class="inf-cand-pet"><input type="radio" name="pet" value="${esc(x.id)}"${meus.length === 1 || n === 0 ? " checked" : ""}>
            ${fotoOk(x.foto_url) ? `<img src="${esc(x.foto_url)}" alt="" loading="lazy">` : `<span class="inf-sem-foto">${ICO.pata}</span>`}
            <span><b>${esc(x.nome)}</b><small>${esc([ESP_PET[x.especie], x.raca].filter(Boolean).join(" · "))}</small></span></label>`).join("")}</div>
        </fieldset>
        <fieldset><legend>Qual comunidade você tem mais facilidade de alcançar? <small>(marque quantas quiser)</small></legend>
          <div class="inf-ops">${opcao("comunidade", COMUNIDADES)}</div>
          <label class="inf-cand-outras"><span>Outras raças ou comunidades <small>(opcional)</small></span><input name="outras" maxlength="150" placeholder="Ex.: Shih Tzu, Pug, gatos persas, coelhos"></label>
        </fieldset>
        <fieldset><legend>Onde você consegue divulgar a Abanô?</legend>
          <div class="inf-ops">${opcao("canal", CANAIS)}</div>
        </fieldset>
        <div class="inf-campos">
          <label class="inf-col2">Por que gostaria de ser Embaixador Abanô?<textarea name="motivo" rows="3" minlength="15" maxlength="500" required></textarea><small><span data-conta="motivo">0</span>/500 · mínimo de 15 letras</small></label>
          <label class="inf-col2">Como pretende ajudar a divulgar a Abanô?<textarea name="como" rows="3" minlength="15" maxlength="500" required placeholder="Ex.: posts e stories com o meu pet, falar da Abanô no grupo da raça, levar a Abanô aos encontros da cidade"></textarea><small><span data-conta="como">0</span>/500 · mínimo de 15 letras</small></label>
        </div>
        <p class="inf-ajuda inf-cand-nota">Nome, foto, cidade e redes sociais vêm do seu cadastro de Pet Influencer, não precisa preencher de novo.</p>
        <p class="inf-erro" id="inf-cand-erro" role="alert" hidden></p>
        <div class="inf-cad-botoes"><button type="submit" class="btn">Enviar candidatura</button></div>
      </form>
    </section>`;
    const f = $("inf-cand-form"), erro = $("inf-cand-erro");
    f.addEventListener("input", (e) => { const t = e.target; if (t.tagName === "TEXTAREA") f.querySelector(`[data-conta="${t.name}"]`).textContent = t.value.trim().length; });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const marcados = (n) => [...f.querySelectorAll(`input[name="${n}"]:checked`)].map((x) => x.value);
      const pet = (f.querySelector('input[name="pet"]:checked') || {}).value, coms = marcados("comunidade"), canais = marcados("canal");
      const outras = f.outras.value.trim(), motivo = f.motivo.value.trim(), como = f.como.value.trim();
      const falha = !pet ? "Escolha o pet que representa você." : !coms.length && outras.length < 2 ? "Marque pelo menos uma comunidade ou escreva outra." : !canais.length ? "Marque pelo menos um lugar onde você divulga." : motivo.length < 15 ? "Conte um pouco mais por que quer ser Embaixador (mínimo de 15 letras)." : como.length < 15 ? "Conte um pouco mais como pretende divulgar (mínimo de 15 letras)." : "";
      erro.hidden = !falha; erro.textContent = falha;
      if (falha) { erro.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
      const b = f.querySelector('button[type="submit"]'); b.disabled = true; b.textContent = "Enviando…";
      const r = await sb.rpc("embaixador_candidatar", { p_pet: pet, p_comunidades: coms, p_outras: outras, p_canais: canais, p_motivo: motivo, p_como: como });
      if (r.error) { erro.hidden = false; erro.textContent = erroMsg(r.error); b.disabled = false; b.textContent = "Enviar candidatura"; return; }
      toast("Candidatura enviada! Avisaremos no sininho quando houver resposta.");
      window.scrollTo({ top: 0 });
      telaCandidatura();
    });
  }

  // ---------- Sobre ----------
  function telaSobre() {
    tela.innerHTML = `<section class="inf-sobre">
      <div class="inf-sobre-txt">
        <h2>Sobre o Programa</h2>
        <p><b>Pet Influencers Abanô</b> é um espaço criado para dar visibilidade aos criadores de conteúdo pet.</p>
        <p>Aqui, tutores e seus animais podem apresentar seus perfis, compartilhar suas histórias e fazer parte de uma rede de criadores apaixonados pelo universo animal.</p>
        <p>Queremos aproximar pessoas, valorizar talentos e abrir caminhos para futuras oportunidades entre criadores e marcas do mercado pet.</p>
        <p class="inf-sobre-frase">Todo pet tem uma história para contar. E a Abanô quer ajudar o mundo a conhecê-la.</p>
        <a class="btn btn-grande" href="influencers.html?v=cadastro" data-ir="cadastro">Quero fazer parte${ICO.seta}</a>
      </div>
      <ol class="inf-passos">
        <li><b>Cadastre seu perfil</b><span>Em Minha conta, ative "Sou Pet Influencer" e conte sobre você e o seu pet.</span></li>
        <li><b>Informe suas redes</b><span>Instagram, TikTok, YouTube e outras, com os seguidores de cada uma.</span></li>
        <li><b>Autorize a vitrine</b><span>Você escolhe se quer aparecer para todos e pode pausar quando quiser.</span></li>
        <li><b>Receba contatos</b><span>Empresas verificadas pela Abanô pedem contato. Você aceita ou recusa, e decide se libera seu e-mail e WhatsApp.</span></li>
      </ol>
      <div class="inf-sobre-txt inf-sobre-ugc">
        <h2>Pet Influencer ou UGC Creator?</h2>
        <p><b>Pet Influencer</b> publica conteúdo nas próprias redes, para os seus seguidores. A marca ganha alcance com a audiência do criador.</p>
        <p><b>UGC Creator</b> (conteúdo gerado por usuário) produz fotos e vídeos com o pet para a marca usar nos canais dela: anúncios, site, redes da empresa. O que importa é a qualidade do conteúdo, não o número de seguidores.</p>
        <p>No cadastro você escolhe um dos dois ou os dois. As marcas filtram a vitrine pelo tipo de criador e publicam oportunidades para cada perfil.</p>
      </div>
      <div class="inf-sobre-txt inf-sobre-empresas">
        <h2>Parcerias com marcas e empresas</h2>
        <p>Empresas e marcas do mercado pet podem <a href="influencers.html?v=empresa" data-ir="empresa">cadastrar-se</a>. A equipe da Abanô verifica cada cadastro antes de liberar os pedidos de contato.</p>
        <p>O WhatsApp e o e-mail dos criadores nunca ficam públicos. Eles só são liberados para uma empresa quando o criador aceita a solicitação e autoriza, e podem ser revogados depois.</p>
        <p>A negociação é livre entre as partes. A Abanô não cobra comissão e não intermedeia pagamentos ou contratos.</p>
        <p>Ao publicar um conteúdo patrocinado, identifique a publicidade de forma clara, por exemplo com #publi ou "parceria paga", como orientam o Conar e as próprias redes sociais.</p>
      </div>
    </section>`;
  }

  // ---------- Perfil público do criador ----------
  async function telaPerfil(usuario) {
    const p = await sb.from("perfis").select("id,usuario,nome,foto_url").eq("usuario", usuario).maybeSingle();
    const voltar = `<a class="inf-voltar" href="influencers.html" data-ir="vitrine">${ICO.voltar}Vitrine de Influencers</a>`;
    if (p.error) throw p.error;
    const naoAchou = () => { tela.innerHTML = `${voltar}<div class="inf-vazio"><h2>Perfil não encontrado</h2><p>Esse criador não está na vitrine agora.</p></div>`; document.title = "Pet Influencers | Abanô"; };
    if (!p.data || p.data.usuario === OFICIAL) { naoAchou(); return; }
    const r = await sb.from("influenciadores").select(SEL).eq("perfil", p.data.id).maybeSingle();
    if (r.error) throw r.error;
    const i = r.data, meu = est.sessao && p.data.id === est.sessao.user.id;
    if (!i || (!publico(i) && !meu)) { naoAchou(); return; }
    const [pets, ct] = await Promise.all([
      sb.from("pets").select("id,nome,especie,raca,foto_url").eq("dono", p.data.id).order("criado_em"),
      meu ? sb.from("influenciador_contatos").select("*").eq("perfil", p.data.id).maybeSingle() : Promise.resolve({ data: null })
    ]);
    const outros = (pets.data || []).filter((x) => x.id !== i.pet);
    const capa = fotoOk(i.foto_capa), av = fotoOk(p.data.foto_url) || fotoCard(i), fotoPet = fotoOk(i.pet_info && i.pet_info.foto_url) || fotoOk(i.foto_destaque);
    const c = meu ? ct.data : null;   // contato nunca é público: só o dono vê aqui
    const fav = est.favs.has(i.perfil);
    document.title = i.nome_criador + " | Pet Influencers Abanô";
    const faltam = faltasDe(i);
    const status = meu && !publico(i) ? `<p class="inf-aviso">${i.retirado ? "A equipe da Abanô tirou o seu perfil da vitrine." + (i.motivo_retirada ? " Motivo: " + esc(i.motivo_retirada) : "") : i.pausado ? "Seu perfil está pausado e não aparece na vitrine." : !i.vitrine ? "Seu cadastro está privado: só você vê esta página." : "Seu perfil ainda não aparece na vitrine. Para as empresas conhecerem você, falta " + listaFaltas(faltam) + "."} <a href="influencers.html?v=cadastro" data-ir="cadastro">${i.vitrine && faltam.length && !i.pausado && !i.retirado ? "Completar agora" : "Mudar"}</a></p>` : "";
    tela.innerHTML = `${voltar}${status}
    <article class="inf-perfil">
      <div class="inf-capa">${capa ? `<img src="${esc(capa)}" alt="" decoding="async">` : ""}</div>
      <header class="inf-perfil-topo">
        <span class="inf-perfil-av">${av ? `<img src="${esc(av)}" alt="">` : esc(i.nome_criador.charAt(0).toUpperCase())}</span>
        <div class="inf-perfil-nome">
          <h1>${esc(i.nome_criador)}</h1>
          <p class="inf-perfil-arroba"><a href="comunidade/?u=${esc(p.data.usuario)}">@${esc(p.data.usuario)}</a> na Comunidade Abanô</p>
          <p class="inf-local">${ICO.local}${esc(i.cidade)} - ${esc(i.estado)}</p>
          <div class="inf-perfil-selos">${selosCriador(i)}</div>
        </div>
        <div class="inf-perfil-acoes">
          ${meu ? `<a class="btn" href="influencers.html?v=cadastro" data-ir="cadastro">Editar meu cadastro</a>${!i.embaixador && i.tipo_criador !== "ugc" ? `<a class="btn btn-sec" href="influencers.html?v=candidatura" data-ir="candidatura">${ICO.coroa}Quero ser Embaixador</a>` : ""}` : `<button type="button" class="btn" id="inf-pedir">${ICO.pessoas}Tenho interesse em parceria</button>`}
          ${!meu && est.sessao ? `<button type="button" class="btn btn-sec inf-fav-perfil${fav ? " on" : ""}" data-fav="${esc(i.perfil)}" aria-pressed="${fav}">${ICO.coracao}<span>Favoritar</span></button>` : ""}
          <a class="btn btn-sec" href="comunidade/?u=${esc(p.data.usuario)}">Ver na Comunidade</a>
        </div>
      </header>
      <div class="inf-perfil-grade">
        <div class="inf-perfil-col">
          <section class="inf-bloco"><h2>Apresentação</h2><p class="inf-apresentacao">${esc(i.apresentacao)}</p>
            <ul class="inf-cats">${(i.categorias || []).map((k) => `<li>${esc(CATEGORIAS[k] || k)}</li>`).join("")}</ul>
            ${FREQUENCIAS[i.frequencia] ? `<p class="inf-freq">Publica: <b>${esc(FREQUENCIAS[i.frequencia])}</b></p>` : ""}
          </section>
          <section class="inf-bloco"><h2>Redes sociais</h2>
            <ul class="inf-redes-lista">${redesOrdem(i).map((r) => `<li><a href="${esc(r.link)}" target="_blank" rel="noopener nofollow ugc" class="r-${esc(r.rede)}"><span class="inf-rede-ico">${svgRede(r.rede)}</span><span class="inf-rede-txt"><b>${esc(nomeRede(r))}</b><small>@${esc(r.usuario)}</small></span>${ehInfluencer(i) ? `<span class="inf-rede-num"><b>${seguidores(r.seguidores)}</b><small>seguidores</small></span>` : ""}</a></li>`).join("")}</ul>
            ${ehInfluencer(i) ? '<p class="inf-nota">Números informados pelo criador.</p>' : ""}
          </section>
          ${ehUGC(i) ? `<section class="inf-bloco inf-ugc-bloco"><h2>Conteúdo UGC</h2><p>${esc(i.nome_criador)} produz fotos e vídeos com o pet para marcas usarem nos próprios canais.</p>${i.portfolio && /^https:\/\//.test(i.portfolio) ? `<a class="btn btn-sec" href="${esc(i.portfolio)}" target="_blank" rel="noopener nofollow ugc">Ver portfólio</a>` : ""}</section>` : ""}
        </div>
        <div class="inf-perfil-col">
          ${i.nome_pet ? `<section class="inf-bloco inf-pet-bloco"><h2>${i.especie === "cachorro_gato" ? "Os pets" : "O pet"}</h2>
            <div class="inf-pet-card">${fotoPet ? `<img src="${esc(fotoPet)}" alt="Foto de ${esc(i.nome_pet)}" loading="lazy">` : `<span class="inf-sem-foto">${ICO.pata}</span>`}<div><b>${esc(i.nome_pet)}</b><small>${esc(ESPECIES[i.especie] || "")}</small></div></div>
          </section>` : ""}
          ${outros.length ? `<section class="inf-bloco"><h2>Outros animais</h2><ul class="inf-outros">${outros.map((x) => `<li>${fotoOk(x.foto_url) ? `<img src="${esc(x.foto_url)}" alt="" loading="lazy">` : `<span class="inf-sem-foto">${ICO.pata}</span>`}<b>${esc(x.nome)}</b><small>${esc([ESPECIES[x.especie], x.raca].filter(Boolean).join(" · "))}</small></li>`).join("")}</ul></section>` : ""}
          ${c && (c.email || c.whatsapp || c.instagram) ? `<section class="inf-bloco"><h2>Contato comercial</h2><p class="inf-nota">Só você vê. Seu contato nunca fica público: ele é liberado apenas para as empresas cujas solicitações você aceitar e autorizar. <a href="influencers.html?v=parcerias" data-ir="parcerias">Minhas parcerias</a></p><ul class="inf-contato">
            ${c.email ? `<li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : ""}
            ${c.whatsapp ? `<li><a href="https://wa.me/55${esc(c.whatsapp.replace(/^55(?=\d{10,11}$)/, ""))}" target="_blank" rel="noopener">WhatsApp</a></li>` : ""}
            ${c.instagram ? `<li><a href="https://instagram.com/${esc(c.instagram.replace(/^@/, ""))}" target="_blank" rel="noopener">Direct do Instagram @${esc(c.instagram.replace(/^@/, ""))}</a></li>` : ""}
          </ul></section>` : ""}
        </div>
      </div>
    </article>`;
    if ($("inf-pedir")) $("inf-pedir").addEventListener("click", () => abrirPedido(i, p.data));
  }

  // ---------- Diálogo simples (pedido, aceite, avisos) ----------
  function dialogo(html, aoAbrir) {
    let d = $("inf-dialogo");
    if (d) d.remove();
    d = document.createElement("dialog");
    d.id = "inf-dialogo"; d.className = "inf-dialogo";
    d.innerHTML = `<button type="button" class="inf-dialogo-x" data-fechar aria-label="Fechar">×</button>${html}`;
    document.body.appendChild(d);
    d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); });
    d.addEventListener("close", () => d.remove());
    d.showModal();
    if (aoAbrir) aoAbrir(d);
    return d;
  }

  // ---------- "Tenho interesse em parceria" ----------
  async function abrirPedido(i, dono) {
    if (!est.sessao) {
      const volta = encodeURIComponent(location.pathname + location.search);
      dialogo(`<h2>Entre para pedir contato</h2><p>Empresas cadastradas e verificadas pela equipe da Abanô podem pedir contato com os Pet Influencers.</p><div class="inf-botoes"><a class="btn" href="entrar.html?volta=${volta}">Entrar</a><a class="btn btn-sec" href="cadastro.html?volta=${encodeURIComponent("/influencers.html?v=empresa")}">Criar conta grátis</a></div>`);
      return;
    }
    await carregarEmpresa();
    const e = est.empresa;
    if (!e) {
      dialogo(`<h2>Cadastre sua empresa</h2><p>Para pedir contato com ${esc(i.nome_criador)}, cadastre a sua empresa ou marca. A equipe da Abanô verifica o cadastro antes de liberar as solicitações.</p><div class="inf-botoes"><a class="btn" href="influencers.html?v=empresa" data-ir="empresa" data-fechar>Cadastrar minha empresa</a></div>`);
      return;
    }
    if (e.status !== "verificada") {
      const txt = e.status === "pendente" ? "O cadastro da sua empresa está em análise pela equipe da Abanô. Assim que for verificado, você poderá pedir contato com os criadores."
        : e.status === "recusada" ? "O cadastro da sua empresa não foi aprovado." + (e.motivo ? " Motivo: " + esc(e.motivo) + "." : "") + " Você pode corrigir os dados e enviar de novo."
        : "Sua empresa está suspensa e não pode enviar solicitações agora." + (e.motivo ? " Motivo: " + esc(e.motivo) + "." : "");
      dialogo(`<h2>${esc(ST_EMPRESA[e.status])}</h2><p>${txt}</p><div class="inf-botoes"><a class="btn btn-sec" href="influencers.html?v=empresa" data-ir="empresa" data-fechar>Ver cadastro da empresa</a></div>`);
      return;
    }
    if (dono.id === est.sessao.user.id) return;
    dialogo(`<h2>Tenho interesse em parceria</h2>
      <form id="inf-pedido" class="inf-pedido">
        <div class="inf-pedido-quem"><div><small>Empresa</small><b>${esc(e.nome)}</b></div><div><small>Pet Influencer</small><b>${esc(i.nome_criador)}</b></div></div>
        <label>Mensagem <small>(opcional)</small><textarea name="mensagem" rows="5" maxlength="1000">${esc(MSG_SUGERIDA)}</textarea></label>
        <p class="inf-nota">Sem valores, prazos ou entregas por aqui: se o criador aceitar, vocês conversam pelas Mensagens da Abanô e combinam tudo diretamente.</p>
        <p class="inf-erro" id="inf-pedido-erro" role="alert" hidden></p>
        <div class="inf-botoes"><button type="submit" class="btn">Enviar solicitação</button><button type="button" class="btn btn-sec" data-fechar>Cancelar</button></div>
      </form>`, (d) => {
      const f = d.querySelector("#inf-pedido");
      f.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const b = f.querySelector('button[type="submit"]'); b.disabled = true; b.textContent = "Enviando…";
        const r = await sb.rpc("parceria_solicitar", { p_influenciador: i.perfil, p_mensagem: f.mensagem.value.trim() || null });
        if (r.error) { b.disabled = false; b.textContent = "Enviar solicitação"; const er = d.querySelector("#inf-pedido-erro"); er.textContent = erroMsg(r.error); er.hidden = false; return; }
        const cod = r.data && r.data.codigo;
        d.querySelector("h2").textContent = "Solicitação enviada";
        f.outerHTML = `<p>${esc(i.nome_criador)} vai receber o seu pedido e pode aceitar ou recusar.${cod ? ` Código: <b>${esc(cod)}</b>.` : ""}</p><div class="inf-botoes"><a class="btn" href="influencers.html?v=parcerias" data-ir="parcerias" data-fechar>Acompanhar em Minhas parcerias</a></div>`;
      });
    });
  }

  // ---------- Cadastro "Sou Pet Influencer" ----------
  async function telaCadastro() {
    document.title = "Sou Pet Influencer | Abanô";
    if (!est.sessao) {
      const volta = encodeURIComponent("/influencers.html?v=cadastro");
      tela.innerHTML = `<div class="inf-vazio inf-vazio-grande">${ICO.pata}<h2>Entre para se cadastrar</h2><p>O cadastro de Pet Influencer fica ligado à sua conta da Abanô, com o seu perfil e os seus pets.</p><div class="inf-botoes"><a class="btn" href="entrar.html?volta=${volta}">Entrar</a><a class="btn btn-sec" href="cadastro.html?volta=${volta}">Criar conta grátis</a></div></div>`;
      return;
    }
    if (!est.eu) { tela.innerHTML = `<div class="inf-vazio"><h2>Complete o seu perfil</h2><p>Antes de se cadastrar, complete o seu perfil em Minha conta.</p><a class="btn" href="conta.html">Ir para Minha conta</a></div>`; return; }
    const uid = est.sessao.user.id;
    const [ri, rp, rc] = await Promise.all([
      sb.from("influenciadores").select("*, redes:influenciador_redes(*)").eq("perfil", uid).maybeSingle(),
      sb.from("pets").select("id,nome,especie,foto_url").eq("dono", uid).order("criado_em"),
      sb.from("influenciador_contatos").select("*").eq("perfil", uid).maybeSingle()
    ]);
    if (ri.error) throw ri.error;
    const atual = ri.data, pets = rp.data || [], contato = rc.data || {};
    const eu = est.eu, pet0 = pets[0];
    const tipoUrl = new URLSearchParams(location.search).get("tipo");
    const v = atual || {
      nome_criador: eu.nome, pet: pet0 ? pet0.id : null, nome_pet: pet0 ? pet0.nome : "", especie: pet0 && pet0.especie !== "outro" ? pet0.especie : "",
      tipo_criador: ["ugc", "ambos"].indexOf(tipoUrl) >= 0 ? tipoUrl : "influencer", portfolio: "", ugc: null,
      cidade: eu.cidade || "", estado: eu.estado || "", apresentacao: "", categorias: [], frequencia: "", parcerias_feitas: "", interesse_parcerias: "", segmentos: [], vitrine: null, pausado: false
    };
    if (v.tipo_criador !== "influencer") document.title = "Sou UGC Creator | Abanô";
    const u = v.ugc && typeof v.ugc === "object" ? v.ugc : {};
    // Portfólio: usa os links novos; se ainda não tiver, aproveita o link único antigo
    const portIni = u.portfolio && u.portfolio.length ? u.portfolio : v.portfolio ? [{ url: v.portfolio, titulo: "", categoria: "" }] : [];
    const todasRedes = atual && atual.redes ? atual.redes.slice().sort((a, b) => a.ordem - b.ordem) : [];
    const redes0 = todasRedes.length ? todasRedes : [{ rede: "instagram", usuario: "", link: "", seguidores: "" }];
    const redeDe = (k) => todasRedes.find((r) => r.rede === k);
    const radios = (nome, mapa, val) => Object.keys(mapa).map((k) => `<label class="inf-op"><input type="radio" name="${nome}" value="${k}"${val === k ? " checked" : ""} required><span>${esc(mapa[k])}</span></label>`).join("");
    const caixas = (nome, mapa, vals) => Object.keys(mapa).map((k) => `<label class="inf-op"><input type="checkbox" name="${nome}" value="${k}"${(vals || []).indexOf(k) >= 0 ? " checked" : ""}><span>${esc(mapa[k])}</span></label>`).join("");
    const ur = (campo) => radios("u_" + campo, UGC[campo], u[campo]);
    const uc = (campo) => caixas("u_" + campo, UGC[campo], u[campo]);
    const linhaRede = (r, n) => `<fieldset class="inf-rede-linha" data-rede-linha>
      <legend class="sr">Rede social ${n + 1}</legend>
      <label>Rede<select name="rede" required>${Object.keys(REDES).map((k) => `<option value="${k}"${r.rede === k ? " selected" : ""}>${REDES[k].nome}</option>`).join("")}</select></label>
      <label class="inf-nome-rede"${r.rede === "outra" ? "" : " hidden"}>Qual rede?<input name="nome_rede" maxlength="30" value="${esc(r.nome_rede || "")}"></label>
      <label>Nome de usuário<input name="usuario" maxlength="60" placeholder="@seuperfil" value="${esc(r.usuario ? "@" + r.usuario : "")}" required autocomplete="off"></label>
      <label class="inf-col2">Link do perfil<input name="link" type="url" maxlength="300" placeholder="${r.rede && r.rede !== "outra" && REDES[r.rede] ? REDES[r.rede].base : "https://"}seuperfil" value="${esc(r.link || "")}" required inputmode="url"></label>
      <label>Seguidores<input name="seguidores" type="text" inputmode="numeric" placeholder="Ex.: 12500" value="${r.seguidores === "" || r.seguidores == null ? "" : esc(r.seguidores)}" required></label>
      <button type="button" class="inf-tirar-rede" data-tirar-rede aria-label="Tirar esta rede">Tirar</button>
    </fieldset>`;
    const linhaPort = (p, n) => `<fieldset class="inf-port-linha" data-port-linha>
      <legend class="sr">Trabalho ${n + 1}</legend>
      <label class="inf-port-url">Link do conteúdo<input name="p_url" type="url" maxlength="300" inputmode="url" placeholder="https://drive.google.com/... ou link do vídeo" value="${esc(p.url || "")}" autocomplete="off"></label>
      <label>Título ou descrição<input name="p_titulo" maxlength="80" placeholder="Ex.: Unboxing de ração para filhotes" value="${esc(p.titulo || "")}"></label>
      <label>Categoria<select name="p_categoria"><option value="">Escolha</option>${Object.keys(UGC.port_cat).map((k) => `<option value="${k}"${p.categoria === k ? " selected" : ""}>${UGC.port_cat[k]}</option>`).join("")}</select></label>
      <button type="button" class="inf-tirar-rede" data-tirar-port aria-label="Tirar este link">Tirar</button>
    </fieldset>`;
    const campoRedeUGC = (k, rotulo) => { const r = redeDe(k); return `<label>${rotulo}<input name="u_${k}" maxlength="300" autocomplete="off" placeholder="@seuperfil ou link do perfil" value="${esc(r ? "@" + r.usuario : "")}"></label>`; };
    // Etapas: [chave, quem vê]. Pet Influencer continua com as 4 etapas de sempre.
    const PASSOS = [["sobre", "influencer ugc ambos"], ["habilidades", "ugc ambos"], ["universo", "ugc ambos"], ["redes", "influencer ambos"], ["portfolio", "ugc ambos"], ["conteudo", "influencer"], ["parcerias", "influencer ambos"], ["comercial", "ugc ambos"]];
    const fotoPetDe = (id) => { const x = pets.find((p) => p.id === id); return x ? fotoOk(x.foto_url) : null; };
    const faltamAtual = atual ? faltasVitrine(!!(fotoOk(atual.foto_destaque) || fotoPetDe(atual.pet) || fotoOk(eu.foto_url)), todasRedes.some((r) => r.usuario), temPortfolio(atual), atual.tipo_criador) : [];
    const publicoAgora = atual && atual.vitrine && !atual.pausado && !atual.retirado && !faltamAtual.length;
    tela.innerHTML = `<a class="inf-voltar" href="influencers.html" data-ir="vitrine">${ICO.voltar}Vitrine de Influencers</a>
    <section class="inf-cad">
      <header class="inf-cad-topo">
        <h1>${atual ? "Meu cadastro de criador" : "Sou Pet Influencer ou UGC Creator"}</h1>
        <p>${atual ? "Atualize seus dados e seus seguidores sempre que quiser." : "Conte sobre você e o seu pet. Leva uns 3 minutos e você pode editar depois."}</p>
        ${atual ? `<div class="inf-cad-status ${publicoAgora ? "ok" : ""}">
          <span>${atual.retirado ? "A equipe da Abanô tirou o seu perfil da vitrine." : publicoAgora ? "Seu perfil está na vitrine." : atual.pausado ? "Seu perfil está pausado." : !atual.vitrine ? "Seu cadastro está privado." : "Seu perfil ainda não aparece na vitrine: falta " + listaFaltas(faltamAtual) + "."}</span>
          <a href="influencers.html?u=${esc(eu.usuario)}" data-ir="perfil" data-u="${esc(eu.usuario)}">Ver meu perfil</a>
          ${atual.vitrine && !atual.retirado ? `<button type="button" class="btn btn-sec btn-peq" id="inf-pausar">${atual.pausado ? "Voltar para a vitrine" : "Pausar exibição"}</button>` : ""}
        </div>` : ""}
      </header>
      <ol class="inf-etapas" id="inf-etapas"></ol>
      <form id="inf-cad-form" novalidate>
        <div class="inf-passo" data-passo="sobre">
          <h2 data-mostra="influencer">Sobre o criador</h2><h2 data-mostra="ugc ambos">Sobre você</h2>
          <fieldset class="inf-tipo-criador"><legend>Como você quer participar?</legend>
            <div class="inf-tipos">${[["influencer", "Pet Influencer", "Publico conteúdo nas minhas redes, para os meus seguidores."], ["ugc", "UGC Creator", "Crio fotos e vídeos com pets e produtos para as marcas usarem nos canais delas. Não precisa ter seguidores nem experiência."], ["ambos", "Os dois", "Faço as duas coisas."]].map(([k, t, d]) => `<label class="inf-tipo"><input type="radio" name="tipo_criador" value="${k}"${(v.tipo_criador || "influencer") === k ? " checked" : ""}><span><b>${t}</b><small>${d}</small></span></label>`).join("")}</div>
          </fieldset>
          <div class="inf-campos">
            <label data-mostra="ugc ambos">Nome completo<input name="nome_completo" maxlength="120" autocomplete="name" value="${esc(contato.nome_completo || eu.nome || "")}"><small>Não aparece no seu perfil. Fica só com você e a equipe da Abanô.</small></label>
            <label><span data-mostra="influencer">Seu nome (tutor responsável pelo pet)</span><span data-mostra="ugc ambos">Nome profissional ou artístico</span><input name="nome_criador" maxlength="60" required value="${esc(v.nome_criador)}"><small data-mostra="influencer">O nome da pessoa que cuida do pet e conversa com as marcas. Ex.: Ana Souza</small><small data-mostra="ugc ambos">Como você quer aparecer na vitrine. Ex.: Ana Souza UGC</small></label>
            <label><span>Pet principal <small data-mostra="ugc">(opcional)</small></span><select name="pet"><option value="">${v.tipo_criador === "ugc" && !v.pet && atual ? "Nenhum ou vários pets" : "Outro pet ou vários pets"}</option>${pets.map((p) => `<option value="${esc(p.id)}" data-nome="${esc(p.nome)}" data-especie="${esc(p.especie)}"${v.pet === p.id ? " selected" : ""}>${esc(p.nome)}</option>`).join("")}</select><small>${pets.length ? "A foto e a espécie vêm do perfil do pet." : 'Você ainda não cadastrou pets. <a href="conta.html#pets">Cadastrar um pet</a>'}</small></label>
            <label><span><span data-mostra="influencer ambos">Nome do pet influencer</span><span data-mostra="ugc">Nome do pet</span> <small data-mostra="ugc">(opcional)</small></span><input name="nome_pet" maxlength="80" value="${esc(v.nome_pet || "")}"><small>O nome do pet que aparece nos conteúdos. Ex.: Lua, ou Thor e Mel</small></label>
            <fieldset class="inf-col2" data-mostra="influencer ambos"><legend>Espécie</legend><div class="inf-ops">${radios("especie", ESPECIES, v.especie)}</div></fieldset>
            <label>Cidade<input name="cidade" maxlength="80" required value="${esc(v.cidade)}" autocomplete="address-level2"></label>
            <label>Estado<select name="estado" required><option value="">Escolha</option>${UFS.map((x) => `<option${v.estado === x ? " selected" : ""}>${x}</option>`).join("")}</select></label>
            <label class="inf-col2"><span data-mostra="influencer">Apresentação</span><span data-mostra="ugc ambos">Breve apresentação profissional</span><textarea name="apresentacao" rows="4" minlength="20" maxlength="600" required>${esc(v.apresentacao)}</textarea><small><span id="inf-conta-apres">0</span>/600 · mínimo de 20 letras</small></label>
            <fieldset class="inf-col2" data-mostra="ugc ambos"><legend>Você aparece nos conteúdos que produz?</legend><div class="inf-ops">${ur("aparece")}</div></fieldset>
            <div class="inf-col2 inf-confianca">
              <span class="inf-confianca-ico" aria-hidden="true">🤝</span>
              <div><b>Mostre quem está por trás do pet</b>
                <p>A marca contrata você, o tutor, para produzir o conteúdo com o seu pet. Por isso, coloque <strong>uma foto sua</strong> e <strong>uma foto do pet</strong>: a empresa sabe com quem está fechando o trabalho e confia mais no seu perfil.</p></div>
            </div>
            <div class="inf-col2 inf-fotos-cad">
              <div class="inf-foto-campo${fotoOk(eu.foto_url) ? "" : " inf-foto-falta"}" id="campo-tutor"><b>Sua foto <small>(tutor responsável)</small></b><small>Uma foto em que dê para ver o seu rosto, de preferência com o pet. É a mesma foto da sua conta na Comunidade.</small>${fotoOk(eu.foto_url) ? "" : '<span class="inf-falta-tag">Falta a sua foto</span>'}
                <div class="inf-foto-prev" id="prev-tutor">${fotoOk(eu.foto_url) ? `<img src="${esc(eu.foto_url)}" alt="">` : ""}</div>
                <label class="btn btn-sec btn-peq">${fotoOk(eu.foto_url) ? "Trocar foto" : "Escolher foto"}<input type="file" accept="image/jpeg,image/png,image/webp,image/heic" data-foto="tutor" hidden></label></div>
              <div class="inf-foto-campo"><b>Foto do pet influencer</b><small>Só o pet. Aparece no card da vitrine. Sem ela, usamos a foto do perfil do pet.</small>
                <div class="inf-foto-prev" id="prev-destaque">${fotoOk(v.foto_destaque) ? `<img src="${esc(v.foto_destaque)}" alt="">` : ""}</div>
                <label class="btn btn-sec btn-peq">Escolher foto<input type="file" accept="image/jpeg,image/png,image/webp,image/heic" data-foto="destaque" hidden></label>${fotoOk(v.foto_destaque) ? ' <button type="button" class="btn btn-sec btn-peq" data-tirar-foto="destaque">Tirar</button>' : ""}</div>
              <div class="inf-foto-campo"><b>Foto de capa <small>(opcional)</small></b><small>Uma foto larga para o topo do seu perfil, como o pet passeando.</small>
                <div class="inf-foto-prev larga" id="prev-capa">${fotoOk(v.foto_capa) ? `<img src="${esc(v.foto_capa)}" alt="">` : ""}</div>
                <label class="btn btn-sec btn-peq">Escolher foto<input type="file" accept="image/jpeg,image/png,image/webp,image/heic" data-foto="capa" hidden></label>${fotoOk(v.foto_capa) ? ' <button type="button" class="btn btn-sec btn-peq" data-tirar-foto="capa">Tirar</button>' : ""}</div>
            </div>
          </div>
        </div>
        <div class="inf-passo" data-passo="habilidades" hidden>
          <h2>Suas habilidades</h2>
          <fieldset><legend>Você já produziu conteúdo UGC?</legend><div class="inf-ops">${ur("experiencia")}</div></fieldset>
          <fieldset><legend>Quais serviços você oferece? <small>Escolha um ou mais</small></legend><div class="inf-ops">${uc("servicos")}</div></fieldset>
          <fieldset><legend>Quais equipamentos possui? <small>Opcional, escolha um ou mais</small></legend><div class="inf-ops">${uc("equipamentos")}</div></fieldset>
          <fieldset><legend>Você edita seus próprios vídeos?</legend><div class="inf-ops">${ur("edita")}</div></fieldset>
        </div>
        <div class="inf-passo" data-passo="universo" hidden>
          <h2>Seu universo de conteúdo</h2>
          <fieldset><legend>Quais conteúdos consegue produzir? <small>Escolha um ou mais</small></legend><div class="inf-ops">${uc("conteudos")}</div></fieldset>
          <fieldset><legend>Com quais animais trabalha? <small>Escolha um ou mais</small></legend><div class="inf-ops">${uc("animais")}</div></fieldset>
          <fieldset><legend>Possui pets que participam das gravações?</legend><div class="inf-ops">${ur("pets_gravacao")}</div></fieldset>
        </div>
        <div class="inf-passo" data-passo="redes" hidden>
          <h2>Redes sociais</h2>
          <p class="inf-ajuda">Cadastre uma ou mais redes. Os seguidores de cada rede aparecem separados, nunca somados.</p>
          <div id="inf-redes-campos">${redes0.map(linhaRede).join("")}</div>
          <button type="button" class="btn btn-sec btn-peq" id="inf-mais-rede">+ Adicionar outra rede</button>
        </div>
        <div class="inf-passo" data-passo="portfolio" hidden>
          <h2 data-mostra="ugc">Portfólio e redes sociais</h2><h2 data-mostra="ambos">Meu Portfólio</h2>
          <h3 class="inf-sub primeiro" data-mostra="ugc">Meu Portfólio <small>Opcional</small></h3>
          <p class="inf-ajuda">Adicione até 5 links de trabalhos que você já fez: Google Drive, YouTube, Instagram, TikTok ou qualquer outro site. Está começando agora? Pode pular esta parte.</p>
          <div id="inf-port-campos">${portIni.map(linhaPort).join("")}</div>
          <button type="button" class="btn btn-sec btn-peq" id="inf-mais-port">+ Adicionar link de trabalho</button>
          <div data-mostra="ugc">
            <h3 class="inf-sub">Redes sociais <small>Opcional</small></h3>
            <div class="inf-campos">${campoRedeUGC("instagram", "Instagram profissional")}${campoRedeUGC("tiktok", "TikTok")}${campoRedeUGC("youtube", "YouTube")}</div>
          </div>
        </div>
        <div class="inf-passo" data-passo="conteudo" hidden>
          <h2>Conteúdo</h2>
          <fieldset><legend>Que conteúdos você produz? <small>Escolha um ou mais</small></legend><div class="inf-ops">${caixas("categorias", CATEGORIAS, v.categorias)}</div></fieldset>
          <fieldset id="inf-freq-campo"><legend>Com que frequência você publica?</legend><div class="inf-ops">${radios("frequencia", FREQUENCIAS, v.frequencia)}</div></fieldset>
        </div>
        <div class="inf-passo" data-passo="parcerias" hidden>
          <h2>Parcerias</h2>
          <fieldset><legend>Você já realizou parcerias com marcas?</legend><div class="inf-ops">${radios("parcerias_feitas", PARCERIAS_FEITAS, v.parcerias_feitas)}</div></fieldset>
          <fieldset><legend>Você tem interesse em receber propostas de parceria?</legend><div class="inf-ops">${radios("interesse_parcerias", INTERESSE, v.interesse_parcerias)}</div></fieldset>
          <fieldset><legend>Quais segmentos de marcas despertam seu interesse? <small>Opcional</small></legend><div class="inf-ops">${caixas("segmentos", SEGMENTOS, v.segmentos)}</div></fieldset>
        </div>
        <div class="inf-passo" data-passo="comercial" hidden>
          <h2>Disponibilidade comercial</h2>
          <fieldset><legend>Aceita produzir conteúdo para marcas de todo o Brasil?</legend><div class="inf-ops">${ur("abrangencia")}</div></fieldset>
          <fieldset><legend>Aceita receber produtos para produzir conteúdo?</legend><div class="inf-ops">${ur("recebe_produtos")}</div></fieldset>
          <fieldset><legend>Quais formatos de trabalho aceita? <small>Escolha um ou mais</small></legend><div class="inf-ops">${uc("formatos")}</div></fieldset>
        </div>
        <div id="inf-final">
          <fieldset><legend>Contato comercial <small>Opcional</small></legend>
            <div class="inf-campos">
              <label><span data-mostra="influencer">E-mail</span><span data-mostra="ugc ambos">E-mail comercial</span><input name="c_email" type="email" maxlength="120" value="${esc(contato.email || "")}" autocomplete="email"></label>
              <label><span data-mostra="influencer">WhatsApp</span><span data-mostra="ugc ambos">WhatsApp comercial</span><input name="c_whatsapp" type="tel" inputmode="tel" maxlength="20" placeholder="(21) 99999-9999" value="${esc(contato.whatsapp || "")}"></label>
              <label>Instagram Direct<input name="c_instagram" maxlength="60" placeholder="@seuperfil" value="${esc(contato.instagram ? "@" + contato.instagram.replace(/^@/, "") : "")}"></label>
            </div>
            <p class="inf-ajuda">Seu contato nunca aparece no perfil público. Ele só é liberado, uma empresa por vez, quando você aceita uma solicitação de parceria e autoriza. Você pode revogar depois.</p>
            <label class="inf-op inf-op-linha"><input type="checkbox" name="c_autoriza"${contato.autoriza_empresas ? " checked" : ""}><span>Deixar marcado, por padrão, liberar meu contato para as empresas cujas solicitações eu aceitar.</span></label>
          </fieldset>
          <fieldset class="inf-autorizacao"><legend>Autorização de exibição</legend>
            <p>Autorizo a Abanô a exibir meu perfil na vitrine pública de Pet Influencers.</p>
            <div class="inf-ops">
              <label class="inf-op"><input type="radio" name="vitrine" value="sim"${v.vitrine === true ? " checked" : ""}><span>Sim, quero aparecer na vitrine.</span></label>
              <label class="inf-op"><input type="radio" name="vitrine" value="nao"${v.vitrine === false ? " checked" : ""}><span>Não, desejo manter meu cadastro privado.</span></label>
            </div>
          </fieldset>
        </div>
        <p class="inf-erro" id="inf-cad-erro" role="alert" hidden></p>
        <div class="inf-cad-botoes">
          <button type="button" class="btn btn-sec" id="inf-anterior" hidden>Voltar</button>
          <button type="button" class="btn" id="inf-proximo">Continuar</button>
          <button type="submit" class="btn" id="inf-salvar" hidden>${atual ? "Salvar alterações" : "Concluir cadastro"}</button>
        </div>
        ${atual ? `<p class="inf-excluir"><button type="button" id="inf-excluir">Excluir meu cadastro de Pet Influencer</button><small>Sai da vitrine e apaga as redes e o contato. Sua conta e seus pets continuam.</small></p>` : ""}
      </form>
    </section>`;

    const form = $("inf-cad-form"), erro = $("inf-cad-erro");
    const fotos = { tutor: { atual: fotoOk(eu.foto_url), nova: null, tirar: false }, destaque: { atual: fotoOk(v.foto_destaque), nova: null, tirar: false }, capa: { atual: fotoOk(v.foto_capa), nova: null, tirar: false } };
    let passo = 1, ordem = [];
    const mostrarErro = (m, campo) => { erro.textContent = m; erro.hidden = !m; if (campo) { campo.focus(); campo.scrollIntoView({ block: "center", behavior: "smooth" }); } };
    const contaApres = () => { $("inf-conta-apres").textContent = form.apresentacao.value.trim().length; };
    form.apresentacao.addEventListener("input", contaApres); contaApres();
    form.pet.addEventListener("change", () => {
      const o = form.pet.selectedOptions[0];
      if (!o || !o.value) return;
      form.nome_pet.value = o.dataset.nome;
      const r = form.querySelector(`input[name="especie"][value="${o.dataset.especie === "outro" ? "outro" : o.dataset.especie}"]`);
      if (r) r.checked = true;
    });
    // Fotos (destaque e capa): prévia na hora, envio só ao salvar
    form.addEventListener("change", (e) => {
      const inp = e.target.closest("[data-foto]"); if (!inp || !inp.files[0]) return;
      const k = inp.dataset.foto, arq = inp.files[0];
      if (!/^image\//.test(arq.type) && !/\.heic$/i.test(arq.name)) { mostrarErro("Escolha uma foto (JPG, PNG, WEBP ou HEIC)."); return; }
      fotos[k].nova = arq; fotos[k].tirar = false;
      $("prev-" + k).innerHTML = `<img src="${URL.createObjectURL(arq)}" alt="">`;
      if (k === "tutor") { const c = $("campo-tutor"); c.classList.remove("inf-foto-falta"); const t = c.querySelector(".inf-falta-tag"); if (t) t.remove(); }
    });
    form.addEventListener("click", (e) => {
      const b = e.target.closest("[data-tirar-foto]"); if (!b) return;
      const k = b.dataset.tirarFoto; fotos[k].nova = null; fotos[k].tirar = true; $("prev-" + k).innerHTML = ""; b.remove();
    });
    // Redes: adicionar, tirar e mostrar "Qual rede?" quando for "Outra"
    $("inf-mais-rede").addEventListener("click", () => {
      const box = $("inf-redes-campos");
      if (box.children.length >= 8) { mostrarErro("Até 8 redes sociais."); return; }
      const usadas = [...box.querySelectorAll('select[name="rede"]')].map((s) => s.value);
      const livre = Object.keys(REDES).find((k) => k !== "outra" && usadas.indexOf(k) < 0) || "outra";
      box.insertAdjacentHTML("beforeend", linhaRede({ rede: livre, usuario: "", link: "", seguidores: "" }, box.children.length));
      box.lastElementChild.querySelector('input[name="usuario"]').focus();
    });
    $("inf-redes-campos").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tirar-rede]"); if (!b) return;
      const box = $("inf-redes-campos");
      if (box.children.length === 1) { mostrarErro("Mantenha pelo menos uma rede social."); return; }
      b.closest("[data-rede-linha]").remove();
    });
    $("inf-redes-campos").addEventListener("change", (e) => {
      const s = e.target.closest('select[name="rede"]'); if (!s) return;
      const l = s.closest("[data-rede-linha]");
      l.querySelector(".inf-nome-rede").hidden = s.value !== "outra";
      const link = l.querySelector('input[name="link"]');
      link.placeholder = s.value === "outra" ? "https://" : REDES[s.value].base + "seuperfil";
    });
    // Ao digitar o @, sugere o link (só se o link ainda estiver vazio)
    $("inf-redes-campos").addEventListener("blur", (e) => {
      const x = e.target.closest('input[name="usuario"]'); if (!x) return;
      const l = x.closest("[data-rede-linha]"), rede = l.querySelector('select[name="rede"]').value, link = l.querySelector('input[name="link"]');
      const nome = x.value.trim().replace(/^@/, "");
      if (nome && !link.value.trim() && rede !== "outra") link.value = REDES[rede].base + nome;
    }, true);
    // Portfólio: até 5 links, todos opcionais
    const atualizarMaisPort = () => { $("inf-mais-port").hidden = $("inf-port-campos").children.length >= 5; };
    $("inf-mais-port").addEventListener("click", () => {
      const box = $("inf-port-campos");
      if (box.children.length >= 5) return;
      box.insertAdjacentHTML("beforeend", linhaPort({}, box.children.length));
      box.lastElementChild.querySelector('input[name="p_url"]').focus();
      atualizarMaisPort();
    });
    $("inf-port-campos").addEventListener("click", (e) => {
      const b = e.target.closest("[data-tirar-port]"); if (!b) return;
      b.closest("[data-port-linha]").remove(); atualizarMaisPort();
    });
    atualizarMaisPort();

    const numero = (s) => { const t = String(s || "").trim().toLowerCase().replace(/\s/g, ""); const m = /^(\d+(?:[.,]\d+)?)(mil|k|mi|m)?$/.exec(t.replace(/\.(?=\d{3}(\D|$))/g, "")); if (!m) return NaN; let n = parseFloat(m[1].replace(",", ".")); if (m[2] === "mil" || m[2] === "k") n *= 1e3; if (m[2] === "mi" || m[2] === "m") n *= 1e6; return Math.round(n); };
    const val0 = (nome) => { const r = form.querySelector(`input[name="${nome}"]:checked`); return r ? r.value : null; };
    const marcado = (nome) => form.querySelector(`input[name="${nome}"]:checked`);
    const primeiro = (nome) => form.querySelector(`input[name="${nome}"]`);
    const tipoAtual = () => val0("tipo_criador") || "influencer";
    const linkHttps = (inp) => { let s = inp.value.trim(); if (!s) return ""; if (!/^https?:\/\//i.test(s)) s = "https://" + s; s = s.replace(/^http:\/\//i, "https://"); inp.value = s; return s; };
    // Instagram, TikTok e YouTube do UGC: aceita @usuario ou o link do perfil
    const DOM_REDE = { instagram: ["instagram.com"], tiktok: ["tiktok.com"], youtube: ["youtube.com", "youtu.be"] };
    const lerRede = (k, texto) => {
      const s = String(texto || "").trim(); if (!s) return null;
      if (/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}\//i.test(s)) {
        let lk = s.replace(/^http:\/\//i, "https://"); if (!/^https:\/\//i.test(lk)) lk = "https://" + lk;
        const dom = ((/^https:\/\/(?:www\.|m\.|vm\.)?([^/?#]+)/i.exec(lk) || [])[1] || "").toLowerCase();
        if (DOM_REDE[k].indexOf(dom) < 0) return { erro: "Esse link não é do " + REDES[k].nome + "." };
        const usuario = ((/^https:\/\/[^/]+\/(?:c\/|user\/)?@?([^/?#]+)/i.exec(lk) || [])[1] || "");
        if (!usuario) return { erro: "Confira o link do " + REDES[k].nome + "." };
        return { usuario: usuario.slice(0, 60), link: lk.slice(0, 300) };
      }
      const usuario = s.replace(/^@/, "");
      if (!/^[\w.-]{1,60}$/.test(usuario)) return { erro: "Escreva o @ do " + REDES[k].nome + " ou cole o link do perfil." };
      const ant = redeDe(k);
      return { usuario, link: ant && ant.usuario === usuario ? ant.link : REDES[k].base + usuario };
    };
    function validarFinal() {
      const em = form.c_email.value.trim();
      if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return mostrarErro("Confira o e-mail de contato.", form.c_email), false;
      const wz = form.c_whatsapp.value.replace(/\D/g, "");
      if (wz && (wz.length < 10 || wz.length > 13)) return mostrarErro("Confira o WhatsApp com DDD.", form.c_whatsapp), false;
      if (!marcado("vitrine")) return mostrarErro("Responda se você autoriza aparecer na vitrine pública.", primeiro("vitrine")), false;
      return true;
    }
    function validar(n) {
      mostrarErro("");
      const k = ordem[n - 1], t = tipoAtual(), comUGC = t !== "influencer";
      if (k === "sobre") {
        if (comUGC && form.nome_completo.value.trim().length < 3) return mostrarErro("Escreva o seu nome completo.", form.nome_completo), false;
        if (form.nome_criador.value.trim().length < 2) return mostrarErro(comUGC ? "Escreva o seu nome profissional ou artístico (pelo menos 2 letras)." : "Escreva o nome do criador (pelo menos 2 letras).", form.nome_criador), false;
        if (t !== "ugc" && !form.nome_pet.value.trim()) return mostrarErro("Escreva o nome do pet.", form.nome_pet), false;
        if (t !== "ugc" && !marcado("especie")) return mostrarErro("Escolha a espécie.", primeiro("especie")), false;
        if (form.cidade.value.trim().length < 2) return mostrarErro("Escreva a cidade.", form.cidade), false;
        if (!form.estado.value) return mostrarErro("Escolha o estado.", form.estado), false;
        if (form.apresentacao.value.trim().length < 20) return mostrarErro("Escreva uma apresentação com pelo menos 20 letras.", form.apresentacao), false;
        if (comUGC && !marcado("u_aparece")) return mostrarErro("Responda se você aparece nos conteúdos.", primeiro("u_aparece")), false;
      }
      if (k === "habilidades") {
        if (!marcado("u_experiencia")) return mostrarErro("Responda se você já produziu conteúdo UGC.", primeiro("u_experiencia")), false;
        if (!marcado("u_servicos")) return mostrarErro("Escolha pelo menos um serviço que você oferece.", primeiro("u_servicos")), false;
        if (!marcado("u_edita")) return mostrarErro("Responda se você edita os seus vídeos.", primeiro("u_edita")), false;
      }
      if (k === "universo") {
        if (!marcado("u_conteudos")) return mostrarErro("Escolha pelo menos um tipo de conteúdo.", primeiro("u_conteudos")), false;
        if (!marcado("u_animais")) return mostrarErro("Escolha com quais animais você trabalha.", primeiro("u_animais")), false;
        if (!marcado("u_pets_gravacao")) return mostrarErro("Responda se você tem pets que participam das gravações.", primeiro("u_pets_gravacao")), false;
      }
      if (k === "redes") {
        for (const l of form.querySelectorAll("[data-rede-linha]")) {
          const rede = l.querySelector('select[name="rede"]').value, us = l.querySelector('input[name="usuario"]'), link = l.querySelector('input[name="link"]'), sg = l.querySelector('input[name="seguidores"]'), nr = l.querySelector('input[name="nome_rede"]');
          if (rede === "outra" && nr.value.trim().length < 2) return mostrarErro("Diga o nome da rede social.", nr), false;
          if (!us.value.trim().replace(/^@/, "")) return mostrarErro("Escreva o nome de usuário da rede.", us), false;
          const lk = linkHttps(link);
          if (!/^https:\/\/\S+\.\S+/.test(lk)) return mostrarErro("Cole o link completo do perfil.", link), false;
          const dom = (/^https:\/\/(?:www\.|m\.|vm\.)?([^/?#]+)/i.exec(lk) || [])[1] || "";
          const okDom = { instagram: ["instagram.com"], tiktok: ["tiktok.com"], youtube: ["youtube.com", "youtu.be"], facebook: ["facebook.com", "fb.com"], kwai: ["kwai.com", "kw.ai"] }[rede];
          if (okDom && okDom.indexOf(dom.toLowerCase()) < 0) return mostrarErro("Esse link não é do " + REDES[rede].nome + ".", link), false;
          const ns = numero(sg.value);
          if (!(ns >= 0)) return mostrarErro("Escreva a quantidade de seguidores só com números. Ex.: 12500 ou 12,5 mil.", sg), false;
        }
      }
      if (k === "portfolio") {
        for (const l of form.querySelectorAll("[data-port-linha]")) {
          const url = l.querySelector('input[name="p_url"]'), tit = l.querySelector('input[name="p_titulo"]'), cat = l.querySelector('select[name="p_categoria"]');
          if (!url.value.trim() && !tit.value.trim() && !cat.value) continue; // linha vazia: ignora
          const lk = linkHttps(url);
          if (!lk) return mostrarErro("Cole o link do trabalho (ou tire esta linha).", url), false;
          if (!/^https:\/\/\S+\.\S+$/.test(lk)) return mostrarErro("Cole o link completo do trabalho.", url), false;
          if (tit.value.trim().length < 2) return mostrarErro("Escreva um título ou descrição para o link.", tit), false;
          if (!cat.value) return mostrarErro("Escolha a categoria do conteúdo.", cat), false;
        }
        if (t === "ugc") for (const r of ["instagram", "tiktok", "youtube"]) {
          const x = lerRede(r, form["u_" + r].value);
          if (x && x.erro) return mostrarErro(x.erro, form["u_" + r]), false;
        }
      }
      if (k === "conteudo") {
        if (!marcado("categorias")) return mostrarErro("Escolha pelo menos um tipo de conteúdo.", primeiro("categorias")), false;
        if (!marcado("frequencia")) return mostrarErro("Escolha com que frequência você publica.", primeiro("frequencia")), false;
      }
      if (k === "parcerias") {
        if (t === "ambos" && !marcado("frequencia")) return mostrarErro("Escolha com que frequência você publica.", primeiro("frequencia")), false;
        if (!marcado("parcerias_feitas")) return mostrarErro("Responda se você já fez parcerias com marcas.", primeiro("parcerias_feitas")), false;
        if (!marcado("interesse_parcerias")) return mostrarErro("Responda se você tem interesse em parcerias.", primeiro("interesse_parcerias")), false;
        if (t === "influencer" && !validarFinal()) return false;
      }
      if (k === "comercial") {
        if (!marcado("u_abrangencia")) return mostrarErro("Responda se você aceita marcas de todo o Brasil.", primeiro("u_abrangencia")), false;
        if (!marcado("u_recebe_produtos")) return mostrarErro("Responda se você aceita receber produtos.", primeiro("u_recebe_produtos")), false;
        if (!marcado("u_formatos")) return mostrarErro("Escolha pelo menos um formato de trabalho.", primeiro("u_formatos")), false;
        if (!validarFinal()) return false;
      }
      return true;
    }
    const NOMES_ETAPA = (t) => ({ sobre: t === "influencer" ? "Sobre o criador" : "Sobre você", habilidades: "Habilidades", universo: "Seu conteúdo", redes: "Redes sociais", portfolio: t === "ugc" ? "Portfólio e redes" : "Portfólio", conteudo: "Conteúdo", parcerias: "Parcerias", comercial: "Disponibilidade" });
    // Mostra as perguntas certas para Pet Influencer, UGC Creator ou os dois
    function aplicarTipo() {
      const t = tipoAtual();
      form.querySelectorAll("[data-mostra]").forEach((el) => { el.hidden = el.dataset.mostra.split(" ").indexOf(t) < 0; });
      ordem = PASSOS.filter((p) => p[1].split(" ").indexOf(t) >= 0).map((p) => p[0]);
      form.querySelector(`[data-passo="${t === "influencer" ? "parcerias" : "comercial"}"]`).appendChild($("inf-final"));
      const freq = $("inf-freq-campo");
      if (t === "ambos") form.querySelector('[data-passo="parcerias"] h2').after(freq); else form.querySelector('[data-passo="conteudo"]').appendChild(freq);
      form.apresentacao.placeholder = t === "influencer" ? "Conte quem são você e o seu pet e que tipo de conteúdo vocês fazem." : "Conte quem você é, que tipo de conteúdo produz e como pode ajudar as marcas.";
      const nomes = NOMES_ETAPA(t), et = $("inf-etapas");
      et.style.setProperty("--n", ordem.length);
      et.classList.toggle("muitas", ordem.length > 4);
      et.innerHTML = ordem.map((k, i) => `<li data-etapa="${i + 1}"><span>${i + 1}</span>${nomes[k]}</li>`).join("");
    }
    function irPasso(n, rolar) {
      passo = n;
      const chave = ordem[n - 1], ultimo = ordem.length;
      form.querySelectorAll("[data-passo]").forEach((d) => { d.hidden = d.dataset.passo !== chave; });
      $("inf-etapas").querySelectorAll("li").forEach((li) => { const k = Number(li.dataset.etapa); li.classList.toggle("feito", k < n); if (k === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); });
      $("inf-anterior").hidden = n === 1; $("inf-proximo").hidden = n === ultimo; $("inf-salvar").hidden = n !== ultimo;
      if (rolar !== false) $("inf-etapas").scrollIntoView({ block: "start", behavior: "smooth" });
      const atualLi = $("inf-etapas").querySelector("li[aria-current]");
      if (atualLi && $("inf-etapas").classList.contains("muitas")) atualLi.scrollIntoView({ block: "nearest", inline: "center" });
    }
    form.addEventListener("change", (e) => { if (e.target.name === "tipo_criador") { mostrarErro(""); aplicarTipo(); irPasso(1, false); } });
    aplicarTipo(); irPasso(1, false);
    $("inf-proximo").addEventListener("click", () => { if (validar(passo)) irPasso(passo + 1); });
    $("inf-anterior").addEventListener("click", () => { mostrarErro(""); irPasso(passo - 1); });
    // Clicar numa etapa já feita volta para ela
    $("inf-etapas").addEventListener("click", (e) => {
      const li = e.target.closest("li"); if (!li) return;
      const k = Number(li.dataset.etapa);
      if (k < passo) irPasso(k);
      else if (k > passo) { for (let x = passo; x < k; x++) if (!validar(x)) { irPasso(x); return; } irPasso(k); }
    });

    // O que ainda falta para aparecer na vitrine, olhando o que está preenchido agora no formulário
    function faltasForm() {
      const t = tipoAtual();
      const temFoto = !!(fotos.destaque.nova || fotos.tutor.nova || (fotos.destaque.atual && !fotos.destaque.tirar) || fotoPetDe(form.pet.value) || fotoOk(eu.foto_url));
      let temRede, temPort = [...form.querySelectorAll("[data-port-linha] input[name=p_url]")].some((x) => x.value.trim());
      if (t === "ugc") temRede = ["instagram", "tiktok", "youtube"].some((k) => { const x = lerRede(k, form["u_" + k].value); return x && !x.erro; }) || todasRedes.some((r) => ["instagram", "tiktok", "youtube"].indexOf(r.rede) < 0);
      else temRede = [...form.querySelectorAll('[data-rede-linha] input[name="usuario"]')].some((x) => x.value.trim().replace(/^@/, ""));
      return faltasVitrine(temFoto, temRede, temPort, t);
    }
    // Leva a pessoa direto ao campo que falta
    function irParaFalta(k) {
      const t = tipoAtual();
      if (k === "foto") { irPasso(1, false); const c = form.querySelector(".inf-fotos-cad"); c.scrollIntoView({ block: "center", behavior: "smooth" }); c.classList.add("inf-destacar"); setTimeout(() => c.classList.remove("inf-destacar"), 2500); return; }
      const n = ordem.indexOf(t === "ugc" ? "portfolio" : "redes") + 1;
      irPasso(n);
      const campo = t === "ugc" ? form.u_instagram : form.querySelector('[data-rede-linha] input[name="usuario"]');
      if (campo) setTimeout(() => campo.focus(), 300);
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      for (let x = 1; x <= ordem.length; x++) if (!validar(x)) { irPasso(x); return; }
      const faltam = val0("vitrine") === "sim" ? faltasForm() : [];
      if (faltam.length) {
        dialogo(`<h2>Falta pouco para você aparecer na vitrine</h2>
          <p>Seu cadastro só vai aparecer na vitrine depois que todas as informações estiverem preenchidas. Assim as empresas conseguem conhecer você e o seu pet.</p>
          <p><b>Ainda falta:</b> ${esc(listaFaltas(faltam))}.</p>
          <div class="inf-botoes"><button type="button" class="btn" data-agora>Preencher agora</button><button type="button" class="btn btn-sec" data-depois>Preencher depois</button></div>`, (d) => {
          d.querySelector("[data-agora]").addEventListener("click", () => { d.close(); irParaFalta(faltam[0]); });
          d.querySelector("[data-depois]").addEventListener("click", () => { d.close(); salvar(faltam); });
        });
        return;
      }
      salvar(faltam);
    });
    async function salvar(faltam) {
      const botao = $("inf-salvar"); botao.disabled = true; botao.textContent = "Salvando…";
      const enviadas = [];
      try {
        const urls = {};
        // Foto do tutor: vira a foto da conta (a mesma da Comunidade)
        if (fotos.tutor.nova) {
          const url = await C.enviarFoto(uid, "perfil", fotos.tutor.nova); enviadas.push(url);
          const rp = await sb.from("perfis").update({ foto_url: url }).eq("id", uid);
          if (rp.error) throw rp.error;
          if (fotos.tutor.atual) C.apagarFoto(fotos.tutor.atual);
          fotos.tutor.atual = url; fotos.tutor.nova = null; enviadas.pop(); eu.foto_url = url;
        }
        for (const k of ["destaque", "capa"]) {
          if (fotos[k].nova) { urls[k] = await C.enviarFoto(uid, "influencer", fotos[k].nova); enviadas.push(urls[k]); }
          else urls[k] = fotos[k].tirar ? null : fotos[k].atual;
        }
        const val = (n) => { const r = form.querySelector(`input[name="${n}"]:checked`); return r ? r.value : null; };
        const lista = (n) => [...form.querySelectorAll(`input[name="${n}"]:checked`)].map((x) => x.value);
        const t = tipoAtual(), comUGC = t !== "influencer";
        const dados = {
          perfil: uid, tipo_criador: t, portfolio: v.portfolio || null, nome_criador: form.nome_criador.value.trim(), pet: form.pet.value || null, nome_pet: form.nome_pet.value.trim() || null,
          especie: val("especie"), cidade: form.cidade.value.trim(), estado: form.estado.value, apresentacao: form.apresentacao.value.trim(),
          foto_destaque: urls.destaque, foto_capa: urls.capa, categorias: lista("categorias"), frequencia: val("frequencia"),
          parcerias_feitas: val("parcerias_feitas"), interesse_parcerias: val("interesse_parcerias"), segmentos: lista("segmentos"),
          vitrine: val("vitrine") === "sim"
        };
        if (comUGC) {
          const port = [...form.querySelectorAll("[data-port-linha]")].map((l) => ({
            url: l.querySelector('input[name="p_url"]').value.trim(), titulo: l.querySelector('input[name="p_titulo"]').value.trim(), categoria: l.querySelector('select[name="p_categoria"]').value
          })).filter((p) => p.url).slice(0, 5);
          dados.ugc = {
            aparece: val("u_aparece"), experiencia: val("u_experiencia"), servicos: lista("u_servicos"), equipamentos: lista("u_equipamentos"), edita: val("u_edita"),
            conteudos: lista("u_conteudos"), animais: lista("u_animais"), pets_gravacao: val("u_pets_gravacao"), portfolio: port,
            abrangencia: val("u_abrangencia"), recebe_produtos: val("u_recebe_produtos"), formatos: lista("u_formatos")
          };
          dados.portfolio = port.length ? port[0].url : null; // o botão "Ver portfólio" do perfil usa o primeiro link
          dados.categorias = [...new Set(dados.ugc.conteudos.map((c) => UGC_CAT[c]))]; // mantém os filtros da vitrine
        }
        if (t === "ugc") {
          // Só UGC: espécie e interesse vêm das respostas novas; o resto já cadastrado é preservado
          const an = dados.ugc.animais, cao = an.indexOf("cachorros") >= 0, gato = an.indexOf("gatos") >= 0;
          dados.especie = cao && gato ? "cachorro_gato" : cao ? "cachorro" : gato ? "gato" : "outro";
          const f = dados.ugc.formatos, permuta = f.indexOf("permuta") >= 0, pago = f.some((x) => x !== "permuta");
          dados.interesse_parcerias = permuta && pago ? "ambas" : permuta ? "permutas" : "pagas";
          dados.frequencia = v.frequencia || null; dados.parcerias_feitas = v.parcerias_feitas || null; dados.segmentos = v.segmentos || [];
        }
        const r1 = atual ? await sb.from("influenciadores").update(dados).eq("perfil", uid) : await sb.from("influenciadores").insert(dados);
        if (r1.error) throw r1.error;
        // Redes: substitui todas pelas do formulário
        let redes;
        if (t === "ugc") {
          const fixas = ["instagram", "tiktok", "youtube"];
          const novas = fixas.map((k) => { const x = lerRede(k, form["u_" + k].value); if (!x) return null; const ant = redeDe(k); return { rede: k, nome_rede: null, usuario: x.usuario, link: x.link, seguidores: ant ? ant.seguidores : 0 }; }).filter(Boolean);
          const outras = todasRedes.filter((r) => fixas.indexOf(r.rede) < 0).map((r) => ({ rede: r.rede, nome_rede: r.nome_rede, usuario: r.usuario, link: r.link, seguidores: r.seguidores }));
          redes = novas.concat(outras).map((r, n) => ({ perfil: uid, ...r, ordem: n }));
        } else {
          redes = [...form.querySelectorAll("[data-rede-linha]")].map((l, n) => ({
            perfil: uid, rede: l.querySelector('select[name="rede"]').value,
            nome_rede: l.querySelector('select[name="rede"]').value === "outra" ? l.querySelector('input[name="nome_rede"]').value.trim() : null,
            usuario: l.querySelector('input[name="usuario"]').value.trim().replace(/^@/, ""), link: l.querySelector('input[name="link"]').value.trim(),
            seguidores: l.querySelector('input[name="seguidores"]').value.trim() ? numero(l.querySelector('input[name="seguidores"]').value) : 0, ordem: n
          }));
        }
        const r2 = await sb.from("influenciador_redes").delete().eq("perfil", uid);
        if (r2.error) throw r2.error;
        if (redes.length) { const r3 = await sb.from("influenciador_redes").insert(redes); if (r3.error) throw r3.error; }
        // Contato comercial (e nome completo, que é privado)
        const ct = { email: form.c_email.value.trim() || null, whatsapp: form.c_whatsapp.value.replace(/\D/g, "") || null, instagram: form.c_instagram.value.trim().replace(/^@/, "") || null };
        if (comUGC || contato.nome_completo) ct.nome_completo = comUGC ? form.nome_completo.value.trim() : contato.nome_completo;
        const r4 = ct.email || ct.whatsapp || ct.instagram || ct.nome_completo
          ? await sb.from("influenciador_contatos").upsert({ perfil: uid, ...ct, publico: false, autoriza_empresas: form.c_autoriza.checked, atualizado_em: new Date().toISOString() })
          : await sb.from("influenciador_contatos").delete().eq("perfil", uid);
        if (r4.error) throw r4.error;
        // Fotos que saíram ou foram trocadas: apaga do armazenamento
        for (const k of ["destaque", "capa"]) if (fotos[k].atual && fotos[k].atual !== urls[k]) C.apagarFoto(fotos[k].atual);
        est.lista = null;
        toast(faltam.length ? "Cadastro salvo. Ele aparece na vitrine assim que você completar: " + listaFaltas(faltam) + "." : atual ? "Cadastro atualizado." : dados.vitrine ? "Pronto! Seu perfil já está na vitrine." : "Cadastro salvo. Ele está privado.");
        await carregarPapel();
        ir("perfil", eu.usuario);
      } catch (err) {
        enviadas.forEach((x) => C.apagarFoto(x));
        botao.disabled = false; botao.textContent = atual ? "Salvar alterações" : "Concluir cadastro";
        mostrarErro(erroMsg(err));
      }
    }

    if ($("inf-pausar")) $("inf-pausar").addEventListener("click", async (e) => {
      const b = e.currentTarget; b.disabled = true;
      const r = await sb.from("influenciadores").update({ pausado: !atual.pausado }).eq("perfil", uid);
      b.disabled = false;
      if (r.error) { toast(erroMsg(r.error)); return; }
      est.lista = null;
      toast(atual.pausado ? "Seu perfil voltou para a vitrine." : "Exibição pausada. Seu cadastro continua salvo.");
      telaCadastro();
    });
    if ($("inf-excluir")) $("inf-excluir").addEventListener("click", async () => {
      if (!confirm("Excluir o seu cadastro de Pet Influencer? Você sai da vitrine e as suas redes e o seu contato são apagados. Sua conta e seus pets continuam.")) return;
      const r = await sb.from("influenciadores").delete().eq("perfil", uid);
      if (r.error) { toast(erroMsg(r.error)); return; }
      [atual.foto_destaque, atual.foto_capa].forEach((u) => { if (fotoOk(u)) C.apagarFoto(u); });
      est.lista = null;
      toast("Cadastro de Pet Influencer excluído.");
      await carregarPapel();
      ir("vitrine");
    });
  }

  // ---------- Cadastro da empresa (verificado pela equipe) ----------
  async function telaEmpresa() {
    document.title = "Empresa parceira | Pet Influencers Abanô";
    const voltar = `<a class="inf-voltar" href="influencers.html" data-ir="vitrine">${ICO.voltar}Vitrine de Influencers</a>`;
    if (!est.sessao) {
      const volta = encodeURIComponent("/influencers.html?v=empresa");
      tela.innerHTML = `${voltar}<div class="inf-vazio inf-vazio-grande">${ICO.pessoas}<h2>Entre para cadastrar sua empresa</h2><p>O cadastro da empresa fica ligado à sua conta da Abanô. Depois da verificação, você pode pedir contato com os Pet Influencers.</p><div class="inf-botoes"><a class="btn" href="entrar.html?volta=${volta}">Entrar</a><a class="btn btn-sec" href="cadastro.html?volta=${volta}">Criar conta grátis</a></div></div>`;
      return;
    }
    const uid = est.sessao.user.id;
    const r = await sb.from("empresas").select("*").eq("dono", uid).maybeSingle();
    if (r.error) throw r.error;
    const atual = r.data; est.empresa = atual;
    const v = atual || { nome: "", razao_social: "", nome_fantasia: "", cnpj: "", responsavel: (est.eu && est.eu.nome) || "", mostrar_responsavel: false, email: est.sessao.user.email || "", whatsapp: "", site: "", instagram: "", cidade: (est.eu && est.eu.cidade) || "", estado: (est.eu && est.eu.estado) || "", segmento: "", logo: null, apresentacao: "" };
    const cnpjFmt = (c) => c && c.length === 14 ? c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5") : (c || "");
    const status = atual ? `<div class="inf-cad-status ${atual.status === "verificada" ? "ok" : ""}">
        <span>${atual.status === "verificada" ? "Empresa verificada. Você já pode pedir contato com os Pet Influencers." : atual.status === "pendente" ? "Cadastro em análise pela equipe da Abanô. Avisaremos quando for verificado." : atual.status === "recusada" ? "Cadastro não aprovado." + (atual.motivo ? " Motivo: " + esc(atual.motivo) + "." : "") + " Corrija os dados e salve para enviar de novo." : "Empresa suspensa." + (atual.motivo ? " Motivo: " + esc(atual.motivo) + "." : "")}</span>
        <a href="influencers.html?v=parcerias" data-ir="parcerias">Minhas parcerias</a>
      </div>` : "";
    tela.innerHTML = `${voltar}
    <section class="inf-cad">
      <header class="inf-cad-topo">
        <h1>${atual ? "Minha empresa" : "Cadastrar minha empresa"}</h1>
        <p>${atual ? "Mantenha os dados da empresa atualizados." : "Empresas e marcas do mercado pet podem pedir contato com os Pet Influencers da Abanô. A equipe verifica cada cadastro antes de liberar as solicitações."}</p>
        ${status}
      </header>
      <form id="inf-emp-form" novalidate>
        <h2>Empresa</h2>
        <div class="inf-campos">
          <label>Nome da empresa ou marca<input name="nome" maxlength="80" required value="${esc(v.nome)}"><small>Como os criadores vão ver a sua empresa.</small></label>
          <label>Segmento<select name="segmento" required><option value="">Escolha</option>${Object.keys(SEG_EMPRESA).map((k) => `<option value="${k}"${v.segmento === k ? " selected" : ""}>${esc(SEG_EMPRESA[k])}</option>`).join("")}</select></label>
          <label>Razão social <small>(opcional)</small><input name="razao_social" maxlength="120" value="${esc(v.razao_social || "")}"></label>
          <label>CNPJ <small>(opcional, ajuda na verificação)</small><input name="cnpj" inputmode="numeric" maxlength="18" placeholder="00.000.000/0000-00" value="${esc(cnpjFmt(v.cnpj))}"></label>
          <label>Cidade<input name="cidade" maxlength="80" required value="${esc(v.cidade)}" autocomplete="address-level2"></label>
          <label>Estado<select name="estado" required><option value="">Escolha</option>${UFS.map((u) => `<option${v.estado === u ? " selected" : ""}>${u}</option>`).join("")}</select></label>
          <label class="inf-col2">Apresentação<textarea name="apresentacao" rows="4" minlength="20" maxlength="600" required placeholder="Conte o que a empresa faz e que tipo de parceria procura com criadores pet.">${esc(v.apresentacao)}</textarea><small><span id="inf-conta-emp">0</span>/600 · mínimo de 20 letras</small></label>
          <div class="inf-col2 inf-foto-campo"><b>Logo <small>(opcional)</small></b>
            <div class="inf-foto-prev inf-logo-prev" id="prev-logo">${fotoOk(v.logo) ? `<img src="${esc(v.logo)}" alt="">` : ""}</div>
            <label class="btn btn-sec btn-peq">Escolher imagem<input type="file" accept="image/jpeg,image/png,image/webp" id="inf-logo" hidden></label>${fotoOk(v.logo) ? ' <button type="button" class="btn btn-sec btn-peq" id="inf-tirar-logo">Tirar</button>' : ""}</div>
          <label>Site <small>(opcional)</small><input name="site" type="url" inputmode="url" maxlength="200" placeholder="https://" value="${esc(v.site || "")}"></label>
          <label>Instagram <small>(opcional)</small><input name="instagram" maxlength="60" placeholder="@suamarca" value="${esc(v.instagram ? "@" + v.instagram : "")}"></label>
        </div>
        <h2>Responsável e contato</h2>
        <p class="inf-ajuda">E-mail, WhatsApp e CNPJ ficam só com a equipe da Abanô, para a verificação. Os criadores não veem esses dados.</p>
        <div class="inf-campos">
          <label>Nome do responsável<input name="responsavel" maxlength="80" required value="${esc(v.responsavel)}" autocomplete="name"></label>
          <label>E-mail<input name="email" type="email" maxlength="120" required value="${esc(v.email)}" autocomplete="email"></label>
          <label>WhatsApp<input name="whatsapp" type="tel" inputmode="tel" maxlength="20" required placeholder="(21) 99999-9999" value="${esc(v.whatsapp)}"></label>
        </div>
        <label class="inf-op inf-op-linha"><input type="checkbox" name="mostrar_responsavel"${v.mostrar_responsavel ? " checked" : ""}><span>Mostrar o nome do responsável para os criadores que receberem nossas solicitações.</span></label>
        ${atual ? "" : `<label class="inf-op inf-op-linha"><input type="checkbox" name="aceite"><span>Declaro que as informações são verdadeiras e que li a <a href="privacidade.html" target="_blank" rel="noopener">Política de Privacidade</a>. Sei que a Abanô não intermedeia pagamentos, comissões ou contratos.</span></label>`}
        ${atual && atual.status === "verificada" ? '<p class="inf-nota">Mudar o nome, a razão social ou o CNPJ manda o cadastro de novo para a verificação.</p>' : ""}
        <p class="inf-erro" id="inf-emp-erro" role="alert" hidden></p>
        <div class="inf-cad-botoes"><button type="submit" class="btn" id="inf-emp-salvar">${atual ? "Salvar alterações" : "Enviar para verificação"}</button></div>
      </form>
    </section>`;
    const form = $("inf-emp-form"), erro = $("inf-emp-erro");
    const mostrarErro = (m, campo) => { erro.textContent = m; erro.hidden = !m; if (campo) { campo.focus(); campo.scrollIntoView({ block: "center", behavior: "smooth" }); } };
    const conta = () => { $("inf-conta-emp").textContent = form.apresentacao.value.trim().length; };
    form.apresentacao.addEventListener("input", conta); conta();
    const logo = { atual: fotoOk(v.logo), nova: null, tirar: false };
    $("inf-logo").addEventListener("change", (e) => {
      const arq = e.target.files[0]; if (!arq) return;
      if (!/^image\//.test(arq.type)) { mostrarErro("Escolha uma imagem (JPG, PNG ou WEBP)."); return; }
      logo.nova = arq; logo.tirar = false; $("prev-logo").innerHTML = `<img src="${URL.createObjectURL(arq)}" alt="">`;
    });
    if ($("inf-tirar-logo")) $("inf-tirar-logo").addEventListener("click", (e) => { logo.nova = null; logo.tirar = true; $("prev-logo").innerHTML = ""; e.currentTarget.remove(); });
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); mostrarErro("");
      const t = (n) => form[n].value.trim();
      if (t("nome").length < 2) return mostrarErro("Escreva o nome da empresa ou marca.", form.nome);
      if (!form.segmento.value) return mostrarErro("Escolha o segmento.", form.segmento);
      const cnpj = form.cnpj.value.replace(/\D/g, "");
      if (cnpj && cnpj.length !== 14) return mostrarErro("O CNPJ tem 14 números.", form.cnpj);
      if (t("cidade").length < 2) return mostrarErro("Escreva a cidade.", form.cidade);
      if (!form.estado.value) return mostrarErro("Escolha o estado.", form.estado);
      if (t("apresentacao").length < 20) return mostrarErro("Escreva uma apresentação com pelo menos 20 letras.", form.apresentacao);
      let site = t("site");
      if (site && !/^https?:\/\//i.test(site)) site = "https://" + site;
      site = site.replace(/^http:\/\//i, "https://");
      if (site && !/^https:\/\/\S+\.\S+/.test(site)) return mostrarErro("Confira o endereço do site.", form.site);
      if (t("responsavel").length < 2) return mostrarErro("Escreva o nome do responsável.", form.responsavel);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t("email"))) return mostrarErro("Confira o e-mail.", form.email);
      const wz = form.whatsapp.value.replace(/\D/g, "");
      if (wz.length < 10 || wz.length > 13) return mostrarErro("Confira o WhatsApp com DDD.", form.whatsapp);
      if (!atual && !form.aceite.checked) return mostrarErro("Confirme a declaração para enviar.", form.aceite);
      const b = $("inf-emp-salvar"); b.disabled = true; b.textContent = "Salvando…";
      let enviada = null;
      try {
        let url = logo.tirar ? null : logo.atual;
        if (logo.nova) { url = enviada = await C.enviarFoto(uid, "empresa", logo.nova); }
        const dados = { nome: t("nome"), segmento: form.segmento.value, razao_social: t("razao_social") || null, cnpj: cnpj || null, cidade: t("cidade"), estado: form.estado.value,
          apresentacao: t("apresentacao"), logo: url, site: site || null, instagram: t("instagram").replace(/^@/, "") || null, responsavel: t("responsavel"),
          email: t("email"), whatsapp: wz, mostrar_responsavel: form.mostrar_responsavel.checked };
        const r2 = atual ? await sb.from("empresas").update(dados).eq("dono", uid) : await sb.from("empresas").insert({ dono: uid, ...dados });
        if (r2.error) throw r2.error;
        if (logo.atual && logo.atual !== url) C.apagarFoto(logo.atual);
        toast(atual ? "Dados da empresa salvos." : "Cadastro enviado. A equipe da Abanô vai verificar.");
        await carregarPapel();
        desenhar(false);
      } catch (err) {
        if (enviada) C.apagarFoto(enviada);
        b.disabled = false; b.textContent = atual ? "Salvar alterações" : "Enviar para verificação";
        mostrarErro(erroMsg(err));
      }
    });
  }

  // ---------- Minhas parcerias (criador e empresa) ----------
  const dataBR = (d) => d ? new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : "";
  async function telaParcerias() {
    document.title = "Minhas parcerias | Pet Influencers Abanô";
    const voltar = `<a class="inf-voltar" href="influencers.html" data-ir="vitrine">${ICO.voltar}Vitrine de Influencers</a>`;
    if (!est.sessao) {
      const volta = encodeURIComponent("/influencers.html?v=parcerias");
      tela.innerHTML = `${voltar}<div class="inf-vazio">${ICO.pessoas}<h2>Entre para ver suas parcerias</h2><div class="inf-botoes"><a class="btn" href="entrar.html?volta=${volta}">Entrar</a></div></div>`;
      return;
    }
    const uid = est.sessao.user.id;
    sb.rpc("parcerias_lembrar").then(() => {}, () => {});
    const [r, rc, ri] = await Promise.all([
      sb.rpc("minhas_parcerias"),
      sb.from("influenciador_contatos").select("email,whatsapp,instagram,autoriza_empresas").eq("perfil", uid).maybeSingle(),
      sb.from("influenciadores").select("perfil").eq("perfil", uid).maybeSingle(),
      carregarEmpresa()
    ]);
    if (r.error) throw r.error;
    const lista = r.data || [], meuContato = rc.data, souCriador = !!ri.data, emp = est.empresa;
    const temContato = !!(meuContato && (meuContato.email || meuContato.whatsapp || meuContato.instagram));
    const foco = new URLSearchParams(location.search).get("p");
    const recebidas = lista.filter((x) => x.papel === "criador"), enviadas = lista.filter((x) => x.papel === "empresa");
    const cartaoEmpresa = emp ? `<div class="inf-cad-status ${emp.status === "verificada" ? "ok" : ""}"><span>${esc(emp.nome)}: ${esc(ST_EMPRESA[emp.status])}${emp.status !== "verificada" && emp.motivo ? " · " + esc(emp.motivo) : ""}</span><a href="influencers.html?v=empresa" data-ir="empresa">Dados da empresa</a></div>` : "";
    const resp = (x) => x === "fechada" ? "Sim" : x === "nao" ? "Não" : x === "conversando" ? "Ainda conversando" : null;
    const item = (p) => {
      const ehCriador = p.papel === "criador";
      const aberta = ["aceita", "negociando", "fechada", "nao_concretizada"].indexOf(p.status) >= 0;
      const minha = ehCriador ? p.resposta_criador : p.resposta_empresa, outra = ehCriador ? p.resposta_empresa : p.resposta_criador;
      const quem = ehCriador
        ? `<div class="inf-parc-quem"><span class="inf-parc-logo">${fotoOk(p.empresa_logo) ? `<img src="${esc(p.empresa_logo)}" alt="">` : esc((p.empresa_nome || "?").charAt(0).toUpperCase())}</span><div><b>${esc(p.empresa_nome)}</b><small>${esc(SEG_EMPRESA[p.empresa_segmento] || "")} · ${esc(p.empresa_cidade)} - ${esc(p.empresa_estado)}</small>${p.empresa_responsavel ? `<small>Responsável: ${esc(p.empresa_responsavel)}</small>` : ""}</div></div>
           <p class="inf-parc-apres">${esc(p.empresa_apresentacao)}</p>
           ${p.empresa_site || p.empresa_instagram ? `<p class="inf-parc-links">${p.empresa_site ? `<a href="${esc(p.empresa_site)}" target="_blank" rel="noopener nofollow ugc">Site</a>` : ""}${p.empresa_instagram ? `<a href="https://instagram.com/${esc(p.empresa_instagram)}" target="_blank" rel="noopener nofollow ugc">Instagram @${esc(p.empresa_instagram)}</a>` : ""}</p>` : ""}`
        : `<div class="inf-parc-quem"><span class="inf-parc-logo">${fotoOk(p.criador_foto) ? `<img src="${esc(p.criador_foto)}" alt="">` : esc((p.criador_nome || "?").charAt(0).toUpperCase())}</span><div><b><a href="influencers.html?u=${esc(p.criador_usuario)}" data-ir="perfil" data-u="${esc(p.criador_usuario)}">${esc(p.criador_nome)}</a></b><small>${ICO.pata}${esc(p.criador_pet)} · @${esc(p.criador_usuario)}</small></div></div>`;
      let acoes = "";
      if (p.status === "enviada") {
        acoes = ehCriador
          ? `<div class="inf-botoes"><button type="button" class="btn" data-aceitar="${esc(p.id)}">Aceitar</button><button type="button" class="btn btn-sec" data-recusar="${esc(p.id)}">Recusar</button></div>`
          : `<div class="inf-botoes"><span class="inf-nota">Aguardando a resposta do criador.</span><button type="button" class="btn btn-sec btn-peq" data-cancelar="${esc(p.id)}">Cancelar solicitação</button></div>`;
      } else if (aberta) {
        const conversa = p.conversa ? `<a class="btn" href="comunidade/?v=mensagens&amp;conversa=${esc(p.conversa)}">Abrir conversa</a>` : "";
        const contato = ehCriador
          ? (p.contato_autorizado
              ? `<p class="inf-nota">Seu contato está liberado para esta empresa.</p><button type="button" class="btn btn-sec btn-peq" data-contato="${esc(p.id)}" data-liberar="0">Revogar contato</button>`
              : `<p class="inf-nota">Seu contato não está liberado para esta empresa.</p>${temContato ? `<button type="button" class="btn btn-sec btn-peq" data-contato="${esc(p.id)}" data-liberar="1">Liberar meu contato</button>` : `<a class="btn btn-sec btn-peq" href="influencers.html?v=cadastro" data-ir="cadastro">Cadastrar contato comercial</a>`}`)
          : (p.contato_autorizado && p.status !== "nao_concretizada"
              ? `<div id="ct-${esc(p.id)}"><button type="button" class="btn btn-sec btn-peq" data-ver-contato="${esc(p.id)}">Ver contato liberado</button></div>`
              : `<p class="inf-nota">O criador não liberou o contato. Conversem pelas Mensagens da Abanô.</p>`);
        const situacao = p.status === "fechada" ? '<p class="inf-parc-ok">Parceria confirmada pelas duas partes.</p>'
          : minha === "fechada" && outra !== "fechada" ? '<p class="inf-nota">Aguardando confirmação da outra parte.</p>' : "";
        const pergunta = p.status === "fechada" || p.status === "nao_concretizada" ? situacao
          : `<fieldset class="inf-parc-conf"><legend>Vocês fecharam uma parceria através da Abanô?</legend><div class="inf-botoes">${[["fechada", "Sim"], ["nao", "Não"], ["conversando", "Ainda conversando"]].map(([k, t]) => `<button type="button" class="btn btn-peq ${minha === k ? "" : "btn-sec"}" data-confirmar="${esc(p.id)}" data-resp="${k}" aria-pressed="${minha === k}">${t}</button>`).join("")}</div>${situacao}</fieldset>`;
        acoes = `<div class="inf-botoes">${conversa}</div><div class="inf-parc-contato">${contato}</div>${pergunta}`;
      }
      return `<li class="inf-parc${foco === p.id ? " foco" : ""}" id="parc-${esc(p.id)}">
        <header><span class="inf-parc-cod">${esc(p.codigo)}</span><span class="inf-parc-st st-${esc(p.status)}">${esc(ST_PARCERIA[p.status] || p.status)}</span><time>${esc(dataBR(p.criado_em))}</time></header>
        ${quem}
        ${p.mensagem ? `<blockquote class="inf-parc-msg">${esc(p.mensagem)}</blockquote>` : ""}
        ${minha || outra ? `<p class="inf-parc-resps"><small>Sua resposta: <b>${esc(resp(minha) || "—")}</b> · Outra parte: <b>${esc(resp(outra) || "—")}</b></small></p>` : ""}
        ${acoes}
      </li>`;
    };
    const secao = (titulo, itens, vazio) => `<section class="inf-bloco inf-parc-secao"><h2>${titulo}</h2>${itens.length ? `<ul class="inf-parc-lista">${itens.map(item).join("")}</ul>` : `<p class="inf-nota">${vazio}</p>`}</section>`;
    tela.innerHTML = `${voltar}
    <section class="inf-cad inf-parcerias">
      <header class="inf-cad-topo">
        <h1>Minhas parcerias</h1>
        <p>Pedidos de contato entre empresas e Pet Influencers. A negociação é livre entre as partes: a Abanô não intermedeia pagamentos, comissões ou contratos.</p>
        ${cartaoEmpresa}
      </header>
      ${souCriador || recebidas.length ? secao("Solicitações recebidas", recebidas, "Nenhuma empresa pediu contato ainda. Mantenha seu perfil completo e atualizado na vitrine.") : ""}
      ${emp || enviadas.length ? secao("Solicitações enviadas", enviadas, emp && emp.status === "verificada" ? 'Encontre criadores na <a href="influencers.html" data-ir="vitrine">vitrine</a> e toque em "Tenho interesse em parceria".' : "Quando sua empresa for verificada, você poderá enviar solicitações.") : ""}
      ${!souCriador && !emp && !lista.length ? `<div class="inf-vazio">${ICO.pessoas}<h2>Nada por aqui ainda</h2><p>Criadores recebem pedidos de empresas verificadas. Empresas cadastram-se para pedir contato.</p><div class="inf-botoes"><a class="btn" href="influencers.html?v=cadastro" data-ir="cadastro">Sou Pet Influencer</a><a class="btn btn-sec" href="influencers.html?v=empresa" data-ir="empresa">Sou marca ou empresa</a></div></div>` : ""}
      <p class="inf-nota inf-parc-publi">Dica: ao divulgar uma parceria, identifique o conteúdo como publicidade (por exemplo, #publi ou "parceria paga"), como pedem o Conar e as próprias redes sociais.</p>
    </section>`;
    const el = foco && $("parc-" + foco); if (el) el.scrollIntoView({ block: "center" });

    const lista_ = tela.querySelector(".inf-parcerias");
    lista_.addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      const rodar = async (fn, ok) => { b.disabled = true; const x = await fn(); b.disabled = false; if (x.error) { toast(erroMsg(x.error)); return null; } if (ok) toast(ok); return x; };
      if (b.dataset.aceitar) {
        const id = b.dataset.aceitar;
        dialogo(`<h2>Aceitar solicitação</h2><p>Ao aceitar, abrimos uma conversa privada entre você e a empresa nas Mensagens da Abanô.</p>
          ${temContato ? `<label class="inf-op inf-op-linha"><input type="checkbox" id="inf-lib"${meuContato.autoriza_empresas ? " checked" : ""}><span>Liberar meu contato comercial (e-mail, WhatsApp e Instagram que cadastrei) para esta empresa. Posso revogar depois.</span></label>` : `<p class="inf-nota">Você não cadastrou contato comercial: a conversa será só pelas Mensagens da Abanô.</p>`}
          <div class="inf-botoes"><button type="button" class="btn" id="inf-ok-aceitar">Aceitar</button><button type="button" class="btn btn-sec" data-fechar>Cancelar</button></div>`, (d) => {
          d.querySelector("#inf-ok-aceitar").addEventListener("click", async (ev) => {
            ev.currentTarget.disabled = true;
            const x = await sb.rpc("parceria_responder", { p_id: id, p_aceitar: true, p_liberar_contato: !!(d.querySelector("#inf-lib") && d.querySelector("#inf-lib").checked) });
            d.close();
            if (x.error) { toast(erroMsg(x.error)); return; }
            toast("Solicitação aceita. A conversa já está nas suas Mensagens.");
            telaParcerias();
          });
        });
      } else if (b.dataset.recusar) {
        if (!confirm("Recusar esta solicitação? A empresa será avisada.")) return;
        if (await rodar(() => sb.rpc("parceria_responder", { p_id: b.dataset.recusar, p_aceitar: false }), "Solicitação recusada.")) telaParcerias();
      } else if (b.dataset.cancelar) {
        if (!confirm("Cancelar esta solicitação?")) return;
        if (await rodar(() => sb.rpc("parceria_cancelar", { p_id: b.dataset.cancelar }), "Solicitação cancelada.")) telaParcerias();
      } else if (b.dataset.contato) {
        const lib = b.dataset.liberar === "1";
        if (!lib && !confirm("Revogar o contato? A empresa deixa de ver seu e-mail e WhatsApp a partir de agora. O que ela já viu não pode ser apagado da memória dela.")) return;
        if (await rodar(() => sb.rpc("parceria_liberar_contato", { p_id: b.dataset.contato, p_liberar: lib }), lib ? "Contato liberado para esta empresa." : "Contato revogado.")) telaParcerias();
      } else if (b.dataset.verContato) {
        const x = await rodar(() => sb.rpc("parceria_contato", { p_id: b.dataset.verContato }));
        if (!x) return;
        const c = x.data || {};
        const wz = c.whatsapp ? String(c.whatsapp).replace(/^55(?=\d{10,11}$)/, "") : "";
        $("ct-" + b.dataset.verContato).innerHTML = `<ul class="inf-contato">${c.email ? `<li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : ""}${wz ? `<li><a href="https://wa.me/55${esc(wz)}" target="_blank" rel="noopener">WhatsApp (${esc(wz)})</a></li>` : ""}${c.instagram ? `<li><a href="https://instagram.com/${esc(String(c.instagram).replace(/^@/, ""))}" target="_blank" rel="noopener">Instagram @${esc(String(c.instagram).replace(/^@/, ""))}</a></li>` : ""}</ul><p class="inf-nota">Use este contato só para esta parceria. Cada consulta fica registrada.</p>`;
      } else if (b.dataset.confirmar) {
        const x = await rodar(() => sb.rpc("parceria_confirmar", { p_id: b.dataset.confirmar, p_resposta: b.dataset.resp }));
        if (!x) return;
        toast(x.data && x.data.status === "fechada" ? "Parceria confirmada!" : "Resposta registrada.");
        telaParcerias();
      }
    });
  }

  // ---------- Oportunidades: empresas publicam, Pet Influencers cadastrados veem ----------
  const TIPO_OPORT = { paga: "Parceria paga", permuta: "Permuta", ambas: "Paga ou permuta", a_combinar: "A combinar" };
  const PUBLICO_OPORT = { todos: "Influencer ou UGC", influencer: "Para Pet Influencers", ugc: "Para UGC Creators" };
  const ST_OPORT = { aberta: "Aberta", encerrada: "Encerrada", removida: "Removida pela equipe" };
  const prazoBR = (d) => d ? new Date(d + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "";
  const chipsOport = (o) => {
    const c = [`<span class="inf-oport-pub p-${esc(o.publico || "todos")}">${esc(PUBLICO_OPORT[o.publico || "todos"])}</span>`, `<span class="inf-oport-tipo t-${esc(o.tipo)}">${esc(TIPO_OPORT[o.tipo] || "")}</span>`];
    c.push(`<span>${ICO.local}${o.estados && o.estados.length ? esc(o.estados.join(", ")) : "Todo o Brasil"}</span>`);
    c.push(`<span>${ICO.pata}${o.especies && o.especies.length ? esc(o.especies.map((x) => ESPECIES[x] || x).join(", ")) : "Qualquer pet"}</span>`);
    if (o.redes && o.redes.length) c.push(`<span>${esc(o.redes.map((x) => (REDES[x] || REDES.outra).nome).join(", "))}</span>`);
    if (o.prazo) c.push(`<span>Até ${esc(prazoBR(o.prazo))}</span>`);
    return `<div class="inf-oport-chips">${c.join("")}</div>`;
  };

  async function telaOportunidades() {
    const quem = papel();
    document.title = (quem === "empresa" ? "Minhas oportunidades" : "Oportunidades") + " | Pet Influencers Abanô";
    if (quem === "empresa") return telaOportunidadesEmpresa();
    if (quem !== "influencer") {
      const volta = encodeURIComponent("/influencers.html?v=oportunidades");
      const exemplos = [["Campanha de lançamento", "Permuta", "Todo o Brasil"], ["Resenha de produto", "Parceria paga", "SP e RJ"], ["Ação em hotel pet friendly", "A combinar", "Sul"]];
      tela.innerHTML = `<section class="inf-oport-trava">
        <div class="inf-oport-trava-txt">
          <span class="inf-oport-trava-ico">${ICO_MENU.cadeado}</span>
          <h2>Seja um Pet Influencer e veja as oportunidades</h2>
          <p>Marcas e empresas verificadas pela equipe da Abanô publicam aqui campanhas, permutas e pedidos de conteúdo UGC para criadores pet. As oportunidades ficam visíveis só para quem tem cadastro de Pet Influencer ou UGC Creator.</p>
          <div class="inf-botoes"><a class="btn" href="influencers.html?v=cadastro" data-ir="cadastro">${ICO_MENU.criar}Quero me cadastrar</a>${est.sessao ? "" : `<a class="btn btn-sec" href="entrar.html?volta=${volta}">Já tenho conta</a>`}</div>
          <p class="inf-nota">É marca ou empresa? <a href="influencers.html?v=empresa" data-ir="empresa">Cadastre-se aqui</a> para publicar oportunidades.</p>
        </div>
        <ul class="inf-oport-borrado" aria-hidden="true">${exemplos.map(([t, a, b]) => `<li><span class="inf-parc-logo">?</span><div><b>${t}</b><small>${a} · ${b}</small><i></i><i></i></div></li>`).join("")}</ul>
      </section>`;
      return;
    }
    const r = await sb.rpc("oportunidades_abertas");
    if (r.error) throw r.error;
    const lista = r.data || [];
    const f = { busca: "", minhas: false, publico: "" };
    tela.innerHTML = `<section class="inf-oport">
      <header class="inf-res-topo"><div><h2>Oportunidades</h2><p>Campanhas e parcerias publicadas por empresas verificadas. Toque em “Tenho interesse” e a empresa vê o seu perfil.</p></div></header>
      <div class="inf-oport-barra">
        <label class="inf-busca">${ICO.lupa}<span class="sr">Buscar oportunidade</span><input type="search" id="inf-oport-busca" placeholder="Buscar por empresa, título ou cidade..." autocomplete="off"></label>
        <label class="inf-ordenar">Para:<select id="inf-oport-pub"><option value="">Todas</option><option value="influencer">Pet Influencers</option><option value="ugc">UGC Creators</option></select></label>
        <label class="inf-op inf-op-linha"><input type="checkbox" id="inf-oport-minhas"><span>Só as que demonstrei interesse</span></label>
      </div>
      <p class="inf-contagem" id="inf-oport-conta"></p>
      <ul class="inf-oport-lista" id="inf-oport-lista"></ul>
      <p class="inf-nota inf-parc-publi">A negociação é livre entre você e a empresa: a Abanô não intermedeia pagamentos, comissões ou contratos. Ao divulgar uma parceria, use #publi.</p>
    </section>`;
    const card = (o) => `<li class="inf-oport-card${o.meu_interesse ? " marcada" : ""}">
      <header><span class="inf-parc-logo">${fotoOk(o.empresa_logo) ? `<img src="${esc(o.empresa_logo)}" alt="">` : esc((o.empresa_nome || "?").charAt(0).toUpperCase())}</span>
        <div><small>${esc(o.empresa_nome)} · ${esc(SEG_EMPRESA[o.empresa_segmento] || "")}</small><h3>${esc(o.titulo)}</h3></div></header>
      ${chipsOport(o)}
      <p class="inf-oport-desc">${esc(o.descricao)}</p>
      <footer><small>${o.interessados ? `${o.interessados} ${o.interessados > 1 ? "criadores interessados" : "criador interessado"}` : "Seja o primeiro a demonstrar interesse"} · publicada em ${esc(dataBR(o.criado_em))}</small>
        ${o.meu_interesse
          ? `<span class="inf-oport-ok">${ICO.ok}Interesse enviado</span><button type="button" class="btn btn-sec btn-peq" data-desistir="${esc(o.id)}">Retirar interesse</button>`
          : `<button type="button" class="btn" data-quero="${esc(o.id)}">Tenho interesse</button>`}</footer>
    </li>`;
    const pintar = () => {
      const q = semAcento(f.busca);
      const vis = lista.filter((o) => (!f.minhas || o.meu_interesse) && (!f.publico || o.publico === "todos" || o.publico === f.publico) && (!q || semAcento([o.titulo, o.descricao, o.empresa_nome, o.empresa_cidade, o.empresa_estado].join(" ")).indexOf(q) >= 0));
      $("inf-oport-conta").textContent = vis.length === 1 ? "1 oportunidade aberta" : vis.length + " oportunidades abertas";
      $("inf-oport-lista").innerHTML = vis.length ? vis.map(card).join("")
        : `<li class="inf-vazio">${ICO_MENU.oportunidades}<h3>${lista.length ? "Nenhuma oportunidade com esses filtros" : "Nenhuma oportunidade aberta agora"}</h3><p>${lista.length ? "Tente outra busca." : "Quando uma empresa verificada publicar, ela aparece aqui. Mantenha seu perfil completo na vitrine."}</p></li>`;
    };
    pintar();
    $("inf-oport-busca").addEventListener("input", (e) => { f.busca = e.target.value; pintar(); });
    $("inf-oport-minhas").addEventListener("change", (e) => { f.minhas = e.target.checked; pintar(); });
    $("inf-oport-pub").addEventListener("change", (e) => { f.publico = e.target.value; pintar(); });
    $("inf-oport-lista").addEventListener("click", async (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.desistir) {
        b.disabled = true;
        const x = await sb.rpc("oportunidade_interesse", { p_id: b.dataset.desistir, p_quero: false });
        if (x.error) { b.disabled = false; toast(erroMsg(x.error)); return; }
        const o = lista.find((y) => y.id === b.dataset.desistir); o.meu_interesse = false; o.interessados = Math.max(0, o.interessados - 1);
        toast("Interesse retirado."); pintar();
      } else if (b.dataset.quero) {
        const o = lista.find((y) => y.id === b.dataset.quero);
        dialogo(`<h2>Tenho interesse</h2><p>${esc(o.empresa_nome)} vai ver o seu perfil de Pet Influencer na lista de interessados de “${esc(o.titulo)}”. Seu contato comercial continua protegido: ele só é liberado se você aceitar uma solicitação.</p>
          <form id="inf-quero" class="inf-pedido"><label>Mensagem para a empresa <small>(opcional)</small><textarea name="mensagem" rows="4" maxlength="500" placeholder="Conte por que o seu perfil combina com esta oportunidade."></textarea></label>
          <p class="inf-erro" id="inf-quero-erro" role="alert" hidden></p>
          <div class="inf-botoes"><button type="submit" class="btn">Enviar interesse</button><button type="button" class="btn btn-sec" data-fechar>Cancelar</button></div></form>`, (d) => {
          const fm = d.querySelector("#inf-quero");
          fm.addEventListener("submit", async (ev) => {
            ev.preventDefault();
            const bt = fm.querySelector('button[type="submit"]'); bt.disabled = true; bt.textContent = "Enviando…";
            const x = await sb.rpc("oportunidade_interesse", { p_id: o.id, p_quero: true, p_mensagem: fm.mensagem.value.trim() || null });
            if (x.error) { bt.disabled = false; bt.textContent = "Enviar interesse"; const er = d.querySelector("#inf-quero-erro"); er.textContent = erroMsg(x.error); er.hidden = false; return; }
            d.close(); o.meu_interesse = true; o.interessados += 1;
            toast("Interesse enviado! A empresa foi avisada."); pintar();
          });
        });
      }
    });
  }

  async function telaOportunidadesEmpresa() {
    const e = est.empresa, ok = e.status === "verificada";
    const r = await sb.rpc("minhas_oportunidades");
    if (r.error) throw r.error;
    const lista = r.data || [];
    const card = (o) => `<li class="inf-oport-card st-${esc(o.status)}" id="op-${esc(o.id)}">
      <header><div><span class="inf-parc-st st-${o.status === "aberta" ? "aceita" : o.status === "removida" ? "recusada" : "cancelada"}">${esc(ST_OPORT[o.status])}</span><h3>${esc(o.titulo)}</h3></div></header>
      ${chipsOport(o)}
      <p class="inf-oport-desc">${esc(o.descricao)}</p>
      ${o.status === "removida" && o.motivo ? `<p class="inf-erro">Motivo: ${esc(o.motivo)}</p>` : ""}
      <footer><small>Publicada em ${esc(dataBR(o.criado_em))}</small>
        <button type="button" class="btn${o.interessados ? "" : " btn-sec"} btn-peq" data-ver="${esc(o.id)}" ${o.interessados ? "" : "disabled"}>${o.interessados} ${o.interessados === 1 ? "interessado" : "interessados"}</button>
        ${o.status === "removida" ? "" : `<button type="button" class="btn btn-sec btn-peq" data-editar="${esc(o.id)}">Editar</button>
        <button type="button" class="btn btn-sec btn-peq" data-status="${esc(o.id)}" data-para="${o.status === "aberta" ? "encerrada" : "aberta"}">${o.status === "aberta" ? "Encerrar" : "Reabrir"}</button>`}</footer>
      <div class="inf-oport-interessados" id="int-${esc(o.id)}" hidden></div>
    </li>`;
    tela.innerHTML = `<section class="inf-cad inf-oport">
      <header class="inf-cad-topo"><h1>Minhas oportunidades</h1>
        <p>Publique campanhas, permutas ou ações. Só Pet Influencers cadastrados veem. Quem tiver interesse aparece aqui, e você decide com quem quer conversar.</p>
        ${ok ? `<div class="inf-botoes"><button type="button" class="btn" id="inf-oport-nova">${ICO_MENU.oportunidades}Publicar oportunidade</button></div>`
          : `<div class="inf-cad-status"><span>${esc(e.nome)}: ${esc(ST_EMPRESA[e.status])}. Você poderá publicar oportunidades depois que a equipe da Abanô verificar a empresa.</span></div>`}
      </header>
      ${lista.length ? `<ul class="inf-oport-lista" id="inf-oport-lista">${lista.map(card).join("")}</ul>`
        : `<div class="inf-vazio">${ICO_MENU.oportunidades}<h3>Nenhuma oportunidade publicada</h3><p>Conte o que sua empresa procura: tipo de pet, região, redes e o que oferece.</p></div>`}
      <p class="inf-nota inf-parc-publi">Não publique valores de venda de animais, dados pessoais ou links de pagamento. A negociação acontece diretamente entre a empresa e o criador.</p>
    </section>`;
    const form = (o) => {
      o = o || { titulo: "", descricao: "", tipo: "a_combinar", publico: "todos", especies: [], estados: [], redes: [], prazo: null };
      const marca = (nome, val, lista_, txt) => `<label class="inf-op"><input type="checkbox" name="${nome}" value="${val}"${lista_.indexOf(val) >= 0 ? " checked" : ""}><span>${txt}</span></label>`;
      dialogo(`<h2>${o.id ? "Editar oportunidade" : "Publicar oportunidade"}</h2>
        <form id="inf-oport-form" class="inf-pedido inf-oport-form" novalidate>
          <label>Título<input name="titulo" maxlength="90" required value="${esc(o.titulo)}" placeholder="Ex.: Campanha de lançamento da nova ração"></label>
          <label>O que vocês procuram e oferecem<textarea name="descricao" rows="5" maxlength="2000" required placeholder="Tipo de conteúdo, entregas esperadas, o que a empresa oferece (produto, valor a combinar, experiência)...">${esc(o.descricao)}</textarea></label>
          <label>Para quem é<select name="publico">${Object.keys(PUBLICO_OPORT).map((k) => `<option value="${k}"${(o.publico || "todos") === k ? " selected" : ""}>${k === "todos" ? "Pet Influencers e UGC Creators" : PUBLICO_OPORT[k].replace("Para ", "Só ")}</option>`).join("")}</select><small>UGC Creators produzem fotos e vídeos para a sua marca usar nos seus canais.</small></label>
          <label>Tipo de parceria<select name="tipo">${Object.keys(TIPO_OPORT).map((k) => `<option value="${k}"${o.tipo === k ? " selected" : ""}>${TIPO_OPORT[k]}</option>`).join("")}</select></label>
          <fieldset><legend>Pets <small>(nenhum marcado = qualquer pet)</small></legend><div class="inf-ops">${Object.keys(ESPECIES).map((k) => marca("especies", k, o.especies, ESPECIES[k])).join("")}</div></fieldset>
          <fieldset><legend>Redes <small>(nenhuma marcada = qualquer rede)</small></legend><div class="inf-ops">${Object.keys(REDES).filter((k) => k !== "outra").map((k) => marca("redes", k, o.redes, REDES[k].nome)).join("")}</div></fieldset>
          <fieldset><legend>Estados <small>(nenhum marcado = todo o Brasil)</small></legend><div class="inf-ops inf-ops-uf">${UFS.map((k) => marca("estados", k, o.estados, k)).join("")}</div></fieldset>
          <label>Inscrições até <small>(opcional)</small><input type="date" name="prazo" value="${esc(o.prazo || "")}" min="${new Date().toISOString().slice(0, 10)}"></label>
          <p class="inf-erro" id="inf-oport-erro" role="alert" hidden></p>
          <div class="inf-botoes"><button type="submit" class="btn">${o.id ? "Salvar" : "Publicar"}</button><button type="button" class="btn btn-sec" data-fechar>Cancelar</button></div>
        </form>`, (d) => {
        const fm = d.querySelector("#inf-oport-form");
        fm.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const marcados = (n) => [...fm.querySelectorAll(`input[name="${n}"]:checked`)].map((x) => x.value);
          const bt = fm.querySelector('button[type="submit"]'); bt.disabled = true; bt.textContent = "Salvando…";
          const x = await sb.rpc("oportunidade_salvar", { p_id: o.id || null, p_titulo: fm.titulo.value, p_descricao: fm.descricao.value, p_tipo: fm.tipo.value,
            p_especies: marcados("especies"), p_estados: marcados("estados"), p_redes: marcados("redes"), p_prazo: fm.prazo.value || null, p_publico: fm.publico.value });
          if (x.error) { bt.disabled = false; bt.textContent = o.id ? "Salvar" : "Publicar"; const er = d.querySelector("#inf-oport-erro"); er.textContent = erroMsg(x.error); er.hidden = false; return; }
          d.close(); toast(o.id ? "Oportunidade atualizada." : "Oportunidade publicada para os Pet Influencers."); telaOportunidadesEmpresa();
        });
      });
    };
    if ($("inf-oport-nova")) $("inf-oport-nova").addEventListener("click", () => form());
    const ul = $("inf-oport-lista"); if (!ul) return;
    ul.addEventListener("click", async (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      if (b.dataset.editar) form(lista.find((o) => o.id === b.dataset.editar));
      else if (b.dataset.status) {
        const para = b.dataset.para;
        if (para === "encerrada" && !confirm("Encerrar esta oportunidade? Ela sai da lista dos criadores. Os interessados continuam aqui.")) return;
        b.disabled = true;
        const x = await sb.rpc("oportunidade_status", { p_id: b.dataset.status, p_status: para });
        if (x.error) { b.disabled = false; toast(erroMsg(x.error)); return; }
        toast(para === "encerrada" ? "Oportunidade encerrada." : "Oportunidade reaberta."); telaOportunidadesEmpresa();
      } else if (b.dataset.ver) {
        const box = $("int-" + b.dataset.ver);
        if (!box.hidden) { box.hidden = true; return; }
        box.hidden = false; box.innerHTML = '<p class="inf-carregando">Carregando…</p>';
        const x = await sb.rpc("oportunidade_interessados", { p_id: b.dataset.ver });
        if (x.error) { box.innerHTML = `<p class="inf-erro">${esc(erroMsg(x.error))}</p>`; return; }
        const gente = x.data || [];
        box.innerHTML = `<h4>Criadores interessados</h4><ul>${gente.map((g) => `<li>
          <span class="inf-parc-logo">${fotoOk(g.foto) ? `<img src="${esc(g.foto)}" alt="">` : esc((g.nome_criador || "?").charAt(0).toUpperCase())}</span>
          <div><b>${g.na_vitrine ? `<a href="influencers.html?u=${esc(g.usuario)}" data-ir="perfil" data-u="${esc(g.usuario)}">${esc(g.nome_criador)}</a>` : esc(g.nome_criador)}</b>
          <small>${g.nome_pet ? ICO.pata + esc(g.nome_pet) + " · " : ""}${esc(g.cidade)} - ${esc(g.estado)} · ${esc(TIPO_CRIADOR[g.tipo_criador] || "")} · ${esc(dataBR(g.criado_em))}</small>
          ${g.mensagem ? `<blockquote class="inf-parc-msg">${esc(g.mensagem)}</blockquote>` : ""}</div>
          ${g.na_vitrine ? `<button type="button" class="btn btn-peq" data-pedir="${esc(g.perfil)}" data-nome="${esc(g.nome_criador)}">Pedir contato</button>` : `<small class="inf-nota">Fora da vitrine agora</small>`}
        </li>`).join("")}</ul>`;
      } else if (b.dataset.pedir) {
        abrirPedido({ perfil: b.dataset.pedir, nome_criador: b.dataset.nome }, { id: b.dataset.pedir });
      }
    });
  }

  // ---------- Minhas conquistas: parcerias fechadas pela Abanô ----------
  async function telaConquistas() {
    const quem = papel(), ehEmpresa = quem === "empresa";
    document.title = (ehEmpresa ? "Parcerias fechadas" : "Minhas conquistas") + " | Pet Influencers Abanô";
    if (quem === "visitante") {
      tela.innerHTML = `<div class="inf-vazio">${ICO_MENU.conquistas}<h2>Conquistas de quem já participa</h2><p>Aqui aparecem as parcerias fechadas pela Abanô. Cadastre-se como Pet Influencer ou como empresa para começar.</p><div class="inf-botoes"><a class="btn" href="influencers.html?v=cadastro" data-ir="cadastro">Sou Pet Influencer</a><a class="btn btn-sec" href="influencers.html?v=empresa" data-ir="empresa">Sou marca ou empresa</a></div></div>`;
      return;
    }
    const r = await sb.rpc("minhas_parcerias");
    if (r.error) throw r.error;
    const minhas = (r.data || []).filter((x) => x.papel === (ehEmpresa ? "empresa" : "criador"));
    const fechadas = minhas.filter((x) => x.status === "fechada");
    const conversas = minhas.filter((x) => ["aceita", "negociando", "fechada", "nao_concretizada"].indexOf(x.status) >= 0).length;
    const num = (n, t) => `<li><b>${n}</b><span>${t}</span></li>`;
    const nums = ehEmpresa
      ? num(minhas.length, "solicitações enviadas") + num(conversas, "conversas abertas") + num(fechadas.length, "parcerias fechadas")
      : num(minhas.length, "solicitações recebidas") + num(conversas, "conversas com empresas") + num(fechadas.length, "parcerias fechadas");
    const selos = ehEmpresa ? "" : `<div class="inf-conq-selos">${selosCriador(est.criador)}</div>`;
    const linha = (p) => {
      const foto = ehEmpresa ? p.criador_foto : p.empresa_logo, nome = ehEmpresa ? p.criador_nome : p.empresa_nome;
      const sub = ehEmpresa ? `${esc(p.criador_pet)} · @${esc(p.criador_usuario)}` : esc([SEG_EMPRESA[p.empresa_segmento], p.empresa_cidade && p.empresa_cidade + " - " + p.empresa_estado].filter(Boolean).join(" · "));
      return `<li class="inf-conq-item"><span class="inf-parc-logo">${fotoOk(foto) ? `<img src="${esc(foto)}" alt="">` : esc((nome || "?").charAt(0).toUpperCase())}</span>
        <div><b>${ehEmpresa ? `<a href="influencers.html?u=${esc(p.criador_usuario)}" data-ir="perfil" data-u="${esc(p.criador_usuario)}">${esc(nome)}</a>` : esc(nome)}</b><small>${sub}</small></div>
        <div class="inf-conq-cod"><span class="inf-parc-cod">${esc(p.codigo)}</span><time>${esc(dataBR(p.respondido_em || p.criado_em))}</time></div></li>`;
    };
    tela.innerHTML = `<section class="inf-cad inf-conq">
      <header class="inf-cad-topo"><h1>${ehEmpresa ? "Parcerias fechadas" : "Minhas conquistas"}</h1>
        <p>${ehEmpresa ? "Os criadores com quem sua empresa fechou parceria pela Abanô." : "As empresas com quem você fechou parceria pela Abanô."} Entram aqui as parcerias que as duas partes confirmaram.</p>${selos}</header>
      <ul class="inf-conq-nums">${nums}</ul>
      <section class="inf-bloco"><h2>${ehEmpresa ? "Criadores parceiros" : "Empresas parceiras"}</h2>
      ${fechadas.length ? `<ul class="inf-conq-lista">${fechadas.map(linha).join("")}</ul>` : `<div class="inf-vazio">${ICO_MENU.conquistas}<h3>Nenhuma parceria fechada ainda</h3><p>${ehEmpresa ? "Quando você e o criador responderem “Sim” em “Vocês fecharam uma parceria através da Abanô?”, ela aparece aqui." : "Quando você e a empresa responderem “Sim” em “Vocês fecharam uma parceria através da Abanô?”, ela aparece aqui."}</p><a class="btn" href="influencers.html?v=parcerias" data-ir="parcerias">Ver contatos e parcerias</a></div>`}
      </section></section>`;
  }

  carregarSessao().catch(() => {}).then(() => desenhar(false));
})();
