"use client";

import {
  Activity,
  ArrowLeft,
  BarChart3,
  Check,
  ChevronDown,
  Copy,
  History,
  LockKeyhole,
  RefreshCw,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { formatNumber, getNumberElement } from "@/lib/lottery";
import type { LotteryDraw, LotteryWave } from "@/types/lottery";

type PickerMode = "exclude" | "keep";
type Tendency = "稳健" | "均衡" | "偏热" | "偏冷";
type TargetCount = 5 | 6 | 8 | 10;

type FilterOption = {
  label: string;
  numbers: number[];
};

type FilterGroup = {
  title: string;
  options: FilterOption[];
};

type FilterStep = {
  id: number;
  action: "去" | "留" | "保留" | "排除";
  label: string;
  matches: number[];
  count: number;
};

type UndoEntry = {
  candidates: number[];
  steps: FilterStep[];
  lockedNumbers: number[];
};

type SavedPlan = {
  id: string;
  createdAt: string;
  issue: string;
  numbers: number[];
  target: TargetCount;
  tendency: Tendency;
};

type CopyFallback = {
  text: string;
  successMessage: string;
};

type NumberPickerProps = {
  draws: LotteryDraw[];
  loading: boolean;
  onBack: () => void;
};

const allNumbers = Array.from({ length: 49 }, (_, index) => index + 1);
const storageKey = "shulan-number-picker-plans-v1";
const targetCounts: TargetCount[] = [5, 6, 8, 10];
const tendencies: Tendency[] = ["稳健", "均衡", "偏热", "偏冷"];

function replayFilterSteps(
  steps: FilterStep[],
  lockedNumbers: number[],
): { candidates: number[]; steps: FilterStep[] } {
  let candidates = [...allNumbers];
  let keepGroupBase: number[] | null = null;
  let keepGroupMatches = new Set<number>();
  const replayedSteps: FilterStep[] = [];

  for (const step of steps) {
    const matches = new Set(step.matches);
    if (step.action === "留") {
      if (keepGroupBase === null) {
        keepGroupBase = [...candidates];
        keepGroupMatches = new Set<number>();
      }
      step.matches.forEach((number) => keepGroupMatches.add(number));
      candidates = keepGroupBase.filter(
        (number) =>
          keepGroupMatches.has(number) || lockedNumbers.includes(number),
      );
    } else if (step.action === "去") {
      keepGroupBase = null;
      keepGroupMatches = new Set<number>();
      candidates = candidates.filter(
        (number) => !matches.has(number) || lockedNumbers.includes(number),
      );
    } else if (step.action === "保留") {
      keepGroupBase = null;
      keepGroupMatches = new Set<number>();
      candidates = [
        ...new Set([...candidates, ...step.matches]),
      ].sort((first, second) => first - second);
    } else {
      keepGroupBase = null;
      keepGroupMatches = new Set<number>();
      candidates = candidates.filter((number) => !matches.has(number));
    }
    replayedSteps.push({ ...step, count: candidates.length });
  }

  return { candidates, steps: replayedSteps };
}

function copyWithSelection(text: string): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.left = "-9999px";
  textarea.style.top = "0";
  document.body.appendChild(textarea);

  let copied = false;
  try {
    textarea.focus();
    textarea.select();
    copied = document.execCommand("copy");
  } finally {
    textarea.remove();
  }
  return copied;
}

async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (error) {
      if (copyWithSelection(text)) {
        return;
      }
      throw new Error("浏览器阻止了剪贴板写入。", { cause: error });
    }
  }

  if (!copyWithSelection(text)) {
    throw new Error("当前浏览器不支持复制到剪贴板。");
  }
}

const fallbackZodiacOrder = [
  "马",
  "蛇",
  "龙",
  "兔",
  "虎",
  "牛",
  "鼠",
  "猪",
  "狗",
  "鸡",
  "猴",
  "羊",
];
const filterZodiacOrder = [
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
];
const fallbackRed = new Set([
  1, 2, 7, 8, 12, 13, 18, 19, 23, 24, 29, 30, 34, 35, 40, 45, 46,
]);
const fallbackBlue = new Set([
  3, 4, 9, 10, 14, 15, 20, 25, 26, 31, 36, 37, 41, 42, 47, 48,
]);
const livestockZodiacs = new Set(["牛", "马", "羊", "鸡", "狗", "猪"]);
const heavenZodiacs = new Set(["龙", "马", "猴", "鸡", "牛", "猪"]);
const yinZodiacs = new Set(["牛", "兔", "蛇", "羊", "鸡", "猪"]);
const zodiacEmojis: Record<string, string> = {
  鼠: "🐭",
  牛: "🐮",
  虎: "🐯",
  兔: "🐰",
  龙: "🐲",
  蛇: "🐍",
  马: "🐴",
  羊: "🐑",
  猴: "🐵",
  鸡: "🐔",
  狗: "🐶",
  猪: "🐷",
};

function sumDigits(number: number): number {
  return Math.floor(number / 10) + (number % 10);
}

function wrapNumber(number: number): number {
  return ((number - 1 + 49) % 49) + 1;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTargetCount(value: unknown): value is TargetCount {
  return value === 5 || value === 6 || value === 8 || value === 10;
}

function isTendency(value: unknown): value is Tendency {
  return value === "稳健" || value === "均衡" || value === "偏热" || value === "偏冷";
}

function isSavedPlan(value: unknown): value is SavedPlan {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.issue === "string" &&
    isTargetCount(value.target) &&
    isTendency(value.tendency) &&
    Array.isArray(value.numbers) &&
    value.numbers.length === value.target &&
    value.numbers.every(
      (number) =>
        typeof number === "number" &&
        Number.isInteger(number) &&
        number >= 1 &&
        number <= 49,
    )
  );
}

function waveLabel(wave: LotteryWave): string {
  if (wave === "red") {
    return "红";
  }
  if (wave === "blue") {
    return "蓝";
  }
  return "绿";
}

