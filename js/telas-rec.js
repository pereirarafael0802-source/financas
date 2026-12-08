/*
 * TELAS-REC.JS - contas fixas (aluguel, internet, salário...) e o lançamento automático delas.
 */
window.TelasRec = function (ctx) {
  'use strict';

  var U = ctx.U;
  var B = ctx.B;
  var estado = ctx.estado;
  var $ = ctx.$;
  var esc = U.esc;
  var gerando = false;

  function brl(v) { return esc(U.formatarBRL(v)); }
  function mesReal() { return U.primeiroDiaDoMes(U.hojeISO()); }
  function catNome(id) {
    var c = estado.cats.filter(function (x) { return x.id === id; })[0];
    return c ? c.nome : 'Sem categoria';
  }
  function linhaDe(rec, mes, data) {
    return {
      tipo: rec.tipo, descricao: rec.descricao, valor: rec.valor, data: data,
      mes_competencia: U.primeiroDiaDoMes(data), categoria_id: rec.categoria_id || null,
      cartao_id: rec.tipo === 'despesa' ? (rec.cartao_id || null) : null,
      recorrente_id: rec.id, parcela_numero: 1, parcelas_total: 1
    };
  }
  // Conta fixa paga fora do cartão sai da conta padrão (dá para trocar editando o lançamento).
  function comConta(linha, contaId) {
    if (estado.contas && estado.contas.length && !linha.cartao_id) linha.conta_id = contaId === undefined ? ctx.contaPadrao() : (contaId || null);
    return linha;
  }

  // Lança no mês atual as despesas fixas que ainda não foram lançadas. Devolve quantas criou.
  async function gerar() {
    if (gerando) return 0;
    gerando = true;
    var criadas = 0;
    try {
      var mes = mesReal();
      var pend = U.recorrentesDoMes(estado.recs, estado.lancsRec, mes).gerar;
      for (var i = 0; i < pend.length; i++) {
        try {
          await B.inserir([comConta(linhaDe(pend[i], mes, U.dataDaRecorrente(pend[i], mes)))]);
          criadas++;
        } catch (e) {
          if (!/duplicate key/i.test(String(e && e.message))) throw e; // outro aparelho já lançou: tudo bem
        }
      }
      if (criadas) estado.lancsRec = await B.lancamentosRecorrentes();
    } finally {
      gerando = false;
    }
    return criadas;
  }

  /* ---------- cartão "A receber" na tela Início ---------- */

  function faixaReceber() {
    if (estado.mes !== mesReal()) return '';
    var lista = U.recorrentesDoMes(estado.recs, estado.lancsRec, estado.mes, estado.lancs).receber;
    if (!lista.length) return '';
    return '<section class="cartao"><h2 class="sub">A receber este mês</h2>' +
      lista.map(function (r) {
        return '<div class="pend"><div class="item-esq"><span class="item-desc">' + esc(r.descricao) + '</span>' +
          '<span class="item-sub">Previsto ' + brl(r.valor) + ' · costuma cair dia ' + r.dia_do_mes + '</span></div>' +
          '<button type="button" class="botao pequeno botao-fixo" data-acao="receber" data-id="' + esc(r.id) + '">Recebi</button></div>';
      }).join('') + '</section>';
  }

  function abrirFolhaReceber(rec) {
    estado.form = { modo: 'receber' };
    $('#folha').innerHTML =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ctx.ICO.fechar + '</button>' +
      '<h2 id="tit-folha">Recebi: ' + esc(rec.descricao) + '</h2></header>' +
      '<section class="cartao form-campos">' +
      '<div><label for="r-valor">Valor recebido (R$)</label><input id="r-valor" type="text" inputmode="decimal" autocomplete="off"></div>' +
      (ctx.contasAtivas().length ? '<div><label for="r-conta">Entrou em qual conta?</label><select id="r-conta"><option value="">Nenhuma (não mexe em saldo)</option>' +
        ctx.contasAtivas().map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nome) + '</option>'; }).join('') + '</select></div>' : '') +
      '<div><label for="r-data">Data em que caiu</label><input id="r-data" type="date" value="' + U.hojeISO() + '"></div></section>' +
      '<p id="r-erro" class="erro" role="alert"></p>' +
      '<div class="folha-rodape"><button type="button" class="botao" id="r-salvar">Salvar</button></div></section>';
    document.body.classList.add('folha-aberta');
    $('#r-valor').value = U.formatarNumero(rec.valor);
    if ($('#r-conta')) $('#r-conta').value = ctx.contaPadrao() || '';

    $('#r-salvar').addEventListener('click', async function () {
      var valor = U.lerValor($('#r-valor').value);
      var data = $('#r-data').value;
      var erro = $('#r-erro');
      erro.textContent = '';
      if (!(valor > 0)) { erro.textContent = 'Informe um valor maior que zero.'; return; }
      if (!U.dataValida(data)) { erro.textContent = 'Escolha uma data válida.'; return; }
      var botao = $('#r-salvar');
      botao.disabled = true;
      botao.textContent = 'Salvando…';
      try {
        var linha = linhaDe(rec, U.primeiroDiaDoMes(data), data);
        linha.valor = valor;
        comConta(linha, $('#r-conta') ? $('#r-conta').value : undefined);
        await B.inserir([linha]);
        estado.mes = U.primeiroDiaDoMes(data);
        ctx.fecharFolha();
        await ctx.recarregar();
        ctx.aviso('Recebimento registrado');
      } catch (e) {
        erro.textContent = /duplicate key/i.test(String(e && e.message)) ? 'Esse recebimento já foi lançado neste mês.' : ctx.mensagemErro(e);
        botao.disabled = false;
        botao.textContent = 'Salvar';
      }
    });
  }

  /* ---------- tela Contas fixas ---------- */

  function telaContas() {
    var html = '<header class="topo"><div><div class="suave pequeno">Lançadas sozinhas todo mês</div><h1 class="titulo-mes">Contas fixas</h1></div>' +
      '<div class="topo-botoes"><button type="button" class="redondo" data-acao="aba" data-aba="inicio" aria-label="Voltar ao início">' + ctx.ICO.esq + '</button></div></header>';
    var ativas = estado.recs.filter(function (r) { return r.ativo !== false && !(r.fim && r.fim < U.hojeISO()); });
    var encerradas = estado.recs.filter(function (r) { return ativas.indexOf(r) === -1; });
    var total = 0;
    ativas.forEach(function (r) { if (r.tipo === 'despesa') total += Math.round(Number(r.valor) * 100); });

    if (!estado.recs.length) {
      html += '<div class="cartao"><p class="suave">Nenhuma conta fixa ainda. Cadastre aluguel, internet, salário e o que se repete todo mês.</p></div>';
    } else {
      html += '<section class="cartao"><div class="suave pequeno">Despesas fixas por mês</div><div class="valor-medio negativo">− ' + brl(total / 100) + '</div></section>';
      html += '<section class="cartao"><div class="lista">' + ativas.map(itemConta).join('') + '</div></section>';
      if (encerradas.length) html += '<h2 class="sub margem-sup">Encerradas</h2><section class="cartao"><div class="lista">' + encerradas.map(itemConta).join('') + '</div></section>';
    }
    html += '<button type="button" class="botao" data-acao="nova-conta">+ Nova conta fixa</button>';
    html += '<p class="suave mini centro">Despesas são lançadas sozinhas no dia certo. Receitas (como o salário) aparecem em "A receber" no Início, e você toca em Recebi quando cair.</p>';
    return html;
  }

  function itemConta(r) {
    var sub = (r.tipo === 'receita' ? 'Receita · ' : '') + catNome(r.categoria_id) + ' · todo dia ' + r.dia_do_mes;
    if (r.fim) sub += ' · até ' + U.dataCurta(r.fim);
    return '<button type="button" class="item" data-acao="editar-conta" data-id="' + esc(r.id) + '">' +
      '<span class="item-esq"><span class="item-desc">' + esc(r.descricao) + '</span><span class="item-sub">' + esc(sub) + '</span></span>' +
      '<span class="item-valor ' + (r.tipo === 'receita' ? 'positivo' : 'negativo') + '">' + (r.tipo === 'receita' ? '+ ' : '− ') + brl(r.valor) + '</span></button>';
  }

  /* ---------- formulário de conta fixa ---------- */

  function abrirFolhaConta(rec) {
    var editando = !!rec;
    var f = estado.form = { modo: 'conta', tipo: editando ? rec.tipo : 'despesa' };

    $('#folha').innerHTML =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ctx.ICO.fechar + '</button>' +
      '<h2 id="tit-folha">' + (editando ? 'Editar conta fixa' : 'Nova conta fixa') + '</h2></header>' +
      '<div class="segmento" role="group" aria-label="Tipo"><button type="button" class="seg" data-tipo="despesa">Despesa</button><button type="button" class="seg" data-tipo="receita">Receita</button></div>' +
      '<section class="cartao form-campos">' +
      '<div><label for="k-desc">Descrição</label><input id="k-desc" type="text" autocomplete="off" placeholder="ex.: Aluguel"></div>' +
      '<div><label for="k-valor">Valor (R$)</label><input id="k-valor" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div>' +
      '<div><label for="k-dia" id="k-dia-rot">Dia do mês</label><input id="k-dia" type="text" inputmode="numeric" autocomplete="off" placeholder="ex.: 10"></div>' +
      '<div><label for="k-cat">Categoria</label><select id="k-cat"></select></div>' +
      '<div id="k-cartao-caixa"><label for="k-cartao">Cartão (opcional)</label><select id="k-cartao"></select></div>' +
      '<div><label for="k-inicio">Começa em</label><input id="k-inicio" type="date"></div>' +
      '<div><label for="k-fim">Termina em (opcional)</label><input id="k-fim" type="date"></div>' +
      '</section>' + (editando ? '<p class="suave mini">Mudanças valem para os próximos meses. O que já foi lançado não muda.</p>' : '') +
      '<p id="k-erro" class="erro" role="alert"></p>' +
      '<div class="folha-rodape">' +
      (editando ? '<button type="button" class="botao perigo" id="k-encerrar">' + (rec.fim || rec.ativo === false ? 'Reativar' : 'Encerrar') + '</button>' : '') +
      '<button type="button" class="botao" id="k-salvar">Salvar</button></div></section>';
    document.body.classList.add('folha-aberta');

    function pintar() {
      document.querySelectorAll('#folha .seg').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-tipo') === f.tipo ? 'true' : 'false'); });
      var atual = $('#k-cat').value;
      var cats = estado.cats.filter(function (c) { return c.tipo === f.tipo; });
      $('#k-cat').innerHTML = '<option value="">Sem categoria</option>' + cats.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nome) + '</option>'; }).join('');
      if (atual && cats.some(function (c) { return c.id === atual; })) $('#k-cat').value = atual;
      $('#k-dia-rot').textContent = f.tipo === 'receita' ? 'Dia em que costuma cair (aproximado)' : 'Dia do vencimento';
      $('#k-cartao-caixa').hidden = f.tipo !== 'despesa';
    }
    var cartoes = estado.cartoes.filter(function (c) { return c.ativo !== false; });
    $('#k-cartao').innerHTML = '<option value="">Sem cartão (boleto, Pix, débito)</option>' + cartoes.map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nome) + '</option>'; }).join('');

    if (editando) {
      $('#k-desc').value = rec.descricao;
      $('#k-valor').value = U.formatarNumero(rec.valor);
      $('#k-dia').value = rec.dia_do_mes;
      $('#k-inicio').value = rec.inicio;
      $('#k-fim').value = rec.fim || '';
    } else {
      $('#k-inicio').value = U.hojeISO();
    }
    pintar();
    if (editando) { $('#k-cat').value = rec.categoria_id || ''; $('#k-cartao').value = rec.cartao_id || ''; }
    document.querySelectorAll('#folha .seg').forEach(function (b) {
      b.addEventListener('click', function () { f.tipo = b.getAttribute('data-tipo'); pintar(); });
    });

    $('#k-salvar').addEventListener('click', async function () {
      var erro = $('#k-erro');
      erro.textContent = '';
      var desc = $('#k-desc').value.trim();
      var valor = U.lerValor($('#k-valor').value);
      var dia = Number($('#k-dia').value.trim());
      var inicio = $('#k-inicio').value;
      var fim = $('#k-fim').value || null;
      if (!desc) { erro.textContent = 'Escreva uma descrição.'; return; }
      if (!(valor > 0)) { erro.textContent = 'Informe um valor maior que zero.'; return; }
      if (!Number.isInteger(dia) || dia < 1 || dia > 31) { erro.textContent = 'O dia precisa ser um número de 1 a 31.'; return; }
      if (!U.dataValida(inicio)) { erro.textContent = 'Escolha uma data de início válida.'; return; }
      if (fim && (!U.dataValida(fim) || fim < inicio)) { erro.textContent = 'A data de término precisa ser depois do início.'; return; }
      var campos = {
        tipo: f.tipo, descricao: desc, valor: valor, dia_do_mes: dia, inicio: inicio, fim: fim,
        categoria_id: $('#k-cat').value || null,
        cartao_id: f.tipo === 'despesa' ? ($('#k-cartao').value || null) : null
      };
      var botao = $('#k-salvar');
      botao.disabled = true;
      botao.textContent = 'Salvando…';
      try {
        if (editando) await B.atualizarRecorrente(rec.id, campos);
        else await B.inserirRecorrente(campos);
        estado.recs = await B.recorrentes();
        await gerar();
        ctx.fecharFolha();
        await ctx.recarregar();
        ctx.aviso('Conta fixa salva');
      } catch (e) {
        erro.textContent = ctx.mensagemErro(e);
        botao.disabled = false;
        botao.textContent = 'Salvar';
      }
    });

    if (editando) {
      $('#k-encerrar').addEventListener('click', async function () {
        var reativar = !!(rec.fim || rec.ativo === false);
        try {
          await B.atualizarRecorrente(rec.id, reativar ? { fim: null, ativo: true } : { fim: U.hojeISO() });
          estado.recs = await B.recorrentes();
          if (reativar) await gerar();
          ctx.fecharFolha();
          await ctx.recarregar();
          ctx.aviso(reativar ? 'Conta fixa reativada' : 'Conta fixa encerrada');
        } catch (e) {
          $('#k-erro').textContent = ctx.mensagemErro(e);
        }
      });
    }
  }

  function acao(nome, alvo) {
    if (nome === 'nova-conta') { abrirFolhaConta(null); return true; }
    if (nome === 'editar-conta') {
      var r = estado.recs.filter(function (x) { return x.id === alvo.getAttribute('data-id'); })[0];
      if (r) abrirFolhaConta(r);
      return true;
    }
    if (nome === 'receber') {
      var rr = estado.recs.filter(function (x) { return x.id === alvo.getAttribute('data-id'); })[0];
      if (rr) abrirFolhaReceber(rr);
      return true;
    }
    return false;
  }

  return { gerar: gerar, faixaReceber: faixaReceber, telaContas: telaContas, acao: acao };
};
