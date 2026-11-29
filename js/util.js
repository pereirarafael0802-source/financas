/*
 * UTIL.JS - funções de apoio (só cálculos e textos, sem acesso ao banco).
 * Tudo aqui é "puro": dado o mesmo valor de entrada, devolve sempre o mesmo resultado.
 * Por isso é a parte mais fácil de testar.
 */
(function (raiz) {
  'use strict';

  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  /* ---------- textos ---------- */

  function semAcento(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  // Protege o HTML: qualquer texto digitado pelo usuário passa por aqui antes de ir para a tela.
  function esc(s) {
    var mapa = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return mapa[c]; });
  }

  function formatarBRL(n) {
    return Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }

  function formatarNumero(n) {
    return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  // Lê "87,50", "1.234,56", "R$ 12", "12.5" e devolve um número (ou NaN).
  function lerValor(texto) {
    var s = String(texto == null ? '' : texto).replace(/[^\d.,]/g, '');
    if (!s) return NaN;
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
      s = s.replace(/,/g, '');
    } else {
      s = s.replace(',', '.');
    }
    var n = parseFloat(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : NaN;
  }

  /* ---------- datas (sempre como texto AAAA-MM-DD, no horário local) ---------- */

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function paraISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function deISO(iso) {
    var p = String(iso).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function hojeISO() { return paraISO(new Date()); }
  function dataValida(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return false;
    return paraISO(deISO(iso)) === iso;
  }
  function somarDias(iso, n) {
    var d = deISO(iso);
    d.setDate(d.getDate() + n);
    return paraISO(d);
  }
  function primeiroDiaDoMes(iso) { return String(iso).slice(0, 8) + '01'; }

  // Soma meses mantendo o dia (31/01 + 1 mês = 28/02, para não "pular" de mês).
  function somarMeses(iso, n) {
    var d = deISO(iso);
    var dia = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    var ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(dia, ultimo));
    return paraISO(d);
  }
  function nomeDoMes(iso) {
    var d = deISO(iso);
    return MESES[d.getMonth()] + ' ' + d.getFullYear();
  }
  function soNomeDoMes(iso) { return MESES[deISO(iso).getMonth()]; }
  function dataCurta(iso) {
    var p = String(iso).split('-');
    return p[2] + '/' + p[1];
  }
  function dataRelativa(rel, hoje) {
    if (rel === 'hoje') return hoje;
    if (rel === 'ontem') return somarDias(hoje, -1);
    if (rel === 'anteontem') return somarDias(hoje, -2);
    return null;
  }

  /* ---------- parcelas ---------- */

  // Divide o total em parcelas sem perder centavos. 100 em 3x = 33,34 + 33,33 + 33,33.
  function dividirParcelas(total, n) {
    var centavos = Math.round(total * 100);
    var base = Math.floor(centavos / n);
    var resto = centavos - base * n;
    var lista = [];
    for (var i = 0; i < n; i++) lista.push((i < resto ? base + 1 : base) / 100);
    return lista;
  }

  /* ---------- texto livre: "mercado 87,50", "tênis 300 3x ontem" ---------- */

  var RE_VALOR = /\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?/g;

  function interpretarTexto(texto) {
    var resto = String(texto == null ? '' : texto);
    var parcelas = null;
    var dataRel = null;

    var mp = resto.match(/(^|\s)(\d{1,2})\s*x(?=\s|$)/i);
    if (mp) {
      var n = parseInt(mp[2], 10);
      if (n >= 2 && n <= 60) parcelas = n;
      resto = resto.replace(mp[0], ' ');
    }

    var md = resto.match(/(^|\s)(anteontem|ontem|hoje)(?=\s|$)/i);
    if (md) {
      dataRel = md[2].toLowerCase();
      resto = resto.replace(md[0], ' ');
    }

    resto = resto.replace(/r\$\s*/ig, ' ');

    var valor = null;
    var ultimo = null;
    var m;
    RE_VALOR.lastIndex = 0;
    while ((m = RE_VALOR.exec(resto)) !== null) {
      // ignora números colados em letras, como "mp3"
      if (m.index > 0 && /[A-Za-zÀ-ÿ]/.test(resto.charAt(m.index - 1))) continue;
      ultimo = { txt: m[0], idx: m.index };
    }
    if (ultimo) {
      var v = lerValor(ultimo.txt);
      if (v > 0) valor = v;
      resto = resto.slice(0, ultimo.idx) + ' ' + resto.slice(ultimo.idx + ultimo.txt.length);
    }

    resto = resto.replace(/\s+/g, ' ').replace(/^[\s\-–:,.]+|[\s\-–:,.]+$/g, '');
    resto = resto.replace(/\s+(em|de|no|na|do|da|por)$/i, '');
    var descricao = resto.charAt(0).toUpperCase() + resto.slice(1);

    return { descricao: descricao, valor: valor, parcelas: parcelas, data: dataRel };
  }

  /* ---------- categoria automática ---------- */

  var PALAVRAS = {
    despesa: {
      'Alimentação': ['mercado', 'supermercado', 'ifood', 'restaurante', 'padaria', 'lanche', 'pizza', 'almoco', 'jantar', 'cafe', 'acougue', 'hortifruti', 'sorvete', 'hamburguer', 'churrasco', 'feira', 'marmita'],
      'Transporte': ['uber', '99', 'gasolina', 'combustivel', 'onibus', 'metro', 'estacionamento', 'pedagio', 'brt', 'taxi', 'passagem', 'trem'],
      'Moradia': ['aluguel', 'condominio', 'iptu', 'reforma', 'moveis'],
      'Saúde': ['farmacia', 'remedio', 'consulta', 'medico', 'dentista', 'exame', 'saude', 'psicologo'],
      'Educação': ['curso', 'escola', 'faculdade', 'livro', 'mensalidade', 'apostila'],
      'Lazer': ['cinema', 'bar', 'show', 'viagem', 'passeio', 'jogo', 'ingresso', 'balada', 'hotel'],
      'Assinaturas': ['netflix', 'spotify', 'youtube', 'prime', 'disney', 'hbo', 'assinatura', 'globoplay', 'icloud'],
      'Compras': ['roupa', 'tenis', 'shopping', 'amazon', 'shopee', 'mercadolivre', 'sapato', 'presente'],
      'Contas fixas': ['luz', 'energia', 'agua', 'gas', 'internet', 'celular', 'telefone', 'seguro', 'tim', 'vivo', 'claro']
    },
    receita: {
      'Salário': ['salario', 'holerite', '13o', 'ferias'],
      'Freelances': ['freela', 'freelance', 'freelancer', 'projeto'],
      'Investimentos': ['rendimento', 'dividendo', 'dividendos', 'juros', 'cdb', 'tesouro'],
      'Renda extra': ['venda', 'bonus', 'extra']
    }
  };

  function palavras(texto) {
    return semAcento(texto).split(/[^a-z0-9]+/).filter(Boolean);
  }

  // Palavra que identifica a compra (a primeira com 3 letras ou mais). Usada para "aprender".
  function palavraChave(descricao) {
    var lista = palavras(descricao);
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].length >= 3 && !/^\d+$/.test(lista[i])) return lista[i];
    }
    return null;
  }

  // Devolve o id da categoria sugerida, ou null se não reconhecer.
  function sugerirCategoria(descricao, tipo, categorias, regrasAprendidas) {
    var lista = palavras(descricao);
    if (!lista.length) return null;
    var cats = categorias.filter(function (c) { return c.tipo === tipo; });

    // 1) o que o app aprendeu com as suas correções vale mais
    var regras = regrasAprendidas || [];
    for (var i = 0; i < regras.length; i++) {
      if (lista.indexOf(semAcento(regras[i].palavra)) !== -1) {
        var achada = cats.filter(function (c) { return c.id === regras[i].categoria_id; })[0];
        if (achada) return achada.id;
      }
    }

    // 2) palavras conhecidas
    var mapa = PALAVRAS[tipo] || {};
    var nomes = Object.keys(mapa);
    for (var k = 0; k < nomes.length; k++) {
      var chaves = mapa[nomes[k]];
      for (var w = 0; w < lista.length; w++) {
        for (var c = 0; c < chaves.length; c++) {
          var chave = chaves[c];
          if (lista[w] === chave || (chave.length >= 5 && lista[w].indexOf(chave) === 0)) {
            var cat = cats.filter(function (x) { return x.nome === nomes[k]; })[0];
            if (cat) return cat.id;
          }
        }
      }
    }
    return null;
  }

  function categoriaPadrao(tipo, categorias) {
    var nome = tipo === 'receita' ? 'Outros recebimentos' : 'Outros';
    var c = categorias.filter(function (x) { return x.tipo === tipo && x.nome === nome; })[0];
    if (!c) c = categorias.filter(function (x) { return x.tipo === tipo; })[0];
    return c ? c.id : null;
  }

  /* ---------- resumo do mês ---------- */

  function somaCentavos(lista, tipo) {
    var total = 0;
    lista.forEach(function (l) {
      // compras de outras pessoas (pessoa_id preenchido) não são gasto seu
      if (!l.pessoa_id && l.tipo === tipo) total += Math.round(Number(l.valor) * 100);
    });
    return total;
  }

  function variacao(atual, anterior) {
    if (!anterior) return null;
    return Math.round(((atual - anterior) / anterior) * 100);
  }

  function resumo(lancs, anterior) {
    var rec = somaCentavos(lancs, 'receita');
    var des = somaCentavos(lancs, 'despesa');
    var recA = somaCentavos(anterior || [], 'receita');
    var desA = somaCentavos(anterior || [], 'despesa');

    var porCat = {};
    lancs.forEach(function (l) {
      if (l.pessoa_id || l.tipo !== 'despesa') return;
      var id = l.categoria_id || 'sem';
      porCat[id] = (porCat[id] || 0) + Math.round(Number(l.valor) * 100);
    });
    var categorias = Object.keys(porCat).map(function (id) {
      return { categoria_id: id === 'sem' ? null : id, total: porCat[id] / 100 };
    }).sort(function (a, b) { return b.total - a.total; });

    return {
      receitas: rec / 100,
      despesas: des / 100,
      saldo: (rec - des) / 100,
      comprometido: rec > 0 ? Math.round((des / rec) * 100) : null,
      variacaoReceitas: variacao(rec, recA),
      variacaoDespesas: variacao(des, desA),
      temAnterior: recA > 0 || desA > 0,
      porCategoria: categorias
    };
  }

  // Gastos que você mais repete (viram botões de um toque).
  function frequentes(lancs) {
    var mapa = {};
    lancs.forEach(function (l) {
      if (l.tipo !== 'despesa' || l.pessoa_id || l.parcelas_total > 1) return;
      var chave = semAcento(l.descricao).trim();
      if (!chave) return;
      if (!mapa[chave]) mapa[chave] = { descricao: l.descricao, valor: Number(l.valor), vezes: 0, data: l.data };
      mapa[chave].vezes += 1;
      if (l.data > mapa[chave].data) { mapa[chave].data = l.data; mapa[chave].valor = Number(l.valor); }
    });
    return Object.keys(mapa).map(function (k) { return mapa[k]; })
      .sort(function (a, b) { return b.vezes - a.vezes || (a.data < b.data ? 1 : -1); })
      .slice(0, 4);
  }

  var Util = {
    semAcento: semAcento, esc: esc, formatarBRL: formatarBRL, formatarNumero: formatarNumero,
    lerValor: lerValor, paraISO: paraISO, deISO: deISO, hojeISO: hojeISO, dataValida: dataValida,
    somarDias: somarDias, primeiroDiaDoMes: primeiroDiaDoMes, somarMeses: somarMeses,
    nomeDoMes: nomeDoMes, soNomeDoMes: soNomeDoMes, dataCurta: dataCurta, dataRelativa: dataRelativa,
    dividirParcelas: dividirParcelas, interpretarTexto: interpretarTexto,
    palavraChave: palavraChave, sugerirCategoria: sugerirCategoria, categoriaPadrao: categoriaPadrao,
    resumo: resumo, frequentes: frequentes
  };

  raiz.Util = Util;
  if (typeof module !== 'undefined' && module.exports) module.exports = Util;
})(typeof window !== 'undefined' ? window : globalThis);
