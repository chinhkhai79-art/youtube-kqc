let iframeApi;

function loadIframeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!iframeApi) {
    iframeApi = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        script.remove();
        iframeApi = null;
        reject(new Error("Không tải được điều khiển YouTube."));
      };
      document.head.append(script);
    });
  }
  return iframeApi;
}

export function setupPlayback(onError, onEnded) {
  const byId = id => document.getElementById(id);
  const shell = byId("player-shell");
  const rewind = byId("player-rewind");
  const play = byId("player-toggle");
  const forward = byId("player-forward");
  const fs = byId("player-fullscreen");
  const timeline = byId("player-timeline");
  const totalTime = byId("player-duration");
  const scrubber = byId("player-seek");
  const mute = byId("player-mute");
  const volume = byId("player-volume");
  const speed = byId("player-speed");
  const settingsToggle = byId("player-settings-toggle");
  const settings = byId("player-settings");
  const settingsAutoplay = settings.querySelector("[data-autoplay-next]");
  const rateFormat = new Intl.NumberFormat("vi-VN");
  let controller = null;
  let source = null;
  let timer;
  let scrubbing = false;
  let adjustingVolume = false;
  let availableRates = "";

  function timestamp(value) {
    const seconds = Math.floor(Math.max(0, Number(value) || 0));
    const parts = String(seconds % 60).padStart(2, "0");
    return seconds >= 3600 ?
      `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${parts}` :
      `${Math.floor(seconds / 60)}:${parts}`;
  }

  function toggleIcon(button, active, text) {
    button.firstElementChild.hidden = active;
    button.lastElementChild.hidden = !active;
    button.setAttribute("aria-label", text);
    button.title = text;
  }

  function updateSettings() {
    if (settings.hidden || !source) return;
    const rates = controller?.rates() || [1];
    const signature = rates.join(",");
    if (availableRates !== signature) {
      availableRates = signature;
      speed.replaceChildren(...rates.map(rate => new Option(`${rateFormat.format(rate)}×`, String(rate))));
    }
  }

  function setSettings(open) {
    settings.hidden = !open;
    settingsToggle.setAttribute("aria-expanded", String(open));
    if (open) {
      update();
      (speed.disabled ? settingsAutoplay : speed).focus({ preventScroll: true });
      settings.scrollIntoView({ block: "nearest" });
    }
  }

  function update() {
    const ready = Boolean(controller);
    rewind.disabled = !ready;
    forward.disabled = !ready;
    play.disabled = !ready;
    speed.disabled = !ready;
    mute.disabled = !ready;
    volume.disabled = !ready;
    settingsToggle.disabled = !source;
    if (!ready) {
      timeline.textContent = "0:00";
      totalTime.textContent = "0:00";
      scrubber.disabled = true;
      scrubber.value = "0";
      volume.value = "100";
      toggleIcon(play, false, "Phát video");
      toggleIcon(mute, false, "Tắt âm thanh");
      updateSettings();
      return;
    }
    const playing = controller.playing();
    toggleIcon(play, playing, playing ? "Tạm dừng" : "Phát video");
    const quiet = controller.muted() || controller.volume() <= 0;
    toggleIcon(mute, quiet, quiet ? "Bật âm thanh" : "Tắt âm thanh");
    if (!adjustingVolume) volume.value = quiet ? "0" : String(Math.round(controller.volume()));
    const duration = controller.duration();
    const seekable = Number.isFinite(duration) && duration > 0;
    totalTime.textContent = seekable ? timestamp(duration) : "—";
    scrubber.disabled = !seekable;
    if (!scrubbing) {
      const time = controller.time();
      scrubber.max = String(seekable ? duration : 1);
      scrubber.value = String(seekable && Number.isFinite(time) ? time : 0);
      timeline.textContent = timestamp(time);
    }
    scrubber.setAttribute("aria-valuetext", timeline.textContent);
    updateSettings();
    const rate = String(controller.rate());
    if (Array.from(speed.options).some(option => option.value === rate)) speed.value = rate;
  }

  function seek(time) {
    if (!controller || !Number.isFinite(time)) return;
    const duration = controller.duration();
    const limit = Number.isFinite(duration) && duration > 0 ? duration : Infinity;
    controller.seek(Math.min(limit, Math.max(0, time)));
    update();
  }

  function toggle() {
    if (!controller) return;
    if (controller.playing()) controller.pause();
    else controller.play();
    update();
  }

  function finish(active) {
    if (source !== active || !active.started || active.ended) return;
    active.ended = true;
    onEnded();
  }

  function syncYouTubeState(active, yt, player, state = player.getPlayerState()) {
    if (source !== active) return;
    if (active.loadingVideo) {
      if (state !== yt.PlayerState.PLAYING && state !== yt.PlayerState.CUED) return;
      const url = player.getVideoUrl();
      if (!url || new URL(url).searchParams.get("v") !== active.loadingVideo) return;
      active.loadingVideo = "";
    }
    if (state === yt.PlayerState.PLAYING) {
      active.started = true;
      active.ended = false;
      if (active.blocked) {
        active.blocked = false;
        onError("");
      }
    } else if (state === yt.PlayerState.ENDED && player.getPlayerState() === yt.PlayerState.ENDED) {
      const duration = player.getDuration();
      if (duration > 1 && player.getCurrentTime() >= duration - 1) active.started = true;
      finish(active);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) source?.sync?.();
  });

  function fullscreenLabel() {
    const active = document.fullscreenElement === shell || shell.classList.contains("player-expanded");
    toggleIcon(fs, active, active ? "Thoát toàn màn hình" : "Toàn màn hình");
  }

  function collapse() {
    if (document.fullscreenElement === shell) document.exitFullscreen().catch(() => {});
    shell.classList.remove("player-expanded");
    fullscreenLabel();
  }

  async function fullscreen() {
    if (document.fullscreenElement === shell || shell.classList.contains("player-expanded")) {
      collapse();
      return;
    }
    try {
      if (!shell.requestFullscreen) throw new Error();
      await shell.requestFullscreen();
    } catch {
      shell.classList.add("player-expanded");
    }
    fullscreenLabel();
  }

  rewind.addEventListener("click", () => seek(controller?.time() - 10));
  forward.addEventListener("click", () => seek(controller?.time() + 10));
  play.addEventListener("click", toggle);
  scrubber.addEventListener("input", () => {
    scrubbing = true;
    timeline.textContent = timestamp(Number(scrubber.value));
    scrubber.setAttribute("aria-valuetext", timeline.textContent);
  });
  scrubber.addEventListener("change", () => {
    scrubbing = false;
    seek(Number(scrubber.value));
  });
  scrubber.addEventListener("pointercancel", () => { scrubbing = false; update(); });
  volume.addEventListener("pointerdown", () => { adjustingVolume = true; });
  volume.addEventListener("lostpointercapture", () => { adjustingVolume = false; });
  volume.addEventListener("change", () => { adjustingVolume = false; });
  window.addEventListener("pointerup", () => { adjustingVolume = false; });
  window.addEventListener("pointercancel", () => { adjustingVolume = false; });
  volume.addEventListener("input", () => {
    if (!controller) return;
    const value = Number(volume.value);
    if (value) controller.setVolume(value);
    controller.setMuted(value === 0);
  });
  mute.addEventListener("click", () => {
    if (!controller) return;
    const value = controller.volume();
    if (value <= 0) controller.setVolume(100);
    controller.setMuted(!(controller.muted() || value <= 0));
    update();
  });
  settingsToggle.addEventListener("click", () => setSettings(settings.hidden));
  document.addEventListener("pointerdown", event => {
    if (!settings.hidden && !settings.contains(event.target) && !settingsToggle.contains(event.target)) setSettings(false);
  });
  speed.addEventListener("change", () => controller?.setRate(Number(speed.value)));
  fs.addEventListener("click", fullscreen);
  document.addEventListener("fullscreenchange", fullscreenLabel);
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !settings.hidden) {
      setSettings(false);
      settingsToggle.focus();
      event.preventDefault();
      return;
    }
    if (event.key === "Escape" && shell.classList.contains("player-expanded")) {
      collapse();
      event.preventDefault();
    }
  });
  update();

  return {
    canLoadYouTube() {
      return Boolean(controller && source?.iframePlayer?.loadVideoById && source.iframePlayer.cueVideoById);
    },
    loadYouTube(videoId, startSeconds, autoplay) {
      const active = source;
      const player = active.iframePlayer;
      active.started = false;
      active.ended = false;
      active.blocked = false;
      active.loadingVideo = videoId;
      if (autoplay) player.loadVideoById({ videoId, startSeconds });
      else player.cueVideoById({ videoId, startSeconds });
      update();
    },
    async attach(media, automatic = false) {
      const active = { media, iframePlayer: null, started: false, ended: false };
      source = active;
      update();
      if (media instanceof HTMLVideoElement) {
        media.addEventListener("playing", () => {
          active.started = true;
          active.ended = false;
        });
        media.addEventListener("ended", () => finish(active));
        controller = {
          playing: () => !media.paused && !media.ended,
          play: () => media.play().catch(() => {}), pause: () => media.pause(),
          time: () => media.currentTime, duration: () => media.duration, seek: time => { media.currentTime = time; },
          rate: () => media.playbackRate, setRate: value => { media.playbackRate = value; },
          rates: () => [0.5, 0.75, 1, 1.25, 1.5, 2],
          volume: () => media.volume * 100, setVolume: value => { media.volume = value / 100; },
          muted: () => media.muted, setMuted: value => { media.muted = value; }
        };
        if (automatic) {
          media.play().catch(error => {
            if (source === active && error.name === "NotAllowedError") onError("Bấm Phát để tiếp tục.");
          });
        }
      } else {
        try {
          const yt = await loadIframeApi();
          if (source !== active || !media.isConnected) return;
          active.iframePlayer = new yt.Player(media, {
            events: {
              onReady: ({ target }) => {
                if (source !== active) return;
                controller = {
                  playing: () => target.getPlayerState() === yt.PlayerState.PLAYING,
                  play: () => target.playVideo(), pause: () => target.pauseVideo(),
                  time: () => target.getCurrentTime(), duration: () => target.getDuration(),
                  seek: time => target.seekTo(time, true), rate: () => target.getPlaybackRate(),
                  setRate: value => target.setPlaybackRate(value),
                  rates: () => target.getAvailablePlaybackRates(),
                  volume: () => target.getVolume(), setVolume: value => target.setVolume(value),
                  muted: () => target.isMuted(), setMuted: value => value ? target.mute() : target.unMute()
                };
                active.sync = () => syncYouTubeState(active, yt, target);
                active.sync();
                update();
              },
              onStateChange: ({ data, target = active.iframePlayer } = {}) => {
                if (source !== active) return;
                if (target) syncYouTubeState(active, yt, target, data);
                update();
              },
              onPlaybackRateChange: update,
              onAutoplayBlocked: () => {
                if (source !== active) return;
                active.blocked = true;
                onError("Nhấn Phát trong khung YouTube để tiếp tục.");
              },
              onError: ({ data }) => {
                if (source !== active) return;
                onError([100, 101, 150].includes(data) ? "Video này hiện không cho phép phát nhúng." : "Trình phát YouTube chưa phát được video này.");
              }
            }
          });
        } catch {}
      }
      if (source !== active) return;
      timer = setInterval(() => {
        active.sync?.();
        update();
      }, 500);
      update();
    },
    detach() {
      clearInterval(timer);
      collapse();
      if (source?.media instanceof HTMLVideoElement) {
        if (document.pictureInPictureElement === source.media) document.exitPictureInPicture().catch(() => {});
        source.media.pause();
      }
      source?.iframePlayer?.destroy();
      source = null;
      controller = null;
      scrubbing = false;
      adjustingVolume = false;
      setSettings(false);
      update();
    },
    seek,
    exitExpanded() {
      if (!settings.hidden) { setSettings(false); settingsToggle.focus(); return true; }
      if (!shell.classList.contains("player-expanded")) return false;
      collapse();
      return true;
    }
  };
}
