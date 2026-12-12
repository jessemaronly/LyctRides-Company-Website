const pages = require('./seo-pages.json');
const sharedPages = ['article.html', 'booking.html', 'brand-preview.html', 'holding.html'];

function localizedPageFiles(pageConfig = pages) {
  return Object.keys(pageConfig).map(file => [file, 'zh-cn/' + file]);
}

// Skip comments and raw-text elements when scanning for actual HTML tags.
const htmlTag = /<!--[\s\S]*?-->|<(script|style|textarea|title)(?=[\s>])(?:"[^"]*"|'[^']*'|[^'"<>])*?>[\s\S]*?<\/\1\s*>|<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^'"<>])*)>/gi;

function elements(source, tag) {
  const found = [];
  const open = [];
  for (const match of source.matchAll(htmlTag)) {
    const [markup, , closing, name, attributes] = match;
    if (name?.toLowerCase() !== tag) continue;
    if (!closing) {
      const element = { attributes, start: match.index, contentStart: match.index + markup.length };
      open.push(element);
      found.push(element);
    } else if (open.length) {
      const element = open.pop();
      element.contentEnd = match.index;
      element.end = match.index + markup.length;
      element.content = source.slice(element.contentStart, element.contentEnd);
    }
  }
  return found.filter(element => element.end !== undefined);
}

function attribute(element, name) {
  const attributes = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  for (const [, key, doubleQuoted, singleQuoted, unquoted] of element.attributes.matchAll(attributes)) {
    if (key.toLowerCase() === name) return doubleQuoted ?? singleQuoted ?? unquoted ?? '';
  }
}

function priceMarkers(source) {
  return elements(source, 'span').flatMap(span => {
    const type = attribute(span, 'data-price-from');
    const locale = attribute(span, 'data-price-as-of');
    return type === undefined && locale === undefined ? [] : [{ ...span, type, locale }];
  });
}

module.exports = { htmlTag, elements, attribute, priceMarkers, localizedPageFiles, sharedPages };