function buildFilterGroups(
  draws: LotteryDraw[],
  zodiacByNumber: Map<number, string>,
  waveByNumber: Map<number, LotteryWave>,
  frequencyByNumber: Map<number, number>,
  omissionByNumber: Map<number, number>,
): FilterGroup[] {
  const latestNumbers = new Set(draws[0]?.numbers ?? []);
  const ranked = [...allNumbers].sort(
    (first, second) =>
      (frequencyByNumber.get(second) ?? 0) -
        (frequencyByNumber.get(first) ?? 0) ||
      first - second,
  );
  const availableZodiacs = new Set(
    allNumbers.map((number) => zodiacByNumber.get(number)),
  );
  const hotNumbers = new Set(ranked.slice(0, 10));
  const warmNumbers = new Set(ranked.slice(10, 34));
  const coldNumbers = new Set(ranked.slice(34));
  const zodiacOrder = filterZodiacOrder.filter((zodiac) =>
    availableZodiacs.has(zodiac),
  );
  const zodiacIndex = new Map(zodiacOrder.map((zodiac, index) => [zodiac, index]));

  const option = (
    label: string,
    predicate: (number: number) => boolean,
  ): FilterOption => ({
    label,
    numbers: allNumbers.filter(predicate),
  });
  const numberedOptions = (
    count: number,
    makeLabel: (value: number) => string,
    predicate: (number: number, value: number) => boolean,
  ) =>
    Array.from({ length: count }, (_, index) => {
      const value = index;
      return option(makeLabel(value), (number) => predicate(number, value));
    });

  return [
    {
      title: "历史走势",
      options: [
        option("上期号码", (number) => latestNumbers.has(number)),
        option("热码", (number) => hotNumbers.has(number)),
        option("温码", (number) => warmNumbers.has(number)),
        option("冷码", (number) => coldNumbers.has(number)),
        option("遗漏8期+", (number) => (omissionByNumber.get(number) ?? 0) >= 8),
        option("遗漏12期+", (number) => (omissionByNumber.get(number) ?? 0) >= 12),
      ],
    },
    {
      title: "单双大小",
      options: [
        option("单", (number) => number % 2 === 1),
        option("双", (number) => number % 2 === 0),
        option("大", (number) => number >= 25),
        option("小", (number) => number <= 24),
        option("大单", (number) => number >= 25 && number % 2 === 1),
        option("小单", (number) => number <= 24 && number % 2 === 1),
        option("大双", (number) => number >= 25 && number % 2 === 0),
        option("小双", (number) => number <= 24 && number % 2 === 0),
        option("合单", (number) => sumDigits(number) % 2 === 1),
        option("合双", (number) => sumDigits(number) % 2 === 0),
        option("合大", (number) => sumDigits(number) >= 7),
        option("合小", (number) => sumDigits(number) <= 6),
        option("尾大", (number) => number % 10 >= 5),
        option("尾小", (number) => number % 10 <= 4),
      ],
    },
    {
      title: "五行波色",
      options: [
        ...["金", "木", "水", "火", "土"].map((element) =>
          option(
            element,
            (number) => getNumberElement(number) === element,
          ),
        ),
        ...(["red", "blue", "green"] as const).map((wave) =>
          option(`${waveLabel(wave)}波`, (number) => waveByNumber.get(number) === wave),
        ),
        option("家禽", (number) =>
          livestockZodiacs.has(zodiacByNumber.get(number) ?? ""),
        ),
        option("野兽", (number) =>
          !livestockZodiacs.has(zodiacByNumber.get(number) ?? ""),
        ),
        ...(["red", "blue", "green"] as const).flatMap((wave) => [
          option(`${waveLabel(wave)}单`, (number) => {
            return waveByNumber.get(number) === wave && number % 2 === 1;
          }),
          option(`${waveLabel(wave)}双`, (number) => {
            return waveByNumber.get(number) === wave && number % 2 === 0;
          }),
        ]),
      ],
    },
    {
      title: "生肖",
      options: [
        ...zodiacOrder.map((zodiac) =>
          option(zodiac, (number) => zodiacByNumber.get(number) === zodiac),
        ),
        option("天肖", (number) =>
          heavenZodiacs.has(zodiacByNumber.get(number) ?? ""),
        ),
        option("地肖", (number) =>
          !heavenZodiacs.has(zodiacByNumber.get(number) ?? ""),
        ),
        option("左肖", (number) => {
          const index = zodiacIndex.get(zodiacByNumber.get(number) ?? "") ?? 0;
          return index < 6;
        }),
        option("右肖", (number) => {
          const index = zodiacIndex.get(zodiacByNumber.get(number) ?? "") ?? 0;
          return index >= 6;
        }),
        option("前肖", (number) => {
          const index = zodiacIndex.get(zodiacByNumber.get(number) ?? "") ?? 0;
          return index % 2 === 0;
        }),
        option("后肖", (number) => {
          const index = zodiacIndex.get(zodiacByNumber.get(number) ?? "") ?? 0;
          return index % 2 === 1;
        }),
        option("独字肖", (number) => {
          const index = zodiacIndex.get(zodiacByNumber.get(number) ?? "") ?? 0;
          return index < 6;
        }),
        option("合字肖", (number) => {
          const index = zodiacIndex.get(zodiacByNumber.get(number) ?? "") ?? 0;
          return index >= 6;
        }),
        option("阴肖", (number) =>
          yinZodiacs.has(zodiacByNumber.get(number) ?? ""),
        ),
        option("阳肖", (number) =>
          !yinZodiacs.has(zodiacByNumber.get(number) ?? ""),
        ),
      ],
    },
    {
      title: "尾数",
      options: numberedOptions(
        10,
        (value) => `${value}尾`,
        (number, value) => number % 10 === value,
      ),
    },
    {
      title: "头数",
      options: numberedOptions(
        5,
        (value) => `${value}头`,
        (number, value) => Math.floor(number / 10) === value,
      ),
    },
    {
      title: "头数单双",
      options: Array.from({ length: 10 }, (_, index) => {
        const head = Math.floor(index / 2);
        const odd = index % 2 === 0;
        return option(
          `${head}头${odd ? "单" : "双"}`,
          (number) =>
            Math.floor(number / 10) === head && number % 2 === (odd ? 1 : 0),
        );
      }),
    },
    {
      title: "门段",
      options: [
        ...numberedOptions(
          5,
          (value) => `${value + 1}门`,
          (number, value) => (number - 1) % 5 === value,
        ),
        ...numberedOptions(
          7,
          (value) => `${value + 1}段`,
          (number, value) =>
            Math.floor((number - 1) / 7) === value,
        ),
      ],
    },
    {
      title: "合数",
      options: [
        ...numberedOptions(
          13,
          (value) => `${value + 1}合`,
          (number, value) => sumDigits(number) === value + 1,
        ),
        ...numberedOptions(
          10,
          (value) => `${value}合尾`,
          (number, value) => sumDigits(number) % 10 === value,
        ),
      ],
    },
    {
      title: "余数",
      options: [3, 4, 5, 6, 7].flatMap((modulus) =>
        Array.from({ length: modulus }, (_, remainder) =>
          option(
            `${modulus}余${remainder}`,
            (number) => number % modulus === remainder,
          ),
        ),
      ),
    },
    {
      title: "号码位置",
      options: [
        option("楼上码", (number) =>
          latestNumbers.has(wrapNumber(number + 7)),
        ),
        option("楼下码", (number) =>
          latestNumbers.has(wrapNumber(number - 7)),
        ),
        option("前落码", (number) =>
          latestNumbers.has(wrapNumber(number + 1)),
        ),
        option("后落码", (number) =>
          latestNumbers.has(wrapNumber(number - 1)),
        ),
        option("左边码", (number) => number % 7 !== 1),
        option("右边码", (number) => number % 7 !== 0),
        option("内围码", (number) => number >= 13 && number <= 37),
        option("外围码", (number) => number <= 12 || number >= 38),
        option("中数", (number) => number >= 17 && number <= 33),
        option("边数", (number) => number <= 16 || number >= 34),
      ],
    },
    {
      title: "遗漏期数",
      options: numberedOptions(
        13,
        (value) => `${value}期未出`,
        (number, value) => (omissionByNumber.get(number) ?? 0) === value,
      ),
    },
  ];
}

