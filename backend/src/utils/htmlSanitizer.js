import sanitizeHtml from 'sanitize-html';

// Message HTML is sanitized when stored and again when read. No scripts, styles,
// images, forms or event handlers survive. Links open safely in a new tab.
const OPTIONS = {
  allowedTags: [
    'p', 'br', 'div', 'span', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'sub', 'sup',
    'ul', 'ol', 'li', 'blockquote', 'a', 'h1', 'h2', 'h3', 'pre', 'code', 'hr',
  ],
  allowedAttributes: { a: ['href', 'title', 'rel', 'target'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesAppliedToAttributes: ['href'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }),
  },
};

export const sanitizeMessageHtml = (html) => sanitizeHtml(String(html ?? ''), OPTIONS);

const ENTITIES = { '&nbsp;': ' ', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&amp;': '&' };
const decodeEntities = (text) => text.replace(/&(nbsp|lt|gt|quot|#39|amp);/g, (match) => ENTITIES[match] ?? match);

export function htmlToText(html) {
  const withBreaks = String(html ?? '')
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-3]|blockquote|pre)\s*>/gi, '\n');
  const stripped = sanitizeHtml(withBreaks, { allowedTags: [], allowedAttributes: {} });
  return decodeEntities(stripped).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export const textToHtml = (text) =>
  sanitizeHtml(
    String(text ?? '')
      .split(/\n{2,}/)
      .map((paragraph) => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`)
      .join(''),
    { ...OPTIONS, allowedTags: ['p', 'br'] },
  );

export const buildSnippet = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
