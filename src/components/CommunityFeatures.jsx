import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { UploadCloud, MessageCircle, Send, Clock3, CheckCircle2, Trash2 } from 'lucide-react';

const BUCKET = 'theatre-archive';
const cleanSlug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100);

export function PublicSubmission({session,onLogin,initialSubmission,onResubmitted}){
  const [open,setOpen]=useState(false),[title,setTitle]=useState(''),[author,setAuthor]=useState(''),[synopsis,setSynopsis]=useState('');
  const [kind,setKind]=useState('Naskah'),[file,setFile]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{if(!initialSubmission)return;setTitle(initialSubmission.title||'');setAuthor(initialSubmission.author||'');setSynopsis(initialSubmission.synopsis||'');setKind(initialSubmission.script_type||'Naskah');setFile(null);setOpen(true);setMessage('Lengkapi atau perbaiki naskah sebelumnya, lalu unggah PDF versi terbaru. Kiriman baru akan dibuat; riwayat penolakan lama tetap tersimpan.');},[initialSubmission]);
  async function submit(e){
    e.preventDefault(); if(busy)return;
    if(!session?.user){setMessage('Silakan masuk ke akun terlebih dahulu untuk mengirim naskah.');onLogin?.();return;}
    if(!supabase){setMessage('Koneksi database belum tersedia. Muat ulang website atau hubungi pengelola.');return;}
    if(!file||file.type!=='application/pdf'||file.size>20*1024*1024){setMessage('Pilih file PDF maksimal 20 MB.');return;}
    if(title.trim().length<3){setMessage('Judul naskah wajib diisi minimal 3 karakter.');return;}
    setBusy(true);setMessage('');
    const id=crypto.randomUUID();
    const path='member-submissions/'+session.user.id+'/'+id+'/'+Date.now()+'.pdf';
    try{
      const up=await supabase.storage.from(BUCKET).upload(path,file,{contentType:'application/pdf',upsert:false});
      if(up.error)throw up.error;
      const payload={title:title.trim(),slug:cleanSlug(title)+'-'+id.slice(0,8),author:author.trim(),synopsis:synopsis.trim(),script_type:kind,language:'Indonesia',document_path:path,is_published:true,submission_status:'approved',submitter_name:(session.user.user_metadata?.display_name||session.user.email?.split('@')[0]||'Anggota KOMSI').trim(),submitter_email:session.user.email||null,created_by:session.user.id};
      const result=await supabase.from('theatre_scripts').insert(payload);
      if(result.error){await supabase.storage.from(BUCKET).remove([path]);throw result.error;}
      setMessage('Berhasil! Naskah langsung diterbitkan dan kini dapat dibaca serta diunduh publik.');
      setTitle('');setAuthor('');setSynopsis('');setFile(null);onResubmitted?.();
    }catch(err){setMessage('Pengiriman gagal: '+err.message);}
    finally{setBusy(false);}
  }
  return <section className="community-submit">
    <div><small className="eyebrow">KONTRIBUSI ANGGOTA</small><h2>Punya naskah teater?</h2><p>Masuk ke akun anggota untuk membagikan karya atau naskah dan memperkaya arsip bersama. Naskah yang kamu kirim langsung diterbitkan dan dapat diakses publik.{session?.user?' Kiriman akan tercatat pada portofolio akunmu.':''}</p><button className="primary" onClick={()=>{if(!session?.user){onLogin?.();return;}setOpen(!open);}}><UploadCloud size={16}/>{!session?.user?'Masuk untuk mengirim naskah':open?'Tutup formulir':'Kirim naskah'}</button></div>
    {open&&session?.user&&<form className="community-form" onSubmit={submit}>
      <label>Nama akun<input value={session.user.user_metadata?.display_name||session.user.email||'Anggota KOMSI'} readOnly/></label>
      <label>Judul naskah *<input required minLength="3" maxLength="180" value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label>Penulis<input maxLength="180" value={author} onChange={e=>setAuthor(e.target.value)}/></label>
      <label>Jenis<select value={kind} onChange={e=>setKind(e.target.value)}><option>Naskah</option><option>Monolog</option><option>Drama</option><option>Adaptasi</option><option>Referensi</option></select></label>
      <label>Sinopsis / keterangan<textarea rows="3" maxLength="3000" value={synopsis} onChange={e=>setSynopsis(e.target.value)}/></label>
      <label>File naskah PDF *<input required type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/><small>Maksimal 20 MB. Pastikan kamu memiliki hak untuk membagikan naskah.</small></label>
      <button className="primary" disabled={busy}><Send size={15}/>{busy?'Mengirim…':'Terbitkan naskah'}</button>
      {message&&<p className="community-message" role="status">{message}</p>}
    </form>}
    {message&&!open&&<p className="community-message" role="status">{message}</p>}
  </section>;
}

