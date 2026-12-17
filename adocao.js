/* Abanô — Página Adoção: lista com filtros, página do pet, "Quero adotar"
   (questionário padrão) e "Meus pedidos de adoção".
   Depende de supabase-js, lista.js, conta.js e adocao-comum.js. */
(() => {
  "use strict";
  const C = window.abanoConta, A = window.ABANO_ADOCAO;
  const centro = document.getElementById("ado-centro");
  if (!C || !A || !centro) return;
  const sb = C.sb;
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PASTA = SUPABASE_URL + "/storage/v1/object/public/fotos/";
  const fotoOk = (u) => String(u || "").indexOf(PASTA) === 0;
  const ORG = "org:organizacoes!pets_adocao_org_fkey(id,nome,tipo,cidade,estado,instagram,site,descricao,telefone_confirmado)";
  const SVG_OK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  const SVG_VOLTAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  let eu = null, sessao = null;

  let tt;
  function toast(m) { const t = $("toast-ado"); t.textContent = m; t.classList.add("ver"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("ver"), 3200); }
  function aviso(el, msg) { el.textContent = msg || ""; el.hidden = !msg; }
  function meta(titulo, desc, canon) {
    document.title = titulo;
    const d = document.querySelector('meta[name="description"]'); if (d && desc) d.setAttribute("content", desc);
    const c = document.querySelector('link[rel="canonical"]'); if (c) c.setAttribute("href", "https://abano.com.br/" + canon);
  }
  // Selos: cada um diz exatamente o que o Abanô conferiu (veja SELOS_EXPLICA)
  const selo = (o) => {
    if (!o) return "";
    if (o.tipo === "ong") return `<span class="verificada">${SVG_OK}ONG verificada</span>`;
    if (o.tipo === "protetor") return `<span class="verificada">${SVG_OK}Protetor verificado</span>`;
    return (o.telefone_confirmado ? `<span class="verificada">${SVG_OK}Telefone confirmado</span> ` : "") + '<span class="selo-neutro">Pessoa física</span>';
  };
  const TIPO_ANUNCIANTE = { ong: "ONG", protetor: "Protetor independente", pessoa: "Pessoa física" };
  const SVG_ESCUDO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/><path d="m8.8 12.2 2.3 2.3 4.2-4.4"/></svg>';
  const SELOS_EXPLICA = `<details class="selos-explica"><summary>${SVG_ESCUDO}Saiba o que cada selo significa</summary>
    <dl>
      <dt>ONG verificada</dt><dd>A equipe do Abanô conferiu os dados da organização, como redes sociais, site e CNPJ, antes de liberar os anúncios.</dd>
      <dt>Protetor verificado</dt><dd>A equipe conferiu as redes sociais e o histórico de resgate de quem atua de forma independente.</dd>
      <dt>Telefone confirmado</dt><dd>A pessoa confirmou o número de celular com um código enviado por SMS. O número não aparece no site.</dd>
      <dt>Pessoa física</dt><dd>Tutor ou pessoa comum que precisa encontrar um lar para um animal. Cada anúncio é revisado pela equipe antes de aparecer.</dd>
    </dl>
    <p>Os selos indicam quais dados foram confirmados pelo Abanô. Eles não representam garantia absoluta sobre o anunciante ou o animal: converse, conheça o animal e confira as informações antes de concluir a adoção.</p></details>`;
  const SEGURANCA = `<aside class="seguranca-ado">${SVG_ESCUDO}<div><h2>Adoção com segurança</h2><ul>
      <li>Não faça pagamentos antecipados para reservar animais.</li>
      <li>Não envie documentos pessoais a desconhecidos.</li>
      <li>Combine encontros em locais seguros e movimentados.</li>
      <li>Conheça o animal e confira as informações antes de concluir a adoção.</li>
      <li>Quem doa: não entregue o animal sem conversar e avaliar as condições do futuro lar.</li></ul></div></aside>`;
  const voltar = (destino) => `<a class="voltar-ado" href="${destino}" data-voltar>${SVG_VOLTAR}<span>Voltar</span></a>`;
  document.addEventListener("click", (e) => {
    const v = e.target.closest("[data-voltar]"); if (!v) return;
    let daqui = false;
    try { const r = new URL(document.referrer); daqui = r.origin === location.origin && /adocao/.test(r.pathname); } catch (err) {}
    if (daqui && history.length > 1) { e.preventDefault(); history.back(); }
  });

  // ---------- Conta (opcional para ver; obrigatória para pedir) ----------
  async function carregarEu() {
    const s = await sb.auth.getSession();
    sessao = s.data.session;
    if (!sessao) return;
    const r = await sb.rpc("minha_conta");
    if (!r.error) eu = await C.completarEstado(r.data);
  }
  function exigirConta() {
    if (sessao && eu && eu.aceitou && eu.estado) return true;
    const volta = encodeURIComponent(location.pathname + location.search);
    if (sessao) { location.href = "conta.html?volta=" + volta; return false; }
    $("ado-entrar").href = "entrar.html?volta=" + volta;
    $("ado-criar").href = "cadastro.html?volta=" + volta;
    $("dialogo-entrar-ado").showModal();
    return false;
  }

  // ---------- Favoritos (ficam guardados neste aparelho) ----------
  const FAV_CHAVE = "abano-ado-favs";
  const lerFavs = () => { try { const a = JSON.parse(localStorage.getItem(FAV_CHAVE) || "[]"); return new Set(Array.isArray(a) ? a : []); } catch (e) { return new Set(); } };
  let favs = lerFavs();
  const SVG_CORACAO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.8-4.7-7.8-10.4A4.4 4.4 0 0 1 12 7.2a4.4 4.4 0 0 1 7.8 2.7c0 5.7-7.8 10.4-7.8 10.4z"/></svg>';
  const botaoFav = (id, nome, comTexto) => `<button type="button" class="fav-ado${comTexto ? " com-texto" : ""}" data-fav="${esc(id)}" aria-pressed="${favs.has(id)}" aria-label="${favs.has(id) ? "Tirar " + esc(nome) + " dos favoritos" : "Guardar " + esc(nome) + " nos favoritos"}">${SVG_CORACAO}${comTexto ? `<span>${favs.has(id) ? "Favorito" : "Favoritar"}</span>` : ""}</button>`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-fav]"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const id = b.dataset.fav, ligar = !favs.has(id);
    if (ligar) favs.add(id); else favs.delete(id);
    try { localStorage.setItem(FAV_CHAVE, JSON.stringify([...favs])); } catch (er) {}
    document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach((x) => {
      x.setAttribute("aria-pressed", String(ligar));
      const t = x.querySelector("span"); if (t) t.textContent = ligar ? "Favorito" : "Favoritar";
      x.setAttribute("aria-label", (ligar ? "Tirar dos favoritos" : "Guardar nos favoritos"));
    });
    toast(ligar ? "Guardado nos favoritos 💛" : "Tirado dos favoritos");
    const n = $("n-favs"); if (n) n.textContent = favs.size;
    if (!ligar && q.get("fav") === "1") buscar();
  });

  // ---------- Ícones ----------
  const ICO = {
    pata: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="7" cy="9" rx="1.9" ry="2.3"/><ellipse cx="12" cy="6.5" rx="1.9" ry="2.3"/><ellipse cx="17" cy="9" rx="1.9" ry="2.3"/><path d="M12 12c-3 0-5.5 3.2-5.5 5.2 0 1.6 1.4 2.3 2.8 2.3 1.2 0 1.8-.6 2.7-.6s1.5.6 2.7.6c1.4 0 2.8-.7 2.8-2.3 0-2-2.5-5.2-5.5-5.2z"/></svg>',
    porte: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V6M16 20v-8M22 20H2"/></svg>',
    idade: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M4 14.5c2 1.3 4 1.3 6 0s4-1.3 6 0 3 .7 4 0M8 10V7.5M12 10V7.5M16 10V7.5"/><path d="M8 4.8c0-.6.6-1.3.6-1.3s.6.7.6 1.3a.6.6 0 0 1-1.2 0zM11.4 4.8c0-.6.6-1.3.6-1.3s.6.7.6 1.3a.6.6 0 0 1-1.2 0zM14.8 4.8c0-.6.6-1.3.6-1.3s.6.7.6 1.3a.6.6 0 0 1-1.2 0z"/></svg>',
    sexo: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="14" r="5.5"/><path d="M14 10l6-6M15 4h5v5"/></svg>',
    macho: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="14" r="5.5"/><path d="M14 10l6-6M15 4h5v5"/></svg>',
    femea: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="5.5"/><path d="M12 14.5V21M9 18h6"/></svg>',
    local: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.2a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.5"/></svg>',
    anun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.4"/><path d="M3 20a6 6 0 0 1 12 0M16.5 11.5l1.6 1.6 3.4-3.6"/></svg>',
    seta: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>',
    busca: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4"/></svg>',
    megafone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.2v3.6a1 1 0 0 0 1 1H7l9 5V4.2l-9 5H4.5a1 1 0 0 0-1 1z"/><path d="M7 14.8 8.5 20M19 9.5a3.5 3.5 0 0 1 0 5"/></svg>',
    ordenar: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4"/></svg>',
    casa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20.5V9.5L12 4l8 5.5v11M9.5 20.5v-6h5v6M3 20.5h18"/></svg>',
    escudo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/><path d="m8.8 12.2 2.3 2.3 4.2-4.4"/></svg>',
    pessoa: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
    ciclo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3M18 3v4h-4M6 21v-4h4"/></svg>'
  };
  const TIPO_CURTO = { ong: "ONG", protetor: "Protetor", pessoa: "Pessoa física" };
  const seloTipo = (o) => o && TIPO_CURTO[o.tipo] ? `<span class="tipo-anun ${o.tipo}">${o.tipo !== "pessoa" ? SVG_OK : ""}${TIPO_CURTO[o.tipo]}</span>` : "";

  // ---------- Cartão do pet ----------
  function cartao(p) {
    const o = p.org || {};
    const sexo = p.sexo ? `<span>${ICO[p.sexo] || ""}${esc(A.SEXOS[p.sexo])}</span>` : "";
    return `<article class="card-ado">
      <div class="foto">${fotoOk(p.fotos[0]) ? `<img src="${esc(p.fotos[0])}" alt="" loading="lazy" decoding="async">` : `<span class="sem-foto">${ICO.pata}</span>`}
        ${p.status === "em_processo" ? '<span class="selo-status em_processo">Em processo de adoção</span>' : ""}</div>
      ${botaoFav(p.id, p.nome)}
      <div class="corpo"><h3><a class="card-link" href="adocao.html?pet=${encodeURIComponent(p.id)}">${esc(p.nome)}</a></h3>
        <p class="esp">${esc([A.ESPECIES[p.especie], p.porte ? A.PORTES[p.porte] : ""].filter(Boolean).join(" · "))}</p>
        <p class="linha">${sexo}${p.idade ? `<span>${ICO.pata}${esc(A.IDADES[p.idade])}</span>` : ""}</p>
        <p class="linha">${`<span>${ICO.local}${esc(p.cidade)} / ${esc(p.estado)}</span>`}</p>
        ${seloTipo(o)}</div></article>`;
  }

  // ---------- Entrada da Adoção ----------
  async function telaInicio() {
    meta("Adoção de cães, gatos e outros pets | Abanô", "Adote um cão, gato ou outro pet de ONGs, protetores e tutores, com anúncios revisados pelo Abanô. Veja fotos, saúde e temperamento e peça para adotar.", "adocao.html");
    centro.innerHTML = `<section class="adoh" aria-labelledby="adoh-t">
        <div class="adoh-txt"><h1 id="adoh-t">Adoção <span>no Abanô</span></h1><p>Um novo lar começa com uma conexão responsável.</p></div>
        <img class="adoh-pets" src="imagens/adocao-capa.webp" width="900" height="690" alt="Cachorro e gato sorrindo juntos">
        <svg class="adoh-cor" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.2 20.6C7.4 17.2 3.3 13.4 3.6 8.9 3.9 5.6 6.6 3.9 9 4.6c1.6.5 2.6 1.9 3.1 3.4.6-1.7 1.8-3.3 3.8-3.7 2.6-.5 5 1.5 4.8 4.6-.3 4.6-4.9 8.2-8.9 11.5-.9.7-1.9.2-1.4-.6"/></svg>
        <svg class="adoh-brilho" viewBox="0 0 40 30" aria-hidden="true"><path d="M8 22 3 16M18 14 16.5 5M28 16l5-7"/></svg>
      </section>
      <nav class="ado-tipos" aria-label="Quem anuncia">
        <a href="adocao.html?v=pets&tipo=ong">${ICO.casa}<b>ONGs</b></a>
        <a href="adocao.html?v=pets&tipo=protetor">${SVG_CORACAO}<b>Protetores</b></a>
        <a href="adocao.html?v=pets&tipo=pessoa">${ICO.pessoa}<b>Pessoas</b></a>
        <a href="#seguranca">${ICO.escudo}<b>Segurança</b></a>
      </nav>
      <section class="ado-cta">
        <h2>Encontre um pet para adotar</h2>
        <p>Filtre e conheça animais que esperam por um lar cheio de amor.</p>
        <a class="btn" href="adocao.html?v=pets">${ICO.busca}<span>Ver pets para adoção</span>${ICO.seta}</a>
        <a class="btn btn-sec" href="ong.html">${ICO.megafone}<span>Quero anunciar um animal</span></a>
        <p class="ado-atalhos"><a href="adocao.html?v=pets&fav=1">${SVG_CORACAO}<span>Meus favoritos (<span id="n-favs">${favs.size}</span>)</span></a>${sessao ? `<a href="adocao.html?v=pedidos">${ICO.anun}Meus pedidos de adoção</a>` : ""}</p>
      </section>
      <section class="ado-novos" aria-labelledby="novos-t">
        <div class="ado-sec-topo"><h2 id="novos-t">Esperando um lar</h2><a href="adocao.html?v=pets">Ver todos</a></div>
        <div class="grade-ado" id="grade-novos"><p class="carregando">Carregando os pets…</p></div>
      </section>
      <section class="ado-porque" aria-labelledby="porque-t">
        <h2 id="porque-t">Por que adotar pelo Abanô?</h2>
        <ul>
          <li><span>${ICO.pata}</span><div><b>Conexão confiável</b><small>Anúncios verificados e moderados.</small></div></li>
          <li><span>${SVG_CORACAO}</span><div><b>Apoio à causa</b><small>Fortaleça ONGs e protetores.</small></div></li>
          <li><span>${ICO.ciclo}</span><div><b>Adoção responsável</b><small>Questionário, conversa e orientação em todo o processo.</small></div></li>
        </ul>
      </section>
      <div id="seguranca" class="ado-seg">${SEGURANCA}${SELOS_EXPLICA}</div>`;
    const r = await consulta().limit(4);
    const g = $("grade-novos"); if (!g) return;
    const lista = r.error ? [] : (r.data || []).filter((p) => p.org);
    g.innerHTML = lista.length ? lista.map(cartao).join("") : `<div class="vazio-ado" style="grid-column:1/-1"><h3>Os primeiros pets chegam em breve</h3><p>Volte logo, ou anuncie um animal que precisa de um lar.</p></div>`;
  }

  // ---------- Busca de pets ----------
  const FILTROS = [
    ["especie", "Espécie", "pata", () => A.ESPECIES],
    ["porte", "Porte", "porte", () => ({ pequeno: "Pequeno", medio: "Médio", grande: "Grande" })],
    ["idade", "Idade", "idade", () => A.IDADES],
    ["sexo", "Sexo", "sexo", () => A.SEXOS],
    ["estado", "Estado", "local", () => Object.fromEntries(A.UFS.map((u) => [u, u]))],
    ["tipo", "Anunciante", "anun", () => ({ ong: "ONG", protetor: "Protetor", pessoa: "Pessoa física" })]
  ];
  const CHAVES = FILTROS.map((f) => f[0]);
  const ORDENS = { recentes: "Mais recentes", antigos: "Esperando há mais tempo", nome: "Nome (A a Z)" };
  function consulta() {
    return sb.from("pets_adocao").select("*, " + ORG).in("status", ["disponivel", "em_processo"]).eq("removido", false)
      .gt("expira_em", new Date().toISOString()).order("criado_em", { ascending: false });
  }
  function telaPets() {
    const soFavs = q.get("fav") === "1";
    meta((soFavs ? "Meus favoritos" : "Pets para adoção") + " | Abanô", "Encontre cães, gatos e outros pets para adoção perto de você. Filtre por espécie, porte, idade, sexo e estado.", "adocao.html?v=pets");
    const pilula = ([k, rot, ico, mapa]) => {
      const m = mapa(), v = q.get(k) || "";
      return `<label class="pil${v ? " on" : ""}">${ICO[ico]}<span class="pil-txt" aria-hidden="true">${esc(v ? m[v] || rot : rot)}</span><span class="sr">${rot}</span><select name="${k}"><option value="">${rot}</option>${Object.keys(m).map((x) => `<option value="${esc(x)}"${x === v ? " selected" : ""}>${esc(m[x])}</option>`).join("")}</select></label>`;
    };
    centro.innerHTML = `<header class="pets-topo">
        <a class="pets-voltar" href="adocao.html" data-voltar aria-label="Voltar para a Adoção"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4.5M10.5 5.5 4 12l6.5 6.5"/></svg></a>
        <div><h1>${soFavs ? "Meus favoritos" : "Pets para adoção"}</h1><p>${soFavs ? "Os pets que você guardou." : "Encontre seu novo melhor amigo!"}</p></div>
        <button type="button" class="pets-fav${soFavs ? " on" : ""}" id="f-fav" aria-pressed="${soFavs}" aria-label="Ver só meus favoritos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.2 20.6C7.4 17.2 3.3 13.4 3.6 8.9 3.9 5.6 6.6 3.9 9 4.6c1.6.5 2.6 1.9 3.1 3.4.6-1.7 1.8-3.3 3.8-3.7 2.6-.5 5 1.5 4.8 4.6-.3 4.6-4.9 8.2-8.9 11.5-.9.7-1.9.2-1.4-.6"/></svg><b id="n-favs">${favs.size}</b></button>
      </header>
      <form class="filtros-ado" id="filtros" role="search" aria-label="Filtrar pets">
        ${FILTROS.map(pilula).join("")}
        <button type="button" class="limpar" id="f-limpar">Limpar filtros</button>
      </form>
      <div class="pets-barra"><p id="pets-n" aria-live="polite"></p>
        <label class="ordenar">${ICO.ordenar}<span class="pil-txt" aria-hidden="true">${ORDENS[q.get("ordem")] || ORDENS.recentes}</span><span class="sr">Ordenar por</span><select id="f-ordem">${Object.keys(ORDENS).map((k) => `<option value="${k}"${k === (q.get("ordem") || "recentes") ? " selected" : ""}>${ORDENS[k]}</option>`).join("")}</select></label></div>
      <div id="grade" class="grade-ado"><p class="carregando">Carregando os pets…</p></div>`;
    const f = $("filtros");
    const aplicar = () => {
      const p = new URLSearchParams({ v: "pets" });
      CHAVES.forEach((k) => { if (f[k].value) p.set(k, f[k].value); });
      if ($("f-fav").getAttribute("aria-pressed") === "true") p.set("fav", "1");
      if ($("f-ordem").value !== "recentes") p.set("ordem", $("f-ordem").value);
      history.replaceState(null, "", "adocao.html?" + p);
      [...q.keys()].forEach((k) => q.delete(k));
      p.forEach((v, k) => q.set(k, v));
      document.querySelectorAll("label.pil, label.ordenar").forEach((l) => {
        const sel = l.querySelector("select");
        l.classList.toggle("on", l.classList.contains("pil") && !!sel.value);
        l.querySelector(".pil-txt").textContent = sel.options[sel.selectedIndex].text;
      });
      buscar();
    };
    f.addEventListener("change", aplicar);
    $("f-ordem").addEventListener("change", aplicar);
    $("f-fav").addEventListener("click", function () { const on = this.getAttribute("aria-pressed") !== "true"; this.setAttribute("aria-pressed", String(on)); this.classList.toggle("on", on); document.querySelector(".pets-topo h1").textContent = on ? "Meus favoritos" : "Pets para adoção"; document.querySelector(".pets-topo p").textContent = on ? "Os pets que você guardou." : "Encontre seu novo melhor amigo!"; aplicar(); });
    $("f-limpar").addEventListener("click", () => { CHAVES.forEach((k) => { f[k].value = ""; }); $("f-fav").setAttribute("aria-pressed", "false"); $("f-fav").classList.remove("on"); aplicar(); });
    buscar();
  }
  let ultimaBusca = 0;
  async function buscar() {
    const g = $("grade"); if (!g) return;
    const minha = ++ultimaBusca;
    g.innerHTML = '<p class="carregando">Carregando os pets…</p>';
    let s = consulta().limit(300);
    ["especie", "porte", "idade", "sexo", "estado"].forEach((k) => { if (q.get(k)) s = s.eq(k, q.get(k)); });
    const soFavs = q.get("fav") === "1";
    if (soFavs) s = favs.size ? s.in("id", [...favs]) : null;
    const r = s ? await s : { data: [] };
    if (minha !== ultimaBusca) return;
    if (r.error) { g.innerHTML = '<p class="carregando">Não deu para carregar os pets agora. Tente de novo em instantes.</p>'; return; }
    let lista = (r.data || []).filter((p) => p.org && (!q.get("tipo") || p.org.tipo === q.get("tipo")));
    const ordem = q.get("ordem");
    if (ordem === "antigos") lista.reverse();
    else if (ordem === "nome") lista.sort((a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR"));
    $("pets-n").innerHTML = `<b>${lista.length}</b> ${lista.length === 1 ? "pet encontrado" : "pets encontrados"}`;
    const filtrando = CHAVES.some((k) => q.get(k));
    g.innerHTML = lista.length ? lista.map(cartao).join("")
      : soFavs && !filtrando ? `<div class="vazio-ado" style="grid-column:1/-1"><h3>Nenhum favorito ainda</h3><p>Toque no coração de um pet para guardar aqui e achar fácil depois.</p><a class="btn" href="adocao.html?v=pets">Ver pets para adoção</a></div>`
      : `<div class="vazio-ado" style="grid-column:1/-1"><h3>${filtrando || soFavs ? "Nenhum pet com esses filtros" : "Os primeiros pets chegam em breve"}</h3>
         <p>${filtrando || soFavs ? "Tente outro estado ou tire algum filtro." : "Volte logo, ou anuncie um animal que precisa de um lar."}</p></div>`;
  }

  // ---------- Arte da adoção para o Story do Instagram (1080 x 1920) ----------
  const storyAdo = (() => {
    const W = 1080, H = 1920, TINTA = "#2B1622", SUAVE = "#6B5462", MAG = "#D10F5E";
    const F = (peso, tam) => `${peso} ${tam}px Nunito, "Segoe UI", Roboto, Arial, sans-serif`;
    let dlg, atual = null;
    const carregar = (src) => new Promise((ok) => {
      if (!src) return ok(null);
      const i = new Image(); i.crossOrigin = "anonymous";
      i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src;
    });
    function caminho(c, x, y, w, h, r) {
      c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    }
    function cobrir(c, img, x, y, w, h, r) {
      c.save(); caminho(c, x, y, w, h, r); c.clip();
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k;
      c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); c.restore();
    }
    function cortar(c, t, larg) { t = String(t || ""); if (c.measureText(t).width <= larg) return t; while (t && c.measureText(t + "…").width > larg) t = t.slice(0, -1); return t.trim() + "…"; }
    const urlPet = (p) => "https://abano.com.br/adocao.html?pet=" + encodeURIComponent(p.id);
    async function gerar(p, descr) {
      await Promise.all([document.fonts.load(F(900, 40)), document.fonts.load(F(700, 40))]).catch(() => {});
      const fotos = (p.fotos || []).filter(fotoOk);
      const [logo, foto] = await Promise.all([carregar("icone-192.png"), carregar(fotos[0])]);
      const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      const c = cv.getContext("2d");
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#D10F5E"); g.addColorStop(.55, "#F0457F"); g.addColorStop(1, "#FF8A1E");
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(255,255,255,.08)";
      [[930, 200, 260], [120, 1700, 300], [980, 1500, 140]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); });
      // Marca
      c.fillStyle = "#fff"; c.beginPath(); c.arc(130, 150, 54, 0, Math.PI * 2); c.fill();
      if (logo) { c.save(); caminho(c, 80, 100, 100, 100, 26); c.clip(); c.drawImage(logo, 80, 100, 100, 100); c.restore(); }
      c.textBaseline = "middle"; c.fillStyle = "#fff";
      c.font = F(900, 66); c.fillText("abanô", 202, 142);
      c.font = F(700, 30); c.globalAlpha = .9; c.fillText("Adoção responsável", 204, 196); c.globalAlpha = 1;
      // Faixa de chamada
      const adotado = p.status === "adotado";
      const chamada = adotado ? "Encontrei uma família!" : "Procuro uma família";
      c.font = F(900, 50); const cw = c.measureText(chamada).width + 96;
      c.fillStyle = "#fff"; caminho(c, (W - cw) / 2, 268, cw, 96, 48); c.fill();
      c.fillStyle = MAG; c.textAlign = "center"; c.fillText(chamada, W / 2, 318); c.textAlign = "left";
      // Cartão com foto, nome e dados
      const X = 80, CW = 920, PAD = 40, IW = CW - PAD * 2, Y = 410, FH = 760;
      const chips = [["vacinado", "Vacinado"], ["castrado", "Castrado"], ["vermifugado", "Vermifugado"]].filter(([k]) => p[k]).map((x) => x[1]);
      const h = PAD + FH + 36 + 84 + 52 + 48 + (chips.length ? 92 : 0) + PAD - 8;
      c.save(); c.shadowColor = "rgba(60,0,30,.35)"; c.shadowBlur = 60; c.shadowOffsetY = 24;
      c.fillStyle = "#fff"; caminho(c, X, Y, CW, h, 48); c.fill(); c.restore();
      let y = Y + PAD;
      if (foto) cobrir(c, foto, X + PAD, y, IW, FH, 30);
      else { c.fillStyle = "#FCE3EC"; caminho(c, X + PAD, y, IW, FH, 30); c.fill(); }
      y += FH + 36;
      c.fillStyle = TINTA; c.font = F(900, 80); c.textBaseline = "alphabetic";
      c.fillText(cortar(c, p.nome, IW), X + PAD, y + 66); y += 84;
      c.fillStyle = SUAVE; c.font = F(700, 36);
      c.fillText(cortar(c, descr, IW), X + PAD, y + 38); y += 52;
      c.fillStyle = MAG; c.font = F(800, 36);
      c.fillText(cortar(c, "📍 " + p.cidade + " / " + p.estado, IW), X + PAD, y + 38); y += 48;
      if (chips.length) {
        y += 22; let x = X + PAD; c.font = F(800, 30); c.textBaseline = "middle";
        chips.forEach((t) => {
          const tw = c.measureText("✓ " + t).width + 44;
          c.fillStyle = "#E7F6EC"; caminho(c, x, y, tw, 58, 29); c.fill();
          c.fillStyle = "#1B7A3E"; c.fillText("✓ " + t, x + 22, y + 30); x += tw + 14;
        });
      }
      // Rodapé (espaço livre acima para o sticker de link)
      c.textBaseline = "middle"; c.textAlign = "center"; c.fillStyle = "#fff";
      c.font = F(900, 46); c.fillText(adotado ? "Conheça outros pets no Abanô" : "Me adota pelo Abanô", W / 2, 1730);
      c.font = F(700, 32); c.globalAlpha = .92; c.fillText("abano.com.br/adocao", W / 2, 1790); c.globalAlpha = 1;
      c.textAlign = "left";
      return new Promise((ok) => cv.toBlob((b) => ok(b), "image/png"));
    }
    function montar() {
      dlg = document.createElement("dialog");
      dlg.className = "story-dialogo";
      dlg.setAttribute("aria-labelledby", "story-ado-titulo");
      dlg.innerHTML = `<div class="story-topo"><h2 id="story-ado-titulo">Compartilhar no Story</h2><button type="button" class="story-fechar" aria-label="Fechar">&times;</button></div>
        <div class="story-previa"><img alt="Arte do pet para adoção no Story"><p class="story-carregando">Preparando a arte…</p></div>
        <p class="story-dica">No Instagram, toque em <b>Story</b>. Depois use o <b>sticker de link</b> e cole o link do pet: ele já fica copiado.</p>
        <div class="story-acoes"><button type="button" class="btn" data-s="partilhar">Compartilhar no Story</button><button type="button" class="btn btn-sec" data-s="baixar">Baixar imagem</button></div>`;
      document.body.appendChild(dlg);
      dlg.querySelector(".story-fechar").addEventListener("click", () => dlg.close());
      dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
      dlg.querySelector('[data-s="partilhar"]').addEventListener("click", partilhar);
      dlg.querySelector('[data-s="baixar"]').addEventListener("click", baixar);
    }
    function copiar() { try { navigator.clipboard.writeText(urlPet(atual.p)).catch(() => {}); } catch (e) {} }
    async function partilhar() {
      if (!atual || !atual.arquivo) return;
      copiar();
      const dados = { files: [atual.arquivo] };
      if (navigator.canShare && navigator.canShare(dados)) {
        try { await navigator.share(dados); toast("Link copiado! No Story, use o sticker de link e cole."); } catch (e) {}
        return;
      }
      baixar(true);
    }
    function baixar(semCopiar) {
      if (!atual || !atual.arquivo) return;
      if (semCopiar !== true) copiar();
      const a = document.createElement("a");
      a.href = atual.url; a.download = atual.arquivo.name;
      document.body.appendChild(a); a.click(); a.remove();
      toast("Imagem baixada e link copiado! Poste no Story e use o sticker de link.");
    }
    async function abrir(p, descr) {
      if (!dlg) montar();
      if (atual && atual.url) URL.revokeObjectURL(atual.url);
      const eu = atual = { p };
      const img = dlg.querySelector(".story-previa img"), car = dlg.querySelector(".story-carregando");
      img.hidden = true; car.hidden = false; car.textContent = "Preparando a arte…";
      dlg.querySelectorAll(".story-acoes .btn").forEach((b) => { b.disabled = true; });
      dlg.showModal();
      const blob = await gerar(p, descr).catch(() => null);
      if (atual !== eu) return;
      if (!blob) { car.textContent = "Não deu para preparar a arte agora. Tente de novo."; return; }
      eu.arquivo = new File([blob], "abano-adocao-" + String(p.nome || "pet").toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-") + ".png", { type: "image/png" });
      eu.url = URL.createObjectURL(blob);
      img.src = eu.url; img.hidden = false; car.hidden = true;
      dlg.querySelectorAll(".story-acoes .btn").forEach((b) => { b.disabled = false; });
    }
    return { abrir, gerar };
  })();

  // ---------- Página do pet ----------
  async function telaPet(id) {
    centro.innerHTML = '<p class="carregando">Carregando…</p>';
    const r = await sb.from("pets_adocao").select("*, " + ORG).eq("id", id).maybeSingle();
    const p = r.data;
    if (r.error || !p || !p.org) {
      meta("Pet não encontrado | Abanô", null, "adocao.html");
      centro.innerHTML = voltar("adocao.html") + '<div class="vazio-ado"><h3>Este anúncio não está mais no ar</h3><p>Ele pode ter sido adotado ou removido. Veja outros pets esperando por uma família.</p><a class="btn" href="adocao.html">Ver pets para adoção</a></div>';
      return;
    }
    const o = p.org;
    const descr = [A.ESPECIES[p.especie], A.SEXOS[p.sexo], A.IDADES[p.idade], p.porte ? A.PORTES[p.porte] : ""].filter(Boolean).join(" · ");
    meta(p.nome + " para adoção em " + p.cidade + " | Abanô", (p.nome + ": " + descr + ", em " + p.cidade + "/" + p.estado + ". " + (p.descricao || "")).slice(0, 155), "adocao.html?pet=" + encodeURIComponent(p.id));
    const vencido = new Date(p.expira_em) < new Date();
    const saude = [["vacinado", "Vacinado"], ["castrado", "Castrado"], ["vermifugado", "Vermifugado"]].map(([k, t]) => `<li class="${p[k] ? "sim" : ""}">${p[k] ? SVG_OK : ""}${p[k] ? t : "Não " + t.toLowerCase()}</li>`).join("");
    const conv = [["bom_criancas", "crianças"], ["bom_caes", "cães"], ["bom_gatos", "gatos"]].filter(([k]) => p[k] !== null).map(([k, t]) => `<li class="${p[k] ? "sim" : ""}">${p[k] ? SVG_OK + "Convive com " + t : "Não convive com " + t}</li>`).join("");
    const fotos = p.fotos.filter(fotoOk);
    const podePedir = p.status !== "adotado" && !vencido;
    const ICO_P = {
      partilhar: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="17.5" cy="5.5" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/><path d="m8.7 10.8 6.6-4M8.7 13.2l6.6 4"/></svg>',
      sobre: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h7.5l4.5 4.5v12.5h-12z"/><path d="M14 3.5V8h4.5M9 12h6M9 15.5h6"/></svg>',
      assumir: SVG_CORACAO,
      motivo: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="6.5" cy="10" rx="2" ry="2.5"/><ellipse cx="10" cy="6" rx="2" ry="2.5"/><ellipse cx="14" cy="6" rx="2" ry="2.5"/><ellipse cx="17.5" cy="10" rx="2" ry="2.5"/><path d="M12 12c-3 0-5.5 3.3-5.5 5.4 0 1.5 1.3 2.3 2.7 2.3 1.2 0 1.8-.6 2.8-.6s1.6.6 2.8.6c1.4 0 2.7-.8 2.7-2.3 0-2.1-2.5-5.4-5.5-5.4z"/></svg>',
      saude: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5v5a4 4 0 0 0 8 0v-5M6 3.5H4.5M14 3.5h1.5M10 12.5v2a5 5 0 0 0 10 0v-2"/><circle cx="20" cy="10.5" r="2"/></svg>',
      necess: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5M12 16h.01"/></svg>',
      pessoa: ICO.pessoa,
      como: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.5" cy="6.5" r="1.3"/><circle cx="4.5" cy="12" r="1.3"/><circle cx="4.5" cy="17.5" r="1.3"/></svg>',
      especie: p.especie === "gato" ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-8.5L4 4l4.5 3.5h7L20 4l-1 7.5V20"/><path d="M5 20h14M9.5 13h.01M14.5 13h.01M11 16h2"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9.5 3.5 6.5 6 4.5l2.5 2h7l2.5-2 2.5 2-1.5 3M5 9.5V15a7 7 0 0 0 14 0V9.5"/><path d="M9.5 12.5h.01M14.5 12.5h.01M10.5 16h3"/></svg>'
    };
    const ITEM = (cls, ico, titulo, corpo) => `<section class="info-ado ${cls}"><span class="info-ico">${ico}</span><div><h2>${titulo}</h2>${corpo}</div></section>`;
    const txt = (t) => `<p>${esc(t)}</p>`;
    const lista = (t) => { const l = String(t).split(/\n|;/).map((x) => x.replace(/^[-•*\s]+/, "").trim()).filter(Boolean); return l.length > 1 ? `<ul>${l.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : `<ul><li>${esc(l[0] || t)}</li></ul>`; };
    const chips = [["vacinado", "Vacinado"], ["castrado", "Castrado"], ["vermifugado", "Vermifugado"]].map(([k, t]) => `<li class="${p[k] ? "sim" : "nao"}">${p[k] ? '<svg class="ok" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7.5 12.3 3 3 6-6.3"/></svg>' : ICO.pata}${p[k] ? t : "Não " + t.toLowerCase()}</li>`).join("")
      + [["bom_criancas", "crianças"], ["bom_caes", "cães"], ["bom_gatos", "gatos"]].filter(([k]) => p[k] !== null && p[k] !== undefined).map(([k, t]) => `<li class="${p[k] ? "sim" : "nao"}">${p[k] ? '<svg class="ok" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7.5 12.3 3 3 6-6.3"/></svg>' : ICO.pata}${p[k] ? "Convive com " + t : "Não convive com " + t}</li>`).join("");
    const ondeEsta = [p.regiao ? esc(p.regiao) : "", p.onde_esta === "lar_temporario" ? "Em lar temporário" : p.onde_esta === "comigo" ? "Com quem anuncia" : ""].filter(Boolean).join(" · ");
    const statusTxt = p.status === "adotado" ? "Adotado" : p.status === "em_processo" ? "Em processo de adoção" : vencido ? "Anúncio vencido" : "Para adoção";
    const nomeAnun = o.tipo === "pessoa" ? String(o.nome || "").split(" ")[0] : o.nome;
    centro.innerHTML = `<div class="pet-topo">${voltar("adocao.html")}
        <div class="pet-topo-acoes">
          <span class="menu-partilha"><button type="button" class="redondo" id="btn-partilhar" aria-expanded="false" aria-controls="partilha-menu" aria-label="Compartilhar ${esc(p.nome)}">${ICO_P.partilhar}</button>
            <span class="partilha-menu" id="partilha-menu" hidden><button type="button" id="btn-story-ado"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1.1"/></svg>Compartilhar no Story</button><button type="button" id="btn-compartilhar-ado"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>Enviar link</button></span></span>
          ${botaoFav(p.id, p.nome)}
        </div></div>
      <div class="pet-ado">
        <div class="galeria">
          <div class="carrossel" id="carrossel" tabindex="0" aria-label="Fotos de ${esc(p.nome)}${fotos.length > 1 ? ", deslize para ver mais" : ""}">${fotos.length ? fotos.map((f, i) => `<img src="${esc(f)}" alt="Foto ${i + 1} de ${esc(p.nome)}"${i ? ' loading="lazy"' : ""} decoding="async">`).join("") : `<span class="sem-foto">${ICO.pata}</span>`}</div>
          ${fotos.length > 1 ? `<div class="pontos" role="tablist">${fotos.map((f, i) => `<button type="button" data-ponto="${i}" aria-label="Foto ${i + 1}"${i === 0 ? ' aria-current="true"' : ""}></button>`).join("")}</div>
            <button type="button" class="seta-foto ant" data-passo="-1" aria-label="Foto anterior"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button><button type="button" class="seta-foto prox" data-passo="1" aria-label="Próxima foto"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>` : ""}
        </div>
        <div class="pet-info">
          <div class="pet-nome"><h1>${esc(p.nome)}</h1><span class="selo-para ${esc(p.status)}${vencido ? " vencido" : ""}">${ICO.pata}${statusTxt}</span></div>
          <p class="pet-dados"><span>${ICO_P.especie}${esc(A.ESPECIES[p.especie] || "")}</span>${p.sexo ? `<i aria-hidden="true">•</i><span>${ICO[p.sexo] || ""}${esc(A.SEXOS[p.sexo])}</span>` : ""}${p.idade ? `<i aria-hidden="true">•</i><span>${ICO.idade}${esc(A.IDADES[p.idade])}</span>` : ""}${p.porte ? `<i aria-hidden="true">•</i><span>${ICO.porte}${esc(A.PORTES[p.porte])}</span>` : ""}</p>
          <p class="pet-dados"><span>${ICO.local}${esc(p.cidade)} / ${esc(p.estado)}${ondeEsta ? ` <small>· ${ondeEsta}</small>` : ""}</span></p>
          <ul class="saude">${chips}</ul>
          <p class="declarado">Saúde e convivência informadas por quem anuncia, não atestadas por veterinário. Na dúvida, pergunte e peça a carteirinha de vacinação.</p>

          ${p.descricao ? ITEM("", ICO_P.sobre, `Sobre ${esc(p.nome)}`, txt(p.descricao)) : ""}
          ${p.compromissos ? ITEM("assumir", ICO_P.assumir, "O que o adotante vai precisar assumir", lista(p.compromissos)) : ""}
          ${p.necessidades ? ITEM("", ICO_P.necess, "Necessidades especiais", txt(p.necessidades)) : ""}
          ${p.motivo ? ITEM("", ICO_P.motivo, "Por que está para adoção", txt(p.motivo)) : ""}
          ${p.saude ? ITEM("", ICO_P.saude, "Saúde que o anunciante conhece", txt(p.saude)) : ""}
          <a class="info-ado anunciante" href="adocao.html?anunciante=${encodeURIComponent(o.id)}"><span class="info-ico">${ICO_P.pessoa}</span><div><h2>Quem anuncia</h2><p><b>${esc(nomeAnun)}</b> · ${esc(TIPO_ANUNCIANTE[o.tipo] || "")}<br>${esc(o.cidade)} / ${esc(o.estado)}</p><p class="selos-linha">${o.tipo === "pessoa" ? (o.telefone_confirmado ? `<span class="verificada">${SVG_OK}Telefone confirmado</span>` : "") : selo(o)}</p></div><span class="ver-perfil">Ver perfil e histórico de anúncios</span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></a>
          ${podePedir ? ITEM("como", ICO_P.como, "Como funciona a adoção", `<ol><li>Toque em <b>Quero adotar</b> e responda algumas perguntas.</li><li>${esc(nomeAnun)} avalia o seu pedido.</li><li>Se aceitar, vocês trocam o WhatsApp e combinam de se conhecer.</li></ol>`) : `<p class="info-ado fim">${p.status === "adotado" ? esc(p.nome) + " já encontrou uma família! 💛" : "Este anúncio venceu."} <a href="adocao.html?v=pets">Ver outros pets</a></p>`}
          <details class="info-ado seguranca-v2"><summary><span class="info-ico">${ICO.escudo}</span><div><h2>Adoção com segurança</h2><p>Confira dicas importantes para uma adoção responsável e segura.</p></div><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></summary>${SEGURANCA}${SELOS_EXPLICA}</details>
          <button type="button" class="link-botao denunciar-ado" id="btn-denunciar-ado">Denunciar este anúncio</button>
        </div>
      </div>
      ${podePedir ? `<div class="barra-adotar"><button type="button" class="btn" id="btn-adotar">${SVG_CORACAO}Quero adotar ${esc(p.nome)}</button></div>` : ""}`;
    document.body.classList.toggle("com-barra-adotar", podePedir);
    // Fotos: deslizar, bolinhas e setas
    const car = $("carrossel");
    const pontos = centro.querySelectorAll("[data-ponto]");
    const fotoAtual = () => Math.round(car.scrollLeft / Math.max(1, car.clientWidth));
    const irFoto = (i) => car.scrollTo({ left: Math.max(0, Math.min(fotos.length - 1, i)) * car.clientWidth, behavior: "smooth" });
    if (pontos.length) {
      car.addEventListener("scroll", () => { const i = fotoAtual(); pontos.forEach((b, k) => b.setAttribute("aria-current", String(k === i))); }, { passive: true });
      pontos.forEach((b) => b.addEventListener("click", () => irFoto(Number(b.dataset.ponto))));
      centro.querySelectorAll("[data-passo]").forEach((b) => b.addEventListener("click", () => irFoto(fotoAtual() + Number(b.dataset.passo))));
      car.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") irFoto(fotoAtual() + 1); if (e.key === "ArrowLeft") irFoto(fotoAtual() - 1); });
    }
    // Menu de compartilhar
    const bp = $("btn-partilhar"), menuP = $("partilha-menu");
    const fecharMenuP = () => { menuP.hidden = true; bp.setAttribute("aria-expanded", "false"); };
    bp.addEventListener("click", (e) => { e.stopPropagation(); menuP.hidden = !menuP.hidden; bp.setAttribute("aria-expanded", String(!menuP.hidden)); });
    document.addEventListener("click", (e) => { if (!e.target.closest(".menu-partilha")) fecharMenuP(); });
    menuP.addEventListener("click", () => setTimeout(fecharMenuP, 0));
    const ba = $("btn-adotar");
    if (ba) ba.addEventListener("click", async () => {
      if (!exigirConta()) return;
      if (!eu.foto_url) {
        if (confirm("Para pedir para adotar, coloque uma foto sua no perfil. Ela traz mais segurança para a ONG e para você.\n\nIr para Minha conta agora?")) location.href = "conta.html?volta=" + encodeURIComponent(location.pathname + location.search);
        return;
      }
      if (!(await C.garantirEmail(eu))) return;   // confirma o e-mail só agora, na hora de adotar
      abrirQuestionario(p);
    });
    $("btn-story-ado").addEventListener("click", () => storyAdo.abrir(p, descr));
    $("btn-compartilhar-ado").addEventListener("click", async () => {
      const url = "https://abano.com.br/adocao.html?pet=" + encodeURIComponent(p.id);
      if (navigator.share) { try { await navigator.share({ title: p.nome + " para adoção", url: url }); } catch (e) {} return; }
      try { await navigator.clipboard.writeText(url); toast("Link copiado!"); } catch (e) { prompt("Copie o link:", url); }
    });
    $("btn-denunciar-ado").addEventListener("click", async () => {
      if (!exigirConta()) return;
      const detalhe = prompt("O que há de errado com este anúncio? (venda disfarçada, golpe, maus-tratos…)");
      if (detalhe === null) return;
      const r2 = await sb.from("denuncias").insert({ denunciante: eu.id, alvo_tipo: "perfil", perfil: p.autor, motivo: "outro", detalhe: ("Anúncio de adoção de " + p.nome + ": " + detalhe).slice(0, 500) });
      if (r2.error && r2.error.code !== "23505") { toast(C.traduzir(r2.error)); return; }
      toast("Denúncia enviada. Obrigado por cuidar dos pets!");
    });
  }

  // ---------- Perfil do anunciante: quem é, selos e histórico de anúncios ----------
  async function telaAnunciante(id) {
    centro.innerHTML = '<p class="carregando">Carregando…</p>';
    const r = await sb.from("organizacoes").select("id,nome,tipo,cidade,estado,instagram,site,descricao,telefone_confirmado,criado_em,dono,status").eq("id", id).maybeSingle();
    const o = r.data;
    if (r.error || !o || o.status !== "aprovada") {
      centro.innerHTML = voltar("adocao.html") + '<div class="vazio-ado"><h3>Anunciante não encontrado</h3><p>Este perfil não está disponível.</p><a class="btn" href="adocao.html">Ver animais para adoção</a></div>';
      return;
    }
    const [pf, an] = await Promise.all([
      sb.from("perfis").select("nome,usuario,foto_url,criado_em").eq("id", o.dono).maybeSingle(),
      sb.from("pets_adocao").select("id,nome,fotos,status,cidade,estado,criado_em,especie").eq("org", o.id).eq("removido", false).order("criado_em", { ascending: false }).limit(60)
    ]);
    const u = pf.data || {};
    const pessoa = o.tipo === "pessoa";
    const nome = pessoa ? (u.nome || o.nome) : o.nome;
    const desde = new Date(u.criado_em || o.criado_em).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    meta(nome + " | Anunciante de adoção no Abanô", "Perfil de anunciante de adoção no Abanô: selos, cidade e histórico de anúncios.", "adocao.html?anunciante=" + encodeURIComponent(o.id));
    const fotoU = fotoOk(u.foto_url) ? `<img src="${esc(u.foto_url)}" alt="">` : esc(nome.charAt(0).toUpperCase());
    const ROT = { disponivel: "Disponível", em_processo: "Em processo", adotado: "Adotado" };
    const lista = an.data || [];
    const tempoAtras = (iso) => { const d = Math.round((Date.now() - new Date(iso)) / 864e5); return d <= 0 ? "hoje" : d === 1 ? "há 1 dia" : d < 30 ? "há " + d + " dias" : new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" }); };
    centro.innerHTML = `${voltar("adocao.html")}
      <section class="anunciante">
        <header class="anunciante-topo"><span class="anunciante-foto" aria-hidden="true">${fotoU}</span>
          <div><h1>${esc(nome)}</h1>
            <p class="meta">${esc(o.cidade)}, ${esc(o.estado)} · No Abanô desde ${esc(desde)}</p>
            <p class="selos-linha">${selo(o)}</p>
            ${!pessoa && o.instagram ? `<p class="meta">${esc(o.instagram)}</p>` : ""}</div></header>
        ${o.descricao ? `<p class="anunciante-sobre">${esc(o.descricao)}</p>` : ""}
        <div class="anunciante-botoes">
          <button type="button" class="btn btn-sec" id="anun-compartilhar">Compartilhar perfil</button>
          ${u.usuario ? `<a class="btn btn-sec" href="comunidade/?u=${encodeURIComponent(u.usuario)}">Ver na Comunidade</a>` : ""}
          <button type="button" class="link-botao" id="anun-denunciar">Denunciar perfil</button>
        </div>
        <h2>Anúncios de adoção</h2>
        ${lista.length ? `<ul class="anuncios-hist">${lista.map((x) => `<li><a href="adocao.html?pet=${encodeURIComponent(x.id)}">
            <span class="hist-foto">${x.fotos && fotoOk(x.fotos[0]) ? `<img src="${esc(x.fotos[0])}" alt="" loading="lazy">` : ""}</span>
            <span><b>${esc(x.nome)}</b><small>Publicado ${tempoAtras(x.criado_em)} · ${esc(x.cidade)}, ${esc(x.estado)}</small><span class="selo-hist ${x.status}">${ROT[x.status] || ""}</span></span></a></li>`).join("")}</ul>`
          : '<p class="meta">Nenhum anúncio publicado ainda.</p>'}
        ${SELOS_EXPLICA.replace("<details", "<details open")}
      </section>`;
    $("anun-compartilhar").addEventListener("click", async () => {
      const url = "https://abano.com.br/adocao.html?anunciante=" + encodeURIComponent(o.id);
      if (navigator.share) { try { await navigator.share({ title: nome + " no Abanô", url: url }); } catch (e) {} return; }
      try { await navigator.clipboard.writeText(url); toast("Link copiado!"); } catch (e) { prompt("Copie o link:", url); }
    });
    $("anun-denunciar").addEventListener("click", async () => {
      if (!exigirConta()) return;
      const detalhe = prompt("O que há de errado com este perfil? (venda disfarçada, golpe, fotos roubadas, anúncio falso…)");
      if (detalhe === null) return;
      const r2 = await sb.from("denuncias").insert({ denunciante: eu.id, alvo_tipo: "perfil", perfil: o.dono, motivo: "outro", detalhe: ("Perfil de anunciante de adoção (" + nome + "): " + detalhe).slice(0, 500) });
      if (r2.error && r2.error.code !== "23505") { toast(C.traduzir(r2.error)); return; }
      toast("Denúncia enviada. A equipe do Abanô vai analisar.");
    });
  }

  // ---------- Questionário "Quero adotar" ----------
  const dq = $("dialogo-adotar"), fq = $("form-adotar");
  $("ad-ciente").textContent = A.CIENTE;
  $("adotar-perguntas").innerHTML = A.PERGUNTAS.map((p) => {
    if (p.tipo === "opcoes") return `<fieldset data-pergunta="${p.id}"><legend>${esc(p.rotulo)}</legend><div class="opcoes">${p.opcoes.map((o) => `<label class="opcao"><input type="radio" name="${p.id}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join("")}</div></fieldset>`;
    const campo = p.tipo === "texto_longo" ? `<textarea id="q-${p.id}" name="${p.id}" maxlength="600"></textarea>` : `<input id="q-${p.id}" name="${p.id}" type="text" maxlength="200">`;
    return `<fieldset data-pergunta="${p.id}"><label class="rot" for="q-${p.id}">${esc(p.rotulo)}</label>${p.dica ? `<span class="ajuda">${esc(p.dica)}</span>` : ""}${campo}</fieldset>`;
  }).join("");
  let petAtual = null;
  function abrirQuestionario(p) {
    petAtual = p;
    fq.reset(); aviso($("adotar-aviso"), "");
    $("adotar-titulo").textContent = "Quero adotar " + p.nome;
    $("ad-cidade").value = eu.cidade || "";
    dq.showModal();
  }
  $("fechar-adotar").addEventListener("click", () => dq.close());
  fq.addEventListener("submit", async (e) => {
    e.preventDefault();
    const av = $("adotar-aviso");
    const respostas = {};
    for (const p of A.PERGUNTAS) {
      const v = p.tipo === "opcoes" ? ((fq.querySelector(`input[name="${p.id}"]:checked`) || {}).value || "") : fq[p.id].value.trim();
      if (!v) {
        aviso(av, "Responda: " + p.rotulo);
        const alvo = fq.querySelector(`[data-pergunta="${p.id}"]`);
        alvo.scrollIntoView({ block: "center", behavior: "smooth" });
        const foco = alvo.querySelector("input, textarea"); if (foco) setTimeout(() => foco.focus({ preventScroll: true }), 300);
        return;
      }
      respostas[p.id] = v;
    }
    const whatsapp = A.soDigitos(fq.whatsapp.value);
    if (!A.whatsappValido(whatsapp)) { aviso(av, "Digite seu WhatsApp com DDD, por exemplo (21) 99999-9999."); fq.whatsapp.focus(); return; }
    if (fq.cidade.value.trim().length < 2) { aviso(av, "Digite sua cidade."); fq.cidade.focus(); return; }
    if (!fq.ciente.checked) { aviso(av, "Marque que está ciente dos cuidados e gastos com o pet."); fq.ciente.focus(); return; }
    respostas.ciente = "Sim";
    const b = $("adotar-enviar"); b.disabled = true; b.textContent = "Enviando…";
    const r = await sb.from("pedidos_adocao").insert({ pet: petAtual.id, adotante: eu.id, respostas: respostas, whatsapp: whatsapp, cidade: fq.cidade.value.trim(), estado: eu.estado });
    b.disabled = false; b.textContent = "Enviar pedido de adoção";
    if (r.error) {
      aviso(av, r.error.code === "23505" ? "Você já enviou um pedido para este pet. Acompanhe em Meus pedidos." : C.traduzir(r.error));
      return;
    }
    dq.close();
    toast("Pedido enviado! A ONG recebe um aviso por e-mail.");
    setTimeout(() => { location.href = "adocao.html?v=pedidos"; }, 1400);
  });

  // ---------- Meus pedidos ----------
  async function telaPedidos() {
    meta("Meus pedidos de adoção | Abanô", null, "adocao.html");
    if (!sessao) { centro.innerHTML = voltar("adocao.html") + '<div class="vazio-ado"><h3>Seus pedidos de adoção</h3><p>Entre na sua conta para acompanhar seus pedidos.</p><a class="btn" href="entrar.html?volta=%2Fadocao.html%3Fv%3Dpedidos">Entrar</a></div>'; return; }
    centro.innerHTML = voltar("adocao.html") + '<header class="ado-topo"><div><h1>Meus pedidos de adoção</h1></div><p>Quando a ONG aceita, o WhatsApp dela aparece aqui.</p></header><div class="lista-ong" id="meus-pedidos"><p class="carregando">Carregando…</p></div>';
    const r = await sb.from("pedidos_adocao")
      .select("id, status, criado_em, respondido_em, post_compartilhado, pet:pets_adocao!pedidos_adocao_pet_fkey(id,nome,fotos,cidade,estado), org:organizacoes!pedidos_adocao_org_fkey(nome,tipo)")
      .eq("adotante", eu ? eu.id : sessao.user.id).order("criado_em", { ascending: false });
    const box = $("meus-pedidos");
    if (r.error) { box.innerHTML = '<p class="carregando">' + esc(C.traduzir(r.error)) + "</p>"; return; }
    if (!r.data.length) { box.innerHTML = '<div class="vazio-ado"><h3>Você ainda não pediu para adotar</h3><p>Veja os pets esperando por uma família.</p><a class="btn" href="adocao.html">Ver pets para adoção</a></div>'; return; }
    const ROT = { enviado: "Aguardando a resposta da ONG", aceito: "Aceito!", recusado: "Não seguiu desta vez", cancelado: "Cancelado por você", adotado: "Adoção concluída! 🎉" };
    const porId = new Map(r.data.map((pd) => [pd.id, pd]));
    box.innerHTML = r.data.map((pd) => {
      const pet = pd.pet || {}, o = pd.org || {};
      return `<article class="pedido" data-pedido="${esc(pd.id)}">
        <div class="pedido-topo">${pet.fotos && fotoOk(pet.fotos[0]) ? `<img src="${esc(pet.fotos[0])}" alt="">` : ""}
          <div><h3><a href="adocao.html?pet=${encodeURIComponent(pet.id || "")}">${esc(pet.nome || "Pet")}</a> · ${esc(o.nome || "")}</h3>
          <p class="meta">Pedido de ${new Date(pd.criado_em).toLocaleDateString("pt-BR")} · <b>${ROT[pd.status]}</b></p></div></div>
        ${pd.status === "aceito" ? '<div class="contato" data-contato><span>A ONG aceitou seu pedido.</span><button type="button" class="btn btn-sec" data-ver-contato>Ver WhatsApp da ONG</button></div>' : ""}
        ${pd.status === "adotado" ? `<div class="adotou">${pd.post_compartilhado
          ? `<span>Você compartilhou essa alegria com a Comunidade. 💛</span><a class="btn btn-sec" href="comunidade/?p=${encodeURIComponent(pd.post_compartilhado)}">Ver a publicação</a>`
          : `<span>Bem-vindo à família, ${esc(pet.nome || "pet")}! Quer contar para a Comunidade? Só publica se você quiser.</span><button type="button" class="btn" data-compartilhar>Compartilhar com a Comunidade</button>`}</div>` : ""}
        ${pd.status === "enviado" || pd.status === "aceito" ? '<div class="ado-acoes"><button type="button" class="link-botao" data-cancelar style="min-height:44px">Cancelar pedido</button></div>' : ""}
      </article>`;
    }).join("");
    const abrirPartilha = q.get("compartilhar");
    if (abrirPartilha && porId.get(abrirPartilha) && porId.get(abrirPartilha).status === "adotado" && !porId.get(abrirPartilha).post_compartilhado) compartilharAdocao(porId.get(abrirPartilha));
    box.addEventListener("click", async (e) => {
      const card = e.target.closest("[data-pedido]"); if (!card) return;
      const id = card.dataset.pedido;
      if (e.target.closest("[data-compartilhar]")) { compartilharAdocao(porId.get(id)); return; }
      if (e.target.closest("[data-ver-contato]")) {
        const c = await sb.rpc("contato_pedido", { p_pedido: id });
        if (c.error || !c.data) { toast("Não deu para abrir o contato agora."); return; }
        card.querySelector("[data-contato]").innerHTML = `<span>${esc(c.data.nome)}: ${esc(A.formatarWhatsapp(c.data.whatsapp))}</span><a class="btn" href="${esc(A.linkWhatsapp(c.data.whatsapp, "Olá! Meu pedido de adoção foi aceito pelo Abanô."))}" target="_blank" rel="noopener">Abrir no WhatsApp</a>`;
      } else if (e.target.closest("[data-cancelar]")) {
        if (!confirm("Cancelar este pedido de adoção?")) return;
        const c = await sb.rpc("cancelar_pedido", { p_pedido: id });
        if (c.error) { toast(C.traduzir(c.error)); return; }
        toast("Pedido cancelado."); telaPedidos();
      }
    });
  }

  // ---------- Compartilhar a adoção (opcional, o texto vem pronto) ----------
  function compartilharAdocao(pd) {
    const pet = pd.pet || {}, o = pd.org || {};
    const foto = pet.fotos && fotoOk(pet.fotos[0]) ? pet.fotos[0] : "";
    const texto = `🏡💛 Hoje é dia de festa: ${pet.nome || "meu novo pet"} chegou para fazer parte da família! Adotei pelo Abanô${o.nome ? ", com a ajuda de " + o.nome : ""}. Adotar é um ato de amor! 🐾🎉`;
    const d = document.createElement("dialog");
    d.className = "dialogo-ado dialogo-partilha";
    d.setAttribute("aria-labelledby", "partilha-titulo");
    d.innerHTML = `<form class="form-ado" novalidate>
      <div class="cab"><h2 id="partilha-titulo">Comemore com a Comunidade</h2><button type="button" class="fechar" data-fechar aria-label="Fechar">&times;</button></div>
      <p class="sub">Montamos a publicação para você. Mude o texto como quiser, ou feche se preferir não compartilhar.</p>
      <div class="partilha-previa">${foto ? `<img src="${esc(foto)}" alt="Foto de ${esc(pet.nome || "pet")}">` : ""}<span class="partilha-selo">Adotou pelo Abanô</span></div>
      <label class="rot" for="partilha-texto">Texto da publicação</label>
      <textarea id="partilha-texto" maxlength="2000" rows="4">${esc(texto)}</textarea>
      <p class="aviso-conta" data-aviso role="alert" hidden></p>
      <button type="submit" class="btn">Publicar no feed</button>
      <button type="button" class="link-botao partilha-nao" data-fechar>Agora não</button>
    </form>`;
    document.body.appendChild(d);
    const fechar = () => { d.close(); d.remove(); };
    d.querySelectorAll("[data-fechar]").forEach((b) => b.addEventListener("click", fechar));
    d.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
    d.querySelector("form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const b = d.querySelector("[type=submit]"); b.disabled = true; b.textContent = "Publicando…";
      const r = await sb.rpc("compartilhar_adocao", { p_pedido: pd.id, p_texto: d.querySelector("textarea").value.trim() });
      if (r.error) { b.disabled = false; b.textContent = "Publicar no feed"; aviso(d.querySelector("[data-aviso]"), C.traduzir(r.error)); return; }
      fechar();
      toast("Publicado! A Comunidade vai adorar. 💛");
      setTimeout(() => { location.href = "comunidade/?p=" + encodeURIComponent(r.data); }, 1200);
    });
    d.showModal();
  }

  (async function iniciar() {
    await carregarEu();
    if (q.get("pet")) return telaPet(q.get("pet"));
    if (q.get("anunciante")) return telaAnunciante(q.get("anunciante"));
    if (q.get("v") === "pedidos") return telaPedidos();
    if (q.get("v") === "pets" || q.get("fav") === "1" || ["especie", "porte", "idade", "sexo", "estado", "tipo"].some((k) => q.get(k))) return telaPets();
    return telaInicio();
  })();
})();
