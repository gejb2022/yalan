"use client";

import {
  ArrowLeft,
  ArrowLeftRight,
  Calculator,
  Check,
  Copy,
  FileText,
  GitFork,
  Hash,
  ListTree,
  Shuffle,
  RotateCcw,
  X,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatNumber, getNumberWave, ZODIAC_NAMES } from "@/lib/lottery";

type ToolboxToolId =
  | "duplicates"
  | "missing"
  | "shuffle"
  | "zodiac-duplicates"
  | "split"
  | "convert"
  | "group-duplicates"
  | "calculator"
  | "split-helper"
  | "bill";

type ToolCard = {
  id: ToolboxToolId;
  title: string;
  description: string;
  icon: LucideIcon;
  tone: string;
};

const referenceStyledToolIds: ReadonlySet<ToolboxToolId> = new Set([
  "shuffle",
  "zodiac-duplicates",
  "split",
  "convert",
  "group-duplicates",
  "split-helper",
  "calculator",
]);

type CalculationResult = {
  size: number;
  count: number;
  combinations: string[];
};

type DuplicateRankingGroup = {
  count: number;
  numbers: number[];
};

type DuplicateResults = {
  inputCount: number;
  summary: string;
  distinctNumbers: number[];
  repeatedNumbers: number[];
  uniqueNumbers: number[];
  missingNumbers: number[];
  rankingGroups: DuplicateRankingGroup[];
};

type MissingResults = {
  summary: string;
  missingNumbers: number[];
  presentNumbers: number[];
};

type ZodiacModalState = {
  title: string;
  numbers: number[];
};

type SplitHelperEntry = {
  number: number;
  amount: number | null;
};

type SplitHelperResults = {
  summary: string;
  entries: SplitHelperEntry[];
  totalAmount: number | null;
  errors: string[];
  unrecognizedNumbers: string[];
};

type SplitHelperLine = {
  numbers: number[];
  amount: number;
  unit: "" | "元" | "米";
};

type SplitHelperGroup = {
  lines: SplitHelperLine[];
  subtotal: number;
};

type SplitHelperSplitResults = {
  groups: SplitHelperGroup[];
  before: number;
  after: number;
};

const splitHelperFormatPreviewGroup: SplitHelperGroup = {
  lines: [
    { numbers: [47, 48], amount: 350, unit: "米" },
    { numbers: [29, 4], amount: 290, unit: "元" },
    {
      numbers: [41, 6, 16, 39, 44, 43, 1, 12, 3, 37],
      amount: 200,
      unit: "元",
    },
  ],
  subtotal: 0,
};

const toolCards: ToolCard[] = [
  {
    id: "duplicates",
    title: "重复数字筛选器",
    description: "",
    icon: Copy,
    tone: "coral",
  },
  {
    id: "missing",
    title: "数字缺失检测器",
    description: "",
    icon: ZoomIn,
    tone: "blue",
  },
  {
    id: "shuffle",
    title: "数字打乱器",
    description: "",
    icon: Shuffle,
    tone: "violet",
  },
  {
    id: "zodiac-duplicates",
    title: "生肖重复筛选器",
    description: "",
    icon: RotateCcw,
    tone: "gold",
  },
  {
    id: "split",
    title: "数字拆分器",
    description: "",
    icon: GitFork,
    tone: "green",
  },
  {
    id: "convert",
    title: "数字转换生肖",
    description: "",
    icon: ArrowLeftRight,
    tone: "teal",
  },
  {
    id: "group-duplicates",
    title: "组号重复筛选器",
    description: "",
    icon: ListTree,
    tone: "orange",
  },
  {
    id: "calculator",
    title: "复式计算器",
    description: "",
    icon: Calculator,
    tone: "indigo",
  },
  {
    id: "split-helper",
    title: "拆单助手",
    description: "",
    icon: GitFork,
    tone: "rose",
  },
  {
    id: "bill",
    title: "账单助手",
    description: "录单 · 查看账单",
    icon: FileText,
    tone: "slate",
  },
];

const toolDetails: Record<
  Exclude<ToolboxToolId, "bill">,
  { title: string; description: string; action: string; example: string }
> = {
  duplicates: {
    title: "重复数字筛选器",
    description:
      "从混合文本中提取01-49数字，统计每个数字出现次数，输出去重、重复、唯一数字和次数排行榜",
    action: "开始筛选",
    example:
      "01 02 03 04 05 01 02 06 07 08 09 10 01 03 05 11 12 13 14 15 16 17 18 19 20 02 04",
  },
  missing: {
    title: "数字缺失检测器",
    description:
      "提取指定范围内出现过的数字，自动去重后检测缺失的数字，重复数字不影响结果",
    action: "开始统计",
    example:
      "01 02 02 03 03 03 07 20 05 08 10 12 15 18 22 25 28 30 33 35 38 40 42 45 49",
  },
  shuffle: {
    title: "数字打乱器",
    description:
      "提取数字后按选择方式排列，支持随机打乱、从小到大、从大到小，可选择去重",
    action: "打乱数字",
    example: "03, 08, 12, 18, 27, 38, 49",
  },
  "zodiac-duplicates": {
    title: "生肖重复筛选器",
    description:
      "仅识别12生肖汉字（鼠牛虎兔龙蛇马羊猴鸡狗猪），其他汉字/数字/标点全部忽略，统计出现次数",
    action: "开始筛选",
    example: "鼠牛虎兔龙蛇马羊猴鸡狗猪鼠牛虎兔马马羊猴鸡狗猪鼠牛",
  },
  split: {
    title: "数字拆分器",
    description:
      "提取数字后按指定组数平均拆分，不能平均分则前面的组多1个，支持随机/顺序/倒序",
    action: "开始拆分",
    example: "01 02 03 04 05 06 07 08 09 10 11 12",
  },
  convert: {
    title: "数字转换生肖",
    description:
      "输入数字，自动去重并转换为对应生肖分组，支持多种分隔符和带文字输入",
    action: "开始转换",
    example: "01 07 12 18 27 35 49",
  },
  "group-duplicates": {
    title: "组号重复筛选器",
    description:
      "支持二中二、三中三、2-5连肖重复筛选，自动识别分组查找重复组合",
    action: "查找重复组",
    example:
      "2 31\n15 44\n12 41\n12 16\n13 34\n10 46\n18 30\n14 41\n6 27\n4 47\n26 47\n22 27\n17 20\n25 43\n3 10\n17 40",
  },
  calculator: {
    title: "复式计算器",
    description: "输入号码、生肖或尾数，快速计算复式组数，支持展开明细",
    action: "立即查询",
    example: "01-02-03-04-05-06",
  },
  "split-helper": {
    title: "拆单助手",
    description: "",
    action: "开始识别",
    example: "02,04,07,08各400\n38,02各50元，30各100元",
  },
};

const zodiacSet: ReadonlySet<string> = new Set(ZODIAC_NAMES);
const zodiacAliases: Record<string, string> = {
  龍: "龙",
  馬: "马",
  雞: "鸡",
  豬: "猪",
};

function extractNumbers(value: string): number[] {
  return (value.match(/\d+/g) ?? [])
    .map(Number)
    .filter((number) => Number.isInteger(number) && number >= 1 && number <= 49);
}

function extractSplitHelperNumbers(value: string): number[] {
  return (value.match(/\d+/g) ?? [])
    .filter((token) => token.length <= 2)
    .map(Number)
    .filter((number) => Number.isInteger(number) && number >= 1 && number <= 49);
}

function extractZodiacs(value: string): string[] {
  return Array.from(value)
    .map((character) => zodiacAliases[character] ?? character)
    .filter((character) => zodiacSet.has(character));
}

function extractTails(value: string): string[] {
  const rawNumbers = value.match(/\d+/g) ?? [];
  const isFullNumberInput = rawNumbers.some((number) => number.length > 1);
  return rawNumbers
    .map(Number)
    .filter((number) => Number.isInteger(number) && number >= 0 && number <= 49)
    .map((number) => String(isFullNumberInput ? number % 10 : number));
}

function formatItems(items: string[], separator: string, padded: boolean) {
  return items
    .map((item) => {
      const number = Number(item);
      return padded && Number.isInteger(number) && number >= 1 && number <= 49
        ? formatNumber(number)
        : item;
    })
    .join(separator === "\n" ? "\n" : separator);
}

function getCombinations<T>(items: T[], size: number): T[][] {
  const combinations: T[][] = [];
  const build = (start: number, current: T[]) => {
    if (current.length === size) {
      combinations.push(current);
      return;
    }

    for (let index = start; index <= items.length - (size - current.length); index += 1) {
      build(index + 1, [...current, items[index]]);
    }
  };
  build(0, []);
  return combinations;
}

function getBinomialCoefficient(total: number, selected: number): number {
  if (selected < 0 || selected > total) {
    return 0;
  }
  const size = Math.min(selected, total - selected);
  let result = 1;
  for (let index = 1; index <= size; index += 1) {
    result = (result * (total - size + index)) / index;
  }
  return Math.round(result);
}

function shuffleItems<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

