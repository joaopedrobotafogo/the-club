# Junta os arquivos de src/ e gera o jogo que o site usa: public/pixel-fut/index.html
import pathlib
r = pathlib.Path(__file__).resolve().parent; h = (r/'src/page.html').read_text(encoding='utf-8')
for tag, f in (('/*FONTS*/', 'fonts.css'), ('/*SIM*/', 'sim.js'), ('/*MINI*/', 'mini.js'), ('/*TV*/', 'tv.js'), ('/*BANCO*/', 'banco.js'), ('/*ESTADIO*/', 'estadio.js'), ('/*LUZ*/', 'luz.js'), ('/*VIEW*/', 'view.js'), ('/*COSTAS*/', 'costas.js'), ('/*KICK*/', 'kickview.js'), ('/*LOCKER*/', 'locker.js'), ('/*MENUS*/', 'menus.js'), ('/*CLUB*/', 'club.js')):
    p = r/'src'/f
    if p.exists():
        src = p.read_text(encoding='utf-8')
        if '/*PAINTCHAR*/' in src:       # bonecos do vestiário = os mesmos do mini mundo: copia o desenho de lá
            m = (r.parent/'public/mundo/index.html').read_text(encoding='utf-8'); a = m.index('function paintChar('); src = src.replace('/*PAINTCHAR*/', m[a:m.index('const sheetCache', a)].strip(), 1)
        h = h.replace(tag, src, 1)
(r.parent/'public/pixel-fut/index.html').write_text(h, encoding='utf-8', newline='\n')
