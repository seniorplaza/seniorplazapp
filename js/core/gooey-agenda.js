// GooeyNav (prueba, solo web): barra de pestanas de Agenda estilo RareUI,
// en vanilla. El segmento activo se desplaza con spring y un cuello gooey
// (filtro SVG blur+contraste) que se estira entre la pestana anterior y la nueva.
(function(){
  if (window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform()) return;
  var TABS=[
    {id:'agenda-diario',label:'Diario',icon:'checklist_rtl',color:'#60a5fa'},
    {id:'agenda-habitos',label:'Hábitos',icon:'editor_choice',color:'#10b981'},
    {id:'agenda-tareas',label:'Tareas',icon:'task_alt',color:'#f59e0b'},
    {id:'agenda-compra',label:'Compra',icon:'shopping_cart',color:'#2dd4bf'}
  ];
  var reduce=window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var css=document.createElement('style');
  css.textContent=
   '.gooey-agenda{position:relative;display:flex;gap:4px;padding:5px;border-radius:999px;background:#1c2436;border:1px solid rgba(148,163,184,.18);margin:0 auto 4px;max-width:560px;}'+
   '.gooey-agenda .goo-layer{position:absolute;inset:5px;filter:url(#gooey-agenda-filter);pointer-events:none;}'+
   '.gooey-agenda .goo-pill{position:absolute;top:0;height:100%;border-radius:999px;background:#2563eb;transition:transform '+(reduce?'0s':'.55s cubic-bezier(.34,1.3,.4,1)')+',width '+(reduce?'0s':'.55s cubic-bezier(.34,1.3,.4,1)')+',background .3s;}'+
   '.gooey-agenda .goo-neck{position:absolute;top:22%;height:56%;border-radius:999px;background:#2563eb;opacity:0;transition:opacity .18s;}'+
   '.gooey-agenda button{position:relative;z-index:1;flex:1;display:flex;align-items:center;justify-content:center;gap:6px;padding:10px 6px;border:none;background:transparent;border-radius:999px;cursor:pointer;color:#94a3b8;font-weight:800;font-size:13px;transition:color .25s;white-space:nowrap;}'+
   '.gooey-agenda button .material-symbols-rounded{font-size:19px;}'+
   '.gooey-agenda button.activa{color:#fff;}'+
   '@media(max-width:480px){.gooey-agenda button{font-size:12px;gap:4px;padding:10px 2px;}.gooey-agenda button .material-symbols-rounded{font-size:17px;}}';
  document.head.appendChild(css);
  if(!document.getElementById('gooey-agenda-filter')){
    var svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('width','0'); svg.setAttribute('height','0'); svg.style.position='absolute';
    svg.innerHTML='<defs><filter id="gooey-agenda-filter"><feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur"/><feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="goo"/><feComposite in="SourceGraphic" in2="goo" operator="atop"/></filter></defs>';
    document.body.appendChild(svg);
  }
  function construir(sec,activaId){
    var wrap=sec.querySelector(':scope > div'); if(!wrap || wrap.querySelector('.gooey-agenda')) return;
    var bar=document.createElement('div'); bar.className='gooey-agenda';
    bar.innerHTML='<div class="goo-layer"><div class="goo-neck"></div><div class="goo-pill"></div></div>'+
      TABS.map(function(t){return '<button data-tab="'+t.id+'" class="'+(t.id===activaId?'activa':'')+'"><span class="material-symbols-rounded">'+t.icon+'</span>'+t.label+'</button>';}).join('');
    wrap.insertBefore(bar,wrap.firstChild);
    bar.querySelectorAll('button').forEach(function(b){
      b.addEventListener('click',function(){ if(typeof window.showTab==='function') window.showTab(b.dataset.tab,null); });
    });
    requestAnimationFrame(function(){ posicionar(bar,activaId,false); });
  }
  function posicionar(bar,activaId,animar){
    var btn=bar.querySelector('button[data-tab="'+activaId+'"]'); if(!btn) return;
    var pill=bar.querySelector('.goo-pill'), neck=bar.querySelector('.goo-neck');
    var tab=TABS.find(function(t){return t.id===activaId;});
    var x=btn.offsetLeft-5, w=btn.offsetWidth;
    var prevX=parseFloat(pill.dataset.x||x), prevW=parseFloat(pill.dataset.w||w);
    if(animar && !reduce && Math.abs(prevX-x)>4){
      var nx=Math.min(prevX,x), nw=Math.abs(x-prevX)+w;
      neck.style.left=nx+'px'; neck.style.width=nw+'px'; neck.style.background=tab.color; neck.style.opacity='1';
      setTimeout(function(){ neck.style.opacity='0'; },260);
    }
    pill.style.width=w+'px'; pill.style.transform='translateX('+x+'px)'; pill.style.background=tab.color;
    pill.dataset.x=x; pill.dataset.w=w;
    bar.querySelectorAll('button').forEach(function(b){ b.classList.toggle('activa',b.dataset.tab===activaId); });
  }
  function montar(){ TABS.forEach(function(t){ var sec=document.getElementById(t.id); if(sec) construir(sec,t.id); }); }
  document.addEventListener('DOMContentLoaded',montar);
  if(document.readyState!=='loading') montar();
  var orig=window.showTab;
  if(typeof orig==='function' && !orig._gooeyHook){
    window.showTab=function(id){
      var r=orig.apply(this,arguments);
      if(TABS.some(function(t){return t.id===id;})){
        montar();
        var sec=document.getElementById(id), bar=sec&&sec.querySelector('.gooey-agenda');
        if(bar) requestAnimationFrame(function(){ posicionar(bar,id,true); });
      }
      return r;
    };
    window.showTab._gooeyHook=true;
  }
  window.addEventListener('resize',function(){
    document.querySelectorAll('.gooey-agenda').forEach(function(bar){
      var activa=bar.querySelector('button.activa'); if(activa) posicionar(bar,activa.dataset.tab,false);
    });
  });
})();