export function recognizeSplitOrder(value: string): SplitHelperResults {
  const amounts = new Map<number, number | null>();
  const errors: string[] = [];
  const unrecognizedNumbers = new Set<string>();
  const pattern =
    /(^|[^\d])((?:\d{1,2}\s*[,，、./|｜ \t-]\s*)*\d{1,2})(?!\d)\s*各\s*(\d+(?:\.\d+)?)\s*(?:元|米)?/g;

  value.split(/\r?\n/).forEach((line, lineIndex) => {
    let matched = false;
    for (const match of line.matchAll(pattern)) {
      matched = true;
      (match[2].match(/\d+/g) ?? []).forEach((token) => {
        const number = Number(token);
        if (token.length > 2 || number < 1 || number > 49) {
          unrecognizedNumbers.add(token);
        }
      });
      const numbers = extractSplitHelperNumbers(match[2]);
      const amount = Number(match[3]);
      if (!Number.isFinite(amount) || amount <= 0) {
        continue;
      }
      numbers.forEach((number) => {
        const previous = amounts.get(number);
        amounts.set(
          number,
          amounts.has(number) && previous !== null
            ? (previous ?? 0) + amount
            : amount,
        );
      });
    }

    if (!matched) {
      (line.match(/\d+/g) ?? []).forEach((token) => {
        const number = Number(token);
        if (token.length > 2 || number < 1 || number > 49) {
          unrecognizedNumbers.add(token);
        }
      });
      const numbers = extractSplitHelperNumbers(line);
      if (numbers.length > 0) {
        numbers.forEach((number) => {
          if (!amounts.has(number)) {
            amounts.set(number, null);
          }
        });
      } else if (line.trim()) {
        errors.push(
          `第${lineIndex + 1}行：${line.trim()}（未找到"各"字且非号码列表）`,
        );
      }
    }
  });

  const entries = Array.from(amounts, ([number, amount]) => ({
    number,
    amount: amount === null ? null : Number(amount.toFixed(2)),
  })).sort((first, second) => first.number - second.number);
  const complete = entries.length > 0 && entries.every((entry) => entry.amount !== null);
  const totalAmount = complete
    ? Number(entries.reduce((sum, entry) => sum + (entry.amount ?? 0), 0).toFixed(2))
    : null;

  return {
    summary: `识别号码：${entries.length}个，${totalAmount === null ? "金额：未设置" : `总金额：${totalAmount}`}`,
    entries,
    totalAmount,
    errors,
    unrecognizedNumbers: Array.from(unrecognizedNumbers),
  };
}

function buildSplitHelperGroups(
  entries: SplitHelperEntry[],
  groupCount: number,
  step: number,
  randomness: "light" | "standard" | "high",
  unit: "none" | "yuan" | "mi" | "random",
  minAmount: number | null,
  maxAmount: number | null,
): SplitHelperSplitResults {
  const remaining = entries
    .filter((entry) => entry.amount !== null)
    .map((entry) => ({ number: entry.number, remaining: entry.amount as number }));
  const before = remaining.reduce((sum, entry) => sum + entry.remaining, 0);
  const groups: SplitHelperGroup[] = Array.from({ length: groupCount }, () => ({
    lines: [],
    subtotal: 0,
  }));

  remaining.forEach((entry) => {
    while (entry.remaining > 0) {
      let chunk = Math.min(step, entry.remaining);
      if (randomness === "high" && entry.remaining >= step * 2) {
        chunk = Math.min(step * 2, entry.remaining);
      }
      if (maxAmount !== null) {
        chunk = Math.min(chunk, maxAmount);
      }
      if (minAmount !== null) {
        chunk = Math.max(chunk, Math.min(minAmount, entry.remaining));
      }
      if (chunk <= 0) {
        break;
      }

      const groupIndex = groups.reduce(
        (leastIndex, group, index) =>
          group.subtotal < groups[leastIndex].subtotal ? index : leastIndex,
        0,
      );
      const resolvedUnit =
        unit === "yuan"
          ? "元"
          : unit === "mi"
            ? "米"
            : unit === "random"
              ? Math.random() < 0.5
                ? "元"
                : "米"
              : "";
      const group = groups[groupIndex];
      const existing = group.lines.find(
        (line) => line.amount === chunk && line.unit === resolvedUnit,
      );
      if (existing) {
        existing.numbers.push(entry.number);
      } else {
        group.lines.push({ numbers: [entry.number], amount: chunk, unit: resolvedUnit });
      }
      group.subtotal = Number((group.subtotal + chunk).toFixed(2));
      entry.remaining = Number((entry.remaining - chunk).toFixed(2));
    }
  });

  const after = groups.reduce((sum, group) => sum + group.subtotal, 0);
  return { groups, before, after: Number(after.toFixed(2)) };
}

