"use client";

import {
  ArrowDownUp,
  ArrowLeft,
  ChevronDown,
  X,
  Zap,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  formatNumber,
  getNumberElement,
  isLotteryDraw,
  ZODIAC_NAMES,
} from "@/lib/lottery";
import type { LotteryDraw, LotteryWave } from "@/types/lottery";

type CategoryId =
  | "number"
  | "zodiac"
  | "zodiac-strength"
  | "wave"
  | "head"
  | "tail"
  | "tail-strength"
  | "element";
type NumberMode = "special" | "regular";
type SortMode = "omission" | "count" | "maximum";
type Selection =
  | { kind: "recent"; count: 30 | 100 }
  | { kind: "year"; year: number }
  | { kind: "count"; count: number }
  | { kind: "expect"; issue: string };
type Metrics = { count: number; omission: number; maximum: number };
type StatisticRow = Metrics & { label: string };
type StrengthRow = {
  label: string;
  regularCount: number;
  specialCount: number;
  total: number;
  percentage: number;
  regularOmission: number;
  specialOmission: number;
  specialMaximum: number;
};
type RowDetail = {
  label: string;
  category: string;
  count?: number;
  omission?: number;
  maximum?: number;
  regularCount?: number;
  specialCount?: number;
  total?: number;
  percentage?: number;
  regularOmission?: number;
  specialOmission?: number;
  specialMaximum?: number;
  numbers: number[];
};

const categories: { id: CategoryId; label: string }[] = [
  { id: "number", label: "号码统计" },
  { id: "zodiac", label: "生肖统计" },
  { id: "zodiac-strength", label: "生肖旺度" },
  { id: "wave", label: "波色统计" },
  { id: "head", label: "头数统计" },
  { id: "tail", label: "尾数统计" },
  { id: "tail-strength", label: "尾数旺度" },
  { id: "element", label: "五行统计" },
];
const waveLabels: Record<LotteryWave, string> = {
  red: "红波",
  blue: "蓝波",
  green: "绿波",
};
const elementLabels = ["金", "木", "水", "火", "土"];
const numberLabels = Array.from({ length: 49 }, (_, index) =>
  formatNumber(index + 1),
);
const headLabels = Array.from({ length: 5 }, (_, index) => `${index}头`);
const tailLabels = Array.from({ length: 10 }, (_, index) => `${index}尾`);
const waveCategoryLabels = ["红波", "蓝波", "绿波"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function compareIssues(first: LotteryDraw, second: LotteryDraw): number {
  return second.issue.localeCompare(first.issue, "en", { numeric: true });
}

function sortUniqueDraws(draws: LotteryDraw[]): LotteryDraw[] {
  const unique = new Map<string, LotteryDraw>();
  for (const draw of draws) {
    unique.set(draw.issue, draw);
  }
  return [...unique.values()].sort(compareIssues);
}

async function requestDraws(
  endpoint: string,
  signal: AbortSignal,
): Promise<LotteryDraw[]> {
  const response = await fetch(endpoint, { cache: "no-store", signal });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("数据接口返回了无法读取的内容。");
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.error === "string"
        ? payload.error
        : `数据接口请求失败（HTTP ${response.status}）。`;
    throw new Error(message);
  }

  if (!isRecord(payload) || !Array.isArray(payload.data)) {
    throw new Error("数据接口返回格式不符合预期。");
  }
  if (!payload.data.every(isLotteryDraw)) {
    throw new Error("数据接口包含无法识别的开奖记录。");
  }
  return sortUniqueDraws(payload.data);
}

function getCategoryLabel(
  category: CategoryId,
  draw: LotteryDraw,
  index: number,
): string {
  const number = draw.numbers[index];
  switch (category) {
    case "number":
      return formatNumber(number);
    case "zodiac":
      return draw.zodiacs[index];
    case "wave":
      return waveLabels[draw.waves[index]];
    case "head":
      return `${Math.floor(number / 10)}头`;
    case "tail":
      return `${number % 10}尾`;
    case "element":
      return getNumberElement(number);
    case "zodiac-strength":
      return draw.zodiacs[index];
    case "tail-strength":
      return `${number % 10}尾`;
  }
}

