export const isZero = (n: number): boolean => n === 0;
export const isOne = (n: number): boolean => n === 1;
export const mentionsDate = (r: string): boolean => /an|année|date/i.test(r);
export const hasTemplateMarker = (raw: string): boolean => raw.includes('Nous avons le plaisir');
export const isClean = (b: string): boolean => b.length > 0 && !/mot de passe/i.test(b);
