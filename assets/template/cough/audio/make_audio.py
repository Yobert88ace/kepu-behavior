"""Create original non-musical foley and a quiet train ambience for the film."""
from pathlib import Path
import json
import subprocess
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

ROOT=Path(__file__).resolve().parent
SR=48000
N=int(33.6*SR)
RNG=np.random.default_rng(261222)

def filt(x,lo=None,hi=None,order=3):
    if lo and hi: sos=butter(order,[lo,hi],btype='bandpass',fs=SR,output='sos')
    elif lo: sos=butter(order,lo,btype='highpass',fs=SR,output='sos')
    else: sos=butter(order,hi,btype='lowpass',fs=SR,output='sos')
    return sosfilt(sos,x)

def noise(n,lo,hi): return filt(RNG.standard_normal(n),lo,hi)

def env(n,atk=.01,rel=.06):
    e=np.ones(n)
    a=min(n,int(atk*SR));r=min(n,int(rel*SR))
    if a:e[:a]=np.linspace(0,1,a)
    if r:e[-r:]=np.linspace(1,0,r)
    return e

def place(dst,t,signal,vol=1,pan=0):
    i=int(round(t*SR));n=min(len(signal),N-i)
    if n<=0:return
    dst[i:i+n,0]+=signal[:n]*vol*np.sqrt((1-pan)/2)
    dst[i:i+n,1]+=signal[:n]*vol*np.sqrt((1+pan)/2)

def sweep(d=.29,lo=120,hi=5000,amp=.30):
    n=int(d*SR);z=noise(n,lo,hi)
    t=np.linspace(0,1,n)
    e=(np.sin(np.pi*t)**1.2)*(1-.4*t)
    return z*e*amp

def click(d=.12,amp=.28):
    n=int(d*SR);t=np.arange(n)/SR
    z=noise(n,170,3600)*np.exp(-t*35)
    return z*env(n,.002,.045)*amp

