import { parseLotteryPayload } from "@/lib/lottery";

const noCacheHeaders = { "Cache-Control": "no-store" };

function errorResponse(message: string, status: number) {
  return Response.json(
    { error: message },
    { status, headers: noCacheHeaders },
  );
}

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const requestedYear = searchParams.get("year");
  const requestedIssue = searchParams.get("expect");
  let upstreamUrl = "https://macaumarksix.com/api/live2";

  if (requestedYear !== null && requestedIssue !== null) {
    return errorResponse("年份和期号查询不能同时使用。", 400);
  }

  if (requestedYear !== null) {
    const year = Number(requestedYear);
    if (
      !/^\d{4}$/.test(requestedYear) ||
      !Number.isInteger(year) ||
      year < 2000 ||
      year > new Date().getFullYear()
    ) {
      return errorResponse("年份无效，请选择当前年份或更早的年份。", 400);
    }

    upstreamUrl = `https://history.macaumarksix.com/history/macaujc2/y/${year}`;
  } else if (requestedIssue !== null) {
    if (!/^\d{1,12}$/.test(requestedIssue)) {
      return errorResponse("期号无效，请输入数字期号。", 400);
    }

    upstreamUrl = `https://history.macaumarksix.com/history/macaujc2/expect/${requestedIssue}`;
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(upstreamUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return errorResponse(
      timedOut ? "数据源响应超时，请稍后重试。" : "暂时无法连接公开数据源。",
      timedOut ? 504 : 502,
    );
  }

  if (!upstreamResponse.ok) {
    return errorResponse(
      `公开数据源返回 HTTP ${upstreamResponse.status}。`,
      502,
    );
  }

  let payload: unknown;
  try {
    payload = await upstreamResponse.json();
  } catch {
    return errorResponse("公开数据源返回了无法读取的数据格式。", 502);
  }

  const draws = parseLotteryPayload(payload);
  if (!draws) {
    return errorResponse("公开数据源的数据格式与预期不符。", 502);
  }
  const filteredDraws =
    requestedYear !== null
      ? draws.filter((draw) => draw.issue.startsWith(requestedYear))
      : requestedIssue !== null
        ? draws.filter((draw) => draw.issue === requestedIssue)
        : draws;

  return Response.json(
    {
      data: filteredDraws,
      source:
        requestedYear !== null
          ? "year_archive"
          : requestedIssue !== null
            ? "issue_archive"
            : "latest",
      year: requestedYear,
      expect: requestedIssue,
    },
    { headers: noCacheHeaders },
  );
}
