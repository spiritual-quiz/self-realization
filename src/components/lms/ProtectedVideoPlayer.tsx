"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Lock,
  Loader2,
} from "lucide-react";

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
    _ytApiCallbacks?: Array<() => void>;
  }
}

interface ProtectedVideoPlayerProps {
  courseId: string;
  sessionIndex: number;
  sessionTitle: string;
  studentEmail: string;
  isAdminPreview?: boolean;
  fallbackRef?: string;
}

function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default function ProtectedVideoPlayer({
  courseId,
  sessionIndex,
  sessionTitle,
  studentEmail,
  isAdminPreview = false,
  fallbackRef = "",
}: ProtectedVideoPlayerProps) {
  const outerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const playerInstanceRef = useRef<any>(null);

  const [loadingVideo, setLoadingVideo] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // 1. Fetch authorized video ID securely from backend API
  useEffect(() => {
    let active = true;
    setLoadingVideo(true);
    setErrorMsg(null);
    setIsPlaying(false);
    setIsEnded(false);
    setIsReady(false);
    setCurrentTime(0);
    setDuration(0);

    async function loadAuthorizedVideo() {
      try {
        const res = await fetch("/api/lms/video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "playback",
            courseId,
            sessionIndex,
            email: studentEmail,
            isAdminPreview,
            fallbackRef,
          }),
        });

        const data = await res.json();
        if (!active) return;

        if (!res.ok || !data?.success) {
          setErrorMsg(data?.error || "Unable to authorize video playback.");
          setLoadingVideo(false);
          return;
        }

        if (data.videoId) {
          setCustomUrl(null);
          setVideoId(data.videoId);
        } else if (data.customUrl) {
          setVideoId(null);
          setCustomUrl(data.customUrl);
          setIsReady(true);
        } else {
          setErrorMsg("No video source configured for this session.");
        }
      } catch (e: any) {
        if (active) setErrorMsg("Network error loading protected video.");
      } finally {
        if (active) setLoadingVideo(false);
      }
    }

    loadAuthorizedVideo();
    return () => {
      active = false;
    };
  }, [courseId, sessionIndex, studentEmail, isAdminPreview, fallbackRef]);

  // 2. Initialize YouTube IFrame Player API with controls=0 & no Share/Copy UI
  useEffect(() => {
    if (!videoId || !playerMountRef.current) return;

    let destroyed = false;

    const mountPlayer = () => {
      if (destroyed || !playerMountRef.current || !window.YT?.Player) return;

      try {
        if (playerInstanceRef.current?.destroy) {
          playerInstanceRef.current.destroy();
          playerInstanceRef.current = null;
        }
      } catch (e) {}

      // Fresh mount target div inside playerMountRef so YT.Player replaces cleanly
      playerMountRef.current.innerHTML = "";
      const targetDiv = document.createElement("div");
      targetDiv.style.width = "100%";
      targetDiv.style.height = "100%";
      playerMountRef.current.appendChild(targetDiv);

      playerInstanceRef.current = new window.YT.Player(targetDiv, {
        host: "https://www.youtube-nocookie.com",
        videoId,
        width: "100%",
        height: "100%",
        playerVars: {
          controls: 0,
          disablekb: 1,
          modestbranding: 1,
          rel: 0,
          iv_load_policy: 3,
          fs: 0,
          playsinline: 1,
          origin: typeof window !== "undefined" ? window.location.origin : undefined,
        },
        events: {
          onReady: (ev: any) => {
            if (destroyed) return;
            setIsReady(true);
            const dur = ev.target?.getDuration?.() || 0;
            if (dur > 0) setDuration(dur);
          },
          onStateChange: (ev: any) => {
            if (destroyed || !window.YT?.PlayerState) return;
            const state = ev.data;
            if (state === window.YT.PlayerState.PLAYING) {
              setIsPlaying(true);
              setIsEnded(false);
              const dur = ev.target?.getDuration?.() || 0;
              if (dur > 0) setDuration(dur);
            } else if (state === window.YT.PlayerState.PAUSED) {
              setIsPlaying(false);
            } else if (state === window.YT.PlayerState.ENDED) {
              setIsPlaying(false);
              setIsEnded(true);
            }
          },
        },
      });
    };

    if (window.YT && window.YT.Player) {
      mountPlayer();
    } else {
      window._ytApiCallbacks = window._ytApiCallbacks || [];
      window._ytApiCallbacks.push(mountPlayer);

      if (!document.getElementById("yt-iframe-api-script")) {
        const prevReady = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          if (prevReady) prevReady();
          const cbs = window._ytApiCallbacks || [];
          window._ytApiCallbacks = [];
          cbs.forEach((cb) => cb());
        };
        const tag = document.createElement("script");
        tag.id = "yt-iframe-api-script";
        tag.src = "https://www.youtube.com/iframe_api";
        tag.async = true;
        document.body.appendChild(tag);
      }
    }

    return () => {
      destroyed = true;
      try {
        if (playerInstanceRef.current?.destroy) {
          playerInstanceRef.current.destroy();
          playerInstanceRef.current = null;
        }
      } catch (e) {}
    };
  }, [videoId]);

  // 3. Poll progress time smoothly while playing
  useEffect(() => {
    if (!isPlaying || !playerInstanceRef.current) return;
    const interval = setInterval(() => {
      try {
        const cur = playerInstanceRef.current?.getCurrentTime?.() || 0;
        const dur = playerInstanceRef.current?.getDuration?.() || 0;
        setCurrentTime(cur);
        if (dur > 0) setDuration(dur);
      } catch (e) {}
    }, 400);
    return () => clearInterval(interval);
  }, [isPlaying]);

  // Listen to fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const togglePlay = () => {
    const player = playerInstanceRef.current;
    if (!player || !isReady) return;
    try {
      if (isPlaying) {
        player.pauseVideo();
      } else {
        setIsEnded(false);
        player.playVideo();
      }
    } catch (e) {}
  };

  const skipSeconds = (delta: number) => {
    const player = playerInstanceRef.current;
    if (!player || !isReady) return;
    try {
      const cur = player.getCurrentTime?.() || currentTime;
      const dur = player.getDuration?.() || duration;
      const next = Math.max(0, Math.min(dur || cur + delta, cur + delta));
      player.seekTo(next, true);
      setCurrentTime(next);
    } catch (e) {}
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const target = Number(e.target.value);
    setCurrentTime(target);
    try {
      playerInstanceRef.current?.seekTo?.(target, true);
    } catch (e) {}
  };

  const toggleMute = () => {
    const player = playerInstanceRef.current;
    if (!player || !isReady) return;
    try {
      if (isMuted) {
        player.unMute();
        setIsMuted(false);
      } else {
        player.mute();
        setIsMuted(true);
      }
    } catch (e) {}
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setVolume(val);
    try {
      playerInstanceRef.current?.setVolume?.(val);
      if (val === 0) {
        playerInstanceRef.current?.mute?.();
        setIsMuted(true);
      } else if (isMuted) {
        playerInstanceRef.current?.unMute?.();
        setIsMuted(false);
      }
    } catch (e) {}
  };

  const cyclePlaybackRate = () => {
    const rates = [1, 1.25, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    try {
      playerInstanceRef.current?.setPlaybackRate?.(next);
    } catch (e) {}
  };

  const toggleFullscreen = async () => {
    if (!outerContainerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await outerContainerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (e) {}
  };

  return (
    <div
      ref={outerContainerRef}
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      className="bg-black rounded-3xl overflow-hidden shadow-xl border-2 sm:border-4 border-amber-400/80 relative select-none flex flex-col"
    >
      {/* Video Frame + Protective Shield */}
      <div className="relative aspect-video w-full bg-black overflow-hidden">
        {loadingVideo ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-amber-200 bg-slate-950">
            <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
            <span className="text-xs font-bold tracking-wide">Loading Protected Video Classroom...</span>
          </div>
        ) : errorMsg ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-rose-200 bg-slate-950 p-6 text-center">
            <Lock className="w-8 h-8 text-rose-400" />
            <p className="text-sm font-bold">{errorMsg}</p>
          </div>
        ) : customUrl ? (
          <video
            src={customUrl}
            controlsList="nodownload"
            disablePictureInPicture
            onContextMenu={(e) => e.preventDefault()}
            controls
            className="w-full h-full object-contain"
          />
        ) : (
          <>
            {/* Embedded YouTube Player Mount (pointer-events-none so YouTube links/menus cannot be hovered or clicked) */}
            <div
              ref={playerMountRef}
              className="w-full h-full pointer-events-none"
            />

            {/* Full Transparent Protective Shield Overlay: Blocks right-click, copy link, Watch on YouTube, Share UI */}
            <div
              onClick={togglePlay}
              onDoubleClick={toggleFullscreen}
              onContextMenu={(e) => e.preventDefault()}
              className="absolute inset-0 z-20 cursor-pointer"
              title={isPlaying ? "Click to Pause" : "Click to Play"}
            />

            {/* Subtle Classroom Watermark */}
            <div className="absolute top-3 right-3 z-30 pointer-events-none px-2.5 py-1 rounded-full bg-black/55 border border-amber-400/30 text-[10px] font-bold text-amber-200/80 flex items-center gap-1 backdrop-blur-xs">
              <Lock className="w-3 h-3 text-amber-400" />
              <span className="max-w-[160px] truncate">{studentEmail || "Protected LMS"}</span>
            </div>

            {/* Paused / Initial / Ended Clean Cover Overlay (Hides YouTube pause title/recommendations) */}
            {!isPlaying && (
              <div
                onClick={togglePlay}
                onContextMenu={(e) => e.preventDefault()}
                className="absolute inset-0 z-30 bg-gradient-to-t from-black/85 via-black/45 to-black/70 flex flex-col items-center justify-center gap-3 p-4 cursor-pointer transition-opacity"
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlay();
                  }}
                  disabled={!isReady}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white shadow-[0_0_30px_rgba(245,158,11,0.55)] flex items-center justify-center transition-transform hover:scale-105 cursor-pointer disabled:opacity-50"
                >
                  {!isReady ? (
                    <Loader2 className="w-7 h-7 animate-spin" />
                  ) : isEnded ? (
                    <RotateCcw className="w-8 h-8" />
                  ) : (
                    <Play className="w-8 h-8 ml-1 fill-current" />
                  )}
                </button>
                <div className="text-center max-w-md px-3">
                  <p className="text-xs sm:text-sm font-black text-white drop-shadow line-clamp-1">
                    {sessionTitle}
                  </p>
                  <p className="text-[11px] text-amber-200/90 mt-0.5 font-semibold">
                    {isEnded
                      ? "Session Ended • Click to Replay"
                      : isReady
                      ? "Click to Play Session Video"
                      : "Preparing Player..."}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Custom Website Control Bar (No YouTube links, Share, or Copy URL options) */}
      {!customUrl && !loadingVideo && !errorMsg && (
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="bg-stone-950 border-t border-amber-500/30 px-3 sm:px-4 py-2.5 flex flex-col gap-2 text-white z-40"
        >
          {/* Timeline Scrubber */}
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-mono text-amber-200 shrink-0 w-10 text-right">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.5}
              value={Math.min(currentTime, duration || 100)}
              onChange={handleSeek}
              disabled={!isReady}
              className="w-full accent-amber-500 h-1.5 bg-stone-700 rounded-lg cursor-pointer"
            />
            <span className="text-[11px] font-mono text-stone-400 shrink-0 w-10">
              {formatTime(duration)}
            </span>
          </div>

          {/* Control Buttons */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={togglePlay}
                disabled={!isReady}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-black flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                <span>{isPlaying ? "Pause" : "Play"}</span>
              </button>

              <button
                type="button"
                onClick={() => skipSeconds(-10)}
                disabled={!isReady}
                className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-bold flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
                title="Rewind 10s"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">10s</span>
              </button>

              <button
                type="button"
                onClick={() => skipSeconds(10)}
                disabled={!isReady}
                className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-bold flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
                title="Forward 10s"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">10s</span>
              </button>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* Volume */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer"
                  title={isMuted ? "Unmute" : "Mute"}
                >
                  {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="hidden sm:block w-16 accent-amber-500 h-1 bg-stone-700 rounded-lg cursor-pointer"
                />
              </div>

              {/* Speed */}
              <button
                type="button"
                onClick={cyclePlaybackRate}
                disabled={!isReady}
                className="px-2 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-amber-300 text-[11px] font-black cursor-pointer"
                title="Playback Speed"
              >
                {playbackRate}x
              </button>

              {/* Fullscreen */}
              <button
                type="button"
                onClick={toggleFullscreen}
                className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 cursor-pointer"
                title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              >
                {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
