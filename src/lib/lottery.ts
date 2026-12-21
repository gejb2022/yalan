import type {
  FrequencyItem,
  LotteryDraw,
  LotteryStatistics,
  LotteryWave,
} from "@/types/lottery";

export const ZODIAC_NAMES = [
  "鼠",
  "牛",
  "虎",
  "兔",
  "龙",
  "蛇",
  "马",
  "羊",
  "猴",
  "鸡",
  "狗",
  "猪",
] as const;

const zodiacSimplification: Record<string, string> = {
  龍: "龙",
  馬: "马",
  雞: "鸡",
  豬: "猪",
};
const zodiacNameSet: ReadonlySet<string> = new Set(ZODIAC_NAMES);
const redWaveNumbers: ReadonlySet<number> = new Set([
  1, 2, 7, 8, 12, 13, 18, 19, 23, 24, 29, 30, 34, 35, 40, 45, 46,
]);
const blueWaveNumbers: ReadonlySet<number> = new Set([
  3, 4, 9, 10, 14, 15, 20, 25, 26, 31, 36, 37, 41, 42, 47, 48,
]);
const numberElementGroups: ReadonlyArray<{
  element: string;
  numbers: ReadonlySet<number>;
}> = [
  {
    element: "金",
    numbers: new Set([4, 5, 12, 13, 26, 27, 34, 35, 42, 43]),
  },
  {
    element: "木",
    numbers: new Set([8, 9, 16, 17, 24, 25, 38, 39, 46, 47]),
  },
  {
    element: "水",
    numbers: new Set([1, 14, 15, 22, 23, 30, 31, 44, 45]),
  },
  {
    element: "火",
    numbers: new Set([2, 3, 10, 11, 18, 19, 32, 33, 40, 41, 48, 49]),
  },
  {
    element: "土",
    numbers: new Set([6, 7, 20, 21, 28, 29, 36, 37]),
  },
];

const waveNames: Record<LotteryWave, string> = {
  red: "红波",
  blue: "蓝波",
  green: "绿波",
};

export function getNumberWave(number: number): LotteryWave {
  if (redWaveNumbers.has(number)) return "red";
  if (blueWaveNumbers.has(number)) return "blue";
  return "green";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseList(value: unknown): string[] | null {
  if (typeof value !== "string") {
    return null;
  }

  const items = value.split(",").map((item) => item.trim());
  return items.length === 7 && items.every(Boolean) ? items : null;
}

function parseWave(value: string): LotteryWave | null {
  return value === "red" || value === "blue" || value === "green"
    ? value
    : null;
}

function isZodiac(value: unknown): value is (typeof ZODIAC_NAMES)[number] {
  return typeof value === "string" && zodiacNameSet.has(value);
}

export function parseLotteryPayload(payload: unknown): LotteryDraw[] | null {
  const records = Array.isArray(payload)
    ? payload
    : isRecord(payload) &&
        payload.result === true &&
        Array.isArray(payload.data)
      ? payload.data
      : null;

  if (!records) {
    return null;
  }

  const draws: LotteryDraw[] = [];

  for (const record of records) {
    if (!isRecord(record)) {
      return null;
    }

    const issue = record.expect;
    const drawAt = record.openTime;
    const rawNumbers = parseList(record.openCode);
    const rawWaves = parseList(record.wave);
    const rawZodiacs = parseList(record.zodiac);

    if (
      typeof issue !== "string" ||
      typeof drawAt !== "string" ||
      !rawNumbers ||
      !rawWaves ||
      !rawZodiacs
    ) {
      return null;
    }

    const numbers = rawNumbers.map(Number);
    const waves = rawWaves.map(parseWave);
    const zodiacs = rawZodiacs.map(
      (zodiac) => zodiacSimplification[zodiac] ?? zodiac,
    );

    if (
      numbers.some((number) => !Number.isInteger(number) || number < 1 || number > 49) ||
      waves.some((wave) => wave === null) ||
      zodiacs.some((zodiac) => !zodiacNameSet.has(zodiac))
    ) {
      return null;
    }

    const drawDate = drawAt.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(drawDate)) {
      return null;
    }

    draws.push({
      issue,
      drawAt,
      drawDate,
      numbers,
      waves: waves.filter((wave): wave is LotteryWave => wave !== null),
      zodiacs,
    });
  }

  return draws;
}

export function isLotteryDraw(value: unknown): value is LotteryDraw {
  if (!isRecord(value)) {
    return false;
  }

  return (
    typeof value.issue === "string" &&
    typeof value.drawAt === "string" &&
    typeof value.drawDate === "string" &&
    Array.isArray(value.numbers) &&
    value.numbers.length === 7 &&
    value.numbers.every(
      (number) =>
        typeof number === "number" &&
        Number.isInteger(number) &&
        number >= 1 &&
        number <= 49,
    ) &&
    Array.isArray(value.waves) &&
    value.waves.length === 7 &&
    value.waves.every(
      (wave) => wave === "red" || wave === "blue" || wave === "green",
    ) &&
    Array.isArray(value.zodiacs) &&
    value.zodiacs.length === 7 &&
    value.zodiacs.every(isZodiac)
  );
}

function sortFrequency(counts: Map<string, number>): FrequencyItem[] {
  return Array.from(counts, ([label, count]) => ({ label, count })).sort(
    (first, second) =>
      second.count - first.count || first.label.localeCompare(second.label, "zh-CN"),
  );
}

export function getLotteryStatistics(draws: LotteryDraw[]): LotteryStatistics {
  const numberCounts = new Map<string, number>();
  const zodiacCounts = new Map<string, number>();
  const waveCounts = new Map<string, number>();

  for (const draw of draws) {
    draw.numbers.forEach((number) => {
      const label = String(number).padStart(2, "0");
      numberCounts.set(label, (numberCounts.get(label) ?? 0) + 1);
    });

    draw.zodiacs.forEach((zodiac) => {
      zodiacCounts.set(zodiac, (zodiacCounts.get(zodiac) ?? 0) + 1);
    });

    draw.waves.forEach((wave) => {
      const label = waveNames[wave];
      waveCounts.set(label, (waveCounts.get(label) ?? 0) + 1);
    });
  }

  return {
    numberFrequency: sortFrequency(numberCounts),
    zodiacFrequency: sortFrequency(zodiacCounts),
    waveFrequency: sortFrequency(waveCounts),
    drawCount: draws.length,
  };
}

export function getNumberZodiacMap(draws: LotteryDraw[]): Map<number, string> {
  const mapping = new Map<number, string>();

  for (const draw of draws) {
    draw.numbers.forEach((number, index) => {
      if (!mapping.has(number)) {
        mapping.set(number, draw.zodiacs[index]);
      }
    });
  }

  return mapping;
}

export function formatNumber(number: number): string {
  return String(number).padStart(2, "0");
}

export function getNumberElement(number: number): string {
  for (const group of numberElementGroups) {
    if (group.numbers.has(number)) {
      return group.element;
    }
  }
  throw new RangeError("号码必须为 1 至 49 之间的整数。");
}
