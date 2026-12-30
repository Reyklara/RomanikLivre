// Romanik em JavaScript, versão livre: sem cadastro nem login, qualquer pessoa pode estudar.
// Cada tela é uma rota (#aprender, #traduzir, ...).
// Línguas, progresso e tamanho da letra ficam só no armazenamento deste aparelho (localStorage).
// A tradução usa a API gratuita MyMemory, chamada direto do navegador, sem chave nem servidor.
{
const LINGUAS = ['es', 'pt', 'fr', 'it'];
const NIVEIS = ['A1', 'A2', 'B1', 'B2', 'C1'];
const HABILIDADES = ['leitura', 'escuta', 'fala'];
const BANDEIRAS = { es: '🇪🇸', pt: '🇧🇷', fr: '🇫🇷', it: '🇮🇹' };
const VOZES = { es: 'es-ES', pt: 'pt-BR', fr: 'fr-FR', it: 'it-IT' };
const FONTES = [16, 18, 21, 24];
const EXAME_TOTAL_MINIMO = 70;
const EXAME_HABILIDADE_MINIMA = 50;
const EXAME_ESPERA_MS = 24 * 3600 * 1000;
const FALA_SIMILARIDADE_MINIMA = 0.8;
const TRADUCAO_MAX_CARACTERES = 500;
const COTA_TRADUCAO_DIA = 30;

// Textos que só existem nesta versão.
const EXTRA = {
  pt: {
    'progresso.local': 'Seu progresso fica salvo só neste aparelho.',
    'licao.parar': 'Parar',
    'trad.cota': 'Você chegou ao limite de traduções de hoje. Tente de novo amanhã.',
  },
  es: {
    'progresso.local': 'Tu progreso se guarda solo en este dispositivo.',
    'licao.parar': 'Parar',
    'trad.cota': 'Llegaste al límite de traducciones de hoy. Inténtalo de nuevo mañana.',
  },
  fr: {
    'progresso.local': 'Votre progression est enregistrée uniquement sur cet appareil.',
    'licao.parar': 'Arrêter',
    'trad.cota': 'Vous avez atteint la limite de traductions du jour. Réessayez demain.',
  },
  it: {
    'progresso.local': 'I tuoi progressi restano solo su questo dispositivo.',
    'licao.parar': 'Ferma',
    'trad.cota': 'Hai raggiunto il limite di traduzioni di oggi. Riprova domani.',
  },
};

const main = document.getElementById('conteudo');
const S = {
  lang: null, dic: null, paginas: null, cursos: {},
  u: null, // u = perfil deste aparelho: línguas, letra e progresso
  flash: null, // aviso de uma tela para a seguinte (como ?ok=senha no PHP)
};

// ---------- armazenamento simples deste aparelho (cookie do PHP) ----------
const local = {
  ler(k, padrao = null) { try { const v = localStorage.getItem('romanik-livre-' + k); return v === null ? padrao : JSON.parse(v); } catch { return padrao; } },
  gravar(k, v) { try { localStorage.setItem('romanik-livre-' + k, JSON.stringify(v)); } catch {} },
  apagar(k) { try { localStorage.removeItem('romanik-livre-' + k); } catch {} },
};

// ---------- utilidades ----------
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function linguaInterface() {
  if (S.u && LINGUAS.includes(S.u.materna)) return S.u.materna;
  const c = local.ler('lingua');
  if (LINGUAS.includes(c)) return c;
  for (const l of navigator.languages || [navigator.language || '']) {
    const cod = String(l).slice(0, 2).toLowerCase();
    if (LINGUAS.includes(cod)) return cod;
  }
  return 'pt';
}
function traduzirChave(chave, lingua, vars = {}) {
  let s = EXTRA[lingua]?.[chave] ?? S.lang?.[lingua]?.[chave] ?? EXTRA.pt[chave] ?? S.lang?.pt?.[chave] ?? chave;
  for (const [k, v] of Object.entries(vars)) s = s.split('{' + k + '}').join(String(v));
  return s;
}
const t = (chave, vars) => traduzirChave(chave, linguaInterface(), vars);
const te = (chave, vars) => esc(t(chave, vars));
const $ = id => document.getElementById(id);
function on(id, fn, ev = 'click') { const e = $(id); if (e) e.addEventListener(ev, fn); }
function novoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function embaralhar(lista) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// ---------- limite de traduções por dia ----------
function registros(chave, janela) {
  const agora = Date.now();
  return (local.ler('limite', {})[chave] || []).filter(x => agora - x < janela);
}
function registrarUso(chave) {
  const todos = local.ler('limite', {});
  todos[chave] = [...registros(chave, 86400000), Date.now()];
  local.gravar('limite', todos);
}

// ---------- correção (src/Fala.php e src/Correcao.php) ----------
const ACENTOS = { 'á':'a','à':'a','â':'a','ã':'a','ä':'a','å':'a','é':'e','è':'e','ê':'e','ë':'e','í':'i','ì':'i','î':'i','ï':'i','ó':'o','ò':'o','ô':'o','õ':'o','ö':'o','ú':'u','ù':'u','û':'u','ü':'u','ç':'c','ñ':'n','ÿ':'y','œ':'oe','æ':'ae' };
function normalizarResposta(s) {
  s = String(s ?? '').toLowerCase().replace(/[^\u0000-\u007f]/g, c => ACENTOS[c] ?? c);
  return s.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function levenshtein(a, b) {
  const v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let ant = v[0]; v[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = v[j];
      v[j] = Math.min(v[j] + 1, v[j - 1] + 1, ant + (a[i - 1] === b[j - 1] ? 0 : 1));
      ant = tmp;
    }
  }
  return v[b.length];
}
function similaridade(a, b) {
  a = normalizarResposta(a); b = normalizarResposta(b);
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}
const BASE = {
  es: 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' '),
  pt: 'zero um dois três quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezesseis dezessete dezoito dezenove'.split(' '),
  fr: 'zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf'.split(' '),
  it: 'zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove'.split(' '),
};
const DEZENAS = {
  es: { 3: 'treinta', 4: 'cuarenta', 5: 'cincuenta', 6: 'sesenta', 7: 'setenta', 8: 'ochenta', 9: 'noventa' },
  pt: { 2: 'vinte', 3: 'trinta', 4: 'quarenta', 5: 'cinquenta', 6: 'sessenta', 7: 'setenta', 8: 'oitenta', 9: 'noventa' },
  fr: { 2: 'vingt', 3: 'trente', 4: 'quarante', 5: 'cinquante', 6: 'soixante' },
  it: { 2: 'venti', 3: 'trenta', 4: 'quaranta', 5: 'cinquanta', 6: 'sessanta', 7: 'settanta', 8: 'ottanta', 9: 'novanta' },
};
function numeroPorExtenso(n, l) {
  if (n < 0 || n > 100) return String(n);
  if (n === 100) return { es: 'cien', pt: 'cem', fr: 'cent', it: 'cento' }[l];
  if (BASE[l][n] !== undefined) return BASE[l][n];
  const d = Math.floor(n / 10), u = n % 10;
  if (l === 'es') return DEZENAS.es[d] + (u ? ' y ' + BASE.es[u] : '');
  if (l === 'pt') return DEZENAS.pt[d] + (u ? ' e ' + BASE.pt[u] : '');
  if (l === 'it') {
    let dez = DEZENAS.it[d];
    if (u === 1 || u === 8) dez = dez.slice(0, -1);
    return dez + (u === 3 ? 'tré' : (u ? BASE.it[u] : ''));
  }
  if (n < 70) return DEZENAS.fr[d] + (u === 1 ? ' et un' : (u ? '-' + BASE.fr[u] : ''));
  if (n < 80) return 'soixante' + (n === 71 ? ' et onze' : '-' + BASE.fr[n - 60]);
  return n === 80 ? 'quatre-vingts' : 'quatre-vingt-' + BASE.fr[n - 80];
}
function falaCorreta(dito, esperado) {
  if (normalizarResposta(dito) === '') return false;
  let melhor = similaridade(dito, esperado);
  // O reconhecimento de voz costuma escrever números como algarismos ("2" por "deux").
  if (/\d/.test(dito)) {
    for (const l of LINGUAS) {
      const ext = dito.replace(/\d+/g, m => (+m <= 100 ? numeroPorExtenso(+m, l) : m));
      melhor = Math.max(melhor, similaridade(ext, esperado));
    }
  }
  return melhor >= FALA_SIMILARIDADE_MINIMA;
}
function corrigir(ex, r) {
  const d = ex.dados;
  switch (ex.tipo) {
    case 'escolha': case 'ouvir_escolher':
      return r !== null && r !== undefined && r !== '' && Number(r) === Number(d.correta);
    case 'lacuna': case 'ouvir_digitar': {
      const n = normalizarResposta(r);
      return n !== '' && d.aceitas.some(a => normalizarResposta(a) === n);
    }
    case 'ordenar': return normalizarResposta(r) === normalizarResposta(d.correta);
    case 'falar': return r !== null && r !== undefined && falaCorreta(String(r), d.frase);
  }
  return false;
}
function respostaCerta(ex) {
  const d = ex.dados;
  return { escolha: d.opcoes?.[d.correta], ouvir_escolher: d.opcoes?.[d.correta], lacuna: d.aceitas?.[0], ouvir_digitar: d.aceitas?.[0], ordenar: d.correta, falar: d.frase }[ex.tipo] ?? '';
}
function notaPorHabilidade(exs, rs) {
  const c = {}, tot = {};
  HABILIDADES.forEach(h => { c[h] = 0; tot[h] = 0; });
  exs.forEach((ex, i) => {
    if (ex.tipo === 'falar' && rs[i] == null) return;
    tot[ex.habilidade]++; if (corrigir(ex, rs[i])) c[ex.habilidade]++;
  });
  const n = {};
  HABILIDADES.forEach(h => { n[h] = tot[h] === 0 ? null : Math.round(100 * c[h] / tot[h]); });
  return n;
}
function notaLicao(exs, rs) {
  let certos = 0, total = 0;
  exs.forEach((ex, i) => {
    if (ex.tipo === 'falar' && rs[i] == null) return;
    total++; if (corrigir(ex, rs[i])) certos++;
  });
  return total === 0 ? 100 : Math.round(100 * certos / total);
}
function resultadoExame(notas) {
  const v = Object.values(notas).filter(n => n !== null);
  if (!v.length) return { total: 0, aprovado: false };
  const total = Math.round(v.reduce((a, b) => a + b, 0) / v.length);
  return { total, aprovado: total >= EXAME_TOTAL_MINIMO && Math.min(...v) >= EXAME_HABILIDADE_MINIMA };
}

