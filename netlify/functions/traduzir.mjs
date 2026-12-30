// Recebe { texto, de, para } do app e chama o Azure Translator.
// A chave fica só aqui no servidor (variáveis de ambiente), nunca no app.js.
const LINGUAS = ['es', 'pt', 'fr', 'it'];
const MAX_CARACTERES = 500;
const responder = (status, corpo) => Response.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });

export default async req => {
  if (req.method !== 'POST') return responder(405, { erro: 'metodo' });
  const chave = process.env.AZURE_TRANSLATOR_KEY;
  const regiao = process.env.AZURE_TRANSLATOR_REGION;
  if (!chave) { console.error('Falta AZURE_TRANSLATOR_KEY'); return responder(503, { erro: 'sem_chave' }); }

  let dados;
  try { dados = await req.json(); } catch { return responder(400, { erro: 'pedido' }); }
  const { de, para } = dados ?? {};
  const texto = typeof dados?.texto === 'string' ? dados.texto.trim() : '';
  if (!LINGUAS.includes(de) || !LINGUAS.includes(para) || de === para) return responder(400, { erro: 'linguas' });
  if (!texto || texto.length > MAX_CARACTERES) return responder(400, { erro: 'texto' });

  const url = 'https://api.cognitive.microsofttranslator.com/translate?' +
    new URLSearchParams({ 'api-version': '3.0', from: de, to: para });
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': chave,
        ...(regiao ? { 'Ocp-Apim-Subscription-Region': regiao } : {}),
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify([{ text: texto }]),
      signal: AbortSignal.timeout(8000),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) {
      console.error('Azure', r.status, j?.error?.code, j?.error?.message);
      // 403001: acabou a cota grátis do mês.
      return j?.error?.code === 403001 ? responder(429, { erro: 'cota' }) : responder(502, { erro: 'servico' });
    }
    const traducao = j?.[0]?.translations?.[0]?.text;
    return traducao ? responder(200, { traducao }) : responder(502, { erro: 'servico' });
  } catch (e) {
    console.error('Azure', e);
    return responder(502, { erro: 'servico' });
  }
};

// No máximo 20 pedidos por minuto de cada pessoa, para proteger a cota grátis.
export const config = {
  path: '/api/traduzir',
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
