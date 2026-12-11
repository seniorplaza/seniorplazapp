// Compra (Agenda): lista de cosas por comprar. Datos en agendaData.compra,
// dentro del snapshot como tareas/habitos (sincroniza con Supabase igual).
(function(){
  var tab='pendiente';
  var fotoPendiente='';
  function procesarFoto(file,cb){
    if(!file){cb('');return;}
    var leer=(typeof window._leerImagenComprimida==='function')?window._leerImagenComprimida(file,600,0.6):Promise.resolve(null);
    leer.then(function(src){ if(src) cb(src); });
    if(typeof subirACloudinary==='function'){ subirACloudinary(file).then(function(url){ if(url) cb(url); }).catch(function(){}); }
  }
  window.compraFotoNueva=function(input){ var f=input.files&&input.files[0]; input.value=''; if(!f)return; procesarFoto(f,function(src){ fotoPendiente=src; var img=document.getElementById('compra-foto-preview'),ic=document.getElementById('compra-foto-icono'); if(img){img.src=src;img.style.display='block';} if(ic)ic.style.display='none'; }); };
  window.compraQuitarFotoNueva=function(){ fotoPendiente=''; var img=document.getElementById('compra-foto-preview'),ic=document.getElementById('compra-foto-icono'); if(img){img.src='';img.style.display='none';} if(ic)ic.style.display=''; };
  window.compraFotoItem=function(id,input){ var f=input.files&&input.files[0]; input.value=''; if(!f)return; var it=datos().find(function(x){return x.id===id;}); if(!it)return; procesarFoto(f,function(src){ it.foto=src; guardar(); renderCompra(); }); };
  window.compraQuitarFoto=function(id){ var it=datos().find(function(x){return x.id===id;}); if(!it)return; it.foto=''; guardar(); renderCompra(); };
  function datos(){ if(!window.agendaData) window.agendaData={habitos:[],tareasRecurrentes:[],tareas:[]}; if(!Array.isArray(window.agendaData.compra)) window.agendaData.compra=[]; return window.agendaData.compra; }
  function guardar(){ if(typeof window.guardarAgendaData==='function') window.guardarAgendaData(); else if(typeof guardarDatos==='function') guardarDatos(); }
  function esc(s){ return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function eur(n){ return n.toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'; }
  window.compraSetTab=function(t){ tab=t; renderCompra(); };
  window.compraAnadir=function(){
    var nombre=document.getElementById('compra-nombre').value.trim(); if(!nombre) return;
    var precio=parseFloat(String(document.getElementById('compra-precio').value).replace(',','.'))||0;
    var cant=parseInt(document.getElementById('compra-cantidad').value,10)||1; if(cant<1)cant=1;
    datos().unshift({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),nombre:nombre,precio:precio,cantidad:cant,comprado:false,creado:Date.now(),foto:fotoPendiente||''});
    document.getElementById('compra-nombre').value=''; document.getElementById('compra-precio').value=''; document.getElementById('compra-cantidad').value='1';
    tab='pendiente'; compraQuitarFotoNueva(); guardar(); renderCompra();
    document.getElementById('compra-nombre').focus();
  };
  window.compraToggle=function(id){ var it=datos().find(function(x){return x.id===id;}); if(!it)return; it.comprado=!it.comprado; it.compradoEn=it.comprado?Date.now():null; guardar(); renderCompra(); };
  window.compraBorrar=function(id){ window.agendaData.compra=datos().filter(function(x){return x.id!==id;}); guardar(); renderCompra(); };
  window.compraEditar=function(id){
    var it=datos().find(function(x){return x.id===id;}); if(!it)return;
    var nombre=prompt('Nombre',it.nombre); if(nombre===null)return; nombre=nombre.trim(); if(!nombre)return;
    var precio=prompt('Precio estimado (€, opcional)',it.precio||''); if(precio===null)return;
    var cant=prompt('Cantidad',it.cantidad||1); if(cant===null)return;
    it.nombre=nombre; it.precio=parseFloat(String(precio).replace(',','.'))||0; it.cantidad=Math.max(1,parseInt(cant,10)||1);
    guardar(); renderCompra();
  };
  window.renderCompra=function(){
    var cont=document.getElementById('compraContenido'); if(!cont) return;
    var items=datos(), pend=items.filter(function(x){return !x.comprado;}), comp=items.filter(function(x){return x.comprado;});
    var total=pend.reduce(function(s,x){return s+(x.precio||0)*(x.cantidad||1);},0);
    var lista=tab==='pendiente'?pend:comp;
    var h='';
    h+='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">';
    h+='<button onclick="compraSetTab(\'pendiente\')" style="padding:9px 16px;border-radius:12px;font-weight:800;font-size:12px;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;border:1px solid '+(tab==='pendiente'?'rgba(45,212,191,.6)':'rgba(100,116,139,.3)')+';background:'+(tab==='pendiente'?'rgba(45,212,191,.18)':'rgba(71,85,105,.12)')+';color:'+(tab==='pendiente'?'#2dd4bf':'#94a3b8')+';">Por comprar · '+pend.length+'</button>';
    h+='<button onclick="compraSetTab(\'comprado\')" style="padding:9px 16px;border-radius:12px;font-weight:800;font-size:12px;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;border:1px solid '+(tab==='comprado'?'rgba(45,212,191,.6)':'rgba(100,116,139,.3)')+';background:'+(tab==='comprado'?'rgba(45,212,191,.18)':'rgba(71,85,105,.12)')+';color:'+(tab==='comprado'?'#2dd4bf':'#94a3b8')+';">Comprado · '+comp.length+'</button>';
    h+='<div style="margin-left:auto;text-align:right;"><div style="color:#94a3b8;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;">Total estimado</div><div style="color:#2dd4bf;font-size:20px;font-weight:900;">'+eur(total)+'</div></div></div>';
    if(!lista.length){
      h+='<div style="text-align:center;padding:44px 16px;color:#64748b;"><span class="material-symbols-rounded" style="font-size:48px;display:block;margin:0 auto 10px;opacity:.6;">shopping_cart</span><div style="font-size:14px;">'+(tab==='pendiente'?'No tienes nada por comprar':'Aún no has comprado nada')+'</div></div>';
    } else {
      h+='<div style="display:flex;flex-direction:column;gap:10px;margin-top:14px;">';
      lista.forEach(function(x){
        var sub=(x.precio||0)*(x.cantidad||1);
        h+='<div style="display:flex;align-items:center;gap:12px;padding:14px 16px;border-radius:18px;background:rgba(15,23,42,.7);border:1px solid rgba(45,212,191,.14);">';
        h+='<button onclick="compraToggle(\''+x.id+'\')" title="'+(x.comprado?'Volver a por comprar':'Marcar comprado')+'" style="width:34px;height:34px;flex-shrink:0;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;border:2px solid '+(x.comprado?'#2dd4bf':'rgba(148,163,184,.45)')+';background:'+(x.comprado?'rgba(45,212,191,.2)':'transparent')+';color:#2dd4bf;"><span class="material-symbols-rounded" style="font-size:19px;">'+(x.comprado?'check':'shopping_cart')+'</span></button>';
        h+='<label title="'+(x.foto?'Cambiar foto':'Añadir foto')+'" style="position:relative;width:46px;height:46px;flex-shrink:0;border-radius:13px;overflow:hidden;cursor:pointer;display:flex;align-items:center;justify-content:center;background:rgba(45,212,191,.1);border:1px solid rgba(45,212,191,.3);color:#2dd4bf;">'
          +(x.foto?'<img src="'+esc(x.foto)+'" alt="" style="width:100%;height:100%;object-fit:cover;display:block;">':'<span class="material-symbols-rounded" style="font-size:22px;">add_a_photo</span>')
          +'<input type="file" accept="image/*" style="display:none;" onchange="compraFotoItem(\''+x.id+'\',this)"></label>';
        if(x.foto) h+='<button onclick="compraQuitarFoto(\''+x.id+'\')" title="Quitar foto" style="width:24px;height:24px;flex-shrink:0;border-radius:8px;cursor:pointer;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.3);color:#f87171;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:15px;">image_not_supported</span></button>';
        h+='<div style="flex:1;min-width:0;"><div style="color:#f1f5f9;font-weight:700;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'+(x.comprado?'text-decoration:line-through;opacity:.55;':'')+'">'+esc(x.nombre)+'</div>';
        h+='<div style="color:#94a3b8;font-size:12px;margin-top:2px;">'+((x.cantidad||1)>1?'×'+x.cantidad+' · ':'')+(x.precio?eur(x.precio)+((x.cantidad||1)>1?' c/u':''):'sin precio')+'</div></div>';
        if(sub) h+='<div style="color:#2dd4bf;font-weight:900;font-size:15px;flex-shrink:0;">'+eur(sub)+'</div>';
        h+='<button onclick="compraEditar(\''+x.id+'\')" title="Editar" style="width:32px;height:32px;flex-shrink:0;border-radius:10px;cursor:pointer;background:rgba(71,85,105,.15);border:1px solid rgba(71,85,105,.3);color:#94a3b8;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:17px;">edit</span></button>';
        h+='<button onclick="compraBorrar(\''+x.id+'\')" title="Borrar" style="width:32px;height:32px;flex-shrink:0;border-radius:10px;cursor:pointer;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.3);color:#f87171;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:17px;">delete</span></button>';
        h+='</div>';
      });
      h+='</div>';
    }
    cont.innerHTML=h;
  };
  document.addEventListener('DOMContentLoaded',function(){ renderCompra(); });
  // Re-render al entrar en la seccion (datos pueden venir de la nube)
  var orig=window.showTab;
  if(typeof orig==='function' && !orig._compraHook){
    window.showTab=function(id){ var r=orig.apply(this,arguments); if(id==='agenda-compra') renderCompra(); return r; };
    window.showTab._compraHook=true;
  }
})();
