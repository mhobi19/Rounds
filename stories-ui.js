(function(){
  'use strict';
  var C=window.RoundsStoriesCore, context, dialog, model, map, layer, serial=0, opener, photoUrls=new Map(), observer, cache=new Map();
  var esc=C.esc;
  function setContext(fn){context=fn;}
  function ctx(){return context&&context();}
  function destroyMap(){if(map){map.remove();map=null;layer=null;}}
  function close(){if(!dialog)return;serial++;if(observer)observer.disconnect();destroyMap();if(dialog){dialog.close();dialog.remove();dialog=null;}model=null;photoUrls.clear();if(opener&&opener.isConnected)opener.focus();}
  function button(action,label,extra){return '<button type="button" class="rs-btn" data-rs="'+action+'" '+(extra||'')+'>'+label+'</button>';}
  function dateLabel(d){return new Intl.DateTimeFormat('de-DE',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));}
  function groupName(id){var x=(ctx().groups||[]).find(function(g){return g.id===id;});return x?x.name:'Gruppe';}
  function shell(content){
    if(!dialog)return;
    destroyMap();
    if(observer)observer.disconnect();
    dialog.innerHTML='<header class="rs-head"><div><small>ROUNDS / STUDIO</small><h2>'+esc({archive:'Night Memories',wrapped:'Jahresrückblick',map:'Social Map',collection:'Sammlung',night:'Abendgeschichte'}[model.page]||'Rounds')+'</h2></div>'+button('close','Schließen','aria-label="Ansicht schließen"')+'</header><div class="rs-scroll">'+content+'</div>';
  }
  async function pages(make){
    var all=[];
    for(var i=0;i<20;i++){var r=await make().range(i*1000,i*1000+999);if(r.error)throw r.error;all=all.concat(r.data||[]);if((r.data||[]).length<1000)return all;}
    throw new Error('Zu viele Einträge. Bitte den Zeitraum in der Datenbankabfrage eingrenzen.');
  }
  async function load(){
    var c=ctx(), token=++serial;
    shell('<p class="rs-empty" role="status">Erinnerungen werden geladen …</p>');
    try{
      var groups=model.group==='all'?c.groups.filter(function(g){return true;}):c.groups.filter(function(g){return g.id===model.group;});
      var result=await Promise.all(groups.map(async function(g){
        var db=c.sb, key=c.uid+'/'+g.id, hit=cache.get(key);
        if(hit&&Date.now()-hit.at<60000)return hit.data;
        var rs=await Promise.all([
          pages(function(){return db.from('night_memories').select('*').eq('group_id',g.id).order('id');}),
          pages(function(){return db.from('drinks').select('id,group_id,user_id,party_day,photo_path,lat,lng,created_at,song_title,song_artist,drink_flags(user_id)').eq('group_id',g.id).order('id');})
        ]);
        var ids=rs[0].map(function(n){return n.id;}), entries=[];
        for(var i=0;i<ids.length;i+=100){
          var chunk=ids.slice(i,i+100);
          entries=entries.concat(await pages(function(){return db.from('night_entries').select('*,profiles(display_name)').in('night_id',chunk).order('id');}));
        }
        // Gemeldete Fotos werden in der neuen Ansicht vorsichtshalber ausgeblendet.
        var data={mem:rs[0],drinks:rs[1].filter(function(d){return !d.drink_flags||!d.drink_flags.length;}),entries:entries};
        if(cache.size>=8)cache.delete(cache.keys().next().value);
        cache.set(key,{at:Date.now(),data:data});return data;
      }));
      if(token!==serial||!dialog)return;
      model.nights=C.nights(result.flatMap(function(x){return x.mem;}),result.flatMap(function(x){return x.entries;}),result.flatMap(function(x){return x.drinks;}));
      if(model.targetDay){
        var idx=model.nights.findIndex(function(n){return n.day===model.targetDay&&n.group===model.group;});
        model.targetDay=null;
        if(idx>=0){model.index=idx;model.page='night';}
      }
      render();
    }catch(e){if(token===serial&&dialog)shell('<p class="rs-empty" role="alert">Erinnerungen konnten nicht geladen werden. Prüfe Verbindung und Migration 21.</p>'+button('retry','Erneut versuchen'));}
  }
  function filters(){
    return '<div class="rs-filters"><label>Gruppe<select data-rs-filter="group"><option value="all" '+(model.group==='all'?'selected':'')+'>Alle Gruppen</option>'+ctx().groups.map(function(g){return '<option value="'+esc(g.id)+'" '+(model.group===g.id?'selected':'')+'>'+esc(g.name)+'</option>';}).join('')+'</select></label>'+
      (model.page==='map'||model.page==='archive'?'<label>Ansicht<select data-rs-filter="scope"><option value="group" '+(model.scope==='group'?'selected':'')+'>Gruppe</option><option value="personal" '+(model.scope==='personal'?'selected':'')+'>Persönlich</option></select></label>':'')+
      '<label>Jahr<select data-rs-filter="year"><option value="all">Alle Jahre</option>'+Array.from(new Set(model.nights.map(function(n){return n.day.slice(0,4);}))).sort().reverse().map(function(y){return '<option '+(model.year===y?'selected':'')+'>'+y+'</option>';}).join('')+'</select></label></div>';
  }
  function selected(){
    var q=model.query.trim().toLocaleLowerCase('de');
    return model.nights.filter(function(n){
      return (model.scope!=='personal'||n.entries.some(function(e){return e.user_id===ctx().uid;})||n.drinks.some(function(d){return d.user_id===ctx().uid;}))&&(model.year==='all'||n.day.startsWith(model.year))&&(!q||[n.title,n.day,groupName(n.group)].concat(n.entries.map(function(e){return e.body;}),n.drinks.map(function(d){return d.song_title||'';})).join(' ').toLocaleLowerCase('de').includes(q));
    });
  }
  function photoRef(n){
    var oldCover=n.memory&&n.drinks.find(function(d){return d.id===n.memory.cover_drink_id&&d.photo_path;});
    if(oldCover)return ['drink-photos',oldCover.photo_path];
    var cover=n.memory&&n.entries.find(function(e){return e.id===n.memory.cover_entry_id&&e.kind==='photo';});
    if(cover)return ['night-photos',cover.photo_path];
    var p=n.entries.find(function(e){return e.kind==='photo';});
    if(p)return ['night-photos',p.photo_path];
    var d=n.drinks.find(function(x){return x.photo_path;});
    return d?['drink-photos',d.photo_path]:null;
  }
  function photoTag(ref){
    return ref?'<img class="rs-photo" loading="lazy" alt="" data-rs-bucket="'+esc(ref[0])+'" data-rs-path="'+esc(ref[1])+'">':'';
  }
  async function hydrate(){
    if(!dialog)return;
    if(observer)observer.disconnect();
    var imgs=Array.from(dialog.querySelectorAll('[data-rs-path]'));
    async function sign(list){
      var buckets=new Map();
      list.forEach(function(img){
        var b=img.dataset.rsBucket,p=img.dataset.rsPath,key=b+'/'+p;
        if(photoUrls.has(key)){img.src=photoUrls.get(key);return;}
        if(!buckets.has(b))buckets.set(b,[]);
        buckets.get(b).push(img);
      });
      for(var pair of buckets){
        var bucket=pair[0],nodes=pair[1];
        for(var i=0;i<nodes.length;i+=50){
          var batch=nodes.slice(i,i+50),paths=batch.map(function(n){return n.dataset.rsPath;});
          try{
            var r=await ctx().sb.storage.from(bucket).createSignedUrls(paths,3600);
            if(r.error)continue;
            (r.data||[]).forEach(function(x){if(x.signedUrl)photoUrls.set(bucket+'/'+x.path,x.signedUrl);});
            batch.forEach(function(n){var url=photoUrls.get(bucket+'/'+n.dataset.rsPath);if(url&&n.isConnected)n.src=url;});
          }catch(e){}
        }
      }
    }
    if(!('IntersectionObserver' in window)){sign(imgs);return;}
    observer=new IntersectionObserver(function(entries){
      var visible=entries.filter(function(e){return e.isIntersecting;}).map(function(e){observer.unobserve(e.target);return e.target;});
      if(visible.length)sign(visible);
    },{root:dialog.querySelector('.rs-scroll'),rootMargin:'250px'});
    imgs.forEach(function(img){observer.observe(img);});
  }
  function artwork(day){
    var hue=(Number(day.slice(5,7))*23+Number(day.slice(8,10))*3+320)%360;
    var lines=Array.from({length:13},function(_,i){
      return '<ellipse cx="225" cy="28" rx="'+(32+i*12)+'" ry="'+(12+i*7)+'" transform="rotate(-24 225 28)"/>';
    }).join('');
    return '<svg class="rs-art" style="--art-hue:'+hue+'" viewBox="0 0 300 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g>'+lines+'</g></svg>';
  }
  function coverCard(n){
    var i=model.nights.indexOf(n);
    return '<button class="rs-cover" data-rs="detail" data-i="'+i+'">'+artwork(n.day)+photoTag(photoRef(n))+
      '<span><small>'+esc(dateLabel(n.day))+' · '+esc(groupName(n.group))+'</small><b>'+esc(n.title)+'</b></span></button>';
  }
  function archive(){
    var list=selected();
    shell('<p class="rs-intro">Gemeinsame Geschichten, gesammelt nach Abend.</p>'+filters()+
      '<label class="rs-search">Suchen<input data-rs-filter="query" type="search" placeholder="Titel, Song oder Ort" value="'+esc(model.query)+'"></label>'+
      '<div class="rs-tools">'+button('new','Abend anlegen')+'</div><div class="rs-covers">'+(list.length?list.map(function(n){
        return coverCard(n);
      }).join(''):'<p class="rs-empty">Hier gibt es noch keine passenden Erinnerungen.</p>')+'</div>');
    hydrate();
  }
  function night(){
    var n=model.nights[model.index];if(!n){archive();return;}
    var events=n.entries.map(function(e){return {at:e.created_at,kind:e.kind,body:e.body,photo:e.photo_path?['night-photos',e.photo_path]:null,id:e.id,user:e.user_id,author:e.profiles&&e.profiles.display_name};})
      .concat(n.drinks.filter(function(d){return d.photo_path||d.song_title;}).map(function(d){return {at:d.created_at,kind:'photo',body:d.song_title?'Song: '+d.song_title:'Foto vom Abend',photo:d.photo_path?['drink-photos',d.photo_path]:null,drinkId:d.id};}))
      .sort(function(a,b){return a.at.localeCompare(b.at);});
    shell('<div class="rs-hero">'+artwork(n.day)+photoTag(photoRef(n))+'<div><small>'+esc(dateLabel(n.day))+' · '+esc(groupName(n.group))+'</small><h3>'+esc(n.title)+'</h3></div></div>'+
      '<div class="rs-tools">'+button('archive','Archiv')+button('rename','Titel bearbeiten')+button('contribute','Erinnerung hinzufügen')+'</div>'+
      '<h3 class="rs-section">Der Abend</h3><div class="rs-timeline">'+(events.length?events.map(function(e){
        return '<article>'+photoTag(e.photo)+'<small>'+esc({note:'Notiz',photo:'Foto',song:'Song',place:'Ort'}[e.kind])+(e.author?' · '+esc(e.author):'')+'</small><p>'+esc(e.body)+'</p>'+
          (e.id&&e.user===ctx().uid?button('edit','Bearbeiten','data-id="'+esc(e.id)+'"'):'')+
          (e.id&&e.kind==='photo'?button('cover','Als Cover','data-id="'+esc(e.id)+'"'):'')+
          (e.drinkId&&e.photo?button('cover-drink','Als Cover','data-id="'+esc(e.drinkId)+'"'):'')+'</article>';
      }).join(''):'<p class="rs-empty">Dieser Abend wartet auf die erste Erinnerung.</p>')+'</div>');hydrate();
  }
  async function ensureNight(g,day,title){
    if(!C.validDay(day))throw new Error('Ungültiges Datum.');
    var db=ctx().sb, r=await db.from('night_memories').insert({group_id:g,party_day:day,title:title||'Gemeinsamer Abend'}).select().single();
    if(r.error&&r.error.code==='23505')r=await db.from('night_memories').select().eq('group_id',g).eq('party_day',day).single();
    if(r.error)throw r.error;return r.data;
  }
  function form(kind){
    var n=model.page==='night'?model.nights[model.index]:null, groups=ctx().groups;
    var fields=kind==='new'?'<label>Gruppe<select name="group">'+groups.map(function(g){return '<option value="'+esc(g.id)+'" '+(g.id===model.group?'selected':'')+'>'+esc(g.name)+'</option>';}).join('')+'</select></label><label>Datum<input name="day" type="date" required></label><label>Titel<input name="body" maxlength="80" required></label>':
      kind==='rename'?'<label>Titel<input name="body" maxlength="80" required value="'+esc(n.title)+'"></label>':
      kind==='edit'?'<label>Text<input name="body" maxlength="500" required value="'+esc(model.edit.body)+'"></label>':
      '<label>Art<select name="kind" data-rs-kind><option value="note">Notiz / Kommentar</option><option value="song">Song</option><option value="place">Ort</option><option value="photo">Foto</option></select></label>'+
      '<label>Text oder Bildbeschreibung<input name="body" maxlength="500" required></label>'+
      '<div data-rs-photo hidden><label>Foto (JPEG, PNG oder WebP, max. 5 MB; Metadaten werden entfernt)<input name="file" type="file" accept="image/jpeg,image/png,image/webp"></label><label><input name="photoConsent" type="checkbox"> Dieses Foto mit der Gruppe teilen</label></div>'+
      '<div data-rs-place hidden><label><input name="geoConsent" type="checkbox"> Meinen aktuellen Standort mit der Gruppe teilen</label>'+button('geo','Standort einmalig ermitteln')+'<p data-rs-geo role="status"></p></div>';
    model.geo=null;
    shell('<form class="rs-form" data-rs-form="'+kind+'">'+fields+'<p class="rs-error" role="alert"></p><button class="rs-btn primary" type="submit">Speichern</button>'+button('back','Abbrechen')+'</form>');
  }
  async function cleanPhoto(file){
    var image,objectUrl;
    try{
      if(window.createImageBitmap){
        try{image=await createImageBitmap(file);}catch(e){}
      }
      if(!image){
        objectUrl=URL.createObjectURL(file);
        image=await new Promise(function(resolve,reject){
          var img=new Image();img.onload=function(){resolve(img);};img.onerror=function(){reject(new Error('Foto konnte nicht gelesen werden.'));};img.src=objectUrl;
        });
      }
      var width=image.width||image.naturalWidth,height=image.height||image.naturalHeight;
      var scale=Math.min(1,1600/Math.max(width,height));
      var canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
      var x=canvas.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,canvas.width,canvas.height);x.drawImage(image,0,0,canvas.width,canvas.height);
      var blob=await new Promise(function(resolve){canvas.toBlob(resolve,'image/jpeg',.86);});
      if(!blob)throw new Error('Foto konnte nicht verarbeitet werden.');
      return blob;
    }finally{if(image&&image.close)image.close();if(objectUrl)URL.revokeObjectURL(objectUrl);}
  }
  function fail(msg){var p=dialog&&dialog.querySelector('.rs-error');if(p)p.textContent=msg;}
  async function save(formEl){
    var data=new FormData(formEl), type=formEl.dataset.rsForm, body=String(data.get('body')||'').trim(), n=model.nights[model.index], db=ctx().sb;
    if(!body){fail('Bitte Text eingeben.');return;}
    var submit=formEl.querySelector('[type=submit]');submit.disabled=true;
    try{
      if(type==='new'){
        await ensureNight(data.get('group'),data.get('day'),body);
        cache.delete(ctx().uid+'/'+data.get('group'));model.page='archive';model.group=data.get('group');
        model.targetDay=data.get('day');model.year='all';model.query='';model.scope='group';await load();return;
      }
      if(type==='rename'){if(!n.memory)n.memory=await ensureNight(n.group,n.day,n.title);var r=await db.from('night_memories').update({title:body}).eq('id',n.memory.id);if(r.error)throw r;}
      else if(type==='edit'){var u=await db.from('night_entries').update({body:body}).eq('id',model.edit.id);if(u.error)throw u;}
      else{
        var kind=data.get('kind'),file=data.get('file'),path=null;
        if(kind==='photo'&&(!file||!file.size||file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type)||!data.get('photoConsent')))throw new Error('Bitte ein zulässiges Foto wählen und das Teilen bestätigen.');
        if(kind==='place'&&data.get('geoConsent')&&!model.geo)throw new Error('Bitte zuerst den Standort ermitteln.');
        if(!n.memory)n.memory=await ensureNight(n.group,n.day,n.title);
        if(kind==='photo'){
          var clean=await cleanPhoto(file);
          path=n.group+'/'+ctx().uid+'/'+crypto.randomUUID()+'.jpg';
          var up=await db.storage.from('night-photos').upload(path,clean,{contentType:'image/jpeg',upsert:false});if(up.error)throw up.error;
        }
        var entry={night_id:n.memory.id,user_id:ctx().uid,kind:kind,body:body,photo_path:path,lat:kind==='place'&&data.get('geoConsent')&&model.geo?model.geo.lat:null,lng:kind==='place'&&data.get('geoConsent')&&model.geo?model.geo.lng:null};
        var ins=await db.from('night_entries').insert(entry);
        if(ins.error){if(path)await db.storage.from('night-photos').remove([path]);throw ins.error;}
      }
      cache.delete(ctx().uid+'/'+n.group);
      await load();
    }catch(e){fail(e.message||'Speichern fehlgeschlagen.');}
    finally{submit.disabled=false;}
  }
  function wrapped(){
    var years=Array.from(new Set(model.nights.map(function(n){return n.day.slice(0,4);}).concat(String(new Date().getFullYear())))).sort().reverse();
    var ns=model.nights.filter(function(n){return n.day.startsWith(model.year);});
    var stats=C.summarize(ns,model.scope==='personal'?ctx().uid:null), slides=C.slides(stats,model.year,model.scope==='personal');
    model.slide=Math.max(0,Math.min(model.slide,slides.length-1));
    var s=slides[model.slide];
    var highlight=null;
    if(s.k==='photos'){
      var candidates=[];
      ns.forEach(function(n){
        n.entries.forEach(function(e){if(e.kind==='photo'&&(model.scope==='group'||e.user_id===ctx().uid))candidates.push({at:e.created_at,ref:['night-photos',e.photo_path]});});
        n.drinks.forEach(function(d){if(d.photo_path&&(model.scope==='group'||d.user_id===ctx().uid))candidates.push({at:d.created_at,ref:['drink-photos',d.photo_path]});});
      });
      candidates.sort(function(a,b){return b.at.localeCompare(a.at);});if(candidates.length)highlight=candidates[0].ref;
    }
    shell('<div class="rs-filters"><label>Jahr<select data-rs-filter="year">'+years.map(function(y){return '<option '+(model.year===y?'selected':'')+'>'+y+'</option>';}).join('')+'</select></label>'+
      '<label>Ansicht<select data-rs-filter="scope"><option value="group" '+(model.scope==='group'?'selected':'')+'>Gruppe</option><option value="personal" '+(model.scope==='personal'?'selected':'')+'>Persönlich</option></select></label></div>'+
      '<div class="rs-slide rs-slide-'+s.k+'" aria-live="polite"><small>JAHRESRÜCKBLICK · '+(model.slide+1)+' / '+slides.length+'</small><strong>'+esc(s.value)+'</strong><h3>'+esc(s.title)+'</h3><p>'+esc(s.sub)+'</p>'+
      (s.months?'<div class="rs-bars" aria-label="Treffen je Monat">'+s.months.map(function(v,i){return '<span title="'+(i+1)+': '+v+'" style="--v:'+Math.max(3,100*v/Math.max(1,...s.months))+'%"></span>';}).join('')+'</div>':'')+'</div>'+
      '<div class="rs-tools">'+button('prev','Zurück',model.slide===0?'disabled':'')+button('next','Weiter',model.slide===slides.length-1?'disabled':'')+'</div>'+
      '<div class="rs-tools">'+button('share','Folie als Bild teilen')+button('recap','Gesamten Rückblick exportieren')+'</div>'+
      '<p class="rs-muted">Exporte enthalten Titel und zusammengefasste Zahlen. Namen, Fotos, Songs und Orte werden ausgelassen.</p><p class="rs-error" role="status"></p>');
    model.exportSlides=slides;
    if(highlight)hydrate();
  }
  async function exportSlides(all){
    var slides=all?model.exportSlides:[model.exportSlides[model.slide]], canvas=document.createElement('canvas');
    canvas.width=720;canvas.height=900*slides.length;
    var x=canvas.getContext('2d');
    slides.forEach(function(raw,i){
      var s=C.safeSlide(raw);
      x.save();x.translate(0,i*900);
      var g=x.createLinearGradient(0,0,720,900);g.addColorStop(0,'#452033');g.addColorStop(1,'#130d17');x.fillStyle=g;x.fillRect(0,0,720,900);
      x.fillStyle='#f6c66e';x.font='bold 30px sans-serif';x.fillText('ROUNDS / '+model.year,50,80);
      var value=s.value;
      x.font='bold '+(value.length>6?75:150)+'px sans-serif';x.fillText(value,50,400,620);
      x.fillStyle='#fff4e8';x.font='bold 42px sans-serif';x.fillText(s.title,50,490,620);
      x.font='26px sans-serif';x.fillText(s.sub,50,550,620);
      if(s.months)s.months.forEach(function(v,j){var h=120*v/Math.max(1,...s.months);x.fillStyle='#f6c66e';x.fillRect(50+j*52,760-h,32,h);});
      x.restore();
    });
    var blob=await new Promise(function(resolve){canvas.toBlob(resolve,'image/png');});
    if(!blob)throw new Error('Bildexport fehlgeschlagen.');
    var file=new File([blob],'Rounds-'+model.year+(all?'-Rueckblick':'-Folie')+'.png',{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      try{await navigator.share({files:[file]});return;}catch(e){if(e.name==='AbortError')return;}
    }
    var url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(function(){URL.revokeObjectURL(url);},30000);
  }
  function mapPage(){
    shell(filters()+'<p class="rs-muted">Hier erscheinen nur ausdrücklich geteilte Orte aus Night Memories. Kartenkacheln lädt OpenStreetMap.</p><div class="rs-map" aria-label="Erinnerungskarte"></div><p class="rs-map-detail" role="status">Tippe auf eine Markierung für die Abendgeschichte.</p>');
    var target=dialog.querySelector('.rs-map');
    if(!window.L){target.textContent='Kartenbibliothek nicht verfügbar. Bitte Internetverbindung prüfen.';return;}
    map=window.L.map(target,{zoomControl:true}).setView([51,10],5);
    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap-Mitwirkende'}).addTo(map);
    layer=window.L.layerGroup().addTo(map);
    var points=new Map(), uid=ctx().uid;
    selected().forEach(function(n){
      var items=n.entries.filter(function(e){return e.kind==='place';});
      items.forEach(function(e){
        if(model.scope==='personal'&&e.user_id!==uid)return;
        if(!Number.isFinite(e.lat)||!Number.isFinite(e.lng))return;
        var k=e.lat.toFixed(3)+','+e.lng.toFixed(3);
        if(!points.has(k))points.set(k,{lat:e.lat,lng:e.lng,ns:[]});
        if(!points.get(k).ns.includes(n))points.get(k).ns.push(n);
      });
    });
    var bounds=[];
    points.forEach(function(p){
      var icon=window.L.divIcon({className:'rs-marker',html:'<span>'+p.ns.length+'</span>',iconSize:[40,40],iconAnchor:[20,20]});
      var el=document.createElement('div');
      el.innerHTML=p.ns.map(function(n){return button('detail',esc(dateLabel(n.day))+' · '+esc(n.title),'data-i="'+model.nights.indexOf(n)+'"');}).join('');
      window.L.marker([p.lat,p.lng],{icon:icon}).bindPopup(el).addTo(layer);
      bounds.push([p.lat,p.lng]);
    });
    if(bounds.length)map.fitBounds(bounds,{padding:[35,35],maxZoom:15});
    else dialog.querySelector('.rs-map-detail').textContent='Für diese Auswahl gibt es keine freigegebenen Standorte.';
    setTimeout(function(){if(map)map.invalidateSize();},100);
  }
  function collection(){
    var items=C.collectibles(model.nights,ctx().uid);
    if(model.collectionId){
      var c=items.find(function(x){return x.id===model.collectionId;});
      if(c){
        shell('<div class="rs-token rs-tier-'+c.tier.toLowerCase()+'"><span>◇</span><small>'+esc(c.tier)+' · '+(c.scope==='group'?'Gruppe':'Persönlich')+'</small><h3>'+esc(c.title)+'</h3></div><p>'+esc(c.desc)+'</p>'+
          (c.unlock?'<p>Freigeschaltet am '+esc(dateLabel(c.unlock.at.slice(0,10)))+'</p>'+button('unlock','Zugehörigen Abend öffnen','data-day="'+esc(c.unlock.night)+'"'): '<p class="rs-muted">Noch offen · '+c.count+' von '+c.target+'</p>')+button('collection','Zur Sammlung'));
        return;
      }
    }
    shell('<p class="rs-intro">Sammlerstücke aus euren kreativen Beiträgen.</p><div class="rs-tokens">'+items.map(function(c){
      return '<button class="rs-token rs-tier-'+c.tier.toLowerCase()+(c.unlock?'':' locked')+'" data-rs="token" data-id="'+esc(c.id)+'"><span>◇</span><small>'+esc(c.tier)+' · '+(c.scope==='group'?'Gruppe':'Persönlich')+'</small><b>'+esc(c.title)+'</b><small>'+(c.unlock?'Freigeschaltet':'Offen · '+c.count+'/'+c.target)+'</small></button>';
    }).join('')+'</div>');
  }
  function render(){
    if(!dialog||!model)return;
    if(model.page==='archive')archive();
    else if(model.page==='night')night();
    else if(model.page==='wrapped')wrapped();
    else if(model.page==='map')mapPage();
    else if(model.page==='collection')collection();
  }
  function open(page,day){
    var c=ctx();if(!c||!c.sb||!c.uid||!c.group||c.offline){if(c&&c.toast)c.toast('Erinnerungen brauchen eine Online-Anmeldung.');return;}
    if(dialog)close();
    opener=document.activeElement;
    model={page:page==='personal'?'archive':page,group:c.group.id,scope:page==='personal'?'personal':'group',targetDay:day||null,year:page==='wrapped'?String(new Date().getFullYear()):'all',query:'',slide:0,index:0};
    dialog=document.createElement('dialog');dialog.className='rs-dialog';dialog.setAttribute('aria-label','Rounds Erinnerungen');
    document.body.appendChild(dialog);
    dialog.addEventListener('cancel',function(e){e.preventDefault();close();});
    dialog.addEventListener('click',click);
    dialog.addEventListener('change',change);
    dialog.addEventListener('input',function(e){
      if(e.target.dataset.rsFilter==='query'){
        model.query=e.target.value;
        // Nur die Coverliste ersetzen, damit die Bildschirmtastatur geöffnet bleibt.
        var pos=e.target.selectionStart;
        var list=selected();
        var covers=dialog.querySelector('.rs-covers');
        covers.innerHTML=list.length?list.map(function(n){
          return coverCard(n);
        }).join(''):'<p class="rs-empty">Keine passenden Erinnerungen.</p>';
        hydrate();
      }
    });
    dialog.addEventListener('submit',function(e){e.preventDefault();save(e.target);});
    dialog.addEventListener('keydown',function(e){
      if(model.page!=='wrapped'||e.target.matches('input,select,button'))return;
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){model.slide+=e.key==='ArrowRight'?1:-1;wrapped();}
    });
    var touch=null;
    dialog.addEventListener('touchstart',function(e){if(e.target.closest('.rs-slide'))touch=e.touches[0].clientX;},{passive:true});
    dialog.addEventListener('touchend',function(e){if(touch===null)return;var dx=e.changedTouches[0].clientX-touch;touch=null;if(model.page==='wrapped'&&Math.abs(dx)>55){model.slide+=dx<0?1:-1;wrapped();}},{passive:true});
    dialog.showModal();load();
  }
  function change(e){
    var k=e.target.dataset.rsFilter;
    if(k){
      if(k==='query')return;
      model[k]=e.target.value;model.slide=0;
      if(k==='group'){model.year='all';load();}else render();
    }
    if(e.target.hasAttribute('data-rs-kind')){
      var f=e.target.closest('form'),v=e.target.value;
      f.querySelector('[data-rs-photo]').hidden=v!=='photo';f.querySelector('[data-rs-place]').hidden=v!=='place';model.geo=null;
    }
    if(e.target.name==='geoConsent'&&!e.target.checked)model.geo=null;
  }
  async function click(e){
    var b=e.target.closest('[data-rs]');if(!b)return;
    var a=b.dataset.rs;
    try{
      if(a==='close'){close();return;}
      if(a==='retry'){load();return;}
      if(a==='detail'){model.index=Number(b.dataset.i);model.page='night';night();return;}
      if(a==='archive'){model.page='archive';render();return;}
      if(a==='back'){render();return;}
      if(['new','rename','contribute'].includes(a)){form(a);return;}
      if(a==='edit'){model.edit=model.nights[model.index].entries.find(function(x){return x.id===b.dataset.id;});if(model.edit)form('edit');return;}
      if(a==='cover'||a==='cover-drink'){
        var n=model.nights[model.index],db=ctx().sb;
        var m=n.memory||await ensureNight(n.group,n.day,n.title);
        var r=await db.from('night_memories').update(a==='cover'?{cover_entry_id:b.dataset.id,cover_drink_id:null}:{cover_entry_id:null,cover_drink_id:b.dataset.id}).eq('id',m.id);if(r.error)throw r.error;cache.delete(ctx().uid+'/'+n.group);await load();return;
      }
      if(a==='geo'){
        var f=b.closest('form'),status=f.querySelector('[data-rs-geo]');
        if(!f.elements.geoConsent.checked){status.textContent='Bitte zuerst das Teilen bestätigen.';return;}
        if(!navigator.geolocation){status.textContent='Standort nicht verfügbar.';return;}
        status.textContent='Standort wird ermittelt …';
        navigator.geolocation.getCurrentPosition(function(p){
          if(!f.isConnected||!f.elements.geoConsent.checked)return;
          model.geo={lat:p.coords.latitude,lng:p.coords.longitude};status.textContent='Standort bereit. Er wird erst beim Speichern geteilt.';
        },function(){if(status.isConnected)status.textContent='Standort nicht verfügbar. Du kannst den Ort ohne Position speichern.';},{enableHighAccuracy:false,timeout:10000,maximumAge:0});return;
      }
      if(a==='prev'||a==='next'){model.slide+=a==='next'?1:-1;wrapped();return;}
      if(a==='share'||a==='recap'){await exportSlides(a==='recap');return;}
      if(a==='token'){model.collectionId=b.dataset.id;collection();return;}
      if(a==='collection'){model.collectionId=null;collection();return;}
      if(a==='unlock'){
        var i=model.nights.findIndex(function(n){return n.day===b.dataset.day;});if(i>=0){model.index=i;model.page='night';night();}return;
      }
    }catch(err){
      var p=dialog&&dialog.querySelector('.rs-error,.rs-map-detail');
      if(p)p.textContent=err.message||'Die Aktion konnte nicht abgeschlossen werden.';
      else if(ctx()&&ctx().toast)ctx().toast('Die Aktion konnte nicht abgeschlossen werden.');
    }
  }
  document.addEventListener('click',function(e){var b=e.target.closest('[data-story-open]');if(b)open(b.dataset.storyOpen,b.dataset.storyDay);});
  async function galleryCovers(db,gid){
    var r=await db.from('night_memories').select('id,party_day,title,cover_entry_id,cover_drink_id').eq('group_id',gid).order('party_day',{ascending:false}).limit(8);
    if(r.error)return [];
    var list=r.data||[], eids=list.map(function(n){return n.cover_entry_id;}).filter(Boolean), dids=list.map(function(n){return n.cover_drink_id;}).filter(Boolean);
    var photos={};
    if(eids.length){var er=await db.from('night_entries').select('id,photo_path').in('id',eids);(er.data||[]).forEach(function(e){photos[e.id]=['night-photos',e.photo_path];});}
    if(dids.length){var dr=await db.from('drinks').select('id,photo_path,drink_flags(user_id)').in('id',dids);(dr.data||[]).filter(function(d){return !d.drink_flags||!d.drink_flags.length;}).forEach(function(d){photos[d.id]=['drink-photos',d.photo_path];});}
    return list.map(function(n){return Object.assign({},n,{photo:photos[n.cover_entry_id]||photos[n.cover_drink_id]||null});});
  }
  async function hydrateGallery(root){
    var imgs=Array.from(root.querySelectorAll('[data-story-photo]'));
    var buckets=new Map();
    imgs.forEach(function(img){var b=img.dataset.storyBucket;if(!buckets.has(b))buckets.set(b,[]);buckets.get(b).push(img);});
    for(var pair of buckets){
      var b=pair[0],nodes=pair[1];
      try{
        var r=await ctx().sb.storage.from(b).createSignedUrls(nodes.map(function(n){return n.dataset.storyPhoto;}),3600);
        var urls=new Map((r.data||[]).map(function(x){return [x.path,x.signedUrl];}));
        nodes.forEach(function(n){if(n.isConnected&&urls.get(n.dataset.storyPhoto))n.src=urls.get(n.dataset.storyPhoto);});
      }catch(e){}
    }
  }
  window.RoundsStories={setContext:setContext,open:open,close:close,reset:function(){close();cache.clear();photoUrls.clear();},galleryCovers:galleryCovers,hydrateGallery:hydrateGallery};
})();