// ---------- voz (assets/js/voz.js) ----------
function falar(texto, lingua, devagar) {
  if (!('speechSynthesis' in window) || !texto) return false;
  speechSynthesis.cancel();
  const f = new SpeechSynthesisUtterance(texto);
  f.lang = VOZES[lingua] || lingua;
  const vozes = speechSynthesis.getVoices();
  const voz = vozes.find(v => v.lang.replace('_', '-') === f.lang) || vozes.find(v => v.lang.slice(0, 2) === lingua);
  if (voz) f.voice = voz;
  f.rate = devagar ? 0.7 : 0.95;
  speechSynthesis.speak(f);
  return true;
}
if ('speechSynthesis' in window) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; }

// ---------- perfil deste aparelho (no lugar da conta) ----------
function carregarPerfil() {
  const p = local.ler('perfil');
  S.u = p && typeof p === 'object' ? p : { materna: null, ativa: null, fonte: 18 };
  if (!LINGUAS.includes(S.u.materna) || !LINGUAS.includes(S.u.ativa) || S.u.materna === S.u.ativa) S.u.materna = S.u.ativa = null;
}
function salvarPerfil() { local.gravar('perfil', S.u); }

// ---------- progresso (src/Progresso.php e src/Exames.php) ----------
function prog(u, alvo) {
  u.niveis ??= {}; u.licoes ??= {}; u.exames ??= {};
  u.niveis[alvo] ??= 'A1'; u.licoes[alvo] ??= {}; u.exames[alvo] ??= [];
  return { nivel: u.niveis[alvo], licoes: u.licoes[alvo], exames: u.exames[alvo] };
}
async function curso(alvo) {
  if (!S.cursos[alvo]) S.cursos[alvo] = await carregarJSON('conteudo/' + alvo + '-A1.json');
  return S.cursos[alvo];
}
function licoesDoNivel(c, nivel) {
  if (c.nivel !== nivel) return [];
  const out = [];
  c.unidades.forEach(u => u.licoes.forEach(l => out.push({ id: u.slug + '/' + l.slug, unidade: u.slug, l })));
  return out;
}
function textosLicao(l, materna) {
  return l.textos[materna] || Object.values(l.textos)[0] || { titulo: l.slug, explicacao: '' };
}
function nivelAprovado(pr, nivel) { return pr.exames.some(e => e.nivel === nivel && e.aprovado); }
function horasParaNovoExame(pr, nivel) {
  const u = pr.exames.filter(e => e.nivel === nivel).pop();
  if (!u || u.aprovado) return 0;
  const falta = u.em + EXAME_ESPERA_MS - Date.now();
  return falta <= 0 ? 0 : Math.ceil(falta / 3600000);
}

