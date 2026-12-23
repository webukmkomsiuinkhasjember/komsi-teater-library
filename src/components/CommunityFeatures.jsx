import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { UploadCloud, MessageCircle, Send, Clock3, CheckCircle2 } from 'lucide-react';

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

export function ScriptComments({scriptId,isAdmin=false,session}){
  const [comments,setComments]=useState([]),[name,setName]=useState(''),[body,setBody]=useState('');
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[replyTo,setReplyTo]=useState(null),[editing,setEditing]=useState(null),[editBody,setEditBody]=useState('');
  async function load(){
    if(!scriptId||!supabase)return;
    let q=supabase.from('theatre_comments').select('id,display_name,body,status,created_at,author_id,parent_id,updated_at').eq('script_id',scriptId).order('created_at',{ascending:true});
    if(!isAdmin)q=q.eq('status','approved');
    const {data,error}=await q;
    if(error)setMessage('Komentar belum dapat dimuat: '+error.message);else setComments(data||[]);
  }
  useEffect(()=>{load();if(!scriptId||!supabase)return;const channel=supabase.channel('theatre-comments-'+scriptId).on('postgres_changes',{event:'*',schema:'public',table:'theatre_comments',filter:'script_id=eq.'+scriptId},()=>load()).subscribe();return()=>{supabase.removeChannel(channel);};},[scriptId,isAdmin,session?.user?.id]);
  async function submit(e){
    e.preventDefault();if(busy||!body.trim())return;if(!supabase){setMessage('Koneksi database belum tersedia.');return;}setBusy(true);setMessage('');
    const payload={script_id:scriptId,display_name:(session?.user?.user_metadata?.display_name||name||'Anggota KOMSI').trim(),body:body.trim(),status:'pending',author_id:session?.user?.id||null,parent_id:replyTo||null};
    const {error}=await supabase.from('theatre_comments').insert(payload);
    if(error)setMessage('Komentar gagal dikirim: '+error.message);
    else{setName('');setBody('');setReplyTo(null);setMessage('Komentar terkirim dan akan tampil setelah dimoderasi.');}
    setBusy(false);
  }
  async function moderate(id,status){
    const {error}=await supabase.from('theatre_comments').update({status}).eq('id',id);
    if(error)setMessage('Moderasi gagal: '+error.message);else{setMessage('Status komentar diperbarui.');load();}
  }
  async function saveEdit(id){
    const {error}=await supabase.from('theatre_comments').update({body:editBody.trim(),updated_at:new Date().toISOString()}).eq('id',id);
    if(error)setMessage('Edit komentar gagal: '+error.message);else{setEditing(null);setMessage('Komentar diperbarui.');load();}
  }
  const roots=comments.filter(c=>!c.parent_id);
  const children=(id)=>comments.filter(c=>c.parent_id===id);
  function renderComment(c,reply=false){
    return <article className={'comment '+(reply?'comment-reply':'')} key={c.id}>
      <div><b>{c.display_name}</b><small>{new Date(c.created_at).toLocaleDateString('id-ID',{dateStyle:'medium'})}{c.updated_at&&new Date(c.updated_at)>new Date(c.created_at)?' · Diedit':''} · {c.status==='approved'?'Ditampilkan':c.status==='pending'?'Menunggu moderasi':'Ditolak'}</small></div>
      {editing===c.id?<div className="comment-edit"><textarea rows="3" value={editBody} onChange={e=>setEditBody(e.target.value)}/><button onClick={()=>saveEdit(c.id)}>Simpan</button><button onClick={()=>setEditing(null)}>Batal</button></div>:<p>{c.body}</p>}
      <div className="comment-tools">
        {!reply&&<button type="button" onClick={()=>{setReplyTo(c.id);setBody('');}}>Balas</button>}
        {session?.user?.id===c.author_id&&c.status==='pending'&&editing!==c.id&&<button type="button" onClick={()=>{setEditing(c.id);setEditBody(c.body);}}>Edit</button>}
        {isAdmin&&c.status==='pending'&&<><button type="button" onClick={()=>moderate(c.id,'approved')}>Setujui</button><button type="button" onClick={()=>moderate(c.id,'rejected')}>Tolak</button></>}
      </div>
      {!reply&&children(c.id).map(x=>renderComment(x,true))}
      {replyTo===c.id&&<form className="comment-reply-form" onSubmit={submit}><textarea required minLength="3" maxLength="1200" rows="2" value={body} onChange={e=>setBody(e.target.value)} placeholder="Tulis balasan..."/>{!session?.user&&<input required minLength="2" maxLength="80" value={name} onChange={e=>setName(e.target.value)} placeholder="Nama kamu"/>}<button className="primary" disabled={busy}>{busy?'Mengirim…':'Kirim balasan'}</button><button type="button" onClick={()=>setReplyTo(null)}>Batal</button></form>}
    </article>;
  }
  return <section className="comments"><div className="comments-heading"><MessageCircle size={21}/><h2>Diskusi & komentar</h2></div>
    {roots.length?roots.map(c=>renderComment(c)):<p className="no-comments">Belum ada komentar yang ditampilkan.</p>}
    {!replyTo&&<form className="comment-form" onSubmit={submit}><h3>Tinggalkan komentar</h3>{!session?.user&&<label>Nama<input required minLength="2" maxLength="80" value={name} onChange={e=>setName(e.target.value)}/></label>}<label>Komentar<textarea required minLength="3" maxLength="1200" rows="3" value={body} onChange={e=>setBody(e.target.value)} placeholder="Tulis tanggapan atau diskusi…"/></label><button className="primary" disabled={busy}><Send size={14}/>{busy?'Mengirim…':'Kirim komentar'}</button></form>}
    {message&&<p className="community-message" role="status">{message}</p>}
  </section>;
}
