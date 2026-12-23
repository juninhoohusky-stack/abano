/* Abanô Care — leitura das planilhas de outro sistema.
   Tudo acontece neste computador: o arquivo não é enviado. Só o que a clínica aprovar vai para o banco. */
(function () {
  "use strict";

  function norm(s) { return String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim(); }
  function digitos(s) { return String(s == null ? "" : s).replace(/\D/g, ""); }
  function falha(texto) { var e = new Error(texto); e.code = "P0001"; return e; }
  function limpo(v) { return String(v == null ? "" : v).replace(/\u00a0/g, " ").replace(/^'(?=[=+\-@])/, "").replace(/[ \t]+/g, " ").trim(); }

  // Texto de prontuário: tira a formatação (HTML ou RTF, comum em sistemas antigos) e guarda as linhas
  var ENT = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }, caixa = null;
  function semHtml(t) {
    if (!/<\/?[a-z][^>]*>|&(#\d+|[a-z]+);/i.test(t)) return t;
    t = t.replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>|<\/(p|div|li|tr|h\d)>/gi, "\n").replace(/<li[^>]*>/gi, "- ").replace(/<\/td>/gi, " ").replace(/<\/?(p|div|span|b|i|u|s|em|strong|font|a|ul|ol|table|tbody|thead|tr|td|th|h\d|html|body|meta|img|hr|small|big|center|o:p|label|sub|sup|pre|blockquote)\b[^>]*>/gi, "");
    return t.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, function (m, e) {
      if (ENT[e]) return ENT[e];
      caixa = caixa || document.createElement("textarea"); caixa.innerHTML = m; return caixa.value;   // só decodifica o símbolo
    });
  }
  function semRtf(t) {
    if (!/^\s*\{\\rtf/.test(t)) return t;
    var saida = "", pilha = [], pula = false, dec = new TextDecoder("windows-1252"), re = /\\u(-?\d+) ?(?:\\'[0-9a-f]{2}|\?)?|\\'([0-9a-f]{2})|\\([a-z]+)(-?\d+)? ?|\\([^a-z])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi, m;
    while ((m = re.exec(t))) {
      if (m[6] === "{") { pilha.push(pula); continue; }
      if (m[6] === "}") { pula = pilha.pop() || false; continue; }
      if (m[5] === "*" || /^(fonttbl|colortbl|stylesheet|info|pict|header|footer|generator|listtable|listoverridetable|object)$/.test(m[3] || "")) pula = true;
      if (pula) continue;
      if (m[1]) saida += String.fromCharCode((+m[1] + 65536) % 65536); else if (m[2]) saida += dec.decode(new Uint8Array([parseInt(m[2], 16)]));
      else if (m[3]) saida += /^(par|line|row)$/.test(m[3]) ? "\n" : /^(tab|cell)$/.test(m[3]) ? " " : ""; else if (m[5]) saida += m[5] === "~" ? " " : /[\\{}]/.test(m[5]) ? m[5] : ""; else if (m[7]) saida += m[7];
    }
    return saida;
  }
  function corrido(v) { return semHtml(semRtf(String(v == null ? "" : v).replace(/_x000D_/g, "\n"))).replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim(); }
  function resumoTexto(t) { for (var a = 5381, b = 52711, i = 0; i < t.length; i++) { var c = t.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31 + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36) + t.length.toString(36); }

  // ---------- Arquivos ----------
  function texto(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (e) { return new TextDecoder("windows-1252").decode(bytes); }
  }
  function separador(t) {
    var linhas = t.split(/\r\n|\n|\r/).filter(function (l) { return l.trim(); }).slice(0, 12), melhor = ";", nota = 0;
    [";", "\t", ",", "|"].forEach(function (s) {
      var c = linhas.map(function (l) { return l.replace(/"[^"]*"/g, "").split(s).length - 1; }).filter(Boolean), n = c.length ? c.length * 100 + Math.min(Math.max.apply(null, c), 60) : 0;
      if (n > nota) { nota = n; melhor = s; }
    });
    return melhor;
  }
  function lerCsv(t) {
    t = t.replace(/^\ufeff/, "");
    var m = t.match(/^sep=(.)\r?\n/i), s = m ? m[1] : null; if (m) t = t.slice(m[0].length);
    s = s || separador(t);
    var linhas = [], l = [], c = "", dentro = false, i = 0, n = t.length, ch;
    for (; i < n; i++) {
      ch = t[i];
      if (dentro) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else dentro = false; } else c += ch; }
      else if (ch === '"' && !c.trim()) { c = ""; dentro = true; }
      else if (ch === s) { l.push(c); c = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; l.push(c); linhas.push(l); l = []; c = ""; }
      else c += ch;
    }
    if (c || l.length) { l.push(c); linhas.push(l); }
    return linhas;
  }
  // Muitos sistemas antigos salvam uma página da internet com nome .xls
  function lerHtml(t) {
    var d = new DOMParser().parseFromString(t, "text/html");
    return Array.prototype.map.call(d.querySelectorAll("table"), function (tb, k) {
      return { nome: "Tabela " + (k + 1), linhas: Array.prototype.map.call(tb.rows, function (r) { return Array.prototype.map.call(r.cells, function (c) { return c.textContent; }); }) };
    });
  }
  function abrirZip(buf) {
    var v = new DataView(buf), n = v.byteLength, p = n - 22, fim = Math.max(0, n - 65600);
    while (p >= fim && v.getUint32(p, true) !== 0x06054b50) p--;
    if (p < fim || p < 0) throw falha("O arquivo parece incompleto. Baixe de novo do outro sistema.");
    var qtd = v.getUint16(p + 10, true), o = v.getUint32(p + 16, true), dic = {}, dec = new TextDecoder();
    for (var i = 0; i < qtd && v.getUint32(o, true) === 0x02014b50; i++) {
      var ln = v.getUint16(o + 28, true), nome = dec.decode(new Uint8Array(buf, o + 46, ln)).replace(/\\/g, "/").replace(/^\//, "");
      dic[nome.toLowerCase()] = { metodo: v.getUint16(o + 10, true), tam: v.getUint32(o + 20, true), onde: v.getUint32(o + 42, true) };
      o += 46 + ln + v.getUint16(o + 30, true) + v.getUint16(o + 32, true);
    }
    return function (nome) {
      var e = dic[nome.toLowerCase()]; if (!e) return Promise.resolve(null);
      var ini = e.onde + 30 + v.getUint16(e.onde + 26, true) + v.getUint16(e.onde + 28, true), parte = new Uint8Array(buf, ini, e.tam);
      if (e.metodo === 0) return Promise.resolve(new TextDecoder().decode(parte));
      if (typeof DecompressionStream === "undefined") return Promise.reject(falha("Este navegador é antigo e não abre arquivos do Excel. Atualize o navegador ou salve a planilha como CSV."));
      return new Response(new Blob([parte]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    };
  }
  function xml(t) { return new DOMParser().parseFromString(t, "application/xml"); }
  function tags(no, nome) { return Array.prototype.slice.call(no.getElementsByTagNameNS("*", nome)); }
  function dataSerial(n, base1904) { return new Date(Math.round((n + (base1904 ? 1462 : 0) - 25569) * 864e5)).toISOString().slice(0, 10); }
  function lerXlsx(buf) {
    var abre = abrirZip(buf), partes;
    return Promise.all(["xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/sharedStrings.xml", "xl/styles.xml"].map(abre)).then(function (x) {
      if (!x[0]) throw falha("Este arquivo não é uma planilha do Excel. Se tiver senha, salve uma cópia sem senha.");
      var wb = xml(x[0]), rel = {}, b1904 = tags(wb, "workbookPr").some(function (w) { return /^(1|true)$/.test(w.getAttribute("date1904") || ""); });
      if (x[1]) tags(xml(x[1]), "Relationship").forEach(function (r) { rel[r.getAttribute("Id")] = r.getAttribute("Target"); });
      var textos = x[2] ? tags(xml(x[2]), "si").map(function (si) { return tags(si, "t").filter(function (t) { return t.parentNode.localName !== "rPh"; }).map(function (t) { return t.textContent; }).join(""); }) : [];
      var ehData = [];
      if (x[3]) {
        var st = xml(x[3]), fmt = {}; tags(st, "numFmt").forEach(function (f) { fmt[f.getAttribute("numFmtId")] = f.getAttribute("formatCode") || ""; });
        var xfs = tags(st, "cellXfs")[0];
        if (xfs) ehData = tags(xfs, "xf").map(function (f) {
          var id = +f.getAttribute("numFmtId"), c = fmt[id];
          return c != null ? /[dy]/i.test(c.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "")) : (id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58);
        });
      }
      partes = tags(wb, "sheet").filter(function (s) { return !/hidden/i.test(s.getAttribute("state") || ""); }).map(function (s) {
        var id = s.getAttribute("r:id") || s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || s.getAttributeNS("http://purl.oclc.org/ooxml/officeDocument/relationships", "id"), alvo = rel[id] || "";
        return { nome: s.getAttribute("name") || "Planilha", onde: alvo[0] === "/" ? alvo.slice(1) : "xl/" + alvo };
      });
      var feitas = [];
      return partes.reduce(function (fila, p) {
        return fila.then(function () { return abre(p.onde); }).then(function (t) {
          if (!t) return;
          var linhas = [];
          tags(xml(t), "row").forEach(function (r) {
            var num = +r.getAttribute("r") || linhas.length + 1, l = [], prox = 0;
            tags(r, "c").forEach(function (c) {
              var ref = (c.getAttribute("r") || "").match(/^[A-Z]+/), col = prox;
              if (ref) { col = 0; for (var i = 0; i < ref[0].length; i++) col = col * 26 + ref[0].charCodeAt(i) - 64; col--; }
              prox = col + 1; if (col > 300) return;
              var tipo = c.getAttribute("t"), v = tags(c, "v")[0], val = v ? v.textContent : "";
              if (tipo === "s") val = textos[+val] || "";
              else if (tipo === "inlineStr") val = tags(c, "t").map(function (q) { return q.textContent; }).join("");
              else if (tipo === "b") val = val === "1" ? "Sim" : "Não";
              else if (tipo === "e") val = "";
              else if (tipo !== "str" && val !== "" && isFinite(val)) val = tipo !== "d" && ehData[+c.getAttribute("s") || 0] && +val > 0 && +val < 2958466 ? dataSerial(+val, b1904) : String(+val);
              l[col] = val;
            });
            if (num < 1048577 && num - linhas.length < 5000) linhas[num - 1] = l;
          });
          for (var i = 0; i < linhas.length; i++) linhas[i] = linhas[i] ? Array.from(linhas[i]) : [];
          feitas.push({ nome: p.nome, linhas: linhas });
        });
      }, Promise.resolve()).then(function () { return feitas; });
    });
  }
  // Devolve as tabelas do arquivo: [{ arquivo, nome, colunas, linhas: [{ n, v }], tipo, mapa }]
  function ler(arquivo) {
    if (arquivo.size > 40 * 1048576) return Promise.reject(falha("O arquivo passa de 40 MB. Divida em partes menores."));
    return arquivo.arrayBuffer().then(function (buf) {
      var b = new Uint8Array(buf);
      if (!b.length) throw falha("O arquivo está vazio.");
      if (b[0] === 0x50 && b[1] === 0x4b) return lerXlsx(buf);
      if (b[0] === 0xd0 && b[1] === 0xcf) throw falha("Este é um Excel antigo ou com senha. Abra no Excel ou no Google Planilhas e salve como .xlsx ou .csv, sem senha.");
      if (b[0] === 0x25 && b[1] === 0x50) throw falha("PDF não serve, porque os dados não vêm em colunas. Peça a planilha (Excel ou CSV) ao outro sistema.");
      var t = texto(b);
      if (/^\s*(<!doctype|<html|<table|<meta|<head)/i.test(t)) return lerHtml(t);
      if (/^\s*<\?xml|^\s*[{[]/.test(t) || /\u0000/.test(t.slice(0, 2000))) throw falha("Não reconheci este tipo de arquivo. Use uma planilha .xlsx ou .csv.");
      return [{ nome: "", linhas: lerCsv(t) }];
    }).then(function (abas) {
      var r = abas.map(function (a) { return tabela(arquivo.name, a); }).filter(Boolean);
      if (!r.length) throw falha("Não encontrei uma tabela com títulos nas colunas.");
      return r;
    });
  }
  function tabela(arquivo, aba) {
    var l = aba.linhas.map(function (x) { return x.map(limpo); }), melhor = -1, nota = 1;
    for (var i = 0; i < Math.min(l.length, 20); i++) {   // o título das colunas nem sempre está na primeira linha
      var cheias = l[i].filter(Boolean); if (cheias.length < 1) continue;
      var titulos = l[i].map(function (x) { return x.length > 60 || /^[\d.,:\/\s-]+$/.test(x) ? "" : x; });   // data, número e texto comprido não são título
      var m = adivinhar(titulos).mapa, n = Object.keys(m).filter(function (k) { return k.indexOf("c_extra:") !== 0; }).length * 10 + (cheias.length > 1 ? 1 : 0);
      if (n > nota) { nota = n; melhor = i; }
    }
    if (melhor < 0) { melhor = l.findIndex(function (x) { return x.filter(Boolean).length > 1; }); if (melhor < 0) return null; }
    var linhas = []; l.forEach(function (x, k) { if (k > melhor && x.some(Boolean)) linhas.push({ n: k + 1, v: x }); });
    if (!linhas.length) return null;
    var larg = linhas.slice(0, 200).reduce(function (a, x) { return Math.max(a, x.v.length); }, l[melhor].length), cols = [];
    for (var c = 0; c < larg; c++) cols.push(l[melhor][c] || "");
    var g = adivinhar(cols);
    return { arquivo: arquivo, nome: aba.nome, colunas: cols, linhas: linhas, tipo: g.tipo, mapa: g.mapa };
  }

  // ---------- Que coluna é o quê ----------
  var CAMPOS = [
    ["Tutor", [["t_nome", "Nome do tutor"], ["t_codigo", "Código do tutor"], ["t_whatsapp", "WhatsApp ou celular"], ["t_telefone", "Outro telefone"], ["t_email", "E-mail"], ["t_cpf", "CPF"], ["t_endereco", "Endereço"], ["t_numero", "Número"], ["t_complemento", "Complemento"], ["t_bairro", "Bairro"], ["t_cep", "CEP"], ["t_cidade", "Cidade"], ["t_estado", "Estado"], ["t_desde", "Cliente desde"], ["t_obs", "Observações do tutor"]]],
    ["Animal", [["p_nome", "Nome do animal"], ["p_codigo", "Código do animal"], ["p_especie", "Espécie"], ["p_raca", "Raça"], ["p_sexo", "Sexo"], ["p_nascimento", "Nascimento"], ["p_idade", "Idade"], ["p_castrado", "Castrado"], ["p_pelagem", "Pelagem"], ["p_microchip", "Microchip"], ["p_sangue", "Tipo sanguíneo"], ["p_obito", "Óbito ou situação"], ["p_obs", "Observações do animal"]]],
    ["Vacina", [["v_nome", "Nome da vacina"], ["v_data", "Data da aplicação"], ["v_proxima", "Próxima dose"], ["v_lote", "Lote"], ["v_fabricante", "Fabricante"], ["v_prof", "Quem aplicou"], ["v_tipo", "Tipo do registro"]]],
    ["Consulta", [["c_data", "Data da consulta"], ["c_hora", "Hora"], ["c_codigo", "Código da consulta"], ["c_tipo", "Tipo de atendimento"], ["c_prof", "Profissional"], ["c_queixa", "Motivo da consulta"], ["c_anamnese", "Anamnese ou histórico"], ["c_exame", "Exame físico"], ["c_diag", "Diagnóstico"], ["c_conduta", "Conduta"], ["c_receita", "Receita"], ["c_peso", "Peso"], ["c_temp", "Temperatura"], ["c_retorno", "Retorno"], ["c_obs", "Observações da consulta"], ["c_extra", "Guardar com o próprio título"]]]
  ];
  var TIPOS = { tutores: "Tutores", pets: "Animais", vacinas: "Vacinas", consultas: "Consultas" };
  var SECOES = [["c_queixa", "Motivo da consulta"], ["c_anamnese", "Anamnese"], ["c_exame", "Exame físico"], ["c_temp", "Temperatura"], ["c_diag", "Diagnóstico"], ["c_conduta", "Conduta"], ["c_receita", "Receita"], ["c_retorno", "Retorno"], ["c_obs", "Observações"]];
  function adivinhar(colunas, tipo) {
    var nomes = colunas.map(function (c) { return norm(c).replace(/[_.\-\/:()*#]+/g, " ").replace(/\s+/g, " ").trim(); });
    if (!tipo) {
      var tem = function (re) { return nomes.some(function (n) { return re.test(n); }); };
      tipo = tem(/anamnese|diagnostic|\bqueixa|\bevolucao\b|\bconduta\b|prescricao|exame (fisico|clinico)|historico clinico/) ? "consultas" : tem(/\b(vacinas?|imunizante|vacinacao|revacinacao)\b/) || (tem(/\blote\b/) && tem(/\b(dose|aplicacao|aplicad[ao])\b/)) ? "vacinas" : tem(/^(?!.*\b(ultim[ao]|proxim[ao]|qtde?|quantidade|total)\b).*\b(consultas?|atendimentos?)\b/) && tem(/\b(animal|pet|paciente)\b/) ? "consultas" : tem(/\b(especie|raca|pelagem|microchip|castrad[ao])\b|\b(animal|pet|paciente)\b/) ? "pets" : "tutores";
    }
    var mapa = {}, pessoa = tipo === "tutores";
    nomes.forEach(function (n, i) {
      var c = n && campo(n); if (!c) return;
      if (c === "t_whatsapp" && mapa[c] != null) {   // o celular vale mais que o fixo
        if (/whats|celular|movel/.test(n) && !/whats|celular|movel/.test(nomes[mapa[c]])) { if (mapa.t_telefone == null) mapa.t_telefone = mapa[c]; mapa[c] = i; return; }
        c = "t_telefone";
      }
      if (mapa[c] == null) mapa[c] = i;
    });
    // Em consultas nada do prontuário se perde: coluna desconhecida entra com o próprio título
    if (tipo === "consultas") nomes.forEach(function (n, i) {
      if (n && !Object.keys(mapa).some(function (k) { return mapa[k] === i; }) && !/\b(valor|preco|total|saldo|debito|desconto|pago|pagamento|unidade|loja|usuario|convenio|comissao|cadastro|tutora?|clientes?|proprietari[oa]|codigo|cod|id)\b/.test(n)) mapa["c_extra:" + i] = i;
    });
    return { tipo: tipo, mapa: mapa };

    function consulta(n, t, p) {
      if (/veterinari|profissional|\bmedic[oa]\b|\bdr[a]?\b|atendente|responsavel tecnico/.test(n)) return "c_prof";
      if (t || p) return null;
      if (/retorno/.test(n)) return "c_retorno";
      if (/nascimento|\bnasc\b|cadastro/.test(n)) return null;
      if (/\b(data|dt|dia)\b|realizad[ao] em/.test(n)) return "c_data";
      if (/\b(hora|horario)\b/.test(n)) return "c_hora";
      if (/\b(codigo|cod|id|numero|num|n)\b/.test(n)) return "c_codigo";
      if (/\bpeso\b/.test(n)) return "c_peso";
      if (/temperatura|\btemp\b/.test(n)) return "c_temp";
      if (/queixa|motivo/.test(n)) return "c_queixa";
      if (/exame (fisico|clinico)/.test(n)) return "c_exame";
      if (/diagnos|suspeita/.test(n)) return "c_diag";
      if (/conduta|tratamento|orientac/.test(n)) return "c_conduta";
      if (/prescri|receita|medicamento|medicacao/.test(n)) return "c_receita";
      if (/anamnese|historico|historia|descricao|evolucao|relato|\btexto\b/.test(n)) return "c_anamnese";
      if (/\bobs\b|observac|anotac|comentario/.test(n)) return "c_obs";
      if (/^(tipo|servico|procedimento|consulta|atendimento)\b/.test(n)) return "c_tipo";
      return null;
    }
    function campo(n) {
      var t = /\b(tutora?|clientes?|proprietari[oa]|don[oa]|responsavel|titular)\b/.test(n), p = !t && /\b(animal|animais|pets?|pacientes?|bicho)\b/.test(n), v = /\b(vacinas?|imunizante|doses?|vacinacao|aplicacao|aplicad[ao])\b/.test(n), vac = tipo === "vacinas";
      if (/\b(veio do abano|cor da pele|doencas|alergias|remedios|cuidados|outros responsaveis|valor|preco|saldo|debito)\b/.test(n)) return null;
      if (tipo === "consultas") { var cc = consulta(n, t, p); if (cc) return cc; if (!t && !p && !/\b(especie|raca|sexo|castrad[ao]|pelagem|microchip|nascimento|nasc|idade|cpf|e ?mail|celular|telefone|whats\w*)\b/.test(n)) return null; }
      if (/\bmae\b|\bpai\b|estado civil|nacionalidade|\brg\b|ddd|validade|\bfabricacao\b/.test(n)) return null;
      if ((vac || v) && /proxim|revacina|reforco|vencimento|vence|agendad|prevista/.test(n)) return "v_proxima";
      if (/\blote\b|\bpartida\b/.test(n)) return "v_lote";
      if (vac && /fabricante|laboratorio|marca/.test(n)) return "v_fabricante";
      if (vac && /veterinari|profissional|aplicador|aplicad[ao] por|medic/.test(n)) return "v_prof";
      if (/\bespecie\b/.test(n)) return "p_especie";
      if (/\braca\b/.test(n)) return "p_raca";
      if (/\b(sexo|genero)\b/.test(n)) return t || pessoa ? null : "p_sexo";
      if (/castrad|esteriliz/.test(n)) return "p_castrado";
      if (/pelagem|\bpelo\b|\bcor\b|coloracao/.test(n)) return "p_pelagem";
      if (/\b(micro ?chip|chip|transponder)\b/.test(n)) return "p_microchip";
      if (/sangu/.test(n)) return "p_sangue";
      if (/obito|falec|\bmorte\b/.test(n)) return "p_obito";
      if (/nascimento|\bnasc\b|\bdt nasc|aniversario/.test(n)) return t || pessoa ? null : "p_nascimento";
      if (/\bidade\b/.test(n)) return t || pessoa ? null : "p_idade";
      if (/\be ?mail\b/.test(n)) return "t_email";
      if (/\bcpf\b|\bdocumento\b/.test(n)) return "t_cpf";
      if (/whats|celular|telefone|\bfones?\b|\btel\b|\bcontato\b|movel/.test(n)) return "t_whatsapp";
      if (/\bcep\b/.test(n)) return "t_cep";
      if (/\bbairro\b/.test(n)) return "t_bairro";
      if (/\b(cidade|municipio)\b/.test(n)) return "t_cidade";
      if (/\b(uf|estado)\b/.test(n)) return "t_estado";
      if (/complemento/.test(n)) return "t_complemento";
      if (/\b(endereco|logradouro|rua)\b/.test(n)) return "t_endereco";
      if (/^(numero|num|n|nº|n°)$|numero (da )?(casa|endereco)/.test(n)) return "t_numero";
      if (/\bdesde\b|cadastr|inclusao/.test(n)) return p || (tipo !== "tutores" && !t) ? null : "t_desde";
      if (/\bobs\b|observac|anotac|comentario/.test(n)) return t ? "t_obs" : p || tipo === "pets" ? "p_obs" : pessoa ? "t_obs" : null;
      if (/^(situacao|status)( do| da)?( animal| pet| paciente)?$/.test(n)) return tipo === "pets" ? "p_obito" : null;
      if (vac && /^tipo\b/.test(n)) return "v_tipo";
      if (/\b(codigo|cod|id|matricula|registro|ficha|prontuario)\b/.test(n)) return t ? "t_codigo" : p || (tipo === "pets" && !v) ? "p_codigo" : pessoa ? "t_codigo" : null;
      if (vac && /\bdata\b|\bdt\b|aplicad|aplicacao/.test(n) && !t && !p) return "v_data";
      if (/\b(tipo|quantidade|qtd|data|dt|numero)\b/.test(n)) return null;
      if (t) return "t_nome";
      if (vac && /\b(vacinas?|imunizante|produto|protocolo)\b/.test(n)) return "v_nome";
      if (p) return "p_nome";
      if (/\bnome\b|razao social/.test(n)) return pessoa ? "t_nome" : tipo === "pets" ? "p_nome" : "v_nome";
      return null;
    }
  }

  // ---------- Valores ----------
  function cpfValido(d) {
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    for (var t = 9; t < 11; t++) { for (var s = 0, i = 0; i < t; i++) s += d[i] * (t + 1 - i); if ((s * 10 % 11) % 10 !== +d[t]) return false; }
    return true;
  }
  function fones(v, ddd) {   // "13 99999-0000 / 3222-1111" vira uma lista
    return String(v || "").split(/[\/;,|]| e | ou /).map(function (x) {
      var d = digitos(x).replace(/^0+/, ""); if (!d) return null;
      if (d.length > 11 && d.slice(0, 2) === "55") d = d.slice(2);
      if ((d.length === 8 || d.length === 9) && ddd) d = ddd + d;
      return { bruto: limpo(x), n: (d.length === 11 && d[2] === "9" || d.length === 10) && d[0] !== "0" && d[1] !== "0" ? d : null, semDdd: d.length === 8 || d.length === 9 };
    }).filter(Boolean);
  }
  // Dia/mês ou mês/dia: decide pela coluna inteira
  function ordemData(vals) {
    var md = false; for (var i = 0; i < vals.length; i++) { var m = vals[i] && vals[i].match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.]\d{2,4}/); if (m) { if (+m[1] > 12) return "dm"; if (+m[2] > 12) md = true; } }
    return md ? "md" : "dm";
  }
  var MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  function lerData(v, ordem) {
    v = limpo(v); if (!v) return null;
    var m, a, b, c;
    if ((m = v.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/))) { a = +m[1]; b = +m[2]; c = +m[3]; }
    else if ((m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4}|\d{2})(?!\d)/))) { a = +m[3]; b = +m[ordem === "md" ? 1 : 2]; c = +m[ordem === "md" ? 2 : 1]; if (m[3].length === 2) a += a > (new Date().getFullYear() % 100) + 5 ? 1900 : 2000; }
    else if ((m = norm(v).match(/^(\d{1,2}) ?(?:de|[\/\-])? ?([a-z]{3})[a-z]*\.? ?(?:de|[\/\-])? ?(\d{4})/))) { a = +m[3]; b = MESES.indexOf(m[2]) + 1; c = +m[1]; }
    else if (/^\d{5}(\.\d+)?$/.test(v) && +v > 20000 && +v < 73000) return dataSerial(Math.floor(+v));
    else return null;
    var d = new Date(Date.UTC(a, b - 1, c));
    return a >= 1950 && a < 2100 && d.getUTCMonth() === b - 1 && d.getUTCDate() === c ? d.toISOString().slice(0, 10) : null;
  }
  function lerEspecie(v) {
    var n = norm(v);
    return !n ? null : /^(canin|cao|caes|cachorr|cadel|dog|canis|k9)/.test(n) ? "cachorro" : /^(felin|gat[oa]|cat\b|felis)/.test(n) ? "gato" : /^(aves?\b|passar|calopsita|papagaio|periquito|canario|agapornis|galinha|arara)/.test(n) ? "ave"
      : /^(coelh|hamster|porquinho|roedor|chinchila|furao|ferret|lagomorf|cobaia|gerbil|twister|pequeno mamifero)/.test(n) ? "pequeno_mamifero" : /^(repti|tartaruga|jabuti|cagado|iguana|cobra|serpente|lagart|gecko|quelonio)/.test(n) ? "reptil" : /^peixe/.test(n) ? "peixe" : /^outr/.test(n) ? "outro" : null;
  }
  function simNao(v) { var n = norm(v); return /^(s|sim|true|1|verdadeiro|castrad[oa]|x|yes)$/.test(n) ? true : /^(n|nao|false|0|falso|inteir[oa]|no)$/.test(n) ? false : null; }

  // ---------- Juntar tudo ----------
  // base: o que já existe no Care. opcoes: { ddd, especies: { "texto": "cachorro" }, hoje }
  function montar(tabelas, base, op) {
    op = op || {};
    var hoje = op.hoje || new Date().toISOString().slice(0, 10), especies = op.especies || {};
    var r = { clientes: [], pacientes: [], vacinas: [], consultas: [], fora: [], ja: { clientes: 0, pacientes: 0, vacinas: 0, consultas: 0 }, repetidas: 0, consRepetidas: 0, avisos: { semDdd: 0, foneRuim: 0, cpfRuim: 0, emailRuim: 0, semContato: 0, dataRuim: 0, falecidos: 0, cortados: 0, excel: 0 }, estranhas: {}, linhas: 0 };
    var T = { cod: new Map(), codBase: new Map(), cpf: new Map(), fone: new Map(), email: new Map(), nome: new Map() }, P = { cod: new Map(), codBase: new Map(), dono: new Map(), nome: new Map() }, V = new Set(), daqui = new Set(), C = new Set(), vistas = new Set(), porCodigo = new Map(), vistos = new Set();
    function poe(m, k, x) { if (!k) return; var l = m.get(k); if (!l) m.set(k, [x]); else if (l.indexOf(x) < 0) l.push(x); }
    function indexaT(c) {
      var n = norm(c.nome); poe(T.nome, n, c);
      if (c.cpf) T.cpf.set(c.cpf, c); if (c.whatsapp) poe(T.fone, n + "|" + c.whatsapp, c); if (c.email) poe(T.email, n + "|" + norm(c.email), c);
      (c.outros || []).forEach(function (f) { poe(T.fone, n + "|55" + f, c); });
    }
    function indexaP(p) { var n = norm(p.nome); poe(P.dono, p.cliente + "|" + n, p); poe(P.nome, n, p); }
    base.clientes.forEach(function (c) { c = Object.assign({ existe: true }, c); indexaT(c); if (c.codigo_anterior) T.codBase.set(c.codigo_anterior, c); });
    base.pacientes.forEach(function (p) { p = Object.assign({ existe: true }, p); indexaP(p); if (p.codigo_anterior) P.codBase.set(p.codigo_anterior, p); });
    (base.vacinas || []).forEach(function (v) { V.add(v.paciente + "|" + nomeVac(v.vacina) + "|" + v.aplicada_em); });
    (base.consultas || []).forEach(function (h) { C.add(h.paciente + "|" + h.chave); });
    function nomeVac(s) { return norm(s).replace(/^vacina /, ""); }
    function corta(s, n) { s = limpo(s); if (s.length <= n) return s; r.avisos.cortados++; return s.slice(0, n - 1).trim() + "…"; }
    function junta(lista, n) { var s = lista.filter(Boolean).join("\n"); return s ? (s.length > n ? s.slice(0, n - 1) + "…" : s) : null; }

    var ordem = { tutores: 0, pets: 1, vacinas: 2, consultas: 3 };
    tabelas.slice().sort(function (a, b) { return ordem[a.tipo] - ordem[b.tipo]; }).forEach(function (tb) {
      var m = tb.mapa, od = {};
      ["t_desde", "p_nascimento", "p_obito", "v_data", "v_proxima", "c_data"].forEach(function (k) { if (m[k] != null) od[k] = ordemData(tb.linhas.map(function (l) { return l.v[m[k]]; })); });
      tb.linhas.forEach(function (l) {
        r.linhas++;
        var g = function (k) { return m[k] == null ? "" : limpo(l.v[m[k]]); }, fora = function (motivo) { r.fora.push({ arquivo: tb.arquivo, aba: tb.nome, linha: l.n, motivo: motivo, colunas: tb.colunas, valores: l.v }); };
        if (g("v_tipo") && /exame|consulta/i.test(g("v_tipo"))) return fora("Não é vacina (" + g("v_tipo") + ")");
        var c = tutor(g, tb, od), p = null;
        if (c && c.erro) return fora(c.erro);
        var temPet = g("p_nome") || g("p_codigo");
        if (temPet) { p = pet(g, tb, od, c); if (p.erro) return fora(p.erro); }
        else if (tb.tipo !== "tutores") return fora("Sem o nome do animal");
        else if (!c) return fora("Sem o nome do tutor");
        if (tb.tipo === "consultas") { var ec = consulta(g, tb, l, od, p); return ec ? fora(ec) : null; }
        if (m.v_nome != null || m.v_data != null) {
          var nv = g("v_nome"), dv = lerData(g("v_data"), od.v_data);
          if (!nv && !g("v_data")) { if (tb.tipo === "vacinas") fora("Sem o nome da vacina"); return; }
          if (!nv) return fora("Sem o nome da vacina");
          if (!p) return fora("Sem o nome do animal");
          if (!g("v_data")) return fora("Sem a data em que a vacina foi aplicada");
          if (!dv) return fora("Data de aplicação que não deu para ler: " + g("v_data"));
          if (dv > hoje) return fora("Data de aplicação no futuro: parece uma vacina agendada");
          nv = corta(nv, 80);
          var k = p.id + "|" + nomeVac(nv) + "|" + dv; if (V.has(k)) { r.ja.vacinas++; return; } if (daqui.has(k)) { r.repetidas++; return; } daqui.add(k);
          var px = lerData(g("v_proxima"), od.v_proxima); if (g("v_proxima") && !px) r.avisos.dataRuim++;
          r.vacinas.push({ id: crypto.randomUUID(), paciente: p.id, vacina: nv, fabricante: g("v_fabricante").slice(0, 120) || null, lote: g("v_lote").slice(0, 60) || null, aplicada_em: dv, proxima_dose: px && px > dv && !p.falecido && !p.obito_em ? px : null, aplicada_por: g("v_prof").slice(0, 120) || null });
        }
      });
    });
    r.clientes.forEach(function (c) { c.observacoes = junta(c.notas, 2000); if (!c.whatsapp && !c.cpf && !c.email && !c.outros.length) r.avisos.semContato++; delete c.notas; delete c.outros; });
    r.pacientes.forEach(function (p) { p.observacoes = junta(p.notas, 2000); if (p.falecido) r.avisos.falecidos++; delete p.notas; delete p.falecido; });
    return r;

    function consulta(g, tb, l, od, p) {
      var m = tb.mapa, bruta = g("c_data"), d = lerData(bruta, od.c_data), h = (g("c_hora") || bruta).match(/(?:^|[ T])(\d{1,2})[:h](\d{2})/), sec = [], v;
      if (!bruta) return "Consulta sem data"; if (!d) return "Data da consulta que não deu para ler: " + bruta;
      if (d > hoje) return "Consulta com data no futuro: parece um horário marcado";
      var poeSec = function (t, i) { var orig = String(l.v[i] || ""), x = corrido(orig); if (!x) return; if (orig.length >= 32700) r.avisos.excel++; sec.push({ t: t, v: x }); };
      SECOES.forEach(function (q) { if (m[q[0]] != null) poeSec(q[1], m[q[0]]); });
      Object.keys(m).forEach(function (k) { if (k.indexOf("c_extra:") === 0) poeSec(tb.colunas[m[k]] || "Outra informação", m[k]); });
      var peso = null; if ((v = g("c_peso"))) { var q = v.replace(/\s*(kg|quilos?)\.?$/i, "").replace(/\.(?=\d{3},)/g, "").replace(",", "."); if (/^\d+(\.\d+)?$/.test(q)) { if (+q > 0 && +q < 2000) peso = Math.round(+q * 1000) / 1000; } else sec.push({ t: "Peso", v: v }); }
      var tipo = corrido(g("c_tipo")); if (tipo.length > 120) { sec.unshift({ t: "Tipo de atendimento", v: tipo }); tipo = ""; }
      if (!sec.length && !tipo && !peso) return "Consulta sem nenhuma informação";
      if (JSON.stringify(sec).length > 380000) return "Texto da consulta grande demais";
      var hora = h && +h[1] < 24 && +h[2] < 60 ? h[1].padStart(2, "0") + ":" + h[2] : null; if (hora === "00:00") hora = null;
      var cod = g("c_codigo").slice(0, 60), chave = cod ? "c" + cod + "|" + d : resumoTexto([d, hora || "", tipo, JSON.stringify(sec)].join("|")), k = p.id + "|" + chave, x = porCodigo.get(k);
      if (C.has(k)) { if (!vistas.has(k)) { vistas.add(k); r.ja.consultas++; } return null; }
      if (x) {   // a mesma consulta em várias linhas, uma por remédio, por exemplo: junta
        if (!cod) { r.consRepetidas++; return null; }
        sec.forEach(function (n) { var o = x.secoes.filter(function (e) { return e.t === n.t; })[0]; if (!o) x.secoes.push(n); else if (("\n" + o.v + "\n").indexOf("\n" + n.v + "\n") < 0) o.v += "\n" + n.v; });
        x.peso_kg = x.peso_kg || peso; x.tipo = x.tipo || tipo || null; return null;
      }
      x = { id: crypto.randomUUID(), paciente: p.id, data: d, hora: hora, tipo: tipo || null, profissional: g("c_prof").slice(0, 120) || null, peso_kg: peso, secoes: sec, chave: chave };
      porCodigo.set(k, x); r.consultas.push(x); return null;
    }
    function achou(x) { if (x && x.existe && !vistos.has(x)) { vistos.add(x); r.ja[x.cliente ? "pacientes" : "clientes"]++; } return x; }
    function tutor(g, tb, od) {
      var nome = g("t_nome"), cod = g("t_codigo").slice(0, 60), n = norm(nome); if (!nome && !cod) return null;
      var dc = digitos(g("t_cpf")), cpf = dc && dc.length < 12 && cpfValido(dc.padStart(11, "0")) ? dc.padStart(11, "0") : null;
      var lista = fones(g("t_whatsapp"), op.ddd).concat(fones(g("t_telefone"), op.ddd)), bons = lista.filter(function (f) { return f.n; }).map(function (f) { return f.n; }).filter(function (f, i, a) { return a.indexOf(f) === i; });
      var principal = bons.filter(function (f) { return f.length === 11; })[0] || bons[0] || null, zap = principal ? "55" + principal : null, resto = bons.filter(function (f) { return f !== principal; });
      var email = g("t_email").split(/[;, ]+/)[0].toLowerCase(), eOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null;
      var igual = function (x) { return !n || norm(x.nome) === n; }, x = null, l;
      if (cod && T.cod.has(cod) && (tb.tipo !== "tutores" || igual(T.cod.get(cod)))) x = T.cod.get(cod);
      if (!x && cod && T.codBase.has(cod) && igual(T.codBase.get(cod))) x = T.codBase.get(cod);
      if (!x && !nome && tb.tipo === "tutores") return { erro: "Sem o nome do tutor" };
      if (!x && !nome) return { erro: "Não achei o tutor de código " + cod + ". Falta o arquivo de tutores?" };
      if (!x && cpf) x = T.cpf.get(cpf);
      if (!x) bons.some(function (f) { l = T.fone.get(n + "|55" + f); if (l) x = l[0]; return x; });
      if (!x && eOk) { l = T.email.get(n + "|" + eOk); if (l) x = l[0]; }
      if (!x && !cpf && !zap && !eOk) {   // só o nome: vale se houver um único tutor com ele
        l = (T.nome.get(n) || []).filter(function (q) { return !(cod && q.codigo && q.codigo !== cod); });
        if (l.length === 1) x = l[0];
        else if (l.length > 1) return { erro: "Há mais de um tutor chamado " + nome + ". Falta telefone, CPF ou código para saber qual é" };
      }
      if (x && cod && x.codigo && x.codigo !== cod && tb.tipo === "tutores" && !cpf) x = null;   // mesmo nome e telefone, fichas diferentes
      if (!x) {
        x = { id: crypto.randomUUID(), codigo: null, nome: corta(nome, 120), whatsapp: null, email: null, cpf: null, cidade: null, estado: null, endereco: null, desde: null, notas: [], outros: [] };
        if (nome.length > 120) x.notas.push("Nome completo: " + nome);
        r.clientes.push(x);
      } else achou(x);
      if (x.existe) { if (cod) T.cod.set(cod, x); return x; }   // quem já está no Care não é alterado
      if (cod && !x.codigo) x.codigo = cod; if (cod && !T.cod.has(cod)) T.cod.set(cod, x);
      if (zap && !x.whatsapp) x.whatsapp = zap; else if (zap && x.whatsapp !== zap) resto.unshift(principal);
      resto.forEach(function (f) { if (x.outros.indexOf(f) < 0) { x.outros.push(f); nota(x, "Outro telefone: " + f); } });
      lista.forEach(function (f) { if (!f.n && nota(x, "Telefone no sistema anterior: " + f.bruto)) r.avisos[f.semDdd ? "semDdd" : "foneRuim"]++; });
      if (eOk && !x.email) x.email = eOk.slice(0, 200); else if (g("t_email") && !eOk && nota(x, "E-mail no sistema anterior: " + g("t_email"))) r.avisos.emailRuim++;
      if (cpf && !x.cpf) x.cpf = cpf; else if (dc && !cpf && nota(x, (dc.length === 14 ? "CNPJ: " : "Documento no sistema anterior: ") + g("t_cpf")) && dc.length !== 14) r.avisos.cpfRuim++;
      if (!x.cidade) x.cidade = g("t_cidade").slice(0, 80) || null;
      if (!x.estado && /^[a-z]{2}$/i.test(g("t_estado"))) x.estado = g("t_estado").toUpperCase();
      if (!x.endereco) { var e = [[g("t_endereco"), g("t_numero")].filter(Boolean).join(", "), g("t_complemento"), g("t_bairro"), g("t_cep") && "CEP " + g("t_cep")].filter(Boolean).join(" · "); x.endereco = e ? corta(e, 200) : null; if (e.length > 200) nota(x, "Endereço: " + e); }
      if (!x.desde) { var d = lerData(g("t_desde"), od.t_desde); x.desde = d && d <= hoje ? d : null; }
      if (g("t_obs")) nota(x, g("t_obs"));
      indexaT(x);
      return x;
    }
    function nota(x, t) { if (x.notas.indexOf(t) > -1) return false; x.notas.push(t); return true; }
    function lig(tb) { return tb.tipo === "vacinas" || tb.tipo === "consultas"; }
    function pet(g, tb, od, dono) {
      var nome = g("p_nome"), cod = g("p_codigo").slice(0, 60), n = norm(nome), x = null, l;
      if (cod && P.cod.has(cod) && (lig(tb) || !n || norm(P.cod.get(cod).nome) === n)) x = P.cod.get(cod);
      if (!x && cod && P.codBase.has(cod) && (!n || norm(P.codBase.get(cod).nome) === n) && (!dono || P.codBase.get(cod).cliente === dono.id)) x = P.codBase.get(cod);
      if (!x && !nome) return { erro: "Não achei o animal de código " + cod + ". Falta o arquivo de animais?" };
      if (!x && dono) {
        l = (P.dono.get(dono.id + "|" + n) || []).filter(function (q) { return !(cod && q.codigo && q.codigo !== cod); });
        if (l.length > 1) return { erro: "Este tutor tem mais de um animal chamado " + nome };
        x = l[0] || null;
      }
      if (!x && !dono) {
        l = P.nome.get(n) || [];
        if (lig(tb) && l.length === 1) x = l[0];
        else return { erro: lig(tb) && l.length > 1 ? "Há mais de um animal chamado " + nome + ". Falta o tutor ou o código para saber qual é" : "Não achei o tutor de " + nome };
      }
      if (x && dono && x.cliente !== dono.id && !lig(tb)) return { erro: "O animal de código " + cod + " aparece com dois tutores" };
      if (!x) {
        x = { id: crypto.randomUUID(), codigo: null, cliente: dono.id, nome: corta(nome, 40), especie: null, raca: null, sexo: null, nascimento: null, idade: null, castrado: null, microchip: null, sangue: null, pelagem: null, obito_em: null, notas: [], falecido: false };
        if (nome.length > 40) x.notas.push("Nome completo: " + nome);
        r.pacientes.push(x); indexaP(x);
      } else achou(x);
      if (x.existe) { if (cod) P.cod.set(cod, x); return x; }
      if (cod && !x.codigo) x.codigo = cod; if (cod && !P.cod.has(cod)) P.cod.set(cod, x);
      var esp = g("p_especie"), chave = norm(esp), e = lerEspecie(esp) || especies[chave];
      if (!e && (!x.especie || x.especie === "outro" && esp)) { e = "outro"; if (!x.semEspecie || esp) { r.estranhas[chave] = r.estranhas[chave] || { texto: esp, n: 0 }; r.estranhas[chave].n++; } if (esp) nota(x, "Espécie no sistema anterior: " + esp); }
      if (e && (!x.especie || x.especie === "outro")) x.especie = e;
      if (!x.raca) x.raca = g("p_raca").slice(0, 60) || null;
      var s = norm(g("p_sexo")); if (!x.sexo) x.sexo = /^f/.test(s) ? "femea" : /^m/.test(s) ? "macho" : null;
      if (x.castrado == null) x.castrado = m2(g("p_castrado"), s);
      var ns = lerData(g("p_nascimento"), od.p_nascimento); if (!x.nascimento) x.nascimento = ns && ns <= hoje ? ns : null;
      var id = g("p_idade") || (g("p_nascimento") && !ns && /ano|mes|dia/.test(norm(g("p_nascimento"))) ? g("p_nascimento") : ""); if (id && !x.nascimento && !x.idade) x.idade = (/^\d+$/.test(id) ? id + (id === "1" ? " ano" : " anos") : id).slice(0, 30);
      if (g("p_nascimento") && !ns && !id && !/^0*[0\/\-.: ]*$/.test(g("p_nascimento"))) r.avisos.dataRuim++;
      if (!x.pelagem) x.pelagem = g("p_pelagem").slice(0, 60) || null;
      if (!x.microchip) x.microchip = g("p_microchip").slice(0, 30) || null;
      if (!x.sangue) x.sangue = g("p_sangue").slice(0, 40) || null;
      var ob = g("p_obito"), od1 = lerData(ob, od.p_obito);
      if (od1 && od1 <= hoje) x.obito_em = od1;
      else if (ob && (/obito|falec|mort[oa]|morreu/.test(norm(ob)) && !/^nao/.test(norm(ob)) || /obito|falec|morte/.test(norm(tb.colunas[tb.mapa.p_obito])) && simNao(ob) === true) && !x.falecido) { x.falecido = true; nota(x, "Consta como falecido no sistema anterior, sem a data."); }
      if (g("p_obs")) nota(x, g("p_obs"));
      return x;
    }
    function m2(v, sexo) { var c = simNao(v); return c != null ? c : /castrad/.test(sexo) ? true : null; }
  }

  // Manda aos poucos. Cada registro já tem o seu código: repetir um envio não duplica nada.
  function enviar(D, id, plano, andou) {
    var filas = [["clientes", plano.clientes], ["pacientes", plano.pacientes], ["vacinas", plano.vacinas], ["consultas", plano.consultas]], total = plano.clientes.length + plano.pacientes.length + plano.vacinas.length + plano.consultas.length, feitos = 0;
    function manda(tipo, parte, vez) {
      return D.importacaoLote(id, tipo, parte).catch(function (e) {
        if ((e && e.code) || vez >= 4) throw e;   // recusado pelo banco não adianta repetir; queda de internet, sim
        return new Promise(function (ok) { setTimeout(ok, vez * 1500); }).then(function () { return manda(tipo, parte, vez + 1); });
      });
    }
    function partir(l) {   // no máximo 300 registros ou cerca de 600 mil letras por envio
      var r = [], p = [], n = 0;
      l.forEach(function (x) { var t = x.secoes ? JSON.stringify(x.secoes).length : 0; if (p.length && (p.length >= 300 || n + t > 6e5)) { r.push(p); p = []; n = 0; } p.push(x); n += t; });
      if (p.length) r.push(p); return r;
    }
    return filas.reduce(function (fila, f) {
      partir(f[1]).forEach(function (parte) {
        fila = fila.then(function () { return manda(f[0], parte, 1); }).then(function () { feitos += parte.length; andou(feitos, total); });
      });
      return fila;
    }, Promise.resolve());
  }

  window.CareImportar = { ler: ler, adivinhar: adivinhar, montar: montar, enviar: enviar, CAMPOS: CAMPOS, TIPOS: TIPOS, norm: norm, lerData: lerData, fones: fones, corrido: corrido };
})();
