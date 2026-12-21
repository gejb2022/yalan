"use client";

import { RefreshCw, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

const streamUrl = "https://live-macaujc.com/live/livestream/new.flv";
const liveStartSeconds = 21 * 60 * 60 + 33 * 60;

type PlaybackStatus =
  | "waiting"
  | "connecting"
  | "playing"
  | "unavailable"
  | "unsupported";

function getBeijingTimeParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Shanghai",
  }).formatToParts(date);

  const getPart = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? "0");

  return {
    hour: getPart("hour"),
    minute: getPart("minute"),
    second: getPart("second"),
  };
}

function getSecondsUntilLiveStart(date = new Date()) {
  const { hour, minute, second } = getBeijingTimeParts(date);
  const currentSeconds = hour * 60 * 60 + minute * 60 + second;

  if (currentSeconds <= liveStartSeconds) {
    return liveStartSeconds - currentSeconds;
  }

  return 0;
}

function formatClock(date = new Date()) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Shanghai",
  }).format(date);
}

function formatCountdown(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  return [hours, minutes, remainingSeconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

export function LiveStreamPlayer() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [secondsUntilStart, setSecondsUntilStart] = useState(
    getSecondsUntilLiveStart,
  );
  const [startReached, setStartReached] = useState(
    () => getSecondsUntilLiveStart() === 0,
  );
  const [clock, setClock] = useState(formatClock);
  const [muted, setMuted] = useState(true);
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>(() =>
    getSecondsUntilLiveStart() === 0 ? "connecting" : "waiting",
  );
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const updateTime = () => {
      const seconds = getSecondsUntilLiveStart();
      setSecondsUntilStart(seconds);
      setClock(formatClock());
      setStartReached(seconds === 0);
    };

    updateTime();
    const intervalId = window.setInterval(updateTime, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    if (!startReached) {
      return;
    }

    const video = videoRef.current;
    if (!video) {
      return;
    }

    let active = true;
    let player: import("mpegts.js").default.Player | null = null;
    const connectionTimeout = window.setTimeout(() => {
      if (active) {
        setPlaybackStatus((status) =>
          status === "connecting" ? "unavailable" : status,
        );
      }
    }, 18000);

    const connect = async () => {
      setPlaybackStatus("connecting");
      const mpegts = (await import("mpegts.js")).default;
      if (!active) {
        return;
      }

      if (!mpegts.isSupported()) {
        setPlaybackStatus("unsupported");
        return;
      }

      player = mpegts.createPlayer(
        { type: "flv", isLive: true, url: streamUrl },
        { enableWorker: true, lazyLoad: false },
      );
      player.on(mpegts.Events.MEDIA_INFO, () => {
        if (active) {
          setPlaybackStatus("playing");
        }
      });
      player.on(mpegts.Events.ERROR, () => {
        if (active) {
          setPlaybackStatus("unavailable");
        }
      });
      player.attachMediaElement(video);
      player.load();
      try {
        await player.play();
      } catch {
        if (active) {
          setPlaybackStatus("unavailable");
        }
      }
    };

    void connect().catch(() => {
      if (active) {
        setPlaybackStatus("unavailable");
      }
    });

    return () => {
      active = false;
      window.clearTimeout(connectionTimeout);
      player?.pause();
      player?.unload();
      player?.detachMediaElement();
      player?.destroy();
    };
  }, [retryToken, startReached]);

  const overlayMessage =
    playbackStatus === "waiting"
      ? "澳门直播每天 21:33（北京时间）开播"
      : playbackStatus === "connecting"
        ? "正在连接直播信号…"
        : playbackStatus === "unsupported"
          ? "当前浏览器不支持直播播放"
          : playbackStatus === "unavailable"
            ? "直播信号暂不可用，请稍后刷新"
            : "";

  return (
    <section aria-label="澳门开奖直播" className="live-stream-card">
      <div className="live-stream-frame">
        <video
          aria-label="澳门六合彩直播画面"
          autoPlay
          className="live-stream-video"
          muted={muted}
          playsInline
          preload="none"
          ref={videoRef}
        />
        {playbackStatus !== "playing" && (
          <div aria-live="polite" className="live-stream-overlay">
            <p>{overlayMessage}</p>
            {!startReached && (
              <strong>{formatCountdown(secondsUntilStart)}</strong>
            )}
            <button
              onClick={() => setRetryToken((value) => value + 1)}
              type="button"
            >
              <RefreshCw size={17} />
              点击刷新
            </button>
          </div>
        )}
        <div className="live-stream-controls">
          <time>{clock}</time>
          <button
            aria-label={muted ? "打开声音" : "关闭声音"}
            onClick={() => setMuted((value) => !value)}
            type="button"
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            {muted ? "打开声音" : "关闭声音"}
          </button>
        </div>
      </div>
    </section>
  );
}
