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

  // Estorno = dinheiro que volta para o cartão (receita com cartão): abate da despesa e não conta como renda.
  function ehEstorno(l) { return l.tipo === 'receita' && !!l.cartao_id; }

  function somaCentavos(lista, tipo) {
    var total = 0;
    lista.forEach(function (l) {
      // compras de outras pessoas (pessoa_id preenchido) não são gasto seu
      if (l.pessoa_id) return;
      var c = Math.round(Number(l.valor) * 100);
      if (ehEstorno(l)) { if (tipo === 'despesa') total -= c; return; }
      if (l.tipo === tipo) total += c;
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
      if (l.pessoa_id || (l.tipo !== 'despesa' && !ehEstorno(l))) return;
      var id = l.categoria_id || 'sem';
      porCat[id] = (porCat[id] || 0) + (ehEstorno(l) ? -1 : 1) * Math.round(Number(l.valor) * 100);
    });
    var categorias = Object.keys(porCat).map(function (id) {
      return { categoria_id: id === 'sem' ? null : id, total: porCat[id] / 100 };
    }).filter(function (x) { return x.total > 0; }).sort(function (a, b) { return b.total - a.total; });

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
  // incluiDia = true : compra feita NO dia do fechamento ainda entra na fatura que fecha nesse dia.
  // incluiDia = false: compra feita no dia do fechamento (ou depois) vai para a PRÓXIMA fatura.
  function dataFatura(dataISO, fechamento, vencimento, incluiDia) {
    var d = deISO(dataISO);
    var depois = incluiDia ? d.getDate() > fechamento : d.getDate() >= fechamento;
    var mes = d.getMonth() + (depois ? 1 : 0);
    var fecha = diaNoMes(d.getFullYear(), mes, fechamento);
    var vence = diaNoMes(d.getFullYear(), mes + (vencimento <= fechamento ? 1 : 0), vencimento);
    return { fecha: fecha, vence: vence };
  }


  // Em que mês a compra pesa no seu bolso: compra de cartão seu conta no mês em que a fatura VENCE
  // (é quando o dinheiro sai). Sem cartão, ou em cartão de outra pessoa, vale o mês da compra.
  function competenciaCartao(dataISO, cartao) {
    if (!cartao || cartao.dono_id || !cartao.dia_fechamento || !cartao.dia_vencimento) return primeiroDiaDoMes(dataISO);
    return primeiroDiaDoMes(dataFatura(dataISO, cartao.dia_fechamento, cartao.dia_vencimento, !!cartao.fecha_no_dia).vence);
  }

  /* ---------- extrato de conta (PagBank, "Extrato por Período") ---------- */
  var MESES_EXT = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
  function lerExtratoLinhas(texto) {
    var linhas = String(texto || '').replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); });
    // Texto copiado do PDF costuma trazer o valor sozinho na linha: junta com o título que veio antes.
    var juntas = [];
    linhas.forEach(function (l) {
      if (/^-?R\$\s*[\d.]+,\d{2}$/.test(l)) {
        var k = juntas.length - 1, vistas = 0, q;
        for (q = k; q >= 0 && vistas < 3; q--) {
          if (!juntas[q]) continue;
          vistas++;
          if (/^Saldo/i.test(juntas[q]) && !/R\$/.test(juntas[q])) { juntas[q] = juntas[q] + ' ' + l; juntas.length = q + 1; return; }
        }
        while (k >= 0 && !juntas[k]) k--;
        if (k >= 0 && !/R\$\s*[\d.]+,\d{2}$/.test(juntas[k]) && !/^(\d{1,2} de |Saldo)/i.test(juntas[k])) { juntas[k] = juntas[k] + ' ' + l; juntas.length = k + 1; return; }
        if (k >= 0 && /^Saldo/i.test(juntas[k])) { juntas[k] = juntas[k] + ' ' + l; juntas.length = k + 1; return; }
      }
      juntas.push(l);
    });
    linhas = juntas;
    var itens = [], dia = null, atual = null, saldoAnterior = null;
    function fechar() {
      if (!atual) return;
      var partes = atual.linhas.map(function (l) { return l.replace(/\b\d{2}(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\b/i, '').trim(); }).filter(Boolean);
      var desc = (atual.titulo + ' ' + partes.join(' ')).replace(/\b\d{2}(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\b/gi, '').replace(/\s+/g, ' ').trim();
      itens.push({ data: atual.data, valor: atual.valor, tipo: atual.neg ? 'despesa' : 'receita', descricao: desc.slice(0, 80) });
      atual = null;
    }
    linhas.forEach(function (l) {
      if (!l) return;
      var d = l.match(/^(\d{1,2}) de ([A-Za-zçÇ]+) de (\d{4})/);
      if (d) {
        fechar();
        var m = MESES_EXT[semAcento(d[2]).slice(0, 3).toLowerCase()];
        dia = m ? d[3] + '-' + ('0' + m).slice(-2) + '-' + ('0' + d[1]).slice(-2) : null;
        return;
      }
      var sa = l.match(/^Saldo Anterior\s+(-?)R\$\s*([\d.]+,\d{2})/i);
      if (sa) { fechar(); saldoAnterior = (sa[1] ? -1 : 1) * Math.round(parseFloat(sa[2].replace(/\./g, '').replace(',', '.')) * 100) / 100; return; }
      if (/^Saldo do dia/i.test(l) || /^(Compartilhar|Voltar|Ordenar|Extrato por)/i.test(l)) { fechar(); return; }
      // Rodapé e cabeçalho de página (Inter e outros) não fazem parte de nenhum lançamento.
      if (/^(Fale com a gente|SAC:|Ouvidoria|Solicitado em|Saldo (total|dispon|bloqueado))/i.test(l)) { fechar(); return; }
      // Extrato do Inter: duas colunas ("Valor" e "Saldo por transação"). Vale a primeira.
      var v = l.match(/^(.*?)\s*(-?)R\$\s*([\d.]+,\d{2})\s+-?R\$\s*[\d.]+,\d{2}\s*$/) || l.match(/^(.*?)\s*(-?)R\$\s*([\d.]+,\d{2})\s*$/);
      if (v && dia && v[1].trim()) {
        fechar();
        atual = { data: dia, titulo: v[1].trim(), neg: !!v[2], valor: Math.round(parseFloat(v[3].replace(/\./g, '').replace(',', '.')) * 100) / 100, linhas: [] };
        return;
      }
      if (atual) atual.linhas.push(l);
    });
    fechar();
    return { itens: itens, saldoAnterior: saldoAnterior };
  }

  // Texto colado numa linha só (o app junta tudo): os títulos e os valores continuam na mesma ordem dentro de cada dia.
  var TITULOS_EXT = /(Pagamento Seg Desemprego|Pagamento Pix|Pix Enviado|Pix Recebido|Cred Pix(?: Chave| Qr Cod)?|Deb Pix(?: Chave| Qr Cod)?|Compra Cartao(?: Debito)?|Credito Juros|Correcao Monetaria|Cred Ted|Deb Ted|Cred Doc|Deb Doc|Transferencia|Saque|Tarifa)/gi;
  function lerExtratoCorrido(texto) {
    var t = String(texto || '').replace(/\s+/g, ' ');
    var saldoAnterior = null;
    var sa = t.match(/Saldo Anterior\s*(-?)R\$\s*([\d.]+,\d{2})/i);
    if (sa) saldoAnterior = (sa[1] ? -1 : 1) * Math.round(parseFloat(sa[2].replace(/\./g, '').replace(',', '.')) * 100) / 100;
    var cab = /(\d{1,2}) de ([A-Za-zçÇ]+) de (\d{4}),\s*[A-Za-zçÇ-]+/g, marcas = [], m;
    while ((m = cab.exec(t))) {
      var mes = MESES_EXT[semAcento(m[2]).slice(0, 3).toLowerCase()];
      if (mes) marcas.push({ ini: m.index, fim: m.index + m[0].length, data: m[3] + '-' + ('0' + mes).slice(-2) + '-' + ('0' + m[1]).slice(-2) });
    }
    var itens = [];
    marcas.forEach(function (d, k) {
      var bloco = t.slice(d.fim, k + 1 < marcas.length ? marcas[k + 1].ini : t.length);
      bloco = bloco.replace(/Saldo do dia\s*-?R\$\s*[\d.]+,\d{2}/gi, ' ').replace(/Saldo Anterior.*$/i, ' ').replace(/\b(Compartilhar|Voltar)\b/g, ' ');
      var valores = [], v, rv = /(-?)R\$\s*([\d.]+,\d{2})/g;
      while ((v = rv.exec(bloco))) valores.push({ neg: !!v[1], valor: Math.round(parseFloat(v[2].replace(/\./g, '').replace(',', '.')) * 100) / 100 });
      var limpo = bloco.replace(rv, ' ').replace(/\b\d{2}(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\b/gi, ' ').replace(/\s+/g, ' ');
      var pos = [], tt; TITULOS_EXT.lastIndex = 0;
      while ((tt = TITULOS_EXT.exec(limpo))) pos.push(tt.index);
      valores.forEach(function (x, i) {
        var desc = pos.length === valores.length ? limpo.slice(pos[i], i + 1 < pos.length ? pos[i + 1] : limpo.length) : 'Lançamento do extrato';
        itens.push({ data: d.data, valor: x.valor, tipo: x.neg ? 'despesa' : 'receita', descricao: desc.replace(/\s+/g, ' ').trim().slice(0, 80) });
      });
    });
    return { itens: itens, saldoAnterior: saldoAnterior };
  }
  function lerExtratoPagBank(texto) {
    var r = lerExtratoLinhas(texto);
    if (!r.itens.length) r = lerExtratoCorrido(texto);
    r.itens.forEach(function (i) {
      i.fatura = /realize|pagamento (de )?fatura/i.test(i.descricao) && i.tipo === 'despesa';
      i.rendimento = /^(Credito Juros|Correcao Monetaria)/i.test(i.descricao);
    });
    return r;
  }

  // Faturas ainda não vencidas de um cartão seu (assume que fatura vencida já foi paga).
  function faturasDoCartao(cartao, lancs, hoje, pagos) {
    pagos = pagos || {};
    if (!cartao.dia_fechamento || !cartao.dia_vencimento) return { faturas: [], usado: 0 };
    var mapa = {};
    lancs.forEach(function (l) {
      if (l.cartao_id !== cartao.id || (l.tipo !== 'despesa' && !ehEstorno(l))) return;
      var f = dataFatura(l.data, cartao.dia_fechamento, cartao.dia_vencimento, !!cartao.fecha_no_dia);
      if (f.vence < hoje) return;
      if (!mapa[f.vence]) mapa[f.vence] = { fecha: f.fecha, vence: f.vence, total: 0, deOutros: 0, qtd: 0, itens: [] };
      mapa[f.vence].itens.push(l);
      var c = (ehEstorno(l) ? -1 : 1) * Math.round(Number(l.valor) * 100);
      mapa[f.vence].total += c;
      mapa[f.vence].qtd += 1;
      if (l.pessoa_id) mapa[f.vence].deOutros += c;
    });
    var lista = Object.keys(mapa).sort().map(function (k) {
      var x = mapa[k];
      var paga = x.total > 0 && (pagos[x.vence] || 0) >= x.total;
      x.itens.sort(function (p, q) { return p.data < q.data ? 1 : p.data > q.data ? -1 : 0; });
      return { fecha: x.fecha, vence: x.vence, total: x.total / 100, deOutros: x.deOutros / 100, qtd: x.qtd, fechada: hoje >= x.fecha, paga: paga, itens: x.itens };
    });
    // fatura já paga libera o limite do cartão
    var usado = lista.reduce(function (s, x) { return s + (x.paga ? 0 : Math.round(x.total * 100)); }, 0) / 100;
    return { faturas: lista, usado: usado };
  }

  /* ---------- importar fatura (Inter em CSV, PagBank em texto copiado do PDF) ---------- */

  // "R$ 1.219,45" / "-R$ 13,23" / "39,63" -> número com sinal (ou NaN).
  function valorDaFatura(txt) {
    var t = String(txt == null ? '' : txt);
    var neg = /^\s*-/.test(t) || /-\s*R\$/.test(t);
    var n = lerValor(t.replace(/-/g, ''));
    return isNaN(n) ? NaN : (neg ? -n : n);
  }

  var CIDADES_FINAL = /\s+(RIO DE JANEIR|SAO PAULO|NITEROI|SAO GONCALO|DUQUE DE CAXI|NOVA IGUACU|BELFORD ROXO|CURITIBA|BELO HORIZONT|BRASILIA|GUARULHOS|MOGI DAS CRUZ|OSASCO|BARUERI)\s*(BRA)?$/i;

  // Tira o "lixo" que o banco coloca depois do nome da loja (cidade, país, espaços).
  function limparDescricaoBanco(txt) {
    var t = String(txt == null ? '' : txt).replace(/\s+$/, '').replace(/^\s+/, '');
    if (/\s{2,}/.test(t)) {
      var partes = t.split(/\s{2,}/).filter(function (p) { return p; });
      t = partes[0];
      if (t.length <= 3 && partes.length > 1) t = partes[0] + ' ' + partes[1];
    }
    t = t.replace(/\s+BRA$/i, '').replace(CIDADES_FINAL, '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    // "ZIGPAY" -> "Zigpay"; textos já mistos (ex.: "Whisky blonde") ficam como estão
    if (t === t.toUpperCase()) t = t.toLowerCase().replace(/(^|\s)(\S)/g, function (m, a, b) { return a + b.toUpperCase(); });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function dataBR(txt) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(txt).trim());
    if (!m) return null;
    var iso = m[3] + '-' + m[2] + '-' + m[1];
    return dataValida(iso) ? iso : null;
  }

  // Lê uma linha de CSV com campos entre aspas.
  function linhaCSV(linha) {
    var campos = [];
    var atual = '';
    var aspas = false;
    for (var i = 0; i < linha.length; i++) {
      var ch = linha.charAt(i);
      if (aspas) {
        if (ch === '"' && linha.charAt(i + 1) === '"') { atual += '"'; i++; }
        else if (ch === '"') aspas = false;
        else atual += ch;
      } else if (ch === '"') aspas = true;
      else if (ch === ',' || ch === ';') { campos.push(atual); atual = ''; }
      else atual += ch;
    }
    campos.push(atual);
    return campos;
  }

  function itemFatura(o) {
    return {
      data: o.data, descricao: o.descricao, valor: Math.abs(o.valor),
      parcela_numero: o.parcela_numero || 1, parcelas_total: o.parcelas_total || 1,
      categoriaBanco: o.categoriaBanco || null, final: o.final || null,
      // 'compra' entra; 'credito' (estorno) e 'pagamento' (pagamento da fatura anterior) ficam de fora
      natureza: o.natureza
    };
  }

  function lerFaturaInter(texto) {
    var linhas = String(texto).replace(/^﻿/, '').split(/\r?\n/).filter(function (l) { return l.trim(); });
    var itens = [];
    var ignoradas = 0;
    for (var i = 1; i < linhas.length; i++) {
      var c = linhaCSV(linhas[i]);
      var data = dataBR(c[0]);
      var valor = valorDaFatura(c[4]);
      if (!data || isNaN(valor)) { ignoradas++; continue; }
      var parc = /Parcela\s+(\d+)\s*\/\s*(\d+)/i.exec(c[3] || '');
      var desc = limparDescricaoBanco(c[1]);
      var natureza = 'compra';
      if (/^PAGAMENTO/i.test(String(c[1]).trim())) natureza = 'pagamento';
      else if (valor < 0) natureza = 'credito';
      itens.push(itemFatura({
        data: data, descricao: desc || 'Compra', valor: valor,
        parcela_numero: parc ? Number(parc[1]) : 1, parcelas_total: parc ? Number(parc[2]) : 1,
        categoriaBanco: c[2] || null, natureza: natureza
      }));
    }
    return { formato: 'inter', itens: itens, ignoradas: ignoradas, totalDeclarado: null };
  }

  function lerFaturaPagBank(texto) {
    var linhas = String(texto).split(/\r?\n/);
    var itens = [];
    var final = null;
    var total = 0;
    var temTotal = false;
    var ignoradas = 0;
    linhas.forEach(function (bruta) {
      var l = bruta.trim();
      var cartao = /\d{4}\.[•*·x]{4}\.[•*·x]{4}\.(\d{4})/i.exec(l);
      if (cartao) { final = cartao[1]; return; }
      var tot = /^Total despesas\s*\/\s*débitos\s*R\$\s*([\d.]+,\d{2})/i.exec(l);
      if (tot) { total += lerValor(tot[1]); temTotal = true; return; }
      var m = /^(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+(-?)(?:R\$\s*)?([\d.]+,\d{2})$/.exec(l);
      if (!m) return;
      var data = dataBR(m[1]);
      if (!data) { ignoradas++; return; }
      var desc = m[2];
      var parc = /\s*-\s*Parc\.\s*(\d+)\s*\/\s*(\d+)\s*$/i.exec(desc);
      if (parc) desc = desc.slice(0, parc.index);
      var valor = lerValor(m[4]) * (m[3] === '-' ? -1 : 1);
      var natureza = 'compra';
      if (/^Pagamento/i.test(desc)) natureza = 'pagamento';
      else if (valor < 0) natureza = 'credito';
      itens.push(itemFatura({
        data: data, descricao: limparDescricaoBanco(desc) || 'Compra', valor: valor,
        parcela_numero: parc ? Number(parc[1]) : 1, parcelas_total: parc ? Number(parc[2]) : 1,
        final: final, natureza: natureza
      }));
    });
    return { formato: 'pagbank', itens: itens, ignoradas: ignoradas, totalDeclarado: temTotal ? Math.round(total * 100) / 100 : null };
  }

  // Fatura da Renner (Realize/Santander): texto copiado do PDF.
  // "Parcela de compra lojista MasterCard - Parc.4/4  LOJA  86,12" / "Compra a Vista sem Juros MasterCard  LOJA  63,15"
  function lerFaturaRenner(texto) {
    var linhas = String(texto).split(/\r?\n/);
    var temCabecalho = /Lançamentos detalhados do período/i.test(texto);
    var dentro = !temCabecalho;   // com cabeçalho, só vale o trecho entre "Lançamentos detalhados" e "Próximas Faturas"
    var itens = [];
    var final = null;
    var ignoradas = 0;
    var declarado = /Compras\s*\/\s*D[eé]bitos\s*\(\+\)\s*R\$\s*([\d.]+,\d{2})/i.exec(texto);
    linhas.forEach(function (bruta) {
      var l = bruta.trim();
      if (/Lançamentos detalhados do período/i.test(l)) { dentro = true; return; }
      if (/Compras parceladas\s*-\s*Pr[oó]ximas Faturas/i.test(l)) { dentro = false; return; }
      var cartao = /\d{4}\.[•*·x]{4}\.[•*·x]{4}\.(\d{4})/i.exec(l);
      if (cartao) { final = cartao[1]; return; }
      var m = /^(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+(-?)(?:R\$\s*)?([\d.]+,\d{2})$/.exec(l);
      if (!m) return;
      var conhecida = /^(Parcela de compra|Compra a Vista|Pagamento|ANUIDADE|Cr[eé]dito|Estorno)/i.test(m[2]);
      if (!dentro || (!temCabecalho && !conhecida)) return;
      var data = dataBR(m[1]);
      if (!data) { ignoradas++; return; }
      var desc = m[2];
      var parc = null;
      var natureza = 'compra';
      var valor = lerValor(m[4]) * (m[3] === '-' ? -1 : 1);
      var p = /^Parcela de compra[^-]*-\s*Parc\.\s*(\d+)\s*\/\s*(\d+)\s+(.*)$/i.exec(desc);
      if (p) { parc = [Number(p[1]), Number(p[2])]; desc = p[3]; }
      else if (/^Compra a Vista/i.test(desc)) desc = desc.replace(/^Compra a Vista sem Juros\s*\w*\s*/i, '');
      else if (/^ANUIDADE/i.test(desc)) {
        // a anuidade é lançada no dia seguinte ao fechamento; ela pertence à fatura que está sendo importada
        var a = /Parc\.\s*(\d+)\s*\/\s*(\d+)/i.exec(desc);
        desc = 'Anuidade' + (a ? ' (' + a[1] + '/' + a[2] + ')' : '');
        data = somarDias(data, -1);
      } else if (/^Pagamento/i.test(desc)) natureza = 'pagamento';
      else if (valor < 0) natureza = 'credito';
      itens.push(itemFatura({
        data: data, descricao: limparDescricaoBanco(desc) || 'Compra', valor: valor,
        parcela_numero: parc ? parc[0] : 1, parcelas_total: parc ? parc[1] : 1,
        final: final, natureza: natureza
      }));
    });
    return { formato: 'renner', itens: itens, ignoradas: ignoradas, totalDeclarado: declarado ? lerValor(declarado[1]) : null };
  }

  // Fatura da Renner copiada do site (fatura aberta): cada lançamento vem em blocos de linhas (data, tipo, descrição, valor).
  function lerFaturaRennerSite(texto, hoje) {
    hoje = hoje || hojeISO();
    var linhas = String(texto).replace(/\r/g, '').split('\n').map(function (l) { return l.trim(); });
    var ini = -1;
    linhas.forEach(function (l, i) { if (ini < 0 && /^transa[cç][oõ]es de/i.test(l)) ini = i; });
    var decl = /total parcial da fatura\s*R\$\s*([\d.]+,\d{2})/i.exec(String(texto).replace(/\s+/g, ' '));
    var blocos = [], atual = null;
    for (var i = Math.max(ini, 0); i < linhas.length; i++) {
      var l = linhas[i];
      if (/^(Home|Cartão Renner|Telefones úteis)$/i.test(l)) break;
      if (/^\d{2}\/\d{2}$/.test(l)) { atual = { data: l, resto: [] }; blocos.push(atual); continue; }
      if (atual && l) atual.resto.push(l);
    }
    var TIPO = /^(Compra a Vista|A vista sem juros|Parcela de compra|Parcelado lojista|Pagamento|ANUIDADE|Cr[eé]dito|Estorno)/i;
    var cand = [];
    blocos.forEach(function (b) {
      var tipo = null, desc = [], valor = null;
      b.resto.forEach(function (l) {
        var v = /^(-?)R\$\s*(-?)([\d.]+,\d{2})$/.exec(l);
        if (v) { valor = lerValor(v[3]) * ((v[1] || v[2]) ? -1 : 1); return; }
        if (!tipo && TIPO.test(l)) { tipo = l; return; }
        desc.push(l);
      });
      if (valor === null) return;
      cand.push({ data: b.data, tipo: tipo, desc: desc.join(' '), valor: valor });
    });
    var iso = function (dm) {
      var p = dm.split('/'), a = Number(hoje.slice(0, 4)), x = a + '-' + p[1] + '-' + p[0];
      return x > hoje ? (a - 1) + '-' + p[1] + '-' + p[0] : x;
    };
    var itens = [], vistos = {}, ignoradas = 0;
    cand.forEach(function (c) {
      if (!c.desc && !/^Pagamento/i.test(c.tipo || '')) return;                // linha solta, repetida de outra
      if (!c.tipo) { ignoradas++; return; }                                      // compra aprovada, ainda fora da fatura: entra quando virar lançamento
      var chave = c.data + '|' + c.valor + '|' + semAcento(c.desc).slice(0, 12) + '|' + (c.tipo || '');
      if (vistos[chave]) return;
      vistos[chave] = true;
      var natureza = 'compra', parc = null, desc = c.desc;
      var pm = /Parc\.?\s*(\d+)\s*\/\s*(\d+)/i.exec(c.tipo || '');
      if (pm) parc = [Number(pm[1]), Number(pm[2])];
      // parcela que só cairia em fatura futura: é o resumo do parcelamento, não um lançamento desta fatura
      if (parc && parc[0] > 1 && somarMeses(iso(c.data), parc[0] - 1) > somarDias(hoje, 31)) { ignoradas++; return; }
      if (/^Pagamento/i.test(c.tipo || '')) { natureza = 'pagamento'; desc = c.tipo; }
      else if (c.valor < 0) natureza = 'credito';
      itens.push(itemFatura({
        data: iso(c.data), descricao: limparDescricaoBanco(desc) || 'Compra', valor: c.valor,
        parcela_numero: parc ? parc[0] : 1, parcelas_total: parc ? parc[1] : 1, final: null, natureza: natureza
      }));
    });
    return { formato: 'renner', itens: itens, ignoradas: ignoradas, totalDeclarado: decl ? lerValor(decl[1]) : null };
  }

  /* ---------- faturas do Itaú e do Nubank (texto do PDF) ---------- */
  var MESES_NU = { JAN: 1, FEV: 2, MAR: 3, ABR: 4, MAI: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, OUT: 10, NOV: 11, DEZ: 12 };
  function anoDaCompra(mes, mesVenc, anoVenc) { return mes > mesVenc ? anoVenc - 1 : anoVenc; }
  function doisDig(n) { return ('0' + n).slice(-2); }

  function lerFaturaItau(texto) {
    var t = String(texto);
    var linhas = t.replace(/\r/g, '').split('\n');
    var venc = /Vencimento:\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(t) || /vencimento em:\s*(\d{2})\/(\d{2})\/(\d{4})/i.exec(t.replace(/\s+/g, ' '));
    var mesV = venc ? Number(venc[2]) : new Date().getMonth() + 1, anoV = venc ? Number(venc[3]) : new Date().getFullYear();
    var fc = /Cart[aã]o\s+\d{4}\.[X*•]{4}\.[X*•]{4}\.(\d{4})/i.exec(t);
    var decl = /Total dos lan[cç]amentos atuais\s+([\d.]+,\d{2})/i.exec(t);
    var dentro = false, itens = [];
    linhas.forEach(function (bruta) {
      var l = bruta.trim();
      if (/Lan[cç]amentos:\s*compras e saques/i.test(l)) { dentro = true; return; }
      if (/^Lan[cç]amentos no cart[aã]o|Total dos lan[cç]amentos atuais|Compras parceladas\s*-\s*pr[oó]ximas faturas/i.test(l)) { dentro = false; return; }
      if (!dentro) return;
      var m = /^(\d{2})\/(\d{2})\s+(.+?)\s+(-?)([\d.]+,\d{2})(?:\s{2,}\S.*)?$/.exec(l);
      if (!m) return;
      var desc = m[3], parc = /\s(\d{2})\/(\d{2})$/.exec(desc), p = null;
      if (parc && Number(parc[2]) > 1 && Number(parc[1]) <= Number(parc[2])) { p = [Number(parc[1]), Number(parc[2])]; desc = desc.slice(0, parc.index); }
      var mes = Number(m[2]);
      var data = anoDaCompra(mes, mesV, anoV) + '-' + m[2] + '-' + m[1];
      if (!dataValida(data)) return;
      itens.push(itemFatura({
        data: data, descricao: limparDescricaoBanco(desc) || 'Compra', valor: lerValor(m[5]) * (m[4] ? -1 : 1),
        parcela_numero: p ? p[0] : 1, parcelas_total: p ? p[1] : 1, final: fc ? fc[1] : null, natureza: m[4] ? 'credito' : 'compra'
      }));
    });
    return { formato: 'itau', itens: itens, ignoradas: 0, totalDeclarado: decl ? lerValor(decl[1]) : null };
  }

  function lerFaturaNubank(texto) {
    var t = String(texto);
    var linhas = t.replace(/\r/g, '').split('\n');
    var venc = /FATURA\s+(\d{1,2})\s+([A-ZÇ]{3})\s+(\d{4})/.exec(t);
    var mesV = venc ? MESES_NU[venc[2]] : new Date().getMonth() + 1, anoV = venc ? Number(venc[3]) : new Date().getFullYear();
    var cab = /\n\s*[^\n]*?\s+R\$\s*([\d.]+,\d{2})\s*\n\s*\d{2}\s+[A-ZÇ]{3}\s+[•·*]{2,}/.exec(t);
    var itens = [], ignoradas = 0, taxas = 0;
    var dentro = false;
    linhas.forEach(function (bruta) {
      var l = bruta.trim();
      if (/^TRANSA[CÇ][OÕ]ES\s+DE\s+\d{2}/i.test(l)) { dentro = true; return; }
      if (!dentro) return;
      var m = /^(\d{2})\s+([A-ZÇ]{3})\s+(?:[•·*]{2,}\s*(\d{4})\s+)?(.+?)\s+([-−]?)R\$\s*([\d.]+,\d{2})$/.exec(l);
      if (!m || !MESES_NU[m[2]]) return;
      var desc = m[4], neg = !!m[5], valor = lerValor(m[6]);
      if (/^Pagamento em/i.test(desc)) { itens.push(itemFatura({ data: anoDaCompra(MESES_NU[m[2]], mesV, anoV) + '-' + doisDig(MESES_NU[m[2]]) + '-' + m[1], descricao: desc, valor: valor, natureza: 'pagamento' })); return; }
      if (/^(Cr[eé]dito de atraso|Saldo em atraso|Juros de d[ií]vida encerrada|Encerramento de d[ií]vida)/i.test(desc)) { ignoradas++; return; }
      var data = anoDaCompra(MESES_NU[m[2]], mesV, anoV) + '-' + doisDig(MESES_NU[m[2]]) + '-' + m[1];
      var p = null, pm = /\s-\s*Parcela\s+(\d+)\/(\d+)$/i.exec(desc);
      if (pm) { p = [Number(pm[1]), Number(pm[2])]; desc = desc.slice(0, pm.index); data = somarMeses(data, -(p[0] - 1)); }
      if (/^(IOF|Multa|Juros)/i.test(desc) && !m[3]) taxas += valor;
      itens.push(itemFatura({
        data: data, descricao: limparDescricaoBanco(desc) || 'Compra', valor: valor * (neg ? -1 : 1),
        parcela_numero: p ? p[0] : 1, parcelas_total: p ? p[1] : 1, final: m[3] || null, natureza: neg ? 'credito' : 'compra'
      }));
    });
    return { formato: 'nubank', itens: itens, ignoradas: ignoradas, totalDeclarado: cab ? Math.round((lerValor(cab[1]) + taxas) * 100) / 100 : null };
  }

  /* ---------- formato desconhecido: tenta OFX, CSV com cabeçalho e linhas "data descrição valor" ---------- */
  function lerFaturaGenerica(texto, hoje) {
    hoje = hoje || hojeISO();
    var t = String(texto), itens = [];
    var ano = function (dm, mes) { var a = Number(hoje.slice(0, 4)), x = a + '-' + mes + '-' + dm; return x > hoje ? (a - 1) + '-' + mes + '-' + dm : x; };
    function num(x) { x = String(x).replace(/[R$\s]/g, ''); var neg = /^-|^\(|-$/.test(x); x = x.replace(/[-()]/g, ''); if (/,\d{1,2}$/.test(x)) x = x.replace(/\./g, '').replace(',', '.'); return (neg ? -1 : 1) * parseFloat(x); }
    function parcDe(desc) {
      var m = /\b(?:parc(?:ela)?\.?\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\s*$/i.exec(desc);
      if (m && Number(m[2]) > 1 && Number(m[1]) <= Number(m[2])) return { n: Number(m[1]), t: Number(m[2]), desc: desc.slice(0, m.index).trim() };
      return null;
    }
    function add(data, desc, valor) {
      if (!dataValida(data) || !(Math.abs(valor) > 0) || isNaN(valor)) return;
      var pc = parcDe(desc), n = 1, tt = 1;
      if (pc) { n = pc.n; tt = pc.t; desc = pc.desc || desc; }
      if (/pagamento (de )?fatura|pagamento recebido|pagto fatura|pgto fatura/i.test(desc)) { itens.push(itemFatura({ data: data, descricao: desc, valor: valor, natureza: 'pagamento' })); return; }
      itens.push(itemFatura({ data: data, descricao: limparDescricaoBanco(desc) || 'Compra', valor: valor, parcela_numero: n, parcelas_total: tt,
        natureza: valor < 0 && !/^-?\d/.test('') ? 'compra' : 'compra' }));
    }
    var ofx = /<STMTTRN>/i.test(t);
    if (ofx) {
      var blocos = t.split(/<STMTTRN>/i).slice(1);
      blocos.forEach(function (b) {
        var d = /<DTPOSTED>\s*(\d{4})(\d{2})(\d{2})/i.exec(b), v = /<TRNAMT>\s*([-+]?[\d.,]+)/i.exec(b);
        var m = /<MEMO>\s*([^<\r\n]+)/i.exec(b) || /<NAME>\s*([^<\r\n]+)/i.exec(b);
        if (!d || !v) return;
        var valor = parseFloat(v[1].replace(',', '.'));
        var data = d[1] + '-' + d[2] + '-' + d[3];
        var desc = (m ? m[1] : 'Lançamento').trim();
        if (valor > 0) { itens.push(itemFatura({ data: data, descricao: limparDescricaoBanco(desc), valor: valor, natureza: /pagamento|pgto|pagto/i.test(desc) ? 'pagamento' : 'credito' })); return; }
        var pc = parcDe(desc);
        itens.push(itemFatura({ data: data, descricao: limparDescricaoBanco(pc ? pc.desc : desc) || 'Compra', valor: valor, parcela_numero: pc ? pc.n : 1, parcelas_total: pc ? pc.t : 1, natureza: 'compra' }));
      });
      return itens.length ? { formato: 'generico', itens: itens, ignoradas: 0, totalDeclarado: null } : null;
    }
    var linhas = t.replace(/\r/g, '').split('\n');
    var sep = /;/.test(linhas[0]) ? ';' : (/\t/.test(linhas[0]) ? '\t' : ',');
    var cab = linhas[0].split(sep).map(function (c) { return semAcento(c.replace(/"/g, '')).toLowerCase().trim(); });
    var iData = cab.findIndex(function (c) { return /^data/.test(c); });
    var iDesc = cab.findIndex(function (c) { return /descri|historico|estabelec|lancamento|detalhe/.test(c); });
    var iVal = cab.findIndex(function (c) { return /^valor|montante/.test(c); });
    if (iData >= 0 && iDesc >= 0 && iVal >= 0) {
      for (var i = 1; i < linhas.length; i++) {
        var c = linhas[i].split(sep).map(function (x) { return x.replace(/^"|"$/g, '').trim(); });
        var d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(c[iData] || '') ;
        var data = d ? d[3] + '-' + d[2] + '-' + d[1] : (/^\d{4}-\d{2}-\d{2}$/.test(c[iData] || '') ? c[iData] : null);
        if (!data) continue;
        var valor = num(c[iVal] || '');
        if (valor < 0 && sep !== ';' && false) valor = -valor;
        add(data, c[iDesc] || '', Math.abs(valor));
      }
      return itens.length ? { formato: 'generico', itens: itens, ignoradas: 0, totalDeclarado: null } : null;
    }
    var venc = /(?:vencimento|vence)[^\d]{0,20}(\d{2})\/(\d{2})\/(\d{4})/i.exec(t);
    linhas.forEach(function (l) {
      l = l.trim();
      var m = /^(\d{2})[\/ ](\d{2}|[A-Za-z]{3})(?:[\/ ](\d{2,4}))?\s+(.+?)\s+(-?)R?\$?\s*(-?)([\d.]+,\d{2})(?:\s{2,}\S.*)?$/.exec(l);
      if (!m) return;
      var mes = m[2];
      if (/^[A-Za-z]{3}$/.test(mes)) { var mm = MESES_NU[mes.toUpperCase()]; if (!mm) return; mes = ('0' + mm).slice(-2); }
      var a = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : null;
      var data = a ? a + '-' + mes + '-' + m[1] : ano(m[1], mes);
      if (!a && venc && Number(mes) > Number(venc[2])) data = (Number(venc[3]) - 1) + '-' + mes + '-' + m[1];
      var neg = !!(m[5] || m[6]);
      var v = lerValor(m[7]);
      if (neg) itens.push(itemFatura({ data: data, descricao: limparDescricaoBanco(m[4]), valor: v, natureza: /pagamento|pgto|pagto/i.test(m[4]) ? 'pagamento' : 'credito' }));
      else add(data, m[4], v);
    });
    return itens.length >= 2 ? { formato: 'generico', itens: itens, ignoradas: 0, totalDeclarado: null } : null;
  }

  // Descobre se o texto é um CSV do Inter ou o texto copiado de uma fatura do PagBank.
  function lerFatura(texto) {
    var t = String(texto == null ? '' : texto).replace(/^﻿/, '');
    var primeira = (t.split(/\r?\n/).filter(function (l) { return l.trim(); })[0] || '');
    var r = null;
    if (/"?Data"?\s*[,;]\s*"?Lan[cç]amento/i.test(primeira)) r = lerFaturaInter(t);
    else if (/TRANSA[CÇ][OÕ]ES\s+DE\s+\d{2}\s+[A-Z]{3}/.test(t) && /Nu Pagamentos|FATURA\s+\d{1,2}\s+[A-Z]{3}\s+\d{4}/.test(t)) r = lerFaturaNubank(t);
    else if (/Lan[cç]amentos:\s*compras e saques/i.test(t)) r = lerFaturaItau(t);
    else if (/total parcial da fatura|fatura aberta/i.test(t) && /^\d{2}\/\d{2}$/m.test(t)) r = lerFaturaRennerSite(t);
    else if (/Lançamentos detalhados do período|Realize Sociedade|Compras parceladas\s*-\s*Pr[oó]ximas Faturas/i.test(t)) r = lerFaturaRenner(t);
    else r = lerFaturaPagBank(t);
    if (!r || !r.itens.length) r = lerFaturaGenerica(t);
    return r && r.itens.length ? r : null;
  }

  var CATEGORIA_DO_BANCO = {
    SUPERMERCADO: 'Alimentação', RESTAURANTES: 'Alimentação', DROGARIA: 'Saúde', VESTUARIO: 'Compras',
    COMPRAS: 'Compras', TRANSPORTE: 'Transporte', SERVICOS: 'Assinaturas', PETSHOP: 'Outros'
  };

  // Chave para reconhecer uma compra que já foi lançada (evita duplicar ao importar de novo).
  function chaveCompra(cartaoId, item) {
    var base = cartaoId + '|' + semAcento(item.descricao).replace(/\s+/g, ' ').trim() + '|' + Math.round(item.valor * 100);
    return item.parcelas_total > 1
      ? base + '|p' + item.parcela_numero + '/' + item.parcelas_total
      : base + '|' + item.data;
  }

  // Data de cada parcela: a compra original + (n-1) meses.
  function dataDaParcela(dataOriginal, numero) { return somarMeses(dataOriginal, numero - 1); }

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
      // Estorno de compra de outra pessoa (receita no cartão com pessoa): reduz o que ela te deve.
      var estorno = l.tipo === 'receita' && !!l.cartao_id && !!l.pessoa_id;
      if (l.tipo !== 'despesa' && !estorno) return;
      var c = l.cartao_id ? cartao[l.cartao_id] : null;
      var pid = null;
      var sinal = 0;
      if (l.pessoa_id && (!c || !c.dono_id)) { pid = l.pessoa_id; sinal = estorno ? -1 : 1; }
      else if (!estorno && !l.pessoa_id && c && c.dono_id) { pid = c.dono_id; sinal = -1; }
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
  function recorrentesDoMes(recs, lancsRec, mes, lancsMes) {
    var feitos = {};
    // Receita que já entrou pelo extrato (mesmo valor, no mês) conta como recebida.
    var entrou = {};
    (lancsMes || []).forEach(function (l) {
      if (l.tipo === 'receita' && !l.cartao_id && l.mes_competencia === mes) entrou[Math.round(Number(l.valor) * 100)] = true;
    });
    (lancsRec || []).forEach(function (l) { if (l.recorrente_id && l.mes_competencia === mes) feitos[l.recorrente_id] = true; });
    var gerar = [];
    var receber = [];
    (recs || []).forEach(function (r) {
      if (r.ativo === false || feitos[r.id]) return;
      if (r.tipo === 'receita' && entrou[Math.round(Number(r.valor) * 100)]) return;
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


  // Divide um valor entre você e outra pessoa (pct = parte DELA, em %). Tudo em centavos, sem sobrar nem faltar.
  function partirValor(valor, pct) {
    var c = Math.round(Number(valor) * 100);
    var p = Math.min(100, Math.max(0, Number(pct)));
    var dela = Math.round(c * p / 100);
    return { meu: (c - dela) / 100, dela: dela / 100 };
  }


  // Divide entre várias pessoas: pcts = [{id, pct}]. O que sobrar da soma das porcentagens fica com você.
  function partirVarios(valor, pcts) {
    var c = Math.round(Number(valor) * 100), usado = 0;
    var partes = pcts.map(function (x) {
      var v = Math.round(c * Math.min(100, Math.max(0, Number(x.pct))) / 100);
      usado += v;
      return { id: x.id, valor: v / 100 };
    });
    return { meu: (c - usado) / 100, partes: partes };
  }

  // Parcelas em que a primeira tem valor próprio e o resto é dividido igualmente.
  function dividirParcelasComPrimeira(total, n, primeira) {
    if (!(n > 1) || !(primeira > 0) || primeira >= total) return dividirParcelas(total, n);
    var resto = Math.round(total * 100) - Math.round(primeira * 100);
    return [Math.round(primeira * 100) / 100].concat(dividirParcelas(resto / 100, n - 1));
  }

  // Previsão dos próximos meses: o que já está lançado (parcelas, contas fixas...) mais as contas fixas que ainda
  // vão ser lançadas. semSalario = ignora as receitas que vêm de contas fixas (para ver "e se o salário parar?").
  function previsaoMeses(recs, lancs, mesInicio, n, semSalario) {
    var saida = [];
    var comRec = (lancs || []).filter(function (l) { return l.recorrente_id; });
    for (var i = 0; i < n; i++) {
      var mes = somarMeses(mesInicio, i);
      var rec = 0;
      var des = 0;
      var parcelas = 0;
      (lancs || []).forEach(function (l) {
        if (l.mes_competencia !== mes || l.pessoa_id) return;
        var c = Math.round(Number(l.valor) * 100);
        if (ehEstorno(l)) des -= c;
        else if (l.tipo === 'receita') { if (!(semSalario && l.recorrente_id)) rec += c; }
        else { des += c; if (l.parcelas_total > 1) parcelas += c; }
      });
      var pend = recorrentesDoMes(recs, comRec, mes);
      var fixas = 0;
      pend.gerar.forEach(function (r) { var c = Math.round(Number(r.valor) * 100); des += c; fixas += c; });
      if (!semSalario) pend.receber.forEach(function (r) { rec += Math.round(Number(r.valor) * 100); });
      saida.push({ mes: mes, receitas: rec / 100, despesas: des / 100, parcelas: parcelas / 100, fixasAindaNaoLancadas: fixas / 100, sobra: (rec - des) / 100 });
    }
    return saida;
  }

  // Receitas e despesas (suas) de cada mês, para o gráfico de evolução.
  function serieMensal(lancs, mesFinal, n) {
    var saida = [];
    for (var i = n - 1; i >= 0; i--) {
      var mes = somarMeses(mesFinal, -i);
      var rec = 0;
      var des = 0;
      (lancs || []).forEach(function (l) {
        if (l.mes_competencia !== mes || l.pessoa_id) return;
        var c = Math.round(Number(l.valor) * 100);
        if (ehEstorno(l)) des -= c;
        else if (l.tipo === 'receita') rec += c; else des += c;
      });
      saida.push({ mes: mes, receitas: rec / 100, despesas: des / 100 });
    }
    return saida;
  }

  // Saldo de uma conta em centavos: saldo informado + receitas - despesas lançadas nela desde a data do saldo.
  // Compras no cartão de crédito não entram (o dinheiro só sai quando a fatura é paga) e datas futuras ainda não valem.
  function saldoConta(conta, lancs, hoje, extras) {
    var total = Math.round(Number(conta.saldo_inicial || 0) * 100);
    var desde = conta.saldo_em || '0000-00-00';
    (lancs || []).forEach(function (l) {
      if (l.conta_id !== conta.id || l.cartao_id) return;
      if (l.data < desde || l.data > hoje) return;
      var c = Math.round(Number(l.valor) * 100);
      total += l.tipo === 'receita' ? c : -c;
    });
    extras = extras || {};
    (extras.movs || []).forEach(function (m) {
      if (m.data < desde || m.data > hoje) return;
      var c = Math.round(Number(m.valor) * 100);
      if (m.conta_id === conta.id) total -= c;                                        // transferência enviada ou fatura paga
      if (m.tipo === 'transferencia' && m.conta_destino_id === conta.id) total += c;  // transferência recebida
    });
    (extras.acertos || []).forEach(function (a) {
      if (a.conta_id !== conta.id || a.data < desde || a.data > hoje) return;
      var c = Math.round(Number(a.valor) * 100);
      total += (a.tipo === 'emprestimo_recebido' || a.tipo === 'pagamento_recebido') ? c : -c;
    });
    return total;
  }

  var Util = {
    saldoConta: saldoConta,
    competenciaCartao: competenciaCartao,
    ehEstorno: ehEstorno,
    previsaoMeses: previsaoMeses, serieMensal: serieMensal,
    partirValor: partirValor, partirVarios: partirVarios, dividirParcelasComPrimeira: dividirParcelasComPrimeira,
    valorDaFatura: valorDaFatura, limparDescricaoBanco: limparDescricaoBanco, lerFaturaInter: lerFaturaInter, lerFaturaRenner: lerFaturaRenner, lerFaturaGenerica: lerFaturaGenerica, lerFaturaItau: lerFaturaItau, lerFaturaNubank: lerFaturaNubank, lerFaturaRennerSite: lerFaturaRennerSite, lerExtratoPagBank: lerExtratoPagBank,
    lerFaturaPagBank: lerFaturaPagBank, lerFatura: lerFatura, CATEGORIA_DO_BANCO: CATEGORIA_DO_BANCO,
    chaveCompra: chaveCompra, dataDaParcela: dataDaParcela,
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
