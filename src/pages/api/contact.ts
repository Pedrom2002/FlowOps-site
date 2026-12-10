// POST /api/contact: recebe o formulário de contacto e envia-o por email (Resend).
// Proteções: mesma origem, tamanho máximo, honeypot, limite de pedidos por IP, Cloudflare Turnstile.
// Funciona com JavaScript (resposta JSON) e sem JavaScript (redireciona para /contacto/obrigado ou /contacto/erro).
import type { APIRoute } from 'astro';
import {
  CONTACT_DRY_RUN,
  CONTACT_FROM_EMAIL,
  CONTACT_TO_EMAIL,
  RESEND_API_KEY,
  TURNSTILE_SECRET_KEY,
} from 'astro:env/server';
import { DOMAIN } from '../../../site.config.mjs';
import { MAX_BODY_BYTES, buildEmail, isHoneypotFilled, memoryRateLimit, validateContact, type FieldErrors } from '../../lib/contact';

export const prerender = false;

type Reason = 'origem' | 'tamanho' | 'limite' | 'validacao' | 'verificacao' | 'envio' | 'configuracao';
const messages: Record<Reason, string> = {
  origem: 'Pedido inválido.',
  tamanho: 'A mensagem é demasiado longa.',
  limite: 'Recebemos vários pedidos seguidos. Aguarde um minuto e tente outra vez.',
  validacao: 'Há campos por preencher ou com erros.',
  verificacao: 'Não foi possível confirmar que é uma pessoa. Atualize a página e tente outra vez.',
  envio: 'Não conseguimos enviar a mensagem agora. Tente outra vez ou fale connosco pelo WhatsApp.',
  configuracao: 'O formulário ainda não está disponível. Fale connosco pelo WhatsApp.',
};
const status: Record<Reason, number> = { origem: 403, tamanho: 413, limite: 429, validacao: 400, verificacao: 400, envio: 502, configuracao: 503 };

// Em produção, nunca fingir que enviou. Se o envio estiver simulado (CONTACT_DRY_RUN) ou o segredo do Turnstile
// for um dos de teste (aceitam qualquer token), o formulário recusa o pedido e encaminha para o WhatsApp,
// em vez de confirmar ao cliente uma mensagem que nunca chegaria a ninguém.
const PRODUCTION = process.env.VERCEL_ENV === 'production';
const TEST_SECRET = /^[123]x0000/;


