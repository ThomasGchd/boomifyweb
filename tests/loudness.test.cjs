const {test}=require('node:test'),assert=require('node:assert/strict');
const {kCoefficients,integratedLoudness:measure}=require('../render-tools.js');
const near=(a,b,tol=.03)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
function buffer(rate,left,right){return {sampleRate:rate,length:left.length,numberOfChannels:2,getChannelData:i=>i?right:left};}
function tone(rate,seconds,amplitude=1){return Float32Array.from({length:Math.round(rate*seconds)},(_,i)=>amplitude*Math.sin(2*Math.PI*997*i/rate));}
test('48 kHz coefficients match ITU reference',()=>{const [s,h]=kCoefficients(48000),ref=[1.53512485958697,-2.69169618940638,1.19839281085285,-1.69065929318241,.73248077421585];s.forEach((v,i)=>near(v,ref[i],1e-10));near(h[3],-1.99004745483398,1e-10);near(h[4],.99007225036621,1e-10);});
test('reference 997 Hz at full scale one channel is -3.01 LUFS, stereo +3.01',()=>{for(const rate of [44100,48000]){const x=tone(rate,2),z=new Float32Array(x.length);near(measure(buffer(rate,x,z)),-3.01);near(measure(buffer(rate,x,x)),0);}});
test('6 dB level difference remains 6 dB loudness',()=>{const rate=44100,x=tone(rate,1,.5),y=tone(rate,1,.5*10**(-6/20));near(measure(buffer(rate,x,x))-measure(buffer(rate,y,y)),6,.01);});
test('silence and signals under absolute gate report minus infinity; short render unavailable',()=>{const rate=44100,z=new Float32Array(rate),low=tone(rate,1,1e-5);assert.equal(measure(buffer(rate,z,z)),-Infinity);assert.equal(measure(buffer(rate,low,low)),-Infinity);assert.equal(measure(buffer(rate,z.subarray(0,100),z.subarray(0,100))),null);});
test('relative gate rejects long quiet portions instead of averaging all silence',()=>{const rate=44100,loud=tone(rate,4,.5),x=new Float32Array(rate*12);x.set(loud);x.set(tone(rate,8,.005),loud.length);const baseline=measure(buffer(rate,loud,loud));near(measure(buffer(rate,x,x)),baseline,.3);});
test('partial ending block is ignored and inputs unchanged',()=>{const rate=48000,x=tone(rate,.4,.5),y=new Float32Array(rate*.45);y.set(x);y.fill(1,x.length);near(measure(buffer(rate,x,x)),measure(buffer(rate,y,y)),1e-8);assert.equal(y.at(-1),1);});
