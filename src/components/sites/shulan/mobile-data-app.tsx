"use client";

import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bot,
  Briefcase,
  Check,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  Copy,
  ExternalLink,
  History,
  Home,
  LoaderCircle,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  Trophy,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { NumberPicker } from "@/components/sites/shulan/number-picker";
import { LiveStreamPlayer } from "@/components/sites/shulan/live-stream-player";
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  formatNumber,
  getNumberWave,
  getNumberZodiacMap,
  isLotteryDraw,
  ZODIAC_NAMES,
} from "@/lib/lottery";
import { LotteryStatisticsPage } from "@/components/sites/shulan/lottery-statistics";
import { NumberToolbox } from "@/components/sites/shulan/number-toolbox";
import type { BillEntry, LotteryDraw } from "@/types/lottery";

type TabId =
  | "home"
  | "live"
  | "history"
  | "tools"
  | "groups"
  | "channels"
  | "sponsors"
  | "profile";
type ToolId =
  | "picker"
  | "reduction"
  | "zodiac"
  | "statistics"
  | "bill"
  | "assistant"
  | "faq";
type LotteryLoadState = {
  key: string;
  status: "success" | "empty" | "error";
  draws: LotteryDraw[];
  message: string;
};
type HongKongLiveData = {
  draw: LotteryDraw;
  elements: string[];
  nextIssue: string;
  nextDrawAt: string;
};
type HistoryElementRecord = {
  drawDate: string;
  numbers: number[];
  elements: string[];
};
type HistoryElementLoadState = {
  year: number;
  status: "loading" | "success" | "error";
  records: HistoryElementRecord[];
  message: string;
};
type HistorySortOrder = "default" | "ascending" | "descending";
type HistorySource = "macau" | "hong-kong";

const currentYear = new Date().getFullYear();
const yearOptions = Array.from({ length: 5 }, (_, index) => currentYear - index);
const additionalYearOptions = Array.from(
  { length: Math.max(0, currentYear - 2004) },
  (_, index) => currentYear - 5 - index,
);
const historyPositionLabels = ["平一", "平二", "平三", "平四", "平五", "平六", "特码"];
const EMPTY_DRAWS: LotteryDraw[] = [];
const zodiacNameSet: ReadonlySet<string> = new Set(ZODIAC_NAMES);
const historyElementNameSet: ReadonlySet<string> = new Set([
  "金",
  "木",
  "水",
  "火",
  "土",
]);
const billWinningMultiplier = 47;
const fallbackBillZodiacOrder = [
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
] as const;
const billStorageKey = "shulan-local-bills-v1";
const guestStorageKey = "shulan-guest-id-v1";

const faqs = [
  {
    question: "数据是实时更新的吗？",
    answer:
      "本系统数据由后台维护更新。管理员录入今日降倍号码后，手机端会同步显示。开奖结果会根据接口同步情况更新，接口未返回结果前会显示“未开奖”或“开奖中”。",
  },
  {
    question: "今日降倍号码什么时候更新？",
    answer:
      "一般会在每期开奖日下午更新。如果暂未更新，页面会显示“今日降倍号码等待更新中”，请稍后刷新查看。",
  },
  {
    question: "开奖状态是什么意思？",
    answer:
      "未开奖：还未到开奖时间。\n开奖中：已到开奖时间，但接口还未同步开奖结果。\n命中：开奖号码在降倍号码中。\n中肖：开奖号码未命中号码，但命中同生肖。\n未中：号码和生肖都未命中。\n待开奖：该期已录入，但还未开奖。",
  },
  {
    question: "为什么历史最长未中和真实全部开奖记录不完全一致？",
    answer:
      "系统统计基于已录入的数据。如果早期只导入了命中记录，没有导入完整未中记录，那么最长未中只会按已录入数据计算。",
  },
  {
    question: "近30天命中和近100天命中怎么算？",
    answer:
      "只统计号码命中，不把中肖算入命中。中肖只用于辅助参考和柱形图展示。",
  },
  {
    question: "红色、橙色、灰色分别代表什么？",
    answer:
      "红色代表号码命中。\n橙色代表中肖。\n灰色代表未中或普通号码。\n历史记录里红色号码为命中号码，橙色号码为同生肖命中号码。",
  },
  {
    question: "工具宝箱的数据会保存吗？",
    answer:
      "不会。工具宝箱里的数字筛选、缺失检测、打乱、拆分等功能，只在手机本地临时处理，不会上传服务器，也不会保存记录。",
  },
  {
    question: "复制结果为什么偶尔失败？",
    answer:
      "部分浏览器在非HTTPS环境下可能限制复制功能。如果复制失败，可以长按结果内容手动复制。后续上线HTTPS后兼容性会更好。",
  },
  {
    question: "为什么安卓手机切换历史记录会比苹果慢？",
    answer:
      "安卓浏览器性能差异较大，历史记录卡片较多时可能会稍微卡顿。可以减少频繁切换或等待加载完成后再操作。",
  },
  {
    question: "本网站内容可以作为投注依据吗？",
    answer:
      "不可以。本网站仅用于数据整理、统计展示、工具辅助与交流学习。所有数据和工具结果仅供参考，不构成任何投注建议、购买建议、决策依据或收益承诺。请勿利用本网站内容从事任何形式的赌博或违法违规行为。",
  },
  {
    question: "如何联系管理员？",
    answer: "目前暂无可提供的管理员联系方式。",
  },
  {
    question: "官网交流群是什么？",
    answer: "目前暂无可提供的官网交流群联系方式。",
  },
];

const navigation: Array<{ id: TabId; label: string; icon: ReactNode }> = [
  { id: "home", label: "首页", icon: <Home size={19} /> },
  { id: "groups", label: "新澳出货圈", icon: <UsersRound size={19} /> },
  { id: "channels", label: "频道", icon: <Send size={19} /> },
  { id: "sponsors", label: "赞助商", icon: <Trophy size={19} /> },
  { id: "profile", label: "我的", icon: <UserRound size={19} /> },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isHistoryElementRecord(value: unknown): value is HistoryElementRecord {
  return (
    isRecord(value) &&
    typeof value.drawDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.drawDate) &&
    Array.isArray(value.numbers) &&
    value.numbers.length === 7 &&
    value.numbers.every(
      (number) =>
        typeof number === "number" &&
        Number.isInteger(number) &&
        number >= 1 &&
        number <= 49,
    ) &&
    Array.isArray(value.elements) &&
    value.elements.length === 7 &&
    value.elements.every(
      (element) =>
        typeof element === "string" && historyElementNameSet.has(element),
    )
  );
}

function getHistoryElementKey(drawDate: string, numbers: number[]) {
  return `${drawDate}|${numbers.join(",")}`;
}

async function requestDraws(endpoint: string): Promise<LotteryDraw[]> {
  const response = await fetch(endpoint, { cache: "no-store" });
  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    throw new Error("数据服务返回了无法读取的响应。");
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.error === "string"
        ? payload.error
        : `数据服务请求失败（HTTP ${response.status}）。`;
    throw new Error(message);
  }

  if (
    !isRecord(payload) ||
    !Array.isArray(payload.data) ||
    !payload.data.every(isLotteryDraw)
  ) {
    throw new Error("数据服务返回的数据格式不符合预期。");
  }

  return payload.data;
}

async function requestHongKongLiveData(): Promise<HongKongLiveData> {
  const response = await fetch("/api/hong-kong-info", { cache: "no-store" });
  let payload: unknown;

  try {
    payload = await response.json();
  } catch {
    throw new Error("香港数据服务返回了无法读取的响应。");
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.error === "string"
        ? payload.error
        : `香港数据服务请求失败（HTTP ${response.status}）。`;
    throw new Error(message);
  }

  if (
    !isRecord(payload) ||
    !isLotteryDraw(payload.draw) ||
    !Array.isArray(payload.elements) ||
    payload.elements.length !== 7 ||
    !payload.elements.every((element) => typeof element === "string") ||
    typeof payload.nextIssue !== "string" ||
    typeof payload.nextDrawAt !== "string"
  ) {
    throw new Error("香港数据服务返回的数据格式不符合预期。");
  }

  return {
    draw: payload.draw,
    elements: payload.elements,
    nextIssue: payload.nextIssue,
    nextDrawAt: payload.nextDrawAt,
  };
}

function isBillEntry(value: unknown): value is BillEntry {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    (value.kind === "income" || value.kind === "expense") &&
    typeof value.amount === "number" &&
    Number.isFinite(value.amount) &&
    typeof value.note === "string" &&
    typeof value.date === "string" &&
    (value.issue === undefined || typeof value.issue === "string") &&
    (value.createdAt === undefined ||
      (typeof value.createdAt === "string" &&
        Number.isFinite(Date.parse(value.createdAt))))
  );
}

