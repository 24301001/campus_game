/* Short race cues synthesized locally with Web Audio. */
var raceAudio = (function () {
  var Context = window.AudioContext || window.webkitAudioContext;
  var button = document.getElementById('raceSound');
  var preferenceKey = 'track-sound-muted';
  var muted = false;
  try { muted = localStorage.getItem(preferenceKey) === '1'; } catch (err) { }
  button.hidden = !Context;

  var ctx, master, noiseBuffer;
  var latestStep = -Infinity;

  function showPreference() {
    button.textContent = muted ? '音效：关' : '音效：开';
    button.setAttribute('aria-pressed', String(!muted));
  }
  showPreference();

  function unlock() {
    if (muted || !Context) return;
    try {
      if (!ctx) {
        ctx = new Context();
        master = ctx.createGain();
        master.gain.value = 0.30;
        master.connect(ctx.destination);
        noiseBuffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.24), ctx.sampleRate);
        var samples = noiseBuffer.getChannelData(0);
        for (var i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume().catch(function () {});
    } catch (err) {
      button.hidden = true;
    }
  }

  button.addEventListener('click', function () {
    muted = !muted;
    try { localStorage.setItem(preferenceKey, muted ? '1' : '0'); } catch (err) { }
    showPreference();
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.30, ctx.currentTime, 0.008);
    if (!muted) unlock();
  });

  function audible() {
    return !muted && ctx && ctx.state === 'running';
  }

  function emit(source, input, at, span, volume, pan) {
    var envelope = ctx.createGain();
    var floor = 0.0001;
    envelope.gain.setValueAtTime(floor, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + 0.004);
    envelope.gain.exponentialRampToValueAtTime(floor, at + span);
    input.connect(envelope);
    var panner = null;
    if (pan && ctx.createStereoPanner) {
      panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      envelope.connect(panner);
      panner.connect(master);
    } else envelope.connect(master);
    source.onended = function () {
      source.disconnect();
      if (input !== source) input.disconnect();
      envelope.disconnect();
      if (panner) panner.disconnect();
    };
    source.start(at);
    source.stop(at + span);
  }

  function tone(at, pitch, endPitch, span, volume, wave, pan) {
    var oscillator = ctx.createOscillator();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(pitch, at);
    oscillator.frequency.exponentialRampToValueAtTime(endPitch, at + span);
    emit(oscillator, oscillator, at, span, volume, pan);
  }

  function noise(at, low, high, span, volume, pan) {
    var source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(high, at);
    filter.frequency.exponentialRampToValueAtTime(low, at + span);
    source.connect(filter);
    emit(source, filter, at, span, volume, pan);
  }

  return {
    unlock: unlock,
    count: function (number) {
      if (!audible()) return;
      var pitch = number === 1 ? 622 : 466;
      tone(ctx.currentTime, pitch, pitch, 0.13, 0.19, 'sine');
    },
    gun: function () {
      if (!audible()) return;
      var now = ctx.currentTime;
      noise(now, 410, 2500, 0.18, 0.63);
      tone(now, 185, 52, 0.16, 0.43, 'triangle');
    },
    step: function (side, speed, type) {
      if (!audible()) return;
      var now = ctx.currentTime;
      if (now - latestStep < 0.075) return;
      latestStep = now;
      var effort = Math.min(speed / 28, 1);
      var weight = type === 'stumble' ? 1.6 : (type === 'auto' ? 0.58 : 1);
      var width = side * 0.24;
      noise(now, 260, 980 + 420 * effort, 0.083, (0.20 + effort * 0.10) * weight, width);
      tone(now, 125 + (side > 0 ? 9 : 0), 52, 0.075, 0.14 * weight, 'sine', width);
      if (type === 'stumble') noise(now + 0.054, 310, 1150, 0.12, 0.25, width);
    },
    finish: function (win) {
      if (!audible()) return;
      var now = ctx.currentTime;
      var notes = win ? [523.25, 659.25, 783.99, 1046.50] : [392, 329.63, 293.66];
      notes.forEach(function (pitch, i) {
        tone(now + i * 0.085, pitch, pitch, i === notes.length - 1 ? 0.24 : 0.13,
          0.21, 'triangle');
      });
    }
  };
})();

