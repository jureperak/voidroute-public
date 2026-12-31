// Builds en/index.html from index.html: node tools/build-en.mjs
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
let page = readFileSync(new URL("index.html", root), "utf8").replaceAll("\r\n", "\n");

const TITLE = "Web development and automation studio in Croatia | voidroute";
const DESCRIPTION = "Websites for small businesses, process automation, eInvoicing help and practical AI. Get in touch for a quote.";

function swap(from, to) {
  const next = page.replace(from, () => to);
  if (next === page) throw new Error(`Not found in index.html: ${from}`);
  page = next;
}
const meta = (key, value) => swap(new RegExp(`(?<=<meta (?:name|property)="${key}" content=")[^"]*`), value);

// Head
swap('<html lang="hr">', '<html lang="en">');
swap(/(?<=<title>)[^<]*/, TITLE);
swap('<link rel="canonical" href="https://voidroute.dev/">', '<link rel="canonical" href="https://voidroute.dev/en/">');
meta("description", DESCRIPTION);
meta("og:url", "https://voidroute.dev/en/");
meta("og:title", TITLE);
meta("og:description", DESCRIPTION);
meta("og:locale", "en_US");
meta("og:locale:alternate", "hr_HR");
meta("twitter:title", TITLE);
meta("twitter:description", DESCRIPTION);

// English needs no Croatian letters, so that font file isn't worth preloading
swap(/<link rel="preload" href="[^"]*outfit-latin-ext[^>]*>\n/, "");

// Texts, collected so the structured data can reuse them
const plain = (html) => html.replaceAll("&quot;", '"').replaceAll("&amp;", "&");
const english = new Map([
  ["Development studio: web stranice, automatizacija procesa, eRačun i AI integracija.", "Development studio: websites, process automation, eInvoicing and AI integration."],
  ["Web stranice za male firme i obrtnike", "Websites for small businesses and trades"],
  ["Jasna web stranica za male firme i obrtnike, prilagođena mobitelu i tražilicama.", "A clear website for small businesses and trades, built for phones and search engines."],
  ["Automatizacija procesa", "Process automation"],
  ["Automatizacija ručnog unosa podataka i ponavljajućeg posla u uredu.", "Automation of manual data entry and repetitive office work."],
  ["Pomoć s eRačunom", "Help with eInvoicing"],
  ["Postavljanje, uvoz i integracija eRačuna s postojećim programom za fakturiranje.", "eInvoicing setup, import and integration with your existing invoicing software."],
  ["AI integracija", "AI integration"],
  ["Praktične AI funkcije ugrađene u postojeći tok rada.", "Practical AI features built into the way you already work."],
]);
page = page.replace(/ data-hr="([^"]*)" data-en="([^"]*)"([^>]*)>([^<]*)/g, (_, hr, en, rest) => {
  if (!en) throw new Error(`No English text for: ${hr}`);
  english.set(plain(hr), plain(en));
  return `${rest}>${en}`;
});
if (page.includes("data-hr=")) throw new Error("A text has data-hr without data-en right after it");

// Structured data
page = page.replace(/(<script type="application\/ld\+json">\n)([\s\S]*?)(\n<\/script>)/, (_, open, json, close) => {
  const data = JSON.parse(json, (key, value) => {
    if (["name", "description", "text"].includes(key) && value !== "voidroute") {
      if (!english.has(value)) throw new Error(`No English text for the structured data: ${value}`);
      return english.get(value);
    }
    return key === "areaServed" ? undefined : value;
  });
  return open + JSON.stringify(data, null, 2) + close;
});

// Labels and the language link
swap("Preskoči na sadržaj", "Skip to content");
swap("voidroute, početna", "voidroute, home");
swap("Glavna navigacija", "Main navigation");
for (let i = 0; i < 2; i++) swap('href="/en/" hreflang="en" lang="en" aria-label="English (EN)">EN<', 'href="/" hreflang="hr" lang="hr" aria-label="Hrvatski (HR)">HR<');

swap("<!DOCTYPE html>", "<!DOCTYPE html>\n<!-- Generated from ../index.html by tools/build-en.mjs. Don't edit. -->");
writeFileSync(new URL("en/index.html", root), page);
console.log("en/index.html built");