function formatAmount(amount: number): string {
  return amount.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatBillStatisticAmount(amount: number): string {
  return amount.toLocaleString("zh-CN", { maximumFractionDigits: 2 });
}

function copyTextWithSelection(text: string): boolean {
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

function formatBillRecordTime(entry: BillEntry): string {
  if (!entry.createdAt) {
    return entry.date;
  }

  const savedAt = new Date(entry.createdAt);
  return Number.isNaN(savedAt.getTime())
    ? entry.date
    : savedAt.toLocaleString("zh-CN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function recognizeBillInput(
  value: string,
  billNumberZodiacMap: Map<number, string>,
) {
  const entries = new Map<number, number | null>();
  const zodiacAmounts: Record<string, number> = {};
  const unrecognizedNumbers = new Set<string>();
  const errors: string[] = [];
  const recognizedLines: Array<{
    source: string;
    amount: number | null;
    recognized: boolean;
    totalAmount: number | null;
  }> = [];
  const amountPattern = /([^各]*?)各\s*(\d+(?:\.\d+)?)\s*(?:元|米)?/g;

  const addZodiacAmount = (zodiac: string, amount: number) => {
    zodiacAmounts[zodiac] = Number(
      ((zodiacAmounts[zodiac] ?? 0) + amount).toFixed(2),
    );
  };
  const addNumberAmount = (number: number, amount: number | null) => {
    const previousAmount = entries.get(number);
    entries.set(
      number,
      amount === null
        ? previousAmount ?? null
        : previousAmount === null || previousAmount === undefined
          ? amount
          : Number((previousAmount + amount).toFixed(2)),
    );
  };
  const getRecognizedLineTotal = (
    source: string,
    amount: number | null,
  ): number | null => {
    if (amount === null) {
      return null;
    }

    const validNumbers = new Set<number>();
    for (const token of source.match(/\d+/g) ?? []) {
      const number = Number(token);
      if (
        token.length <= 2 &&
        Number.isInteger(number) &&
        number >= 1 &&
        number <= 49
      ) {
        validNumbers.add(number);
      }
    }

    const zodiacs = new Set(
      Array.from(source).filter((character) => zodiacNameSet.has(character)),
    );
    let count = validNumbers.size;
    zodiacs.forEach((zodiac) => {
      count += Array.from({ length: 49 }, (_, index) => index + 1).filter(
        (number) => billNumberZodiacMap.get(number) === zodiac,
      ).length;
    });

    return count > 0 ? Number((count * amount).toFixed(2)) : null;
  };
  const parseSource = (
    source: string,
    amount: number | null,
    lineIndex: number,
  ) => {
    const zodiacs = new Set(
      Array.from(source).filter((character) => zodiacNameSet.has(character)),
    );
    zodiacs.forEach((zodiac) => {
      if (amount !== null) {
        addZodiacAmount(zodiac, amount);
      }
    });

    for (const token of source.match(/\d+/g) ?? []) {
      const numbers =
        token.length <= 2 ? [Number(token)] : [];
      if (
        numbers.length === 0 ||
        numbers.some((number) => number < 1 || number > 49)
      ) {
        unrecognizedNumbers.add(token);
        continue;
      }
      numbers.forEach((number) => addNumberAmount(number, amount));
    }

    const hasNumbers = /\d/.test(source);
    const otherText = Array.from(source)
      .filter((character) => !zodiacNameSet.has(character))
      .join("")
      .replace(/\d+/g, "")
      .replace(/[\s,，、./|｜-]/g, "");
    if (!hasNumbers && zodiacs.size === 0 && otherText) {
      errors.push(`第${lineIndex + 1}行：${source.trim()}（未识别内容）`);
    }
  };

  value.split(/\r?\n/).forEach((line, lineIndex) => {
    const clauses = Array.from(line.matchAll(amountPattern));
    if (clauses.length === 0) {
      parseSource(line, null, lineIndex);
      if (line.trim()) {
        const lineRecognized =
          Array.from(line.matchAll(/\d+/g)).every((match) => {
            const token = match[0];
            const number = Number(token);
            return (
              token.length <= 2 &&
              Number.isInteger(number) &&
              number >= 1 &&
              number <= 49
            );
          }) &&
          (Array.from(line).some((character) => zodiacNameSet.has(character)) ||
            /\d/.test(line));
        recognizedLines.push({
          source: line.trim(),
          amount: null,
          recognized: lineRecognized,
          totalAmount: null,
        });
      }
      return;
    }

    clauses.forEach((match) => {
      const amount = Number(match[2]);
      if (!Number.isFinite(amount) || amount <= 0) {
        errors.push(`第${lineIndex + 1}行：金额必须大于0`);
        return;
      }
      const source = match[1].trim();
      const tokens = Array.from(source.matchAll(/\d+/g), (match) => match[0]);
      const allTokensValid =
        tokens.length > 0 &&
        tokens.every((token) => {
          const number = Number(token);
          return (
            token.length <= 2 &&
            Number.isInteger(number) &&
            number >= 1 &&
            number <= 49
          );
        });
      const zodiacOnlyRecognized =
        tokens.length === 0 &&
        source.length > 0 &&
        Array.from(source).every((character) => zodiacNameSet.has(character));
      const sourceRecognized = zodiacOnlyRecognized || allTokensValid;
      parseSource(source, amount, lineIndex);
      recognizedLines.push({
        source: source || "未识别内容",
        amount,
        recognized: sourceRecognized,
        totalAmount: getRecognizedLineTotal(source, amount),
      });
    });

    const trailingText = line.slice(
      (clauses[clauses.length - 1].index ?? 0) +
        clauses[clauses.length - 1][0].length,
    );
    if (trailingText.trim() && /\D/.test(trailingText.replace(/[元米\s,，、./|｜-]/g, ""))) {
      errors.push(`第${lineIndex + 1}行：${trailingText.trim()}（未识别内容）`);
    }
  });

  const recognizedEntries = Array.from(entries, ([number, amount]) => ({
    number,
    amount,
  })).sort((first, second) => first.number - second.number);
  const allAmountsSet =
    recognizedEntries.length > 0 &&
    recognizedEntries.every((entry) => entry.amount !== null);
  const totalAmount = allAmountsSet
    ? Number(
        recognizedEntries
          .reduce((total, entry) => total + (entry.amount ?? 0), 0)
          .toFixed(2),
      )
    : null;
  const zodiacTotalAmounts: Record<string, number> = {};
  ZODIAC_NAMES.forEach((zodiac) => {
    const unitAmount = zodiacAmounts[zodiac];
    if (unitAmount === undefined) {
      return;
    }
    const zodiacNumberCount = Array.from({ length: 49 }, (_, index) => index + 1)
      .filter((number) => billNumberZodiacMap.get(number) === zodiac)
      .length;
    zodiacTotalAmounts[zodiac] = Number(
      (unitAmount * zodiacNumberCount).toFixed(2),
    );
  });
  const zodiacTotal = Number(
    Object.values(zodiacTotalAmounts)
      .reduce((total, amount) => total + amount, 0)
      .toFixed(2),
  );
  const summary = [
    `识别号码：${recognizedEntries.length}个`,
    `号码金额：${totalAmount === null ? "未设置" : totalAmount}`,
    ...(Object.keys(zodiacAmounts).length > 0
      ? [`生肖金额：${zodiacTotal}`]
      : []),
  ].join("，");

  return {
    summary,
    entries: recognizedEntries,
    totalAmount,
    errors,
    unrecognizedNumbers: Array.from(unrecognizedNumbers),
    zodiacAmounts,
    zodiacTotalAmounts,
    recognizedLines,
  };
}

function getRecognizedBillAmount(
  recognition: ReturnType<typeof recognizeBillInput>,
): number {
  const sourceNumberAmount = recognition.recognizedLines
    .filter((line) => {
      if (!line.recognized || line.totalAmount === null) {
        return false;
      }
      const hasZodiac = Array.from(line.source).some((character) =>
        zodiacNameSet.has(character),
      );
      return !hasZodiac && /\d/.test(line.source);
    })
    .reduce((total, line) => total + (line.totalAmount ?? 0), 0);
  const zodiacAmount = Object.values(recognition.zodiacTotalAmounts).reduce(
    (total, amount) => total + amount,
    0,
  );

  return Number((sourceNumberAmount + zodiacAmount).toFixed(2));
}

type RecognizedBillLine =
  ReturnType<typeof recognizeBillInput>["recognizedLines"][number];

function BillRecognizedSources({
  lines,
  defaultOpen = false,
  draw = null,
}: {
  lines: RecognizedBillLine[];
  defaultOpen?: boolean;
  draw?: LotteryDraw | null;
}) {
  if (lines.length === 0) {
    return null;
  }

  return (
    <details className="bill-recognized-sources" open={defaultOpen}>
      <summary>识别到的号码或生肖（{lines.length}项）</summary>
      <div className="bill-validation-lines">
        {lines.map((line, index) => {
          const winningAmount = draw ? getBillWinningAmount(line, draw) : null;

          return (
            <div
              className={`bill-validation-line${line.recognized ? "" : " bill-validation-line-unrecognized"}`}
              key={`${line.source}-${index}`}
            >
              <span className="bill-validation-line-index">{index + 1}.</span>
              <strong>
                {line.source} 各{" "}
                {line.amount === null ? "未设置" : formatAmount(line.amount)}
                {draw && winningAmount !== null && winningAmount > 0 && (
                  <span className="bill-validation-line-winning-amount">
                    {" "}这条有{" "}
                    {formatBillStatisticAmount(winningAmount)}
                  </span>
                )}
              </strong>
              <strong>
                合计{" "}
                {line.totalAmount === null
                  ? "未设置"
                  : formatAmount(line.totalAmount)}
              </strong>
            </div>
          );
        })}
      </div>
    </details>
  );
}

function getBillWinningAmount(
  line: RecognizedBillLine,
  draw: LotteryDraw,
): number | null {
  if (!line.recognized) {
    return null;
  }

  const specialNumber = draw.numbers[6];
  const specialZodiac = draw.zodiacs[6];
  const matchingNumbers = new Set(
    (line.source.match(/\d+/g) ?? [])
      .filter((token) => token.length <= 2)
      .map(Number)
      .filter((number) => number >= 1 && number <= 49),
  );
  const matchingZodiacs = new Set(
    Array.from(line.source).filter((character) => zodiacNameSet.has(character)),
  );
  const matchCount =
    Number(matchingNumbers.has(specialNumber)) +
    Number(matchingZodiacs.has(specialZodiac));

  if (line.amount === null) {
    return matchCount > 0 ? null : 0;
  }

  return Number((matchCount * line.amount).toFixed(2));
}

function DrawBalls({
  draw,
  compact = false,
  featured = false,
}: {
  draw: LotteryDraw;
  compact?: boolean;
  featured?: boolean;
}) {
  return (
    <div
      className={`draw-balls${compact ? " draw-balls-compact" : ""}${featured ? " draw-balls-featured" : ""}`}
    >
      {draw.numbers.map((number, index) => (
        <div className="draw-ball-wrap" key={`${draw.issue}-${index}`}>
          {index === 6 && <span className="special-separator">+</span>}
          <div className={`draw-ball ball-${draw.waves[index]}`}>
            {formatNumber(number)}
          </div>
          <span className="draw-zodiac">{draw.zodiacs[index]}</span>
        </div>
      ))}
    </div>
  );
}

function ScreenHeading({
  title,
  subtitle,
  onBack,
  centered = false,
  showEyebrow = true,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  centered?: boolean;
  showEyebrow?: boolean;
}) {
  return (
    <div
      className={`screen-heading${centered ? " screen-heading-centered" : ""}`}
    >
      {onBack && (
        <button
          aria-label="返回工具列表"
          className="icon-button back-button"
          onClick={onBack}
          type="button"
        >
          <ArrowLeft size={19} />
        </button>
      )}
      <div>
        {showEyebrow && <p className="eyebrow">数据工具</p>}
        <h1>{title}</h1>
        {subtitle && <p className="screen-subtitle">{subtitle}</p>}
      </div>
    </div>
  );
}

function getQuestionAnswer(question: string, draws: LotteryDraw[]): string {
  if (draws.length === 0) {
    return "目前没有可供查询的历史记录，请稍后刷新数据。";
  }

  const periodMatch = question.match(/近\s*(\d{1,3})\s*期/);
  const requestedCount = periodMatch ? Number(periodMatch[1]) : 10;
  const sample = draws.slice(0, Math.min(Math.max(requestedCount, 1), 100));
  const wave = question.includes("红波") || /\bred\b/i.test(question)
    ? "red"
    : question.includes("蓝波") || /\bblue\b/i.test(question)
      ? "blue"
      : question.includes("绿波") || /\bgreen\b/i.test(question)
        ? "green"
        : null;

  if (wave) {
    const total = sample.reduce(
      (count, draw) =>
        count + draw.waves.filter((drawWave) => drawWave === wave).length,
      0,
    );
    const label = wave === "red" ? "红波" : wave === "blue" ? "蓝波" : "绿波";
    return `在最近 ${sample.length} 期的 ${sample.length * 7} 个号码中，${label}共出现 ${total} 次。`;
  }

  const zodiac = ZODIAC_NAMES.find((name) => question.includes(name));
  if (zodiac) {
    const total = sample.reduce(
      (count, draw) =>
        count + draw.zodiacs.filter((drawZodiac) => drawZodiac === zodiac).length,
      0,
    );
    return `在最近 ${sample.length} 期中，生肖「${zodiac}」共出现 ${total} 次。`;
  }

  if (question.includes("总和") || question.includes("平均")) {
    const sums = sample.map((draw) =>
      draw.numbers.reduce((total, number) => total + number, 0),
    );
    const average = sums.reduce((total, sum) => total + sum, 0) / sums.length;
    return `最近 ${sample.length} 期号码总和的平均值为 ${average.toFixed(1)}；这是历史统计，不代表未来结果。`;
  }

  const withoutIssueAndPeriod = question
    .replace(/近\s*\d{1,3}\s*期/g, "")
    .replace(/20\d{5,6}/g, "");
  const numberMatch =
    withoutIssueAndPeriod.match(/(?:号码|数字|#)\s*0?(\d{1,2})/i) ??
    withoutIssueAndPeriod.match(/(?:^|[^\d])0?(\d{1,2})(?:[^\d]|$)/);

  if (numberMatch) {
    const number = Number(numberMatch[1]);
    if (number >= 1 && number <= 49) {
      const total = sample.reduce(
        (count, draw) =>
          count + draw.numbers.filter((drawNumber) => drawNumber === number).length,
        0,
      );
      return `号码 ${formatNumber(number)} 在最近 ${sample.length} 期中出现 ${total} 次。`;
    }
  }

  return "我可以统计近 N 期的红/蓝/绿波、生肖、具体号码或号码总和。请用这些关键词提问；本助手不提供预测或选号建议。";
}

export function MobileDataApp() {
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [homeSlide, setHomeSlide] = useState(0);
  const [refreshToken, setRefreshToken] = useState(0);
  const [latestState, setLatestState] = useState<LotteryLoadState>({
    key: "",
    status: "empty",
    draws: [],
    message: "",
  });
  const [historyState, setHistoryState] = useState<LotteryLoadState>({
    key: "",
    status: "empty",
    draws: [],
    message: "",
  });
  const [hongKongHistoryState, setHongKongHistoryState] =
    useState<LotteryLoadState>({
      key: "",
      status: "empty",
      draws: [],
      message: "",
    });
  const [hongKongLiveState, setHongKongLiveState] = useState<{
    key: string;
    status: "loading" | "success" | "error";
    data: HongKongLiveData | null;
    message: string;
  }>({ key: "", status: "loading", data: null, message: "" });
  const [historySource, setHistorySource] = useState<HistorySource>("macau");
  const [historyElementState, setHistoryElementState] =
    useState<HistoryElementLoadState>({
      year: 0,
      status: "loading",
      records: [],
      message: "",
    });
  const [historyQuery, setHistoryQuery] = useState("");
  const [historySearchOpen, setHistorySearchOpen] = useState(false);
  const [historySortOrder, setHistorySortOrder] =
    useState<HistorySortOrder>("default");
  const [showHistoryElements, setShowHistoryElements] = useState(false);
  const [selectedHistoryPositions, setSelectedHistoryPositions] = useState<
    number[]
  >([]);
  const [selectedHistoryZodiacs, setSelectedHistoryZodiacs] = useState<
    string[]
  >([]);
  const [detailDraw, setDetailDraw] = useState<LotteryDraw | null>(null);
  const [channelsView, setChannelsView] = useState<"channels" | "sponsors">(
    "channels",
  );
  const [groupsView, setGroupsView] = useState<"groups" | "ranking">("groups");
  const [selectedZodiac, setSelectedZodiac] = useState<string>("鼠");
  const [assistantInput, setAssistantInput] = useState("");
  const [assistantAnswer, setAssistantAnswer] = useState("");
  const [guestId, setGuestId] = useState("");
  const [transactions, setTransactions] = useState<BillEntry[]>([]);
  const [storageNotice, setStorageNotice] = useState("");
  const [billAmount, setBillAmount] = useState("");
  const [customBillOpen, setCustomBillOpen] = useState(false);
  const [customBillKind, setCustomBillKind] =
    useState<BillEntry["kind"]>("expense");
  const [customBillAmount, setCustomBillAmount] = useState("");
  const [customBillNote, setCustomBillNote] = useState("");
  const [customBillDate, setCustomBillDate] = useState(
    () => new Date().toISOString().slice(0, 10),
  );
  const [customBillError, setCustomBillError] = useState("");
  const [billOriginalInput, setBillOriginalInput] = useState("");
  const [billNumberRecognition, setBillNumberRecognition] = useState<
    ReturnType<typeof recognizeBillInput> | null
  >(null);
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);
  const [faqModalOpen, setFaqModalOpen] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    const key = `latest-${refreshToken}`;

    requestDraws("/api/lottery")
      .then((draws) => {
        if (!active) {
          return;
        }
        setLatestState({
          key,
          status: draws.length > 0 ? "success" : "empty",
          draws,
          message:
            draws.length > 0 ? "" : "最新数据接口当前没有返回开奖记录。",
        });
      })
      .catch((error: unknown) => {
        if (active) {
          setLatestState({
            key,
            status: "error",
            draws: [],
            message:
              error instanceof Error ? error.message : "无法读取最新数据。",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [refreshToken]);

  useEffect(() => {
    let active = true;
    const key = `history-${selectedYear}-${refreshToken}`;

    requestDraws(`/api/lottery?year=${selectedYear}`)
      .then((draws) => {
        if (active) {
          setHistoryState({
            key,
            status: draws.length > 0 ? "success" : "empty",
            draws,
            message:
              draws.length > 0
                ? ""
                : `${selectedYear} 年的公开接口没有返回开奖记录。`,
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setHistoryState({
            key,
            status: "error",
            draws: [],
            message:
              error instanceof Error ? error.message : "无法读取年度历史数据。",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [selectedYear, refreshToken]);

  useEffect(() => {
    if (activeTab !== "history" || historySource !== "hong-kong") {
      return;
    }

    let active = true;
    const key = `hong-kong-${selectedYear}-${refreshToken}`;

    requestDraws(
      `/api/hong-kong-history?year=${selectedYear}&refresh=${refreshToken}`,
    )
      .then((draws) => {
        if (active) {
          setHongKongHistoryState({
            key,
            status: draws.length > 0 ? "success" : "empty",
            draws,
            message:
              draws.length > 0
                ? ""
                : `${selectedYear} 年的香港接口没有返回开奖记录。`,
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setHongKongHistoryState({
            key,
            status: "error",
            draws: [],
            message:
              error instanceof Error
                ? error.message
                : "无法读取香港年度历史数据。",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [activeTab, historySource, selectedYear, refreshToken]);

  useEffect(() => {
    if (activeTab !== "live") {
      return;
    }

    let active = true;
    const key = `hong-kong-live-${refreshToken}`;

    requestHongKongLiveData()
      .then((data) => {
        if (active) {
          setHongKongLiveState({
            key,
            status: "success",
            data,
            message: "",
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setHongKongLiveState({
            key,
            status: "error",
            data: null,
            message:
              error instanceof Error
                ? error.message
                : "无法读取香港最新开奖数据。",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [activeTab, refreshToken]);

  useEffect(() => {
    if (activeTab !== "history" || historySource !== "macau") {
      return;
    }

    let active = true;
    fetch(`/api/history-elements?year=${selectedYear}`, {
      cache: "no-store",
    })
      .then(async (response) => {
        const payload: unknown = await response.json();
        if (!response.ok) {
          const message =
            isRecord(payload) && typeof payload.error === "string"
              ? payload.error
              : `五行资料请求失败（HTTP ${response.status}）。`;
          throw new Error(message);
        }
        if (
          !Array.isArray(payload) ||
          !payload.every(isHistoryElementRecord)
        ) {
          throw new Error("五行资料返回的数据格式不符合预期。");
        }
        return payload;
      })
      .then((records: HistoryElementRecord[]) => {
        if (active) {
          setHistoryElementState({
            year: selectedYear,
            status: "success",
            records,
            message: "",
          });
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setHistoryElementState({
            year: selectedYear,
            status: "error",
            records: [],
            message:
              error instanceof Error ? error.message : "无法读取五行资料。",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [activeTab, historySource, selectedYear, refreshToken]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        const savedGuestId = window.localStorage.getItem(guestStorageKey);
        const savedBills = window.localStorage.getItem(billStorageKey);
        const nextGuestId =
          savedGuestId ??
          `guest_${Date.now()}_${window.crypto.randomUUID().slice(0, 8)}`;

        setGuestId(nextGuestId);
        if (!savedGuestId) {
          window.localStorage.setItem(guestStorageKey, nextGuestId);
        }

        if (savedBills) {
          const parsed: unknown = JSON.parse(savedBills);
          if (Array.isArray(parsed) && parsed.every(isBillEntry)) {
            setTransactions(parsed);
          } else {
            setStorageNotice("本机账单格式无法识别，旧数据没有载入。");
          }
        }
      } catch {
        setStorageNotice("无法读取本机存储；本次使用的数据不会持久保存。");
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timeoutId = window.setTimeout(() => setNotice(""), 2600);
    return () => window.clearTimeout(timeoutId);
  }, [notice]);

  useEffect(() => {
    if (!faqModalOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFaqModalOpen(false);
      }
    };

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [faqModalOpen]);

  const latestKey = `latest-${refreshToken}`;
  const historyKey = `history-${selectedYear}-${refreshToken}`;
  const hongKongHistoryKey = `hong-kong-${selectedYear}-${refreshToken}`;
  const latestLoading = latestState.key !== latestKey;
  const latestDraw =
    latestState.key === latestKey ? latestState.draws[0] ?? null : null;
  const latestError =
    latestState.key === latestKey &&
    (latestState.status === "error" || latestState.status === "empty")
      ? latestState.message
      : "";
  const historyLoading =
    historySource === "macau"
      ? historyState.key !== historyKey
      : hongKongHistoryState.key !== hongKongHistoryKey;
  const historyDraws =
    historySource === "macau"
      ? historyState.key === historyKey && historyState.status === "success"
        ? historyState.draws
        : EMPTY_DRAWS
      : hongKongHistoryState.key === hongKongHistoryKey &&
          hongKongHistoryState.status === "success"
        ? hongKongHistoryState.draws
        : EMPTY_DRAWS;
  const historyError =
    historySource === "macau"
      ? historyState.key === historyKey &&
          (historyState.status === "error" || historyState.status === "empty")
        ? historyState.message
        : ""
      : hongKongHistoryState.key === hongKongHistoryKey &&
          (hongKongHistoryState.status === "error" ||
            hongKongHistoryState.status === "empty")
        ? hongKongHistoryState.message
        : "";
  const latest =
    latestDraw ??
    (selectedYear === currentYear ? historyDraws[0] ?? null : null);
  const liveDraw =
    latestDraw ??
    (historyState.key === historyKey && historyState.status === "success"
      ? historyState.draws[0] ?? null
      : null);
  const liveLoading =
    !liveDraw && (latestLoading || historyState.key !== historyKey);
  const liveError =
    latestError ||
    (historyState.key === historyKey &&
    (historyState.status === "error" || historyState.status === "empty")
      ? historyState.message
      : "");
  const hongKongLiveKey = `hong-kong-live-${refreshToken}`;
  const hongKongLiveData =
    hongKongLiveState.key === hongKongLiveKey
      ? hongKongLiveState.data
      : null;
  const hongKongLiveLoading =
    hongKongLiveState.key !== hongKongLiveKey ||
    hongKongLiveState.status === "loading";
  const hongKongLiveError =
    hongKongLiveState.key === hongKongLiveKey &&
    hongKongLiveState.status === "error"
      ? hongKongLiveState.message
      : "";
  const numberZodiacMap = useMemo(
    () => getNumberZodiacMap(historyDraws),
    [historyDraws],
  );
  const billNumberZodiacMap = useMemo(() => {
    const mapping = new Map(numberZodiacMap);
    for (let number = 1; number <= 49; number += 1) {
      if (!mapping.has(number)) {
        mapping.set(
          number,
          fallbackBillZodiacOrder[(number - 1) % fallbackBillZodiacOrder.length],
        );
      }
    }
    return mapping;
  }, [numberZodiacMap]);
  const filteredDraws = useMemo(() => {
    const query = historyQuery.trim().toLowerCase();
    if (!query) {
      return historyDraws;
    }

    return historyDraws.filter((draw) => {
      const numbers = draw.numbers.map(formatNumber).join(" ");
      return (
        draw.issue.includes(query) ||
        draw.drawDate.includes(query) ||
        numbers.includes(query) ||
        draw.zodiacs.some((zodiac) => zodiac.includes(query))
      );
    });
  }, [historyDraws, historyQuery]);
  const sortedHistoryDraws = useMemo(() => {
    if (historySortOrder === "default") {
      return filteredDraws;
    }

    const direction = historySortOrder === "ascending" ? 1 : -1;
    return [...filteredDraws].sort(
      (left, right) => direction * left.drawAt.localeCompare(right.drawAt),
    );
  }, [filteredDraws, historySortOrder]);
  const historyElementMap = useMemo(
    () =>
      new Map(
        historyElementState.records.map((record) => [
          getHistoryElementKey(record.drawDate, record.numbers),
          record,
        ]),
      ),
    [historyElementState.records],
  );
  const historyElementWarning = useMemo(() => {
    if (historySource === "hong-kong") {
      return "香港数据源暂不提供五行辅助资料；号码以该数据接口为准。";
    }
    if (
      historyElementState.year !== selectedYear ||
      historyElementState.status === "loading"
    ) {
      return "";
    }
    if (historyElementState.status === "error") {
      return `${historyElementState.message} 开奖号码仍以官网数据为准。`;
    }
    if (historyElementState.records.length === 0) {
      return "该年度没有五行辅助资料；开奖结果仍以官网数据为准。";
    }
    if (
      sortedHistoryDraws.some(
        (draw) =>
          !historyElementMap.has(
            getHistoryElementKey(draw.drawDate, draw.numbers),
          ),
      )
    ) {
      return "开奖结果以官网数据为准；少数记录与五行辅助资料不匹配，因此只显示生肖。";
    }
    return "";
  }, [
    historyElementMap,
    historyElementState,
    historySource,
    selectedYear,
    sortedHistoryDraws,
  ]);
  const zodiacDraws = useMemo(
    () =>
      historyDraws.filter((draw) => draw.zodiacs.includes(selectedZodiac)),
    [historyDraws, selectedZodiac],
  );
  const billTotals = useMemo(
    () =>
      transactions.reduce(
        (totals, transaction) => {
          totals[transaction.kind] += transaction.amount;
          return totals;
        },
        { income: 0, expense: 0 },
      ),
    [transactions],
  );
  const recognizedBillNumbers = new Set(
    billNumberRecognition?.entries.map((entry) => entry.number) ?? [],
  );
  const missingBillNumbers = Array.from({ length: 49 }, (_, index) => index + 1)
    .filter((number) => !recognizedBillNumbers.has(number));
  const billZodiacGroups = ZODIAC_NAMES.map((zodiac) => {
    const entries =
      billNumberRecognition?.entries.filter(
        ({ number }) => billNumberZodiacMap.get(number) === zodiac,
      ) ?? [];
    const zodiacUnitAmount = billNumberRecognition?.zodiacAmounts[zodiac];
    const zodiacAmount =
      billNumberRecognition?.zodiacTotalAmounts[zodiac];

    return {
      zodiac,
      entries,
      zodiacUnitAmount,
      zodiacAmount,
      amountLabel:
        zodiacAmount === undefined
          ? "0"
          : formatBillStatisticAmount(zodiacAmount),
    };
  }).filter(
    ({ zodiacAmount }) => zodiacAmount !== undefined,
  );
  const recognizedBillZodiacs = new Set(
    billZodiacGroups.map(({ zodiac }) => zodiac),
  );
  const missingBillZodiacs = ZODIAC_NAMES.filter(
    (zodiac) => !recognizedBillZodiacs.has(zodiac),
  );
  const recognizedZodiacAmount =
    billNumberRecognition !== null
    && Object.keys(billNumberRecognition.zodiacTotalAmounts).length > 0
      ? Object.values(billNumberRecognition.zodiacTotalAmounts).reduce(
          (total, amount) => total + amount,
          0,
        )
      : null;
  const sourceNumberRecognitionTotal =
    billNumberRecognition?.recognizedLines
      .filter((line) => {
        if (!line.recognized || line.totalAmount === null) {
          return false;
        }
        const hasZodiac = Array.from(line.source).some((character) =>
          zodiacNameSet.has(character),
        );
        return !hasZodiac && /\d/.test(line.source);
      })
      .reduce((total, line) => total + (line.totalAmount ?? 0), 0) ?? null;
  const recognizedTotalAmount = billNumberRecognition
    ? getRecognizedBillAmount(billNumberRecognition)
    : null;
  const billWinningIncome =
    latest && billNumberRecognition
      ? (() => {
          const specialNumber = latest.numbers[6];
          const specialZodiac = latest.zodiacs[6];
          const hasUnpricedWinningSource =
            billNumberRecognition.recognizedLines.some((line) => {
              if (!line.recognized || line.amount !== null) {
                return false;
              }
              const matchesSpecialNumber = (line.source.match(/\d+/g) ?? []).some(
                (token) =>
                  token.length <= 2 && Number(token) === specialNumber,
              );
              return (
                matchesSpecialNumber || line.source.includes(specialZodiac)
              );
            });

          if (hasUnpricedWinningSource) {
            return null;
          }

          const numberAmount =
            billNumberRecognition.entries.find(
              (entry) => entry.number === specialNumber,
            )?.amount ?? 0;
          const zodiacAmount =
            billNumberRecognition.zodiacAmounts[specialZodiac] ?? 0;

          return Number(
            (
              (numberAmount + zodiacAmount) *
              billWinningMultiplier
            ).toFixed(2),
          );
        })()
      : null;
  const billCurrentNetAmount =
    billWinningIncome !== null && recognizedTotalAmount !== null
      ? Number((billWinningIncome - recognizedTotalAmount).toFixed(2))
      : null;
  const currentIssueCustomTransactions = latest
    ? transactions.filter(
        (entry) =>
          entry.issue === latest.issue && entry.id !== `period-${latest.issue}`,
      )
    : [];
  const currentIssueCustomIncome = currentIssueCustomTransactions
    .filter((entry) => entry.kind === "income")
    .reduce((total, entry) => total + entry.amount, 0);
  const currentIssueCustomExpense = currentIssueCustomTransactions
    .filter((entry) => entry.kind === "expense")
    .reduce((total, entry) => total + entry.amount, 0);
  const billSummary =
    latest && billNumberRecognition && billCurrentNetAmount !== null
      ? {
          income: Math.max(billCurrentNetAmount, 0) + currentIssueCustomIncome,
          expense: Math.max(-billCurrentNetAmount, 0) + currentIssueCustomExpense,
          recordCount: transactions.filter(
            (entry) => entry.issue === latest.issue,
          ).length,
        }
      : {
          income: billTotals.income,
          expense: billTotals.expense,
          recordCount: transactions.length,
        };
  const enteredBillAmount = Number(billAmount);
  const billAmountValidation =
    recognizedTotalAmount === null
      ? "待识别原始单"
      : !billAmount.trim() || !Number.isFinite(enteredBillAmount)
        ? "待输入金额"
        : Math.abs(enteredBillAmount - recognizedTotalAmount) < 0.005
          ? "金额一致"
          : `差额 ${formatAmount(Math.abs(enteredBillAmount - recognizedTotalAmount))}`;

  const goToTab = (tab: TabId) => {
    setActiveTab(tab);
    setActiveTool(null);
    setHistoryQuery("");
    if (tab === "home") {
      setSelectedYear(currentYear);
    }
  };

  const openTool = (tool: ToolId) => {
    setActiveTab("tools");
    setActiveTool(tool);
  };

  const copyGuestId = async () => {
    if (!guestId) {
      setNotice("访客编号仍在准备中");
      return;
    }

    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(guestId);
        copied = true;
      } catch {
        copied = copyTextWithSelection(guestId);
      }
    } else {
      copied = copyTextWithSelection(guestId);
    }

    setNotice(
      copied ? "访客编号已复制" : "复制失败，请检查浏览器剪贴板权限",
    );
  };

  const handleAssistantSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = assistantInput.trim();
    if (!question) {
      return;
    }
    setAssistantAnswer(getQuestionAnswer(question, historyDraws));
    setAssistantInput("");
  };

  const startBillRecognition = () => {
    if (!billOriginalInput.trim()) {
      setBillNumberRecognition(null);
      setNotice("请先输入或粘贴原始单内容");
      return;
    }

    const recognition = recognizeBillInput(
      billOriginalInput,
      billNumberZodiacMap,
    );
    setBillNumberRecognition(recognition);
    const recognizedAmount = getRecognizedBillAmount(recognition);
    setBillAmount(recognizedAmount > 0 ? String(recognizedAmount) : "");
    setNotice("原始单识别完成");
  };

  const pasteAndRecognizeBillInput = async () => {
    try {
      const pastedText = await navigator.clipboard.readText();
      if (!pastedText.trim()) {
        setNotice("剪贴板没有可识别的内容");
        return;
      }

      setBillOriginalInput(pastedText);
      const recognition = recognizeBillInput(pastedText, billNumberZodiacMap);
      setBillNumberRecognition(recognition);
      const recognizedAmount = getRecognizedBillAmount(recognition);
      setBillAmount(recognizedAmount > 0 ? String(recognizedAmount) : "");
      setNotice("已粘贴并识别原始单");
    } catch {
      setNotice("无法读取剪贴板，请检查浏览器剪贴板权限");
    }
  };

  const clearBillOriginalInput = () => {
    setBillOriginalInput("");
    setBillNumberRecognition(null);
  };

  const deleteBill = (id: string) => {
    const updatedTransactions = transactions.filter((entry) => entry.id !== id);
    setTransactions(updatedTransactions);
    try {
      window.localStorage.setItem(
        billStorageKey,
        JSON.stringify(updatedTransactions),
      );
    } catch {
      setStorageNotice("本机存储不可用，账单变更仅保留在当前页面。");
    }
    setNotice("已删除本机账单记录");
  };

  const saveCurrentPeriodRecord = () => {
    if (!latest || !billNumberRecognition || billCurrentNetAmount === null) {
      return;
    }

    const entry: BillEntry = {
      id: `period-${latest.issue}`,
      issue: latest.issue,
      kind: billCurrentNetAmount < 0 ? "expense" : "income",
      amount: Math.abs(billCurrentNetAmount),
      note: `第${latest.issue}期本期合计`,
      date: latest.drawDate,
      createdAt: new Date().toISOString(),
    };
    const updatedTransactions = [
      entry,
      ...transactions.filter((transaction) => transaction.id !== entry.id),
    ];
    setTransactions(updatedTransactions);

    try {
      window.localStorage.setItem(
        billStorageKey,
        JSON.stringify(updatedTransactions),
      );
    } catch {
      setStorageNotice("本机存储不可用，账单仅保留在当前页面。");
    }
    setNotice("已保存当期记录");
  };

  const handleCustomBillSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const amount = Number(customBillAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setCustomBillError("请输入大于 0 的有效金额。");
      return;
    }
    if (!customBillNote.trim()) {
      setCustomBillError("请填写简短说明。");
      return;
    }

    const entry: BillEntry = {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...(latest ? { issue: latest.issue } : {}),
      kind: customBillKind,
      amount,
      note: customBillNote.trim(),
      date: customBillDate,
      createdAt: new Date().toISOString(),
    };
    const updatedTransactions = [entry, ...transactions];
    setTransactions(updatedTransactions);
    try {
      window.localStorage.setItem(
        billStorageKey,
        JSON.stringify(updatedTransactions),
      );
    } catch {
      setStorageNotice("本机存储不可用，账单仅保留在当前页面。");
    }
    setCustomBillAmount("");
    setCustomBillNote("");
    setCustomBillError("");
    setCustomBillOpen(false);
    setNotice("已保存自定义收支");
  };

  const copyDraw = async (draw: LotteryDraw) => {
    try {
      await navigator.clipboard.writeText(
        `${draw.issue}: ${draw.numbers.map(formatNumber).join(",")}`,
      );
      setNotice("号码已复制");
    } catch {
      setNotice("复制失败，请检查浏览器剪贴板权限");
    }
  };

  const renderToolContent = () => {
    if (activeTool === "picker") {
      return (
        <NumberPicker
          draws={historyDraws}
          loading={historyLoading}
          onBack={() => goToTab("home")}
        />
      );
    }

    if (activeTool === "reduction") {
      return (
        <>
          <ScreenHeading
            onBack={() => setActiveTool(null)}
            subtitle="此统计暂未接入可验证的数据源"
            title="降倍号码"
          />
          <div className="directory-status-card unavailable-tool-card">
            <div className="directory-status-icon"><TrendingDown size={21} /></div>
            <p className="eyebrow">数据暂不可用</p>
            <h2>接口没有提供所需的统计记录</h2>
            <p>
              当前公开接口只包含开奖结果，不包含降倍号码的命中、周期或汇总数据。为避免误导，本页不会生成模拟统计或预测结果。
            </p>
            <a href="https://macaujc.com/api/" rel="noreferrer" target="_blank">
              查看已接入的数据接口 <ExternalLink size={14} />
            </a>
          </div>
          <button
            className="secondary-action-button"
            onClick={() => goToTab("history")}
            type="button"
          >
            查看公开开奖历史 <ChevronRight size={16} />
          </button>
        </>
      );
    }

    if (activeTool === "zodiac") {
      return (
        <>
          <ScreenHeading
            onBack={() => setActiveTool(null)}
            subtitle={`${selectedYear} 年公开记录`}
            title="生肖筛选"
          />
          <div className="zodiac-picker">
            {ZODIAC_NAMES.map((zodiac) => (
              <button
                aria-pressed={selectedZodiac === zodiac}
                className={selectedZodiac === zodiac ? "selected" : ""}
                key={zodiac}
                onClick={() => setSelectedZodiac(zodiac)}
                type="button"
              >
                {zodiac}
              </button>
            ))}
          </div>
          <div className="result-summary">
            <strong>{zodiacDraws.length}</strong>
            <span>期记录中出现「{selectedZodiac}」</span>
          </div>
          {renderDrawList(zodiacDraws.slice(0, 30))}
          {zodiacDraws.length > 30 && (
            <p className="muted-copy centered-copy">
              为保持浏览流畅，仅显示最近 30 期。
            </p>
          )}
        </>
      );
    }

    if (activeTool === "statistics") {
      return (
        <LotteryStatisticsPage
          historyDraws={historyDraws}
          historyError={historyError}
          historyLoading={historyLoading}
          historyYear={selectedYear}
          onBack={() => setActiveTool(null)}
        />
      );
    }

    if (activeTool === "bill") {
      return (
        <>
          <ScreenHeading
            centered
            onBack={() => setActiveTool(null)}
            showEyebrow={false}
            title="账单助手"
          />
          <section className="bill-original-order-card">
            <label className="field-label" htmlFor="bill-original-order">
              原始单输入
            </label>
            <textarea
              id="bill-original-order"
              onChange={(event) => {
                setBillOriginalInput(event.target.value);
                setBillNumberRecognition(null);
              }}
              placeholder="粘贴原始单内容，自动识别号码"
              rows={3}
              value={billOriginalInput}
            />
            <div className="bill-original-order-actions">
              <button
                className="bill-original-order-paste"
                onClick={() => void pasteAndRecognizeBillInput()}
                type="button"
              >
                一键粘贴识别
              </button>
              <button
                className="bill-original-order-start"
                onClick={startBillRecognition}
                type="button"
              >
                开始识别
              </button>
              <button
                className="bill-original-order-clear"
                onClick={clearBillOriginalInput}
                type="button"
              >
                清空
              </button>
            </div>
            {billNumberRecognition && (
              <div aria-live="polite" className="bill-number-recognition">
                <p>
                  <strong>识别号码</strong>
                  <span>{billNumberRecognition.summary}</span>
                </p>
                {billNumberRecognition.entries.length > 0 && (
                  <div
                    className={`split-helper-grid ${
                      billNumberRecognition.entries.length > 15
                        ? "dense"
                        : billNumberRecognition.entries.length > 5
                          ? "compact"
                          : ""
                    }`}
                  >
                    {billNumberRecognition.entries.map(({ number, amount }) => (
                      <article
                        className="split-helper-number-card"
                        key={number}
                      >
                        <strong
                          className={`split-helper-wave-${getNumberWave(number)}`}
                        >
                          {formatNumber(number)}
                        </strong>
                        <span>
                          {amount === null
                            ? "未设置"
                            : amount.toLocaleString("zh-CN")}
                        </span>
                      </article>
                    ))}
                  </div>
                )}
                {billNumberRecognition.errors.length > 0 && (
                  <p>
                    <strong>未识别内容</strong>
                    <span>{billNumberRecognition.errors.join("；")}</span>
                  </p>
                )}
                {billZodiacGroups.length > 0 && (
                  <section className="bill-zodiac-recognition">
                    <h3>生肖识别</h3>
                    <div className="bill-zodiac-groups">
                      {billZodiacGroups.map(({ zodiac, amountLabel }) => (
                          <article className="bill-zodiac-group" key={zodiac}>
                            <strong>{zodiac}</strong>
                            <span>{amountLabel}</span>
                          </article>
                      ))}
                    </div>
                    <details className="bill-zodiac-details">
                      <summary>生肖识别明细</summary>
                      <div className="bill-zodiac-number-groups">
                        {billZodiacGroups.map(
                          ({ zodiac, entries, zodiacUnitAmount }) => (
                            <p key={zodiac}>
                              <strong>{zodiac}肖</strong>
                              <span>
                                {zodiacUnitAmount !== undefined && (
                                  <span className="bill-zodiac-number">
                                    肖各 {formatBillStatisticAmount(zodiacUnitAmount)}
                                  </span>
                                )}
                                {entries.map(({ number, amount }) => (
                                  <span
                                    className={`bill-zodiac-number split-helper-wave-${getNumberWave(number)}`}
                                    key={number}
                                  >
                                    {formatNumber(number)}（
                                    {amount === null
                                      ? "未设置"
                                      : amount.toLocaleString("zh-CN")}
                                    ）
                                  </span>
                                ))}
                              </span>
                            </p>
                          ),
                        )}
                      </div>
                    </details>
                  </section>
                )}
                <details className="bill-missing-numbers">
                  <summary>缺失号码（{missingBillNumbers.length}个）</summary>
                  <div className="bill-missing-numbers-content">
                    {missingBillNumbers.length > 0 ? (
                      <div
                        className={`split-helper-grid ${
                          missingBillNumbers.length > 15
                            ? "dense"
                            : missingBillNumbers.length > 5
                              ? "compact"
                              : ""
                        }`}
                      >
                        {missingBillNumbers.map((number) => (
                          <article
                            className="split-helper-number-card"
                            key={number}
                          >
                            <strong
                              className={`split-helper-wave-${getNumberWave(number)}`}
                            >
                              {formatNumber(number)}
                            </strong>
                            <span>0</span>
                          </article>
                        ))}
                      </div>
                    ) : (
                      "无"
                    )}
                    <div className="bill-missing-zodiacs">
                      <strong>未识别到的生肖</strong>
                      <span>
                        {missingBillZodiacs.length > 0
                          ? missingBillZodiacs.map((zodiac) => (
                              <span
                                className="bill-missing-zodiac"
                                key={zodiac}
                              >
                                <strong>{zodiac}</strong>
                                <span>0</span>
                              </span>
                            ))
                          : "无"}
                      </span>
                    </div>
                  </div>
                </details>
                <p className="bill-unrecognized-numbers">
                  <strong>未识别号码</strong>
                  <span>
                    {billNumberRecognition.unrecognizedNumbers.length > 0
                      ? billNumberRecognition.unrecognizedNumbers.join("、")
                      : "无"}
                  </span>
                </p>
              </div>
            )}
          </section>
          <section className="panel-card bill-amount-validation">
            <div className="bill-amount-validation-heading">
              <h3>金额校验</h3>
              <strong
                className={
                  billAmountValidation === "金额一致"
                    ? "bill-validation-success"
                    : ""
                }
              >
                {billAmountValidation}
              </strong>
            </div>
            <div className="bill-amount-validation-grid">
              <div>
                <span>号码金额</span>
                <strong>
                  {sourceNumberRecognitionTotal === null
                    ? "0"
                    : formatAmount(sourceNumberRecognitionTotal)}
                </strong>
              </div>
              <div>
                <span>生肖金额</span>
                <strong>
                  {recognizedZodiacAmount !== null
                    ? formatAmount(recognizedZodiacAmount)
                    : "—"}
                </strong>
              </div>
              <div>
                <span>校验结果</span>
                <strong>{billAmountValidation}</strong>
              </div>
            </div>
            <BillRecognizedSources
              defaultOpen
              lines={billNumberRecognition?.recognizedLines ?? []}
            />
          </section>
          <section className="panel-card bill-current-issue-section">
            <div className="bill-current-issue">
              <strong>{latest ? `${latest.issue.slice(-3)}期` : "暂无当期数据"}</strong>
              <span>可查当期</span>
            </div>
            <div className="bill-current-draw-totals">
              <div>
                <span>支出合计</span>
                <strong className="expense-text">
                  {recognizedTotalAmount === null
                    ? "—"
                    : formatAmount(recognizedTotalAmount)}
                </strong>
              </div>
              <div>
                <span>收入合计</span>
                <strong className="income-text">
                  {billWinningIncome === null
                    ? "—"
                    : formatAmount(billWinningIncome)}
                </strong>
              </div>
              <div>
                <span>本期合计</span>
                <strong
                  className={
                    billCurrentNetAmount === null
                      ? ""
                      : billCurrentNetAmount >= 0
                        ? "income-text"
                        : "expense-text"
                  }
                >
                  {billCurrentNetAmount === null
                    ? "—"
                    : formatAmount(billCurrentNetAmount)}
                </strong>
              </div>
            </div>
            <BillRecognizedSources
              draw={latest}
              lines={billNumberRecognition?.recognizedLines ?? []}
            />
          </section>
          <section className="panel-card bill-summary">
            <div>
              <span>收入合计</span>
              <strong className="income-text">{formatAmount(billSummary.income)}</strong>
            </div>
            <div>
              <span>支出合计</span>
              <strong className="expense-text">{formatAmount(billSummary.expense)}</strong>
            </div>
            <div>
              <span>记录笔数</span>
              <strong>{billSummary.recordCount}</strong>
              <div className="bill-summary-actions">
                <button
                  className="bill-summary-custom-button"
                  onClick={() => {
                    setCustomBillOpen(true);
                    setCustomBillError("");
                  }}
                  type="button"
                >
                  自定义
                </button>
                <button
                  className="bill-summary-save-button"
                  disabled={
                    !latest ||
                    !billNumberRecognition ||
                    billNumberRecognition.recognizedLines.length === 0 ||
                    billCurrentNetAmount === null
                  }
                  onClick={saveCurrentPeriodRecord}
                  type="button"
                >
                  保存当期
                </button>
              </div>
            </div>
          </section>
          <section className="bill-list-section">
            <div className="section-heading">
              <h3>最近记录</h3>
              <span>{transactions.length} 笔</span>
            </div>
            {transactions.length === 0 ? (
              <div className="empty-card">
                <ClipboardList size={23} />
                <p>还没有账单记录</p>
              </div>
            ) : (
              <div className="bill-list">
                {transactions.map((entry) => (
                  <div className="bill-row" key={entry.id}>
                    <div className="bill-kind-icon">
                      {entry.kind === "income" ? "+" : "−"}
                    </div>
                    <div className="bill-row-copy">
                      <strong>{entry.note}</strong>
                      <span>{formatBillRecordTime(entry)}</span>
                    </div>
                    <strong
                      className={
                        entry.kind === "income" ? "income-text" : "expense-text"
                      }
                    >
                      {entry.kind === "income" ? "+" : "−"}
                      {formatAmount(entry.amount)}
                    </strong>
                    <button
                      aria-label={`删除${entry.note}`}
                      className="icon-button delete-button"
                      onClick={() => deleteBill(entry.id)}
                      type="button"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
          {customBillOpen && (
            <div className="dialog-backdrop custom-bill-backdrop">
              <section
                aria-labelledby="custom-bill-title"
                aria-modal="true"
                className="draw-detail-dialog custom-bill-dialog"
                role="dialog"
              >
                <div className="dialog-header">
                  <h2 id="custom-bill-title">添加自定义收支</h2>
                  <button
                    aria-label="关闭"
                    className="icon-button"
                    onClick={() => setCustomBillOpen(false)}
                    type="button"
                  >
                    <X size={17} />
                  </button>
                </div>
                <form onSubmit={handleCustomBillSubmit}>
                  <div className="segmented-control">
                    <button
                      aria-pressed={customBillKind === "expense"}
                      className={
                        customBillKind === "expense" ? "selected" : ""
                      }
                      onClick={() => setCustomBillKind("expense")}
                      type="button"
                    >
                      支出
                    </button>
                    <button
                      aria-pressed={customBillKind === "income"}
                      className={customBillKind === "income" ? "selected" : ""}
                      onClick={() => setCustomBillKind("income")}
                      type="button"
                    >
                      收入
                    </button>
                  </div>
                  <label className="field-label" htmlFor="custom-bill-amount">
                    金额
                  </label>
                  <input
                    id="custom-bill-amount"
                    min="0.01"
                    onChange={(event) =>
                      setCustomBillAmount(event.target.value)
                    }
                    placeholder="0.00"
                    required
                    step="0.01"
                    type="number"
                    value={customBillAmount}
                  />
                  <label className="field-label" htmlFor="custom-bill-note">
                    说明
                  </label>
                  <input
                    id="custom-bill-note"
                    onChange={(event) => setCustomBillNote(event.target.value)}
                    placeholder="例如：其他收入或支出"
                    required
                    type="text"
                    value={customBillNote}
                  />
                  <label className="field-label" htmlFor="custom-bill-date">
                    日期
                  </label>
                  <input
                    id="custom-bill-date"
                    onChange={(event) => setCustomBillDate(event.target.value)}
                    required
                    type="date"
                    value={customBillDate}
                  />
                  {customBillError && (
                    <p className="form-error">{customBillError}</p>
                  )}
                  <button className="primary-button full-button" type="submit">
                    保存记录
                  </button>
                </form>
              </section>
            </div>
          )}
        </>
      );
    }

    if (activeTool === "assistant") {
      return (
        <>
          <ScreenHeading
            onBack={() => setActiveTool(null)}
            subtitle="只回答已公布数据的查询与统计"
            title="数据问答"
          />
          <section className="assistant-intro">
            <div className="assistant-avatar">
              <Sparkles size={19} />
            </div>
            <div>
              <strong>你好，我是数览数据助手</strong>
              <p>
                当前为本地规则式查询，没有连接生成式 AI 服务。只做数据整理，不提供预测或选号建议。
              </p>
            </div>
          </section>
          <div className="sample-prompts">
            {[
              "近10期红波出现几次？",
              "近20期生肖马出现几次？",
              "近10期号码总和平均是多少？",
            ].map((prompt) => (
              <button
                key={prompt}
                onClick={() => {
                  setAssistantInput(prompt);
                  setAssistantAnswer(getQuestionAnswer(prompt, historyDraws));
                }}
                type="button"
              >
                {prompt}
              </button>
            ))}
          </div>
          {assistantAnswer && (
            <div aria-live="polite" className="assistant-answer">
              <Sparkles size={17} />
              <p>{assistantAnswer}</p>
            </div>
          )}
          <form className="assistant-form" onSubmit={handleAssistantSubmit}>
            <label className="sr-only" htmlFor="assistant-question">
              输入数据问题
            </label>
            <input
              id="assistant-question"
              onChange={(event) => setAssistantInput(event.target.value)}
              placeholder="例如：近10期 13 号出现几次？"
              value={assistantInput}
            />
            <button aria-label="提交问题" type="submit">
              <Send size={17} />
            </button>
          </form>
          <p className="disclaimer">
            {historyLoading
              ? "正在读取年度开奖记录…"
              : historyError || `回答范围：${historyDraws.length} 期 ${selectedYear} 年记录。`}
          </p>
        </>
      );
    }

    return (
      <>
        <ScreenHeading
          onBack={() => setActiveTool(null)}
          subtitle="关于数据、隐私和功能范围"
          title="常见问题"
        />
        <FaqList expandedFaq={expandedFaq} setExpandedFaq={setExpandedFaq} />
      </>
    );
  };

  const renderDrawList = (draws: LotteryDraw[]) => {
    if (historyLoading) {
      return <LoadingCard label="正在读取开奖记录…" />;
    }
    if (historyError) {
      return <ErrorCard message={historyError} onRetry={() => setRefreshToken((value) => value + 1)} />;
    }
    if (draws.length === 0) {
      return (
        <div className="empty-card">
          <History size={22} />
          <p>没有符合条件的开奖记录。</p>
        </div>
      );
    }

    return (
      <div className="draw-list">
        {draws.map((draw) => (
          <button
            className="draw-row-card"
            key={draw.issue}
            onClick={() => setDetailDraw(draw)}
            type="button"
          >
            <div className="draw-row-heading">
              <strong>第 {draw.issue} 期</strong>
              <span>{draw.drawDate}</span>
              <ChevronRight size={16} />
            </div>
            <DrawBalls compact draw={draw} />
          </button>
        ))}
      </div>
    );
  };

  const renderHistoryDrawList = () => {
    if (historyLoading) {
      return <LoadingCard label="正在读取开奖记录…" />;
    }
    if (historyError) {
      return (
        <ErrorCard
          message={historyError}
          onRetry={() => setRefreshToken((value) => value + 1)}
        />
      );
    }
    if (sortedHistoryDraws.length === 0) {
      return (
        <div className="empty-card">
          <History size={22} />
          <p>没有符合条件的开奖记录。</p>
        </div>
      );
    }

    return (
      <div className="history-draw-list">
        {sortedHistoryDraws.map((draw) => (
          <article className="history-draw-row" key={draw.issue}>
            <div className="history-draw-heading">
              <strong>
                {draw.issue.replace(/\D/g, "").slice(-3).padStart(3, "0")}期
              </strong>
              <span>(开奖时间:{draw.drawDate})</span>
            </div>
            <div
              aria-label={`${draw.issue}期开奖号码`}
              className="history-draw-balls"
              role="group"
            >
              {draw.numbers.map((number, index) => {
                const positionMatches =
                  selectedHistoryPositions.length === 0 ||
                  selectedHistoryPositions.includes(index);
                const zodiac = draw.zodiacs[index];
                const elementRecord =
                  historySource === "macau" &&
                  historyElementState.year === selectedYear
                    ? historyElementMap.get(
                        getHistoryElementKey(draw.drawDate, draw.numbers),
                      )
                    : undefined;
                const element = elementRecord?.elements[index];
                const zodiacMatches =
                  selectedHistoryZodiacs.length === 0 ||
                  selectedHistoryZodiacs.includes(zodiac);
                const wave = draw.waves[index] ?? getNumberWave(number);

                return (
                  <div
                    aria-label={`${formatNumber(number)}，${zodiac}`}
                    className={`history-draw-ball history-ball-${wave}${
                      positionMatches && zodiacMatches ? "" : " is-dimmed"
                    }`}
                    key={`${draw.issue}-${index}`}
                  >
                    <span>{formatNumber(number)}</span>
                    <small>
                      {showHistoryElements && element
                        ? `${zodiac}/${element}`
                        : zodiac}
                    </small>
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    );
  };

  const renderHome = () => {
    const latestNumbers = latest?.numbers ?? [];
    const latestSum = latestNumbers.reduce((sum, number) => sum + number, 0);
    const zodiacCount = latest ? new Set(latest.zodiacs).size : 0;
    const tailCount = latest
      ? new Set(latest.numbers.map((number) => number % 10)).size
      : 0;
    const slides = [
      {
        eyebrow: "PUBLIC DATA · LOTTERY RESULTS",
        title: "数览数据助手",
        description: "历史记录 · 数据看板 · 实用工具",
        action: "查看历史记录",
      },
      {
        eyebrow: "HISTORY · STATISTICS · TOOLS",
        title: "数据统计与整理",
        description: "基于公开记录，轻松查询和整理",
        action: "探索数据工具",
      },
    ];
    const slide = slides[homeSlide];

    return (
      <>
        <section aria-label="数览数据服务" className="home-hero">
          <div className="home-hero-copy">
            <span className="home-hero-eyebrow">{slide.eyebrow}</span>
            <h1>{slide.title}</h1>
            <p>{slide.description}</p>
            <button
              className="home-hero-action"
              onClick={() =>
                goToTab(homeSlide === 0 ? "history" : "tools")
              }
              type="button"
            >
              {slide.action}
              <ChevronRight size={15} />
            </button>
          </div>
          <div aria-hidden="true" className="home-hero-visual">
            <div className="home-hero-visual-label">DATA</div>
            <div className="home-hero-chart">
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
            <Activity className="home-hero-activity" size={62} />
          </div>
          <div aria-label="横幅页面" className="home-hero-pagination">
            {slides.map((item, index) => (
              <button
                aria-label={`显示横幅：${item.action}`}
                aria-pressed={homeSlide === index}
                className={homeSlide === index ? "selected" : ""}
                key={item.eyebrow}
                onClick={() => setHomeSlide(index)}
                type="button"
              />
            ))}
          </div>
        </section>

        <section aria-label="最新开奖记录" className="home-latest-card">
          {latest ? (
            <>
              <div className="latest-issue-line">
                <h2>第{latest.issue}期</h2>
                <span>{latest.drawAt.slice(11, 16)}</span>
                <button
                  className="text-button latest-history-link"
                  onClick={() => goToTab("history")}
                  type="button"
                >
                  查看历史记录 <ChevronRight size={14} />
                </button>
              </div>
              <DrawBalls featured draw={latest} />
              <div className="latest-metrics">
                <div>
                  <span>一肖量</span>
                  <strong>{zodiacCount}</strong>
                </div>
                <div>
                  <span>尾数量</span>
                  <strong>{tailCount}</strong>
                </div>
                <div>
                  <span>总和</span>
                  <strong>{latestSum}</strong>
                </div>
              </div>
            </>
          ) : latestLoading || historyLoading ? (
            <div className="home-draw-empty">
              <LoaderCircle className="spin" size={22} />
              <span>正在读取公开开奖记录…</span>
            </div>
          ) : (
            <div className="home-draw-empty home-draw-failure">
              <strong>暂时无法读取最新开奖记录</strong>
              <span>请检查公开数据源连接后重试。</span>
              <button
                className="light-outline-button"
                onClick={() => setRefreshToken((value) => value + 1)}
                type="button"
              >
                <RefreshCw size={15} />
                重新加载
              </button>
            </div>
          )}
        </section>

        <div aria-label="常用数据功能" className="home-shortcut-grid">
          <button className="home-shortcut-card shortcut-reduction" onClick={() => openTool("reduction")} type="button">
            <TrendingDown size={27} />
            <strong>降倍号码</strong>
          </button>
          <button className="home-shortcut-card shortcut-tools" onClick={() => goToTab("tools")} type="button">
            <Briefcase size={27} />
            <strong>工具宝箱</strong>
          </button>
          <button className="home-shortcut-card shortcut-assistant" onClick={() => openTool("assistant")} type="button">
            <Bot size={27} />
            <strong>AI助手</strong>
          </button>
          <button className="home-shortcut-card shortcut-picks" onClick={() => openTool("picker")} type="button">
            <Sparkles size={27} />
            <strong>挑码助手</strong>
          </button>
          <button className="home-shortcut-card shortcut-statistics" onClick={() => openTool("statistics")} type="button">
            <BarChart3 size={27} />
            <strong>六合统计</strong>
          </button>
          <button
            className="home-shortcut-card shortcut-live-entry"
            onClick={() => goToTab("live")}
            type="button"
          >
            <Activity size={27} />
            <strong>直播入口</strong>
          </button>
        </div>

        <section aria-label="赞助商广告位" className="home-sponsor-section">
          <div className="home-partner-card">
            <div className="home-partner-heading">
              <h2 className="home-partner-title">
                <Trophy aria-hidden="true" size={18} />
                赞助合作
              </h2>
              <button
                className="text-button"
                onClick={() => goToTab("sponsors")}
                type="button"
              >
                查看详情 <ChevronRight size={15} />
              </button>
            </div>
            <div aria-label="预留广告位" className="home-partner-grid">
              {[1, 2, 3, 7, 8].map((slot) => {
                const slotNumber = String(slot).padStart(2, "0");
                return (
                  <article
                    aria-label={`广告位 ${slotNumber}，待开放`}
                    className="home-partner-item"
                    key={slotNumber}
                  >
                    <div
                      aria-hidden="true"
                      className="home-partner-logo home-ad-placeholder"
                    >
                      <span>广告位</span>
                      <small>{slotNumber}</small>
                    </div>
                    <div className="home-partner-name">待开放</div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <div className="home-data-note">
          <ShieldCheck size={15} />
          <div>
            <span>
              {latest
                ? `公开记录：${latest.drawAt}`
                : latestError || "当前无法读取最新公开记录。"}
            </span>
            {latestError && !latestDraw && (
              <span className="home-data-warning">{latestError}</span>
            )}
            <a href="https://macaujc.com/api/" rel="noreferrer" target="_blank">
              数据接口 <ExternalLink size={11} />
            </a>
          </div>
        </div>
      </>
    );
  };

  const renderLive = () => {
    const currentIssue = liveDraw?.issue.slice(-3) ?? "—";
    const numericIssue = Number(currentIssue);
    const nextIssue = Number.isFinite(numericIssue)
      ? String(numericIssue + 1).padStart(3, "0")
      : "—";
    const nextDrawDate = liveDraw
      ? new Date(`${liveDraw.drawAt.slice(0, 10)}T00:00:00.000Z`)
      : null;
    if (nextDrawDate) {
      nextDrawDate.setUTCDate(nextDrawDate.getUTCDate() + 1);
    }
    const nextDateLabel =
      nextDrawDate && Number.isFinite(nextDrawDate.getTime())
        ? new Intl.DateTimeFormat("zh-CN", {
            day: "numeric",
            month: "numeric",
            timeZone: "UTC",
            weekday: "long",
          }).format(nextDrawDate)
        : "日期待更新";
    const [nextHour = "21", nextMinute = "32"] =
      liveDraw?.drawAt.slice(11, 16).split(":") ?? [];
    const liveResultBalls =
      liveDraw?.numbers.map((number, index) => (
        <div
          className={`live-result-ball ball-${liveDraw.waves[index] ?? getNumberWave(number)}`}
          key={`${liveDraw.issue}-${index}`}
        >
          <strong>{formatNumber(number)}</strong>
          <small>{liveDraw.zodiacs[index] ?? "—"}</small>
        </div>
      )) ?? [];
    const hongKongDraw = hongKongLiveData?.draw;
    const hongKongNextDrawDate = hongKongLiveData
      ? new Date(`${hongKongLiveData.nextDrawAt.replace(" ", "T")}+08:00`)
      : null;
    const hongKongNextDateLabel =
      hongKongNextDrawDate &&
      Number.isFinite(hongKongNextDrawDate.getTime())
        ? new Intl.DateTimeFormat("zh-CN", {
            day: "numeric",
            month: "numeric",
            timeZone: "Asia/Shanghai",
            weekday: "long",
          }).format(hongKongNextDrawDate)
        : "日期待更新";
    const [hongKongNextHour = "21", hongKongNextMinute = "30"] =
      hongKongLiveData?.nextDrawAt.slice(11, 16).split(":") ?? [];
    const hongKongResultBalls =
      hongKongDraw?.numbers.map((number, index) => (
        <div
          className={`live-result-ball ball-${hongKongDraw.waves[index] ?? getNumberWave(number)}`}
          key={`${hongKongDraw.issue}-${index}`}
        >
          <strong>{formatNumber(number)}</strong>
          <small>
            {hongKongLiveData?.elements[index] ?? ""}
            {hongKongDraw.zodiacs[index] ?? "—"}
          </small>
        </div>
      )) ?? [];

    return (
      <div className="live-entry-page">
        <section aria-label="澳门最新开奖结果" className="live-entry-result-card">
          {liveDraw ? (
            <>
              <div className="live-entry-result-heading">
                <h2>
                  澳门六合彩 第<span>{currentIssue}</span>期
                </h2>
                <button
                  onClick={() => {
                    setHistorySource("macau");
                    goToTab("history");
                  }}
                  type="button"
                >
                  历史记录
                </button>
              </div>
              <div aria-label="开奖号码" className="live-entry-balls">
                {liveResultBalls.slice(0, 6)}
                <span aria-hidden="true" className="live-result-separator">
                  +
                </span>
                {liveResultBalls.slice(6)}
              </div>
              <div className="live-entry-next-draw">
                <span>
                  第{nextIssue}期：{nextDateLabel} {nextHour}点{nextMinute}分
                </span>
                <button
                  onClick={() => setRefreshToken((value) => value + 1)}
                  type="button"
                >
                  刷新
                </button>
              </div>
            </>
          ) : liveLoading ? (
            <LoadingCard label="正在读取最新开奖结果…" />
          ) : (
            <ErrorCard
              message={liveError || "暂时无法读取最新公开开奖记录。"}
              onRetry={() => setRefreshToken((value) => value + 1)}
            />
          )}
        </section>

        <LiveStreamPlayer />

        <section
          aria-label="香港最新开奖结果"
          className="live-entry-result-card"
        >
          {hongKongDraw && hongKongLiveData ? (
            <>
              <div className="live-entry-result-heading">
                <h2>
                  香港六合彩 第
                  <span>{hongKongDraw.issue.slice(-3)}</span>期
                </h2>
                <button
                  onClick={() => {
                    setHistorySource("hong-kong");
                    setSelectedYear(Number(hongKongDraw.drawDate.slice(0, 4)));
                    goToTab("history");
                  }}
                  type="button"
                >
                  历史记录
                </button>
              </div>
              <div aria-label="香港开奖号码" className="live-entry-balls">
                {hongKongResultBalls.slice(0, 6)}
                <span aria-hidden="true" className="live-result-separator">
                  +
                </span>
                {hongKongResultBalls.slice(6)}
              </div>
              <div className="live-entry-next-draw">
                <span>
                  第{hongKongLiveData.nextIssue.slice(-3)}期：
                  {hongKongNextDateLabel} {hongKongNextHour}点
                  {hongKongNextMinute}分
                </span>
                <button
                  onClick={() => setRefreshToken((value) => value + 1)}
                  type="button"
                >
                  刷新
                </button>
              </div>
            </>
          ) : hongKongLiveLoading ? (
            <LoadingCard label="正在读取香港最新开奖结果…" />
          ) : (
            <ErrorCard
              message={hongKongLiveError || "暂时无法读取香港最新开奖数据。"}
              onRetry={() => setRefreshToken((value) => value + 1)}
            />
          )}
        </section>
      </div>
    );
  };

  const renderHistory = () => (
    <div className="history-page">
      <section aria-label="开奖记录筛选" className="history-filter-panel">
        <div className="history-control-row">
          <strong className="history-control-label">切换</strong>
          <div className="history-control-options history-switch-options">
            <div className="history-control-option-line">
              {(
                [
                  ["default", "默认"],
                  ["ascending", "升序"],
                  ["descending", "降序"],
                ] as const
              ).map(([order, label]) => (
                <button
                  aria-pressed={historySortOrder === order}
                  className={
                    historySortOrder === order ? "history-chip active" : "history-chip"
                  }
                  key={order}
                  onClick={() => setHistorySortOrder(order)}
                  type="button"
                >
                  {label}
                </button>
              ))}
              <button
                aria-pressed={showHistoryElements}
                className={
                  showHistoryElements ? "history-chip active" : "history-chip"
                }
                onClick={() => setShowHistoryElements((visible) => !visible)}
                type="button"
              >
                五行
              </button>
            </div>
            <div className="history-control-option-line">
              <button
                aria-pressed={historySource === "macau"}
                className={
                  historySource === "macau"
                    ? "history-chip active"
                    : "history-chip"
                }
                onClick={() => setHistorySource("macau")}
                type="button"
              >
                澳门
              </button>
              <button
                aria-pressed={historySource === "hong-kong"}
                className={
                  historySource === "hong-kong"
                    ? "history-chip active"
                    : "history-chip"
                }
                onClick={() => setHistorySource("hong-kong")}
                type="button"
              >
                香港
              </button>
              <button
                className="history-chip history-chip-link"
                onClick={() => openTool("picker")}
                type="button"
              >
                挑码助手
              </button>
              <button
                className="history-chip history-chip-link"
                onClick={() => openTool("statistics")}
                type="button"
              >
                走势图表
              </button>
            </div>
          </div>
        </div>
        <div className="history-control-row">
          <strong className="history-control-label">位置</strong>
          <div className="history-control-options">
            {historyPositionLabels.map((label, index) => (
              <button
                aria-pressed={selectedHistoryPositions.includes(index)}
                className={
                  selectedHistoryPositions.includes(index)
                    ? "history-chip active"
                    : "history-chip"
                }
                key={label}
                onClick={() =>
                  setSelectedHistoryPositions((current) =>
                    current.includes(index)
                      ? current.filter((position) => position !== index)
                      : [...current, index],
                  )
                }
                type="button"
              >
                {label}
              </button>
            ))}
            <button
              className="history-chip history-reset-chip"
              onClick={() => setSelectedHistoryPositions([])}
              type="button"
            >
              还原
            </button>
          </div>
        </div>
        <div className="history-control-row">
          <strong className="history-control-label">生肖</strong>
          <div className="history-control-options">
            {ZODIAC_NAMES.map((zodiac) => (
              <button
                aria-pressed={selectedHistoryZodiacs.includes(zodiac)}
                className={
                  selectedHistoryZodiacs.includes(zodiac)
                    ? "history-chip active"
                    : "history-chip"
                }
                key={zodiac}
                onClick={() =>
                  setSelectedHistoryZodiacs((current) =>
                    current.includes(zodiac)
                      ? current.filter((item) => item !== zodiac)
                      : [...current, zodiac],
                  )
                }
                type="button"
              >
                {zodiac}
              </button>
            ))}
            <button
              className="history-chip history-reset-chip"
              onClick={() => setSelectedHistoryZodiacs([])}
              type="button"
            >
              还原
            </button>
          </div>
        </div>
      </section>
      <div className="history-year-switcher" role="group" aria-label="选择年份">
        {yearOptions.map((year) => (
          <button
            aria-pressed={selectedYear === year}
            className={selectedYear === year ? "selected" : ""}
            key={year}
            onClick={() => setSelectedYear(year)}
            type="button"
          >
            {year}年
          </button>
        ))}
        <label className="history-more-years">
          更多
          <select
            aria-label="选择其他年份"
            onChange={(event) => {
              if (event.target.value) {
                setSelectedYear(Number(event.target.value));
              }
            }}
            value={
              additionalYearOptions.includes(selectedYear)
                ? String(selectedYear)
                : ""
            }
          >
            <option disabled value="">
              更多
            </option>
            {additionalYearOptions.map((year) => (
              <option key={year} value={year}>
                {year}年
              </option>
            ))}
          </select>
        </label>
      </div>
      {historySearchOpen && (
        <label className="history-search-field">
          <Search aria-hidden="true" size={16} />
          <input
            onChange={(event) => setHistoryQuery(event.target.value)}
            placeholder="搜索期号、日期、号码或生肖"
            value={historyQuery}
          />
          {historyQuery && (
            <button
              aria-label="清除搜索"
              onClick={() => setHistoryQuery("")}
              type="button"
            >
              <X size={15} />
            </button>
          )}
        </label>
      )}
      {showHistoryElements && historyElementWarning && (
        <p className="history-data-warning" role="status">
          {historyElementWarning}
        </p>
      )}
      {renderHistoryDrawList()}
    </div>
  );

  const renderTools = () => {
    if (activeTool) {
      return renderToolContent();
    }

    return (
      <NumberToolbox
        onExit={() => goToTab("home")}
        onNotice={setNotice}
        onOpenBill={() => openTool("bill")}
        selectedYear={selectedYear}
        zodiacByNumber={numberZodiacMap}
      />
    );
  };

  const renderChannels = () => (
    <>
      <p className="screen-subtitle directory-subtitle">
        仅展示已验证的公开信息
      </p>
      <div className="segmented-control channel-switcher">
        <button
          aria-pressed={channelsView === "channels"}
          className={channelsView === "channels" ? "selected" : ""}
          onClick={() => setChannelsView("channels")}
          type="button"
        >
          频道
        </button>
        <button
          aria-pressed={channelsView === "sponsors"}
          className={channelsView === "sponsors" ? "selected" : ""}
          onClick={() => setChannelsView("sponsors")}
          type="button"
        >
          赞助与合作
        </button>
      </div>
      {channelsView === "channels" ? (
        <>
          <div className="directory-status-card">
            <div className="directory-status-icon"><MessageCircle size={21} /></div>
            <p className="eyebrow">频道目录</p>
            <h2>当前没有可验证的频道列表</h2>
            <p>
              目标站点的频道页当前无法加载，也没有提供可确认的公开频道接口。本应用不会展示未经核实的群组链接。
            </p>
            <a href="https://macaujc.com/" rel="noreferrer" target="_blank">
              查看公开数据源官网 <ExternalLink size={14} />
            </a>
          </div>
          <div className="directory-info-row">
            <span className="directory-bullet">01</span>
            <div>
              <strong>开奖公告</strong>
              <p>可通过官方公开页面查看开奖公告与历史列表。</p>
            </div>
          </div>
          <div className="directory-info-row">
            <span className="directory-bullet">02</span>
            <div>
              <strong>数据接口说明</strong>
              <p>接口文档公开说明了最新一期数据；历史记录可按年查询。</p>
            </div>
          </div>
        </>
      ) : (
        <div className="directory-status-card sponsor-empty-state">
          <div className="directory-status-icon"><Sparkles size={21} /></div>
          <p className="eyebrow">合作信息</p>
          <h2>尚无已验证的赞助名录</h2>
          <p>
            本版本不接入第三方推广或商业赞助。待有经过授权且可核实的合作信息后再展示，不会发布收益承诺。
          </p>
          <span className="status-pill"><Check size={13} /> 信息透明</span>
        </div>
      )}
    </>
  );

  const renderGroups = () => (
    <>
      <p className="screen-subtitle directory-subtitle">
        仅展示经过核实的公开社群信息
      </p>
      <div className="segmented-control channel-switcher">
        <button
          aria-pressed={groupsView === "groups"}
          className={groupsView === "groups" ? "selected" : ""}
          onClick={() => setGroupsView("groups")}
          type="button"
        >
          精选交流群
        </button>
        <button
          aria-pressed={groupsView === "ranking"}
          className={groupsView === "ranking" ? "selected" : ""}
          onClick={() => setGroupsView("ranking")}
          type="button"
        >
          名人榜
        </button>
      </div>
      <div className="directory-status-card">
        <div className="directory-status-icon"><UsersRound size={21} /></div>
        <p className="eyebrow">{groupsView === "groups" ? "社群目录" : "公开榜单"}</p>
        <h2>{groupsView === "groups" ? "暂无可核实的交流群" : "暂无可核实的榜单数据"}</h2>
        <p>
          当前没有经授权且可验证的目录数据，因此不展示邀请链接或个人排名。
        </p>
      </div>
      <div className="privacy-card">
        <ShieldCheck size={18} />
        <div>
          <strong>安全提醒</strong>
          <p>谨慎对待陌生人的付费预测、保证结果或索取账户信息的邀请。</p>
        </div>
      </div>
    </>
  );

  const renderSponsors = () => (
    <>
      <p className="screen-subtitle directory-subtitle">
        仅展示经过授权且可核实的合作信息
      </p>
      <div className="directory-status-card sponsor-empty-state">
        <div className="directory-status-icon"><Trophy size={21} /></div>
        <p className="eyebrow">合作信息</p>
        <h2>尚无已验证的赞助名录</h2>
        <p>
          当前不接入第三方推广。获得授权并完成核实后，才会在这里展示合作信息。
        </p>
        <span className="status-pill"><Check size={13} /> 信息透明</span>
      </div>
    </>
  );

  const renderProfile = () => (
    <>
      <section aria-label="访客账户" className="profile-account-card">
        <div className="profile-account-heading">
          <div className="profile-account-avatar"><UserRound size={27} /></div>
          <div className="profile-account-copy">
            <strong>访客用户</strong>
            <span>当前为本机访客</span>
          </div>
          <span className="profile-account-badge">访客</span>
        </div>
        <div className="profile-account-detail">
          <span>访客编号</span>
          <div className="profile-guest-id">
            <span title={guestId}>{guestId || "正在生成"}</span>
            <button
              disabled={!guestId}
              onClick={() => void copyGuestId()}
              type="button"
            >
              <Copy size={14} />
              复制
            </button>
          </div>
        </div>
        <div className="profile-account-detail profile-account-status">
          <span>使用状态</span>
          <strong>免费开放</strong>
        </div>
        <div className="profile-account-actions">
          <button
            className="profile-account-login"
            onClick={() =>
              setNotice("账号登录服务尚未接入，目前仅支持本机使用。")
            }
            type="button"
          >
            登录账号
          </button>
          <button
            className="profile-account-register"
            onClick={() =>
              setNotice("账号注册服务尚未接入，个人数据暂不支持云端同步。")
            }
            type="button"
          >
            注册账号
          </button>
        </div>
      </section>

      <section aria-labelledby="profile-help-title" className="profile-help-section">
        <div className="profile-section-heading">
          <span aria-hidden="true" />
          <h2 id="profile-help-title">更多帮助</h2>
        </div>
        <div className="profile-help-list">
          <button
            className="profile-help-row"
            onClick={() => setFaqModalOpen(true)}
            type="button"
          >
            <span className="profile-help-icon"><CircleHelp size={19} /></span>
            <span className="profile-help-copy">
              <strong>常见问题</strong>
              <small>查看常见问题解答</small>
            </span>
            <ChevronRight size={18} />
          </button>
          <button
            className="profile-help-row"
            onClick={() => goToTab("channels")}
            type="button"
          >
            <span className="profile-help-icon"><MessageCircle size={18} /></span>
            <span className="profile-help-copy">
              <strong>公开频道</strong>
              <small>查看已核实的公开信息</small>
            </span>
            <ChevronRight size={18} />
          </button>
          <button
            className="profile-help-row"
            onClick={() => setNotice("当前暂无已核实的客服联系方式。")}
            type="button"
          >
            <span className="profile-help-icon"><ShieldCheck size={18} /></span>
            <span className="profile-help-copy">
              <strong>联系支持</strong>
              <small>当前暂无已核实的客服联系方式</small>
            </span>
            <ChevronRight size={18} />
          </button>
        </div>
      </section>

      <section aria-labelledby="profile-about-title" className="profile-about-card">
        <div className="profile-about-heading">
          <span><ShieldCheck size={16} /></span>
          <h2 id="profile-about-title">关于数览</h2>
        </div>
        <div className="profile-about-row">
          <span>应用名称</span>
          <strong>数览数据助手</strong>
        </div>
        <div className="profile-about-row profile-about-description">
          <span>应用说明</span>
          <strong>用于查看公开开奖记录、历史统计和实用工具。</strong>
        </div>
        <div className="profile-about-row">
          <span>个人数据</span>
          <strong>仅保存在当前设备</strong>
        </div>
        <div className="profile-about-row">
          <span>版本</span>
          <strong>网页应用</strong>
        </div>
        <p className="profile-disclaimer">
          仅供公开数据查看与统计整理，不提供投注建议、结果预测或收益承诺。
        </p>
      </section>
      {storageNotice && <p className="inline-error">{storageNotice}</p>}
    </>
  );

  return (
    <div className="app-backdrop">
      <div className={`mobile-app${activeTool === "picker" ? " picker-active" : ""}${activeTab === "tools" && activeTool === null ? " toolbox-active" : ""}`}>
        {activeTab === "history" ? (
          <header className="history-page-header">
            <button
              aria-label="返回首页"
              className="history-header-back"
              onClick={() => goToTab("home")}
              type="button"
            >
              返回
            </button>
            <h1>{selectedYear}年历史记录</h1>
            <div className="history-header-actions">
              <button
                aria-label={historySearchOpen ? "关闭搜索" : "搜索开奖记录"}
                aria-pressed={historySearchOpen}
                onClick={() => {
                  if (historySearchOpen) {
                    setHistoryQuery("");
                  }
                  setHistorySearchOpen(!historySearchOpen);
                }}
                type="button"
              >
                <Search size={17} />
              </button>
              <button
                aria-label="刷新开奖记录"
                onClick={() => setRefreshToken((value) => value + 1)}
                type="button"
              >
                <RefreshCw
                  className={historyLoading ? "spin" : ""}
                  size={16}
                />
              </button>
            </div>
          </header>
        ) : activeTab === "live" ? (
          <header className="history-page-header live-page-header">
            <button
              aria-label="返回首页"
              className="history-header-back"
              onClick={() => goToTab("home")}
              type="button"
            >
              返回
            </button>
            <h1>直播入口</h1>
            <div className="history-header-actions">
              <button
                aria-label="刷新开奖数据"
                onClick={() => setRefreshToken((value) => value + 1)}
                type="button"
              >
                <RefreshCw className={liveLoading ? "spin" : ""} size={16} />
              </button>
            </div>
          </header>
        ) : (
          activeTab !== "home" &&
            activeTool !== "picker" &&
            activeTool !== "statistics" &&
            activeTool !== "bill" &&
            !(activeTab === "tools" && activeTool === null) && (
            <header
              className={`app-header${activeTab === "profile" ? " profile-app-header" : ""}`}
            >
              {activeTab === "groups" ||
              activeTab === "channels" ||
              activeTab === "sponsors" ||
              activeTab === "profile" ? (
                <h1 className="app-header-title">
                  {activeTab === "groups"
                    ? "新澳出货圈"
                    : activeTab === "channels"
                      ? "频道"
                      : activeTab === "profile"
                        ? "我的"
                        : "赞助商"}
                </h1>
              ) : (
                <div className="brand-group">
                  <div aria-hidden="true" className="brand-mark">数</div>
                  <div>
                    <strong>数览</strong>
                    <span>公开数据 · 统计工具</span>
                  </div>
                </div>
              )}
              {activeTab !== "profile" && (
                <button
                  aria-label="刷新公开数据"
                  className="header-refresh"
                  onClick={() => setRefreshToken((value) => value + 1)}
                  type="button"
                >
                  <RefreshCw
                    className={latestLoading || historyLoading ? "spin" : ""}
                    size={17}
                  />
                </button>
              )}
            </header>
          )
        )}

        <main
          className={`app-content${activeTab === "home" ? " home-content" : ""}${activeTab === "history" ? " history-app-content" : ""}${activeTab === "live" ? " live-app-content" : ""}${activeTab === "profile" ? " profile-app-content" : ""}${activeTool === "picker" ? " picker-app-content" : ""}${activeTab === "tools" && activeTool === null ? " toolbox-content" : ""}`}
        >
          {activeTab === "home" && renderHome()}
          {activeTab === "live" && renderLive()}
          {activeTab === "history" && renderHistory()}
          {activeTab === "tools" && renderTools()}
          {activeTab === "groups" && renderGroups()}
          {activeTab === "channels" && renderChannels()}
          {activeTab === "sponsors" && renderSponsors()}
          {activeTab === "profile" && renderProfile()}
        </main>

        {activeTool !== "picker" && (
        <nav aria-label="主导航" className="bottom-navigation">
          {navigation.map((item) => {
            const selected =
              activeTab === item.id ||
              (["history", "live", "tools"].includes(activeTab) &&
                item.id === "home");
            return (
              <button
                aria-current={selected ? "page" : undefined}
                className={selected ? "active" : ""}
                key={item.id}
                onClick={() => goToTab(item.id)}
                type="button"
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        )}

        {detailDraw && (
          <div className="dialog-backdrop">
            <section
              aria-labelledby="draw-detail-title"
              aria-modal="true"
              className="draw-detail-dialog"
              role="dialog"
            >
              <div className="dialog-header">
                <div>
                  <p className="eyebrow">开奖详情</p>
                  <h2 id="draw-detail-title">第 {detailDraw.issue} 期</h2>
                </div>
                <button
                  aria-label="关闭详情"
                  className="icon-button"
                  onClick={() => setDetailDraw(null)}
                  type="button"
                >
                  <X size={19} />
                </button>
              </div>
              <p className="detail-date">{detailDraw.drawAt}</p>
              <DrawBalls draw={detailDraw} />
              <div className="detail-summary">
                <span>
                  号码总和{" "}
                  <strong>
                    {detailDraw.numbers.reduce((sum, number) => sum + number, 0)}
                  </strong>
                </span>
                <span>
                  生肖种类 <strong>{new Set(detailDraw.zodiacs).size}</strong>
                </span>
                <span>
                  波色种类 <strong>{new Set(detailDraw.waves).size}</strong>
                </span>
              </div>
              <button
                className="primary-button full-button"
                onClick={() => void copyDraw(detailDraw)}
                type="button"
              >
                <Copy size={16} />
                复制号码
              </button>
            </section>
          </div>
        )}

        {faqModalOpen && (
          <div
            className="faq-modal-backdrop"
            onClick={(event) => {
              if (event.target === event.currentTarget) {
                setFaqModalOpen(false);
              }
            }}
          >
            <section
              aria-labelledby="faq-modal-title"
              aria-modal="true"
              className="faq-modal"
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setFaqModalOpen(false);
                }
              }}
              role="dialog"
            >
              <header className="faq-modal-header">
                <h2 id="faq-modal-title">常见问题</h2>
                <button
                  aria-label="关闭常见问题"
                  onClick={() => setFaqModalOpen(false)}
                  type="button"
                >
                  <X size={20} />
                </button>
              </header>
              <div className="faq-modal-content">
                {faqs.map((item, index) => (
                  <section className="faq-modal-item" key={item.question}>
                    <h3>{index + 1}. {item.question}</h3>
                    <p>{item.answer}</p>
                  </section>
                ))}
                <p className="faq-modal-disclaimer">
                  本网站仅用于数据整理、统计展示、工具辅助与交流学习。
                  <br />
                  所有内容仅供参考，不构成任何投注、购买、决策或收益承诺。
                  <br />
                  请勿利用本网站内容从事任何形式的赌博、非法交易或违法违规行为。
                  <br />
                  请理性查看，量力而行，自觉遵守所在地法律法规。
                </p>
              </div>
            </section>
          </div>
        )}

        {notice && <div aria-live="polite" className="toast-message">{notice}</div>}
      </div>
    </div>
  );
}

function LoadingCard({
  label,
  compact = false,
}: {
  label: string;
  compact?: boolean;
}) {
  return (
    <div className={`loading-card${compact ? " loading-card-compact" : ""}`}>
      <LoaderCircle className="spin" size={18} />
      <span>{label}</span>
    </div>
  );
}

function ErrorCard({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="error-card">
      <p>{message}</p>
      <button className="text-button" onClick={onRetry} type="button">
        <RefreshCw size={14} />
        重试
      </button>
    </div>
  );
}

function FaqList({
  expandedFaq,
  setExpandedFaq,
}: {
  expandedFaq: number | null;
  setExpandedFaq: (index: number | null) => void;
}) {
  return (
    <div className="faq-list">
      {faqs.map((item, index) => (
        <section className="faq-item" key={item.question}>
          <button
            aria-expanded={expandedFaq === index}
            onClick={() => setExpandedFaq(expandedFaq === index ? null : index)}
            type="button"
          >
            <span>{item.question}</span>
            <ChevronRight
              className={expandedFaq === index ? "faq-chevron open" : "faq-chevron"}
              size={17}
            />
          </button>
          {expandedFaq === index && <p>{item.answer}</p>}
        </section>
      ))}
    </div>
  );
}
