/* Boomify kick voice: two opt-in versions, shared by live and offline rendering.
   Existing projects remain on 'classic'; new Drum Rack tracks start on 'punch'. */
(() => {
  'use strict';
  const STYLES = Object.freeze(['classic', 'punch', 'hardstyle']);
  const normalize = style => STYLES.includes(style) ? style : 'classic';

  function play(ac, dest, network, when, velocity, style, noiseProvider, pitchRatio=1, designer={}) {
    const vel = Math.max(0, Math.min(1, Number(velocity) || 0));
    if (!vel) return;
    if (normalize(style) === 'hardstyle') {
      const bound=(v,d,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):d;
      const hz=bound( designer.hz,55,20,180)*pitchRatio;
      const duration=bound(designer.decay,350,80,900)/1000;
      const punch=bound(designer.punch,65,0,100)/100;
      const drive=bound(designer.drive,65,0,100)/100;
      const sweep=bound(designer.sweep,12,0,36);
      const tail=ac.createOscillator(),env=ac.createGain(),shape=ac.createWaveShaper(),out=ac.createGain();
      tail.type='sine';tail.frequency.setValueAtTime(hz*2**(sweep/12),when);
      tail.frequency.exponentialRampToValueAtTime(hz,when+.055);
      env.gain.setValueAtTime(.0001,when);env.gain.linearRampToValueAtTime(.8,when+.008);
      env.gain.exponentialRampToValueAtTime(.0001,when+duration);
      const curve=new Float32Array(2048),k=1+drive*18;
      for(let i=0;i<curve.length;i++)curve[i]=Math.tanh(k*(2*i/(curve.length-1)-1))/Math.tanh(k);
      shape.curve=curve;shape.oversample='2x';out.gain.value=.55*vel;
      tail.connect(env);env.connect(shape);shape.connect(out);out.connect(dest);
      tail.start(when);tail.stop(when+duration+.01);
      if(punch>0){
        const o=ac.createOscillator(),g=ac.createGain();o.type='triangle';
        o.frequency.setValueAtTime(190,when);o.frequency.exponentialRampToValueAtTime(65,when+.045);
        g.gain.setValueAtTime(Math.max(.0001,.55*vel*punch),when);g.gain.exponentialRampToValueAtTime(.0001,when+.065);
        o.connect(g);g.connect(dest);o.start(when);o.stop(when+.07);
      }
      return;
    }
    if (normalize(style) === 'classic') {
      // Exact V2 classic voice: preserve the sound of legacy JSON and autosaves.
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(165*pitchRatio, when);
      o.frequency.exponentialRampToValueAtTime(45*pitchRatio, when + .16);
      g.gain.setValueAtTime(Math.max(.0001, .72 * vel), when);
      g.gain.exponentialRampToValueAtTime(.0001, when + .36);
      o.connect(g);g.connect(dest);o.start(when);o.stop(when + .38);
      return;
    }

    // 1. Rounded low-frequency body. Pitch glide for impact, then a sustained sub tail.
    const body = ac.createOscillator(), bodyGain = ac.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(178*pitchRatio, when);
    body.frequency.exponentialRampToValueAtTime(58*pitchRatio, when + .065);
    body.frequency.exponentialRampToValueAtTime(48*pitchRatio, when + .17);
    bodyGain.gain.setValueAtTime(.0001, when);
    bodyGain.gain.linearRampToValueAtTime(.78 * vel, when + .004);
    bodyGain.gain.exponentialRampToValueAtTime(.0001, when + .40);
    body.connect(bodyGain);bodyGain.connect(dest);body.start(when);body.stop(when + .42);

    // 2. Brief mid-frequency knock; provides definition on smaller speakers.
    const knock = ac.createOscillator(), knockGain = ac.createGain();
    knock.type = 'triangle';
    knock.frequency.setValueAtTime(135*pitchRatio, when);
    knock.frequency.exponentialRampToValueAtTime(67*pitchRatio, when + .047);
    knockGain.gain.setValueAtTime(.20 * vel, when);
    knockGain.gain.exponentialRampToValueAtTime(.0001, when + .066);
    knock.connect(knockGain);knockGain.connect(dest);knock.start(when);knock.stop(when + .069);

    // 3. Very short, high-passed noise transient. No samples/downloads needed.
    const click = ac.createBufferSource(), highpass = ac.createBiquadFilter(), clickGain = ac.createGain();
    click.buffer = noiseProvider(ac, network);
    highpass.type = 'highpass';highpass.frequency.value = 1900*pitchRatio;highpass.Q.value = .65;
    clickGain.gain.setValueAtTime(.12 * vel, when);
    clickGain.gain.exponentialRampToValueAtTime(.0001, when + .018);
    click.connect(highpass);highpass.connect(clickGain);clickGain.connect(dest);
    click.start(when);click.stop(when + .020);
  }

  window.BoomifyKicks = Object.freeze({STYLES,normalize,play});
})();