// ---------- fonte (assets/js/fonte.js) ----------
function fonteAtual() {
  const px = S.u?.fonte;
  return FONTES.includes(px) ? px : 18;
}
function aplicarFonte() { document.documentElement.className = 'fonte-' + fonteAtual(); }
document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-fonte]');
  if (!btn) return;
  let i = FONTES.indexOf(fonteAtual()); if (i < 0) i = 1;
  const px = FONTES[Math.max(0, Math.min(FONTES.length - 1, i + parseInt(btn.dataset.fonte, 10)))];
  S.u.fonte = px; salvarPerfil();
  aplicarFonte();
});

// ---------- dados ----------
async function carregarJSON(caminho) {
  // Aberto com dois cliques (file://) o navegador bloqueia fetch(): usa a cópia de dados-offline.js.
  if (location.protocol === 'file:') {
    const d = window.ROMANIK_OFFLINE?.[caminho];
    if (d) return structuredClone(d);
    throw new Error(caminho + ' não está em dados-offline.js: rode python gerar_offline.py');
  }
  const r = await fetch(caminho);
  if (!r.ok) throw new Error(caminho + ' ' + r.status);
  return r.json();
}

// ---------- rotas: uma por página PHP ----------
const ROTAS = {};
let rotaAtual = '';
function ir(rota) {
  if (location.hash.slice(1) === rota) render(); else location.hash = rota;
}
function exigirConfigurado() {
  if (!S.u.materna) { ir('configurar'); return false; }
  return true;
}
function alertaHtml(a) { return a ? `<div class="alerta ${a.tipo}" role="${a.tipo === 'erro' ? 'alert' : 'status'}">${esc(a.texto)}</div>` : ''; }
function render() {
  if (!S.paginas) return; // dados ainda carregando
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  let rota = location.hash.slice(1) || 'inicio';
  if (!ROTAS[rota]) rota = 'inicio';
  const r = ROTAS[rota];
  if (r.guarda && !r.guarda()) return;
  const mudou = rota !== rotaAtual;
  rotaAtual = rota;
  document.documentElement.lang = linguaInterface();
  $('btnLinguas').textContent = t('conta.linguas');
  $('marca').title = t('menu.inicio');
  $('fonteMenos').setAttribute('aria-label', t('fonte.menor'));
  $('fonteMais').setAttribute('aria-label', t('fonte.maior'));
  const flash = S.flash; S.flash = null;
  const { titulo, html } = r.tela(flash);
  document.title = titulo + ' · Romanik';
  main.innerHTML = html;
  rodape();
  r.ligar?.();
  if (mudou) window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);

function rodape() {
  const atual = linguaInterface();
  const emp = S.paginas?._empresa || {};
  $('rodape').innerHTML = `<nav aria-label="Links">
      <a href="#privacidade">${te('rodape.privacidade')}</a>
      <a href="#termos">${te('rodape.termos')}</a>
      <a href="#sobre">${te('rodape.sobre')}</a>
      <a href="#contato">${te('rodape.contato')}</a>
    </nav>
    ${S.u.materna ? '' : `<nav class="linguas-site" aria-label="${te('menu.lingua_site')}">${LINGUAS.map(l =>
      `<a href="#" data-lingua="${l}"${l === atual ? ' aria-current="true"' : ''}>${esc(traduzirChave('lingua.' + l, l))}</a>`).join(' ')}</nav>`}
    <p class="rodape-nome">© ${new Date().getFullYear()} ${esc(emp.nome || 'Romanik')}</p>
    <p class="aviso-nuvem">${te('progresso.local')}</p>`;
  $('rodape').querySelectorAll('[data-lingua]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); local.gravar('lingua', a.dataset.lingua); render();
  }));
}

// ---------- index.php ----------
ROTAS.inicio = {
  guarda: exigirConfigurado,
  tela: () => ({ titulo: t('menu.inicio'), html: `<section class="inicio">
    <h1>Romanik</h1><p class="subtitulo">${te('app.slogan')}</p>
    <div class="grandes">
      <a class="botao-grande traduzir" href="#traduzir"><span class="icone" aria-hidden="true">🔤</span>
        <span class="rotulo">${te('inicio.traduzir')}</span><span class="desc">${te('inicio.traduzir_desc')}</span></a>
      <a class="botao-grande aprender" href="#aprender"><span class="icone" aria-hidden="true">📚</span>
        <span class="rotulo">${te('inicio.aprender')}</span><span class="desc">${te('inicio.aprender_desc')}</span></a>
    </div>
  </section>` }),
};

// ---------- configurar.php (2 passos) ----------
let configMaterna = null;
ROTAS.configurar = {
  tela: flash => {
    const passo = configMaterna ? 2 : 1;
    let corpo;
    if (passo === 1) {
      corpo = `<h2>${te('config.materna')}</h2><div class="escolhas">${LINGUAS.map(l =>
        `<button type="button" class="escolha" data-materna="${l}"><span class="bandeira" aria-hidden="true">${BANDEIRAS[l]}</span><span>${esc(traduzirChave('lingua.' + l, l))}</span></button>`).join('')}</div>`;
    } else {
      const m = configMaterna;
      corpo = `<h2>${esc(traduzirChave('config.alvo', m))}</h2><div class="escolhas">${LINGUAS.filter(l => l !== m).map(l =>
        `<button type="button" class="escolha" data-alvo="${l}"><span class="bandeira" aria-hidden="true">${BANDEIRAS[l]}</span><span>${esc(traduzirChave('lingua.' + l, m))}</span></button>`).join('')}</div>
        <p class="links-form"><button type="button" class="link" id="voltarPasso">${esc(traduzirChave('form.voltar', m))}</button></p>`;
    }
    return { titulo: t('config.titulo'), html: `<h1>${te('config.titulo')}</h1><p class="passo">${te('config.passo', { n: passo })}</p>${alertaHtml(flash)}${corpo}` };
  },
  ligar() {
    main.querySelectorAll('[data-materna]').forEach(b => b.addEventListener('click', () => {
      configMaterna = b.dataset.materna; local.gravar('lingua', configMaterna); render();
    }));
    on('voltarPasso', () => { configMaterna = null; render(); });
    main.querySelectorAll('[data-alvo]').forEach(b => b.addEventListener('click', async () => {
      const u = S.u; u.materna = configMaterna; u.ativa = b.dataset.alvo; prog(u, u.ativa);
      configMaterna = null;
      salvarPerfil(); ir('inicio');
    }));
  },
};

