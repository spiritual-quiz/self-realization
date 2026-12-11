"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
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
  Hand,
  CheckCircle2,
  EyeOff,
} from "lucide-react";

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
    _ytApiCallbacks?: Array<() => void>;
  }
}

export interface WatchProgressPayload {
  currentTime: number;
  duration: number;
  maxWatchedTime: number;
  watchedPercent: number;
  completed: boolean;
}

interface ProtectedVideoPlayerProps {
  courseId: string;
  sessionIndex: number;
  sessionTitle: string;
  studentEmail: string;
  isAdminPreview?: boolean;
  allowSkipAhead?: boolean;
  fallbackRef?: string;
  initialMaxWatchedTime?: number;
  initiallyVideoCompleted?: boolean;
  onWatchProgress?: (data: WatchProgressPayload) => void;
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
  allowSkipAhead = false,
  fallbackRef = "",
  initialMaxWatchedTime = 0,
  initiallyVideoCompleted = false,
  onWatchProgress,
}: ProtectedVideoPlayerProps) {
  const outerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerMountRef = useRef<HTMLDivElement | null>(null);
  const playerInstanceRef = useRef<any>(null);

  const maxWatchedRef = useRef<number>(initialMaxWatchedTime);
  const videoCompletedRef = useRef<boolean>(initiallyVideoCompleted);
  const durationRef = useRef<number>(0);
  const lastReportAtRef = useRef<number>(0);
  const activeSecSinceCheckRef = useRef<number>(0);
  const didAutoResumeRef = useRef<boolean>(false);
  const subtitlesEnabledRef = useRef<boolean>(false);
  const savedSubtitleTrackRef = useRef<any>(null);
  const transitionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapBadgeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onWatchProgressRef = useRef(onWatchProgress);
  onWatchProgressRef.current = onWatchProgress;

  const [loadingVideo, setLoadingVideo] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [customUrl, setCustomUrl] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isSeekingOrTransitioning, setIsSeekingOrTransitioning] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [tapRevealBadge, setTapRevealBadge] = useState(false);
  const [isEnded, setIsEnded] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [maxWatchedTime, setMaxWatchedTime] = useState(initialMaxWatchedTime);
  const [videoCompleted, setVideoCompleted] = useState(initiallyVideoCompleted);

  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Attendance & Anti-Skip Notices
  const [skipNotice, setSkipNotice] = useState<string | null>(null);
  const [autoPauseNotice, setAutoPauseNotice] = useState<string | null>(null);
  const [attendancePromptOpen, setAttendancePromptOpen] = useState(false);
  const [attendanceCountdown, setAttendanceCountdown] = useState(30);

  const emitProgress = useCallback(
    (cur: number, dur: number, forceCompleted?: boolean) => {
      const effectiveDur = dur || durationRef.current || 0;
      const effectiveMax = Math.max(maxWatchedRef.current, cur);
      maxWatchedRef.current = effectiveMax;
      setMaxWatchedTime(effectiveMax);

      const pct =
        effectiveDur > 0 ? Math.min(100, Math.round((effectiveMax / effectiveDur) * 100)) : 0;
      const isNowDone = Boolean(
        forceCompleted || videoCompletedRef.current || (effectiveDur > 0 && pct >= 95)
      );

      if (isNowDone && !videoCompletedRef.current) {
        videoCompletedRef.current = true;
        setVideoCompleted(true);
      }

      onWatchProgressRef.current?.({
        currentTime: cur,
        duration: effectiveDur,
        maxWatchedTime: effectiveMax,
        watchedPercent: isNowDone ? 100 : pct,
        completed: isNowDone,
      });
    },
    []
  );

  const applySubtitleSelection = useCallback((player: any, enable: boolean): boolean => {
    if (!player) return false;
    try {
      if (!enable) {
        try {
          const curTrack = player.getOption?.("captions", "track");
          if (curTrack && curTrack.languageCode) {
            savedSubtitleTrackRef.current = { languageCode: curTrack.languageCode };
          }
        } catch (e) {}
        player.setOption?.("captions", "track", {});
        player.setOption?.("cc", "track", {});
        return true;
      }

      player.loadModule?.("captions");
      const tracks = player.getOption?.("captions", "tracklist");
      if (Array.isArray(tracks) && tracks.length > 0) {
        const preferred =
          (savedSubtitleTrackRef.current?.languageCode &&
            tracks.find((t: any) => t.languageCode === savedSubtitleTrackRef.current.languageCode)) ||
          tracks.find((t: any) => t.languageCode === "en" || t.languageCode?.startsWith?.("en")) ||
          tracks[0];
        if (preferred?.languageCode) {
          const trackPayload = { languageCode: preferred.languageCode };
          savedSubtitleTrackRef.current = trackPayload;
          player.setOption?.("captions", "track", trackPayload);
          return true;
        }
      } else if (savedSubtitleTrackRef.current?.languageCode) {
        player.setOption?.("captions", "track", savedSubtitleTrackRef.current);
        return true;
      }
    } catch (e) {}
    return false;
  }, []);

  const triggerTransitionShield = useCallback((maxMs = 950) => {
    setIsSeekingOrTransitioning(true);
    if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
    transitionTimerRef.current = setTimeout(() => {
      setIsSeekingOrTransitioning(false);
    }, maxMs);
  }, []);

  const revealProgressBriefly = useCallback(() => {
    setTapRevealBadge(true);
    if (tapBadgeTimerRef.current) clearTimeout(tapBadgeTimerRef.current);
    tapBadgeTimerRef.current = setTimeout(() => {
      setTapRevealBadge(false);
    }, 3000);
  }, []);

  // Cleanup UI transition timers
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
      if (tapBadgeTimerRef.current) clearTimeout(tapBadgeTimerRef.current);
    };
  }, []);

  // Sync incoming restored progress for current session
  useEffect(() => {
    maxWatchedRef.current = Math.max(maxWatchedRef.current, initialMaxWatchedTime);
    setMaxWatchedTime(maxWatchedRef.current);
    if (initiallyVideoCompleted) {
      videoCompletedRef.current = true;
      setVideoCompleted(true);
    }
  }, [initialMaxWatchedTime, initiallyVideoCompleted]);

  // 1. Fetch authorized video ID securely from backend API & reset per session
  useEffect(() => {
    let active = true;
    maxWatchedRef.current = initialMaxWatchedTime;
    videoCompletedRef.current = initiallyVideoCompleted;
    durationRef.current = 0;
    lastReportAtRef.current = 0;
    activeSecSinceCheckRef.current = 0;
    didAutoResumeRef.current = false;

    setLoadingVideo(true);
    setErrorMsg(null);
    setIsPlaying(false);
    setIsEnded(false);
    setIsReady(false);
    subtitlesEnabledRef.current = false;
    savedSubtitleTrackRef.current = null;
    setSubtitlesEnabled(false);
    setCurrentTime(0);
    setDuration(0);
    setMaxWatchedTime(initialMaxWatchedTime);
    setVideoCompleted(initiallyVideoCompleted);
    setSkipNotice(null);
    setAutoPauseNotice(null);
    setAttendancePromptOpen(false);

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
          cc_load_policy: 0,
          fs: 0,
          playsinline: 1,
          origin: typeof window !== "undefined" ? window.location.origin : undefined,
        },
        events: {
          onReady: (ev: any) => {
            if (destroyed) return;
            setIsReady(true);
            savedSubtitleTrackRef.current = null;
            const dur = ev.target?.getDuration?.() || 0;
            if (dur > 0) {
              durationRef.current = dur;
              setDuration(dur);
              if (maxWatchedRef.current > 3 && !videoCompletedRef.current && !didAutoResumeRef.current) {
                const resumePoint = Math.min(maxWatchedRef.current, Math.max(0, dur - 5));
                setCurrentTime(resumePoint);
              }
            }
            try {
              ev.target?.loadModule?.("captions");
            } catch (e) {}
            if (!subtitlesEnabledRef.current) {
              applySubtitleSelection(ev.target, false);
            } else {
              applySubtitleSelection(ev.target, true);
            }
          },
          onApiChange: (ev: any) => {
            if (destroyed) return;
            applySubtitleSelection(ev.target, subtitlesEnabledRef.current);
          },
          onStateChange: (ev: any) => {
            if (destroyed || !window.YT?.PlayerState) return;
            const state = ev.data;
            const dur = ev.target?.getDuration?.() || durationRef.current || 0;
            if (dur > 0) {
              durationRef.current = dur;
              setDuration(dur);
            }

            if (state === window.YT.PlayerState.PLAYING) {
              setIsPlaying(true);
              setIsEnded(false);
              setAutoPauseNotice(null);
              applySubtitleSelection(ev.target, subtitlesEnabledRef.current);
              if (!didAutoResumeRef.current && maxWatchedRef.current > 3 && maxWatchedRef.current < (dur || Infinity) - 5 && !videoCompletedRef.current) {
                didAutoResumeRef.current = true;
                try {
                  ev.target?.seekTo?.(maxWatchedRef.current, true);
                } catch (e) {}
              } else {
                didAutoResumeRef.current = true;
              }
              if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
              transitionTimerRef.current = setTimeout(() => {
                setIsSeekingOrTransitioning(false);
              }, 260);
            } else if (state === window.YT.PlayerState.BUFFERING) {
              setIsSeekingOrTransitioning(true);
            } else if (state === window.YT.PlayerState.PAUSED) {
              setIsPlaying(false);
              if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
              setIsSeekingOrTransitioning(false);
              const cur = ev.target?.getCurrentTime?.() || currentTime;
              emitProgress(cur, dur);
            } else if (state === window.YT.PlayerState.ENDED) {
              setIsPlaying(false);
              setIsEnded(true);
              if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
              setIsSeekingOrTransitioning(false);
              emitProgress(dur || maxWatchedRef.current, dur, true);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  // 3. Real-Time Watch Tracking + Anti-Skip Guard + Periodic Attendance Check-In
  useEffect(() => {
    if (!isPlaying || !playerInstanceRef.current) return;

    const interval = setInterval(() => {
      try {
        const cur = playerInstanceRef.current?.getCurrentTime?.() || 0;
        const dur = playerInstanceRef.current?.getDuration?.() || durationRef.current || 0;
        if (dur > 0) {
          durationRef.current = dur;
          setDuration(dur);
        }

        // Anti-skip guard: snap back if student somehow jumped beyond maxWatchedRef
        if (!allowSkipAhead && !videoCompletedRef.current && cur > maxWatchedRef.current + 3) {
          playerInstanceRef.current.seekTo(maxWatchedRef.current, true);
          setCurrentTime(maxWatchedRef.current);
          setSkipNotice("⏩ Fast-forwarding is disabled until you watch the full session.");
          setTimeout(() => setSkipNotice(null), 3500);
          return;
        }

        setCurrentTime(cur);
        if (cur > maxWatchedRef.current) {
          maxWatchedRef.current = cur;
          setMaxWatchedTime(cur);
        }

        // Sync progress every ~10s OR immediately upon reaching 95%
        const pct = dur > 0 ? Math.round((maxWatchedRef.current / dur) * 100) : 0;
        const now = Date.now();
        if ((dur > 0 && pct >= 95 && !videoCompletedRef.current) || now - lastReportAtRef.current >= 10000) {
          lastReportAtRef.current = now;
          emitProgress(cur, dur);
        }

        // Mid-session Attendance Check-In (every 10 mins for >=20m videos, or once at midpoint for >=4m videos)
        if (!allowSkipAhead && !videoCompletedRef.current && !attendancePromptOpen && dur >= 240) {
          activeSecSinceCheckRef.current += 0.5;
          const checkThreshold = dur >= 1200 ? 600 : Math.floor(dur * 0.5);
          if (activeSecSinceCheckRef.current >= checkThreshold) {
            activeSecSinceCheckRef.current = 0;
            setAttendanceCountdown(30);
            setAttendancePromptOpen(true);
          }
        }
      } catch (e) {}
    }, 500);

    return () => clearInterval(interval);
  }, [isPlaying, allowSkipAhead, attendancePromptOpen, emitProgress]);

  // 4. Attendance Check-In Countdown Timer (auto-pauses video after 30s if ignored)
  useEffect(() => {
    if (!attendancePromptOpen) return;
    if (attendanceCountdown <= 0) {
      try {
        playerInstanceRef.current?.pauseVideo?.();
      } catch (e) {}
      setIsPlaying(false);
      setAutoPauseNotice("⏸ Session paused — Click 'Yes, I am Attending' to continue watching.");
      return;
    }
    const timer = setTimeout(() => {
      setAttendanceCountdown((c) => c - 1);
    }, 1000);
    return () => clearTimeout(timer);
  }, [attendancePromptOpen, attendanceCountdown]);

  // 5. Auto-Pause when switching tabs, minimizing browser, or locking screen
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && isPlaying && !allowSkipAhead) {
        try {
          playerInstanceRef.current?.pauseVideo?.();
        } catch (e) {}
        setIsPlaying(false);
        setAutoPauseNotice("⏸ Auto-paused when you switched away from this tab. Please stay on the session to unlock the quiz.");
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [isPlaying, allowSkipAhead]);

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
    if (attendancePromptOpen) return;
    revealProgressBriefly();
    try {
      if (isPlaying) {
        // Flip immediately so opaque pause cover hides YouTube pause UI instantly
        setIsPlaying(false);
        if (transitionTimerRef.current) clearTimeout(transitionTimerRef.current);
        setIsSeekingOrTransitioning(false);
        player.pauseVideo();
      } else {
        setAutoPauseNotice(null);
        setIsEnded(false);
        triggerTransitionShield(1400);
        setIsPlaying(true);
        player.playVideo();
      }
    } catch (e) {}
  };

  const handleConfirmAttendance = () => {
    setAttendancePromptOpen(false);
    setAutoPauseNotice(null);
    activeSecSinceCheckRef.current = 0;
    try {
      playerInstanceRef.current?.playVideo?.();
    } catch (e) {}
  };

  const skipSeconds = (delta: number) => {
    const player = playerInstanceRef.current;
    if (!player || !isReady) return;
    revealProgressBriefly();
    try {
      const cur = player.getCurrentTime?.() || currentTime;
      const dur = player.getDuration?.() || duration;
      let next = Math.max(0, Math.min(dur || cur + delta, cur + delta));
      if (delta > 0 && !allowSkipAhead && !videoCompletedRef.current && next > maxWatchedRef.current) {
        next = maxWatchedRef.current;
        setSkipNotice("⏩ Fast-forwarding is disabled until you watch the full session.");
        setTimeout(() => setSkipNotice(null), 3500);
      }
      if (isPlaying) {
        triggerTransitionShield(1100);
      }
      player.seekTo(next, true);
      setCurrentTime(next);
    } catch (e) {}
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    let target = Number(e.target.value);
    revealProgressBriefly();
    if (!allowSkipAhead && !videoCompletedRef.current && target > maxWatchedRef.current) {
      target = maxWatchedRef.current;
      setSkipNotice("⏩ Cannot skip ahead — please watch the complete session to unlock the quiz.");
      setTimeout(() => setSkipNotice(null), 3500);
    }
    if (isPlaying) {
      triggerTransitionShield(1100);
    }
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
    // Cap playback speed at 1x / 1.25x so students genuinely listen
    const rates = allowSkipAhead ? [1, 1.25, 1.5, 2] : [1, 1.25];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length] || 1;
    setPlaybackRate(next);
    try {
      playerInstanceRef.current?.setPlaybackRate?.(next);
    } catch (e) {}
  };

  const toggleSubtitles = () => {
    const player = playerInstanceRef.current;
    if (!player || !isReady) return;
    const nextState = !subtitlesEnabledRef.current;
    subtitlesEnabledRef.current = nextState;
    setSubtitlesEnabled(nextState);

    if (nextState) {
      applySubtitleSelection(player, true);
      [150, 400, 800].forEach((delayMs) => {
        setTimeout(() => {
          if (subtitlesEnabledRef.current && playerInstanceRef.current) {
            applySubtitleSelection(playerInstanceRef.current, true);
          }
        }, delayMs);
      });
    } else {
      applySubtitleSelection(player, false);
    }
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

  const watchedPct = videoCompleted
    ? 100
    : duration > 0
    ? Math.min(100, Math.round((maxWatchedTime / duration) * 100))
    : 0;

  return (
    <div
      ref={outerContainerRef}
      onContextMenu={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      className="bg-black rounded-3xl overflow-hidden shadow-xl border-2 sm:border-4 border-amber-400/80 relative select-none flex flex-col"
    >
      {/* Video Frame + Protective Shield */}
      <div
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => {
          setIsHovered(false);
          setTapRevealBadge(false);
        }}
        className="relative aspect-video w-full bg-black overflow-hidden"
      >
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
            onEnded={() => emitProgress(duration, duration, true)}
            controls
            className="w-full h-full object-contain"
          />
        ) : (
          <>
            {/* Embedded YouTube Player Mount (pointer-events-none blocks YouTube share/copy clicks) */}
            <div ref={playerMountRef} className="w-full h-full pointer-events-none" />

            {/* Full Transparent Protective Shield Overlay */}
            <div
              onClick={togglePlay}
              onDoubleClick={toggleFullscreen}
              onContextMenu={(e) => e.preventDefault()}
              className="absolute inset-0 z-20 cursor-pointer"
              title={isPlaying ? "Click to Pause" : "Click to Play"}
            />

            {/* Top Badge: Watch Progress (Only visible on hover or tap/click) */}
            <div
              className={`absolute top-3 left-3 z-30 pointer-events-none flex items-center gap-2 transition-opacity duration-300 ${
                isHovered || tapRevealBadge ? "opacity-100" : "opacity-0"
              }`}
            >
              <div className="px-2.5 py-1 rounded-full bg-black/75 border border-emerald-400/40 text-[10px] font-black text-emerald-200 flex items-center gap-1.5 backdrop-blur-xs">
                {videoCompleted ? (
                  <>
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    <span>100% Watched • Quiz Unlocked</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3 text-amber-400" />
                    <span>Watched: {watchedPct}% (95% unlocks quiz)</span>
                  </>
                )}
              </div>
            </div>

            {/* Opaque Seeking / Buffering Transition Shield (Blocks YouTube "More videos", Logo & Link Icon during seeks/resume) */}
            {isPlaying && isSeekingOrTransitioning && !attendancePromptOpen && (
              <div
                onClick={togglePlay}
                onContextMenu={(e) => e.preventDefault()}
                className="absolute inset-0 z-30 bg-[#09090b] flex flex-col items-center justify-center gap-2.5 cursor-pointer"
              >
                <Loader2 className="w-9 h-9 animate-spin text-amber-400" />
                <span className="text-xs font-bold text-amber-200 tracking-wide">
                  Syncing Session Playback...
                </span>
              </div>
            )}

            {/* Skip Ahead / Auto-Pause Notice Banner */}
            {(skipNotice || autoPauseNotice) && !attendancePromptOpen && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-amber-950/95 border border-amber-400 text-amber-100 text-xs font-bold shadow-xl flex items-center gap-2 max-w-[92%] text-center">
                {autoPauseNotice ? <EyeOff className="w-4 h-4 text-amber-400 shrink-0" /> : null}
                <span>{autoPauseNotice || skipNotice}</span>
              </div>
            )}

            {/* Mid-Session "Are You Attending?" Verification Overlay */}
            {attendancePromptOpen && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 z-40 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
              >
                <div className="bg-white text-gray-900 rounded-2xl p-5 sm:p-6 max-w-sm w-full border-2 border-amber-400 shadow-2xl text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                    <Hand className="w-6 h-6" />
                  </div>
                  <h4 className="text-base font-black text-gray-900">
                    Attendance Check-In
                  </h4>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    Please confirm you are actively attending this session.
                    {attendanceCountdown > 0
                      ? ` Video will auto-pause in ${attendanceCountdown}s.`
                      : " Video paused until you confirm."}
                  </p>
                  <button
                    type="button"
                    onClick={handleConfirmAttendance}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-black shadow-md cursor-pointer"
                  >
                    ✋ Yes, I am Attending — Continue
                  </button>
                </div>
              </div>
            )}

            {/* Paused / Initial / Ended Clean Opaque Cover Overlay (Completely hides YouTube native chrome) */}
            {!isPlaying && !attendancePromptOpen && (
              <div
                onClick={togglePlay}
                onContextMenu={(e) => e.preventDefault()}
                className="absolute inset-0 z-30 bg-gradient-to-br from-[#0B1320] via-[#090D16] to-[#062C22] flex flex-col items-center justify-center gap-3 p-4 cursor-pointer transition-opacity"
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
                      ? "Session Completed ✓ • Quiz Unlocked! (Click to Replay)"
                      : autoPauseNotice
                      ? "Click Play to Resume Session"
                      : maxWatchedTime > 3 && !videoCompleted
                      ? `Resume from ${formatTime(maxWatchedTime)} (${watchedPct}% watched)`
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

      {/* Custom Website Control Bar */}
      {!customUrl && !loadingVideo && !errorMsg && (
        <div
          onContextMenu={(e) => e.preventDefault()}
          className="bg-stone-950 border-t border-amber-500/30 px-3 sm:px-4 py-2.5 flex flex-col gap-2 text-white z-40"
        >
          {/* Timeline Scrubber with Max Watched Indicator */}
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
                disabled={!isReady || attendancePromptOpen}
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
                disabled={
                  !isReady ||
                  (!allowSkipAhead && !videoCompleted && currentTime + 2 >= maxWatchedTime)
                }
                className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 text-[11px] font-bold flex items-center gap-0.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                title={
                  allowSkipAhead || videoCompleted || currentTime + 2 < maxWatchedTime
                    ? "Forward 10s (Watched Section)"
                    : "Fast-forwarding disabled until watched"
                }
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

              {/* Subtitles / Closed Captions Toggle */}
              <button
                type="button"
                onClick={toggleSubtitles}
                disabled={!isReady}
                className={`px-2 py-1 rounded-lg text-[11px] font-black cursor-pointer transition-colors border ${
                  subtitlesEnabled
                    ? "bg-amber-600 text-white border-amber-400"
                    : "bg-stone-800 hover:bg-stone-700 text-stone-300 border-transparent"
                }`}
                title={subtitlesEnabled ? "Subtitles ON (Click to turn OFF)" : "Subtitles OFF (Click to turn ON)"}
              >
                CC
              </button>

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
