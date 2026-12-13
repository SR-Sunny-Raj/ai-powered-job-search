const namedEntities: Record<string, string> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  nbsp: ' ',
  quot: '"',
};

function decodeHtmlEntities(value: string) {
  return value.replace(
    /&(#x[\da-f]+|#\d+|amp|apos|gt|lt|nbsp|quot);/gi,
    (entity, entityBody: string) => {
      const normalizedBody = entityBody.toLowerCase();

      if (normalizedBody.startsWith('#x')) {
        const codePoint = Number.parseInt(normalizedBody.slice(2), 16);

        return Number.isFinite(codePoint)
          ? String.fromCodePoint(codePoint)
          : entity;
      }

      if (normalizedBody.startsWith('#')) {
        const codePoint = Number.parseInt(normalizedBody.slice(1), 10);

        return Number.isFinite(codePoint)
          ? String.fromCodePoint(codePoint)
          : entity;
      }

      return namedEntities[normalizedBody] ?? entity;
    },
  );
}

export function htmlToPlainText(value: string) {
  let decodedValue = value;

  // Greenhouse content can contain nested entity encoding.
  for (let pass = 0; pass < 2; pass += 1) {
    decodedValue = decodeHtmlEntities(decodedValue);
  }

  return decodedValue
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
