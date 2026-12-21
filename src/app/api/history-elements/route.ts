type HistoryElementRecord = {
  drawDate: string;
  numbers: number[];
  elements: string[];
};

const noCacheHeaders = { "Cache-Control": "no-store" };
const validElements = new Set(["金", "木", "水", "火", "土"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function errorResponse(message: string, status: number) {
  return Response.json(
    { error: message },
    { status, headers: noCacheHeaders },
  );
}

function parseHistoryElements(payload: unknown): HistoryElementRecord[] | null {
  if (!isRecord(payload) || payload.code !== 1 || !Array.isArray(payload.data)) {
    return null;
  }

  const records: HistoryElementRecord[] = [];
  for (const value of payload.data) {
    if (!isRecord(value) || typeof value.date !== "string") {
      return null;
    }

    const numbers =
      typeof value.num === "string"
        ? value.num.split(",").map(Number)
        : [];
    const elements =
      typeof value.wuxing === "string"
        ? value.wuxing.split(",").map((element) => element.trim())
        : [];

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value.date) ||
      numbers.length !== 7 ||
      numbers.some((number) => !Number.isInteger(number) || number < 1 || number > 49) ||
      elements.length !== 7 ||
      elements.some((element) => !validElements.has(element))
    ) {
      return null;
    }

    records.push({
      drawDate: value.date,
      numbers,
      elements,
    });
  }

  return records;
}

export async function GET(request: Request) {
  const requestedYear = new URL(request.url).searchParams.get("year");
  if (
    requestedYear === null ||
    !/^\d{4}$/.test(requestedYear) ||
    Number(requestedYear) > new Date().getFullYear() ||
    Number(requestedYear) < 2000
  ) {
    return errorResponse("年份无效，请选择当前年份或更早的年份。", 400);
  }

  const upstreamUrl = new URL("https://103.141.0.126:2096/api/p/kjdata");
  upstreamUrl.searchParams.set("n", "366");
  upstreamUrl.searchParams.set("g", "am");
  upstreamUrl.searchParams.set("y", requestedYear);

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(upstreamUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return errorResponse(
      timedOut ? "五行资料源响应超时，请稍后重试。" : "暂时无法连接五行资料源。",
      timedOut ? 504 : 502,
    );
  }

  if (!upstreamResponse.ok) {
    return errorResponse(
      `五行资料源返回 HTTP ${upstreamResponse.status}。`,
      502,
    );
  }

  let payload: unknown;
  try {
    payload = await upstreamResponse.json();
  } catch {
    return errorResponse("五行资料源返回了无法读取的数据格式。", 502);
  }

  const records = parseHistoryElements(payload);
  if (!records) {
    return errorResponse("五行资料源的数据格式与预期不符。", 502);
  }

  return Response.json(records, { headers: noCacheHeaders });
}
