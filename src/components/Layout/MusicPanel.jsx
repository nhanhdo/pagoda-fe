import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, Drawer, Input, Popover } from 'antd';
import { CheckOutlined, CloseOutlined, CustomerServiceOutlined, DeleteOutlined, ExportOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { useLanguage } from '../../i18n/LanguageContext';
import api from '../../api/axios';
import './MusicPanel.css';

const sample = 'lTRiuFIWV54';
const videoId = /^[\w-]{11}$/;
const storageKey = 'pagoda.music-panel';
const palettes = [
  ['sand', 'Mặc định', 'Default'],
  ['sunset', 'Hoàng hôn', 'Sunset'],
  ['aurora', 'Cực quang động', 'Flowing aurora'],
  ['matcha', 'Matcha', 'Matcha'],
  ['rain', 'Mưa rơi', 'Falling rain'],
  ['lotus', 'Sen hồng', 'Pink lotus'],
  ['ocean', 'Sóng biển', 'Ocean waves'],
  ['moon', 'Ánh trăng', 'Moonlight'],
  ['cloud', 'Mây trắng', 'White clouds'],
];
const previousColors = {
  sage: 'matcha', sky: 'aurora', rose: 'lotus', candy: 'lotus', y2k: 'aurora',
  bamboo: 'matcha', mist: 'cloud', lavender: 'moon', sandstone: 'sand',
  pine: 'matcha', peach: 'sunset',
};

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    const color = Object.hasOwn(previousColors, saved?.color) ? previousColors[saved.color] : saved?.color;
    return {
      color: palettes.some(([id]) => id === color) ? color : 'sand',
      videos: Array.isArray(saved?.videos)
        ? [...new Set(saved.videos.filter(id => typeof id === 'string' && videoId.test(id)))]
        : [],
      titles: Object.fromEntries(Object.entries(saved?.titles ?? {}).filter(([id, title]) =>
        videoId.test(id) && typeof title === 'string' && title.trim())),
    };
  } catch {
    return { color: 'sand', videos: [], titles: {} };
  }
}

function parseLink(value) {
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const host = url.hostname;
    const embed = url.pathname.match(/^\/embed\/([^/]+)\/?$/)?.[1];
    let id;
    if (host === 'youtu.be') id = url.pathname.match(/^\/([^/]+)\/?$/)?.[1];
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)) {
      id = url.pathname === '/watch' ? url.searchParams.get('v') : embed;
    }
    if (['youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host)) id = embed;
    return id && videoId.test(id) ? id : null;
  } catch {
    return null;
  }
}

