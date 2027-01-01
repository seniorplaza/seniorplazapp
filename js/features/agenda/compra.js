// Compra (Agenda): lista de cosas por comprar. Datos en agendaData.compra,
// dentro del snapshot como tareas/habitos (sincroniza con Supabase igual).
(function(){
  var tab='pendiente';
  var fotoPendiente='';
  var superSel=null;
  var seccionSel=null;
  function esMovil(){ return !!((window.Capacitor&&window.Capacitor.isNativePlatform&&window.Capacitor.isNativePlatform())||window.matchMedia('(max-width:640px)').matches); }
  function supers(){ if(!window.agendaData||!Array.isArray(window.agendaData.compraSupermercados)) return []; return window.agendaData.compraSupermercados; }
  function superDe(x){ return x.superId||'general'; }
  function nombreSuper(id){ if(id==='general') return 'General'; var sp=supers().find(function(y){return y.id===id;}); return sp?sp.nombre:'General'; }
  // Al navegar dentro de Compra (entrar en super/seccion o volver), arriba
  // del todo: si no, se hereda el scroll de la vista anterior (p. ej. el
  // pasillo de abajo que se toco) y el titulo queda tapado bajo la cabecera.
  var _genArriba=0;
  function irArriba(){
    var gen=++_genArriba;
    function arriba(){
      if(gen!==_genArriba) return;
      try{ window.scrollTo({top:0,left:0,behavior:'instant'}); }catch(e){ window.scrollTo(0,0); }
      if(document.documentElement) document.documentElement.scrollTop=0;
      if(document.body) document.body.scrollTop=0;
      var main=document.querySelector('main'); if(main) main.scrollTop=0;
    }
    arriba();
    requestAnimationFrame(function(){ arriba(); requestAnimationFrame(arriba); });
    [60,150].forEach(function(ms){ setTimeout(arriba,ms); });
  }
  ['touchstart','wheel','keydown'].forEach(function(ev){
    window.addEventListener(ev,function(){ _genArriba++; },{passive:true,capture:true});
  });
  window.compraAbrirSuper=function(id){ superSel=id; seccionSel=null; tab='pendiente'; renderCompra(); irArriba(); };
  window.compraVolverSupers=function(){ superSel=null; seccionSel=null; renderCompra(); irArriba(); };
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
    var preciosSuper=precios()[id]||{};
    if(!precios()['general']) precios()['general']={};
    Object.keys(preciosSuper).forEach(function(k){ if(!precios()['general'][k]) precios()['general'][k]=preciosSuper[k]; });
    delete precios()[id];
    window.agendaData.compraSupermercados=supers().filter(function(y){return y.id!==id;});
    if(superSel===id) superSel=null;
    cerrarModal(); guardar(); renderCompra();
  };
  function procesarFoto(file,cb){
    if(!file){cb('');return;}
    var leer=(typeof window._leerImagenComprimida==='function')?window._leerImagenComprimida(file,600,0.6):Promise.resolve(null);
    // Solo dataURL comprimida: viaja en la copia al bucket privado
    // (sbasset) y vuelve igual en web/APK. La URL de Cloudinary que
    // sobrescribia despues llegaba rota a la web en algunos logos.
    leer.then(function(src){ if(src) cb(src); });
  }
  window.compraFotoNueva=function(input){ var f=input.files&&input.files[0]; input.value=''; if(!f)return; procesarFoto(f,function(src){ fotoPendiente=src; var img=document.getElementById('compra-foto-preview'),ic=document.getElementById('compra-foto-icono'); if(img){img.src=src;img.style.display='block';} if(ic)ic.style.display='none'; }); };
  window.compraQuitarFotoNueva=function(){ fotoPendiente=''; var img=document.getElementById('compra-foto-preview'),ic=document.getElementById('compra-foto-icono'); if(img){img.src='';img.style.display='none';} if(ic)ic.style.display=''; };
  window.compraFotoItem=function(id,input){ var f=input.files&&input.files[0]; input.value=''; if(!f)return; var it=datos().find(function(x){return x.id===id;}); if(!it)return; procesarFoto(f,function(src){ it.foto=src; guardar(); renderCompra(); }); };
  window.compraQuitarFoto=function(id){ var it=datos().find(function(x){return x.id===id;}); if(!it)return; it.foto=''; guardar(); renderCompra(); };
  function datos(){ if(!window.agendaData) window.agendaData={habitos:[],tareasRecurrentes:[],tareas:[]}; if(!Array.isArray(window.agendaData.compra)) window.agendaData.compra=[]; return window.agendaData.compra; }
  function guardar(){ if(typeof window.guardarAgendaData==='function') window.guardarAgendaData(); else if(typeof guardarDatos==='function') guardarDatos(); }
  function esc(s){ return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function eur(n){ return n.toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:2})+' €'; }
  // ── Precios aprendidos por supermercado ────────────────────────────────
  // agendaData.compraPrecios[superId][nombreNormalizado] =
  //   {nombre, precio, actualizado}. Viaja en el snapshot (Supabase) igual
  // que compra/compraSupermercados. Solo se propone el precio del súper
  // en el que está David, nunca el de otro.
  // Fuente web: comprobado 2026-12-13 que Open Prices responde con CORS,
  // pero no filtra por producto/supermercado de forma fiable y apenas hay
  // datos de La Lupa/Aldi/Día/Mercadona/E.Leclerc/Lidl; no se finge un
  // precio web. Si aparece una fuente viable, registrarla aquí por súper
  // (nombre normalizado -> función async (consulta)=>[{nombre,precio}]).
  var FUENTES_PRECIO_WEB={'la lupa':null,'aldi':null,'dia':null,'mercadona':null,'e leclerc':null,'e.leclerc':null,'lidl':null};

  // Cadenas conocidas de España: [nombre, slug de catálogo o null].
  // Catálogos completos con precios reales de internet (dic 2026:
  // Mercadona de su tienda online; resto vía QuéFalta), en
  // data/catalogo-<slug>.json y cargados perezosamente solo al buscar
  // en esa cadena. Sin slug = aún sin catálogo online fiable: pasillos
  // genéricos + precios aprendidos/aprox., nunca inventados.
  var CADENAS=[['Mercadona','mercadona'],['Lidl','lidl'],['Aldi','aldi'],['Día','dia'],['E. Leclerc',null],['La Lupa',null],['Carrefour','carrefour'],['Alcampo','alcampo'],['Eroski','eroski'],['Consum','consum'],['Alimerka',null],['Gadis','gadis'],['AhorraMás','ahorramas'],['Froiz','froiz'],['BM','bm'],['Caprabo','caprabo'],['Bon Preu','bonpreu'],['Condis','condis'],['HiperDino','hiperdino'],['El Jamón','eljamon'],['PlusFresc','plusfresc'],['Sorli','sorli'],['Covirán',null],['Ametller Origen','ametller'],['bonÀrea','bonarea'],['Hiperber','hiperber']];
  function slugCatalogo(){
    if(!superSel||superSel==='general') return null;
    var n=normNombre(nombreSuper(superSel));
    for(var i=0;i<CADENAS.length;i++){ if(normNombre(CADENAS[i][0])===n) return CADENAS[i][1]; }
    return null;
  }
  var _catalogos={};
  function cargarCatalogo(){
    var slug=slugCatalogo(); if(!slug) return Promise.resolve([]);
    if(!_catalogos[slug]){
      _catalogos[slug]=fetch('data/catalogo-'+slug+'.json?v=20261213-catalogos2')
        .then(function(r){ return r.ok?r.json():[]; })
        .then(function(d){ return (d||[]).map(function(x){ return {nombre:x[0],precio:x[1],cat:x[2]||'',_n:normNombre(x[0])}; }); })
        .catch(function(){ return []; });
    }
    return _catalogos[slug];
  }
  // Marcas propias por supermercado (nombre normalizado -> marcas) y marcas
  // de otros supermercados: en la lista de un súper no se sugieren productos
  // de marca de otro (ej. Carrefour en Mercadona) y los de marca propia van
  // primero. Las marcas de fabricante (Danone, Gervais...) se venden en
  // cualquier súper y se quedan, detrás de la marca propia.
  var MARCAS_PROPIAS={
    'mercadona':['hacendado','mercadona','deliplus','bosque verde','compy'],
    'lidl':['lidl','milbona','chef select','deluxe','vemondo','freeway','pilos','freshona','sondey','fin carre','crownfield','combino','italiamo','snack day','barissimo','alesto','favorina','dentalux','cien','esmera','w5','formil'],
    'aldi':['aldi','milsani','milfina','gutbio','gourmet','specially selected','friendly farms','millville'],
    'dia':['dia','delicious','bonte','vivess','baby smile'],
    'e leclerc':['leclerc','e leclerc','eleclerc','marque repere','nos regions','eco +','ecoplus'],
    'leclerc':['leclerc','e leclerc','eleclerc','marque repere','nos regions','eco +','ecoplus'],
    'la lupa':['la lupa']
  };
  var MARCAS_OTROS_SUPER=['carrefour','coviran','auchan','alcampo','eroski','consum','alimerka','unide','spar','froiz','gadis','bonpreu','esclat','caprabo','ahorramas','hipercor','el corte ingles','makro','kirkland','costco','tottus','walmart','tesco','sainsbury','asda','morrisons','intermarche','casino','monoprix','super u','systeme u','biocoop','naturalia','migros','coop','denner','spar express','viveco','gama','masymas','supercor','sanchez romero','la sirena','bonarea','condis','plusfresc','sorli','hiperber','el jamon','ametller origen','bm supermercados','supermercados bm','coviran','dia','hacendado','mercadona','milbona','lidl','aldi','leclerc','marque repere','milsani'];
  function marcaDeSuper(superNorm,marcaNorm){
    var propias=MARCAS_PROPIAS[superNorm]||[];
    return propias.some(function(m){ return marcaNorm===m || marcaNorm.indexOf(m+' ')>-1 || (' '+marcaNorm+' ').indexOf(' '+m+' ')>-1; });
  }
  function marcaOtroSuper(marcaNorm){
    return MARCAS_OTROS_SUPER.some(function(m){ return marcaNorm===m || (' '+marcaNorm+' ').indexOf(' '+m+' ')>-1; });
  }
  function normNombre(s){ return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim(); }
  function precios(){
    datos();
    if(!window.agendaData.compraPrecios || typeof window.agendaData.compraPrecios!=='object' || Array.isArray(window.agendaData.compraPrecios)){
      window.agendaData.compraPrecios={};
      // Semilla única: último precio de lo ya comprado en cada súper.
      datos().filter(function(x){return x.comprado && x.precio>0;})
        .sort(function(a,b){return (a.compradoEn||a.creado||0)-(b.compradoEn||b.creado||0);})
        .forEach(function(x){ aprenderPrecio(x.nombre,x.precio,superDe(x),x.compradoEn||x.creado); });
    }
    return window.agendaData.compraPrecios;
  }
  function aprenderPrecio(nombre,precio,superId,cuando){
    precio=parseFloat(precio)||0; var clave=normNombre(nombre);
    if(!clave || precio<=0) return;
    var todos=precios(), sid=superId||superSel||'general';
    if(!todos[sid]) todos[sid]={};
    todos[sid][clave]={nombre:String(nombre).trim(),precio:precio,actualizado:cuando||Date.now()};
  }
  function precioAprendido(nombre,superId){
    var porSuper=precios()[superId||superSel||'general']||{};
    var r=porSuper[normNombre(nombre)];
    return r && r.precio>0 ? r.precio : 0;
  }

  // ── Precios aproximados de partida (buscados en internet, NO inventados) ──
  // Precio del formato habitual indicado, por supermercado. Fuente principal:
  // Faltao (precios web de cada cadena, 13/12/2026) y QuéFalta (9-12/12/2026);
  // excepciones marcadas en cada entrada. Se etiquetan «aprox.» en la UI y
  // el precio aprendido de una compra real siempre manda sobre ellos.
  // E.Leclerc y La Lupa apenas publican precios online comparables: donde no
  // se encontró precio real, se deja sin precio antes que inventarlo.
  var PRECIOS_APROX=[
    {nombre:'Pan Bimbo familiar',claves:['pan bimbo','bimbo'],formato:'familiar ~700 g, precio habitual de referencia en España',fuente:'QuéFalta, dic 2026',precios:{'mercadona':2.35,'lidl':2.35,'aldi':2.35,'dia':2.35,'e leclerc':2.35,'leclerc':2.35,'la lupa':2.35}},
    {nombre:'Pan de molde familiar',claves:['pan de molde','pan molde'],formato:'820 g',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.15,'lidl':1.09,'aldi':1.09,'dia':1.15}},
    {nombre:'Leche semidesnatada',claves:['leche semidesnatada'],formato:'1 L',fuente:'Faltao 13/12/2026',precios:{'mercadona':0.83,'lidl':0.83,'aldi':0.83,'dia':0.83}},
    {nombre:'Leche entera',claves:['leche entera','leche'],formato:'1 L',fuente:'QuéFalta 12/12/2026',precios:{'mercadona':0.96,'lidl':1.15,'aldi':0.96,'dia':0.96}},
    {nombre:'Huevos (docena)',claves:['huevos','huevo'],formato:'docena M',fuente:'QuéFalta/Faltao 12-13/12/2026',precios:{'mercadona':2.85,'lidl':2.62,'dia':2.85}},
    {nombre:'Mantequilla',claves:['mantequilla'],formato:'250 g',fuente:'Faltao 13/12/2026',precios:{'mercadona':2.05,'lidl':1.99,'dia':2.05}},
    {nombre:'Yogur griego fresa',claves:['yogur griego fresa','yogurt griego fresa','yogur griego con fresa'],formato:'pack',fuente:'losmejoresproductos.es, dic 2026',precios:{'mercadona':1.70}},
    {nombre:'Yogur griego natural',claves:['yogur griego','yogurt griego'],formato:'pack 6 / bote',fuente:'Mercadona sep-dic 2026; Lidl nov 2026',precios:{'mercadona':1.45,'lidl':1.79,'dia':0.97}},
    {nombre:'Yogur natural',claves:['yogur natural','yogurt natural'],formato:'pack 6-8 x 125 g',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.00,'lidl':1.29,'aldi':1.29,'dia':1.00}},
    {nombre:'Aceite de oliva virgen extra',claves:['aceite de oliva virgen extra','aceite de oliva','aove'],formato:'por litro aprox.',fuente:'Faltao 13/12/2026; La Lupa FACUA oct 2026',precios:{'mercadona':4.00,'lidl':3.67,'aldi':3.66,'dia':4.10,'la lupa':4.35}},
    {nombre:'Arroz redondo',claves:['arroz redondo','arroz'],formato:'1 kg',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.15,'lidl':1.09,'aldi':1.09,'dia':1.15}},
    {nombre:'Macarrones',claves:['macarrones','macarron'],formato:'1 kg',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.20,'lidl':1.15,'aldi':1.15,'dia':1.20}},
    {nombre:'Espaguetis',claves:['espaguetis','espagueti','spaghetti'],formato:'1 kg',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.20,'lidl':1.15,'aldi':1.15,'dia':1.20}},
    {nombre:'Lentejas',claves:['lentejas','lenteja'],formato:'1 kg',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.75,'lidl':1.45,'aldi':1.45,'dia':1.75}},
    {nombre:'Garbanzos cocidos',claves:['garbanzos'],formato:'bote ~400 g',fuente:'Faltao 13/12/2026',precios:{'mercadona':0.80,'aldi':0.75,'dia':0.80}},
    {nombre:'Atún en aceite de oliva',claves:['atun'],formato:'pack/bote grande',fuente:'Faltao 13/12/2026',precios:{'mercadona':7.70,'lidl':7.35,'dia':4.90}},
    {nombre:'Tomate frito',claves:['tomate frito'],formato:'pack 3',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.35,'lidl':1.19,'aldi':1.29,'dia':1.32}},
    {nombre:'Azúcar blanco',claves:['azucar'],formato:'1 kg',fuente:'Faltao 13/12/2026',precios:{'mercadona':0.85,'lidl':0.83,'dia':0.90}},
    {nombre:'Harina de trigo',claves:['harina'],formato:'1 kg',fuente:'Faltao 13/12/2026',precios:{'lidl':0.69,'dia':0.72}},
    {nombre:'Café molido',claves:['cafe molido','cafe'],formato:'500 g (Aldi 250 g)',fuente:'Faltao 13/12/2026',precios:{'mercadona':4.40,'lidl':4.29,'aldi':3.00,'dia':4.49}},
    {nombre:'Galletas María',claves:['galletas maria','galleta maria'],formato:'800 g',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.35,'lidl':1.29,'aldi':1.29,'dia':1.35}},
    {nombre:'Pechuga de pollo',claves:['pechuga de pollo','pechugas de pollo','pollo'],formato:'por kg aprox.',fuente:'Faltao 13/12/2026',precios:{'mercadona':6.20,'lidl':7.58,'dia':6.09}},
    {nombre:'Carne picada de ternera',claves:['carne picada'],formato:'bandeja',fuente:'Faltao 13/12/2026',precios:{'mercadona':10.80,'lidl':5.29,'dia':9.99}},
    {nombre:'Jamón cocido',claves:['jamon cocido','jamon york'],formato:'2 x 225 g',fuente:'Faltao 13/12/2026',precios:{'mercadona':3.35,'lidl':3.29,'aldi':3.29,'dia':3.79}},
    {nombre:'Filetes de merluza',claves:['merluza'],formato:'bolsa congelada',fuente:'Faltao 13/12/2026',precios:{'mercadona':5.15,'lidl':7.39,'aldi':7.59,'dia':5.60}},
    {nombre:'Plátano de Canarias',claves:['platano','platanos','banana'],formato:'por kg aprox.',fuente:'Faltao 13/12/2026',precios:{'mercadona':2.95,'lidl':2.79,'dia':2.95}},
    {nombre:'Manzana',claves:['manzana','manzanas'],formato:'por kg aprox.',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.80,'lidl':1.65,'aldi':1.33,'dia':1.49}},
    {nombre:'Naranja',claves:['naranja','naranjas'],formato:'por kg aprox.',fuente:'Faltao 13/12/2026',precios:{'mercadona':0.95,'lidl':1.39,'aldi':1.05,'dia':1.12}},
    {nombre:'Tomate',claves:['tomate','tomates'],formato:'por kg aprox.',fuente:'Faltao 13/12/2026',precios:{'mercadona':2.00,'lidl':1.39,'aldi':1.59,'dia':2.49}},
    {nombre:'Zanahoria',claves:['zanahoria','zanahorias'],formato:'1 kg',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.20,'lidl':1.15,'dia':1.19}},
    {nombre:'Patatas',claves:['patatas','patata'],formato:'saco 3-5 kg',fuente:'Faltao 13/12/2026',precios:{'mercadona':4.30,'lidl':4.89,'aldi':4.39,'dia':4.49}},
    {nombre:'Lechuga',claves:['lechuga'],formato:'pieza',fuente:'Faltao 13/12/2026',precios:{'mercadona':0.90,'lidl':0.75,'aldi':1.25,'dia':1.09}},
    {nombre:'Agua mineral',claves:['agua mineral','agua'],formato:'garrafa/pack',fuente:'Faltao 13/12/2026',precios:{'mercadona':0.95,'lidl':0.34,'dia':0.99}},
    {nombre:'Papel higiénico',claves:['papel higienico'],formato:'12 rollos (Lidl 16)',fuente:'Faltao 13/12/2026',precios:{'mercadona':2.45,'lidl':3.99,'dia':2.40}},
    {nombre:'Detergente líquido',claves:['detergente'],formato:'botella grande',fuente:'Faltao 13/12/2026',precios:{'mercadona':3.50,'aldi':2.89,'dia':5.45}},
    {nombre:'Lavavajillas a mano',claves:['lavavajillas'],formato:'1,3 L',fuente:'Faltao 13/12/2026',precios:{'mercadona':1.15,'lidl':0.99,'aldi':0.99,'dia':1.15}},
    {nombre:'Queso curado',claves:['queso curado'],formato:'cuña ~250-300 g',fuente:'Faltao/FindIt 13/12/2026',precios:{'aldi':2.85,'dia':2.85}}
  ];
  function precioAprox(nombre,marca){
    if(!superSel||superSel==='general') return null;
    var superNorm=normNombre(nombreSuper(superSel));
    var texto=normNombre((nombre||'')+' '+(marca||''));
    var mejor=null;
    PRECIOS_APROX.forEach(function(e){
      var precio=e.precios[superNorm];
      if(!precio) return;
      e.claves.forEach(function(clave){
        if(texto.indexOf(clave)>-1 && (!mejor || clave.length>mejor._clave.length))
          mejor={precio:precio,formato:e.formato,fuente:e.fuente,nombre:e.nombre,_clave:clave};
      });
    });
    return mejor;
  }
  function fmtPrecio(n){ return String(Math.round(n*100)/100).replace('.',','); }
  // Sugerencias del buscador: 1) aprendidos en este súper, 2) catálogo de
  // Nutrición (con su precio aprendido en este súper si ya se compró).
  var _sugTimer=null,_sugSeq=0;
  function cajaSugerencias(){
    var form=document.getElementById('compra-form'), nombre=document.getElementById('compra-nombre');
    if(!form||!nombre) return null;
    var caja=document.getElementById('compra-sugerencias');
    if(!caja){
      caja=document.createElement('div'); caja.id='compra-sugerencias';
      caja.style.cssText='grid-column:1/-1;width:100%;box-sizing:border-box;display:none;flex-direction:column;gap:6px;';
      nombre.insertAdjacentElement('afterend',caja);
    }
    return caja;
  }
  function pintarSugerencias(lista){
    var caja=cajaSugerencias(); if(!caja) return;
    if(!lista.length){ caja.style.display='none'; caja.innerHTML=''; return; }
    caja.innerHTML=lista.map(function(s,i){
      return '<button type="button" data-sug="'+i+'" style="display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;text-align:left;padding:11px 14px;border-radius:13px;cursor:pointer;background:rgba(45,212,191,.07);border:1px solid rgba(45,212,191,.28);color:#f1f5f9;">'
        +'<span style="flex:1;min-width:0;"><span style="display:block;font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">'+esc(s.nombre)+'</span>'
        +(s.detalle?'<span style="display:block;color:#94a3b8;font-size:11px;margin-top:1px;">'+esc(s.detalle)+'</span>':'')+'</span>'
        +(s.precio?'<span style="color:#2dd4bf;font-weight:900;font-size:14px;flex-shrink:0;">'+(s.aprox?'~':'')+eur(s.precio)+'</span>':'')
        +'</button>';
    }).join('');
    caja.style.display='flex';
    caja.querySelectorAll('[data-sug]').forEach(function(btn){
      btn.addEventListener('click',function(){
        var s=lista[parseInt(btn.dataset.sug,10)]; if(!s) return;
        var nombre=document.getElementById('compra-nombre'), precio=document.getElementById('compra-precio');
        nombre.value=s.nombre;
        // Al seleccionar, el precio se rellena solo en el campo Precio
        // (aprendido > aprox. de internet); queda editable después.
        var pSel=s.precio||precioAprendido(s.nombre), apxSel=null;
        if(!pSel){ apxSel=precioAprox(s.nombre,''); if(apxSel) pSel=apxSel.precio; }
        if(pSel){ precio.value=fmtPrecio(pSel); precio.dataset.auto=(s.aprox||apxSel)?'aprox':'1'; }
        else { precio.value=''; delete precio.dataset.auto; }
        caja.style.display='none'; caja.innerHTML='';
        precio.focus(); precio.select();
      });
    });
  }
  function buscarSugerencias(){
    var nombre=document.getElementById('compra-nombre'), precio=document.getElementById('compra-precio');
    if(!nombre||!superSel) return;
    var q=nombre.value.trim(), qn=normNombre(q), seq=++_sugSeq;
    // Precio exacto aprendido en este súper: rellenar sin pisar lo tecleado.
    var exacto=precioAprendido(q);
    if(exacto && precio && (!precio.value.trim() || precio.dataset.auto)){ precio.value=fmtPrecio(exacto); precio.dataset.auto='1'; }
    else if(!exacto && precio && (!precio.value.trim() || precio.dataset.auto)){
      var apx=precioAprox(q,'');
      if(apx){ precio.value=fmtPrecio(apx.precio); precio.dataset.auto='aprox'; }
    }
    if(qn.length<2){ pintarSugerencias([]); return; }
    var porSuper=precios()[superSel]||{}, vistos={}, lista=[];
    Object.keys(porSuper).forEach(function(clave){
      var r=porSuper[clave];
      if(clave.indexOf(qn)>-1 && r.precio>0){ vistos[clave]=1; lista.push({nombre:r.nombre,precio:r.precio,detalle:'Último precio en '+nombreSuper(superSel),_orden:clave.indexOf(qn)===0?0:1,_act:r.actualizado||0}); }
    });
    lista.sort(function(a,b){ return a._orden-b._orden || b._act-a._act; });
    lista=lista.slice(0,6);
    // Sugerencias de la tabla base aprox. (si no hay precio aprendido de eso)
    var superNorm0=normNombre(nombreSuper(superSel));
    PRECIOS_APROX.forEach(function(e){
      var precio=e.precios[superNorm0]; if(!precio) return;
      var coincide=e.claves.some(function(c){ return c.indexOf(qn)>-1 || qn.indexOf(c)>-1; });
      var clave=normNombre(e.nombre);
      if(coincide && !vistos[clave]){ vistos[clave]=1;
        lista.push({nombre:e.nombre,precio:precio,aprox:true,detalle:'Precio aprox. en '+nombreSuper(superSel)+' · '+e.formato+' · '+e.fuente}); }
    });
    pintarSugerencias(lista);
    var fuenteWeb=FUENTES_PRECIO_WEB[normNombre(nombreSuper(superSel))];
    var promesas=[];
    if(typeof window._buscarAlimentosLocal==='function') promesas.push(window._buscarAlimentosLocal(q,60).catch(function(){return [];}));
    if(typeof fuenteWeb==='function') promesas.push(fuenteWeb(q).catch(function(){return [];}));
    promesas.push(cargarCatalogo().catch(function(){return [];}));
    if(!promesas.length) return;
    Promise.all(promesas).then(function(partes){
      if(seq!==_sugSeq || !superSel) return;
      var extra=[], superNorm=normNombre(nombreSuper(superSel)), esGeneral=(superSel==='general');
      (partes[0]||[]).forEach(function(a){
        var nom=(a.n||'').trim(), clave=normNombre(nom), marcaNorm=normNombre(a.m||'');
        // Dedup por nombre+marca: «Yogur griego fresa» Hacendado y Carrefour
        // son productos distintos; deduplicar solo por nombre escondía el
        // de marca propia tras el de otro súper.
        var claveMarca=clave+'|'+marcaNorm;
        if(!nom||vistos[clave]&&!marcaNorm||vistos[claveMarca]) return;
        var propia=!esGeneral && marcaDeSuper(superNorm,marcaNorm);
        if(!esGeneral && !propia && marcaNorm && marcaOtroSuper(marcaNorm)) return;
        vistos[claveMarca]=1;
        var aprendido=precioAprendido(nom), apx2=aprendido?null:precioAprox(nom,a.m);
        extra.push({nombre:nom,precio:aprendido||(apx2?apx2.precio:0),aprox:!!apx2,detalle:[a.m,a.k?Math.round(a.k)+' kcal':'',apx2?'precio aprox. en '+nombreSuper(superSel)+' · '+apx2.fuente:''].filter(Boolean).join(' · '),
          _grupo:propia?0:1,_orden:clave.indexOf(qn)===0?0:1,_len:nom.length});
      });
      extra.sort(function(a,b){ return a._grupo-b._grupo || a._orden-b._orden || a._len-b._len; });
      var web=(typeof fuenteWeb==='function'?(partes[1]||[]):[]).filter(function(s){return s&&s.nombre&&s.precio>0&&!vistos[normNombre(s.nombre)];})
        .map(function(s){ return {nombre:s.nombre,precio:s.precio,detalle:'Precio web · '+nombreSuper(superSel)}; });
      // Catálogo completo de la cadena (alimentación, hogar, higiene,
      // bazar...): precio real de internet dic 2026, etiquetado aprox.
      var catalogo=partes[partes.length-1]||[], deCatalogo=[];
      catalogo.forEach(function(x){
        if(x._n.indexOf(qn)>-1 && x.precio>0 && !vistos[x._n]){
          deCatalogo.push({nombre:x.nombre,precio:x.precio,aprox:true,
            detalle:(x.cat?x.cat+' · ':'')+'precio aprox. en '+nombreSuper(superSel)+' · catálogo dic 2026',
            _orden:x._n.indexOf(qn)===0?0:1,_len:x.nombre.length});
        }
      });
      deCatalogo.sort(function(a,b){ return a._orden-b._orden || a._len-b._len; });
      deCatalogo=deCatalogo.slice(0,8);
      deCatalogo.forEach(function(x){ vistos[normNombre(x.nombre)]=1; });
      extra=extra.filter(function(x){ return !vistos[normNombre(x.nombre)]; });
      pintarSugerencias(lista.concat(deCatalogo,web,extra.slice(0,Math.max(0,10-lista.length-deCatalogo.length-web.length))));
    });
  }
  function activarBuscador(){
    var nombre=document.getElementById('compra-nombre'), precio=document.getElementById('compra-precio');
    if(!nombre||nombre._compraBuscador) return;
    nombre._compraBuscador=true;
    nombre.setAttribute('autocomplete','off');
    nombre.addEventListener('input',function(){ clearTimeout(_sugTimer); _sugTimer=setTimeout(buscarSugerencias,250); });
    if(precio) precio.addEventListener('input',function(){ delete precio.dataset.auto; });
  }


  // ── Secciones/pasillos por cadena ─────────────────────────────────────
  // Cada supermercado se recorre a su manera: Mercadona tipo Tienda 9,
  // Lidl/Aldi descuento con bazar y semana temática, Día proximidad,
  // E.Leclerc hipermercado y La Lupa clásica. El producto se clasifica por
  // su nombre (claves) y David puede corregirlo en Editar (seccionManual).
  function sec(id,nombre,icono,color,claves){ return {id:id,nombre:nombre,icono:icono,color:color,claves:claves}; }
  var CL={
    fruta:['fruta','manzana','platano','banana','naranja','limon','pera','uva','fresa','fresas','melon','sandia','kiwi','mango','aguacate','tomate','lechuga','zanahoria','patata','cebolla','ajo','pimiento','calabacin','pepino','verdura','ensalada','brocoli','coliflor','espinacas','champinon','setas','berenjena','puerro','apio'],
    panaderia:['pan','bimbo','barra','croissant','magdalena','bolleria','tostada','panecillo','empanada','napolitana','ensaimada'],
    dulces:['chocolate','galleta','galletas','caramelo','chucheria','dulce','turron','bombon','azucar','miel','mermelada','nocilla','nutella','cacao','churros','helado de chocolate'],
    refrigerados:['yogur griego','leche semidesnatada','leche entera','leche','yogur','yogurt','queso','mantequilla','huevo','huevos','nata','kefir','flan','natillas','margarina','cuajada','requeson','noquis','gnocchi','pasta fresca','ravioli','tortellini','fideos frescos','masa de pizza','hojaldre','empanadillas frescas','salmon ahumado','anchoas','surimi','palitos de cangrejo','tofu','seitan','hummus','guacamole','ensaladilla','tortilla de patatas','gazpacho','salmorejo'],
    carne:['pollo','ternera','cerdo','carne','filete','filetes','hamburguesa','salchicha','chorizo','jamon','lomo','pavo','conejo','cordero','bacon','panceta','morcilla','salchichon','fuet','charcuteria','embutido'],
    pescado:['merluza','salmon','atun fresco','pescado','gamba','langostino','mejillon','calamar','pulpo','bacalao','dorada','lubina','sardina','boqueron','marisco'],
    despensa:['arroz','pasta','macarron','macarrones','espagueti','espaguetis','lenteja','lentejas','garbanzo','garbanzos','alubia','harina','aceite','vinagre','sal ','especias','conserva','atun','tomate frito','caldo','sopa','cereal','cereales','avena','cafe','te ','infusion','legumbre'],
    bebidas:['agua','refresco','cocacola','coca cola','zumo','cerveza','vino','bebida','cola','fanta','sprite','tonica','sidra','cava','batido','horchata'],
    congelados:['congelado','congelada','congelados','pizza','helado','croqueta','croquetas','empanadilla','verdura congelada','patatas fritas congeladas','nuggets'],
    limpieza:['detergente','lavavajillas','lejia','limpieza','papel higienico','servilleta','bolsa de basura','suavizante','fregasuelos','estropajo','bayeta','champu','gel de bano','jabon','dentifrico','pasta de dientes','desodorante','higiene','perfumeria','colonia','crema','fregona','escoba','recogedor','cubo','mopa','plumero','ambientador','insecticida','papel de cocina','aluminio','film transparente','bolsas de basura','guantes','esponja','limpiacristales','desinfectante','quitamanchas','abrillantador','pastillas lavavajillas','antical','desatascador','panal','panales','toallitas','algodon','tiritas','compresas','tampones','maquinilla','afeitar','cuchillas','enjuague','hilo dental','cepillo'],
    preparadas:['comida preparada','plato preparado','listo para comer','ensaladilla','tortilla','gazpacho','salmorejo','hummus','guacamole','sushi','poke','burrito','wrap'],
    bazar:['sarten','olla','cacerola','toalla','sabana','ropa','camiseta','pantalon','zapatilla','juguete','libro','cuaderno','pila','pilas','lampara','herramienta','planta','maceta','deporte','bici','electrodomestico','cuchillo','plato','vaso','taza']
  };
  var SECCIONES_CADENA={
    'mercadona':[sec('fruta','Fruta y verdura','nutrition','#22c55e',CL.fruta),sec('refrigerados','Refrigerados','kitchen','#38bdf8',CL.refrigerados),sec('bandejas','Bandejas: carne y pescado','set_meal','#f87171',CL.carne.concat(CL.pescado)),sec('panaderia','Panadería','bakery_dining','#fbbf24',CL.panaderia),sec('dulces','Dulces','cake','#f472b6',CL.dulces),sec('ambiente','Ambiente: despensa','inventory_2','#a78bfa',CL.despensa),sec('bebidas','Bebidas','local_drink','#60a5fa',CL.bebidas),sec('limpieza','Limpieza e higiene','cleaning_services','#2dd4bf',CL.limpieza),sec('preparadas','Comidas preparadas','takeout_dining','#fb923c',CL.preparadas),sec('congelados','Congelados','ac_unit','#7dd3fc',CL.congelados)],
    'lidl':[sec('fruta','Fruta y verdura','nutrition','#22c55e',CL.fruta),sec('panaderia','Panadería','bakery_dining','#fbbf24',CL.panaderia),sec('refrigerados','Refrigerados','kitchen','#38bdf8',CL.refrigerados),sec('carne','Carne y pescado','set_meal','#f87171',CL.carne.concat(CL.pescado)),sec('despensa','Despensa','inventory_2','#a78bfa',CL.despensa),sec('dulces','Dulces','cake','#f472b6',CL.dulces),sec('bebidas','Bebidas','local_drink','#60a5fa',CL.bebidas),sec('congelados','Congelados','ac_unit','#7dd3fc',CL.congelados),sec('bazar','Bazar','chair','#facc15',CL.bazar),sec('tematica','Semana temática','public','#fb923c',[]),sec('limpieza','Limpieza e higiene','cleaning_services','#2dd4bf',CL.limpieza)],
    'aldi':[sec('fruta','Fruta y verdura','nutrition','#22c55e',CL.fruta),sec('panaderia','Panadería','bakery_dining','#fbbf24',CL.panaderia),sec('refrigerados','Refrigerados','kitchen','#38bdf8',CL.refrigerados),sec('carne','Carne y pescado','set_meal','#f87171',CL.carne.concat(CL.pescado)),sec('despensa','Despensa','inventory_2','#a78bfa',CL.despensa),sec('dulces','Dulces','cake','#f472b6',CL.dulces),sec('bebidas','Bebidas','local_drink','#60a5fa',CL.bebidas),sec('congelados','Congelados','ac_unit','#7dd3fc',CL.congelados),sec('bazar','Bazar','chair','#facc15',CL.bazar),sec('tematica','Semana temática','public','#fb923c',[]),sec('limpieza','Limpieza e higiene','cleaning_services','#2dd4bf',CL.limpieza)],
    'dia':[sec('frescos','Frescos','nutrition','#22c55e',CL.fruta.concat(CL.carne,CL.pescado)),sec('panaderia','Panadería','bakery_dining','#fbbf24',CL.panaderia),sec('refrigerados','Refrigerados','kitchen','#38bdf8',CL.refrigerados),sec('despensa','Despensa y bebidas','inventory_2','#a78bfa',CL.despensa.concat(CL.bebidas,CL.dulces)),sec('congelados','Congelados','ac_unit','#7dd3fc',CL.congelados),sec('hogar','Hogar e higiene','cleaning_services','#2dd4bf',CL.limpieza)],
    'e leclerc':[sec('fruta','Fruta y verdura','nutrition','#22c55e',CL.fruta),sec('panaderia','Panadería','bakery_dining','#fbbf24',CL.panaderia),sec('carniceria','Carnicería','set_meal','#f87171',CL.carne),sec('pescaderia','Pescadería','set_meal','#38bdf8',CL.pescado),sec('charcuteria','Charcutería y quesos','lunch_dining','#fb923c',['jamon','chorizo','salchichon','fuet','queso','embutido','charcuteria']),sec('refrigerados','Refrigerados y lácteos','kitchen','#60a5fa',CL.refrigerados),sec('despensa','Despensa','inventory_2','#a78bfa',CL.despensa),sec('dulces','Dulces','cake','#f472b6',CL.dulces),sec('bebidas','Bebidas','local_drink','#818cf8',CL.bebidas),sec('congelados','Congelados','ac_unit','#7dd3fc',CL.congelados),sec('limpieza','Limpieza e higiene','cleaning_services','#2dd4bf',CL.limpieza),sec('bazar','Bazar y textil','chair','#facc15',CL.bazar)],
    'la lupa':[sec('fruta','Fruta y verdura','nutrition','#22c55e',CL.fruta),sec('panaderia','Panadería','bakery_dining','#fbbf24',CL.panaderia),sec('carniceria','Carnicería','set_meal','#f87171',CL.carne),sec('pescaderia','Pescadería','set_meal','#38bdf8',CL.pescado),sec('refrigerados','Refrigerados','kitchen','#38bdf8',CL.refrigerados),sec('despensa','Despensa','inventory_2','#a78bfa',CL.despensa),sec('dulces','Dulces','cake','#f472b6',CL.dulces),sec('bebidas','Bebidas','local_drink','#60a5fa',CL.bebidas),sec('congelados','Congelados','ac_unit','#7dd3fc',CL.congelados),sec('limpieza','Limpieza e higiene','cleaning_services','#2dd4bf',CL.limpieza)]
  };
  SECCIONES_CADENA['leclerc']=SECCIONES_CADENA['e leclerc'];
  var SECCIONES_GENERAL=[sec('fruta','Fruta y verdura','nutrition','#22c55e',CL.fruta),sec('panaderia','Panadería','bakery_dining','#fbbf24',CL.panaderia),sec('refrigerados','Refrigerados','kitchen','#38bdf8',CL.refrigerados),sec('carne','Carne y pescado','set_meal','#f87171',CL.carne.concat(CL.pescado)),sec('despensa','Despensa','inventory_2','#a78bfa',CL.despensa),sec('dulces','Dulces','cake','#f472b6',CL.dulces),sec('bebidas','Bebidas','local_drink','#60a5fa',CL.bebidas),sec('congelados','Congelados','ac_unit','#7dd3fc',CL.congelados),sec('limpieza','Limpieza e higiene','cleaning_services','#2dd4bf',CL.limpieza),sec('otros','Otros','shopping_basket','#94a3b8',[])];
  function seccionesDe(superId){
    if(!superId||superId==='general') return SECCIONES_GENERAL;
    return SECCIONES_CADENA[normNombre(nombreSuper(superId))]||SECCIONES_GENERAL;
  }
  function seccionDeItem(x){
    var secs=seccionesDe(superDe(x));
    if(x.seccionManual&&x.seccion){
      var manual=secs.find(function(sc){return sc.id===x.seccion;});
      if(manual) return manual;
    }
    var texto=' '+normNombre(x.nombre)+' ', mejor=null, mejorLen=0;
    secs.forEach(function(sc){
      sc.claves.forEach(function(clave){
        var c=normNombre(clave);
        if(c&&texto.indexOf(c)>-1&&c.length>mejorLen){ mejor=sc; mejorLen=c.length; }
      });
    });
    return mejor||secs.find(function(sc){return sc.id==='otros';})||secs.find(function(sc){return sc.id==='despensa'||sc.id==='ambiente';})||secs[0];
  }
  window.compraBuscarSeccion=function(input){
    var caja=document.getElementById('compra-busca-seccion-resultados'); if(!caja) return;
    var q=normNombre(input.value);
    if(q.length<2){ caja.innerHTML=''; caja.style.display='none'; return; }
    var res=datos().filter(function(x){return superDe(x)===superSel&&normNombre(x.nombre).indexOf(q)>-1;}).sort(function(a,b){return (a.comprado?1:0)-(b.comprado?1:0);}).slice(0,8);
    caja.style.display='flex';
    caja.innerHTML=res.length?res.map(function(x){
      var sc=seccionDeItem(x);
      return '<button type="button" onclick="compraAbrirSeccion(\''+sc.id+'\','+(x.comprado?'\'comprado\'':'\'pendiente\'')+')" style="display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;text-align:left;padding:11px 14px;border-radius:13px;cursor:pointer;background:rgba(45,212,191,.07);border:1px solid rgba(45,212,191,.28);color:#f1f5f9;"><span class="material-symbols-rounded" style="font-size:20px;color:'+sc.color+';">'+sc.icono+'</span><span style="flex:1;min-width:0;font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">'+esc(x.nombre)+'</span><span style="color:'+sc.color+';font-weight:800;font-size:12px;flex-shrink:0;">'+esc(sc.nombre)+(x.comprado?' · ✓ en la cesta':'')+'</span></button>';
    }).join(''):'<div style="color:#94a3b8;font-size:13px;padding:8px 4px;">Nada con ese nombre</div>';
  };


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
    return o;
  }
  function campoModal(id,label,valor,ph,extra){
    return '<label style="display:flex;flex-direction:column;gap:7px;margin:0;padding:0;"><span style="color:#94a3b8;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.07em;">'+label+'</span>'
      +'<input id="'+id+'" type="text" '+(extra||'')+' value="'+esc(valor)+'" placeholder="'+esc(ph)+'" style="background:rgba(45,212,191,.06);border:1px solid rgba(45,212,191,.3);border-radius:13px;padding:13px 15px;color:#f1f5f9;font-size:16px;font-weight:700;outline:none;box-sizing:border-box;width:100%;text-align:left;margin:0;"></label>';
  }

  // Selector oscuro propio de la app (nada del selector nativo blanco de
  // Android): boton + lista desplegable en el flujo del modal, con scroll
  // propio y check en la opcion elegida. El valor vive en un input hidden
  // con el mismo id que tenia el select, asi guardar no cambia.
  function selectorModal(id,label,valor,opciones){
    var actual=opciones.find(function(o){return o.v===valor;})||opciones[0];
    return '<div style="display:flex;flex-direction:column;gap:7px;margin:0;padding:0;">'
      +'<span style="color:#94a3b8;font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.07em;">'+label+'</span>'
      +'<input type="hidden" id="'+id+'" value="'+esc(actual.v)+'">'
      +'<button type="button" onclick="compraSelectorToggle(\''+id+'\')" style="display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;text-align:left;background:rgba(45,212,191,.06);border:1px solid rgba(45,212,191,.3);border-radius:13px;padding:13px 15px;color:#f1f5f9;font-size:15px;font-weight:700;cursor:pointer;margin:0;">'
      +'<span id="'+id+'-texto" style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">'+esc(actual.t)+'</span>'
      +'<span id="'+id+'-chevron" class="material-symbols-rounded" style="font-size:22px;color:#2dd4bf;flex-shrink:0;transition:transform .18s;">expand_more</span></button>'
      +'<div id="'+id+'-lista" style="display:none;flex-direction:column;gap:4px;max-height:248px;overflow-y:auto;background:#0b1220;border:1px solid rgba(45,212,191,.3);border-radius:13px;padding:6px;box-sizing:border-box;scrollbar-width:thin;">'
      +opciones.map(function(o){
        var sel=o.v===actual.v;
        return '<button type="button" data-target="'+id+'" data-value="'+esc(o.v)+'" data-texto="'+esc(o.t)+'" onclick="compraSelectorElegir(this)" style="display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;text-align:left;padding:11px 12px;border-radius:10px;cursor:pointer;border:1px solid '+(sel?'rgba(45,212,191,.55)':'transparent')+';background:'+(sel?'rgba(45,212,191,.14)':'transparent')+';color:'+(sel?'#99f6e4':'#e2e8f0')+';font-size:14px;font-weight:'+(sel?'800':'600')+';margin:0;">'
          +'<span style="flex:1;min-width:0;">'+esc(o.t)+'</span>'
          +(sel?'<span class="material-symbols-rounded" style="font-size:20px;color:#2dd4bf;flex-shrink:0;">check</span>':'')
          +'</button>';
      }).join('')
      +'</div></div>';
  }
  window.compraSelectorToggle=function(id){
    var lista=document.getElementById(id+'-lista'),ch=document.getElementById(id+'-chevron');
    if(!lista) return;
    var abrir=lista.style.display==='none';
    document.querySelectorAll('[id$="-lista"]').forEach(function(l){ if(l!==lista) l.style.display='none'; });
    lista.style.display=abrir?'flex':'none';
    if(ch) ch.style.transform=abrir?'rotate(180deg)':'';
    if(abrir){ var sel=lista.querySelector('button[style*="rgba(45,212,191,.14)"]'); if(sel) lista.scrollTop=Math.max(0,sel.offsetTop-lista.offsetTop-70); }
  };
  window.compraSelectorElegir=function(btn){
    var id=btn.dataset.target,hidden=document.getElementById(id),texto=document.getElementById(id+'-texto'),lista=document.getElementById(id+'-lista'),ch=document.getElementById(id+'-chevron');
    if(hidden) hidden.value=btn.dataset.value;
    if(texto) texto.textContent=btn.dataset.texto;
    if(lista) lista.style.display='none';
    if(ch) ch.style.transform='';
    if(id==='compra-modal-cadena'&&btn.dataset.value){ var n=document.getElementById('compra-modal-nombre'); if(n) n.value=btn.dataset.value; }
  };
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
      +'<button onclick="'+guardarFn+'" style="flex:1;height:46px;border-radius:14px;cursor:pointer;background:rgba(20,120,105,.22);border:1px solid rgba(45,212,191,.65);color:#99f6e4;font-weight:900;font-size:14px;">'+guardarTxt+'</button>';
  }
  function modalSuper(sp){
    modalFoto=sp?sp.foto||'':'';
    abrirModal(sp?'Editar supermercado':'Nuevo supermercado','storefront',
      selectorModal('compra-modal-cadena','Cadena conocida (pasillos y precios preparados)',(sp&&CADENAS.some(function(c){return normNombre(sp.nombre)===normNombre(c[0]);}))?CADENAS.find(function(c){return normNombre(sp.nombre)===normNombre(c[0]);})[0]:'',[{v:'',t:'Otro / nombre libre…'}].concat(CADENAS.map(function(c){return {v:c[0],t:c[0]+(c[1]?' · catálogo con precios':'')};})))
      +campoModal('compra-modal-nombre','Nombre del supermercado',sp?sp.nombre:'','Ej. E. Leclerc')+fotoModalHtml(modalFoto),
      botonesModal(sp?("compraGuardarSuper('"+sp.id+"')"):'compraGuardarSuper()','Guardar'));
    var inp=document.getElementById('compra-modal-nombre');
    inp.addEventListener('keydown',function(e){ if(e.key==='Enter') window.compraGuardarSuper(sp?sp.id:undefined); });
  }
  window.compraGuardarSuper=function(id){
    var nombre=document.getElementById('compra-modal-nombre').value.trim(); if(!nombre){ document.getElementById('compra-modal-nombre').focus(); return; }
    if(id==='general'){ window.agendaData.compraGeneralFoto=modalFoto; }
    else if(id){ var sp=supers().find(function(y){return y.id===id;}); if(!sp)return; sp.nombre=nombre; sp.foto=modalFoto; }
    else { if(!Array.isArray(window.agendaData.compraSupermercados)) window.agendaData.compraSupermercados=[]; window.agendaData.compraSupermercados.push({id:'sup'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),nombre:nombre,foto:modalFoto}); }
    cerrarModal(); guardar(); renderCompra();
  };
  window.compraSetTab=function(t){ tab=t; renderCompra(); };
  window.compraAbrirSeccion=function(id,t){ seccionSel=id; if(t) tab=t; renderCompra(); irArriba(); };
  window.compraVolverSecciones=function(){ seccionSel=null; renderCompra(); irArriba(); };
  window.compraAnadir=function(){
    var nombre=document.getElementById('compra-nombre').value.trim(); if(!nombre) return;
    var precio=parseFloat(String(document.getElementById('compra-precio').value).replace(',','.'))||0;
    var cant=parseInt(document.getElementById('compra-cantidad').value,10)||1; if(cant<1)cant=1;
    var esAprox=document.getElementById('compra-precio').dataset.auto==='aprox';
    datos().unshift({id:Date.now().toString(36)+Math.random().toString(36).slice(2,7),nombre:nombre,precio:precio,cantidad:cant,comprado:false,creado:Date.now(),foto:fotoPendiente||'',superId:superSel||'general',precioAprox:esAprox&&precio>0});
    if(!esAprox) aprenderPrecio(nombre,precio,superSel||'general');
    pintarSugerencias([]);
    document.getElementById('compra-nombre').value=''; var _pr=document.getElementById('compra-precio'); _pr.value=''; delete _pr.dataset.auto; document.getElementById('compra-cantidad').value='1';
    tab='pendiente'; compraQuitarFotoNueva(); guardar(); renderCompra();
    document.getElementById('compra-nombre').focus();
  };
  window.compraToggle=function(id){ var it=datos().find(function(x){return x.id===id;}); if(!it)return; it.comprado=!it.comprado; if(it.comprado){ if(typeof _playPopSound==='function') _playPopSound(); if(navigator.vibrate) navigator.vibrate([40,30,80]); } it.compradoEn=it.comprado?Date.now():null; if(it.comprado){ aprenderPrecio(it.nombre,it.precio,superDe(it),it.compradoEn); it.precioAprox=false; } guardar(); renderCompra(); };
  window.compraBorrar=function(id){ window.agendaData.compra=datos().filter(function(x){return x.id!==id;}); guardar(); renderCompra(); };
  window.compraEditar=function(id){
    var it=datos().find(function(x){return x.id===id;}); if(!it)return;
    modalFoto=it.foto||'';
    abrirModal('Editar elemento','shopping_cart',
      campoModal('compra-modal-nombre','Nombre',it.nombre,'¿Qué quieres comprar?')
      +'<div style="display:flex;gap:10px;"><div style="flex:1;">'+campoModal('compra-modal-precio','Precio estimado €',it.precio||'','Opcional','inputmode="decimal"')+'</div>'
      +'<div style="flex:1;">'+campoModal('compra-modal-cantidad','Cantidad',it.cantidad||1,'1','inputmode="numeric"')+'</div></div>'
      +selectorModal('compra-modal-seccion','Sección del supermercado',(it.seccionManual&&it.seccion)?it.seccion:'',[{v:'',t:'Automática ('+seccionDeItem(it).nombre+')'}].concat(seccionesDe(superDe(it)).map(function(sc){return {v:sc.id,t:sc.nombre};})))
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
    var selSec=document.getElementById('compra-modal-seccion');
    if(selSec){ if(selSec.value){ it.seccion=selSec.value; it.seccionManual=true; } else { it.seccion=''; it.seccionManual=false; } }
    it.precioAprox=false;
    aprenderPrecio(it.nombre,it.precio,superDe(it));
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
      function mostrar(v){ if(!acciones||!esMovil())return; acciones.style.opacity=v?'1':'0'; acciones.style.pointerEvents=v?'auto':'none'; acciones.style.transform=v?'translate(-50%,0)':'translate(-50%,4px)'; card.style.paddingBottom=v?'62px':''; card.dataset.acciones=v?'1':''; }
      card.addEventListener('pointerdown',function(e){
        if(!esMovil()||e.target.closest('.compra-item-acciones')||e.target.closest('.compra-item-foto')) return;
        long=false; sx=e.clientX; sy=e.clientY;
        timer=setTimeout(function(){ long=true; mostrar(true); if(navigator.vibrate) navigator.vibrate(15); },500);
      });
      ['pointerup','pointercancel','pointerleave','touchmove'].forEach(function(ev){ card.addEventListener(ev,function(){ clearTimeout(timer); },{passive:true}); });
      card.addEventListener('pointermove',function(e){ if(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10) clearTimeout(timer); });
      window.addEventListener('scroll',function(){ clearTimeout(timer); if(card.dataset.acciones) mostrar(false); },{passive:true});
      card.addEventListener('click',function(e){
        if(long){ e.preventDefault(); e.stopPropagation(); long=false; return; }
        if(card.dataset.acciones && !e.target.closest('.compra-item-acciones')){ e.preventDefault(); e.stopPropagation(); mostrar(false); }
      },true);
      card.addEventListener('contextmenu',function(e){ e.preventDefault(); });
    });
    if(!cont._compraItemFuera){ cont._compraItemFuera=true; document.addEventListener('pointerdown',function(e){ if(!e.target.closest('.compra-item-card')) document.querySelectorAll('.compra-item-acciones-movil').forEach(function(a){ a.style.opacity='0'; a.style.pointerEvents='none'; a.style.transform='translate(-50%,4px)'; var c=a.closest('.compra-item-card'); if(c){ c.dataset.acciones=''; c.style.paddingBottom=''; } }); }); }
  }
  function tarjetaItem(x,movil){
    var h='';
        var sub=(x.precio||0)*(x.cantidad||1);
        h+='<div class="compra-item-card" style="position:relative;display:flex;align-items:center;gap:'+(movil?10:12)+'px;padding:'+(movil?'12px 14px':'14px 16px')+';border-radius:18px;background:rgba(15,23,42,.7);border:1px solid rgba(45,212,191,.14);-webkit-touch-callout:none;user-select:none;box-sizing:border-box;width:100%;min-height:'+(movil?70:74)+'px;contain:layout;">';
        h+='<button onclick="compraToggle(\''+x.id+'\')" title="'+(x.comprado?'Volver a la lista':'Meter en la cesta')+'" style="width:'+(movil?26:28)+'px;height:'+(movil?26:28)+'px;flex-shrink:0;border-radius:50%;cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;border:2.5px solid '+(x.comprado?'#22c55e':'#64748b')+';background:'+(x.comprado?'#22c55e':'transparent')+';transition:all .2s;">'+(x.comprado?'<span class="material-symbols-rounded" style="font-size:17px;color:#fff;font-weight:900;">check</span>':'')+'</button>';
        if(fotoPintable(x.foto)) h+='<div class="compra-item-foto" data-foto="'+(x.foto?'1':'')+'" title="'+(x.foto?'Mantén pulsado para editar la foto':'Añadir foto')+'" style="position:relative;width:'+(movil?44:46)+'px;height:'+(movil?44:46)+'px;flex-shrink:0;border-radius:13px;cursor:pointer;display:flex;align-items:center;justify-content:center;background:rgba(45,212,191,.1);border:1px solid rgba(45,212,191,.3);color:#2dd4bf;-webkit-touch-callout:none;user-select:none;">'
          +(x.foto?'<img src="'+esc(x.foto)+'" alt="" draggable="false" decoding="async" style="width:100%;height:100%;object-fit:cover;display:block;border-radius:12px;pointer-events:none;">':'<span class="material-symbols-rounded" style="font-size:22px;pointer-events:none;">add_a_photo</span>')
          +'<input type="file" accept="image/*" style="display:none;" onchange="compraFotoItem(\''+x.id+'\',this)">'
          +'<div class="compra-foto-acciones" style="position:absolute;top:-14px;right:-14px;display:flex;gap:6px;z-index:3;opacity:0;pointer-events:none;transition:opacity .18s ease;">'
          +'<label title="Editar foto" style="width:34px;height:34px;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.94);border:1px solid rgba(148,163,184,.45);color:#e2e8f0;display:flex;align-items:center;justify-content:center;margin:0;"><span class="material-symbols-rounded" style="font-size:17px;pointer-events:none;">edit</span><input type="file" accept="image/*" style="display:none;" onchange="compraFotoItem(\''+x.id+'\',this)"></label>'
          +(x.foto?'<button onclick="compraQuitarFoto(\''+x.id+'\')" title="Borrar foto" style="width:34px;height:34px;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.94);border:1px solid rgba(239,68,68,.5);color:#f87171;display:flex;align-items:center;justify-content:center;padding:0;"><span class="material-symbols-rounded" style="font-size:17px;pointer-events:none;">delete</span></button>':'')
          +'</div></div>';
        h+='<div style="flex:1;min-width:0;"><div style="color:'+(x.comprado?'#475569':'#f1f5f9')+';font-weight:700;font-size:15px;overflow:hidden;'+(movil?'display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere;line-height:1.25;':'text-overflow:ellipsis;white-space:nowrap;')+(x.comprado?'text-decoration:line-through;':'')+'">'+esc(x.nombre)+'</div>';
        var detalle=movil?((x.cantidad||1)>1?('×'+x.cantidad+(x.precio?' · '+eur(x.precio)+' c/u':'')):(x.precio?'':'sin precio')):(((x.cantidad||1)>1?'×'+x.cantidad+' · ':'')+(x.precio?eur(x.precio)+((x.cantidad||1)>1?' c/u':''):'sin precio')); if(x.precioAprox&&x.precio) detalle=(detalle?detalle+' · ':'')+'precio aprox.'; if(detalle) h+='<div style="color:#94a3b8;font-size:12px;margin-top:2px;">'+detalle+'</div>'; h+='</div>';
        if(sub) h+='<div style="color:#2dd4bf;font-weight:900;font-size:15px;flex-shrink:0;white-space:nowrap;">'+(x.precioAprox?'~':'')+eur(sub)+'</div>';
        h+='<div class="compra-item-acciones'+(movil?' compra-item-acciones-movil':'')+'" style="'+(movil?'position:absolute;left:50%;bottom:10px;transform:translate(-50%,4px);opacity:0;pointer-events:none;background:rgba(2,6,23,.94);border:1px solid rgba(45,212,191,.3);border-radius:15px;padding:5px;':'position:static;opacity:1;pointer-events:auto;flex-shrink:0;')+'display:flex;gap:6px;z-index:3;transition:opacity .18s ease,transform .18s ease;">';
        h+='<button onclick="compraEditar(\''+x.id+'\')" title="Editar" style="width:36px;height:36px;flex-shrink:0;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.85);border:1px solid rgba(148,163,184,.45);color:#e2e8f0;display:flex;align-items:center;justify-content:center;padding:0;"><span class="material-symbols-rounded" style="font-size:17px;">edit</span></button>';
        h+='<button onclick="compraBorrar(\''+x.id+'\')" title="Borrar" style="width:36px;height:36px;flex-shrink:0;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.85);border:1px solid rgba(239,68,68,.5);color:#f87171;display:flex;align-items:center;justify-content:center;padding:0;"><span class="material-symbols-rounded" style="font-size:17px;">delete</span></button>'; h+='</div></div>';
    return h;
  }
  var _sbassetEnCurso={};
  function resolverFotosSbasset(){
    if(typeof window._resolverSbasset!=='function') return;
    var objetivos=[];
    supers().forEach(function(sp){ if(sp.foto&&sp.foto.indexOf('sbasset://')===0) objetivos.push([sp,'foto']); });
    datos().forEach(function(x){ if(x.foto&&x.foto.indexOf('sbasset://')===0) objetivos.push([x,'foto']); });
    if(window.agendaData.compraGeneralFoto&&window.agendaData.compraGeneralFoto.indexOf('sbasset://')===0)
      objetivos.push([window.agendaData,'compraGeneralFoto']);
    objetivos.forEach(function(par){
      var obj=par[0], campo=par[1], ref=obj[campo];
      if(_sbassetEnCurso[ref]) return; _sbassetEnCurso[ref]=1;
      window._resolverSbasset(ref).then(function(dataUrl){
        if(obj[campo]===ref){ obj[campo]=dataUrl; guardar(); window.renderCompra(); }
      }).catch(function(){ delete _sbassetEnCurso[ref]; });
    });
  }
  function fotoPintable(foto){ return foto&&(/^(data:image\/|https:\/\/)/i.test(foto))?foto:''; }
  window.renderCompra=function(){
    if(!window._sesionConfirmada) return;
    var cont=document.getElementById('compraContenido'); if(!cont) return;
    var contador=document.getElementById('totalCompraPendientes');
    if(contador){ var _idsSuper={general:1}; supers().forEach(function(sp){_idsSuper[sp.id]=1;});
      datos().forEach(function(x){_idsSuper[superDe(x)]=1;});
      contador.textContent=Object.keys(_idsSuper).length; }
    var movil=esMovil(); var sec=document.getElementById('agenda-compra'); if(sec) sec.classList.toggle('compra-es-movil',movil);
    precios(); activarBuscador(); resolverFotosSbasset();
    var form=document.getElementById('compra-form'); if(form&&cont.contains(form)) cont.parentNode.insertBefore(form,cont); if(form) form.style.display=(superSel&&!seccionSel)?(movil?'grid':'flex'):'none';
    if(!superSel) pintarSugerencias([]);
    if(!superSel){
      var todos=datos();
      var tarjetas=[{id:'general',nombre:'General',foto:window.agendaData.compraGeneralFoto||''}].concat(supers());
      var _idsConocidos={general:1}; tarjetas.forEach(function(sp){_idsConocidos[sp.id]=1;});
      todos.forEach(function(x){ var sid=superDe(x); if(!_idsConocidos[sid]){ _idsConocidos[sid]=1; tarjetas.push({id:sid,nombre:'Supermercado',foto:''}); } });
      function tarjetaSuper(sp,grande){
        var suyos=todos.filter(function(x){return superDe(x)===sp.id;});
        var pendS=suyos.filter(function(x){return !x.comprado;});
        var totS=pendS.reduce(function(a,x){return a+(x.precio||0)*(x.cantidad||1);},0);
        var radio=grande?22:16, radioIn=grande?19.5:14;
        var t='<div class="compra-super-card" data-super="'+sp.id+'" style="position:relative;aspect-ratio:4/5;border-radius:'+radio+'px;background:rgba(255,255,255,.9);padding:2.5px;box-sizing:border-box;box-shadow:0 14px 34px rgba(0,0,0,.45);"><div style="position:relative;width:100%;height:100%;border-radius:'+radioIn+'px;overflow:hidden;background:#0f172a;">';
        t+='<button onclick="compraAbrirSuper(\''+sp.id+'\')" style="position:absolute;inset:0;width:100%;height:100%;padding:0;border:none;background:none;cursor:pointer;text-align:left;">';
        t+=fotoPintable(sp.foto)?'<img src="'+esc(sp.foto)+'" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;">':'<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:linear-gradient(150deg,rgba(45,212,191,.28),rgba(15,23,42,.95) 70%);color:#2dd4bf;"><span class="material-symbols-rounded" style="font-size:'+(grande?72:48)+'px;">storefront</span></div>';
        t+='<div style="position:absolute;left:0;right:0;bottom:0;padding:'+(grande?'44px 16px 15px':'30px 12px 12px')+';background:linear-gradient(to top,rgba(2,6,23,.94) 30%,rgba(2,6,23,.55) 65%,transparent);">';
        t+='<div style="color:#fff;font-weight:900;font-size:'+(grande?17:14)+'px;text-transform:uppercase;letter-spacing:.04em;line-height:1.2;text-shadow:0 2px 10px rgba(0,0,0,.6);white-space:nowrap;overflow:hidden;">'+esc(sp.nombre)+'</div>';
        t+='<div style="color:#fb923c;font-weight:900;font-size:'+(grande?15:13)+'px;margin-top:'+(grande?4:3)+'px;white-space:nowrap;overflow:hidden;">'+(totS?eur(totS):pendS.length+' producto/s')+'</div>';
        if(totS) t+='<div style="color:#cbd5e1;font-size:11px;font-weight:700;margin-top:1px;">'+pendS.length+' producto/s</div>';
        t+='</div></button>';
        var btn=grande?34:30;
        t+='<div class="compra-super-acciones" style="position:absolute;top:'+(grande?10:6)+'px;right:'+(grande?10:6)+'px;display:flex;gap:6px;z-index:2;opacity:0;pointer-events:none;transform:translateY(-4px);transition:opacity .18s ease,transform .18s ease;">';
        t+='<button onclick="compraEditarSuper(\''+sp.id+'\')" title="Editar" style="width:'+btn+'px;height:'+btn+'px;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.72);backdrop-filter:blur(6px);border:1px solid rgba(148,163,184,.4);color:#e2e8f0;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:17px;">edit</span></button>';
        if(sp.id!=='general') t+='<button onclick="compraBorrarSuper(\''+sp.id+'\')" title="Borrar" style="width:'+btn+'px;height:'+btn+'px;border-radius:11px;cursor:pointer;background:rgba(2,6,23,.72);backdrop-filter:blur(6px);border:1px solid rgba(239,68,68,.45);color:#f87171;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:17px;">delete</span></button>';
        t+='</div></div></div>';
        return t;
      }
      var conLista=[],sinLista=[];
      tarjetas.forEach(function(sp){
        var pendS=todos.filter(function(x){return superDe(x)===sp.id&&!x.comprado;});
        (pendS.length?conLista:sinLista).push(sp);
      });
      var g='';
      if(conLista.length){
        g+='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:14px;">';
        conLista.forEach(function(sp){ g+=tarjetaSuper(sp,true); });
        g+='</div>';
      }
      g+='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;'+(conLista.length?'margin-top:14px;':'')+'">';
      sinLista.forEach(function(sp){ g+=tarjetaSuper(sp,false); });
      g+='<button onclick="compraNuevoSuper()" title="Nuevo supermercado" aria-label="Nuevo supermercado" style="aspect-ratio:4/5;border-radius:18px;cursor:pointer;background:rgba(45,212,191,.06);border:2px dashed rgba(45,212,191,.4);color:#2dd4bf;display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;width:100%;"><span class="material-symbols-rounded" style="font-size:54px;">add_business</span></button>';
      g+='</div>';
      cont.innerHTML=g; activarLongPress(cont); return;
    }
    var items=datos().filter(function(x){return superDe(x)===superSel;}), pend=items.filter(function(x){return !x.comprado;}), comp=items.filter(function(x){return x.comprado;});
    var lista=tab==='pendiente'?pend:comp;
    var h='';
    h+='<div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;"><button onclick="'+(seccionSel?'compraVolverSecciones()':'compraVolverSupers()')+'" title="'+(seccionSel?'Volver a pasillos':'Volver a supermercados')+'"  style="width:36px;height:36px;border-radius:12px;cursor:pointer;background:rgba(45,212,191,.12);border:1px solid rgba(45,212,191,.35);color:#2dd4bf;display:flex;align-items:center;justify-content:center;"><span class="material-symbols-rounded" style="font-size:20px;">arrow_back</span></button><div style="color:#f1f5f9;font-weight:900;font-size:19px;">'+esc(nombreSuper(superSel))+'</div></div>';
    var enSeccion=seccionSel&&seccionSel!=='todas';
    var pendCount=enSeccion?pend.filter(function(x){return seccionDeItem(x).id===seccionSel;}).length:pend.length;
    var compCount=enSeccion?comp.filter(function(x){return seccionDeItem(x).id===seccionSel;}).length:comp.length;
    h+='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">';
    h+='<button onclick="compraSetTab(\'pendiente\')" style="padding:9px 16px;border-radius:12px;font-weight:800;font-size:12px;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;border:1px solid '+(tab==='pendiente'?'rgba(45,212,191,.6)':'rgba(100,116,139,.3)')+';background:'+(tab==='pendiente'?'rgba(45,212,191,.18)':'rgba(71,85,105,.12)')+';color:'+(tab==='pendiente'?'#2dd4bf':'#94a3b8')+';">Lista · '+pendCount+'</button>';
    h+='<button onclick="compraSetTab(\'comprado\')" style="padding:9px 16px;border-radius:12px;font-weight:800;font-size:12px;letter-spacing:.05em;text-transform:uppercase;cursor:pointer;border:1px solid '+(tab==='comprado'?'rgba(45,212,191,.6)':'rgba(100,116,139,.3)')+';background:'+(tab==='comprado'?'rgba(45,212,191,.18)':'rgba(71,85,105,.12)')+';color:'+(tab==='comprado'?'#2dd4bf':'#94a3b8')+';">Cesta · '+compCount+'</button>';
    h+='</div>';
    var totalEst=pend.reduce(function(a,x){return a+(x.precio||0)*(x.cantidad||1);},0);
    var sinPrecio=pend.some(function(x){return !x.precio;});
    var aproxAlguno=pend.some(function(x){return x.precioAprox&&x.precio;});
    if(tab==='pendiente'&&!seccionSel){
      // Ruta por pasillos de esta cadena
      h+='<div style="margin-top:14px;padding:16px;border-radius:20px;background:linear-gradient(150deg,rgba(45,212,191,.16),rgba(15,23,42,.75) 65%);border:1px solid rgba(45,212,191,.3);box-sizing:border-box;">';
      h+='<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;"><span class="material-symbols-rounded" style="font-size:26px;color:#2dd4bf;">route</span><div style="flex:1;min-width:140px;"><div style="color:#f1f5f9;font-weight:900;font-size:16px;">Tu ruta en '+esc(nombreSuper(superSel))+'</div><div style="color:#94a3b8;font-size:12px;margin-top:1px;">'+pend.length+' en la lista · '+comp.length+' en la cesta</div></div>';
      h+='<div style="text-align:right;"><div style="color:#2dd4bf;font-weight:900;font-size:19px;">'+(totalEst?((aproxAlguno?'~':'')+eur(totalEst)):'—')+'</div><div style="color:#94a3b8;font-size:11px;">total estimado'+(sinPrecio?' · faltan precios':'')+'</div></div></div>';
      var totRuta=pend.length+comp.length, pctRuta=totRuta?Math.round(comp.length/totRuta*100):0;
      h+='<div style="height:8px;border-radius:99px;background:rgba(100,116,139,.3);margin-top:12px;overflow:hidden;"><div style="height:100%;width:'+pctRuta+'%;border-radius:99px;background:linear-gradient(90deg,#14b8a6,#22c55e);transition:width .3s;"></div></div>';
      h+='<input type="text" placeholder="Buscar en tu compra: ¿en qué pasillo está?" autocomplete="off" oninput="compraBuscarSeccion(this)" style="width:100%;box-sizing:border-box;margin-top:12px;background:rgba(2,6,23,.55);border:1px solid rgba(45,212,191,.35);border-radius:13px;padding:12px 14px;color:#f1f5f9;font-size:15px;font-weight:600;outline:none;">';
      h+='<div id="compra-busca-seccion-resultados" style="display:none;flex-direction:column;gap:6px;margin-top:8px;"></div>';
      h+='</div>';
      h+='<div id="compra-form-slot" style="margin-top:14px;"></div>';
      var secs=seccionesDe(superSel);
      var idxSiguiente=secs.findIndex(function(sc){return pend.some(function(x){return seccionDeItem(x).id===sc.id;});});
      h+='<style>@keyframes compraPasilloPulso{0%,100%{filter:brightness(1);}50%{filter:brightness(1.28);}}</style>';
      h+='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;margin-top:14px;">';
      secs.forEach(function(sc,idx){
        var enSec=pend.filter(function(x){return seccionDeItem(x).id===sc.id;});
        var cogSec=comp.filter(function(x){return seccionDeItem(x).id===sc.id;});
        var totSec=enSec.length+cogSec.length, pct=totSec?Math.round(cogSec.length/totSec*100):0;
        var subSec=enSec.reduce(function(a,x){return a+(x.precio||0)*(x.cantidad||1);},0);
        var col=totSec?sc.color:'#64748b';
        var esSiguiente=idx===idxSiguiente;
        h+='<button onclick="compraAbrirSeccion(\''+sc.id+'\')" style="position:relative;overflow:hidden;text-align:left;cursor:pointer;border-radius:20px;padding:16px 14px 14px;box-sizing:border-box;background:linear-gradient(160deg,'+col+(totSec?'38':'14')+',rgba(15,23,42,.85) 70%);border:'+(totSec?'2px solid '+sc.color:'1px solid rgba(100,116,139,.35)')+';color:#f1f5f9;opacity:'+(totSec?'1':'.5')+';'+(totSec?'box-shadow:0 0 0 1px '+sc.color+'55,0 6px 18px -8px '+sc.color+';':'')+(esSiguiente?'animation:compraPasilloPulso 1.8s ease-in-out infinite;':'')+'">';
        h+='<span style="position:absolute;top:10px;right:10px;z-index:2;min-width:24px;height:24px;padding:0 6px;box-sizing:border-box;border-radius:99px;display:flex;align-items:center;justify-content:center;background:'+(totSec?sc.color:'rgba(100,116,139,.35)')+';color:'+(totSec?'#0f172a':'#94a3b8')+';font-weight:900;font-size:12px;">'+(idx+1)+'</span>';
        h+='<span class="material-symbols-rounded" style="font-size:34px;color:'+col+';display:block;position:relative;z-index:1;">'+sc.icono+'</span>';
        h+='<span style="display:block;font-weight:900;font-size:15px;line-height:1.2;margin-top:8px;position:relative;z-index:1;">'+esc(sc.nombre)+(esSiguiente?' <span style="font-size:10px;letter-spacing:.06em;color:'+sc.color+';">· SIGUIENTE</span>':'')+'</span>';
        h+='<span style="display:block;color:#cbd5e1;font-size:12px;font-weight:700;margin-top:3px;position:relative;z-index:1;">'+(enSec.length?enSec.length+' en tu lista'+(subSec?' · '+eur(subSec):''):(cogSec.length?'Todo cogido':'Nada aquí'))+'</span>';
        h+='<span style="display:block;height:6px;border-radius:99px;background:rgba(100,116,139,.35);margin-top:10px;overflow:hidden;position:relative;z-index:1;"><span style="display:block;height:100%;width:'+pct+'%;border-radius:99px;background:'+col+';"></span></span>';
        h+='</button>';
      });
      h+='</div>';
      h+='<button onclick="compraAbrirSeccion(\'todas\')" style="width:100%;margin-top:12px;padding:13px;border-radius:15px;cursor:pointer;background:rgba(71,85,105,.15);border:1px solid rgba(100,116,139,.4);color:#cbd5e1;font-weight:800;font-size:14px;">Ver toda la lista sin pasillos</button>';
      if(!pend.length) h+='<div style="margin-top:14px;text-align:center;padding:34px 16px;color:#64748b;background:rgba(15,23,42,.55);border:1px solid rgba(100,116,139,.28);border-radius:22px;box-sizing:border-box;"><span class="material-symbols-rounded" style="font-size:44px;display:block;margin:0 auto 10px;opacity:.6;">shopping_cart</span><div style="font-size:14px;">No tienes nada por comprar</div></div>';
    } else {
      var listaVista=lista, tituloSec='';
      if(seccionSel&&seccionSel!=='todas'){
        var scSel=seccionesDe(superSel).find(function(sc){return sc.id===seccionSel;});
        listaVista=(tab==='pendiente'?pend:comp).filter(function(x){return seccionDeItem(x).id===seccionSel;});
        tituloSec=scSel?scSel.nombre:'';
        h+='<div style="display:flex;align-items:center;gap:10px;margin-top:14px;">';
        if(scSel) h+='<span class="material-symbols-rounded" style="font-size:26px;color:'+scSel.color+';">'+scSel.icono+'</span>';
        h+='<div style="color:#f1f5f9;font-weight:900;font-size:17px;">'+esc(tituloSec)+'</div><div style="color:#94a3b8;font-size:12px;font-weight:700;">'+listaVista.length+(tab==='pendiente'?' por coger':' en la cesta')+'</div></div>';
      } else if(tab==='pendiente'&&seccionSel==='todas'){
        h+='<div style="display:flex;align-items:center;gap:10px;margin-top:14px;"><div style="color:#f1f5f9;font-weight:900;font-size:17px;">Toda la lista</div><div style="color:#2dd4bf;font-weight:900;font-size:15px;margin-left:auto;">'+(totalEst?((aproxAlguno?'~':'')+eur(totalEst)):'')+'</div></div>';
      }
      if(!listaVista.length){
        h+='<div style="margin-top:14px;text-align:center;padding:44px 16px;color:#64748b;background:rgba(15,23,42,.55);border:1px solid rgba(100,116,139,.28);border-radius:22px;box-sizing:border-box;"><span class="material-symbols-rounded" style="font-size:48px;display:block;margin:0 auto 10px;opacity:.6;">shopping_cart</span><div style="font-size:14px;">'+(tab==='pendiente'?(tituloSec?'Nada por coger en este pasillo':'No tienes nada por comprar'):(tituloSec?'Nada en la cesta en este pasillo':'Aún nada en la cesta'))+'</div></div>';
      } else {
        h+='<div style="display:flex;flex-direction:column;gap:10px;margin-top:14px;">';
        listaVista.forEach(function(x){ h+=tarjetaItem(x,movil); });
        h+='</div>';
      }
    }
    cont.innerHTML=h; var slotForm=document.getElementById('compra-form-slot'); if(form&&slotForm) slotForm.appendChild(form); activarLongPressFoto(cont); activarLongPressItem(cont);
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
