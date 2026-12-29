/*
 * TELAS-FIN.JS - telas de Cartões e Acertos, e as ações delas.
 * O app.js entrega as ferramentas de que este arquivo precisa (ctx) e recebe de volta as telas.
 */
window.TelasFin = function (ctx) {
  'use strict';

  var U = ctx.U;
  var B = ctx.B;
  var estado = ctx.estado;
  var $ = ctx.$;
  var esc = U.esc;
  var emAndamento = {};

  var TIPOS_ACERTO = {
    emprestimo_recebido: 'Empréstimo recebido',
    emprestimo_feito: 'Empréstimo feito',
    pagamento_enviado: 'Pagamento enviado',
    pagamento_recebido: 'Pagamento recebido'
  };

  /* ---------- apoio ---------- */

  function brl(v) { return esc(U.formatarBRL(v)); }
  function mesAtual() { return U.primeiroDiaDoMes(U.hojeISO()); }
  function calc() { return U.calcularAcertos(estado.pessoas, estado.cartoes, estado.relac, estado.acertos, mesAtual()); }
  function nomePessoa(id) {
    var p = estado.pessoas.filter(function (x) { return x.id === id; })[0];
    return p ? p.nome : 'Pessoa';
  }
  function quitados() {
    var q = {};
    estado.acertos.forEach(function (a) { if (a.lancamento_id) q[a.lancamento_id] = true; });
    return q;
  }
  function falaSaldo(v) { return (v > 0 ? 'Te deve ' : 'Você deve ') + brl(Math.abs(v)); }

  /* ---------- faixa na tela Início ---------- */

  function faixaAcertos() {
    if (!estado.pessoas.length) return '';
    var a = calc();
    if (!a.voceDeve && !a.teDevem) return '';
    var partes = [];
    if (a.voceDeve) partes.push('Você deve ' + U.formatarBRL(a.voceDeve));
    if (a.teDevem) partes.push('Te devem ' + U.formatarBRL(a.teDevem));
    return '<button type="button" class="faixa" data-acao="aba" data-aba="acertos">' +
      '<span><span class="faixa-titulo">Acertos</span><span class="faixa-texto">' + esc(partes.join(' · ')) + '</span></span>' +
      ctx.ICO.dir + '</button>';
  }

  /* ---------- tela Cartões ---------- */

  // Uma compra da fatura; tocar abre para editar.
  function linhaCompraCartao(l) {
    var est = l.tipo === 'receita';
    var sub = U.dataCurta(l.data) + (l.parcelas_total > 1 ? ' · parcela ' + l.parcela_numero + '/' + l.parcelas_total : '') +
      (est ? ' · estorno' : '') + (l.pessoa_id ? ' · de ' + nomePessoa(l.pessoa_id) : '');
    return '<button type="button" class="item" data-acao="editar" data-id="' + esc(l.id) + '">' +
      '<span class="item-esq"><span class="item-desc">' + esc(l.descricao) + '</span><span class="item-sub">' + esc(sub) + '</span></span>' +
      '<span class="item-valor ' + (est ? 'positivo' : 'negativo') + '">' + (est ? '+ ' : '− ') + brl(Number(l.valor)) + '</span></button>';
  }

  function listaCompras(itens) {
    return '<div class="lista cartao">' + itens.map(linhaCompraCartao).join('') + '</div>';
  }

  function cartaoProprio(c, hoje) {
    var pagos = {};
    (estado.movs || []).forEach(function (m) {
      if (m.tipo === 'fatura' && m.cartao_id === c.id && m.vence) pagos[m.vence] = (pagos[m.vence] || 0) + Math.round(Number(m.valor) * 100);
    });
    var r = U.faturasDoCartao(c, estado.relac, hoje, pagos);
    var limite = Number(c.limite) || 0;
    var html = '<section class="cartao pilha"><div class="cartao-topo"><div class="linha-nome"><h2 class="nome-cartao">' + esc(c.nome) +
      '</h2><span class="badge">Seu cartão</span></div><span class="suave pequeno">' +
      (c.dia_fechamento ? 'Fecha dia ' + c.dia_fechamento + ' · vence dia ' + c.dia_vencimento : 'Sem datas cadastradas') + '</span></div>';

    if (limite > 0) {
      var pct = Math.min(100, Math.round((r.usado / limite) * 100));
      var disp = limite - r.usado;
      html += '<div><div class="trilha" aria-hidden="true"><div class="barra' + (disp < 0 ? ' estourou' : '') + '" style="width:' + pct + '%"></div></div>' +
        '<div class="linha-sp pequeno suave margem-sup"><span>Usado ' + brl(r.usado) + ' de ' + brl(limite) + '</span>' +
        '<strong class="' + (disp < 0 ? 'negativo' : '') + '">' + (disp < 0 ? 'Passou ' + brl(-disp) : 'Disponível ' + brl(disp)) + '</strong></div></div>';
    }

    if (!r.faturas.length) {
      html += '<p class="suave pequeno">Nenhuma fatura em aberto.</p>';
    }
    r.faturas.slice(0, 3).forEach(function (f) {
      var chave = c.id + '|' + f.vence;
      var aberta = !!(estado.faturasAbertas && estado.faturasAbertas[chave]);
      html += '<button type="button" class="fatura fatura-botao" data-acao="abrir-fatura" data-chave="' + esc(chave) + '" aria-expanded="' + aberta + '"><div><div class="fatura-titulo">Fatura que vence em ' + U.dataCurta(f.vence) + '</div>' +
        '<div class="suave mini">' + (f.fechada ? 'Fechada em ' : 'Fecha em ') + U.dataCurta(f.fecha) + (f.paga ? ' · <span class="positivo">Paga</span>' : '') + ' · ' + f.qtd + (f.qtd === 1 ? ' lançamento' : ' lançamentos') + ' ' + (aberta ? '▲' : '▼') + '</div></div><strong>' + brl(f.total) + '</strong></button>';
      if (aberta) html += listaCompras(f.itens);
      if (!f.paga && f.total > 0 && estado.movsOk && estado.contas.length) {
        html += '<button type="button" class="botao secundario pequeno" data-acao="pagar-fatura" data-cartao="' + esc(c.id) + '" data-vence="' + esc(f.vence) + '" data-valor="' + f.total + '">Paguei esta fatura</button>';
      }
      if (f.deOutros > 0) html += '<div class="nota">' + brl(f.deOutros) + ' desta fatura são de outras pessoas</div>';
    });
    html += '<button type="button" class="botao secundario pequeno" data-acao="editar-cartao" data-id="' + esc(c.id) + '">Editar cartão</button></section>';
    return html;
  }

  function cartaoDeOutro(c) {
    var q = quitados();
    var mes = mesAtual();
    var esteMes = 0;
    var porVir = 0;
    var pendente = 0;
    estado.relac.forEach(function (l) {
      if (l.cartao_id !== c.id || l.tipo !== 'despesa' || l.pessoa_id) return;
      var v = Math.round(Number(l.valor) * 100);
      if (l.mes_competencia === mes) esteMes += v;
      else if (l.mes_competencia > mes) porVir += v;
      if (l.mes_competencia <= mes && !q[l.id]) pendente += v;
    });
    var dono = nomePessoa(c.dono_id);
    var todos = estado.relac.filter(function (l) { return l.cartao_id === c.id && (l.tipo === 'despesa' || l.tipo === 'receita'); })
      .sort(function (p, q) { return p.data < q.data ? 1 : p.data > q.data ? -1 : 0; });
    var chaveO = c.id + '|todos';
    var abertoO = !!(estado.faturasAbertas && estado.faturasAbertas[chaveO]);
    var verO = todos.length
      ? '<button type="button" class="botao secundario pequeno" data-acao="abrir-fatura" data-chave="' + esc(chaveO) + '" aria-expanded="' + abertoO + '">' +
        (abertoO ? 'Esconder lançamentos' : 'Ver lançamentos (' + todos.length + ')') + '</button>' + (abertoO ? listaCompras(todos) : '')
      : '';
    return '<section class="cartao pilha"><div class="cartao-topo"><div class="linha-nome"><h2 class="nome-cartao">' + esc(c.nome) +
      '</h2><span class="badge neutro">De ' + esc(dono) + '</span></div></div>' +
      '<div class="duas-colunas"><div><div class="suave mini">Suas compras este mês</div><div class="valor-medio">' + brl(esteMes / 100) + '</div></div>' +
      '<div><div class="suave mini">Parcelas por vir</div><div class="valor-medio">' + brl(porVir / 100) + '</div></div></div>' +
      (pendente > 0
        ? '<div class="nota">Você deve ' + brl(pendente / 100) + ' a ' + esc(dono) + ' por compras neste cartão</div>'
        : '<p class="suave pequeno">Nada pendente com ' + esc(dono) + ' neste cartão.</p>') +
      verO + '<button type="button" class="botao secundario pequeno" data-acao="editar-cartao" data-id="' + esc(c.id) + '">Editar cartão</button></section>';
  }

  function telaCartoes() {
    var hoje = U.hojeISO();
    var ativos = estado.cartoes.filter(function (c) { return c.ativo !== false; });
    var html = '<header class="topo"><div><div class="suave pequeno">Faturas e limites</div><h1 class="titulo-mes">Cartões</h1></div></header>';
    if (!ativos.length) html += '<div class="cartao"><p class="suave">Nenhum cartão cadastrado ainda.</p></div>';
    ativos.filter(function (c) { return !c.dono_id; }).forEach(function (c) { html += cartaoProprio(c, hoje); });
    ativos.filter(function (c) { return c.dono_id; }).forEach(function (c) { html += cartaoDeOutro(c); });
    html += '<button type="button" class="botao" data-acao="importar">Importar fatura</button>';
    html += '<button type="button" class="botao secundario" data-acao="novo-cartao">+ Adicionar cartão</button>';
    html += '<p class="suave mini centro">Fatura vencida é considerada paga. A regra do dia do fechamento de cada cartão pode ser mudada em "Editar cartão".</p>';
    return html;
  }

  /* ---------- tela Acertos ---------- */

  function linhaSaldo(rotulo, v) {
    if (!v) return '';
    return '<div class="linha-sp pequeno"><span class="suave">' + rotulo + '</span><span>' + falaSaldo(v) + '</span></div>';
  }

  function linhaDet(rotulo, texto, pid, tipo) {
    return '<button type="button" class="linha-sp pequeno linha-det" data-acao="detalhe-pessoa" data-pessoa="' + esc(pid) + '" data-tipo="' + tipo + '">' +
      '<span class="suave">' + rotulo + ' ›</span><span>' + texto + '</span></button>';
  }

  // Lista o que compõe cada valor da pessoa: toque num item para ver de onde veio e editar.
  function abrirDetalhe(pid, tipo) {
    var titulos = { compras: 'Compras no cartão', porvir: 'Ainda por vir', emprestimos: 'Empréstimos', pagamentos: 'Pagamentos já feitos' };
    var quit = quitados(), mes = mesAtual(), linhas = [], total = 0;
    var cartoes = {};
    estado.cartoes.forEach(function (c) { cartoes[c.id] = c; });
    if (tipo === 'compras' || tipo === 'porvir') {
      estado.relac.forEach(function (l) {
        if (l.tipo !== 'despesa') return;
        var c = l.cartao_id ? cartoes[l.cartao_id] : null, dono = null, sinal = 0;
        if (l.pessoa_id && (!c || !c.dono_id)) { dono = l.pessoa_id; sinal = 1; }
        else if (!l.pessoa_id && c && c.dono_id) { dono = c.dono_id; sinal = -1; }
        if (dono !== pid) return;
        if ((tipo === 'porvir') !== (l.mes_competencia > mes)) return;
        total += sinal * Number(l.valor);
        var sub = U.dataCurta(l.data) + (l.parcelas_total > 1 ? ' · parcela ' + l.parcela_numero + '/' + l.parcelas_total : '') + (c ? ' · ' + c.nome : '') +
          (tipo === 'compras' ? (quit[l.id] ? ' · já acertado' : ' · a acertar') : ' · fatura de ' + U.soNomeDoMes(l.mes_competencia).slice(0, 3).toLowerCase());
        var pendente = tipo === 'compras' && !quit[l.id];
        linhas.push({ data: l.data, html: '<div class="pend"><button type="button" class="item" data-acao="editar" data-id="' + esc(l.id) + '">' +
          '<span class="item-esq"><span class="item-desc">' + esc(l.descricao) + '</span><span class="item-sub">' + esc(sub) + '</span></span>' +
          '<span class="item-valor">' + brl(l.valor) + '</span></button>' +
          (pendente ? '<button type="button" class="botao pequeno botao-fixo ' + (sinal > 0 ? '' : 'secundario') + '" data-acao="quitar-det" data-id="' + esc(l.id) + '" data-pessoa="' + esc(pid) + '" data-tipo="' + tipo + '">' + (sinal > 0 ? 'Recebi' : 'Paguei') + '</button>' : '') + '</div>' });
      });
    } else {
      estado.acertos.forEach(function (m) {
        if (m.pessoa_id !== pid) return;
        var emp = m.tipo === 'emprestimo_feito' || m.tipo === 'emprestimo_recebido';
        if (emp !== (tipo === 'emprestimos')) return;
        total += Number(m.valor);
        linhas.push({ data: m.data, html: '<button type="button" class="item" data-acao="editar-acerto" data-id="' + esc(m.id) + '">' +
          '<span class="item-esq"><span class="item-desc">' + esc(TIPOS_ACERTO[m.tipo] || m.tipo) + '</span><span class="item-sub">' + U.dataCurta(m.data) + (m.descricao ? ' · ' + esc(m.descricao) : '') + '</span></span>' +
          '<span class="item-valor">' + brl(m.valor) + '</span></button>' });
      });
    }
    linhas.sort(function (a, b) { return a.data < b.data ? 1 : -1; });
    $('#folha').innerHTML =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ctx.ICO.fechar + '</button>' +
      '<h2 id="tit-folha">' + esc(nomePessoa(pid)) + ' · ' + titulos[tipo] + '</h2></header>' +
      '<section class="cartao">' + (linhas.length ? '<div class="lista">' + linhas.map(function (x) { return x.html; }).join('') + '</div>' +
        '<p class="suave mini margem-sup">' + linhas.length + ' itens · ' + brl(total) + '. Toque em um item para editar. "Paguei" e "Recebi" mexem no saldo da conta padrão; para itens antigos já resolvidos, use "Marcar antigos como já acertados".</p>' : '<p class="vazio">Nada por aqui.</p>') + '</section></section>';
    document.body.classList.add('folha-aberta');
  }

  function telaAcertos() {
    var a = calc();
    var html = '<header class="topo"><div><div class="suave pequeno">Quem deve a quem</div><h1 class="titulo-mes">Acertos</h1></div></header>';

    if (!estado.pessoas.length) {
      return html + '<section class="cartao pilha"><p class="suave">Cadastre as pessoas com quem você divide gastos (sua mãe, a Amanda...).</p>' +
        '<button type="button" class="botao" data-acao="nova-pessoa">Adicionar pessoa</button></section>';
    }

    html += '<div class="duas-colunas"><section class="cartao resumo-aviso"><div class="pequeno">Você deve</div><div class="valor-medio">' + brl(a.voceDeve) + '</div></section>' +
      '<section class="cartao resumo-ok"><div class="pequeno">Te devem</div><div class="valor-medio">' + brl(a.teDevem) + '</div></section></div>';

    html += '<div><label for="f-ac-pessoa" class="so-leitor">Filtrar por pessoa</label><select id="f-ac-pessoa"><option value="">Todas as pessoas</option>' +
      estado.pessoas.map(function (x) { return '<option value="' + esc(x.id) + '"' + (estado.filtroAcerto === x.id ? ' selected' : '') + '>' + esc(x.nome) + '</option>'; }).join('') + '</select></div>';
    var pendentes = a.pendentes.filter(function (p) { return !estado.filtroAcerto || p.pessoa_id === estado.filtroAcerto; });
    if (pendentes.length) {
      html += '<section class="cartao"><h2 class="sub">Para confirmar</h2><p class="suave pequeno margem-baixo">Toque quando o acerto acontecer.</p>' +
        '<button type="button" class="botao secundario pequeno" data-acao="acertos-antigos">Marcar antigos como já acertados</button>';
      pendentes.forEach(function (p) {
        var l = p.lanc;
        var info = l.parcelas_total > 1 ? 'Parcela ' + l.parcela_numero + ' de ' + l.parcelas_total + ' · ' : '';
        html += '<div class="pend"><div class="item-esq"><span class="item-desc">' + esc(nomePessoa(p.pessoa_id)) + ' · ' + esc(l.descricao) + '</span>' +
          '<span class="item-sub">' + esc(info) + brl(l.valor) + ' · ' + U.dataCurta(l.data) + '</span></div>' +
          '<button type="button" class="botao pequeno botao-fixo ' + (p.direcao === 'receber' ? '' : 'secundario') + '" data-acao="quitar" data-id="' + esc(l.id) + '">' +
          (p.direcao === 'receber' ? 'Recebi' : 'Paguei') + '</button></div>';
      });
      html += '</section>';
    }

    html += '<h2 class="sub margem-sup">Por pessoa</h2>';
    a.pessoas.forEach(function (x) {
      var pg = Math.abs(x.pagamentos);
      html += '<section class="cartao pilha"><div class="linha-sp"><h3 class="nome-cartao">' + esc(x.pessoa.nome) + '</h3>' +
        '<strong class="' + (x.saldo > 0 ? 'positivo' : x.saldo < 0 ? 'aviso-cor' : 'suave') + '">' + (x.saldo ? falaSaldo(x.saldo) : 'Tudo certo') + '</strong></div>' +
        (x.emprestimos ? linhaDet('Empréstimos', falaSaldo(x.emprestimos), x.pessoa.id, 'emprestimos') : '') +
        (x.compras ? linhaDet('Compras no cartão', falaSaldo(x.compras), x.pessoa.id, 'compras') : '') +
        (pg ? linhaDet('Pagamentos já feitos', brl(pg), x.pessoa.id, 'pagamentos') : '') +
        (x.qtdPorVir ? linhaDet('Ainda por vir (' + x.qtdPorVir + (x.qtdPorVir === 1 ? ' parcela' : ' parcelas') + ')', falaSaldo(x.porVir), x.pessoa.id, 'porvir') : '') +
        '<div class="botoes-duplos">' +
        '<button type="button" class="botao secundario pequeno" data-acao="novo-acerto" data-pessoa="' + esc(x.pessoa.id) + '" data-tipo="emprestimo_recebido">Registrar empréstimo</button>' +
        '<button type="button" class="botao secundario pequeno" data-acao="novo-acerto" data-pessoa="' + esc(x.pessoa.id) + '" data-tipo="pagamento_enviado">Registrar pagamento</button></div></section>';
    });

    var movs = estado.acertos.filter(function (m) { return !estado.filtroAcerto || m.pessoa_id === estado.filtroAcerto; });
    if (movs.length) {
      var limite = estado.verTodosAcertos ? movs.length : 8;
      html += '<section class="cartao"><h2 class="sub">Movimentações</h2><div class="lista">' +
        movs.slice(0, limite).map(function (m) {
          return '<button type="button" class="item" data-acao="editar-acerto" data-id="' + esc(m.id) + '" aria-label="Editar movimentação">' +
            '<span class="item-esq"><span class="item-desc">' + esc(nomePessoa(m.pessoa_id)) + ' · ' + esc(TIPOS_ACERTO[m.tipo] || m.tipo) + '</span>' +
            '<span class="item-sub">' + U.dataCurta(m.data) + (m.descricao ? ' · ' + esc(m.descricao) : '') + '</span></span>' +
            '<span class="item-valor">' + brl(m.valor) + '</span></button>';
        }).join('') + '</div>' +
        (movs.length > limite ? '<button type="button" class="botao secundario pequeno margem-sup" data-acao="ver-todos-acertos">Ver todas (' + movs.length + ')</button>' : '') +
        '<p class="suave mini margem-sup">Toque em uma movimentação para editar ou excluir.</p></section>';
    }

    html += '<button type="button" class="botao secundario" data-acao="nova-pessoa">+ Adicionar pessoa</button>';
    return html;
  }

  /* ---------- ações dos acertos ---------- */

  async function quitar(id) {
    if (emAndamento[id]) return;
    var item = calc().pendentes.filter(function (p) { return p.lanc.id === id; })[0];
    if (!item) return;
    emAndamento[id] = true;
    try {
      await B.inserirAcerto(Object.assign({
        pessoa_id: item.pessoa_id,
        tipo: item.direcao === 'receber' ? 'pagamento_recebido' : 'pagamento_enviado',
        valor: item.lanc.valor,
        data: U.hojeISO(),
        descricao: item.lanc.descricao,
        lancamento_id: item.lanc.id
      }, estado.movsOk && ctx.contaPadrao() ? { conta_id: ctx.contaPadrao() } : {}));
      estado.acertos = await B.acertos();
      ctx.desenharTela();
      ctx.aviso(item.direcao === 'receber' ? 'Recebimento registrado' : 'Pagamento registrado');
    } catch (e) {
      ctx.aviso(ctx.mensagemErro(e));
    }
    delete emAndamento[id];
  }

  async function excluirAcerto(id) {
    var m = estado.acertos.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    var r = await ctx.perguntar('Excluir movimentação',
      (TIPOS_ACERTO[m.tipo] || 'Movimentação') + ' de ' + U.formatarBRL(m.valor) + ' com ' + nomePessoa(m.pessoa_id) + '. Se ela quitava uma compra, a compra volta para "Para confirmar".',
      [{ rotulo: 'Excluir', valor: 'sim', classe: 'perigo' }, { rotulo: 'Cancelar', valor: 'cancelar', classe: 'secundario' }]);
    if (r !== 'sim') return;
    try {
      await B.excluirAcerto(id);
      estado.acertos = await B.acertos();
      ctx.desenharTela();
      ctx.aviso('Movimentação excluída');
    } catch (e) {
      ctx.aviso(ctx.mensagemErro(e));
    }
  }

  async function novaPessoa() {
    var nome = await ctx.pedirTexto('Nova pessoa', 'Nome');
    if (!nome) return;
    try {
      await B.inserirPessoa(nome);
      estado.pessoas = await B.pessoas();
      ctx.desenharTela();
      ctx.aviso('Pessoa adicionada');
    } catch (e) {
      ctx.aviso(ctx.mensagemErro(e));
    }
  }

  // Marca como acertados, sem mexer em nenhuma conta, os acertos antigos que já foram resolvidos fora do app.
  function abrirFolhaAntigos() {
    var a = calc();
    var hj = U.hojeISO(), ma = Number(hj.slice(5, 7)) - 1, aa = Number(hj.slice(0, 4));
    if (ma < 1) { ma = 12; aa--; }
    var corte = aa + '-' + ('0' + ma).slice(-2) + '-01';
    estado.form = { modo: 'antigos' };
    $('#folha').innerHTML =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ctx.ICO.fechar + '</button>' +
      '<h2 id="tit-folha">Já acertados</h2></header>' +
      '<section class="cartao form-campos"><p class="suave">Marca como acertado tudo que tem data <strong>antes</strong> do dia escolhido. Não mexe em nenhuma conta e nem no saldo.</p>' +
      '<div><label for="an-data">Antes de qual dia?</label><input id="an-data" type="date" value="' + corte + '"></div>' +
      '<div><label for="an-pessoa">De quem?</label><select id="an-pessoa"><option value="">Todas as pessoas</option>' +
      estado.pessoas.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.nome) + '</option>'; }).join('') + '</select></div>' +
      '<p id="an-resumo" class="suave"></p></section>' +
      '<p id="an-erro" class="erro" role="alert"></p>' +
      '<div class="folha-rodape"><button type="button" class="botao" id="an-salvar">Marcar como acertado</button></div></section>';
    document.body.classList.add('folha-aberta');
    function alvo() {
      var d = $('#an-data').value, p = $('#an-pessoa').value;
      return a.pendentes.filter(function (x) { return x.lanc.data < d && (!p || x.pessoa_id === p); });
    }
    function resumo() {
      var l = alvo(), soma = 0;
      l.forEach(function (x) { soma += Number(x.lanc.valor); });
      $('#an-resumo').textContent = l.length ? l.length + ' acertos (' + brl(soma) + ') serão marcados.' : 'Nenhum acerto antes dessa data.';
      $('#an-salvar').disabled = !l.length;
    }
    $('#an-data').addEventListener('input', resumo);
    $('#an-pessoa').addEventListener('change', resumo);
    resumo();
    $('#an-salvar').addEventListener('click', async function () {
      var botao = $('#an-salvar'), erro = $('#an-erro'), l = alvo();
      erro.textContent = ''; botao.disabled = true; botao.textContent = 'Salvando…';
      try {
        for (var i = 0; i < l.length; i++) {
          await B.inserirAcerto({
            pessoa_id: l[i].pessoa_id,
            tipo: l[i].direcao === 'receber' ? 'pagamento_recebido' : 'pagamento_enviado',
            valor: l[i].lanc.valor, data: l[i].lanc.data, descricao: l[i].lanc.descricao, lancamento_id: l[i].lanc.id
          });
        }
        estado.acertos = await B.acertos();
        ctx.fecharFolha(); ctx.desenharTela(); ctx.aviso(l.length + ' acertos marcados');
      } catch (e) {
        erro.textContent = ctx.mensagemErro(e) + ' Os que já foram marcados continuam marcados.';
        estado.acertos = await B.acertos().catch(function () { return estado.acertos; });
        botao.disabled = false; botao.textContent = 'Tentar de novo';
      }
    });
  }

  function abrirFolhaAcerto(pessoaId, tipo, mov) {
    var nome = nomePessoa(pessoaId);
    if (mov) { tipo = mov.tipo; }
    var opcoes = [
      ['emprestimo_recebido', nome + ' me emprestou'],
      ['emprestimo_feito', 'Eu emprestei a ' + nome],
      ['pagamento_enviado', 'Eu paguei a ' + nome],
      ['pagamento_recebido', nome + ' me pagou']
    ];
    estado.form = { modo: 'acerto' };
    $('#folha').innerHTML =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ctx.ICO.fechar + '</button>' +
      '<h2 id="tit-folha">' + (mov ? 'Editar acerto' : 'Novo acerto com ' + esc(nome)) + '</h2></header>' +
      '<section class="cartao form-campos">' +
      (mov ? '<div><label for="a-pessoa">Pessoa</label><select id="a-pessoa">' + estado.pessoas.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === pessoaId ? ' selected' : '') + '>' + esc(x.nome) + '</option>'; }).join('') + '</select></div>' : '') +
      '<div><label for="a-tipo">O que aconteceu?</label><select id="a-tipo">' +
      opcoes.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === tipo ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>' +
      '<div><label for="a-valor">Valor (R$)</label><input id="a-valor" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div>' +
      '<div><label for="a-data">Data</label><input id="a-data" type="date" value="' + U.hojeISO() + '"></div>' +
      (estado.movsOk && ctx.contasAtivas().length ? '<div><label for="a-conta">Em qual conta?</label><select id="a-conta"><option value="">Nenhuma (não mexe em saldo)</option>' +
        ctx.contasAtivas().map(function (c) { return '<option value="' + esc(c.id) + '">' + esc(c.nome) + '</option>'; }).join('') + '</select></div>' : '') +
      '<div><label for="a-desc">Observação (opcional)</label><input id="a-desc" type="text" autocomplete="off"></div></section>' +
      '<p id="a-erro" class="erro" role="alert"></p>' +
      '<div class="folha-rodape">' + (mov ? '<button type="button" class="botao perigo" id="a-excluir">Excluir</button>' : '') + '<button type="button" class="botao" id="a-salvar">Salvar</button></div></section>';
    document.body.classList.add('folha-aberta');
    if ($('#a-conta')) $('#a-conta').value = mov ? (mov.conta_id || '') : (ctx.contaPadrao() || '');
    if (mov) {
      $('#a-valor').value = U.formatarNumero(Number(mov.valor));
      $('#a-data').value = mov.data;
      $('#a-desc').value = mov.descricao || '';
      $('#a-excluir').addEventListener('click', function () { ctx.fecharFolha(); excluirAcerto(mov.id); });
    }
    $('#a-valor').focus();

    $('#a-salvar').addEventListener('click', async function () {
      var valor = U.lerValor($('#a-valor').value);
      var data = $('#a-data').value;
      var erro = $('#a-erro');
      erro.textContent = '';
      if (!(valor > 0)) { erro.textContent = 'Informe um valor maior que zero.'; return; }
      if (!U.dataValida(data)) { erro.textContent = 'Escolha uma data válida.'; return; }
      var botao = $('#a-salvar');
      botao.disabled = true;
      botao.textContent = 'Salvando…';
      try {
        var novo = { pessoa_id: mov ? $('#a-pessoa').value : pessoaId, tipo: $('#a-tipo').value, valor: valor, data: data, descricao: $('#a-desc').value.trim() || null };
        if ($('#a-conta')) novo.conta_id = $('#a-conta').value || null;
        if (mov) await B.atualizarAcerto(mov.id, novo); else await B.inserirAcerto(novo);
        estado.acertos = await B.acertos();
        ctx.fecharFolha();
        ctx.desenharTela();
        ctx.aviso(mov ? 'Acerto atualizado' : 'Acerto registrado');
      } catch (e) {
        erro.textContent = ctx.mensagemErro(e);
        botao.disabled = false;
        botao.textContent = 'Salvar';
      }
    });
  }

  /* ---------- formulário de cartão ---------- */

  function abrirFolhaCartao(cartao) {
    var editando = !!cartao;
    estado.form = { modo: 'cartao' };
    $('#folha').innerHTML =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ctx.ICO.fechar + '</button>' +
      '<h2 id="tit-folha">' + (editando ? 'Editar cartão' : 'Novo cartão') + '</h2></header>' +
      '<section class="cartao form-campos">' +
      '<div><label for="c-nome">Nome do cartão</label><input id="c-nome" type="text" autocomplete="off" placeholder="ex.: Nubank"></div>' +
      '<div><label for="c-dono">De quem é o cartão?</label><select id="c-dono"><option value="">É meu</option>' +
      estado.pessoas.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.nome) + '</option>'; }).join('') + '</select></div>' +
      '<div id="c-meu" class="form-campos">' +
      '<div><label for="c-limite">Limite (R$)</label><input id="c-limite" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div>' +
      '<div class="duas-colunas"><div><label for="c-fecha">Dia do fechamento</label><input id="c-fecha" type="text" inputmode="numeric" autocomplete="off" placeholder="ex.: 4"></div>' +
      '<div><label for="c-vence">Dia do vencimento</label><input id="c-vence" type="text" inputmode="numeric" autocomplete="off" placeholder="ex.: 12"></div></div>' +
      '<div><label for="c-incl">Compra feita no dia do fechamento entra…</label><select id="c-incl"><option value="0">na próxima fatura</option><option value="1">na fatura que fecha nesse dia</option></select></div></div>' +
      '</section><p id="c-erro" class="erro" role="alert"></p>' +
      '<div class="folha-rodape">' + (editando ? '<button type="button" class="botao perigo" id="c-arquivar">Arquivar</button>' : '') +
      '<button type="button" class="botao" id="c-salvar">Salvar</button></div></section>';
    document.body.classList.add('folha-aberta');

    if (editando) {
      $('#c-nome').value = cartao.nome;
      $('#c-dono').value = cartao.dono_id || '';
      $('#c-limite').value = cartao.limite ? U.formatarNumero(cartao.limite) : '';
      $('#c-fecha').value = cartao.dia_fechamento || '';
      $('#c-vence').value = cartao.dia_vencimento || '';
      $('#c-incl').value = cartao.fecha_no_dia ? '1' : '0';
    }
    function mostrarCampos() { $('#c-meu').hidden = !!$('#c-dono').value; }
    mostrarCampos();
    $('#c-dono').addEventListener('change', mostrarCampos);
    $('#c-nome').focus();

    function dia(txt) {
      var t = String(txt).trim();
      if (!t) return null;
      var n = Number(t);
      return Number.isInteger(n) && n >= 1 && n <= 31 ? n : NaN;
    }

    $('#c-salvar').addEventListener('click', async function () {
      var erro = $('#c-erro');
      erro.textContent = '';
      var nome = $('#c-nome').value.trim();
      var dono = $('#c-dono').value || null;
      var limite = null;
      var fecha = null;
      var vence = null;
      if (!nome) { erro.textContent = 'Escreva o nome do cartão.'; return; }
      if (!dono) {
        var txtLim = $('#c-limite').value.trim();
        if (txtLim) {
          limite = U.lerValor(txtLim);
          if (isNaN(limite) || limite < 0) { erro.textContent = 'O limite precisa ser um valor válido.'; return; }
        }
        fecha = dia($('#c-fecha').value);
        vence = dia($('#c-vence').value);
        if (fecha === null || vence === null || isNaN(fecha) || isNaN(vence)) {
          erro.textContent = 'Informe o dia do fechamento e o do vencimento (números de 1 a 31).';
          return;
        }
      }
      var botao = $('#c-salvar');
      botao.disabled = true;
      botao.textContent = 'Salvando…';
      try {
        var campos = { nome: nome, dono_id: dono, limite: limite, dia_fechamento: fecha, dia_vencimento: vence, fecha_no_dia: !dono && $('#c-incl').value === '1' };
        if (editando) await B.atualizarCartao(cartao.id, campos);
        else await B.inserirCartao(campos);
        estado.cartoes = await B.cartoes();
        ctx.fecharFolha();
        ctx.desenharTela();
        ctx.aviso('Cartão salvo');
      } catch (e) {
        erro.textContent = ctx.mensagemErro(e);
        botao.disabled = false;
        botao.textContent = 'Salvar';
      }
    });

    if (editando) {
      $('#c-arquivar').addEventListener('click', async function () {
        var r = await ctx.perguntar('Arquivar cartão',
          '"' + cartao.nome + '" deixa de aparecer na lista e nas escolhas de novos lançamentos. Os lançamentos antigos continuam guardados.',
          [{ rotulo: 'Arquivar', valor: 'sim', classe: 'perigo' }, { rotulo: 'Cancelar', valor: 'cancelar', classe: 'secundario' }]);
        if (r !== 'sim') return;
        try {
          await B.atualizarCartao(cartao.id, { ativo: false });
          estado.cartoes = await B.cartoes();
          ctx.fecharFolha();
          ctx.desenharTela();
          ctx.aviso('Cartão arquivado');
        } catch (e) {
          $('#c-erro').textContent = ctx.mensagemErro(e);
        }
      });
    }
  }

  /* ---------- cliques que pertencem a este módulo ---------- */

  function acao(nome, alvo) {
    if (nome === 'abrir-fatura') {
      var ch = alvo.getAttribute('data-chave');
      estado.faturasAbertas = estado.faturasAbertas || {};
      estado.faturasAbertas[ch] = !estado.faturasAbertas[ch];
      var y = window.scrollY; ctx.desenharTela(); window.scrollTo(0, y);
      return true;
    }
    if (nome === 'novo-cartao') { abrirFolhaCartao(null); return true; }
    if (nome === 'editar-cartao') {
      var c = estado.cartoes.filter(function (x) { return x.id === alvo.getAttribute('data-id'); })[0];
      if (c) abrirFolhaCartao(c);
      return true;
    }
    if (nome === 'quitar-det') { var pd = alvo.getAttribute('data-pessoa'), td = alvo.getAttribute('data-tipo'); quitar(alvo.getAttribute('data-id')).then(function () { abrirDetalhe(pd, td); }); return true; }
    if (nome === 'detalhe-pessoa') { abrirDetalhe(alvo.getAttribute('data-pessoa'), alvo.getAttribute('data-tipo')); return true; }
    if (nome === 'editar-acerto') { var m = estado.acertos.filter(function (x) { return x.id === alvo.getAttribute('data-id'); })[0]; if (m) abrirFolhaAcerto(m.pessoa_id, m.tipo, m); return true; }
    if (nome === 'ver-todos-acertos') { estado.verTodosAcertos = true; ctx.desenharTela(); return true; }
    if (nome === 'acertos-antigos') { abrirFolhaAntigos(); return true; }
    if (nome === 'quitar') { quitar(alvo.getAttribute('data-id')); return true; }
    if (nome === 'excluir-acerto') { excluirAcerto(alvo.getAttribute('data-id')); return true; }
    if (nome === 'nova-pessoa') { novaPessoa(); return true; }
    if (nome === 'novo-acerto') { abrirFolhaAcerto(alvo.getAttribute('data-pessoa'), alvo.getAttribute('data-tipo')); return true; }
    return false;
  }

  return { telaCartoes: telaCartoes, telaAcertos: telaAcertos, faixaAcertos: faixaAcertos, acao: acao };
};
