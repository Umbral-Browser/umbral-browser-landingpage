import type { APIRoute } from 'astro';
import { languages } from '../i18n';
import { pagePath, pageSlugs } from '../content/navigation';

export const GET: APIRoute = ({ site }) => {
  if (!site) throw new Error('SITE_URL is required');
  const pages = ['', ...pageSlugs] as const;
  const xmlEscape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const urls = languages.flatMap(({ code }) => pages.map(page => {
    const url = xmlEscape(new URL(pagePath(code, page), site).href);
    const alternates = languages.map(language =>
      `<xhtml:link rel="alternate" hreflang="${language.code}" href="${xmlEscape(new URL(pagePath(language.code, page), site).href)}"/>`
    ).join('');
    return `<url><loc>${url}</loc>${alternates}<xhtml:link rel="alternate" hreflang="x-default" href="${xmlEscape(new URL(pagePath('es', page), site).href)}"/></url>`;
  })).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
