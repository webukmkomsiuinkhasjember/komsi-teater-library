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
  async function load(){
    if(!scriptId||!supabase)return;
    const {data,error}=await supabase.from('theatre_comments').select('id,display_name,body,created_at,parent_id,author_id').eq('script_id',scriptId).eq('status','approved').order('created_at',{ascending:true});
    if(error)setMessage('Komentar belum dapat dimuat: '+error.message);else setComments(data||[]);
  }
  useEffect(()=>{load();if(!scriptId||!supabase)return;const channel=supabase.channel('theatre-comments-'+scriptId).on('postgres_changes',{event:'*',schema:'public',table:'theatre_comments',filter:'script_id=eq.'+scriptId},()=>load()).subscribe();return()=>{supabase.removeChannel(channel);};},[scriptId,session?.user?.id]);
  async function submit(e){
    e.preventDefault();
    if(!session?.user){onLogin?.();setMessage('Masuk ke akun anggota KOMSI untuk mengirim komentar.');return;}
    if(busy||!body.trim())return;
    if(!supabase){setMessage('Koneksi database belum tersedia.');return;}
    setBusy(true);setMessage('');
    const payload={script_id:scriptId,display_name:(session.user.user_metadata?.display_name||session.user.email?.split('@')[0]||'Anggota KOMSI').trim(),body:body.trim(),status:'approved',author_id:session.user.id,parent_id:replyTo||null};
    const {error}=await supabase.from('theatre_comments').insert(payload);
    if(error)setMessage('Komentar gagal dikirim: '+error.message);
    else{setBody('');setReplyTo(null);await load();setMessage('Komentar berhasil dipublikasikan.');}
    setBusy(false);
  }
  const [deleting,setDeleting]=useState(null);
  const children=(id)=>comments.filter(c=>c.parent_id===id);
  function countReplies(id){
    return children(id).reduce((total,child)=>total+1+countReplies(child.id),0);
  }
  async function deleteComment(comment){
    if(!session?.user||(!isAdmin&&comment.author_id!==session.user.id))return;
    const replyCount=countReplies(comment.id);
    const warning=replyCount
      ? 'Komentar ini memiliki '+replyCount+' balasan. Menghapusnya juga akan menghapus seluruh balasan di bawahnya. Lanjutkan?'
      : 'Hapus komentar ini secara permanen?';
    if(!window.confirm(warning))return;
    setDeleting(comment.id);setMessage('');
    const {error}=await supabase.from('theatre_comments').delete().eq('id',comment.id);
    if(error)setMessage('Komentar gagal dihapus: '+error.message);
    else{if(replyTo===comment.id)setReplyTo(null);await load();setMessage('Komentar berhasil dihapus.');}
    setDeleting(null);
  }
  const roots=comments.filter(c=>!c.parent_id);
  function renderComment(c,depth=0){
    return <article className={'comment '+(depth?'comment-reply':'')} key={c.id} style={depth?{marginLeft:'clamp(10px, '+Math.min(depth*14,42)+'px, 42px)',borderLeft:'2px solid #d9b8b5'}:undefined}>
      <div><b>{c.display_name}</b><small>{new Date(c.created_at).toLocaleDateString('id-ID',{dateStyle:'medium'})}</small></div>
      <p>{c.body}</p>
      <div className="comment-tools">
        <button type="button" onClick={()=>{setReplyTo(c.id);setBody('');setMessage('');}}>Balas</button>
        {(isAdmin||(session?.user&&c.author_id===session.user.id))&&<button type="button" className="comment-delete" disabled={deleting===c.id} onClick={()=>deleteComment(c)}><Trash2 size={12}/>{deleting===c.id?'Menghapus…':'Hapus'}</button>}
      </div>
      {replyTo===c.id&&<form className="comment-reply-form" onSubmit={submit}>
        {!session?.user?<div className="comment-login-prompt"><p>Masuk sebagai anggota KOMSI untuk membalas komentar.</p><button type="button" className="primary" onClick={onLogin}>Masuk / Daftar Anggota</button></div>:<>
          <div className="comment-reply-context">Membalas <b>{c.display_name}</b></div>
          <textarea required minLength="3" maxLength="1200" rows="2" value={body} onChange={e=>setBody(e.target.value)} placeholder={'Balas '+c.display_name+'…'}/>
          <div className="comment-reply-actions"><button className="primary" disabled={busy}>{busy?'Mengirim…':'Kirim balasan'}</button><button type="button" onClick={()=>{setReplyTo(null);setBody('');}}>Batal</button></div>
        </>}
      </form>}
      {children(c.id).map(child=>renderComment(child,depth+1))}
    </article>;
  }
  return <section className="comments"><div className="comments-heading"><MessageCircle size={21}/><h2>Diskusi & komentar</h2></div>
    {roots.length?roots.map(c=>renderComment(c)):<p className="no-comments">Belum ada komentar. Jadilah yang pertama berdiskusi!</p>}
    {!replyTo&&(session?.user?<form className="comment-form" onSubmit={submit}><h3>Tinggalkan komentar</h3><label>Komentar<textarea required minLength="3" maxLength="1200" rows="3" value={body} onChange={e=>setBody(e.target.value)} placeholder="Tulis tanggapan atau diskusi…"/></label><button className="primary" disabled={busy}><Send size={14}/>{busy?'Mengirim…':'Publikasikan komentar'}</button></form>:<div className="comment-login-prompt"><h3>Ingin ikut berdiskusi?</h3><p>Komentar hanya dapat ditulis oleh anggota yang sudah masuk ke akun KOMSI.</p><button type="button" className="primary" onClick={onLogin}>Masuk / Daftar Anggota</button></div>)}
    {message&&<p className="community-message" role="status">{message}</p>}
  </section>;
}
