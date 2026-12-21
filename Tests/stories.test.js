'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const C=require('../stories-core.js');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('Datumsprüfung und HTML-Escaping',()=>{
  assert.equal(C.validDay('2024-02-29'),true);
  assert.equal(C.validDay('2025-02-29'),false);
  assert.equal(C.esc('<img "x">'),'&lt;img &quot;x&quot;&gt;');
});
test('Nachtarchive verbinden bestehende und neue Einträge nach Gruppe und Datum',()=>{
  const ns=C.nights([{id:'n',group_id:'g',party_day:'2026-03-01',title:'Morgen'}],
    [{night_id:'n',kind:'note',user_id:'u'}],
    [{group_id:'g',party_day:'2026-03-01'},{group_id:'h',party_day:'2026-03-02'}]);
  assert.equal(ns.length,2);assert.equal(ns[0].group,'h');
  assert.equal(ns[1].entries.length,1);assert.equal(ns[1].drinks.length,1);
});
test('Persönlicher Rückblick filtert Beiträge und erzeugt nur belegte Songs und Orte',()=>{
  const ns=[{group:'g',day:'2026-03-01',entries:[
    {kind:'note',user_id:'a',body:'Hallo'},{kind:'song',user_id:'b',body:'Song'},
    {kind:'place',user_id:'a',body:'Park'}],drinks:[]}];
  const s=C.summarize(ns,'a');assert.equal(s.nights,1);assert.equal(s.notes,1);
  assert.deepEqual(s.songs,[]);assert.deepEqual(s.places,[['park',1]]);
  assert.ok(C.slides(C.summarize(ns),2026,false).some(x=>x.privateValue));
});
test('Sammlung basiert auf kreativen Beiträgen, Gruppenchronik benötigt zwei Personen pro Nacht',()=>{
  const ns=Array.from({length:5},(_,i)=>({day:'2026-01-0'+(i+1),drinks:[{user_id:'z'}],
    entries:['a','b'].map((u,j)=>({kind:'note',user_id:u,created_at:'2026-01-0'+(i+1)+'T0'+j+':00:00Z'}))}));
  const cs=C.collectibles(ns,'a');
  assert.ok(cs.find(x=>x.id==='archive').unlock);
  assert.equal(cs.find(x=>x.id==='photo').unlock,null);
  assert.equal(C.collectibles(ns.map(n=>({...n,entries:n.entries.slice(0,1)})),'a').find(x=>x.id==='archive').unlock,null);
});
test('Integration und Sicherheitsregeln sind vorhanden',()=>{
  const sql=read('Supabase/migration_paket21.sql');
  assert.match(sql,/enable row level security/i);assert.match(sql,/user_id=auth.uid\(\)/);
  assert.match(sql,/is_night_member\(night_id\)/);assert.match(sql,/night_cover_same_night/);
  assert.match(sql,/false,5242880/);
  assert.match(read('index.html'),/stories-ui.js/);
  assert.match(read('sw.js'),/stories-core.js/);
  for(const p of ['archive','wrapped','map','collection'])assert.match(read('views.js'),new RegExp("storyLink\\('"+p+"'"));
});
test('Bildexport entfernt persönliche Inhalte',()=>{
  const s=C.safeSlide({title:'Jüngste Notiz',value:'Privater Text',sub:'Privat',privateValue:true});
  assert.equal(s.value,'Rounds');assert.doesNotMatch(JSON.stringify(s),/Privater Text/);
  assert.equal(C.safeSlide({title:'Nächte',value:'4',sub:'Treffen'}).value,'4');
});
test('Standortfreigabe und Galerie sind angebunden',()=>{
  assert.match(read('app.js'),/shareGeo && shareGeo.checked/);
  assert.match(read('views.js'),/id="geo-share"/);
  assert.match(read('views.js'),/galleryStoryCovers/);
  assert.match(read('stories-ui.js'),/kind==='place';\}\);/);
});
