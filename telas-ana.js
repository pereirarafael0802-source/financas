/*
 * TELAS-ANA.JS - Análises: previsão dos próximos meses e gráficos de gastos.
 */
window.TelasAna = function (ctx) {
  'use strict';

  var U = ctx.U;
  var B = ctx.B;
  var estado = ctx.estado;
  var esc = U.esc;
  var ATRAS = 5;
  var ADIANTE = 6;

  function brl(v) { return esc(U.formatarBRL(v)); }
  function mesReal() { return U.primeiroDiaDoMes(U.hojeISO()); }
  function ana() { return estado.ana; }

  async function abrir() {
    var hoje = mesReal();
    estado.ana = { tab: 'previsao', carregando: true, erro: '', lancs: [], semSalario: false, mesSel: hoje };
    estado.aba = 'analises';
    ctx.desenharTela();
    try {
      var meses = [];
      for (var i = -ATRAS; i < ADIANTE; i++) meses.push(U.somarMeses(hoje, i));
      ana().lancs = await B.lancamentos(meses);
    } catch (e) {
      ana().erro = ctx.mensagemErro(e);
    }
    ana().carregando = false;
    if (estado.aba === 'analises') ctx.desenharTela();
  }

  function cabecalho() {
    return '<header class="topo"><div><div class="suave pequeno">Para onde vai o dinheiro</div><h1 class="titulo-mes">Análises</h1></div>' +
      '<div class="topo-botoes"><button type="button" class="redondo" data-acao="aba" data-aba="inicio" aria-label="Voltar ao início">' + ctx.ICO.esq + '</button></div></header>' +
      '<div class="segmento" role="group" aria-label="Tipo de análise">' +
      '<button type="button" class="seg" data-acao="ana-tab" data-tab="previsao" aria-pressed="' + (ana().tab === 'previsao') + '">Previsão</button>' +
      '<button type="button" class="seg" data-acao="ana-tab" data-tab="gastos" aria-pressed="' + (ana().tab === 'gastos') + '">Gastos</button></div>';
  }

  /* ---------- previsão ---------- */

  function telaPrevisao() {
    var a = ana();
    var lista = U.previsaoMeses(estado.recs, a.lancs, mesReal(), ADIANTE, a.semSalario);
    var maior = lista.reduce(function (m, x) { return Math.max(m, x.receitas, x.despesas); }, 0) || 1;
    var html = '<div class="chips margem-baixo"><button type="button" class="chip" data-acao="ana-sem-salario" aria-pressed="' + a.semSalario + '">E se o salário parar?</button></div>';
    if (a.semSalario) html += '<div class="nota">Mostrando só o que já está assumido (contas fixas, parcelas e compras já lançadas), sem o salário.</div>';
    html += lista.map(function (m) {
      var neg = m.sobra < 0;
      return '<section class="cartao pilha"><div class="linha-sp"><h2 class="sub">' + esc(U.nomeDoMes(m.mes)) + '</h2>' +
        '<strong class="' + (neg ? 'aviso-cor' : 'positivo') + '">' + (neg ? 'Faltam ' : 'Sobram ') + brl(Math.abs(m.sobra)) + '</strong></div>' +
        '<div><div class="linha-sp pequeno"><span class="suave">Receitas</span><span>' + brl(m.receitas) + '</span></div>' +
        '<div class="trilha" aria-hidden="true"><div class="barra" style="width:' + Math.round(m.receitas / maior * 100) + '%"></div></div></div>' +
        '<div><div class="linha-sp pequeno"><span class="suave">Despesas já assumidas</span><span>' + brl(m.despesas) + '</span></div>' +
        '<div class="trilha" aria-hidden="true"><div class="barra estourou" style="width:' + Math.round(m.despesas / maior * 100) + '%"></div></div></div>' +
        (m.parcelas > 0 ? '<div class="suave mini">Inclui ' + brl(m.parcelas) + ' em parcelas já feitas</div>' : '') +
        '</section>';
    }).join('');
    html += '<p class="suave mini centro">Previsão considera o que você já lançou (parcelas, contas fixas) e o salário previsto. Compras do dia a dia ainda não feitas não entram.</p>';
    return html;
  }

  /* ---------- gastos ---------- */

  function telaGastos() {
    var a = ana();
    var serie = U.serieMensal(a.lancs, mesReal(), ATRAS + 1);
    var maior = serie.reduce(function (m, x) { return Math.max(m, x.receitas, x.despesas); }, 0) || 1;
    var html = '<section class="cartao pilha"><h2 class="sub">Últimos 6 meses</h2>' +
      '<div class="legenda pequeno"><span class="leg leg-rec">Receitas</span><span class="leg leg-des">Despesas</span></div>' +
      serie.map(function (m) {
        return '<div class="par"><div class="par-mes pequeno">' + esc(U.soNomeDoMes(m.mes).slice(0, 3)) + '</div><div class="par-barras">' +
          '<div class="trilha" aria-hidden="true"><div class="barra" style="width:' + Math.round(m.receitas / maior * 100) + '%"></div></div>' +
          '<div class="trilha" aria-hidden="true"><div class="barra estourou" style="width:' + Math.round(m.despesas / maior * 100) + '%"></div></div></div>' +
          '<div class="par-valores mini"><span class="positivo">' + brl(m.receitas) + '</span><span class="negativo">' + brl(m.despesas) + '</span></div></div>';
      }).join('') + '</section>';

    var minimo = U.somarMeses(mesReal(), -ATRAS);
    var mes = a.mesSel;
    var doMes = a.lancs.filter(function (l) { return l.mes_competencia === mes; });
    var r = U.resumo(doMes, []);
    html += '<section class="cartao pilha"><div class="linha-sp"><h2 class="sub">Por categoria</h2><div class="topo-botoes">' +
      '<button type="button" class="redondo" data-acao="ana-mes" data-delta="-1" aria-label="Mês anterior"' + (mes <= minimo ? ' disabled' : '') + '>' + ctx.ICO.esq + '</button>' +
      '<button type="button" class="redondo" data-acao="ana-mes" data-delta="1" aria-label="Próximo mês"' + (mes >= mesReal() ? ' disabled' : '') + '>' + ctx.ICO.dir + '</button></div></div>' +
      '<div class="suave pequeno">' + esc(U.nomeDoMes(mes)) + ' · Total ' + brl(r.despesas) + '</div>';
    if (!r.porCategoria.length) html += '<p class="suave">Nenhuma despesa neste mês.</p>';
    r.porCategoria.forEach(function (c) {
      var cat = estado.cats.filter(function (x) { return x.id === c.categoria_id; })[0];
      var pct = r.despesas > 0 ? Math.round(c.total / r.despesas * 100) : 0;
      html += '<div><div class="linha-sp pequeno"><span>' + esc(cat ? cat.nome : 'Sem categoria') + '</span><span>' + brl(c.total) + ' <span class="suave">(' + pct + '%)</span></span></div>' +
        '<div class="trilha" aria-hidden="true"><div class="barra" style="width:' + pct + '%"></div></div></div>';
    });
    return html + '</section>';
  }

  function tela() {
    var a = ana();
    if (!a) return '';
    var html = cabecalho();
    if (a.carregando) return html + '<p class="suave centro">Carregando…</p>';
    if (a.erro) return html + '<p class="erro" role="alert">' + esc(a.erro) + '</p>';
    return html + (a.tab === 'previsao' ? telaPrevisao() : telaGastos());
  }

  function acao(nome, alvo) {
    if (nome === 'abrir-analises') { abrir(); return true; }
    if (!ana()) return false;
    if (nome === 'ana-tab') { ana().tab = alvo.getAttribute('data-tab'); ctx.desenharTela(); return true; }
    if (nome === 'ana-sem-salario') { ana().semSalario = !ana().semSalario; ctx.desenharTela(); return true; }
    if (nome === 'ana-mes') {
      var novo = U.somarMeses(ana().mesSel, Number(alvo.getAttribute('data-delta')));
      if (novo >= U.somarMeses(mesReal(), -ATRAS) && novo <= mesReal()) { ana().mesSel = novo; ctx.desenharTela(); }
      return true;
    }
    return false;
  }

  return { tela: tela, acao: acao };
};
