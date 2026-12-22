// Lists the files saved for offline play in sw.js and puts their combined hash in index.html. Also writes version.json, which the update button reads: run it after changing VERSION.   node tools/offline.js [--check]
const fs=require('fs'),path=require('path'),crypto=require('crypto'),root=path.resolve(__dirname,'..'),at=f=>path.join(root,f);
const ls=d=>fs.readdirSync(at(d),{withFileTypes:true}).flatMap(x=>x.isDirectory()?ls(d+'/'+x.name):[d+'/'+x.name]).sort();
const page=fs.readFileSync(at('index.html'),'utf8'),sw=fs.readFileSync(at('sw.js'),'utf8');
const bgm=page.match(/src="(bgm\.js\?v=\d+)"/)[1];
const files=[bgm,...ls('app').filter(f=>!f.endsWith('.txt')),'openworld/world-1km.bin','openworld/mini.jpg','openworld/names.bin','openworld/roads.png','openworld/sky.jpg',...ls('assets/raid/game')];
const h=crypto.createHash('sha256');for(const f of files)h.update(f).update(fs.readFileSync(at(f.split('?')[0])));const d=h.digest('hex').slice(0,10);
const page2=page.replace(/const DATAV='[^']*'/,`const DATAV='${d}'`),sw2=sw.replace(/const FILES=\[.*?\];/s,'const FILES='+JSON.stringify(files)+';');
const ver=JSON.stringify({v:page.match(/const VERSION='([^']+)'/)[1]})+'\n',ver0=fs.existsSync(at('version.json'))?fs.readFileSync(at('version.json'),'utf8'):'';
if(process.argv.includes('--check')){if(page!==page2||sw!==sw2||ver!==ver0){console.log('offline file list or version.json is out of date: run node tools/offline.js');process.exit(1)}}
else{if(ver!==ver0)fs.writeFileSync(at('version.json'),ver);if(page!==page2)fs.writeFileSync(at('index.html'),page2);if(sw!==sw2)fs.writeFileSync(at('sw.js'),sw2);console.log(d,files.length,'files',(files.reduce((a,f)=>a+fs.statSync(at(f.split('?')[0])).size,0)/1e6).toFixed(1)+' MB')}
