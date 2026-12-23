from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
FP='/opt/deckbuild/fonts/ArchivoBlack-Regular.ttf'
f=TTFont(FP); gs=f.getGlyphSet(); cmap=f.getBestCmap(); upm=f['head'].unitsPerEm
H=232; size=230; s=size/upm; skew=0.21
def glyph(ch, x0):
    g=gs[cmap[ord(ch)]]
    pen=SVGPathPen(gs)
    # font y up -> svg y down, baseline 200, skew x by y
    base=198
    tp=TransformPen(pen,(s, 0, s*skew*-1*-1, -s, x0, base))  # (xx, xy, yx, yy, dx, dy): x' = s*x + s*skew*y
    g.draw(tp)
    return pen.getCommands(), g.width*s
x=14; paths=[]
for ch,grad in (('M','mqA'),('Q','mqB')):
    d,w=glyph(ch,x); paths.append((d,grad)); x+=w-4
W=round(x+40)
defs='<defs><linearGradient id="mqA" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="215"><stop offset="0" stop-color="#4fb3ff"/><stop offset="0.55" stop-color="#1f6fe0"/><stop offset="1" stop-color="#0a3f9c"/></linearGradient><linearGradient id="mqB" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="230"><stop offset="0" stop-color="#ffc94f"/><stop offset="0.6" stop-color="#ff8a1f"/><stop offset="1" stop-color="#e2580b"/></linearGradient></defs>'
body=''.join(f'<path fill="url(#{g})" d="{d}"/>' for d,g in paths)
sym=f'<symbol id="neweLogo" viewBox="0 0 {W} {H}">{defs}{body}</symbol>'
open('symbol.txt','w').write(sym); open('vb.txt','w').write(f'0 0 {W} {H}')
print(W)
# favicon
fav=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">{defs}{body}</svg>'
open('mq_logo.svg','w').write(fav)
