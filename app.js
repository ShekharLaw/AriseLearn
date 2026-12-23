(function(){
"use strict";
var $=function(s){return document.querySelector(s)},$$=function(s){return Array.prototype.slice.call(document.querySelectorAll(s))};
var KEY="arise_v1";
var S={subjects:[],progress:{},streaks:{},theme:null,color:262,alert:"",alerted:"",seeded:false};
var R={intervalsMinutes:[10,1440,4320,10080,20160,43200],lapseDelayMinutes:1,easeStart:2.5,easeMin:1.3,easeMax:3,easeGain:0.05,easeLoss:0.25,maxIntervalMinutes:129600,masteredStep:4};
var cur=null,ci=null,flipped=false,sheetOpen=false,busy=false,view="home",sel=null,rev=null,formSubj=null;

/* ---------- storage ---------- */
function load(){try{var r=JSON.parse(localStorage.getItem(KEY));if(r)for(var k in r)S[k]=r[k]}catch(e){}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){msg("Storage is full. Download a backup and free some space.")}}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
var toastTimer;
function msg(t){$("#msg").textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(function(){$("#msg").textContent=""},3000)}
function getJSON(u){return fetch(u).then(function(r){if(!r.ok)throw 0;return r.json()})}

/* ---------- spaced repetition (rules come from repeatation.json) ---------- */
function st(id){return S.progress[id]||(S.progress[id]={step:0,ease:R.easeStart,due:0,lapses:0,seen:0})}
function grade(id,know){
  var p=st(id),now=Date.now(),a=R.intervalsMinutes,m;
  p.seen++;
  if(know){
    p.step++;
    m=p.step<=a.length?a[p.step-1]:a[a.length-1]*Math.pow(p.ease,p.step-a.length);
    p.ease=Math.min(R.easeMax,p.ease+R.easeGain);
    p.due=now+Math.min(m,R.maxIntervalMinutes)*60000;
  }else{
    p.lapses++;p.step=0;
    p.ease=Math.max(R.easeMin,p.ease-R.easeLoss);
    p.due=now+R.lapseDelayMinutes*60000;
  }
}
function isSeen(c){var p=S.progress[c.id];return p&&p.seen}
function queue(s){
  var now=Date.now(),p=S.progress;
  var due=s.cards.filter(function(c){return isSeen(c)&&p[c.id].due<=now}).sort(function(a,b){return p[b.id].lapses-p[a.id].lapses||p[a.id].due-p[b.id].due});
  return due.concat(s.cards.filter(function(c){return !isSeen(c)}));
}
function day(d){d=d||new Date();return d.getFullYear()+"-"+(d.getMonth()+1)+"-"+d.getDate()}
function streakOf(id){var x=S.streaks[id];if(!x)return 0;var y=new Date();y.setDate(y.getDate()-1);return(x.last===day()||x.last===day(y))?x.n:0}
function count(id){var x=S.streaks[id];return x&&x.cd===day()?x.c:0}
function bump(id){
  var x=S.streaks[id]||(S.streaks[id]={n:0,last:""});
  x.c=count(id)+1;x.cd=day();
  if(x.c>=10&&x.last!==day()){x.n=streakOf(id)+1;x.last=day()}
}
function fmt(ms){var m=Math.max(1,Math.ceil(ms/60000));if(m<60)return m+" min";if(m<1440)return Math.round(m/60)+" h";return Math.round(m/1440)+" days"}

var TYPES={qa:"Question and answer",mcq:"Multiple choice",fill:"Fill in the blank",tf:"True or false",match:"Match the pairs"};
function find(id){return S.subjects.filter(function(s){return s.id===id})[0]}
function subs(s){return s.subs||(s.subs=[])}
function addSubheading(s,n){
  n=String(n||"").trim();if(!n)return"";
  var old=subs(s).filter(function(x){return x.toLowerCase()===n.toLowerCase()})[0];
  if(old)return old;
  s.subs.push(n);return n;
}
function shuffle(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)),t=a[i];a[i]=a[j];a[j]=t}return a}
function norm(t){return String(t).trim().replace(/\s+/g," ").toLowerCase()}

