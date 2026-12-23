import { useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';
import { PublicSubmission, ScriptComments } from './components/CommunityFeatures';
import { MediaShowcase } from './components/MediaShowcase';
import { ScriptSocial, NotificationCenter, MemberProfile, MemberHub } from './components/MemberFeatures';
import { BookOpen, Search, LogIn, LogOut, Plus, Pencil, Trash2, X, FileText, Download, ArrowUpRight, Theater, LibraryBig, Menu } from 'lucide-react';

const emptyForm = { title:'', author:'', category_id:'', synopsis:'', script_type:'Naskah', year:'', language:'Indonesia', is_published:false };
const nav = [['Beranda','home'],['Katalog Naskah','catalog'],['Komunitas','community'],['Tentang','about']];

const MAX_ARTWORK_BYTES=1024*1024-1024;
const AUTH_REDIRECT_URL='https://webukmkomsiuinkhasjember.github.io/komsi-teater-library/';
function formatBytes(bytes){return bytes<1048576?(bytes/1024).toFixed(0)+' KB':(bytes/1048576).toFixed(2)+' MB';}
async function compressArtwork(file){
 if(!file||!file.type.startsWith('image/'))throw new Error('Pilih file gambar untuk artwork.');
 if(file.size>15*1048576)throw new Error('Ukuran gambar asli maksimal 15 MB.');
 let bitmap;try{bitmap=await createImageBitmap(file);}catch{throw new Error('Gambar tidak dapat dibaca.');}
 try{
  const canvas=document.createElement('canvas');let scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
  for(let pass=0;pass<8;pass++){
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   const ctx=canvas.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(let quality=0.86;quality>=0.42;quality-=0.08){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
    if(blob&&blob.size<=MAX_ARTWORK_BYTES){const dot=file.name.lastIndexOf('.');const base=dot>0?file.name.slice(0,dot):file.name;return new File([blob],(base||'artwork')+'.webp',{type:'image/webp',lastModified:Date.now()});}
   }
   scale*=0.78;
  }
  throw new Error('Artwork belum bisa dikompres di bawah 1 MB. Coba gambar dengan resolusi lebih kecil.');
 }finally{bitmap.close?.();}
}
const publicArtworkUrl=path=>path?supabase?.storage.from('theatre-archive').getPublicUrl(path).data.publicUrl:null;

function App(){
  const [page,setPage]=useState(()=>{const hash=window.location.hash;if(hash.startsWith('#naskah/'))return 'detail';if(hash==='#katalog')return 'catalog';if(hash==='#komunitas'||new URLSearchParams(window.location.search).has('anggota'))return 'community';if(hash==='#tentang')return 'about';if(hash==='#admin')return 'admin';return 'home';}),[communityTab,setCommunityTab]=useState('feed'),[items,setItems]=useState([]),[cats,setCats]=useState([]),[session,setSession]=useState(null);
  const [query,setQuery]=useState(''),[category,setCategory]=useState('all'),[sort,setSort]=useState('newest');
  const [loginOpen,setLoginOpen]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirmPassword,setConfirmPassword]=useState(''),[displayName,setDisplayName]=useState(''),[authMode,setAuthMode]=useState('login');
  const [form,setForm]=useState(emptyForm),[editing,setEditing]=useState(null),[modal,setModal]=useState(false);
  const [notice,setNotice]=useState(''),[saving,setSaving]=useState(false),[file,setFile]=useState(null),[cover,setCover]=useState(null),[coverPreview,setCoverPreview]=useState(''),[coverInfo,setCoverInfo]=useState('');
  const [catName,setCatName]=useState(''),[catDesc,setCatDesc]=useState(''),[stats,setStats]=useState({total:0,published:0,drafts:0,views:0,members:0,likes:0,follows:0});
  const role=session?.user?.app_metadata?.role;
  const admin=role==='admin'||role==='super_admin';
  const superAdmin=role==='super_admin';
  const detail=items.find(x=>x.id===window.location.hash.replace('#naskah/',''));
  async function load(){
    if(!supabase){setNotice('Koneksi Supabase belum tersedia. Periksa konfigurasi deployment.');return;}
    const [c,r]=await Promise.all([
      supabase.from('theatre_categories').select('*').order('name'),
      (admin?supabase.from('theatre_scripts').select('*,theatre_categories!theatre_scripts_category_id_fkey(name)'):supabase.from('theatre_scripts').select('*,theatre_categories!theatre_scripts_category_id_fkey(name)').eq('is_published',true)).order('created_at',{ascending:false})
    ]);
    if(c.error||r.error){setNotice('Gagal memuat arsip: '+(c.error||r.error).message);return;}
    setCats(c.data||[]);setItems(r.data||[]);
    if(admin){
      const [all,pub,draft,views,members,likes,follows]=await Promise.all([
        supabase.from('theatre_scripts').select('id',{count:'exact',head:true}),
        supabase.from('theatre_scripts').select('id',{count:'exact',head:true}).eq('is_published',true),
        supabase.from('theatre_scripts').select('id',{count:'exact',head:true}).eq('is_published',false),
        supabase.from('theatre_view_events').select('id',{count:'exact',head:true}),
        supabase.from('profiles').select('id',{count:'exact',head:true}),
        supabase.from('theatre_script_likes').select('id',{count:'exact',head:true}),
        supabase.from('theatre_member_follows').select('id',{count:'exact',head:true})
      ]);
      setStats({total:all.count||0,published:pub.count||0,drafts:draft.count||0,views:views.count||0,members:members.count||0,likes:likes.count||0,follows:follows.count||0});
    }
  }
  useEffect(()=>{if(!supabase){setNotice('Koneksi database belum dikonfigurasi. Fitur katalog, login, upload, dan komentar belum dapat digunakan.');return;}supabase.auth.getSession().then(({data})=>setSession(data.session));const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>subscription.unsubscribe();},[]);
  useEffect(()=>{const syncRoute=()=>{const hash=window.location.hash;if(hash.startsWith('#naskah/'))setPage('detail');else if(hash==='#katalog')setPage('catalog');else if(hash==='#komunitas'||new URLSearchParams(window.location.search).has('anggota'))setPage('community');else if(hash==='#tentang')setPage('about');else if(hash==='#admin')setPage('admin');else setPage('home');};window.addEventListener('popstate',syncRoute);window.addEventListener('hashchange',syncRoute);return()=>{window.removeEventListener('popstate',syncRoute);window.removeEventListener('hashchange',syncRoute);};},[]);
  useEffect(()=>{load();},[admin]);
  useEffect(()=>{if(!supabase||admin)return;supabase.from('theatre_view_events').insert({page_path:page==='home'?'/':'/'+page}).then(({error})=>{if(error)console.warn(error.message);});},[page,admin]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),6000);return()=>clearTimeout(t);},[notice]);
  const filtered=useMemo(()=>items.filter(x=>(category==='all'||x.category_id===category)&&[x.title,x.author,x.synopsis,x.language,x.script_type,x.theatre_categories?.name].join(' ').toLowerCase().includes(query.toLowerCase())).sort((a,b)=>sort==='title'?a.title.localeCompare(b.title,'id'):sort==='oldest'?new Date(a.created_at)-new Date(b.created_at):new Date(b.created_at)-new Date(a.created_at)),[items,category,query,sort]);
  async function signIn(e){e.preventDefault();if(!supabase){setNotice('Koneksi Supabase belum dikonfigurasi.');return;}const {data,error}=await supabase.auth.signInWithPassword({email:email.trim(),password});if(error){setNotice('Login gagal: '+error.message);return;}setSession(data.session);setLoginOpen(false);setPassword('');setPage(['admin','super_admin'].includes(data.session?.user?.app_metadata?.role)?'admin':'home');setNotice('Berhasil masuk.');}
  async function signUp(e){e.preventDefault();if(!supabase)return;if(password.length<8){setNotice('Password minimal 8 karakter.');return;}if(password!==confirmPassword){setNotice('Konfirmasi password tidak sama.');return;}const {data,error}=await supabase.auth.signUp({email:email.trim(),password,options:{data:{display_name:displayName.trim()},emailRedirectTo:AUTH_REDIRECT_URL}});if(error){setNotice('Pendaftaran gagal: '+error.message);return;}setPassword('');setConfirmPassword('');if(data.session){setSession(data.session);setLoginOpen(false);setPage('home');setNotice('Akun publik berhasil dibuat. Selamat bergabung di KOMSI TEATER LIBRARY.');}else{setNotice('Pendaftaran berhasil. Periksa email untuk konfirmasi, lalu masuk menggunakan akun baru.');setAuthMode('login');}}
  async function resendConfirmation(){if(!supabase){setNotice('Koneksi Supabase belum tersedia.');return;}const target=email.trim();if(!target){setNotice('Masukkan alamat email yang digunakan saat mendaftar.');return;}const {error}=await supabase.auth.resend({type:'signup',email:target,options:{emailRedirectTo:AUTH_REDIRECT_URL}});if(error){setNotice('Gagal mengirim ulang verifikasi: '+error.message);return;}setNotice('Permintaan kirim ulang verifikasi berhasil diproses. Periksa Kotak Masuk, Spam, dan Promosi.');}
  function startEdit(x){setEditing(x?.id||null);setForm(x?{title:x.title||'',author:x.author||'',category_id:x.category_id||'',synopsis:x.synopsis||'',script_type:x.script_type||'Naskah',year:x.year||'',language:x.language||'Indonesia',is_published:!!x.is_published}: {...emptyForm,category_id:cats[0]?.id||''});setFile(null);setCover(null);setCoverInfo('');if(coverPreview)URL.revokeObjectURL(coverPreview);setCoverPreview(x?.cover_path?publicArtworkUrl(x.cover_path):'');setModal(true);}
  async function save(e){
    e.preventDefault();if(saving||!session?.user)return; if(!form.title.trim()){setNotice('Judul naskah wajib diisi.');return;}
    setSaving(true);
    try{
      const optimizedCover=cover?await compressArtwork(cover):null;
      if(optimizedCover)setCoverInfo('Ukuran setelah kompresi: '+formatBytes(optimizedCover.size)+'.');
      const payload={title:form.title.trim(),slug:(form.title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+Date.now().toString(36)),author:form.author.trim(),category_id:form.category_id||null,synopsis:form.synopsis,script_type:form.script_type,year:form.year?Number(form.year):null,language:form.language,is_published:!!form.is_published,updated_at:new Date().toISOString()};
      let row;
      if(editing){const result=await supabase.from('theatre_scripts').update(payload).eq('id',editing).select('id').single();if(result.error)throw result.error;row={id:editing};}
      else {const result=await supabase.from('theatre_scripts').insert({...payload,created_by:session.user.id}).select('id').single();if(result.error)throw result.error;row=result.data;}
      const uploads=[];
      for(const [f,kind] of [[file,'document'],[optimizedCover,'cover']])if(f){const ext=kind==='cover'?'webp':f.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g,'');const path=row.id+'/'+kind+'-'+Date.now()+'.'+ext;const {error}=await supabase.storage.from('theatre-archive').upload(path,f,{upsert:true,contentType:f.type,cacheControl:'31536000'});if(error)throw error;uploads.push([kind,path]);}
      const update={};for(const [kind,path] of uploads)update[kind==='document'?'document_path':'cover_path']=path;
      if(Object.keys(update).length){const {error}=await supabase.from('theatre_scripts').update(update).eq('id',row.id);if(error)throw error;}
      setModal(false);setEditing(null);setFile(null);setCover(null);setCoverInfo('');if(coverPreview)URL.revokeObjectURL(coverPreview);setCoverPreview('');await load();setNotice(optimizedCover?'Arsip tersimpan. Artwork '+formatBytes(optimizedCover.size)+' dan sudah di bawah 1 MB.':'Arsip naskah berhasil disimpan.');
    }catch(err){setNotice('Gagal menyimpan: '+err.message);}finally{setSaving(false);}
  }
  async function togglePublish(x){
    const next=!x.is_published;let promotedPath=null;
    try{
      let documentPath=x.document_path||null;
      if(next&&documentPath?.startsWith('community-submissions/')){
        const {data:signed,error:signedError}=await supabase.storage.from('theatre-submissions').createSignedUrl(documentPath,120);
        if(signedError||!signed?.signedUrl)throw signedError||new Error('PDF kiriman privat tidak dapat diakses.');
        const response=await fetch(signed.signedUrl);
        if(!response.ok)throw new Error('PDF kiriman gagal diambil untuk proses publikasi.');
        const blob=await response.blob();
        if(blob.size>20*1024*1024)throw new Error('Ukuran PDF kiriman melebihi batas 20 MB.');
        promotedPath='approved-submissions/'+x.id+'/'+Date.now()+'.pdf';
        const {error:uploadError}=await supabase.storage.from('theatre-archive').upload(promotedPath,blob,{contentType:'application/pdf',upsert:false});
        if(uploadError)throw uploadError;
        documentPath=promotedPath;
      }
      const update={is_published:next,submission_status:next?'approved':x.submission_status,published_at:next?new Date().toISOString():null,updated_at:new Date().toISOString()};
      if(documentPath!==x.document_path)update.document_path=documentPath;
      const {data,error}=await supabase.from('theatre_scripts').update(update).eq('id',x.id).select('id,is_published').single();
      if(error)throw error;
      if(data?.is_published!==next)throw new Error('Status publikasi tidak berubah.');
      if(promotedPath&&x.document_path)await supabase.storage.from('theatre-submissions').remove([x.document_path]);
      await load();setNotice(next?'Naskah berhasil diterbitkan.':'Naskah berhasil disembunyikan.');
    }catch(err){
      if(promotedPath)await supabase.storage.from('theatre-archive').remove([promotedPath]);
      setNotice('Gagal mengubah publikasi: '+err.message);
    }
  }
  async function rejectSubmission(x){if(!confirm('Tolak kiriman naskah “'+x.title+'”?'))return;const {error}=await supabase.from('theatre_scripts').update({is_published:false,submission_status:'rejected',published_at:null,updated_at:new Date().toISOString()}).eq('id',x.id);if(error){setNotice('Gagal menolak kiriman: '+error.message);return;}await load();setNotice('Kiriman naskah ditolak. Anggota akan menerima notifikasi.');}
  async function remove(x){
    if(!confirm('Hapus naskah “'+x.title+'”?'))return;
    const {error}=await supabase.from('theatre_scripts').delete().eq('id',x.id);
    if(error){setNotice(error.message);return;}
    const privatePaths=x.document_path?.startsWith('community-submissions/')?[x.document_path]:[];
    const publicPaths=[x.cover_path,x.document_path&&!x.document_path.startsWith('community-submissions/')?x.document_path:null].filter(Boolean);
    if(privatePaths.length)await supabase.storage.from('theatre-submissions').remove(privatePaths);
    if(publicPaths.length)await supabase.storage.from('theatre-archive').remove(publicPaths);
    await load();setNotice('Arsip berhasil dihapus.');
  }
  async function addCategory(e){e.preventDefault();const name=catName.trim();if(!name)return;const slug=name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');const {error}=await supabase.from('theatre_categories').insert({name,slug,description:catDesc});if(error){setNotice('Gagal menambah kategori: '+error.message);return;}setCatName('');setCatDesc('');await load();setNotice('Kategori ditambahkan.');}
  async function openDetail(x){window.location.hash='naskah/'+x.id;setPage('detail');if(!admin)await supabase?.from('theatre_view_events').insert({script_id:x.id,page_path:'/naskah/'+x.id});}
  async function openDocument(path){
    if(!path||!supabase)return;
    const popup=window.open('about:blank','_blank');
    if(!popup){setNotice('Browser memblokir jendela dokumen. Izinkan pop-up untuk website KOMSI lalu coba lagi.');return;}
    popup.opener=null;popup.document.title='Membuka dokumen KOMSI…';popup.document.body.innerHTML='<p style="font-family:sans-serif;padding:24px">Menyiapkan dokumen naskah…</p>';
    const bucket=path.startsWith('community-submissions/')?'theatre-submissions':'theatre-archive';
    const {data,error}=await supabase.storage.from(bucket).createSignedUrl(path,3600);
    if(error||!data?.signedUrl){popup.close();setNotice('Dokumen tidak dapat dibuka: '+(error?.message||'Tautan dokumen tidak tersedia.'));return;}
    popup.location.replace(data.signedUrl);
  }
  const current=items.find(x=>x.id===window.location.hash.replace('#naskah/',''));
  return <><header><button className="brand" onClick={()=>{setPage('home');history.pushState({},'','#');}}><span className="brand-mark">K</span><span>KOMSI <b>TEATER LIBRARY</b><small>ARSIP & PENGETAHUAN PERTUNJUKAN</small></span></button><nav>{nav.map(([label,key])=><button className={page===key?'active':''} onClick={()=>{setPage(key);if(key==='community')setCommunityTab('feed');history.pushState({},'','#'+(key==='catalog'?'katalog':key));}}>{label}</button>)}</nav><div className="head-actions">{session?.user?<><button onClick={()=>{setCommunityTab('profile');setPage('community');history.pushState({},'','#komunitas');}}>{admin?'Dashboard':(session.user.user_metadata?.display_name||session.user.email?.split('@')[0]||'Akun')}</button><button onClick={async()=>{await supabase.auth.signOut();setSession(null);setPage('home');history.pushState({},'','#');setNotice('Kamu berhasil keluar.');}} aria-label="Keluar"><LogOut size={17}/> Keluar</button></>:<><button onClick={()=>{setAuthMode('signup');setLoginOpen(true)}}>Daftar Gratis</button><button onClick={()=>{setAuthMode('login');setLoginOpen(true)}}><LogIn size={16}/> Masuk</button></>}<NotificationCenter session={session} onOpenScript={id=>{window.location.hash='naskah/'+id;setPage('detail');}} onOpenMember={id=>{const url=new URL(window.location.href);url.searchParams.set('anggota',id);url.hash='komunitas';history.pushState({},'',url);setPage('community');}} onOpenSubmission={()=>{const url=new URL(window.location.href);url.searchParams.delete('anggota');url.hash='komunitas';history.pushState({},'',url);setCommunityTab('profile');setPage('community');}}/><button className="mobile-menu" onClick={()=>setPage('catalog')}><Menu/></button></div></header>
  {page==='home'&&<><section className="hero"><div><small>RUANG ARSIP SENI PERTUNJUKAN</small><h1>Merawat cerita.<br/><i>Menghidupkan panggung.</i></h1><p>Perpustakaan digital naskah, gagasan, dan dokumentasi teater UKM Komunitas Seni UIN KHAS Jember.</p><button className="primary" onClick={()=>setPage('catalog')}>Jelajahi Arsip <ArrowUpRight size={16}/></button></div><div className="hero-seal"><Theater size={44}/><span>TEATER<br/>KOMSI</span></div></section><section className="intro"><small>ARSIP YANG TERUS BERTUMBUH</small><h2>Tempat naskah dan pengetahuan <i>menemukan ruang.</i></h2><p>Menghimpun karya, naskah pertunjukan, dan referensi teater sebagai bagian dari ingatan kolektif serta proses belajar anggota KOMSI.</p></section><PublicSubmission session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true);}}/><section className="home-script-showcase"><div className="home-showcase-head"><div><small className="eyebrow">PILIHAN PENGELOLA</small><h2>Naskah <i>pilihan.</i></h2><p>Jelajahi karya dan cerita yang tersimpan dalam arsip teater.</p></div><button className="text-link" onClick={()=>setPage('catalog')}>Semua naskah <ArrowUpRight size={15}/></button></div><div className="home-script-grid">{items.filter(x=>x.is_published).slice(0,4).map(x=><article className="home-script-card" key={x.id}><div className="home-script-cover">{x.cover_path?<img src={publicArtworkUrl(x.cover_path)} alt={'Artwork '+x.title}/>:<FileText size={34}/>}</div><small>{x.script_type} · {x.year||'Arsip KOMSI'}</small><h3>{x.title}</h3><p>{x.author||'Penulis belum dicantumkan'}</p><button className="text-link" onClick={()=>openDetail(x)}>Lihat naskah <ArrowUpRight size={14}/></button></article>)}</div>{!items.some(x=>x.is_published)&&<p className="home-showcase-empty">Naskah yang sudah diterbitkan akan tampil di bagian ini.</p>}</section><MediaShowcase isAdmin={admin} session={session}/><section className="home-cta"><div><BookOpen size={28}/><h2>Jelajahi koleksi teater</h2><p>Temukan naskah berdasarkan judul, penulis, kategori, atau tahun.</p></div><button className="primary" onClick={()=>setPage('catalog')}>Buka Katalog</button></section></>}
  {page==='catalog'&&<main className="content"><small className="eyebrow">KOLEKSI DIGITAL</small><h1>Katalog <i>Naskah.</i></h1><p className="lead">Ruang temu untuk karya dan referensi seni pertunjukan.</p><div className="filters"><label><Search size={17}/><input placeholder="Cari judul, penulis, atau kata kunci..." value={query} onChange={e=>setQuery(e.target.value)}/></label><select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">Semua kategori</option>{cats.map(c=><option value={c.id}>{c.name}</option>)}</select><select value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Terbaru</option><option value="oldest">Terlama</option><option value="title">Judul A–Z</option></select></div><p className="count">{filtered.length} koleksi ditemukan</p><PublicSubmission session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true);}}/><div className="cards">{filtered.map(x=><article><div className="cover">{x.cover_path?<img src={publicArtworkUrl(x.cover_path)} alt={'Artwork '+x.title}/>:<FileText size={38}/>}<small>{x.script_type}</small></div><div className="card-body"><small>{x.theatre_categories?.name||'Koleksi Teater'} · {x.year||'Tahun tidak dicantumkan'}</small><h2>{x.title}</h2><p className="author">Oleh {x.author||'Penulis belum dicantumkan'}</p><p>{x.synopsis||'Belum ada sinopsis.'}</p><button className="text-link" onClick={()=>openDetail(x)}>Baca detail <ArrowUpRight size={15}/></button>{admin&&<div className="actions"><button onClick={()=>startEdit(x)}><Pencil size={14}/> Edit</button><button onClick={()=>togglePublish(x)}>{x.is_published?'Unpublish':'Terbitkan'}</button><button onClick={()=>remove(x)}><Trash2 size={14}/></button></div>}</div></article>)}</div>{!filtered.length&&<div className="empty"><LibraryBig size={32}/><h2>Belum ada arsip</h2><p>Konten yang sudah diterbitkan akan muncul di sini.</p></div>}</main>}
  {page==='detail'&&<main className="content detail"><button className="back" onClick={()=>setPage('catalog')}>← Kembali ke katalog</button>{current?<><small className="eyebrow">ARSIP NASKAH · {current.script_type}</small>{current.cover_path&&<img className="detail-artwork" src={publicArtworkUrl(current.cover_path)} alt={'Artwork '+current.title}/>}<h1>{current.title}</h1><p className="lead">Oleh {current.author||'Penulis belum dicantumkan'} · {current.year||'Tahun tidak dicantumkan'} · {current.language}</p><section className="synopsis"><h2>Sinopsis</h2><p>{current.synopsis||'Belum ada sinopsis untuk naskah ini.'}</p></section><section className="document-card"><FileText size={30}/><div><b>Dokumen naskah</b><small>{current.document_path?'Dokumen tersedia untuk dibuka':'Dokumen belum diunggah'}</small></div><button className="primary" disabled={!current.document_path} onClick={()=>openDocument(current.document_path)}><Download size={16}/> Buka dokumen</button></section><ScriptSocial scriptId={current.id} session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true)}}/><ScriptComments scriptId={current.id} isAdmin={admin} session={session}/>{admin&&<div className="actions"><button onClick={()=>startEdit(current)}><Pencil size={15}/> Edit arsip</button><button onClick={()=>togglePublish(current)}>{current.is_published?'Unpublish':'Terbitkan'}</button></div>}</>:<div className="empty"><h2>Arsip tidak ditemukan</h2><button onClick={()=>setPage('catalog')}>Kembali</button></div>}</main>}
  {page==='community'&&<><PublicSubmission session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true);}}/><MemberHub initialTab={communityTab} initialProfileId={new URLSearchParams(window.location.search).get('anggota')} session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true)}} onOpenScript={x=>{window.location.hash='naskah/'+x.id;setPage('detail');}}/></>}
  {page==='about'&&<main className="content about"><small className="eyebrow">TENTANG PERPUSTAKAAN</small><h1>Merawat <i>ingatan panggung.</i></h1><p className="lead">KOMSI TEATER LIBRARY merupakan ruang arsip digital untuk menghimpun naskah, karya, dan pengetahuan seni teater UKM Komunitas Seni UIN KHAS Jember.</p><h2>Harmonis · Kritis · Kreatif</h2><MemberProfile session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true)}}/></main>}
  {page==='admin'&&admin&&<main className="content admin"><small className="eyebrow">RUANG PENGELOLA</small><h1>Dashboard <i>Admin.</i></h1><div className="stats"><div><small>Total Arsip</small><b>{stats.total}</b></div><div><small>Terbit</small><b>{stats.published}</b></div><div><small>Draft</small><b>{stats.drafts}</b></div><div><small>Aktivitas Kunjungan</small><b>{stats.views}</b></div><div><small>Anggota</small><b>{stats.members}</b></div><div><small>Total Suka</small><b>{stats.likes}</b></div><div><small>Total Mengikuti</small><b>{stats.follows}</b></div></div><button className="primary" onClick={()=>startEdit(null)}><Plus size={17}/> Tambah Naskah</button><MediaShowcase isAdmin={admin} session={session}/><section className="category-admin"><h2>Manajemen Kategori</h2><form onSubmit={addCategory}><input placeholder="Nama kategori" value={catName} onChange={e=>setCatName(e.target.value)}/><input placeholder="Deskripsi singkat" value={catDesc} onChange={e=>setCatDesc(e.target.value)}/><button className="primary">Tambah</button></form><div>{cats.map(c=><span>{c.name}</span>)}</div></section><div className="admin-list">{items.map(x=><div><span><b>{x.title}</b><small>{x.submission_status==='pending'?'Kiriman publik · Menunggu moderasi':x.submission_status==='rejected'?'Kiriman ditolak':x.is_published?'Terbit':'Draft'}</small></span><button onClick={()=>startEdit(x)}><Pencil size={15}/></button>{x.submission_status==='pending'&&<button onClick={()=>rejectSubmission(x)}>Tolak kiriman</button>}<button onClick={()=>togglePublish(x)}>{x.is_published?'Unpublish':'Terbitkan'}</button><button onClick={()=>remove(x)}><Trash2 size={15}/></button></div>)}</div></main>}
  {page==='admin'&&!admin&&<main className="content admin"><small className="eyebrow">RUANG PENGELOLA</small><h1>Portal <i>Admin.</i></h1><div className="empty"><LogIn size={32}/><h2>Akses admin belum aktif</h2><p>{session?'Akun yang sedang masuk belum memiliki hak akses admin.':'Silakan masuk menggunakan akun pengelola yang telah diberi hak akses admin.'}</p>{!session&&<button className="primary" onClick={()=>setLoginOpen(true)}>Login Admin</button>}</div></main>}
  <footer><b>KOMSI TEATER LIBRARY</b><span>HARMONIS · KRITIS · KREATIF</span><small>© UKM KOMSI UIN KHAS JEMBER</small></footer>
  {loginOpen&&<div className="shade"><form className="dialog" onSubmit={authMode==='login'?signIn:signUp}><button type="button" className="close" onClick={()=>setLoginOpen(false)}><X/></button><h2>{authMode==='login'?'Masuk Akun':'Buat Akun Publik'}</h2>{authMode==='signup'&&<><p className="auth-intro">Daftar gratis untuk bergabung dengan komunitas, mengirim naskah, memberi komentar, dan menyimpan koleksi.</p><label>Nama tampilan<input required maxLength="80" value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Nama yang ditampilkan"/></label></>}<label>Email<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" minLength="8" required autoComplete={authMode==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimal 8 karakter"/></label>{authMode==='signup'&&<label>Ulangi password<input type="password" minLength="8" required autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label>}<button className="primary">{authMode==='login'?'Masuk':'Daftar Sekarang'}</button><p className="auth-switch">{authMode==='login'?'Belum punya akun?':'Sudah punya akun?'} <button type="button" onClick={()=>setAuthMode(authMode==='login'?'signup':'login')}>{authMode==='login'?'Daftar anggota':'Masuk'}</button></p>{authMode==='login'&&<p className="auth-switch"><button type="button" onClick={resendConfirmation}>Kirim ulang email verifikasi</button></p>}</form></div>}
  {modal&&<div className="shade"><form className="dialog wide" onSubmit={save}><button type="button" className="close" onClick={()=>setModal(false)}><X/></button><h2>{editing?'Edit':'Tambah'} Arsip Naskah</h2><label>Judul naskah<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>Penulis<input value={form.author} onChange={e=>setForm({...form,author:e.target.value})}/></label><label>Kategori<select value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}><option value="">Tanpa kategori</option>{cats.map(c=><option value={c.id}>{c.name}</option>)}</select></label><div className="form-grid"><label>Jenis arsip<select value={form.script_type} onChange={e=>setForm({...form,script_type:e.target.value})}><option>Naskah</option><option>Monolog</option><option>Drama</option><option>Referensi</option><option>Dokumentasi</option></select></label><label>Tahun<input type="number" min="1900" max="2100" value={form.year} onChange={e=>setForm({...form,year:e.target.value})}/></label><label>Bahasa<input value={form.language} onChange={e=>setForm({...form,language:e.target.value})}/></label></div><label>Sinopsis / keterangan<textarea rows="5" value={form.synopsis} onChange={e=>setForm({...form,synopsis:e.target.value})}/></label><label>File naskah (PDF)<input type="file" accept="application/pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><label>Artwork / Cover naskah<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const selected=e.target.files?.[0]||null;setCover(selected);setCoverInfo(selected?'Ukuran awal: '+formatBytes(selected.size)+'. Akan otomatis dikompres sebelum upload.':'');if(coverPreview)URL.revokeObjectURL(coverPreview);setCoverPreview(selected?URL.createObjectURL(selected):'');}}/><small>JPG, PNG, atau WebP · maksimal 15 MB sebelum kompresi. Otomatis dikonversi ke WebP dan dikompres hingga di bawah 1 MB sebelum masuk Supabase.</small>{coverPreview&&<div className="artwork-preview"><img src={coverPreview} alt="Pratinjau artwork"/><span>{coverInfo}</span></div>}</label><label className="check"><input type="checkbox" checked={form.is_published} onChange={e=>setForm({...form,is_published:e.target.checked})}/> Terbitkan untuk publik</label><button className="primary" disabled={saving}>{saving?'Menyimpan...':'Simpan Arsip'}</button></form></div>}
  {notice&&<button className="notice" onClick={()=>setNotice('')}>{notice} ×</button>}</>;
}
export default App;