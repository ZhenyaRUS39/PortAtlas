from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import json,sys,unicodedata,re
mods=Path(sys.argv[1])
release=Path(sys.argv[2])
licenses=release/'Licenses'
licenses.mkdir(exist_ok=True,parents=True)
with ZipFile(sys.argv[3],'w',compression=ZIP_DEFLATED,compresslevel=5) as z:
 for name in 'index.html ports.js app.js navigation.js gif.js map.js scan.js style.css viewer.js'.split():
  z.write(Path('ui')/name,name)
 z.write('.local/icons.js','icons.js')
 world=mods/'world-atlas'
 for scale in ['50m','10m']:
  z.write(world/('countries-'+scale+'.json'),scale+'.json')
 for dep in ('world-atlas','lucide','flag-icons'):
  (licenses/(dep+'.txt')).write_bytes((mods/dep/'LICENSE').read_bytes())
 flags=mods/'flag-icons'
 countries={}
 for item in json.loads((flags/'country.json').read_text('utf8')):
  code=item['code'].upper()
  if not re.fullmatch('[A-Z]{2}',code):continue
  key=re.sub('[^a-z]','',unicodedata.normalize('NFD',item['name'].lower()))
  countries[key]=code
  z.write(flags/item['flag_4x3'],'flags/'+code+'.svg')
 # Alternate names and spellings used by maritime reference archives.
 for alias in '''brunei:BN capeverde:CV caribbeannetherlands:BQ chagos:IO democatricrepofcongo:CD
 easttimor:TL falklandislandsislasmalvinas:FK frenchguyane:GF frenchpolinesya:PF ivorycoast:CI
 koreadprof:KP koreasouth:KR marshalislands:MH micronesia:FM norfolkislands:NF northernmarianeislands:MP
 papanewguinea:PG republicofcongo:CG sainthelenaascensiontristandacunha:SH saintvincent:VC
 saotome:ST solomonisands:SB stkittsandnevis:KN svalbard:SJ turkey:TR uae:AE uk:GB usa:US
 virginislandsuk:VG virginislandsusa:VI'''.split():
  key,code=alias.split(':')
  countries[key]=code
 z.writestr('countries.json',json.dumps(countries))
 pdf=mods/'pdfjs-dist'
 for name in ['pdf.min.mjs','pdf.worker.min.mjs']:z.write(pdf/'build'/name,name)
 (licenses/'pdfjs.txt').write_bytes((pdf/'LICENSE').read_bytes())
 for folder in ['cmaps','standard_fonts','wasm','iccs']:
  for f in (pdf/folder).glob('*'):
   if f.name.startswith('LICENSE'):(licenses/(folder+'-'+f.name+'.txt')).write_bytes(f.read_bytes())
   else:z.write(f,folder+'/'+f.name)
