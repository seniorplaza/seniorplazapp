// Compra (Agenda): lista de cosas por comprar. Datos en agendaData.compra,
// dentro del snapshot como tareas/habitos (sincroniza con Supabase igual).
(function(){
  var tab='pendiente';
  var fotoPendiente='';
  var superSel=null;
  function esMovil(){ return !!((window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())||window.matchMedia('(max-width:640px)').matches); }
  function supers(){ if(!window.agendaData) datos(); if(!Array.isArray(window.agendaData.compraSupermercados)) window.agendaData.compraSupermercados=[]; return window.agendaData.compraSupermercados; }
  function superDe(x){ return x.superId||'general'; }
  function nombreSuper(id){ if(id==='general') return 'General'; var sp=supers().find(function(y){return y.id===id;}); return sp?sp.nombre:'General'; }
  window.compraAbrirSuper=function(id){ superSel=id; tab='pendiente'; renderCompra(); };
  window.compraVolverSupers=function(){ superSel=null; renderCompra(); };
  window.compraNuevoSuper=function(){ modalSuper(null); };
  window.compraFotoSuper=function(id,input){ var f=input.files&&input.files[0]; input.value=''; if(!f)return; var sp=supers().find(function(y){return y.id===id;}); if(!sp)return; procesarFoto(f,function(src){ sp.foto=src; guardar(); renderCompra(); }); };
  window.compraEditarSuper=function(id){
    if(id==='general'){ modalSuper({id:'general',nombre:'General',foto:window.agendaData.compraGeneralFoto||''}); return; }
    var sp=supers().find(function(y){return y.id===id;}); if(!sp)return;
    modalSuper(sp);
  };
  window.compraBorrarSuper=function(id){
    var sp=supers().find(function(y){return y.id===id;}); if(!sp)return;
    abrirModal('Borrar supermercado','delete',
      '<div style="color:#cbd5e1;font-size:14px;line-height:1.55;text-align:center;">Borrar «'+esc(sp.nombre)+'»? Sus elementos pasarán a General.</div>',
      botonesModal("compraConfirmarBorrarSuper('"+id+"')",'Borrar'));
  };
  window.compraConfirmarBorrarSuper=function(id){
    datos().forEach(function(x){ if(superDe(x)===id) x.superId='general'; });
    window.agendaData.compraSupermercados=supers().filter(function(y){return y.id!==id;});
    if(superSel===id) superSel=null;
    cerrarModal(); guardar(); renderCompra();
  };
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

  // Modal propio de la app (nada de prompt/confirm del navegador)
  var modalFoto='';
  function cerrarModal(){ var o=document.getElementById('compra-modal'); if(o) o.remove(); }
  window.compraCerrarModal=cerrarModal;
  function abrirModal(titulo,icono,cuerpo,botones){
    cerrarModal();
    var o=document.createElement('div'); o.id='compra-modal';
    o.style.cssText='position:fixed;inset:0;background:rgba(2,6,23,.78);backdrop-filter:blur(6px);z-index:9999;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;';
    o.innerHTML='<div style="background:#0f172a;border:1px solid rgba(45,212,191,.35);border-radius:22px;padding:24px;width:100%;max-width:400px;box-sizing:border-box;display:flex;flex-direction:column;gap:18px;margin:auto;box-shadow:0 24px 60px rgba(0,0,0,.65);">'
      +'<div style="display:flex;align-items:center;gap:10px;"><span class="material-symbols-rounded" style="font-size:24px;color:#2dd4bf;">'+icono+'</span><span style="color:#f1f5f9;font-size:17px;font-weight:900;">'+titulo+'</span></div>'
      +cuerpo
      +'<div style="display:flex;gap:10px;">'+botones+'</div></div>';
    var downEnFondo=false;
    o.addEventListener('mousedown',function(e){ downEnFondo=(e.target===o); });
    o.addEventListener('mouseup',function(e){ if(downEnFondo&&e.target===o) cerrarModal(); downEnFondo=false; });
    document.body.appendChild(o);
    var inp=o.querySelector('input[type=text]'); if(inp){ inp.focus(); inp.select(); }
    return o;
  }
  function campoModal(id,label,valor,ph,extra){
    return '<label style="display:flex;flex-direction:column;gap:7px;margin:0;padding:0;"><span style="color:#94a3b8;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.07em;">'+label+'</span>'
      +'<input id="'+id+'" type="text" '+(extra||'')+' value="'+esc(valor)+'" placeholder="'+esc(ph)+'" style="background:rgba(45,212,191,.06);border:1px solid rgba(45,212,191,.3);border-radius:13px;padding:13px 15px;color:#f1f5f9;font-size:16px;font-weight:700;outline:none;box-sizing:border-box;width:100%;text-align:left;margin:0;"></label>';
  }
  function fotoModalHtml(foto){
    return '<div style="display:flex;flex-direction:column;gap:8px;margin:0;padding:0;"><span style="color:#94a3b8;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.07em;">Fotografía</span>'
      +'<label style="position:relative;height:130px;border-radius:16px;overflow:hidden;cursor:pointer;display:block;margin:0;padding:0;background:rgba(45,212,191,.08);border:2px dashed rgba(45,212,191,.4);color:#2dd4bf;box-sizing:border-box;">'
      +'<img id="compra-modal-foto-img" src="'+esc(foto)+'" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#fff;'+(foto?'display:block;':'display:none;')+'">'
      +'<span id="compra-modal-foto-icono" style="'+(foto?'display:none;':'display:flex;')+'position:absolute;inset:0;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-size:13px;font-weight:800;"><span class="material-symbols-rounded" style="font-size:34px;">add_a_photo</span>'+(foto?'Cambiar fotografía':'Añadir fotografía')+'</span>'
      +'<input type="file" accept="image/*" style="display:none;" onchange="compraModalFoto(this)"></label>'
      +'<button id="compra-modal-quitar-foto" onclick="compraModalQuitarFoto()" style="'+(foto?'display:block;':'display:none;')+'width:100%;height:38px;border-radius:11px;cursor:pointer;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.35);color:#f87171;font-weight:800;font-size:13px;">Quitar fotografía</button></div>';
  }
  window.compraModalFoto=function(input){ var f=input.files&&input.files[0]; input.value=''; if(!f)return; procesarFoto(f,function(src){ modalFoto=src; var img=document.getElementById('compra-modal-foto-img'),ic=document.getElementById('compra-modal-foto-icono'),q=document.getElementById('compra-modal-quitar-foto'); if(img){img.src=src;img.style.display='block';} if(ic)ic.style.display='none'; if(q)q.style.display='block'; }); };
  window.compraModalQuitarFoto=function(){ modalFoto=''; var img=document.getElementById('compra-modal-foto-img'),ic=document.getElementById('compra-modal-foto-icono'),q=document.getElementById('compra-modal-quitar-foto'); if(img){img.src='';img.style.display='none';} if(ic)ic.style.display='flex'; if(q)q.style.display='none'; };
  function botonesModal(guardarFn,guardarTxt){
    return '<button onclick="compraCerrarModal()" style="flex:1;height:46px;border-radius:14px;cursor:pointer;background:rgba(71,85,105,.18);border:1px solid rgba(100,116,139,.4);color:#cbd5e1;font-weight:800;font-size:14px;">Cancelar</button>'
      +'<button onclick="'+guardarFn+'" style="flex:1;height:46px;border-radius:14px;cursor:pointer;background:linear-gradient(135deg,rgba(13,84,74,.95),rgba(20,120,105,.95));border:1px solid rgba(45,212,191,.6);color:#fff;font-weight:900;font-size:14px;">'+guardarTxt+'</button>';
  }
  function modalSuper(sp){
    modalFoto=sp?sp.foto||'':'';
    abrirModal(sp?'Editar supermercado':'Nuevo supermercado','storefront',
      campoModal('compra-modal-nombre','Nombre del supermercado',sp?sp.nombre:'','Ej. E. Leclerc')+fotoModalHtml(modalFoto),
      botonesModal(sp?("compraGuardarSuper('"+sp.id+"')"):'compraGuardarSuper()','Guardar'));
    var inp=document.getElementById('compra-modal-nombre');
    inp.addEventListener('keydown',function(e){ if(e.key==='Enter') window.compraGuardarSuper(sp?sp.id:undefined); });
  }
  window.compraGuardarSuper=function(id){
    var nombre=document.getElementById('compra-modal-nombre').value.trim(); if(!nombre){ document.getElementById('compra-modal-nombre').focus(); return; }
    if(id==='general'){ window.agendaData.compraGeneralFoto=modalFoto; }
    else if(id){ var sp=supers().find(function(y){return y.id===id;}); if(!sp)return; sp.nombre=nombre; sp.foto=modalFoto; }
    else supers().push({id:'sup'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),nombre:nombre,foto:modalFoto});
    cerrarModal(); guardar(); renderCompra();
  };
  window.compraSetTab=function(t){ tab=t; renderCompra(); };
  window.compraAnadir=function(){
    var nombre=document.getElementById('compra-nombre').value.trim(); if(!nombre) return;
    var precio=parseFloat(String(document.getElementById('compra-precio').value).replace(',','.'))||0;
    var cant=parseInt(document.getElementById('compra-cantidad').value,10)||1; if(cant<1)cant=1;
    datos().unshift({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),nombre:nombre,precio:precio,cantidad:cant,comprado:false,creado:Date.now(),foto:fotoPendiente||'',superId:superSel||'general'});
    document.getElementById('compra-nombre').value=''; document.getElementById('compra-precio').value=''; document.getElementById('compra-cantidad').value='1';
    tab='pendiente'; compraQuitarFotoNueva(); guardar(); renderCompra();
    document.getElementById('compra-nombre').focus();
  };
  window.compraToggle=function(id){ var it=datos().find(function(x){return x.id===id;}); if(!it)return; it.comprado=!it.comprado; it.compradoEn=it.comprado?Date.now():null; guardar(); renderCompra(); };
  window.compraBorrar=function(id){ window.agendaData.compra=datos().filter(function(x){return x.id!==id;}); guardar(); renderCompra(); };
  window.compraEditar=function(id){
    var it=datos().find(function(x){return x.id===id;}); if(!it)return;
    modalFoto=it.foto||'';
    abrirModal('Editar elemento','shopping_cart',
      campoModal('compra-modal-nombre','Nombre',it.nombre,'¿Qué quieres comprar?')
      +'<div style="display:flex;gap:10px;"><div style="flex:1;">'+campoModal('compra-modal-precio','Precio estimado €',it.precio||'','Opcional','inputmode="decimal"')+'</div>'
      +'<div style="flex:1;">'+campoModal('compra-modal-cantidad','Cantidad',it.cantidad||1,'1','inputmode="numeric"')+'</div></div>'
      +fotoModalHtml(modalFoto),
      botonesModal("compraGuardarItem('"+id+"')",'Guardar'));
  };
  window.compraGuardarItem=function(id){
    var it=datos().find(function(x){return x.id===id;}); if(!it)return;
    var nombre=document.getElementById('compra-modal-nombre').value.trim(); if(!nombre){ document.getElementById('compra-modal-nombre').focus(); return; }
    it.nombre=nombre;
    it.precio=parseFloat(String(document.getElementById('compra-modal-precio').value).replace(',','.'))||0;
    it.cantidad=Math.max(1,parseInt(document.getElementById('compra-modal-cantidad').value,10)||1);
    it.foto=modalFoto;
    cerrarModal(); guardar(); renderCompra();
  };

  function activarLongPress(cont){
    cont.querySelectorAll('.compra-super-card').forEach(function(card){
      var timer=null,long=false,sx=0,sy=0;
      var acciones=card.querySelector('.compra-super-acciones');
      function mostrar(v){ if(!acciones)return; acciones.style.opacity=v?'1':'0'; acciones.style.pointerEvents=v?'auto':'none'; acciones.style.transform=v?'translateY(0)':'translateY(-4px)'; card.dataset.acciones=v?'1':''; }
      card.addEventListener('pointerdown',function(e){
        if(e.target.closest('.compra-super-acciones')) return;
        long=false; sx=e.clientX; sy=e.clientY;
        timer=setTimeout(function(){ long=true; mostrar(true); if(navigator.vibrate) navigator.vibrate(15); },500);
      });
      ['pointerup','pointercancel','pointerleave'].forEach(function(ev){ card.addEventListener(ev,function(){ clearTimeout(timer); }); });
      card.addEventListener('pointermove',function(e){ if(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10) clearTimeout(timer); });
      card.addEventListener('click',function(e){
        if(long){ e.preventDefault(); e.stopPropagation(); long=false; return; }
        if(card.dataset.acciones && !e.target.closest('.compra-super-acciones')){ e.preventDefault(); e.stopPropagation(); mostrar(false); }
      },true);
      card.addEventListener('contextmenu',function(e){ e.preventDefault(); });
    });
    if(!cont._compraFuera){ cont._compraFuera=true; document.addEventListener('pointerdown',function(e){ if(!e.target.closest('.compra-super-card')) document.querySelectorAll('.compra-super-acciones').forEach(function(a){ a.style.opacity='0'; a.style.pointerEvents='none'; a.closest('.compra-super-card').dataset.acciones=''; }); }); }
  }

  function activarLongPressFoto(cont){
    cont.querySelectorAll('.compra-item-foto').forEach(function(box){
      var timer=null,long=false,sx=0,sy=0;
      var acciones=box.querySelector('.compra-foto-acciones');
      function mostrar(v){ if(!acciones)return; acciones.style.opacity=v?'1':'0'; acciones.style.pointerEvents=v?'auto':'none'; box.dataset.acciones=v?'1':''; }
      box.addEventListener('pointerdown',function(e){
        if(e.target.closest('.compra-foto-acciones')) return;
        long=false; sx=e.clientX; sy=e.clientY;
        timer=setTimeout(function(){ long=true; mostrar(true); if(navigator.vibrate) navigator.vibrate(15); },500);
      });
      ['pointerup','pointercancel','pointerleave'].forEach(function(ev){ box.addEventListener(ev,function(){ clearTimeout(timer); }); });
      box.addEventListener('pointermove',function(e){ if(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10) clearTimeout(timer); });
      box.addEventListener('click',function(e){
        if(long){ e.preventDefault(); e.stopPropagation(); long=false; return; }
        if(box.dataset.acciones && !e.target.closest('.compra-foto-acciones')){ e.preventDefault(); e.stopPropagation(); mostrar(false); return; }
        if(!box.dataset.foto){ var inp=box.querySelector('input[type=file]'); if(inp) inp.click(); }
      },true);
      box.addEventListener('contextmenu',function(e){ e.preventDefault(); });
    });
    if(!cont._compraFotoFuera){ cont._compraFotoFuera=true; document.addEventListener('pointerdown',function(e){ if(!e.target.closest('.compra-item-foto')) document.querySelectorAll('.compra-foto-acciones').forEach(function(a){ a.style.opacity='0'; a.style.pointerEvents='none'; var b=a.closest('.compra-item-foto'); if(b) b.dataset.acciones=''; }); }); }
  }

  function activarLongPressItem(cont){
    cont.querySelectorAll('.compra-item-card').forEach(function(card){
      var timer=null,long=false,sx=0,sy=0;
      var acciones=card.querySelector('.compra-item-acciones');
      function mostrar(v){ if(!acciones)return; acciones.style.opacity=v?'1':'0'; acciones.style.pointerEvents=v?'auto':'none'; acciones.style.transform=v?'translateY(0)':'translateY(-4px)'; card.dataset.acciones=v?'1':''; }
      card.addEventListener('pointerdown',function(e){
        if(e.target.closest('.compra-item-acciones')||e.target.closest('.compra-item-foto')) return;
        long=false; sx=e.clientX; sy=e.clientY;
        timer=setTimeout(function(){ long=true; mostrar(true); if(navigator.vibrate) navigator.vibrate(15); },500);
      });
      ['pointerup','pointercancel','pointerleave'].forEach(function(ev){ card.addEventListener(ev,function(){ clearTimeout(timer); }); });
      card.addEventListener('pointermove',function(e){ if(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10) clearTimeout(timer); });
      card.addEventListener('click',function(e){
        if(long){ e.preventDefault(); e.stopPropagation(); long=false; return; }
        if(card.dataset.acciones && !e.target.closest('.compra-item-acciones')){ e.preventDefault(); e.stopPropagation(); mostrar(false); }
      },true);
      card.addEventListener('contextmenu',function(e){ e.preventDefault(); });
    });
    if(!cont._compraItemFuera){ cont._compraItemFuera=true; document.addEventListener('pointerdown',function(e){ if(!e.target.closest('.compra-item-card')) document.querySelectorAll('.compra-item-acciones').forEach(function(a){ a.style.opacity='0'; a.style.pointerEvents='none'; var c=a.closest('.compra-item-card'); if(c) c.dataset.acciones=''; }); }); }
  }
  window.renderCompra=function(){
    var cont=document.getElementById('compraContenido'); if(!cont) return;
    var movil=esMovil(); var sec=document.getElementById('agenda-compra'); if(sec) sec.classList.toggle('compra-es-movil',movil);
    var form=document.getElementById('compra-form'); if(form) form.style.display=superSel?(movil?'grid':'flex'):'none';
    if(!superSel){
      var todos=datos();
      var tarjetas=[{id:'general',nombre:'General',foto:window.agendaData.compraGeneralFoto||''}].concat(supers());
      var g='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px;">';
      tarjetas.forEach(function(sp){
        var suyos=todos.filter(function(x){return superDe(x)===sp.id;});
        var pendS=suyos.filter(function(x){return !x.comprado;});
        var totS=pendS.reduce(function(a,x){return a+(x.precio||0)*(x.cantidad||1);},0);
        g+='<div class="compra-super-card" data-super="'+sp.id+'" style="position:relative;aspect-ratio:1/1;border-radius:22px;background:rgba(255,255,255,.9);padding:2.5px;box-sizing:border-box;box-shadow:0 14px 34px rgba(0,0,0,.45);"><div style="position:relative;width:100%;height:100%;border-radius:19.5px;overflow:hidden;background:#0f172a;">';
        g+='<button onclick="compraAbrirSuper(\''+sp.id+'\')" style="position:absolute;inset:0;width:100%;height:100%;padding:0;border:none;background:none;cursor:pointer;text-align:left;">';
        g+=sp.foto?'<img src="'+esc(sp.foto)+'" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;">':'<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:linear-gradient(150deg,rgba(45,212,191,.28),rgba(15,23,42,.95) 70%);color:#2dd4bf;"><span class="material-symbols-rounded" style="font-size:64px;">storefront</span></div>';
        g+='<div style="position:absolute;left:0;right:0;bottom:0;padding:44px 16px 15px;background:linear-gradient(to top,rgba(2,6,23,.94) 30%,rgba(2,6,23,.55) 65%,transparent);">';
        g+='<div style="color:#fff;font-weight:900;font-size:17px;text-transform:uppercase;letter-spacing:.04em;line-height:1.15;text-shadow:0 2px 10px rgba(0,0,0,.6);">'+esc(sp.nombre)+'</div>';
        g+='<div style="color:#fb923c;font-weight:900;font-size:15px;margin-top:4px;">'+(totS?eur(totS):pendS.length+' producto/s')+'</div>';
        if(totS) g+='<div style="color:#cbd5e1;font-size:11px;font-weight:700;margin-top:1px;">'+pendS.length+' producto/s</div>';
        g+='</div></button>';
        {
          g+='<div class="compra-super-acciones" style="position:absolute;top:10px;right:10px;display:flex;gap:6px;z-index:2;opacity:0;pointer-events:none;transform:translateY(-4px);transition:opacity .18s ease,transform .18s ease;">';
          g+='<button onclick="compraEditarSuper(\''+sp.id+'\')" title="Editar" style="width:34px;height:34px;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.72);backdrop-filter:blur(6px);border:1px solid rgba(148,163,184,.4);color:#e2e8f0;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:17px;">edit</span></button>';
          if(sp.id!=='general') g+='<button onclick="compraBorrarSuper(\''+sp.id+'\')" title="Borrar" style="width:34px;height:34px;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.72);backdrop-filter:blur(6px);border:1px solid rgba(239,68,68,.45);color:#f87171;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:17px;">delete</span></button>';
          g+='</div>';
        }
        g+='</div></div>';
      });
      g+='<button onclick="compraNuevoSuper()" style="aspect-ratio:1/1;border-radius:22px;cursor:pointer;background:rgba(45,212,191,.06);border:2px dashed rgba(45,212,191,.4);color:#2dd4bf;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-weight:800;font-size:14px;"><span class="material-symbols-rounded" style="font-size:40px;">add_business</span>Nuevo supermercado</button>';
      g+='</div>';
      cont.innerHTML=g; activarLongPress(cont); return;
    }
    var items=datos().filter(function(x){return superDe(x)===superSel;}), pend=items.filter(function(x){return !x.comprado;}), comp=items.filter(function(x){return x.comprado;});
    var total=pend.reduce(function(s,x){return s+(x.precio||0)*(x.cantidad||1);},0);
    var lista=tab==='pendiente'?pend:comp;
    var h='';
    h+='<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;"><button onclick="compraVolverSupers()" title="Volver a supermercados" style="width:36px;height:36px;border-radius:12px;cursor:pointer;background:rgba(45,212,191,.12);border:1px solid rgba(45,212,191,.35);color:#2dd4bf;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:20px;">arrow_back</span></button><div style="color:#f1f5f9;font-weight:900;font-size:19px;">'+esc(nombreSuper(superSel))+'</div></div>';
    h+='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">';
    h+='<button onclick="compraSetTab(\'pendiente\')" style="padding:9px 16px;border-radius:12px;font-weight:800;font-size:12px;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;border:1px solid '+(tab==='pendiente'?'rgba(45,212,191,.6)':'rgba(100,116,139,.3)')+';background:'+(tab==='pendiente'?'rgba(45,212,191,.18)':'rgba(71,85,105,.12)')+';color:'+(tab==='pendiente'?'#2dd4bf':'#94a3b8')+';">Por comprar · '+pend.length+'</button>';
    h+='<button onclick="compraSetTab(\'comprado\')" style="padding:9px 16px;border-radius:12px;font-weight:800;font-size:12px;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;border:1px solid '+(tab==='comprado'?'rgba(45,212,191,.6)':'rgba(100,116,139,.3)')+';background:'+(tab==='comprado'?'rgba(45,212,191,.18)':'rgba(71,85,105,.12)')+';color:'+(tab==='comprado'?'#2dd4bf':'#94a3b8')+';">Comprado · '+comp.length+'</button>';
    h+='<div style="margin-left:auto;text-align:right;"><div style="color:#94a3b8;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;">Total estimado</div><div style="color:#2dd4bf;font-size:20px;font-weight:900;">'+eur(total)+'</div></div></div>';
    if(!lista.length){
      h+='<div style="margin-top:14px;text-align:center;padding:44px 16px;color:#64748b;background:rgba(15,23,42,.55);border:1px solid rgba(100,116,139,.28);border-radius:22px;box-sizing:border-box;"><span class="material-symbols-rounded" style="font-size:48px;display:block;margin:0 auto 10px;opacity:.6;">shopping_cart</span><div style="font-size:14px;">'+(tab==='pendiente'?'No tienes nada por comprar':'Aún no has comprado nada')+'</div></div>';
    } else {
      h+='<div style="display:flex;flex-direction:column;gap:10px;margin-top:14px;">';
      lista.forEach(function(x){
        var sub=(x.precio||0)*(x.cantidad||1);
        h+='<div class="compra-item-card" style="position:relative;display:flex;align-items:center;gap:'+(movil?10:12)+'px;padding:'+(movil?'12px 14px':'14px 16px')+';border-radius:18px;background:rgba(15,23,42,.7);border:1px solid rgba(45,212,191,.14);-webkit-touch-callout:none;user-select:none;">';
        h+='<button onclick="compraToggle(\''+x.id+'\')" title="'+(x.comprado?'Volver a por comprar':'Marcar comprado')+'" style="width:'+(movil?26:28)+'px;height:'+(movil?26:28)+'px;flex-shrink:0;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;border:2.5px solid #22c55e;background:'+(x.comprado?'#22c55e':'transparent')+';transition:all .2s;">'+(x.comprado?'<span class="material-symbols-rounded" style="font-size:17px;color:#fff;font-weight:900;">check</span>':'')+'</button>';
        h+='<div class="compra-item-foto" data-foto="'+(x.foto?'1':'')+'" title="'+(x.foto?'Mantén pulsado para editar la foto':'Añadir foto')+'" style="position:relative;width:'+(movil?44:46)+'px;height:'+(movil?44:46)+'px;flex-shrink:0;border-radius:13px;cursor:pointer;display:flex;align-items:center;justify-content:center;background:rgba(45,212,191,.1);border:1px solid rgba(45,212,191,.3);color:#2dd4bf;-webkit-touch-callout:none;user-select:none;">'
          +(x.foto?'<img src="'+esc(x.foto)+'" alt="" draggable="false" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:12px;pointer-events:none;">':'<span class="material-symbols-rounded" style="font-size:22px;pointer-events:none;">add_a_photo</span>')
          +'<input type="file" accept="image/*" style="display:none;" onchange="compraFotoItem(\''+x.id+'\',this)">'
          +'<div class="compra-foto-acciones" style="position:absolute;top:-14px;right:-14px;display:flex;gap:6px;z-index:3;opacity:0;pointer-events:none;transition:opacity .18s ease;">'
          +'<label title="Editar foto" style="width:34px;height:34px;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.85);backdrop-filter:blur(6px);border:1px solid rgba(148,163,184,.45);color:#e2e8f0;display:flex;align-items:center;justify-content:center;margin:0;"><span class="material-symbols-rounded" style="font-size:17px;pointer-events:none;">edit</span><input type="file" accept="image/*" style="display:none;" onchange="compraFotoItem(\''+x.id+'\',this)"></label>'
          +(x.foto?'<button onclick="compraQuitarFoto(\''+x.id+'\')" title="Borrar foto" style="width:34px;height:34px;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.85);backdrop-filter:blur(6px);border:1px solid rgba(239,68,68,.5);color:#f87171;display:flex;align-items:center;justify-content:center;padding:0;"><span class="material-symbols-rounded" style="font-size:17px;pointer-events:none;">delete</span></button>':'')
          +'</div></div>';
        h+='<div style="flex:1;min-width:0;"><div style="color:'+(x.comprado?'#475569':'#f1f5f9')+';font-weight:700;font-size:15px;overflow:hidden;'+(movil?'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;line-height:1.25;':'text-overflow:ellipsis;white-space:nowrap;')+(x.comprado?'text-decoration:line-through;':'')+'">'+esc(x.nombre)+'</div>';
        var detalle=movil?((x.cantidad||1)>1?('×'+x.cantidad+(x.precio?' · '+eur(x.precio)+' c/u':'')):(x.precio?'':'sin precio')):(((x.cantidad||1)>1?'×'+x.cantidad+' · ':'')+(x.precio?eur(x.precio)+((x.cantidad||1)>1?' c/u':''):'sin precio')); if(detalle) h+='<div style="color:#94a3b8;font-size:12px;margin-top:2px;">'+detalle+'</div>'; h+='</div>';
        if(sub) h+='<div style="color:#2dd4bf;font-weight:900;font-size:15px;flex-shrink:0;">'+eur(sub)+'</div>';
        h+='<div class="compra-item-acciones" style="position:absolute;top:-12px;right:10px;display:flex;gap:6px;z-index:3;opacity:0;pointer-events:none;transform:translateY(-4px);transition:opacity .18s ease,transform .18s ease;">'; h+='<button onclick="compraEditar(\''+x.id+'\')" title="Editar" style="width:34px;height:34px;backdrop-filter:blur(6px);height:28px;flex-shrink:0;border-radius:9px;cursor:pointer;background:rgba(71,85,105,.15);border:1px solid rgba(71,85,105,.3);color:#94a3b8;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:17px;">edit</span></button>';
        h+='<button onclick="compraBorrar(\''+x.id+'\')" title="Borrar" style="width:34px;height:34px;backdrop-filter:blur(6px);height:28px;flex-shrink:0;border-radius:9px;cursor:pointer;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.3);color:#f87171;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:17px;">delete</span></button>'; h+='</div></div>';
      });
      h+='</div>';
    }
    cont.innerHTML=h; activarLongPressFoto(cont); activarLongPressItem(cont);
  };
  document.addEventListener('DOMContentLoaded',function(){ renderCompra(); });
  var _mq=window.matchMedia('(max-width:640px)'); if(_mq.addEventListener) _mq.addEventListener('change',function(){ renderCompra(); });
  // Re-render al entrar en la seccion (datos pueden venir de la nube)
  var orig=window.showTab;
  if(typeof orig==='function' && !orig._compraHook){
    window.showTab=function(id){ var r=orig.apply(this,arguments); if(id==='agenda-compra') renderCompra(); return r; };
    window.showTab._compraHook=true;
  }
})();
