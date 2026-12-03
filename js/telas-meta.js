/*
 * TELAS-META.JS - Metas: quanto quero juntar, quanto já guardei e quanto falta.
 * O dinheiro guardado aqui é só um acompanhamento: não mexe nos lançamentos nem no saldo do mês.
 */
window.TelasMeta = function (ctx) {
  'use strict';

  var U = ctx.U;
  var B = ctx.B;
  var estado = ctx.estado;
  var esc = U.esc;
  var $ = ctx.$;

  function brl(v) { return esc(U.formatarBRL(v)); }
  function meta() { return estado.meta; }
  function centavos(v) { return Math.round(Number(v || 0) * 100); }
  function achar(id) { return (meta().lista || []).filter(function (m) { return m.id === id; })[0]; }

  async function abrir() {
    estado.meta = { carregando: true, erro: '', lista: [] };
    estado.aba = 'metas';
    ctx.desenharTela();
    await carregar();
  }

  async function carregar() {
    try {
      meta().lista = await B.metas();
      meta().erro = '';
    } catch (e) {
      var msg = ctx.mensagemErro(e);
      meta().erro = /metas/.test(msg) && /(relation|table|schema|exist)/i.test(msg)
        ? 'A tabela de metas ainda não foi criada no Supabase. Rode o arquivo etapa6.sql no SQL Editor e volte aqui.'
        : msg;
    }
    meta().carregando = false;
    if (estado.aba === 'metas') ctx.desenharTela();
  }

  function cartaoMeta(m) {
    var alvo = centavos(m.valor_alvo);
    var tenho = centavos(m.valor_guardado);
    var falta = Math.max(0, alvo - tenho);
    var pct = alvo > 0 ? Math.min(100, Math.floor(tenho / alvo * 100)) : 0;
    var mensal = centavos(m.valor_mensal);
    var estimativa = '';
    if (falta === 0) estimativa = '<p class="positivo"><strong>Meta alcançada! 🎉</strong></p>';
    else if (mensal > 0) {
      var meses = Math.ceil(falta / mensal);
      estimativa = '<p class="suave pequeno">Guardando ' + brl(mensal / 100) + ' por mês, você chega lá em cerca de ' + meses + (meses === 1 ? ' mês' : ' meses') + '.</p>';
    }
    return '<section class="cartao pilha" data-meta="' + esc(m.id) + '">' +
      '<div class="linha-sp"><h2 class="sub">' + esc(m.nome) + '</h2>' +
      '<button type="button" class="link" data-acao="meta-editar" data-id="' + esc(m.id) + '">Editar</button></div>' +
      '<div class="valor-medio">' + brl(tenho / 100) + ' <span class="suave pequeno">de ' + brl(alvo / 100) + '</span></div>' +
      '<div class="trilha" role="img" aria-label="' + pct + ' por cento da meta"><div class="barra" style="width:' + pct + '%"></div></div>' +
      '<div class="linha-sp pequeno"><span class="suave">' + pct + '% guardado</span><span>' + (falta > 0 ? 'Faltam ' + brl(falta / 100) : 'Completa') + '</span></div>' +
      estimativa +
      '<div class="botoes-duplos"><button type="button" class="botao pequeno" data-acao="meta-mov" data-id="' + esc(m.id) + '" data-sinal="1">Guardei</button>' +
      '<button type="button" class="botao secundario pequeno" data-acao="meta-mov" data-id="' + esc(m.id) + '" data-sinal="-1">Retirei</button></div></section>';
  }

  function tela() {
    var m = meta();
    if (!m) return '';
    var html = '<header class="topo"><div><div class="suave pequeno">O que você quer conquistar</div><h1 class="titulo-mes">Metas</h1></div>' +
      '<div class="topo-botoes"><button type="button" class="redondo" data-acao="aba" data-aba="inicio" aria-label="Voltar ao início">' + ctx.ICO.esq + '</button></div></header>';
    if (m.carregando) return html + '<p class="suave centro">Carregando…</p>';
    if (m.erro) return html + '<p class="erro" role="alert">' + esc(m.erro) + '</p>';
    if (!m.lista.length) html += '<p class="suave">Você ainda não tem metas. Crie a primeira.</p>';
    html += m.lista.map(cartaoMeta).join('');
    html += '<button type="button" class="botao secundario" data-acao="meta-nova">Nova meta</button>' +
      '<p class="suave mini centro">O valor guardado aqui é só um acompanhamento. Ele não entra nos seus lançamentos.</p>';
    return html;
  }

  function folha(titulo, corpo, rodape) {
    $('#folha').innerHTML =
      '<div class="folha-fundo" data-acao="fechar-folha"></div>' +
      '<section class="folha" role="dialog" aria-modal="true" aria-labelledby="tit-folha">' +
      '<header class="folha-topo"><button type="button" class="redondo" data-acao="fechar-folha" aria-label="Fechar">' + ctx.ICO.fechar + '</button>' +
      '<h2 id="tit-folha">' + esc(titulo) + '</h2></header>' + corpo +
      '<p id="mt-erro" class="erro" role="alert"></p><div class="folha-rodape">' + rodape + '</div></section>';
    document.body.classList.add('folha-aberta');
  }

  function formMeta(m) {
    var editando = !!m;
    folha(editando ? 'Editar meta' : 'Nova meta',
      '<section class="cartao form-campos">' +
      '<div><label for="mt-nome">Nome da meta</label><input id="mt-nome" type="text" autocomplete="off" placeholder="ex.: Reserva de emergência"></div>' +
      '<div><label for="mt-alvo">Quanto quer juntar (R$)</label><input id="mt-alvo" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div>' +
      '<div><label for="mt-mensal">Quanto consegue guardar por mês (R$, opcional)</label><input id="mt-mensal" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div>' +
      '</section>',
      (editando ? '<button type="button" class="botao perigo" id="mt-excluir">Excluir</button>' : '') +
      '<button type="button" class="botao" id="mt-salvar">Salvar</button>');
    if (editando) {
      $('#mt-nome').value = m.nome;
      $('#mt-alvo').value = U.formatarNumero(m.valor_alvo);
      if (Number(m.valor_mensal) > 0) $('#mt-mensal').value = U.formatarNumero(m.valor_mensal);
    }
    $('#mt-salvar').addEventListener('click', async function () {
      var erro = $('#mt-erro');
      erro.textContent = '';
      var nome = $('#mt-nome').value.trim();
      var alvo = U.lerValor($('#mt-alvo').value);
      var textoMensal = $('#mt-mensal').value.trim();
      var mensal = textoMensal ? U.lerValor(textoMensal) : null;
      if (!nome) { erro.textContent = 'Escreva o nome da meta.'; return; }
      if (!(alvo > 0)) { erro.textContent = 'Informe quanto quer juntar (maior que zero).'; return; }
      if (textoMensal && !(mensal > 0)) { erro.textContent = 'O valor mensal precisa ser maior que zero, ou deixe em branco.'; return; }
      var botao = $('#mt-salvar');
      botao.disabled = true; botao.textContent = 'Salvando…';
      try {
        var campos = { nome: nome, valor_alvo: alvo, valor_mensal: mensal };
        if (editando) await B.atualizarMeta(m.id, campos); else await B.inserirMeta(Object.assign({ valor_guardado: 0 }, campos));
        ctx.fecharFolha();
        await carregar();
        ctx.aviso('Meta salva');
      } catch (e) {
        erro.textContent = ctx.mensagemErro(e);
        botao.disabled = false; botao.textContent = 'Salvar';
      }
    });
    if (editando) {
      $('#mt-excluir').addEventListener('click', async function () {
        var r = await ctx.perguntar('Excluir meta?', 'A meta "' + m.nome + '" será apagada. Seus lançamentos não são afetados.', [
          { valor: 'sim', rotulo: 'Excluir', classe: 'perigo' }, { valor: 'nao', rotulo: 'Cancelar' }]);
        if (r !== 'sim') return;
        try { await B.excluirMeta(m.id); ctx.fecharFolha(); await carregar(); ctx.aviso('Meta excluída'); }
        catch (e) { $('#mt-erro').textContent = ctx.mensagemErro(e); }
      });
    }
    $('#mt-nome').focus();
  }

  function formMov(m, sinal) {
    var guardar = sinal > 0;
    folha((guardar ? 'Guardei para: ' : 'Retirei de: ') + m.nome,
      '<section class="cartao form-campos"><div><label for="mt-valor">Valor (R$)</label>' +
      '<input id="mt-valor" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00"></div></section>',
      '<button type="button" class="botao" id="mt-salvar">Salvar</button>');
    $('#mt-salvar').addEventListener('click', async function () {
      var erro = $('#mt-erro');
      erro.textContent = '';
      var v = U.lerValor($('#mt-valor').value);
      if (!(v > 0)) { erro.textContent = 'Informe um valor maior que zero.'; return; }
      var novo = (centavos(m.valor_guardado) + sinal * Math.round(v * 100)) / 100;
      if (novo < 0) { erro.textContent = 'Você só tem ' + U.formatarBRL(Number(m.valor_guardado)) + ' guardado nesta meta.'; return; }
      var botao = $('#mt-salvar');
      botao.disabled = true; botao.textContent = 'Salvando…';
      try {
        await B.atualizarMeta(m.id, { valor_guardado: novo });
        ctx.fecharFolha();
        await carregar();
        ctx.aviso(guardar ? 'Valor guardado' : 'Retirada registrada');
      } catch (e) {
        erro.textContent = ctx.mensagemErro(e);
        botao.disabled = false; botao.textContent = 'Salvar';
      }
    });
    $('#mt-valor').focus();
  }

  function acao(nome, alvo) {
    if (nome === 'abrir-metas') { abrir(); return true; }
    if (!meta()) return false;
    if (nome === 'meta-nova') { formMeta(null); return true; }
    if (nome === 'meta-editar') { var m = achar(alvo.getAttribute('data-id')); if (m) formMeta(m); return true; }
    if (nome === 'meta-mov') { var x = achar(alvo.getAttribute('data-id')); if (x) formMov(x, Number(alvo.getAttribute('data-sinal'))); return true; }
    return false;
  }

  return { tela: tela, acao: acao };
};