def cough_clips():
    """Load three audited single coughs and align each audible onset to its cue."""
    source=ROOT/'Cough_1.ogg'
    result=subprocess.run(['ffmpeg','-v','error','-i',str(source),'-vn','-ac','1','-ar',str(SR),'-f','f32le','pipe:1'],capture_output=True,check=True)
    recording=np.frombuffer(result.stdout,dtype='<f4')
    clips=[]
    for start,end in [(2.330,2.630),(4.497,4.820),(5.641,5.940)]:
        clip=recording[int(start*SR):int(end*SR)].astype(np.float64).copy()
        if len(clip)<int(.25*SR):raise ValueError('Cough source segment too short')
        block=max(1,int(.003*SR))
        level=np.sqrt(np.mean(clip[:len(clip)//block*block].reshape(-1,block)**2,axis=1))
        onset=int(np.argmax(level>max(.014,float(level.max())*.065))*block)
        # Keep a little leading air while placing the main onset on the visual cue.
        clip=clip[max(0,onset-int(.008*SR)):]
        clip*=env(len(clip),.006,.035)
        peak=float(np.max(np.abs(clip)))
        if peak<.001:raise ValueError('Cough source segment is silent')
        clips.append(clip*.21/peak)
    return clips

def locate():
    n=int(.115*SR);t=np.arange(n)/SR
    tap=noise(n,800,4200)*np.exp(-t*60)*.12
    spring=np.sin(2*np.pi*(420*t+180*t*t))*np.exp(-t*45)*.075
    return (tap+spring)*env(n,.002,.018)

def glass_tick():
    n=int(.18*SR);t=np.arange(n)/SR
    return (np.sin(2*np.pi*1180*t)+.2*np.sin(2*np.pi*2380*t))*np.exp(-t*36)*env(n,.002,.035)*.055

def transition():
    n=int(.34*SR);t=np.arange(n)/SR
    raw=noise(n,170,4900)
    # Noise rises through the stereo field and finishes with a soft bass thud.
    thud=np.sin(2*np.pi*(75*t-25*t*t))*np.exp(-np.maximum(t-.20,0)*35)*(t>.20)
    return raw*np.sin(np.pi*t/.34)**1.4*.16+thud*.14*env(n,.003,.04)

def failure():
    n=int(.30*SR);t=np.arange(n)/SR
    phase=2*np.pi*(590*t-650*t*t)
    spring=np.sin(phase)*np.exp(-t*12)*.11
    return (spring+noise(n,330,2200)*np.exp(-t*30)*.07)*env(n,.002,.055)

def shutter():
    n=int(.19*SR);out=np.zeros(n)
    a=click(.065,.36);b=click(.058,.28)
    out[:len(a)]+=a
    start=int(.073*SR);out[start:start+len(b)]+=b
    return out

def confirm():
    n=int(.25*SR);t=np.arange(n)/SR
    phase=2*np.pi*(620*t+1150*t*t)
    return (np.sin(phase)*.075+noise(n,1700,6800)*.03)*np.exp(-t*17)*env(n,.002,.06)

def fabric(d=.18):return sweep(d,600,4000,.15)

def write(name,x):wavfile.write(ROOT/name,SR,x.astype(np.float32))

def eburl(path):
    p=subprocess.run(['ffmpeg','-hide_banner','-i',str(path),'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True,encoding='utf8',errors='replace')
    import re
    s=p.stderr
    vals=re.findall(r'I:\s+(-?\d+(?:\.\d+)?) LUFS',s)
    peaks=re.findall(r'Peak:\s+(-?\d+(?:\.\d+)?) dBFS',s)
    return (float(vals[-1]),float(peaks[-1])) if vals and peaks else None

def main():
    ambience=np.zeros((N,2),np.float64)
    foley=np.zeros_like(ambience)
    feedback=np.zeros_like(ambience)
    t=np.arange(N)/SR
    # Nonperiodic low cabin motion, cut down during each reveal.
    rumble=noise(N,24,115)*.11
    cabin=noise(N,210,1300)*.008
    movement=(.58+.14*np.sin(t*.38))
    movement*=np.where((t>8.35)&(t<12.1),.22,1)
    movement*=np.where((t>24.8)&(t<29.25),.85,1)
    ambience[:,0]=(rumble+cabin)*movement
    ambience[:,1]=(rumble*.94+cabin*.89)*movement
    for tm in [.55,1.98,2.90,5.82,13.53,16.72,25.90,26.96,28.3,32.15]:place(ambience,tm,click(.09,.06),.35,pan=(-.2 if tm<15 else .2))
    # Alternate separate real single coughs, keeping the audible onset on the visual cue.
    coughs=cough_clips()
    for idx,(tm,v) in enumerate([(.8,.90),(1.28,.82),(4.8,.40),(9.2,1.0),(20.55,.7),(25.62,.80),(30.0,.67),(30.48,.60)]):place(foley,tm-.008,coughs[idx%3],v)
    for tm,v in [(2.90,.65),(26.96,.7),(32.15,.55)]:place(foley,tm,click(.15,.43),v,.15)
    for tm in [1.93,15.1,17.2,19.35,22.23,28.42]:place(foley,tm,fabric(.20),.58)
    place(foley,23.45,sweep(.85,500,6500,.09),.38)
    for tm,pan in [(0,-.55),(.21,0),(.42,.55),(8.8,-.5),(9.6,.35)]:place(feedback,tm,locate(),.9,pan)
    for tm in [12.1,13.1,14.1]:place(feedback,tm,glass_tick(),.93)
    for tm,pan in [(4.1,-.5),(8.4,-.4),(12.1,.35),(25,-.45),(29.2,.5)]:place(feedback,tm-.20,transition(),.48,pan)
    for tm in [6.3,10.4,18.35,22.23]:place(feedback,tm,locate(),.55,.2)
    place(feedback,3.20,failure(),1.0,.15)
    place(feedback,11.0,shutter(),1.1)
    place(feedback,32.35,confirm(),1.0,.25)
    for tm in [2.90,27.7]:place(feedback,tm,click(.12,.30),.6)
    for arr in [ambience,foley,feedback]:
        arr[:int(.05*SR)]*=np.linspace(0,1,int(.05*SR))[:,None]
        arr[-int(.45*SR):]*=np.linspace(1,0,int(.45*SR))[:,None]
    raw=ambience+foley+feedback
    # Iteratively target broadcast-style short-video loudness while retaining peaks.
    write('mix_raw.wav',raw)
    measured=eburl(ROOT/'mix_raw.wav')
    gain=10**((-19.5-measured[0])/20) if measured else 2.0
    mix=raw*gain
    peak=np.max(np.abs(mix))
    if peak>.78:mix=np.tanh(mix/.78)*.78
    write('ambience.wav',ambience*gain)
    write('foley.wav',foley*gain)
    write('feedback.wav',feedback*gain)
    write('mix.wav',mix)
    # 240 envelope measurements per second, driven by actual mixed signal.
    block=SR//240
    mono=np.max(abs(mix),axis=1)
    wave=mono.reshape(-1,block).max(axis=1)
    scale=np.percentile(wave,99.4)
    wave=np.clip(wave/max(scale,.001),0,1)
    (ROOT/'wave.json').write_text(json.dumps([round(float(v),4) for v in wave],separators=(',',':')),encoding='utf8')
    print('raw',measured,'mix',eburl(ROOT/'mix.wav'),'wave samples',len(wave))

if __name__=='__main__':main()
