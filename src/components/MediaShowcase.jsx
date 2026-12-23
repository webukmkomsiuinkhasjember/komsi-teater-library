import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { compressImageUnder1MB } from '../lib/imageCompression';
import { ImagePlus, Video, Trash2, ExternalLink, Images, Pencil, X, ArrowLeft, CalendarDays, PlayCircle } from 'lucide-react';

const BUCKET='theatre-archive';
function youtubeId(value){
  try{
    const u=new URL(value.trim());
    const host=u.hostname.toLowerCase().replace(/^www\./,'').replace(/^m\./,'');
    let id='';
    if(host==='youtu.be')id=u.pathname.split('/').filter(Boolean)[0]||'';
    else if(host==='youtube.com'||host==='youtube-nocookie.com'){
      id=u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1]||'';
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id)?id:'';
  }catch{return '';}
}
function mediaUrl(path){return path?supabase?.storage.from(BUCKET).getPublicUrl(path).data.publicUrl:null;}

export function MediaShowcase({isAdmin=false,session,logoUrl=''}){
 const [items,setItems]=useState([]),[detailId,setDetailId]=useState(()=>window.location.hash.startsWith('#dokumentasi/')?window.location.hash.slice(13):''),[loading,setLoading]=useState(true),[type,setType]=useState('photo'),[title,setTitle]=useState(''),[description,setDescription]=useState(''),[youtube,setYoutube]=useState(''),[file,setFile]=useState(null),[published,setPublished]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[editing,setEditing]=useState(false),[editType,setEditType]=useState('photo'),[editTitle,setEditTitle]=useState(''),[editDescription,setEditDescription]=useState(''),[editYoutube,setEditYoutube]=useState(''),[editFile,setEditFile]=useState(null),[editPublished,setEditPublished]=useState(true);
 async function load(){
  setLoading(true);
  try{
   if(!supabase){setItems([]);setMessage('Koneksi galeri belum tersedia.');return;}
   let q=supabase.from('theatre_media').select('*').order('sort_order',{ascending:true}).order('created_at',{ascending:false});
   if(!isAdmin)q=q.eq('is_published',true);
   const {data,error}=await q;
   if(error)throw error;
   setItems(data||[]);
   setMessage('');
  }catch(error){setItems([]);setMessage('Galeri belum dapat dimuat: '+(error?.message||'Periksa koneksi internet.'));}
  finally{setLoading(false);}
 }
 useEffect(()=>{load();},[isAdmin]);
 useEffect(()=>{const sync=()=>setDetailId(window.location.hash.startsWith('#dokumentasi/')?window.location.hash.slice(13):'');window.addEventListener('hashchange',sync);window.addEventListener('popstate',sync);return()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync);};},[]);
 function openDetail(item){setDetailId(item.id);history.pushState({},'',`#dokumentasi/${item.id}`);window.scrollTo({top:0,behavior:'smooth'});}
 function closeDetail(){setDetailId('');history.pushState({},'','#');window.scrollTo({top:0,behavior:'smooth'});}
 async function save(e){
  e.preventDefault();if(busy)return;
  if(!session?.user){setMessage('Masuk sebagai pengelola untuk menambahkan media.');return;}
  const yt=type==='youtube'?youtubeId(youtube):'';
  if(type==='youtube'&&!yt){setMessage('Masukkan tautan video YouTube yang valid.');return;}
  if(type!=='youtube'&&!file){setMessage('Pilih file gambar terlebih dahulu.');return;}
  if(type!=='youtube'&&(!file.type.startsWith('image/')||file.size>20*1024*1024)){setMessage('Pilih gambar maksimal 20 MB.');return;}
  setBusy(true);setMessage('');
  try{
   let path=null,optimizedImage=null;
   if(type!=='youtube'){
    optimizedImage=await compressImageUnder1MB(file);
    const id=crypto.randomUUID();
    path='gallery/'+id+'/'+Date.now()+'.webp';
    const {error}=await supabase.storage.from(BUCKET).upload(path,optimizedImage,{upsert:false,contentType:'image/webp',cacheControl:'31536000'});
    if(error)throw error;
   }
   const {error}=await supabase.from('theatre_media').insert({title:title.trim(),description:description.trim(),media_type:type,media_path:path,youtube_url:type==='youtube'?youtube.trim():null,is_published:published,created_by:session.user.id});
   if(error){if(path)await supabase.storage.from(BUCKET).remove([path]);throw error;}
   setTitle('');setDescription('');setYoutube('');setFile(null);await load();setMessage(optimizedImage?'Media berhasil ditambahkan. Gambar otomatis dikompres menjadi '+(optimizedImage.size/1024).toFixed(0)+' KB.':'Video YouTube berhasil disematkan ke galeri dan siap ditampilkan.');
  }catch(err){setMessage('Gagal menyimpan media: '+err.message);}
  finally{setBusy(false);}
 }
 function beginEdit(item){
  setEditType(item.media_type||'photo');setEditTitle(item.title||'');setEditDescription(item.description||'');setEditYoutube(item.youtube_url||'');setEditFile(null);setEditPublished(!!item.is_published);setEditing(true);setMessage('');
 }
 async function updateMedia(e){
  e.preventDefault();if(busy||!selected)return;
  if(!session?.user){setMessage('Sesi admin tidak ditemukan. Silakan masuk kembali.');return;}
  const yt=editType==='youtube'?youtubeId(editYoutube):'';
  if(editType==='youtube'&&!yt){setMessage('Masukkan tautan YouTube yang valid.');return;}
  if(editType!=='youtube'&&editFile&&(!editFile.type.startsWith('image/')||editFile.size>20*1024*1024)){setMessage('Pilih gambar maksimal 20 MB.');return;}
  if(editType!=='youtube'&&!editFile&&!selected.media_path){setMessage('Pilih file gambar untuk jenis media ini.');return;}
  setBusy(true);setMessage('');let uploadedPath=null;
  try{
   let nextPath=editType==='youtube'?null:selected.media_path||null;
   if(editType!=='youtube'&&editFile){const optimized=await compressImageUnder1MB(editFile);uploadedPath='gallery/'+crypto.randomUUID()+'/'+Date.now()+'.webp';const {error:uploadError}=await supabase.storage.from(BUCKET).upload(uploadedPath,optimized,{upsert:false,contentType:'image/webp',cacheControl:'31536000'});if(uploadError)throw uploadError;nextPath=uploadedPath;}
   const {error}=await supabase.from('theatre_media').update({title:editTitle.trim(),description:editDescription.trim(),media_type:editType,media_path:nextPath,youtube_url:editType==='youtube'?editYoutube.trim():null,is_published:editPublished,updated_at:new Date().toISOString()}).eq('id',selected.id);
   if(error)throw error;
   if(selected.media_path&&selected.media_path!==nextPath)await supabase.storage.from(BUCKET).remove([selected.media_path]);
   setEditing(false);setEditFile(null);await load();setMessage('Dokumentasi berhasil diperbarui.');
  }catch(err){if(uploadedPath)await supabase.storage.from(BUCKET).remove([uploadedPath]);setMessage('Gagal memperbarui dokumentasi: '+(err?.message||'Terjadi kesalahan.'));}
  finally{setBusy(false);}
 }
 async function remove(item){
  if(!confirm('Hapus media “'+item.title+'”?'))return;
  const {error}=await supabase.from('theatre_media').delete().eq('id',item.id);
  if(error){setMessage('Gagal menghapus: '+error.message);return;}
  if(item.media_path)await supabase.storage.from(BUCKET).remove([item.media_path]);
  await load();setMessage('Media dihapus.');
 }
 const selected=items.find(x=>x.id===detailId);
 if(detailId&&loading)return <main className="media-detail-page"><div className="media-detail-shell"><button type="button" className="media-back" onClick={closeDetail}><ArrowLeft size={15}/> Kembali ke galeri</button><div className="media-empty" role="status"><span className="media-loading-spinner" aria-hidden="true"/><p>Memuat dokumentasi…</p></div></div></main>;
 if(detailId&&selected)return <main className="media-detail-page">
  <div className="media-detail-shell">
   <div className="media-detail-top"><button type="button" className="media-back" onClick={closeDetail}><ArrowLeft size={15}/> Galeri dokumentasi</button><div className="media-detail-breadcrumb">KOMSI TEATER <span>/</span> ARSIP DOKUMENTASI</div></div>
   <article className="media-detail-card">
    <div className="media-detail-visual">{selected.media_type==='youtube'?<div className="media-video media-detail-video"><iframe src={'https://www.youtube-nocookie.com/embed/'+youtubeId(selected.youtube_url)} title={selected.title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div>:<img src={mediaUrl(selected.media_path)} alt={selected.title}/>}</div>
    <div className="media-detail-copy">
     <div className="media-detail-meta"><span className="media-detail-type">{selected.media_type==='youtube'?<PlayCircle size={13}/>:<Images size={13}/>} {selected.media_type==='youtube'?'VIDEO YOUTUBE':selected.media_type==='poster'?'POSTER KEGIATAN':'FOTO DOKUMENTASI'}</span><span className="media-detail-date"><CalendarDays size={13}/> {new Date(selected.created_at).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})}</span></div>
     <h1>{selected.title}</h1>
     {selected.description?<p className="media-detail-description">{selected.description}</p>:<p className="media-detail-description media-detail-no-description">Belum ada keterangan untuk dokumentasi ini.</p>}
     {selected.media_type==='youtube'&&<a className="media-original-link" href={selected.youtube_url} target="_blank" rel="noreferrer"><PlayCircle size={15}/> Tonton langsung di YouTube <ExternalLink size={13}/></a>}
     <div className="media-detail-credit"><span className="media-detail-mark" aria-label="Logo KOMSI">{logoUrl?<img src={logoUrl} alt="Logo KOMSI"/>:<b>KOMSI</b>}</span><span><b>UKM KOMUNITAS SENI</b><small>UIN KHAS JEMBER · KOMSI TEATER LIBRARY</small></span></div>
     {isAdmin&&<div className="media-admin-actions"><button type="button" className="media-edit" onClick={()=>beginEdit(selected)}><Pencil size={14}/> Edit dokumentasi</button><button type="button" className="media-delete" onClick={()=>remove(selected)}><Trash2 size={14}/> Hapus dokumentasi</button></div>}
    </div>
   </article>
   {isAdmin&&editing&&<form className="media-edit-form" onSubmit={updateMedia}>
    <div className="media-edit-heading"><div><small className="eyebrow">PENGELOLAAN GALERI</small><h3>Edit dokumentasi</h3></div><button type="button" className="media-edit-close" onClick={()=>setEditing(false)} aria-label="Tutup editor"><X size={17}/></button></div>
    <label>Jenis media<select value={editType} onChange={e=>setEditType(e.target.value)}><option value="photo">Foto dokumentasi</option><option value="poster">Poster kegiatan</option><option value="youtube">Dokumentasi video YouTube</option></select></label>
    <label>Judul<input required maxLength="160" value={editTitle} onChange={e=>setEditTitle(e.target.value)}/></label>
    <label>Keterangan<textarea rows="3" maxLength="1200" value={editDescription} onChange={e=>setEditDescription(e.target.value)}/></label>
    {editType==="youtube"?<label>Tautan YouTube<input required type="url" value={editYoutube} onChange={e=>setEditYoutube(e.target.value)} placeholder="Tempel tautan YouTube"/></label>:<label>Ganti file gambar (opsional)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setEditFile(e.target.files?.[0]||null)}/><small>{selected.media_path&&!editFile?"File saat ini dipertahankan jika tidak memilih file baru. ":""}JPG, PNG, WebP · maksimal 20 MB.</small></label>}
    <label className="media-publish-check"><input type="checkbox" checked={editPublished} onChange={e=>setEditPublished(e.target.checked)}/> Tampilkan di beranda</label>
    <div className="media-edit-actions"><button className="primary" disabled={busy}>{busy?"Menyimpan…":"Simpan perubahan"}</button><button type="button" className="media-edit-cancel" disabled={busy} onClick={()=>setEditing(false)}>Batal</button></div>
    {message&&<p className="community-message" role="status">{message}</p>}
   </form>}
   <div className="media-detail-footer">ARSIP KARYA & PERJALANAN SENI · UKM KOMSI UIN KHAS JEMBER</div>
  </div>
 </main>;
 if(detailId&&!selected)return <main className="media-detail-page"><button type="button" className="media-back" onClick={closeDetail}>← Kembali ke galeri</button><div className="media-empty"><Images size={28}/><p>Dokumentasi tidak ditemukan atau belum dipublikasikan.</p></div></main>;
 return <section className="media-showcase">
  <div className="media-showcase-head"><div><small className="eyebrow">DOKUMENTASI & KARYA</small><h2>Galeri <i>Panggung.</i></h2><p>Foto, poster, dan rekaman perjalanan teater KOMSI.</p></div><span><Images size={22}/></span></div>
  {isAdmin&&<form className="media-admin-form" onSubmit={save}>
   <h3>Tambah dokumentasi galeri</h3><p>Unggah foto atau poster, atau sematkan video YouTube agar dapat diputar langsung di halaman beranda.</p>
   <div className="media-form-grid"><label>Jenis media<select value={type} onChange={e=>setType(e.target.value)}><option value="photo">Foto dokumentasi</option><option value="poster">Poster kegiatan</option><option value="youtube">Dokumentasi video YouTube</option></select></label><label>Judul<input required maxLength="160" value={title} onChange={e=>setTitle(e.target.value)} placeholder="Judul media"/></label></div>
   <label>Keterangan<textarea rows="2" maxLength="1200" value={description} onChange={e=>setDescription(e.target.value)} placeholder="Keterangan singkat (opsional)"/></label>
   {type==='youtube'?<label>Tautan YouTube<input required type="url" value={youtube} onChange={e=>setYoutube(e.target.value)} placeholder="Tempel tautan YouTube (watch, youtu.be, Shorts, atau Live)"/></label>:<label>File gambar<input required type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)}/><small>JPG, PNG, atau WebP · maksimal 20 MB. Otomatis dikompres menjadi WebP di bawah 1 MB sebelum upload.</small></label>}
   <label className="media-publish-check"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/> Tampilkan di beranda</label>
   <button className="primary" disabled={busy}>{busy?'Menyimpan…':'Tambahkan ke galeri'}</button>
   {message&&<p className="community-message" role="status">{message}</p>}
  </form>}
  {loading?<div className="media-empty" role="status"><span className="media-loading-spinner" aria-hidden="true"/><p>Memuat galeri…</p></div>:items.length?<div className="media-grid">{items.map(item=><article className="media-tile" key={item.id}>
   {item.media_type==='youtube'?<div className="media-video"><iframe src={'https://www.youtube-nocookie.com/embed/'+youtubeId(item.youtube_url)} title={item.title} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div>:<button type="button" className={'media-image '+(item.media_type==='poster'?'media-poster':'')} onClick={()=>openDetail(item)} aria-label={'Lihat dokumentasi '+item.title}><img src={mediaUrl(item.media_path)} alt={item.title} loading="lazy"/></button>}
   <div className="media-tile-copy"><small>{item.media_type==='youtube'?'VIDEO YOUTUBE':item.media_type==='poster'?'POSTER KEGIATAN':'FOTO DOKUMENTASI'}</small><h3>{item.title}</h3>{item.description&&<p>{item.description}</p>}<button type="button" className="media-detail-link" onClick={()=>openDetail(item)}>Lihat detail <ExternalLink size={13}/></button>{isAdmin&&<button className="media-edit" onClick={()=>{openDetail(item);beginEdit(item);}}><Pencil size={13}/> Edit</button>}{isAdmin&&<button className="media-delete" onClick={()=>remove(item)}><Trash2 size={14}/> Hapus</button>}</div>
  </article>)}</div>:<div className="media-empty"><Images size={28}/><p>Dokumentasi foto, poster, dan video akan ditampilkan di sini.</p></div>}
  {message&&!isAdmin&&<p className="community-message">{message}</p>}
 </section>;
}
