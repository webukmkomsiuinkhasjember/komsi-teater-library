import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { compressImageUnder1MB } from '../lib/imageCompression';
import { Heart, Bookmark, Bell, UserPlus, Check, Camera, Users, BookOpen, Eye, Search, UserRound, Pencil, X, Activity, ArrowLeft, CalendarDays } from 'lucide-react';

const initials=(name='K')=>String(name).trim().slice(0,1).toUpperCase()||'K';
const avatarPath=(id)=>'member-avatars/'+id+'/avatar-'+Date.now()+'.webp';

export function ScriptSocial({scriptId,session,onLogin}){
  const [liked,setLiked]=useState(false),[saved,setSaved]=useState(false),[likes,setLikes]=useState(0),[owner,setOwner]=useState(null),[followers,setFollowers]=useState(0),[following,setFollowing]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[shareMessage,setShareMessage]=useState('');
  async function load(){
    if(!supabase||!scriptId)return;
    const [count,script]=await Promise.all([
      supabase.from('theatre_script_likes').select('id',{count:'exact',head:true}).eq('script_id',scriptId),
      supabase.from('theatre_scripts').select('created_by').eq('id',scriptId).maybeSingle()
    ]);
    setLikes(count.count||0);
    const ownerId=script.data?.created_by||null;setOwner(ownerId);
    if(ownerId){const fc=await supabase.from('theatre_member_follows').select('id',{count:'exact',head:true}).eq('following_id',ownerId);setFollowers(fc.count||0);}
    if(session?.user?.id){
      const [l,f]=await Promise.all([
        supabase.from('theatre_script_likes').select('id').eq('script_id',scriptId).eq('user_id',session.user.id).maybeSingle(),
        supabase.from('theatre_script_favorites').select('id').eq('script_id',scriptId).eq('user_id',session.user.id).maybeSingle()
      ]);
      setLiked(!!l.data);setSaved(!!f.data);
      if(ownerId&&ownerId!==session.user.id){const follow=await supabase.from('theatre_member_follows').select('id').eq('follower_id',session.user.id).eq('following_id',ownerId).maybeSingle();setFollowing(!!follow.data);}else setFollowing(false);
    }else{setLiked(false);setSaved(false);setFollowing(false);}
  }
  useEffect(()=>{load();},[scriptId,session?.user?.id]);
  async function toggle(table,active,setActive){
    if(!session?.user){onLogin?.();return;}
    if(busy)return;setBusy(true);setMessage('');
    const q=supabase.from(table);
    const result=active?await q.delete().eq('script_id',scriptId).eq('user_id',session.user.id):await q.insert({script_id:scriptId,user_id:session.user.id});
    if(result.error)setMessage(result.error.message);
    else{setActive(!active);if(table==='theatre_script_likes')setLikes(n=>Math.max(0,n+(active?-1:1)));}
    setBusy(false);
  }
  async function shareScript(){const url=window.location.href;try{if(navigator.share)await navigator.share({title:'Arsip Naskah KOMSI',text:'Lihat naskah di KOMSI TEATER LIBRARY',url});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url);setShareMessage('Tautan naskah berhasil disalin.');}else window.prompt('Salin tautan naskah ini:',url);}catch(err){if(err?.name!=='AbortError')setShareMessage('Tautan belum dapat dibagikan.');}}
  async function toggleFollow(){
    if(!session?.user){onLogin?.();return;}
    if(!owner||owner===session.user.id||busy)return;setBusy(true);
    const result=following?await supabase.from('theatre_member_follows').delete().eq('follower_id',session.user.id).eq('following_id',owner):await supabase.from('theatre_member_follows').insert({follower_id:session.user.id,following_id:owner});
    if(result.error)setMessage(result.error.message);else{setFollowing(!following);setFollowers(n=>Math.max(0,n+(following?-1:1)));}
    setBusy(false);
  }
  return <div className="script-social">
    <button type="button" className={liked?'social-active':''} disabled={busy} onClick={()=>toggle('theatre_script_likes',liked,setLiked)}><Heart size={16} fill={liked?'currentColor':'none'}/> {liked?'Disukai':'Suka'} · {likes}</button>
    <button type="button" className={saved?'social-active':''} disabled={busy} onClick={()=>toggle('theatre_script_favorites',saved,setSaved)}><Bookmark size={16} fill={saved?'currentColor':'none'}/> {saved?'Tersimpan':'Simpan'}</button>
    {owner&&owner!==session?.user?.id&&<button type="button" className={following?'social-active':''} disabled={busy} onClick={toggleFollow}><UserPlus size={16}/>{following?'Mengikuti':'Ikuti penulis'} · {followers}</button>}
    {message&&<small role="status">{message}</small>}<button type="button" onClick={shareScript}>Bagikan naskah ↗</button>{shareMessage&&<small role="status">{shareMessage}</small>}
  </div>;
}


