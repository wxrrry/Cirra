import React, { useEffect, useState } from 'react';
import { Play, Pause, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { t as tr } from './i18n';

// Pure Web Audio API procedural sound engine — zero audio files, zero RAM when stopped.
let audioCtx: AudioContext | null = null;
let gainNode: GainNode | null = null;
let currentMode = '';

function stopAudio() {
  currentMode = '';
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
    gainNode = null;
  }
}

function startAudio(mode: 'rain' | 'brown' | 'space', volume: number) {
  stopAudio();
  const ctx = new AudioContext();
  const sampleRate = ctx.sampleRate;
  const bufferSize = sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
  const out = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    if (mode === 'brown' || mode === 'space') {
      out[i] = (last + 0.02 * white) / 1.02;
      last = out[i];
      out[i] *= mode === 'space' ? 1.8 : 2.8;
    } else {
      out[i] = white * 0.35;
    }
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  if (mode === 'rain') {
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 0.6;
  } else if (mode === 'space') {
    filter.type = 'lowpass';
    filter.frequency.value = 180;
  } else {
    filter.type = 'lowpass';
    filter.frequency.value = 420;
  }

  const gain = ctx.createGain();
  gain.gain.value = volume;

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();

  audioCtx = ctx;
  gainNode = gain;
  currentMode = mode;
}

export function FocusPanel() {
  const [mode, setMode] = useState<'focus' | 'short' | 'long'>('focus');
  const [secs, setSecs] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [sound, setSound] = useState<'' | 'rain' | 'brown' | 'space'>(currentMode as any);
  const [vol, setVol] = useState(0.35);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecs((s) => {
        if (s <= 1) {
          setRunning(false);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (gainNode) gainNode.gain.value = vol;
  }, [vol]);

  const pickMode = (m: 'focus' | 'short' | 'long') => {
    setRunning(false);
    setMode(m);
    setSecs(m === 'focus' ? 25 * 60 : m === 'short' ? 5 * 60 : 15 * 60);
  };

  const toggleSound = (s: 'rain' | 'brown' | 'space') => {
    if (sound === s) {
      stopAudio();
      setSound('');
    } else {
      startAudio(s, vol);
      setSound(s);
    }
  };

  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');

  return (
    <>
      <div className="chips">
        {(['focus', 'short', 'long'] as const).map((m) => (
          <button key={m} className={'chip' + (mode === m ? ' chosen' : '')} onClick={() => pickMode(m)}>
            {m === 'focus' ? '25m' : m === 'short' ? '5m' : '15m'}
          </button>
        ))}
      </div>
      <div className="focus-clock">
        {mm}:{ss}
      </div>
      <div className="row" style={{ justifyContent: 'center', gap: 10 }}>
        <button className="primary" onClick={() => setRunning((r) => !r)}>
          {running ? <Pause size={16} /> : <Play size={16} />}
          {running ? tr('focus.pause') : tr('focus.start')}
        </button>
        <button className="chip" onClick={() => pickMode(mode)}>
          <RotateCw size={15} />
          {tr('focus.reset')}
        </button>
      </div>
      <h3>{tr('focus.ambient')}</h3>
      <div className="chips">
        {(['rain', 'brown', 'space'] as const).map((s) => (
          <button key={s} className={'chip' + (sound === s ? ' chosen' : '')} onClick={() => toggleSound(s)}>
            {sound === s ? <Volume2 size={14} /> : <VolumeX size={14} />}
            {tr('focus.' + s)}
          </button>
        ))}
      </div>
      <label className="entry">
        {tr('focus.volume')}
        <input
          type="range"
          min={0.05}
          max={0.9}
          step={0.05}
          value={vol}
          onChange={(e) => setVol(Number(e.target.value))}
        />
      </label>
      <small>{tr('focus.note')}</small>
    </>
  );
}
