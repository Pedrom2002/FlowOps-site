// /.well-known/security.txt (RFC 9116): diz a quem encontrar uma falha de segurança no site como nos avisar.
// Só é gerado quando houver email de contacto (src/content/settings.json → contacts.email); até lá não existe.
// Validade de um ano a contar do build: cada publicação renova-a.
import type { APIRoute, GetStaticPaths } from 'astro';
import { getSettings } from '../../lib/site';

export const getStaticPaths = (async () => {
  const { contacts } = await getSettings();
  return contacts.email ? [{ params: { file: 'security.txt' }, props: { email: contacts.email } }] : [];
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props, site }) => {
  const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
  expires.setUTCHours(0, 0, 0, 0);
  const body = [
    `Contact: mailto:${props.email}`,
    `Expires: ${expires.toISOString()}`,
    'Preferred-Languages: pt, en',
    `Canonical: ${new URL('/.well-known/security.txt', site).href}`,
    '',
  ].join('\n');
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