export function PublicMemberProfile({memberId,session,onLogin,onOpenScript,onBack}){
  const [profile,setProfile]=useState(null),[works,setWorks]=useState([]),[followers,setFollowers]=useState(0),[following,setFollowing]=useState(0),[visits,setVisits]=useState(0),[isFollowing,setIsFollowing]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const uid=session?.user?.id;
  async function load(){
    if(!supabase||!memberId)return;
    const [p,w,f,fl,v,relation]=await Promise.all([
      supabase.from('profiles').select('id,display_name,bio,avatar_url,created_at').eq('id',memberId).maybeSingle(),
      supabase.from('theatre_scripts').select('id,title,author,year,script_type,synopsis,cover_path,created_at,theatre_categories(name)').eq('created_by',memberId).eq('is_published',true).order('created_at',{ascending:false}),
      supabase.from('theatre_member_follows').select('id',{count:'exact',head:true}).eq('following_id',memberId),
      supabase.from('theatre_member_follows').select('id',{count:'exact',head:true}).eq('follower_id',memberId),
      supabase.from('theatre_profile_views').select('id',{count:'exact',head:true}).eq('profile_id',memberId),
      uid&&uid!==memberId?supabase.from('theatre_member_follows').select('id').eq('follower_id',uid).eq('following_id',memberId).maybeSingle():Promise.resolve({data:null,error:null})
    ]);
    if(p.error){setMessage('Profil belum dapat dimuat: '+p.error.message);return;}
    setProfile(p.data||null);setWorks(w.data||[]);setFollowers(f.count||0);setFollowing(fl.count||0);setVisits(v.count||0);setIsFollowing(!!relation.data);
    if(p.data&&uid!==memberId)await supabase.from('theatre_profile_views').insert({profile_id:memberId,visitor_id:uid||null});
  }
  useEffect(()=>{load();},[memberId,uid]);
  async function toggleFollow(){
    if(!uid){onLogin?.();return;}if(uid===memberId||busy)return;setBusy(true);setMessage('');
    const result=isFollowing?await supabase.from('theatre_member_follows').delete().eq('follower_id',uid).eq('following_id',memberId):await supabase.from('theatre_member_follows').insert({follower_id:uid,following_id:memberId});
    if(result.error)setMessage('Interaksi belum berhasil: '+result.error.message);else{setIsFollowing(!isFollowing);setFollowers(v=>Math.max(0,v+(isFollowing?-1:1)));setMessage(isFollowing?'Kamu berhenti mengikuti anggota ini.':'Kamu sekarang mengikuti anggota ini.');}
    setBusy(false);
  }
  if(!profile)return <main className="content public-member-page"><button className="member-back" onClick={onBack}><ArrowLeft size={15}/> Kembali ke komunitas</button><section className="member-section"><h2>{message||'Memuat profil anggota…'}</h2></section></main>;
  return <main className="content public-member-page"><button className="member-back" onClick={onBack}><ArrowLeft size={15}/> Kembali ke komunitas</button><section className="public-profile-card"><div className="public-profile-cover"><span>PROFIL ANGGOTA · UKM KOMSI</span></div><div className="public-profile-main"><Avatar url={profile.avatar_url} name={profile.display_name} size={104}/><div className="public-profile-intro"><small className="eyebrow">ANGGOTA KOMUNITAS</small><h1>{profile.display_name||'Anggota KOMSI'}</h1><p>{profile.bio||'Anggota komunitas KOMSI yang turut merawat ruang kreatif dan pengetahuan teater.'}</p><small>Bergabung {new Date(profile.created_at).toLocaleDateString('id-ID',{month:'long',year:'numeric'})}</small></div><button className={isFollowing?'public-follow following':'public-follow'} disabled={busy||uid===memberId} onClick={toggleFollow}>{isFollowing?'✓ Mengikuti':'+ Ikuti anggota'}</button></div><div className="public-profile-stats"><span><b>{followers}</b>Pengikut</span><span><b>{following}</b>Mengikuti</span><span><b>{works.length}</b>Naskah terbit</span><span><b>{visits}</b>Kunjungan</span></div></section>{message&&<p className="profile-feedback" role="status">{message}</p>}<section className="member-section public-profile-portfolio"><div className="profile-portfolio-heading"><div><small className="eyebrow">KARYA TERPILIH</small><h2>Portofolio Naskah</h2><p>Karya publik yang dibagikan anggota ini.</p></div><span>{works.length} NASKAH</span></div>{works.length?<div className="profile-work-grid">{works.map(s=><article className="profile-work-card" key={s.id}><div className="profile-work-cover">{s.cover_path?<img src={supabase.storage.from('theatre-archive').getPublicUrl(s.cover_path).data.publicUrl} alt={'Sampul '+s.title}/>:<BookOpen size={27}/>}</div><div className="profile-work-copy"><small>{s.theatre_categories?.name||s.script_type||'Naskah'} · {s.year||'—'}</small><h3>{s.title}</h3><p>{s.author||profile.display_name||'Penulis KOMSI'}</p><div className="profile-work-actions"><button type="button" onClick={()=>onOpenScript?.(s)}>Baca naskah ↗</button></div></div></article>)}</div>:<div className="profile-portfolio-empty"><BookOpen size={27}/><h3>Belum ada naskah terbit</h3><p>Karya publik anggota ini akan tampil di sini setelah diterbitkan.</p></div>}</section></main>;
}