function getModeIndexes(mode: NumberMode): number[] {
  return mode === "special" ? [6] : [0, 1, 2, 3, 4, 5];
}

function getMetrics(
  draws: LotteryDraw[],
  mode: NumberMode,
  matches: (draw: LotteryDraw, index: number) => boolean,
): Metrics {
  const indexes = getModeIndexes(mode);
  const hits = draws.map((draw) =>
    indexes.some((index) => matches(draw, index)),
  );
  const count = draws.reduce(
    (total, draw) =>
      total +
      indexes.filter((index) => matches(draw, index)).length,
    0,
  );
  let omission = 0;
  for (const hit of hits) {
    if (hit) {
      break;
    }
    omission += 1;
  }

  let gap = 0;
  let maximum = 0;
  for (let index = hits.length - 1; index >= 0; index -= 1) {
    if (hits[index]) {
      gap = 0;
    } else {
      gap += 1;
      maximum = Math.max(maximum, gap);
    }
  }

  return { count, omission, maximum };
}

function getLabels(category: CategoryId): string[] {
  switch (category) {
    case "number":
      return numberLabels;
    case "zodiac":
    case "zodiac-strength":
      return [...ZODIAC_NAMES];
    case "wave":
      return waveCategoryLabels;
    case "head":
      return headLabels;
    case "tail":
    case "tail-strength":
      return tailLabels;
    case "element":
      return elementLabels;
  }
}

function buildStatisticRows(
  draws: LotteryDraw[],
  category: CategoryId,
  mode: NumberMode,
): StatisticRow[] {
  const labels = getLabels(category);
  const rows = labels.map((label) => {
    const metrics = getMetrics(
      draws,
      mode,
      (draw, index) => getCategoryLabel(category, draw, index) === label,
    );
    return { label, ...metrics };
  });

  return rows;
}

function buildStrengthRows(
  draws: LotteryDraw[],
  category: "zodiac-strength" | "tail-strength",
): StrengthRow[] {
  const labels = getLabels(category);
  const totalSamples = draws.length * 7;

  return labels
    .map((label) => {
      const matches = (draw: LotteryDraw, index: number) =>
        getCategoryLabel(category, draw, index) === label;
      const regular = getMetrics(draws, "regular", matches);
      const special = getMetrics(draws, "special", matches);
      const total = regular.count + special.count;
      return {
        label,
        regularCount: regular.count,
        specialCount: special.count,
        total,
        percentage: totalSamples ? (total / totalSamples) * 100 : 0,
        regularOmission: regular.omission,
        specialOmission: special.omission,
        specialMaximum: special.maximum,
      };
    })
    .sort(
      (first, second) =>
        second.total - first.total ||
        second.regularCount - first.regularCount ||
        second.specialCount - first.specialCount ||
        first.label.localeCompare(second.label, "zh-CN", { numeric: true }),
    );
}

function sortStatisticRows(
  rows: StatisticRow[],
  sortMode: SortMode,
): StatisticRow[] {
  return [...rows].sort((first, second) => {
    if (sortMode === "count") {
      return (
        second.count - first.count ||
        first.omission - second.omission ||
        first.label.localeCompare(second.label, "zh-CN", { numeric: true })
      );
    }
    if (sortMode === "maximum") {
      return (
        second.maximum - first.maximum ||
        second.omission - first.omission ||
        first.label.localeCompare(second.label, "zh-CN", { numeric: true })
      );
    }
    return (
      second.omission - first.omission ||
      second.maximum - first.maximum ||
      first.label.localeCompare(second.label, "zh-CN", { numeric: true })
    );
  });
}

