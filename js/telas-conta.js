/*
 * TELAS-CONTA.JS - Saldo das contas (Inter, PagBank, Mercado Pago, Dinheiro).
 * Cada lançamento sem cartão diz de qual conta saiu ou em qual entrou o dinheiro.
 */
window.TelasConta = function (ctx) {
  'use strict';

  var U = ctx.U;
  var B = ctx.B;
  var estado = ctx.estado;
  var esc = U.esc;
  var $ = ctx.$;

  function brl(c) { return esc(U.formatarBRL(c / 100)); }
  function achar(id) { return estado.contas.filter(function (c) { return c.id === id; })[0]; }
  function saldoDe(c) { return U.saldoConta(c, estado.lancsConta, U.hojeISO(), { movs: estado.movs, acertos: estado.acertos }); }
  function nomeConta(id) { var c = achar(id); return c ? c.nome : '—'; }
  function nomeCartao(id) { var c = estado.cartoes.filter(function (x) { return x.id === id; })[0]; return c ? c.nome : 'cartão'; }

  function total() {
    return estado.contas.filter(function (c) { return c.ativo !== false; }).reduce(function (s, c) { return s + saldoDe(c); }, 0);
  }

  function linhaConta(c) {
    var s = saldoDe(c);
    return '<div class="linha-sp conta-linha"><span>' + esc(c.nome) + (c.padrao ? ' <span class="badge">padrão</span>' : '') + '</span>' +
      '<strong class="' + (s < 0 ? 'negativo' : '') + '">' + brl(s) + '</strong></div>';
  }

  // Cartão que aparece no Início.
  function cartaoInicio() {
    if (!estado.contas.length) {
      if (estado.erroContas) return '';
      // primeiro acesso: guia curto para montar o app
      return '<section class="cartao pilha"><h2 class="sub">Primeiros passos</h2>' +
        '<p class="suave">Monte o app do seu jeito, em 3 passos rápidos:</p>' +
        '<button type="button" class="botao" data-acao="abrir-saldos">1. Cadastrar minhas contas e saldos</button>' +
        '<button type="button" class="botao secundario" data-acao="aba" data-aba="cartoes">2. Cadastrar meus cartões de crédito</button>' +
        '<button type="button" class="botao secundario" data-acao="abrir-cadastros">3. Cadastrar pessoas e categorias</button></section>';
    }
    var ativas = estado.contas.filter(function (c) { return c.ativo !== false; });
    return '<section class="cartao pilha"><div class="topo-secao"><h2 class="sub">Saldo nas contas</h2>' +
      '<button type="button" class="link" data-acao="abrir-saldos">Ver contas</button></div>' +
      '<div class="valor-medio">' + brl(total()) + '</div>' +
      ativas.map(linhaConta).join('') + '</section>';
  }

  function tela() {
    var html = '<header class="topo"><div><div class="suave pequeno">Onde está o seu dinheiro</div><h1 class="titulo-mes">Contas</h1></div>' +
      '<div class="topo-botoes"><button type="button" class="redondo" data-acao="aba" data-aba="inicio" aria-label="Voltar ao início">' + ctx.ICO.esq + '</button></div></header>';
    if (!estado.contas.length) {
      if (estado.erroContas) return html + '<p class="erro" role="alert">' + esc(estado.erroContas) + '</p>';
      return html + '<section class="cartao pilha"><p>Cadastre as contas onde você guarda dinheiro (banco, carteira digital, dinheiro vivo).</p>' +
        '<button type="button" class="botao" data-acao="conta-nova">Cadastrar primeira conta</button></section>';
    }
    var todas = estado.contas.slice();
    html += '<section class="cartao pilha"><div class="suave pequeno">Total</div><div class="valor-medio">' + brl(total()) + '</div></section>';
    html += todas.map(function (c) {
      return '<section class="cartao pilha' + (c.ativo === false ? ' apagado' : '') + '"><div class="linha-sp"><h2 class="sub">' + esc(c.nome) +
        (c.padrao ? ' <span class="badge">padrão</span>' : '') + (c.ativo === false ? ' <span class="badge">desativada</span>' : '') + '</h2>' +
        '<button type="button" class="link" data-acao="conta-editar" data-id="' + esc(c.id) + '">Editar</button></div>' +
        '<div class="valor-medio">' + brl(saldoDe(c)) + '</div>' +
        '<button type="button" class="botao secundario pequeno" data-acao="conta-ajustar" data-id="' + esc(c.id) + '">Ajustar saldo</button></section>';
    }).join('');
    if (estado.movsOk) {
      html += '<button type="button" class="botao" data-acao="transferir">Transferir entre contas</button>';
      if (estado.movs.length) {
        html += '<section class="cartao pilha"><h2 class="sub">Transferências e faturas pagas</h2><div class="lista">' +
          estado.movs.slice(0, 10).map(function (m) {
            var texto = m.tipo === 'fatura' ? 'Fatura ' + esc(nomeCartao(m.cartao_id)) + ' paga com ' + esc(nomeConta(m.conta_id))
              : esc(nomeConta(m.conta_id)) + ' → ' + esc(nomeConta(m.conta_destino_id));
            return '<button type="button" class="item" data-acao="mov-excluir" data-id="' + esc(m.id) + '" aria-label="Excluir">' +
              '<span class="item-esq"><span class="item-desc">' + texto + '</span><span class="item-sub">' + esc(U.dataCurta(m.data)) + '</span></span>' +
              '<span class="item-valor">' + brl(Math.round(Number(m.valor) * 100)) + '</span></button>';
          }).join('') + '</div><p class="suave mini">Toque em uma linha para excluir.</p></section>';
      }
    } else {
      html += '<p class="suave mini centro">Para transferir entre contas e pagar faturas, rode o arquivo etapa8.sql no Supabase.</p>';
    }
    html += '<button type="button" class="botao secundario" data-acao="conta-nova">Nova conta</button>' +
      '<p class="suave mini centro">Primeiro, toque em <strong>Ajustar saldo</strong> em cada conta e digite quanto tem nela hoje. ' +
      'A partir daí, cada lançamento sem cartão soma ou tira da conta escolhida. Compras no cartão de crédito só tiram dinheiro quando a fatura é paga.</p>';
    return html;
  }

  function folha(titulo, corpo, rodape) {
    $('#folha').innerHTML =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ctx.ICO.fechar + '</button>' +
      '<h2 id="tit-folha">' + esc(titulo) + '</h2></header>' + corpo +
      '<p id="ct-erro" class="erro" role="alert"></p><div class="folha-rodape">' + rodape + '</div></section>';
    document.body.classList.add('folha-aberta');
  }

  async function atualizarTudo(msg) {
    ctx.fecharFolha();
    await ctx.recarregar();
    if (msg) ctx.aviso(msg);
  }

  function formAjuste(c) {
    folha('Ajustar saldo: ' + c.nome,
      '<section class="cartao form-campos"><p class="suave">O app mostra ' + brl(saldoDe(c)) + '. Digite quanto realmente tem nesta conta agora.</p>' +
      '<div><label for="ct-saldo">Saldo real (R$)</label><input id="ct-saldo" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div></section>',
      '<button type="button" class="botao" id="ct-salvar">Salvar</button>');
    $('#ct-saldo').value = U.formatarNumero(saldoDe(c) / 100);
    $('#ct-salvar').addEventListener('click', async function () {
      var erro = $('#ct-erro'); erro.textContent = '';
      var txt = $('#ct-saldo').value.trim();
      if (!txt) { erro.textContent = 'Digite o saldo.'; return; }
      var neg = /^\s*-/.test(txt);
      var v = U.lerValor(txt.replace('-', ''));
      if (isNaN(v)) { erro.textContent = 'Valor inválido.'; return; }
      var real = Math.round((neg ? -v : v) * 100);
      var diferenca = real - saldoDe(c);
      var novo = (Math.round(Number(c.saldo_inicial || 0) * 100) + diferenca) / 100;
      var botao = $('#ct-salvar'); botao.disabled = true; botao.textContent = 'Salvando…';
      try {
        await B.atualizarConta(c.id, { saldo_inicial: novo });
        c.saldo_inicial = novo;
        await atualizarTudo('Saldo ajustado');
      } catch (e) { erro.textContent = ctx.mensagemErro(e); botao.disabled = false; botao.textContent = 'Salvar'; }
    });
    $('#ct-saldo').focus();
  }

  function formConta(c) {
    var editando = !!c;
    folha(editando ? 'Editar conta' : 'Nova conta',
      '<section class="cartao form-campos"><div><label for="ct-nome">Nome da conta</label><input id="ct-nome" type="text" autocomplete="off" placeholder="ex.: Nubank"></div>' +
      (editando ? '' : '<div><label for="ct-saldo0">Quanto tem nela hoje (R$)</label><input id="ct-saldo0" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div>') +
      (editando ? '<div class="chips"><button type="button" class="chip" id="ct-padrao" aria-pressed="' + (!!c.padrao) + '">Conta padrão</button>' +
        '<button type="button" class="chip" id="ct-ativo" aria-pressed="' + (c.ativo === false) + '">Desativada</button></div>' +
        '<p class="suave mini">A conta padrão já vem escolhida nos lançamentos novos. Conta desativada some das escolhas, mas guarda o histórico.</p>' : '') +
      '</section>',
      '<button type="button" class="botao" id="ct-salvar">Salvar</button>');
    var padrao = editando ? !!c.padrao : false;
    var ativo = editando ? c.ativo !== false : true;
    if (editando) {
      $('#ct-nome').value = c.nome;
      $('#ct-padrao').addEventListener('click', function () { padrao = !padrao; this.setAttribute('aria-pressed', padrao); });
      $('#ct-ativo').addEventListener('click', function () { ativo = !ativo; this.setAttribute('aria-pressed', !ativo); });
    }
    $('#ct-salvar').addEventListener('click', async function () {
      var erro = $('#ct-erro'); erro.textContent = '';
      var nome = $('#ct-nome').value.trim();
      if (!nome) { erro.textContent = 'Escreva o nome da conta.'; return; }
      if (estado.contas.some(function (x) { return x.nome.toLowerCase() === nome.toLowerCase() && (!c || x.id !== c.id); })) { erro.textContent = 'Já existe uma conta com esse nome.'; return; }
      var botao = $('#ct-salvar'); botao.disabled = true; botao.textContent = 'Salvando…';
      try {
        if (editando) {
          if (padrao && !c.padrao) {
            var antiga = estado.contas.filter(function (x) { return x.padrao; })[0];
            if (antiga) await B.atualizarConta(antiga.id, { padrao: false });
          }
          await B.atualizarConta(c.id, { nome: nome, padrao: padrao && ativo, ativo: ativo });
        } else {
          var txt0 = $('#ct-saldo0').value.trim();
          var s0 = txt0 ? U.lerValor(txt0.replace('-', '')) : 0;
          if (isNaN(s0)) { erro.textContent = 'Saldo inválido.'; botao.disabled = false; botao.textContent = 'Salvar'; return; }
          await B.inserirConta({ nome: nome, saldo_inicial: /^\s*-/.test(txt0) ? -s0 : s0, saldo_em: U.hojeISO(), padrao: estado.contas.length === 0 });
        }
        await ctx.carregarContas();
        await atualizarTudo('Conta salva');
      } catch (e) { erro.textContent = ctx.mensagemErro(e); botao.disabled = false; botao.textContent = 'Salvar'; }
    });
    $('#ct-nome').focus();
  }

  function opcoesContas(selecionada, excluir) {
    return ctx.contasAtivas().filter(function (c) { return c.id !== excluir; }).map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (c.id === selecionada ? ' selected' : '') + '>' + esc(c.nome) + '</option>';
    }).join('');
  }

  async function salvarMov(mov, msg) {
    var botao = $('#ct-salvar'); botao.disabled = true; botao.textContent = 'Salvando…';
    try {
      await B.inserirMovimento(mov);
      await atualizarTudo(msg);
    } catch (e) { $('#ct-erro').textContent = ctx.mensagemErro(e); botao.disabled = false; botao.textContent = 'Salvar'; }
  }

  function formFatura(cartaoId, vence, total) {
    folha('Paguei a fatura: ' + nomeCartao(cartaoId),
      '<section class="cartao form-campos"><p class="suave">Fatura que vence em ' + esc(U.dataCurta(vence)) + '.</p>' +
      '<div><label for="mv-valor">Valor pago (R$)</label><input id="mv-valor" type="text" inputmode="decimal" autocomplete="off"></div>' +
      '<div><label for="mv-conta">Paguei com qual conta?</label><select id="mv-conta">' + opcoesContas(ctx.contaPadrao()) + '</select></div>' +
      '<div><label for="mv-data">Data do pagamento</label><input id="mv-data" type="date" value="' + U.hojeISO() + '"></div></section>',
      '<button type="button" class="botao" id="ct-salvar">Salvar</button>');
    $('#mv-valor').value = U.formatarNumero(total);
    $('#ct-salvar').addEventListener('click', function () {
      var v = U.lerValor($('#mv-valor').value), data = $('#mv-data').value, conta = $('#mv-conta').value;
      var erro = $('#ct-erro'); erro.textContent = '';
      if (!(v > 0)) { erro.textContent = 'Informe um valor maior que zero.'; return; }
      if (!U.dataValida(data)) { erro.textContent = 'Escolha uma data válida.'; return; }
      if (!conta) { erro.textContent = 'Escolha a conta.'; return; }
      salvarMov({ tipo: 'fatura', data: data, valor: v, conta_id: conta, cartao_id: cartaoId, vence: vence, descricao: 'Fatura ' + nomeCartao(cartaoId) }, 'Pagamento da fatura registrado');
    });
    $('#mv-valor').focus();
  }

  function formTransferir() {
    var ativas = ctx.contasAtivas();
    if (ativas.length < 2) { ctx.aviso('Você precisa de pelo menos duas contas ativas.'); return; }
    var de = ctx.contaPadrao();
    folha('Transferir entre contas',
      '<section class="cartao form-campos">' +
      '<div><label for="mv-de">De qual conta sai?</label><select id="mv-de">' + opcoesContas(de) + '</select></div>' +
      '<div><label for="mv-para">Para qual conta vai?</label><select id="mv-para">' + opcoesContas(null, de) + '</select></div>' +
      '<div><label for="mv-valor">Valor (R$)</label><input id="mv-valor" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div>' +
      '<div><label for="mv-data">Data</label><input id="mv-data" type="date" value="' + U.hojeISO() + '"></div></section>',
      '<button type="button" class="botao" id="ct-salvar">Salvar</button>');
    $('#mv-de').addEventListener('change', function () { $('#mv-para').innerHTML = opcoesContas(null, this.value); });
    $('#ct-salvar').addEventListener('click', function () {
      var v = U.lerValor($('#mv-valor').value), data = $('#mv-data').value, de2 = $('#mv-de').value, para = $('#mv-para').value;
      var erro = $('#ct-erro'); erro.textContent = '';
      if (!(v > 0)) { erro.textContent = 'Informe um valor maior que zero.'; return; }
      if (!U.dataValida(data)) { erro.textContent = 'Escolha uma data válida.'; return; }
      if (!de2 || !para || de2 === para) { erro.textContent = 'Escolha duas contas diferentes.'; return; }
      salvarMov({ tipo: 'transferencia', data: data, valor: v, conta_id: de2, conta_destino_id: para, descricao: null }, 'Transferência registrada');
    });
    $('#mv-valor').focus();
  }

  async function excluirMov(id) {
    var m = estado.movs.filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    var r = await ctx.perguntar('Excluir lançamento?', (m.tipo === 'fatura' ? 'O pagamento da fatura de ' : 'A transferência de ') + U.formatarBRL(m.valor) + ' será apagado e o saldo das contas volta ao que era.', [
      { valor: 'sim', rotulo: 'Excluir', classe: 'perigo' }, { valor: 'nao', rotulo: 'Cancelar' }]);
    if (r !== 'sim') return;
    try { await B.excluirMovimento(id); await ctx.recarregar(); ctx.aviso('Excluído'); }
    catch (e) { ctx.aviso(ctx.mensagemErro(e)); }
  }

  function acao(nome, alvo) {
    if (nome === 'transferir') { formTransferir(); return true; }
    if (nome === 'pagar-fatura') { formFatura(alvo.getAttribute('data-cartao'), alvo.getAttribute('data-vence'), Number(alvo.getAttribute('data-valor'))); return true; }
    if (nome === 'mov-excluir') { excluirMov(alvo.getAttribute('data-id')); return true; }
    if (nome === 'abrir-saldos') { estado.aba = 'saldos'; ctx.desenharTela(); return true; }
    if (nome === 'conta-nova') { formConta(null); return true; }
    if (nome === 'conta-editar') { var c = achar(alvo.getAttribute('data-id')); if (c) formConta(c); return true; }
    if (nome === 'conta-ajustar') { var x = achar(alvo.getAttribute('data-id')); if (x) formAjuste(x); return true; }
    return false;
  }

  return { tela: tela, cartaoInicio: cartaoInicio, acao: acao };
};