export function NotificationCenter({session,onOpenScript,onOpenMember,onOpenSubmission}){
  const [open,setOpen]=useState(false),[items,setItems]=useState([]),[profiles,setProfiles]=useState({}),[filter,setFilter]=useState('all'),[live,setLive]=useState('CONNECTING'),[toast,setToast]=useState(false);
  const unread=items.filter(x=>!x.is_read).length;
  const visibleItems=filter==='unread'?items.filter(x=>!x.is_read):items;
  async function load(){
    if(!session?.user?.id||!supabase){setItems([]);return;}
    const {data,error}=await supabase.from('theatre_member_notifications').select('id,actor_id,notification_type,script_id,comment_id,is_read,created_at').eq('recipient_id',session.user.id).order('created_at',{ascending:false}).limit(60);
    if(error)return;setItems(data||[]);
    const ids=[...new Set((data||[]).map(x=>x.actor_id).filter(Boolean))];
    if(ids.length){const p=await supabase.from('profiles').select('id,display_name,avatar_url').in('id',ids);if(!p.error)setProfiles(Object.fromEntries((p.data||[]).map(x=>[x.id,x])));}
  }
  useEffect(()=>{
    if(!session?.user?.id||!supabase){setItems([]);setLive('OFF');return;}
    let active=true;load();
    const channel=supabase.channel('theatre-notifications-'+session.user.id)
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'theatre_member_notifications',filter:'recipient_id=eq.'+session.user.id},payload=>{
        if(!active)return;const n=payload.new;
        setItems(current=>[n,...current.filter(x=>x.id!==n.id)].slice(0,60));
        supabase.from('profiles').select('id,display_name,avatar_url').eq('id',n.actor_id).maybeSingle().then(({data})=>{if(active&&data)setProfiles(v=>({...v,[data.id]:data}));});
        setToast(true);window.setTimeout(()=>{if(active)setToast(false);},4200);
      }).subscribe(status=>{if(active)setLive(status==='SUBSCRIBED'?'LIVE':status==='CHANNEL_ERROR'||status==='TIMED_OUT'?'RECONNECTING':status);});
    return()=>{active=false;supabase.removeChannel(channel);};
  },[session?.user?.id]);
  async function markRead(id){const {error}=await supabase.from('theatre_member_notifications').update({is_read:true}).eq('id',id).eq('recipient_id',session.user.id);if(!error)setItems(v=>v.map(x=>x.id===id?{...x,is_read:true}:x));}
  async function markAllRead(){const {error}=await supabase.from('theatre_member_notifications').update({is_read:true}).eq('recipient_id',session.user.id).eq('is_read',false);if(!error)setItems(v=>v.map(x=>({...x,is_read:true})));}
  if(!session?.user)return null;
  return <div className="notification-wrap"><button className="notification-trigger" onClick={()=>{setOpen(!open);if(!open)load();}} aria-label={unread?unread+' notifikasi belum dibaca':'Notifikasi'} aria-expanded={open}><Bell size={17}/>{unread>0&&<i>{unread>99?'99+':unread}</i>}</button>
    {toast&&!open&&<button className="notification-toast" onClick={()=>setOpen(true)}><Bell size={15}/> Notifikasi baru · Lihat</button>}
    {open&&<><button className="notification-scrim" aria-label="Tutup notifikasi" onClick={()=>setOpen(false)}/><section className="notification-popover" aria-label="Pusat notifikasi"><div className="notification-title"><div><b>Notifikasi</b><small className={'notification-live '+(live==='LIVE'?'online':'')}>{live==='LIVE'?'● Terhubung langsung':'● '+live}</small></div><button aria-label="Tutup notifikasi" onClick={()=>setOpen(false)}>✕</button></div><div className="notification-toolbar"><button className={filter==='all'?'active':''} onClick={()=>setFilter('all')}>Semua</button><button className={filter==='unread'?'active':''} onClick={()=>setFilter('unread')}>Belum dibaca ({unread})</button><button onClick={markAllRead} disabled={!unread}>Tandai semua dibaca</button></div>
      {visibleItems.length?visibleItems.map(n=><button className={'notification-row '+(!n.is_read?'unread':'')} key={n.id} onClick={()=>{markRead(n.id);setOpen(false);if(n.notification_type==='submission_rejected')onOpenSubmission?.();else if(n.notification_type==='member_follow'&&n.actor_id)onOpenMember?.(n.actor_id);else if(n.script_id)onOpenScript?.(n.script_id);}}><span className="notification-avatar">{profiles[n.actor_id]?.avatar_url?<img src={profiles[n.actor_id].avatar_url} alt=""/>:n.notification_type==='script_like'?'♥':n.notification_type==='member_follow'?'＋':n.notification_type==='comment_reply'?'↳':'✎'}</span><div><b>{profiles[n.actor_id]?.display_name||'Anggota KOMSI'} {n.notification_type==='script_like'?'menyukai naskahmu':n.notification_type==='member_follow'?'mulai mengikuti kamu':n.notification_type==='comment_reply'?'membalas komentarmu':n.notification_type==='submission_approved'?'kiriman naskahmu disetujui':n.notification_type==='submission_rejected'?'kiriman naskahmu ditolak dan perlu diperbaiki':'mengomentari naskahmu'}</b><small>{new Date(n.created_at).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})}</small></div>{!n.is_read&&<i/>}</button>):<p className="notification-empty">{filter==='unread'?'Tidak ada notifikasi yang belum dibaca.':'Belum ada notifikasi.'}</p>}
    </section></>}
  </div>;
}