/* ---------- views ---------- */
function depth(){return(history.state&&history.state.d)||0}
function show(v){
  if((v==="study"||v==="pick")&&!cur)v="home";
  view=v;ci=null;
  $$(".view").forEach(function(x){x.hidden=x.id!==v});
  $("#back").hidden=v==="home";
  $("#homeTab").classList.toggle("on",v!=="settings");
  $("#title").textContent=v==="settings"?"Settings":v==="home"?"Arise":cur.name;
  if(v==="home")renderHome();
  if(v==="pick")renderPick();
  if(v==="study")next();
  if(v==="settings")renderSettings();
}
function go(v){history.pushState({v:v,d:depth()+1},"");show(v)}
window.addEventListener("popstate",function(e){
  if(sheetOpen){closeSheetUI();return}
  show((e.state&&e.state.v)||"home");
});
$("#back").onclick=function(){history.back()};
$("#gear").onclick=function(){if(view!=="settings")go("settings")};
$("#homeTab").onclick=function(){if(depth())history.go(-depth());else show("home")};

/* ---------- home and subheading picker ---------- */
function renderHome(){
  $("#grid").innerHTML=S.subjects.length?S.subjects.map(function(s,i){
    var n=s.cards.length,m=s.cards.filter(function(c){return(S.progress[c.id]||{}).step>=R.masteredStep}).length;
    return '<button class="subj" data-id="'+esc(s.id)+'" style="--h:'+(S.color+(i%5)*8)+'"><span class="streak">🔥 '+streakOf(s.id)+'</span><b class="sname">'+esc(s.name)+'</b><span class="cnt">'+n+' question'+(n===1?"":"s")+', '+Math.min(10,count(s.id))+'/10 today</span><span class="prog"><i style="width:'+(n?Math.round(m/n*100):0)+'%"></i></span></button>';
  }).join(""):'<p class="empty">No subjects yet. Tap ⚙ to add one or import a JSON file.</p>';
}
$("#grid").onclick=function(e){var b=e.target.closest(".subj");if(b){cur=find(b.dataset.id);go("pick")}};
function pool(){return cur.cards.filter(function(c){return sel===null||(c.sub||"")===sel})}
function renderPick(){
  var list=[null].concat(subs(cur));
  if(cur.subs.length&&cur.cards.some(function(c){return!c.sub}))list.push("");
  $("#pick").innerHTML="<h2>Choose what to study</h2>"+list.map(function(h,i){
    var n=cur.cards.filter(function(c){return h===null||(c.sub||"")===h}).length;
    return'<button class="opt" data-i="'+i+'">'+esc(h===null?"All questions":h||"No subheading")+" ("+n+")</button>";
  }).join("");
  $$("#pick .opt").forEach(function(b){b.onclick=function(){sel=list[b.dataset.i];rev=null;go("study")}});
}

