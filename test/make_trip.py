import os, random, math, subprocess, sys, datetime as dt
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
random.seed(7); np.random.seed(7)
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
PLACES = [("coast", 36.60, -121.89), ("mountains", 37.74, -119.59), ("city", 37.78, -122.41)]
DAYPLACE = [0,0,1,1,1,2,2]
START = dt.datetime(2024,7,12)
PAL = {"coast":[(120,180,230),(40,110,160),(225,205,160)],"mountains":[(150,190,235),(60,110,70),(90,90,90)],"city":[(170,190,210),(110,110,120),(200,160,120)]}
def scene(w,h,place,kind,rng,blur=0,expo=1.0,shift=(0,0)):
    sky,mid,gr = PAL[place]
    a = np.zeros((h,w,3),np.float32)
    hz = int(h*rng.uniform(.35,.6))
    for c in range(3):
        a[:hz,:,c] = np.linspace(sky[c]*1.1, sky[c]*0.8, hz)[:,None]
        a[hz:,:,c] = np.linspace(mid[c], gr[c], h-hz)[:,None]
    im = Image.fromarray(np.clip(a,0,255).astype(np.uint8)); d = ImageDraw.Draw(im)
    sx,sy = shift
    for _ in range(rng.randint(6,14)):
        x=rng.randint(0,w); y=rng.randint(hz-80,h); s=rng.randint(30,160)
        col=tuple(int(v*rng.uniform(.5,1.1)) for v in gr)
        d.rectangle([x+sx,y+sy,x+s+sx,y+s//2+sy],fill=col)
    if kind in ("portrait","candid"):
        n = rng.randint(2,4) if kind=="portrait" else rng.randint(1,3)
        fs = int(min(w,h)*(0.16 if kind=="portrait" else 0.07))
        for i in range(n):
            cx = int(w*(0.3+0.4*i/max(1,n-1)))+sx + rng.randint(-20,20); cy=int(h*(0.45 if kind=="portrait" else 0.6))+sy
            skin = rng.choice([(224,172,138),(198,134,96),(141,85,56),(236,188,160)])
            d.rectangle([cx-fs*0.7,cy+fs*0.8,cx+fs*0.7,cy+fs*2.6],fill=rng.choice([(200,60,60),(40,90,170),(240,200,40),(250,250,250)]))
            d.ellipse([cx-fs*0.55,cy-fs*0.7,cx+fs*0.55,cy+fs*0.75],fill=skin)
            d.ellipse([cx-fs*0.6,cy-fs*0.85,cx+fs*0.6,cy-fs*0.2],fill=(50,35,25))
            d.ellipse([cx-fs*.25,cy-fs*.1,cx-fs*.1,cy+fs*.05],fill=(30,30,30)); d.ellipse([cx+fs*.1,cy-fs*.1,cx+fs*.25,cy+fs*.05],fill=(30,30,30))
            d.arc([cx-fs*.25,cy+fs*.1,cx+fs*.25,cy+fs*.45],20,160,fill=(120,40,40),width=max(2,fs//20))
    if kind=="detail":
        im = im.filter(ImageFilter.GaussianBlur(12)); d=ImageDraw.Draw(im)
        cx,cy=w//2+sx,h//2+sy; r=int(min(w,h)*.22)
        for k in range(18):
            ang=k*math.pi/9; d.ellipse([cx+math.cos(ang)*r*.6-r*.35,cy+math.sin(ang)*r*.6-r*.35,cx+math.cos(ang)*r*.6+r*.35,cy+math.sin(ang)*r*.6+r*.35],fill=(240,120+k*5,60),outline=(90,30,10),width=3)
        d.ellipse([cx-r*.3,cy-r*.3,cx+r*.3,cy+r*.3],fill=(250,210,40),outline=(80,60,0),width=4)
    arr = np.asarray(im).astype(np.float32)
    arr += np.random.normal(0,6,arr.shape)  # sensor texture
    arr *= expo
    im = Image.fromarray(np.clip(arr,0,255).astype(np.uint8))
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur))
    return im
def rat(x): return (int(round(x*1e6)),1000000)
def save(im, path, t=None, place=None, orient=1):
    ex = Image.Exif()
    if orient!=1: ex[0x0112]=orient
    if t:
        ex[0x0132]=t.strftime("%Y:%m:%d %H:%M:%S")
        ex.get_ifd(0x8769)[0x9003]=t.strftime("%Y:%m:%d %H:%M:%S")
    if place:
        _,lat,lon = place; lat+=random.uniform(-.05,.05); lon+=random.uniform(-.05,.05)
        def dms(v):
            v=abs(v); d=int(v); m=int((v-d)*60); s=((v-d)*60-m)*60; from fractions import Fraction as F; return (F(d),F(m),F(int(s*100),100))
        g = ex.get_ifd(0x8825); g[1]='N' if lat>=0 else 'S'; g[2]=dms(lat); g[3]='E' if lon>=0 else 'W'; g[4]=dms(lon)
    im.save(path, "JPEG", quality=88, exif=ex.tobytes())
    if t: os.utime(path,(t.timestamp(),t.timestamp()))
n=0; seqno=4100; stats={"burst":0,"noexif":0,"rot":0}
files=[]
for day in range(7):
    place = PLACES[DAYPLACE[day]]; rng=random.Random(day*31)
    t = START + dt.timedelta(days=day, hours=8, minutes=rng.randint(0,40))
    scenes = 11
    for sc in range(scenes):
        kind = rng.choice(["portrait","candid","candid","scenery","scenery","detail"])
        if day==3 and kind in ("portrait",): kind="scenery"   # day 4: only one family photo
        if day==3 and sc==5: kind="portrait"
        portrait = rng.random()<0.35
        w,h = (1200,1600) if portrait else (1600,1200)
        mode = rng.choice(["burst","similar","single","single","burst"]) if not (day==3 and sc==5) else "single"
        cnt = {"burst":rng.randint(4,7),"similar":3,"single":1}[mode]
        if mode=="burst": stats["burst"]+=1
        srng = random.Random(day*1000+sc)
        for k in range(cnt):
            seqno+=1; n+=1
            blur = 0 if k==cnt//2 else (srng.uniform(1.5,4) if mode=="burst" else srng.uniform(0,1.2))
            if mode=="single" and srng.random()<0.12: blur=5
            expo = srng.uniform(.75,1.15) if srng.random()<.8 else srng.choice([.35,1.6])
            shift=(k*6,k*3) if mode=="burst" else (k*40,k*10)
            im = scene(w,h,place[0],kind,random.Random(day*1000+sc),blur,expo,shift)
            tt = t + dt.timedelta(seconds=(k*0.4 if mode=="burst" else k*25))
            name=f"IMG_{seqno}.JPG"; path=os.path.join(OUT,name)
            orient=1
            if portrait and srng.random()<0.5:  # stored sideways with EXIF rotate tag, like phones do
                im = im.transpose(Image.Transpose.ROTATE_90); orient=6; stats["rot"]+=1
            noexif = (day in (2,5) and sc in (2,3) and k==0)
            if noexif: stats["noexif"]+=1; save(im,path,None,None,orient); os.utime(path,(dt.datetime(2024,8,1,10,0).timestamp(),)*2)
            else: save(im,path,tt,place,orient)
            files.append(name)
        t += dt.timedelta(minutes=rng.randint(35,75))
# a few without any metadata at all (messaging app copies)
for i in range(4):
    n+=1; im=scene(1280,960,"city","candid",random.Random(900+i)); p=os.path.join(OUT,f"WhatsApp Image 2024-07-17 at 13.{10+i}.0{i}.jpeg"); im.save(p,"JPEG",quality=80)
for i in range(3):
    n+=1; im=scene(1080,1080,"coast","scenery",random.Random(950+i)); p=os.path.join(OUT,f"edited_{i}.jpg"); im.save(p,"JPEG",quality=80); os.utime(p,(dt.datetime(2024,7,13,18,0).timestamp(),)*2)
print("photos",n,stats)
# videos
v=0
for day in range(7):
    place=PLACES[DAYPLACE[day]]
    for k in range(3 if day in (0,2,4,6) else 2):
        if v>=20: break
        v+=1; vert = v%3==0
        w,h=(720,1280) if vert else (1280,720)
        base=scene(w+400,h,place[0],random.choice(["candid","scenery","portrait"]),random.Random(5000+v))
        bp=f"/tmp/vbase{v}.png"; base.save(bp)
        t=START+dt.timedelta(days=day,hours=10+k*3,minutes=7)
        dur=random.choice([4,5,6,8,10])
        ext = "MOV" if v%2 else "mp4"
        out=os.path.join(OUT,f"VID_{v:03d}.{ext}")
        lat=place[1]+random.uniform(-.03,.03); lon=place[2]+random.uniform(-.03,.03)
        cmd=["ffmpeg","-y","-loglevel","error","-loop","1","-i",bp,"-f","lavfi","-i",f"sine=frequency={300+v*20}:sample_rate=44100","-t",str(dur),
             "-vf",f"crop={w}:{h}:'t*30':0,format=yuv420p","-r","30","-c:v","libx264","-preset","veryfast","-crf","26","-c:a","aac","-b:a","96k",
             "-metadata",f"creation_time={t.strftime('%Y-%m-%dT%H:%M:%S')}Z","-metadata",f"location={lat:+.4f}{lon:+.4f}/",out]
        subprocess.run(cmd,check=True)
        os.utime(out,(t.timestamp(),)*2)
print("videos",v)