export function NumberToolbox({
  zodiacByNumber,
  selectedYear,
  onExit,
  onOpenBill,
  onNotice,
}: {
  zodiacByNumber: Map<number, string>;
  selectedYear: number;
  onExit: () => void;
  onOpenBill: () => void;
  onNotice: (message: string) => void;
}) {
  const [activeTool, setActiveTool] = useState<ToolboxToolId | null>(null);
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [separator, setSeparator] = useState("、");
  const [order, setOrder] = useState("input");
  const [deduplicate, setDeduplicate] = useState(false);
  const [padNumbers, setPadNumbers] = useState(true);
  const [rangeStart, setRangeStart] = useState("1");
  const [rangeEnd, setRangeEnd] = useState("49");
  const [groupCount, setGroupCount] = useState("2");
  const [combinationSize, setCombinationSize] = useState("2");
  const [groupMode, setGroupMode] = useState("二中二");
  const [calculatorMode, setCalculatorMode] = useState("连码");
  const [recognizedCalculatorValues, setRecognizedCalculatorValues] =
    useState<string[] | null>(null);
  const [calculationResults, setCalculationResults] = useState<
    CalculationResult[] | null
  >(null);
  const [expandedSize, setExpandedSize] = useState<number | null>(null);
  const [duplicateResults, setDuplicateResults] =
    useState<DuplicateResults | null>(null);
  const [missingResults, setMissingResults] =
    useState<MissingResults | null>(null);
  const [zodiacModal, setZodiacModal] = useState<ZodiacModalState | null>(null);
  const [splitHelperResults, setSplitHelperResults] =
    useState<SplitHelperResults | null>(null);
  const [splitHelperFixedAmount, setSplitHelperFixedAmount] = useState("");
  const [splitHelperGroupCount, setSplitHelperGroupCount] = useState(4);
  const [splitHelperStep, setSplitHelperStep] = useState(10);
  const [splitHelperCustomStep, setSplitHelperCustomStep] = useState("");
  const [splitHelperMin, setSplitHelperMin] = useState("");
  const [splitHelperMax, setSplitHelperMax] = useState("");
  const [splitHelperRandomness, setSplitHelperRandomness] =
    useState<"light" | "standard" | "high">("standard");
  const [splitHelperUnit, setSplitHelperUnit] =
    useState<"none" | "yuan" | "mi" | "random">("random");
  const [splitHelperFormat, setSplitHelperFormat] =
    useState<"merged" | "perNumber">("merged");
  const [splitHelperSeparator, setSplitHelperSeparator] =
    useState<"comma" | "dash" | "slash" | "space" | "custom">("comma");
  const [splitHelperCustomSeparator, setSplitHelperCustomSeparator] =
    useState("");
  const [splitHelperConnector, setSplitHelperConnector] =
    useState<"each" | "equals" | "colon" | "space" | "custom">("each");
  const [splitHelperCustomConnector, setSplitHelperCustomConnector] =
    useState("");
  const [splitHelperOutputUnit, setSplitHelperOutputUnit] =
    useState<"original" | "none" | "yuan" | "mi" | "custom">("original");
  const [splitHelperCustomOutputUnit, setSplitHelperCustomOutputUnit] =
    useState("");
  const [splitHelperLineSeparator, setSplitHelperLineSeparator] =
    useState<
      "chineseComma" | "comma" | "semicolon" | "space" | "newline" | "custom"
    >("chineseComma");
  const [splitHelperCustomLineSeparator, setSplitHelperCustomLineSeparator] =
    useState("");
  const [splitHelperSplitResults, setSplitHelperSplitResults] =
    useState<SplitHelperSplitResults | null>(null);
  const zodiacContentRef = useRef<HTMLDivElement>(null);

  const activeDetails =
    activeTool && activeTool !== "bill" ? toolDetails[activeTool] : null;
  const hasReferenceStyle =
    activeTool !== null && referenceStyledToolIds.has(activeTool);
  const inputPlaceholder =
    activeTool === "calculator"
      ? calculatorMode === "连肖"
        ? "输入生肖，支持空格、逗号、横杠、文字混合输入，例如：鼠牛虎兔龙蛇"
        : calculatorMode === "连尾"
          ? "输入0-9尾数，支持空格、逗号、横杠、文字混合输入，例如：0-1-2-3-4-5"
          : "输入1-49号码，支持空格、逗号、横杠、文字混合输入，例如：01-02-03-04-05-06"
      : activeTool === "group-duplicates"
        ? "粘贴二中二或三中三组号内容，支持逗号、空格、换行、文字混合输入"
        : activeTool === "split-helper"
          ? activeDetails?.example ?? ""
          : "请输入数字或文本，支持空格、逗号、换行等分隔符";
  const calculatorValueKind =
    calculatorMode === "连肖"
      ? "zodiac"
      : calculatorMode === "连尾"
        ? "tail"
        : "number";
  const calculatorValueUnit =
    calculatorValueKind === "zodiac"
      ? "生肖"
      : calculatorValueKind === "tail"
        ? "尾数"
        : "号码";
  const zodiacGroups = zodiacModal
    ? ZODIAC_NAMES.map((zodiac) => ({
        zodiac,
        numbers: zodiacModal.numbers
          .filter((number) => zodiacByNumber.get(number) === zodiac)
          .sort((first, second) => first - second),
      })).filter(({ numbers }) => numbers.length > 0)
    : [];
  const unmappedZodiacNumbers = zodiacModal
    ? zodiacModal.numbers
        .filter((number) => !zodiacByNumber.has(number))
        .sort((first, second) => first - second)
    : [];
  const zodiacNamesInNumbers = zodiacModal
    ? Array.from(
        new Set(
          zodiacModal.numbers
            .map((number) => zodiacByNumber.get(number))
            .filter((zodiac): zodiac is string => Boolean(zodiac)),
        ),
      )
    : [];

  useEffect(() => {
    if (zodiacModal) {
      zodiacContentRef.current?.scrollTo(0, 0);
    }
  }, [zodiacModal]);

  const openTool = (tool: ToolboxToolId) => {
    if (tool === "bill") {
      onOpenBill();
      return;
    }
    setActiveTool(tool);
    setInput("");
    setOutput("");
    setRecognizedCalculatorValues(null);
    setCalculationResults(null);
    setExpandedSize(null);
    setDuplicateResults(null);
    setMissingResults(null);
    setSplitHelperResults(null);
    setSplitHelperSplitResults(null);
    setZodiacModal(null);
    setOrder(
      tool === "duplicates" || tool === "convert" ? "asc" : "input",
    );
    setSeparator(
      tool === "convert"
        ? "-"
        : tool === "duplicates" ||
            tool === "missing" ||
            referenceStyledToolIds.has(tool)
          ? ","
          : "、",
    );
    setPadNumbers(true);
    setRangeStart("1");
    setRangeEnd("49");
  };

  const goBack = () => {
    if (activeTool) {
      setActiveTool(null);
      setInput("");
      setOutput("");
      setRecognizedCalculatorValues(null);
      setCalculationResults(null);
      setExpandedSize(null);
      setDuplicateResults(null);
      setMissingResults(null);
      setZodiacModal(null);
      return;
    }
    onExit();
  };

  const clear = () => {
    setInput("");
    setOutput("");
    setRecognizedCalculatorValues(null);
    setCalculationResults(null);
    setExpandedSize(null);
    setDuplicateResults(null);
    setMissingResults(null);
    setZodiacModal(null);
  };

  const useExample = () => {
    if (activeDetails) {
      const example =
        activeTool === "calculator"
          ? calculatorMode === "连肖"
            ? "鼠牛虎兔龙蛇"
            : calculatorMode === "连尾"
              ? "0-1-2-3-4-5"
              : activeDetails.example
          : activeTool === "group-duplicates"
            ? groupMode === "连肖"
              ? "鼠牛虎 龙马羊 鼠牛虎 猴鸡狗"
              : groupMode === "三中三"
                ? "06,22,28   06,21,33   03,17,31\n14,21,45   28,30,32   03,05,19\n01,06,34   03,28,39  14,30,45\n29,35,41   04,43,48  08,29,36\n16,19,35   23,28,47    12,15,45\n17,26,31   18,34,43    28,30,31\n07,25,42\n新澳三中三各组"
                : activeDetails.example
            : activeDetails.example;
      setInput(example);
      setOutput("");
      setRecognizedCalculatorValues(null);
      setCalculationResults(null);
      setDuplicateResults(null);
      setMissingResults(null);
      setZodiacModal(null);
    }
  };

  const getCalculatorValues = (mode: string) => {
    let tokens: string[];
    if (mode === "连肖") {
      tokens = extractZodiacs(input);
    } else if (mode === "连尾") {
      tokens = extractTails(input);
    } else {
      tokens = extractNumbers(input).map((number) => formatNumber(number));
    }
    return Array.from(new Set(tokens.filter(Boolean)));
  };

  const copyResult = async () => {
    if (!output) {
      return;
    }
    try {
      await navigator.clipboard.writeText(output);
      onNotice("结果已复制");
    } catch {
      onNotice("复制失败，请检查浏览器剪贴板权限");
    }
  };

  const copyCombinations = async (combinations: string[]) => {
    try {
      await navigator.clipboard.writeText(combinations.join("\n"));
      onNotice("组合已复制");
    } catch {
      onNotice("复制失败，请检查浏览器剪贴板权限");
    }
  };

  const copyNumberList = async (numbers: number[]) => {
    try {
      await navigator.clipboard.writeText(
        formatItems(numbers.map(String), separator, padNumbers),
      );
      onNotice("号码已复制");
    } catch {
      onNotice("复制失败，请检查浏览器剪贴板权限");
    }
  };

  const showZodiacMapping = (title: string, numbers: number[]) => {
    setZodiacModal({
      title: title.replace(/\s*（\d+个）$/, ""),
      numbers,
    });
  };

  const pasteInput = async () => {
    try {
      const pastedText = await navigator.clipboard.readText();
      setInput(pastedText);
      setOutput("");
      if (activeTool === "split-helper") {
        const results = recognizeSplitOrder(pastedText);
        setSplitHelperResults(results);
        setSplitHelperSplitResults(null);
        setOutput(results.summary);
      }
    } catch {
      onNotice("无法读取剪贴板，请检查浏览器剪贴板权限");
    }
  };

  const processInput = () => {
    if (activeTool === "calculator") {
      setRecognizedCalculatorValues(null);
    }
    if (!activeTool || activeTool === "bill") {
      return;
    }
    if (!input.trim()) {
      setOutput("请先输入需要处理的内容。");
      setCalculationResults(null);
      return;
    }
    setCalculationResults(null);
    setDuplicateResults(null);
    setMissingResults(null);

    if (activeTool === "duplicates") {
      const parsedNumbers = extractNumbers(input);
      if (parsedNumbers.length === 0) {
        setOutput("未识别到 01–49 范围内的号码。");
        return;
      }

      const counts = new Map<number, number>();
      parsedNumbers.forEach((number) => {
        counts.set(number, (counts.get(number) ?? 0) + 1);
      });
      const allNumbers = Array.from({ length: 49 }, (_, index) => index + 1);
      const orderedNumbers =
        order === "desc"
          ? allNumbers.reverse()
          : order === "random"
            ? shuffleItems(allNumbers)
            : allNumbers;
      const distinctNumbers = orderedNumbers.filter((number) =>
        counts.has(number),
      );
      const repeatedNumbers = distinctNumbers.filter(
        (number) => (counts.get(number) ?? 0) > 1,
      );
      const uniqueNumbers = distinctNumbers.filter(
        (number) => counts.get(number) === 1,
      );
      const missingNumbers = orderedNumbers.filter(
        (number) => !counts.has(number),
      );
      const rankingGroups = Array.from(
        new Set([...counts.values(), 0]),
      )
        .sort((first, second) => second - first)
        .map((count) => ({
          count,
          numbers: orderedNumbers.filter(
            (number) => (counts.get(number) ?? 0) === count,
          ),
        }))
        .filter(({ numbers }) => numbers.length > 0);
      const summary = `输入数字${parsedNumbers.length}个，去重${distinctNumbers.length}个，重复${repeatedNumbers.length}个，唯一${uniqueNumbers.length}个，缺失${missingNumbers.length}个`;
      const result: DuplicateResults = {
        inputCount: parsedNumbers.length,
        summary,
        distinctNumbers,
        repeatedNumbers,
        uniqueNumbers,
        missingNumbers,
        rankingGroups,
      };
      setDuplicateResults(result);
      setOutput(
        [
          summary,
          `数字去重（${distinctNumbers.length}个）：${formatItems(distinctNumbers.map(String), separator, padNumbers) || "无"}`,
          `重复数字（${repeatedNumbers.length}个）：${formatItems(repeatedNumbers.map(String), separator, padNumbers) || "无"}`,
          `唯一数字（${uniqueNumbers.length}个）：${formatItems(uniqueNumbers.map(String), separator, padNumbers) || "无"}`,
          `缺失数字（${missingNumbers.length}个）：${formatItems(missingNumbers.map(String), separator, padNumbers) || "无"}`,
          "数字排行榜：",
          ...rankingGroups.map(
            ({ count, numbers }) =>
              `【${count}次】共${numbers.length}个：${formatItems(numbers.map(String), separator, padNumbers)}`,
          ),
        ].join("\n"),
      );
      return;
    }

    if (activeTool === "missing") {
      const start = Number(rangeStart);
      const end = Number(rangeEnd);
      if (
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 1 ||
        end > 49 ||
        start > end
      ) {
        setOutput("请输入有效范围：起始号码不得小于 1，结束号码不得大于 49。");
        return;
      }
      const rangeNumbers = Array.from(
        { length: end - start + 1 },
        (_, index) => start + index,
      );
      const parsedNumbers = extractNumbers(input).filter(
        (number) => number >= start && number <= end,
      );
      const presentNumbers = Array.from(new Set(parsedNumbers)).sort(
        (first, second) => first - second,
      );
      const presentSet = new Set(presentNumbers);
      const missingNumbers = rangeNumbers.filter(
        (number) => !presentSet.has(number),
      );
      const summary = `检测范围${start}-${end}，输入${parsedNumbers.length}个有效数字，缺失${missingNumbers.length}个`;
      setMissingResults({
        summary,
        missingNumbers,
        presentNumbers,
      });
      setOutput(
        [
          summary,
          `缺失数字（共${missingNumbers.length}个）：${formatItems(missingNumbers.map(String), separator, padNumbers) || "无"}`,
          `已出现数字（共${presentNumbers.length}个）：${formatItems(presentNumbers.map(String), separator, padNumbers) || "无"}`,
        ].join("\n"),
      );
      return;
    }

    if (activeTool === "shuffle") {
      const parsed = extractNumbers(input);
      const numbers = deduplicate ? Array.from(new Set(parsed)) : parsed;
      const arranged =
        order === "asc"
          ? [...numbers].sort((first, second) => first - second)
          : order === "desc"
            ? [...numbers].sort((first, second) => second - first)
            : shuffleItems(numbers);
      setOutput(
        `排列结果：${formatItems(arranged.map(String), separator, padNumbers) || "无有效号码"}`,
      );
      return;
    }

    if (activeTool === "zodiac-duplicates") {
      const firstOrder: string[] = [];
      const counts = new Map<string, number>();
      extractZodiacs(input).forEach((zodiac) => {
        if (!counts.has(zodiac)) {
          firstOrder.push(zodiac);
        }
        counts.set(zodiac, (counts.get(zodiac) ?? 0) + 1);
      });
      const ranked = firstOrder
        .filter((zodiac) => (counts.get(zodiac) ?? 0) > 1)
        .map((zodiac) => `${zodiac}（${counts.get(zodiac)}）`);
      if (order === "random") {
        ranked.splice(0, ranked.length, ...shuffleItems(ranked));
      }
      setOutput(
        `识别到 ${counts.size} 种生肖\n重复生肖：${ranked.length ? ranked.join(separator) : "无"}`,
      );
      return;
    }

    if (activeTool === "split") {
      let numbers = extractNumbers(input);
      if (deduplicate) {
        numbers = Array.from(new Set(numbers));
      }
      if (order === "reverse") {
        numbers.reverse();
      } else if (order === "random") {
        numbers = shuffleItems(numbers);
      }
      const count = Number(groupCount);
      if (!Number.isInteger(count) || count < 1 || count > 20) {
        setOutput("分组数请输入 1–20 之间的整数。");
        return;
      }
      const baseSize = Math.floor(numbers.length / count);
      const remainder = numbers.length % count;
      let offset = 0;
      const groups = Array.from({ length: count }, (_, index) => {
        const size = baseSize + (index < remainder ? 1 : 0);
        const items = numbers.slice(offset, offset + size);
        offset += size;
        return `第 ${index + 1} 组：${formatItems(items.map(String), separator, padNumbers) || "—"}`;
      });
      setOutput(`共 ${numbers.length} 个号码，拆分为 ${count} 组\n${groups.join("\n")}`);
      return;
    }

    if (activeTool === "convert") {
      const parsed = extractNumbers(input);
      const numbers =
        order === "asc"
          ? Array.from(new Set(parsed)).sort((first, second) => first - second)
          : Array.from(new Set(parsed));
      const grouped = new Map<string, number[]>();
      numbers.forEach((number) => {
        const zodiac = zodiacByNumber.get(number) ?? "未映射";
        const items = grouped.get(zodiac) ?? [];
        items.push(number);
        grouped.set(zodiac, items);
      });
      setOutput(
        `${selectedYear} 年生肖分组\n${Array.from(grouped.entries())
          .map(
            ([zodiac, items]) =>
              `${zodiac}：${formatItems(items.map(String), separator, padNumbers)}`,
          )
          .join("\n") || "没有识别到有效号码。"}`,
      );
      return;
    }

    if (activeTool === "group-duplicates") {
      const size =
        groupMode === "二中二"
          ? 2
          : groupMode === "三中三"
            ? 3
            : Number(combinationSize);
      if (!Number.isInteger(size) || size < 2 || size > 5) {
        setOutput("连肖组数请输入 2–5 之间的整数。");
        return;
      }
      const counts = new Map<string, number>();
      const tokens =
        groupMode === "连肖"
          ? extractZodiacs(input)
          : extractNumbers(input).map((number) => formatNumber(number));
      const recognizedGroups: string[] = [];
      for (let index = 0; index + size <= tokens.length; index += size) {
        const group = tokens.slice(index, index + size);
        const key = [...group].sort().join("、");
        recognizedGroups.push(key);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const repeated = Array.from(counts.entries())
        .filter(([, count]) => count > 1)
        .sort(([first], [second]) => first.localeCompare(second, "zh-CN"));
      setCalculationResults(null);
      setOutput(
        [
          `共提取 ${tokens.length} 个${groupMode === "连肖" ? "生肖" : "号码"}，识别 ${recognizedGroups.length} 组${tokens.length % size > 0 ? `，末尾 ${tokens.length % size} 个未组成完整组` : ""}`,
          `【识别到的组】${recognizedGroups.length ? `共识别 ${recognizedGroups.length} 组\n${recognizedGroups.map((group, index) => `${String(index + 1).padStart(2, "0")}. ${group}`).join("\n")}` : "暂无完整组"}`,
          `【重复组结果】${repeated.length ? `找到 ${repeated.length} 组重复组合\n${repeated.map(([group, count]) => `${group}（重复 ${count} 次）`).join("\n")}` : "暂无重复组"}`,
        ].join("\n\n"),
      );
      return;
    }

    if (activeTool === "calculator") {
      const values = getCalculatorValues(calculatorMode);
      const results = [2, 3, 4].map((size) => {
        const count = getBinomialCoefficient(values.length, size);
        return {
          size,
          count,
          combinations:
            count > 0 && count <= 200
              ? getCombinations(values, size).map((items) => items.join("-"))
              : [],
        };
      });
      setCalculationResults(results);
      setExpandedSize(null);
      setOutput(
        values.length > 0
          ? `已识别 ${values.length} 个不同${calculatorMode === "连肖" ? "生肖" : calculatorMode === "连尾" ? "尾数" : "号码"}。`
          : "没有识别到有效号码、生肖或尾数。",
      );
      return;
    }

    setCalculationResults(null);
    if (activeTool === "split-helper") {
      const results = recognizeSplitOrder(input);
      setSplitHelperResults(results);
      setSplitHelperSplitResults(null);
      setOutput(results.summary);
    }
  };

  const startSplitHelper = () => {
    if (!splitHelperResults || splitHelperResults.entries.length === 0) {
      onNotice("请先识别有效号码");
      return;
    }
    if (splitHelperResults.entries.some((entry) => entry.amount === null)) {
      onNotice("请先为未设置金额的号码设置固定金额");
      return;
    }
    const step =
      splitHelperStep === 0
        ? Number(splitHelperCustomStep)
        : splitHelperStep;
    if (!Number.isFinite(step) || step <= 0) {
      onNotice("请输入有效金额步进");
      return;
    }
    const minAmount =
      splitHelperMin === "" ? null : Number(splitHelperMin);
    const maxAmount =
      splitHelperMax === "" ? null : Number(splitHelperMax);
    if (
      (minAmount !== null && (!Number.isFinite(minAmount) || minAmount < 0)) ||
      (maxAmount !== null && (!Number.isFinite(maxAmount) || maxAmount < 0)) ||
      (minAmount !== null &&
        maxAmount !== null &&
        minAmount > maxAmount)
    ) {
      onNotice("请检查金额范围");
      return;
    }
    setSplitHelperSplitResults(
      buildSplitHelperGroups(
        splitHelperResults.entries,
        splitHelperGroupCount,
        step,
        splitHelperRandomness,
        splitHelperUnit,
        minAmount,
        maxAmount,
      ),
    );
  };

  const formatSplitHelperGroup = (group: SplitHelperGroup): string => {
    const separatorText =
      splitHelperSeparator === "comma"
        ? ","
        : splitHelperSeparator === "dash"
          ? "-"
          : splitHelperSeparator === "slash"
            ? "/"
            : splitHelperSeparator === "custom"
              ? splitHelperCustomSeparator
              : " ";
    const connector =
      splitHelperConnector === "equals"
        ? "="
        : splitHelperConnector === "colon"
          ? ":"
          : splitHelperConnector === "space"
            ? " "
            : splitHelperConnector === "custom"
              ? splitHelperCustomConnector
              : "各";
    const entrySeparator =
      splitHelperLineSeparator === "chineseComma"
        ? "，"
        : splitHelperLineSeparator === "comma"
          ? ","
          : splitHelperLineSeparator === "semicolon"
            ? "；"
            : splitHelperLineSeparator === "newline"
              ? "\n"
              : splitHelperLineSeparator === "custom"
                ? splitHelperCustomLineSeparator
                : " ";
    const formatLine = (line: SplitHelperLine, number: number[]) => {
      const unit =
        splitHelperOutputUnit === "none"
          ? ""
          : splitHelperOutputUnit === "yuan"
            ? "元"
            : splitHelperOutputUnit === "mi"
              ? "米"
              : splitHelperOutputUnit === "custom"
                ? splitHelperCustomOutputUnit
                : line.unit;
      const numbersText = number
        .map((value) => String(value).padStart(2, "0"))
        .join(separatorText);
      return `${numbersText}${connector}${line.amount}${unit}`;
    };

    if (splitHelperFormat === "perNumber") {
      return group.lines
        .flatMap((line) =>
          line.numbers.map((number) => formatLine(line, [number])),
        )
        .join(entrySeparator);
    }

    return group.lines
      .map((line) => formatLine(line, line.numbers))
      .join(entrySeparator);
  };

  const resetSplitHelperFormat = () => {
    setSplitHelperFormat("merged");
    setSplitHelperSeparator("comma");
    setSplitHelperCustomSeparator("");
    setSplitHelperConnector("each");
    setSplitHelperCustomConnector("");
    setSplitHelperOutputUnit("original");
    setSplitHelperCustomOutputUnit("");
    setSplitHelperLineSeparator("chineseComma");
    setSplitHelperCustomLineSeparator("");
    onNotice("已恢复默认输出格式");
  };

  const copySplitHelperResult = async () => {
    if (!splitHelperSplitResults) {
      return;
    }
    const text = splitHelperSplitResults.groups
      .map(
        (group, index) =>
          `第${index + 1}组\n小计：${group.subtotal}\n${formatSplitHelperGroup(group)}`,
      )
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      onNotice("拆单结果已复制");
    } catch {
      onNotice("复制失败，请检查浏览器剪贴板权限");
    }
  };

  return (
    <div
      className={`number-toolbox${activeTool === "duplicates" ? " duplicates-active" : ""}${activeTool === "missing" ? " missing-active" : ""}${activeTool === "split-helper" ? " split-helper-active" : ""}${hasReferenceStyle ? " reference-tool-active" : ""}`}
    >
      <header className="number-tool-header">
        <button
          aria-label={activeTool ? "返回工具宝箱" : "返回首页"}
          className="number-tool-back"
          onClick={goBack}
          type="button"
        >
          <ArrowLeft size={22} />
        </button>
        <h1>{activeDetails?.title ?? "工具宝箱"}</h1>
      </header>

      {!activeTool ? (
        <div className="number-tool-grid">
          {toolCards.map(({ id, title, description, icon: Icon, tone }) => (
            <button
              className="number-tool-card"
              key={id}
              onClick={() => openTool(id)}
              type="button"
            >
              <span className={`number-tool-icon ${tone}`}>
                <Icon size={22} strokeWidth={2.2} />
              </span>
              <strong>{title}</strong>
              <small>{description}</small>
            </button>
          ))}
        </div>
      ) : activeDetails ? (
        <section
          className={`number-tool-form-card${activeTool === "duplicates" ? " duplicate-filter-form" : ""}${activeTool === "missing" ? " missing-filter-form" : ""}${hasReferenceStyle ? " reference-tool-form" : ""}`}
        >
          {activeDetails.description && (
            <div className="number-tool-intro">
              <p>{activeDetails.description}</p>
            </div>
          )}

          <div
            className={
              activeTool === "duplicates"
                ? "duplicate-input-panel"
                : activeTool === "missing"
                  ? "missing-input-panel"
                  : hasReferenceStyle
                    ? "reference-input-panel"
                  : undefined
            }
          >
            <label className="number-tool-label" htmlFor="toolbox-input">
              {activeTool === "split-helper" ? "原始单输入" : "输入内容"}
            </label>
            <textarea
              id="toolbox-input"
              onChange={(event) => {
                setInput(event.target.value);
                if (activeTool === "calculator") {
                  setRecognizedCalculatorValues(null);
                  setCalculationResults(null);
                  setExpandedSize(null);
                  setOutput("");
                } else if (
                  activeTool === "duplicates" ||
                  activeTool === "missing"
                ) {
                  setOutput("");
                  if (activeTool === "duplicates") {
                    setDuplicateResults(null);
                  } else {
                    setMissingResults(null);
                  }
                }
              }}
              placeholder={inputPlaceholder}
              rows={5}
              value={input}
            />
            {activeTool === "split-helper" && (
              <>
                <div className="number-tool-actions split-helper-actions split-helper-inline-actions">
                  <button
                    className="number-tool-secondary"
                    onClick={() => void pasteInput()}
                    type="button"
                  >
                    一键粘贴识别
                  </button>
                  <button
                    className="number-tool-secondary"
                    onClick={processInput}
                    type="button"
                  >
                    开始识别
                  </button>
                  <button
                    className="number-tool-secondary"
                    onClick={clear}
                    type="button"
                  >
                    清空
                  </button>
                </div>
                <p className="split-helper-support-note">
                  支持 . , ，、 / 空格 换行 ｜ 号码01-49自动补零
                </p>
              </>
            )}
          </div>

          <div
            className={`number-tool-options${activeTool === "split-helper" ? " no-options" : ""}${activeTool === "duplicates" ? " duplicate-options" : ""}${activeTool === "missing" ? " missing-options" : ""}${hasReferenceStyle ? " reference-options" : ""}${activeTool === "calculator" ? " calculator-options" : ""}`}
          >
            {activeTool === "duplicates" && (
              <>
                <label className="number-tool-option">
                  排序方式
                  <select
                    onChange={(event) => setOrder(event.target.value)}
                    value={order}
                  >
                    <option value="asc">从小到大</option>
                    <option value="desc">从大到小</option>
                    <option value="random">随机顺序</option>
                  </select>
                </label>
                <CheckOption checked={padNumbers} label="数字补零" onChange={setPadNumbers} />
                <label className="number-tool-option">
                  输出分隔符
                  <input
                    aria-label="输出分隔符"
                    onChange={(event) => setSeparator(event.target.value)}
                    type="text"
                    value={separator}
                  />
                </label>
              </>
            )}

            {activeTool === "missing" && (
              <>
                <label className="number-tool-option">
                  检测范围
                  <span className="number-range-inputs">
                    <input
                      aria-label="检测范围起始号码"
                      max="49"
                      min="1"
                      onChange={(event) => setRangeStart(event.target.value)}
                      type="number"
                      value={rangeStart}
                    />
                    <span>-</span>
                    <input
                      aria-label="检测范围结束号码"
                      max="49"
                      min="1"
                      onChange={(event) => setRangeEnd(event.target.value)}
                      type="number"
                      value={rangeEnd}
                    />
                  </span>
                </label>
                <CheckOption checked={padNumbers} label="个位数补零" onChange={setPadNumbers} />
                <label className="number-tool-option missing-separator-option">
                  输出分隔符
                  <input
                    aria-label="输出分隔符"
                    onChange={(event) => setSeparator(event.target.value)}
                    type="text"
                    value={separator}
                  />
                </label>
              </>
            )}

            {activeTool === "shuffle" && (
              <>
                <label className="number-tool-option">
                  排列方式
                  <select
                    onChange={(event) => setOrder(event.target.value)}
                    value={order}
                  >
                    <option value="input">打乱排序</option>
                    <option value="asc">从小到大</option>
                    <option value="desc">从大到小</option>
                  </select>
                </label>
                <CheckOption checked={deduplicate} label="去除重复" onChange={setDeduplicate} />
                <CheckOption checked={padNumbers} label="数字补零" onChange={setPadNumbers} />
                <label className="number-tool-option">
                  输出分隔符
                  <input
                    aria-label="输出分隔符"
                    onChange={(event) => setSeparator(event.target.value)}
                    type="text"
                    value={separator}
                  />
                </label>
              </>
            )}

            {activeTool === "zodiac-duplicates" && (
              <>
                <label className="number-tool-option">
                  排序方式
                  <select
                    onChange={(event) => setOrder(event.target.value)}
                    value={order}
                  >
                    <option value="input">首次出现顺序</option>
                    <option value="random">随机排序</option>
                  </select>
                </label>
                <label className="number-tool-option">
                  输出分隔符
                  <input
                    aria-label="输出分隔符"
                    onChange={(event) => setSeparator(event.target.value)}
                    type="text"
                    value={separator}
                  />
                </label>
              </>
            )}

            {activeTool === "split" && (
              <>
                <label className="number-tool-option">
                  排序方式
                  <select
                    onChange={(event) => setOrder(event.target.value)}
                    value={order}
                  >
                    <option value="input">按输入顺序</option>
                    <option value="reverse">倒序排列</option>
                    <option value="random">随机打乱</option>
                  </select>
                </label>
                <label className="number-tool-option">
                  拆分组数
                  <input
                    max="20"
                    min="1"
                    onChange={(event) => setGroupCount(event.target.value)}
                    type="number"
                    value={groupCount}
                  />
                </label>
                <CheckOption checked={deduplicate} label="结果去重" onChange={setDeduplicate} />
                <label className="number-tool-option">
                  输出分隔符
                  <input
                    aria-label="输出分隔符"
                    onChange={(event) => setSeparator(event.target.value)}
                    type="text"
                    value={separator}
                  />
                </label>
              </>
            )}

            {activeTool === "convert" && (
              <>
                <label className="number-tool-option">
                  排序方式
                  <select
                    onChange={(event) => setOrder(event.target.value)}
                    value={order}
                  >
                    <option value="asc">从小到大</option>
                    <option value="input">保持输入顺序</option>
                  </select>
                </label>
                <CheckOption checked={padNumbers} label="数字补0" onChange={setPadNumbers} />
                <label className="number-tool-option">
                  输出分隔符
                  <input
                    aria-label="输出分隔符"
                    onChange={(event) => setSeparator(event.target.value)}
                    type="text"
                    value={separator}
                  />
                </label>
              </>
            )}

            {activeTool === "group-duplicates" && (
              <>
                <div className="number-tool-mode group-mode-control">
                  <span>模式选择</span>
                  <div className="number-tool-mode-buttons">
                    {["二中二", "三中三", "连肖"].map((mode) => (
                      <button
                        aria-pressed={groupMode === mode}
                        className={groupMode === mode ? "selected" : ""}
                        key={mode}
                        onClick={() => setGroupMode(mode)}
                        type="button"
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
                {groupMode === "连肖" && (
                  <label className="number-tool-option">
                    连肖组数
                    <select
                      onChange={(event) => setCombinationSize(event.target.value)}
                      value={combinationSize}
                    >
                      {[2, 3, 4, 5].map((size) => (
                        <option key={size} value={size}>{size} 连肖</option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}

            {activeTool === "calculator" && (
              <>
                <div className="number-tool-mode calculator-mode-control">
                  <span>计算模式</span>
                  <div className="number-tool-mode-buttons">
                    {["连码", "连肖", "连尾"].map((mode) => (
                      <button
                        aria-pressed={calculatorMode === mode}
                        className={calculatorMode === mode ? "selected" : ""}
                        key={mode}
                        onClick={() => {
                          setCalculatorMode(mode);
                          setRecognizedCalculatorValues(null);
                          setCalculationResults(null);
                          setOutput("");
                        }}
                        type="button"
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="calculator-inline-actions">
                  <button
                    className="number-tool-inline-action calculator-recognize"
                    onClick={() => {
                      setRecognizedCalculatorValues(
                        getCalculatorValues(calculatorMode),
                      );
                      setCalculationResults(null);
                      setExpandedSize(null);
                      setOutput("");
                    }}
                    type="button"
                  >
                    一键识别
                  </button>
                  <button
                    className="number-tool-inline-action calculator-query"
                    onClick={processInput}
                    type="button"
                  >
                    立即查询
                  </button>
                </div>
              </>
            )}
            {activeTool === "calculator" &&
              recognizedCalculatorValues !== null && (
                <div className="calculator-recognized-values">
                  <strong>
                    已识别 {recognizedCalculatorValues.length} 个
                    {calculatorValueUnit}
                  </strong>
                  <div
                    className={`calculator-recognized-chips calculator-recognized-chips-${calculatorValueKind}`}
                  >
                    {recognizedCalculatorValues.map((value) => (
                      <span key={value}>
                        {calculatorValueKind === "tail" ? `${value}尾` : value}
                      </span>
                    ))}
                  </div>
                </div>
              )}

          </div>

          {activeTool !== "split-helper" && (
            <div
              className={`number-tool-actions${activeTool === "duplicates" ? " duplicate-actions" : ""}${activeTool === "missing" ? " missing-actions" : ""}${hasReferenceStyle ? " reference-actions" : ""}`}
            >
              <button
                className={`number-tool-secondary${activeTool === "duplicates" ? " duplicate-clear" : ""}`}
                onClick={clear}
                type="button"
              >
                清空
              </button>
              <button
                className={`number-tool-secondary${activeTool === "duplicates" ? " duplicate-example" : ""}${activeTool === "missing" ? " missing-example" : ""}`}
                onClick={useExample}
                type="button"
              >
                举个栗子
              </button>
              <button
                className={`number-tool-secondary${activeTool === "duplicates" ? " duplicate-copy" : ""}${activeTool === "missing" ? " missing-copy" : ""}`}
                disabled={!output}
                onClick={() => void copyResult()}
                type="button"
              >
                <Copy size={15} />
                复制结果
              </button>
              <button
                className={`number-tool-primary${activeTool === "duplicates" ? " duplicate-start" : ""}`}
                onClick={processInput}
                type="button"
              >
                {activeDetails.action}
              </button>
            </div>
          )}

          {activeTool === "calculator" &&
            recognizedCalculatorValues !== null && (
              <p
                aria-live="polite"
                className="calculator-recognition-status"
              >
                {recognizedCalculatorValues.length > 0
                  ? `识别成功，共${recognizedCalculatorValues.length}个${calculatorValueUnit}，点击「立即查询」计算组数`
                  : `识别成功，共0个${calculatorValueUnit}，点击「立即查询」计算组数`}
              </p>
            )}

          {activeTool === "duplicates" && duplicateResults ? (
            <section aria-live="polite" className="duplicate-results">
              <p className="duplicate-summary">{duplicateResults.summary}</p>
              <DuplicateNumberCard
                title={`数字去重（${duplicateResults.distinctNumbers.length}个）`}
                numbers={duplicateResults.distinctNumbers}
                separator={separator}
                padded={padNumbers}
                zodiacByNumber={zodiacByNumber}
                onCopy={copyNumberList}
                onShowZodiac={showZodiacMapping}
              />
              <DuplicateNumberCard
                emphasis
                title={`重复数字（${duplicateResults.repeatedNumbers.length}个）`}
                numbers={duplicateResults.repeatedNumbers}
                separator={separator}
                padded={padNumbers}
                zodiacByNumber={zodiacByNumber}
                onCopy={copyNumberList}
                onShowZodiac={showZodiacMapping}
              />
              <DuplicateNumberCard
                title={`唯一数字（${duplicateResults.uniqueNumbers.length}个）`}
                numbers={duplicateResults.uniqueNumbers}
                separator={separator}
                padded={padNumbers}
                zodiacByNumber={zodiacByNumber}
                onCopy={copyNumberList}
                onShowZodiac={showZodiacMapping}
              />
              <DuplicateNumberCard
                title={`缺失数字（${duplicateResults.missingNumbers.length}个）`}
                numbers={duplicateResults.missingNumbers}
                separator={separator}
                padded={padNumbers}
                zodiacByNumber={zodiacByNumber}
                onCopy={copyNumberList}
                onShowZodiac={showZodiacMapping}
              />
              <section className="duplicate-ranking">
                <h3>数字排行榜</h3>
                {duplicateResults.rankingGroups.map(({ count, numbers }) => (
                  <DuplicateNumberCard
                    key={count}
                    title={`【${count}次】共${numbers.length}个`}
                    zodiacSourceTitle="数字排行榜"
                    numbers={numbers}
                    separator={separator}
                    padded={padNumbers}
                    zodiacByNumber={zodiacByNumber}
                    onCopy={copyNumberList}
                    onShowZodiac={showZodiacMapping}
                  />
                ))}
              </section>
            </section>
          ) : activeTool === "missing" && missingResults ? (
            <section aria-live="polite" className="missing-results">
              <p className="missing-summary">{missingResults.summary}</p>
              <div className="missing-result-panel">
                <article className="missing-result-card missing-numbers">
                  <h3>缺失数字（共{missingResults.missingNumbers.length}个）</h3>
                  <pre>
                    {formatItems(
                      missingResults.missingNumbers.map(String),
                      separator,
                      padNumbers,
                    ) || "无"}
                  </pre>
                </article>
                <article className="missing-result-card present-numbers">
                  <h3>已出现数字（共{missingResults.presentNumbers.length}个）</h3>
                  <pre>
                    {formatItems(
                      missingResults.presentNumbers.map(String),
                      separator,
                      padNumbers,
                    ) || "无"}
                  </pre>
                </article>
              </div>
            </section>
          ) : activeTool === "split-helper" && splitHelperResults ? (
            <section aria-live="polite" className="split-helper-results">
              <article className="split-helper-recognition-card">
                <p className="split-helper-summary">{splitHelperResults.summary}</p>
                {splitHelperResults.entries.length > 0 && (
                  <div
                    className={`split-helper-grid ${
                      splitHelperResults.entries.length > 15
                        ? "dense"
                        : splitHelperResults.entries.length > 5
                          ? "compact"
                          : ""
                    }`}
                  >
                    {splitHelperResults.entries.map(({ number, amount }) => (
                      <article className="split-helper-number-card" key={number}>
                        <strong
                          className={`split-helper-wave-${getNumberWave(number)}`}
                        >
                          {String(number).padStart(2, "0")}
                        </strong>
                        <span>{amount === null ? "未设置" : amount.toLocaleString("zh-CN")}</span>
                      </article>
                    ))}
                  </div>
                )}
              </article>

              {splitHelperResults.entries.some((entry) => entry.amount === null) && (
                <div className="split-helper-fixed-setting">
                  <label htmlFor="split-helper-fixed-amount">每号固定金额</label>
                  <input
                    id="split-helper-fixed-amount"
                    min="0.01"
                    onChange={(event) => setSplitHelperFixedAmount(event.target.value)}
                    placeholder="请输入金额"
                    type="number"
                    value={splitHelperFixedAmount}
                  />
                  <button
                    onClick={() => {
                      const amount = Number(splitHelperFixedAmount);
                      if (!Number.isFinite(amount) || amount <= 0) {
                        onNotice("请输入有效金额");
                        return;
                      }
                      setSplitHelperResults((current) =>
                        current
                          ? {
                              ...current,
                              entries: current.entries.map((entry) => ({
                                ...entry,
                                amount: entry.amount ?? amount,
                              })),
                              totalAmount: Number(
                                current.entries
                                  .reduce(
                                    (sum, entry) =>
                                      sum + (entry.amount ?? amount),
                                    0,
                                  )
                                  .toFixed(2),
                              ),
                              summary: `识别号码：${current.entries.length}个，总金额：${Number(
                                current.entries
                                  .reduce(
                                    (sum, entry) =>
                                      sum + (entry.amount ?? amount),
                                    0,
                                  )
                                  .toFixed(2),
                              )}`,
                            }
                          : current,
                      );
                      setSplitHelperSplitResults(null);
                    }}
                    type="button"
                  >
                    应用
                  </button>
                </div>
              )}

              {splitHelperResults.errors.length > 0 && (
                <article className="split-helper-errors">
                  <h3>未识别内容</h3>
                  <ul>
                    {splitHelperResults.errors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                </article>
              )}

              {splitHelperResults.entries.every((entry) => entry.amount !== null) &&
                splitHelperResults.entries.length > 0 && (
                  <section className="split-helper-settings">
                    <h3>拆单设置</h3>
                    <div className="split-helper-setting-grid">
                      <div className="split-helper-setting-block">
                        <span>输出组数</span>
                        <div className="split-helper-stepper">
                          <button
                            disabled={splitHelperGroupCount <= 1}
                            onClick={() =>
                              setSplitHelperGroupCount((count) => Math.max(1, count - 1))
                            }
                            type="button"
                          >
                            −
                          </button>
                          <strong>{splitHelperGroupCount}</strong>
                          <button
                            disabled={splitHelperGroupCount >= 20}
                            onClick={() =>
                              setSplitHelperGroupCount((count) => Math.min(20, count + 1))
                            }
                            type="button"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="split-helper-setting-block">
                        <span>金额步进</span>
                        <div className="split-helper-choice-row">
                          {[5, 10].map((step) => (
                            <button
                              className={splitHelperStep === step ? "selected" : ""}
                              key={step}
                              onClick={() => {
                                setSplitHelperStep(step);
                                setSplitHelperCustomStep("");
                              }}
                              type="button"
                            >
                              {step}
                            </button>
                          ))}
                          <button
                            className={splitHelperStep === 0 ? "selected" : ""}
                            onClick={() => setSplitHelperStep(0)}
                            type="button"
                          >
                            自定义
                          </button>
                        </div>
                        {splitHelperStep === 0 && (
                          <input
                            className="split-helper-custom-input"
                            min="0.01"
                            onChange={(event) =>
                              setSplitHelperCustomStep(event.target.value)
                            }
                            placeholder="自定义步进"
                            type="number"
                            value={splitHelperCustomStep}
                          />
                        )}
                      </div>
                    </div>

                    <div className="split-helper-range">
                      <span>金额范围</span>
                      <div>
                        <input
                          min="0"
                          onChange={(event) => setSplitHelperMin(event.target.value)}
                          placeholder="最小"
                          type="number"
                          value={splitHelperMin}
                        />
                        <input
                          min="0"
                          onChange={(event) => setSplitHelperMax(event.target.value)}
                          placeholder="最大"
                          type="number"
                          value={splitHelperMax}
                        />
                      </div>
                    </div>

                    <div className="split-helper-setting-grid split-helper-setting-grid-secondary">
                      <div className="split-helper-setting-block">
                        <span>随机程度</span>
                        <div className="split-helper-choice-row">
                          {[
                            ["light", "轻度"],
                            ["standard", "标准"],
                            ["high", "高度"],
                          ].map(([value, label]) => (
                            <button
                              className={splitHelperRandomness === value ? "selected" : ""}
                              key={value}
                              onClick={() =>
                                setSplitHelperRandomness(
                                  value as "light" | "standard" | "high",
                                )
                              }
                              type="button"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="split-helper-setting-block">
                        <span>输出单位</span>
                        <div className="split-helper-choice-row">
                          {[
                            ["none", "无"],
                            ["yuan", "元"],
                            ["mi", "米"],
                            ["random", "随机"],
                          ].map(([value, label]) => (
                            <button
                              className={splitHelperUnit === value ? "selected" : ""}
                              key={value}
                              onClick={() =>
                                setSplitHelperUnit(
                                  value as "none" | "yuan" | "mi" | "random",
                                )
                              }
                              type="button"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <details className="split-helper-format">
                      <summary>输出格式设置</summary>
                      <div className="split-helper-format-grid">
                        <div className="split-helper-format-field">
                          <label htmlFor="split-helper-format-mode">输出模式</label>
                          <select
                            id="split-helper-format-mode"
                            onChange={(event) =>
                              setSplitHelperFormat(
                                event.target.value as "merged" | "perNumber",
                              )
                            }
                            value={splitHelperFormat}
                          >
                            <option value="merged">合并同金额</option>
                            <option value="perNumber">逐号显示金额</option>
                          </select>
                        </div>
                        <div className="split-helper-format-field">
                          <label htmlFor="split-helper-number-separator">号码分隔符</label>
                          <select
                            disabled={splitHelperFormat === "perNumber"}
                            id="split-helper-number-separator"
                            onChange={(event) =>
                              setSplitHelperSeparator(
                                event.target.value as
                                  | "comma"
                                  | "dash"
                                  | "slash"
                                  | "space"
                                  | "custom",
                              )
                            }
                            value={splitHelperSeparator}
                          >
                            <option value="comma">, 英文逗号</option>
                            <option value="dash">- 横线</option>
                            <option value="slash">/ 斜线</option>
                            <option value="space">空格</option>
                            <option value="custom">自定义</option>
                          </select>
                          {splitHelperSeparator === "custom" && (
                            <input
                              aria-label="自定义号码分隔符"
                              maxLength={20}
                              onChange={(event) =>
                                setSplitHelperCustomSeparator(event.target.value)
                              }
                              placeholder="最多20个字符"
                              type="text"
                              value={splitHelperCustomSeparator}
                            />
                          )}
                          {splitHelperFormat === "perNumber" && (
                            <small className="split-helper-format-field-hint">
                              逐号模式下每个号码独立成条，此设置不适用。
                            </small>
                          )}
                        </div>
                        <div className="split-helper-format-field">
                          <label htmlFor="split-helper-amount-connector">
                            号码与金额连接符
                          </label>
                          <select
                            id="split-helper-amount-connector"
                            onChange={(event) =>
                              setSplitHelperConnector(
                                event.target.value as
                                  | "each"
                                  | "equals"
                                  | "colon"
                                  | "space"
                                  | "custom",
                              )
                            }
                            value={splitHelperConnector}
                          >
                            <option value="each">各</option>
                            <option value="equals">=</option>
                            <option value="colon">:</option>
                            <option value="space">空格</option>
                            <option value="custom">自定义</option>
                          </select>
                          {splitHelperConnector === "custom" && (
                            <input
                              aria-label="自定义号码与金额连接符"
                              maxLength={20}
                              onChange={(event) =>
                                setSplitHelperCustomConnector(event.target.value)
                              }
                              placeholder="最多20个字符"
                              type="text"
                              value={splitHelperCustomConnector}
                            />
                          )}
                        </div>
                        <div className="split-helper-format-field">
                          <label htmlFor="split-helper-output-unit">金额单位</label>
                          <select
                            id="split-helper-output-unit"
                            onChange={(event) =>
                              setSplitHelperOutputUnit(
                                event.target.value as
                                  | "original"
                                  | "none"
                                  | "yuan"
                                  | "mi"
                                  | "custom",
                              )
                            }
                            value={splitHelperOutputUnit}
                          >
                            <option value="original">保留原始单位</option>
                            <option value="none">无单位</option>
                            <option value="yuan">元</option>
                            <option value="mi">米</option>
                            <option value="custom">自定义</option>
                          </select>
                          {splitHelperOutputUnit === "custom" && (
                            <input
                              aria-label="自定义金额单位"
                              maxLength={20}
                              onChange={(event) =>
                                setSplitHelperCustomOutputUnit(event.target.value)
                              }
                              placeholder="最多20个字符"
                              type="text"
                              value={splitHelperCustomOutputUnit}
                            />
                          )}
                        </div>
                        <div className="split-helper-format-field">
                          <label htmlFor="split-helper-entry-separator">
                            金额条目分隔符
                          </label>
                          <select
                            id="split-helper-entry-separator"
                            onChange={(event) =>
                              setSplitHelperLineSeparator(
                                event.target.value as
                                  | "chineseComma"
                                  | "comma"
                                  | "semicolon"
                                  | "space"
                                  | "newline"
                                  | "custom",
                              )
                            }
                            value={splitHelperLineSeparator}
                          >
                            <option value="chineseComma">，中文逗号</option>
                            <option value="comma">, 英文逗号</option>
                            <option value="semicolon">；分号</option>
                            <option value="space">空格</option>
                            <option value="newline">换行</option>
                            <option value="custom">自定义</option>
                          </select>
                          {splitHelperLineSeparator === "custom" && (
                            <input
                              aria-label="自定义金额条目分隔符"
                              maxLength={20}
                              onChange={(event) =>
                                setSplitHelperCustomLineSeparator(event.target.value)
                              }
                              placeholder="最多20个字符"
                              type="text"
                              value={splitHelperCustomLineSeparator}
                            />
                          )}
                        </div>
                      </div>
                      <div className="split-helper-format-preview-head">
                        <span id="split-helper-format-preview-label">格式预览</span>
                        <button onClick={resetSplitHelperFormat} type="button">
                          恢复默认
                        </button>
                      </div>
                      <div
                        aria-live="polite"
                        aria-labelledby="split-helper-format-preview-label"
                        className="split-helper-format-preview"
                        role="status"
                      >
                        {formatSplitHelperGroup(splitHelperFormatPreviewGroup)}
                      </div>
                      <p className="split-helper-format-hint">
                        保留原始单位沿用上方“输出单位”；设置仅影响展示和复制。自定义留空表示不添加字符。
                      </p>
                    </details>
                    <button
                      className="split-helper-start"
                      onClick={startSplitHelper}
                      type="button"
                    >
                      开始拆单
                    </button>
                  </section>
                )}

              {splitHelperSplitResults && (
                <section className="split-helper-output">
                  <div className="split-helper-output-heading">
                    <h3>拆单结果</h3>
                    <span>共{splitHelperSplitResults.groups.length}组</span>
                  </div>
                  <div className="split-helper-group-list">
                    {splitHelperSplitResults.groups.map((group, index) => (
                      <article className="split-helper-group-card" key={index}>
                        <header>
                          <h4>第{index + 1}组</h4>
                          <span>小计：{group.subtotal}</span>
                          <button
                            aria-label={`复制第${index + 1}组`}
                            onClick={() =>
                              void navigator.clipboard
                                .writeText(formatSplitHelperGroup(group))
                                .then(() => onNotice(`第${index + 1}组已复制`))
                                .catch(() => onNotice("复制失败"))
                            }
                            type="button"
                          >
                            <Copy size={14} />
                          </button>
                        </header>
                        <p>{formatSplitHelperGroup(group)}</p>
                      </article>
                    ))}
                  </div>
                  <article className="split-helper-validation">
                    <h3>
                      <span>金额校验</span>
                      <strong
                        className={
                          splitHelperSplitResults.after === splitHelperSplitResults.before
                            ? "passed"
                            : "failed"
                        }
                      >
                        {splitHelperSplitResults.after === splitHelperSplitResults.before
                          ? "✅ 校验通过"
                          : "校验差异"}
                      </strong>
                    </h3>
                    <div className="split-helper-validation-totals">
                      <span><small>拆前</small><strong>{splitHelperSplitResults.before}</strong></span>
                      <span><small>拆后</small><strong>{splitHelperSplitResults.after}</strong></span>
                      <span>
                        <small>差额</small>
                        <strong>
                          {Number(
                            (
                              splitHelperSplitResults.before -
                              splitHelperSplitResults.after
                            ).toFixed(2),
                          )}
                        </strong>
                      </span>
                    </div>
                    <div className="split-helper-validation-numbers">
                      <strong>
                        识别号码（{splitHelperResults.entries.length}个）
                      </strong>
                      <div className="split-helper-validation-list">
                        {splitHelperResults.entries.map(({ number }) => (
                          <span
                            aria-label={`号码${String(number).padStart(2, "0")}`}
                            className="split-helper-validation-item"
                            key={number}
                          >
                            {String(number).padStart(2, "0")}
                            {splitHelperSplitResults.after ===
                              splitHelperSplitResults.before && (
                              <Check aria-hidden="true" size={12} />
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  </article>
                  <button
                    className="split-helper-copy-all"
                    onClick={() => void copySplitHelperResult()}
                    type="button"
                  >
                    <Copy size={18} />
                    一键复制结果
                  </button>
                </section>
              )}
            </section>
          ) : output && activeTool === "calculator" && calculationResults ? (
            <section aria-live="polite" className="number-tool-result">
              <div className="number-tool-result-heading">
                <h3>计算结果</h3>
                <Check size={17} />
              </div>
              <p>{output}</p>
              {calculationResults.map(({ size, count, combinations }) => (
                <div className="number-tool-combination" key={size}>
                  <strong>
                    {size === 2 ? "二中二" : size === 3 ? "三中三" : "四中四"}：{count} 组
                  </strong>
                  <div className="number-tool-combination-actions">
                    <button
                      onClick={() =>
                        setExpandedSize(expandedSize === size ? null : size)
                      }
                      type="button"
                    >
                      {expandedSize === size ? "收起" : "展开"}
                    </button>
                    <button
                      disabled={count === 0 || combinations.length === 0}
                      onClick={() => void copyCombinations(combinations)}
                      type="button"
                    >
                      复制
                    </button>
                  </div>
                  {expandedSize === size && (
                    <pre>
                      {combinations.length
                        ? combinations.join("\n")
                        : "组合数量较多，未展开明细。"}
                    </pre>
                  )}
                  {count > 200 && (
                    <small>组合数量较多，为保持流畅，明细不展开。</small>
                  )}
                </div>
              ))}
            </section>
          ) : output ? (
            <section aria-live="polite" className="number-tool-result">
              <div className="number-tool-result-heading">
                <h3>处理结果</h3>
                <Check size={17} />
              </div>
              <pre>{output}</pre>
            </section>
          ) : null}

          <p className="number-tool-footnote">
            <Hash size={14} />
            {activeTool === "duplicates" || activeTool === "missing"
              ? null
              : activeTool === "convert"
              ? `生肖映射依据 ${selectedYear} 年公开开奖记录；未覆盖的号码会标记为未映射。`
              : activeTool === "split-helper"
                ? "支持 . , ，、 / 空格换行 | 号码 01–49 自动补零。"
              : "支持 . , ，、 / 空格换行；号码 01–49 自动补零，本机处理输入。"}
          </p>

          {zodiacModal && (
            <div
              className="duplicate-zodiac-overlay"
              onClick={() => setZodiacModal(null)}
            >
              <section
                aria-labelledby="duplicate-zodiac-title"
                aria-modal="true"
                className="duplicate-zodiac-dialog"
                onClick={(event) => event.stopPropagation()}
                role="dialog"
              >
                <header>
                  <h2 id="duplicate-zodiac-title">对应肖</h2>
                  <button
                    aria-label="关闭"
                    onClick={() => setZodiacModal(null)}
                    type="button"
                  >
                    <X size={22} />
                  </button>
                </header>
                <div className="duplicate-zodiac-content" ref={zodiacContentRef}>
                  <p className="duplicate-zodiac-source">
                    来源：{zodiacModal.title}（{selectedYear}年生肖）
                  </p>
                  <h3>
                    对应肖{zodiacNamesInNumbers.join("")}
                    {unmappedZodiacNumbers.length > 0 ? "未映射" : ""}
                    共
                    {zodiacNamesInNumbers.length +
                      (unmappedZodiacNumbers.length > 0 ? 1 : 0)}
                    个
                  </h3>
                  <div className="duplicate-zodiac-groups">
                    {zodiacGroups.map(({ zodiac, numbers }) => (
                      <p key={zodiac}>
                        <span>{zodiac}</span>
                        <span>
                          {numbers
                            .map((number) =>
                              padNumbers ? formatNumber(number) : String(number),
                            )
                            .join("-")}
                        </span>
                      </p>
                    ))}
                    {unmappedZodiacNumbers.length > 0 && (
                      <p>
                        <span>未映射</span>
                        <span>
                          {unmappedZodiacNumbers
                            .map((number) =>
                              padNumbers ? formatNumber(number) : String(number),
                            )
                            .join("-")}
                        </span>
                      </p>
                    )}
                  </div>
                  <button
                    className="duplicate-zodiac-copy"
                    onClick={() => {
                      const groups = [
                        ...zodiacGroups.map(
                          ({ zodiac, numbers }) =>
                            `${zodiac} ${numbers.map(formatNumber).join("-")}`,
                        ),
                        ...(unmappedZodiacNumbers.length > 0
                          ? [
                              `未映射 ${unmappedZodiacNumbers
                                .map(formatNumber)
                                .join("-")}`,
                            ]
                          : []),
                      ];
                      void navigator.clipboard
                        .writeText(groups.join("\n"))
                        .then(() => onNotice("对应肖已复制"))
                        .catch(() =>
                          onNotice("复制失败，请检查浏览器剪贴板权限"),
                        );
                    }}
                    type="button"
                  >
                    复制
                  </button>
                </div>
              </section>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}

function DuplicateNumberCard({
  title,
  numbers,
  separator,
  padded,
  zodiacByNumber,
  onCopy,
  onShowZodiac,
  zodiacSourceTitle,
  emphasis = false,
}: {
  title: string;
  numbers: number[];
  separator: string;
  padded: boolean;
  zodiacByNumber: Map<number, string>;
  onCopy: (numbers: number[]) => void;
  onShowZodiac: (title: string, numbers: number[]) => void;
  zodiacSourceTitle?: string;
  emphasis?: boolean;
}) {
  return (
    <article
      className={`duplicate-result-card${emphasis ? " emphasis" : ""}`}
    >
      <header>
        <h4>{title}</h4>
        <div>
          <button
            disabled={numbers.length === 0}
            onClick={() => void onCopy(numbers)}
            type="button"
          >
            复制
          </button>
          <button
            disabled={numbers.length === 0}
            onClick={() =>
              onShowZodiac(zodiacSourceTitle ?? title, numbers)
            }
            type="button"
          >
            对应肖
          </button>
        </div>
      </header>
      <pre>
        {numbers.length
          ? formatItems(numbers.map(String), separator, padded)
          : "无"}
      </pre>
      {numbers.some((number) => !zodiacByNumber.has(number)) && (
        <small>部分号码暂未取得所选年份的生肖映射。</small>
      )}
    </article>
  );
}

function CheckOption({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="number-tool-check">
      <input
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        type="checkbox"
      />
      <span>{label}</span>
    </label>
  );
}
