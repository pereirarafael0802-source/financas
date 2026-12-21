/*
 * BANCO.JS - conversa com o Supabase (login e dados).
 * Nenhuma tela é desenhada aqui: só salvar, ler e apagar.
 */
(function (raiz) {
  'use strict';

  var TABELAS = ['pessoas', 'categorias', 'cartoes', 'recorrentes', 'lancamentos', 'acertos', 'regras_categoria'];
  var sb = null;
  // O link de "esqueci a senha" volta para o app com isto no endereço; guardamos antes que o Supabase limpe.
  var HASH_INICIAL = (typeof location !== 'undefined' && location.hash) || '';
  var RECUPERANDO = /type=recovery/.test(HASH_INICIAL);
  var LINK_EXPIRADO = /error_code=otp_expired|error=access_denied/.test(HASH_INICIAL);
  var CATEGORIAS_PADRAO = [['Moradia', 'despesa'], ['Alimentação', 'despesa'], ['Transporte', 'despesa'], ['Saúde', 'despesa'], ['Educação', 'despesa'],
    ['Lazer', 'despesa'], ['Assinaturas', 'despesa'], ['Compras', 'despesa'], ['Contas fixas', 'despesa'], ['Outros', 'despesa'],
    ['Salário', 'receita'], ['Renda extra', 'receita'], ['Freelances', 'receita'], ['Investimentos', 'receita'], ['Outros recebimentos', 'receita']];

  function iniciar() {
    if (!raiz.supabase || !raiz.supabase.createClient) throw new Error('supabase-indisponivel');
    sb = raiz.supabase.createClient(raiz.CONFIG.SUPABASE_URL, raiz.CONFIG.SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
  }

  // Espera uma chamada ao Supabase e transforma erro em exceção com texto legível.
  async function ok(promessa) {
    var r = await promessa;
    if (r.error) throw new Error(r.error.message || 'Erro desconhecido');
    return r.data;
  }

  /* ---------- login ---------- */

  async function sessao() {
    var r = await sb.auth.getSession();
    return r.data && r.data.session ? r.data.session : null;
  }

  async function entrar(email, senha) {
    var r = await sb.auth.signInWithPassword({ email: email, password: senha });
    if (r.error) throw new Error(r.error.message);
    return r.data.session;
  }

  // Cria uma conta nova. Se o Supabase exigir confirmação por e-mail, devolve null (a pessoa confirma e depois entra).
  async function criarConta(email, senha) {
    var r = await sb.auth.signUp({ email: email, password: senha });
    if (r.error) throw new Error(r.error.message);
    if (r.data && r.data.user && r.data.user.identities && r.data.user.identities.length === 0) throw new Error('User already registered');
    return r.data.session || null;
  }

  async function esqueciSenha(email) {
    var r = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (r.error) throw new Error(r.error.message);
  }

  async function novaSenha(senha) {
    var r = await sb.auth.updateUser({ password: senha });
    if (r.error) throw new Error(r.error.message);
  }

  async function sair() {
    await sb.auth.signOut();
  }

  /* ---------- categorias e regras ---------- */

  async function categorias() {
    var dados = await ok(sb.from('categorias').select('*').order('nome', { ascending: true }));
    if (!dados || !dados.length) {
      // primeiro acesso de uma pessoa: cria as categorias padrão
      try { await ok(sb.rpc('criar_categorias_padrao')); } catch (e) { /* cai no plano B logo abaixo */ }
      dados = await ok(sb.from('categorias').select('*').order('nome', { ascending: true }));
      if (!dados || !dados.length) {
        await ok(sb.from('categorias').insert(CATEGORIAS_PADRAO.map(function (c) { return { nome: c[0], tipo: c[1] }; })));
        dados = await ok(sb.from('categorias').select('*').order('nome', { ascending: true }));
      }
    }
    return dados || [];
  }

  async function regras() {
    return (await ok(sb.from('regras_categoria').select('*'))) || [];
  }

  async function salvarRegra(palavra, categoriaId) {
    var s = await sessao();
    if (!s) return;
    await ok(sb.from('regras_categoria').upsert(
      { user_id: s.user.id, palavra: palavra, categoria_id: categoriaId },
      { onConflict: 'user_id,palavra' }
    ));
  }

  async function inserirCategoria(nome, tipo) {
    var d = await ok(sb.from('categorias').insert([{ nome: nome, tipo: tipo }]).select());
    return d[0];
  }
  async function atualizarCategoria(id, campos) {
    await ok(sb.from('categorias').update(campos).eq('id', id));
  }
  async function excluirCategoria(id) {
    await ok(sb.from('categorias').delete().eq('id', id));
  }

  /* ---------- lançamentos ---------- */

  async function lancamentos(meses) {
    return (await ok(
      sb.from('lancamentos').select('*')
        .in('mes_competencia', meses)
        .order('data', { ascending: false })
        .order('criado_em', { ascending: false })
    )) || [];
  }

  async function inserir(linhas) {
    return await ok(sb.from('lancamentos').insert(linhas).select());
  }

  async function atualizar(id, campos) {
    await ok(sb.from('lancamentos').update(campos).eq('id', id));
  }

  async function excluir(coluna, valor) {
    await ok(sb.from('lancamentos').delete().eq(coluna, valor));
  }

  async function excluirVarios(ids) {
    for (var i = 0; i < ids.length; i += 100) {
      await ok(sb.from('lancamentos').delete().in('id', ids.slice(i, i + 100)));
    }
  }

  // Tudo que tem cartão ou pessoa (de qualquer mês): base das faturas e dos acertos.
  async function lancamentosRelacionados() {
    return (await ok(
      sb.from('lancamentos').select('*')
        .or('cartao_id.not.is.null,pessoa_id.not.is.null')
        .order('data', { ascending: false })
    )) || [];
  }

  /* ---------- contas fixas (recorrentes) ---------- */

  async function recorrentes() {
    return (await ok(sb.from('recorrentes').select('*').order('descricao', { ascending: true }))) || [];
  }

  async function inserirRecorrente(r) {
    var d = await ok(sb.from('recorrentes').insert([r]).select());
    return d[0];
  }

  async function atualizarRecorrente(id, campos) {
    await ok(sb.from('recorrentes').update(campos).eq('id', id));
  }

  // Lançamentos que vieram de contas fixas (para saber o que já foi lançado em cada mês).
  async function lancamentosRecorrentes() {
    return (await ok(sb.from('lancamentos').select('*').not('recorrente_id', 'is', null))) || [];
  }

  /* ---------- pessoas e cartões ---------- */

  async function pessoas() {
    return (await ok(sb.from('pessoas').select('*').order('nome', { ascending: true }))) || [];
  }

  async function inserirPessoa(nome) {
    var d = await ok(sb.from('pessoas').insert([{ nome: nome }]).select());
    return d[0];
  }

  async function atualizarPessoa(id, campos) {
    await ok(sb.from('pessoas').update(campos).eq('id', id));
  }
  async function excluirPessoa(id) {
    await ok(sb.from('pessoas').delete().eq('id', id));
  }

  async function cartoes() {
    return (await ok(sb.from('cartoes').select('*').order('nome', { ascending: true }))) || [];
  }

  async function inserirCartao(cartao) {
    var d = await ok(sb.from('cartoes').insert([cartao]).select());
    return d[0];
  }

  async function atualizarCartao(id, campos) {
    await ok(sb.from('cartoes').update(campos).eq('id', id));
  }

  /* ---------- acertos (empréstimos e pagamentos entre pessoas) ---------- */

  async function acertos() {
    return (await ok(
      sb.from('acertos').select('*')
        .order('data', { ascending: false })
        .order('criado_em', { ascending: false })
    )) || [];
  }

  async function inserirAcerto(acerto) {
    await ok(sb.from('acertos').insert([acerto]));
  }

  async function atualizarAcerto(id, campos) {
    await ok(sb.from('acertos').update(campos).eq('id', id));
  }

  async function excluirAcerto(id) {
    await ok(sb.from('acertos').delete().eq('id', id));
  }

  /* ---------- metas ---------- */

  async function metas() {
    return (await ok(sb.from('metas').select('*').order('criado_em', { ascending: true }))) || [];
  }
  async function inserirMeta(m) {
    var d = await ok(sb.from('metas').insert([m]).select());
    return d[0];
  }
  async function atualizarMeta(id, campos) {
    await ok(sb.from('metas').update(campos).eq('id', id));
  }
  async function excluirMeta(id) {
    await ok(sb.from('metas').delete().eq('id', id));
  }

  /* ---------- contas (saldo) ---------- */

  async function contas() {
    return (await ok(sb.from('contas').select('*').order('criado_em', { ascending: true }))) || [];
  }
  async function inserirConta(c) {
    var d = await ok(sb.from('contas').insert([c]).select());
    return d[0];
  }
  async function atualizarConta(id, campos) {
    await ok(sb.from('contas').update(campos).eq('id', id));
  }
  // Tudo que foi lançado numa conta (de qualquer mês): base do saldo.
  async function lancamentosDeContas() {
    return (await ok(sb.from('lancamentos').select('*').not('conta_id', 'is', null))) || [];
  }

  /* ---------- movimentos (transferências e faturas pagas) ---------- */

  async function movimentos() {
    return (await ok(sb.from('movimentos').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false }))) || [];
  }
  async function inserirMovimento(m) {
    await ok(sb.from('movimentos').insert([m]));
  }
  async function excluirMovimento(id) {
    await ok(sb.from('movimentos').delete().eq('id', id));
  }

  /* ---------- backup ---------- */

  async function backup() {
    var saida = { app: 'financas', versao: 1, gerado_em: new Date().toISOString(), tabelas: {} };
    for (var i = 0; i < TABELAS.length; i++) {
      saida.tabelas[TABELAS[i]] = (await ok(sb.from(TABELAS[i]).select('*'))) || [];
    }
    // metas: se a tabela ainda não foi criada no Supabase, o backup segue sem ela
    try { saida.tabelas.metas = (await ok(sb.from('metas').select('*'))) || []; } catch (e) { /* tabela ainda não existe */ }
    try { saida.tabelas.movimentos = (await ok(sb.from('movimentos').select('*'))) || []; } catch (e) { /* tabela ainda não existe */ }
    try { saida.tabelas.contas = (await ok(sb.from('contas').select('*'))) || []; } catch (e) { /* tabela ainda não existe */ }
    return saida;
  }

  raiz.Banco = {
    iniciar: iniciar, sessao: sessao, entrar: entrar, criarConta: criarConta, esqueciSenha: esqueciSenha, novaSenha: novaSenha,
    recuperando: function () { return RECUPERANDO; }, linkExpirado: function () { return LINK_EXPIRADO; }, sair: sair,
    categorias: categorias, regras: regras, salvarRegra: salvarRegra,
    lancamentos: lancamentos, inserir: inserir, atualizar: atualizar, excluir: excluir, excluirVarios: excluirVarios,
    lancamentosRelacionados: lancamentosRelacionados,
    recorrentes: recorrentes, inserirRecorrente: inserirRecorrente, atualizarRecorrente: atualizarRecorrente,
    lancamentosRecorrentes: lancamentosRecorrentes,
    pessoas: pessoas, inserirPessoa: inserirPessoa,
    cartoes: cartoes, inserirCartao: inserirCartao, atualizarCartao: atualizarCartao,
    acertos: acertos, inserirAcerto: inserirAcerto, atualizarAcerto: atualizarAcerto, excluirAcerto: excluirAcerto,
    metas: metas, inserirMeta: inserirMeta, atualizarMeta: atualizarMeta, excluirMeta: excluirMeta,
    contas: contas, inserirConta: inserirConta, atualizarConta: atualizarConta, lancamentosDeContas: lancamentosDeContas,
    movimentos: movimentos, inserirMovimento: inserirMovimento, excluirMovimento: excluirMovimento,
    inserirCategoria: inserirCategoria, atualizarCategoria: atualizarCategoria, excluirCategoria: excluirCategoria,
    atualizarPessoa: atualizarPessoa, excluirPessoa: excluirPessoa,
    backup: backup
  };
})(window);