// ---------- minhas línguas (língua materna, língua estudada e letra) ----------
ROTAS.linguas = {
  guarda: exigirConfigurado,
  tela: flash => {
    const u = S.u;
    return { titulo: t('conta.linguas'), html: `<h1>${te('conta.linguas')}</h1>${alertaHtml(flash)}
    <section class="cartao">
      <form class="form" id="fMaterna"><div class="campo"><label for="materna">${te('conta.materna')}</label>
        <select id="materna">${LINGUAS.map(l => `<option value="${l}"${l === u.materna ? ' selected' : ''}>${te('lingua.' + l)}</option>`).join('')}</select></div>
        <button type="submit" class="botao">${te('form.salvar')}</button></form>
      <p><a class="botao secundario" href="#trocar">${te('aprender.trocar')}</a></p></section>
    <section class="cartao"><h2>${te('conta.fonte')}</h2><div class="botoes-linha">
      <button type="button" class="botao" data-fonte="-1">A− <span class="sr-only">${te('fonte.menor')}</span></button>
      <button type="button" class="botao" data-fonte="1">A+ <span class="sr-only">${te('fonte.maior')}</span></button></div></section>` };
  },
  ligar() {
    on('fMaterna', e => {
      e.preventDefault();
      const m = $('materna').value;
      if (!LINGUAS.includes(m) || m === S.u.ativa) { S.flash = { tipo: 'erro', texto: t('erro.mesma_lingua') }; return render(); }
      S.u.materna = m;
      salvarPerfil(); S.flash = { tipo: 'ok', texto: t('aviso.salvo') }; render();
    }, 'submit');
  },
};

// ---------- privacidade.php, termos.php, sobre.php, contato.php ----------
function pagina(nome, chave) {
  return {
    tela: () => ({ titulo: t(chave), html: `<article class="texto-longo cartao"><h1>${te(chave)}</h1>${(S.paginas[linguaInterface()] || S.paginas.pt)[nome] || ''}</article>` }),
  };
}
ROTAS.privacidade = pagina('privacidade', 'pag.privacidade');
ROTAS.termos = pagina('termos', 'pag.termos');
ROTAS.sobre = pagina('sobre', 'pag.sobre');
ROTAS.contato = {
  tela: () => {
    const emp = S.paginas._empresa || {};
    return { titulo: t('pag.contato'), html: `<article class="cartao"><h1>${te('pag.contato')}</h1><p>${te('contato.texto')}</p>
      <p><a class="botao primario" href="mailto:${esc(emp.email)}">✉️ ${esc(emp.email)}</a></p>
      <p>${esc(emp.nome || 'Romanik')} · ${esc(emp.cidade || '')}</p></article>` };
  },
};

// ---------- traduzir.php ----------
const TR = { de: null, para: null, texto: '', resultado: null, erro: '', ocupado: false };
const chaveCota = () => 'trad';
ROTAS.traduzir = {
  guarda: exigirConfigurado,
  tela: () => {
    const u = S.u;
    if (!LINGUAS.includes(TR.de)) TR.de = local.ler('trad-de') || u.materna;
    if (!LINGUAS.includes(TR.para) || TR.para === TR.de) TR.para = local.ler('trad-para') || u.ativa;
    if (TR.para === TR.de) TR.para = TR.de === 'es' ? 'pt' : 'es';
    const op = sel => LINGUAS.map(l => `<option value="${l}"${l === sel ? ' selected' : ''}>${te('lingua.' + l)}</option>`).join('');
    const r = TR.resultado;
    return { titulo: t('traduzir.titulo'), html: `<h1>${te('traduzir.titulo')}</h1>
    <form class="form tradutor" id="fTrad">
      <div class="seletores">
        <div class="campo"><label for="de">${te('traduzir.de')}</label><select id="de">${op(TR.de)}</select></div>
        <button type="button" class="btn-inverter" id="inverter" aria-label="${te('traduzir.inverter')}" title="${te('traduzir.inverter')}">⇄</button>
        <div class="campo"><label for="para">${te('traduzir.para')}</label><select id="para">${op(TR.para)}</select></div>
      </div>
      <div class="campo"><label for="texto" class="sr-only">${te('traduzir.placeholder')}</label>
        <textarea id="texto" maxlength="${TRADUCAO_MAX_CARACTERES}" placeholder="${te('traduzir.placeholder')}" lang="${TR.de}">${esc(TR.texto)}</textarea></div>
      <button type="submit" class="botao primario" id="traduzir"${TR.ocupado ? ' disabled' : ''}>${TR.ocupado ? '…' : te('traduzir.botao')}</button>
    </form>
    ${TR.erro ? `<div class="alerta erro resultado" role="alert">${esc(TR.erro)}</div>` : r ? `<section class="cartao resultado" aria-live="polite">
      <p class="texto-traduzido" lang="${esc(r.para)}">${esc(r.texto)}</p>
      <div class="botoes-linha"><button type="button" class="botao" id="ouvir">🔊 ${te('traduzir.ouvir')}</button>
      <button type="button" class="botao" id="devagar">🐢 ${te('traduzir.devagar')}</button></div></section>` : ''}` };
  },
  ligar() {
    const ler = () => { TR.de = $('de').value; TR.para = $('para').value; TR.texto = $('texto').value; local.gravar('trad-de', TR.de); local.gravar('trad-para', TR.para); };
    on('inverter', () => { ler(); [TR.de, TR.para] = [TR.para, TR.de]; local.gravar('trad-de', TR.de); local.gravar('trad-para', TR.para); TR.resultado = null; TR.erro = ''; render(); });
    on('texto', () => { TR.texto = $('texto').value; }, 'input');
    on('fTrad', async e => {
      e.preventDefault(); ler();
      TR.erro = ''; TR.resultado = null;
      try {
        TR.ocupado = true; render();
        TR.resultado = await traduzir(TR.texto, TR.de, TR.para);
      } catch (err) {
        console.warn(err);
        TR.erro = err === 'linguas' ? t('erro.mesma_lingua') : err === 'texto' ? t('erro.traducao_texto') : err?.code === 'cota' ? t('trad.cota') : t('erro.traducao_indisponivel');
      }
      TR.ocupado = false;
      if (rotaAtual === 'traduzir') render();
    }, 'submit');
    on('ouvir', () => falar(TR.resultado.texto, TR.resultado.para, false));
    on('devagar', () => falar(TR.resultado.texto, TR.resultado.para, true));
  },
};
// Dicionário (palavras), cache deste aparelho e MyMemory, com cota diária por aparelho.
function normalizarTermo(s) {
  s = String(s).replace(/\s+/gu, ' ').trim().toLowerCase();
  return s.replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '');
}
async function traduzir(texto, de, para) {
  texto = texto.trim();
  if (!LINGUAS.includes(de) || !LINGUAS.includes(para) || de === para) throw 'linguas';
  if (!texto || texto.length > TRADUCAO_MAX_CARACTERES) throw 'texto';
  const termo = normalizarTermo(texto);
  const achado = S.dic?.[de + '|' + para]?.[termo];
  if (achado) return { texto: achado, fonte: 'dicionario', para };
  const cache = local.ler('cache-traducao', {});
  const ch = de + '|' + para + '|' + termo;
  if (cache[ch]) return { texto: cache[ch], fonte: 'cache', para };
  if (registros(chaveCota(), 86400000).length >= COTA_TRADUCAO_DIA) throw { code: 'cota' };
  registrarUso(chaveCota()); // conta o pedido na cota do dia
  const traducao = await traduzirMyMemory(texto, de, para);
  const chaves = Object.keys(cache);
  if (chaves.length > 300) delete cache[chaves[0]];
  cache[ch] = traducao; local.gravar('cache-traducao', cache);
  return { texto: traducao, fonte: 'servico', para };
}

