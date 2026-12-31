import { MAX_IMPORT_BYTES, MAX_IMPORT_PLAYERS } from './constants.js';
import type { Player } from './types.js';
import { playerSchema } from './validation.js';

export interface ImportParseResult {
  validPlayers: Player[];
  errors: { row: number; reason: string }[];
  fatalError?: string;
}

const CSV_HEADERS = [
  'id',
  'name',
  'spokenName',
  'role',
  'origin',
  'country',
  'battingStyle',
  'bowlingStyle',
  'battingRating',
  'bowlingRating',
  'fieldingRating',
  'overallRating',
  'basePrice',
  'set',
] as const;

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseImportedPlayers(filename: string, content: string): ImportParseResult {
  if (content.length > MAX_IMPORT_BYTES) {
    return {
      validPlayers: [],
      errors: [],
      fatalError: `File is too large. Maximum size is ${Math.round(MAX_IMPORT_BYTES / 1024)} KB.`,
    };
  }

  const ext = filename.toLowerCase().endsWith('.csv') ? 'csv' : 'json';
  let rawRows: Record<string, unknown>[] = [];

  if (ext === 'json') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      return { validPlayers: [], errors: [], fatalError: 'Invalid JSON file. Check syntax and try again.' };
    }
    if (!Array.isArray(parsed)) {
      return { validPlayers: [], errors: [], fatalError: 'JSON file must contain an array of player objects.' };
    }
    rawRows = parsed as Record<string, unknown>[];
  } else {
    const lines = content
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length < 2) {
      return { validPlayers: [], errors: [], fatalError: 'CSV file must have a header row and at least one player.' };
    }

    const headers = parseCsvLine(lines[0]).map((h) => h.trim());
    for (let i = 1; i < lines.length; i++) {
      const vals = parseCsvLine(lines[i]);
      const obj: Record<string, unknown> = {};
      headers.forEach((h, idx) => {
        const raw = vals[idx] ?? '';
        if (
          ['battingRating', 'bowlingRating', 'fieldingRating', 'overallRating', 'basePrice'].includes(h)
        ) {
          obj[h] = Number(raw);
        } else if (h === 'spokenName' && raw === '') {
          // optional
        } else {
          obj[h] = raw;
        }
      });
      rawRows.push(obj);
    }
  }

  if (rawRows.length > MAX_IMPORT_PLAYERS) {
    return {
      validPlayers: [],
      errors: [],
      fatalError: `Too many players (${rawRows.length}). Maximum allowed is ${MAX_IMPORT_PLAYERS}.`,
    };
  }

  const validPlayers: Player[] = [];
  const errors: { row: number; reason: string }[] = [];
  const seenIds = new Set<string>();

  rawRows.forEach((row, index) => {
    const check = playerSchema.safeParse(row);
    if (!check.success) {
      errors.push({
        row: index + 1,
        reason: check.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      });
      return;
    }
    if (seenIds.has(check.data.id)) {
      errors.push({ row: index + 1, reason: `Duplicate id "${check.data.id}".` });
      return;
    }
    seenIds.add(check.data.id);
    validPlayers.push(check.data);
  });

  return { validPlayers, errors };
}

export function generateSamplePlayersCsv(): string {
  const sampleRows = [
    CSV_HEADERS.join(','),
    's1,Aarav Deshmukh,Aarav Deshmookh,batter,domestic,India,Right-hand bat,Right-arm off break,92,35,84,90,200,marquee',
    's2,Liam Hawthorne,,allrounder,overseas,Australia,Right-hand bat,Right-arm fast,85,84,86,88,200,marquee',
    's3,Devansh Kulkarni,,wicketkeeper,domestic,India,Left-hand bat,None,83,12,89,84,150,wicketkeeper',
    's4,Tariq Al-Mansoor,,bowler,overseas,UAE,Right-hand bat,Right-arm leg break,38,91,78,87,150,bowler',
  ];
  return sampleRows.join('\n');
}

export function generateSamplePlayersJson(): string {
  const sample: Player[] = [
    {
      id: 's1',
      name: 'Aarav Deshmukh',
      spokenName: 'Aarav Deshmookh',
      role: 'batter',
      origin: 'domestic',
      country: 'India',
      battingStyle: 'Right-hand bat',
      bowlingStyle: 'Right-arm off break',
      battingRating: 92,
      bowlingRating: 35,
      fieldingRating: 84,
      overallRating: 90,
      basePrice: 200,
      set: 'marquee',
    },
    {
      id: 's2',
      name: 'Liam Hawthorne',
      role: 'allrounder',
      origin: 'overseas',
      country: 'Australia',
      battingStyle: 'Right-hand bat',
      bowlingStyle: 'Right-arm fast',
      battingRating: 85,
      bowlingRating: 84,
      fieldingRating: 86,
      overallRating: 88,
      basePrice: 200,
      set: 'marquee',
    },
    {
      id: 's3',
      name: 'Devansh Kulkarni',
      role: 'wicketkeeper',
      origin: 'domestic',
      country: 'India',
      battingStyle: 'Left-hand bat',
      bowlingStyle: 'None',
      battingRating: 83,
      bowlingRating: 12,
      fieldingRating: 89,
      overallRating: 84,
      basePrice: 150,
      set: 'wicketkeeper',
    },
    {
      id: 's4',
      name: 'Tariq Al-Mansoor',
      role: 'bowler',
      origin: 'overseas',
      country: 'UAE',
      battingStyle: 'Right-hand bat',
      bowlingStyle: 'Right-arm leg break',
      battingRating: 38,
      bowlingRating: 91,
      fieldingRating: 78,
      overallRating: 87,
      basePrice: 150,
      set: 'bowler',
    },
  ];
  return JSON.stringify(sample, null, 2);
}
