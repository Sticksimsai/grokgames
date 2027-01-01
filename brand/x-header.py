from playwright.sync_api import sync_playwright
R='/home/claude/grokgames'; MARK=open(R+'/public/mark.svg').read()
# world, frame, x of the subject in the 1920-wide frame, caption
SH=[('mars','/tmp/p/f/mars/110.jpg',1270,'Mars'),('neon','/tmp/p/f/neon/110.jpg',1500,'Neon city'),('orbit','/tmp/p/f/orbit/30.jpg',1560,'Orbit'),('reef','/tmp/p/f/reef/110.jpg',1330,'Deep reef'),('ice','/tmp/p/f/ice/110.jpg',1300,'Ice moon'),('meadow','/tmp/p/f/ban/2.jpg',1165,'Meadow')]
def page(w,h,slab,lock):
  n=len(SH); x0=w*slab; area=w-x0; k=.13*h; pw=(area+k/2)/n; gap=w*.0028; sc=h*1.04/1080; iw=1920*sc; ps=''
  for i,(o,src,cx,cap) in enumerate(SH):
    left=x0+i*pw-k/2-k/2; wd=pw+k; last=i==n-1
    poly=f"polygon({k}px 0,{'100%' if last else f'calc(100% - {gap}px)'} 0,{'100%' if last else f'calc(100% - {k+gap}px)'} 100%,0 100%)"
    fx=wd/2-cx*sc
    ps+=f'<div style="position:absolute;top:0;height:{h}px;left:{left}px;width:{wd + (k if last else 0)}px;clip-path:{poly};background:#111 url(file://{src}) {fx}px 50%/{iw}px auto no-repeat;filter:saturate(.84) contrast(1.05)"><i style="position:absolute;left:0;right:0;bottom:0;height:34%;background:linear-gradient(transparent,rgba(0,0,0,.62))"></i><b style="position:absolute;left:{k*.28+w*.006}px;bottom:{h*.055}px;font:600 {h*.026}px B6;letter-spacing:.16em;text-transform:uppercase;color:#fff">{cap}</b></div>'
  return f'''<body style="margin:0;width:{w}px;height:{h}px;background:#000;overflow:hidden;position:relative"><style>@font-face{{font-family:B;src:url(file://{R}/node_modules/@fontsource/barlow/files/barlow-latin-700-normal.woff2)}}@font-face{{font-family:B6;src:url(file://{R}/node_modules/@fontsource/barlow/files/barlow-latin-600-normal.woff2)}}@font-face{{font-family:B4;src:url(file://{R}/node_modules/@fontsource/barlow/files/barlow-latin-400-normal.woff2)}}svg{{width:100%;display:block}}</style>{ps}
<svg style="position:absolute;inset:0;width:{w}px;height:{h}px;opacity:.11;mix-blend-mode:overlay;pointer-events:none"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .5  0 0 0 0 .5  0 0 0 0 .5  0 0 0 1 0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg>
<div style="position:absolute;left:{w*.043}px;top:{h*.19}px;color:#fff;font-family:B;text-transform:uppercase"><div style="width:{lock*3.4}px;margin-left:{-lock*.07}px">{MARK}</div><div style="font-size:{lock}px;line-height:1.02;margin-top:{lock*.5}px;letter-spacing:.01em">Grok Games<br>Studios</div><div style="font:400 {lock*.32}px B4;text-transform:none;margin-top:{lock*.36}px;color:#c9ccd1">Describe a game. Grok builds it.</div></div></body>'''
with sync_playwright() as p:
  b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
  for name,w,h,slab,lock in [('x-header-3x1',3000,1000,.27,96)]:
    open('/tmp/bn2/p.html','w').write(page(w,h,slab,lock));g=b.new_page(viewport={'width':w,'height':h});g.goto('file:///tmp/bn2/p.html');g.wait_for_timeout(900);g.screenshot(path=f'/tmp/bn2/{name}.png');g.close()
  b.close()