/* ---------- study ---------- */
var card=$("#card");
function next(){
  var all=pool(),q=rev?rev:queue({cards:all}),due=q.filter(isSeen).length;
  $("#stats").textContent=(rev?q.length+" left to revise":due+" due, "+(q.length-due)+" new")+". Today "+count(cur.id)+"/10, streak "+streakOf(cur.id);
  $("#stage").hidden=$("#quiz").hidden=$("#done").hidden=true;
  ci=q[0]||null;
  if(!ci){
    rev=null;$("#done").hidden=false;
    $("#done").innerHTML=all.length?'<b>All caught up 🎉</b><p>Missed questions come back automatically.</p><button class="btn" id="again">Answer all again</button>':'<b>No questions here yet</b>Tap ⚙ to add some.';
    if(all.length)$("#again").onclick=function(){rev=shuffle(pool());next()};
    return;
  }
  if((ci.type||"qa")==="qa"){
    $("#stage").hidden=false;flipped=false;card.classList.remove("flip");
    $("#qtext").textContent=ci.q;$("#atext").textContent=ci.a;
  }else quiz(ci);
}
setInterval(function(){if(view==="study"&&!ci&&!rev&&!sheetOpen&&queue({cards:pool()}).length)next()},5000);
function record(know){
  if(!ci)return;
  var p=S.progress[ci.id];
  /* revising early must not push the next review further away */
  if(!(rev&&know&&p&&p.due>Date.now()))grade(ci.id,know);
  if(rev)rev.shift();
  bump(cur.id);save();
}
function quiz(c){
  var box=$("#quiz"),type=c.type,pick=null,left=null,miss=0,done=0;
  box.hidden=false;
  box.innerHTML='<small>'+TYPES[type]+'</small><p class="qq">'+esc(c.q)+'</p><div id="ans"></div><div id="res"></div>';
  var ans=box.querySelector("#ans"),res=box.querySelector("#res");
  function btn(t){var b=document.createElement("button");b.className="opt";b.textContent=t;return b}
  function finish(ok){
    record(ok);
    ans.querySelectorAll("button,input").forEach(function(x){x.disabled=true});
    res.innerHTML='<div class="fb'+(ok?'':' bad')+'"><b>'+(ok?"Correct":"Not quite")+'</b>\nAnswer: '+esc(c.a)+'\n\n'+esc(c.e||"No detailed explanation was added.")+'</div><button class="btn">Continue</button>';
    res.querySelector("button").onclick=next;
  }
  if(type==="match"){
    var cols=document.createElement("div");cols.className="cols";ans.appendChild(cols);
    var L=shuffle(c.pairs),Rt=shuffle(c.pairs);
    L.forEach(function(pair,i){
      var a=btn(pair[0]),b=btn(Rt[i][1]),other=Rt[i];
      a.onclick=function(){if(left)left.el.classList.remove("sel");left={el:a,v:pair[1]};a.classList.add("sel")};
      b.onclick=function(){
        if(!left)return;
        if(left.v===other[1]){
          [left.el,b].forEach(function(x){x.classList.remove("sel","bad");x.classList.add("good");x.disabled=true});
          left=null;if(++done===c.pairs.length)finish(!miss);
        }else{miss++;b.classList.add("bad");setTimeout(function(){b.classList.remove("bad")},500)}
      };
      cols.appendChild(a);cols.appendChild(b);
    });
    return;
  }
  var check=document.createElement("button"),input=null;
  check.className="btn";check.textContent="Check";check.disabled=true;
  if(type==="fill"&&!c.opts){
    input=document.createElement("input");input.placeholder="Type your answer";
    input.oninput=function(){check.disabled=!input.value.trim()};
    input.onkeydown=function(e){if(e.key==="Enter"&&!check.disabled)check.click()};
    ans.appendChild(input);
  }else{
    (type==="tf"?["True","False"]:shuffle(c.opts)).forEach(function(o){
      var b=btn(o);
      b.onclick=function(){pick=o;ans.querySelectorAll(".opt").forEach(function(x){x.classList.remove("sel")});b.classList.add("sel");check.disabled=false};
      ans.appendChild(b);
    });
  }
  check.onclick=function(){
    var ok=norm(input?input.value:pick)===norm(c.a);
    ans.querySelectorAll(".opt").forEach(function(b){
      if(norm(b.textContent)===norm(c.a))b.classList.add("good");else if(b.classList.contains("sel"))b.classList.add("bad");
    });
    check.remove();finish(ok);
  };
  ans.appendChild(check);
}
function flip(){flipped=!flipped;card.classList.toggle("flip",flipped)}
function resetCard(){card.style.transform="";card.dataset.dir=""}
function answer(know){
  busy=true;
  card.style.transform="translateX("+(know?500:-500)+"px) rotate("+(know?25:-25)+"deg)";card.style.opacity="0";
  setTimeout(function(){
    record(know);
    card.style.transition="none";resetCard();card.style.opacity="1";
    void card.offsetWidth;card.style.transition="";
    busy=false;next();
  },250);
}
var sx,sy,dx=0,dy=0,drag=false,lastTap=0;
card.addEventListener("pointerdown",function(e){
  if(!ci||busy)return;
  dx=dy=0;
  drag=true;sx=e.clientX;sy=e.clientY;dx=dy=0;
  card.setPointerCapture(e.pointerId);card.style.transition="none";
});
card.addEventListener("pointermove",function(e){
  if(!drag)return;
  dx=e.clientX-sx;dy=e.clientY-sy;
  if(Math.abs(dx)>Math.abs(dy)){card.style.transform="translateX("+dx+"px) rotate("+dx/20+"deg)";card.dataset.dir=dx>40?"r":dx<-40?"l":""}
  else if(flipped&&dy<0){card.style.transform="translateY("+dy/3+"px)";card.dataset.dir=""}
  else resetCard();
});
card.addEventListener("pointerup",function(){
  if(!drag)return;
  drag=false;card.style.transition="";
  var ax=Math.abs(dx),ay=Math.abs(dy);
  if(ax<10&&ay<10){var n=Date.now();if(n-lastTap<320){lastTap=0;flip()}else lastTap=n;resetCard();return}
  if(ax>90&&ax>ay){answer(dx>0)}
  else if(flipped&&dy<-70&&ay>ax){resetCard();openSheet()}   /* swipe up works only on the answer side */
  else resetCard();
});
card.addEventListener("pointercancel",function(){drag=false;card.style.transition="";resetCard()});

