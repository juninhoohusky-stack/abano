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
  const SEGMENTOS = { alimentacao: "Alimentação e rações", acessorios: "Acessórios e brinquedos", higiene: "Higiene e cuidados", saude: "Saúde veterinária", moda: "Moda pet", hospedagem: "Hotéis e hospedagens pet friendly", passeios: "Passeios e experiências", outros: "Outros" };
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
    if (/influenciador/.test(m) && /does not exist|schema cache/.test(m)) return "O Pet Influencers está sendo ativado. Tente de novo em instantes.";
    if (/P0001/.test((e && e.code) || "") || /^[A-ZÁÉÍÓÚ]/.test(m)) return m;
    return "Algo deu errado. Tente de novo.";
  };

  // ---------- Estado ----------
  const est = { sessao: null, eu: null, lista: null, favs: new Set(), filtros: { uf: "", cidade: "", especies: [], cats: [], busca: "" } };
  const SEL = "*, dono:perfis!influenciadores_perfil_fkey(id,usuario,nome,foto_url), pet_info:pets!influenciadores_pet_fkey(id,nome,foto_url,especie), redes:influenciador_redes(rede,nome_rede,usuario,link,seguidores,ordem)";
  const publico = (i) => i.vitrine && !i.pausado && !i.retirado && i.dono && i.dono.usuario !== OFICIAL;
  const fotoCard = (i) => fotoOk(i.foto_destaque) || fotoOk(i.pet_info && i.pet_info.foto_url) || fotoOk(i.dono && i.dono.foto_url);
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
    return { v: ["embaixadores", "sobre", "cadastro"].indexOf(q.get("v")) >= 0 ? q.get("v") : "vitrine" };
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

  async function desenhar(rolar) {
    const r = rota();
    const banner = $("inf-banner"), abas = $("inf-abas");
    const comBanner = r.v === "vitrine" || r.v === "embaixadores" || r.v === "sobre";
    banner.hidden = !comBanner; abas.hidden = !comBanner;
    abas.querySelectorAll("a").forEach((a) => { if (a.dataset.ir === r.v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if (rolar) window.scrollTo({ top: comBanner && r.v !== "vitrine" ? abas.offsetTop - 80 : 0, behavior: "instant" in window ? "instant" : "auto" });
    tela.innerHTML = '<p class="inf-carregando">Carregando…</p>';
    try {
      if (r.v === "vitrine") await telaVitrine();
      else if (r.v === "embaixadores") await telaEmbaixadores();
      else if (r.v === "sobre") telaSobre();
      else if (r.v === "perfil") await telaPerfil(r.u);
      else if (r.v === "cadastro") await telaCadastro();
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
      <div class="inf-card-selos">${i.embaixador ? seloEmbaixador() : seloInfluencer()}</div>
      ${est.sessao ? `<button type="button" class="inf-fav${fav ? " on" : ""}" data-fav="${esc(i.perfil)}" aria-pressed="${fav}" aria-label="${fav ? "Tirar dos favoritos" : "Favoritar"} ${esc(i.nome_criador)}">${ICO.coracao}</button>` : ""}
      <div class="inf-card-corpo">
        <div class="inf-card-quem">
          <span class="inf-av">${av ? `<img src="${esc(av)}" alt="" loading="lazy">` : esc(i.nome_criador.charAt(0).toUpperCase())}</span>
          <div>
            <h3><a href="influencers.html?u=${esc(d.usuario)}" data-ir="perfil" data-u="${esc(d.usuario)}">${esc(i.nome_criador)}</a></h3>
            <p class="inf-pet">${ICO.pata}${esc(i.nome_pet)}</p>
            <p class="inf-local">${ICO.local}${esc(i.cidade)} - ${esc(i.estado)}</p>
          </div>
        </div>
        ${i.embaixador ? `<div class="inf-card-pi">${seloInfluencer()}</div>` : ""}
        <p class="inf-desc">${esc(i.apresentacao)}</p>
        <ul class="inf-cats">${(i.categorias || []).slice(0, 3).map((c) => `<li>${esc(CAT_CURTA[c] || c)}</li>`).join("")}${(i.categorias || []).length > 3 ? `<li>+${i.categorias.length - 3}</li>` : ""}</ul>
        <ul class="inf-redes" aria-label="Seguidores por rede social">
          ${redes.map((r) => `<li class="r-${esc(r.rede)}" title="${esc(nomeRede(r))}: ${Number(r.seguidores).toLocaleString("pt-BR")} seguidores">${svgRede(r.rede)}<b>${seguidores(r.seguidores)}</b><span class="sr"> seguidores no ${esc(nomeRede(r))}</span></li>`).join("")}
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
      if (f.especies.length && f.especies.indexOf(i.especie) < 0) return false;
      if (f.cats.length && !f.cats.some((c) => (i.categorias || []).indexOf(c) >= 0)) return false;
      if (termos.length) {
        const t = semAcento([i.nome_criador, i.nome_pet, i.dono && i.dono.usuario, i.dono && i.dono.nome].concat(redesOrdem(i).map((r) => r.usuario)).join(" "));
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
      <aside class="inf-filtros" id="inf-filtros" aria-label="Filtrar influenciadores">
        <div class="inf-filtros-topo"><h2>${ICO.filtro}Filtrar influenciadores</h2><button type="button" class="inf-fechar-filtros" id="inf-fechar-filtros" aria-label="Fechar filtros">×</button></div>
        <form id="inf-form-filtros">
          <fieldset><legend>${ICO.local}Localização</legend>
            <div class="inf-duas">
              <label class="sr" for="inf-f-uf">Estado</label>
              <select id="inf-f-uf" name="uf"><option value="">Estado</option>${ufs.map((u) => `<option${u === f.uf ? " selected" : ""}>${u}</option>`).join("")}</select>
              <label class="sr" for="inf-f-cidade">Cidade</label>
              <select id="inf-f-cidade" name="cidade"><option value="">Cidade</option>${cidadesDe(f.uf).map((c) => `<option${c === f.cidade ? " selected" : ""}>${esc(c)}</option>`).join("")}</select>
            </div>
          </fieldset>
          <fieldset><legend>${ICO.pata}Espécie do pet</legend>${checks("especie", ESPECIES, f.especies)}</fieldset>
          <fieldset><legend>${ICO.filtro}Tipo de conteúdo</legend>${checks("cat", { rotina: "Rotina e cotidiano", dicas: "Dicas e cuidados", humor: "Humor e entretenimento", adestramento: "Adestramento", viagens: "Viagens e passeios", resenhas: "Resenhas de produtos", moda: "Moda e acessórios", alimentacao: "Alimentação", saude: "Saúde e bem-estar", outros: "Outros" }, f.cats)}</fieldset>
          <div class="inf-filtros-botoes"><button type="submit" class="btn">Aplicar filtros</button><button type="button" class="btn btn-sec" id="inf-limpar">Limpar filtros</button></div>
        </form>
      </aside>
      <section class="inf-resultados">
        <header class="inf-res-topo">
          <div><h2>Encontre Pet Influencers</h2><p>Descubra criadores por região, tipo de conteúdo e muito mais.</p></div>
          <div class="inf-res-acoes">
            <label class="inf-busca">${ICO.lupa}<span class="sr">Buscar por nome, pet ou @</span><input type="search" id="inf-busca" placeholder="Buscar por nome, pet ou @..." value="${esc(f.busca)}" autocomplete="off" enterkeyhint="search"></label>
            <button type="button" class="btn btn-sec inf-abrir-filtros" id="inf-abrir-filtros" aria-controls="inf-filtros" aria-expanded="false">${ICO.filtro}Filtros<span id="inf-n-filtros"></span></button>
          </div>
        </header>
        <p class="inf-contagem" id="inf-contagem"></p>
        <div class="inf-grade" id="inf-grade"></div>
        <p class="inf-nota">Os números de seguidores são informados pelos próprios criadores e mostrados separadamente em cada rede.</p>
      </section>
    </div>`;
    const grade = $("inf-grade"), cont = $("inf-contagem"), form = $("inf-form-filtros");
    const pintar = () => {
      const res = filtrar(lista);
      const n = f.especies.length + f.cats.length + (f.uf ? 1 : 0) + (f.cidade ? 1 : 0);
      $("inf-n-filtros").textContent = n ? " (" + n + ")" : "";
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
      f.especies = [...form.querySelectorAll('input[name="especie"]:checked')].map((x) => x.value);
      f.cats = [...form.querySelectorAll('input[name="cat"]:checked')].map((x) => x.value);
    };
    const fecharGaveta = () => { $("inf-filtros").classList.remove("aberto"); $("inf-abrir-filtros").setAttribute("aria-expanded", "false"); document.body.classList.remove("inf-travado"); };
    form.uf.addEventListener("change", () => {
      form.cidade.innerHTML = '<option value="">Cidade</option>' + cidadesDe(form.uf.value).map((c) => `<option>${esc(c)}</option>`).join("");
    });
    form.addEventListener("submit", (e) => { e.preventDefault(); lerForm(); pintar(); fecharGaveta(); $("inf-grade").scrollIntoView({ block: "start", behavior: "smooth" }); });
    const limpar = () => { est.filtros = { uf: "", cidade: "", especies: [], cats: [], busca: f.busca }; telaVitrine(); };
    $("inf-limpar").addEventListener("click", limpar);
    grade.addEventListener("click", (e) => { if (e.target.closest("[data-limpar]")) { est.filtros.busca = ""; limpar(); } });
    let pausa;
    $("inf-busca").addEventListener("input", (e) => { clearTimeout(pausa); pausa = setTimeout(() => { f.busca = e.target.value.trim(); pintar(); }, 200); });
    $("inf-abrir-filtros").addEventListener("click", () => { $("inf-filtros").classList.add("aberto"); $("inf-abrir-filtros").setAttribute("aria-expanded", "true"); document.body.classList.add("inf-travado"); });
    $("inf-fechar-filtros").addEventListener("click", fecharGaveta);
    pintar();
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
        <p>Os embaixadores são criadores escolhidos pela equipe da Abanô para representar a nossa comunidade. Não existe inscrição para embaixador: a equipe acompanha os Pet Influencers cadastrados e faz o convite.</p></div>
      </div>
      <h3 class="inf-sub">Benefícios do programa</h3>
      <ul class="inf-beneficios">${BENEFICIOS.map(([t, d]) => `<li><span>${ICO.ok}</span><div><b>${esc(t)}</b><small>${esc(d)}</small></div></li>`).join("")}</ul>
      <h3 class="inf-sub">Nossos embaixadores</h3>
      ${lista.length ? `<div class="inf-grade">${lista.map(cartao).join("")}</div>` : `<div class="inf-vazio">${ICO.coroa}<h3>Os primeiros embaixadores serão anunciados em breve</h3><p>Cadastre-se como Pet Influencer para ficar no radar da equipe da Abanô.</p><a class="btn" href="influencers.html?v=cadastro" data-ir="cadastro">Quero ser Pet Influencer</a></div>`}
    </section>`;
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
        <li><b>Seja encontrado</b><span>Tutores e, no futuro, marcas do mercado pet conhecem o seu trabalho.</span></li>
      </ol>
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
      sb.from("influenciador_contatos").select("*").eq("perfil", p.data.id).maybeSingle()
    ]);
    const outros = (pets.data || []).filter((x) => x.id !== i.pet);
    const capa = fotoOk(i.foto_capa), av = fotoOk(p.data.foto_url) || fotoCard(i), fotoPet = fotoOk(i.pet_info && i.pet_info.foto_url) || fotoOk(i.foto_destaque);
    const c = ct.data && (meu ? ct.data : ct.data.publico ? ct.data : null);
    const fav = est.favs.has(i.perfil);
    document.title = i.nome_criador + " | Pet Influencers Abanô";
    const status = meu && !publico(i) ? `<p class="inf-aviso">${i.retirado ? "A equipe da Abanô tirou o seu perfil da vitrine." + (i.motivo_retirada ? " Motivo: " + esc(i.motivo_retirada) : "") : i.pausado ? "Seu perfil está pausado e não aparece na vitrine." : "Seu cadastro está privado: só você vê esta página."} <a href="influencers.html?v=cadastro" data-ir="cadastro">Mudar</a></p>` : "";
    tela.innerHTML = `${voltar}${status}
    <article class="inf-perfil">
      <div class="inf-capa">${capa ? `<img src="${esc(capa)}" alt="" decoding="async">` : ""}</div>
      <header class="inf-perfil-topo">
        <span class="inf-perfil-av">${av ? `<img src="${esc(av)}" alt="">` : esc(i.nome_criador.charAt(0).toUpperCase())}</span>
        <div class="inf-perfil-nome">
          <h1>${esc(i.nome_criador)}</h1>
          <p class="inf-perfil-arroba"><a href="comunidade/?u=${esc(p.data.usuario)}">@${esc(p.data.usuario)}</a> na Comunidade Abanô</p>
          <p class="inf-local">${ICO.local}${esc(i.cidade)} - ${esc(i.estado)}</p>
          <div class="inf-perfil-selos">${seloInfluencer()}${i.embaixador ? seloEmbaixador() : ""}</div>
        </div>
        <div class="inf-perfil-acoes">
          ${meu ? `<a class="btn" href="influencers.html?v=cadastro" data-ir="cadastro">Editar meu cadastro</a>` : est.sessao ? `<button type="button" class="btn btn-sec inf-fav-perfil${fav ? " on" : ""}" data-fav="${esc(i.perfil)}" aria-pressed="${fav}">${ICO.coracao}<span>Favoritar</span></button>` : ""}
          <a class="btn btn-sec" href="comunidade/?u=${esc(p.data.usuario)}">Ver na Comunidade</a>
        </div>
      </header>
      <div class="inf-perfil-grade">
        <div class="inf-perfil-col">
          <section class="inf-bloco"><h2>Apresentação</h2><p class="inf-apresentacao">${esc(i.apresentacao)}</p>
            <ul class="inf-cats">${(i.categorias || []).map((k) => `<li>${esc(CATEGORIAS[k] || k)}</li>`).join("")}</ul>
            <p class="inf-freq">Publica: <b>${esc(FREQUENCIAS[i.frequencia] || "")}</b></p>
          </section>
          <section class="inf-bloco"><h2>Redes sociais</h2>
            <ul class="inf-redes-lista">${redesOrdem(i).map((r) => `<li><a href="${esc(r.link)}" target="_blank" rel="noopener nofollow ugc" class="r-${esc(r.rede)}"><span class="inf-rede-ico">${svgRede(r.rede)}</span><span class="inf-rede-txt"><b>${esc(nomeRede(r))}</b><small>@${esc(r.usuario)}</small></span><span class="inf-rede-num"><b>${seguidores(r.seguidores)}</b><small>seguidores</small></span></a></li>`).join("")}</ul>
            <p class="inf-nota">Números informados pelo criador.</p>
          </section>
        </div>
        <div class="inf-perfil-col">
          <section class="inf-bloco inf-pet-bloco"><h2>${i.especie === "cachorro_gato" ? "Os pets" : "O pet"}</h2>
            <div class="inf-pet-card">${fotoPet ? `<img src="${esc(fotoPet)}" alt="Foto de ${esc(i.nome_pet)}" loading="lazy">` : `<span class="inf-sem-foto">${ICO.pata}</span>`}<div><b>${esc(i.nome_pet)}</b><small>${esc(ESPECIES[i.especie] || "")}</small></div></div>
          </section>
          ${outros.length ? `<section class="inf-bloco"><h2>Outros animais</h2><ul class="inf-outros">${outros.map((x) => `<li>${fotoOk(x.foto_url) ? `<img src="${esc(x.foto_url)}" alt="" loading="lazy">` : `<span class="inf-sem-foto">${ICO.pata}</span>`}<b>${esc(x.nome)}</b><small>${esc([ESPECIES[x.especie], x.raca].filter(Boolean).join(" · "))}</small></li>`).join("")}</ul></section>` : ""}
          ${c && (c.email || c.whatsapp || c.instagram) ? `<section class="inf-bloco"><h2>Contato comercial</h2>${meu && !c.publico ? '<p class="inf-nota">Só você vê: o contato não está público.</p>' : ""}<ul class="inf-contato">
            ${c.email ? `<li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>` : ""}
            ${c.whatsapp ? `<li><a href="https://wa.me/55${esc(c.whatsapp.replace(/^55(?=\d{10,11}$)/, ""))}" target="_blank" rel="noopener">WhatsApp</a></li>` : ""}
            ${c.instagram ? `<li><a href="https://instagram.com/${esc(c.instagram.replace(/^@/, ""))}" target="_blank" rel="noopener">Direct do Instagram @${esc(c.instagram.replace(/^@/, ""))}</a></li>` : ""}
          </ul></section>` : ""}
        </div>
      </div>
    </article>`;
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
    const v = atual || {
      nome_criador: eu.nome, pet: pet0 ? pet0.id : null, nome_pet: pet0 ? pet0.nome : "", especie: pet0 && pet0.especie !== "outro" ? pet0.especie : "",
      cidade: eu.cidade || "", estado: eu.estado || "", apresentacao: "", categorias: [], frequencia: "", parcerias_feitas: "", interesse_parcerias: "", segmentos: [], vitrine: null, pausado: false
    };
    const redes0 = atual && atual.redes && atual.redes.length ? atual.redes.slice().sort((a, b) => a.ordem - b.ordem) : [{ rede: "instagram", usuario: "", link: "", seguidores: "" }];
    const radios = (nome, mapa, val) => Object.keys(mapa).map((k) => `<label class="inf-op"><input type="radio" name="${nome}" value="${k}"${val === k ? " checked" : ""} required><span>${esc(mapa[k])}</span></label>`).join("");
    const caixas = (nome, mapa, vals) => Object.keys(mapa).map((k) => `<label class="inf-op"><input type="checkbox" name="${nome}" value="${k}"${(vals || []).indexOf(k) >= 0 ? " checked" : ""}><span>${esc(mapa[k])}</span></label>`).join("");
    const linhaRede = (r, n) => `<fieldset class="inf-rede-linha" data-rede-linha>
      <legend class="sr">Rede social ${n + 1}</legend>
      <label>Rede<select name="rede" required>${Object.keys(REDES).map((k) => `<option value="${k}"${r.rede === k ? " selected" : ""}>${REDES[k].nome}</option>`).join("")}</select></label>
      <label class="inf-nome-rede"${r.rede === "outra" ? "" : " hidden"}>Qual rede?<input name="nome_rede" maxlength="30" value="${esc(r.nome_rede || "")}"></label>
      <label>Nome de usuário<input name="usuario" maxlength="60" placeholder="@seuperfil" value="${esc(r.usuario ? "@" + r.usuario : "")}" required autocomplete="off"></label>
      <label class="inf-col2">Link do perfil<input name="link" type="url" maxlength="300" placeholder="${r.rede && r.rede !== "outra" && REDES[r.rede] ? REDES[r.rede].base : "https://"}seuperfil" value="${esc(r.link || "")}" required inputmode="url"></label>
      <label>Seguidores<input name="seguidores" type="text" inputmode="numeric" placeholder="Ex.: 12500" value="${r.seguidores === "" || r.seguidores == null ? "" : esc(r.seguidores)}" required></label>
      <button type="button" class="inf-tirar-rede" data-tirar-rede aria-label="Tirar esta rede">Tirar</button>
    </fieldset>`;
    const publicoAgora = atual && atual.vitrine && !atual.pausado && !atual.retirado;
    tela.innerHTML = `<a class="inf-voltar" href="influencers.html" data-ir="vitrine">${ICO.voltar}Vitrine de Influencers</a>
    <section class="inf-cad">
      <header class="inf-cad-topo">
        <h1>${atual ? "Meu cadastro de Pet Influencer" : "Sou Pet Influencer"}</h1>
        <p>${atual ? "Atualize seus dados e seus seguidores sempre que quiser." : "Conte sobre você e o seu pet. Leva uns 3 minutos e você pode editar depois."}</p>
        ${atual ? `<div class="inf-cad-status ${publicoAgora ? "ok" : ""}">
          <span>${atual.retirado ? "A equipe da Abanô tirou o seu perfil da vitrine." : publicoAgora ? "Seu perfil está na vitrine." : atual.pausado ? "Seu perfil está pausado." : "Seu cadastro está privado."}</span>
          <a href="influencers.html?u=${esc(eu.usuario)}" data-ir="perfil" data-u="${esc(eu.usuario)}">Ver meu perfil</a>
          ${atual.vitrine && !atual.retirado ? `<button type="button" class="btn btn-sec btn-peq" id="inf-pausar">${atual.pausado ? "Voltar para a vitrine" : "Pausar exibição"}</button>` : ""}
        </div>` : ""}
      </header>
      <ol class="inf-etapas" id="inf-etapas">
        <li data-etapa="1" aria-current="step"><span>1</span>Sobre o criador</li><li data-etapa="2"><span>2</span>Redes sociais</li><li data-etapa="3"><span>3</span>Conteúdo</li><li data-etapa="4"><span>4</span>Parcerias</li>
      </ol>
      <form id="inf-cad-form" novalidate>
        <div class="inf-passo" data-passo="1">
          <h2>Sobre o criador</h2>
          <div class="inf-campos">
            <label>Nome do criador ou do perfil<input name="nome_criador" maxlength="60" required value="${esc(v.nome_criador)}"><small>Como você quer aparecer na vitrine. Ex.: Juninho &amp; Lua</small></label>
            <label>Pet principal<select name="pet"><option value="">Outro pet ou vários pets</option>${pets.map((p) => `<option value="${esc(p.id)}" data-nome="${esc(p.nome)}" data-especie="${esc(p.especie)}"${v.pet === p.id ? " selected" : ""}>${esc(p.nome)}</option>`).join("")}</select><small>${pets.length ? "A foto e a espécie vêm do perfil do pet." : 'Você ainda não cadastrou pets. <a href="conta.html#pets">Cadastrar um pet</a>'}</small></label>
            <label>Nome do pet (ou dos pets)<input name="nome_pet" maxlength="80" required value="${esc(v.nome_pet)}"><small>Ex.: Lua, ou Thor e Mel</small></label>
            <fieldset class="inf-col2"><legend>Espécie</legend><div class="inf-ops">${radios("especie", ESPECIES, v.especie)}</div></fieldset>
            <label>Cidade<input name="cidade" maxlength="80" required value="${esc(v.cidade)}" autocomplete="address-level2"></label>
            <label>Estado<select name="estado" required><option value="">Escolha</option>${UFS.map((u) => `<option${v.estado === u ? " selected" : ""}>${u}</option>`).join("")}</select></label>
            <label class="inf-col2">Apresentação<textarea name="apresentacao" rows="4" minlength="20" maxlength="600" required placeholder="Conte quem são você e o seu pet e que tipo de conteúdo vocês fazem.">${esc(v.apresentacao)}</textarea><small><span id="inf-conta-apres">0</span>/600 · mínimo de 20 letras</small></label>
            <div class="inf-col2 inf-fotos-cad">
              <div class="inf-foto-campo"><b>Foto de destaque <small>(opcional)</small></b><small>Aparece no card da vitrine. Sem ela, usamos a foto do pet.</small>
                <div class="inf-foto-prev" id="prev-destaque">${fotoOk(v.foto_destaque) ? `<img src="${esc(v.foto_destaque)}" alt="">` : ""}</div>
                <label class="btn btn-sec btn-peq">Escolher foto<input type="file" accept="image/jpeg,image/png,image/webp,image/heic" data-foto="destaque" hidden></label>${fotoOk(v.foto_destaque) ? ' <button type="button" class="btn btn-sec btn-peq" data-tirar-foto="destaque">Tirar</button>' : ""}</div>
              <div class="inf-foto-campo"><b>Foto de capa <small>(opcional)</small></b><small>Aparece no topo do seu perfil de criador.</small>
                <div class="inf-foto-prev larga" id="prev-capa">${fotoOk(v.foto_capa) ? `<img src="${esc(v.foto_capa)}" alt="">` : ""}</div>
                <label class="btn btn-sec btn-peq">Escolher foto<input type="file" accept="image/jpeg,image/png,image/webp,image/heic" data-foto="capa" hidden></label>${fotoOk(v.foto_capa) ? ' <button type="button" class="btn btn-sec btn-peq" data-tirar-foto="capa">Tirar</button>' : ""}</div>
            </div>
          </div>
        </div>
        <div class="inf-passo" data-passo="2" hidden>
          <h2>Redes sociais</h2>
          <p class="inf-ajuda">Cadastre uma ou mais redes. Os seguidores de cada rede aparecem separados, nunca somados.</p>
          <div id="inf-redes-campos">${redes0.map(linhaRede).join("")}</div>
          <button type="button" class="btn btn-sec btn-peq" id="inf-mais-rede">+ Adicionar outra rede</button>
        </div>
        <div class="inf-passo" data-passo="3" hidden>
          <h2>Conteúdo</h2>
          <fieldset><legend>Que conteúdos você produz? <small>Escolha um ou mais</small></legend><div class="inf-ops">${caixas("categorias", CATEGORIAS, v.categorias)}</div></fieldset>
          <fieldset><legend>Com que frequência você publica?</legend><div class="inf-ops">${radios("frequencia", FREQUENCIAS, v.frequencia)}</div></fieldset>
        </div>
        <div class="inf-passo" data-passo="4" hidden>
          <h2>Parcerias</h2>
          <fieldset><legend>Você já realizou parcerias com marcas?</legend><div class="inf-ops">${radios("parcerias_feitas", PARCERIAS_FEITAS, v.parcerias_feitas)}</div></fieldset>
          <fieldset><legend>Você tem interesse em receber propostas de parceria?</legend><div class="inf-ops">${radios("interesse_parcerias", INTERESSE, v.interesse_parcerias)}</div></fieldset>
          <fieldset><legend>Quais segmentos de marcas despertam seu interesse? <small>Opcional</small></legend><div class="inf-ops">${caixas("segmentos", SEGMENTOS, v.segmentos)}</div></fieldset>
          <fieldset><legend>Contato comercial <small>Opcional</small></legend>
            <div class="inf-campos">
              <label>E-mail<input name="c_email" type="email" maxlength="120" value="${esc(contato.email || "")}" autocomplete="email"></label>
              <label>WhatsApp<input name="c_whatsapp" type="tel" inputmode="tel" maxlength="20" placeholder="(21) 99999-9999" value="${esc(contato.whatsapp || "")}"></label>
              <label>Instagram Direct<input name="c_instagram" maxlength="60" placeholder="@seuperfil" value="${esc(contato.instagram ? "@" + contato.instagram.replace(/^@/, "") : "")}"></label>
            </div>
            <label class="inf-op inf-op-linha"><input type="checkbox" name="c_publico"${contato.publico ? " checked" : ""}><span>Autorizo mostrar este contato comercial no meu perfil público. Sem essa autorização, ele fica visível só para você e para a equipe da Abanô.</span></label>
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
    const fotos = { destaque: { atual: fotoOk(v.foto_destaque), nova: null, tirar: false }, capa: { atual: fotoOk(v.foto_capa), nova: null, tirar: false } };
    let passo = 1;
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
      const u = e.target.closest('input[name="usuario"]'); if (!u) return;
      const l = u.closest("[data-rede-linha]"), rede = l.querySelector('select[name="rede"]').value, link = l.querySelector('input[name="link"]');
      const nome = u.value.trim().replace(/^@/, "");
      if (nome && !link.value.trim() && rede !== "outra") link.value = REDES[rede].base + nome;
    }, true);

    const numero = (s) => { const t = String(s || "").trim().toLowerCase().replace(/\s/g, ""); const m = /^(\d+(?:[.,]\d+)?)(mil|k|mi|m)?$/.exec(t.replace(/\.(?=\d{3}(\D|$))/g, "")); if (!m) return NaN; let n = parseFloat(m[1].replace(",", ".")); if (m[2] === "mil" || m[2] === "k") n *= 1e3; if (m[2] === "mi" || m[2] === "m") n *= 1e6; return Math.round(n); };
    function validar(n) {
      mostrarErro("");
      if (n === 1) {
        if (form.nome_criador.value.trim().length < 2) return mostrarErro("Escreva o nome do criador (pelo menos 2 letras).", form.nome_criador), false;
        if (!form.nome_pet.value.trim()) return mostrarErro("Escreva o nome do pet.", form.nome_pet), false;
        if (!form.querySelector('input[name="especie"]:checked')) return mostrarErro("Escolha a espécie.", form.querySelector('input[name="especie"]')), false;
        if (form.cidade.value.trim().length < 2) return mostrarErro("Escreva a cidade.", form.cidade), false;
        if (!form.estado.value) return mostrarErro("Escolha o estado.", form.estado), false;
        if (form.apresentacao.value.trim().length < 20) return mostrarErro("Escreva uma apresentação com pelo menos 20 letras.", form.apresentacao), false;
      }
      if (n === 2) {
        for (const l of form.querySelectorAll("[data-rede-linha]")) {
          const rede = l.querySelector('select[name="rede"]').value, u = l.querySelector('input[name="usuario"]'), link = l.querySelector('input[name="link"]'), sg = l.querySelector('input[name="seguidores"]'), nr = l.querySelector('input[name="nome_rede"]');
          if (rede === "outra" && nr.value.trim().length < 2) return mostrarErro("Diga o nome da rede social.", nr), false;
          if (!u.value.trim().replace(/^@/, "")) return mostrarErro("Escreva o nome de usuário da rede.", u), false;
          let lk = link.value.trim();
          if (lk && !/^https?:\/\//i.test(lk)) { lk = "https://" + lk; link.value = lk; }
          lk = lk.replace(/^http:\/\//i, "https://"); link.value = lk;
          if (!/^https:\/\/\S+\.\S+/.test(lk)) return mostrarErro("Cole o link completo do perfil.", link), false;
          const dom = (/^https:\/\/(?:www\.|m\.|vm\.)?([^/?#]+)/i.exec(lk) || [])[1] || "";
          const okDom = { instagram: ["instagram.com"], tiktok: ["tiktok.com"], youtube: ["youtube.com", "youtu.be"], facebook: ["facebook.com", "fb.com"], kwai: ["kwai.com", "kw.ai"] }[rede];
          if (okDom && okDom.indexOf(dom.toLowerCase()) < 0) return mostrarErro("Esse link não é do " + REDES[rede].nome + ".", link), false;
          const ns = numero(sg.value);
          if (!(ns >= 0)) return mostrarErro("Escreva a quantidade de seguidores só com números. Ex.: 12500 ou 12,5 mil.", sg), false;
        }
      }
      if (n === 3) {
        if (!form.querySelector('input[name="categorias"]:checked')) return mostrarErro("Escolha pelo menos um tipo de conteúdo.", form.querySelector('input[name="categorias"]')), false;
        if (!form.querySelector('input[name="frequencia"]:checked')) return mostrarErro("Escolha com que frequência você publica.", form.querySelector('input[name="frequencia"]')), false;
      }
      if (n === 4) {
        if (!form.querySelector('input[name="parcerias_feitas"]:checked')) return mostrarErro("Responda se você já fez parcerias com marcas.", form.querySelector('input[name="parcerias_feitas"]')), false;
        if (!form.querySelector('input[name="interesse_parcerias"]:checked')) return mostrarErro("Responda se você tem interesse em parcerias.", form.querySelector('input[name="interesse_parcerias"]')), false;
        const em = form.c_email.value.trim();
        if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return mostrarErro("Confira o e-mail de contato.", form.c_email), false;
        const wz = form.c_whatsapp.value.replace(/\D/g, "");
        if (wz && (wz.length < 10 || wz.length > 13)) return mostrarErro("Confira o WhatsApp com DDD.", form.c_whatsapp), false;
        if (!form.querySelector('input[name="vitrine"]:checked')) return mostrarErro("Responda se você autoriza aparecer na vitrine pública.", form.querySelector('input[name="vitrine"]')), false;
      }
      return true;
    }
    function irPasso(n) {
      passo = n;
      form.querySelectorAll("[data-passo]").forEach((d) => { d.hidden = Number(d.dataset.passo) !== n; });
      $("inf-etapas").querySelectorAll("li").forEach((li) => { const k = Number(li.dataset.etapa); li.classList.toggle("feito", k < n); if (k === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); });
      $("inf-anterior").hidden = n === 1; $("inf-proximo").hidden = n === 4; $("inf-salvar").hidden = n !== 4;
      $("inf-etapas").scrollIntoView({ block: "start", behavior: "smooth" });
    }
    $("inf-proximo").addEventListener("click", () => { if (validar(passo)) irPasso(passo + 1); });
    $("inf-anterior").addEventListener("click", () => { mostrarErro(""); irPasso(passo - 1); });
    // Clicar numa etapa já feita volta para ela
    $("inf-etapas").addEventListener("click", (e) => {
      const li = e.target.closest("li"); if (!li) return;
      const k = Number(li.dataset.etapa);
      if (k < passo) irPasso(k);
      else if (k > passo) { for (let x = passo; x < k; x++) if (!validar(x)) { irPasso(x); return; } irPasso(k); }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      for (let x = 1; x <= 4; x++) if (!validar(x)) { irPasso(x); return; }
      const botao = $("inf-salvar"); botao.disabled = true; botao.textContent = "Salvando…";
      const enviadas = [];
      try {
        const urls = {};
        for (const k of ["destaque", "capa"]) {
          if (fotos[k].nova) { urls[k] = await C.enviarFoto(uid, "influencer", fotos[k].nova); enviadas.push(urls[k]); }
          else urls[k] = fotos[k].tirar ? null : fotos[k].atual;
        }
        const val = (n) => { const r = form.querySelector(`input[name="${n}"]:checked`); return r ? r.value : null; };
        const lista = (n) => [...form.querySelectorAll(`input[name="${n}"]:checked`)].map((x) => x.value);
        const dados = {
          perfil: uid, nome_criador: form.nome_criador.value.trim(), pet: form.pet.value || null, nome_pet: form.nome_pet.value.trim(),
          especie: val("especie"), cidade: form.cidade.value.trim(), estado: form.estado.value, apresentacao: form.apresentacao.value.trim(),
          foto_destaque: urls.destaque, foto_capa: urls.capa, categorias: lista("categorias"), frequencia: val("frequencia"),
          parcerias_feitas: val("parcerias_feitas"), interesse_parcerias: val("interesse_parcerias"), segmentos: lista("segmentos"),
          vitrine: val("vitrine") === "sim"
        };
        const r1 = atual ? await sb.from("influenciadores").update(dados).eq("perfil", uid) : await sb.from("influenciadores").insert(dados);
        if (r1.error) throw r1.error;
        // Redes: substitui todas pelas do formulário
        const redes = [...form.querySelectorAll("[data-rede-linha]")].map((l, n) => ({
          perfil: uid, rede: l.querySelector('select[name="rede"]').value,
          nome_rede: l.querySelector('select[name="rede"]').value === "outra" ? l.querySelector('input[name="nome_rede"]').value.trim() : null,
          usuario: l.querySelector('input[name="usuario"]').value.trim().replace(/^@/, ""), link: l.querySelector('input[name="link"]').value.trim(),
          seguidores: numero(l.querySelector('input[name="seguidores"]').value), ordem: n
        }));
        const r2 = await sb.from("influenciador_redes").delete().eq("perfil", uid);
        if (r2.error) throw r2.error;
        const r3 = await sb.from("influenciador_redes").insert(redes);
        if (r3.error) throw r3.error;
        // Contato comercial
        const ct = { email: form.c_email.value.trim() || null, whatsapp: form.c_whatsapp.value.replace(/\D/g, "") || null, instagram: form.c_instagram.value.trim().replace(/^@/, "") || null };
        const r4 = ct.email || ct.whatsapp || ct.instagram
          ? await sb.from("influenciador_contatos").upsert({ perfil: uid, ...ct, publico: form.c_publico.checked, atualizado_em: new Date().toISOString() })
          : await sb.from("influenciador_contatos").delete().eq("perfil", uid);
        if (r4.error) throw r4.error;
        // Fotos que saíram ou foram trocadas: apaga do armazenamento
        for (const k of ["destaque", "capa"]) if (fotos[k].atual && fotos[k].atual !== urls[k]) C.apagarFoto(fotos[k].atual);
        est.lista = null;
        toast(atual ? "Cadastro atualizado." : dados.vitrine ? "Pronto! Seu perfil já está na vitrine." : "Cadastro salvo. Ele está privado.");
        ir("perfil", eu.usuario);
      } catch (err) {
        enviadas.forEach((u) => C.apagarFoto(u));
        botao.disabled = false; botao.textContent = atual ? "Salvar alterações" : "Concluir cadastro";
        mostrarErro(erroMsg(err));
      }
    });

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
      ir("vitrine");
    });
  }

  carregarSessao().catch(() => {}).then(() => desenhar(false));
})();