function buildNumberMaps(draws: LotteryDraw[]) {
  const zodiac = new Map<number, string>();
  const wave = new Map<number, string>();
  for (const draw of sortUniqueDraws(draws)) {
    for (let index = 0; index < draw.numbers.length; index += 1) {
      const number = draw.numbers[index];
      if (!zodiac.has(number)) {
        zodiac.set(number, draw.zodiacs[index]);
        wave.set(number, waveLabels[draw.waves[index]]);
      }
    }
  }
  return { zodiac, wave };
}

function getMappedNumbers(
  category: CategoryId,
  label: string,
  maps: ReturnType<typeof buildNumberMaps>,
): number[] {
  if (category === "number") {
    return [Number(label)];
  }
  if (category === "zodiac" || category === "zodiac-strength") {
    return [...maps.zodiac]
      .filter(([, zodiac]) => zodiac === label)
      .map(([number]) => number)
      .sort((first, second) => first - second);
  }
  if (category === "wave") {
    return [...maps.wave]
      .filter(([, wave]) => wave === label)
      .map(([number]) => number)
      .sort((first, second) => first - second);
  }
  if (category === "head") {
    return numberLabels
      .map(Number)
      .filter((number) => `${Math.floor(number / 10)}头` === label);
  }
  if (category === "tail" || category === "tail-strength") {
    return numberLabels
      .map(Number)
      .filter((number) => `${number % 10}尾` === label);
  }
  return numberLabels
    .map(Number)
    .filter((number) => getNumberElement(number) === label);
}

function periodName(selection: Selection): string {
  switch (selection.kind) {
    case "recent":
      return `近${selection.count}期`;
    case "year":
      return `${selection.year}年`;
    case "count":
      return `最近${selection.count}期`;
    case "expect":
      return `第${selection.issue}期`;
  }
}

function formatDrawTime(value: string): string {
  const parsed = new Date(value.replace(" ", "T"));
  return Number.isNaN(parsed.getTime())
    ? value
    : parsed.toLocaleString("zh-CN", { hour12: false });
}

