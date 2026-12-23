import { useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';
import { compressImageUnder1MB } from './lib/imageCompression';
import { PublicSubmission, ScriptComments } from './components/CommunityFeatures';
import { MediaShowcase } from './components/MediaShowcase';
import { ScriptSocial, NotificationCenter, MemberProfile, MemberHub, PublicMemberProfile } from './components/MemberFeatures';
import { BookOpen, Search, LogIn, LogOut, Plus, Pencil, Trash2, X, FileText, Download, ArrowUpRight, Theater, LibraryBig, Menu, Home, Compass, UserRound, ImagePlus, ShieldPlus, UserCog, BarChart3, Clock3, ShieldCheck } from 'lucide-react';

const emptyForm = { title:'', author:'', category_id:'', synopsis:'', script_type:'Naskah', year:'', language:'Indonesia', is_published:false };
const nav = [['Beranda','home'],['Katalog Naskah','catalog'],['Komunitas','community'],['Profil','profile'],['Tentang','about']];

const AUTH_REDIRECT_URL='https://webukmkomsiuinkhasjember.github.io/komsi-teater-library/';
const KOMSI_LOGO_PATH='brand/komsi-logo.webp';
function formatBytes(bytes){return bytes<1048576?(bytes/1024).toFixed(0)+' KB':(bytes/1048576).toFixed(2)+' MB';}
const publicArtworkUrl=path=>path?supabase?.storage.from('theatre-archive').getPublicUrl(path).data.publicUrl:null;

function App(){
  const [resubmitDraft,setResubmitDraft]=useState(null);
  const [page,setPage]=useState(()=>{const params=new URLSearchParams(window.location.search);if(params.has('embed')){const embedValue=params.get('embed');return !embedValue||embedValue==='1'||embedValue==='home'?'home':'embed';}const hash=window.location.hash;if(hash.startsWith('#dokumentasi/'))return 'home';if(hash.startsWith('#naskah/'))return 'detail';if(hash.startsWith('#anggota/'))return 'memberProfile';if(new URLSearchParams(window.location.search).has('anggota'))return 'memberProfile';if(hash==='#katalog')return 'catalog';if(hash==='#komunitas')return 'community';if(hash==='#profil')return 'profile';if(hash==='#tentang')return 'about';if(hash==='#admin')return 'admin';return 'home';}),[mobileNavOpen,setMobileNavOpen]=useState(false),[communityTab,setCommunityTab]=useState('feed'),[memberProfileId,setMemberProfileId]=useState(()=>window.location.hash.startsWith('#anggota/')?window.location.hash.slice(9):new URLSearchParams(window.location.search).get('anggota')||''),[items,setItems]=useState([]),[cats,setCats]=useState([]),[session,setSession]=useState(null);
  const [query,setQuery]=useState(''),[category,setCategory]=useState('all'),[typeFilter,setTypeFilter]=useState('all'),[sort,setSort]=useState('newest'),[catalogPage,setCatalogPage]=useState(1);
  const [loginOpen,setLoginOpen]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirmPassword,setConfirmPassword]=useState(''),[displayName,setDisplayName]=useState(''),[authMode,setAuthMode]=useState('login'),[otpSent,setOtpSent]=useState(false),[otpCode,setOtpCode]=useState(''),[authBusy,setAuthBusy]=useState(false);
  const [form,setForm]=useState(emptyForm),[editing,setEditing]=useState(null),[modal,setModal]=useState(false);
  const [notice,setNotice]=useState(''),[saving,setSaving]=useState(false),[file,setFile]=useState(null),[cover,setCover]=useState(null),[coverPreview,setCoverPreview]=useState(''),[coverInfo,setCoverInfo]=useState('');
  const [catName,setCatName]=useState(''),[catDesc,setCatDesc]=useState(''),[adminMembers,setAdminMembers]=useState([]),[memberSearch,setMemberSearch]=useState(''),[stats,setStats]=useState({total:0,published:0,drafts:0,views:0,members:0,likes:0,follows:0,mediaTotal:0,mediaPublished:0,mediaHidden:0});
  const [adminSection,setAdminSection]=useState('overview'),[adminSearch,setAdminSearch]=useState('');
  const [brandLogoUrl,setBrandLogoUrl]=useState(()=>supabase?.storage.from('theatre-archive').getPublicUrl(KOMSI_LOGO_PATH).data.publicUrl||'');
  const [brandLogoAvailable,setBrandLogoAvailable]=useState(true),[brandLogoFile,setBrandLogoFile]=useState(null),[brandLogoBusy,setBrandLogoBusy]=useState(false);
  const [newAdminName,setNewAdminName]=useState(''),[newAdminEmail,setNewAdminEmail]=useState(''),[newAdminPassword,setNewAdminPassword]=useState(''),[adminCreateBusy,setAdminCreateBusy]=useState(false);
  const [adminAccounts,setAdminAccounts]=useState([]),[adminAccountsSummary,setAdminAccountsSummary]=useState({total:0,recentlyActive:0,neverSignedIn:0,managedScripts:0,managedMedia:0}),[adminAccountsBusy,setAdminAccountsBusy]=useState(false),[adminRevokeBusy,setAdminRevokeBusy]=useState('');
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
      const [all,pub,draft,views,members,likes,follows,mediaAll,mediaPub,mediaHidden]=await Promise.all([
        supabase.from('theatre_scripts').select('id',{count:'exact',head:true}),
        supabase.from('theatre_scripts').select('id',{count:'exact',head:true}).eq('is_published',true),
        supabase.from('theatre_scripts').select('id',{count:'exact',head:true}).eq('is_published',false),
        supabase.from('theatre_view_events').select('id',{count:'exact',head:true}),
        supabase.from('profiles').select('id',{count:'exact',head:true}),
        supabase.from('theatre_script_likes').select('id',{count:'exact',head:true}),
        supabase.from('theatre_member_follows').select('id',{count:'exact',head:true}),
        supabase.from('theatre_media').select('id',{count:'exact',head:true}),
        supabase.from('theatre_media').select('id',{count:'exact',head:true}).eq('is_published',true),
        supabase.from('theatre_media').select('id',{count:'exact',head:true}).eq('is_published',false)
      ]);
      setStats({total:all.count||0,published:pub.count||0,drafts:draft.count||0,views:views.count||0,members:members.count||0,likes:likes.count||0,follows:follows.count||0,mediaTotal:mediaAll.count||0,mediaPublished:mediaPub.count||0,mediaHidden:mediaHidden.count||0});
      const memberRows=await supabase.from('profiles').select('id,display_name,bio,avatar_url,created_at').order('created_at',{ascending:false}).limit(200);
      if(!memberRows.error)setAdminMembers(memberRows.data||[]);else setNotice('Direktori anggota tidak dapat dimuat: '+memberRows.error.message);
    }
  }
  useEffect(()=>{if(!supabase){setNotice('Koneksi database belum dikonfigurasi. Fitur katalog, login, upload, dan komentar belum dapat digunakan.');return;}let alive=true;supabase.auth.getSession().then(async({data})=>{const current=data.session;if(!alive)return;if(current?.user&&!current.user.email_confirmed_at&&!current.user.confirmed_at){setSession(null);await supabase.auth.signOut();setNotice('Akun belum aktif. Konfirmasi kode OTP dari email terlebih dahulu sebelum masuk.');return;}setSession(current);});const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>{if(s?.user&&!s.user.email_confirmed_at&&!s.user.confirmed_at){setSession(null);return;}setSession(s);});return()=>{alive=false;subscription.unsubscribe();};},[]);
  useEffect(()=>{const syncRoute=()=>{const hash=window.location.hash;if(hash.startsWith('#dokumentasi/'))setPage('home');else if(hash.startsWith('#naskah/'))setPage('detail');else if(hash.startsWith('#anggota/')){setMemberProfileId(hash.slice(9));setPage('memberProfile');}else if(new URLSearchParams(window.location.search).has('anggota')){setMemberProfileId(new URLSearchParams(window.location.search).get('anggota'));setPage('memberProfile');}else if(hash==='#katalog')setPage('catalog');else if(hash==='#komunitas')setPage('community');else if(hash==='#tentang')setPage('about');else if(hash==='#admin')setPage('admin');else setPage('home');};window.addEventListener('popstate',syncRoute);window.addEventListener('hashchange',syncRoute);return()=>{window.removeEventListener('popstate',syncRoute);window.removeEventListener('hashchange',syncRoute);};},[]);
  useEffect(()=>{load();},[admin]);
  useEffect(()=>{if(!supabase||admin)return;supabase.from('theatre_view_events').insert({page_path:page==='home'?'/':'/'+page}).then(({error})=>{if(error)console.warn(error.message);});},[page,admin]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),6000);return()=>clearTimeout(t);},[notice]);
  const filtered=useMemo(()=>items.filter(x=>(category==='all'||x.category_id===category)&&(typeFilter==='all'||x.script_type===typeFilter)&&[x.title,x.author,x.synopsis,x.language,x.script_type,x.theatre_categories?.name].join(' ').toLowerCase().includes(query.trim().toLocaleLowerCase('id'))).sort((a,b)=>sort==='title'?a.title.localeCompare(b.title,'id'):sort==='oldest'?new Date(a.created_at)-new Date(b.created_at):new Date(b.created_at)-new Date(a.created_at)),[items,category,typeFilter,query,sort]);
  const scriptTypes=useMemo(()=>[...new Set(items.map(x=>x.script_type).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'id')),[items]);
  const visibleAdminMembers=useMemo(()=>adminMembers.filter(m=>(m.display_name||'').toLocaleLowerCase('id').includes(memberSearch.trim().toLocaleLowerCase('id'))||(m.bio||'').toLocaleLowerCase('id').includes(memberSearch.trim().toLocaleLowerCase('id'))),[adminMembers,memberSearch]);
  const pageSize=9,pageCount=Math.max(1,Math.ceil(filtered.length/pageSize)),visibleItems=filtered.slice((catalogPage-1)*pageSize,catalogPage*pageSize);
  const hasActiveFilters=!!query.trim()||category!=='all'||typeFilter!=='all'||sort!=='newest';
  useEffect(()=>{setCatalogPage(1);},[query,category,typeFilter,sort]);
  function resetFilters(){setQuery('');setCategory('all');setTypeFilter('all');setSort('newest');setCatalogPage(1);}
  async function signIn(e){e.preventDefault();if(!supabase){setNotice('Koneksi Supabase belum dikonfigurasi.');return;}const target=email.trim().toLowerCase();if(!target||!password){setNotice('Masukkan email dan password anggota.');return;}setAuthBusy(true);try{const {data,error}=await supabase.auth.signInWithPassword({email:target,password});if(error)throw error;if(!data.session)throw new Error('Login belum menghasilkan sesi.');if(!data.session.user?.email_confirmed_at&&!data.session.user?.confirmed_at){await supabase.auth.signOut();setSession(null);throw new Error('Email belum dikonfirmasi. Masukkan kode OTP pendaftaran terlebih dahulu sebelum masuk.');}setSession(data.session);setLoginOpen(false);setOtpSent(false);setOtpCode('');setPassword('');setEmail(target);setPage(['admin','super_admin'].includes(data.session.user?.app_metadata?.role)?'admin':'home');setNotice('Berhasil masuk menggunakan email dan password.');}catch(error){setNotice('Login gagal: '+(error?.message||'Periksa email dan password.'));}finally{setAuthBusy(false);}}
  async function signUp(e){e.preventDefault();if(!supabase){setNotice('Koneksi Supabase belum tersedia.');return;}const target=email.trim().toLowerCase();if(!target){setNotice('Masukkan email yang valid.');return;}setAuthBusy(true);try{if(otpSent){const {data,error}=await supabase.auth.verifyOtp({email:target,token:otpCode.trim(),type:'signup'});if(error)throw error;if(!data.session)throw new Error('Verifikasi belum menghasilkan sesi akun.');setSession(data.session);setLoginOpen(false);setOtpSent(false);setOtpCode('');setPassword('');setConfirmPassword('');setPage('home');setNotice('Email berhasil diverifikasi. Akun anggota KOMSI TEATER LIBRARY aktif.');return;}if(!displayName.trim()){setNotice('Nama tampilan wajib diisi.');return;}if(password.length<8){setNotice('Password minimal 8 karakter.');return;}if(password!==confirmPassword){setNotice('Konfirmasi password tidak sama.');return;}const {data,error}=await supabase.auth.signUp({email:target,password,options:{data:{display_name:displayName.trim()},emailRedirectTo:AUTH_REDIRECT_URL}});if(error)throw error;if(data.session){setSession(data.session);setLoginOpen(false);setPage('home');setNotice('Akun anggota berhasil dibuat dan email sudah terverifikasi.');}else{setOtpSent(true);setOtpCode('');setPassword('');setConfirmPassword('');setNotice('Kode OTP pendaftaran telah dikirim. Masukkan kode enam digit dari email untuk mengaktifkan akun.');}}catch(error){setNotice('Pendaftaran/verifikasi gagal: '+(error?.message||'Terjadi kesalahan.'));}finally{setAuthBusy(false);}}
  async function resendConfirmation(){if(!supabase){setNotice('Koneksi Supabase belum tersedia.');return;}const target=email.trim().toLowerCase();if(!target){setNotice('Masukkan alamat email yang digunakan saat mendaftar.');return;}setAuthBusy(true);try{const {error}=await supabase.auth.resend({type:'signup',email:target,options:{emailRedirectTo:AUTH_REDIRECT_URL}});if(error)throw error;setNotice('Kode OTP pendaftaran diminta ulang. Periksa Kotak Masuk, Spam, dan Promosi.');}catch(error){setNotice('Gagal mengirim ulang OTP: '+(error?.message||'Terjadi kesalahan.'));}finally{setAuthBusy(false);}}
  function startEdit(x){setEditing(x?.id||null);setForm(x?{title:x.title||'',author:x.author||'',category_id:x.category_id||'',synopsis:x.synopsis||'',script_type:x.script_type||'Naskah',year:x.year||'',language:x.language||'Indonesia',is_published:!!x.is_published}: {...emptyForm,category_id:cats[0]?.id||''});setFile(null);setCover(null);setCoverInfo('');if(coverPreview)URL.revokeObjectURL(coverPreview);setCoverPreview(x?.cover_path?publicArtworkUrl(x.cover_path):'');setModal(true);}
  async function save(e){
    e.preventDefault();if(saving||!session?.user)return; if(!form.title.trim()){setNotice('Judul naskah wajib diisi.');return;}
    setSaving(true);
    try{
      const optimizedCover=cover?await compressImageUnder1MB(cover):null;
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
      if(next&&documentPath?.startsWith('pending-submissions/')){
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
  async function remove(x){
    if(!confirm('Hapus naskah “'+x.title+'”?'))return;
    const {error}=await supabase.from('theatre_scripts').delete().eq('id',x.id);
    if(error){setNotice(error.message);return;}
    const privatePaths=x.document_path?.startsWith('pending-submissions/')?[x.document_path]:[];
    const publicPaths=[x.cover_path,x.document_path&&!x.document_path.startsWith('pending-submissions/')?x.document_path:null].filter(Boolean);
    if(privatePaths.length)await supabase.storage.from('theatre-submissions').remove(privatePaths);
    if(publicPaths.length)await supabase.storage.from('theatre-archive').remove(publicPaths);
    await load();setNotice('Arsip berhasil dihapus.');
  }
  async function removeMember(member){
    if(!superAdmin||!member?.id)return;
    const name=member.display_name||'anggota ini';
    if(!window.confirm('Hapus akun '+name+' secara permanen?\n\nAkun tidak dapat dipulihkan. Naskah dan media yang pernah dibuat tetap tersimpan, tetapi kepemilikannya dilepas. Komentar lama tetap tampil tanpa tautan profil. Relasi follow, suka, simpan, dan notifikasi anggota ini akan dihapus.'))return;
    setSaving(true);
    try{
      const {data,error}=await supabase.functions.invoke('admin-delete-member',{body:{userId:member.id}});
      if(error)throw error;
      if(!data?.success)throw new Error(data?.error||'Penghapusan anggota gagal.');
      setAdminMembers(current=>current.filter(item=>item.id!==member.id));
      setStats(current=>({...current,members:Math.max(0,current.members-1)}));
      setNotice(data.warning||'Akun '+name+' berhasil dihapus.');
    }catch(err){setNotice('Gagal menghapus anggota: '+(err?.message||'Terjadi kesalahan.'));}
    finally{setSaving(false);}
  }
  async function createAdminAccount(e){
    e.preventDefault();
    const formElement=e.currentTarget;
    if(!superAdmin||!session?.user||adminCreateBusy)return;
    const name=newAdminName.trim(),target=newAdminEmail.trim().toLowerCase();
    if(!name||!target||newAdminPassword.length<8){setNotice('Lengkapi nama, email valid, dan password minimal 8 karakter.');return;}
    setAdminCreateBusy(true);
    try{
      const {data,error}=await supabase.functions.invoke('super-admin-create-admin',{body:{email:target,password:newAdminPassword,displayName:name}});
      if(error)throw error;
      if(!data?.success)throw new Error(data?.error||'Pembuatan akun admin gagal.');
      setNewAdminName('');setNewAdminEmail('');setNewAdminPassword('');
      formElement.reset();
      setNotice('Akun admin '+target+' berhasil dibuat. Admin dapat langsung masuk menggunakan email dan password yang ditetapkan.');
      await loadAdminAccounts();
    }catch(err){setNotice('Gagal membuat akun admin: '+(err?.message||'Terjadi kesalahan.'));}
    finally{setAdminCreateBusy(false);}
  }
  async function loadAdminAccounts(){
    if(!superAdmin||adminAccountsBusy)return;
    setAdminAccountsBusy(true);
    try{
      const {data,error}=await supabase.functions.invoke('super-admin-manage-admins',{body:{action:'list'}});
      if(error)throw error;
      if(!data?.success)throw new Error(data?.error||'Analisis Admin gagal dimuat.');
      setAdminAccounts(data.admins||[]);
      setAdminAccountsSummary(data.summary||{total:0,recentlyActive:0,neverSignedIn:0,managedScripts:0,managedMedia:0});
    }catch(err){setNotice('Gagal memuat analisis Admin: '+(err?.message||'Terjadi kesalahan.'));}
    finally{setAdminAccountsBusy(false);}
  }
  async function revokeAdminAccount(account){
    if(!superAdmin||!account?.id||adminRevokeBusy)return;
    const name=account.displayName||account.email;
    if(!window.confirm('Copot hak akses Admin dari '+name+'?\\n\\nAkun tidak dihapus. Pengguna akan kembali menjadi anggota biasa dan tidak dapat membuka Portal Admin setelah token akses diperbarui.'))return;
    setAdminRevokeBusy(account.id);
    try{
      const {data,error}=await supabase.functions.invoke('super-admin-manage-admins',{body:{action:'revoke',userId:account.id}});
      if(error)throw error;
      if(!data?.success)throw new Error(data?.error||'Hak akses Admin gagal dicopot.');
      setAdminAccounts(current=>current.filter(item=>item.id!==account.id));
      setAdminAccountsSummary(current=>({...current,total:Math.max(0,current.total-1),recentlyActive:account.lastSignInAt&&Date.now()-new Date(account.lastSignInAt).getTime()<=30*86400000?Math.max(0,current.recentlyActive-1):current.recentlyActive,neverSignedIn:!account.lastSignInAt?Math.max(0,current.neverSignedIn-1):current.neverSignedIn,managedScripts:Math.max(0,current.managedScripts-account.scripts),managedMedia:Math.max(0,current.managedMedia-account.media)}));
      setNotice('Hak akses Admin '+name+' berhasil dicopot. Akun dan seluruh karya tetap tersimpan.');
    }catch(err){setNotice('Gagal mencopot Admin: '+(err?.message||'Terjadi kesalahan.'));}
    finally{setAdminRevokeBusy('');}
  }
  async function uploadBrandLogo(e){
    e.preventDefault();
    const formElement=e.currentTarget;
    if(!superAdmin||!session?.user||!brandLogoFile||brandLogoBusy)return;
    if(!brandLogoFile.type?.startsWith('image/')){setNotice('Pilih file gambar logo yang valid.');return;}
    setBrandLogoBusy(true);
    try{
      const optimized=await compressImageUnder1MB(brandLogoFile);
      const {error}=await supabase.storage.from('theatre-archive').upload(KOMSI_LOGO_PATH,optimized,{upsert:true,contentType:'image/webp',cacheControl:'0'});
      if(error)throw error;
      const publicUrl=supabase.storage.from('theatre-archive').getPublicUrl(KOMSI_LOGO_PATH).data.publicUrl;
      setBrandLogoUrl(publicUrl+'?v='+Date.now());
      setBrandLogoAvailable(true);
      setBrandLogoFile(null);
      formElement.reset();
      setNotice('Logo KOMSI berhasil diperbarui dan otomatis digunakan pada header serta identitas dokumentasi.');
    }catch(error){setNotice('Gagal mengunggah logo KOMSI: '+(error?.message||'Terjadi kesalahan.'));}
    finally{setBrandLogoBusy(false);}
  }
  async function addCategory(e){e.preventDefault();const name=catName.trim();if(!name)return;const slug=name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');const {error}=await supabase.from('theatre_categories').insert({name,slug,description:catDesc});if(error){setNotice('Gagal menambah kategori: '+error.message);return;}setCatName('');setCatDesc('');await load();setNotice('Kategori ditambahkan.');}
  async function openDetail(x){window.location.hash='naskah/'+x.id;setPage('detail');if(!admin)await supabase?.from('theatre_view_events').insert({script_id:x.id,page_path:'/naskah/'+x.id});}
  async function openDocument(path){
    if(!path||!supabase)return;
    const popup=window.open('about:blank','_blank');
    if(!popup){setNotice('Browser memblokir jendela dokumen. Izinkan pop-up untuk website KOMSI lalu coba lagi.');return;}
    popup.opener=null;popup.document.title='Membuka dokumen KOMSI…';popup.document.body.innerHTML='<p style="font-family:sans-serif;padding:24px">Menyiapkan dokumen naskah…</p>';
    const bucket=path.startsWith('pending-submissions/')?'theatre-submissions':'theatre-archive';
    const {data,error}=await supabase.storage.from(bucket).createSignedUrl(path,3600);
    if(error||!data?.signedUrl){popup.close();setNotice('Dokumen tidak dapat dibuka: '+(error?.message||'Tautan dokumen tidak tersedia.'));return;}
    popup.location.replace(data.signedUrl);
  }
  const openOriginalFromEmbed=(control)=>{
    // Always target the standalone GitHub Pages app, not the Google Sites
    // host page or the current embedded URL. The embed frame itself stays untouched.
    const baseUrl=new URL('https://webukmkomsiuinkhasjember.github.io/komsi-teater-library/');
    baseUrl.search='';
    baseUrl.hash='';
    let destination=null;
    if(control?.matches('a[href]')){
      const href=control.getAttribute('href');
      if(href&&href!=='#'&&!/^javascript:/i.test(href)){
        destination=new URL(href,baseUrl);
        destination.searchParams.delete('embed');
        destination.searchParams.delete('id');
      }
    }
    if(!destination){
      destination=new URL(baseUrl);
      const label=(control?.getAttribute('aria-label')||control?.innerText||control?.textContent||'').trim().toLocaleLowerCase('id');
      const scriptCard=control?.closest('[data-embed-script-id]');
      const scriptId=scriptCard?.getAttribute('data-embed-script-id');
      if(scriptId&&/lihat naskah|detail|baca naskah/.test(label)) destination.hash='naskah/'+encodeURIComponent(scriptId);
      else if(/buka katalog|jelajah(i)? arsip|semua naskah|lihat semua|katalog|arsip|koleksi/.test(label)) destination.hash='katalog';
      else if(/komunitas/.test(label)) destination.hash='komunitas';
      else if(/tentang/.test(label)) destination.hash='tentang';
      else if(/profil|akun/.test(label)) destination.hash='profil';
      else if(/buka beranda asli|beranda|home|logo/.test(label)) destination.hash='';
    }
    // Open only a new top-level tab. Never assign location or history in this frame.
    const opened=window.open(destination.toString(),'_blank');
    if(opened) opened.opener=null;
  };
  const handleEmbedClickCapture=e=>{
    const control=e.target.closest('a[href],button,[role="button"],input[type="submit"],[data-embed-link]');
    if(!control)return;
    e.preventDefault();
    e.stopPropagation();
    openOriginalFromEmbed(control);
  };
  const embedMode=new URLSearchParams(window.location.search).has('embed');
  const embedParam=new URLSearchParams(window.location.search).get('embed');
  const embedHome=embedMode&&(!embedParam||['1','home','true','beranda'].includes(embedParam.toLowerCase()));
  const embedScriptId=embedParam&&embedParam!=='1'&&embedParam!=='home'?embedParam:new URLSearchParams(window.location.search).get('id');
  const current=embedMode?items.find(x=>x.id===embedScriptId&&x.is_published):items.find(x=>x.id===window.location.hash.replace('#naskah/',''));
  const embedDocumentUrl=current?.document_path?supabase?.storage.from('theatre-archive').getPublicUrl(current.document_path).data.publicUrl:null;
  return <>{!embedMode&&<header><button className="brand" onClick={()=>{setPage('home');history.pushState({},'','#');}}><span className="brand-mark">{brandLogoAvailable&&brandLogoUrl?<img src={brandLogoUrl} alt="Logo KOMSI" onError={()=>setBrandLogoAvailable(false)}/>:<span>K</span>}</span><span>KOMSI <b>TEATER LIBRARY</b><small>ARSIP & PENGETAHUAN PERTUNJUKAN</small></span></button><nav className={mobileNavOpen?'mobile-open':''} aria-label="Navigasi utama">{nav.map(([label,key])=><button key={key} className={page===key?'active':''} onClick={()=>{setPage(key);setMobileNavOpen(false);if(key==='community')setCommunityTab('feed');history.pushState({},'','#'+(key==='catalog'?'katalog':key==='home'?'':key==='community'?'komunitas':key==='profile'?'profil':key==='about'?'tentang':key));}}>{label}</button>)}</nav><div className={`head-actions ${admin ? 'admin-head-actions' : ''}`}>{session?.user?<><button onClick={()=>{if(admin){setPage('admin');setAdminSection('overview');history.pushState({},'','#admin');}else{setPage('profile');history.pushState({},'','#profil');}}}>{admin?'Portal Admin':(session.user.user_metadata?.display_name||session.user.email?.split('@')[0]||'Akun')}</button><button onClick={async()=>{await supabase.auth.signOut();setSession(null);setPage('home');history.pushState({},'','#');setNotice('Kamu berhasil keluar.');}} aria-label="Keluar"><LogOut size={17}/> Keluar</button></>:<><button onClick={()=>{setAuthMode('signup');setLoginOpen(true)}}>Daftar Gratis</button><button onClick={()=>{setAuthMode('login');setLoginOpen(true)}}><LogIn size={16}/> Masuk</button></>}<NotificationCenter session={session} onOpenScript={id=>{window.location.hash='naskah/'+id;setPage('detail');}} onOpenMember={id=>{setMemberProfileId(id);history.pushState({},'','#anggota/'+id);setPage('memberProfile');}} onOpenSubmission={()=>{const url=new URL(window.location.href);url.searchParams.delete('anggota');url.hash='profil';history.pushState({},'',url);setPage('profile');}}/><button className="mobile-menu" onClick={()=>setMobileNavOpen(v=>!v)} aria-label={mobileNavOpen?'Tutup menu':'Buka menu'} aria-expanded={mobileNavOpen}><Menu/></button></div></header>}
  {page==='embed'&&<main className="embed-page" onClickCapture={handleEmbedClickCapture}>{!embedScriptId?<section className="embed-message"><b>KOMSI TEATER LIBRARY</b><h1>Halaman Embed</h1><p>Tambahkan ID naskah pada parameter <code>?embed=ID_NASKAH</code> untuk menampilkan arsip di dalam halaman ini.</p></section>:!current?<section className="embed-message"><b>KOMSI TEATER LIBRARY</b><h1>Arsip tidak tersedia</h1><p>Naskah tidak ditemukan atau belum diterbitkan untuk publik.</p></section>:<article className="embed-document"><div className="embed-brand"><span className="embed-mark">{brandLogoAvailable&&brandLogoUrl?<img src={brandLogoUrl} alt="Logo KOMSI" onError={()=>setBrandLogoAvailable(false)}/>:<span>K</span>}</span><span><b>KOMSI</b><small>TEATER LIBRARY</small></span></div>{current.cover_path&&<img className="embed-cover" src={publicArtworkUrl(current.cover_path)} alt={'Artwork '+current.title}/>}<div className="embed-copy"><small className="eyebrow">{current.script_type||'NASKAH'} · {current.theatre_categories?.name||'KOLEKSI TEATER'}</small><h1>{current.title}</h1><p className="embed-meta">{current.author||'Penulis belum dicantumkan'} · {current.year||'Tahun tidak dicantumkan'} · {current.language||'Indonesia'}</p>{current.synopsis&&<p className="embed-synopsis">{current.synopsis}</p>}</div>{embedDocumentUrl?<iframe className="embed-pdf" src={embedDocumentUrl+'#toolbar=1&navpanes=0&view=FitH'} title={'Dokumen naskah '+current.title} loading="lazy"/>:<div className="embed-no-pdf">Dokumen PDF belum tersedia untuk naskah ini.</div>}<a className="embed-open-link" href={embedDocumentUrl||'#'} target="_blank" rel="noreferrer" onClick={e=>{if(!embedDocumentUrl)e.preventDefault();}}>Buka dokumen di tab baru ↗</a><small className="embed-credit">KOMSI TEATER LIBRARY · UKM KOMSI UIN KHAS JEMBER</small></article>}</main>}
  {page==='home'&&<div className={embedHome?'embed-home':''} onClickCapture={embedHome?handleEmbedClickCapture:undefined}><section className="hero"><div><small>RUANG ARSIP SENI PERTUNJUKAN</small><h1>Merawat cerita.<br/><i>Menghidupkan panggung.</i></h1><p>Perpustakaan digital naskah, gagasan, dan dokumentasi teater UKM Komunitas Seni UIN KHAS Jember.</p><div className="hero-actions"><button className="primary" onClick={()=>setPage('catalog')}>Jelajahi Arsip <ArrowUpRight size={16}/></button>{embedHome&&<button type="button" className="embed-original-home-button" aria-label="Buka beranda asli">Buka Beranda Asli <ArrowUpRight size={17}/></button>}</div></div><div className="hero-seal"><Theater size={44}/><span>TEATER<br/>KOMSI</span></div></section><section className="intro"><small>ARSIP YANG TERUS BERTUMBUH</small><h2>Tempat naskah dan pengetahuan <i>menemukan ruang.</i></h2><p>Menghimpun karya, naskah pertunjukan, dan referensi teater sebagai bagian dari ingatan kolektif serta proses belajar anggota KOMSI.</p></section>{session?.user&&<PublicSubmission session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true);}}/>}<section className="home-script-showcase"><div className="home-showcase-head"><div><small className="eyebrow">PILIHAN PENGELOLA</small><h2>Naskah <i>pilihan.</i></h2><p>Jelajahi karya dan cerita yang tersimpan dalam arsip teater.</p></div><button className="text-link" onClick={()=>setPage('catalog')}>Semua naskah <ArrowUpRight size={15}/></button></div><div className="home-script-grid">{items.filter(x=>x.is_published).slice(0,4).map(x=><article className="home-script-card" key={x.id} data-embed-script-id={x.id}><div className="home-script-cover">{x.cover_path?<img src={publicArtworkUrl(x.cover_path)} alt={'Artwork '+x.title}/>:<FileText size={34}/>}</div><small>{x.script_type} · {x.year||'Arsip KOMSI'}</small><h3>{x.title}</h3><p>{x.author||'Penulis belum dicantumkan'}</p><button className="text-link" onClick={()=>openDetail(x)}>Lihat naskah <ArrowUpRight size={14}/></button></article>)}</div>{!items.some(x=>x.is_published)&&<p className="home-showcase-empty">Naskah yang sudah diterbitkan akan tampil di bagian ini.</p>}</section><MediaShowcase isAdmin={admin} session={session} logoUrl={brandLogoAvailable?brandLogoUrl:''}/><section className="home-cta"><div><BookOpen size={28}/><h2>Jelajahi koleksi teater</h2><p>Temukan naskah berdasarkan judul, penulis, kategori, atau tahun.</p></div><button className="primary" onClick={()=>setPage('catalog')}>Buka Katalog</button></section></div>}
  {page==='catalog'&&<main className="content"><small className="eyebrow">KOLEKSI DIGITAL</small><h1>Katalog <i>Naskah.</i></h1><p className="lead">Ruang temu untuk karya dan referensi seni pertunjukan.</p><div className="filters"><label><Search size={17}/><input aria-label="Cari naskah" placeholder="Cari judul, penulis, atau kata kunci..." value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button type="button" className="clear-search" onClick={()=>setQuery('')} aria-label="Hapus pencarian"><X size={15}/></button>}</label><select aria-label="Filter kategori" value={category} onChange={e=>setCategory(e.target.value)}><option value="all">Semua kategori</option>{cats.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><select aria-label="Filter jenis naskah" value={typeFilter} onChange={e=>setTypeFilter(e.target.value)}><option value="all">Semua jenis</option>{scriptTypes.map(t=><option key={t} value={t}>{t}</option>)}</select><select aria-label="Urutkan koleksi" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Terbaru</option><option value="oldest">Terlama</option><option value="title">Judul A–Z</option></select>{hasActiveFilters&&<button type="button" className="reset-filters" onClick={resetFilters}>Atur ulang</button>}</div><p className="count" aria-live="polite">Menampilkan {filtered.length} dari {items.length} koleksi</p>{session?.user&&<PublicSubmission session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true);}}/>}<div className="cards">{visibleItems.map(x=><article key={x.id}><div className="cover">{x.cover_path?<img src={publicArtworkUrl(x.cover_path)} alt={'Artwork '+x.title}/>:<FileText size={38}/>}<small>{x.script_type}</small></div><div className="card-body"><small>{x.theatre_categories?.name||'Koleksi Teater'} · {x.year||'Tahun tidak dicantumkan'}</small><h2>{x.title}</h2><p className="author">Oleh {x.author||'Penulis belum dicantumkan'}</p><p>{x.synopsis||'Belum ada sinopsis.'}</p><button className="text-link" onClick={()=>openDetail(x)}>Baca detail <ArrowUpRight size={15}/></button>{admin&&<div className="actions"><button onClick={()=>startEdit(x)}><Pencil size={14}/> Edit</button><button onClick={()=>togglePublish(x)}>{x.is_published?'Unpublish':'Terbitkan'}</button><button onClick={()=>remove(x)}><Trash2 size={14}/></button></div>}</div></article>)}</div>{filtered.length>pageSize&&<nav className="catalog-pagination" aria-label="Halaman katalog"><button disabled={catalogPage===1} onClick={()=>setCatalogPage(p=>Math.max(1,p-1))}>Sebelumnya</button><span>Halaman {catalogPage} dari {pageCount}</span><button disabled={catalogPage===pageCount} onClick={()=>setCatalogPage(p=>Math.min(pageCount,p+1))}>Berikutnya</button></nav>}{!filtered.length&&<div className="empty"><LibraryBig size={32}/><h2>{items.length?'Naskah tidak ditemukan':'Belum ada arsip'}</h2><p>{items.length?'Coba kata kunci atau kategori lain, atau atur ulang filter.':'Konten yang sudah diterbitkan akan muncul di sini.'}</p>{items.length&&hasActiveFilters&&<button className="primary" onClick={resetFilters}>Atur ulang pencarian</button>}</div>}</main>}
  {page==='detail'&&<main className="content detail"><button className="back" onClick={()=>setPage('catalog')}>← Kembali ke katalog</button>{current?<><small className="eyebrow">ARSIP NASKAH · {current.script_type}</small>{current.cover_path&&<img className="detail-artwork" src={publicArtworkUrl(current.cover_path)} alt={'Artwork '+current.title}/>}<h1>{current.title}</h1><p className="lead">Oleh {current.author||'Penulis belum dicantumkan'} · {current.year||'Tahun tidak dicantumkan'} · {current.language}</p><section className="synopsis"><h2>Sinopsis</h2><p>{current.synopsis||'Belum ada sinopsis untuk naskah ini.'}</p></section><section className="document-card"><FileText size={30}/><div><b>Dokumen naskah</b><small>{current.document_path?'Dokumen tersedia untuk dibuka':'Dokumen belum diunggah'}</small></div><button className="primary" disabled={!current.document_path} onClick={()=>openDocument(current.document_path)}><Download size={16}/> Buka dokumen</button></section><ScriptSocial scriptId={current.id} session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true)}}/><ScriptComments scriptId={current.id} isAdmin={admin} session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true)}}/>{admin&&<div className="actions"><button onClick={()=>startEdit(current)}><Pencil size={15}/> Edit arsip</button><button onClick={()=>togglePublish(current)}>{current.is_published?'Unpublish':'Terbitkan'}</button></div>}</>:<div className="empty"><h2>Arsip tidak ditemukan</h2><button onClick={()=>setPage('catalog')}>Kembali</button></div>}</main>}
  {page==='community'&&<MemberHub initialTab={communityTab} initialProfileId={new URLSearchParams(window.location.search).get('anggota')} session={session} uploadPanel={session?.user?(refreshCommunity=><PublicSubmission session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true);}} initialSubmission={resubmitDraft} onResubmitted={()=>{setResubmitDraft(null);refreshCommunity();}}/>):null} onLogin={()=>{setAuthMode('login');setLoginOpen(true)}} onOpenMember={id=>{setMemberProfileId(id);history.pushState({},'','#anggota/'+id);setPage('memberProfile');}} onOpenScript={x=>{window.location.hash='naskah/'+x.id;setPage('detail');}} onResubmit={x=>{setResubmitDraft(x);document.querySelector('.community-submit')?.scrollIntoView({behavior:'smooth',block:'start'});}}/>}
  {page==='memberProfile'&&<PublicMemberProfile memberId={memberProfileId} session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true)}} onBack={()=>{history.pushState({},'','#komunitas');setPage('community');}} onOpenScript={x=>{window.location.hash='naskah/'+x.id;setPage('detail');}}/>}
  {page==='profile'&&<MemberHub profileOnly initialTab="profile" session={session} onLogin={()=>{setAuthMode('login');setLoginOpen(true)}} onOpenScript={x=>{window.location.hash='naskah/'+x.id;setPage('detail');}} onResubmit={x=>{setResubmitDraft(x);setPage('community');setCommunityTab('feed');history.pushState({},'','#komunitas');window.setTimeout(()=>document.querySelector('.community-submit')?.scrollIntoView({behavior:'smooth',block:'start'}),120);}}/>}
  {page==='about'&&<main className="content about"><small className="eyebrow">TENTANG PERPUSTAKAAN</small><h1>Merawat <i>ingatan panggung.</i></h1><p className="lead">KOMSI TEATER LIBRARY merupakan ruang arsip digital untuk menghimpun naskah, karya, dan pengetahuan seni teater UKM Komunitas Seni UIN KHAS Jember.</p><h2>Harmonis · Kritis · Kreatif</h2></main>}
  {page==='admin'&&admin&&<main className="content admin admin-portal">
    <div className="admin-portal-heading"><div><small className="eyebrow">KOMSI TEATER LIBRARY · PANEL PENGELOLA</small><h1>Portal <i>Admin.</i></h1><p>Kelola arsip naskah, anggota, kategori, dan dokumentasi dalam satu ruang kerja.</p></div><span className="admin-role-pill">{superAdmin?'SUPER ADMIN':'ADMIN'}</span></div>
    <nav className="admin-workspace-nav" aria-label="Menu portal admin">{[['overview','Ringkasan'],['activity','Aktivitas'],['scripts','Arsip Naskah'],['members','Anggota'],['categories','Kategori'],['media','Galeri Media'],...(superAdmin?[['admins','Kelola Admin'],['branding','Identitas KOMSI']]:[])].map(([key,label])=><button type="button" key={key} className={adminSection===key?'active':''} onClick={()=>{setAdminSection(key);if(key==='admins'&&superAdmin)loadAdminAccounts();}}>{label}</button>)}</nav>
    {adminSection==='overview'&&<>
      <section className="admin-welcome"><div><small>SELAMAT DATANG KEMBALI</small><h2>Ruang kendali arsip KOMSI</h2><p>Pantau perkembangan perpustakaan naskah dan tindak lanjuti pekerjaan yang membutuhkan perhatian.</p></div><button className="primary" onClick={()=>startEdit(null)}><Plus size={17}/> Tambah Naskah</button></section>
      <div className="stats admin-stats"><div><small>Total Arsip</small><b>{stats.total}</b></div><div><small>Naskah Terbit</small><b>{stats.published}</b></div><div><small>Draft / Tersembunyi</small><b>{stats.drafts}</b></div><div><small>Kunjungan</small><b>{stats.views}</b></div><div><small>Anggota</small><b>{stats.members}</b></div><div><small>Total Suka</small><b>{stats.likes}</b></div><div><small>Relasi Mengikuti</small><b>{stats.follows}</b></div><div className="admin-media-stat"><small>Total Dokumentasi</small><b>{stats.mediaTotal}</b><span>{stats.mediaPublished} ditampilkan · {stats.mediaHidden} disembunyikan</span></div></div>
      <div className="admin-quick-grid"><button onClick={()=>setAdminSection('scripts')}><FileText/><b>Kelola arsip naskah</b><small>{stats.total} naskah · {stats.published} terbit · {stats.drafts} draft</small></button><button onClick={()=>setAdminSection('members')}><UserRound/><b>Direktori anggota</b><small>{stats.members} akun terdaftar</small></button><button onClick={()=>setAdminSection('media')}><LibraryBig/><b>Galeri media</b><small>{stats.mediaTotal} dokumentasi diunggah · {stats.mediaPublished} ditampilkan</small></button></div>
      <section className="category-admin admin-recent"><div className="admin-section-title"><div><h2>Arsip terbaru</h2><p>Perubahan terakhir pada koleksi naskah.</p></div><button onClick={()=>setAdminSection('scripts')}>Lihat semua ↗</button></div>{items.slice(0,5).map(x=><div className="admin-recent-row" key={x.id}><span><b>{x.title}</b><small>{x.author||'Penulis belum dicantumkan'} · {new Date(x.created_at).toLocaleDateString('id-ID')}</small></span><em className={x.is_published?'is-published':'is-hidden'}>{x.is_published?'Terbit':'Tersembunyi'}</em></div>)}{!items.length&&<p>Belum ada arsip naskah.</p>}</section>
    </>}
    {adminSection==='activity'&&<section className="category-admin admin-activity-panel"><div className="admin-section-title"><div><h2>Aktivitas Sistem</h2><p>Riwayat terbaru anggota dan penerbitan naskah. Bagian ini hanya tersedia di Portal Admin.</p></div></div><div className="activity-timeline">{[...items.filter(x=>x.is_published).map(x=>({id:'script-'+x.id,date:x.published_at||x.created_at,kind:'script',title:x.title,person:adminMembers.find(m=>m.id===x.created_by)})),...adminMembers.map(m=>({id:'member-'+m.id,date:m.created_at,kind:'member',person:m}))].sort((x,y)=>new Date(y.date)-new Date(x.date)).slice(0,60).map(item=><article className="activity-item" key={item.id}><span className="activity-marker">{item.kind==='script'?<BookOpen size={16}/>:<UserRound size={16}/>}</span><div className="activity-content"><div className="activity-person"><span className="admin-activity-avatar">{(item.person?.display_name||'K').slice(0,1).toUpperCase()}</span><b>{item.person?.display_name||'Anggota KOMSI'}</b><small>{new Date(item.date).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})}</small></div>{item.kind==='script'?<p>menerbitkan naskah <b>{item.title}</b>.</p>:<p>bergabung dengan komunitas KOMSI.</p>}</div></article>)}</div>{!items.some(x=>x.is_published)&&!adminMembers.length&&<p>Belum ada aktivitas.</p>}</section>}
    {adminSection==='scripts'&&<section className="category-admin"><div className="admin-section-title"><div><h2>Manajemen Arsip Naskah</h2><p>Edit metadata, atur status tayang, atau hapus arsip.</p></div><button className="primary" onClick={()=>startEdit(null)}><Plus size={15}/> Tambah Naskah</button></div><label className="admin-search"><Search size={16}/><input value={adminSearch} onChange={e=>setAdminSearch(e.target.value)} placeholder="Cari judul, penulis, atau kategori…"/></label><div className="admin-list">{items.filter(x=>[x.title,x.author,x.theatre_categories?.name].join(' ').toLocaleLowerCase('id').includes(adminSearch.trim().toLocaleLowerCase('id'))).map(x=><div key={x.id}><span><b>{x.title}</b><small>{x.author||'Penulis belum dicantumkan'} · {x.submission_status==='pending'?'Kiriman lama · belum terbit':x.submission_status==='rejected'?'Tidak diterbitkan':x.is_published?'Terbit':'Draft / tersembunyi'}</small></span><button aria-label="Edit naskah" onClick={()=>startEdit(x)}><Pencil size={15}/></button><button onClick={()=>togglePublish(x)}>{x.is_published?'Sembunyikan':'Terbitkan'}</button><button aria-label="Hapus naskah" onClick={()=>remove(x)}><Trash2 size={15}/></button></div>)}</div>{!items.length&&<p>Belum ada naskah di arsip.</p>}</section>}
    </>}
    {adminSection==='members'&&<section className="category-admin admin-members"><div className="admin-members-head"><div><h2>Direktori Anggota</h2><p>Daftar profil anggota yang terdaftar di KOMSI TEATER LIBRARY.</p></div><label><Search size={15}/><input aria-label="Cari anggota" placeholder="Cari nama atau bio anggota…" value={memberSearch} onChange={e=>setMemberSearch(e.target.value)}/></label></div>{visibleAdminMembers.length?<div className="admin-member-grid">{visibleAdminMembers.map(m=><article className="admin-member-card" key={m.id}>{m.avatar_url?<img src={m.avatar_url} alt={'Foto '+m.display_name}/>:<span className="admin-member-avatar">{(m.display_name||'K').trim().slice(0,1).toUpperCase()}</span>}<div><b>{m.display_name||'Anggota KOMSI'}</b><small>{m.bio||'Belum mengisi bio'}</small><small>Bergabung {new Date(m.created_at).toLocaleDateString('id-ID',{dateStyle:'medium'})}</small><small>{items.filter(x=>x.created_by===m.id).length} kiriman naskah</small></div>{superAdmin&&<button type="button" className="admin-member-delete" disabled={saving} onClick={()=>removeMember(m)}><Trash2 size={14}/> Hapus anggota</button>}</article>)}</div>:<p>{memberSearch?'Anggota tidak ditemukan.':'Belum ada profil anggota.'}</p>}</section>}
    {adminSection==='categories'&&<section className="category-admin"><h2>Manajemen Kategori</h2><p>Tambahkan kategori untuk membantu pengunjung menemukan naskah.</p><form onSubmit={addCategory}><input required maxLength="80" placeholder="Nama kategori" value={catName} onChange={e=>setCatName(e.target.value)}/><input maxLength="240" placeholder="Deskripsi singkat" value={catDesc} onChange={e=>setCatDesc(e.target.value)}/><button className="primary">Tambah Kategori</button></form><div className="admin-category-list">{cats.map(c=><span key={c.id}>{c.name}</span>)}</div>{!cats.length&&<p>Belum ada kategori.</p>}</section>}
    {adminSection==='admins'&&superAdmin&&<div className="admin-management-page">
      <section className="brand-admin-panel admin-account-panel"><div className="brand-admin-heading"><div><small className="eyebrow">MANAJEMEN AKSES</small><h2>Kelola Admin</h2><p>Pantau kinerja pengelola, lihat aktivitas terakhir, dan atur hak akses Admin. Pencopotan akses tidak menghapus akun maupun karya.</p></div><span className="brand-admin-status">KHUSUS SUPER ADMIN</span></div>
        <div className="admin-analytics-grid">
          <article><span><ShieldCheck size={17}/></span><small>Total Admin aktif</small><b>{adminAccountsSummary.total}</b><em>akun dengan akses pengelola</em></article>
          <article><span><Clock3 size={17}/></span><small>Aktif 30 hari terakhir</small><b>{adminAccountsSummary.recentlyActive}</b><em>pernah masuk dalam 30 hari</em></article>
          <article><span><UserRound size={17}/></span><small>Belum pernah masuk</small><b>{adminAccountsSummary.neverSignedIn}</b><em>akun tanpa riwayat login</em></article>
          <article><span><BarChart3 size={17}/></span><small>Karya yang dikelola</small><b>{adminAccountsSummary.managedScripts+adminAccountsSummary.managedMedia}</b><em>{adminAccountsSummary.managedScripts} naskah · {adminAccountsSummary.managedMedia} dokumentasi</em></article>
        </div>
        <div className="admin-account-list-head"><div><h3>Daftar Admin</h3><p>Analisis berdasarkan akun dan konten yang dibuat oleh masing-masing Admin.</p></div><button type="button" className="admin-refresh-button" onClick={loadAdminAccounts} disabled={adminAccountsBusy}>{adminAccountsBusy?'Memuat…':'↻ Perbarui data'}</button></div>
        {adminAccountsBusy&&!adminAccounts.length?<div className="admin-accounts-empty">Memuat data Admin dan analisis aktivitas…</div>:adminAccounts.length?<div className="admin-accounts-list">{adminAccounts.map(account=><article className="admin-account-row" key={account.id}>
          <div className="admin-account-person">{account.avatarUrl?<img src={account.avatarUrl} alt=""/>:<span>{(account.displayName||'A').slice(0,1).toUpperCase()}</span>}<div><b>{account.displayName}</b><small>{account.email}</small><em>Bergabung {new Date(account.createdAt).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})}</em></div></div>
          <div className="admin-account-metrics"><span><b>{account.scripts}</b><small>Naskah</small></span><span><b>{account.media}</b><small>Dokumentasi</small></span><span><b>{account.lastSignInAt?new Date(account.lastSignInAt).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):'—'}</b><small>Login terakhir</small></span></div>
          <button type="button" className="admin-revoke-button" disabled={adminRevokeBusy===account.id||!!adminRevokeBusy} onClick={()=>revokeAdminAccount(account)}><ShieldPlus size={15}/>{adminRevokeBusy===account.id?'Memproses…':'Copot Admin'}</button>
        </article>)}</div>:<div className="admin-accounts-empty">Belum ada akun Admin tambahan. Buat Admin pertama melalui formulir di bawah.</div>}
      </section>
      <section className="brand-admin-panel admin-account-panel admin-create-panel"><div className="brand-admin-heading"><div><small className="eyebrow">TAMBAH PENGELOLA</small><h2>Tambah Akun Admin</h2><p>Buat akun pengelola baru. Hak akses admin diberikan melalui server dan tidak dapat dipilih atau diubah oleh pengguna biasa.</p></div><span className="brand-admin-status">AMAN · SERVER-SIDE</span></div><div className="admin-account-notice"><ShieldPlus size={19}/><span><b>Akses terbatas</b>Hanya Super Admin yang dapat membuat akun admin. Akun yang dibuat akan langsung terverifikasi dan dapat masuk menggunakan email serta password yang ditetapkan.</span></div><form className="admin-account-form" onSubmit={createAdminAccount}><label>Nama admin<input required maxLength="80" autoComplete="name" value={newAdminName} onChange={e=>setNewAdminName(e.target.value)} placeholder="Nama pengelola"/></label><label>Email admin<input required type="email" autoComplete="email" value={newAdminEmail} onChange={e=>setNewAdminEmail(e.target.value)} placeholder="admin@contoh.com"/></label><label>Password awal<input required type="password" minLength="8" autoComplete="new-password" value={newAdminPassword} onChange={e=>setNewAdminPassword(e.target.value)} placeholder="Minimal 8 karakter"/><small>Berikan password awal secara pribadi kepada admin baru.</small></label><button className="primary" disabled={adminCreateBusy||!newAdminName.trim()||!newAdminEmail.trim()||newAdminPassword.length<8}><UserCog size={16}/>{adminCreateBusy?'Membuat akun…':'Buat akun admin'}</button></form></section>
    </div>}
    {adminSection==='branding'&&superAdmin&&<section className="brand-admin-panel"><div className="brand-admin-heading"><div><small className="eyebrow">PENGATURAN WEBSITE</small><h2>Identitas & Logo KOMSI</h2><p>Kelola logo resmi yang digunakan secara konsisten di seluruh KOMSI TEATER LIBRARY.</p></div><span className="brand-admin-status">IDENTITAS GLOBAL</span></div><div className="brand-admin-layout"><div className="brand-preview-card"><div className="brand-preview-top"><b>Logo saat ini</b><small>Pratinjau tampilan</small></div><div className="brand-logo-preview">{brandLogoAvailable&&brandLogoUrl?<img src={brandLogoUrl} alt="Pratinjau logo KOMSI" onError={()=>setBrandLogoAvailable(false)}/>:<span>KOMSI</span>}</div><div className="brand-preview-caption"><b>Identitas KOMSI</b><small>Logo menyesuaikan ukuran area header dan dokumentasi tanpa mengubah proporsi.</small></div></div><form className="brand-logo-form" onSubmit={uploadBrandLogo}><div className="brand-upload-icon"><ImagePlus size={22}/></div><h3>Unggah logo baru</h3><p>Pilih file logo resmi. Sistem akan mengoptimalkan ukuran dan formatnya secara otomatis.</p><label>File logo KOMSI<input type="file" accept="image/jpeg,image/png,image/webp" required onChange={e=>setBrandLogoFile(e.target.files?.[0]||null)}/><small>{brandLogoFile?brandLogoFile.name+' · '+(brandLogoFile.size/1024/1024).toFixed(2)+' MB':'PNG transparan disarankan · JPG, PNG, WebP · maksimal 20 MB'}</small></label><div className="brand-upload-hint"><b>Optimasi otomatis</b><span>Konversi WebP · ukuran akhir di bawah 1 MB</span></div><button className="primary" disabled={!brandLogoFile||brandLogoBusy}><ImagePlus size={16}/>{brandLogoBusy?'Mengompres & mengunggah…':'Simpan dan gunakan logo'}</button></form></div><div className="brand-logo-note"><b>Penggunaan otomatis</b><span>Logo baru langsung digunakan pada header website, halaman embed, dan identitas halaman detail dokumentasi. Logo sebelumnya akan digantikan.</span></div></section>}
    {adminSection==='media'&&<MediaShowcase isAdmin={admin} session={session}/>}
  </main>}
  {page==='admin'&&!admin&&<main className="content admin"><small className="eyebrow">RUANG PENGELOLA</small><h1>Portal <i>Admin.</i></h1><div className="empty"><LogIn size={32}/><h2>Akses admin belum aktif</h2><p>{session?'Akun yang sedang masuk belum memiliki hak akses admin.':'Silakan masuk menggunakan akun pengelola yang telah diberi hak akses admin.'}</p>{!session&&<button className="primary" onClick={()=>setLoginOpen(true)}>Login Admin</button>}</div></main>}
  {!embedMode&&<nav className="ig-bottom-nav" aria-label="Navigasi utama mobile">
    <button className={page==='home'?'active':''} onClick={()=>{setPage('home');history.pushState({},'','#');}} aria-label="Beranda"><Home size={21}/><span>Beranda</span></button>
    <button className={page==='catalog'?'active':''} onClick={()=>{setPage('catalog');history.pushState({},'','#katalog');}} aria-label="Jelajahi"><Compass size={21}/><span>Jelajahi</span></button>
    <button className="ig-create" onClick={()=>{if(!session?.user){setAuthMode('login');setLoginOpen(true);return;}setPage('community');setCommunityTab('feed');history.pushState({},'','#komunitas');window.setTimeout(()=>document.querySelector('.community-submit')?.scrollIntoView({behavior:'smooth',block:'start'}),120);}} aria-label="Unggah naskah"><Plus size={23}/></button>
    <button className={page==='community'?'active':''} onClick={()=>{setPage('community');setCommunityTab('feed');history.pushState({},'','#komunitas');}} aria-label="Komunitas"><UserRound size={21}/><span>Komunitas</span></button>
    <button onClick={()=>{if(session?.user){setPage('profile');history.pushState({},'','#profil');}else{setAuthMode('login');setLoginOpen(true);}}} aria-label="Profil"><span className="ig-nav-avatar">{session?.user?.user_metadata?.display_name?.slice(0,1)?.toUpperCase()||'K'}</span><span>Profil</span></button>
  </nav>}
  {!embedMode&&<footer><b>KOMSI TEATER LIBRARY</b><span>HARMONIS · KRITIS · KREATIF</span><small>© UKM KOMSI UIN KHAS JEMBER</small></footer>}
  {loginOpen&&<div className="shade"><form className="dialog" onSubmit={authMode==='login'?signIn:signUp}><button type="button" className="close" onClick={()=>{setLoginOpen(false);setOtpSent(false);setOtpCode('');}}><X/></button><h2>{authMode==='login'?'Masuk Anggota':otpSent?'Verifikasi Email Pendaftaran':'Daftar Anggota KOMSI'}</h2>{authMode==='signup'&&<p className="auth-intro">{otpSent?'Masukkan kode OTP 8 digit yang dikirim ke email untuk mengaktifkan akun anggota.':'Isi data pendaftaran. Kami akan mengirim kode OTP ke email untuk memverifikasi akun.'}</p>}{authMode==='login'&&<p className="auth-intro">Masuk menggunakan email dan password akun anggota yang sudah terdaftar.</p>}{authMode==='signup'&&!otpSent&&<label>Nama tampilan<input required maxLength="80" value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Nama yang ditampilkan"/></label>}<label>Email<input type="email" required autoComplete="email" value={email} onChange={e=>{setEmail(e.target.value);if(otpSent){setOtpSent(false);setOtpCode('');}}} disabled={authMode==='signup'&&otpSent}/></label>{authMode==='signup'&&otpSent&&<label>Kode OTP<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{8}" minLength="8" maxLength="8" required value={otpCode} onChange={e=>setOtpCode(e.target.value.replace(/\D/g,'').slice(0,8))} placeholder="8 digit kode"/></label>}{authMode==='login'&&<label>Password<input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Masukkan password"/></label>}{authMode==='signup'&&!otpSent&&<><label>Password<input type="password" minLength="8" required autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Minimal 8 karakter"/></label><label>Ulangi password<input type="password" minLength="8" required autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label></>}<button className="primary" disabled={authBusy}>{authBusy?'Memproses...':authMode==='signup'?(otpSent?'Verifikasi & Aktifkan Akun':'Daftar & Kirim OTP'):'Masuk'}</button>{authMode==='signup'&&otpSent&&<p className="auth-switch"><button type="button" disabled={authBusy} onClick={resendConfirmation}>Kirim ulang kode OTP</button> · <button type="button" disabled={authBusy} onClick={()=>{setOtpSent(false);setOtpCode('');setNotice('Silakan periksa kembali email dan data pendaftaran.');}}>Kembali</button></p>}<p className="auth-switch">{authMode==='login'?'Belum punya akun?':'Sudah punya akun?'} <button type="button" onClick={()=>{setAuthMode(authMode==='login'?'signup':'login');setOtpSent(false);setOtpCode('');}}>{authMode==='login'?'Daftar anggota':'Masuk'}</button></p></form></div>}
  {modal&&<div className="shade"><form className="dialog wide" onSubmit={save}><button type="button" className="close" onClick={()=>setModal(false)}><X/></button><h2>{editing?'Edit':'Tambah'} Arsip Naskah</h2><label>Judul naskah<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>Penulis<input value={form.author} onChange={e=>setForm({...form,author:e.target.value})}/></label><label>Kategori<select value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}><option value="">Tanpa kategori</option>{cats.map(c=><option value={c.id}>{c.name}</option>)}</select></label><div className="form-grid"><label>Jenis arsip<select value={form.script_type} onChange={e=>setForm({...form,script_type:e.target.value})}><option>Naskah</option><option>Monolog</option><option>Drama</option><option>Referensi</option><option>Dokumentasi</option></select></label><label>Tahun<input type="number" min="1900" max="2100" value={form.year} onChange={e=>setForm({...form,year:e.target.value})}/></label><label>Bahasa<input value={form.language} onChange={e=>setForm({...form,language:e.target.value})}/></label></div><label>Sinopsis / keterangan<textarea rows="5" value={form.synopsis} onChange={e=>setForm({...form,synopsis:e.target.value})}/></label><label>File naskah (PDF)<input type="file" accept="application/pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><label>Artwork / Cover naskah<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const selected=e.target.files?.[0]||null;setCover(selected);setCoverInfo(selected?'Ukuran awal: '+formatBytes(selected.size)+'. Akan otomatis dikompres sebelum upload.':'');if(coverPreview)URL.revokeObjectURL(coverPreview);setCoverPreview(selected?URL.createObjectURL(selected):'');}}/><small>JPG, PNG, atau WebP · maksimal 20 MB sebelum kompresi. Otomatis dikonversi ke WebP dan dikompres hingga di bawah 1 MB sebelum masuk Supabase.</small>{coverPreview&&<div className="artwork-preview"><img src={coverPreview} alt="Pratinjau artwork"/><span>{coverInfo}</span></div>}</label><label className="check"><input type="checkbox" checked={form.is_published} onChange={e=>setForm({...form,is_published:e.target.checked})}/> Terbitkan untuk publik</label><button className="primary" disabled={saving}>{saving?'Menyimpan...':'Simpan Arsip'}</button></form></div>}
  {notice&&!embedMode&&<button className="notice" onClick={()=>setNotice('')}>{notice} ×</button>}</>;
}
export default App;