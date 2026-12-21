(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory();
  else root.RoundsStoriesCore=factory();
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  function validDay(s){return typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s+'T12:00:00Z')) && new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function nights(memories,entries,drinks){
    var map=new Map();
    function get(g,d){var k=g+'/'+d;if(!map.has(k))map.set(k,{group:g,day:d,title:'Gemeinsamer Abend',entries:[],drinks:[],memory:null});return map.get(k);}
    var ids=new Map();
    memories.forEach(function(m){if(!validDay(m.party_day))return;var n=get(m.group_id,m.party_day);n.memory=m;n.title=m.title;ids.set(m.id,n);});
    entries.forEach(function(e){var n=ids.get(e.night_id);if(n)n.entries.push(e);});
    drinks.forEach(function(d){if(validDay(d.party_day))get(d.group_id,d.party_day).drinks.push(d);});
    return Array.from(map.values()).sort(function(a,b){return b.day.localeCompare(a.day)||a.group.localeCompare(b.group);});
  }
  function summarize(ns,uid){
    var photos=0,notes=0,songs=[],places=[],highlights=[],months=Array(12).fill(0),days=new Set(),people=new Set(),ownDays=new Set();
    ns.forEach(function(n){
      var participated=false;
      n.entries.forEach(function(e){
        if(!uid||e.user_id===uid){participated=true;people.add(e.user_id);
          if(e.kind==='photo')photos++;
          if(e.kind==='note'){notes++;highlights.push({at:e.created_at,body:e.body});}
          if(e.kind==='song')songs.push(e.body);
          if(e.kind==='place')places.push(e.body);
        }
      });
      n.drinks.forEach(function(d){if(!uid||d.user_id===uid){participated=true;people.add(d.user_id);photos+=d.photo_path?1:0;if(d.song_title)songs.push(d.song_title);}});
      if(participated){days.add(n.group+'/'+n.day);months[Number(n.day.slice(5,7))-1]++;}
      if(n.entries.some(function(e){return e.user_id===uid;}))ownDays.add(n.group+'/'+n.day);
    });
    function top(a){var m=new Map();a.forEach(function(v){var k=v.trim().toLocaleLowerCase('de');if(k)m.set(k,(m.get(k)||0)+1);});return Array.from(m.entries()).sort(function(a,b){return b[1]-a[1]||a[0].localeCompare(b[0]);});}
    highlights.sort(function(a,b){return b.at.localeCompare(a.at);});
    return {nights:days.size,photos:photos,notes:notes,songs:top(songs),places:top(places),months:months,people:people.size,ownDays:ownDays.size,highlights:highlights};
  }
  var collection=[
    {id:'note',title:'Randnotiz',tier:'Common',scope:'personal',kind:'note',target:1,desc:'Eine persönliche Erinnerung teilen.'},
    {id:'photo',title:'Kontaktbogen',tier:'Rare',scope:'personal',kind:'photo',target:3,desc:'Drei Erinnerungsfotos beitragen.'},
    {id:'song',title:'Mixtape',tier:'Epic',scope:'personal',kind:'song',target:5,desc:'Fünf Songs zu Erinnerungen beitragen.'},
    {id:'place',title:'Ortschronik',tier:'Special',scope:'personal',kind:'place',target:3,desc:'Drei Orte als Erinnerung ergänzen.'},
    {id:'together',title:'Gemeinsames Album',tier:'Rare',scope:'group',kind:'photo',target:5,desc:'Als Gruppe fünf Fotos beitragen.'},
    {id:'archive',title:'Gruppenchronik',tier:'Legendary',scope:'group',kind:'nights',target:5,desc:'Fünf verschiedene Nächte gemeinsam gestalten.'}
  ];
  function collectibles(ns,uid){
    var events=[];ns.forEach(function(n){n.entries.forEach(function(e){events.push({kind:e.kind,user:e.user_id,at:e.created_at,night:n.day});});});
    events.sort(function(a,b){return a.at.localeCompare(b.at);});
    return collection.map(function(c){
      var seen=new Map(),count=0,unlock=null;
      events.forEach(function(e){
        if(c.scope==='personal'&&e.user!==uid)return;
        if(c.kind==='nights'){
          var authors=seen.get(e.night)||new Set();authors.add(e.user);seen.set(e.night,authors);
          if(authors.size!==2||authors.counted)return;
          authors.counted=true;
        }
        else if(e.kind!==c.kind)return;
        count++;if(count===c.target)unlock={at:e.at,night:e.night};
      });
      return Object.assign({},c,{count:count,unlock:unlock});
    });
  }
  function slides(s,year,personal){
    var label=personal?'Dein Jahr':'Euer Jahr';
    var result=[
      {k:'cover',title:label+' '+year,value:String(year),sub:'Ein Rückblick auf eure Erinnerungen.'},
      {k:'nights',title:'Gemeinsame Nächte',value:String(s.nights),sub:'Dokumentierte Treffen in diesem Jahr.'},
      {k:'photos',title:'Im Bild festgehalten',value:String(s.photos),sub:'Fotos aus euren Erinnerungen.'},
      {k:'notes',title:'In Worten erzählt',value:String(s.notes),sub:'Geteilte persönliche Notizen.'},
      {k:'months',title:'Durch das Jahr',value:String(s.nights),sub:'Verteilung der Treffen über die Monate.',months:s.months},
      {k:'end',title:'Bis zur nächsten Geschichte',value:'Rounds',sub:'Dein Rückblick ist bereit.'}
    ];
    if(s.songs.length)result.splice(3,0,{k:'song',title:'Oft geteilter Song',value:s.songs[0][0],sub:s.songs[0][1]+' geteilte Beiträge.',privateValue:true});
    if(s.places.length)result.splice(result.length-1,0,{k:'place',title:'Oft geteilter Ort',value:s.places[0][0],sub:s.places[0][1]+' geteilte Beiträge.',privateValue:true});
    if(s.highlights.length)result.splice(3,0,{k:'memory',title:'Jüngste Notiz',value:s.highlights[0].body,sub:'Ein geteilter Moment aus diesem Jahr.',privateValue:true});
    return result;
  }
  function safeSlide(s){
    return {title:s.title,value:s.privateValue?'Rounds':s.value,
      sub:s.privateValue?'Persönliche Details ausgeblendet.':s.sub,
      months:s.months?s.months.map(function(v){return Number.isFinite(v)?Math.max(0,v):0;}):null};
  }
  return {validDay:validDay,esc:esc,nights:nights,summarize:summarize,collectibles:collectibles,slides:slides,safeSlide:safeSlide};
});