export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  const wantsJson = (request.headers.get('accept') ?? '').includes('application/json');
  const ok = () =>
    wantsJson ? Response.json({ ok: true }, { headers: noStore }) : Response.redirect(new URL('/contacto/obrigado', url), 303);
  const fail = (reason: Reason, errors?: FieldErrors) =>
    wantsJson
      ? Response.json({ ok: false, reason, message: messages[reason], errors }, { status: status[reason], headers: noStore })
      : Response.redirect(new URL(`/contacto/erro?motivo=${reason}`, url), 303);

  // 0. Configuração de teste em produção: recusar, e deixar o erro no log para ser visto.
  if (PRODUCTION && (CONTACT_DRY_RUN || TEST_SECRET.test(TURNSTILE_SECRET_KEY ?? ''))) {
    console.error('[contacto] configuração de teste em produção: CONTACT_DRY_RUN ligado ou chave de teste do Turnstile');
    return fail('configuracao');
  }

  // 1. Mesma origem (o browser envia sempre Origin num POST). O Astro já recusa pedidos de outra origem
  //    (security.checkOrigin, declarado no astro.config.mjs); esta verificação fica como segunda barreira.
  const origin = request.headers.get('origin');
  if (origin && hostOf(origin) !== url.host) return fail('origem');

  // 2. Tamanho: o Content-Length é só um aviso antecipado; o limite real é aplicado ao ler o corpo,
  //    porque um pedido "chunked" não traz Content-Length.
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > MAX_BODY_BYTES) return fail('tamanho');
  const body = await readBody(request, MAX_BODY_BYTES);
  if (body === 'grande') return fail('tamanho');

  let form: FormData;
  try {
    form = await new Response(body, { headers: { 'content-type': request.headers.get('content-type') ?? '' } }).formData();
  } catch {
    return fail('validacao');
  }

  // 3. Honeypot: finge que correu bem, sem enviar nada.
  if (isHoneypotFilled(form)) return ok();

  // 4. Limite de pedidos por IP.
  // Na Vercel o clientAddress vem do x-forwarded-for definido pela própria plataforma (não pelo cliente).
  // Limite em memória: por instância da função, por isso é uma salvaguarda e não um limite global.
  const ip = clientAddress || 'desconhecido';
  if (!memoryRateLimit(ip)) return fail('limite');

  // 5. Validação dos campos.
  const result = validateContact(form);
  if (!result.ok) return fail('validacao', result.errors);

  // 6. Cloudflare Turnstile.
  if (!TURNSTILE_SECRET_KEY) {
    if (!import.meta.env.DEV) return fail('configuracao');
  } else {
    const token = String(form.get('cf-turnstile-response') ?? '');
    if (!token || !(await verifyTurnstile(token, TURNSTILE_SECRET_KEY, ip, url.hostname))) return fail('verificacao');
  }

  // 7. Envio (ou simulação).
  const email = buildEmail(result.data);
  if (CONTACT_DRY_RUN || !RESEND_API_KEY) {
    if (!CONTACT_DRY_RUN && !import.meta.env.DEV) return fail('configuracao');
    console.log('[contacto] envio simulado:', email.subject);
    return ok();
  }
  if (!CONTACT_TO_EMAIL || !CONTACT_FROM_EMAIL) return fail('configuracao');
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: CONTACT_FROM_EMAIL, to: [CONTACT_TO_EMAIL], subject: email.subject, text: email.text, html: email.html }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error('[contacto] Resend respondeu', res.status, (await res.text()).slice(0, 300));
      return fail('envio');
    }
  } catch (e) {
    console.error('[contacto] erro no envio', e);
    return fail('envio');
  }
  return ok();
};

// Qualquer outro método: 405.
export const ALL: APIRoute = () => new Response('Método não permitido.', { status: 405, headers: { Allow: 'POST' } });

const noStore = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

/** Host de um cabeçalho Origin; null se não for um URL (ex.: "null", enviado por iframes isolados). */
function hostOf(origin: string) {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

/** Lê o corpo até `max` bytes. Acima disso para de ler e devolve 'grande'. */
async function readBody(request: Request, max: number): Promise<Uint8Array<ArrayBuffer> | 'grande'> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      return 'grande';
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

// O widget é desenhado com action 'contact' (ver Contact.astro). Um token só vale se foi emitido para esta
// ação e num destes endereços: impede reaproveitar tokens obtidos noutra página ou noutro site com a mesma chave.
const TURNSTILE_ACTION = 'contact';
const allowedHostnames = (requestHost: string) => new Set([requestHost, DOMAIN, `www.${DOMAIN}`]);

async function verifyTurnstile(token: string, secret: string, ip: string, requestHost: string) {
  try {
    const body = new FormData();
    body.append('secret', secret);
    body.append('response', token);
    if (ip !== 'desconhecido') body.append('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body, signal: AbortSignal.timeout(6000) });
    const data = (await res.json()) as { success?: boolean; hostname?: string; action?: string; 'error-codes'?: string[] };
    if (data.success !== true) return false;
    // As chaves de teste da Cloudflare respondem com um hostname e uma ação fictícios: só se verificam com chaves reais
    // (em produção as chaves de teste já são recusadas no passo 0).
    if (TEST_SECRET.test(secret)) return true;
    if (data.action !== TURNSTILE_ACTION || !data.hostname || !allowedHostnames(requestHost).has(data.hostname)) {
      console.error('[contacto] token Turnstile de outra origem', { hostname: data.hostname, action: data.action });
      return false;
    }
    return true;
  } catch (e) {
    console.error('[contacto] erro na verificação Turnstile', e);
    return false;
  }
}
