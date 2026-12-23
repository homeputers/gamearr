const optionalDisc = '${disc? ` (Disc ${disc})`:``}';

export function renderTemplate(ctx: Record<string, unknown>, template: string): string {
  const expanded = template.split(optionalDisc).join(ctx.disc ? ' (Disc ${disc})' : '');
  const field = /\$\{([a-zA-Z]+)\}/g;
  if (expanded.replace(field, '').includes('${')) throw new Error('Unsupported template expression');
  const name = expanded.replace(field, (_, key: string) => {
    if (!['game', 'platform', 'disc', 'ext', 'name', 'region', 'year'].includes(key)) throw new Error('Unknown template field');
    return String(ctx[key] ?? '');
  });
  if (/[\\/\x00]/.test(name) || name === '..') throw new Error('Template must produce a filename');
  return name;
}