// A MyMemory aceita até 500 caracteres por pedido, o mesmo limite de TRADUCAO_MAX_CARACTERES.
// mt=1 e onlyprivate=1 pedem só a tradução automática: a memória pública da MyMemory tem
// traduções erradas enviadas por usuários (ex.: resposta em inglês ao traduzir para espanhol).
async function traduzirMyMemory(texto, de, para) {
  const r = await fetch('https://api.mymemory.translated.net/get?' +
    new URLSearchParams({ q: texto, langpair: VOZES[de] + '|' + VOZES[para], mt: 1, onlyprivate: 1 }));
  const j = await r.json().catch(() => null);
  // A API pode responder HTTP 200 e informar o erro em responseStatus.
  const status = r.ok ? Number(j?.responseStatus) : r.status;
  const traducao = j?.responseData?.translatedText?.trim();
  if (status !== 200 || !traducao) throw { code: status === 429 ? 'cota' : 'servico', status };
  return traducao;
}

// ---------- aprender/index.php ----------
ROTAS.aprender = {
  guarda: exigirConfigurado,
  tela: () => {
    const u = S.u, alvo = u.ativa, c = S.cursos[alvo];
    if (!c) { curso(alvo).then(() => rotaAtual === 'aprender' && render()).catch(e => console.error(e)); return { titulo: t('aprender.titulo'), html: '<p class="carregando">…</p>' }; }
    const pr = prog(u, alvo), nivel = pr.nivel;
    const licoes = licoesDoNivel(c, nivel);
    const aprovado = nivelAprovado(pr, nivel);
    const proximo = NIVEIS[NIVEIS.indexOf(nivel) + 1] ?? null;
    let html = `<div class="cabecalho-aprender"><div>
        <h1>${te('aprender.lingua', { lingua: t('lingua.' + alvo) })}</h1>
        <span class="selo-nivel">${te('aprender.nivel', { nivel })}</span></div>
      <a class="botao secundario" style="width:auto" href="#trocar">⇄ ${te('aprender.trocar')}</a></div>`;
    if (!licoes.length) html += `<div class="alerta info">${te(aprovado && proximo === null ? 'aprender.parabens_fim' : 'aprender.sem_conteudo')}</div>`;
    let anteriorConcluida = true, unidade = null;
    licoes.forEach((l, i) => {
      if (l.unidade !== unidade) {
        if (unidade !== null) html += '</ol></section>';
        unidade = l.unidade;
        html += `<section class="unidade"><h2>${te('unidade.' + unidade)}</h2><ol class="lista-licoes">`;
      }
      const nota = pr.licoes[l.id];
      const concluida = nota !== undefined;
      const liberada = concluida || anteriorConcluida;
      anteriorConcluida = concluida;
      const titulo = esc(textosLicao(l.l, u.materna).titulo);
      html += liberada
        ? `<li><a class="item-licao${concluida ? ' concluida' : ''}" href="#licao" data-licao="${i}">
            <span class="estado" aria-hidden="true">${concluida ? '✅' : '▶️'}</span>
            <span><span class="titulo">${titulo}</span><span class="sub">${concluida ? te('aprender.concluida', { nota }) + ' · ' + te('aprender.repetir') : te('aprender.comecar')}</span></span></a></li>`
        : `<li><div class="item-licao bloqueada" aria-disabled="true"><span class="estado" aria-hidden="true">🔒</span>
            <span><span class="titulo">${titulo}</span><span class="sub">${te('aprender.bloqueada')}</span></span></div></li>`;
    });
    if (unidade !== null) html += '</ol></section>';
    if (licoes.length && c.exame?.length) {
      const todas = licoes.every(l => pr.licoes[l.id] !== undefined);
      const horas = horasParaNovoExame(pr, nivel);
      html += `<section class="exame-caixa cartao"><h2>${te('exame.titulo', { nivel })}</h2>
        ${aprovado ? `<p class="alerta ok">${te('aprender.parabens_fim')}</p>`
          : !todas ? `<p>🔒 ${te('aprender.exame_bloqueado')}</p>`
          : horas > 0 ? `<p>⏳ ${te('aprender.exame_esperar', { horas })}</p>`
          : `<a class="botao primario" href="#exame">${te('aprender.exame', { nivel })}</a>`}</section>`;
    }
    return { titulo: t('aprender.titulo'), html };
  },
  ligar() {
    main.querySelectorAll('[data-licao]').forEach(a => a.addEventListener('click', () => { SES = null; licaoEscolhida = +a.dataset.licao; }));
  },
};