function Avatar({url,name,size=54}){return <span className="member-avatar" style={{width:size,height:size}}>{url?<img src={url} alt={'Foto '+name}/>:initials(name)}</span>;}

export function MemberProfile({session,onLogin}){
  const [profile,setProfile]=useState({display_name:'',bio:'',avatar_url:''}),[follows,setFollows]=useState(0),[following,setFollowing]=useState(0),[visits,setVisits]=useState(0),[message,setMessage]=useState(''),[avatar,setAvatar]=useState(null),[busy,setBusy]=useState(false),[newPassword,setNewPassword]=useState(''),[confirmPassword,setConfirmPassword]=useState(''),[securityMessage,setSecurityMessage]=useState(''),[shareMessage,setShareMessage]=useState('');
  const avatarPreview=useMemo(()=>avatar?URL.createObjectURL(avatar):'',[avatar]);
  useEffect(()=>()=>{if(avatarPreview)URL.revokeObjectURL(avatarPreview);},[avatarPreview]);
  async function load(){
    if(!session?.user?.id||!supabase)return;
    const id=session.user.id;
    const [p,a,b,v]=await Promise.all([
      supabase.from('profiles').select('display_name,bio,avatar_url').eq('id',id).maybeSingle(),
      supabase.from('theatre_member_follows').select('id',{count:'exact',head:true}).eq('following_id',id),
      supabase.from('theatre_member_follows').select('id',{count:'exact',head:true}).eq('follower_id',id),
      supabase.from('theatre_profile_views').select('id',{count:'exact',head:true}).eq('profile_id',id)
    ]);
    if(p.data)setProfile({display_name:p.data.display_name||'',bio:p.data.bio||'',avatar_url:p.data.avatar_url||''});
    setFollows(a.count||0);setFollowing(b.count||0);setVisits(v.count||0);
  }
  useEffect(()=>{load();},[session?.user?.id]);
  async function save(e){
    e.preventDefault();if(!session?.user?.id)return;if(busy)return;setBusy(true);setMessage('');
    let uploaded='';
    try{
      let avatar_url=profile.avatar_url;
      if(avatar){
        if(!avatar.type?.startsWith('image/'))throw new Error('Pilih file gambar yang valid.');
        const optimizedAvatar=await compressImageUnder1MB(avatar);
        const path='member-avatars/'+session.user.id+'/avatar-'+Date.now()+'.webp';
        const up=await supabase.storage.from('theatre-archive').upload(path,optimizedAvatar,{upsert:true,contentType:'image/webp',cacheControl:'3600'});
        if(up.error)throw up.error;uploaded=path;
        avatar_url=supabase.storage.from('theatre-archive').getPublicUrl(path).data.publicUrl;
        setMessage('Foto profil dikompres otomatis menjadi '+(optimizedAvatar.size/1024).toFixed(0)+' KB.');
      }
      const {error}=await supabase.from('profiles').upsert({id:session.user.id,display_name:profile.display_name.trim(),bio:profile.bio.trim(),avatar_url,updated_at:new Date().toISOString()},{onConflict:'id'});
      if(error)throw error;setProfile(v=>({...v,avatar_url}));setAvatar(null);setMessage('Profil berhasil diperbarui.');
    }catch(err){if(uploaded)await supabase.storage.from('theatre-archive').remove([uploaded]);setMessage('Gagal menyimpan profil: '+err.message);}
    finally{setBusy(false);}
  }
  async function shareProfile(){const url=new URL(window.location.href);url.search='';url.hash='anggota/'+session.user.id;try{if(navigator.share)await navigator.share({title:'Profil Anggota KOMSI',text:'Lihat profil anggota di KOMSI TEATER LIBRARY',url:url.toString()});else if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(url.toString());setShareMessage('Tautan profil berhasil disalin.');}else window.prompt('Salin tautan profil ini:',url.toString());}catch(err){if(err?.name!=='AbortError')setShareMessage('Tautan profil belum dapat dibagikan.');}}
  async function updatePassword(){setSecurityMessage('');if(newPassword.length<8){setSecurityMessage('Kata sandi minimal 8 karakter.');return;}if(newPassword!==confirmPassword){setSecurityMessage('Konfirmasi kata sandi belum cocok.');return;}setBusy(true);const {error}=await supabase.auth.updateUser({password:newPassword});setBusy(false);if(error){setSecurityMessage('Gagal memperbarui kata sandi: '+error.message);return;}setNewPassword('');setConfirmPassword('');setSecurityMessage('Kata sandi berhasil diperbarui.');}
  if(!session?.user)return <div className="member-card"><h3>Ruang Anggota KOMSI</h3><p>Masuk untuk mengelola profil, menyimpan naskah, dan berinteraksi dengan anggota lain.</p><button className="primary" onClick={onLogin}>Masuk / Daftar</button></div>;
  return <form className="member-card profile-editor" onSubmit={save}>
    <section className="profile-identity">
      <div className="profile-identity-cover"><span>RUANG KARYA · UKM KOMSI</span></div>
      <div className="profile-identity-main"><div className="profile-avatar-wrap"><Avatar url={profile.avatar_url} name={profile.display_name} size={88}/><span className="profile-avatar-status"><Check size={12}/></span></div>
        <div className="profile-identity-copy"><small className="eyebrow">PROFIL ANGGOTA</small><h2>{profile.display_name||'Nama Anggota'}</h2><p>{profile.bio||'Tambahkan bio singkat untuk memperkenalkan dirimu kepada komunitas.'}</p></div>
        <button className="profile-share-button" type="button" onClick={shareProfile}><UserPlus size={15}/> Bagikan</button>
      </div>
      <div className="profile-identity-stats"><span><b>{follows}</b><small>Pengikut</small></span><span><b>{following}</b><small>Mengikuti</small></span><span><b>{visits}</b><small>Kunjungan profil</small></span></div>
    </section>
    <div className="profile-edit-heading"><div><small className="eyebrow">PENGATURAN IDENTITAS</small><h3>Edit profil</h3><p>Perbarui informasi yang terlihat oleh anggota lain.</p></div><button className="primary" disabled={busy}>{busy?'Menyimpan…':'Simpan perubahan'}</button></div>
    <div className="profile-edit-grid">
      <div className="profile-photo-field"><Avatar url={avatarPreview||profile.avatar_url} name={profile.display_name} size={76}/><div><b>Foto profil</b><p>Gunakan foto yang jelas. Gambar otomatis dikompres di bawah 1 MB.</p><label className="profile-file-button"><Camera size={14}/> Pilih foto<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setAvatar(e.target.files?.[0]||null)}/></label>{avatar&&<small>{avatar.name} · siap dikompres saat disimpan</small>}</div></div>
      <label>Nama tampilan<input value={profile.display_name} onChange={e=>setProfile({...profile,display_name:e.target.value})} required maxLength="80" placeholder="Nama yang ditampilkan"/></label>
      <label className="profile-bio-field">Bio singkat<textarea rows="4" maxLength="500" value={profile.bio} onChange={e=>setProfile({...profile,bio:e.target.value})} placeholder="Ceritakan minatmu di dunia teater…"/></label>
    </div>
    {message&&<p className="profile-feedback" role="status">{message}</p>}{shareMessage&&<p className="profile-feedback" role="status">{shareMessage}</p>}
    <section className="member-security"><div><small className="eyebrow">PERLINDUNGAN AKUN</small><h4>Keamanan akun</h4><p>Perbarui kata sandi secara berkala untuk menjaga akunmu.</p></div><div className="profile-password-grid"><label>Kata sandi baru<input type="password" minLength="8" autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="Minimal 8 karakter"/></label><label>Ulangi kata sandi baru<input type="password" minLength="8" autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Ulangi kata sandi"/></label></div><button type="button" onClick={updatePassword} disabled={busy||!newPassword||!confirmPassword}>Perbarui kata sandi</button>{securityMessage&&<small role="status">{securityMessage}</small>}</section>
  </form>;
}

