import * as cheerio from "cheerio";

export interface TocItem {
  id: string;
  text: string;
  level: number;
}

export function generateToc(html: string): TocItem[] {
  const $ = cheerio.load(html);
  const toc: TocItem[] = [];

  $("h2, h3").each((_, el) => {
    const $el = $(el);
    const text = $el.text().trim();
    const tagName = String($el.prop("tagName") || "").toLowerCase();
    const level = tagName === "h2" ? 2 : 3;
    
    // Generate ID if not present
    let id = $el.attr("id");
    if (!id) {
      id = text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    }

    if (id && text) {
      toc.push({ id, text, level });
    }
  });

  return toc;
}

export function injectIdsInContent(html: string): string {
  const $ = cheerio.load(html); // default is full page, but for fragment use load(html, null, false) if needed? 
  // cheerio.load wraps in html/body. We just want the body content usually.
  // actually cheerio.load is fine, we can extract body.html() later or use fragment mode.
  // For partial HTML:
  const $cheerio = cheerio.load(html, { xmlMode: false }, false); // Use strict xmlMode? No.
  // Actually, cheerio.load(html) creates a full document. 
  // For fragments: cheerio.load(html, null, false) is deprecated in some versions or behaves differently.
  // Let's use simple load and extract body.
  
  const $doc = cheerio.load(html);
  
  $doc("h2, h3").each((_, el) => {
    const $el = $doc(el);
    if (!$el.attr("id")) {
      const text = $el.text().trim();
      const id = text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      $el.attr("id", id);
    }
  });

  // Return the modified HTML. 
  // If the input was a fragment, $doc.body().html() returns it.
  // If input was full html, it returns full html.
  // Assuming 'content' is just the article body (fragment).
  const bodyHtml = $doc("body").html();
  return bodyHtml || html;
}
