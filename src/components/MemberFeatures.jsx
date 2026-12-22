import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Heart, Bookmark, Bell, UserPlus, Check } from 'lucide-react';

export function ScriptSocial({scriptId,session,onLogin}){
  const [liked,setLiked]=useState(false),[saved,setSaved]=useState(false),[likes,setLikes]=useState(0),[owner,setOwner]=useState(null),[followers,setFollowers]=useState(0),[following,setFollowing]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function load(){
    if(!supabase||!scriptId)return;
    const count=await supabase.from('theatre_script_likes').select('id',{count:'exact',head:true}).eq('script_id',scriptId);
    setLikes(count.count||0);
    const script=await supabase.from('theatre_scripts').select('created_by').eq('id',scriptId).maybeSingle();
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
    const result=active
      ? await q.delete().eq('script_id',scriptId).eq('user_id',session.user.id)
      : await q.insert({script_id:scriptId,user_id:session.user.id});
    if(result.error)setMessage(result.error.message);
    else{setActive(!active);if(table==='theatre_script_likes')setLikes(n=>Math.max(0,n+(active?-1:1)));}
    setBusy(false);
  }
  async function toggleFollow(){if(!session?.user){onLogin?.();return;}if(!owner||owner===session.user.id||busy)return;setBusy(true);const result=following?await supabase.from("theatre_member_follows").delete().eq("follower_id",session.user.id).eq("following_id",owner):await supabase.from("theatre_member_follows").insert({follower_id:session.user.id,following_id:owner});if(result.error)setMessage(result.error.message);else{setFollowing(!following);setFollowers(n=>Math.max(0,n+(following?-1:1)));}setBusy(false);}
  return <div className="script-social">
    <button type="button" className={liked?'social-active':''} disabled={busy} onClick={()=>toggle('theatre_script_likes',liked,setLiked)}><Heart size={16} fill={liked?'currentColor':'none'}/> {liked?'Disukai':'Suka'} · {likes}</button>
    <button type="button" className={saved?'social-active':''} disabled={busy} onClick={()=>toggle('theatre_script_favorites',saved,setSaved)}><Bookmark size={16} fill={saved?'currentColor':'none'}/> {saved?'Tersimpan':'Simpan'}</button>
    {owner&&owner!==session?.user?.id&&<button type="button" className={following?"social-active":""} disabled={busy} onClick={toggleFollow}><UserPlus size={16}/>{following?"Mengikuti":"Ikuti penulis"} · {followers}</button>}
    {message&&<small role="status">{message}</small>}
  </div>;
}

export function NotificationCenter({session}){
  const [open,setOpen]=useState(false),[items,setItems]=useState([]),[names,setNames]=useState({});
  const unread=items.filter(x=>!x.is_read).length;
  async function load(){
    if(!session?.user?.id||!supabase){setItems([]);return;}
    const {data,error}=await supabase.from('theatre_member_notifications').select('id,actor_id,notification_type,script_id,is_read,created_at').eq('recipient_id',session.user.id).order('created_at',{ascending:false}).limit(40);
    if(error)return;
    setItems(data||[]);
    const ids=[...new Set((data||[]).map(x=>x.actor_id).filter(Boolean))];
    if(ids.length){const p=await supabase.from('profiles').select('id,display_name').in('id',ids);if(!p.error)setNames(Object.fromEntries((p.data||[]).map(x=>[x.id,x.display_name])));}
  }
  useEffect(()=>{load();},[session?.user?.id]);
  async function markRead(id){await supabase.from('theatre_member_notifications').update({is_read:true}).eq('id',id);setItems(v=>v.map(x=>x.id===id?{...x,is_read:true}:x));}
  if(!session?.user)return null;
  return <div className="notification-wrap"><button className="notification-trigger" onClick={()=>{setOpen(!open);if(!open)load();}} aria-label="Notifikasi"><Bell size={17}/>{unread>0&&<i>{unread>9?'9+':unread}</i>}</button>
    {open&&<div className="notification-popover"><div className="notification-title"><b>Notifikasi</b><button onClick={load}>Perbarui</button></div>
      {items.length?items.map(n=><button className={'notification-row '+(!n.is_read?'unread':'')} key={n.id} onClick={()=>markRead(n.id)}><span>{n.notification_type==='script_like'?'♥':'＋'}</span><div><b>{names[n.actor_id]||'Anggota KOMSI'} {n.notification_type==='script_like'?'menyukai naskahmu':'mulai mengikuti kamu'}</b><small>{new Date(n.created_at).toLocaleString('id-ID')}</small></div><Check size={14}/></button>):<p className="notification-empty">Belum ada notifikasi.</p>}
    </div>}
  </div>;
}

export function MemberProfile({session,onLogin}){
  const [profile,setProfile]=useState({display_name:'',bio:''}),[follows,setFollows]=useState(0),[following,setFollowing]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{if(!session?.user?.id||!supabase)return;supabase.from('profiles').select('display_name,bio').eq('id',session.user.id).maybeSingle().then(({data})=>{if(data)setProfile({display_name:data.display_name||'',bio:data.bio||''});});supabase.from('theatre_member_follows').select('id',{count:'exact',head:true}).eq('following_id',session.user.id).then(({count})=>setFollows(count||0));},[session?.user?.id]);
  async function save(e){e.preventDefault();const {error}=await supabase.from('profiles').upsert({id:session.user.id,display_name:profile.display_name.trim(),bio:profile.bio,updated_at:new Date().toISOString()});setMessage(error?'Gagal menyimpan profil: '+error.message:'Profil berhasil diperbarui.');}
  if(!session?.user)return <div className="member-card"><h3>Ruang Anggota KOMSI</h3><p>Masuk untuk menyukai, menyimpan naskah, dan mengelola profil anggota.</p><button className="primary" onClick={onLogin}>Masuk / Daftar</button></div>;
  return <form className="member-card" onSubmit={save}><div className="member-card-head"><div><small>AKUN ANGGOTA</small><h3>Profil Saya</h3></div><span>{follows} pengikut</span></div><label>Nama tampilan<input value={profile.display_name} onChange={e=>setProfile({...profile,display_name:e.target.value})} required maxLength="80"/></label><label>Bio singkat<textarea rows="3" maxLength="500" value={profile.bio} onChange={e=>setProfile({...profile,bio:e.target.value})}/></label><button className="primary">Simpan profil</button>{message&&<small>{message}</small>}</form>;
}
