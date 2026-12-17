/**
 * Reads a sitemap over HTTP and follows a sitemap index to its children, so the SEO checks
 * and the IndexNow submitter see the same URLs whether the site publishes one flat sitemap
 * or an index (…/sitemap.xml -> /sitemap-pages-lv.xml, /sitemap-tutorial-lv.xml, …).
 */

const text = async (url) => {
  const res = await fetch(url, { headers: { Connection: 'close' } })
  if (res.status !== 200) throw new Error(`${url}: HTTP ${res.status}`)
  return res.text()
}

export async function readSitemapXml(base, sitemapPath = '/sitemap.xml') {
  const root = sitemapPath.startsWith('http') ? sitemapPath : `${base.replace(/\/+$/, '')}${sitemapPath}`
  const first = await text(root)
  if (!/<sitemapindex/.test(first)) return { xml: first, children: [], root }
  const origin = base.replace(/\/+$/, '')
  const children = [...first.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].replaceAll('&amp;', '&'))
  // The children are listed with the site's own origin, so a run against localhost follows
  // the same paths there instead of crawling the live site by accident.
  let xml = ''
  for (const child of children) xml += `\n${await text(origin + new URL(child).pathname)}`
  return { xml, children, root }
}
