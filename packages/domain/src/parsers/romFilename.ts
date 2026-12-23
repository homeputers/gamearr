// @ts-nocheck
import path from 'node:path';

export interface ParsedRomFilename {
  title: string;
  region?: string;
  revision?: string;
  flags: string[];
}

const REGION_WORDS: Record<string, string> = {
  usa: 'USA', us: 'USA', america: 'USA', 'north america': 'USA', ntsc: 'USA',
  europe: 'Europe', eur: 'Europe', pal: 'Europe',
  japan: 'Japan', jpn: 'Japan', jp: 'Japan', 'ntsc-j': 'Japan',
  world: 'World', ww: 'World',
  australia: 'Australia', aus: 'Australia',
  canada: 'Canada', can: 'Canada',
  brazil: 'Brazil', bra: 'Brazil',
  korea: 'Korea', kor: 'Korea', 'south korea': 'Korea',
  china: 'China', chn: 'China', chinese: 'China',
  france: 'France', fra: 'France', french: 'France',
  germany: 'Germany', ger: 'Germany', german: 'Germany',
  italy: 'Italy', ita: 'Italy', italian: 'Italy',
  spain: 'Spain', spa: 'Spain', spanish: 'Spain',
  sweden: 'Sweden', swe: 'Sweden', swedish: 'Sweden',
  netherlands: 'Netherlands', ned: 'Netherlands', holland: 'Netherlands', dutch: 'Netherlands',
  norway: 'Norway', nor: 'Norway', norwegian: 'Norway',
  denmark: 'Denmark', den: 'Denmark', danish: 'Denmark',
  finland: 'Finland', fin: 'Finland', finnish: 'Finland',
  russia: 'Russia', rus: 'Russia', russian: 'Russia',
  poland: 'Poland', pol: 'Poland', polish: 'Poland',
  portugal: 'Portugal', por: 'Portugal', portuguese: 'Portugal',
  mexico: 'Mexico', mex: 'Mexico',
};

const REVISION_PATTERN = /^(rev(ision)?|v(er(\.|sion)?)?)\s*\.?\s*[0-9.a-z-]+$/i;

function classifyParenthetical(raw: string): { region?: string; revision?: string } {
  const parts = raw.split(/[,\/\+;]+/).map((part) => part.trim()).filter(Boolean);
  const regions = new Set<string>();
  for (const part of parts) {
    const region = REGION_WORDS[part.toLowerCase()];
    if (region) {
      regions.add(region);
    }
  }
  if (regions.size > 0) {
    return { region: [...regions].join(', ') };
  }
  if (REVISION_PATTERN.test(raw.trim())) {
    return { revision: raw.trim() };
  }
  return {};
}

export function parseRomFilename(filePath: string): ParsedRomFilename {
  const base = path.basename(filePath, path.extname(filePath));
  let working = base;
  const flags: string[] = [];

  // No-Intro style bracketed flags: [b1], [!], [T+Eng], [f], [a]
  working = working.replace(/\[([^\]]*)\]/g, (_match, content: string) => {
    if (content.trim()) flags.push(content.trim());
    return ' ';
  });

  let region: string | undefined;
  let revision: string | undefined;

  // Parenthesized descriptors, usually trailing: (USA), (Rev 1), (En,Fr,De)
  working = working.replace(/\(([^()]*)\)/g, (_match, content: string) => {
    const result = classifyParenthetical(String(content));
    if (result.region) {
      region = region ? `${region}, ${result.region}` : result.region;
    } else if (result.revision) {
      revision = result.revision;
    }
    return ' ';
  });

  const title = working
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[.\-]+$/g, '')
    .trim();

  return { title, region, revision, flags };
}