// ---------- aprender/trocar.php ----------
ROTAS.trocar = {
  guarda: exigirConfigurado,
  tela: () => {
    const u = S.u;
    return { titulo: t('aprender.trocar'), html: `<h1>${te('aprender.trocar_titulo')}</h1><p>${te('aprender.trocar_texto')}</p>
      <div class="escolhas">${LINGUAS.filter(l => l !== u.materna).map(l => `<button type="button" data-alvo="${l}" class="escolha${l === u.ativa ? ' ativa' : ''}"${l === u.ativa ? ' aria-current="true"' : ''}>
        <span class="bandeira" aria-hidden="true">${BANDEIRAS[l]}</span><span>${te('lingua.' + l)}</span>
        <span class="extra">${u.niveis?.[l] ? te('aprender.nivel_salvo', { nivel: u.niveis[l] }) : te('aprender.nao_comecou')}</span></button>`).join('')}</div>
      <p class="links-form"><a href="#aprender">${te('form.voltar')}</a></p>` };
  },
  ligar() {
    main.querySelectorAll('[data-alvo]').forEach(b => b.addEventListener('click', async () => {
      const alvo = b.dataset.alvo;
      if (alvo !== S.u.materna) { S.u.ativa = alvo; prog(S.u, alvo); salvarPerfil(); }
      ir('aprender');
    }));
  },
};

