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

  /* ---------- cartões e faturas ---------- */

  function diaNoMes(ano, mes0, dia) {
    var d = new Date(ano, mes0, 1); // mes0 = 12 vira janeiro do ano seguinte
    var ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(dia, ultimo));
    return paraISO(d);
  }

  // Em qual fatura cai uma compra.
  // Regra: compra feita no dia do fechamento (ou depois) vai para a PRÓXIMA fatura.
  function dataFatura(dataISO, fechamento, vencimento) {
    var d = deISO(dataISO);
    var mes = d.getMonth() + (d.getDate() >= fechamento ? 1 : 0);
    var fecha = diaNoMes(d.getFullYear(), mes, fechamento);
    var vence = diaNoMes(d.getFullYear(), mes + (vencimento <= fechamento ? 1 : 0), vencimento);
    return { fecha: fecha, vence: vence };
  }

  // Faturas ainda não vencidas de um cartão seu (assume que fatura vencida já foi paga).
  function faturasDoCartao(cartao, lancs, hoje) {
    if (!cartao.dia_fechamento || !cartao.dia_vencimento) return { faturas: [], usado: 0 };
    var mapa = {};
    lancs.forEach(function (l) {
      if (l.cartao_id !== cartao.id || l.tipo !== 'despesa') return;
      var f = dataFatura(l.data, cartao.dia_fechamento, cartao.dia_vencimento);
      if (f.vence < hoje) return;
      if (!mapa[f.vence]) mapa[f.vence] = { fecha: f.fecha, vence: f.vence, total: 0, deOutros: 0, qtd: 0 };
      var c = Math.round(Number(l.valor) * 100);
      mapa[f.vence].total += c;
      mapa[f.vence].qtd += 1;
      if (l.pessoa_id) mapa[f.vence].deOutros += c;
    });
    var lista = Object.keys(mapa).sort().map(function (k) {
      var x = mapa[k];
      return { fecha: x.fecha, vence: x.vence, total: x.total / 100, deOutros: x.deOutros / 100, qtd: x.qtd, fechada: hoje >= x.fecha };
    });
    var usado = lista.reduce(function (s, x) { return s + Math.round(x.total * 100); }, 0) / 100;
    return { faturas: lista, usado: usado };
  }

  /* ---------- acertos entre pessoas ---------- */

  // Convenção: valor POSITIVO = a pessoa te deve; NEGATIVO = você deve a ela.
  //  - compra dela no seu cartão (ou sem cartão)  -> ela te deve
  //  - compra sua no cartão dela                  -> você deve a ela
  // Parcelas de meses futuros ficam em "porVir" e só entram no saldo quando o mês chega.
  function calcularAcertos(pessoas, cartoes, lancs, acertos, mesAtual) {
    var cartao = {};
    cartoes.forEach(function (c) { cartao[c.id] = c; });
    var quitado = {};
    acertos.forEach(function (a) { if (a.lancamento_id) quitado[a.lancamento_id] = true; });

    var por = {};
    pessoas.forEach(function (p) {
      por[p.id] = { pessoa: p, emprestimos: 0, compras: 0, pagamentos: 0, porVir: 0, qtdPorVir: 0 };
    });
    var pendentes = [];

    lancs.forEach(function (l) {
      if (l.tipo !== 'despesa') return;
      var c = l.cartao_id ? cartao[l.cartao_id] : null;
      var pid = null;
      var sinal = 0;
      if (l.pessoa_id && (!c || !c.dono_id)) { pid = l.pessoa_id; sinal = 1; }
      else if (!l.pessoa_id && c && c.dono_id) { pid = c.dono_id; sinal = -1; }
      if (!pid || !por[pid]) return;
      var v = sinal * Math.round(Number(l.valor) * 100);
      if (l.mes_competencia > mesAtual) {
        por[pid].porVir += v;
        por[pid].qtdPorVir += 1;
        return;
      }
      por[pid].compras += v;
      if (!quitado[l.id]) pendentes.push({ lanc: l, pessoa_id: pid, direcao: sinal > 0 ? 'receber' : 'pagar' });
    });

    acertos.forEach(function (a) {
      var p = por[a.pessoa_id];
      if (!p) return;
      var v = Math.round(Number(a.valor) * 100);
      if (a.tipo === 'emprestimo_feito') p.emprestimos += v;
      else if (a.tipo === 'emprestimo_recebido') p.emprestimos -= v;
      else if (a.tipo === 'pagamento_recebido') p.pagamentos -= v;
      else if (a.tipo === 'pagamento_enviado') p.pagamentos += v;
    });

    var voceDeve = 0;
    var teDevem = 0;
    var lista = Object.keys(por).map(function (id) {
      var p = por[id];
      var saldo = p.emprestimos + p.compras + p.pagamentos;
      if (saldo < 0) voceDeve += -saldo; else teDevem += saldo;
      return {
        pessoa: p.pessoa, emprestimos: p.emprestimos / 100, compras: p.compras / 100,
        pagamentos: p.pagamentos / 100, saldo: saldo / 100, porVir: p.porVir / 100, qtdPorVir: p.qtdPorVir
      };
    }).sort(function (a, b) { return a.pessoa.nome < b.pessoa.nome ? -1 : 1; });

    pendentes.sort(function (a, b) { return a.lanc.data < b.lanc.data ? -1 : 1; });
    return { pessoas: lista, pendentes: pendentes, voceDeve: voceDeve / 100, teDevem: teDevem / 100 };
  }

  /* ---------- "mercado 87,50 inter" / "pra amanda": acha cartão e pessoa no texto ---------- */

  var LIGACAO = { no: 1, na: 1, do: 1, da: 1, de: 1, em: 1, pelo: 1, pela: 1, com: 1, meu: 1, minha: 1, pra: 1, para: 1 };

  function extrairCartaoPessoa(texto, cartoes, pessoas) {
    var orig = String(texto == null ? '' : texto).split(/\s+/).filter(Boolean);
    var norm = orig.map(function (w) { return semAcento(w).replace(/[^a-z0-9]/g, ''); });
    var marcado = {};
    var cartaoId = null;
    var pessoaId = null;
    var cartaoToks = [];
    var melhor = 0;

    (cartoes || []).forEach(function (c) {
      if (c.ativo === false) return;
      var toks = palavras(c.nome).filter(function (t) { return t !== 'cartao' && t !== 'cartoes' && !LIGACAO[t]; });
      if (!toks.length) return;
      // cartão de outra pessoa só é reconhecido se o texto tiver a palavra "cartão"
      if (c.dono_id && norm.indexOf('cartao') === -1) return;
      var ok = toks.every(function (t) { return norm.indexOf(t) !== -1; });
      if (ok && toks.length > melhor) { melhor = toks.length; cartaoId = c.id; cartaoToks = toks; }
    });

    var achado = cartaoId ? (cartoes || []).filter(function (c) { return c.id === cartaoId; })[0] : null;
    if (cartaoId) {
      norm.forEach(function (w, i) {
        if (cartaoToks.indexOf(w) !== -1 || w === 'cartao' || w === 'cartoes') marcado[i] = true;
      });
    }
    // "pra amanda" só vale quando o cartão NÃO é de outra pessoa (compra sua no cartão da mãe é sua)
    if (!achado || !achado.dono_id) {
      (pessoas || []).forEach(function (p) {
        if (pessoaId) return;
        var tok = palavras(p.nome)[0];
        if (!tok) return;
        for (var i = 1; i < norm.length; i++) {
          if (norm[i] === tok && (norm[i - 1] === 'pra' || norm[i - 1] === 'para')) {
            pessoaId = p.id;
            marcado[i] = true;
            break;
          }
        }
      });
    }

    // leva junto as palavras de ligação ("no", "da", "pra"...) que ficaram antes
    for (var j = 0; j < norm.length; j++) {
      if (!marcado[j]) continue;
      var k = j - 1;
      while (k >= 0 && LIGACAO[norm[k]] && !marcado[k]) { marcado[k] = true; k--; }
    }

    var resto = orig.filter(function (_, i) { return !marcado[i]; }).join(' ');
    return { texto: resto, cartao_id: cartaoId, pessoa_id: pessoaId };
  }


  // Contas fixas: o que ainda falta lançar no mês (despesas) ou receber (receitas).
  function recorrentesDoMes(recs, lancsRec, mes) {
    var feitos = {};
    (lancsRec || []).forEach(function (l) { if (l.recorrente_id && l.mes_competencia === mes) feitos[l.recorrente_id] = true; });
    var gerar = [];
    var receber = [];
    (recs || []).forEach(function (r) {
      if (r.ativo === false || feitos[r.id]) return;
      if (primeiroDiaDoMes(r.inicio) > mes) return;
      if (r.fim && mes > r.fim) return;
      (r.tipo === 'receita' ? receber : gerar).push(r);
    });
    return { gerar: gerar, receber: receber };
  }

  // Data em que a conta fixa cai no mês (dia 31 em mês curto vira o último dia).
  function dataDaRecorrente(rec, mes) {
    var d = deISO(mes);
    return diaNoMes(d.getFullYear(), d.getMonth(), rec.dia_do_mes);
  }

  var Util = {
    recorrentesDoMes: recorrentesDoMes, dataDaRecorrente: dataDaRecorrente,
    diaNoMes: diaNoMes, dataFatura: dataFatura, faturasDoCartao: faturasDoCartao,
    calcularAcertos: calcularAcertos, extrairCartaoPessoa: extrairCartaoPessoa,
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
