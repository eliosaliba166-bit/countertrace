import {copyFile,writeFile,access} from 'node:fs/promises';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
async function firstFont(paths){
 for(const p of paths.filter(Boolean)){try{await access(p);return p;}catch{}}
 throw Error('No suitable local font found');
}
function wrap(text,width=86){
 const lines=[];let line='';
 for(const word of text.split(' ')){
  if(line&&(line+' '+word).length>width){lines.push(line);line=word;}
  else line+=(line?' ':'')+word;
 }
 if(line)lines.push(line);return lines.join('\n');
}
export async function renderTechnicalFrames(ffmpeg,dir,scenes){
 const win=process.env.WINDIR;
 const regular=await firstFont([win&&join(win,'Fonts','segoeui.ttf'),'/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf']);
 const mono=await firstFont([win&&join(win,'Fonts','consola.ttf'),'/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf']);
 const bold=await firstFont([win&&join(win,'Fonts','segoeuib.ttf'),'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']);
 await Promise.all([[regular,'regular.ttf'],[mono,'mono.ttf'],[bold,'bold.ttf']].map(([a,b])=>copyFile(a,join(dir,b))));
 for(const [i,scene] of scenes.entries()){
  const prefix='scene-'+(i+1),filters=[];
  const box=(x,y,w,h,color)=>filters.push('drawbox=x='+x+':y='+y+':w='+w+':h='+h+':color=0x'+color+':t=fill');
  async function label(name,text,font,size,color,x,y){
   const file=prefix+'-'+name+'.txt';await writeFile(join(dir,file),text,'utf8');
   filters.push('drawtext=fontfile='+font+'.ttf:textfile='+file+':expansion=none:fontsize='+size+
    ':fontcolor=0x'+color+':x='+x+':y='+y+':line_spacing=5');
  }
  box(0,0,1280,6,'85dec9');box(48,32,44,44,'193b3a');box(48,92,1184,1,'34505e');
  await label('mark','C','bold',27,'85dec9',58,35);
  await label('brand','Countertrace','bold',25,'e8eff7',106,36);
  await label('type','LOCAL TRACE VISUALIZATION','mono',16,'85dec9',910,43);
  await label('kicker',scene.kicker,'mono',17,'85dec9',56,109);
  await label('title',scene.title,'bold',43,'e8eff7',53,142);
  await label('subtitle',scene.subtitle,'regular',23,'b7c9da',56,205);
  box(48,265,1184,355,'34505e');box(49,266,1182,353,'15232e');
  for(const [j,row] of scene.rows.entries()){
   const y=284+j*105;
   await label('num'+j,'0'+(j+1),'mono',17,'85dec9',70,y);
   await label('row'+j,wrap(row),'mono',22,'e8eff7',122,y-2);
   if(j<scene.rows.length-1)box(72,y+94,1130,1,'304858');
  }
  await label('foot','Real local HTTP and SQLite results · Controlled examples','regular',16,'b7c9da',56,643);
  box(56,689,Math.round(1168*(i+1)/scenes.length),4,'85dec9');
  await writeFile(join(dir,prefix+'.filter'),filters.join(','));
  const p=spawnSync(ffmpeg,['-y','-hide_banner','-loglevel','error','-f','lavfi','-i','color=c=0x0d1520:s=1280x720:r=1',
   '-filter_script:v',prefix+'.filter','-frames:v','1','-threads','1',prefix+'.png'],
   {cwd:dir,encoding:'utf8',timeout:60000,windowsHide:true});
  if(p.error||p.status!==0)throw Error('Frame '+i+' failed '+(p.stderr||p.error));
 }
}
