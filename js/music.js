// Background music: 3:15 to 4:00 of "Bismillah" (Salim-Sulaiman, Kailash Kher, Munawar Masoom, Coke Studio @ MTV
// Season 3), streamed from the official Coke Studio India upload through YouTube's player, which is kept out of sight.
// The gold music button plays and pauses it.
export const SONG = { id: 'w1sqYgnwEqI', start: 195, end: 240 };

const $ = (s) => document.querySelector(s);
let player = null, wanted = false, paused = false;

function loadApi() {
  return new Promise((resolve) => {
    if (window.YT?.Player) return resolve(true);
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(true); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  }).then((ok) => ok && new Promise((resolve) => {
    player = new window.YT.Player('yt-player', {
      host: 'https://www.youtube-nocookie.com',
      width: 200, height: 200, videoId: SONG.id,
      playerVars: { start: SONG.start, end: SONG.end, playsinline: 1, rel: 0, fs: 0, controls: 0, disablekb: 1, iv_load_policy: 3 },
      events: { onReady: () => resolve(true), onStateChange, onError: () => resolve(false) },
    });
  }));
}

function onStateChange(e) {
  const S = window.YT.PlayerState;
  if (e.data === S.ENDED) { player.seekTo(SONG.start, true); player.playVideo(); return; }
  const playing = e.data === S.PLAYING || e.data === S.BUFFERING;
  const m = $('#music');
  m.setAttribute('aria-pressed', String(playing));
  m.setAttribute('aria-label', playing ? 'Pause music' : 'Play music');
}

// Start loading YouTube early so the song is ready by the time the envelope is opened.
export function initMusic() {
  $('#music').addEventListener('click', () => {
    if (player?.getPlayerState?.() === window.YT?.PlayerState.PLAYING) { wanted = false; paused = true; player.pauseVideo(); }
    else playMusic();
  });
  loadApi().then((ok) => {
    if (!ok) { $('#song').remove(); $('#music').remove(); return; }
    if (wanted) player.playVideo();
  });
}

// Call from a tap or click: browsers only start sound after a user gesture. If one still refuses (iPhones often do
// for YouTube), the music button stays unpressed and the guest can tap it.
export function playMusic() {
  if (!$('#song')) return;
  wanted = true;
  paused = false;
  $('#music').hidden = false;
  player?.playVideo?.();
}

// Show the music button without starting anything, e.g. after a deep link that skipped the envelope.
export function offerMusic() {
  if ($('#song')) $('#music').hidden = false;
}

// True once the guest has paused the music themselves; other sounds stay quiet too while it is paused.
export const musicPaused = () => paused;
