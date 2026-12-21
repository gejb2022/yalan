import { get as httpsGet } from "node:https";
import { ZODIAC_NAMES } from "@/lib/lottery";
import type { LotteryDraw } from "@/types/lottery";

const noCacheHeaders = { "Cache-Control": "no-store" };
const apiEndpoint =
  "https://api.csjid.com/smallSix/findSmallSixInfo.do";
const waveByCode = {
  1: "red",
  2: "green",
  3: "blue",
} as const;
const elementByCode = {
  1: "金",
  2: "木",
  3: "水",
  4: "火",
  5: "土",
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorResponse(message: string, status: number) {
  return Response.json(
    { error: message },
    { status, headers: noCacheHeaders },
  );
}

function requestUpstream(url: URL): Promise<{ status: number; body: string }> {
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
      const error = new Error("Hong Kong current-info request timed out.");
      error.name = "TimeoutError";
      request.destroy(error);
    }, 10_000);
    request.on("close", () => clearTimeout(timeout));
    request.on("error", reject);
  });
}

function parseHongKongInfo(payload: unknown): {
  draw: LotteryDraw;
  elements: string[];
  nextIssue: string;
  nextDrawAt: string;
} | null {
  if (
    !isRecord(payload) ||
    payload.errorCode !== 0 ||
    !isRecord(payload.result) ||
    payload.result.businessCode !== 0 ||
    !isRecord(payload.result.data)
  ) {
    return null;
  }

  const data = payload.result.data;
  const issue =
    typeof data.preDrawIssue === "string" ||
    typeof data.preDrawIssue === "number"
      ? String(data.preDrawIssue)
      : "";
  const drawDate = data.preDrawDateOnly;
  const drawAt = data.preDrawTime;
  const numbers =
    typeof data.preDrawCode === "string"
      ? data.preDrawCode.split(",").map((number) => Number(number.trim()))
      : [];
  const rawWaves = data.color;
  const rawZodiacs = data.czAndFe;
  const rawElements = data.fiveElements;
  const nextIssue =
    typeof data.drawIssue === "string" || typeof data.drawIssue === "number"
      ? String(data.drawIssue)
      : "";
  const nextDrawAt = data.drawTime;

  if (
    !/^\d{8,14}$/.test(issue) ||
    typeof drawDate !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(drawDate) ||
    typeof drawAt !== "string" ||
    !drawAt.startsWith(drawDate) ||
    numbers.length !== 7 ||
    numbers.some(
      (number) => !Number.isInteger(number) || number < 1 || number > 49,
    ) ||
    !Array.isArray(rawWaves) ||
    rawWaves.length !== 7 ||
    rawWaves.some(
      (wave) =>
        !Number.isInteger(wave) ||
        !(Number(wave) in waveByCode),
    ) ||
    !Array.isArray(rawZodiacs) ||
    rawZodiacs.length !== 7 ||
    rawZodiacs.some(
      (zodiac) =>
        !Number.isInteger(zodiac) ||
        Number(zodiac) < 1 ||
        Number(zodiac) > ZODIAC_NAMES.length,
    ) ||
    !Array.isArray(rawElements) ||
    rawElements.length !== 7 ||
    rawElements.some(
      (element) =>
        !Number.isInteger(element) ||
        !(Number(element) in elementByCode),
    ) ||
    !/^\d{8,14}$/.test(nextIssue) ||
    typeof nextDrawAt !== "string" ||
    !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(nextDrawAt)
  ) {
    return null;
  }

  const zodiacs = rawZodiacs.map((code) => ZODIAC_NAMES[Number(code) - 1]);
  if (zodiacs.some((zodiac) => !zodiac)) {
    return null;
  }

  const draw: LotteryDraw = {
    issue,
    drawAt,
    drawDate,
    numbers,
    waves: rawWaves.map(
      (wave) => waveByCode[Number(wave) as keyof typeof waveByCode],
    ),
    zodiacs,
  };

  const elements = rawElements.map(
    (element) => elementByCode[Number(element) as keyof typeof elementByCode],
  );
  return { draw, elements, nextIssue, nextDrawAt };
}

export async function GET() {
  const apiKey = process.env.HONGKONG_HISTORY_API_KEY;
  if (!apiKey) {
    return errorResponse("香港数据 API 密钥未配置。", 503);
  }

  const upstreamUrl = new URL(apiEndpoint);
  upstreamUrl.searchParams.set("lotCode", "10048");
  upstreamUrl.searchParams.set("apiKey", apiKey);

  let upstreamResponse: { status: number; body: string };
  try {
    upstreamResponse = await requestUpstream(upstreamUrl);
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    console.error("Hong Kong current-info API request failed.", {
      name: error instanceof Error ? error.name : "UnknownError",
      code:
        isRecord(error) && typeof error.code === "string"
          ? error.code
          : undefined,
      message: error instanceof Error ? error.message : "Unknown error",
    });
    return errorResponse(
      timedOut ? "香港开奖数据请求超时，请稍后重试。" : "暂时无法连接香港数据源。",
      timedOut ? 504 : 502,
    );
  }

  if (
    upstreamResponse.status < 200 ||
    upstreamResponse.status >= 300
  ) {
    return errorResponse(
      `香港数据源返回 HTTP ${upstreamResponse.status}。`,
      502,
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(upstreamResponse.body) as unknown;
  } catch {
    return errorResponse("香港数据源返回了无法读取的数据格式。", 502);
  }

  const result = parseHongKongInfo(payload);
  if (!result) {
    return errorResponse("香港数据源的数据格式与预期不符。", 502);
  }

  return Response.json(result, { headers: noCacheHeaders });
}
