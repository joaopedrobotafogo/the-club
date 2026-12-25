# Gera a logo do The Club em alta (mesmo desenho da arte original, com letras retas). Uso: python scripts/logo.py public/brand/
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
S=3; W,H=2400,936; PAD=14
# letras numa grade reta (nada inclinado): cada casa tem 44 px no CLUB e 22 px no THE
g=lambda x0,y0,u,pts:[(x0+x*u,y0+y*u) for x,y in pts]
CY=262
C=g(56,CY,44,[(2,0),(13,0),(13,4),(5,4),(5,8),(13,8),(13,12),(2,12),(2,11),(1,11),(1,10),(0,10),(0,2),(1,2),(1,1),(2,1)])
L=g(56+14*44,CY,44,[(0,0),(5,0),(5,8),(11,8),(11,12),(0,12)])
U=g(56+26*44,CY,44,[(0,0),(5,0),(5,8),(7,8),(7,0),(12,0),(12,10),(11,10),(11,11),(10,11),(10,12),(2,12),(2,11),(1,11),(1,10),(0,10)])
BX=56+39*44
B=g(BX,CY,44,[(0,0),(10,0),(10,1),(11,1),(11,2),(12,2),(12,5),(11,5),(11,6),(12,6),(12,7),(13,7),(13,10),(12,10),(12,11),(11,11),(11,12),(0,12)])
B1=g(BX,CY,44,[(5,3),(7,3),(7,5),(5,5)]); B2=g(BX,CY,44,[(5,7),(8,7),(8,9),(5,9)])
TX=1200-31*11
T=g(TX,4,22,[(0,0),(10,0),(10,3),(7,3),(7,10),(3,10),(3,3),(0,3)])
Hh=g(TX+11*22,4,22,[(0,0),(4,0),(4,4),(6,4),(6,0),(10,0),(10,10),(6,10),(6,7),(4,7),(4,10),(0,10)])
E=g(TX+22*22,4,22,[(0,0),(9,0),(9,3),(4,3),(4,4),(8,4),(8,6),(4,6),(4,7),(9,7),(9,10),(0,10)])
BL=[(300,104),(776,104),(776,176),(300,176)]; BR=[(2400-x,y) for x,y in BL]
hexc=lambda h:tuple(int(h[i:i+2],16) for i in(1,3,5)); mix=lambda a,b,t:tuple(round(x+(y-x)*t) for x,y in zip(a,b))
k=min((W-2*PAD)/W,(H-2*PAD)/H); ox=(W-W*k)/2; oy=(H-(4+CY+12*44+112)*k)/2
P=lambda x,y:((x*k+ox)*S,(y*k+oy)*S)
def camada(letras,dy,g0,g1,topo,lado):
    im=Image.new('RGBA',(W*S,H*S),(0,0,0,0)); d=ImageDraw.Draw(im); N=60
    sh=lambda p,t:(p[0],p[1]+dy*t)
    ar=[]
    for letra in letras:
        for n,pol in enumerate(letra):
            area=sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(pol,pol[1:]+pol[:1])); q=pol if (area>0)==(n==0) else pol[::-1]
            for a,b in zip(q,q[1:]+q[:1]):
                nx,ny=b[1]-a[1],a[0]-b[0]
                if ny>0: ar.append((a,b,abs(ny)>abs(nx)))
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
alto=camada([[BL],[BR]],74,104,176,8,6); the=camada([[T],[Hh],[E]],92,4,224,8,6); club=camada([[C],[L],[U],[B,B1,B2]],112,CY,CY+528,12,9)
tudo=Image.new('RGBA',club.size,(0,0,0,0))
for c in(alto,the,club): tudo.alpha_composite(c)
# contorno escuro uniforme (feito em 1/3 e ampliado: rápido e liso)
a=tudo.getchannel('A').resize((W,H),Image.BOX); o=a.point(lambda v:255 if v>100 else 0)
for _ in range(3): o=o.filter(ImageFilter.MaxFilter(5))
g=o.resize(tudo.size,Image.BICUBIC); base=Image.new('RGBA',tudo.size,hexc('#1a0a03')+(0,)); base.putalpha(g); base.alpha_composite(tudo)
out=base.resize((W,H),Image.LANCZOS); out.save(sys.argv[1]+'the-club-logo.png',optimize=True)
base.resize((800,312),Image.LANCZOS).save(sys.argv[1]+'the-club-logo-600.png',optimize=True)