/* ---------- explanation sheet ---------- */
function openSheet(){
  $("#etext").textContent=ci.e||"No detailed explanation was added for this question.";
  $("#etext").scrollTop=0;
  document.body.classList.add("sheet");$("#sheet").setAttribute("aria-hidden","false");
  sheetOpen=true;history.pushState({v:view,d:depth()+1,sheet:1},"");
}
function closeSheetUI(){sheetOpen=false;document.body.classList.remove("sheet");$("#sheet").setAttribute("aria-hidden","true")}
$("#closeSheet").onclick=function(){history.back()};
$("#scrim").onclick=function(){history.back()};


/* ---------- theme ---------- */
var COLORS={Purple:262,Blue:215,Green:152,Orange:24,Pink:330};
function applyTheme(){
  var t=S.theme||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"),d=t==="dark",r=document.documentElement;
  r.dataset.theme=t;
  r.style.setProperty("--p","hsl("+S.color+" 70% "+(d?66:42)+"%)");
  r.style.setProperty("--p2","hsl("+S.color+" 65% "+(d?45:55)+"%)");
  $("#theme").textContent=d?"☀":"☾";
  $('meta[name="theme-color"]').content=d?"#130d22":"hsl("+S.color+",70%,42%)";
}
$("#theme").onclick=function(){S.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";save();applyTheme()};

/* ---------- settings ---------- */
function renderSettings(){
  $("#swatches").innerHTML=Object.keys(COLORS).map(function(n){return'<button aria-label="'+n+'" data-h="'+COLORS[n]+'" style="--h:'+COLORS[n]+'" class="'+(S.color===COLORS[n]?"on":"")+'"></button>'}).join("");
  $("#time").value=S.alert;
  if(!find(formSubj))formSubj=S.subjects[0]?S.subjects[0].id:null;
  $("#subjSel").innerHTML=S.subjects.length?S.subjects.map(function(s){return'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>'}).join(""):'<option value="">Add a subject first</option>';
  $("#subjSel").value=formSubj||"";
  var s=find(formSubj),h=s?subs(s):[];
  $("#subList").innerHTML=h.map(function(x){return'<span class="chip">'+esc(x)+'</span>'}).join("");
  $("#shSel").innerHTML='<option value="">No subheading</option>'+h.map(function(x){return'<option>'+esc(x)+'</option>'}).join("");
  $("#addSub").disabled=!s;
}
$("#swatches").onclick=function(e){var h=e.target.dataset.h;if(h){S.color=+h;save();applyTheme();renderSettings()}};
$("#subjSel").onchange=function(){formSubj=this.value;renderSettings()};
function subjectByName(name){
  var k=name.trim().toLowerCase(),s=S.subjects.filter(function(x){return x.name.toLowerCase()===k})[0];
  if(!s){s={id:uid(),name:name.trim(),subs:[],cards:[]};S.subjects.push(s)}
  return s;
}
function note(t){msg(t)}
$("#addS").onclick=function(){
  var n=$("#newSubj").value.trim();if(!n)return note("Enter a subject name.");
  formSubj=subjectByName(n).id;$("#newSubj").value="";save();renderSettings();note("Subject ready: "+n);
};
$("#addSub").onclick=function(){
  var s=find(formSubj),n=$("#newSub").value.trim();
  if(!s||!n)return note("Choose a subject and enter a subheading.");
  addSubheading(s,n);$("#newSub").value="";save();renderSettings();$("#shSel").value=n;
};
function area(id,ph){return'<textarea id="'+id+'" rows="2" placeholder="'+ph+'"></textarea>'}
function fields(){
  var t=$("#type").value,h=area("fq",t==="fill"?"Sentence with ___ for the blank":t==="match"?"Instruction, e.g. Match each unit":t==="tf"?"Statement":"Question");
  if(t==="fill")h+='<select id="mode" aria-label="How to answer"><option value="type">Type the answer</option><option value="choose">Choose from options</option></select>';
  if(t==="tf")h+='<select id="fa" aria-label="Correct answer"><option>True</option><option>False</option></select>';
  else if(t==="match")h+=area("pairs","One pair per line: left = right (2 to 6 pairs)");
  else h+=area("fa","Correct answer");
  if(t==="mcq"||t==="fill")h+=area("wrong","Wrong options, one per line");
  $("#fields").innerHTML=h;
  if(t==="fill"){$("#wrong").hidden=true;$("#mode").onchange=function(){$("#wrong").hidden=this.value!=="choose"}}
}
$("#type").onchange=fields;
function val(id){var x=$("#"+id);return x?x.value.trim():""}
function lines(t){return t.split("\n").map(function(x){return x.trim()}).filter(Boolean)}
function pairText(p){return p.map(function(x){return x.join(" = ")}).join("; ")}
$("#addQ").onclick=function(){
  var s=find(formSubj),t=$("#type").value,c={id:uid(),type:t,sub:$("#shSel").value,q:val("fq"),a:val("fa"),e:val("fe")};
  if(!s)return note("Add a subject first.");
  if(t==="match"){
    c.pairs=lines(val("pairs")).map(function(l){var i=l.indexOf("=");return i<0?[]:[l.slice(0,i).trim(),l.slice(i+1).trim()]});
    if(c.pairs.length<2||c.pairs.length>6||c.pairs.some(function(p){return!p[0]||!p[1]}))return note("Enter 2 to 6 pairs as left = right.");
    c.a=pairText(c.pairs);
  }
  if(!c.q||!c.a)return note("Enter the question and the correct answer.");
  if(t==="mcq"||(t==="fill"&&val("mode")==="choose")){
    var w=lines(val("wrong")).filter(function(x){return norm(x)!==norm(c.a)});
    if(!w.length)return note("Enter at least one wrong option.");
    c.opts=[c.a].concat(w);
  }
  if(!c.e)return note("Add a detailed explanation.");
  s.cards.push(c);save();fields();$("#fe").value="";note("Question saved to "+s.name+".");
};
function importData(d){
  var list=Array.isArray(d)?d:(d&&d.subjects);
  if(!Array.isArray(list))throw new Error("bad");
  var added=0;
  list.forEach(function(sj){
    if(!sj||!sj.name)return;
    var s=subjectByName(String(sj.name));
    (sj.subheadings||[]).forEach(function(h){addSubheading(s,h)});
    (sj.questions||sj.cards||[]).forEach(function(it){
      var type=TYPES[it.type]?it.type:"qa",q=it.q||it.question,a=it.a!=null?it.a:it.answer;
      if(type==="tf")a=norm(a)==="true"?"True":norm(a)==="false"?"False":"";
      a=a==null?"":String(a);
      var pairs=type==="match"&&Array.isArray(it.pairs)?it.pairs.filter(function(p){return Array.isArray(p)&&p.length===2}):null;
      if(type==="match"){if(!pairs||pairs.length<2)return;a=pairText(pairs)}
      if(!q||!a||(type==="mcq"&&!Array.isArray(it.options||it.opts)))return;
      if(s.cards.some(function(c){return c.id===it.id||(norm(c.q)===norm(q)&&norm(c.a)===norm(a))}))return;
      var c={id:String(it.id||uid()),type:type,sub:addSubheading(s,it.sub||it.subheading),q:String(q),a:String(a),e:String(it.e||it.explanation||"")};
      var o=it.options||it.opts;
      if(Array.isArray(o)&&(type==="mcq"||type==="fill")){
        c.opts=o.map(String);
        if(!c.opts.some(function(x){return norm(x)===norm(c.a)}))c.opts.unshift(c.a);
      }
      if(pairs)c.pairs=pairs;
      s.cards.push(c);added++;
    });
  });
  if(d&&d.progress)for(var k in d.progress)S.progress[k]=d.progress[k];
  if(d&&d.streaks)for(var j in d.streaks)S.streaks[j]=d.streaks[j];
  save();return added;
}
$("#file").onchange=function(){
  var f=this.files[0],inp=this;if(!f)return;
  var r=new FileReader();
  r.onload=function(){
    try{var n=importData(JSON.parse(r.result));renderSettings();note("Imported "+n+" new question"+(n===1?"":"s")+".")}
    catch(e){note("That file isn't a valid Arise JSON file.")}
    inp.value="";
  };
  r.readAsText(f);
};
function download(name,obj){
  var b=new Blob([typeof obj==="string"?obj:JSON.stringify(obj,null,2)],{type:typeof obj==="string"?"text/plain":"application/json"}),a=document.createElement("a");
  a.href=URL.createObjectURL(b);a.download=name;document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},500);
}
function questionsOut(){return S.subjects.map(function(s){return{id:s.id,name:s.name,subheadings:subs(s),questions:s.cards.map(function(c){return{id:c.id,type:c.type||"qa",subheading:c.sub||"",q:c.q,a:c.a,options:c.opts,pairs:c.pairs,explanation:c.e}})}})}
$("#expQ").onclick=function(){download("arise-questions.json",{app:"Arise",subjects:questionsOut()});msg("Questions downloaded.")};
$("#expAll").onclick=function(){download("arise-backup.json",{app:"Arise",version:2,exportedAt:new Date().toISOString(),subjects:questionsOut(),progress:S.progress,streaks:S.streaks,repetition:R});msg("Backup downloaded.")};
function tree(s){
  function branch(items,pre){
    return items.map(function(x,i){
      var end=i===items.length-1;
      return pre+(end?"└── ":"├── ")+x[0].replace(/\s*\n\s*/g," ")+"\n"+branch(x[1]||[],pre+(end?"    ":"│   "));
    }).join("");
  }
  var groups=subs(s).concat("").map(function(h){
    return[h||"No subheading",s.cards.filter(function(c){return(c.sub||"")===h}).map(function(c){
      var kids=[];
      if(c.opts)kids.push(["Options: "+c.opts.join(" | ")]);
      kids.push(["Answer: "+c.a]);
      if(c.e)kids.push(["Explanation: "+c.e]);
      return["["+TYPES[c.type||"qa"]+"] "+c.q,kids];
    })];
  }).filter(function(g){return g[1].length||g[0]!=="No subheading"});
  return s.name+"\n"+branch(groups,"");
}
$("#expTree").onclick=function(){
  var s=find(formSubj);if(!s)return note("Add a subject first.");
  download(s.name.replace(/[\\/:*?"<>|]/g,"-")+"-tree.txt",tree(s));msg("Tree downloaded.");
};
$("#resetP").onclick=function(){if(confirm("Reset all progress and streaks? Questions are kept.")){S.progress={};S.streaks={};save();msg("Progress reset.")}};
$("#wipe").onclick=function(){if(confirm("Delete all questions, progress and streaks?")){S.subjects=[];S.progress={};S.streaks={};S.seeded=true;save();renderSettings();msg("All data deleted.")}};

/* ---------- import format ---------- */
var TEMPLATE={
  app:"Arise",
  _guide:[
    "Edit the examples below, save the file, then use Import JSON file. Import ignores this _guide.",
    "Use plain straight quotes and no comments. Separate items with commas.",
    "subjects: a list. Each has a name, optional subheadings (as many as you like) and questions.",
    "Every question: type, question, answer, explanation. subheading is optional.",
    "type qa: flashcard. type mcq: options list with the correct answer in it.",
    "type fill: put ___ in the question. With options you choose; without options you type.",
    "type tf: answer is True or False. type match: pairs list of [left, right], at least 2; no answer needed.",
    "explanation can have new lines written as \\n. A question already in the subject is skipped."
  ],
  subjects:[{
    name:"Sample subject",
    subheadings:["Basics","Practice"],
    questions:[
      {type:"qa",subheading:"Basics",question:"What is the SI unit of force?",answer:"Newton",explanation:"One newton accelerates 1 kg by 1 m/s²."},
      {type:"mcq",subheading:"Basics",question:"Which planet is closest to the Sun?",answer:"Mercury",options:["Venus","Mercury","Mars","Earth"],explanation:"Mercury is the first planet from the Sun."},
      {type:"fill",subheading:"Practice",question:"Water boils at ___ °C at sea level.",answer:"100",explanation:"This is at standard atmospheric pressure."},
      {type:"fill",subheading:"Practice",question:"The powerhouse of the cell is the ___.",answer:"mitochondria",options:["nucleus","mitochondria","ribosome"],explanation:"Mitochondria make most of the cell\'s ATP."},
      {type:"tf",question:"Sound travels through a vacuum.",answer:"False",explanation:"Sound needs a medium such as air or water."},
      {type:"match",question:"Match each quantity with its unit.",pairs:[["Energy","Joule"],["Power","Watt"],["Charge","Coulomb"]],explanation:"These are SI derived units."}
    ]
  }]
};
$("#tpl").onclick=function(){download("arise-import-format.json",TEMPLATE);msg("Format file downloaded.")};

/* ---------- daily alert (checked while the app is running) ---------- */
$("#setA").onclick=function(){
  var t=$("#time").value;if(!t)return note("Choose a time first.");
  S.alert=t;S.alerted="";save();
  if(window.Notification&&Notification.permission==="default")Notification.requestPermission();
  note("Alert set for "+t+". It works while Arise is open or recently in the background.");
};
$("#offA").onclick=function(){S.alert="";save();$("#time").value="";note("Alert turned off.")};
function checkAlert(){
  var n=new Date(),now=("0"+n.getHours()).slice(-2)+":"+("0"+n.getMinutes()).slice(-2);
  if(!S.alert||S.alerted===day()||now<S.alert)return;
  S.alerted=day();save();
  var text="Time to study. Answer 10 questions to keep your streak.";
  if(window.Notification&&Notification.permission==="granted"&&navigator.serviceWorker)
    navigator.serviceWorker.ready.then(function(r){r.showNotification("Arise",{body:text,icon:"icon.svg"})});
  else msg(text);
}
setInterval(checkAlert,20000);

/* ---------- start ---------- */
load();applyTheme();fields();
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist();
getJSON("repeatation.json").then(function(r){for(var k in r)R[k]=r[k]}).catch(function(){})
.then(function(){
  if(S.seeded)return;
  return getJSON("questions.json").then(function(d){importData(d);S.seeded=true;save()}).catch(function(){});
})
.then(function(){history.replaceState({v:"home",d:0},"");show("home");checkAlert()});
if("serviceWorker" in navigator)window.addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){})});
})();
