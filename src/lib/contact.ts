// Lógica do formulário de contacto, sem dependências do servidor (testável isoladamente).
import { z } from 'astro/zod';
import { BRAND_NAME } from '../../site.config.mjs';

export const MAX_BODY_BYTES = 20_000;

// Caracteres invisíveis que não fazem sentido num formulário: controlo (quebras de linha, NUL, ESC…) e marcas de
// direção do texto (podem disfarçar o que se lê, ex.: U+202E). Nos campos de uma linha (que vão para o assunto do
// email) trocam-se por um espaço; na mensagem mantêm-se só as quebras de linha e as tabulações.
const BIDI = String.raw`\u202A-\u202E\u2066-\u2069`;
const oneLine = (s: string) => s.replace(new RegExp(`[\\p{Cc}${BIDI}]+`, 'gu'), ' ').replace(/ {2,}/g, ' ');
const multiLine = (s: string) =>
  s.replace(/\r\n?/g, '\n').replace(new RegExp(`[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F${BIDI}]`, 'gu'), '');

const text = (min: number, max: number, message: string, clean = oneLine) =>
  z.string({ error: message }).transform(clean).pipe(z.string().trim().min(min, { error: message }).max(max, { error: `Máximo de ${max} caracteres.` }));

export const contactSchema = z.object({
  nome: text(2, 100, 'Indique o seu nome.'),
  negocio: z.string().transform(oneLine).pipe(z.string().trim().max(120, { error: 'Máximo de 120 caracteres.' })).default(''),
  telemovel: z
    .string({ error: 'Indique um número de telemóvel válido.' })
    .trim()
    .transform((v) => v.replace(/[\s().-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{9,15}$/, { error: 'Indique um número de telemóvel válido.' })),
  mensagem: text(10, 2000, 'Escreva uma mensagem com pelo menos 10 caracteres.', multiLine),
  consentimento: z.literal('on', { error: 'É preciso aceitar a Política de Privacidade para lhe podermos responder.' }),
});

export type ContactData = z.infer<typeof contactSchema>;
export type FieldErrors = Partial<Record<keyof ContactData, string>>;

export function validateContact(form: FormData): { ok: true; data: ContactData } | { ok: false; errors: FieldErrors } {
  const raw = Object.fromEntries(
    (['nome', 'negocio', 'telemovel', 'mensagem', 'consentimento'] as const).map((k) => [k, form.get(k) ?? undefined]),
  );
  const parsed = contactSchema.safeParse(raw);
  if (parsed.success) return { ok: true, data: parsed.data };
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path[0] as keyof ContactData;
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}

/** Bots preenchem o campo escondido "website". */
export const isHoneypotFilled = (form: FormData) => String(form.get('website') ?? '').trim() !== '';

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function buildEmail(d: ContactData) {
  const subject = `Novo contacto pelo site: ${d.negocio || d.nome}`.slice(0, 150);
  const textBody = [
    `Novo pedido de contacto pelo site da ${BRAND_NAME}.`,
    '',
    `Nome: ${d.nome}`,
    `Negócio: ${d.negocio || 'não indicado'}`,
    `Telemóvel: ${d.telemovel}`,
    '',
    'Mensagem:',
    d.mensagem,
    '',
    'Consentimento RGPD: aceite.',
  ].join('\n');
  const row = (k: string, v: string) => `<tr><td style="padding:4px 12px 4px 0;color:#4B5B57">${k}</td><td style="padding:4px 0"><strong>${escapeHtml(v)}</strong></td></tr>`;
  const html = `<div style="font-family:Arial,sans-serif;color:#0F1F1C;line-height:1.5">
<p>Novo pedido de contacto pelo site da ${BRAND_NAME}.</p>
<table>${row('Nome', d.nome)}${row('Negócio', d.negocio || 'não indicado')}${row('Telemóvel', d.telemovel)}</table>
<p style="margin-top:16px;color:#4B5B57">Mensagem:</p>
<p style="white-space:pre-wrap">${escapeHtml(d.mensagem)}</p>
<p style="color:#4B5B57;font-size:13px">Consentimento RGPD: aceite.</p></div>`;
  return { subject, text: textBody, html };
}

/** Limite de pedidos em memória: vale por instância da função na Vercel, por isso é uma salvaguarda e não um limite global. */
const hits = new Map<string, number[]>();
export function memoryRateLimit(key: string, limit = 5, windowMs = 60_000, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length <= limit;
}
