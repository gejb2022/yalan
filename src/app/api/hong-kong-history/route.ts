import { get as httpsGet } from "node:https";
import { getNumberWave, ZODIAC_NAMES } from "@/lib/lottery";
import type { LotteryDraw } from "@/types/lottery";

const noCacheHeaders = { "Cache-Control": "no-store" };
const cacheDurationMs = 5 * 60 * 1000;
const drawCache = new Map<
  string,
  { expiresAt: number; draws: LotteryDraw[] }
>();
const inFlightDrawRequests = new Map<string, Promise<LotteryDraw[]>>();

class UpstreamDataError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function requestUpstreamOnce(url: URL): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const request = httpsGet(
      url,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0",
        },
      },
      (response) => {
        let body = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          body += chunk;
        });
        response.on("end", () => {
          resolve({ status: response.statusCode ?? 502, body });
        });
        response.on("error", reject);
      },
    );

    const timeout = setTimeout(() => {
      const error = new Error("Hong Kong history request timed out.");
      error.name = "TimeoutError";
      request.destroy(error);
    }, 10_000);
    request.on("close", () => clearTimeout(timeout));
    request.on("error", reject);
  });
}

async function requestUpstream(
  url: URL,
): Promise<{ status: number; body: string }> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await requestUpstreamOnce(url);
    } catch (error) {
      if (!isRecord(error) || error.code !== "ECONNRESET" || attempt === 2) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }

  throw new Error("Hong Kong history request failed after retries.");
}

