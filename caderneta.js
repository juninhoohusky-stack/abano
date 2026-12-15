/* Abanô — Caderneta do pet: ficha rápida, linha do tempo da vida, peso e saúde.
   Tudo é privado (só o dono vê). Os registros ficam em pet_eventos e a ficha em pet_ficha.
   Vacinas, vermífugos e remédios marcados como "Feito" na Rotina entram sozinhos na história.
   Depende de supabase-js, lista.js e conta.js. */
(() => {
  "use strict";
  const app = document.getElementById("cad-centro");
  const C = window.abanoConta;
  if (!app || !C) return;
  const sb = C.sb;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PASTA = SUPABASE_URL + "/storage/v1/object/public/fotos/";
  const fotoOk = (u) => String(u || "").indexOf(PASTA) === 0;
  const ESPECIE = { cachorro: "Cachorro", gato: "Gato", ave: "Ave", pequeno_mamifero: "Pequeno mamífero", reptil: "Réptil", peixe: "Peixe", outro: "Pet" };
  const especieDe = (p) => (p.especie === "outro" && p.especie_nome) || ESPECIE[p.especie] || "";
  const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

  // Ícones (traço) para cada tipo de acontecimento
  const I = {
    vacina: "M17 3l4 4M19 5l-9.5 9.5M8 11l5 5M5.5 13.5l5 5-2.5 2.5-5-5zM14.5 4.5l5 5",
    remedio: "M8.5 3.5h7a5 5 0 0 1 0 10h-7a5 5 0 0 1 0-10zM12 3.5v10M6 17.5h12M8 21h8",
    consulta: "M6 3v6a4 4 0 0 0 8 0V3M10 13v3a5 5 0 0 0 10 0v-2M20 12a2 2 0 1 0 0-.01",
    exame: "M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 15h9",
    doenca: "M12 21s-7-4.4-7-10.2A4.3 4.3 0 0 1 12 8a4.3 4.3 0 0 1 7 2.8C19 16.6 12 21 12 21zM9 13h2l1-2 1.5 4 1-2h1.5",
    alergia: "M12 3.5 21 19H3zM12 10v4M12 17h.01",
    peso: "M5 7h14l1.5 13h-17zM9 7a3 3 0 0 1 6 0M12 11v3",
    alimentacao: "M3.5 12h17a8.5 7 0 0 1-17 0zM7 12c0-3 2-5 5-5s5 2 5 5M10 4l1 3M14 4l-1 3",
    nascimento: "M5 21h14v-8H5zM5 16c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 5 0M12 13V9M12 6.5c-.8-1-.8-2 0-3 .8 1 .8 2 0 3z",
    adocao: "M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M12 18s-3-1.8-3-4a1.5 1.5 0 0 1 3-.8 1.5 1.5 0 0 1 3 .8c0 2.2-3 4-3 4z",
    momento: "M12 3.5l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z"
  };
  const TIPOS = {
    vacina:      { nome: "Vacina", grupo: "saude", ico: "vacina", ph: "Ex.: V10 (2ª dose), antirrábica" },
    vermifugo:   { nome: "Vermífugo", grupo: "saude", ico: "remedio", ph: "Ex.: Vermífugo (nome do produto)" },
    antipulgas:  { nome: "Antipulgas", grupo: "saude", ico: "remedio", ph: "Ex.: Antipulgas (nome do produto)" },
    consulta:    { nome: "Consulta", grupo: "saude", ico: "consulta", ph: "Ex.: Check-up anual, retorno" },
    exame:       { nome: "Exame", grupo: "saude", ico: "exame", ph: "Ex.: Hemograma, ultrassom" },
    doenca:      { nome: "Doença ou sintoma", grupo: "saude", ico: "doenca", ph: "Ex.: Otite, vômito, coceira" },
    remedio:     { nome: "Remédio", grupo: "saude", ico: "remedio", ph: "Ex.: Antibiótico por 7 dias" },
    alergia:     { nome: "Alergia", grupo: "saude", ico: "alergia", ph: "Ex.: Frango, picada de pulga" },
    peso:        { nome: "Peso", grupo: "peso", ico: "peso", ph: "" },
    alimentacao: { nome: "Alimentação", grupo: "alimentacao", ico: "alimentacao", ph: "Ex.: Trocou para a ração X" },
    nascimento:  { nome: "Nascimento", grupo: "momentos", ico: "nascimento", ph: "Ex.: Nasceu" },
    adocao:      { nome: "Adoção", grupo: "momentos", ico: "adocao", ph: "Ex.: Chegou em casa!" },
    momento:     { nome: "Momento", grupo: "momentos", ico: "momento", ph: "Ex.: Primeiro banho de mar" }
  };
  const ORDEM_REGISTRAR = ["peso", "vacina", "vermifugo", "antipulgas", "consulta", "exame", "doenca", "remedio", "alergia", "alimentacao", "momento", "adocao", "nascimento"];
  const FILTROS = [["tudo", "Tudo"], ["saude", "Saúde"], ["peso", "Peso"], ["alimentacao", "Alimentação"], ["momentos", "Momentos"]];
  const ROTINA_TIPO = { vacina: "vacina", vermifugo: "vermifugo", antipulgas: "antipulgas", remedio: "remedio" };

  let eu = null, pets = [], pet = null, ficha = {}, eventos = [], lembretes = [], registros = [], links = null;
  let aba = "historia", filtro = "tudo", editando = null, tipoSel = "peso", fotoNova = null;

  let tt;
  function toast(m) { const t = $("toast-cad"); t.textContent = m; t.classList.add("ver"); clearTimeout(tt); tt = setTimeout(() => t.classList.remove("ver"), 3400); }
  const svg = (nome, cls) => `<svg class="${cls || "cad-ico"}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[nome] || I.momento}"/></svg>`;
  const hojeISO = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const somarDias = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const diasAte = (iso) => Math.round((new Date(iso + "T12:00:00") - new Date(hojeISO() + "T12:00:00")) / 864e5);
  const dataCurta = (iso) => { const [a, m, d] = iso.split("-"); return d + "/" + m + "/" + a; };
  const diaMes = (iso) => { const [, m, d] = iso.split("-").map(Number); return d + " " + MESES[m - 1]; };
  const kg = (n) => Number(n).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " kg";
  const doPet = (l) => l.pet ? l.pet === pet.id : !((l.preferencias || {}).pets || []).length || l.preferencias.pets.indexOf(pet.id) >= 0;

  function idadeTexto(nasc) {
    if (!nasc) return pet.idade || "";
    const n = new Date(nasc + "T12:00:00"), h = new Date(hojeISO() + "T12:00:00");
    let meses = (h.getFullYear() - n.getFullYear()) * 12 + h.getMonth() - n.getMonth();
    if (h.getDate() < n.getDate()) meses--;
    if (meses < 0) return "";
    if (meses < 1) { const d = Math.round((h - n) / 864e5); return d + (d === 1 ? " dia" : " dias"); }
    const a = Math.floor(meses / 12), m = meses % 12;
    const pa = a ? a + (a === 1 ? " ano" : " anos") : "", pm = m ? m + (m === 1 ? " mês" : " meses") : "";
    return [pa, pm].filter(Boolean).join(" e ");
  }
  function aniversario(nasc) {
    if (!nasc) return "";
    const [a, m, d] = nasc.split("-").map(Number), hoje = hojeISO(), ano = Number(hoje.slice(0, 4));
    let prox = ano + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
    if (prox < hoje) prox = (ano + 1) + prox.slice(4);
    const faz = Number(prox.slice(0, 4)) - a, dias = diasAte(prox);
    if (faz < 1) return "";
    if (dias === 0) return `Hoje é o aniversário de ${faz} ${faz === 1 ? "ano" : "anos"}! 🎂`;
    if (dias === 1) return `Amanhã faz ${faz} ${faz === 1 ? "ano" : "anos"} 🎂`;
    return dias <= 60 ? `Faz ${faz} ${faz === 1 ? "ano" : "anos"} em ${dias} dias` : `Aniversário em ${diaMes(prox)}`;
  }

  // Aniversário: hoje (0), amanhã (1) ou nada (null). Quem nasceu em 29/02 comemora em 28/02 nos anos comuns
  function festa(nasc) {
    if (!nasc) return null;
    const [a, m, d] = nasc.split("-").map(Number), hoje = hojeISO(), ano = Number(hoje.slice(0, 4));
    const bis = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const dia = (y) => y + "-" + String(m).padStart(2, "0") + "-" + String(m === 2 && d === 29 && !bis(y) ? 28 : d).padStart(2, "0");
    for (const y of [ano, ano + 1]) {
      const dd = diasAte(dia(y));
      if ((dd === 0 || dd === 1) && y - a >= 1) return { dias: dd, anos: y - a };
    }
    return null;
  }

  // Tudo o que aparece na história: registros da caderneta + "Feito" da Rotina + nascimento e entrada no Abanô
  function itens() {
    const lista = eventos.map((e) => Object.assign({ origem: "caderneta" }, e));
    lembretes.filter((l) => ROTINA_TIPO[l.tipo] && doPet(l)).forEach((l) => {
      const nome = l.titulo + (l.produto && l.produto.toLowerCase() !== String(l.titulo).toLowerCase() ? " (" + l.produto + ")" : "");
      registros.filter((r) => r.lembrete === l.id).forEach((r) => lista.push({ id: "r" + r.id, origem: "rotina", tipo: ROTINA_TIPO[l.tipo], data: String(r.feito_em).slice(0, 10), titulo: nome }));
    });
    if (ficha.nascimento && !eventos.some((e) => e.tipo === "nascimento")) lista.push({ id: "nasc", origem: "ficha", tipo: "nascimento", data: ficha.nascimento, titulo: "Nasceu" });
    if (ficha.nascimento) {   // cada aniversário já feito vira um momento na história
      const [a, m, d] = ficha.nascimento.split("-"), hoje = hojeISO();
      for (let y = Number(a) + 1; y <= Number(hoje.slice(0, 4)); y++) {
        const data = y + "-" + m + "-" + (m === "02" && d === "29" ? "28" : d);
        if (data <= hoje) lista.push({ id: "niver" + y, origem: "ficha", tipo: "momento", data, titulo: "Fez " + (y - Number(a)) + (y - Number(a) === 1 ? " ano 🎂" : " anos 🎂") });
      }
    }
    if (pet.criado_em) lista.push({ id: "abano", origem: "abano", tipo: "momento", data: String(pet.criado_em).slice(0, 10), titulo: "Entrou para o Abanô" });
    return lista.sort((a, b) => b.data.localeCompare(a.data) || String(b.criado_em || "").localeCompare(String(a.criado_em || "")));
  }

  // ---------- Tela ----------
  function tela() {
    const foto = fotoOk(pet.foto_url) ? `<img src="${esc(pet.foto_url)}" alt="">` : `<span>${esc(String(pet.nome).charAt(0).toUpperCase())}</span>`;
    const meta = [especieDe(pet), pet.raca, pet.sexo === "macho" ? "Macho" : pet.sexo === "femea" ? "Fêmea" : ""].filter(Boolean).join(" · ");
    app.innerHTML = `
      <section class="cad-topo">
        <div class="cad-foto">${foto}</div>
        <div class="cad-quem">
          <p class="cad-rotulo">Caderneta de</p>
          <h1>${esc(pet.nome)}</h1>
          <p class="cad-meta">${esc(meta)}</p>
          <p class="cad-idade" id="cad-idade"></p>
        </div>
        <button type="button" class="btn cad-registrar" id="cad-registrar">+ Registrar</button>
      </section>
      <div id="cad-festa"></div>
      ${pets.length > 1 ? `<nav class="cad-trocar" aria-label="Trocar de pet">${pets.map((p) => `<a href="caderneta.html?pet=${encodeURIComponent(p.id)}"${p.id === pet.id ? ' aria-current="page"' : ""}>${esc(p.nome)}</a>`).join("")}</nav>` : ""}
      <div class="cad-resumo">
        <section class="cad-ficha" aria-labelledby="cad-ficha-t">
          <div class="cad-cab"><h2 id="cad-ficha-t">Ficha rápida</h2><button type="button" class="link-botao" id="cad-editar-ficha">Editar</button></div>
          <dl id="cad-ficha-dl"></dl>
        </section>
        <section class="cad-proximos" aria-labelledby="cad-prox-t">
          <div class="cad-cab"><h2 id="cad-prox-t">Próximos cuidados</h2><a class="link-botao" href="conta.html#rotina">Rotina</a></div>
          <ul id="cad-prox"></ul>
        </section>
      </div>
      <div class="cad-abas" role="tablist" aria-label="Partes da caderneta">
        ${[["historia", "História"], ["peso", "Peso"], ["saude", "Saúde"], ["documentos", "Documentos"]].map(([k, t]) => `<button type="button" role="tab" id="aba-${k}" aria-controls="painel-${k}" aria-selected="${k === aba}" data-aba="${k}">${t}</button>`).join("")}
      </div>
      <section class="cad-painel" id="painel-historia" role="tabpanel" aria-labelledby="aba-historia"></section>
      <section class="cad-painel" id="painel-peso" role="tabpanel" aria-labelledby="aba-peso" hidden></section>
      <section class="cad-painel" id="painel-saude" role="tabpanel" aria-labelledby="aba-saude" hidden></section>
      <section class="cad-painel" id="painel-documentos" role="tabpanel" aria-labelledby="aba-documentos" hidden></section>
      <p class="cad-privado">${svg("alergia", "cad-ico-mini")} A caderneta é privada: só você vê. É um histórico anotado por você, não substitui o prontuário do veterinário.</p>`;
    $("cad-registrar").addEventListener("click", () => abrirRegistro(null));
    $("cad-editar-ficha").addEventListener("click", abrirFicha);
    app.querySelectorAll("[data-aba]").forEach((b) => b.addEventListener("click", () => trocarAba(b.dataset.aba)));
    app.querySelector(".cad-abas").addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const bs = [...app.querySelectorAll("[data-aba]")], i = bs.findIndex((b) => b.dataset.aba === aba);
      const n = bs[(i + (e.key === "ArrowRight" ? 1 : bs.length - 1)) % bs.length]; trocarAba(n.dataset.aba); n.focus();
    });
    desenharTudo();
  }
  function trocarAba(k) {
    aba = k;
    app.querySelectorAll("[data-aba]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.aba === k)));
    app.querySelectorAll(".cad-painel").forEach((p) => { p.hidden = p.id !== "painel-" + k; });
    history.replaceState(null, "", "caderneta.html?pet=" + encodeURIComponent(pet.id) + (k === "historia" ? "" : "&aba=" + k));
  }
  function desenharTudo() {
    const idade = idadeTexto(ficha.nascimento), ani = festa(ficha.nascimento) ? "" : aniversario(ficha.nascimento);   // no dia (e na véspera) o quadro de aniversário já diz
    $("cad-idade").innerHTML = [idade && esc(idade), ani && `<span class="cad-ani">${esc(ani)}</span>`].filter(Boolean).join(" · ") ||
      `<button type="button" class="link-botao" id="cad-por-nasc">Informar a data de nascimento</button>`;
    const pn = $("cad-por-nasc"); if (pn) pn.addEventListener("click", abrirFicha);
    desenharFesta();
    desenharFicha(); desenharProximos(); desenharHistoria(); desenharPeso(); desenharSaude(); desenharDocumentos();
    trocarAba(aba);
  }
  function desenharFesta() {
    const f = festa(ficha.nascimento), caixa = $("cad-festa");
    if (!f) { caixa.innerHTML = ""; return; }
    const anos = f.anos + (f.anos === 1 ? " ano" : " anos"), id = encodeURIComponent(pet.id);
    caixa.innerHTML = `<section class="cad-festa" aria-label="Aniversário">
      <span class="cad-bolo" aria-hidden="true">🎂</span>
      <div><h2>${f.dias === 0 ? `Hoje é aniversário de ${esc(pet.nome)}!` : `Amanhã é aniversário de ${esc(pet.nome)}!`}</h2>
        <p>${f.dias === 0 ? `${esc(pet.nome)} está fazendo ${anos}. Comemore com a Comunidade: o post já fica pronto, é só conferir e publicar.` : `${esc(pet.nome)} vai fazer ${anos}. Amanhã a gente avisa você para postar na Comunidade.`}</p></div>
      ${f.dias === 0 ? `<div class="cad-festa-botoes"><a class="btn" href="comunidade/?niver=${id}">Postar na Comunidade</a><a class="btn btn-sec" href="card-pet.html?pet=${id}">Fazer um card</a></div>` : ""}
    </section>`;
  }
  function desenharFicha() {
    const campos = [["alergias", "Alergias"], ["cronicas", "Doenças crônicas"], ["remedios", "Remédios em uso"], ["racao", "Ração atual"]];
    $("cad-ficha-dl").innerHTML = campos.map(([k, t]) => `<div${k === "alergias" && ficha[k] ? ' class="atencao"' : ""}><dt>${t}</dt><dd>${ficha[k] ? esc(ficha[k]) : '<span class="vazio">Não informado</span>'}</dd></div>`).join("") +
      (ficha.observacoes ? `<div class="larga"><dt>Observações</dt><dd>${esc(ficha.observacoes)}</dd></div>` : "");
  }
  function desenharProximos() {
    const prox = lembretes.filter((l) => l.ativo !== false && doPet(l)).sort((a, b) => a.proxima.localeCompare(b.proxima)).slice(0, 3);
    $("cad-prox").innerHTML = prox.length ? prox.map((l) => {
      const d = diasAte(l.proxima);
      const quando = d < 0 ? `<b class="atrasado">atrasado ${-d} ${d === -1 ? "dia" : "dias"}</b>` : d === 0 ? "<b>hoje</b>" : d === 1 ? "amanhã" : `em ${d} dias`;
      return `<li><span>${esc(l.titulo)}</span><span class="quando">${quando}</span></li>`;
    }).join("") : `<li class="vazio">Nenhum aviso para ${esc(pet.nome)}. <a href="conta.html#rotina">Criar na Rotina</a></li>`;
  }
  function cartao(it) {
    const t = TIPOS[it.tipo] || TIPOS.momento;
    const extra = it.tipo === "peso" && it.peso_kg != null ? `<b class="cad-kg">${kg(it.peso_kg)}</b>` : "";
    const selo = it.origem === "rotina" ? '<span class="cad-selo">pela Rotina</span>' : it.origem === "ficha" ? '<span class="cad-selo">da ficha</span>' : "";
    const foto = fotoOk(it.foto_url) ? `<img class="cad-ev-foto" src="${esc(it.foto_url)}" alt="" loading="lazy">` : "";
    const acoes = it.origem === "caderneta" ? `<button type="button" class="link-botao" data-editar="${esc(it.id)}" aria-label="Editar ${esc(it.titulo)}">Editar</button>` : "";
    return `<li class="cad-ev g-${t.grupo}">
      <span class="cad-ev-ico">${svg(t.ico)}</span>
      <div class="cad-ev-corpo">
        <p class="cad-ev-topo"><time datetime="${it.data}">${diaMes(it.data)}</time> · ${esc(t.nome)} ${selo}</p>
        <p class="cad-ev-tit">${esc(it.titulo)} ${extra}</p>
        ${it.detalhes ? `<p class="cad-ev-det">${esc(it.detalhes)}</p>` : ""}
        ${foto}
      </div>
      ${acoes}
    </li>`;
  }
  function ligarEditar(caixa) {
    caixa.querySelectorAll("[data-editar]").forEach((b) => b.addEventListener("click", () => abrirRegistro(eventos.find((e) => e.id === b.dataset.editar))));
  }
  function desenharHistoria() {
    const caixa = $("painel-historia");
    const todos = itens().filter((it) => filtro === "tudo" || (TIPOS[it.tipo] || {}).grupo === filtro || (filtro === "alimentacao" && it.tipo === "alergia"));
    const porAno = {};
    todos.forEach((it) => { (porAno[it.data.slice(0, 4)] = porAno[it.data.slice(0, 4)] || []).push(it); });
    caixa.innerHTML = `<div class="cad-filtros" role="group" aria-label="Filtrar a história">${FILTROS.map(([k, t]) => `<button type="button" data-filtro="${k}" aria-pressed="${k === filtro}">${t}</button>`).join("")}</div>` +
      (todos.length ? Object.keys(porAno).sort().reverse().map((a) => `<h3 class="cad-ano">${a}</h3><ol class="cad-linha">${porAno[a].map(cartao).join("")}</ol>`).join("")
        : `<div class="cad-vazio"><p>Nada por aqui ainda.</p><button type="button" class="btn btn-sec" id="cad-primeiro">Registrar o primeiro acontecimento</button></div>`);
    caixa.querySelectorAll("[data-filtro]").forEach((b) => b.addEventListener("click", () => { filtro = b.dataset.filtro; desenharHistoria(); }));
    const pr = $("cad-primeiro"); if (pr) pr.addEventListener("click", () => abrirRegistro(null, filtro === "peso" ? "peso" : filtro === "alimentacao" ? "alimentacao" : null));
    ligarEditar(caixa);
  }

  // ---------- Peso ----------
  function grafico(pontos) {
    const W = 640, H = 240, ml = 52, mr = 18, mt = 18, mb = 34;
    const xs = pontos.map((p) => new Date(p.data + "T12:00:00").getTime()), ys = pontos.map((p) => Number(p.peso_kg));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys);
    const folga = Math.max((hi - lo) * 0.15, hi * 0.05, 0.2), y0 = Math.max(0, lo - folga), y1 = hi + folga;
    const X = (t) => ml + (x1 === x0 ? (W - ml - mr) / 2 : (t - x0) / (x1 - x0) * (W - ml - mr));
    const Y = (v) => mt + (1 - (v - y0) / (y1 - y0)) * (H - mt - mb);
    const linhas = [0, 0.5, 1].map((f) => { const v = y0 + (y1 - y0) * f; return `<line x1="${ml}" x2="${W - mr}" y1="${Y(v)}" y2="${Y(v)}" class="g-grade"/><text x="${ml - 8}" y="${Y(v) + 4}" text-anchor="end" class="g-eixo">${kg(v.toFixed(1))}</text>`; }).join("");
    const caminho = pontos.map((p, i) => (i ? "L" : "M") + X(xs[i]).toFixed(1) + " " + Y(ys[i]).toFixed(1)).join(" ");
    const area = caminho + ` L${X(xs[xs.length - 1]).toFixed(1)} ${H - mb} L${X(xs[0]).toFixed(1)} ${H - mb} Z`;
    const bolas = pontos.map((p, i) => `<circle cx="${X(xs[i]).toFixed(1)}" cy="${Y(ys[i]).toFixed(1)}" r="5" class="g-ponto"><title>${dataCurta(p.data)}: ${kg(p.peso_kg)}</title></circle>`).join("");
    return `<svg class="cad-grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico do peso de ${esc(pet.nome)}, de ${kg(ys[0])} em ${dataCurta(pontos[0].data)} até ${kg(ys[ys.length - 1])} em ${dataCurta(pontos[pontos.length - 1].data)}">
      <defs><linearGradient id="g-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      ${linhas}<path d="${area}" fill="url(#g-area)" class="g-area"/><path d="${caminho}" class="g-linha"/>${bolas}
      <text x="${ml}" y="${H - 10}" class="g-eixo">${dataCurta(pontos[0].data)}</text>
      <text x="${W - mr}" y="${H - 10}" text-anchor="end" class="g-eixo">${dataCurta(pontos[pontos.length - 1].data)}</text></svg>`;
  }
  function lembretePeso() { return lembretes.find((l) => l.ativo !== false && l.pet === pet.id && l.tipo === "outro" && /^pesar\b/i.test(l.titulo)); }
  function desenharPeso() {
    const caixa = $("painel-peso");
    const pontos = eventos.filter((e) => e.tipo === "peso" && e.peso_kg != null).slice().sort((a, b) => a.data.localeCompare(b.data));
    const ult = pontos[pontos.length - 1], ant = pontos[pontos.length - 2];
    const dif = ult && ant ? Number(ult.peso_kg) - Number(ant.peso_kg) : null;
    const lp = lembretePeso();
    caixa.innerHTML = `
      <div class="cad-peso-topo">
        <div><p class="cad-rotulo">Peso atual</p><p class="cad-peso-num">${ult ? kg(ult.peso_kg) : "—"}</p>
          <p class="cad-peso-sub">${ult ? "pesado em " + dataCurta(ult.data) : "Nenhuma pesagem ainda"}${dif != null ? ` · ${dif === 0 ? "igual à anterior" : (dif > 0 ? "+" : "−") + kg(Math.abs(dif)) + " desde " + dataCurta(ant.data)}` : ""}</p></div>
        <button type="button" class="btn" id="cad-pesar">Registrar peso</button>
      </div>
      ${pontos.length >= 2 ? grafico(pontos) : `<p class="cad-dica">${pontos.length ? "Registre mais uma pesagem para ver o gráfico de evolução." : "Pese o " + esc(pet.nome) + " e registre aqui. Com duas pesagens aparece o gráfico de evolução."}</p>`}
      <div class="cad-lembrete-peso">${lp ? `Você recebe um aviso para pesar a cada ${lp.repetir_dias} dias. Próximo: <b>${dataCurta(lp.proxima)}</b>.`
        : `<span>Quer um aviso para não esquecer de pesar?</span><button type="button" class="btn btn-sec" id="cad-avisar-peso">Me avisar a cada ${filhote() ? "15" : "30"} dias</button>`}</div>
      ${pontos.length ? `<h3 class="cad-sub">Pesagens</h3><ol class="cad-linha">${pontos.slice().reverse().map((e) => cartao(Object.assign({ origem: "caderneta" }, e))).join("")}</ol>` : ""}`;
    $("cad-pesar").addEventListener("click", () => abrirRegistro(null, "peso"));
    const av = $("cad-avisar-peso"); if (av) av.addEventListener("click", criarLembretePeso);
    ligarEditar(caixa);
  }
  function filhote() {
    if (ficha.nascimento) return diasAte(ficha.nascimento) > -365;
    return /filhot|mes(es)?\b|mês/i.test(pet.idade || "");
  }
  async function criarLembretePeso() {
    const n = filhote() ? 15 : 30, b = $("cad-avisar-peso"); b.disabled = true;
    const r = await sb.from("rotina_lembretes").insert({ dono: eu.id, pet: pet.id, tipo: "outro", titulo: ("Pesar " + pet.nome).slice(0, 80), proxima: somarDias(hojeISO(), n), repetir_dias: n, antecedencia_dias: 0 }).select("*").single();
    if (r.error) { b.disabled = false; toast(C.traduzir(r.error)); return; }
    lembretes.push(r.data); desenharProximos(); desenharPeso(); toast("Pronto! Você vai receber o aviso para pesar.");
  }

  // ---------- Saúde ----------
  function desenharSaude() {
    const todos = itens();
    const blocos = [
      ["Vacinas, vermífugos e antipulgas", ["vacina", "vermifugo", "antipulgas"], "vacina"],
      ["Consultas e exames", ["consulta", "exame"], "consulta"],
      ["Doenças e sintomas", ["doenca"], "doenca"],
      ["Remédios", ["remedio"], "remedio"],
      ["Alergias", ["alergia"], "alergia"]
    ];
    const caixa = $("painel-saude");
    caixa.innerHTML = `<div class="cad-atalho-vet"><span>Vai ao veterinário? Mande este histórico para ele.</span><button type="button" class="btn btn-sec" id="cad-ir-vet">Compartilhar com o veterinário</button></div>` + blocos.map(([t, tipos, novo]) => {
      const l = todos.filter((it) => tipos.indexOf(it.tipo) >= 0);
      return `<div class="cad-bloco"><div class="cad-cab"><h3>${t}</h3><button type="button" class="link-botao" data-novo="${novo}">+ Adicionar</button></div>
        ${l.length ? `<ol class="cad-linha compacta">${l.map(cartao).join("")}</ol>` : '<p class="cad-dica">Nada registrado ainda.</p>'}</div>`;
    }).join("");
    $("cad-ir-vet").addEventListener("click", () => { trocarAba("documentos"); $("cad-vet-t").scrollIntoView({ block: "start" }); });
    caixa.querySelectorAll("[data-novo]").forEach((b) => b.addEventListener("click", () => abrirRegistro(null, b.dataset.novo)));
    ligarEditar(caixa);
  }

  // ---------- Documentos ----------
  function desenharDocumentos() {
    const id = encodeURIComponent(pet.id);
    const docs = [
      ["documentos-pet.html?pet=" + id + "&doc=certidao", "Certidão de nascimento", "Com QR Code e espaço para a patinha.", "nascimento"],
      ["documentos-pet.html?pet=" + id, "Carteirinha e verso de vacinas", "A identidade do pet, frente e verso.", "vacina"],
      ["card-pet.html?pet=" + id, "Card para compartilhar", "Apresente o pet nas redes sociais.", "momento"],
      ["perfil-qr.html?pet=" + id, "Perfil QR da coleira", "Quem encontrar o pet avisa você na hora.", "adocao"]
    ];
    $("painel-documentos").innerHTML = `
      <section class="cad-vet" aria-labelledby="cad-vet-t">
        <div class="cad-cab"><h2 id="cad-vet-t">Compartilhar com o veterinário</h2></div>
        <p class="cad-dica">Mande o histórico de saúde de ${esc(pet.nome)} (ficha rápida, vacinas, peso, consultas, exames, doenças, remédios e alimentação). Os momentos e as fotos não vão.</p>
        <div class="cad-vet-botoes">
          ${links ? '<button type="button" class="btn" id="cad-criar-link">Criar link para o veterinário</button>' : ""}
          <a class="btn btn-sec" href="caderneta-vet.html?pet=${id}" target="_blank" rel="noopener">Imprimir ou salvar PDF</a>
        </div>
        ${links ? `<p class="cad-dica mini">O link vale 7 dias e só permite ver, sem mudar nada. Você pode desativar quando quiser.</p><ul class="cad-links" id="cad-links">${linksHtml()}</ul>` : ""}
      </section>
      <h2 class="cad-sub">Documentos</h2>
      <div class="cad-docs">${docs.map(([h, t, d, ic]) => `<a class="cad-doc" href="${h}">${svg(ic)}<span><b>${t}</b><small>${d}</small></span></a>`).join("")}</div>`;
    const cl = $("cad-criar-link"); if (cl) cl.addEventListener("click", criarLink);
    ligarLinks();
  }

  // ---------- Link para o veterinário ----------
  const urlLink = (t) => location.origin + "/caderneta-vet.html?t=" + encodeURIComponent(t);
  const ativos = () => (links || []).filter((l) => !l.revogado && new Date(l.expira_em) > new Date());
  function linksHtml() {
    const l = ativos();
    if (!l.length) return "";
    return l.map((x) => {
      const exp = new Date(x.expira_em), dd = String(exp.getDate()).padStart(2, "0") + "/" + String(exp.getMonth() + 1).padStart(2, "0");
      const vis = x.aberturas ? `aberto ${x.aberturas} ${x.aberturas === 1 ? "vez" : "vezes"}` : "ainda não foi aberto";
      return `<li><div><b>Link ativo até ${dd}</b><small>${vis}</small></div>
        <div class="cad-link-acoes"><button type="button" class="btn btn-sec" data-copiar="${esc(x.token)}">Copiar</button>
        <a class="btn btn-sec" href="https://wa.me/?text=${encodeURIComponent("Histórico de saúde de " + pet.nome + " (Abanô): " + urlLink(x.token))}" target="_blank" rel="noopener">WhatsApp</a>
        <button type="button" class="link-botao" data-revogar="${esc(x.token)}">Desativar</button></div></li>`;
    }).join("");
  }
  function ligarLinks() {
    const ul = $("cad-links"); if (!ul) return;
    ul.querySelectorAll("[data-copiar]").forEach((b) => b.addEventListener("click", async () => {
      const u = urlLink(b.dataset.copiar);
      try { await navigator.clipboard.writeText(u); toast("Link copiado! Cole na conversa com o veterinário."); }
      catch (e) { prompt("Copie o link:", u); }
    }));
    ul.querySelectorAll("[data-revogar]").forEach((b) => b.addEventListener("click", async () => {
      if (!confirm("Desativar este link? Quem tiver o link não vai conseguir mais abrir o histórico.")) return;
      const r = await sb.from("pet_compartilhamentos").update({ revogado: true }).eq("token", b.dataset.revogar);
      if (r.error) { toast(C.traduzir(r.error)); return; }
      links = links.map((l) => l.token === b.dataset.revogar ? Object.assign({}, l, { revogado: true }) : l);
      desenharDocumentos(); toast("Link desativado.");
    }));
  }
  async function criarLink() {
    const b = $("cad-criar-link"); b.disabled = true;
    const r = await sb.from("pet_compartilhamentos").insert({ pet: pet.id, dono: eu.id }).select("*").single();
    b.disabled = false;
    if (r.error) { toast(C.traduzir(r.error)); return; }
    links.unshift(r.data); desenharDocumentos();
    const u = urlLink(r.data.token);
    if (navigator.share && matchMedia("(pointer:coarse)").matches) {
      try { await navigator.share({ title: "Histórico de saúde de " + pet.nome, text: "Histórico de saúde de " + pet.nome + " (Abanô)", url: u }); return; } catch (e) {}
    }
    try { await navigator.clipboard.writeText(u); toast("Link criado e copiado! Vale por 7 dias."); } catch (e) { toast("Link criado! Use Copiar ou WhatsApp para enviar."); }
  }

  // ---------- Registrar / editar ----------
  function abrirRegistro(ev, tipo) {
    editando = ev || null; fotoNova = null;
    tipoSel = ev ? ev.tipo : (tipo || tipoSel || "peso");
    const f = $("form-reg");
    f.reset(); $("aviso-reg").hidden = true;
    $("reg-titulo-dlg").textContent = ev ? "Editar registro" : "Registrar na caderneta de " + pet.nome;
    $("reg-tipos").innerHTML = ORDEM_REGISTRAR.map((k) => `<button type="button" data-tipo="${k}" aria-pressed="${k === tipoSel}"${ev && k !== tipoSel ? " disabled" : ""}>${svg(TIPOS[k].ico, "cad-ico-mini")}${TIPOS[k].nome}</button>`).join("");
    $("reg-tipos").querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => { tipoSel = b.dataset.tipo; $("reg-tipos").querySelectorAll("[data-tipo]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); campos(); }));
    f.data.value = ev ? ev.data : hojeISO();
    f.data.max = hojeISO();
    f.titulo.value = ev ? ev.titulo : "";
    f.detalhes.value = ev ? ev.detalhes || "" : "";
    f.peso.value = ev && ev.peso_kg != null ? String(ev.peso_kg).replace(".", ",") : "";
    $("reg-foto-previa").innerHTML = ev && fotoOk(ev.foto_url) ? `<img src="${esc(ev.foto_url)}" alt="">` : "";
    $("reg-apagar").hidden = !ev;
    campos();
    $("dlg-reg").showModal();
  }
  function campos() {
    const f = $("form-reg"), t = TIPOS[tipoSel];
    $("reg-bloco-peso").hidden = tipoSel !== "peso";
    $("reg-bloco-titulo").hidden = tipoSel === "peso";
    $("reg-bloco-foto").hidden = ["momento", "adocao", "nascimento"].indexOf(tipoSel) < 0;
    f.titulo.placeholder = t.ph;
    const ficaNaFicha = { alergia: "Mostrar nas alergias da ficha rápida", remedio: "Ainda está tomando: mostrar na ficha rápida", alimentacao: "É a ração atual: mostrar na ficha rápida" }[tipoSel];
    $("reg-bloco-ficha").hidden = !ficaNaFicha || !!editando;
    if (ficaNaFicha) { $("reg-ficha-txt").textContent = ficaNaFicha; f.na_ficha.checked = tipoSel !== "remedio"; }
  }
  function erro(msg, campo) { const a = $("aviso-reg"); a.textContent = msg; a.hidden = false; if (campo) campo.focus(); }
  async function salvarRegistro(e) {
    e.preventDefault();
    const f = $("form-reg"), b = $("reg-salvar");
    const dados = { tipo: tipoSel, data: f.data.value, detalhes: f.detalhes.value.trim() || null };
    if (!dados.data) return erro("Escolha a data.", f.data);
    if (dados.data > hojeISO()) return erro("A data não pode ser no futuro.", f.data);
    if (tipoSel === "peso") {
      const p = Number(String(f.peso.value).replace(",", "."));
      if (!(p > 0 && p <= 150)) return erro("Digite o peso em quilos, por exemplo 12,5.", f.peso);
      dados.peso_kg = Math.round(p * 100) / 100; dados.titulo = "Pesagem";
    } else {
      dados.titulo = f.titulo.value.trim();
      if (!dados.titulo) return erro("Escreva o que aconteceu.", f.titulo);
      dados.peso_kg = null;
    }
    b.disabled = true; const txt = b.textContent; b.textContent = "Salvando…";
    let enviada = null;
    try {
      if (fotoNova) { enviada = await C.enviarFoto(eu.id, "caderneta", fotoNova); dados.foto_url = enviada; }
      const r = editando
        ? await sb.from("pet_eventos").update(dados).eq("id", editando.id).select("*").single()
        : await sb.from("pet_eventos").insert(Object.assign({ pet: pet.id, dono: eu.id }, dados)).select("*").single();
      if (r.error) throw r.error;
      if (editando) {
        if (enviada && editando.foto_url) C.apagarFoto(editando.foto_url);
        eventos = eventos.map((x) => x.id === editando.id ? r.data : x);
      } else eventos.push(r.data);
      if (!editando && f.na_ficha.checked && !$("reg-bloco-ficha").hidden) await levarParaFicha(tipoSel, dados.titulo);
      $("dlg-reg").close();
      toast(editando ? "Registro atualizado." : "Registrado na caderneta!");
      if (tipoSel === "peso") aba = aba === "historia" ? "historia" : aba;
      desenharTudo();
    } catch (err) {
      if (enviada) C.apagarFoto(enviada);
      erro(err && err.code ? C.traduzir(err) : (err && err.message) || "Não deu para salvar agora.");
    } finally { b.disabled = false; b.textContent = txt; }
  }
  async function levarParaFicha(tipo, titulo) {
    const campo = { alergia: "alergias", remedio: "remedios", alimentacao: "racao" }[tipo];
    if (!campo) return;
    const atual = ficha[campo] || "";
    const novo = campo === "racao" ? titulo : (atual && atual.toLowerCase().indexOf(titulo.toLowerCase()) >= 0 ? atual : [atual, titulo].filter(Boolean).join(", "));
    await gravarFicha(Object.assign({}, ficha, { [campo]: novo.slice(0, campo === "racao" ? 200 : 400) }));
  }
  async function apagarRegistro() {
    if (!editando || !confirm("Apagar este registro da caderneta? Não dá para desfazer.")) return;
    const r = await sb.from("pet_eventos").delete().eq("id", editando.id);
    if (r.error) return erro(C.traduzir(r.error));
    if (editando.foto_url) C.apagarFoto(editando.foto_url);
    eventos = eventos.filter((x) => x.id !== editando.id);
    $("dlg-reg").close(); toast("Registro apagado."); desenharTudo();
  }

  // ---------- Ficha rápida ----------
  function abrirFicha() {
    const f = $("form-ficha");
    f.reset(); $("aviso-ficha").hidden = true;
    ["nascimento", "alergias", "cronicas", "remedios", "racao", "observacoes"].forEach((k) => { f[k].value = ficha[k] || ""; });
    f.aniversario_publico.checked = ficha.aniversario_publico !== false;
    if (!f.nascimento.value) { try { const x = JSON.parse(localStorage.getItem("abano-doc-" + pet.id) || "{}"); if (x.nascimento) f.nascimento.value = x.nascimento; } catch (e) {} }
    f.nascimento.max = hojeISO();
    $("dlg-ficha").showModal();
  }
  async function gravarFicha(nova) {
    const linha = { pet: pet.id, dono: eu.id };
    ["nascimento", "alergias", "cronicas", "remedios", "racao", "observacoes"].forEach((k) => { linha[k] = nova[k] ? String(nova[k]).trim() || null : null; });
    if (typeof nova.aniversario_publico === "boolean") linha.aniversario_publico = nova.aniversario_publico;
    let r = await sb.from("pet_ficha").upsert(linha, { onConflict: "pet" }).select("*").single();
    if (r.error && /aniversario_publico/.test(r.error.message || "")) {   // falta rodar o caderneta_aniversario.sql
      delete linha.aniversario_publico; r = await sb.from("pet_ficha").upsert(linha, { onConflict: "pet" }).select("*").single();
    }
    if (r.error) throw r.error;
    ficha = r.data || linha;
    if (ficha.nascimento) {   // a certidão usa a mesma data
      try { const k = "abano-doc-" + pet.id, x = JSON.parse(localStorage.getItem(k) || "{}"); if (!x.nascimento) { x.nascimento = ficha.nascimento; localStorage.setItem(k, JSON.stringify(x)); } } catch (e) {}
    }
  }
  async function salvarFicha(e) {
    e.preventDefault();
    const f = $("form-ficha"), b = $("ficha-salvar");
    if (f.nascimento.value && f.nascimento.value > hojeISO()) { const a = $("aviso-ficha"); a.textContent = "A data de nascimento não pode ser no futuro."; a.hidden = false; f.nascimento.focus(); return; }
    b.disabled = true;
    try {
      const nova = { aniversario_publico: f.aniversario_publico.checked }; ["nascimento", "alergias", "cronicas", "remedios", "racao", "observacoes"].forEach((k) => { nova[k] = f[k].value; });
      await gravarFicha(nova);
      $("dlg-ficha").close(); toast("Ficha atualizada."); desenharTudo();
    } catch (err) { const a = $("aviso-ficha"); a.textContent = C.traduzir(err); a.hidden = false; }
    finally { b.disabled = false; }
  }

  // ---------- Escolher pet ----------
  function telaEscolha() {
    app.innerHTML = `<div class="cad-escolha"><h1>Caderneta do pet</h1><p class="cad-dica">A história completa de cada pet: saúde, peso, alimentação e momentos especiais. De qual pet?</p>
      <div class="cad-docs">${pets.map((p) => `<a class="cad-doc" href="caderneta.html?pet=${encodeURIComponent(p.id)}"><span class="cad-mini-foto">${fotoOk(p.foto_url) ? `<img src="${esc(p.foto_url)}" alt="">` : esc(String(p.nome).charAt(0).toUpperCase())}</span><span><b>${esc(p.nome)}</b><small>${esc([especieDe(p), p.raca].filter(Boolean).join(" · "))}</small></span></a>`).join("")}</div></div>`;
  }

  // ---------- Início ----------
  function ligarDialogos() {
    $("form-reg").addEventListener("submit", salvarRegistro);
    $("reg-apagar").addEventListener("click", apagarRegistro);
    $("form-ficha").addEventListener("submit", salvarFicha);
    document.querySelectorAll("[data-fechar]").forEach((b) => b.addEventListener("click", () => $(b.dataset.fechar).close()));
    $("reg-foto").addEventListener("change", (e) => {
      const a = e.target.files && e.target.files[0]; if (!a) return;
      fotoNova = a; const u = URL.createObjectURL(a); $("reg-foto-previa").innerHTML = `<img src="${u}" alt="">`;
    });
  }
  (async function iniciar() {
    const s = await sb.auth.getSession();
    const volta = encodeURIComponent(location.pathname.replace(/^\//, "/") + location.search);
    if (!s.data.session) {
      app.innerHTML = `<div class="cad-escolha"><h1>Caderneta do pet</h1><p class="cad-dica">A história completa do seu pet: vacinas, consultas, peso, alimentação e momentos especiais, tudo num lugar só. Entre na sua conta para começar.</p><a class="btn" href="entrar.html?volta=${volta}">Entrar</a></div>`;
      return;
    }
    const r = await sb.rpc("minha_conta");
    if (r.error) { app.innerHTML = `<p class="aviso-conta">${esc(C.traduzir(r.error))}</p>`; return; }
    eu = r.data;
    if (!eu.aceitou) { location.replace("conta.html?volta=" + volta); return; }
    const p = await sb.from("pets").select("*").eq("dono", eu.id).order("criado_em");
    pets = p.data || [];
    if (!pets.length) {
      app.innerHTML = `<div class="cad-escolha"><h1>Caderneta do pet</h1><p class="cad-dica">Você ainda não cadastrou nenhum pet. Cadastre o primeiro em Meus pets e volte aqui para começar a história dele.</p><a class="btn" href="conta.html#pets">Ir para Meus pets</a></div>`;
      return;
    }
    const q = new URLSearchParams(location.search);
    pet = pets.find((x) => x.id === q.get("pet")) || (pets.length === 1 ? pets[0] : null);
    if (!pet) { telaEscolha(); return; }
    if (["historia", "peso", "saude", "documentos"].indexOf(q.get("aba")) >= 0) aba = q.get("aba");
    const [re, rf, rl, rr, rc] = await Promise.all([
      sb.from("pet_eventos").select("*").eq("pet", pet.id).order("data", { ascending: false }).limit(1000),
      sb.from("pet_ficha").select("*").eq("pet", pet.id).maybeSingle(),
      sb.from("rotina_lembretes").select("*").eq("dono", eu.id),
      sb.from("rotina_registros").select("id,lembrete,feito_em").eq("dono", eu.id).order("feito_em", { ascending: false }).limit(500),
      sb.from("pet_compartilhamentos").select("*").eq("pet", pet.id).order("criado_em", { ascending: false }).limit(50)
    ]);
    if (re.error && /pet_eventos|does not exist|could not find/i.test(re.error.message || "")) {
      app.innerHTML = '<div class="cad-escolha"><h1>Caderneta do pet</h1><p class="aviso-conta">Quase pronto! Falta ativar a Caderneta no banco de dados do Abanô (arquivo caderneta_pet.sql).</p></div>';
      return;
    }
    eventos = (!re.error && re.data) || [];
    ficha = (!rf.error && rf.data) || {};
    lembretes = (!rl.error && rl.data) || [];
    registros = (!rr.error && rr.data) || [];
    links = rc.error ? null : rc.data || [];   // null = falta rodar o caderneta_vet.sql: só mostra o "Imprimir"
    document.title = "Caderneta de " + pet.nome + " | Abanô";
    ligarDialogos();
    tela();
  })();
})();
