"""Generate original seamless bark colours and height relief for the tour."""
from pathlib import Path
import numpy as np
from PIL import Image

rng = np.random.default_rng(4881)
size = 512
y,x = np.indices((size,size))/size

def noise(u,v,h,w):
    z=rng.standard_normal((h,w))
    a,b=u*w,v*h
    i,j=np.floor(a).astype(int),np.floor(b).astype(int)
    f,g=a-i,b-j
    f,g=f*f*(3-2*f),g*g*(3-2*g)
    def row(k):
        return z[k%h,i%w]*(1-f)+z[k%h,(i+1)%w]*f
    return row(j)*(1-g)+row(j+1)*g

def ramp(x):
    return np.clip(x,0,1)[...,None]

def write(name,col):
    Image.fromarray(np.clip(col,0,255).astype('uint8')).save(
        Path(__file__).with_name(name+'.webp'),quality=86,method=5)

u=x+.028*noise(x,y,4,7)+.009*noise(x,y,12,17)+.004*noise(x,y,32,43)
v=y+.04*noise(x,y,4,9)+.009*noise(x,y,25,28)
fine=noise(u,v,90,164)
grain=rng.standard_normal(x.shape)
# Patches of cream-green new skin, curling edges and deeper red outer bark.
a=noise(u,v,6,14)+.35*noise(u,v,19,34)+.16*fine
m=np.array([193,88,44])+ramp(a+.29)*[43,54,33]
m+=ramp((a-.8)*10)*[6,63,51]-ramp((.08-abs(a-.8))*15)*[63,58,46]
m-=ramp((-a-1)*6)*[64,33,17]
m+=(6*grain+6*fine+9*noise(u,v,3,57))[...,None]
write('arbutus',m)
