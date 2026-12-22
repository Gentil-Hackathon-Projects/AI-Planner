import {LIB} from '../data/catalog.js';
import {listModelMeta,loadModelFile,deleteModel,refreshModelCatalog} from '../furniture/models/modelStore.js';
import {parseGLB, invalidateModelCache} from '../furniture/models/modelLoader.js';
import {t, localeState} from '../i18n/index.js';
import * as THREE from 'three';
let overlay=null;
function close(){overlay?.remove();overlay=null;}
function text(el,content){el.textContent=content;}
const tr = (zh, en) => {
  const loc = localeState?.locale || 'en';
  if (loc === 'en') return en;
  if (loc.startsWith('zh')) return zh;
  const res = t(en);
  return res !== en ? res : en;
};
export async function openModelManager({onChange}={}){
  close();overlay=document.createElement('div');overlay.className='f5-overlay';
  overlay.innerHTML=`<section class="f5-dialog" role="dialog" aria-modal="true" aria-label="${'My 3D Models'}"><header><strong>${'My 3D Models'}</strong><button type="button" class="f5-close">×</button></header>
    <p>${'Import GLB (max 30 MB), saved in browser. Model dimensions in mm, adjustable later in properties.'}</p>
    <label>${'Select GLB file'} <input class="f5-file" type="file" accept=".glb,model/gltf-binary"></label>
    <div class="f5-fields"><label>${'Name'} <input class="f5-name" placeholder="${'e.g. Nordic Armchair'}"></label><label>${'Width mm'} <input class="f5-width" type="number" min="50" value="1000"></label><label>${'Depth mm'} <input class="f5-depth" type="number" min="50" value="1000"></label><label>${'Height mm'} <input class="f5-height" type="number" min="50" value="1000"></label></div>
    <button type="button" class="f5-import">${'Import Model'}</button><div class="f5-status" role="status"></div><h4>${'Imported Models'}</h4><div class="f5-list"></div>
    <footer>${'Notice: Clearing browser data or changing devices requires re-importing GLB. Models are not uploaded to remote servers.'}</footer></section>`;
  document.body.appendChild(overlay);
  overlay.querySelector('.f5-close').onclick=close;
  overlay.addEventListener('pointerdown',e=>{if(e.target===overlay)close();});
  const fileInput=overlay.querySelector('.f5-file'),status=overlay.querySelector('.f5-status');
  fileInput.addEventListener('change',async()=>{
    const f=fileInput.files?.[0];if(!f)return;
    overlay.querySelector('.f5-name').value=f.name.replace(/\.glb$/i,'');
    if(!/\.glb$/i.test(f.name)){text(status,'Please select a .glb file');return;}
    try{const model=await parseGLB(f),box=new THREE.Box3().setFromObject(model),s=box.getSize(new THREE.Vector3());
      const w=Math.round(s.x*1000),d=Math.round(s.z*1000),h=Math.round(s.y*1000);
      if(w>0&&w<20000)overlay.querySelector('.f5-width').value=w;
      if(d>0&&d<20000)overlay.querySelector('.f5-depth').value=d;
      if(h>0&&h<20000)overlay.querySelector('.f5-height').value=h;
      text(status,'Model size identified; please verify dimensions.');
    }catch(e){text(status,'Model parse failed: '+e.message);}
  });
  overlay.querySelector('.f5-import').onclick=async()=>{
    const f=fileInput.files?.[0];if(!f){text(status,'Please select a GLB file first');return;}
    const fields=['width','depth','height'].map(k=>Number(overlay.querySelector('.f5-'+k).value));
    if(fields.some(v=>!Number.isFinite(v)||v<50||v>30000)){text(status,'Dimensions must be between 50 and 30000 mm');return;}
    try {await parseGLB(f);await loadModelFile(f,{name:overlay.querySelector('.f5-name').value.trim()||undefined,width:fields[0],depth:fields[1],height:fields[2]});await refreshModelCatalog(LIB);onChange?.();await renderList();text(status,'Imported successfully. Available in "My 3D Models" category.');}
    catch(e){text(status,'Import failed: '+e.message);}
  };
  async function renderList(){const entries=await listModelMeta(),host=overlay?.querySelector('.f5-list');if(!host)return;host.replaceChildren();
    if(!entries.length){host.textContent='No custom models yet';return;}
    for(const entry of entries){const row=document.createElement('div');row.className='f5-row';const label=document.createElement('span');label.textContent=`${entry.name} · ${entry.width}×${entry.depth}×${entry.height} mm · ${(entry.bytes/1024/1024).toFixed(1)} MB`;
      const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.onclick=async()=>{if(!confirm(`Delete "${entry.name}"? Placed furniture will lose its model.`))return;await deleteModel(entry.id);invalidateModelCache(entry.id);await refreshModelCatalog(LIB);onChange?.();renderList();};row.append(label,remove);host.append(row);}
  }
  try{await renderList();}catch(e){text(status,'Model library failed to open: '+e.message);}
}