function analyzeNumbers(
  numbers: number[],
  waveByNumber: Map<number, LotteryWave>,
  frequencyByNumber: Map<number, number>,
) {
  const result = {
    odd: 0,
    even: 0,
    big: 0,
    small: 0,
    red: 0,
    blue: 0,
    green: 0,
    hot: 0,
    warm: 0,
    cold: 0,
  };
  const ranked = [...allNumbers].sort(
    (first, second) =>
      (frequencyByNumber.get(second) ?? 0) -
        (frequencyByNumber.get(first) ?? 0) ||
      first - second,
  );
  const hot = new Set(ranked.slice(0, 10));
  const warm = new Set(ranked.slice(10, 34));

  for (const number of numbers) {
    if (number % 2 === 1) {
      result.odd += 1;
    } else {
      result.even += 1;
    }
    if (number >= 25) {
      result.big += 1;
    } else {
      result.small += 1;
    }
    const wave = waveByNumber.get(number) ?? "red";
    result[wave] += 1;
    if (hot.has(number)) {
      result.hot += 1;
    } else if (warm.has(number)) {
      result.warm += 1;
    } else {
      result.cold += 1;
    }
  }

  const spread = Math.abs(result.odd - result.even) +
    Math.abs(result.big - result.small) +
    Math.max(result.red, result.blue, result.green) -
    Math.min(result.red, result.blue, result.green);

  return { ...result, score: Math.max(0, 100 - spread * 4) };
}

function getNumberHistory(draws: LotteryDraw[], number: number) {
  const countIn = (records: LotteryDraw[], index: number) =>
    records.reduce(
      (count, draw) =>
        count +
        (index === 6
          ? Number(draw.numbers[6] === number)
          : draw.numbers.slice(0, 6).includes(number)
            ? 1
            : 0),
      0,
    );
  const regularOmissionIndex = draws.findIndex((draw) =>
    draw.numbers.slice(0, 6).includes(number),
  );
  const specialOmissionIndex = draws.findIndex(
    (draw) => draw.numbers[6] === number,
  );
  const overallOmissionIndex = draws.findIndex((draw) =>
    draw.numbers.includes(number),
  );

  return {
    periods: [30, 50, 100].map((period) => {
      const records = draws.slice(0, period);
      return {
        label: `近${period}期`,
        regular: countIn(records, 0),
        special: countIn(records, 6),
      };
    }),
    current: {
      label: "当前载入",
      regular: countIn(draws, 0),
      special: countIn(draws, 6),
    },
    regularOmission: {
      count: regularOmissionIndex < 0 ? draws.length : regularOmissionIndex,
      issue: regularOmissionIndex < 0 ? null : draws[regularOmissionIndex].issue,
    },
    specialOmission: {
      count: specialOmissionIndex < 0 ? draws.length : specialOmissionIndex,
      issue: specialOmissionIndex < 0 ? null : draws[specialOmissionIndex].issue,
    },
    overallOmission: {
      count: overallOmissionIndex < 0 ? draws.length : overallOmissionIndex,
      issue: overallOmissionIndex < 0 ? null : draws[overallOmissionIndex].issue,
    },
  };
}

function getNumberTemperature(
  number: number,
  frequencyByNumber: Map<number, number>,
): string {
  const ranked = [...allNumbers].sort(
    (first, second) =>
      (frequencyByNumber.get(second) ?? 0) -
        (frequencyByNumber.get(first) ?? 0) ||
      first - second,
  );
  const rank = ranked.indexOf(number);
  return rank < 10 ? "热码" : rank < 34 ? "温码" : "冷码";
}

function getAnalysisSuggestion(
  stats: ReturnType<typeof analyzeNumbers>,
  candidateCount: number,
): string {
  if (candidateCount === 0) {
    return "当前没有候选号码，请调整筛选条件后重新分析。";
  }
  if (stats.score >= 70) {
    return "当前单双、大小和波色分布较为均衡，可以生成本地统计组合。";
  }
  return "当前号码结构存在偏向，可调整筛选条件后再查看统计变化。";
}

