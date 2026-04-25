import sanitizeHtml from 'sanitize-html'

const sanitizeOptions: sanitizeHtml.IOptions = {
  allowedTags: [
    'div',
    'section',
    'article',
    'span',
    'p',
    'br',
    'hr',
    'h1',
    'h2',
    'h3',
    'h4',
    'strong',
    'em',
    'b',
    'i',
    'small',
    'ul',
    'ol',
    'li',
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
    'img',
    'figure',
    'figcaption',
  ],
  allowedAttributes: {
    '*': ['class', 'id'],
    img: ['src', 'alt', 'width', 'height', 'loading'],
    td: ['colspan', 'rowspan', 'data-winner', 'data-highlight'],
    th: ['colspan', 'rowspan', 'data-item'],
  },
  allowedSchemesByTag: { img: ['https', 'http'] },
}

export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, sanitizeOptions)
}