export function ScriptComments({scriptId,isAdmin=false,session,onLogin}){
  const [comments,setComments]=useState([]),[body,setBody]=useState('');
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[replyTo,setReplyTo]=useState(null);
  const [profiles,setProfiles]=useState({}),[likes,setLikes]=useState([]),[sort,setSort]=useState('newest');
  const [deleting,setDeleting]=useState(null),[liking,setLiking]=useState(null),[editing,setEditing]=useState(null),[editBody,setEditBody]=useState('');
  async function load(){
    if(!scriptId||!supabase)return;
    const {data,error}=await supabase.from('theatre_comments').select('id,display_name,body,created_at,parent_id,author_id').eq('script_id',scriptId).eq('status','approved').order('created_at',{ascending:true});
    if(error){setMessage('Komentar belum dapat dimuat: '+error.message);return;}
    const rows=data||[];setComments(rows);
    const ids=[...new Set(rows.map(c=>c.author_id).filter(Boolean))];
    if(ids.length){
      const p=await supabase.from('profiles').select('id,display_name,avatar_url').in('id',ids);
      if(!p.error)setProfiles(Object.fromEntries((p.data||[]).map(x=>[x.id,x])));
    }else setProfiles({});
    if(rows.length){
      const l=await supabase.from('theatre_comment_likes').select('comment_id,user_id').in('comment_id',rows.map(c=>c.id));
      if(!l.error)setLikes(l.data||[]);
    }else setLikes([]);
  }
  useEffect(()=>{
    load();if(!scriptId||!supabase)return;
    const channel=supabase.channel('theatre-comments-live-'+scriptId)
      .on('postgres_changes',{event:'*',schema:'public',table:'theatre_comments',filter:'script_id=eq.'+scriptId},()=>load())
      .on('postgres_changes',{event:'*',schema:'public',table:'theatre_comment_likes'},()=>load())
      .subscribe();
    return()=>{supabase.removeChannel(channel);};
  },[scriptId,session?.user?.id]);
  async function submit(e){
    e.preventDefault();
    if(!session?.user){onLogin?.();setMessage('Masuk ke akun anggota KOMSI untuk mengirim komentar.');return;}
    if(busy||!body.trim())return;
    if(!supabase){setMessage('Koneksi database belum tersedia.');return;}
    setBusy(true);setMessage('');
    const payload={script_id:scriptId,display_name:(session.user.user_metadata?.display_name||session.user.email?.split('@')[0]||'Anggota KOMSI').trim(),body:body.trim(),status:'approved',author_id:session.user.id,parent_id:replyTo||null};
    const {error}=await supabase.from('theatre_comments').insert(payload);
    if(error)setMessage('Komentar gagal dikirim: '+error.message);
    else{setBody('');setReplyTo(null);await load();}
    setBusy(false);
  }
  const children=(id)=>comments.filter(c=>c.parent_id===id);
  function countReplies(id){return children(id).reduce((total,child)=>total+1+countReplies(child.id),0);}
  const commentLikes=(id)=>likes.filter(x=>x.comment_id===id);
  const likedByMe=(id)=>!!session?.user&&commentLikes(id).some(x=>x.user_id===session.user.id);
  async function toggleLike(comment){
    if(!session?.user){onLogin?.();setMessage('Masuk ke akun anggota untuk menyukai komentar.');return;}
    if(liking===comment.id)return;
    setLiking(comment.id);
    const existing=likedByMe(comment.id);
    if(existing){
      const {error}=await supabase.from('theatre_comment_likes').delete().eq('comment_id',comment.id).eq('user_id',session.user.id);
      if(error)setMessage('Like gagal dibatalkan: '+error.message);
      else setLikes(v=>v.filter(x=>!(x.comment_id===comment.id&&x.user_id===session.user.id)));
    }else{
      const {error}=await supabase.from('theatre_comment_likes').insert({comment_id:comment.id,user_id:session.user.id});
      if(error&&error.code!=='23505')setMessage('Komentar gagal disukai: '+error.message);
      else setLikes(v=>v.some(x=>x.comment_id===comment.id&&x.user_id===session.user.id)?v:[...v,{comment_id:comment.id,user_id:session.user.id}]);
    }
    setLiking(null);
  }
  async function deleteComment(comment){
    if(!session?.user||(!isAdmin&&comment.author_id!==session.user.id))return;
    const replyCount=countReplies(comment.id);
    const warning=replyCount?'Komentar ini memiliki '+replyCount+' balasan. Menghapusnya juga akan menghapus seluruh balasan di bawahnya. Lanjutkan?':'Hapus komentar ini secara permanen?';
    if(!window.confirm(warning))return;
    setDeleting(comment.id);setMessage('');
    const {error}=await supabase.from('theatre_comments').delete().eq('id',comment.id);
    if(error)setMessage('Komentar gagal dihapus: '+error.message);
    else{if(replyTo===comment.id)setReplyTo(null);await load();}
    setDeleting(null);
  }
  async function saveEdit(comment){
    const value=editBody.trim();if(value.length<3)return;
    const {error}=await supabase.from('theatre_comments').update({body:value}).eq('id',comment.id).eq('author_id',session.user.id);
    if(error)setMessage('Komentar gagal diperbarui: '+error.message);
    else{setEditing(null);setEditBody('');await load();}
  }
  const relativeTime=(value)=>{
    const seconds=Math.max(0,Math.floor((Date.now()-new Date(value).getTime())/1000));
    if(seconds<60)return 'baru saja';
    if(seconds<3600)return Math.floor(seconds/60)+' mnt';
    if(seconds<86400)return Math.floor(seconds/3600)+' jam';
    if(seconds<604800)return Math.floor(seconds/86400)+' hari';
    return new Date(value).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:new Date(value).getFullYear()!==new Date().getFullYear()?'numeric':undefined});
  };
  const roots=comments.filter(c=>!c.parent_id);
  const sortedRoots=[...roots].sort((a,b)=>sort==='top'?(commentLikes(b.id).length-commentLikes(a.id).length||new Date(b.created_at)-new Date(a.created_at)):new Date(b.created_at)-new Date(a.created_at));
  function renderComment(c,depth=0){
    const profile=profiles[c.author_id],name=profile?.display_name||c.display_name||'Anggota KOMSI',mine=!!session?.user&&c.author_id===session.user.id;
    const liked=likedByMe(c.id),likeCount=commentLikes(c.id).length;
    return <article className={'comment ig-comment '+(depth?'ig-comment-reply':'')} key={c.id} style={depth?{marginLeft:'clamp(10px, '+Math.min(depth*13,39)+'px, 39px)'}:undefined}>
      <div className="ig-comment-main">
        <span className="ig-comment-avatar">{profile?.avatar_url?<img src={profile.avatar_url} alt={'Foto '+name}/>:name.trim().slice(0,1).toUpperCase()}</span>
        <div className="ig-comment-content">
          <div className="ig-comment-bubble"><b>{name}</b>{editing===c.id?<div className="ig-edit-box"><textarea value={editBody} maxLength="1200" onChange={e=>setEditBody(e.target.value)}/><div><button type="button" onClick={()=>saveEdit(c)}>Simpan</button><button type="button" onClick={()=>{setEditing(null);setEditBody('');}}>Batal</button></div></div>:<span className="ig-comment-text">{c.body}</span>}</div>
          <div className="ig-comment-meta"><span>{relativeTime(c.created_at)}</span><button type="button" onClick={()=>{setReplyTo(c.id);setBody('');setMessage('');}}>Balas</button>{mine&&editing!==c.id&&<button type="button" onClick={()=>{setEditing(c.id);setEditBody(c.body);setReplyTo(null);}}>Edit</button>}{(mine||isAdmin)&&<button type="button" disabled={deleting===c.id} onClick={()=>deleteComment(c)}>{deleting===c.id?'Menghapus…':'Hapus'}</button>}</div>
          {replyTo===c.id&&<form className="ig-reply-composer" onSubmit={submit}><span className="ig-reply-label">Membalas {name}</span><textarea required minLength="3" maxLength="1200" rows="2" value={body} onChange={e=>setBody(e.target.value)} placeholder="Tambahkan balasan…"/><div><button type="submit" disabled={busy}>{busy?'Mengirim…':'Kirim'}</button><button type="button" onClick={()=>{setReplyTo(null);setBody('');}}>Batal</button></div></form>}
          {children(c.id).map(child=>renderComment(child,depth+1))}
        </div>
        <button type="button" className={'ig-like-button '+(liked?'liked':'')} aria-label={liked?'Batal suka komentar':'Sukai komentar'} disabled={liking===c.id} onClick={()=>toggleLike(c)}><span>{liked?'♥':'♡'}</span></button>
      </div>
      {likeCount>0&&<div className="ig-like-count">{likeCount} suka</div>}
    </article>;
  }
  return <section className="comments ig-comments">
    <div className="comments-heading"><MessageCircle size={21}/><h2>Komentar</h2><span className="ig-comment-total">{comments.length}</span></div>
    {session?.user?<form className="ig-main-composer" onSubmit={submit}><span className="ig-comment-avatar">{(session.user.user_metadata?.display_name||session.user.email||'K').trim().slice(0,1).toUpperCase()}</span><textarea required minLength="3" maxLength="1200" rows="1" value={body} onChange={e=>setBody(e.target.value)} placeholder="Tambahkan komentar…"/><button type="submit" disabled={busy||!body.trim()}>{busy?'Mengirim…':'Kirim'}</button></form>:<div className="comment-login-prompt"><p>Masuk sebagai anggota KOMSI untuk menyukai dan berkomentar.</p><button type="button" className="primary" onClick={onLogin}>Masuk / Daftar Anggota</button></div>}
    <div className="ig-comment-toolbar"><span>{comments.length} komentar</span><select aria-label="Urutkan komentar" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Terbaru</option><option value="top">Paling disukai</option></select></div>
    {sortedRoots.length?sortedRoots.map(c=>renderComment(c)):<p className="no-comments">Belum ada komentar. Jadilah yang pertama berdiskusi!</p>}
    {message&&<p className="community-message" role="status">{message}</p>}
  </section>;
}