export function NumberPicker({
  draws,
  loading,
  onBack,
}: NumberPickerProps) {
  const [mode, setMode] = useState<PickerMode>("exclude");
  const [candidates, setCandidates] = useState(allNumbers);
  const [filterSteps, setFilterSteps] = useState<FilterStep[]>([]);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [lockedNumbers, setLockedNumbers] = useState<number[]>([]);
  const [selectedNumber, setSelectedNumber] = useState<number | null>(null);
  const [targetCount, setTargetCount] = useState<TargetCount>(6);
  const [tendency, setTendency] = useState<Tendency>("均衡");
  const [generatedNumbers, setGeneratedNumbers] = useState<number[] | null>(null);
  const [copyFallback, setCopyFallback] = useState<CopyFallback | null>(null);
  const [initialSavedPlans] = useState(() => {
    if (typeof window === "undefined") {
      return { plans: [] as SavedPlan[], error: "" };
    }
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (!stored) {
        return { plans: [] as SavedPlan[], error: "" };
      }
      const parsed: unknown = JSON.parse(stored);
      if (Array.isArray(parsed) && parsed.every(isSavedPlan)) {
        return { plans: parsed, error: "" };
      }
      return {
        plans: [] as SavedPlan[],
        error: "本机挑码方案格式无法识别，已忽略旧记录。",
      };
    } catch {
      return {
        plans: [] as SavedPlan[],
        error: "无法读取本机挑码方案；当前生成的内容不会持久保存。",
      };
    }
  });
  const [savedPlans, setSavedPlans] = useState(initialSavedPlans.plans);
  const [showSavedPlans, setShowSavedPlans] = useState(true);
  const [message, setMessage] = useState("");
  const [copyToast, setCopyToast] = useState("");
  const [storageError, setStorageError] = useState(initialSavedPlans.error);
  const longPressTimer = useRef<number | null>(null);
  const longPressNumber = useRef<number | null>(null);
  const copyToastTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyToastTimer.current !== null) {
        window.clearTimeout(copyToastTimer.current);
      }
    },
    [],
  );

  const statistics = useMemo(() => {
    const zodiacByNumber = new Map<number, string>();
    const waveByNumber = new Map<number, LotteryWave>();
    const frequencyByNumber = new Map<number, number>(
      allNumbers.map((number) => [number, 0]),
    );
    const recentFrequencyByNumber = new Map<number, number>(
      allNumbers.map((number) => [number, 0]),
    );
    const omissionByNumber = new Map<number, number>();
    const mappedZodiacs = new Set<number>();
    const mappedWaves = new Set<number>();

    for (let number = 1; number <= 49; number += 1) {
      const fallbackZodiac =
        fallbackZodiacOrder[(number - 1) % fallbackZodiacOrder.length];
      const fallbackWave = fallbackRed.has(number)
        ? "red"
        : fallbackBlue.has(number)
          ? "blue"
          : "green";
      zodiacByNumber.set(number, fallbackZodiac);
      waveByNumber.set(number, fallbackWave);
    }

    for (const [drawIndex, draw] of draws.entries()) {
      draw.numbers.forEach((number, index) => {
        frequencyByNumber.set(
          number,
          (frequencyByNumber.get(number) ?? 0) + 1,
        );
        if (!mappedZodiacs.has(number)) {
          zodiacByNumber.set(number, draw.zodiacs[index]);
          mappedZodiacs.add(number);
        }
        if (!mappedWaves.has(number)) {
          waveByNumber.set(number, draw.waves[index]);
          mappedWaves.add(number);
        }
        if (!omissionByNumber.has(number)) {
          omissionByNumber.set(number, drawIndex);
        }
      });
    }

    for (const draw of draws.slice(0, 30)) {
      for (const number of draw.numbers) {
        recentFrequencyByNumber.set(
          number,
          (recentFrequencyByNumber.get(number) ?? 0) + 1,
        );
      }
    }

    for (const number of allNumbers) {
      if (!omissionByNumber.has(number)) {
        omissionByNumber.set(number, draws.length);
      }
    }

    return {
      zodiacByNumber,
      waveByNumber,
      frequencyByNumber,
      recentFrequencyByNumber,
      omissionByNumber,
      currentDraw: draws[0] ?? null,
    };
  }, [draws]);

  const filterGroups = useMemo(
    () =>
      buildFilterGroups(
        draws,
        statistics.zodiacByNumber,
        statistics.waveByNumber,
        statistics.recentFrequencyByNumber,
        statistics.omissionByNumber,
      ),
    [draws, statistics],
  );
  const candidateStats = useMemo(
    () =>
      analyzeNumbers(
        candidates,
        statistics.waveByNumber,
        statistics.recentFrequencyByNumber,
      ),
    [candidates, statistics],
  );
  const zodiacHeaders = Array.from(
    { length: 12 },
    (_, index) => statistics.zodiacByNumber.get(index + 1) ?? "—",
  );
  const selectedZodiacs = useMemo(() => {
    const selectionByZodiac = new Map<string, PickerMode>();
    filterSteps.forEach((step) => {
      if (step.action === "去" || step.action === "留") {
        selectionByZodiac.set(
          step.label,
          step.action === "去" ? "exclude" : "keep",
        );
      }
    });
    return selectionByZodiac;
  }, [filterSteps]);
  const waveCounts = useMemo(
    () =>
      candidates.reduce(
        (counts, number) => {
          counts[statistics.waveByNumber.get(number) ?? "red"] += 1;
          return counts;
        },
        { red: 0, blue: 0, green: 0 },
      ),
    [candidates, statistics.waveByNumber],
  );
  const selectedNumberHistory = useMemo(
    () =>
      selectedNumber === null ? null : getNumberHistory(draws, selectedNumber),
    [draws, selectedNumber],
  );

  useEffect(
    () => () => {
      if (longPressTimer.current !== null) {
        window.clearTimeout(longPressTimer.current);
      }
    },
    [],
  );

  const rememberChange = () => {
    setUndoStack((history) => [
      ...history,
      { candidates, steps: filterSteps, lockedNumbers },
    ]);
    setGeneratedNumbers(null);
    setMessage("");
  };

  const toggleFilter = (label: string, matches: number[]) => {
    const action = mode === "exclude" ? "去" : "留";
    const matchingSteps = filterSteps.filter(
      (step) =>
        (step.action === "去" || step.action === "留") &&
        step.label === label &&
        step.matches.length === matches.length &&
        step.matches.every((number, index) => number === matches[index]),
    );
    const isAlreadySelected = matchingSteps.some(
      (step) => step.action === action,
    );

    rememberChange();
    const matchingStepIds = new Set(matchingSteps.map((step) => step.id));
    const nextSteps = filterSteps.filter(
      (step) => !matchingStepIds.has(step.id),
    );
    if (!isAlreadySelected) {
      nextSteps.push({
        id: (filterSteps.at(-1)?.id ?? 0) + 1,
        action,
        label,
        matches,
        count: 0,
      });
    }

    const replayed = replayFilterSteps(nextSteps, lockedNumbers);
    setCandidates(replayed.candidates);
    setFilterSteps(replayed.steps);
  };

  const isFilterSelected = (label: string, matches: number[]) => {
    return filterSteps.some(
      (step) =>
        (step.action === "去" || step.action === "留") &&
        step.label === label &&
        step.matches.length === matches.length &&
        step.matches.every((number, index) => number === matches[index]),
    );
  };

  const applyNumberDecision = (decision: "keep" | "exclude") => {
    if (selectedNumber === null) {
      return;
    }
    const alreadySelected = candidates.includes(selectedNumber);
    if (
      (decision === "keep" && alreadySelected) ||
      (decision === "exclude" && !alreadySelected)
    ) {
      setSelectedNumber(null);
      return;
    }
    rememberChange();
    const nextCandidates =
      decision === "keep"
        ? [...candidates, selectedNumber].sort((first, second) => first - second)
        : candidates.filter((number) => number !== selectedNumber);
    setCandidates(nextCandidates);
    if (decision === "exclude") {
      setLockedNumbers((current) =>
        current.filter((number) => number !== selectedNumber),
      );
    }
    setFilterSteps((steps) => [
      ...steps,
      {
        id: (steps.at(-1)?.id ?? 0) + 1,
        action: decision === "keep" ? "保留" : "排除",
        label: formatNumber(selectedNumber),
        matches: [selectedNumber],
        count: nextCandidates.length,
      },
    ]);
    setSelectedNumber(null);
  };

  const removeFilterStep = (stepId: number) => {
    if (!filterSteps.some((step) => step.id === stepId)) {
      return;
    }

    rememberChange();
    const replayed = replayFilterSteps(
      filterSteps.filter((step) => step.id !== stepId),
      lockedNumbers,
    );

    setCandidates(replayed.candidates);
    setFilterSteps(replayed.steps);
  };

  const toggleZodiacFilter = (zodiac: string) => {
    const matches = allNumbers.filter(
      (number) => statistics.zodiacByNumber.get(number) === zodiac,
    );
    toggleFilter(zodiac, matches);
  };

  const toggleLock = (number: number) => {
    if (!candidates.includes(number)) {
      setMessage("请先将该号码保留在候选范围内，再锁定号码。");
      return;
    }
    setGeneratedNumbers(null);
    setMessage("");
    setLockedNumbers((current) =>
      current.includes(number)
        ? current.filter((value) => value !== number)
        : [...current, number].sort((first, second) => first - second),
    );
  };

  const startLongPress = (number: number) => {
    longPressNumber.current = null;
    longPressTimer.current = window.setTimeout(() => {
      longPressNumber.current = number;
      toggleLock(number);
    }, 550);
  };

  const endLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const undo = () => {
    const previous = undoStack.at(-1);
    if (!previous) {
      return;
    }
    setCandidates(previous.candidates);
    setFilterSteps(previous.steps);
    setLockedNumbers(previous.lockedNumbers);
    setUndoStack((history) => history.slice(0, -1));
    setGeneratedNumbers(null);
    setMessage("");
  };

  const clearAll = () => {
    setUndoStack((history) => [
      ...history,
      { candidates, steps: filterSteps, lockedNumbers },
    ]);
    setCandidates(allNumbers);
    setFilterSteps([]);
    setLockedNumbers([]);
    setGeneratedNumbers(null);
    setMessage("");
  };

  const showCopyToast = (text: string) => {
    if (copyToastTimer.current !== null) {
      window.clearTimeout(copyToastTimer.current);
    }
    setCopyToast(text);
    copyToastTimer.current = window.setTimeout(() => {
      setCopyToast("");
      copyToastTimer.current = null;
    }, 2600);
  };

  const copyNumbers = async (numbers: number[], successMessage: string) => {
    const text = numbers.map(formatNumber).join(",");
    try {
      await copyTextToClipboard(text);
      setCopyFallback(null);
      showCopyToast(successMessage);
    } catch {
      setMessage("");
      setCopyFallback({ text, successMessage });
    }
  };

  const copyCandidates = () =>
    copyNumbers(candidates, "剩余号码已复制。");

  const retryCopy = async () => {
    if (copyFallback === null) {
      return;
    }
    try {
      await copyTextToClipboard(copyFallback.text);
      setCopyFallback(null);
      showCopyToast(copyFallback.successMessage);
    } catch {
      setMessage("自动复制仍不可用，请在文本框中手动复制。");
    }
  };

  const persistPlans = (nextPlans: SavedPlan[]) => {
    setSavedPlans(nextPlans);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(nextPlans));
      setStorageError("");
    } catch {
      setStorageError("浏览器本机存储不可用，方案仅保留在当前页面。");
    }
  };

  const generatePlan = () => {
    if (candidates.length < targetCount) {
      setMessage(`当前只剩 ${candidates.length} 个候选号码，无法生成 ${targetCount} 码方案。`);
      return;
    }
    if (lockedNumbers.length > targetCount) {
      setMessage(`已锁定 ${lockedNumbers.length} 码，超过目标数量 ${targetCount} 码。`);
      return;
    }

    const selected = [...lockedNumbers];
    const pool = candidates.filter((number) => !lockedNumbers.includes(number));
    const frequencyValues = allNumbers.map(
      (number) => statistics.recentFrequencyByNumber.get(number) ?? 0,
    );
    const averageFrequency =
      frequencyValues.reduce((total, count) => total + count, 0) /
      frequencyValues.length;
    const rankedPool = pool
      .map((number) => ({
        number,
        random: Math.random(),
        frequency: statistics.recentFrequencyByNumber.get(number) ?? 0,
      }))
      .sort((first, second) => {
        if (tendency === "偏热") {
          return second.frequency - first.frequency || first.random - second.random;
        }
        if (tendency === "偏冷") {
          return first.frequency - second.frequency || first.random - second.random;
        }
        if (tendency === "稳健") {
          return (
            Math.abs(first.frequency - averageFrequency) -
              Math.abs(second.frequency - averageFrequency) ||
            first.random - second.random
          );
        }
        return first.random - second.random;
      });

    while (selected.length < targetCount && rankedPool.length > 0) {
      let selectedIndex = 0;
      if (tendency === "均衡") {
        let lowestScore = Number.POSITIVE_INFINITY;
        rankedPool.forEach((item, index) => {
          const wave = statistics.waveByNumber.get(item.number) ?? "red";
          const oddCount = selected.filter((number) => number % 2 === 1).length;
          const evenCount = selected.length - oddCount;
          const bigCount = selected.filter((number) => number >= 25).length;
          const smallCount = selected.length - bigCount;
          const waveCount = selected.filter(
            (number) => statistics.waveByNumber.get(number) === wave,
          ).length;
          const score =
            Math.abs(oddCount + (item.number % 2 === 1 ? 1 : 0) - evenCount - (item.number % 2 === 0 ? 1 : 0)) +
            Math.abs(bigCount + (item.number >= 25 ? 1 : 0) - smallCount - (item.number < 25 ? 1 : 0)) +
            waveCount +
            item.random * 0.35;
          if (score < lowestScore) {
            lowestScore = score;
            selectedIndex = index;
          }
        });
      }
      selected.push(rankedPool.splice(selectedIndex, 1)[0].number);
    }

    setGeneratedNumbers(selected.sort((first, second) => first - second));
    setMessage("");
  };

  const saveGeneratedPlan = () => {
    if (!generatedNumbers) {
      setMessage("请先生成方案，再保存。");
      return;
    }
    if (savedPlans.length >= 5) {
      setMessage("本机最多保存 5 套方案；删除旧方案后可继续保存。");
      return;
    }
    const plan: SavedPlan = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toLocaleString("zh-CN"),
      issue: statistics.currentDraw?.issue ?? "暂无开奖期号",
      numbers: generatedNumbers,
      target: targetCount,
      tendency,
    };
    persistPlans([plan, ...savedPlans]);
    setMessage("方案已保存到本机。");
  };

  const removeSavedPlan = (id: string) => {
    persistPlans(savedPlans.filter((plan) => plan.id !== id));
  };

  const restorePlan = (plan: SavedPlan) => {
    setGeneratedNumbers(plan.numbers);
    setTargetCount(plan.target);
    setTendency(plan.tendency);
    setShowSavedPlans(false);
  };

  const loadAllNumbers = () => {
    rememberChange();
    setCandidates(allNumbers);
    setFilterSteps([]);
    setLockedNumbers([]);
  };

  return (
    <div className="number-picker">
      <header className="picker-header">
        <button aria-label="返回首页" onClick={onBack} type="button">
          <ArrowLeft size={21} />
        </button>
        <h1>AI智能挑码</h1>
        <button
          aria-expanded={showSavedPlans}
          aria-label="历史方案"
          onClick={() => setShowSavedPlans((open) => !open)}
          type="button"
        >
          <History size={21} />
        </button>
      </header>

      <section aria-label="49个候选号码" className="picker-number-panel">
        <div className="picker-zodiac-head">
          {zodiacHeaders.map((zodiac, index) => (
            <button
              aria-label={`${zodiac}肖，点击按当前方式筛选，再次点击撤销该筛选`}
              aria-pressed={selectedZodiacs.has(zodiac)}
              className={
                selectedZodiacs.has(zodiac)
                  ? `selected-${selectedZodiacs.get(zodiac)}`
                  : ""
              }
              key={`${zodiac}-${index}`}
              onClick={() => toggleZodiacFilter(zodiac)}
              type="button"
            >
              {zodiac}
            </button>
          ))}
        </div>
        <div className="picker-number-grid">
          {allNumbers.map((number) => {
            const wave = statistics.waveByNumber.get(number) ?? "red";
            const zodiac = statistics.zodiacByNumber.get(number) ?? "—";
            const isCandidate = candidates.includes(number);
            const isLocked = lockedNumbers.includes(number);
            return (
              <button
                aria-label={`${zodiac}肖 ${formatNumber(number)}号 ${waveLabel(wave)}波${isCandidate ? "候选" : "已排除"}${isLocked ? "，已锁定" : ""}`}
                aria-haspopup="dialog"
                aria-pressed={isCandidate}
                className={`picker-number-ball wave-${wave}${isCandidate ? "" : " excluded"}${isLocked ? " locked" : ""}`}
                key={number}
                onClick={() => {
                  if (longPressNumber.current === number) {
                    longPressNumber.current = null;
                    return;
                  }
                  setSelectedNumber(number);
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  toggleLock(number);
                }}
                onPointerDown={() => startLongPress(number)}
                onPointerLeave={endLongPress}
                onPointerUp={endLongPress}
                title="点击查看号码详情；长按或右键锁定"
                type="button"
              >
                {formatNumber(number)}
                {isLocked && <LockKeyhole aria-hidden="true" size={11} />}
              </button>
            );
          })}
        </div>
        <div className="picker-number-counts">
          <span>
            剩余 <strong>{candidates.length}</strong> 个
          </span>
          <span className="wave-count wave-count-red">● 红 {waveCounts.red}</span>
          <span className="wave-count wave-count-blue">● 蓝 {waveCounts.blue}</span>
          <span className="wave-count wave-count-green">● 绿 {waveCounts.green}</span>
        </div>
        {filterSteps.length > 0 && (
          <p className="picker-filter-summary">
            共筛选 {filterSteps.length} 项条件
          </p>
        )}
      </section>

      <section aria-label="上期开奖号码" className="picker-last-draw">
        <strong>第{statistics.currentDraw?.issue ?? "—"}期</strong>
        {statistics.currentDraw ? (
          <div className="picker-last-balls">
            {statistics.currentDraw.numbers.map((number, index) => (
              <span
                className={`wave-${statistics.currentDraw?.waves[index] ?? "red"}`}
                key={`${statistics.currentDraw?.issue}-${number}`}
              >
                {formatNumber(number)}
              </span>
            ))}
          </div>
        ) : (
          <span className="picker-data-status">
            {loading ? "正在读取历史数据…" : "暂无可用历史记录"}
          </span>
        )}
      </section>

      <div aria-label="候选号码操作" className="picker-actions">
        <button
          className={mode === "exclude" ? "active danger" : ""}
          onClick={() => setMode("exclude")}
          type="button"
        >
          <X size={15} /> 排除
        </button>
        <button
          className={mode === "keep" ? "active keep" : ""}
          onClick={() => setMode("keep")}
          type="button"
        >
          <Check size={15} /> 保留
        </button>
        <button disabled={undoStack.length === 0} onClick={undo} type="button">
          <Undo2 size={15} /> 撤销
        </button>
        <button onClick={clearAll} type="button">
          <X size={15} /> 清空
        </button>
        <button onClick={copyCandidates} type="button">
          <Copy size={15} /> 复制
        </button>
      </div>

      <section className="picker-trajectory">
        <div className="picker-section-header">
          <h2>
            筛选轨迹 <span>{filterSteps.length}项</span>
          </h2>
          <button onClick={loadAllNumbers} type="button">
            全部清除
          </button>
        </div>
        <div className="picker-trajectory-list">
          <div className="picker-trajectory-all">
            <strong>全部号码</strong>
            <span>49个</span>
          </div>
          {filterSteps.map((step) => (
            <div className="picker-trajectory-step" key={step.id}>
              <span>
                {step.action}
              </span>
              <strong>{step.label}</strong>
              <small>{step.count}码</small>
              <button
                aria-label={`删除${step.action}${step.label}筛选`}
                className="picker-trajectory-remove"
                onClick={() => removeFilterStep(step.id)}
                type="button"
              >
                <X aria-hidden="true" size={12} />
              </button>
            </div>
          ))}
          {filterSteps.length === 0 && (
            <p className="picker-muted">尚未设置筛选条件</p>
          )}
        </div>
      </section>

      <section aria-label="号码属性筛选" className="picker-filter-panel">
        <div className="picker-quick-filter">
          <h2>全部号码</h2>
          <button
            aria-pressed={isFilterSelected("全部号码", allNumbers)}
            className={isFilterSelected("全部号码", allNumbers) ? "selected" : ""}
            onClick={() => toggleFilter("全部号码", allNumbers)}
            type="button"
          >
            全部号码 <span>49个</span>
          </button>
        </div>
        {filterGroups.map((group) => (
          <div className="picker-filter-group" key={group.title}>
            <h3>{group.title}</h3>
            <div>
              {group.options.map((option) => (
                <button
                  aria-label={`${mode === "exclude" ? "排除" : "保留"}${option.label}，${option.numbers.length}个号码`}
                  aria-pressed={isFilterSelected(option.label, option.numbers)}
                  className={`picker-filter-option${isFilterSelected(option.label, option.numbers) ? " selected" : ""}`}
                  key={option.label}
                  onClick={() => toggleFilter(option.label, option.numbers)}
                  type="button"
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="picker-settings">
        <div className="picker-section-header">
          <div>
            <h2>方案设置</h2>
            <p>锁定号码会保留在每套方案中</p>
          </div>
        </div>
        <div className="picker-setting-row">
          <strong>目标数量</strong>
          <div>
            {targetCounts.map((count) => (
              <button
                className={targetCount === count ? "selected" : ""}
                key={count}
                onClick={() => {
                  setTargetCount(count);
                  setGeneratedNumbers(null);
                }}
                type="button"
              >
                {count}码
              </button>
            ))}
          </div>
        </div>
        <div className="picker-setting-row">
          <strong>数据倾向</strong>
          <div>
            {tendencies.map((option) => (
              <button
                className={tendency === option ? "selected" : ""}
                key={option}
                onClick={() => {
                  setTendency(option);
                  setGeneratedNumbers(null);
                }}
                type="button"
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <div className="picker-lock-summary">
          已锁定 <strong>{lockedNumbers.length}</strong> 码
          {lockedNumbers.length > 0 && (
            <span>{lockedNumbers.map(formatNumber).join("、")}</span>
          )}
          {lockedNumbers.length === 0 && (
            <span>长按号码或在号码详情中锁定</span>
          )}
        </div>
      </section>

      <section className="picker-analysis">
        <div className="picker-analysis-heading">
          <div className="picker-analysis-icon">
            <Sparkles size={20} />
          </div>
          <div>
            <h2>AI分析当前结果</h2>
            <p>基于当前 {candidates.length} 个候选号码</p>
          </div>
          <strong className="picker-analysis-score">
            {candidateStats.score}
            <small>结构分</small>
          </strong>
        </div>
        <div className="picker-analysis-grid">
          <div><span>单双</span><strong>{candidateStats.odd}:{candidateStats.even}</strong></div>
          <div><span>大小</span><strong>{candidateStats.big}:{candidateStats.small}</strong></div>
          <div><span>波色</span><strong>{candidateStats.red}:{candidateStats.blue}:{candidateStats.green}</strong></div>
          <div><span>冷热</span><strong>{candidateStats.hot}:{candidateStats.warm}:{candidateStats.cold}</strong></div>
        </div>
        <p className="picker-analysis-copy">
          {draws.length > 0
            ? `统计覆盖 ${draws.length} 期历史记录。当前按${tendency}倾向整理候选号码，可调整筛选后生成方案。`
            : "历史数据暂不可用；候选号码属性统计仍可查看，冷热分析将在数据载入后更新。"}
        </p>
        <div className="picker-next-step">
          <div>
            <Sparkles size={17} />
            <strong>分析提示</strong>
          </div>
          <span>
            {getAnalysisSuggestion(candidateStats, candidates.length)}
          </span>
          <small>按本地统计生成，不连接生成式 AI 服务</small>
        </div>
      </section>

      <p className="picker-disclaimer">
        号码组合只根据当前筛选和历史属性生成，不代表未来结果，也不承诺收益。
      </p>

      {generatedNumbers && (
        <section className="picker-generated-plan">
          <div className="picker-section-header">
            <div>
              <h2>本次挑码方案</h2>
              <p>{tendency} · {targetCount}码</p>
            </div>
            <button
              aria-label="关闭生成方案"
              onClick={() => setGeneratedNumbers(null)}
              type="button"
            >
              <X size={18} />
            </button>
          </div>
          <div className="picker-generated-balls">
            {generatedNumbers.map((number) => (
              <span
                className={`wave-${statistics.waveByNumber.get(number) ?? "red"}`}
                key={number}
              >
                {formatNumber(number)}
              </span>
            ))}
          </div>
          <div className="picker-generated-actions">
            <button onClick={saveGeneratedPlan} type="button">
              <Check size={15} /> 保存方案
            </button>
            <button onClick={generatePlan} type="button">
              <RefreshCw size={15} /> 重新生成
            </button>
          </div>
        </section>
      )}

      {showSavedPlans && (
        <section className="picker-saved-plans">
          <div className="picker-section-header">
            <div>
              <h2>我的挑码方案</h2>
              <p>方案仅保存在当前设备，最多 5 套</p>
            </div>
            <button
              aria-label="收起历史方案"
              onClick={() => setShowSavedPlans(false)}
              type="button"
            >
              <ChevronDown size={18} />
            </button>
          </div>
          {savedPlans.length === 0 ? (
            <div className="picker-empty-plans">
              <History size={21} />
              <strong>暂无保存方案</strong>
              <span>生成方案后点击“保存方案”即可留存</span>
            </div>
          ) : (
            <div className="picker-saved-list">
              {savedPlans.map((plan) => (
                <article className="picker-saved-item" key={plan.id}>
                  <div>
                    <strong>第{plan.issue}期 · {plan.target}码 · {plan.tendency}</strong>
                    <span>{plan.numbers.map(formatNumber).join("、")}</span>
                    <small>{plan.createdAt}</small>
                  </div>
                  <button onClick={() => restorePlan(plan)} type="button">使用</button>
                  <button
                    aria-label={`删除第${plan.issue}期方案`}
                    onClick={() => removeSavedPlan(plan.id)}
                    type="button"
                  >
                    <X size={15} />
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {(message || storageError) && (
        <p aria-live="polite" className="picker-message">
          {message || storageError}
        </p>
      )}
      {copyToast && (
        <p aria-live="polite" className="picker-toast" role="status">
          {copyToast}
        </p>
      )}

      {copyFallback !== null && (
        <div className="picker-copy-backdrop">
          <section
            aria-labelledby="picker-copy-title"
            aria-modal="true"
            className="picker-copy-dialog"
            role="dialog"
          >
            <header>
              <div>
                <h2 id="picker-copy-title">复制号码</h2>
                <p>自动复制被浏览器拦截，请点按文本框后手动复制。</p>
              </div>
              <button
                aria-label="关闭复制窗口"
                onClick={() => setCopyFallback(null)}
                type="button"
              >
                <X size={18} />
              </button>
            </header>
            <textarea
              aria-label="待复制号码"
              autoFocus
              onClick={(event) => event.currentTarget.select()}
              onFocus={(event) => event.currentTarget.select()}
              readOnly
              value={copyFallback.text}
            />
            <footer>
              <button
                className="picker-copy-retry"
                onClick={() => void retryCopy()}
                type="button"
              >
                <Copy size={15} /> 再试一次
              </button>
              <button
                onClick={() => setCopyFallback(null)}
                type="button"
              >
                完成
              </button>
            </footer>
          </section>
        </div>
      )}

      <div className="picker-generate-bar">
        <button
          disabled={candidates.length < targetCount || lockedNumbers.length > targetCount}
          onClick={generatePlan}
          type="button"
        >
          <span className="picker-generate-icon"><Sparkles size={20} /></span>
          <span>
            <strong>生成AI方案</strong>
            <small>当前候选{candidates.length}码 · 目标{targetCount}码</small>
          </span>
        </button>
      </div>

      {selectedNumber !== null && selectedNumberHistory && (
        <div
          className="picker-detail-backdrop"
          onClick={() => setSelectedNumber(null)}
        >
          <section
            aria-labelledby="picker-detail-title"
            aria-modal="true"
            className="picker-detail-dialog"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <header className="picker-detail-header">
              <div
                className={`picker-detail-ball wave-${statistics.waveByNumber.get(selectedNumber) ?? "red"}`}
              >
                {formatNumber(selectedNumber)}
              </div>
              <div>
                <h2 id="picker-detail-title">
                  {formatNumber(selectedNumber)}号 ·{" "}
                  {zodiacEmojis[statistics.zodiacByNumber.get(selectedNumber) ?? ""] ?? "◉"}
                  {statistics.zodiacByNumber.get(selectedNumber) ?? "—"}
                </h2>
                <p>
                  {waveLabel(statistics.waveByNumber.get(selectedNumber) ?? "red")}波 ·{" "}
                  {getNumberElement(selectedNumber)}行 ·{" "}
                  {selectedNumber % 2 === 1 ? "单" : "双"} ·{" "}
                  {selectedNumber >= 25 ? "大" : "小"} · {selectedNumber % 10}尾
                </p>
              </div>
              <button
                aria-label="关闭号码详情"
                className="picker-detail-close"
                onClick={() => setSelectedNumber(null)}
                type="button"
              >
                <X size={20} />
              </button>
            </header>

            <div className="picker-detail-tags">
              <span>{sumDigits(selectedNumber) % 2 === 1 ? "合单" : "合双"}</span>
              <span>{sumDigits(selectedNumber) >= 7 ? "合大" : "合小"}</span>
              <span>{selectedNumber % 10 >= 5 ? "尾大" : "尾小"}</span>
              <span>
                {getNumberTemperature(
                  selectedNumber,
                  statistics.recentFrequencyByNumber,
                )}
              </span>
            </div>

            <section className="picker-reduction-card">
              <div className="picker-reduction-icon">
                <Activity size={20} />
              </div>
              <div>
                <strong>今日降倍信息</strong>
                <span>当前公开数据接口未提供降倍号码或生肖信息</span>
              </div>
              <div className="picker-reduction-status">
                <span>号码 不可用</span>
                <span>生肖 不可用</span>
              </div>
            </section>

            <section className="picker-detail-section">
              <div className="picker-detail-section-title">
                <h3><BarChart3 size={17} /> 历史出现位置</h3>
                <p>正码为前6个号码，特码为第7个号码</p>
              </div>
              <div className="picker-history-table">
                <div className="picker-history-row picker-history-head">
                  <strong>统计周期</strong>
                  <strong>正码</strong>
                  <strong>特码</strong>
                  <strong>合计</strong>
                </div>
                {[...selectedNumberHistory.periods, selectedNumberHistory.current].map(
                  (period) => (
                    <div className="picker-history-row" key={period.label}>
                      <strong>{period.label}</strong>
                      <span>{period.regular}</span>
                      <span>{period.special}</span>
                      <b>{period.regular + period.special}</b>
                    </div>
                  ),
                )}
              </div>
            </section>

            <section className="picker-detail-section">
              <div className="picker-detail-section-title">
                <h3><History size={17} /> 当前遗漏</h3>
                <p>正码与特码分开统计</p>
              </div>
              <div className="picker-omission-grid">
                {[
                  {
                    label: "正码遗漏",
                    detail: selectedNumberHistory.regularOmission,
                  },
                  {
                    label: "特码遗漏",
                    detail: selectedNumberHistory.specialOmission,
                  },
                  {
                    label: "综合遗漏",
                    detail: selectedNumberHistory.overallOmission,
                  },
                ].map(({ label, detail }) => (
                  <div className="picker-omission-card" key={label}>
                    <span>{label}</span>
                    <strong>{detail.count}期</strong>
                    <small>
                      {detail.issue ? `第${detail.issue}期` : "当前数据范围内未出现"}
                    </small>
                  </div>
                ))}
              </div>
            </section>

            <p className="picker-detail-note">
              {candidates.includes(selectedNumber)
                ? `${formatNumber(selectedNumber)}目前仍在候选范围内。`
                : `${formatNumber(selectedNumber)}目前已排除。`}{" "}
              历史统计只描述已载入记录，不代表下一期开奖结果。
            </p>

            <footer className="picker-detail-actions">
              <button
                className="keep"
                onClick={() => applyNumberDecision("keep")}
                type="button"
              >
                保留此码
              </button>
              <button
                className="exclude"
                onClick={() => applyNumberDecision("exclude")}
                type="button"
              >
                排除此码
              </button>
              <button
                className="lock"
                onClick={() => {
                  toggleLock(selectedNumber);
                  if (candidates.includes(selectedNumber)) {
                    setSelectedNumber(null);
                  }
                }}
                type="button"
              >
                {lockedNumbers.includes(selectedNumber) ? "解除锁定" : "锁定号码"}
              </button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}
