import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve('dist');
function walk(dir) {
  return fs.readdirSync(dir, {withFileTypes:true}).flatMap(entry => {
    const file = path.join(dir,entry.name);
    return entry.isDirectory() ? walk(file) : [file];
  });
}
const pages = walk(root).filter(file => file.endsWith('.html'));
const canonicalBase = new URL(process.env.SITE_URL || 'https://www.umbral-browser.org');
const sitemap = fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
assert.equal((sitemap.match(/<loc>/g)||[]).length,30,'sitemap must include each localized page once');
assert.equal(new Set([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1])).size,30);
assert.match(fs.readFileSync(path.join(root,'robots.txt'),'utf8'), /Sitemap: https?:\/\/[^\s]+\/sitemap\.xml/);
assert.equal(pages.length,30,'Expected 10 pages in each of three languages.');
let links = 0;
for (const file of pages) {
  const html=fs.readFileSync(file,'utf8');
  const relative=path.relative(root,file).split(path.sep).join('/');
  const lang=relative.startsWith('en/')?'en':relative.startsWith('ca/')?'ca':'es';
  assert.match(html,new RegExp(`<html lang="${lang}"`),relative);
  assert.equal((html.match(/<h1\b/g)||[]).length,1,relative+' must have one h1');
  assert.match(html, /id="main-content"/, relative+' must provide skip target');
  const route = '/' + relative.replace(/index\.html$/, '');
  const canonical = new URL(route, canonicalBase).href;
  assert.ok(html.includes('rel="canonical" href="'+canonical+'"'),relative+' incorrect canonical');
  assert.ok(sitemap.includes('<loc>'+canonical+'</loc>'),relative+' missing in sitemap');
  assert.ok(html.includes('rel="sitemap" href="/sitemap.xml"'),relative+' sitemap link missing');
  assert.doesNotMatch(html, /github\.com\/Martin08ABM\/umbral-browser/i,relative+' old repo namespace');
  assert.doesNotMatch(html, /(?:ZIP experimental|experimental Windows ZIP|experimental ZIP|últimos siete días UTC|last seven UTC days|últims set dies UTC)/i,relative+' outdated claim');
  assert.equal((html.match(/hreflang="(?:es|en|ca)"/g)||[]).length,6,relative+' needs alternate and picker links');
  const downloadsPage = /^(?:(?:en|ca)\/)?(?:install\/)?index\.html$/.test(relative);
  const resolver = /<script\b[^>]*src="\/download\.js"[^>]*><\/script>/g;
  assert.equal((html.match(resolver)||[]).length, downloadsPage ? 1 : 0, relative+' download resolver');
  const otherHtml=html.replace(resolver,'');
  const scripts = [...otherHtml.matchAll(/<script\b[^>]*><\/script>/g)].map(match => match[0]);
  assert.ok(scripts.length <= 1, relative+' must not include other scripts');
  const expectAnalytics=process.env.PUBLIC_UMAMI_ENABLED === 'true' && Boolean(process.env.PUBLIC_UMAMI_WEBSITE_ID?.trim());
  assert.equal(scripts.length,expectAnalytics?1:0,relative+' analytics must be explicit opt-in');
  assert.equal((otherHtml.match(/<script\b/g)||[]).length, scripts.length, relative+' contains unexpected scripts');
  if (scripts.length) {
    assert.match(scripts[0], /\bdefer\b/);
    assert.match(scripts[0], /src="https:\/\/stats\.umbral-browser\.org\/script\.js"/);
    assert.match(scripts[0], /data-website-id="[^" ]+"/);
    assert.match(scripts[0], /data-domains="umbral-browser\.org,www\.umbral-browser\.org"/);
  }
  if (/^(?:(?:en|ca)\/)?index\.html$/.test(relative)) {
    assert.match(html, /href="#probar" class="button primary"/, relative+' front-page download CTA missing');
  }
  if(downloadsPage) for(const platform of ['linux-flatpak','windows-exe']) {
    assert.ok([...html.matchAll(/<a\b[^>]*>/g)].some(match=>match[0].includes('data-umbral-download="'+platform+'"') && match[0].includes('data-umami-event-platform="'+platform+'"')),relative+' missing download event marker '+platform);
  }
  if (downloadsPage) {
    for (const platform of ['linux-flatpak','windows-exe']) {
      const links = [...html.matchAll(/<a\b[^>]*>/g)].map(match=>match[0]);
      assert.ok(links.some(link=>link.includes('href="https://github.com/Umbral-Browser/umbral-browser/releases/latest"') && link.includes(`data-umbral-download="${platform}"`)), relative+' must link to the current release for '+platform);
    }
  }
  assert.doesNotMatch(html, /releases\/latest\/download\/umbral-(?:linux|windows)-x86_64/, relative+' contains a stale asset URL');
  const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(new Set(ids).size,ids.length,relative+' has duplicate IDs');
  for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
    const raw=match[1].replaceAll('&amp;','&');
    if (/^(?:https?:|mailto:|data:)/.test(raw)) continue;
    const [pathname,hash]=raw.split('#');
    let target=pathname ? (pathname.startsWith('/')?path.join(root,pathname):path.resolve(path.dirname(file),pathname)) : file;
    if (fs.existsSync(target)&&fs.statSync(target).isDirectory()) target=path.join(target,'index.html');
    assert.ok(fs.existsSync(target),`${relative}: missing target ${raw}`);
    if(hash&&target.endsWith('.html')) {
      const targetHTML=target===file?html:fs.readFileSync(target,'utf8');
      assert.ok(targetHTML.includes(`id="${hash}"`),`${relative}: missing anchor ${raw}`);
    }
    links++;
  }
  for (const image of html.matchAll(/<img\b[^>]*>/g)) assert.match(image[0],/\balt="[^"]*"/,relative+' has image without alt');
}
const content=JSON.parse(fs.readFileSync('src/content/pages.json','utf8'));
const expected=Object.keys(content.es).sort();
for (const lang of ['en','ca']) assert.deepEqual(Object.keys(content[lang]).sort(),expected);
for (const [lang,localized] of Object.entries(content)) for (const [slug,page] of Object.entries(localized)) {
 assert.ok(page.title&&page.intro&&page.sections.length,`${lang}/${slug} empty`);
 assert.ok(page.sections.every(s=>s.heading&&s.paragraphs.every(Boolean)),`${lang}/${slug} incomplete`);
}
console.log(`Verified ${pages.length} HTML pages, ${links} local links/resources, anchors, metadata, translation coverage and analytics script.`);
