/* Boomify kick voice: two opt-in versions, shared by live and offline rendering.
   Existing projects remain on 'classic'; new Drum Rack tracks start on 'punch'. */
(() => {
  'use strict';
  const STYLES = Object.freeze(["classic","punch","hardstyle","jump","hardcore","frenchcore","uptempo","tribe","schranz","industrial","reverse"]);
  const normalize = style => STYLES.includes(style) ? style : 'classic';
  const profiles=Object.freeze({"jump":[65,240,45,25,19],"hardcore":[48,480,80,85,24],"frenchcore":[72,290,60,75,22],"uptempo":[90,210,85,98,30],"tribe":[53,340,30,30,10],"schranz":[49,270,85,55,18],"industrial":[43,430,70,95,28],"reverse":[58,320,35,45,14],"hardstyle":[55,350,65,65,12]});
  const fields=[['hz',20,180],['decay',80,900],['punch',0,100],['drive',0,100],['sweep',0,36]];
  function settings(style,custom={}){
    if(!Object.prototype.hasOwnProperty.call(profiles,style))return null;
    return Object.fromEntries(fields.map(([key,min,max],i)=>{const v=custom?.[key];return [key,Number.isFinite(v)?Math.max(min,Math.min(max,v)):profiles[style][i]];}));
  }

  function play(ac, dest, network, when, velocity, style, noiseProvider, pitchRatio=1, designer={}) {
    const vel = Math.max(0, Math.min(1, Number(velocity) || 0));
    if (!vel) return;
    if(style!=='hardstyle'&&Object.prototype.hasOwnProperty.call(profiles,style)){
      const {hz,decay,punch,drive,sweep}=settings(style,designer),duration=decay/1000,f=hz*pitchRatio;
      const o=ac.createOscillator(),env=ac.createGain(),shape=ac.createWaveShaper(),filter=ac.createBiquadFilter(),out=ac.createGain();
      o.type='sine';o.frequency.setValueAtTime(f*2**(sweep/12),when);o.frequency.exponentialRampToValueAtTime(f,when+.045);
      env.gain.setValueAtTime(.0001,when);env.gain.linearRampToValueAtTime(.8,when+.005);
      if(style==='reverse'){env.gain.exponentialRampToValueAtTime(.025,when+Math.min(.065,duration*.5));env.gain.linearRampToValueAtTime(.7,when+duration*.75);}
      else env.gain.exponentialRampToValueAtTime(.18,when+duration*.45);
      env.gain.exponentialRampToValueAtTime(.0001,when+duration);
      const curve=new Float32Array(4097),d=1+drive*.16;for(let i=0;i<curve.length;i++)curve[i]=drive===0?2*i/(curve.length-1)-1:Math.tanh(d*(2*i/(curve.length-1)-1))/Math.tanh(d);
      shape.curve=curve;shape.oversample='2x';filter.type='peaking';filter.frequency.value=Math.min(ac.sampleRate*.45,f*(style==='tribe'?2:style==='uptempo'?5:3));filter.Q.value=style==='tribe'?3:1.3;filter.gain.value=style==='tribe'?7:3;out.gain.value=.55*vel;
      o.connect(env);env.connect(shape);shape.connect(filter);filter.connect(out);out.connect(dest);o.start(when);o.stop(when+duration+.02);
      if(punch>0){const knock=ac.createOscillator(),kg=ac.createGain();knock.type='triangle';knock.frequency.setValueAtTime(f*5,when);knock.frequency.exponentialRampToValueAtTime(f*1.5,when+.035);kg.gain.setValueAtTime(.003*punch*vel,when);kg.gain.exponentialRampToValueAtTime(.0001,when+.055);knock.connect(kg);kg.connect(dest);knock.start(when);knock.stop(when+.06);}
      if(punch>0&&['schranz','industrial','uptempo'].includes(style)){const n=ac.createBufferSource(),hp=ac.createBiquadFilter(),ng=ac.createGain();n.buffer=noiseProvider(ac,network);hp.type='highpass';hp.frequency.value=1800;ng.gain.setValueAtTime(.14*vel*punch/profiles[style][2],when);ng.gain.exponentialRampToValueAtTime(.0001,when+.035);n.connect(hp);hp.connect(ng);ng.connect(dest);n.start(when);n.stop(when+.04);}return;
    }
    if (normalize(style) === 'hardstyle') {
      const p=settings('hardstyle',designer),hz=p.hz*pitchRatio,duration=p.decay/1000,punch=p.punch/100,drive=p.drive/100,sweep=p.sweep;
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

  window.BoomifyKicks = Object.freeze({STYLES,normalize,settings,play});
})();