// ---------- aprender/licao.php e aprender/exame.php (assets/js/exercicio.js) ----------
let licaoEscolhida = null;
let SES = null;
function novaSessao(modo, exs, extra) {
  return {
    modo, exs: exs.map((e, k) => ({ ...e, id: k, dados: e.tipo === 'ordenar' ? { ...e.dados, palavras: embaralhar(e.dados.palavras) } : e.dados })),
    comecou: false, i: 0, respostas: {}, fim: null, ...extra,
  };
}
ROTAS.licao = {
  guarda: () => {
    if (!exigirConfigurado()) return false;
    const c = S.cursos[S.u.ativa];
    const licoes = c ? licoesDoNivel(c, prog(S.u, S.u.ativa).nivel) : [];
    const i = SES?.modo === 'licao' ? SES.indice : licaoEscolhida;
    const pr = prog(S.u, S.u.ativa);
    const liberada = i !== null && licoes[i] && (i === 0 || pr.licoes[licoes[i - 1].id] !== undefined || pr.licoes[licoes[i].id] !== undefined);
    if (!liberada) { ir('aprender'); return false; }
    if (!SES || SES.modo !== 'licao' || SES.indice !== i) SES = novaSessao('licao', licoes[i].l.exercicios, { indice: i, licao: licoes[i], alvo: S.u.ativa });
    return true;
  },
  tela: () => {
    const s = SES, l = s.licao, tx = textosLicao(l.l, S.u.materna);
    let html = `<p class="passo">${te('unidade.' + l.unidade)} · ${esc(prog(S.u, s.alvo).nivel)}</p><h1>${esc(tx.titulo)}</h1>`;
    if (s.fim) {
      const licoes = licoesDoNivel(S.cursos[s.alvo], prog(S.u, s.alvo).nivel);
      const temProxima = s.indice + 1 < licoes.length;
      html += `<section class="cartao" aria-live="polite"><h2>${te('licao.fim')}</h2><p class="nota-total">${s.fim.nota}%</p>
        ${notasHabHtml(s.fim.habilidades)}<div class="acoes-exercicio">
        ${temProxima ? `<button type="button" class="botao primario" id="proxima">${te('licao.proximo')}</button>` : ''}
        <button type="button" class="botao" id="repetir">${te('aprender.repetir')}</button>
        <a class="botao secundario" href="#aprender">${te('licao.voltar_lista')}</a></div></section>`;
    } else if (!s.comecou) {
      html += `<section class="cartao explicacao"><div class="texto-longo" lang="${esc(S.u.materna)}">${esc(tx.explicacao).replace(/\n/g, '<br>')}</div>
        <button type="button" class="botao primario" id="comecar">${te('licao.entender')}</button></section>`;
    } else html += areaHtml();
    return { titulo: tx.titulo || t('aprender.titulo'), html };
  },
  ligar() {
    const s = SES;
    on('comecar', () => { s.comecou = true; render(); window.scrollTo(0, 0); });
    on('proxima', () => { licaoEscolhida = s.indice + 1; SES = null; render(); window.scrollTo(0, 0); });
    on('repetir', () => { licaoEscolhida = s.indice; SES = null; render(); window.scrollTo(0, 0); });
    if (s.comecou && !s.fim) ligarExercicio();
  },
};
ROTAS.exame = {
  guarda: () => {
    if (!exigirConfigurado()) return false;
    const c = S.cursos[S.u.ativa];
    if (SES?.modo === 'exame' && SES.fim) return true;
    const pr = prog(S.u, S.u.ativa), nivel = pr.nivel;
    const licoes = c ? licoesDoNivel(c, nivel) : [];
    const pode = c?.exame?.length && licoes.length && !nivelAprovado(pr, nivel)
      && licoes.every(l => pr.licoes[l.id] !== undefined) && horasParaNovoExame(pr, nivel) === 0;
    if (!pode) { ir('aprender'); return false; }
    if (!SES || SES.modo !== 'exame') SES = novaSessao('exame', c.exame, { alvo: S.u.ativa, nivel });
    return true;
  },
  tela: () => {
    const s = SES;
    let html = `<h1>${te('exame.titulo', { nivel: s.nivel })} · ${te('lingua.' + s.alvo)}</h1>`;
    if (s.fim) {
      const f = s.fim;
      html += `<section class="cartao" aria-live="polite"><h2>${te('exame.resultado')}</h2><p class="nota-total">${f.total}%</p>
        ${notasHabHtml(f.notas)}${f.notas.fala === null ? `<p class="dica">${te('exame.sem_fala')}</p>` : ''}
        ${f.aprovado ? `<div class="alerta ok">${f.proximo ? te('exame.aprovado', { nivel: f.proximo }) : te('exame.aprovado_final')}</div>`
          : `<div class="alerta erro">${te('exame.reprovado')}</div>`}
        <a class="botao primario" href="#aprender" id="voltarLista">${te('licao.voltar_lista')}</a></section>`;
    } else if (!s.comecou) {
      html += `<section class="cartao"><p>${te('exame.intro')}</p><button type="button" class="botao primario" id="comecar">${te('exame.comecar')}</button></section>`;
    } else html += areaHtml();
    return { titulo: t('exame.titulo', { nivel: s.nivel }), html };
  },
  ligar() {
    const s = SES;
    on('comecar', () => { s.comecou = true; render(); window.scrollTo(0, 0); });
    on('voltarLista', () => { SES = null; });
    if (s.comecou && !s.fim) ligarExercicio();
  },
};
function notasHabHtml(notas) {
  return `<ul class="notas-hab">${HABILIDADES.filter(h => notas[h] !== null).map(h =>
    `<li><span>${te('hab.' + h)}</span><strong>${notas[h]}%</strong></li>`).join('')}</ul>`;
}
function areaHtml() {
  const s = SES;
  return `<div class="progresso-barra" aria-hidden="true"><span id="barra" style="width:${Math.round(100 * s.i / s.exs.length)}%"></span></div>
    <p class="passo" id="contador" aria-live="polite">${te('licao.exercicio', { n: s.i + 1, total: s.exs.length })}</p>
    <div id="exercicios"></div>`;
}
function el(tag, attrs, filhos) {
  const e = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (k === 'texto') e.textContent = v; else if (k === 'classe') e.className = v; else e.setAttribute(k, v);
  });
  (filhos || []).forEach(f => f && e.appendChild(f));
  return e;
}
let falaIndisponivel = false;
function ligarExercicio() {
  const s = SES, ex = s.exs[s.i], d = ex.dados, alvo = s.alvo, modo = s.modo;
  const raiz = $('exercicios');
  const caixa = el('section', { classe: 'cartao exercicio atual', 'aria-label': t('hab.' + ex.habilidade) });
  const estado = { valor: null, pronto: false, semFala: false };
  const acao = el('button', { type: 'button', classe: 'botao primario', disabled: 'disabled', texto: modo === 'licao' ? t('licao.verificar') : t('licao.proximo') });
  const definir = v => {
    estado.valor = v; estado.pronto = v !== null && v !== '';
    if (estado.pronto) acao.removeAttribute('disabled'); else acao.setAttribute('disabled', 'disabled');
  };
  const botoesAudio = texto => {
    const n = el('button', { type: 'button', classe: 'botao', texto: '🔊 ' + t('licao.ouvir') });
    const dv = el('button', { type: 'button', classe: 'botao', texto: '🐢 ' + t('licao.ouvir_devagar') });
    n.addEventListener('click', () => falar(texto, alvo, false));
    dv.addEventListener('click', () => falar(texto, alvo, true));
    return el('div', { classe: 'btn-audio' }, [n, dv]);
  };
  caixa.appendChild(el('p', { classe: 'passo', texto: t('hab.' + ex.habilidade) }));
  const instrucao = ex.instrucao?.[S.u.materna] || Object.values(ex.instrucao || {})[0];
  if (instrucao) caixa.appendChild(el('p', { classe: 'instrucao', texto: instrucao }));

  if (ex.tipo === 'escolha' || ex.tipo === 'ouvir_escolher') {
    if (ex.tipo === 'ouvir_escolher') caixa.appendChild(botoesAudio(d.audio));
    else if (d.texto) caixa.appendChild(el('p', { classe: 'enunciado', lang: alvo, texto: d.texto }));
    const opcoes = el('div', { classe: 'opcoes', role: 'group' });
    (d.opcoes || []).forEach((op, i) => {
      const b = el('button', { type: 'button', classe: 'opcao', 'aria-pressed': 'false', lang: alvo, texto: op });
      b.addEventListener('click', () => {
        opcoes.querySelectorAll('.opcao').forEach(o => o.setAttribute('aria-pressed', 'false'));
        b.setAttribute('aria-pressed', 'true'); definir(String(i));
      });
      opcoes.appendChild(b);
    });
    caixa.appendChild(opcoes);
  }
  if (ex.tipo === 'lacuna' || ex.tipo === 'ouvir_digitar') {
    if (ex.tipo === 'lacuna') caixa.appendChild(el('p', { classe: 'enunciado', lang: alvo, texto: d.texto }));
    else caixa.appendChild(botoesAudio(d.audio));
    const campo = el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', lang: alvo, 'aria-label': t('licao.digite'), placeholder: t('licao.digite') });
    campo.addEventListener('input', () => definir(campo.value.trim()));
    campo.addEventListener('keydown', ev => { if (ev.key === 'Enter' && estado.pronto) acao.click(); });
    caixa.appendChild(campo);
  }
  if (ex.tipo === 'ordenar') {
    const montagem = el('div', { classe: 'montagem', lang: alvo, 'aria-live': 'polite' });
    const escolhidas = [];
    const palavras = el('div', { classe: 'palavras' });
    caixa.appendChild(el('p', { texto: t('licao.toque_palavras') }));
    caixa.appendChild(montagem);
    d.palavras.forEach(p => {
      const b = el('button', { type: 'button', classe: 'palavra', lang: alvo, texto: p });
      b.addEventListener('click', () => {
        escolhidas.push({ palavra: p, botao: b }); b.disabled = true;
        montagem.textContent = escolhidas.map(x => x.palavra).join(' ');
        definir(escolhidas.length === d.palavras.length ? montagem.textContent : null);
      });
      palavras.appendChild(b);
    });
    const apagar = el('button', { type: 'button', classe: 'botao secundario', texto: '⌫ ' + t('licao.apagar') });
    apagar.addEventListener('click', () => {
      const ultima = escolhidas.pop();
      if (ultima) ultima.botao.disabled = false;
      montagem.textContent = escolhidas.map(x => x.palavra).join(' ');
      definir(null);
    });
    caixa.appendChild(palavras); caixa.appendChild(apagar);
  }
  const feedback = el('div', { classe: 'feedback', 'aria-live': 'assertive' });
  const semMicrofone = () => {
    caixa.querySelectorAll('.btn-microfone').forEach(b => b.remove());
    falaIndisponivel = true;
    caixa.insertBefore(el('p', { classe: 'alerta info', texto: t('licao.fala_indisponivel') }), feedback);
    estado.semFala = true; acao.textContent = t('form.continuar'); acao.removeAttribute('disabled');
  };
  if (ex.tipo === 'falar') {
    caixa.appendChild(el('p', { classe: 'enunciado', lang: alvo, texto: d.frase }));
    if (d.traducao) caixa.appendChild(el('p', { classe: 'dica', texto: d.traducao }));
    caixa.appendChild(botoesAudio(d.frase));
  }
  caixa.appendChild(feedback);
  caixa.appendChild(el('div', { classe: 'acoes-exercicio' }, [acao]));

  // Fala: usa o ditado do Claude (capacidade dictation) no lugar do reconhecimento do navegador.
  if (ex.tipo === 'falar') {
    if (falaIndisponivel) semMicrofone();
    else {
      const mic = el('button', { type: 'button', classe: 'botao btn-microfone', texto: '🎤 ' + t('licao.falar') });
      const ouvido = el('p', { classe: 'dica', 'aria-live': 'polite' });
      caixa.insertBefore(mic, feedback); caixa.insertBefore(ouvido, feedback);
      obterDitado().then(dit => {
        if (!dit) { if (SES === s && s.exs[s.i] === ex) semMicrofone(); return; }
        fala.atual = {
          parcial: txt => { ouvido.textContent = t('licao.voce_disse', { texto: txt }); },
          final: txt => {
            if (!txt.trim()) return;
            ouvido.textContent = t('licao.voce_disse', { texto: txt });
            estado.semFala = false;
            acao.textContent = modo === 'licao' ? t('licao.verificar') : t('licao.proximo');
            definir(txt);
            dit.stop().catch(() => {});
          },
          estado: ouvindo => { mic.classList.toggle('ouvindo', ouvindo); mic.textContent = '🎤 ' + t(ouvindo ? 'licao.ouvindo' : 'licao.falar'); },
        };
      });
      mic.addEventListener('click', () => {
        const dit = fala.ditado;
        if (!dit) return;
        if (mic.classList.contains('ouvindo')) { dit.stop().catch(() => {}); return; }
        dit.start().catch(err => {
          if (err?.code === 'not_granted') { fala.ditado = null; semMicrofone(); return; }
          // Não entendeu: pode tentar de novo ou seguir sem nota de Fala, nunca fica preso.
          ouvido.textContent = t('licao.fala_erro');
          if (!estado.pronto) { estado.semFala = true; acao.textContent = t('form.continuar'); acao.removeAttribute('disabled'); }
        });
      });
    }
  }

  let verificado = false;
  acao.addEventListener('click', () => {
    if (estado.semFala && !estado.pronto) { s.respostas[ex.id] = null; return avancar(); }
    if (!estado.pronto) return;
    s.respostas[ex.id] = estado.valor;
    if (modo !== 'licao' || verificado) return avancar();
    verificado = true;
    const certo = corrigir(ex, estado.valor);
    feedback.className = 'feedback alerta ' + (certo ? 'ok' : 'erro');
    feedback.textContent = certo ? t('licao.certo') : t('licao.errado', { resposta: respostaCerta(ex) });
    caixa.querySelectorAll('.opcao, .palavra, input, .btn-microfone, .botao.secundario').forEach(c => { c.disabled = true; });
    acao.textContent = t('licao.proximo');
    acao.focus();
  });
  raiz.appendChild(caixa);
  const foco = raiz.querySelector('input, .opcao, .palavra');
  if (foco && ex.tipo !== 'falar') foco.focus({ preventScroll: true });
}
function avancar() {
  const s = SES;
  fala.atual = null;
  s.i++;
  if (s.i < s.exs.length) { render(); window.scrollTo(0, 0); return; }
  const rs = s.exs.map(ex => s.respostas[ex.id] ?? null);
  const u = S.u, pr = prog(u, s.alvo);
  if (s.modo === 'licao') {
    const nota = notaLicao(s.exs, rs);
    pr.licoes[s.licao.id] = Math.max(nota, pr.licoes[s.licao.id] ?? 0);
    s.fim = { nota, habilidades: notaPorHabilidade(s.exs, rs) };
  } else {
    const notas = notaPorHabilidade(s.exs, rs);
    const r = resultadoExame(notas);
    pr.exames.push({ nivel: s.nivel, total: r.total, ...notas, aprovado: r.aprovado, em: Date.now() });
    if (pr.exames.length > 30) pr.exames.splice(0, pr.exames.length - 30);
    const proximo = NIVEIS[NIVEIS.indexOf(s.nivel) + 1] ?? null;
    if (r.aprovado && proximo && u.niveis[s.alvo] === s.nivel) u.niveis[s.alvo] = proximo;
    s.fim = { ...r, notas, proximo };
  }
  salvarPerfil();
  render(); window.scrollTo(0, 0);
}
// O ditado é um só por página: os ouvintes são ligados uma vez e repassam ao exercício atual.
const fala = { ditado: undefined, atual: null };
async function obterDitado() {
  if (fala.ditado !== undefined) return fala.ditado;
  const d = await window.claude?.use?.('dictation') ?? null;
  if (fala.ditado === undefined) {
    fala.ditado = d;
    if (d) {
      d.onPartial?.(({ text }) => fala.atual?.parcial(text));
      d.onFinal?.(({ text }) => fala.atual?.final(text));
      d.onState?.(({ state }) => fala.atual?.estado(state === 'listening'));
    }
  }
  return fala.ditado;
}

// ---------- início ----------
(async () => {
  carregarPerfil();
  aplicarFonte();
  try {
    [S.lang, S.dic, S.paginas] = await Promise.all([carregarJSON('dados/lang.json'), carregarJSON('dados/dicionario.json'), carregarJSON('dados/paginas.json')]);
  } catch (e) { console.error(e); main.innerHTML = '<div class="alerta erro">Romanik: erro ao carregar os dados.</div>'; return; }
  if (S.u.ativa) curso(S.u.ativa).catch(() => {});
  render();
})();
}