export default function MusicPanel({ mobile }) {
  const { lang } = useLanguage();
  const label = (vi, en) => lang === 'en' ? en : vi;
  const title = label('Nhạc & hình nền', 'Music & wallpaper');
  const inputLabel = label('Dán liên kết YouTube', 'Paste a YouTube link');
  const [preferences, setPreferences] = useState(readPreferences);
  const [videos, setVideos] = useState([]);
  const [musicStatus, setMusicStatus] = useState('loading');
  const [syncError, setSyncError] = useState('');
  const savingMusic = useRef(false);
  const [wallpaperFade, setWallpaperFade] = useState(null);
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState(false);
  const [playing, setPlaying] = useState(null);
  const trigger = useRef(null);
  const desktopDialog = useRef(null);
  const [position, setPosition] = useState(null);
  const drag = useRef(null);
  const playerBox = useRef(null);
  const { titles } = preferences;
  const legacyVideos = preferences.videos.filter(id => id !== sample && !videos.includes(id));

  useEffect(() => {
    if (!open || savingMusic.current) return;
    const controller = new AbortController();
    setMusicStatus('loading');
    setSyncError('');
    api.get('/auth/me/music', { signal: controller.signal }).then(({ data }) => {
      if (controller.signal.aborted) return;
      setVideos(data.videos);
      setMusicStatus('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setMusicStatus('error');
    });
    return () => controller.abort();
  }, [open]);
  const videoTitle = id => id === sample ? 'Chú Dược Sư' : titles[id] || id;

  useEffect(() => {
    const missing = videos.filter(id => id !== sample && !titles[id]);
    if (!missing.length) return;
    const controller = new AbortController();
    Promise.all(missing.map(async id => {
      try {
        const params = new URLSearchParams({
          url: `https://www.youtube.com/watch?v=${id}`,
          format: 'json',
        });
        const response = await fetch(`https://www.youtube.com/oembed?${params}`, {
          signal: controller.signal,
          credentials: 'omit',
        });
        if (!response.ok) return null;
        const { title } = await response.json();
        return typeof title === 'string' && title.trim() ? [id, title.trim()] : null;
      } catch {
        return null;
      }
    })).then(results => {
      const resolved = results.filter(Boolean);
      if (controller.signal.aborted || !resolved.length) return;
      setPreferences(previous => ({ ...previous, titles: { ...previous.titles, ...Object.fromEntries(resolved) } }));
    });
    return () => controller.abort();
  }, [videos, titles]);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(preferences)); }
    catch { /* Keep preferences available for the current session. */ }
  }, [preferences]);

  function restoreFocus() {
    trigger.current?.focus({ preventScroll: true });
  }

  function close() {
    setOpen(false);
    restoreFocus();
  }

  useEffect(() => {
    if (!open || mobile) return;
    desktopDialog.current?.focus({ preventScroll: true });
    function escape(event) {
      if (event.key === 'Escape') close();
    }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [open, mobile]);

  async function updateMusic(action, ids) {
    if (musicStatus !== 'ready' || savingMusic.current) return false;
    savingMusic.current = true;
    setMusicStatus('saving');
    setSyncError('');
    try {
      const { data } = await api.patch('/auth/me/music', { action, videos: ids });
      setVideos(data.videos);
      return true;
    } catch (error) {
      setSyncError(error.response?.data?.code === 'MUSIC_LIMIT'
        ? label('Danh sách đã đạt giới hạn 200 video.', 'The playlist has reached its 200-video limit.')
        : label('Chưa lưu được thay đổi. Hãy thử lại.', 'Could not save your changes. Try again.'));
      return false;
    } finally {
      savingMusic.current = false;
      setMusicStatus('ready');
    }
  }

  async function add(event) {
    event.preventDefault();
    const id = parseLink(link);
    if (!id) {
      setError(true);
      return;
    }
    setError(false);
    if (videos.includes(id) || await updateMusic('add', [id])) setLink('');
  }

  function chooseWallpaper(color) {
    if (color === preferences.color) return;
    const shell = trigger.current?.closest('.admin-shell');
    if (shell && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setWallpaperFade({ shell, color: preferences.color });
    }
    setPreferences(previous => ({ ...previous, color }));
  }

  function play(id) {
    setPosition(null);
    setPlaying(id);
    close();
  }

  function startDrag(event) {
    if (mobile || event.button !== 0 || event.target.closest('a, button')) return;
    const rect = playerBox.current.getBoundingClientRect();
    drag.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function movePlayer(event) {
    if (!drag.current) return;
    const { offsetWidth, offsetHeight } = playerBox.current;
    setPosition({
      bottom: 'auto',
      left: Math.max(0, Math.min(event.clientX - drag.current.x, window.innerWidth - offsetWidth)),
      top: Math.max(0, Math.min(event.clientY - drag.current.y, window.innerHeight - offsetHeight)),
    });
  }

  function stopPlayer() {
    setPlaying(null);
    setPosition(null);
    restoreFocus();
  }

  const miniPlayer = playing && createPortal(
    <section ref={playerBox} className={`music-mini admin-nav-glass${mobile ? ' music-mini--mobile' : ''}`}
      style={mobile ? undefined : position ?? undefined} aria-label={label('Trình phát nhạc', 'Music player')}>
      <header onPointerDown={startDrag} onPointerMove={movePlayer}
        onLostPointerCapture={() => { drag.current = null; }}>
        <strong title={videoTitle(playing)}>{videoTitle(playing)}</strong>
        <a className="music-mini__external" href={`https://www.youtube.com/watch?v=${playing}`} target="_blank" rel="noreferrer"
          aria-label={label('Mở video trong cửa sổ riêng', 'Open video in a separate window')}
          title={label('Mở trên YouTube', 'Open on YouTube')}
          onClick={event => {
            const popup = window.open('', '_blank', 'popup,width=640,height=480');
            if (popup) {
              event.preventDefault();
              popup.opener = null;
              popup.location.replace(event.currentTarget.href);
            }
            stopPlayer();
          }}>
          <ExportOutlined aria-hidden="true" />
        </a>
        <Button type="text" icon={<CloseOutlined />} aria-label={label('Đóng trình phát', 'Close player')}
          onClick={stopPlayer} />
      </header>
      <iframe key={playing} title={`YouTube · ${videoTitle(playing)}`}
        src={`https://www.youtube.com/embed/${playing}?autoplay=1&playsinline=1&rel=0`}
        allow="autoplay; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
    </section>,
    document.body
  );

  const content = open && (
    <div className="music-content">
      <section>
        <h3>{label('Hình nền', 'Wallpaper')}</h3>
        <div className="music-swatches">
          {palettes.map(([color, vi, en]) => (
            <button type="button" key={color} data-wallpaper={color}
              
              aria-pressed={preferences.color === color}
              onClick={() => chooseWallpaper(color)}>
              <span className="music-swatch-preview" aria-hidden="true">
                {preferences.color === color && <CheckOutlined />}
              </span>
              <span>{label(vi, en)}</span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <h3>{label('Nhạc của bạn', 'Your music')}</h3>
        <form className="music-form" onSubmit={add}>
          <Input value={link} readOnly={musicStatus === 'saving'} placeholder={inputLabel} aria-label={inputLabel} aria-invalid={error}
            aria-describedby={error ? 'music-link-error' : undefined}
            onChange={event => { setLink(event.target.value); setError(false); }} />
          <Button htmlType="submit" disabled={musicStatus !== 'ready'}>{label('Thêm', 'Add')}</Button>
        </form>
        {error && <p id="music-link-error" role="alert">
          {label('Hãy nhập liên kết video YouTube hợp lệ.', 'Enter a valid YouTube video link.')}
        </p>}
        {musicStatus === 'loading' && <p role="status">{label('Đang tải danh sách nhạc…', 'Loading your playlist…')}</p>}
        {musicStatus === 'error' && <p role="alert">
          {label('Chưa tải được danh sách nhạc. Hãy mở lại bảng để thử lại.', 'Could not load your playlist. Reopen this panel to retry.')}
        </p>}
        {syncError && <p role="alert">{syncError}</p>}
        {musicStatus === 'ready' && legacyVideos.length > 0 && (
          <Button size="small" onClick={() => updateMusic('add', legacyVideos)}>
            {label('Nhập nhạc đã lưu trên thiết bị này', 'Import music saved on this device')}
          </Button>
        )}
        <ul>
          {videos.map(id => <li key={id}>
            <span>{videoTitle(id)}</span>
            <Button icon={<PlayCircleOutlined />} aria-label={`${label('Phát', 'Play')} ${videoTitle(id)}`}
              aria-pressed={playing === id} onClick={() => play(id)} />
            <Button icon={<DeleteOutlined />} aria-label={`${label('Xóa', 'Remove')} ${videoTitle(id)}`} disabled={musicStatus !== 'ready'} onClick={() => updateMusic('remove', [id])} />
          </li>)}
        </ul>
      </section>
      <section>
        <h3>{label('Gợi ý Lofi', 'Lofi suggestion')}</h3>
        <Button icon={<PlayCircleOutlined />} aria-pressed={playing === sample} onClick={() => play(sample)}>
          {label('Phát Lofi', 'Play Lofi')}
        </Button>
      </section>
    </div>
  );

  const button = (
    <button type="button" className="music-trigger" ref={trigger} data-wallpaper={preferences.color}
      aria-label={label('Mở nhạc & hình nền', 'Open music & wallpaper')}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? 'pagoda-music-panel' : undefined}
      onClick={mobile ? () => setOpen(true) : undefined}>
      <CustomerServiceOutlined aria-hidden="true" />
    </button>
  );
  return <>{wallpaperFade && createPortal(
    <div key={preferences.color} className="music-wallpaper-fade" data-wallpaper={wallpaperFade.color}
      aria-hidden="true" onAnimationEnd={() => setWallpaperFade(null)} />,
    wallpaperFade.shell
  )}{miniPlayer}{mobile ? <>{button}
    <Drawer title={title} placement="bottom" open={open} onClose={close}
      closeIcon={<span aria-hidden="true"><CloseOutlined /></span>}
      afterOpenChange={visible => { if (!visible) restoreFocus(); }}
      height="min(82dvh, 680px)" rootClassName="music-sheet" zIndex={1100}>
      <div id="pagoda-music-panel">{content}</div>
    </Drawer>
  </> : (
    <Popover trigger="click" placement="bottomRight" open={open} onOpenChange={next => next ? setOpen(true) : close()}
      fresh destroyOnHidden overlayClassName="music-popover" zIndex={1100} content={(
        <div id="pagoda-music-panel" ref={desktopDialog} role="dialog" aria-label={title} tabIndex={-1}>
          <header><strong>{title}</strong><Button type="text" icon={<CloseOutlined />}
            aria-label={label('Đóng', 'Close')} onClick={close} /></header>
          {content}
        </div>
      )}>{button}</Popover>
  )}</>;
}