export function MemberHub({session,onLogin,onOpenScript,onOpenMember,onResubmit,initialProfileId,initialTab,profileOnly=false,uploadPanel=null}){
  const [tab,setTab]=useState(initialTab||'feed'),[refreshCounter,setRefreshCounter]=useState(0),[overview,setOverview]=useState({published:0,members:0}),[profiles,setProfiles]=useState([]),[scripts,setScripts]=useState([]),[socialEvents,setSocialEvents]=useState([]),[favorites,setFavorites]=useState([]),[following,setFollowing]=useState([]),[followers,setFollowers]=useState([]),[popularity,setPopularity]=useState({}),[search,setSearch]=useState(''),[scriptSearch,setScriptSearch]=useState(''),[selected,setSelected]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[lastOpenedProfileId,setLastOpenedProfileId]=useState(null);
  const uid=session?.user?.id;
  async function load(){
    if(!supabase)return;
    let worksQuery=supabase.from('theatre_scripts').select('id,title,author,year,script_type,synopsis,cover_path,created_at,created_by,is_published,submission_status,document_path,theatre_categories(name)').order('created_at',{ascending:false}).limit(100);
    if(uid)worksQuery=worksQuery.or('is_published.eq.true,created_by.eq.'+uid);else worksQuery=worksQuery.eq('is_published',true);
    const [people,works,likesRows,publishedCount,memberCount,followRows]=await Promise.all([
      supabase.from('profiles').select('id,display_name,bio,avatar_url,created_at').order('display_name').limit(100),
      worksQuery,
      supabase.from('theatre_script_likes').select('script_id'),
      supabase.from('theatre_scripts').select('id',{count:'exact',head:true}).eq('is_published',true),
      supabase.from('profiles').select('id',{count:'exact',head:true}),
      supabase.from('theatre_member_follows').select('follower_id,following_id,created_at').order('created_at',{ascending:false}).limit(40)
    ]);
    if(!people.error)setProfiles(people.data||[]);
    if(!followRows.error)setSocialEvents((followRows.data||[]).map(row=>({kind:'follow',id:'follow-'+row.follower_id+'-'+row.following_id,date:row.created_at,actorId:row.follower_id,targetId:row.following_id})));
    if(!works.error)setScripts(works.data||[]);
    setOverview({published:publishedCount.error?(works.data||[]).filter(x=>x.is_published).length:(publishedCount.count||0),members:memberCount.error?(people.data||[]).length:(memberCount.count||0)});
    if(!likesRows.error){const counts={};(likesRows.data||[]).forEach(row=>counts[row.script_id]=(counts[row.script_id]||0)+1);setPopularity(counts);}
    if(uid){
      const [f,fl,sv]=await Promise.all([
        supabase.from('theatre_member_follows').select('following_id').eq('follower_id',uid),
        supabase.from('theatre_member_follows').select('follower_id').eq('following_id',uid),
        supabase.from('theatre_script_favorites').select('script_id').eq('user_id',uid)
      ]);
      const followingIds=(f.data||[]).map(x=>x.following_id);
      setFollowing((people.data||[]).filter(p=>followingIds.includes(p.id)));
      setFollowers((people.data||[]).filter(p=>(fl.data||[]).some(x=>x.follower_id===p.id)));
      const ids=(sv.data||[]).map(x=>x.script_id);
      setFavorites((works.data||[]).filter(x=>ids.includes(x.id)));
    }else{setFollowing([]);setFollowers([]);setFavorites([]);}
  }
  useEffect(()=>{load();},[uid,refreshCounter]);
  const visiblePeople=useMemo(()=>profiles.filter(p=>p.id!==uid&&(p.display_name||'').toLowerCase().includes(search.toLowerCase())),[profiles,search,uid]);
  const visibleScripts=useMemo(()=>{
    let list=scripts.filter(s=>s.is_published);
    if(tab==='following'){const ids=following.map(p=>p.id);list=list.filter(s=>ids.includes(s.created_by));}
    if(tab==='explore')list=[...list].sort((a,b)=>(popularity[b.id]||0)-(popularity[a.id]||0)||new Date(b.created_at)-new Date(a.created_at));
    const term=scriptSearch.trim().toLocaleLowerCase('id');
    if(term)list=list.filter(s=>[s.title,s.author,s.script_type,s.theatre_categories?.name,s.synopsis].filter(Boolean).join(' ').toLocaleLowerCase('id').includes(term));
    return list;
  },[scripts,tab,following,popularity,scriptSearch]);
  async function openOwnSubmission(path){
    if(!uid||!path||!path.startsWith('pending-submissions/'+uid+'/'))return;
    const popup=window.open('about:blank','_blank');
    if(!popup){setMessage('Browser memblokir jendela dokumen. Izinkan pop-up lalu coba lagi.');return;}
    popup.opener=null;
    const {data,error}=await supabase.storage.from('theatre-submissions').createSignedUrl(path,300);
    if(error||!data?.signedUrl){popup.close();setMessage('Dokumen kiriman belum dapat dibuka: '+(error?.message||'Tautan tidak tersedia.'));return;}
    popup.location.replace(data.signedUrl);
  }
  async function openProfile(person){
    if(onOpenMember){onOpenMember(person.id);return;}
    setSelected(person);
    if(uid&&person.id!==uid)await supabase.from('theatre_profile_views').insert({profile_id:person.id,visitor_id:uid});
    else if(!uid)await supabase.from('theatre_profile_views').insert({profile_id:person.id,visitor_id:null});
  }
  useEffect(()=>{if(!initialProfileId||initialProfileId===lastOpenedProfileId||!profiles.length)return;const person=profiles.find(p=>p.id===initialProfileId);if(person){openProfile(person);setLastOpenedProfileId(initialProfileId);}},[initialProfileId,lastOpenedProfileId,profiles]);
  useEffect(()=>{if(initialTab)setTab(initialTab);if(initialTab==='profile'&&!initialProfileId)setSelected(null);},[initialTab,initialProfileId]);
  async function toggleFollow(person){
    if(!uid){onLogin?.();return;}setBusy(true);setMessage('');
    const exists=following.some(p=>p.id===person.id);
    const r=exists?await supabase.from('theatre_member_follows').delete().eq('follower_id',uid).eq('following_id',person.id):await supabase.from('theatre_member_follows').insert({follower_id:uid,following_id:person.id});
    if(r.error)setMessage(r.error.message);else await load();setBusy(false);
  }
  const profileWorks=selected?scripts.filter(s=>s.created_by===selected.id&&s.is_published):[];
  return <main className={`content member-hub ${profileOnly?'profile-hub':'community-hub'}`}>
    {profileOnly?<><small className="eyebrow">AKUN ANGGOTA</small><h1>Profil <i>Saya.</i></h1><p className="lead">Kelola identitas, keamanan akun, dan portofolio naskah yang kamu terbitkan.</p></>:<>
      <section className="community-hero">
        <div className="community-hero-copy"><small className="eyebrow">KOMSI · RUANG BERSAMA</small><h1>Ruang <i>Komunitas.</i></h1><p>Temukan penulis, jelajahi karya, dan bangun jejaring kreatif bersama keluarga besar UKM KOMSI.</p><span className="community-live"><i/> RUANG KREATIF TERBUKA UNTUK SEMUA ANGGOTA</span></div>
        <div className="community-overview">
          <div><b>{overview.published}</b><span>Naskah terbit</span></div>
          <div><b>{overview.members}</b><span>Anggota</span></div>
          <div><b>{following.length}</b><span>Diikuti</span></div>
          <div><b>{favorites.length}</b><span>Disimpan</span></div>
        </div>
      </section>
      {session?.user?(typeof uploadPanel==='function'?uploadPanel(()=>setRefreshCounter(v=>v+1)):uploadPanel):<section className="community-upload-invite"><div><small className="eyebrow">PUNYA KARYA?</small><h3>Bagikan naskahmu ke komunitas.</h3><p>Masuk atau buat akun untuk menerbitkan naskah dan membangun portofolio penulis.</p></div><button type="button" onClick={onLogin}>Masuk / Daftar</button></section>}
      <div className="community-section-heading"><div><small className="eyebrow">JELAJAHI KOMUNITAS</small><h2>Temukan ruangmu</h2></div><p>Ikuti aktivitas dan karya para anggota.</p></div>
    </>}
    {!profileOnly&&<div className="member-tabs">{[['feed','Untuk Anda'],['activity','Aktivitas'],['following','Mengikuti'],['explore','Terpopuler'],['saved','Naskah Tersimpan'],['people','Anggota']].map(([key,label])=><button key={key} className={tab===key?'active':''} onClick={()=>setTab(key)}>{label}</button>)}</div>}
    {tab==='profile'&&<><MemberProfile session={session} onLogin={onLogin}/><section className="member-section profile-portfolio"><div className="profile-portfolio-heading"><div><small className="eyebrow">KARYA YANG KAMU BAGIKAN</small><h2>Portofolio naskah</h2><p>Arsip yang sudah terbit dan status kiriman yang masih perlu ditindaklanjuti.</p></div><span>{scripts.filter(s=>s.created_by===uid).length} KARYA</span></div>{scripts.filter(s=>s.created_by===uid).length?<div className="profile-work-grid">{scripts.filter(s=>s.created_by===uid).map(s=><article className="profile-work-card" key={s.id}><div className="profile-work-cover">{s.cover_path?<img src={supabase.storage.from('theatre-archive').getPublicUrl(s.cover_path).data.publicUrl} alt={'Sampul '+s.title}/>:<BookOpen size={27}/>}<span className={'profile-work-status '+(s.is_published?'published':s.submission_status==='rejected'?'rejected':'draft')}>{s.is_published?'Terbit':s.submission_status==='rejected'?'Perlu perbaikan':'Draft'}</span></div><div className="profile-work-copy"><small>{s.theatre_categories?.name||s.script_type||'Naskah'} · {s.year||'—'}</small><h3>{s.title}</h3><p>{s.author||'Penulis belum dicantumkan'}</p><div className="profile-work-actions">{s.is_published&&<button type="button" onClick={()=>onOpenScript?.(s)}>Buka naskah ↗</button>}{!s.is_published&&s.document_path?.startsWith('pending-submissions/')&&<button type="button" onClick={()=>openOwnSubmission(s.document_path)}>Lihat PDF ↗</button>}{s.submission_status==='rejected'&&<button type="button" onClick={()=>onResubmit?.(s)}>Unggah perbaikan</button>}</div></div></article>)}</div>:<div className="profile-portfolio-empty"><BookOpen size={27}/><h3>Portofolio masih kosong</h3><p>Naskah yang kamu terbitkan akan tampil di sini dan dapat dibagikan ke komunitas.</p></div>}</section></>}
    {tab==='activity'&&<section className="member-section community-activity"><div className="member-section-head"><div><small className="eyebrow">KABAR TERBARU</small><h2>Aktivitas Komunitas</h2><small className="community-result-count">Perkembangan karya dan anggota di ruang KOMSI.</small></div><Activity size={22}/></div><div className="activity-timeline">{[...scripts.filter(s=>s.is_published).map(s=>({kind:'script',id:'script-'+s.id,date:s.created_at,person:profiles.find(p=>p.id===s.created_by),script:s})),...profiles.map(p=>({kind:'member',id:'member-'+p.id,date:p.created_at,person:p})),...socialEvents.map(ev=>({...ev,person:profiles.find(p=>p.id===ev.actorId),target:profiles.find(p=>p.id===ev.targetId)}))].sort((x,y)=>new Date(y.date)-new Date(x.date)).slice(0,35).map(item=><article className="activity-item" key={item.id}><span className="activity-marker">{item.kind==='script'?<BookOpen size={16}/>:<UserPlus size={16}/>}</span><div className="activity-content"><div className="activity-person">{item.person&&<button type="button" onClick={()=>openProfile(item.person)}><Avatar url={item.person.avatar_url} name={item.person.display_name} size={34}/><b>{item.person.display_name||'Anggota KOMSI'}</b></button>}<small><CalendarDays size={12}/>{new Date(item.date).toLocaleString('id-ID',{dateStyle:'medium',timeStyle:'short'})}</small></div>{item.kind==='script'?<><p>menerbitkan naskah baru</p><button type="button" className="activity-script" onClick={()=>onOpenScript?.(item.script)}><b>{item.script.title}</b><span>{item.script.theatre_categories?.name||item.script.script_type||'Naskah'} · Baca naskah ↗</span></button></>:item.kind==='follow'?<p>mulai mengikuti <button type="button" className="activity-inline-link" onClick={()=>item.target&&openProfile(item.target)}>{item.target?.display_name||'anggota KOMSI'}</button>.</p>:<p>bergabung dengan komunitas KOMSI.</p>}</div></article>)}</div>{!scripts.some(s=>s.is_published)&&!profiles.length&&<p className="member-empty">Belum ada aktivitas untuk ditampilkan.</p>}</section>}
    {tab==='saved'&&<section className="member-section"><h2>Naskah Favorit</h2>{favorites.length?favorites.map(s=><article className="member-script-row" key={s.id}><div><b>{s.title}</b><small>{s.author||'Penulis belum dicantumkan'} · {s.script_type}</small></div><button onClick={()=>onOpenScript?.(s)}>Baca naskah ↗</button></article>):<p className="member-empty">Belum ada naskah yang disimpan.</p>}</section>}
    {['feed','following','explore'].includes(tab)&&<section className="member-section"><div className="member-section-head"><div><h2>{tab==='following'?'Aktivitas Penulis yang Diikuti':tab==='explore'?'Jelajahi Naskah':'Naskah Terbaru'}</h2><small className="community-result-count">{scriptSearch.trim()?visibleScripts.length+' hasil ditemukan':'Menampilkan '+visibleScripts.length+' naskah'}</small></div><label className="member-search"><Search size={15}/><input aria-label="Cari naskah di komunitas" placeholder="Cari judul, penulis, kategori..." value={scriptSearch} onChange={e=>setScriptSearch(e.target.value)}/>{scriptSearch&&<button type="button" aria-label="Hapus pencarian" onClick={()=>setScriptSearch('')}>×</button>}</label></div>{visibleScripts.length?<div className="community-script-grid">{visibleScripts.map(s=><article className="community-script-card" key={s.id}><div className="community-script-art">{s.cover_path?<img src={supabase.storage.from('theatre-archive').getPublicUrl(s.cover_path).data.publicUrl} alt={'Sampul '+s.title}/>:<BookOpen size={27}/>}<span>{s.theatre_categories?.name||s.script_type||'Naskah'}</span></div><div className="community-script-copy"><small>{s.year||'Tanpa tahun'} · {new Date(s.created_at).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})}</small><h3>{s.title}</h3><p>{s.author||'Penulis belum dicantumkan'}</p><button type="button" onClick={()=>onOpenScript?.(s)}>Baca naskah <span>↗</span></button></div></article>)}</div>:<p className="member-empty">{scriptSearch.trim()?'Naskah tidak ditemukan. Coba kata kunci lain.':tab==='following'?'Belum ada naskah dari penulis yang kamu ikuti.':'Belum ada naskah yang diterbitkan.'}</p>}</section>}
    {tab==='people'&&<section className="member-section"><div className="member-section-head"><h2>Direktori Anggota</h2><label className="member-search"><Search size={15}/><input placeholder="Cari anggota..." value={search} onChange={e=>setSearch(e.target.value)}/></label></div><div className="member-directory">{visiblePeople.map(p=><article className="member-person" key={p.id}><button className="member-person-main" onClick={()=>openProfile(p)}><Avatar url={p.avatar_url} name={p.display_name}/><span><b>{p.display_name||'Anggota KOMSI'}</b><small>{p.bio||'Anggota komunitas KOMSI'}</small></span></button><button className="member-follow-button" disabled={busy} onClick={()=>toggleFollow(p)}>{following.some(x=>x.id===p.id)?'Mengikuti':'Ikuti'}</button></article>)}</div>{!visiblePeople.length&&<p className="member-empty">Anggota tidak ditemukan.</p>}</section>}
    {selected&&<div className="member-profile-overlay"><section className="member-public-profile"><button className="member-profile-close" onClick={()=>setSelected(null)}><X/></button><Avatar url={selected.avatar_url} name={selected.display_name} size={82}/><h2>{selected.display_name||'Anggota KOMSI'}</h2><p>{selected.bio||'Belum ada bio.'}</p><div className="member-public-actions"><button className="primary" disabled={busy||selected.id===uid} onClick={()=>toggleFollow(selected)}>{following.some(x=>x.id===selected.id)?'Berhenti mengikuti':'Ikuti anggota'}</button><span>{profileWorks.length} naskah terbit</span></div><h3>Portofolio Naskah</h3>{profileWorks.length?profileWorks.map(s=><article className="member-script-row" key={s.id}><div><b>{s.title}</b><small>{s.script_type} · {s.year||'—'}</small></div><button onClick={()=>{setSelected(null);onOpenScript?.(s)}}>Baca ↗</button></article>):<p className="member-empty">Belum ada naskah publik dari anggota ini.</p>}</section></div>}
    {message&&<p className="community-message">{message}</p>}
    {!uid&&<div className="member-join"><p>Masuk sebagai anggota untuk mengikuti penulis dan menyimpan naskah favorit.</p><button className="primary" onClick={onLogin}>Masuk / Daftar</button></div>}
  </main>;
}
