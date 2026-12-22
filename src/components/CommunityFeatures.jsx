import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { UploadCloud, MessageCircle, Send, Clock3, CheckCircle2 } from 'lucide-react';

const BUCKET = 'theatre-archive';
const cleanSlug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,100);

export function PublicSubmission(){
  const [open,setOpen]=useState(false),[name,setName]=useState(''),[email,setEmail]=useState('');
  const [title,setTitle]=useState(''),[author,setAuthor]=useState(''),[synopsis,setSynopsis]=useState('');
  const [kind,setKind]=useState('Naskah'),[file,setFile]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  async function submit(e){
    e.preventDefault(); if(busy)return; if(!supabase){setMessage('Koneksi database belum tersedia. Muat ulang website atau hubungi pengelola.');return;}
    if(!file||file.type!=='application/pdf'||file.size>20*1024*1024){setMessage('Pilih file PDF maksimal 20 MB.');return;}
    if(name.trim().length<2||title.trim().length<3){setMessage('Nama dan judul naskah wajib diisi.');return;}
    setBusy(true);setMessage('');
    const id=crypto.randomUUID();
    const path='community-submissions/'+id+'/'+Date.now()+'.pdf';
    try{
      const up=await supabase.storage.from(BUCKET).upload(path,file,{contentType:'application/pdf',upsert:false});
      if(up.error)throw up.error;
      const payload={title:title.trim(),slug:cleanSlug(title)+'-'+id.slice(0,8),author:author.trim(),synopsis:synopsis.trim(),script_type:kind,language:'Indonesia',document_path:path,is_published:false,submission_status:'pending',submitter_name:name.trim(),submitter_email:email.trim()||null,created_by:null};
      const result=await supabase.from('theatre_scripts').insert(payload);
      if(result.error){await supabase.storage.from(BUCKET).remove([path]);throw result.error;}
      setMessage('Terima kasih! Naskah terkirim dan menunggu pemeriksaan pengelola KOMSI.');
      setName('');setEmail('');setTitle('');setAuthor('');setSynopsis('');setFile(null);
    }catch(err){setMessage('Pengiriman gagal: '+err.message);}
    finally{setBusy(false);}
  }
  return <section className="community-submit">
    <div><small className="eyebrow">KONTRIBUSI TERBUKA</small><h2>Punya naskah teater?</h2><p>Bagikan karya atau naskah untuk memperkaya arsip bersama. Setiap kiriman diperiksa pengelola sebelum diterbitkan.</p><button className="primary" onClick={()=>setOpen(!open)}><UploadCloud size={16}/>{open?'Tutup formulir':'Kirim naskah'}</button></div>
    {open&&<form className="community-form" onSubmit={submit}>
      <label>Nama pengirim *<input required minLength="2" maxLength="80" value={name} onChange={e=>setName(e.target.value)} placeholder="Nama kamu"/></label>
      <label>Email (opsional)<input type="email" maxLength="160" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Untuk keperluan konfirmasi"/></label>
      <label>Judul naskah *<input required minLength="3" maxLength="180" value={title} onChange={e=>setTitle(e.target.value)}/></label>
      <label>Penulis<input maxLength="180" value={author} onChange={e=>setAuthor(e.target.value)}/></label>
      <label>Jenis<select value={kind} onChange={e=>setKind(e.target.value)}><option>Naskah</option><option>Monolog</option><option>Drama</option><option>Adaptasi</option><option>Referensi</option></select></label>
      <label>Sinopsis / keterangan<textarea rows="3" maxLength="3000" value={synopsis} onChange={e=>setSynopsis(e.target.value)}/></label>
      <label>File naskah PDF *<input required type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/><small>Maksimal 20 MB. Pastikan kamu memiliki hak untuk membagikan naskah.</small></label>
      <button className="primary" disabled={busy}><Send size={15}/>{busy?'Mengirim…':'Kirim untuk ditinjau'}</button>
      {message&&<p className="community-message" role="status">{message}</p>}
    </form>}
  </section>;
}

export function ScriptComments({scriptId,isAdmin=false}){
  const [comments,setComments]=useState([]),[name,setName]=useState(''),[body,setBody]=useState('');
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  async function load(){
    if(!scriptId)return;
    if(!supabase){setMessage('Koneksi database belum tersedia.');return;}
    let q=supabase.from('theatre_comments').select('id,display_name,body,status,created_at').eq('script_id',scriptId).order('created_at',{ascending:false});
    if(!isAdmin)q=q.eq('status','approved');
    const {data,error}=await q;
    if(error)setMessage('Komentar belum dapat dimuat: '+error.message);else setComments(data||[]);
  }
  useEffect(()=>{load();},[scriptId,isAdmin]);
  async function submit(e){
    e.preventDefault();if(busy)return;if(!supabase){setMessage('Koneksi database belum tersedia.');return;}setBusy(true);setMessage('');
    const {error}=await supabase.from('theatre_comments').insert({script_id:scriptId,display_name:name.trim(),body:body.trim(),status:'pending'});
    if(error)setMessage('Komentar gagal dikirim: '+error.message);
    else{setName('');setBody('');setMessage('Komentar terkirim dan akan tampil setelah dimoderasi.');}
    setBusy(false);
  }
  async function moderate(id,status){
    if(!supabase){setMessage('Koneksi database belum tersedia.');return;}
    const {error}=await supabase.from('theatre_comments').update({status}).eq('id',id);
    if(error)setMessage('Moderasi gagal: '+error.message);else{setMessage('Status komentar diperbarui.');load();}
  }
  return <section className="comments"><div className="comments-heading"><MessageCircle size={21}/><h2>Diskusi & komentar</h2></div>
    {comments.length?comments.map(c=><article className="comment" key={c.id}><div><b>{c.display_name}</b><small>{new Date(c.created_at).toLocaleDateString('id-ID',{dateStyle:'medium'})} · {c.status==='approved'?'Ditampilkan':c.status==='pending'?'Menunggu moderasi':'Ditolak'}</small></div><p>{c.body}</p>{isAdmin&&c.status==='pending'&&<div className="actions"><button onClick={()=>moderate(c.id,'approved')}>Setujui</button><button onClick={()=>moderate(c.id,'rejected')}>Tolak</button></div>}</article>):<p className="no-comments">Belum ada komentar yang ditampilkan.</p>}
    {!isAdmin&&<form className="comment-form" onSubmit={submit}><h3>Tinggalkan komentar</h3><label>Nama<input required minLength="2" maxLength="80" value={name} onChange={e=>setName(e.target.value)}/></label><label>Komentar<textarea required minLength="3" maxLength="1200" rows="3" value={body} onChange={e=>setBody(e.target.value)} placeholder="Tulis tanggapan atau diskusi…"/></label><button className="primary" disabled={busy}><Send size={14}/>{busy?'Mengirim…':'Kirim komentar'}</button></form>}
    {message&&<p className="community-message" role="status">{message}</p>}
  </section>;
}
