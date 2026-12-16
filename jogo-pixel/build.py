# Junta os arquivos de src/ e gera o jogo que o site usa: public/pixel-fut/index.html
import pathlib
r = pathlib.Path(__file__).resolve().parent; h = (r/'src/page.html').read_text(encoding='utf-8')
for tag, f in (('/*FONTS*/', 'fonts.css'), ('/*SIM*/', 'sim.js'), ('/*MINI*/', 'mini.js'), ('/*TV*/', 'tv.js'), ('/*VIEW*/', 'view.js'), ('/*KICK*/', 'kickview.js'), ('/*LOCKER*/', 'locker.js'), ('/*MENUS*/', 'menus.js'), ('/*CLUB*/', 'club.js')):
    p = r/'src'/f
    if p.exists(): h = h.replace(tag, p.read_text(encoding='utf-8'), 1)
(r.parent/'public/pixel-fut/index.html').write_text(h, encoding='utf-8', newline='\n')
