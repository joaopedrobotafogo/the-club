# Gera a logo do The Club em alta (contornos tirados da arte original, relevo calculado). Uso: python scripts/logo.py public/brand/
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
S=3; W,H=2400,936; PAD=14
C=[(180,246),(645,245),(636,411),(296,414),(277,634),(638,631),(628,820),(98,827),(97,781),(53,782),(53,732),(6,732),(42,377),(84,376),(90,333),(128,332),(133,291),(174,290)]
L=[(695,245),(930,245),(930,633),(1181,631),(1185,819),(684,819)]
U=[(1222,247),(1446,247),(1462,634),(1548,634),(1525,247),(1736,246),(1778,730),(1734,731),(1738,777),(1694,777),(1697,820),(1322,819),(1322,777),(1276,777),(1276,731),(1230,730)]
B=[(1786,246),(2192,249),(2199,290),(2243,292),(2250,334),(2293,336),(2316,467),(2272,468),(2278,525),(2320,527),(2327,571),(2370,573),(2396,732),(2351,731),(2356,780),(2309,780),(2313,826),(1841,819)]
B1=[(2019,374),(2109,376),(2123,464),(2030,464)]; B2=[(2049,585),(2156,586),(2169,681),(2059,681)]
T=[(870,4),(1068,4),(1068,66),(1012,66),(1013,225),(927,225),(925,66),(870,66)]
Hh=[(1092,4),(1175,4),(1176,83),(1219,83),(1212,4),(1298,4),(1305,225),(1221,225),(1220,151),(1176,151),(1176,225),(1092,225)]
E=[(1322,4),(1498,4),(1500,64),(1410,64),(1411,88),(1472,88),(1474,139),(1412,139),(1414,164),(1505,164),(1508,225),(1332,225)]
BL=[(320,102),(782,98),(784,168),(317,172)]; BR=[(1598,99),(2050,105),(2060,173),(1603,167)]
hexc=lambda h:tuple(int(h[i:i+2],16) for i in(1,3,5)); mix=lambda a,b,t:tuple(round(x+(y-x)*t) for x,y in zip(a,b))
k=min((W-2*PAD)/W,(H-2*PAD)/H); ox=(W-W*k)/2; oy=PAD-4*k
P=lambda x,y:((x*k+ox)*S,(y*k+oy)*S)
def camada(letras,dy,g0,g1,topo,lado):
    im=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); d=ImageDraw.Draw(im); N=60
    sh=lambda p,t:(p[0]+(1200-p[0])*.06*t,p[1]+dy*t)
    ar=[]
    for letra in letras:
        for n,pol in enumerate(letra):
            area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(pol,pol[1:]+pol[:1])); q=pol if (area>0)==(n==0) else pol[::-1]
            for a,b in zip(q,q[1:]+q[:1]):
                nx,ny=b[1]-a[1],a[0]-b[0]; m=((a[0]+b[0])/2,(a[1]+b[1])/2); v=((1200-m[0])*.06,dy)
                if nx*v[0]+ny*v[1]>0: ar.append((a,b,abs(ny)>abs(nx)))
    for i in range(N,0,-1):
        t0,t1=(i-1)/N,i/N; perto=t1<=.4
        for a,b,baixo in ar:
            if baixo: c=mix(hexc('#c25f06'),hexc('#a94a03'),t0/.4) if perto else mix(hexc('#5f2503'),hexc('#421802'),(t0-.4)/.6)
            else: c=mix(hexc('#8a3a04'),hexc('#742d03'),t0/.4) if perto else mix(hexc('#3f1602'),hexc('#2a0e01'),(t0-.4)/.6)
            d.polygon([P(*sh(a,t0)),P(*sh(b,t0)),P(*sh(b,min(1,t1+.004))),P(*sh(a,min(1,t1+.004)))],fill=c+(255,))
    m=Image.new('L',im.size,0); md=ImageDraw.Draw(m)
    for letra in letras:
        md.polygon([P(*p) for p in letra[0]],fill=255)
        for f in letra[1:]: md.polygon([P(*p) for p in f],fill=0)
    y0,y1=P(0,g0)[1],P(0,g1)[1]; grad=Image.new('RGB',(1,H*S)); a,b=hexc('#ffc726'),hexc('#ffa908')
    for y in range(H*S): grad.putpixel((0,y),mix(a,b,min(1,max(0,(y-y0)/(y1-y0)))))
    im.paste(grad.resize(im.size),(0,0),m)
    def faixa(dx,dyy,cor,op):   # fio de luz por dentro da borda
        s=Image.new('L',m.size,0); s.paste(m,(round(dx*S),round(dyy*S))); f=ImageChops.subtract(m,s).point(lambda v:v*op//255); im.paste(Image.new('RGB',im.size,hexc(cor)),(0,0),f)
    faixa(-lado,0,'#ffdb62',255); faixa(lado,0,'#ffdb62',255); faixa(0,-lado*.5,'#ffbb3a',255); faixa(0,topo,'#ffeb94',255)
    return im
alto=camada([[BL],[BR]],72,100,172,8,6); the=camada([[T],[Hh],[E]],90,4,225,8,6); club=camada([[C],[L],[U],[B,B1,B2]],98,246,820,12,9)
tudo=Image.new('RGBA',club.size,(0,0,0,0))
for c in(alto,the,club): tudo.alpha_composite(c)
# contorno escuro uniforme (feito em 1/3 e ampliado: rápido e liso)
a=tudo.getchannel('A').resize((W,H),Image.BOX); o=a.point(lambda v:255 if v>100 else 0)
for _ in range(3): o=o.filter(ImageFilter.MaxFilter(5))
g=o.resize(tudo.size,Image.BICUBIC); base=Image.new('RGBA',tudo.size,hexc('#1a0a03')+(0,)); base.putalpha(g); base.alpha_composite(tudo)
out=base.resize((W,H),Image.LANCZOS); out.save(sys.argv[1]+'the-club-logo.png',optimize=True)
base.resize((800,312),Image.LANCZOS).save(sys.argv[1]+'the-club-logo-600.png',optimize=True)