export function LotteryStatisticsPage({
  historyDraws,
  historyError,
  historyLoading,
  historyYear,
  onBack,
}: {
  historyDraws: LotteryDraw[];
  historyError: string;
  historyLoading: boolean;
  historyYear: number;
  onBack: () => void;
}) {
  const currentYear = new Date().getFullYear();
  const [category, setCategory] = useState<CategoryId>("number");
  const [mode, setMode] = useState<NumberMode>("special");
  const [sortMode, setSortMode] = useState<SortMode>("omission");
  const [selection, setSelection] = useState<Selection>({
    kind: "recent",
    count: 100,
  });
  const [fetchedYearState, setFetchedYearState] = useState<{
    year: number;
    draws: LotteryDraw[];
    loading: boolean;
    error: string;
  }>(() => ({ year: currentYear, draws: [], loading: true, error: "" }));
  const [draws, setDraws] = useState<LotteryDraw[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadProgress, setLoadProgress] = useState("");
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [rangeDialog, setRangeDialog] = useState<"count" | "expect" | null>(
    null,
  );
  const [countInput, setCountInput] = useState("100");
  const [issueInput, setIssueInput] = useState("");
  const [formError, setFormError] = useState("");
  const [detail, setDetail] = useState<RowDetail | null>(null);
  const yearCache = useRef(new Map<number, LotteryDraw[]>());
  const currentYearDraws = useMemo(
    () =>
      historyYear === currentYear
        ? sortUniqueDraws(historyDraws)
        : fetchedYearState.year === currentYear
          ? fetchedYearState.draws
          : [],
    [currentYear, fetchedYearState, historyDraws, historyYear],
  );
  const currentYearLoading =
    historyYear === currentYear
      ? historyLoading
      : fetchedYearState.year !== currentYear || fetchedYearState.loading;
  const currentYearError =
    historyYear === currentYear
      ? historyError
      : fetchedYearState.year === currentYear
        ? fetchedYearState.error
        : "";

  useEffect(() => {
    if (historyYear === currentYear) {
      return;
    }
    const controller = new AbortController();
    let active = true;
    requestDraws(`/api/lottery?year=${currentYear}`, controller.signal)
      .then((result) => {
        if (active) {
          yearCache.current.set(currentYear, result);
          setFetchedYearState({
            year: currentYear,
            draws: result,
            loading: false,
            error: "",
          });
        }
      })
      .catch((error: unknown) => {
        if (active && !(error instanceof Error && error.name === "AbortError")) {
          setFetchedYearState({
            year: currentYear,
            draws: [],
            loading: false,
            error:
              error instanceof Error ? error.message : "当前年度数据读取失败。",
          });
        }
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [currentYear, historyYear]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const update = (
      nextDraws: LotteryDraw[],
      nextLoading: boolean,
      nextError = "",
      progress = "",
    ) => {
      if (active) {
        setDraws(sortUniqueDraws(nextDraws));
        setLoading(nextLoading);
        setLoadError(nextError);
        setLoadProgress(progress);
      }
    };
    const loadYear = async (year: number) => {
      const cached = yearCache.current.get(year);
      if (cached) {
        return cached;
      }
      const result = await requestDraws(
        `/api/lottery?year=${year}`,
        controller.signal,
      );
      yearCache.current.set(year, result);
      return result;
    };

    if (selection.kind === "expect") {
      update([], true);
      requestDraws(
        `/api/lottery?expect=${encodeURIComponent(selection.issue)}`,
        controller.signal,
      )
        .then((result) => {
          update(
            result,
            false,
            result.length === 0 ? `没有找到第 ${selection.issue} 期记录。` : "",
          );
        })
        .catch((error: unknown) => {
          if (active && !(error instanceof Error && error.name === "AbortError")) {
            update(
              [],
              false,
              error instanceof Error ? error.message : "期号数据读取失败。",
            );
          }
        });
    } else if (selection.kind === "year" && selection.year !== currentYear) {
      update([], true);
      loadYear(selection.year)
        .then((result) => update(result, false))
        .catch((error: unknown) => {
          if (active && !(error instanceof Error && error.name === "AbortError")) {
            update(
              [],
              false,
              error instanceof Error ? error.message : "年度数据读取失败。",
            );
          }
        });
    } else if (selection.kind === "year") {
      update(currentYearDraws, currentYearLoading, currentYearError);
    } else {
      const targetCount =
        selection.kind === "recent" ? selection.count : selection.count;
      const current = sortUniqueDraws(currentYearDraws);
      if (currentYearLoading) {
        update(current.slice(0, targetCount), true);
      } else if (currentYearError) {
        update(current, false, currentYearError);
      } else {
        update(current.slice(0, targetCount), true);
        void (async () => {
          try {
            let combined = current;
            for (
              let year = currentYear - 1;
              combined.length < targetCount && year >= 2000;
              year -= 1
            ) {
              update(
                combined.slice(0, targetCount),
                true,
                "",
                `正在读取${year}年历史（已找到 ${combined.length} 期）…`,
              );
              combined = sortUniqueDraws([...combined, ...(await loadYear(year))]);
            }
            update(
              combined.slice(0, targetCount),
              false,
              combined.length < targetCount
                ? `接口仅返回 ${combined.length} 期，未达到所选的 ${targetCount} 期。`
                : "",
            );
          } catch (error) {
            if (active && !(error instanceof Error && error.name === "AbortError")) {
              update(
                [],
                false,
                error instanceof Error ? error.message : "历史数据读取失败。",
              );
            }
          }
        })();
      }
    }

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    currentYear,
    currentYearDraws,
    currentYearError,
    currentYearLoading,
    selection,
  ]);

  const isStrength =
    category === "zodiac-strength" || category === "tail-strength";
  const statsRows = useMemo(
    () =>
      isStrength
        ? []
        : sortStatisticRows(buildStatisticRows(draws, category, mode), sortMode),
    [category, draws, isStrength, mode, sortMode],
  );
  const strengthRows = useMemo(
    () =>
      category === "zodiac-strength" || category === "tail-strength"
        ? buildStrengthRows(draws, category)
        : [],
    [category, draws],
  );
  const coldestRow = useMemo(
    () =>
      [...statsRows].sort(
        (first, second) =>
          second.omission - first.omission ||
          second.maximum - first.maximum,
      )[0],
    [statsRows],
  );
  const hottestRow = useMemo(
    () =>
      [...statsRows].sort(
        (first, second) =>
          second.count - first.count ||
          first.omission - second.omission,
      )[0],
    [statsRows],
  );
  const averageOmission = statsRows.length
    ? statsRows.reduce((total, row) => total + row.omission, 0) /
      statsRows.length
    : 0;
  const numberMaps = useMemo(() => buildNumberMaps(draws), [draws]);
  const categoryLabel =
    categories.find((item) => item.id === category)?.label ?? "数据统计";
  const latestDraw = draws[0];
  const earliestDraw = draws[draws.length - 1];
  const requestedCount =
    selection.kind === "recent" || selection.kind === "count"
      ? selection.count
      : null;
  const isComplete =
    !loading &&
    !loadError &&
    draws.length > 0 &&
    (requestedCount === null || draws.length >= requestedCount);
  const periodSummary =
    selection.kind === "expect"
      ? `${draws.length} 期查询结果`
      : selection.kind === "recent"
        ? `最近${selection.count}期 · 统计 ${draws.length} 期`
        : `${periodName(selection)} · 统计 ${draws.length} 期`;

  const openStatisticDetail = (row: StatisticRow) => {
    setDetail({
      label: row.label,
      category: categoryLabel,
      count: row.count,
      omission: row.omission,
      maximum: row.maximum,
      numbers: getMappedNumbers(category, row.label, numberMaps),
    });
  };
  const openStrengthDetail = (row: StrengthRow) => {
    setDetail({
      label: row.label,
      category: categoryLabel,
      regularCount: row.regularCount,
      specialCount: row.specialCount,
      total: row.total,
      percentage: row.percentage,
      regularOmission: row.regularOmission,
      specialOmission: row.specialOmission,
      specialMaximum: row.specialMaximum,
      numbers: getMappedNumbers(category, row.label, numberMaps),
    });
  };
  const selectPeriod = (next: Selection) => {
    setSelection(next);
    setRangeMenuOpen(false);
  };
  const submitCount = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const count = Number(countInput);
    if (!Number.isInteger(count) || count < 1 || count > 5000) {
      setFormError("请输入 1 到 5000 之间的整数。");
      return;
    }
    setFormError("");
    setRangeDialog(null);
    selectPeriod({ kind: "count", count });
  };
  const submitIssue = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const issue = issueInput.trim();
    if (!/^\d{1,12}$/.test(issue)) {
      setFormError("请输入数字期号。");
      return;
    }
    setFormError("");
    setRangeDialog(null);
    selectPeriod({ kind: "expect", issue });
  };

  return (
    <div className="lottery-stats-page">
      <header className="lottery-stats-header">
        <button
          aria-label="返回"
          className="lottery-stats-back"
          onClick={onBack}
          type="button"
        >
          <ArrowLeft size={19} />
        </button>
        <div className="lottery-stats-title">
          <h1>六合统计</h1>
        </div>
        <div className="lottery-stats-range">
          <button
            aria-expanded={rangeMenuOpen}
            className="lottery-stats-range-button"
            onClick={() => setRangeMenuOpen((open) => !open)}
            type="button"
          >
            {periodName(selection)}
            <ChevronDown size={15} />
          </button>
          {rangeMenuOpen && (
            <div className="lottery-stats-range-menu">
              <button
                onClick={() => selectPeriod({ kind: "recent", count: 30 })}
                type="button"
              >
                近30期
              </button>
              <button
                onClick={() => selectPeriod({ kind: "recent", count: 100 })}
                type="button"
              >
                近100期
              </button>
              <button
                onClick={() => selectPeriod({ kind: "year", year: currentYear })}
                type="button"
              >
                今年（{currentYear}）
              </button>
              <button
                onClick={() =>
                  selectPeriod({ kind: "year", year: currentYear - 1 })
                }
                type="button"
              >
                去年（{currentYear - 1}）
              </button>
              <button
                onClick={() => {
                  setRangeMenuOpen(false);
                  setFormError("");
                  setRangeDialog("count");
                }}
                type="button"
              >
                自定义期数
              </button>
            </div>
          )}
        </div>
      </header>

      <section className="lottery-stats-status" aria-live="polite">
        <div className="lottery-stats-status-heading">
          <span className={isComplete ? "status-complete" : "status-pending"}>
            {loading ? "正在获取" : loadError ? "数据有限" : isComplete ? "数据完整" : "暂无记录"}
          </span>
          <span>
            {draws.length > 0
              ? `${earliestDraw?.issue ?? ""} - ${latestDraw?.issue ?? ""}`
              : loadProgress || "等待开奖记录"}
          </span>
        </div>
        <div className="lottery-stats-status-summary">
          <span>{periodSummary}</span>
          <small>{isComplete ? "数据来自完整开奖记录" : "数据来自公开开奖历史接口"}</small>
        </div>
        {loadError && <p className="lottery-stats-error">{loadError}</p>}
        {loading && loadProgress && (
          <p className="lottery-stats-progress">{loadProgress}</p>
        )}
      </section>

      <div className="lottery-stats-categories" role="tablist" aria-label="统计分类">
        {categories.map((item) => (
          <button
            aria-selected={category === item.id}
            className={category === item.id ? "selected" : ""}
            key={item.id}
            onClick={() => setCategory(item.id)}
            role="tab"
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>

      {draws.length > 0 && (
        <section className="lottery-stats-table-card">
          {!isStrength && (
            <div className="lottery-stats-controls">
              <div className="lottery-stats-segmented" role="group" aria-label="号码类型">
                <button
                  aria-pressed={mode === "special"}
                  className={mode === "special" ? "selected" : ""}
                  onClick={() => setMode("special")}
                  type="button"
                >
                  特码
                </button>
                <button
                  aria-pressed={mode === "regular"}
                  className={mode === "regular" ? "selected" : ""}
                  onClick={() => setMode("regular")}
                  type="button"
                >
                  正码
                </button>
              </div>
              <div className="lottery-stats-sort" role="group" aria-label="排序方式">
                <ArrowDownUp size={14} />
                {(
                  [
                    ["omission", "遗漏"],
                    ["count", "次数"],
                    ["maximum", "最大"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    aria-pressed={sortMode === key}
                    className={sortMode === key ? "selected" : ""}
                    key={key}
                    onClick={() => setSortMode(key)}
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div
            className={`lottery-stats-table ${
              isStrength ? "strength-table" : ""
            }`}
            role="table"
            aria-label={categoryLabel}
          >
            <div className="lottery-stats-table-head" role="row">
              {isStrength ? (
                <>
                  <span role="columnheader">排名</span>
                  <span role="columnheader">{category === "zodiac-strength" ? "生肖" : "尾数"}</span>
                  <span role="columnheader">平码</span>
                  <span role="columnheader">特码</span>
                  <span role="columnheader">合计</span>
                  <span role="columnheader">占比</span>
                </>
              ) : (
                <>
                  <span role="columnheader">名称</span>
                  <span role="columnheader">出现次数</span>
                  <span role="columnheader">当前遗漏</span>
                  <span role="columnheader">历史最大遗漏</span>
                </>
              )}
            </div>
            <div className="lottery-stats-table-body">
              {isStrength
                ? strengthRows.map((row, index) => (
                    <button
                      className="lottery-stats-row"
                      key={row.label}
                      onClick={() => openStrengthDetail(row)}
                      role="row"
                      type="button"
                    >
                      <span
                        className={
                          index < 3
                            ? "lottery-stats-strength-rank leading-rank"
                            : "lottery-stats-strength-rank"
                        }
                        role="cell"
                      >
                        {index + 1}
                      </span>
                      <strong
                        className="lottery-stats-strength-zodiac"
                        role="cell"
                      >
                        {row.label}
                      </strong>
                      <span role="cell">{row.regularCount}</span>
                      <span role="cell">{row.specialCount}</span>
                      <strong
                        className="lottery-stats-strength-total"
                        role="cell"
                      >
                        {row.total}
                      </strong>
                      <span role="cell">{row.percentage.toFixed(2)}%</span>
                    </button>
                  ))
                : statsRows.map((row) => (
                    <button
                      className={`lottery-stats-row${
                        coldestRow?.label === row.label
                          ? " leading-omission"
                          : ""
                      }`}
                      key={row.label}
                      onClick={() => openStatisticDetail(row)}
                      role="row"
                      type="button"
                    >
                      {category === "number" ? (
                        <span
                          className="lottery-stats-number-label"
                          role="cell"
                        >
                          <i
                            aria-hidden="true"
                            className={`lottery-stats-number-ball ${
                              numberMaps.wave.get(Number(row.label)) === "红波"
                                ? "number-wave-red"
                                : numberMaps.wave.get(Number(row.label)) === "蓝波"
                                  ? "number-wave-blue"
                                  : "number-wave-green"
                            }`}
                          >
                            {row.label}
                          </i>
                        </span>
                      ) : category === "wave" ? (
                        <span
                          className="lottery-stats-wave-label"
                          role="cell"
                        >
                          <i
                            aria-hidden="true"
                            className={`lottery-stats-wave-dot ${
                              row.label === "红波"
                                ? "wave-red"
                                : row.label === "蓝波"
                                  ? "wave-blue"
                                  : "wave-green"
                            }`}
                          />
                          <strong>{row.label}</strong>
                        </span>
                      ) : (
                        <strong role="cell">{row.label}</strong>
                      )}
                      <span role="cell">{row.count}次</span>
                      <span role="cell">{row.omission}期</span>
                      <span role="cell">{row.maximum}期</span>
                    </button>
                  ))}
            </div>
          </div>
        </section>
      )}

      {draws.length > 0 && (
        <section className="lottery-stats-analysis">
          {isStrength ? (
            <h2>{categoryLabel}分析</h2>
          ) : (
            <h2>
              <Zap aria-hidden="true" size={17} />
              AI冷热分析
            </h2>
          )}
          {isStrength ? (
            <>
              <p>
                {periodName(selection)}共统计{draws.length * 7}个号码样本，按当前{category === "zodiac-strength" ? "生肖" : "尾数"}号码映射统计。
              </p>
              <p>
                {strengthRows
                  .slice(0, 3)
                  .map(
                    (row, index) =>
                      `${row.label}出现${row.total}次，占${row.percentage.toFixed(2)}%，当前排名第${index + 1}。`,
                  )
                  .join(" ")}
              </p>
            </>
          ) : (
            <>
              <p>
                {categoryLabel.replace("统计", "")}·
                {mode === "special" ? "特码" : "正码"}分析（
                {periodName(selection)}，共{draws.length}期）
              </p>
              {coldestRow && hottestRow && (
                <>
                  <p className="lottery-stats-insight-line">
                    <span aria-hidden="true" className="insight-dot insight-cold">🔴</span>
                    {coldestRow.label}：当前遗漏{coldestRow.omission}期，
                    历史最大{coldestRow.maximum}期，
                    接近历史极值，属深度冷号。
                  </p>
                  <p className="lottery-stats-insight-line">
                    <span aria-hidden="true" className="insight-dot insight-hot">🟢</span>
                    {hottestRow.label}：出现{hottestRow.count}次，
                    当前遗漏{hottestRow.omission}期，属近期热号。
                  </p>
                  <p>
                    平均遗漏{averageOmission.toFixed(1)}期。数据仅供参考，不构成投注建议。
                  </p>
                </>
              )}
            </>
          )}
          {latestDraw && (
            <small className="lottery-stats-updated">
              数据更新时间：{formatDrawTime(latestDraw.drawAt)}
            </small>
          )}
          {category === "element" && (
            <small>
              五行分类依据应用内号码映射规则；公开历史接口未直接提供五行字段。
            </small>
          )}
        </section>
      )}

      {loading && draws.length === 0 && (
        <div className="lottery-stats-empty">正在读取历史开奖记录…</div>
      )}
      {!loading && !loadError && draws.length === 0 && (
        <div className="lottery-stats-empty">所选范围暂无可用开奖记录。</div>
      )}

      {rangeDialog && (
        <div
          className="lottery-stats-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setRangeDialog(null);
            }
          }}
        >
          <section
            aria-labelledby="lottery-stats-dialog-title"
            aria-modal="true"
            className="lottery-stats-dialog"
            role="dialog"
          >
            <div className="lottery-stats-dialog-heading">
              <h2 id="lottery-stats-dialog-title">
                {rangeDialog === "count" ? "自定义期数" : "按期号查询"}
              </h2>
              <button
                aria-label="关闭"
                onClick={() => setRangeDialog(null)}
                type="button"
              >
                <X size={18} />
              </button>
            </div>
            {rangeDialog === "count" ? (
              <form onSubmit={submitCount}>
                <label htmlFor="lottery-stats-count">最近多少期</label>
                <input
                  autoFocus
                  id="lottery-stats-count"
                  max="5000"
                  min="1"
                  onChange={(event) => setCountInput(event.target.value)}
                  type="number"
                  value={countInput}
                />
                <small>支持 1 到 5000 期；跨年范围会自动读取年度历史接口。</small>
                <button className="lottery-stats-submit" type="submit">
                  开始统计
                </button>
              </form>
            ) : (
              <form onSubmit={submitIssue}>
                <label htmlFor="lottery-stats-issue">开奖期号</label>
                <input
                  autoFocus
                  id="lottery-stats-issue"
                  inputMode="numeric"
                  onChange={(event) => setIssueInput(event.target.value)}
                  placeholder="例如：2026351"
                  value={issueInput}
                />
                <small>使用公开的指定期号历史接口查询。</small>
                <button className="lottery-stats-submit" type="submit">
                  查询期号
                </button>
              </form>
            )}
            {formError && <p className="lottery-stats-error">{formError}</p>}
          </section>
        </div>
      )}

      {detail && (
        <div
          className="lottery-stats-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setDetail(null);
            }
          }}
        >
          <section
            aria-labelledby="lottery-stats-detail-title"
            aria-modal="true"
            className="lottery-stats-detail"
            role="dialog"
          >
            <div className="lottery-stats-dialog-heading">
              <div>
                <h2 id="lottery-stats-detail-title">{detail.label}</h2>
                <p>{detail.category} · {periodName(selection)}</p>
              </div>
              <button
                aria-label="关闭"
                onClick={() => setDetail(null)}
                type="button"
              >
                <X size={18} />
              </button>
            </div>
            {detail.total !== undefined ? (
              <div className="lottery-stats-detail-grid">
                <span>平码次数</span><strong>{detail.regularCount}</strong>
                <span>特码次数</span><strong>{detail.specialCount}</strong>
                <span>合计</span><strong>{detail.total}</strong>
                <span>占比</span><strong>{detail.percentage?.toFixed(2)}%</strong>
                <span>平码当前遗漏</span><strong>{detail.regularOmission}期</strong>
                <span>特码当前遗漏</span><strong>{detail.specialOmission}期</strong>
                <span>特码历史最大遗漏</span><strong>{detail.specialMaximum}期</strong>
              </div>
            ) : (
              <div className="lottery-stats-detail-grid">
                <span>出现次数</span><strong>{detail.count}</strong>
                <span>当前遗漏</span><strong>{detail.omission}期</strong>
                <span>历史最大遗漏</span><strong>{detail.maximum}期</strong>
              </div>
            )}
            <div className="lottery-stats-mapped-numbers">
              <span>对应号码（当前数据映射）</span>
              <p>
                {detail.numbers.length > 0
                  ? detail.numbers.map(formatNumber).join(" ")
                  : "当前范围内暂无完整映射"}
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