function errorResponse(message: string, status: number) {
  return Response.json(
    { error: message },
    { status, headers: noCacheHeaders },
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function loadDraws(url: URL, year: number): Promise<LotteryDraw[]> {
  let upstreamResponse: { status: number; body: string };
  try {
    upstreamResponse = await requestUpstream(url);
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    const cause =
      error instanceof Error && isRecord(error.cause) ? error.cause : undefined;
    console.error("Hong Kong history API request failed.", {
      name: error instanceof Error ? error.name : "UnknownError",
      code:
        cause && typeof cause.code === "string"
          ? cause.code
          : isRecord(error) && typeof error.code === "string"
            ? error.code
            : undefined,
      message: error instanceof Error ? error.message : "Unknown error",
    });
    throw new UpstreamDataError(
      timedOut
        ? "香港数据源响应超时，请稍后重试。"
        : "暂时无法连接香港数据源。",
      timedOut ? 504 : 502,
    );
  }

  if (upstreamResponse.status < 200 || upstreamResponse.status >= 300) {
    throw new UpstreamDataError(
      `香港数据源返回 HTTP ${upstreamResponse.status}。`,
      502,
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(upstreamResponse.body) as unknown;
  } catch {
    throw new UpstreamDataError(
      "香港数据源返回了无法读取的数据格式。",
      502,
    );
  }

  const draws = parseHongKongHistory(payload, year);
  if (!draws) {
    throw new UpstreamDataError(
      "香港数据源的数据格式与预期不符。",
      502,
    );
  }

  return draws;
}

async function getCachedDraws(
  cacheKey: string,
  url: URL,
  year: number,
): Promise<LotteryDraw[]> {
  const now = Date.now();
  for (const [key, entry] of drawCache) {
    if (entry.expiresAt <= now) {
      drawCache.delete(key);
    }
  }

  const cached = drawCache.get(cacheKey);
  if (cached) {
    return cached.draws;
  }

  const existingRequest = inFlightDrawRequests.get(cacheKey);
  if (existingRequest) {
    return existingRequest;
  }

  const request = loadDraws(url, year);
  inFlightDrawRequests.set(cacheKey, request);
  try {
    const draws = await request;
    drawCache.set(cacheKey, {
      expiresAt: Date.now() + cacheDurationMs,
      draws,
    });
    while (drawCache.size > 20) {
      const oldestKey = drawCache.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      drawCache.delete(oldestKey);
    }
    return draws;
  } finally {
    if (inFlightDrawRequests.get(cacheKey) === request) {
      inFlightDrawRequests.delete(cacheKey);
    }
  }
}

function parseHongKongHistory(payload: unknown, year: number): LotteryDraw[] | null {
  if (
    !isRecord(payload) ||
    payload.errorCode !== 0 ||
    !isRecord(payload.result) ||
    payload.result.businessCode !== 0 ||
    !isRecord(payload.result.data) ||
    !Array.isArray(payload.result.data.bodyList)
  ) {
    return null;
  }

  const draws: LotteryDraw[] = [];

  for (const record of payload.result.data.bodyList) {
    if (!isRecord(record)) {
      return null;
    }

    const rawIssue = record.issue;
    const issue =
      typeof rawIssue === "string" || typeof rawIssue === "number"
        ? String(rawIssue)
        : "";
    const drawDate = record.preDrawDate;
    const drawAt = record.preDrawTime;
    const rawNumbers =
      typeof record.preDrawCode === "string"
        ? record.preDrawCode.split(",").map((number) => Number(number.trim()))
        : [];
    const rawZodiacs = record.czAndFe;

    if (
      !/^\d{1,4}$/.test(issue) ||
      typeof drawDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(drawDate) ||
      !drawDate.startsWith(`${year}-`) ||
      typeof drawAt !== "string" ||
      !drawAt.startsWith(drawDate) ||
      rawNumbers.length !== 7 ||
      rawNumbers.some(
        (number) =>
          !Number.isInteger(number) || number < 1 || number > 49,
      ) ||
      !Array.isArray(rawZodiacs) ||
      rawZodiacs.length !== 7 ||
      rawZodiacs.some(
        (code) => !Number.isInteger(code) || Number(code) < 1 || Number(code) > 12,
      )
    ) {
      return null;
    }

    const zodiacs: string[] = [];
    for (const code of rawZodiacs) {
      const zodiac = ZODIAC_NAMES[Number(code) - 1];
      if (!zodiac) {
        return null;
      }
      zodiacs.push(zodiac);
    }

    draws.push({
      issue: `${year}${issue.padStart(3, "0")}`,
      drawAt,
      drawDate,
      numbers: rawNumbers,
      waves: rawNumbers.map(getNumberWave),
      zodiacs,
    });
  }

  return draws;
}

export async function GET(request: Request) {
  const requestedYear = new URL(request.url).searchParams.get("year");
  const refresh = new URL(request.url).searchParams.get("refresh") ?? "0";
  if (
    requestedYear === null ||
    !/^\d{4}$/.test(requestedYear) ||
    Number(requestedYear) < 2000 ||
    Number(requestedYear) > new Date().getFullYear()
  ) {
    return errorResponse("年份无效，请选择当前年份或更早的年份。", 400);
  }
  if (!/^\d{1,12}$/.test(refresh)) {
    return errorResponse("刷新标记无效。", 400);
  }

  const apiKey = process.env.HONGKONG_HISTORY_API_KEY;
  if (!apiKey) {
    return errorResponse("香港历史数据 API 密钥未配置。", 503);
  }

  const year = Number(requestedYear);
  const upstreamUrl = new URL(
    "https://api.csjid.com/smallSix/findSmallSixHistory.do",
  );
  upstreamUrl.searchParams.set("lotCode", "10048");
  upstreamUrl.searchParams.set("date", `${year}-12-31`);
  upstreamUrl.searchParams.set("apiKey", apiKey);

  try {
    const draws = await getCachedDraws(
      `${year}:${refresh}`,
      upstreamUrl,
      year,
    );
    return Response.json(
      { data: draws, source: "hong_kong", year },
      { headers: noCacheHeaders },
    );
  } catch (error) {
    if (error instanceof UpstreamDataError) {
      return errorResponse(error.message, error.status);
    }
    throw error;
  }
}
